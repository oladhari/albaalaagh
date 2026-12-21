import path from "node:path";
import sharp from "sharp";
import { expandCompactUuid } from "@/lib/public-urls";
import { shareImageFile } from "@/lib/share-image";
import { supabase } from "@/lib/supabase";

export const runtime = "nodejs";

const mediaOrigins = new Set([
  "https://media.albaalaagh.com",
  "https://pub-d1e0fa7a4d9348038e0f0ed49d8d459b.r2.dev",
  "https://img.youtube.com",
  "https://i.ytimg.com",
]);

async function readCover(source: string) {
  const url = new URL(source);
  if (!mediaOrigins.has(url.origin) || url.username || url.password) throw Error("Invalid cover origin");
  const res = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(4500) });
  if (!res.ok || !res.headers.get("content-type")?.startsWith("image/") || !res.body) {
    throw Error("Cover unavailable");
  }
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = res.body.getReader();
  while (true) {
    const { done, value: chunk } = await reader.read();
    if (done) break;
    size += chunk.length;
    if (size > 12_000_000) {
      await reader.cancel();
      throw Error("Oversize cover");
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function jpeg(source: string | Buffer) {
  const image = sharp(source, { limitInputPixels: 32_000_000 }).rotate()
    .resize(1280, 720, { fit: "contain", background: "#111008" })
    .flatten({ background: "#111008" });
  // WhatsApp recommends <600 KB. Keep headroom even on high-detail covers.
  for (const quality of [88, 76, 58, 38]) {
    const bytes = await image.clone().jpeg({ quality }).toBuffer();
    if (bytes.length < 500_000) return bytes;
  }
  throw Error("Cannot fit preview image");
}

type Context = { params: Promise<{ kind: string; file: string }> };

export async function GET(_request: Request, { params }: Context) {
  const { kind, file } = await params;
  const match = /^([a-f0-9]{32})-[a-f0-9]{12}\.jpg$/i.exec(file);
  if (!match || (kind !== "news" && kind !== "articles")) return new Response(null, { status: 404 });

  // Resolve only published records, never a client-supplied image URL or a draft.
  const id = expandCompactUuid(match[1]);
  const { data, error } = kind === "news"
    ? await supabase.from("news").select("cover:image_url").eq("id", id)
      .eq("status", "approved").eq("source", "البلاغ").maybeSingle()
    : await supabase.from("articles").select("cover:cover_image").eq("id", id)
      .eq("published", true).eq("status", "published").maybeSingle();
  if (error) return new Response(null, { status: 503, headers: { "Cache-Control": "no-store" } });
  if (!data || file !== shareImageFile(id, data.cover)) return new Response(null, { status: 404 });

  let bytes: Buffer | undefined;
  if (data.cover) {
    try {
      bytes = await jpeg(await readCover(data.cover));
    } catch {
      // Do not cache a transient failure in place of the real artwork.
      console.warn("Share cover unavailable", kind, id);
    }
  }
  const output = bytes ?? await jpeg(path.join(process.cwd(), "public/og-image.png"));
  return new Response(new Uint8Array(output), {
    headers: {
      "Content-Type": "image/jpeg",
      "Content-Length": String(output.length),
      "Cache-Control": bytes ? "public, max-age=3600, s-maxage=86400" : "no-store",
    },
  });
}
