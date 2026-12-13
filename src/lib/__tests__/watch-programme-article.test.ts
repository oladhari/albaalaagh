import { describe, expect, it, vi } from "vitest";
import { updateProgrammeSource } from "../programme-source";

const query = vi.hoisted(() => {
  const chain = {
    select: vi.fn(() => chain),
    eq: vi.fn(() => chain),
    in: vi.fn(() => chain),
    lte: vi.fn(() => chain),
    or: vi.fn(),
  };
  return chain;
});
vi.mock("../supabase", () => ({ supabaseAdmin: { from: () => query } }));
import { getPublicProgrammeEpisodeLinks, programmeArticleEpisodeId } from "../watch-programme-article";

describe("verified programme and watch page links", () => {
  it("uses the explicit source or a single trusted legacy player", () => {
    const legacy = '<iframe src="https://www.youtube.com/embed/ABCDEFGHIJK"></iframe>';
    const source = { programme: "قضايا تربوية", participants: "بلقاسم حسن", broadcastDate: "2026-12-04", videoUrl: "https://www.youtube.com/watch?v=ZXCVBNMASDF" };
    expect(programmeArticleEpisodeId(updateProgrammeSource(legacy, source))).toBe("ZXCVBNMASDF");
    expect(programmeArticleEpisodeId(legacy)).toBe("ABCDEFGHIJK");
    expect(programmeArticleEpisodeId(legacy + legacy)).toBeNull();
    expect(programmeArticleEpisodeId(legacy.replace("www.youtube.com", "example.org"))).toBeNull();
  });

  it("links only one unambiguous published full episode per source", async () => {
    query.or.mockResolvedValue({ data: [
      { id: "cc06bf44-81c3-4ce7-92e4-d9166e248bf7", youtube_video_id: "ABCDEFGHIJK", video_url: "https://media.albaalaagh.com/videos/ABCDEFGHIJK.mp4" },
      { id: "one", youtube_video_id: "ZXCVBNMASDF", video_url: "https://www.youtube.com/watch?v=ZXCVBNMASDF" },
      { id: "two", youtube_video_id: "ZXCVBNMASDF", video_url: "https://media.albaalaagh.com/videos/ZXCVBNMASDF.mp4" },
      { id: "mismatch", youtube_video_id: "POIUYTREWQL", video_url: "https://www.youtube.com/watch?v=HYGTFRDESWA" },
    ] });
    const links = await getPublicProgrammeEpisodeLinks(["ABCDEFGHIJK", "ZXCVBNMASDF", "POIUYTREWQL", null]);
    expect([...links]).toEqual([["ABCDEFGHIJK", "/videos/cc06bf4481c34ce792e4d9166e248bf7"]]);
    expect(query.eq).toHaveBeenCalledWith("published", true);
    expect(query.in).toHaveBeenCalledWith("video_type", ["live", "interview"]);
  });
});
