// Meta documents "N", and Web preview requests also use "W". Do not intercept
// browser navigations (including the in-app browser), Android or iOS previews.
// https://developers.facebook.com/documentation/business-messaging/whatsapp/link-previews
export function isWhatsAppWebPreview(request: Request, pathname: string) {
  return (request.method === "GET" || request.method === "HEAD")
    && /^WhatsApp\/[\d.]+\s+[NW](?:\s|$)/i.test(request.headers.get("user-agent") ?? "")
    && /^\/(?:taqrir|articles|reports|from-programmes)\/[^/]+$/.test(pathname)
    && !request.headers.has("rsc")
    && request.headers.get("sec-fetch-mode") !== "navigate";
}
