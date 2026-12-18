import type { MetadataRoute } from "next";
import { absoluteUrl, allowIndexing } from "@/lib/env";
import { LISTING_PAGES, listingKeysOutOfSitemap } from "@/lib/seo/listing";
import { getSitemapEntries, publishedWhere } from "@/lib/data/public";
import { db } from "@/lib/db";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (!allowIndexing) return [];
  const { pages, services, posts, categories } = await getSitemapEntries();
  const hidden = await listingKeysOutOfSitemap();
  // Listing pages change when what they list changes; the homepage also when its settings are saved.
  const [homeSetting, faqLatest, categoryLatest] = await Promise.all([
    db.setting.findUnique({ where: { key: "home" }, select: { updatedAt: true } }),
    db.faq.aggregate({ _max: { updatedAt: true } }),
    db.post.groupBy({ by: ["categoryId"], where: publishedWhere(), _max: { updatedAt: true } }),
  ]);
  const latest = (...dates: (Date | null | undefined)[]) =>
    dates.reduce<Date | undefined>((a, d) => (d && (!a || d > a) ? d : a), undefined) ?? new Date("2026-01-01");
  const servicesAt = latest(...services.map((s) => s.updatedAt));
  const postsAt = latest(...posts.map((p) => p.updatedAt));
  const fixedAt: Record<string, Date> = {
    "/": latest(homeSetting?.updatedAt, servicesAt, postsAt, faqLatest._max.updatedAt),
    "/services": servicesAt,
    "/blog": postsAt,
    "/faq": latest(faqLatest._max.updatedAt),
  };
  const fixed = (["home", "services", "blog", "faq"] as const).filter((k) => !hidden.has(k)).map((k) => LISTING_PAGES[k].path).map((p) => ({
    url: absoluteUrl(p),
    lastModified: fixedAt[p] ?? servicesAt,
    changeFrequency: "weekly" as const,
    priority: p === "/" ? 1 : 0.8,
  }));
  const categoryAt = new Map(categoryLatest.map((c) => [c.categoryId, c._max.updatedAt]));
  const categoryIds = await db.postCategory.findMany({ where: { slug: { in: categories.map((c) => c.slug) } }, select: { id: true, slug: true } });
  const slugToId = new Map(categoryIds.map((c) => [c.slug, c.id]));
  return [
    ...fixed,
    ...services.map((s) => ({ url: absoluteUrl(`/services/${s.slug}`), lastModified: s.updatedAt, changeFrequency: "monthly" as const, priority: 0.8 })),
    ...pages
      .filter((p) => !["home", "faq"].includes(p.slug))
      .map((p) => ({ url: absoluteUrl(`/${p.slug}`), lastModified: p.updatedAt, changeFrequency: "monthly" as const, priority: 0.6 })),
    ...posts.map((p) => ({ url: absoluteUrl(`/blog/${p.slug}`), lastModified: p.updatedAt, changeFrequency: "monthly" as const, priority: 0.7 })),
    ...categories.map((c) => ({
      url: absoluteUrl(`/blog/category/${c.slug}`),
      lastModified: latest(categoryAt.get(slugToId.get(c.slug) ?? -1)),
      changeFrequency: "weekly" as const,
      priority: 0.4,
    })),
  ];
}
