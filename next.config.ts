import type { NextConfig } from "next";
import { PUBLIC_SUPPORT_ENABLED } from "./src/lib/public-support";

const securityHeaders = [
  { key: "X-Content-Type-Options",  value: "nosniff" },
  { key: "X-Frame-Options",         value: "SAMEORIGIN" },
  { key: "Referrer-Policy",         value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy",      value: "camera=(), microphone=(), geolocation=()" },
  { key: "X-DNS-Prefetch-Control",  value: "on" },
];

const nextConfig: NextConfig = {
  serverExternalPackages: ["sharp"],
  async headers() {
    return [{ source: "/(.*)", headers: securityHeaders }];
  },
  async redirects() {
    return [
      ...(PUBLIC_SUPPORT_ENABLED ? [] : [{ source: "/support", destination: "/", permanent: false }]),

      // Old WordPress author pages → homepage
      { source: "/author/:name", destination: "/", permanent: true },

      // Old Arabic-slug WordPress article URLs → homepage
      { source: "/%D9%84%D8%A7-%D8%AA%D8%AF%D8%AE%D9%84-%D8%A7%D9%84%D8%AD%D9%84%D8%A8%D8%A9-%D8%AF%D9%88%D9%86-%D8%A8%D8%B1%D9%86%D8%A7%D9%85%D8%AC-%D9%84%D8%A7-%D8%AA%D9%88%D8%A7%D8%AC%D9%87-%D8%B9%D8%AF%D9%88", destination: "/", permanent: true },
      { source: "/%D9%84%D8%A7-%D8%AA%D8%AF%D8%AE%D9%84-%D8%A7%D9%84%D8%AD%D9%84%D8%A8%D8%A9-%D8%AF%D9%88%D9%86-%D8%A8%D8%B1%D9%86%D8%A7%D9%85%D8%AC-%D9%84%D8%A7-%D8%AA%D9%88%D8%A7%D8%AC%D9%87-%D8%B9%D8%AF%D9%88/", destination: "/", permanent: true },
      { source: "/%D9%86%D8%AD%D9%86-%D9%86%D9%81%D9%87%D9%85-%D8%A7%D9%84%D8%A3%D8%B2%D9%85%D8%A9-%D8%A7%D9%84%D8%A3%D9%88%D9%83%D8%B1%D8%A7%D9%86%D9%8A%D8%A9-%D9%88%D8%A3%D8%AB%D8%B1%D9%87%D8%A7-%D8%B9%D9%84%D9%89-%D8%A7", destination: "/", permanent: true },
      { source: "/%D9%86%D8%AD%D9%86-%D9%86%D9%81%D9%87%D9%85-%D8%A7%D9%84%D8%A3%D8%B2%D9%85%D8%A9-%D8%A7%D9%84%D8%A3%D9%88%D9%83%D8%B1%D8%A7%D9%86%D9%8A%D8%A9-%D9%88%D8%A3%D8%AB%D8%B1%D9%87%D8%A7-%D8%B9%D9%84%D9%89-%D8%A7/", destination: "/", permanent: true },
      { source: "/%D9%82%D9%88%D8%A7%D8%B9%D8%AF-%D8%A7%D9%84%D8%AA%D8%B9%D8%A7%D9%85%D9%84-%D9%85%D8%B9-%D8%A7%D9%84%D9%85%D8%AE%D8%A7%D9%84%D9%81", destination: "/", permanent: true },
      { source: "/%D9%82%D9%88%D8%A7%D8%B9%D8%AF-%D8%A7%D9%84%D8%AA%D8%B9%D8%A7%D9%85%D9%84-%D9%85%D8%B9-%D8%A7%D9%84%D9%85%D8%AE%D8%A7%D9%84%D9%81/", destination: "/", permanent: true },
    ];
  },
};

export default nextConfig;
