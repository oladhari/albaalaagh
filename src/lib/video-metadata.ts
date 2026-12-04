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
  const normalize = (text: string) => cleanVideoDescription(text).replace(/\s+/g, " ");
  const normalizedTitle = normalize(title);
  const paragraphs = cleanVideoDescription(description ?? "").split(/\n\s*\n/);
  const first = paragraphs
    .map((paragraph) => paragraph.split(/\n/).map(normalize)
      .filter((line) => line && line !== normalizedTitle && !/^(?:#|https?:\/\/)/i.test(line))
      .join(" "))
    .find(Boolean);

  return first?.slice(0, 250).trim() || normalizedTitle;
}

export function videoEmbedUrl(url: string): string | undefined {
  const id = url.match(/[?&]v=([^&]+)/)?.[1];
  return id ? `https://www.youtube.com/embed/${id}?rel=0` : undefined;
}

export function videoThumbnailUrl(url: string | null): string | undefined {
  return url?.trim() || undefined;
}
