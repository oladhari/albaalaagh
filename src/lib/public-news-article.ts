import { cache } from "react";
import { supabase } from "@/lib/supabase";
import { expandCompactUuid, isDashedUuid } from "@/lib/public-urls";

// Historical links generated before news permalinks were standardized.
const LEGACY_PREFIXES_WITHOUT_TRAILING_DASH = new Set([
  "alahtlal-ykhttf",
  "alnaeb-alsabq",
  "astshhad-tbyb",
  "aatqal-almfkr",
]);

export const getPublicNewsArticle = cache(async (slugOrId: string) => {
  const expandedId = expandCompactUuid(slugOrId);
  const isUuid = isDashedUuid(expandedId);
  const publishedReports = () => supabase
    .from("news")
    .select("*, news_citations(*)")
    .eq("status", "approved")
    .eq("source", "البلاغ");

  const exact = publishedReports();
  const { data } = await (isUuid
    ? exact.or(`id.eq.${expandedId},slug.eq.${slugOrId}`)
    : exact.eq("slug", slugOrId)).single();
  if (data) return data;

  const prefix = slugOrId.replace(/-+$/, "");
  if (!prefix || (prefix === slugOrId && !LEGACY_PREFIXES_WITHOUT_TRAILING_DASH.has(prefix))) return null;

  const escapedPrefix = prefix.replace(/[\\%_]/g, "\\$&");
  const { data: prefixMatches } = await publishedReports()
    .like("slug", `${escapedPrefix}-%`)
    .limit(2);

  return prefixMatches?.length === 1 ? prefixMatches[0] : null;
});
