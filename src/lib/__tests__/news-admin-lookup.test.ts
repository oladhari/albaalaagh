import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest, NextResponse } from "next/server";

const mocks = vi.hoisted(() => ({ auth: vi.fn(), from: vi.fn(), result: vi.fn(), eq: vi.fn(), after: vi.fn(), share: vi.fn() }));
vi.mock("next/server", async (importOriginal) => ({ ...await importOriginal<typeof import("next/server")>(), after: mocks.after }));
vi.mock("@/lib/admin-auth", () => ({ requireAdmin: mocks.auth }));
vi.mock("@/lib/supabase", () => ({ supabaseAdmin: { from: mocks.from } }));
vi.mock("@/lib/share", () => ({ shareToAll: mocks.share }));
vi.mock("@/lib/r2", () => ({ uploadToR2: vi.fn() }));
import { GET, PATCH } from "@/app/api/admin/news/route";
import { POST as publishDraft } from "@/app/api/admin/news/[id]/publish/route";

const newsQuery = {
  select: vi.fn().mockReturnThis(),
  update: vi.fn().mockReturnThis(),
  or: vi.fn().mockReturnThis(),
  eq: mocks.eq,
  maybeSingle: mocks.result,
  gte: vi.fn().mockReturnThis(),
  order: vi.fn().mockReturnThis(),
  limit: mocks.result,
};

describe("CRM report lookup", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.auth.mockResolvedValue(null);
    mocks.eq.mockReturnValue(newsQuery);
    mocks.from.mockReturnValue(newsQuery);
  });

  it("opens a report by slug independently of list status or pagination", async () => {
    const article = { id: "report-id", slug: "muv3kmqg", source: "البلاغ", news_citations: [{ url: "https://example.com" }] };
    mocks.result.mockResolvedValue({ data: article, error: null });
    const response = await GET(new NextRequest("https://www.albaalaagh.com/api/admin/news?slug=muv3kmqg"));
    expect(await response.json()).toEqual(article);
    expect(mocks.eq).toHaveBeenCalledWith("slug", "muv3kmqg");
    expect(mocks.eq).toHaveBeenCalledWith("source", "البلاغ");
    expect(mocks.eq).not.toHaveBeenCalledWith("status", expect.anything());
  });

  it("returns a clear not-found response", async () => {
    mocks.result.mockResolvedValue({ data: null, error: null });
    const response = await GET(new NextRequest("https://www.albaalaagh.com/api/admin/news?slug=missing"));
    expect(response.status).toBe(404);
  });

  it("requires the editor publish flow for a saved Albaalaagh draft", async () => {
    mocks.result.mockResolvedValue({ data: null, error: null });
    const response = await PATCH(new NextRequest("https://www.albaalaagh.com/api/admin/news", {
      method: "PATCH",
      body: JSON.stringify({ id: "draft-id", status: "approved" }),
    }));
    expect(newsQuery.or).toHaveBeenCalledWith("source.neq.البلاغ,status.neq.pending");
    expect(response.status).toBe(409);
  });

  it("publishes a saved draft at its existing URL and only dispatches after the status update succeeds", async () => {
    const citations = { delete: vi.fn().mockReturnThis(), eq: vi.fn().mockResolvedValue({ error: null }), insert: vi.fn().mockResolvedValue({ error: null }) };
    mocks.from.mockImplementation((table: string) => table === "news_citations" ? citations : newsQuery);
    mocks.result
      .mockResolvedValueOnce({ data: { slug: "saved-draft", source: "البلاغ", status: "pending" }, error: null })
      .mockResolvedValueOnce({ data: { id: "draft-id" }, error: null });
    mocks.share.mockResolvedValue(undefined);
    const request = () => new NextRequest("https://www.albaalaagh.com/api/admin/news/draft-id/publish", {
      method: "POST",
      body: JSON.stringify({ title: "خبر", content: "نص الخبر", citations: [{ name: "المصدر", url: "https://example.com/" }] }),
    });
    const context = { params: Promise.resolve({ id: "draft-id" }) };
    const response = await publishDraft(request(), context);
    expect(response.status).toBe(200);
    expect((await response.json()).slug).toBe("saved-draft");
    expect(newsQuery.update).toHaveBeenCalledWith(expect.objectContaining({ slug: "saved-draft", status: "approved" }));
    expect(mocks.eq).toHaveBeenCalledWith("status", "pending");
    await mocks.after.mock.calls[0][0]();
    expect(mocks.share).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ sourceId: "news:draft-id", slug: "saved-draft" }));

    mocks.result.mockResolvedValueOnce({ data: { slug: "saved-draft", source: "البلاغ", status: "approved" }, error: null });
    const duplicate = await publishDraft(request(), context);
    expect(duplicate.status).toBe(409);
    expect(mocks.after).toHaveBeenCalledOnce();
  });

  it("hides retired discovery sources from pending suggestions without deleting history", async () => {
    mocks.result.mockResolvedValue({ data: [
      { id: "old", source: "فرانس 24 عربي", title: "حرب جديدة", source_topic: "international" },
      { id: "new", source: "BBC عربي", title: "حرب جديدة", source_topic: "international" },
    ], error: null });
    const pending = await GET(new NextRequest("https://www.albaalaagh.com/api/admin/news?status=pending&view=important"));
    expect((await pending.json()).map((item: { id: string }) => item.id)).toEqual(["new"]);
    const history = await GET(new NextRequest("https://www.albaalaagh.com/api/admin/news?status=approved"));
    expect(await history.json()).toHaveLength(2);
  });

  it("does not read the database for an unauthenticated request", async () => {
    mocks.auth.mockResolvedValue(NextResponse.json({ error: "Unauthorized" }, { status: 401 }));
    const response = await GET(new NextRequest("https://www.albaalaagh.com/api/admin/news?slug=muv3kmqg"));
    expect(response.status).toBe(401);
    expect(mocks.from).not.toHaveBeenCalled();
  });
});
