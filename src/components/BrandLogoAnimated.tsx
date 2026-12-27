'use client';

import React, { useId } from 'react';
import Image from 'next/image';
import { cn } from '@/lib/utils';

export interface BrandLogoAnimatedProps {
  src?: string;
  alt: string;
  width: number;
  height: number;
  sizes?: string;
  priority?: boolean;
  className?: string;
  imgClassName?: string;
}

const SPARKS: ReadonlyArray<{
  cx: number;
  cy: number;
  r: number;
  sx: string;
  sy: string;
  color: string;
  delay: string;
}> = [
  { cx: 50, cy: 14, r: 1.8, sx: '-24px', sy: '-14px', color: '#FFD86B', delay: '0s' },
  { cx: 50, cy: 14, r: 1.5, sx: '24px', sy: '-13px', color: '#FF9E2C', delay: '0.03s' },
  { cx: 50, cy: 26, r: 2.0, sx: '-34px', sy: '-6px', color: '#FFE38A', delay: '0.06s' },
  { cx: 50, cy: 26, r: 1.6, sx: '34px', sy: '-4px', color: '#F4A62A', delay: '0.08s' },
  { cx: 50, cy: 40, r: 1.7, sx: '-38px', sy: '8px', color: '#FF7A24', delay: '0.1s' },
  { cx: 50, cy: 40, r: 1.9, sx: '38px', sy: '10px', color: '#FFD86B', delay: '0.12s' },
  { cx: 50, cy: 52, r: 1.5, sx: '-28px', sy: '18px', color: '#F4A62A', delay: '0.14s' },
  { cx: 50, cy: 52, r: 1.6, sx: '28px', sy: '16px', color: '#FF9E2C', delay: '0.16s' },
  { cx: 50, cy: 60, r: 1.4, sx: '-16px', sy: '18px', color: '#FFE38A', delay: '0.18s' },
  { cx: 50, cy: 60, r: 1.4, sx: '16px', sy: '18px', color: '#FF6B2B', delay: '0.2s' },
];

export function BrandLogoAnimated({
  src = '/images/logo-transparent.png',
  alt,
  width,
  height,
  sizes,
  priority,
  className,
  imgClassName,
}: BrandLogoAnimatedProps) {
  const flareGradId = useId();
  return (
    <span
      className={cn(
        'relative inline-flex items-center justify-center shrink-0 overflow-visible',
        className
      )}
    >
      {/* Subtle rising warm flame/ember halo behind badge (peaks during Stage 3 reveal) */}
      <span
        aria-hidden="true"
        className="logo-fx logo-flame-aura pointer-events-none absolute -inset-x-[10%] -inset-y-[16%] rounded-full"
        style={{
          background:
            'radial-gradient(ellipse at 50% 62%, rgba(255,140,36,0.45) 0%, rgba(200,64,30,0.28) 42%, rgba(200,64,30,0) 74%)',
        }}
      />

      {/* Main Logo Image with staged clip-path reveal + scale impact + ember glow */}
      <Image
        src={src}
        alt={alt}
        width={width}
        height={height}
        sizes={sizes}
        priority={priority}
        className={cn('relative z-10 object-contain logo-ember-reveal', imgClassName)}
      />

      {/* Synchronized golden flares & radial ember sparks overlay */}
      <svg
        aria-hidden="true"
        viewBox="0 0 100 66"
        className="logo-fx pointer-events-none absolute inset-0 z-20 h-full w-full overflow-visible"
      >
        <defs>
          <radialGradient id={flareGradId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="1" />
            <stop offset="30%" stopColor="#FFE082" stopOpacity="0.95" />
            <stop offset="65%" stopColor="#F4A62A" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#C8401E" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Stage 1: Top golden spark/lens flare over crescent & star */}
        <g className="logo-flare-top" style={{ transformOrigin: '50px 14px' }}>
          <ellipse cx="50" cy="14" rx="26" ry="3.2" fill={`url(#${flareGradId})`} />
          <ellipse cx="50" cy="14" rx="12" ry="12" fill={`url(#${flareGradId})`} />
        </g>

        {/* Stage 2: Bottom golden flare burst as full emblem locks in */}
        <g className="logo-flare-bottom" style={{ transformOrigin: '50px 54px' }}>
          <ellipse cx="50" cy="54" rx="32" ry="3.6" fill={`url(#${flareGradId})`} />
          <ellipse cx="50" cy="54" rx="13" ry="11" fill={`url(#${flareGradId})`} />
        </g>

        {/* Stage 2–3: Radial golden ember sparks bursting outward */}
        {SPARKS.map((spark, idx) => (
          <circle
            key={idx}
            cx={spark.cx}
            cy={spark.cy}
            r={spark.r}
            fill={spark.color}
            className="logo-spark-dot"
            style={
              {
                '--sx': spark.sx,
                '--sy': spark.sy,
                animationDelay: spark.delay,
                transformOrigin: `${spark.cx}px ${spark.cy}px`,
              } as React.CSSProperties
            }
          />
        ))}
      </svg>
    </span>
  );
}
