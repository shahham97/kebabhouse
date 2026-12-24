'use client';

import React, { useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import type { HeroShowcaseSlide } from '@/lib/hero-slides';

interface HeroFloatingShowcaseProps {
  slides: HeroShowcaseSlide[];
  priority?: boolean;
  intervalMs?: number;
}

export function HeroFloatingShowcase({
  slides,
  priority = false,
  intervalMs = 2600,
}: HeroFloatingShowcaseProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [cycleKey, setCycleKey] = useState(0);

  useEffect(() => {
    if (slides.length <= 1) return;

    const timer = window.setInterval(() => {
      if (document.hidden) return;
      setActiveIndex((prev) => (prev + 1) % slides.length);
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [slides.length, intervalMs, cycleKey]);

  if (slides.length === 0) return null;

  const safeIndex = activeIndex % slides.length;
  const nextIndex = (safeIndex + 1) % slides.length;
  const activeSlide = slides[safeIndex];
  if (!activeSlide) return null;

  const visualContent = (
    <>
      <div className="absolute inset-0 transition-transform duration-500 group-hover:scale-105">
        {slides.map((slide, idx) => {
          const isPrioritySlide = priority && idx === 0;
          const isActive = idx === safeIndex;
          const shouldEagerLoad = !isPrioritySlide && (idx === safeIndex || idx === nextIndex);

          return (
            <Image
              key={`${slide.id}-${slide.imageUrl}`}
              src={slide.imageUrl}
              alt={slide.alt}
              fill
              priority={isPrioritySlide}
              loading={shouldEagerLoad ? 'eager' : undefined}
              quality={75}
              unoptimized={slide.imageUrl.startsWith('/api/uploads/')}
              sizes="(max-width: 1024px) 92vw, 42vw"
              aria-hidden={!isActive}
              className={`object-cover object-center transition-opacity duration-700 ease-in-out ${
                isActive ? 'opacity-100' : 'opacity-0 pointer-events-none'
              }`}
            />
          );
        })}
      </div>
      <div className="absolute inset-0 bg-gradient-to-t from-char/75 via-transparent to-transparent" />
      <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between gap-2 rounded-2xl border border-cream/15 bg-char/90 px-4 py-2.5">
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-widest text-saffron">
            {activeSlide.eyebrow}
          </p>
          <p className="font-display text-lg font-extrabold uppercase tracking-wide text-cream leading-tight truncate">
            {activeSlide.title}
          </p>
        </div>
        <span className="shrink-0 rounded-full bg-ember px-3 py-1 font-mono text-xs font-bold text-cream">
          {activeSlide.badge}
        </span>
      </div>
    </>
  );

  return (
    <div
      className="hero-card-float relative mx-auto max-w-md lg:max-w-none"
      data-testid="hero-floating-showcase"
      data-active-slide={safeIndex}
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-3xl border border-saffron/35 bg-char-soft shadow-2xl shadow-black/60 group">
        {activeSlide.href ? (
          <Link href={activeSlide.href} className="block h-full w-full">
            {visualContent}
          </Link>
        ) : (
          <div className="h-full w-full">{visualContent}</div>
        )}

        {slides.length > 1 && (
          <div
            role="tablist"
            aria-label="Hero showcase slides"
            className="absolute right-3.5 top-3.5 z-10 flex items-center gap-1.5 rounded-full border border-cream/15 bg-char/75 px-2.5 py-1.5 backdrop-blur-xs"
          >
            {slides.map((slide, idx) => {
              const isSelected = idx === safeIndex;
              return (
                <button
                  key={slide.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  aria-label={`Show slide ${idx + 1}: ${slide.title}`}
                  onClick={() => {
                    setActiveIndex(idx);
                    setCycleKey((k) => k + 1);
                  }}
                  className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                    isSelected
                      ? 'w-4 bg-saffron'
                      : 'w-1.5 bg-cream/45 hover:bg-cream/80'
                  }`}
                />
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
