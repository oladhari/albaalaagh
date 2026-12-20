import { unstable_cache } from "next/cache";
import { getCachedHomePlaylists as getHomePlaylists } from "@/lib/home-playlists";
import { getHomeEditorialSections } from "@/lib/home-editorial";
import Image from "next/image";
import Link from "next/link";
import Script from "next/script";
import { headers } from "next/headers";
import { supabaseAdmin } from "@/lib/supabase";
import ArticleCard from "@/components/ui/ArticleCard";
import NewsCard from "@/components/ui/NewsCard";
import SectionHeader from "@/components/ui/SectionHeader";
import SocialBar from "@/components/sections/SocialBar";
import NewsTicker from "@/components/sections/NewsTicker";
import LiveBanner from "@/components/sections/LiveBanner";
import PlaylistsSection from "@/components/sections/PlaylistsSection";
import { fetchActiveLiveStream } from "@/lib/youtube";
import { articlePath } from "@/lib/reports";
import { videoPath } from "@/lib/public-urls";
import { SHORTS_PLAYLIST_IDS } from "@/lib/shorts-playlists";
import { BookOpen, FileText, Play } from "lucide-react";

export const revalidate = 120;

const ADSENSE_ACCOUNT = "ca-pub-4198439711456588";

export const metadata = {
  alternates: { canonical: "/" },
  other: { "google-adsense-account": ADSENSE_ACCOUNT },
};

async function getLatestNews() {
  const { data } = await supabaseAdmin
    .from("news")
    .select("id, slug, title, excerpt, url, source, image_url, published_at, status, category, geo, created_at, news_citations!inner(id)")
    .eq("source", "البلاغ")
    .eq("status", "approved")
    .lte("published_at", new Date().toISOString())
    .order("published_at", { ascending: false })
    .limit(6);
  return (data ?? []).map(({ news_citations: _citations, ...article }) => article);
}

async function getLatestEpisode() {
  const { data, error } = await supabaseAdmin.from("site_videos")
    .select("id, title, thumbnail_url")
    .eq("published", true)
    .in("video_type", ["interview", "live"])
    .not("playlist_id", "is", null)
    .not("playlist_id", "in", `(${SHORTS_PLAYLIST_IDS.join(",")})`)
    .lte("published_at", new Date().toISOString())
    .order("published_at", { ascending: false })
    .order("id")
    .limit(1)
    .maybeSingle();

  if (error) throw error;
  return data;
}

async function getArticlesCount() {
  const { count } = await supabaseAdmin
    .from("articles")
    .select("id", { count: "exact", head: true })
    .eq("status", "published");
  return count ?? 0;
}

async function getInterviewsCount() {
  const { count } = await supabaseAdmin
    .from("site_videos")
    .select("id", { count: "exact", head: true })
    .eq("published", true)
    .eq("video_type", "interview");
  return count ?? 0;
}

async function getPlaylistsCount() {
  const { count } = await supabaseAdmin
    .from("playlists")
    .select("id", { count: "exact", head: true });
  return count ?? 0;
}

function formatCount(n: number): string {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1).replace(/\.0$/, "") + "M";
  if (n >= 1_000)     return (n / 1_000).toFixed(1).replace(/\.0$/, "") + "K";
  return String(n);
}

const getCachedLatestNews = unstable_cache(getLatestNews, ["home-latest-news"], { revalidate: 120 });
const getCachedLatestEpisode = unstable_cache(getLatestEpisode, ["home-latest-episode"], { revalidate: 120, tags: ["public-programmes"] });
const getCachedEditorial = unstable_cache(getHomeEditorialSections, ["home-editorial-with-episodes"], { revalidate: 60 });
const getCachedCounts = unstable_cache(async () => Promise.all([
  getArticlesCount(), getInterviewsCount(), getPlaylistsCount(),
]), ["home-public-counts"], { revalidate: 120, tags: ["public-programmes"] });
const getCachedLiveStream = unstable_cache(fetchActiveLiveStream, ["home-active-live"], { revalidate: 120 });

export default async function HomePage() {
  const [news, editorialSections, [articlesCount, interviewsCount, playlistsCount], playlistsWithVideos, liveStream, latestEpisode, requestHeaders] = await Promise.all([
    getCachedLatestNews(),
    getCachedEditorial(),
    getCachedCounts(),
    getHomePlaylists(),
    getCachedLiveStream(),
    getCachedLatestEpisode().catch(() => null),
    headers(),
  ]);
  const nonce = requestHeaders.get("x-nonce") ?? undefined;

  const tickerItems = news.length > 0
    ? news.map((n: any) => n.title)
    : ["مرحباً بكم في البلاغ — منبر سياسي تونسي مستقل"];

  return (
    <>
      {/* Keep automatic ads off utility, authentication, error, and thin pages. */}
      <Script
        async
        src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE_ACCOUNT}`}
        crossOrigin="anonymous"
        strategy="afterInteractive"
        nonce={nonce}
      />
      {/* News Ticker */}
      <NewsTicker items={tickerItems} />

      {/* Live Stream Banner — YouTube, only shown while actually live */}
      <LiveBanner liveStream={liveStream} />

      {/* ── Hero ── */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-8">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

          {/* Site summary hero */}
          <div className="lg:col-span-2">
            <div
              className="rounded-2xl overflow-hidden relative flex flex-col justify-between p-6 sm:p-8 lg:p-10 min-h-[280px] sm:min-h-[340px] border border-border"
              style={{ background: "linear-gradient(135deg, var(--color-bg-card) 0%, var(--color-bg) 100%)",  }}
            >
              {/* Decorative corner */}
              <div
                className="absolute top-0 left-0 w-40 h-40 opacity-10 rounded-br-full"
                style={{ background: "radial-gradient(circle, #C9A844, transparent)" }}
              />
              <div
                className="absolute bottom-0 right-0 w-60 h-60 opacity-5 rounded-tl-full"
                style={{ background: "radial-gradient(circle, #C9A844, transparent)" }}
              />

              {/* Logo + tagline */}
              <div className="relative">
                <h1 className="mb-4 sm:mb-5">
                  <span className="sr-only">البلاغ</span>
                  <Image src="/branding/albaalaagh-wordmark.webp" width={384} height={309} alt="" className="h-[4.25rem] w-auto sm:h-24" unoptimized />
                </h1>
                <p className="text-sm sm:text-base leading-relaxed mb-5 sm:mb-6 text-text-muted" style={{ maxWidth: "480px" }}>
                  منبر إعلامي تونسي مستقل يؤمن بحرية الكلمة — نُجري حوارات معمقة مع شخصيات سياسية وفكرية بارزة، ونواكب الحدث التونسي والعربي والدولي.
                </p>

                <div className="mb-5 flex flex-wrap items-start gap-3 sm:items-center">
                  <Link
                    href="/interviews"
                    className="home-gold-action inline-flex min-h-11 items-center gap-2 rounded-full px-5 py-2.5 text-sm font-black hover:brightness-105"
                  >
                    <Play className="size-4" aria-hidden="true" />
                    البرامج والحلقات
                  </Link>
                  {latestEpisode && (
                    <Link
                      href={videoPath(latestEpisode.id)}
                      className="group flex min-w-0 max-w-full items-center gap-3 rounded-xl border border-border bg-bg px-3 py-2 hover:border-gold"
                    >
                      {latestEpisode.thumbnail_url && (
                        <img src={latestEpisode.thumbnail_url} alt="" width={88} height={50} className="aspect-video w-16 shrink-0 rounded-md object-cover sm:w-[88px]" />
                      )}
                      <span className="min-w-0">
                        <span className="block text-xs font-bold section-gold-ink">أحدث حلقة</span>
                        <span className="block max-w-80 text-sm font-semibold leading-snug text-text group-hover:text-gold">{latestEpisode.title}</span>
                      </span>
                    </Link>
                  )}
                </div>

                {/* Section links */}
                <div className="flex flex-wrap gap-3">
                  {[
                    { href: "/reports", label: "تقارير", icon: <FileText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" /> },
                    { href: "/from-programmes", label: "من برامجنا", icon: <BookOpen className="w-3.5 h-3.5 shrink-0" aria-hidden="true" /> },
                    {
                      href: "/news", label: "الأخبار",
                      icon: <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 fill-current shrink-0"><path d="M20 3H4a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1V4a1 1 0 0 0-1-1zm-1 16H5V5h14v14zM7 7h10v2H7zm0 4h10v2H7zm0 4h7v2H7z"/></svg>,
                    },
                    {
                      href: "/articles", label: "المقالات",
                      icon: <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 fill-current shrink-0"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/></svg>,
                    },
                    {
                      href: "/qadaya-sharia", label: "قضايا شرعية",
                      icon: <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 fill-current shrink-0"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm-1-13h2v6h-2zm0 8h2v2h-2z"/></svg>,
                    },
                    {
                      href: "/guests", label: "الضيوف",
                      icon: <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 fill-current shrink-0"><path d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z"/></svg>,
                    },
                  ].map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      className="home-gold-chip section-gold-ink flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-bold"
                    >
                      {item.icon}
                      {item.label}
                    </Link>
                  ))}
                </div>
              </div>

              {/* Stats row */}
              <div className="relative flex flex-wrap gap-6 sm:gap-8 mt-6 sm:mt-8 pt-6 border-t border-border" >
                {[
                  { label: "حلقة",    value: interviewsCount > 0 ? formatCount(interviewsCount) + "+" : "قريباً" },
                  { label: "برنامج",  value: playlistsCount  > 0 ? String(playlistsCount)               : "قريباً" },
                  { label: "مقال",    value: articlesCount   > 0 ? articlesCount + "+"                  : "قريباً" },
                ].map((stat) => (
                  <div key={stat.label}>
                    <p className="text-xl sm:text-2xl font-black section-gold-ink">{stat.value}</p>
                    <p className="text-xs text-text-muted" >{stat.label}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <section className="rounded-2xl border border-border bg-bg-card p-5" aria-labelledby="home-original-reporting">
            <h2 id="home-original-reporting" className="section-heading-text mb-3 text-xl font-black">تقارير وقراءات</h2>
            {editorialSections.slice(0, 2).flatMap(section => section.articles.slice(0, 2)).map(article => (
              <Link key={article.id} href={articlePath(article)} className="block border-b border-border py-3 last:border-0 hover:text-gold">
                <span className="block text-xs font-semibold section-gold-ink">{article.category}</span>
                <span className="block text-sm font-bold leading-relaxed">{article.title}</span>
              </Link>
            ))}
          </section>
        </div>
      </section>

      {/* ── Divider ── */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <hr className="gold-separator" />
      </div>

      {/* ── Editorial sections ── */}
      {editorialSections.map(section => (
        <section key={section.key} aria-labelledby={`editorial-${section.key}`} className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div id={`editorial-${section.key}`}>
            <SectionHeader title={section.title} subtitle={section.subtitle} linkHref={section.href} />
          </div>
          {section.articles.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {section.articles.map(article => (
                <div key={article.id}>
                  <ArticleCard article={article} />
                  {article.episodeHref && (
                    <Link href={article.episodeHref} className="mt-2 inline-flex min-h-11 items-center gap-2 px-3 text-sm font-semibold text-gold hover:underline">
                      <Play className="size-4" aria-hidden="true" />
                      شاهد الحلقة الكاملة
                    </Link>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-xl p-8 text-center bg-bg-card border border-border">
              <p className="text-sm text-text-muted">لا توجد مواد منشورة في هذا القسم بعد</p>
            </div>
          )}
        </section>
      ))}

      {news.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <SectionHeader title="آخر الأخبار" linkHref="/news" />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {news.slice(0, 4).map(article => <NewsCard key={article.id} article={article} />)}
          </div>
        </section>
      )}

      <PlaylistsSection playlists={playlistsWithVideos} />

      {/* ── About banner ── */}
      <section className="py-12 bg-bg-card border-t border-border border-b border-border">
        <div className="max-w-3xl mx-auto px-4 text-center">
          <h2 className="mb-4">
            <Link href="/about" className="section-heading-link">
              <Image src="/branding/albaalaagh-wordmark.webp" width={384} height={309} alt="البلاغ" className="h-14 w-auto" unoptimized />
            </Link>
          </h2>
          <p className="text-base leading-loose mb-6 text-text-muted">
            منبر إعلامي تونسي مستقل يؤمن بحرية الكلمة وقيم الإسلام الوسطي. نُجري حوارات معمقة مع شخصيات سياسية وفكرية متنوعة، ساعين إلى تقديم محتوى راقٍ يخدم المواطن التونسي والعربي.
          </p>
          <Link href="/about" className="btn-gold-outline inline-block px-6 py-2.5 rounded-full text-sm font-bold">
            اعرف أكثر عنا
          </Link>
        </div>
      </section>

      {/* ── Social Platforms ── */}
      <SocialBar />
    </>
  );
}
