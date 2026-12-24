import type { MetadataRoute } from 'next';
import { CANBERRA_GUIDES, DELIVERY_SUBURBS, SITE_URL } from '@/lib/seo';
import { getPublicMenu } from '@/modules/storefront/queries';

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const baseEntries: MetadataRoute.Sitemap = [
    { url: `${SITE_URL}/`, lastModified: now, changeFrequency: 'daily', priority: 1.0 },
    { url: `${SITE_URL}/menu`, lastModified: now, changeFrequency: 'daily', priority: 0.95 },
    { url: `${SITE_URL}/catering`, lastModified: now, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${SITE_URL}/deals`, lastModified: now, changeFrequency: 'daily', priority: 0.9 },
    { url: `${SITE_URL}/reviews`, lastModified: now, changeFrequency: 'daily', priority: 0.85 },
    { url: `${SITE_URL}/contact`, lastModified: now, changeFrequency: 'monthly', priority: 0.85 },
    { url: `${SITE_URL}/star-rewards`, lastModified: now, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${SITE_URL}/faq`, lastModified: now, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${SITE_URL}/about`, lastModified: now, changeFrequency: 'monthly', priority: 0.75 },
    { url: `${SITE_URL}/guides`, lastModified: now, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${SITE_URL}/delivery`, lastModified: now, changeFrequency: 'weekly', priority: 0.85 },
    { url: `${SITE_URL}/track`, lastModified: now, changeFrequency: 'monthly', priority: 0.5 },
    { url: `${SITE_URL}/legal/privacy`, lastModified: now, changeFrequency: 'yearly', priority: 0.3 },
    { url: `${SITE_URL}/legal/terms`, lastModified: now, changeFrequency: 'yearly', priority: 0.3 },
  ];

  const suburbEntries: MetadataRoute.Sitemap = DELIVERY_SUBURBS.map((suburb) => ({
    url: `${SITE_URL}/delivery/${suburb.slug}`,
    lastModified: now,
    changeFrequency: 'weekly',
    priority: 0.85,
  }));

  const guideEntries: MetadataRoute.Sitemap = CANBERRA_GUIDES.map((guide) => ({
    url: `${SITE_URL}/guides/${guide.slug}`,
    lastModified: new Date(guide.updatedAt),
    changeFrequency: 'monthly',
    priority: 0.8,
  }));

  try {
    const categories = await getPublicMenu();
    const categoryEntries: MetadataRoute.Sitemap = categories.map((cat) => ({
      url: `${SITE_URL}/menu/category/${encodeURIComponent(cat.slug)}`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.85,
    }));

    const productEntries: MetadataRoute.Sitemap = categories.flatMap((cat) =>
      cat.products.map((prod) => ({
        url: `${SITE_URL}/menu/${encodeURIComponent(prod.slug)}`,
        lastModified: now,
        changeFrequency: 'weekly' as const,
        priority: prod.isBestSeller ? 0.8 : 0.7,
      }))
    );

    return [
      ...baseEntries,
      ...categoryEntries,
      ...productEntries,
      ...suburbEntries,
      ...guideEntries,
    ];
  } catch {
    return [...baseEntries, ...suburbEntries, ...guideEntries];
  }
}
