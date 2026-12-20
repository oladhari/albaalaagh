"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import SiteVideoCard from "@/components/ui/SiteVideoCard";
import { FEATURED_PROGRAMMES, RAMADAN_ARCHIVE } from "./archive";

interface Playlist { id: string; name: string; }
interface SiteVideo {
  id: string;
  title: string;
  description: string | null;
  video_url: string;
  thumbnail_url: string | null;
  published_at: string | null;
  playlist_id: string | null;
  readingHref?: string;
}

interface Props {
  videos: SiteVideo[];
  playlists: Playlist[];
  activePlaylistId: string | null;
  totalCount: number;
  page: number;
  totalPages: number;
  q: string | null;
  dateFrom: string | null;
  dateTo: string | null;
}

export default function InterviewsClient({
  videos, playlists, activePlaylistId, totalCount, page, totalPages, q, dateFrom, dateTo,
}: Props) {
  const router       = useRouter();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();
  const [searchInput, setSearchInput] = useState(q ?? "");

  const navigate = useCallback((updates: Record<string, string | null>) => {
    const params = new URLSearchParams(searchParams.toString());
    for (const [k, v] of Object.entries(updates)) {
      if (v === null) params.delete(k);
      else params.set(k, v);
    }
    startTransition(() => {
      router.push(`/interviews?${params.toString()}`);
    });
  }, [router, searchParams]);

  // Debounce the search box so we don't push a route change on every keystroke
  useEffect(() => {
    if (searchInput === (q ?? "")) return;
    const timer = setTimeout(() => {
      navigate({ q: searchInput.trim() || null, page: null });
    }, 400);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchInput]);

  const setPlaylist = (id: string | null) =>
    navigate({ playlist: id, page: null });

  const goToPage = (p: number) =>
    navigate({ page: p === 1 ? null : String(p) });

  const setDateFrom = (v: string) => navigate({ from: v || null, page: null });
  const setDateTo   = (v: string) => navigate({ to: v || null, page: null });

  const hasFilters = Boolean(q || dateFrom || dateTo);

  const clearFilters = () => {
    setSearchInput("");
    navigate({ q: null, from: null, to: null, page: null });
  };

  const featured = FEATURED_PROGRAMMES.flatMap(name => playlists.filter(p => p.name === name));
  const featuredIds = new Set(featured.map(p => p.id));
  const otherPlaylists = playlists.filter(p => !featuredIds.has(p.id))
    .sort((a, b) => a.name.localeCompare(b.name, "ar"));
  const otherSelection = otherPlaylists.some(p => p.id === activePlaylistId) ? activePlaylistId : "";
  const videoGroups: { year: string | null; videos: SiteVideo[] }[] = [];

  if (activePlaylistId === RAMADAN_ARCHIVE.id) {
    for (const video of videos) {
      const year = video.published_at?.slice(0, 4) ?? "بلا تاريخ";
      const previous = videoGroups.at(-1);
      if (previous?.year === year) previous.videos.push(video);
      else videoGroups.push({ year, videos: [video] });
    }
  } else {
    videoGroups.push({ year: null, videos });
  }

  return (
    <>
      {/* Search + date filters */}
      <div className="flex flex-wrap items-center gap-3 mb-4" dir="rtl">
        <input
          type="search"
          aria-label="ابحث بالعنوان أو الضيف أو البرنامج أو الموضوع"
          maxLength={160}
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          placeholder="ابحث بالعنوان أو الضيف أو البرنامج أو الموضوع…"
          className="flex-1 min-w-[200px] px-4 py-2 rounded-full text-sm outline-none"
          style={{ background: "rgba(201,168,68,0.08)", color: "var(--color-text)", border: "1px solid rgba(201,168,68,0.3)" }}
        />
        <div className="flex w-full items-center gap-2 sm:w-auto" dir="ltr">
          <input
            type="date"
            aria-label="من تاريخ"
            value={dateFrom ?? ""}
            onChange={(e) => setDateFrom(e.target.value)}
            className="min-w-0 flex-1 rounded-full px-2 py-2 text-sm outline-none sm:flex-none sm:px-3"
            style={{ background: "rgba(201,168,68,0.08)", color: "var(--color-text)", border: "1px solid rgba(201,168,68,0.3)" }}
          />
          <span aria-hidden="true" className="shrink-0 text-sm" style={{ color: "var(--color-text-muted)" }}>→</span>
          <input
            type="date"
            aria-label="إلى تاريخ"
            value={dateTo ?? ""}
            onChange={(e) => setDateTo(e.target.value)}
            className="min-w-0 flex-1 rounded-full px-2 py-2 text-sm outline-none sm:flex-none sm:px-3"
            style={{ background: "rgba(201,168,68,0.08)", color: "var(--color-text)", border: "1px solid rgba(201,168,68,0.3)" }}
          />
        </div>
        {hasFilters && (
          <button
            onClick={clearFilters}
            className="px-4 py-2 rounded-full text-sm font-bold shrink-0"
            style={{ background: "rgba(201,168,68,0.08)", color: "var(--color-gold)", border: "1px solid rgba(201,168,68,0.3)" }}
          >
            مسح الفلاتر
          </button>
        )}
      </div>

      <div className="mb-6 space-y-3" dir="rtl" role="group" aria-label="تصفية حسب البرنامج">
        <div className="flex flex-wrap gap-2">
          {[{ id: null, name: "الكل" }, ...featured].map(p => (
            <button
              key={p.id ?? "all"}
              type="button"
              aria-pressed={activePlaylistId === p.id}
              onClick={() => setPlaylist(p.id)}
              className="px-4 py-1.5 rounded-full text-sm font-bold transition-colors"
              style={{
                background: activePlaylistId === p.id ? "linear-gradient(135deg, #C9A844, #9A7B28)" : "rgba(201,168,68,0.08)",
                color: activePlaylistId === p.id ? "#111008" : "var(--color-gold)",
                border: "1px solid rgba(201,168,68,0.3)",
              }}
            >
              {p.name}
            </button>
          ))}
        </div>
        {otherPlaylists.length > 0 && (
          <select
            aria-label="المزيد من البرامج"
            value={otherSelection ?? ""}
            onChange={event => setPlaylist(event.target.value || null)}
            className="w-full sm:w-auto sm:min-w-60 max-w-full rounded-xl border border-border bg-bg-card px-3 py-2 text-sm text-text"
          >
            <option value="">المزيد من البرامج</option>
            {otherPlaylists.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        )}
      </div>

      {/* Count */}
      <p className="text-xs mb-4" style={{ color: "var(--color-text-muted)" }}>
        {totalCount} حلقة
        {activePlaylistId && ` — ${playlists.find(p => p.id === activePlaylistId)?.name ?? ""}`}
      </p>

      {videos.length === 0 ? (
        <div
          className="rounded-2xl p-12 text-center"
          style={{ background: "var(--color-bg-card)", border: "1px solid var(--color-border)" }}
        >
          <p className="text-sm" style={{ color: "var(--color-text-muted)" }}>
            {hasFilters ? "لا توجد نتائج مطابقة لبحثك" : "لا توجد حلقات بعد في هذا البرنامج"}
          </p>
        </div>
      ) : (
        <div className="space-y-8 transition-opacity duration-200" aria-busy={isPending}
          style={{ opacity: isPending ? 0.4 : 1, pointerEvents: isPending ? "none" : "auto" }}>
          {videoGroups.map(group => (
            <div key={group.year ?? "all"}>
              {group.year && <h2 className="mb-4 border-b border-border pb-2 text-lg font-bold section-gold-ink">{group.year}</h2>}
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {group.videos.map(({ readingHref, ...video }) => (
                  <div key={video.id}>
                    <SiteVideoCard {...video} />
                    {readingHref && (
                      <Link href={readingHref} className="mt-1 inline-flex min-h-11 items-center px-3 text-sm font-semibold text-gold hover:underline">
                        قراءة في الحلقة
                      </Link>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Pagination — only shown when not filtering by playlist */}
      {!activePlaylistId && totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 mt-10" dir="ltr" style={{ opacity: isPending ? 0.5 : 1 }}>
          <button
            onClick={() => goToPage(page - 1)}
            disabled={page <= 1 || isPending}
            className="px-4 py-2 rounded-full text-sm font-bold transition-all disabled:opacity-30"
            style={{ background: "rgba(201,168,68,0.1)", color: "var(--color-gold)", border: "1px solid rgba(201,168,68,0.3)" }}
          >
            ←
          </button>

          {Array.from({ length: totalPages }, (_, i) => i + 1)
            .filter(p => p === 1 || p === totalPages || Math.abs(p - page) <= 2)
            .reduce<(number | "…")[]>((acc, p, idx, arr) => {
              if (idx > 0 && p - (arr[idx - 1] as number) > 1) acc.push("…");
              acc.push(p);
              return acc;
            }, [])
            .map((p, idx) =>
              p === "…" ? (
                <span key={`ellipsis-${idx}`} className="px-2 text-sm" style={{ color: "var(--color-text-muted)" }}>…</span>
              ) : (
                <button
                  key={p}
                  onClick={() => goToPage(p as number)}
                  className="w-9 h-9 rounded-full text-sm font-bold transition-all"
                  style={{
                    background: page === p ? "linear-gradient(135deg, #C9A844, #9A7B28)" : "rgba(201,168,68,0.08)",
                    color: page === p ? "#111008" : "var(--color-gold)",
                    border: "1px solid rgba(201,168,68,0.3)",
                  }}
                >
                  {p}
                </button>
              )
            )}

          <button
            onClick={() => goToPage(page + 1)}
            disabled={page >= totalPages || isPending}
            className="px-4 py-2 rounded-full text-sm font-bold transition-all disabled:opacity-30"
            style={{ background: "rgba(201,168,68,0.1)", color: "var(--color-gold)", border: "1px solid rgba(201,168,68,0.3)" }}
          >
            →
          </button>
        </div>
      )}
    </>
  );
}
