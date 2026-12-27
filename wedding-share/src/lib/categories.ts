export const PHOTO_CATEGORIES = [
  { id: "happiest_table", label: "Happiest Table / Group Selfie" },
  { id: "funniest_candid", label: "Funniest / Most Candid" },
  { id: "best_dressed", label: "Best Dressed / Glam" },
] as const;

export type PhotoCategory = (typeof PHOTO_CATEGORIES)[number]["id"];
export type UploadStatus = "pending" | "shortlisted" | "hidden";

export const UPLOAD_STATUSES: UploadStatus[] = ["pending", "shortlisted", "hidden"];
export const MAX_FINALISTS = 3;

export function isPhotoCategory(value: string): value is PhotoCategory {
  return PHOTO_CATEGORIES.some((item) => item.id === value);
}

export function isUploadStatus(value: string): value is UploadStatus {
  return UPLOAD_STATUSES.includes(value as UploadStatus);
}

export function categoryLabel(value: string | null | undefined): string {
  return PHOTO_CATEGORIES.find((item) => item.id === value)?.label ?? "Uncategorized";
}
