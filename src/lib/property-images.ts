import { MAX_GALLERY_IMAGES } from "./image-upload";

export function validPropertyImages(images: unknown): images is string[] {
  if (!Array.isArray(images) || images.length > MAX_GALLERY_IMAGES) return false;
  return images.every((value: unknown) => {
    if (typeof value !== "string" || value.length > 2048) return false;
    try {
      return ["https:", "http:"].includes(new URL(value).protocol);
    } catch {
      return false;
    }
  });
}

export function ownedPropertyImagePath(url: string, userId: string): string | undefined {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "") +
    "/storage/v1/object/public/property-images/";
  if (!url.startsWith(base + userId + "/")) return;
  const path = url.slice(base.length);
  if (path.split("/").length === 2 && !/[?#]/.test(path)) return path;
}
