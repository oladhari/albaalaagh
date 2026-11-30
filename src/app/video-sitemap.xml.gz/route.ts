import { gzipSync } from "node:zlib";
import { videoPath } from "@/lib/public-urls";
import { supabaseAdmin } from "@/lib/supabase";
import { VIDEO_SITE_URL, videoDescription, videoEmbedUrl, videoThumbnailUrl } from "@/lib/video-metadata";

export const revalidate = 3600;
export const dynamic = "force-static";

const PAGE_SIZE = 1000;

function escapeXml(value: string): string {
  return value
    .replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

export async function GET() {
  const entries = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:video="http://www.google.com/schemas/sitemap-video/1.1">',
  ];

  let lastId: string | undefined;
  for (;;) {
    let query = supabaseAdmin.from("site_videos")
      .select("id,title,description,video_url,thumbnail_url,published_at")
      .eq("published", true)
      .order("id", { ascending: true })
      .limit(PAGE_SIZE);
    if (lastId) query = query.gt("id", lastId);
    const { data: videos, error } = await query;
    if (error) throw new Error(`Unable to build video sitemap: ${error.message}`);

    for (const video of videos) {
      const thumbnail = videoThumbnailUrl(video.thumbnail_url);
      if (!thumbnail || !video.title.trim()) continue;

      const embedUrl = videoEmbedUrl(video.video_url);
      const mediaTag = embedUrl ? "video:player_loc" : "video:content_loc";
      const publicationDate = video.published_at
        ? `<video:publication_date>${new Date(video.published_at).toISOString()}</video:publication_date>`
        : "";
      entries.push([
        "<url>",
        `<loc>${VIDEO_SITE_URL}${videoPath(video.id)}</loc>`,
        "<video:video>",
        `<video:thumbnail_loc>${escapeXml(thumbnail)}</video:thumbnail_loc>`,
        `<video:title>${escapeXml(video.title)}</video:title>`,
        `<video:description>${escapeXml(videoDescription(video.description, video.title).slice(0, 2048))}</video:description>`,
        `<${mediaTag}>${escapeXml(embedUrl ?? video.video_url)}</${mediaTag}>`,
        publicationDate,
        "</video:video>",
        "</url>",
      ].join("\n"));
    }

    if (videos.length < PAGE_SIZE) break;
    lastId = videos[PAGE_SIZE - 1].id;
  }

  entries.push("</urlset>");
  return new Response(new Uint8Array(gzipSync(entries.join("\n"))), {
    headers: { "Content-Type": "application/gzip" },
  });
}
