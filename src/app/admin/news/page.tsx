"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { timeAgo, toDateTimeLocal } from "@/lib/utils";
import type { NewsArticle, NewsCitation } from "@/types";
import type { NewsImportMatch } from "@/lib/news-import-review";
import CoverUpload from "@/components/admin/CoverUpload";
import PersonPhotoPicker, { type PersonPhoto } from "@/components/admin/PersonPhotoPicker";
import BufferShareButton from "@/components/admin/BufferShareButton";

type Filter = "important" | "pending" | "approved" | "rejected" | "priority";
type Tone   = "accountability" | "neutral" | "positive";

const TONES: { value: Tone; label: string; color: string }[] = [
  { value: "accountability", label: "مساءلة",  color: "#FF6B6B" },
  { value: "neutral",        label: "محايد",    color: "#C9A844" },
  { value: "positive",       label: "إيجابي",   color: "#6BCB77" },
];

interface Preview {
  newsId:         string;
  title:          string;
  excerpt:        string;
  content:        string;
  image_url:      string | null;
  facebook_image: string | null;
  geo:            string;
  category:       string;
  published_at:   string;
  tone:           Tone;
  citations:      NewsCitation[];
  needs_internal_review?: boolean;
  editMode?:      boolean;
  savedDraft?:    boolean;
  sourceUnavailable?: boolean;
}

const VALID_CATEGORIES = ["سياسة", "اقتصاد", "مجتمع", "قضاء", "أمن", "رياضة", "ثقافة", "تكنولوجيا", "بيئة", "صحة", "تعليم", "عام"];
const VALID_GEOS = ["tunisia", "arab", "international", "general"];

const GOLD  = "#C9A844";
const DIM   = "#9A9070";
const GREEN = "#6BCB77";
const RED   = "#FF6B6B";
const inputStyle = {
  background: "#111008",
  border: "1px solid #2E2A18",
  color: "#F0EAD6",
  borderRadius: 8,
  padding: "8px 12px",
  width: "100%",
  outline: "none",
  fontFamily: "inherit",
  fontSize: 13,
  resize: "vertical" as const,
};

export default function AdminNewsPage() {
  const router = useRouter();
  const [items, setItems]         = useState<NewsArticle[]>([]);
  const [filter, setFilter]       = useState<Filter>("important");
  const [loading, setLoading]     = useState(true);
  const [working, setWorking]     = useState<string | null>(null);
  const [generating, setGenerating] = useState<string | null>(null);
  const [generatingImage, setGeneratingImage] = useState(false);
  const [generatingFbImage, setGeneratingFbImage] = useState(false);
  const [preview, setPreview]     = useState<Preview | null>(null);
  const [personPhotos, setPersonPhotos] = useState<PersonPhoto[]>([]);
  const [publishing, setPublishing]   = useState(false);
  const [published, setPublished]     = useState<Record<string, string>>({});
  const [deleting, setDeleting]       = useState<string | null>(null);
  const [urlInput, setUrlInput]       = useState("");
  const [fetchingUrl, setFetchingUrl] = useState(false);
  const [importReview, setImportReview] = useState<{ url: string; matches: NewsImportMatch[]; partial: boolean } | null>(null);
  const [importError, setImportError] = useState("");
  const [editUrl, setEditUrl] = useState("");
  const [loadingEdit, setLoadingEdit] = useState(false);
  const [editError, setEditError] = useState("");

  const load = useCallback(async (status: Filter) => {
    setLoading(true);
    const apiStatus = status === "priority" || status === "important" ? "pending" : status;
    const res  = await fetch(`/api/admin/news?status=${apiStatus}${status === "important" ? "&view=important" : ""}`, { credentials: "include" });
    const data = await res.json();
    const all  = Array.isArray(data) ? data : [];
    setItems(status === "priority" ? all.filter((n: any) => (n.priority_score ?? 0) >= 5) : all);
    setLoading(false);
  }, []);

  useEffect(() => { load(filter); }, [filter, load]);

  const update = async (id: string, status: NewsArticle["status"]) => {
    setWorking(id);
    try {
      const res = await fetch("/api/admin/news", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ id, status }),
      });
      if (!res.ok) {
        const data = await res.json();
        alert(data.error ?? "تعذّر تحديث الخبر");
        return;
      }
      setItems((prev) => prev.filter((n) => n.id !== id));
    } finally {
      setWorking(null);
    }
  };

  const generate = async (news: NewsArticle, tone: Tone = "accountability") => {
    setGenerating(news.id);
    setPreview(null);
    setPersonPhotos([]);
    try {
      const res  = await fetch(`/api/admin/news/${news.id}/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ tone }),
      });
      const data = await res.json();
      if (!res.ok) { alert(data.error ?? "خطأ في الإنشاء"); return; }
      setPreview({
        newsId:         news.id,
        title:          data.title,
        excerpt:        data.excerpt,
        content:        data.content,
        image_url:      data.image_url,
        facebook_image: null,
        geo:            data.geo ?? "tunisia",
        category:       data.category ?? "سياسة",
        published_at:   toDateTimeLocal(),
        tone,
        citations:       data.citations ?? [],
        needs_internal_review: Boolean(data.needs_internal_review),
      });
    } finally {
      setGenerating(null);
    }
  };

  const generateImage = async () => {
    if (!preview) return;
    setGeneratingImage(true);
    try {
      const res = await fetch("/api/admin/images/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ title: preview.title, excerpt: preview.excerpt, target: "news", personPhotos }),
      });
      const data = await res.json();
      if (!res.ok) { alert(data.error ?? "خطأ في إنشاء الصورة"); return; }
      setPreview((p) => p && ({ ...p, image_url: data.url }));
      if (data.failedPeople?.length) {
        alert(`تعذر تحميل صورة: ${data.failedPeople.join("، ")} — تم إنشاء الصورة بدون استخدام صورتهم الحقيقية. تحقق من الرابط.`);
      }
    } finally {
      setGeneratingImage(false);
    }
  };

  const generateFacebookImage = async () => {
    if (!preview) return;
    setGeneratingFbImage(true);
    try {
      const res = await fetch("/api/admin/images/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ title: preview.title, excerpt: preview.excerpt, target: "facebook", personPhotos }),
      });
      const data = await res.json();
      if (!res.ok) { alert(data.error ?? "خطأ في إنشاء الصورة"); return; }
      setPreview((p) => p && ({ ...p, facebook_image: data.url }));
      if (data.failedPeople?.length) {
        alert(`تعذر تحميل صورة: ${data.failedPeople.join("، ")} — تم إنشاء الصورة بدون استخدام صورتهم الحقيقية. تحقق من الرابط.`);
      }
    } finally {
      setGeneratingFbImage(false);
    }
  };

  const openEdit = useCallback((news: any) => {
    const rawCat = news.category ?? "سياسة";
    const rawGeo = news.geo ?? "general";
    setPersonPhotos([]);
    setPreview({
      newsId:         news.id,
      title:          news.title,
      excerpt:        news.excerpt ?? "",
      content:        news.content ?? "",
      image_url:      news.image_url ?? null,
      facebook_image: news.facebook_image ?? null,
      geo:            VALID_GEOS.includes(rawGeo) ? rawGeo : "general",
      category:       VALID_CATEGORIES.includes(rawCat) ? rawCat : "عام",
      published_at:   news.published_at
        ? toDateTimeLocal(news.published_at)
        : toDateTimeLocal(),
      tone:           "accountability" as Tone,
      citations:      news.news_citations ?? [],
      needs_internal_review: false,
      editMode:       news.status !== "pending",
      savedDraft:     news.status === "pending",
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const editByLink = useCallback(async (value: string) => {
    setLoadingEdit(true);
    setEditError("");
    try {
      const url = new URL(value, window.location.origin);
      if (url.origin !== window.location.origin || !/^\/taqrir\/[^/]+\/?$/.test(url.pathname)) {
        throw new Error("أدخل رابط تقرير من موقع البلاغ");
      }
      const slug = url.pathname.split("/").filter(Boolean).pop()!;
      const res = await fetch(`/api/admin/news?slug=${encodeURIComponent(slug)}`, { credentials: "include" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "تعذر تحميل التقرير");
      openEdit(data);
    } catch (error) {
      setEditError(error instanceof Error ? error.message : "تعذر تحميل التقرير");
    } finally {
      setLoadingEdit(false);
    }
  }, [openEdit]);

  useEffect(() => {
    const slug = new URLSearchParams(window.location.search).get("edit");
    if (slug) {
      const value = `${window.location.origin}/taqrir/${encodeURIComponent(slug)}`;
      setEditUrl(value);
      void editByLink(value);
    }
  }, [editByLink]);

  const publish = async () => {
    if (!preview) return;
    setPublishing(true);
    try {
      const method = preview.editMode ? "PATCH" : "POST";
      const res = await fetch(`/api/admin/news/${preview.newsId}/publish`, {
        method,
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          ...preview,
          published_at: new Date(preview.published_at).toISOString(),
        }),
      });
      const data = await res.json();
      if (!res.ok) { alert(data.error ?? "خطأ في النشر"); return; }
      if (!preview.editMode) {
        setPublished((prev) => ({ ...prev, [preview.newsId]: data.url }));
        setItems((prev) => prev.filter((n) => n.id !== preview.newsId));
      }
      setPreview(null);
    } finally {
      setPublishing(false);
    }
  };

  const hardDelete = async (id: string) => {
    if (!confirm("حذف هذا الخبر نهائياً؟")) return;
    setDeleting(id);
    await fetch("/api/admin/news", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ id }),
    });
    setItems((prev) => prev.filter((n) => n.id !== id));
    setDeleting(null);
  };

  const fromUrl = async (url: string, review: boolean) => {
    if (!url.trim() || fetchingUrl) return;
    setFetchingUrl(true);
    setImportError("");
    if (review) setImportReview(null);
    try {
      const res = await fetch("/api/admin/news/from-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ url: url.trim(), review }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "تعذّر جلب الرابط.");
      if (review) {
        setImportReview({ url: url.trim(), matches: data.matches, partial: data.partial });
        return;
      }
      setPersonPhotos([]);
      setPreview({
        newsId:         data.newsId,
        title:          data.title,
        excerpt:        data.excerpt,
        content:        data.content,
        image_url:      data.image_url,
        facebook_image: null,
        geo:            data.geo ?? "general",
        category:       data.category ?? "عام",
        published_at:   toDateTimeLocal(),
        tone:           "accountability",
        citations:      data.citations ?? [],
        needs_internal_review: Boolean(data.needs_internal_review),
        sourceUnavailable: Boolean(data.sourceUnavailable),
      });
      setImportReview(null);
      setUrlInput("");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (error) {
      setImportError(error instanceof Error ? error.message : "تعذّر جلب الرابط.");
    } finally {
      setFetchingUrl(false);
    }
  };

  const fetchFresh = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/cron/fetch-news", { credentials: "include" });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error ?? "تعذر جلب الأخبار الجديدة");
        return;
      }
      await load(filter);
    } catch {
      alert("تعذر الاتصال بخدمة جلب الأخبار");
    } finally {
      setLoading(false);
    }
  };

  const LABELS: Record<Filter, string> = {
    important: "أهم الأخبار",
    priority: "⭐ أولوية",
    pending:  "كل الأخبار الجديدة",
    approved: "موافق عليها",
    rejected: "مرفوضة",
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-8">
        <h1 className="text-2xl font-black" style={{ color: "#F0EAD6" }}>قائمة الأخبار</h1>
        <div className="flex gap-3">
          <button
            onClick={() => router.push("/admin/news/new")}
            className="px-4 py-2 rounded-full text-sm font-bold"
            style={{ background: "linear-gradient(135deg, #C9A844, #9A7B28)", color: "#111008" }}
          >
            ✍️ كتابة تقرير
          </button>
          <button
            onClick={fetchFresh}
            disabled={loading}
            className="px-4 py-2 rounded-full text-sm font-bold border transition-all"
            style={{ borderColor: "#2E2A18", color: DIM }}
          >
            {loading ? "جارٍ التحميل..." : "جلب أخبار جديدة ↺"}
          </button>
        </div>
      </div>

      {/* From URL */}
      <div className="mb-6 p-3 rounded-xl" style={{ background: "#1A1810", border: "1px solid #2E2A18" }}>
        <label htmlFor="edit-report-url" className="block text-sm font-bold mb-2" style={{ color: GOLD }}>تعديل تقرير بالرابط</label>
        <div className="flex gap-2">
          <input id="edit-report-url" value={editUrl} onChange={(e) => setEditUrl(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && !loadingEdit && editByLink(editUrl)}
            placeholder="الصق رابط التقرير المنشور على موقع البلاغ" style={inputStyle} />
          <button onClick={() => editByLink(editUrl)} disabled={loadingEdit || !editUrl.trim()}
            className="px-4 py-2 rounded-lg text-sm font-bold shrink-0" style={{ color: GOLD, border: `1px solid ${GOLD}` }}>
            {loadingEdit ? "جارٍ التحميل..." : "✏️ فتح للتعديل"}
          </button>
        </div>
        {editError && <p role="alert" className="text-sm mt-2" style={{ color: RED }}>{editError}</p>}
      </div>
      <div
        className="flex flex-wrap gap-2 mb-6 p-3 rounded-xl"
        style={{ background: "#1A1810", border: "1px solid #2E2A18" }}
      >
        <input
          type="url"
          value={urlInput}
          onChange={(e) => {
            setUrlInput(e.target.value);
            setImportReview(null);
            setImportError("");
          }}
          disabled={fetchingUrl}
          onKeyDown={(e) => e.key === "Enter" && void fromUrl(urlInput, true)}
          placeholder="ألصق رابط الخبر"
          aria-label="رابط الخبر"
          className="min-w-0"
          style={{ ...inputStyle, resize: "none", flex: "1 1 15rem" }}
        />
        <button
          onClick={() => void fromUrl(urlInput, true)}
          disabled={fetchingUrl || !urlInput.trim()}
          className="px-4 py-2 rounded-lg text-sm font-bold shrink-0"
          style={{
            background: fetchingUrl || !urlInput.trim() ? "#2E2A18" : `linear-gradient(135deg, ${GOLD}, #9A7B28)`,
            color: fetchingUrl || !urlInput.trim() ? DIM : "#111008",
          }}
        >
          {fetchingUrl ? "جارٍ الجلب…" : "مراجعة الرابط"}
        </button>
      </div>

      {importError && <p role="alert" className="mb-4 text-sm" style={{ color: RED }}>{importError}</p>}
      {importReview && (
        <section aria-labelledby="news-import-review" className="mb-6 rounded-xl p-4 space-y-3" style={{ background: "#1A1810" }}>
          <h2 id="news-import-review" className="text-sm font-bold" style={{ color: GOLD }}>الأخبار ذات الصلة</h2>
          {importReview.partial && <p className="text-sm" style={{ color: DIM }}>تعذّر إكمال جزء من البحث. يمكنك متابعة إنشاء المسودة.</p>}
          {!importReview.partial && importReview.matches.length === 0 && (
            <p className="text-sm" style={{ color: DIM }}>لم تظهر أخبار مشابهة في البحث.</p>
          )}
          {importReview.matches.length > 0 && (
            <ul className="space-y-2">
              {importReview.matches.map((match) => (
                <li key={match.id} className="rounded-lg border border-[#2E2A18] px-3 py-2">
                  {/^(https?:)\/\//i.test(match.url) ? (
                    <a href={match.url} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold underline">{match.title}</a>
                  ) : <span className="text-sm font-semibold">{match.title}</span>}
                  <p className="mt-1 text-xs" style={{ color: DIM }}>
                    {match.source} · {new Date(match.published_at).toLocaleDateString("ar-TN", { timeZone: "Africa/Tunis" })}
                    {" · "}{match.status === "pending" ? "قيد المراجعة" : match.status === "approved" ? "منشور" : "مرفوض"}
                    {match.sameUrl && " · نفس رابط المصدر"}
                  </p>
                </li>
              ))}
            </ul>
          )}
          <div className="flex flex-wrap gap-3">
            <button onClick={() => void fromUrl(importReview.url, false)} disabled={fetchingUrl}
              className="rounded-lg px-4 py-2 text-sm font-bold disabled:opacity-50" style={{ background: GOLD, color: "#111008" }}>
              {fetchingUrl ? "جارٍ إعداد المسودة…" : "متابعة إنشاء خبر"}
            </button>
            <button onClick={() => { setImportReview(null); setImportError(""); }} disabled={fetchingUrl}
              className="px-3 py-2 text-sm" style={{ color: DIM }}>إلغاء</button>
          </div>
        </section>
      )}

      {/* Filter tabs */}
      <div className="flex gap-2 mb-6 flex-wrap">
        {(["important", "pending", "priority", "approved", "rejected"] as Filter[]).map((tab) => (
          <button
            key={tab}
            onClick={() => setFilter(tab)}
            className="px-4 py-1.5 rounded-full text-sm font-medium border transition-all"
            style={{
              borderColor: filter === tab ? GOLD : "#2E2A18",
              color:       filter === tab ? GOLD : DIM,
              background:  filter === tab ? "rgba(201,168,68,0.08)" : "transparent",
            }}
          >
            {LABELS[tab]}
          </button>
        ))}
      </div>

      {filter === "important" && <p className="text-sm mb-5" style={{ color: DIM }}>
        مختارات من آخر 24 ساعة: حتى 12 خبرًا مهمًا من تونس و12 من الأخبار العربية والدولية، مع تقليل التكرار. أخبار التقنية والعلوم تبقى كاملة. تجد بقية المواد في «كل الأخبار الجديدة».
      </p>}
      {/* Preview / Edit panel */}
      {preview && (
        <div
          className="mb-6 p-5 rounded-xl space-y-4"
          style={{ background: "#1A1810", border: `1px solid ${GOLD}44` }}
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold" style={{ color: GOLD }}>
              {preview.editMode ? "✏️ تعديل التقرير" : "📝 معاينة التقرير — يمكنك التعديل قبل النشر"}
            </h2>
            <button onClick={() => setPreview(null)} className="text-xs" style={{ color: DIM }}>✕ إلغاء</button>
          </div>

          {preview.needs_internal_review && (
            <div
              className="p-3 rounded-lg text-sm"
              style={{ background: "rgba(255,107,107,0.1)", border: "1px solid rgba(255,107,107,0.35)", color: RED }}
            >
              ⚠️ هذه المسودة تتناول مادة سياسية أو انتخابية أو نزاعاً أو ادعاءات حساسة، وتتطلب تدقيقاً تحريرياً إضافياً قبل النشر.
            </div>
          )}

          {preview.sourceUnavailable && (
            <p className="text-sm" style={{ color: GOLD }}>
              تعذّر جلب النص الكامل من المصدر. يمكنك كتابة الخبر وإضافة المصادر التي راجعتها.
            </p>
          )}

          {/* Tone switcher — only for generated (non-edit) previews */}
          {!preview.editMode && !preview.savedDraft && !preview.sourceUnavailable && (
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs shrink-0" style={{ color: DIM }}>أسلوب التقرير:</span>
              {TONES.map((t) => (
                <button
                  key={t.value}
                  disabled={generating === preview.newsId}
                  onClick={() => generate({ id: preview.newsId } as NewsArticle, t.value)}
                  className="px-3 py-1 rounded-full text-xs font-bold border transition-all"
                  style={{
                    borderColor: preview.tone === t.value ? t.color : "#2E2A18",
                    color:       preview.tone === t.value ? "#111008" : DIM,
                    background:  preview.tone === t.value ? t.color : "transparent",
                  }}
                >
                  {generating === preview.newsId && preview.tone === t.value ? "⏳..." : t.label}
                </button>
              ))}
            </div>
          )}

          <PersonPhotoPicker people={personPhotos} onChange={setPersonPhotos} />

          {/* Article cover image */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="block text-xs font-semibold" style={{ color: DIM }}>صورة المقال (16:9)</label>
              <button
                type="button"
                onClick={generateImage}
                disabled={generatingImage || !preview.title}
                className="px-3 py-1 rounded-full text-xs font-bold border transition-all disabled:opacity-50"
                style={{ borderColor: GOLD, color: GOLD, background: "rgba(201,168,68,0.08)" }}
              >
                {generatingImage ? "⏳ جاري الإنشاء..." : "🎨 إنشاء صورة بالذكاء الاصطناعي"}
              </button>
            </div>
            <CoverUpload
              currentUrl={preview.image_url ?? ""}
              onUploaded={(url) => setPreview((p) => p && ({ ...p, image_url: url }))}
            />
            <input
              type="url"
              style={{ ...inputStyle, resize: undefined, marginTop: 8, fontSize: 12 }}
              placeholder="أو الصق رابط الصورة مباشرة..."
              value={preview.image_url ?? ""}
              onChange={(e) => setPreview((p) => p && ({ ...p, image_url: e.target.value || null }))}
              onFocus={(e) => (e.target.style.borderColor = GOLD)}
              onBlur={(e)  => (e.target.style.borderColor = "#2E2A18")}
            />
          </div>

          {/* Facebook image (1:1 square) */}
          <div
            className="p-3 rounded-xl"
            style={{ background: "rgba(24,119,242,0.06)", border: "1px solid rgba(24,119,242,0.2)" }}
          >
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-semibold" style={{ color: "#4A90E2" }}>
                📘 صورة فيسبوك (1:1 مربعة) — اختياري
              </label>
              <button
                type="button"
                onClick={generateFacebookImage}
                disabled={generatingFbImage || !preview.title}
                className="px-3 py-1 rounded-full text-xs font-bold border transition-all disabled:opacity-50"
                style={{ borderColor: "#4A90E2", color: "#4A90E2", background: "rgba(74,144,226,0.08)" }}
              >
                {generatingFbImage ? "⏳ جاري الإنشاء..." : "🎨 إنشاء بالذكاء الاصطناعي"}
              </button>
            </div>
            <p className="text-xs mb-2" style={{ color: DIM }}>
              إذا رفعت صورة هنا، سيُنشر على فيسبوك كصورة بدلاً من رابط — وصول أعلى. الرابط سيُضاف تلقائياً في أول تعليق.
            </p>
            <CoverUpload
              currentUrl={preview.facebook_image ?? ""}
              onUploaded={(url) => setPreview((p) => p && ({ ...p, facebook_image: url }))}
              aspect={1}
              outputWidth={1080}
              outputHeight={1080}
            />
            {preview.facebook_image && (
              <button
                onClick={() => setPreview((p) => p && ({ ...p, facebook_image: null }))}
                className="text-xs mt-1"
                style={{ color: DIM }}
              >
                ✕ إزالة صورة فيسبوك
              </button>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1" style={{ color: DIM }}>العنوان</label>
            <textarea
              rows={2}
              style={inputStyle}
              value={preview.title}
              onChange={(e) => setPreview((p) => p && ({ ...p, title: e.target.value }))}
              onFocus={(e) => (e.target.style.borderColor = GOLD)}
              onBlur={(e)  => (e.target.style.borderColor = "#2E2A18")}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1" style={{ color: DIM }}>المقدمة</label>
            <textarea
              rows={3}
              style={inputStyle}
              value={preview.excerpt}
              onChange={(e) => setPreview((p) => p && ({ ...p, excerpt: e.target.value }))}
              onFocus={(e) => (e.target.style.borderColor = GOLD)}
              onBlur={(e)  => (e.target.style.borderColor = "#2E2A18")}
            />
          </div>

          <div className="flex gap-3">
            <div className="flex-1">
              <label className="block text-xs font-semibold mb-1" style={{ color: DIM }}>التصنيف</label>
              <select
                style={{ ...inputStyle, resize: undefined }}
                value={preview.category}
                onChange={(e) => setPreview((p) => p && ({ ...p, category: e.target.value }))}
                onFocus={(e) => (e.target.style.borderColor = GOLD)}
                onBlur={(e)  => (e.target.style.borderColor = "#2E2A18")}
              >
                {["سياسة", "اقتصاد", "مجتمع", "قضاء", "أمن", "رياضة", "ثقافة", "تكنولوجيا", "بيئة", "صحة", "تعليم", "عام"].map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div className="flex-1">
              <label className="block text-xs font-semibold mb-1" style={{ color: DIM }}>المنطقة الجغرافية</label>
              <select
                style={{ ...inputStyle, resize: undefined }}
                value={preview.geo}
                onChange={(e) => setPreview((p) => p && ({ ...p, geo: e.target.value }))}
                onFocus={(e) => (e.target.style.borderColor = GOLD)}
                onBlur={(e)  => (e.target.style.borderColor = "#2E2A18")}
              >
                <option value="tunisia">🇹🇳 تونس</option>
                <option value="arab">🌍 عربي</option>
                <option value="international">🌐 دولي</option>
                <option value="general">📰 عام</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1" style={{ color: DIM }}>تاريخ النشر</label>
            <input
              type="datetime-local"
              style={{ ...inputStyle, resize: undefined }}
              value={preview.published_at}
              onChange={(e) => setPreview((p) => p && ({ ...p, published_at: e.target.value }))}
              onFocus={(e) => (e.target.style.borderColor = GOLD)}
              onBlur={(e)  => (e.target.style.borderColor = "#2E2A18")}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1" style={{ color: DIM }}>المحتوى (HTML)</label>
            <textarea
              rows={10}
              style={inputStyle}
              value={preview.content}
              onChange={(e) => setPreview((p) => p && ({ ...p, content: e.target.value }))}
              onFocus={(e) => (e.target.style.borderColor = GOLD)}
              onBlur={(e)  => (e.target.style.borderColor = "#2E2A18")}
            />
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-semibold" style={{ color: DIM }}>المصادر الظاهرة للقراء</label>
              <button
                type="button"
                onClick={() => setPreview((p) => p && ({
                  ...p,
                  citations: [...p.citations, { name: "", url: "", kind: "media", is_primary: false }],
                }))}
                className="px-3 py-1 rounded-lg text-xs font-bold border"
                style={{ borderColor: GOLD, color: GOLD }}
              >
                + إضافة مصدر
              </button>
            </div>
            {preview.citations.map((citation, index) => (
              <div key={`${citation.url}-${index}`} className="grid grid-cols-1 md:grid-cols-[1fr_2fr_auto] gap-2">
                <input
                  style={{ ...inputStyle, resize: undefined }}
                  placeholder="اسم المصدر"
                  value={citation.name}
                  onChange={(e) => setPreview((p) => p && ({
                    ...p,
                    citations: p.citations.map((item, i) => i === index ? { ...item, name: e.target.value } : item),
                  }))}
                />
                <input
                  type="url"
                  style={{ ...inputStyle, resize: undefined }}
                  placeholder="رابط المادة الأصلية"
                  value={citation.url}
                  onChange={(e) => setPreview((p) => p && ({
                    ...p,
                    citations: p.citations.map((item, i) => i === index ? { ...item, url: e.target.value } : item),
                  }))}
                />
                <button
                  type="button"
                  onClick={() => setPreview((p) => p && ({ ...p, citations: p.citations.filter((_, i) => i !== index) }))}
                  className="px-3 rounded-lg text-xs"
                  style={{ color: RED }}
                >
                  حذف
                </button>
              </div>
            ))}
            {preview.citations.length === 0 && (
              <p className="text-xs" style={{ color: RED }}>يجب إضافة مصدر موثوق واحد على الأقل قبل النشر.</p>
            )}
          </div>

          <div className="flex items-center gap-3 pt-1">
            <button
              onClick={publish}
              disabled={publishing || !preview.content.trim() || preview.citations.every((citation) => !citation.name.trim() || !citation.url.trim())}
              className="px-5 py-2.5 rounded-full text-sm font-bold"
              style={{ background: `linear-gradient(135deg, ${GOLD}, #9A7B28)`, color: "#111008" }}
            >
              {publishing ? "⏳ جارٍ الحفظ..." : preview.editMode ? "💾 حفظ التعديلات" : "🚀 نشر على الموقع وفيسبوك وإنستغرام وتيليغرام وX ولينكدإن"}
            </button>
            <button onClick={() => setPreview(null)} className="text-xs" style={{ color: DIM }}>
              إلغاء
            </button>
          </div>
        </div>
      )}

      {/* List */}
      <div className="space-y-3">
        {loading && (
          <div className="text-center py-12">
            <p className="text-sm" style={{ color: DIM }}>جارٍ التحميل...</p>
          </div>
        )}

        {!loading && items.length === 0 && (
          <div className="text-center py-12">
            <p className="text-sm" style={{ color: DIM }}>
              {filter === "pending" || filter === "important" ? "لا توجد أخبار جديدة — اضغط «جلب أخبار جديدة» أعلاه" : "لا توجد عناصر في هذه الفئة"}
            </p>
          </div>
        )}

        {items.map((news) => {
          const priority = (news as any).priority_score ?? 0;
          const isUrgent = priority >= 8;
          const isHigh   = priority >= 5 && priority < 8;
          const isPreviewing = preview?.newsId === news.id;
          const doneUrl = published[news.id];

          return (
            <div key={news.id}>
              <div
                className="flex gap-4 p-4 rounded-xl"
                style={{
                  background:  isPreviewing ? "rgba(201,168,68,0.06)" : isUrgent ? "rgba(255,107,107,0.06)" : isHigh ? "rgba(201,168,68,0.06)" : "#1A1810",
                  border:      isPreviewing ? `1px solid ${GOLD}66` : isUrgent ? "1px solid rgba(255,107,107,0.3)" : isHigh ? "1px solid rgba(201,168,68,0.25)" : "1px solid #2E2A18",
                  opacity:     working === news.id ? 0.5 : 1,
                }}
              >
                {news.image_url && (
                  <img
                    src={news.image_url}
                    alt=""
                    className="w-24 h-16 rounded-lg object-cover shrink-0"
                    onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = "none"; }}
                  />
                )}

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1 flex-wrap">
                    {isUrgent && (
                      <span className="text-xs px-2 py-0.5 rounded-full font-bold" style={{ background: "rgba(255,107,107,0.2)", color: RED }}>⭐⭐ عاجل</span>
                    )}
                    {isHigh && !isUrgent && (
                      <span className="text-xs px-2 py-0.5 rounded-full font-bold" style={{ background: "rgba(201,168,68,0.2)", color: GOLD }}>⭐ أولوية</span>
                    )}
                    <span className="text-xs px-2 py-0.5 rounded-full font-medium" style={{ background: "rgba(201,168,68,0.12)", color: GOLD }}>
                      {news.source}
                    </span>
                    {(news as any).submitted_by_writer?.name && (
                      <span className="text-xs px-2 py-0.5 rounded-full font-medium" style={{ background: "rgba(74,144,226,0.15)", color: "#4A90E2" }}>
                        ✍️ {(news as any).submitted_by_writer.name}
                      </span>
                    )}
                    {news.category && (
                      <span className="text-xs" style={{ color: DIM }}>{news.category}</span>
                    )}
                    {(news as any).geo && (
                      <span className="text-xs px-2 py-0.5 rounded-full" style={{ background: "rgba(107,203,119,0.1)", color: GREEN }}>
                        {(({ tunisia: "🇹🇳 تونس", arab: "🌍 عربي", international: "🌐 دولي", general: "📰 عام" } as Record<string, string>)[(news as any).geo]) ?? (news as any).geo}
                      </span>
                    )}
                    <span className="text-xs mr-auto" style={{ color: DIM }}>{timeAgo(news.published_at)}</span>
                  </div>
                  <p className="text-sm font-semibold leading-snug mb-1" style={{ color: "#F0EAD6" }}>{news.title}</p>
                  {news.excerpt && (
                    <p className="text-xs line-clamp-2 mb-1" style={{ color: DIM }}>{news.excerpt}</p>
                  )}
                  <a href={news.url} target="_blank" rel="noopener noreferrer" className="text-xs" style={{ color: DIM }}>
                    المصدر الأصلي ↗
                  </a>
                </div>

                <div className="flex flex-col gap-2 shrink-0 justify-center">
                  {news.status === "approved" && news.source === "البلاغ" && (
                    <BufferShareButton id={news.id} kind="news" />
                  )}
                  {filter !== "approved" && !(news.status === "pending" && news.source === "البلاغ") && (
                    <button
                      onClick={() => update(news.id, "approved")}
                      disabled={working === news.id}
                      className="px-3 py-1.5 rounded-lg text-xs font-bold"
                      style={{ background: "rgba(107,203,119,0.15)", color: GREEN }}
                    >
                      {working === news.id ? "..." : "نشر ✓"}
                    </button>
                  )}
                  {filter !== "rejected" && (
                    <button
                      onClick={() => update(news.id, "rejected")}
                      disabled={working === news.id}
                      className="px-3 py-1.5 rounded-lg text-xs font-bold"
                      style={{ background: "rgba(255,107,107,0.15)", color: RED }}
                    >
                      رفض ✗
                    </button>
                  )}
                  {filter !== "pending" && (
                    <button
                      onClick={() => update(news.id, "pending")}
                      disabled={working === news.id}
                      className="px-3 py-1.5 rounded-lg text-xs font-bold"
                      style={{ background: "rgba(201,168,68,0.1)", color: GOLD }}
                    >
                      إعادة
                    </button>
                  )}

                  {/* Hard delete — rejected items or non-البلاغ approved items */}
                  {(filter === "rejected" || (filter === "approved" && (news as any).source !== "البلاغ")) && (
                    <button
                      onClick={() => hardDelete(news.id)}
                      disabled={deleting === news.id || working === news.id}
                      className="px-3 py-1.5 rounded-lg text-xs font-bold"
                      style={{ background: "rgba(255,107,107,0.1)", color: RED, border: "1px solid rgba(255,107,107,0.2)" }}
                    >
                      {deleting === news.id ? "..." : "🗑️"}
                    </button>
                  )}

                  {news.source === "البلاغ" && (
                    <button
                      onClick={() => openEdit(news)}
                      className="px-3 py-1.5 rounded-lg text-xs font-bold"
                      style={{ background: "rgba(201,168,68,0.1)", color: GOLD, border: `1px solid rgba(201,168,68,0.3)` }}
                    >
                      {news.status === "pending" ? "مراجعة ونشر" : "✏️ تعديل"}
                    </button>
                  )}

                  {doneUrl ? (
                    <a
                      href={doneUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 rounded-lg text-xs font-bold text-center"
                      style={{ background: "rgba(201,168,68,0.15)", color: GOLD, textDecoration: "none" }}
                    >
                      ✓ عرض ↗
                    </a>
                  ) : (news as any).source !== "البلاغ" && (
                    generating === news.id ? (
                      <span className="text-xs text-center" style={{ color: GOLD }}>⏳ جارٍ...</span>
                    ) : (
                      <div className="flex flex-col gap-1">
                        {TONES.map((t) => (
                          <button
                            key={t.value}
                            onClick={() => generate(news, t.value)}
                            disabled={working === news.id}
                            className="px-2 py-1 rounded-lg text-xs font-bold border transition-all"
                            style={{ borderColor: t.color + "55", color: t.color, background: t.color + "15" }}
                          >
                            ✍️ {t.label}
                          </button>
                        ))}
                      </div>
                    )
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
