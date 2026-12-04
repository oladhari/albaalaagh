import { describe, expect, it } from "vitest";
import { videoDescription } from "@/lib/video-metadata";

describe("videoDescription", () => {
  const title = "منبر الأحد | قراءة في أحداث الأسبوع";

  it("uses the editorial description when the source opens with the title", () => {
    expect(videoDescription(
      `${title}\n\nقراءة في المستجدات السياسية في تونس\nومناقشة أبرز الأحداث الدولية.\n\n#البلاغ`,
      title,
    )).toBe("قراءة في المستجدات السياسية في تونس ومناقشة أبرز الأحداث الدولية.");
  });

  it("skips the repeated title and standalone links in a single block", () => {
    expect(videoDescription(
      `${title}\nhttps://www.albaalaagh.com\nضيف الحلقة يتناول أبرز أحداث الأسبوع.`,
      title,
    )).toBe("ضيف الحلقة يتناول أبرز أحداث الأسبوع.");
  });

  it("uses the title when the source has no editorial description", () => {
    expect(videoDescription(null, title)).toBe(title);
    expect(videoDescription(`${title}\n\n#البلاغ`, title)).toBe(title);
    expect(videoDescription(`${title}\r\nإعداد\r\nالدكتور شكري مجولي\r\nتقديم\r\nأسامة العذاري`, title)).toBe(title);
  });

  it("uses the synopsis instead of a guest biography or the broadcast schedule", () => {
    expect(videoDescription([
      title,
      "👤 ضيف الحلقة: الأستاذ أحمد كامل\nصحفي وباحث في الشؤون السياسية والإعلامية",
      "📅 السبت 28 نوفمبر 2026\n🕘 الساعة 21:00 بتوقيت تونس\n📺 بث مباشر على قناة البلاغ الرقمية",
      "🎙️ إعداد وتقديم: أسامة العذاري",
      "🌍 تتناول الحلقة دور وسائل الإعلام في تشكيل الرأي العام.",
    ].join("\n\n"), title)).toBe("تتناول الحلقة دور وسائل الإعلام في تشكيل الرأي العام.");
    expect(videoDescription(`${title}\n\nضيف الحلقة يتناول أبرز أحداث الأسبوع.`, title))
      .toBe("ضيف الحلقة يتناول أبرز أحداث الأسبوع.");
  });
});
