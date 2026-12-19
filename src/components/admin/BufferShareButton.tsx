"use client";

import { useState } from "react";

type ChannelResult = { network: "twitter" | "linkedin"; state: string; url?: string; retryAt?: string };
const names = { twitter: "X", linkedin: "LinkedIn" };
const messages: Record<string, string> = {
  pending: "جارٍ الإرسال عبر Buffer",
  failed_in_buffer: "تعذّر التسليم، راجع المنشور في Buffer",
  rate_limited: "بلغت حصة Buffer حدّها",
  rejected: "رفض Buffer الطلب",
  needs_review: "تعذّر حسم حالة المحاولة السابقة",
  failed: "تعذّرت المشاركة",
};

export default function BufferShareButton({ id, kind }: { id: string; kind: "article" | "news" }) {
  const [loading, setLoading] = useState(false);
  const [channels, setChannels] = useState<ChannelResult[]>();
  const [error, setError] = useState("");

  async function share() {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/admin/buffer-share", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, kind }),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error ?? "تعذّرت المشاركة");
      } else {
        setChannels(result.channels);
      }
    } catch {
      setError("تعذّر الاتصال بالإدارة");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-w-0 flex-col items-start gap-1">
      <button type="button" onClick={share} disabled={loading}
        className="rounded-lg border border-border px-3 py-1.5 text-xs font-bold text-gold disabled:opacity-50">
        {loading ? "جارٍ التحقق…" : "مشاركة على X وLinkedIn"}
      </button>
      <div aria-live="polite" className="max-w-44 text-xs text-text-muted">
        {error && <p>{error}</p>}
        {channels?.map((channel) => (
          <p key={channel.network}>
            {channel.url ? (
              <a href={channel.url} target="_blank" rel="noopener noreferrer" className="text-success underline">
                {names[channel.network]} · عرض المنشور
              </a>
            ) : (
              <>{names[channel.network]} · {messages[channel.state] ?? messages.failed}
                {channel.retryAt && (
                  <time dateTime={channel.retryAt}> · {new Date(channel.retryAt).toLocaleString("ar-TN", { timeZone: "Africa/Tunis" })}</time>
                )}
              </>
            )}
          </p>
        ))}
      </div>
    </div>
  );
}
