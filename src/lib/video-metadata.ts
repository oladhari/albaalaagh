export const VIDEO_SITE_URL = "https://www.albaalaagh.com";
export const VIDEO_SITEMAP_PATH = "/video-sitemap.xml.gz";

export function cleanVideoDescription(raw: string): string {
  return raw
    .replace(/�/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function videoDescription(description: string | null, title: string): string {
  const first = cleanVideoDescription(description ?? "").split("\n\n")[0];
  return first.replace(/\s+/g, " ").slice(0, 250).trim() || title;
}

export function videoEmbedUrl(url: string): string | undefined {
  const id = url.match(/[?&]v=([^&]+)/)?.[1];
  return id ? `https://www.youtube.com/embed/${id}?rel=0` : undefined;
}

export function videoThumbnailUrl(url: string | null): string | undefined {
  return url?.trim() || undefined;
}
