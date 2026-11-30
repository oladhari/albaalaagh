import { notFound, permanentRedirect } from "next/navigation";
import { getPublicNewsArticle } from "@/lib/public-news-article";
import { newsPath } from "@/lib/public-urls";

export default async function LegacyNewsPage({ params, searchParams }: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { slug } = await params;
  const article = await getPublicNewsArticle(slug);
  if (!article) notFound();
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(await searchParams)) {
    for (const item of Array.isArray(value) ? value : value === undefined ? [] : [value]) query.append(key, item);
  }
  permanentRedirect(`${newsPath(article)}${query.size ? `?${query}` : ""}`);
}
