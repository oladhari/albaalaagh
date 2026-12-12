import { DomUtils, parseDocument } from "htmlparser2";
import type Parser from "rss-parser";
import { fetchTapNews, isTapNewsHost } from "./tap-news-fetch";

function readTapDate(value: string): string | undefined {
  const date = /^(\d{2})\/(\d{2})\/(\d{4}) (\d{2}:\d{2})/.exec(value.trim());
  if (!date) return;
  const [, day, month, year, time] = date;
  // TAP's current Tunisian local timestamps are UTC+01:00.
  const timestamp = new Date(`${year}-${month}-${day}T${time}:00+01:00`);
  if (Number.isFinite(timestamp.getTime())) return timestamp.toISOString();
}

export function parseTapNewsList(html: string, listing: URL): Parser.Item[] {
  const document = parseDocument(html);
  const headlineCells = DomUtils.findAll((node) => node.name === "td"
    && node.attribs.class?.split(/\s+/).includes("NewsItemHeadline") === true, document.children);
  const stories = new Map<string, Parser.Item>();
  for (const cell of headlineCells) {
    const headline = DomUtils.getElementsByTagName("a", cell, true)[0];
    const title = headline && DomUtils.textContent(headline).replace(/\s+/g, " ").trim();
    if (!title || !headline.attribs.href || !cell.parent || !DomUtils.isTag(cell.parent) || cell.parent.name !== "tr") continue;
    let url: URL;
    try { url = new URL(headline.attribs.href, listing); } catch { continue; }
    if (!isTapNewsHost(url.hostname) || !/^https?:$/.test(url.protocol) || url.port || url.username || url.password) continue;
    const id = /^\/ar\/[^/]+\/(\d+)(?:-|$)/.exec(url.pathname)?.[1];
    if (!id || stories.has(id)) continue;

    const dateRow = DomUtils.nextElementSibling(cell.parent);
    const isoDate = dateRow && readTapDate(DomUtils.textContent(dateRow));
    if (!isoDate) continue;
    const spacer = DomUtils.nextElementSibling(dateRow);
    const detail = spacer && DomUtils.nextElementSibling(spacer);
    const teaser = detail && DomUtils.getElementsByTagName("a", detail, true)
      .find((anchor) => anchor.attribs.href === headline.attribs.href && DomUtils.textContent(anchor).trim());
    url.protocol = "https:";
    url.search = "";
    url.hash = "";
    const contentSnippet = teaser ? DomUtils.textContent(teaser).replace(/\s+/g, " ").trim() : "";
    stories.set(id, { title, link: url.href, isoDate, contentSnippet });
  }
  return [...stories.values()];
}

export async function fetchTapNewsList(listing: string): Promise<Parser.Item[]> {
  const url = new URL(listing);
  if (url.protocol !== "https:" || !isTapNewsHost(url.hostname)) throw new Error("Invalid TAP listing URL");
  const response = await fetchTapNews(url, "Mozilla/5.0 (compatible; AlBaalaagh/1.0)", AbortSignal.timeout(12_000));
  if (!response.ok || !response.headers.get("content-type")?.includes("text/html")) {
    await response.body?.cancel();
    throw new Error(`TAP listing returned HTTP ${response.status}`);
  }
  const items = parseTapNewsList(await response.text(), url);
  if (!items.length) throw new Error("No article cards found on the TAP listing");
  return items;
}
