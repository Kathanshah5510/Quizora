import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

// Only public pages belong here. Exam, admin and login pages stay out of search.
export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: `${SITE_URL}/`, changeFrequency: "monthly", priority: 1 }];
}
