import React from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getPublicProductBySlug } from '@/modules/storefront/queries';
import { ProductDetailClient } from '@/components/storefront/ProductDetailClient';
import {
  absoluteUrl,
  buildBreadcrumbJsonLd,
  buildProductMenuItemJsonLd,
} from '@/lib/seo';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const found = await getPublicProductBySlug(slug);
  if (!found) {
    return { title: 'Menu Item Not Found', robots: { index: false, follow: false } };
  }

  const lowestPrice =
    found.product.variants.length > 0
      ? Math.min(...found.product.variants.map((v) => v.priceCents))
      : null;
  const priceText = lowestPrice != null ? ` from $${(lowestPrice / 100).toFixed(2)}` : '';
  const description =
    found.product.description ||
    `Order 100% Halal ${found.product.name}${priceText} fresh from Star Kebab House, Shop 9/33 Hibberson St, Gungahlin ACT 2912. Fast pickup & North Canberra delivery.`;
  const imageUrl = absoluteUrl(found.product.imageUrl) || absoluteUrl('/images/hero-grill.jpg');

  return {
    title: `${found.product.name} — 100% Halal ${found.product.categoryName || 'Menu'}`,
    description,
    alternates: { canonical: `/menu/${slug}` },
    openGraph: {
      type: 'website',
      title: `${found.product.name}${priceText} | Star Kebab House Gungahlin`,
      description,
      url: `/menu/${slug}`,
      images: imageUrl
        ? [{ url: imageUrl, alt: `${found.product.name} — Star Kebab House Gungahlin` }]
        : undefined,
    },
    twitter: {
      card: 'summary_large_image',
      title: `${found.product.name}${priceText} | Star Kebab House Gungahlin`,
      description,
      images: imageUrl ? [imageUrl] : undefined,
    },
  };
}

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const found = await getPublicProductBySlug(slug);
  if (!found) {
    notFound();
  }

  const productJsonLd = buildProductMenuItemJsonLd(found.product, found.categorySlug);
  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: 'Home', path: '/' },
    { name: 'Menu', path: '/menu' },
    ...(found.product.categoryName
      ? [
          {
            name: found.product.categoryName,
            path: `/menu/category/${found.categorySlug}`,
          },
        ]
      : []),
    { name: found.product.name, path: `/menu/${found.product.slug}` },
  ]);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(productJsonLd) }}
      />
      <ProductDetailClient
        product={found.product}
        categorySlug={found.categorySlug}
        relatedProducts={found.relatedProducts}
      />
    </>
  );
}
