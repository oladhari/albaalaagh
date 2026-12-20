import { notFound, permanentRedirect } from "next/navigation";
import { headers } from "next/headers";
import Link from "next/link";
import { cache } from "react";
import { supabaseAdmin } from "@/lib/supabase";
import ShareButtons from "@/components/ui/ShareButtons";
import { formatArabicDate } from "@/lib/utils";
import { expandCompactUuid, isDashedUuid, videoPath } from "@/lib/public-urls";
import { VIDEO_SITE_URL, cleanVideoDescription, videoDescription, videoEmbedUrl, videoThumbnailUrl } from "@/lib/video-metadata";
import { episodeSourceId } from "@/lib/playlist-episodes";
import { programmeArticlePath } from "@/lib/programme-articles";
import { getWatchProgrammeArticle } from "@/lib/watch-programme-article";

export const revalidate = 300;

const WATCH_VIDEO_FIELDS = "id, title, description, video_url, thumbnail_url, published_at, video_type, hashtags, youtube_video_id, playlist_id, playlists(name)";
type WatchPlaylist = { name: string } | null;

const getVideo = cache(async (id: string) => {
  const dbId = expandCompactUuid(id);
  if (!isDashedUuid(dbId)) return null;

  const { data: video } = await supabaseAdmin
    .from("site_videos")
    .select(WATCH_VIDEO_FIELDS)
    .eq("id", dbId)
    .eq("published", true)
    .maybeSingle()
    .overrideTypes<{ playlists: WatchPlaylist }>();

  if (video) return { video, redirected: false };

  const { data: redirect } = await supabaseAdmin
    .from("video_redirects")
    .select("canonical_id")
    .eq("old_id", dbId)
    .maybeSingle();

  if (!redirect) return null;

  const { data: canonical } = await supabaseAdmin
    .from("site_videos")
    .select(WATCH_VIDEO_FIELDS)
    .eq("id", redirect.canonical_id)
    .eq("published", true)
    .maybeSingle()
    .overrideTypes<{ playlists: WatchPlaylist }>();

  return canonical ? { video: canonical, redirected: true } : null;
});

const getProgrammeReading = cache(getWatchProgrammeArticle);

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const result = await getVideo(id);
  if (!result) return {};
  const { video } = result;

  const url = `${VIDEO_SITE_URL}${videoPath(video.id)}`;
  const isShort = video.video_type === "short";
  const w = isShort ? 720 : 1280;
  const h = isShort ? 1280 : 720;

  const article = await getProgrammeReading(video.youtube_video_id || episodeSourceId(video.video_url));
  const metaDesc = videoDescription(article?.excerpt || video.description, video.title);
  const embedUrl = videoEmbedUrl(video.video_url);

  const thumbnail = videoThumbnailUrl(video.thumbnail_url);
  const ogImage = thumbnail ?? `${VIDEO_SITE_URL}/og-image.png`;
  const ogImages = [{ url: ogImage, width: thumbnail ? w : 1200, height: thumbnail ? h : 630 }];

  return {
    title: `${video.title} | البلاغ`,
    description: metaDesc,
    openGraph: {
      title: video.title,
      description: metaDesc,
      url,
      siteName: "البلاغ",
      locale: "ar_TN",
      type: "video.other",
      images: ogImages,
      ...(embedUrl ? { videos: [{ url: embedUrl, type: "text/html", width: w, height: h }] } : {}),
    },
    twitter: {
      card: "summary_large_image",
      title: video.title,
      description: metaDesc,
      images: [ogImage],
    },
    other: {
      "fb:app_id": process.env.NEXT_PUBLIC_FB_APP_ID ?? "",
      ...(embedUrl ? {
        "og:video": embedUrl,
        "og:video:type": "text/html",
        "og:video:width": String(w),
        "og:video:height": String(h),
      } : {}),
    },
    alternates: {
      canonical: url,
    },
  };
}

export default async function VideoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  const result = await getVideo(id);
  if (!result) notFound();
  const { video, redirected } = result;
  if (redirected || isDashedUuid(id)) permanentRedirect(videoPath(video.id));

  const article = await getProgrammeReading(video.youtube_video_id || episodeSourceId(video.video_url));
  const playlistName = video.playlists?.name;
  const url = `${VIDEO_SITE_URL}${videoPath(video.id)}`;
  const embedUrl = videoEmbedUrl(video.video_url);
  const thumbnail = videoThumbnailUrl(video.thumbnail_url);
  const description = videoDescription(article?.excerpt || video.description, video.title);
  const isShort = video.video_type === "short";
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "VideoObject",
    name: video.title,
    description,
    ...(thumbnail ? { thumbnailUrl: [thumbnail] } : {}),
    uploadDate: video.published_at,
    url,
    ...(embedUrl
      ? { embedUrl }
      : { contentUrl: video.video_url }),
    publisher: {
      "@type": "Organization",
      name: "البلاغ",
      logo: {
        "@type": "ImageObject",
        url: "https://www.albaalaagh.com/albaalaagh-logo.png",
      },
    },
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 pb-10" dir="rtl">
      <script
        nonce={nonce}
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      <div
        className="rounded-2xl overflow-hidden mb-6 mx-auto"
        style={{
          background: "var(--color-bg)",
          maxWidth: isShort ? 400 : "100%",
        }}
      >
        {embedUrl ? (
          <div style={{ position: "relative", paddingBottom: video.video_type === "short" ? "177.78%" : "56.25%", height: 0 }}>
            <iframe
              src={embedUrl}
              title={video.title}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%", border: "none", display: "block" }}
            />
          </div>
        ) : (
          <video
            src={video.video_url}
            controls
            playsInline
            preload="metadata"
            className="block w-full object-contain"
            poster={thumbnail}
            style={{ aspectRatio: isShort ? "9 / 16" : "16 / 9", maxHeight: isShort ? "80vh" : "70vh" }}
          />
        )}
      </div>

      <h1
        className="text-xl sm:text-2xl font-black leading-snug mb-3"
        style={{ color: "var(--color-text)" }}
      >
        {video.title}
      </h1>

      {video.published_at && (
        <p className="text-xs mb-3" style={{ color: "var(--color-text-muted)" }}>
          {formatArabicDate(video.published_at)}
        </p>
      )}

      {playlistName && video.playlist_id && (
        <p className="mb-3 text-sm text-text-muted">
          ضمن أرشيف <Link href={`/interviews?playlist=${encodeURIComponent(video.playlist_id)}`} className="font-semibold text-gold underline underline-offset-4">{playlistName}</Link>
        </p>
      )}

      {article && (
        <section className="mb-6 rounded-xl border border-border bg-bg-card p-4" aria-labelledby="watch-programme-article">
          <h2 id="watch-programme-article" className="mb-2 text-sm font-semibold section-gold-ink">قراءة في الحلقة</h2>
          <Link href={programmeArticlePath(article)} className="font-bold text-gold underline underline-offset-4">{article.title}</Link>
          {article.excerpt && <p className="mt-2 text-sm leading-loose text-text-body">{article.excerpt}</p>}
        </section>
      )}

      {video.description && (() => {
        const clean = cleanVideoDescription(video.description);
        return clean ? (
          <div
            className="text-sm leading-loose mb-3 whitespace-pre-wrap"
            style={{ color: "var(--color-text-body)" }}
          >
            {clean}
          </div>
        ) : null;
      })()}

      {video.hashtags && (
        <p className="text-sm mb-4" style={{ color: "var(--color-gold)" }}>{video.hashtags}</p>
      )}

      <ShareButtons title={video.title} url={url} />
      <Link href="/" className="mt-6 inline-block text-sm text-text-muted hover:opacity-70">
        → العودة إلى الرئيسية
      </Link>
    </div>
  );
}
