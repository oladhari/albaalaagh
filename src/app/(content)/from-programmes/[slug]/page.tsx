import { shareDescription, shareImage } from "@/lib/share-image";
import { cache } from "react";
import { headers } from "next/headers";
import { notFound, permanentRedirect, redirect } from "next/navigation";
import type { Metadata } from "next";
import { supabaseAdmin } from "@/lib/supabase";
import { hasAdminSession } from "@/lib/admin-auth";
import { PROGRAMME_ARTICLE_CATEGORY, programmeArticlePath } from "@/lib/programme-articles";
import { expandCompactUuid, isDashedUuid } from "@/lib/public-urls";
import { getPublicProgrammeEpisodeLinks, programmeArticleEpisodeId } from "@/lib/watch-programme-article";
import ReportBody from "@/components/reports/ReportBody";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ preview?: string }> };
const getProgrammeArticle = cache(async (slug: string, preview: boolean) => {
  const authorized = preview && (await hasAdminSession());
  let query = supabaseAdmin.from("articles").select("id,slug,title,excerpt,content,cover_image,category,published_at,published,status").in("category", [PROGRAMME_ARTICLE_CATEGORY]);
  query = /^[0-9a-f]{32}$/i.test(slug) || isDashedUuid(slug) ? query.eq("id", expandCompactUuid(slug)) : query.eq("slug", slug);
  if (!authorized) query = query.eq("published", true).eq("status", "published");
  const { data, error } = await query.single();
  if (error || !data) return null;
  return { report: data, preview: Boolean(authorized) };
});
export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { slug } = await params;
  const result = await getProgrammeArticle(slug, (await searchParams).preview === "1");
  if (!result) return { title: "مادة غير متاحة", robots: { index: false, follow: false } };
  const { report, preview } = result;
  if (preview) return { title: `معاينة مسودة | ${report.title}`, robots: { index: false, follow: false }, openGraph: { images: [] } };
  const url = `https://www.albaalaagh.com${programmeArticlePath(report)}`;
  const images = [shareImage("articles", report.id, report.cover_image, report.title)];
  const description = shareDescription(report.excerpt, report.title);
  return {
    title: `${report.title} | البلاغ`, description: report.excerpt,
    authors: [{ name: "قناة البلاغ الرقمية" }], alternates: { canonical: url },
    openGraph: { title: report.title, description, url, type: "article", locale: "ar_TN", siteName: "البلاغ", images, authors: ["قناة البلاغ الرقمية"], ...(report.published_at ? { publishedTime: report.published_at } : {}) },
    twitter: { card: "summary_large_image", title: report.title, description, images },
    other: { "fb:app_id": process.env.NEXT_PUBLIC_FB_APP_ID ?? "", "article:author": "قناة البلاغ الرقمية" },
  };
}
export default async function ProgrammeArticlePage({ params, searchParams }: Props) {
  const { slug } = await params;
  const result = await getProgrammeArticle(slug, (await searchParams).preview === "1");
  if (!result) notFound();
  const { report, preview } = result;
  const canonicalPath = programmeArticlePath(report);
  if (`/from-programmes/${slug}` !== canonicalPath) {
    if (preview) redirect(`${canonicalPath}?preview=1`);
    permanentRedirect(canonicalPath);
  }
  const sourceId = programmeArticleEpisodeId(report.content);
  const episodes = preview ? undefined : await getPublicProgrammeEpisodeLinks([sourceId]);
  const episodeHref = sourceId ? episodes?.get(sourceId) : undefined;
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  const jsonLd = { "@context": "https://schema.org", "@type": "Article", headline: report.title, description: report.excerpt, image: report.cover_image, datePublished: report.published_at, author: { "@type": "Organization", name: "قناة البلاغ الرقمية" }, publisher: { "@type": "Organization", name: "قناة البلاغ الرقمية" }, mainEntityOfPage: `https://www.albaalaagh.com${canonicalPath}` };
  return <>{!preview && <script nonce={nonce} type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />}<ReportBody report={report} preview={preview} episodeHref={episodeHref} /></>;
}
