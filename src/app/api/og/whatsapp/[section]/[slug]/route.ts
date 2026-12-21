import { getPublicNewsArticle } from "@/lib/public-news-article";
import { expandCompactUuid, isDashedUuid, newsPath } from "@/lib/public-urls";
import { articlePath } from "@/lib/reports";
import { shareDescription, shareImage } from "@/lib/share-image";
import { supabase } from "@/lib/supabase";

type Context = { params: Promise<{ section: string; slug: string }> };

async function publishedCard(section: string, slug: string) {
  if (section === "taqrir") {
    const news = await getPublicNewsArticle(slug);
    if (!news) return null;
    return {
      path: newsPath(news), title: news.title, excerpt: news.excerpt,
      image: shareImage("news", news.id, news.image_url, news.title),
    };
  }
  if (!["reports", "articles", "from-programmes"].includes(section)) return null;
  const id = expandCompactUuid(slug);
  const query = supabase.from("articles").select("id,slug,title,excerpt,cover_image,category")
    .eq("published", true).eq("status", "published");
  const { data } = await (section !== "articles" && isDashedUuid(id)
    ? query.eq("id", id) : query.eq("slug", slug)).maybeSingle();
  if (!data || !articlePath(data).startsWith(`/${section}/`)) return null;
  return {
    path: articlePath(data), title: data.title, excerpt: data.excerpt,
    image: shareImage("articles", data.id, data.cover_image, data.title),
  };
}

function escapeHtml(value: string) {
  return value.replaceAll("&", "&amp;").replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

// A single short HTML response with the same public metadata as the article.
// No scripts, preload links or framework payload before the Open Graph tags.
export async function GET(_request: Request, { params }: Context) {
  const { section, slug } = await params;
  const headers = {
    "Cache-Control": "private, no-store, no-transform",
    "Vary": "User-Agent",
    "Content-Type": "text/html; charset=utf-8",
    "Content-Security-Policy": "default-src 'none'; img-src 'self'; base-uri 'none'; frame-ancestors 'none'",
    "X-Robots-Tag": "noindex",
  };
  const card = await publishedCard(section, slug);
  if (!card) return new Response(null, { status: 404, headers });

  const title = escapeHtml(card.title);
  const description = escapeHtml(shareDescription(card.excerpt, card.title));
  const url = escapeHtml(`https://www.albaalaagh.com${card.path}`);
  const image = escapeHtml(card.image.url);
  const html = `<!doctype html><html lang="ar" dir="rtl"><head>
<meta charset="utf-8">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${image}">
<meta property="og:image:type" content="${card.image.type}">
<meta property="og:image:width" content="${card.image.width}">
<meta property="og:image:height" content="${card.image.height}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="البلاغ">
<title>${title}</title>
<meta name="description" content="${description}">
<link rel="canonical" href="${url}">
</head><body><a href="${url}">${title}</a><p>${description}</p></body></html>`;
  console.info("WhatsApp Web preview rendered", section, Buffer.byteLength(html));
  return new Response(html, { headers });
}
