import { beforeEach, expect, it, vi } from "vitest";
import { isWhatsAppWebPreview } from "../whatsapp-web";
import { GET } from "@/app/api/og/whatsapp/[section]/[slug]/route";

const mocks = vi.hoisted(() => ({ news: vi.fn(), eq: vi.fn(), result: vi.fn() }));
vi.mock("@/lib/public-news-article", () => ({ getPublicNewsArticle: mocks.news }));
vi.mock("@/lib/supabase", () => ({ supabase: { from: () => {
  const query = {
    select: () => query,
    eq: (key: string, value: unknown) => { mocks.eq(key, value); return query; },
    maybeSingle: mocks.result,
  };
  return query;
} } }));

const url = "https://www.albaalaagh.com/taqrir/abc123";
const web = "WhatsApp/2.2236.3 N";
const row = {
  id: "c8306fdb-205c-42a6-b071-ce859edcbaac", slug: "abc123", title: 'عنوان "الخبر" <script>',
  excerpt: "تونس & العالم", image_url: "https://media.albaalaagh.com/news/image.png",
};
const request = (section: string) => GET(new Request(url + "?preview=1"), {
  params: Promise.resolve({ section, slug: row.slug }),
});
beforeEach(() => { vi.clearAllMocks(); });

it("only rewrites WhatsApp Web link fetches for individual editorial pages", () => {
  const match = (ua: string, path = "/taqrir/abc123", headers = {}) =>
    isWhatsAppWebPreview(new Request(url, { headers: { "user-agent": ua, ...headers } }), path);
  for (const section of ["taqrir", "reports", "articles", "from-programmes"]) {
    expect(match(web, `/${section}/abc123`)).toBe(true);
    expect(match("WhatsApp/2.2327.6 W", `/${section}/abc123`)).toBe(true);
  }
  for (const ua of ["WhatsApp/2.24.12 A", "WhatsApp/2.24.12 I", "Mozilla/5.0 WhatsApp/2.23 N", "Twitterbot"]) {
    expect(match(ua)).toBe(false);
  }
  for (const path of ["/taqrir", "/admin/taqrir", "/share/news/a.jpg", "/api/og/whatsapp/taqrir/abc123"]) {
    expect(match(web, path)).toBe(false);
  }
  expect(match(web, undefined, { rsc: "1" })).toBe(false);
  expect(match(web, undefined, { "sec-fetch-mode": "navigate" })).toBe(false);
});

it("places escaped metadata at the start of the document without a JS dependency", async () => {
  mocks.news.mockResolvedValue(row);
  const res = await request("taqrir");
  expect(res.headers.get("vary")).toBe("User-Agent");
  expect(res.headers.get("cdn-cache-control")).toBe("no-store");
  const html = await res.text();
  expect(res.headers.get("content-encoding")).toBe("identity");
  expect(res.headers.get("content-length")).toBe(String(Buffer.byteLength(html)));
  expect(html).toContain('property="og:image:secure_url"');
  const start = Buffer.from(html).subarray(0, 1024).toString();
  expect(start).toContain('property="og:title" content="عنوان &quot;الخبر&quot; &lt;script&gt;"');
  expect(start).toContain('property="og:description" content="تونس &amp; العالم"');
  expect(start).toContain(`property="og:url" content="${url}"`);
  expect(start).toContain('property="og:image" content="https://www.albaalaagh.com/share/news/');
  expect(html).not.toContain("<script");
  expect(html).not.toContain("preview=1");
});

it("never reveals drafts or mismatched categories", async () => {
  mocks.news.mockResolvedValue(null);
  expect((await request("taqrir")).status).toBe(404);
  mocks.result.mockResolvedValue({ data: null });
  expect((await request("articles")).status).toBe(404);
  expect(mocks.eq.mock.calls).toContainEqual(["published", true]);
  expect(mocks.eq.mock.calls).toContainEqual(["status", "published"]);
  mocks.result.mockResolvedValue({ data: { ...row, category: "تقارير" } });
  expect((await request("from-programmes")).status).toBe(404);
  expect((await request("reports")).status).toBe(200);
});
