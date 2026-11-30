import { DomUtils, parseDocument } from "htmlparser2";
import { episodeSourceId } from "./playlist-episodes";
import { PROGRAMME_ARTICLE_CATEGORY } from "./programme-articles";
import { readProgrammeSource } from "./programme-source";
import { supabaseAdmin } from "./supabase";

function matchesEpisode(content: string, episodeId: string) {
  const source = readProgrammeSource(content);
  if (source) return episodeSourceId(source.videoUrl) === episodeId;

  const players = DomUtils.findAll(node => node.name === "iframe", parseDocument(content).children);
  if (players.length !== 1) return false;
  const url = players[0].attribs.src;
  if (!url || !URL.canParse(url)) return false;
  const player = new URL(url);
  return ["https://www.youtube.com", "https://www.youtube-nocookie.com"].includes(player.origin)
    && player.pathname === `/embed/${episodeId}`;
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
  return data?.find(article => article.content && matchesEpisode(article.content, episodeId));
}
