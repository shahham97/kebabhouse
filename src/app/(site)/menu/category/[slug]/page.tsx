import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import Image from 'next/image';
import { notFound } from 'next/navigation';
import { ArrowRight, Flame, ShieldCheck, ChevronLeft } from 'lucide-react';
import { formatAUD } from '@/lib/money';
import { getPublicMenu } from '@/modules/storefront/queries';
import {
  absoluteUrl,
  buildBreadcrumbJsonLd,
  buildMenuCategoryJsonLd,
} from '@/lib/seo';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const categories = await getPublicMenu();
  const category = categories.find((c) => c.slug === slug);
  if (!category) {
    return { title: 'Menu Category Not Found', robots: { index: false, follow: false } };
  }

  const description =
    category.description ||
    `Order 100% Halal ${category.name} (${category.products.length} fresh dishes) from Star Kebab House, Shop 9/33 Hibberson St, Gungahlin ACT 2912. Fast pickup & North Canberra delivery.`;
  const imageUrl =
    absoluteUrl(category.imageUrl) ||
    absoluteUrl(category.products[0]?.imageUrl) ||
    absoluteUrl('/images/hero-grill.jpg');

  return {
    title: `${category.name} — 100% Halal Takeaway & Delivery in Gungahlin`,
    description,
    alternates: { canonical: `/menu/category/${category.slug}` },
    openGraph: {
      title: `100% Halal ${category.name} in Gungahlin | Star Kebab House`,
      description,
      url: `/menu/category/${category.slug}`,
      images: imageUrl ? [{ url: imageUrl, alt: `${category.name} — Star Kebab House Gungahlin` }] : undefined,
    },
  };
}

export default async function MenuCategoryPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const categories = await getPublicMenu();
  const category = categories.find((c) => c.slug === slug);
  if (!category) {
    notFound();
  }

  const otherCategories = categories.filter((c) => c.slug !== category.slug).slice(0, 8);
  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: 'Home', path: '/' },
    { name: 'Menu', path: '/menu' },
    { name: category.name, path: `/menu/category/${category.slug}` },
  ]);
  const categoryJsonLd = buildMenuCategoryJsonLd(category);

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-10 sm:py-14 space-y-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(categoryJsonLd) }}
      />

      {/* Breadcrumb + Header */}
      <div className="space-y-4">
        <Link
          href="/menu"
          className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-ember hover:underline"
        >
          <ChevronLeft className="h-4 w-4" /> Back to Full Menu
        </Link>

        <div className="rounded-3xl bg-char px-6 py-8 sm:px-10 sm:py-10 text-cream space-y-3">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-saffron/20 px-3 py-1 text-xs font-bold uppercase tracking-widest text-saffron">
            <ShieldCheck className="h-3.5 w-3.5" /> 100% Halal Certified · Gungahlin ACT 2912
          </span>
          <h1 className="font-display text-4xl sm:text-6xl font-extrabold uppercase tracking-wide leading-none">
            {category.name} <span className="text-saffron">in Gungahlin</span>
          </h1>
          <p className="max-w-2xl text-sm sm:text-base text-cream/80 leading-relaxed">
            {category.description ||
              `Explore our freshly prepared 100% Halal ${category.name} at Shop 9, 33 Hibberson Street, Gungahlin. Order direct online for pickup or local North Canberra delivery with zero app markups.`}
          </p>
        </div>
      </div>

      {/* Product Grid */}
      <section className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {category.products.map((prod) => {
          const prices = prod.variants.map((v) => v.priceCents);
          const minPrice = prices.length ? Math.min(...prices) : 0;
          const img = prod.imageUrl || category.imageUrl || '/images/hero-grill.jpg';
          return (
            <article
              key={prod.id}
              className="flex flex-col overflow-hidden rounded-3xl border border-border-warm bg-white shadow-xs transition hover:shadow-md"
            >
              <Link
                href={`/menu/${prod.slug}`}
                className="relative block aspect-[16/10] w-full bg-char overflow-hidden group"
              >
                <Image
                  src={img}
                  alt={`${prod.name} — 100% Halal ${category.name} at Star Kebab House Gungahlin`}
                  fill
                  unoptimized={img.startsWith('/api/uploads/')}
                  className="object-cover transition duration-500 group-hover:scale-105"
                  sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                />
                {prod.isBestSeller && (
                  <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-saffron px-3 py-1 text-[11px] font-extrabold uppercase tracking-wide text-char">
                    <Flame className="h-3 w-3" /> Best Seller
                  </span>
                )}
              </Link>
              <div className="flex flex-1 flex-col p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="font-display text-2xl font-extrabold uppercase tracking-wide text-char leading-tight">
                    <Link href={`/menu/${prod.slug}`} className="hover:text-ember transition">
                      {prod.name}
                    </Link>
                  </h2>
                  <span className="shrink-0 font-mono text-sm font-extrabold text-ember tabular-nums">
                    {prod.variants.length > 1 ? `From ${formatAUD(minPrice)}` : formatAUD(minPrice)}
                  </span>
                </div>
                {prod.description && (
                  <p className="text-xs sm:text-sm text-smoke leading-relaxed flex-1">
                    {prod.description}
                  </p>
                )}
                <Link
                  href={`/menu/${prod.slug}`}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-char py-2.5 text-xs font-bold uppercase tracking-wider text-saffron hover:bg-ember hover:text-cream transition"
                >
                  Customise &amp; Order <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </article>
          );
        })}
      </section>

      {/* Other Categories Cross-Link Hub */}
      {otherCategories.length > 0 && (
        <section className="rounded-3xl border border-border-warm bg-cream-deep p-6 sm:p-8 space-y-4">
          <h2 className="font-display text-2xl sm:text-3xl font-extrabold uppercase tracking-wide text-char">
            Explore More 100% Halal Menu Categories
          </h2>
          <div className="flex flex-wrap gap-2.5">
            {otherCategories.map((cat) => (
              <Link
                key={cat.id}
                href={`/menu/category/${cat.slug}`}
                className="rounded-full border border-border-warm bg-white px-4 py-2 text-xs font-bold text-char hover:border-ember hover:text-ember transition"
              >
                {cat.name} ({cat.products.length})
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
