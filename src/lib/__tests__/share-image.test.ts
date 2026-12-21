import { randomBytes } from "node:crypto";
import sharp from "sharp";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { GET } from "@/app/share/[kind]/[file]/route";
import { shareDescription, shareImage } from "../share-image";

const db = vi.hoisted(() => ({
  eq: vi.fn(), row: null as null | { cover: string | null },
}));
vi.mock("@/lib/supabase", () => ({
  supabase: { from: () => {
    const query = {
      select: () => query,
      eq: (key: string, value: unknown) => { db.eq(key, value); return query; },
      maybeSingle: async () => ({ data: db.row, error: null }),
    };
    return query;
  } },
}));

const id = "c8306fdb-205c-42a6-b071-ce859edcbaac";
const cover = "https://media.albaalaagh.com/news/cover.png";
const title = "عنوان الخبر";
const preview = (kind: "news" | "articles", source = cover) => shareImage(kind, id, source, title);
function request(url: string) {
  const [, , kind, file] = new URL(url).pathname.split("/");
  return GET(new Request(url), { params: Promise.resolve({ kind, file }) });
}

beforeEach(() => {
  db.eq.mockClear();
  db.row = { cover };
  vi.stubGlobal("fetch", vi.fn());
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

it("gives a replacement cover a new short public URL without exposing the source or headline", () => {
  const { url } = preview("news");
  expect(url).toMatch(/^https:\/\/www\.albaalaagh\.com\/share\/news\/[a-f\d]{32}-[a-f\d]{12}\.jpg$/);
  expect(preview("news", cover + "?v=2").url).not.toBe(url);
  expect(shareDescription("  ", title)).toBe(title);
  expect(shareDescription("عنوان قصير ".repeat(50), title).length).toBeLessThanOrEqual(181);
});

it("compresses even a noisy PNG into a cacheable JPEG within WhatsApp's recommendation", async () => {
  const png = await sharp(randomBytes(1280 * 720 * 3), { raw: { width: 1280, height: 720, channels: 3 } }).png().toBuffer();
  vi.mocked(fetch).mockResolvedValue(new Response(new Uint8Array(png), { headers: { "Content-Type": "image/png" } }));
  const response = await request(preview("news").url);
  expect(db.eq.mock.calls).toEqual([["id", id], ["status", "approved"], ["source", "البلاغ"]]);
  expect(response.headers.get("Content-Type")).toBe("image/jpeg");
  expect(response.headers.get("Cache-Control")).toContain("public");
  const bytes = Buffer.from(await response.arrayBuffer());
  expect(bytes.length).toBeLessThan(500000);
  expect(await sharp(bytes).metadata()).toMatchObject({ width: 1280, height: 720, format: "jpeg" });
  expect(fetch).toHaveBeenCalledWith(new URL(cover), expect.objectContaining({ redirect: "error" }));
});

it("does not fetch missing or unpublished articles or stale cover versions", async () => {
  db.row = null;
  expect((await request(preview("articles").url)).status).toBe(404);
  expect(db.eq.mock.calls).toEqual([["id", id], ["published", true], ["status", "published"]]);
  db.row = { cover };
  expect((await request(preview("news", cover + "?old").url)).status).toBe(404);
  expect(fetch).not.toHaveBeenCalled();
});

it("uses a small uncached fallback without contacting untrusted hosts", async () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  const url = "https://other.example.org/photo.jpg";
  db.row = { cover: url };
  const response = await request(preview("articles", url).url);
  expect(fetch).not.toHaveBeenCalled();
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  expect(response.headers.get("Content-Type")).toBe("image/jpeg");
  expect((await response.arrayBuffer()).byteLength).toBeLessThan(500000);
});
