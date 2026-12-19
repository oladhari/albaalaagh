import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { BufferShareError, postContentToBufferNetwork } from "@/lib/buffer-news";
import { articleShareOptions, isPublishedArticle, type ShareOptions } from "@/lib/share-options";
import { supabaseAdmin } from "@/lib/supabase";

export const maxDuration = 120;

export async function POST(req: NextRequest) {
  const unauthed = await requireAdmin();
  if (unauthed) return unauthed;

  const body = await req.json().catch(() => null);
  if (!body || typeof body.id !== "string" || !body.id ||
      (body.kind !== "article" && body.kind !== "news")) {
    return NextResponse.json({ error: "المادة غير صالحة" }, { status: 400 });
  }

  let opts: ShareOptions;
  let publishedAt: string;
  if (body.kind === "article") {
    const { data: article, error } = await supabaseAdmin.from("articles")
      .select("id,title,excerpt,slug,category,cover_image,status,published,published_at,created_at,writer:writers(name)")
      .eq("id", body.id).maybeSingle();
    if (error) return NextResponse.json({ error: "تعذّر تحميل المادة" }, { status: 500 });
    if (!article || !isPublishedArticle(article)) {
      return NextResponse.json({ error: "المادة غير منشورة" }, { status: 404 });
    }
    opts = articleShareOptions({ ...article, writer: Array.isArray(article.writer) ? article.writer[0] : article.writer });
    publishedAt = article.published_at ?? article.created_at;
  } else {
    const { data: news, error } = await supabaseAdmin.from("news")
      .select("id,title,excerpt,slug,facebook_image,image_url,published_at")
      .eq("id", body.id).eq("source", "البلاغ").eq("status", "approved").maybeSingle();
    if (error) return NextResponse.json({ error: "تعذّر تحميل الخبر" }, { status: 500 });
    if (!news) return NextResponse.json({ error: "الخبر غير منشور" }, { status: 404 });
    opts = {
      sourceId: `news:${news.id}`, title: news.title, slug: news.slug, type: "news",
      excerpt: news.excerpt ?? "", facebook_image: news.facebook_image, image: news.image_url,
    };
    publishedAt = news.published_at;
  }

  const channels = await Promise.all((["twitter", "linkedin"] as const).map(async (network) => {
    try {
      const result = await postContentToBufferNetwork(opts, network, publishedAt);
      if (result.state === "sent" && result.post?.externalLink) {
        const url = new URL(result.post.externalLink);
        if (url.protocol === "https:" && !url.username && !url.password) {
          return { network, state: "published", url: url.href };
        }
      }
      if (result.state === "error") return { network, state: "failed_in_buffer" };
      return { network, state: "pending" };
    } catch (error) {
      console.error("Buffer admin publication", network, error instanceof Error ? error.message : "Unknown error");
      if (error instanceof BufferShareError) {
        return { network, state: error.state, retryAt: error.retryAt };
      }
      return { network, state: "failed" };
    }
  }));

  return NextResponse.json({ channels });
}
