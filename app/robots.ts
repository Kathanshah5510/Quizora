import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

// Private pages are not listed here on purpose: they send a noindex header
// (next.config.ts), and a crawler must be able to fetch a page to see it.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/" },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
