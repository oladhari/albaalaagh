import { createHash } from "node:crypto";
import { compactUuid } from "./public-urls";

type Kind = "news" | "articles";

export function shareImageFile(id: string, cover: string | null) {
  const version = createHash("sha256").update(cover || "default").digest("hex").slice(0, 12);
  return `${compactUuid(id)}-${version}.jpg`;
}

// Use the same public cover for every crawler. Never put the full headline or
// an upstream URL in the preview path. A new cover gets a new cache key.
export function shareImage(kind: Kind, id: string, cover: string | null, title: string) {
  const url = `https://www.albaalaagh.com/share/${kind}/${shareImageFile(id, cover)}`;
  return { url, type: "image/jpeg", width: 1280, height: 720, alt: title };
}

export function shareDescription(excerpt: string | null, title: string) {
  const text = excerpt?.trim() || title;
  return text.length <= 180 ? text : text.slice(0, 180).replace(/\s+\S*$/, "") + "…";
}
