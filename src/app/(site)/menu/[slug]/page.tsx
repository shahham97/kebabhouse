import React from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getPublicProductBySlug } from '@/modules/storefront/queries';
import { ProductDetailClient } from '@/components/storefront/ProductDetailClient';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const found = await getPublicProductBySlug(slug);
  if (!found) {
    return { title: 'Menu Item Not Found' };
  }
  return {
    title: `${found.product.name} | Star Kebab House Gungahlin`,
    description:
      found.product.description ||
      `Order ${found.product.name} fresh from Star Kebab House Gungahlin ACT.`,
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

  return (
    <ProductDetailClient
      product={found.product}
      categorySlug={found.categorySlug}
      relatedProducts={found.relatedProducts}
    />
  );
}
