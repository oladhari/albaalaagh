import { NextRequest } from "next/server";
import { beforeEach, expect, it, vi } from "vitest";
import { POST } from "@/app/api/admin/news/route";

const mocks = vi.hoisted(() => ({
  callbacks: [] as Array<() => Promise<void>>,
  share: vi.fn(),
  citation: vi.fn(),
  rollback: vi.fn().mockResolvedValue({ error: null }),
}));
const news = { id: "news-id", slug: "saved-slug" };

vi.mock("next/server", async (original) => ({
  ...await original<typeof import("next/server")>(),
  after: (callback: () => Promise<void>) => mocks.callbacks.push(callback),
}));
vi.mock("@/lib/admin-auth", () => ({ requireAdmin: vi.fn(async () => null) }));
vi.mock("@/lib/share", () => ({ shareToAll: mocks.share }));
vi.mock("@/lib/supabase", () => ({
  supabaseAdmin: {
    from: (table: string) => table === "news" ? {
      insert: () => ({ select: () => ({ single: async () => ({ data: news, error: null }) }) }),
      delete: () => ({ eq: mocks.rollback }),
    } : { insert: mocks.citation },
  },
}));

function request() {
  return new NextRequest("https://example.com/api/admin/news", {
    method: "POST",
    body: JSON.stringify({
      title: "خبر", content: "<p>النص</p>", source_name: "المصدر",
      source_url: "https://example.org/story", facebook_image: "https://example.org/cover.jpg",
    }),
  });
}

beforeEach(() => {
  mocks.callbacks.length = 0;
  mocks.citation.mockReset().mockResolvedValue({ error: null });
  mocks.share.mockReset().mockResolvedValue(undefined);
  mocks.rollback.mockClear();
});

it("confirms the saved news before dispatching social posts", async () => {
  const response = await POST(request());
  expect(response.status).toBe(201);
  expect(await response.json()).toEqual(news);
  expect(mocks.share).not.toHaveBeenCalled();
  expect(mocks.callbacks).toHaveLength(1);

  await mocks.callbacks[0]();
  expect(mocks.share).toHaveBeenCalledWith(expect.objectContaining({
    sourceId: "news:news-id",
    slug: "saved-slug",
    type: "news",
    facebook_image: "https://example.org/cover.jpg",
  }));
});

it("does not dispatch if saving the primary source fails", async () => {
  mocks.citation.mockResolvedValue({ error: { message: "citation insert failed" } });
  expect((await POST(request())).status).toBe(500);
  expect(mocks.rollback).toHaveBeenCalledWith("id", news.id);
  expect(mocks.callbacks).toHaveLength(0);
});
