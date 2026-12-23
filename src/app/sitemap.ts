import type { MetadataRoute } from "next";
import { portfolioData } from "@/data/projects";
import { domainOrder, siteUrl } from "@/data/site";

export default function sitemap(): MetadataRoute.Sitemap {
  // Use stable dates for content that changes only on deploy; home updates weekly.
  const now = new Date("2026-12-22T00:00:00.000Z");
  const homeDate = new Date("2026-12-22T00:00:00.000Z");

  const domainRoutes: MetadataRoute.Sitemap = domainOrder.map((slug) => ({
    url: `${siteUrl}/${slug}`,
    lastModified: now,
    changeFrequency: "monthly",
    priority: 0.9,
  }));

  // 7th pillar route (digital-ops) preserved as a first-class pillar route.
  const pillarExtra: MetadataRoute.Sitemap = [
    {
      url: `${siteUrl}/digital-ops`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.8,
    },
  ];

  const domainResumeRoutes: MetadataRoute.Sitemap = domainOrder.map((slug) => ({
    url: `${siteUrl}/${slug}/resume`,
    lastModified: now,
    changeFrequency: "monthly",
    priority: 0.5,
  }));

  const seoRoutes: MetadataRoute.Sitemap = portfolioData.seoPages.map((page) => ({
    url: `${siteUrl}${page.href}`,
    lastModified: now,
    changeFrequency: "monthly",
    priority: 0.6,
  }));

  return [
    {
      url: siteUrl,
      lastModified: homeDate,
      changeFrequency: "weekly",
      priority: 1,
    },
    {
      url: `${siteUrl}/education`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.8,
    },
    {
      url: `${siteUrl}/experience/insa`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.8,
    },
    ...domainRoutes,
    ...pillarExtra,
    {
      url: `${siteUrl}/resume`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.7,
    },
    ...domainResumeRoutes,
    ...seoRoutes,
  ];
}

export const revalidate = 3600;
