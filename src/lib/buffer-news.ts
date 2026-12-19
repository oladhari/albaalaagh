import { createHash } from "node:crypto";
import { supabaseAdmin } from "./supabase";
import { shareUrl, type ShareOptions } from "./share-options";

type Network = "twitter" | "linkedin";
type BufferPost = { id: string; channelId: string; status: string; externalLink?: string | null; error?: { message: string } | null };
type Receipt = { network: Network; channelId: string; sourceUrl: string; state: string; post?: BufferPost; updatedAt: string; retryAt?: string };
type BufferInput = {
  channelId: string;
  text: string;
  schedulingType: "automatic";
  mode: "shareNow";
  needsApproval: false;
  assets?: { image: { url: string } }[];
};
const prefix = "buffer_news:";
const fields = "id channelId status externalLink error{message}";
const inFlightWindow = 2 * 60 * 1000;

export class BufferShareError extends Error {
  constructor(message: string, readonly state: "rate_limited" | "rejected" | "needs_review", readonly retryAt?: string) {
    super(message);
  }
}

async function request(query: string, variables: object): Promise<Record<string, unknown>> {
  const key = process.env.BUFFER_TIKTOK_API?.trim();
  if (!key) throw new Error("Buffer news: missing API key");
  // No automatic POST retry: a timeout can mean the post was already accepted.
  const response = await fetch("https://api.buffer.com", {
    method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query, variables }), signal: AbortSignal.timeout(25_000),
  });
  if (response.status === 429) {
    const after = response.headers?.get("retry-after");
    const seconds = Number(after);
    const retryAt = after && Number.isFinite(seconds) && seconds > 0
      ? new Date(Date.now() + seconds * 1000).toISOString() : undefined;
    throw new BufferShareError("Buffer news HTTP 429", "rate_limited", retryAt);
  }
  if (response.status === 401 || response.status === 403) {
    throw new BufferShareError(`Buffer news HTTP ${response.status}`, "rejected");
  }
  if (!response.ok) throw new Error(`Buffer news HTTP ${response.status}; inspect receipt before retrying`);
  const result = await response.json();
  if (result.errors?.length || !result.data) throw new Error("Buffer news: API rejected request; inspect receipt");
  return result.data;
}

function clip(text: string, limit: number): string {
  const chars = Array.from(text.replace(/\s+/gu, " ").trim());
  return chars.length <= limit ? chars.join("") : chars.slice(0, Math.max(0, limit - 1)).join("").replace(/\s+\S*$/u, "") + "…";
}
export function contentBufferInput(opts: ShareOptions, network: Network, channelId: string): BufferInput {
  const url = shareUrl(opts);
  const hashtags = "#البلاغ #تونس";
  // Count full URL length conservatively; never truncate the link or hashtags.
  const budget = (network === "twitter" ? 280 : 3000) - Array.from(`\n\n${url}\n\n${hashtags}`).length;
  const title = clip(opts.title, budget);
  const room = budget - Array.from(title).length - 2;
  const excerpt = room >= 25 && opts.excerpt ? clip(opts.excerpt, room) : "";
  const text = [title, excerpt, url, hashtags].filter(Boolean).join("\n\n");
  // News keeps its exact square asset; editorial sections reuse the main landscape cover.
  const cover = opts.type === "news" ? opts.facebook_image : opts.facebook_image || opts.image;
  const input: BufferInput = { channelId: channelId.trim(), text, schedulingType: "automatic", mode: "shareNow", needsApproval: false };
  if (!cover) return input;
  const image = new URL(cover);
  if (image.protocol !== "https:" || image.username || image.password) throw new Error("Invalid Buffer news image URL");
  return { ...input, assets: [{ image: { url: image.href } }] };
}

export function newsBufferInput(opts: ShareOptions, network: Network, channelId: string) {
  if (opts.type !== "news") throw new Error("Buffer news adapter only accepts news");
  return contentBufferInput(opts, network, channelId);
}

export function newsBufferKey(opts: ShareOptions, network: Network, channelId: string): string {
  return prefix + createHash("sha256").update(`${network}\n${channelId.trim()}\n${opts.sourceId || shareUrl(opts)}`).digest("hex");
}
async function save(key: string, receipt: Receipt, updateTime = true) {
  if (updateTime) receipt.updatedAt = new Date().toISOString();
  const { error } = await supabaseAdmin.from("site_settings").update({ value: JSON.stringify(receipt) }).eq("key", key);
  if (error) throw new Error("Buffer news: could not save receipt");
}
async function refresh(key: string, receipt: Receipt) {
  if (!receipt.post?.id || receipt.state === "sent" || receipt.state === "error") return receipt;
  const data = await request(`query($input:PostInput!){post(input:$input){${fields}}}`, { input: { id: receipt.post.id } });
  const post = data.post as BufferPost;
  if (!post || post.channelId !== receipt.channelId) throw new Error("Buffer news receipt channel mismatch");
  receipt.post = post;
  receipt.state = post.status === "sent" && !post.externalLink ? "awaiting_link" : post.status;
  await save(key, receipt);
  return receipt;
}

async function findPreviousPost(receipt: Receipt, since: string, sourceUrl: string): Promise<BufferPost | undefined> {
  const { channel } = await request(
    "query($input:ChannelInput!){channel(input:$input){id organizationId service}}", { input: { id: receipt.channelId } },
  ) as { channel?: { id: string; organizationId: string; service: string } };
  if (channel?.id !== receipt.channelId || channel.service !== receipt.network || !channel.organizationId) {
    throw new BufferShareError("Buffer news: channel identity could not be verified", "needs_review");
  }
  const start = Date.parse(since);
  if (!Number.isFinite(start) || start < Date.now() - 700 * 24 * 60 * 60 * 1000) {
    throw new BufferShareError("Buffer news: the previous delivery is outside the searchable history", "needs_review");
  }
  let after: string | null = null;
  let failed: BufferPost | undefined;
  for (let page = 0; page < 5; page++) {
    const data = await request(
      `query($input:PostsInput!,$after:String){posts(input:$input,first:100,after:$after){edges{node{${fields} text}} pageInfo{hasNextPage endCursor}}}`,
      { input: { organizationId: channel.organizationId, filter: {
        channelIds: [receipt.channelId], createdAt: { start: new Date(start - 10 * 60 * 1000).toISOString() },
      } }, after },
    ) as { posts: {
      edges: { node: BufferPost & { text: string } }[];
      pageInfo: { hasNextPage: boolean; endCursor: string | null };
    } };
    for (const { node } of data.posts.edges) {
      if (node.channelId !== receipt.channelId ||
          !node.text.split(/\s+/).some((word) => word === sourceUrl || word === receipt.sourceUrl)) continue;
      if (node.status !== "error") return node;
      failed ??= node;
    }
    const next = data.posts.pageInfo;
    if (!next.hasNextPage) return failed;
    if (!next.endCursor || next.endCursor === after) break;
    after = next.endCursor;
  }
  throw new BufferShareError("Buffer news: previous delivery could not be reconciled", "needs_review");
}

export async function postContentToBufferNetwork(opts: ShareOptions, network: Network, retrySince?: string) {
  const channelId = (network === "twitter" ? process.env.BUFFER_X_CHANNEL_ID : process.env.BUFFER_LINKEDIN_CHANNEL_ID)?.trim();
  if (!channelId || !process.env.BUFFER_TIKTOK_API?.trim()) throw new Error(`Buffer news ${network}: configuration missing`);
  const input = contentBufferInput(opts, network, channelId);
  const key = newsBufferKey(opts, network, channelId);
  const receipt: Receipt = { network, channelId, sourceUrl: shareUrl(opts), state: "submitting", updatedAt: new Date().toISOString() };
  // A unique key atomically claims this source across concurrent clicks/instances.
  const { error } = await supabaseAdmin.from("site_settings").insert({ key, value: JSON.stringify(receipt) });
  let previousReceipt: Receipt | undefined;
  if (error?.code === "23505") {
    const previous = await supabaseAdmin.from("site_settings").select("value").eq("key", key).single();
    if (previous.error || !previous.data) throw new Error("Buffer news: existing receipt unavailable; no resubmission");
    const existing = JSON.parse(previous.data.value) as Receipt;
    if (existing.post?.id) return refresh(key, existing);
    if (existing.retryAt && Date.parse(existing.retryAt) > Date.now()) {
      throw new BufferShareError("Buffer news: retry window is active", "rate_limited", existing.retryAt);
    }
    if (existing.state === "submitting" && Date.now() - Date.parse(existing.updatedAt) < inFlightWindow) {
      return existing;
    }
    if (!retrySince) {
      throw new BufferShareError("Buffer news: unknown previous outcome; review required", "needs_review");
    }
    const claim = await supabaseAdmin.from("site_settings")
      .update({ value: JSON.stringify(receipt) }).eq("key", key).eq("value", previous.data.value)
      .select("key").maybeSingle();
    if (claim.error || !claim.data) {
      throw new BufferShareError("Buffer news: another request is handling the publication", "needs_review");
    }
    previousReceipt = existing;
  } else if (error) {
    throw new Error("Buffer news: unable to claim publication; nothing submitted");
  }
  let attempted = false;
  try {
    if (retrySince) {
      const since = previousReceipt && Date.parse(previousReceipt.updatedAt) < Date.parse(retrySince)
        ? previousReceipt.updatedAt : retrySince;
      receipt.post = await findPreviousPost(previousReceipt ?? receipt, since, receipt.sourceUrl);
    }
    if (!receipt.post) {
      attempted = true;
      const data = await request(`mutation($input:CreatePostInput!){createPost(input:$input){__typename ... on PostActionSuccess{post{${fields}}} ... on MutationError{message}}}`, { input });
      const result = data.createPost as { __typename?: string; post?: BufferPost; message?: string } | undefined;
      if (result?.__typename && result.__typename !== "PostActionSuccess" && result.message) {
        throw new BufferShareError("Buffer news: submission rejected", "rejected");
      }
      if (!result?.post?.id || result.post.channelId !== channelId) throw new Error("Buffer news: publication receipt missing");
      receipt.post = result.post;
    }
    receipt.state = receipt.post.status === "sent" && !receipt.post.externalLink ? "awaiting_link" : receipt.post.status;
    await save(key, receipt);
    console.info("Buffer news receipt", network, receipt.post.id, receipt.state);
    return receipt;
  } catch (error) {
    // Keep a known accepted post ID if persistence failed; never create another post.
    if (!receipt.post?.id) {
      receipt.state = attempted && !(error instanceof BufferShareError) ? "unknown" : "not_submitted";
      if (error instanceof BufferShareError && error.state !== "needs_review") {
        receipt.state = error.state;
        receipt.retryAt = error.retryAt;
      }
    }
    if (!attempted && !receipt.post && previousReceipt && receipt.state !== "rate_limited") {
      await save(key, previousReceipt, false);
    } else {
      await save(key, receipt);
    }
    throw error;
  }
}

// Preserve the news-only entry point and existing receipt keys/reconciliation.
export async function postNewsToBufferNetwork(opts: ShareOptions, network: Network) {
  if (opts.type !== "news") throw new Error("Buffer news adapter only accepts news");
  return postContentToBufferNetwork(opts, network);
}

export async function syncBufferNews() {
  const { data, error } = await supabaseAdmin.from("site_settings").select("key,value").like("key", `${prefix}%`).limit(1000);
  if (error) throw new Error("Buffer news receipt lookup failed");
  let checked = 0;
  for (const row of data || []) {
    const receipt = JSON.parse(row.value) as Receipt;
    if (receipt.post?.id && !["sent", "error"].includes(receipt.state)) {
      await refresh(row.key, receipt); checked++;
      if (checked >= 20) break; // Bound API use and invocation duration.
    }
  }
  return { checked };
}
