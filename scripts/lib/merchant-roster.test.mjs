import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";

import { loadTsModule, projectRoot } from "./load-ts.mjs";

const roster = loadTsModule(
  path.join(projectRoot, "src/lib/operations/merchant-roster.ts"),
);

/**
 * The import roster picks one merchant per name. When a name was entered twice
 * (a stale zero-rate duplicate next to the signed contract) the canonical row
 * must win, or the order — and its commission — posts to the wrong counterparty.
 */

function merchant(overrides) {
  return {
    id: "KJ-DUPLICATE",
    name: "شابلن",
    contract_state: "no_agreement",
    agreed_commission: null,
    target_commission: 0,
    normalized_name: "",
    ...overrides,
  };
}

test("a signed contract beats a stale zero-rate duplicate", () => {
  const map = roster.buildMerchantRoster([
    merchant({ id: "KJ-DQVQW4" }),
    merchant({
      id: "KJ-XVRT4Q",
      contract_state: "signed_contract",
      agreed_commission: 15,
      target_commission: 15,
      normalized_name: "شابلن",
    }),
  ]);
  assert.equal(map.get("شابلن"), "KJ-XVRT4Q");
  assert.equal(map.size, 1);
});

test("order-independence: the duplicate first never steals the key", () => {
  const canonical = merchant({
    id: "KJ-XVRT4Q",
    contract_state: "signed_contract",
    agreed_commission: 15,
    target_commission: 15,
    normalized_name: "شابلن",
  });
  const duplicate = merchant({ id: "KJ-J5R4DA" });
  const forward = roster.buildMerchantRoster([canonical, duplicate]);
  const backward = roster.buildMerchantRoster([duplicate, canonical]);
  assert.equal(forward.get("شابلن"), "KJ-XVRT4Q");
  assert.equal(backward.get("شابلن"), "KJ-XVRT4Q");
});

test("a negotiated rate (agreed) outranks a bare target", () => {
  const map = roster.buildMerchantRoster([
    merchant({ id: "KJ-TARGET", target_commission: 10, normalized_name: "شابلن" }),
    merchant({ id: "KJ-AGREED", agreed_commission: 12, target_commission: 12, normalized_name: "شابلن" }),
  ]);
  assert.equal(map.get("شابلن"), "KJ-AGREED");
});

test("Arabic spelling variants collapse to one key", () => {
  const map = roster.buildMerchantRoster([
    merchant({ id: "KJ-A", name: "كافيه روما" }),
    merchant({ id: "KJ-B", name: "كافية روما", contract_state: "signed_contract", agreed_commission: 10 }),
  ]);
  assert.equal(map.size, 1);
  assert.equal(map.get("كافيه روما"), "KJ-B");
});

test("distinct names stay distinct", () => {
  const map = roster.buildMerchantRoster([
    merchant({ id: "KJ-A", name: "شابلن" }),
    merchant({ id: "KJ-B", name: "كشري هند" }),
  ]);
  assert.equal(map.get("شابلن"), "KJ-A");
  assert.equal(map.get("كشري هند"), "KJ-B");
  assert.equal(map.size, 2);
});
