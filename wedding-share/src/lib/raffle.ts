import { randomInt } from "node:crypto";
import type { UploadMeta } from "./album";

export function isRaffleEligible(item: UploadMeta): boolean {
  return item.kind !== "note" && item.status !== "hidden" && item.is_private !== true;
}

export function pickRaffleWinner<T>(entries: T[]): T {
  if (entries.length === 0) {
    throw new Error("No eligible contest entries.");
  }
  return entries[randomInt(entries.length)] as T;
}
