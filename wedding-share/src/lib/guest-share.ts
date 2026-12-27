export function parseIsPrivate(value: unknown): boolean {
  return value === true || value === "true" || value === "1" || value === "private";
}

export function guestShareError(input: {
  guestName: string;
  message: string | null;
  isPrivate: boolean;
  hasMedia: boolean;
}): string | null {
  if (!input.guestName) return "Please enter your name before sharing.";
  if (!input.isPrivate && !input.message) {
    return "Please add a heartfelt message for contest entries.";
  }
  if (!input.isPrivate && !input.hasMedia) {
    return "Please share a photo or video for contest entries.";
  }
  if (input.isPrivate && !input.message && !input.hasMedia) {
    return "Please add a message or a photo.";
  }
  return null;
}
