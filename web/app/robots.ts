import type { MetadataRoute } from "next";
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/publish/", "/replace/", "/create/", "/library", "/settings", "/login"] }, sitemap: "https://glance-chart.vercel.app/sitemap.xml" };
}
