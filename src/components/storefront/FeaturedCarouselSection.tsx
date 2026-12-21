'use client';

import React, { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, ChefHat, ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { formatAUD } from '@/lib/money';
import type { PublicProduct } from '@/modules/storefront/queries';
import { useCart, type CartModifier } from './CartProvider';
import { ProductCustomizerModal } from './ProductCustomizerModal';

interface FeaturedCarouselSectionProps {
  products: PublicProduct[];
}

export function FeaturedCarouselSection({ products }: FeaturedCarouselSectionProps) {
  const { addItem } = useCart();
  const trackRef = useRef<HTMLDivElement | null>(null);
  const pausedRef = useRef(false);
  const [customizingProduct, setCustomizingProduct] = useState<PublicProduct | null>(null);

  // Smooth automatic sliding that pauses while user hovers, touches, or focuses a card
  useEffect(() => {
    const el = trackRef.current;
    if (!el || products.length <= 1) return;

    const timer = window.setInterval(() => {
      if (pausedRef.current || !trackRef.current) return;
      const node = trackRef.current;
      const maxScroll = node.scrollWidth - node.clientWidth;
      if (maxScroll <= 4) return;
      const step = Math.min(340, Math.max(260, node.clientWidth * 0.75));
      if (node.scrollLeft >= maxScroll - 12) {
        node.scrollTo({ left: 0, behavior: 'smooth' });
      } else {
        node.scrollBy({ left: step, behavior: 'smooth' });
      }
    }, 3200);

    return () => window.clearInterval(timer);
  }, [products.length]);

  if (products.length === 0) return null;

  function scrollTrack(direction: -1 | 1) {
    const node = trackRef.current;
    if (!node) return;
    const step = Math.min(360, Math.max(260, node.clientWidth * 0.8));
    if (direction === 1 && node.scrollLeft >= node.scrollWidth - node.clientWidth - 12) {
      node.scrollTo({ left: 0, behavior: 'smooth' });
    } else if (direction === -1 && node.scrollLeft <= 12) {
      node.scrollTo({ left: node.scrollWidth, behavior: 'smooth' });
    } else {
      node.scrollBy({ left: direction * step, behavior: 'smooth' });
    }
  }

  function handleQuickAdd(e: React.MouseEvent<HTMLButtonElement>, product: PublicProduct) {
    e.preventDefault();
    e.stopPropagation();

    const orderableVariants = product.variants.filter((v) => v.isOrderable);
    const targetVariant = orderableVariants[0];
    if (!targetVariant || product.soldOut) return;

    const needsCustomizer =
      product.pricingMode === 'PER_PERSON' ||
      product.minQuantity > 1 ||
      product.modifierGroups.some((g) => g.required || g.minSelect > 0);

    if (needsCustomizer) {
      setCustomizingProduct(product);
      return;
    }

    const btnRect = e.currentTarget.getBoundingClientRect();
    const origin = {
      x: btnRect.left + btnRect.width / 2,
      y: btnRect.top + btnRect.height / 2,
    };

    const defaultMods: CartModifier[] = [];
    for (const g of product.modifierGroups) {
      const defaults = g.options.filter((o) => o.isDefault && !o.soldOut);
      for (const opt of defaults.slice(0, g.maxSelect)) {
        defaultMods.push({
          optionId: opt.id,
          groupId: g.id,
          groupName: g.name,
          optionName: opt.name,
          priceDeltaCents: opt.priceDeltaCents,
        });
      }
    }

    addItem(
      {
        variantId: targetVariant.id,
        productId: product.id,
        categoryId: product.categoryId,
        productName: product.name,
        variantName: targetVariant.name,
        imageUrl: product.imageUrl,
        basePriceCents: targetVariant.priceCents,
        modifiers: defaultMods,
        quantity: 1,
        notes: '',
        availableVariants: orderableVariants.map((v) => ({
          id: v.id,
          name: v.name,
          priceCents: v.priceCents,
        })),
      },
      { origin }
    );
  }

  return (
    <section
      aria-label="Featured menu items"
      data-testid="featured-carousel-section"
      className="mx-auto max-w-7xl px-4 sm:px-6 pt-12 pb-6"
    >
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.18em] text-ember">
            <ChefHat className="h-3.5 w-3.5" /> Chef&apos;s Picks &amp; Highlights
          </p>
          <h2 className="font-display text-3xl sm:text-4xl font-extrabold uppercase tracking-wide text-char">
            Featured
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => scrollTrack(-1)}
            aria-label="Slide featured products left"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-border-warm bg-white text-char hover:border-ember hover:text-ember transition cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => scrollTrack(1)}
            aria-label="Slide featured products right"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-border-warm bg-white text-char hover:border-ember hover:text-ember transition cursor-pointer"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <Link
            href="/menu"
            className="ml-1 inline-flex items-center gap-1 text-sm font-bold text-ember hover:text-ember-dark transition"
          >
            Full Menu <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>

      <div
        ref={trackRef}
        onMouseEnter={() => {
          pausedRef.current = true;
        }}
        onMouseLeave={() => {
          pausedRef.current = false;
        }}
        onTouchStart={() => {
          pausedRef.current = true;
        }}
        onTouchEnd={() => {
          pausedRef.current = false;
        }}
        onFocusCapture={() => {
          pausedRef.current = true;
        }}
        onBlurCapture={() => {
          pausedRef.current = false;
        }}
        className="flex gap-4 overflow-x-auto pb-3 scroll-smooth snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {products.map((product) => {
          const img = product.imageUrl || '/images/kebab-wrap.jpg';
          const orderableVariants = product.variants.filter((v) => v.isOrderable);
          const baseVariant = orderableVariants[0] ?? product.variants[0];
          const isUnavailable = product.soldOut || orderableVariants.length === 0;

          return (
            <div
              key={product.id}
              data-testid="featured-product-card"
              className="group relative flex w-[265px] sm:w-[290px] shrink-0 snap-start flex-col overflow-hidden rounded-2xl border border-border-warm bg-white shadow-xs transition hover:-translate-y-0.5 hover:border-ember/50 hover:shadow-lg"
            >
              {/* Clicking the product card navigates dynamically to /menu/[slug] */}
              <Link href={`/menu/${product.slug}`} className="flex flex-1 flex-col">
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-char">
                  <Image
                    src={img}
                    alt={product.name}
                    fill
                    unoptimized={img.startsWith('/api/uploads/')}
                    className="object-cover transition duration-500 group-hover:scale-105"
                    sizes="290px"
                  />
                  <span className="absolute left-3 top-3 rounded-full bg-char/85 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-saffron">
                    {product.categoryName}
                  </span>
                </div>

                <div className="flex flex-1 flex-col p-4 pb-2">
                  <h3 className="font-display text-xl font-extrabold uppercase tracking-wide text-char leading-tight line-clamp-1 group-hover:text-ember transition">
                    {product.name}
                  </h3>
                  {product.description && (
                    <p className="mt-1 text-xs leading-relaxed text-smoke line-clamp-2">
                      {product.description}
                    </p>
                  )}
                </div>
              </Link>

              {/* Price + Quick Add Bar */}
              <div className="flex items-center justify-between gap-2 border-t border-border-warm/60 px-4 py-3">
                <div className="font-mono text-base font-extrabold text-char tabular-nums">
                  {baseVariant ? formatAUD(baseVariant.priceCents) : ''}
                  {product.pricingMode === 'PER_PERSON' && (
                    <span className="text-[11px] font-normal text-smoke">/pp</span>
                  )}
                </div>

                <button
                  type="button"
                  disabled={isUnavailable}
                  onClick={(e) => handleQuickAdd(e, product)}
                  className="inline-flex items-center gap-1 rounded-full bg-ember px-3.5 py-1.5 text-xs font-bold text-cream shadow-xs hover:bg-ember-dark disabled:opacity-45 transition cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {isUnavailable ? 'Sold Out' : 'Quick Add'}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <ProductCustomizerModal
        product={customizingProduct}
        onClose={() => setCustomizingProduct(null)}
      />
    </section>
  );
}
