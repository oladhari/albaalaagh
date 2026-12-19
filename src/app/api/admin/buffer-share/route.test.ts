import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ requireAdmin: vi.fn(), maybeSingle: vi.fn(), post: vi.fn() }));
vi.mock("@/lib/admin-auth", () => ({ requireAdmin: mocks.requireAdmin }));
vi.mock("@/lib/supabase", () => ({
  supabaseAdmin: { from: () => {
    const query = { select: () => query, eq: () => query, maybeSingle: mocks.maybeSingle };
    return query;
  } },
}));
vi.mock("@/lib/buffer-news", async (load) => ({
  ...await load<typeof import("@/lib/buffer-news")>(),
  postContentToBufferNetwork: mocks.post,
}));
import { POST } from "./route";

const publishedAt = "2026-12-19T05:30:00Z";
function request(kind: string) {
  return new NextRequest("https://www.albaalaagh.com/api/admin/buffer-share", {
    method: "POST", body: JSON.stringify({ id: "source", kind }),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireAdmin.mockResolvedValue(null);
  mocks.post.mockResolvedValue({ state: "sending" });
});

describe("admin Buffer sharing", () => {
  it.each([["رأي", "article"], ["تقارير", "report"], ["من برامجنا", "programme"]])(
    "shares the published %s through both Buffer channels using its stable ID",
    async (category, type) => {
      mocks.maybeSingle.mockResolvedValue({ data: {
        id: "source", slug: "story", category, title: "عنوان", published: true, status: "published", published_at: publishedAt,
      } });
      const response = await POST(request("article"));
      expect(response.status).toBe(200);
      expect(mocks.post.mock.calls.map(([opts, channel, since]) => [opts.sourceId, opts.type, channel, since]))
        .toEqual([["article:source", type, "twitter", publishedAt], ["article:source", type, "linkedin", publishedAt]]);
      expect(await response.json()).toMatchObject({ channels: [{ state: "pending" }, { state: "pending" }] });
    },
  );
  it("does not dispatch a draft", async () => {
    mocks.maybeSingle.mockResolvedValue({ data: { id: "source", published: false, status: "draft" } });
    expect((await POST(request("article"))).status).toBe(404);
    expect(mocks.post).not.toHaveBeenCalled();
  });
  it("reports each channel separately for approved news", async () => {
    mocks.maybeSingle.mockResolvedValue({ data: { id: "source", slug: "news", title: "خبر", published_at: publishedAt } });
    mocks.post.mockResolvedValueOnce({ state: "sent", post: { externalLink: "https://x.com/albaalaagh/status/1" } })
      .mockRejectedValueOnce(new Error("unavailable"));
    const response = await POST(request("news"));
    expect(await response.json()).toEqual({ channels: [
      { network: "twitter", state: "published", url: "https://x.com/albaalaagh/status/1" },
      { network: "linkedin", state: "failed" },
    ] });
    expect(mocks.post.mock.calls[0][0].sourceId).toBe("news:source");
  });
});
