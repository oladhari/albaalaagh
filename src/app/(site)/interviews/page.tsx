import { getArchiveProgrammeReadings } from "@/lib/watch-programme-article";
import { deduplicatePlaylistEpisodes, episodeSourceId } from "@/lib/playlist-episodes";
import { Suspense } from "react";
import { headers } from "next/headers";
import { supabaseAdmin } from "@/lib/supabase";
import { SHORTS_PLAYLIST_IDS } from "@/lib/shorts-playlists";
import { isRateLimited } from "@/lib/rate-limit";
import SectionHeader from "@/components/ui/SectionHeader";
import InterviewsClient from "./InterviewsClient";
import {
  RAMADAN_ARCHIVE, archiveNavigation, archivePlaylistFilters, archivePlaylistName,
  resolveArchivePlaylist, sortRamadanArchive,
} from "./archive";

export const revalidate = 60;

export const metadata = {
  title: "البرامج والحلقات | البلاغ",
  description: "أرشيف كامل لبرامج وحلقات قناة البلاغ",
  alternates: { canonical: "/interviews" },
};

const PAGE_SIZE = 24;

function dateFilter(value: string | undefined) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(value) ? value : null;
}

function searchFilters(q: string | null, playlists: { id: string; name: string }[]) {
  // Search each word across the available metadata. Tokens contain no
  // PostgREST filter syntax, so punctuation and wildcard input stay literal separators.
  const words = [...new Set(q?.toLowerCase().match(/[\p{L}\p{N}\p{M}]+/gu) ?? [])];
  return words.slice(0, 12).map(word => {
    const pattern = `%${word}%`;
    const matchingPlaylists = [...playlists, RAMADAN_ARCHIVE].filter(p =>
      p.name.toLowerCase().includes(word) || archivePlaylistName(p).toLowerCase().includes(word)
    );
    const filters = [`title.ilike.${pattern}`, `description.ilike.${pattern}`, `hashtags.ilike.${pattern}`];
    filters.push(...new Set(matchingPlaylists.flatMap(p => archivePlaylistFilters(p.id, playlists))));
    return filters.join(",");
  });
}

async function getData(
  requestedPlaylistId: string | null,
  page: number,
  q: string | null,
  dateFrom: string | null,
  dateTo: string | null
) {
  const { data: allPlaylists, error: playlistError } = await supabaseAdmin
    .from("playlists")
    .select("id, name")
    .order("display_order", { ascending: true });

  if (playlistError) throw new Error("تعذّر تحميل قوائم البرامج");

  // Clips and Shorts have their own public archive.
  const playlists = (allPlaylists ?? []).filter(p => !SHORTS_PLAYLIST_IDS.includes(p.id));

  const playlistId = resolveArchivePlaylist(requestedPlaylistId, playlists);
  const navigation = archiveNavigation(playlists, playlistId);
  const filters = searchFilters(q, playlists);

  if (playlistId) {
    // Selected programmes show their complete available archive.
    let plQuery = supabaseAdmin
      .from("site_videos")
      .select("id, title, description, video_url, thumbnail_url, published_at, playlist_id, youtube_video_id", { count: "exact" })
      .eq("published", true);
    const programmeFilters = archivePlaylistFilters(playlistId, playlists);
    if (!programmeFilters.length) {
      return { playlists: navigation, playlistId, videos: [], totalCount: 0, page: 1, totalPages: 1 };
    }
    plQuery = plQuery.or(programmeFilters.join(","));
    for (const filter of filters) plQuery = plQuery.or(filter);
    if (dateFrom) plQuery = plQuery.gte("published_at", dateFrom);
    if (dateTo) plQuery = plQuery.lte("published_at", `${dateTo}T23:59:59`);

    const ordered = plQuery.order("published_at", { ascending: false, nullsFirst: false })
      .order("created_at", { ascending: false }).order("id", { ascending: true });
    const rows = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await ordered.range(from, from + 999);
      if (error) throw new Error("تعذّر تحميل حلقات البرنامج");
      rows.push(...(data ?? []));
      if ((data?.length ?? 0) < 1000) break;
    }
    const archive = deduplicatePlaylistEpisodes(rows);
    const orderedArchive = playlistId === RAMADAN_ARCHIVE.id ? sortRamadanArchive(archive, playlists) : archive;
    const videos = orderedArchive.map(video => ({
      ...video, description: video.description?.slice(0, 300) ?? null,
    }));
    return { playlists: navigation, playlistId, videos, totalCount: videos.length, page: 1, totalPages: 1 };
  }

  const from = (page - 1) * PAGE_SIZE;
  const to   = from + PAGE_SIZE - 1;

  let query = supabaseAdmin
    .from("site_videos")
    .select("id, title, description, video_url, thumbnail_url, published_at, playlist_id, youtube_video_id", { count: "exact" })
    .eq("published", true)
    .not("playlist_id", "is", null);
  for (const filter of filters) query = query.or(filter);
  if (dateFrom) query = query.gte("published_at", dateFrom);
  if (dateTo) query = query.lte("published_at", `${dateTo}T23:59:59`);

  // Exclude clips/shorts playlists
  for (const id of SHORTS_PLAYLIST_IDS) {
    query = query.neq("playlist_id", id);
  }

  const { data: videos, count, error } = await query
    .order("published_at", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false })
    .order("id", { ascending: true })
    .range(from, to);
  if (error) throw new Error("تعذّر تحميل حلقات الأرشيف");

  const totalPages = Math.ceil((count ?? 0) / PAGE_SIZE);

  return { playlists: navigation, playlistId, videos: (videos ?? []).map(video => ({
    ...video, description: video.description?.slice(0, 300) ?? null,
  })), totalCount: count ?? 0, page, totalPages };
}

export default async function InterviewsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const param = (key: string) => typeof params[key] === "string" ? params[key] : undefined;
  const playlist = param("playlist");
  const requestedPlaylistId = playlist === RAMADAN_ARCHIVE.id || (playlist && /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(playlist))
    ? playlist ?? null : null;
  const page = Math.max(1, parseInt(param("page") ?? "1", 10) || 1);
  const q = param("q")?.trim().slice(0, 160) || null;
  const dateFrom = dateFilter(param("from"));
  const dateTo = dateFilter(param("to"));

  const hdrs = await headers();
  const ip = hdrs.get("x-forwarded-for")?.split(",")[0]?.trim() || hdrs.get("x-real-ip") || "unknown";
  // 60 requests/min/IP: comfortably covers real browsing + debounced search typing,
  // blocks scripted flooding of the count-exact query behind every filter change.
  const limited = isRateLimited(`interviews-page:${ip}`, 60, 60_000);

  const { playlists, playlistId, videos, totalCount, totalPages } = limited
    ? { playlists: [], playlistId: null, videos: [], totalCount: 0, totalPages: 1 }
    : await getData(requestedPlaylistId, page, q, dateFrom, dateTo);

  const readings = videos.length ? await getArchiveProgrammeReadings() : {};
  const episodes = videos.map(({ youtube_video_id, ...video }) => {
    const urlId = episodeSourceId(video.video_url);
    const id = youtube_video_id && urlId && youtube_video_id !== urlId ? null : youtube_video_id || urlId;
    return { ...video, readingHref: id && Object.hasOwn(readings, id) ? readings[id] : undefined };
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10" dir="rtl">
      <SectionHeader
        as="h1"
        title="البرامج والحلقات"
        subtitle="أرشيف حلقات قناة البلاغ"
      />

      {limited ? (
        <div
          className="rounded-2xl p-12 text-center"
          style={{ background: "var(--color-bg-card)", border: "1px solid var(--color-border)" }}
        >
          <p className="text-sm" style={{ color: "var(--color-text-muted)" }}>
            عدد كبير من الطلبات، الرجاء المحاولة بعد قليل.
          </p>
        </div>
      ) : (
        <Suspense>
          <InterviewsClient
            videos={episodes}
            playlists={playlists}
            activePlaylistId={playlistId}
            totalCount={totalCount}
            page={page}
            totalPages={totalPages}
            q={q}
            dateFrom={dateFrom}
            dateTo={dateTo}
          />
        </Suspense>
      )}
    </div>
  );
}
