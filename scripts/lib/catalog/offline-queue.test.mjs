import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";

import { loadTsModule, projectRoot } from "../load-ts.mjs";

const queue = loadTsModule(
  path.join(projectRoot, "src/lib/catalog/offline-queue.ts"),
);
const schema = loadTsModule(
  path.join(projectRoot, "src/lib/schemas/catalog.ts"),
);

const LS_KEY = "kanjo_v2_catalog_drafts";

function installStorage(initial = []) {
  const store = new Map();
  if (initial.length > 0) store.set(LS_KEY, JSON.stringify(initial));
  globalThis.window = {
    localStorage: {
      getItem(key) {
        return store.has(key) ? store.get(key) : null;
      },
      setItem(key, value) {
        store.set(key, String(value));
      },
      removeItem(key) {
        store.delete(key);
      },
    },
  };
  return store;
}

function storedDrafts(store) {
  return JSON.parse(store.get(LS_KEY) ?? "[]");
}

function payload(overrides = {}) {
  return {
    name: "منتج",
    description: "",
    merchantId: "KJ-MERCHANT",
    merchantName: "تاجر",
    vendorTypeId: 1,
    categoryKey: "1-1",
    categoryId: 1,
    productType: "simple",
    sku: "KJ-01-ABCDEFGH",
    barcode: "",
    imageDataUrl: null,
    attributes: [],
    price: 10,
    state: "pending_review",
    reviewNote: "",
    ...overrides,
  };
}

function draft(clientProductId, overrides = {}) {
  return {
    clientProductId,
    payload: payload(overrides),
    queuedAt: "2026-12-23T00:00:00.000Z",
    attempts: 0,
    lastError: null,
  };
}

function response(status, body) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  };
}

function installFetch(handler) {
  const requests = [];
  globalThis.fetch = async (url, init) => {
    const body = JSON.parse(init.body);
    requests.push({ url, body });
    return handler(body, requests.length);
  };
  return requests;
}

test("schema keeps the server batch cap at 100", () => {
  assert.equal(schema.CATALOG_SYNC_MAX_BATCH, 100);
  assert.ok(queue.CATALOG_SYNC_CHUNK_SIZE <= schema.CATALOG_SYNC_MAX_BATCH);
});

test("396 drafts split into sequential chunks of at most 50", async () => {
  const requests = installFetch((body) =>
    response(200, {
      results: body.drafts.map((item) => ({
        clientProductId: item.clientProductId,
        status: "synced",
      })),
    }),
  );

  const drafts = Array.from({ length: 396 }, (_, index) =>
    draft(`prod-${index}`),
  );
  installStorage(drafts);

  const outcome = await queue.flushDrafts();

  assert.equal(outcome.synced, 396);
  assert.equal(outcome.failed, 0);
  assert.equal(outcome.remaining, 0);
  assert.equal(requests.length, 8);
  assert.deepEqual(
    requests.map((request) => request.body.drafts.length),
    [50, 50, 50, 50, 50, 50, 50, 46],
  );
  for (const request of requests) {
    assert.equal(request.url, "/api/catalog/products/sync");
    assert.ok(request.body.drafts.length <= 50);
    assert.ok(request.body.drafts.length <= schema.CATALOG_SYNC_MAX_BATCH);
  }
});

test("HTTP 422 bisects the chunk and isolates the single bad draft", async () => {
  const drafts = Array.from({ length: 5 }, (_, index) =>
    draft(`prod-${index}`, { name: `منتج ${index}` }),
  );
  const store = installStorage();
  store.set(LS_KEY, JSON.stringify(drafts));

  const requests = installFetch((body) => {
    const bad = body.drafts.some((item) => item.clientProductId === "prod-2");
    if (bad) {
      return response(422, {
        error: "drafts.2.name: اسم المنتج غير صالح.",
        code: "VALIDATION",
      });
    }
    return response(200, {
      results: body.drafts.map((item) => ({
        clientProductId: item.clientProductId,
        status: "synced",
      })),
    });
  });

  const outcome = await queue.flushDrafts();

  assert.equal(outcome.synced, 4);
  assert.equal(outcome.failed, 1);
  assert.equal(outcome.remaining, 1);
  assert.ok(requests.some((request) => request.body.drafts.length > 1));
  const badRequests = requests.filter((request) =>
    request.body.drafts.some((item) => item.clientProductId === "prod-2"),
  );
  assert.ok(badRequests.some((request) => request.body.drafts.length === 1));

  const remaining = storedDrafts(store);
  assert.deepEqual(
    remaining.map((item) => item.clientProductId),
    ["prod-2"],
  );
  assert.equal(remaining[0].attempts, 1);
  assert.equal(remaining[0].lastError, "drafts.2.name: اسم المنتج غير صالح.");
});

test("a failed draft increments attempts exactly once per flush despite bisect", async () => {
  const drafts = Array.from({ length: 8 }, (_, index) =>
    draft(`prod-${index}`),
  );
  const store = installStorage();
  store.set(LS_KEY, JSON.stringify(drafts));

  installFetch((body) => {
    const bad = body.drafts.some((item) => item.clientProductId === "prod-7");
    if (bad) return response(422, { error: "drafts: malformed" });
    return response(200, {
      results: body.drafts.map((item) => ({
        clientProductId: item.clientProductId,
        status: "synced",
      })),
    });
  });

  const first = await queue.flushDrafts();
  assert.equal(first.synced, 7);
  assert.equal(first.failed, 1);
  assert.equal(first.remaining, 1);
  assert.equal(storedDrafts(store)[0].attempts, 1);

  const second = await queue.flushDrafts();
  assert.equal(second.synced, 0);
  assert.equal(second.failed, 1);
  assert.equal(storedDrafts(store)[0].attempts, 2);
});

test("duplicate results remove drafts and preserve exact clientProductIds", async () => {
  const drafts = [
    draft("prod-fixed-1"),
    draft("prod-fixed-2"),
  ];
  const store = installStorage();
  store.set(LS_KEY, JSON.stringify(drafts));

  const requests = installFetch((body) => {
    assert.deepEqual(
      body.drafts.map((item) => item.clientProductId),
      ["prod-fixed-1", "prod-fixed-2"],
    );
    return response(200, {
      results: [
        { clientProductId: "prod-fixed-1", status: "duplicate" },
        { clientProductId: "prod-fixed-2", status: "synced" },
      ],
    });
  });

  const outcome = await queue.flushDrafts();

  assert.equal(requests.length, 1);
  assert.equal(outcome.synced, 2);
  assert.equal(outcome.failed, 0);
  assert.equal(outcome.remaining, 0);
  assert.deepEqual(storedDrafts(store), []);
});
