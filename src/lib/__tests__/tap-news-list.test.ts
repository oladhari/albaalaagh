import { expect, it } from "vitest";
import { parseTapNewsList } from "../tap-news-list";
import { selectImportantNews } from "../news-feed";

it("imports TAP headline cards with their own excerpts and Tunis publication times", () => {
  const page = new URL("https://www.tap.info.tn/ar/Portal-Top-News");
  const href = "/ar/Portal-Top-News/20903809-قانون-المالية";
  const title = "قانون المالية لسنة 2027 يصدر بالرائد الرسمي";
  const html = `<table>
    <tr><td class="NewsItemHeadline"><a href="${href}">${title}</a></td></tr>
    <tr><td class="NewsItemText">11/12/2026 17:33, تونس</td></tr>
    <tr><td></td></tr>
    <tr><td><a href="${href}"><img src="photo.jpg"></a></td>
        <td><a href="${href}">صدر القانون بالرائد الرسمي.</a></td></tr>
    <tr><td class="NewsItemHeadline"><a href="/ar/another-list/20903809-قانون-المالية">نسخة مكررة</a></td></tr>
    <tr><td class="NewsItemText">11/12/2026 17:33, تونس</td></tr>
    <tr><td class="NewsItemHeadline"><a href="https://example.org/ar/Portal-Top-News/20903810-other">Unrelated</a></td></tr>
    <tr><td class="NewsItemText">11/12/2026 16:44, تونس</td></tr>
    <tr><td class="NewsItemHeadline"><a href="?pg=2">2</a></td></tr>
  </table>`;
  const stories = parseTapNewsList(html, page);
  expect(stories).toEqual([{
    title,
    link: new URL(href, page).href,
    isoDate: "2026-12-11T16:33:00.000Z",
    contentSnippet: "صدر القانون بالرائد الرسمي.",
  }]);
  expect(selectImportantNews([{ title, geo: "tunisia", published_at: stories[0].isoDate }])).toHaveLength(1);
});
