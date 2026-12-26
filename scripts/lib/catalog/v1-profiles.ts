/** Builds missing V1 merchant profile rows from V1 task records. */

import {
  firstText,
  text,
  toIso,
  type JsonObject,
} from "./product-values";
import type { V1Bundle } from "./v1-inserts";

export type ProfileInsert = {
  merchant_id: string;
  actual_address: string;
  facebook_url: string;
  instagram_url: string;
  drive_folder_url: string;
  app_published: boolean;
  vip_menu: boolean;
  updated_by: null;
  updated_at?: string;
};

export function planProfileBackfills(
  v1: V1Bundle,
  liveProfiles: ReadonlySet<string>,
  targetMerchantIds: Iterable<string>,
  phantom: ReadonlyMap<string, string>,
): ProfileInsert[] {
  const tasksByTarget = new Map<string, JsonObject[]>();
  for (const task of v1.tasks) {
    const sourceId = text(task.merchantId).trim();
    if (!sourceId) continue;
    const target = phantom.get(sourceId) ?? sourceId;
    const bucket = tasksByTarget.get(target) ?? [];
    bucket.push(task);
    tasksByTarget.set(target, bucket);
  }
  const profiles: ProfileInsert[] = [];
  for (const merchantId of new Set(targetMerchantIds)) {
    if (liveProfiles.has(merchantId)) continue;
    const tasks = [...(tasksByTarget.get(merchantId) ?? [])].sort((left, right) =>
      (toIso(right.updatedAt) ?? "").localeCompare(toIso(left.updatedAt) ?? ""),
    );
    const pick = (key: string) =>
      firstText(...tasks.map((task) => task[key]));
    const updatedAt = tasks
      .map((task) => toIso(task.updatedAt))
      .filter((value): value is string => Boolean(value))
      .sort()
      .at(-1);
    const profile: ProfileInsert = {
      merchant_id: merchantId,
      actual_address: pick("address") || "غير مسجل",
      facebook_url: pick("fbPage"),
      instagram_url: pick("insta"),
      drive_folder_url: pick("driveFolderLink"),
      app_published: false,
      vip_menu: tasks.some((task) => task.vipPreContract === true),
      updated_by: null,
    };
    if (updatedAt) profile.updated_at = updatedAt;
    profiles.push(profile);
  }
  return profiles;
}
