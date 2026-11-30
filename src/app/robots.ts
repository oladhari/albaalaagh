import { MetadataRoute } from "next";
import { VIDEO_SITE_URL, VIDEO_SITEMAP_PATH } from "@/lib/video-metadata";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/admin/", "/api/", "/writer/"],
      },
    ],
    sitemap: [`${VIDEO_SITE_URL}/sitemap.xml`, `${VIDEO_SITE_URL}${VIDEO_SITEMAP_PATH}`],
    host: VIDEO_SITE_URL,
  };
}
