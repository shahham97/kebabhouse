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
  { cx: 50, cy: 10, r: 1.5, sx: '-18px', sy: '-14px', color: '#FFE38A', delay: '0.00s' },
  { cx: 50, cy: 10, r: 1.3, sx: '18px', sy: '-13px', color: '#FF9E2C', delay: '0.03s' },
  { cx: 30, cy: 20, r: 1.6, sx: '-24px', sy: '-10px', color: '#FFD86B', delay: '0.05s' },
  { cx: 70, cy: 20, r: 1.5, sx: '24px', sy: '-9px', color: '#F4A62A', delay: '0.07s' },
  { cx: 26, cy: 36, r: 1.7, sx: '-28px', sy: '4px', color: '#FF8A2B', delay: '0.09s' },
  { cx: 74, cy: 36, r: 1.7, sx: '28px', sy: '5px', color: '#FFD86B', delay: '0.11s' },
  { cx: 32, cy: 49, r: 1.4, sx: '-22px', sy: '14px', color: '#FFE38A', delay: '0.13s' },
  { cx: 68, cy: 49, r: 1.5, sx: '22px', sy: '14px', color: '#FF9E2C', delay: '0.15s' },
  { cx: 44, cy: 55, r: 1.4, sx: '-16px', sy: '16px', color: '#FFD86B', delay: '0.17s' },
  { cx: 56, cy: 55, r: 1.4, sx: '16px', sy: '16px', color: '#FF6B2B', delay: '0.19s' },
  { cx: 40, cy: 16, r: 1.1, sx: '-14px', sy: '-16px', color: '#FFFFFF', delay: '0.04s' },
  { cx: 60, cy: 46, r: 1.2, sx: '20px', sy: '10px', color: '#FFFFFF', delay: '0.14s' },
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
  const uid = useId().replace(/:/g, '');
  const flareGradId = `sk-flare-${uid}`;
  const flameGradId = `sk-flame-${uid}`;
  const smokeGradId = `sk-smoke-${uid}`;

  return (
    <span
      className={cn(
        'relative inline-flex items-center justify-center shrink-0 overflow-visible',
        className
      )}
    >
      {/* Layer 0: Rising flames & soft smoke wisps behind upper shoulders (Stage 4: 34%–64%) */}
      <svg
        aria-hidden="true"
        viewBox="0 0 100 66"
        className="logo-fx logo-flames-layer pointer-events-none absolute inset-0 z-0 h-full w-full overflow-visible"
      >
        <defs>
          <linearGradient id={flameGradId} x1="50%" y1="100%" x2="50%" y2="0%">
            <stop offset="0%" stopColor="#C8401E" stopOpacity="0.95" />
            <stop offset="45%" stopColor="#FF7A24" stopOpacity="0.9" />
            <stop offset="85%" stopColor="#FFD86B" stopOpacity="0.7" />
            <stop offset="100%" stopColor="#FFF3C4" stopOpacity="0" />
          </linearGradient>
          <linearGradient id={smokeGradId} x1="50%" y1="100%" x2="50%" y2="0%">
            <stop offset="0%" stopColor="#8C8279" stopOpacity="0.48" />
            <stop offset="55%" stopColor="#B8AFA7" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#D6CFC8" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Soft rising smoke wisps */}
        <path
          d="M28 24 C20 14, 26 2, 19 -10 C27 -6, 33 4, 30 14 C35 6, 39 0, 36 -8 C42 -1, 41 12, 34 24 Z"
          fill={`url(#${smokeGradId})`}
        />
        <path
          d="M72 24 C80 14, 74 2, 81 -10 C73 -6, 67 4, 70 14 C65 6, 61 0, 64 -8 C58 -1, 59 12, 66 24 Z"
          fill={`url(#${smokeGradId})`}
        />
        <path
          d="M46 10 C42 0, 48 -10, 44 -18 C52 -12, 56 -2, 52 8 Z"
          fill={`url(#${smokeGradId})`}
          opacity="0.7"
        />

        {/* Flickering warm flame tongues peeking over left & right shoulders */}
        <path
          d="M23 28 C16 20, 19 10, 26 4 C24 11, 29 13, 30 7 C34 14, 32 22, 28 28 Z"
          fill={`url(#${flameGradId})`}
        />
        <path
          d="M77 28 C84 20, 81 10, 74 4 C76 11, 71 13, 70 7 C66 14, 68 22, 72 28 Z"
          fill={`url(#${flameGradId})`}
        />
        <path
          d="M35 16 C31 9, 34 1, 40 -4 C38 2, 42 5, 43 0 C46 5, 44 12, 40 16 Z"
          fill={`url(#${flameGradId})`}
          opacity="0.85"
        />
        <path
          d="M65 16 C69 9, 66 1, 60 -4 C62 2, 58 5, 57 0 C54 5, 56 12, 60 16 Z"
          fill={`url(#${flameGradId})`}
          opacity="0.85"
        />
      </svg>

      {/* Layer 1: Upper Red Dome portion (Stage 2: 17%–44%) */}
      <Image
        src={src}
        alt=""
        aria-hidden="true"
        width={width}
        height={height}
        sizes={sizes}
        priority={priority}
        className={cn(
          'logo-dome-layer pointer-events-none absolute inset-0 z-10 h-full w-full object-contain',
          imgClassName
        )}
      />

      {/* Layer 2: Main Logo Image (Stage 3 banner zoom -> 3.0s crisp unclipped hold) */}
      <Image
        src={src}
        alt={alt}
        width={width}
        height={height}
        sizes={sizes}
        priority={priority}
        className={cn(
          'logo-main-layer logo-ember-reveal relative z-20 object-contain',
          imgClassName
        )}
      />

      {/* Layer 3: Foreground FX — Spinning Crescent & Star, CCW Spark Ring, Flares, Sparks */}
      <svg
        aria-hidden="true"
        viewBox="0 0 100 66"
        className="logo-fx pointer-events-none absolute inset-0 z-30 h-full w-full overflow-visible"
      >
        <defs>
          <radialGradient id={flareGradId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="1" />
            <stop offset="26%" stopColor="#FFE58F" stopOpacity="0.96" />
            <stop offset="60%" stopColor="#F4A62A" stopOpacity="0.5" />
            <stop offset="100%" stopColor="#C8401E" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Stage 1: Counter-clockwise glowing golden spark ring around center */}
        <circle
          cx="50"
          cy="33"
          r="24"
          fill="none"
          stroke="#FFD86B"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeDasharray="151"
          className="logo-spark-ring"
          transform="translate(50,33) scale(-1,1) rotate(-90) translate(-50,-33)"
          style={{
            filter: 'drop-shadow(0 0 4px rgba(244,166,42,0.95)) drop-shadow(0 0 8px rgba(255,140,36,0.75))',
          }}
        />

        {/* Stage 1: Center 3D-spinning Crescent & Star emblem */}
        <g
          className="logo-crescent-spin"
          style={{
            transformOrigin: '50px 33px',
            filter: 'drop-shadow(0 0 5px rgba(255,216,107,0.85))',
          }}
        >
          {/* Crescent */}
          <path
            d="M52.5 21.8 A11.8 11.8 0 1 0 52.5 44.2 A9.4 9.4 0 1 1 52.5 21.8 Z"
            fill="#FFFFFF"
            stroke="#1C1412"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          {/* 5-point Star */}
          <polygon
            points="58.6,27.0 60.0,30.6 63.9,30.8 60.8,33.2 61.8,37.0 58.6,34.8 55.4,37.0 56.4,33.2 53.3,30.8 57.2,30.6"
            fill="#FFFFFF"
            stroke="#1C1412"
            strokeWidth="1.0"
            strokeLinejoin="round"
          />
        </g>

        {/* Stage 1: Top golden flare over spark ring start */}
        <g className="logo-flare-top" style={{ transformOrigin: '50px 9px' }}>
          <ellipse cx="50" cy="9" rx="22" ry="2.8" fill={`url(#${flareGradId})`} />
          <ellipse cx="50" cy="9" rx="10" ry="10" fill={`url(#${flareGradId})`} />
        </g>

        {/* Stage 2: Wide horizontal bottom golden lens flare */}
        <g className="logo-flare-bottom" style={{ transformOrigin: '50px 55px' }}>
          <ellipse cx="50" cy="55" rx="46" ry="3.2" fill={`url(#${flareGradId})`} />
          <ellipse cx="50" cy="55" rx="14" ry="12" fill={`url(#${flareGradId})`} />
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
