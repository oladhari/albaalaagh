import { unstable_cache } from "next/cache";
import { DomUtils, parseDocument } from "htmlparser2";
import { episodeSourceId } from "./playlist-episodes";
import { PROGRAMME_ARTICLE_CATEGORY, programmeArticlePath } from "./programme-articles";
import { readProgrammeSource } from "./programme-source";
import { videoPath } from "./public-urls";
import { supabaseAdmin } from "./supabase";

export function programmeArticleEpisodeId(content: string) {
  const source = readProgrammeSource(content);
  if (source) return episodeSourceId(source.videoUrl);

  const players = DomUtils.findAll(node => node.name === "iframe", parseDocument(content).children);
  if (players.length !== 1) return null;
  const url = players[0].attribs.src;
  if (!url || !URL.canParse(url)) return null;
  const player = new URL(url);
  if (!["https://www.youtube.com", "https://www.youtube-nocookie.com"].includes(player.origin)) return null;
  return player.pathname.match(/^\/embed\/([\w-]{11})$/)?.[1] ?? null;
}

export async function getPublicProgrammeEpisodeLinks(episodeIds: (string | null)[]) {
  const ids = [...new Set(episodeIds.filter((id): id is string => id != null && /^[\w-]{11}$/.test(id)))];
  const links = new Map<string, string>();
  if (!ids.length) return links;

  const urls = ids.flatMap(id => [
    `https://www.youtube.com/watch?v=${id}`,
    `https://youtube.com/watch?v=${id}`,
    `https://youtu.be/${id}`,
    `https://www.youtube.com/live/${id}`,
    `https://media.albaalaagh.com/videos/${id}.mp4`,
  ]);
  const { data } = await supabaseAdmin.from("site_videos")
    .select("id,video_url,youtube_video_id")
    .eq("published", true)
    .in("video_type", ["live", "interview"])
    .lte("published_at", new Date().toISOString())
    .or(`youtube_video_id.in.(${ids.join(",")}),video_url.in.(${urls.map(url => `"${url}"`).join(",")})`);

  for (const id of ids) {
    const matches = data?.filter(row => {
      const urlId = episodeSourceId(row.video_url);
      return (urlId === id && (!row.youtube_video_id || row.youtube_video_id === id)) ||
        (row.youtube_video_id === id && (!urlId || urlId === id));
    }) ?? [];
    const [episode] = matches;
    if (matches.length === 1) links.set(id, videoPath(episode.id));
  }
  return links;
}

export async function getWatchProgrammeArticle(episodeId: string | null) {
  if (!episodeId || !/^[\w-]{11}$/.test(episodeId)) return undefined;
  const escapedId = episodeId.replaceAll("_", "\\_");
  const { data } = await supabaseAdmin.from("articles")
    .select("id,slug,title,excerpt,content")
    .eq("category", PROGRAMME_ARTICLE_CATEGORY)
    .eq("status", "published")
    .eq("published", true)
    .like("content", `%/embed/${escapedId}%`)
    .order("published_at", { ascending: false, nullsFirst: false })
    .order("id");
  return data?.find(article => article.content && programmeArticleEpisodeId(article.content) === episodeId);
}


// Archive listings need only the public article path, not the article body.
export const getArchiveProgrammeReadings = unstable_cache(async () => {
  const { data } = await supabaseAdmin.from("articles")
    .select("id,slug,content")
    .eq("category", PROGRAMME_ARTICLE_CATEGORY)
    .eq("status", "published")
    .eq("published", true)
    .lte("published_at", new Date().toISOString())
    .order("published_at", { ascending: false })
    .order("id")
    .limit(100);
  const readings = new Map<string, string>();
  for (const article of data ?? []) {
    const id = article.content ? programmeArticleEpisodeId(article.content) : null;
    if (id && !readings.has(id)) readings.set(id, programmeArticlePath(article));
  }
  return Object.fromEntries(readings);
}, ["archive-programme-readings"], { revalidate: 120 });
