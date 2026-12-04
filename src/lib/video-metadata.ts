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
    .map((paragraph) => {
      // Guest credits and biographies are often grouped before the episode synopsis.
      if (/^(?:👤\s*ضيف(?:ة)? الحلقة|ضيف(?:ة)? الحلقة\s*[:：])/.test(paragraph.trimStart())) return "";
      return paragraph.split("\n").map(normalize)
        .map(line => line.replace(/^[\p{Extended_Pictographic}\uFE0F\u200D\s]+/u, ""))
        .filter((line, index, lines) => line && line !== normalizedTitle
          && !isCreditOrPromotion(line) && !isStandaloneCredit(lines[index - 1] ?? ""))
        .join(" ");
    })
    .find(Boolean);

  if (!first) return normalizedTitle;
  if (first.length <= 250) return first;
  const cutoff = first.lastIndexOf(" ", 249);
  return `${first.slice(0, cutoff > 0 ? cutoff : 249).trimEnd()}…`;
}

function isStandaloneCredit(line: string): boolean {
  return /^(?:[إا]عداد(?:\s+و\s*تقديم)?|تقديم)\s*[:：]?$/.test(line);
}

function isCreditOrPromotion(line: string): boolean {
  return isStandaloneCredit(line)
    || /^(?:#|https?:\/\/|[إا]عداد\s+و?\s*تقديم|(?:موعد|تاريخ) البث|بث مباشر على|على قناة البلاغ الرقمية|كونوا في الموعد|تابعوا الحلقة|الساعة\s+\d|\d{1,2}:\d{2}|(?:الاثنين|الإثنين|الثلاثاء|الأربعاء|الخميس|الجمعة|السبت|الأحد)\s+\d)/iu.test(line);
}

export function videoEmbedUrl(url: string): string | undefined {
  const id = url.match(/[?&]v=([^&]+)/)?.[1];
  return id ? `https://www.youtube.com/embed/${id}?rel=0` : undefined;
}

export function videoThumbnailUrl(url: string | null): string | undefined {
  return url?.trim() || undefined;
}
