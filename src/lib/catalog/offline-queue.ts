"use client";

import {
  deleteDraft,
  putDraft,
  readDrafts,
} from "@/lib/catalog/draft-storage";
import type {
  CatalogDraft,
  CatalogDraftPayload,
  DraftFlushOutcome,
} from "@/lib/catalog/draft-types";
import { createClientId } from "@/lib/catalog/sku";
import { CATALOG_SYNC_MAX_BATCH } from "@/lib/schemas/catalog";

export type {
  CatalogDraft,
  CatalogDraftPayload,
  DraftFlushOutcome,
} from "@/lib/catalog/draft-types";
export { readDrafts, deleteDraft as removeDraft } from "@/lib/catalog/draft-storage";

/** Client-side chunk size: safely below the server validation cap. */
export const CATALOG_SYNC_CHUNK_SIZE = Math.min(50, CATALOG_SYNC_MAX_BATCH);

/**
 * Catalog offline draft queue — Tier 4 (data access).
 *
 * Strategy (mirrors the visit queue so field reps only learn one mental model):
 *  1. Every saved product lands here first, online or offline. The server is
 *     never the first write, so a dropped connection cannot lose a draft.
 *  2. Drafts persist indefinitely until the rep explicitly uploads them; see
 *     `use-draft-queue.ts`, which intentionally has no timers or listeners.
 *  3. `clientProductId` is generated on the client and echoed by the server,
 *     which makes batch replays idempotent.
 *  4. Sync is manual-only: entries are removed only when the rep presses the
 *     upload button and the server reports `synced` or `duplicate`; failures
 *     stay queued with attempt count + last error.
 *  5. Uploads are sent in sequential chunks because the API rejects batches
 *     above 100 drafts; a chunk rejected as a whole (HTTP 422) is bisected so
 *     one malformed draft cannot block the valid ones.
 *
 * Callers pass fully hydrated payloads. Names and SKUs are generated in the
 * business layer, never here.
 */

export async function enqueueDraft(
  payload: CatalogDraftPayload,
): Promise<CatalogDraft> {
  const item: CatalogDraft = {
    clientProductId: createClientId(),
    payload,
    queuedAt: new Date().toISOString(),
    attempts: 0,
    lastError: null,
  };

  await putDraft(item);
  return item;
}

/** Writes many hydrated products in one pass, preserving input order. */
export async function enqueueDrafts(
  payloads: CatalogDraftPayload[],
): Promise<CatalogDraft[]> {
  const items: CatalogDraft[] = [];
  for (const payload of payloads) {
    items.push(await enqueueDraft(payload));
  }
  return items;
}

async function markDraftFailure(
  clientProductId: string,
  message: string,
): Promise<void> {
  const items = await readDrafts();
  const existing = items.find(
    (item) => item.clientProductId === clientProductId,
  );
  if (!existing) return;
  await putDraft({
    ...existing,
    attempts: existing.attempts + 1,
    lastError: message,
  });
}

type SyncResult = {
  clientProductId: string | null;
  status: "synced" | "duplicate" | "failed";
  error?: string;
};

type SyncResponse = {
  results?: SyncResult[];
  error?: string;
};

type FlushState = {
  /** Draft ids already failed in this flush, so attempts increments once. */
  counted: Set<string>;
  synced: number;
  failed: number;
};

function chunkDrafts(drafts: CatalogDraft[]): CatalogDraft[][] {
  const chunks: CatalogDraft[][] = [];
  for (let index = 0; index < drafts.length; index += CATALOG_SYNC_CHUNK_SIZE) {
    chunks.push(drafts.slice(index, index + CATALOG_SYNC_CHUNK_SIZE));
  }
  return chunks;
}

/**
 * Counts and records one failure per draft per flush. A draft already marked
 * in this flush is ignored, so bisect retries never burn extra attempts.
 */
async function recordFailure(
  state: FlushState,
  clientProductId: string,
  message: string,
): Promise<void> {
  if (state.counted.has(clientProductId)) return;
  state.counted.add(clientProductId);
  state.failed += 1;
  await markDraftFailure(clientProductId, message);
}

async function sendChunk(
  chunk: CatalogDraft[],
): Promise<{ response: Response | null; payload: SyncResponse | null }> {
  let response: Response;
  try {
    response = await fetch("/api/catalog/products/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        drafts: chunk.map((item) => ({
          clientProductId: item.clientProductId,
          ...item.payload,
        })),
      }),
    });
  } catch {
    return { response: null, payload: null };
  }

  let payload: SyncResponse | null = null;
  try {
    payload = (await response.json()) as SyncResponse;
  } catch {
    payload = null;
  }
  return { response, payload };
}

async function handleChunk(
  chunk: CatalogDraft[],
  state: FlushState,
): Promise<void> {
  const { response, payload } = await sendChunk(chunk);

  // Network failure: keep drafts queued, do not burn an attempt.
  if (!response) return;

  if (!response.ok) {
    const message = payload?.error ?? "sync failed";
    if (response.status === 422 && chunk.length > 1) {
      // Zod rejects the whole chunk when one draft is malformed. Bisect down
      // to single drafts so only the invalid ones stay queued.
      const half = Math.ceil(chunk.length / 2);
      await handleChunk(chunk.slice(0, half), state);
      await handleChunk(chunk.slice(half), state);
      return;
    }
    for (const item of chunk) {
      await recordFailure(state, item.clientProductId, message);
    }
    return;
  }

  const byId = new Map(
    (payload?.results ?? []).map((result) => [
      result.clientProductId ?? "",
      result,
    ]),
  );

  for (const item of chunk) {
    const result = byId.get(item.clientProductId);
    if (!result) {
      await recordFailure(state, item.clientProductId, "sync failed");
      continue;
    }
    if (result.status === "synced" || result.status === "duplicate") {
      state.synced += 1;
      await deleteDraft(item.clientProductId);
    } else {
      await recordFailure(
        state,
        item.clientProductId,
        result.error ?? "sync failed",
      );
    }
  }
}

export async function flushDrafts(): Promise<DraftFlushOutcome> {
  const pending = await readDrafts();
  if (pending.length === 0) {
    return { synced: 0, failed: 0, remaining: 0 };
  }

  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return { synced: 0, failed: 0, remaining: pending.length };
  }

  // Drafts queued before the category became mandatory cannot be uploaded.
  // They are flagged locally instead of poisoning the whole batch, because one
  // invalid draft must never block the rep's other work.
  const sendable: CatalogDraft[] = [];
  const state: FlushState = {
    counted: new Set(),
    synced: 0,
    failed: 0,
  };
  for (const item of pending) {
    if (!item.payload.categoryId) {
      await recordFailure(
        state,
        item.clientProductId,
        "التصنيف مطلوب — أعد إدخال المسودة بتصنيف صحيح.",
      );
      continue;
    }
    sendable.push(item);
  }

  if (sendable.length === 0) {
    return { synced: 0, failed: state.failed, remaining: pending.length };
  }

  for (const chunk of chunkDrafts(sendable)) {
    await handleChunk(chunk, state);
  }

  const remaining = (await readDrafts()).length;
  return { synced: state.synced, failed: state.failed, remaining };
}
