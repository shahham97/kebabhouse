'use client';

import React, { useId } from 'react';

export function formatMascotSaveAmount(savingsCents: number): string {
  if (!Number.isFinite(savingsCents) || savingsCents <= 0) return '';
  if (savingsCents % 100 === 0) {
    return `$${savingsCents / 100}`;
  }
  return `$${(savingsCents / 100).toFixed(2)}`;
}

interface PromoKebabMascotProps {
  savingsCents: number;
}

/**
 * Animated Star Kebab mascot peeking over the top-right edge of Homepage Promotion cards,
 * holding a dynamically rendered waving SAVE tag for the actual savings amount.
 * Pure SVG + scoped CSS keyframes (zero external assets, respects reduced motion).
 */
export function PromoKebabMascot({ savingsCents }: PromoKebabMascotProps) {
  const rawId = useId();
  const uid = rawId.replace(/[^a-zA-Z0-9_-]/g, '');
  const cardClipId = `sk-promo-above-${uid}`;
  const bodyClipId = `sk-promo-body-${uid}`;

  const saveLabel = formatMascotSaveAmount(savingsCents);
  const priceFontSize = saveLabel.length <= 3 ? 24 : saveLabel.length === 4 ? 20 : 15.5;
  const priceY = saveLabel.length <= 3 ? 213 : saveLabel.length === 4 ? 211 : 209;

  return (
    <div
      data-testid="promo-kebab-mascot"
      aria-hidden="true"
      className="pointer-events-none select-none absolute z-20 -top-[109px] right-2 w-[280px] sm:-top-[124px] sm:right-5 sm:w-[320px]"
    >
      <style>{`
        @keyframes skPromoTagWave {
          0%, 100% { transform: rotate(-9deg); }
          50% { transform: rotate(8deg); }
        }
        @keyframes skPromoKickLeft {
          0%, 100% { transform: rotate(0deg); }
          50% { transform: rotate(-10deg); }
        }
        @keyframes skPromoKickRight {
          0%, 100% { transform: rotate(-6deg); }
          50% { transform: rotate(8deg); }
        }
        @keyframes skPromoBob {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(2.2px); }
        }
        @keyframes skPromoBlink {
          0%, 44%, 48%, 100% { transform: scaleY(1); }
          46% { transform: scaleY(0.12); }
        }
        .sk-promo-tag-wave {
          transform-origin: 288px 144px;
          animation: skPromoTagWave 2.4s ease-in-out infinite;
        }
        .sk-promo-leg-left {
          transform-origin: 78px 98px;
          animation: skPromoKickLeft 1.9s ease-in-out infinite;
        }
        .sk-promo-leg-right {
          transform-origin: 122px 86px;
          animation: skPromoKickRight 1.9s ease-in-out infinite;
        }
        .sk-promo-head {
          transform-origin: 252px 132px;
          animation: skPromoBob 3s ease-in-out infinite;
        }
        .sk-promo-eyes {
          transform-origin: 252px 96px;
          animation: skPromoBlink 4.6s ease-in-out infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .sk-promo-tag-wave,
          .sk-promo-leg-left,
          .sk-promo-leg-right,
          .sk-promo-head,
          .sk-promo-eyes {
            animation: none !important;
          }
        }
      `}</style>

      <svg
        viewBox="0 0 340 232"
        className="block h-auto w-full overflow-visible"
        fill="none"
      >
        <defs>
          {/* Clip behind-card body/legs/halo cleanly at y = 132 (top border of card) */}
          <clipPath id={cardClipId}>
            <rect x="0" y="0" width="340" height="132" />
          </clipPath>
          {/* Clip diagonal stripes to the horizontal kebab wrapper */}
          <clipPath id={bodyClipId}>
            <path d="M54 134 C56 84 96 74 148 76 C188 77 204 79 218 81 L218 134 Z" />
          </clipPath>
        </defs>

        {/* Elements sitting behind/flush with the top border of the promo card */}
        <g clipPath={`url(#${cardClipId})`}>
          {/* Warm soft halo behind mascot head */}
          <circle cx="252" cy="116" r="76" fill="#FDE3AE" opacity="0.72" />

          {/* Back kicked-up leg + red-and-white sneaker */}
          <g className="sk-promo-leg-left">
            <path
              d="M78 102 C68 86 61 68 58 50 L74 47 C77 62 84 78 92 94 Z"
              fill="#E6B06E"
              stroke="#1C1412"
              strokeWidth="3.5"
              strokeLinejoin="round"
            />
            {/* Sneaker upper */}
            <path
              d="M78 48 L48 53 C34 55 24 48 26 39 C28 32 38 30 50 32 L78 36 Z"
              fill="#C8401E"
              stroke="#1C1412"
              strokeWidth="3.5"
              strokeLinejoin="round"
            />
            {/* White ankle stripe */}
            <path
              d="M77 45 L52 49"
              stroke="#FFFFFF"
              strokeWidth="3.5"
              strokeLinecap="round"
            />
            {/* White sole */}
            <path
              d="M27 37 C30 30 40 28 52 30 L79 34 L79 39 L51 35 C40 34 31 35 27 40 Z"
              fill="#FFFFFF"
              stroke="#1C1412"
              strokeWidth="2.8"
              strokeLinejoin="round"
            />
          </g>

          {/* Front kicked-up leg + red-and-white sneaker */}
          <g className="sk-promo-leg-right">
            <path
              d="M122 90 C118 72 115 54 114 38 L131 37 C132 52 135 68 139 85 Z"
              fill="#E6B06E"
              stroke="#1C1412"
              strokeWidth="3.5"
              strokeLinejoin="round"
            />
            {/* Sneaker upper */}
            <path
              d="M135 39 L104 42 C89 43 79 35 82 26 C84 19 95 17 107 20 L136 26 Z"
              fill="#C8401E"
              stroke="#1C1412"
              strokeWidth="3.5"
              strokeLinejoin="round"
            />
            {/* White ankle stripe */}
            <path
              d="M134 35 L108 38"
              stroke="#FFFFFF"
              strokeWidth="3.5"
              strokeLinecap="round"
            />
            {/* White sole */}
            <path
              d="M83 25 C86 18 96 16 109 19 L137 25 L136 30 L108 24 C96 22 87 23 83 28 Z"
              fill="#FFFFFF"
              stroke="#1C1412"
              strokeWidth="2.8"
              strokeLinejoin="round"
            />
          </g>

          {/* Horizontal kebab wrapper body */}
          <path
            d="M54 134 C56 84 96 74 148 76 C188 77 204 79 218 81 L218 134 Z"
            fill="#FFFDF9"
          />
          <g clipPath={`url(#${bodyClipId})`}>
            <polygon points="48,136 74,70 92,70 66,136" fill="#C8401E" />
            <polygon points="82,136 108,70 126,70 100,136" fill="#C8401E" />
            <polygon points="116,136 142,70 160,70 134,136" fill="#C8401E" />
            <polygon points="150,136 176,70 194,70 168,136" fill="#C8401E" />
            <polygon points="184,136 210,70 228,70 202,136" fill="#C8401E" />
          </g>
          <path
            d="M54 134 C56 84 96 74 148 76 C188 77 204 79 218 81 L218 134 Z"
            stroke="#1C1412"
            strokeWidth="3.8"
            strokeLinejoin="round"
          />

          {/* Gently bobbing kebab wrap head & toppings */}
          <g className="sk-promo-head">
            {/* Leafy green lettuce crown */}
            <path
              d="M200 66 C194 55 198 43 209 41 C209 29 221 21 232 25 C239 14 256 12 266 22 C276 16 291 21 294 33 C305 34 311 45 305 56 C308 60 307 65 304 68 Z"
              fill="#68A935"
              stroke="#1C1412"
              strokeWidth="3.5"
              strokeLinejoin="round"
            />
            <path
              d="M210 52 C214 45 222 44 226 49 M276 47 C282 42 291 44 294 51"
              stroke="#4E8A26"
              strokeWidth="2.8"
              strokeLinecap="round"
            />

            {/* Left grilled meat slice */}
            <path
              d="M217 69 L222 38 C224 31 235 32 236 39 L235 70 Z"
              fill="#91522B"
              stroke="#1C1412"
              strokeWidth="3"
              strokeLinejoin="round"
            />
            <path
              d="M224 44 L231 46 M223 54 L231 56"
              stroke="#6E3A1B"
              strokeWidth="2.4"
              strokeLinecap="round"
            />

            {/* Right grilled meat slice */}
            <path
              d="M266 70 L268 38 C269 31 280 32 281 39 L282 69 Z"
              fill="#91522B"
              stroke="#1C1412"
              strokeWidth="3"
              strokeLinejoin="round"
            />
            <path
              d="M271 45 L278 44 M271 55 L279 54"
              stroke="#6E3A1B"
              strokeWidth="2.4"
              strokeLinecap="round"
            />

            {/* Purple onion ring peeking right */}
            <ellipse
              cx="291"
              cy="61"
              rx="11"
              ry="13"
              transform="rotate(14 291 61)"
              fill="#F1E0F6"
              stroke="#1C1412"
              strokeWidth="2.8"
            />
            <ellipse
              cx="292"
              cy="62"
              rx="7"
              ry="8.5"
              transform="rotate(14 292 62)"
              fill="#B87AC9"
            />
            <ellipse
              cx="293"
              cy="62"
              rx="3.8"
              ry="4.8"
              transform="rotate(14 293 62)"
              fill="#F1E0F6"
            />

            {/* Central tomato slice */}
            <circle
              cx="251"
              cy="52"
              r="18"
              fill="#E15B3E"
              stroke="#1C1412"
              strokeWidth="3"
            />
            <circle cx="251" cy="52" r="13" fill="#F07C60" opacity="0.55" />
            <path
              d="M244 46 L251 54 L258 46 M251 54 L251 64"
              stroke="#B53E24"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* Toasted flatbread head */}
            <path
              d="M198 62 Q252 72 306 62 L302 134 L202 134 Z"
              fill="#F0BE7C"
              stroke="#1C1412"
              strokeWidth="3.8"
              strokeLinejoin="round"
            />
            {/* Slight toasted lip rim */}
            <path
              d="M201 65 Q252 75 303 65"
              stroke="#D9A160"
              strokeWidth="3"
              strokeLinecap="round"
            />

            {/* Toasted flatbread spots */}
            <ellipse cx="214" cy="80" rx="5.5" ry="3.2" fill="#C88946" opacity="0.58" />
            <ellipse cx="290" cy="78" rx="6" ry="3.2" fill="#C88946" opacity="0.52" />
            <ellipse cx="284" cy="100" rx="4.2" ry="2.8" fill="#C88946" opacity="0.45" />
            <ellipse cx="220" cy="118" rx="5" ry="2.6" fill="#C88946" opacity="0.48" />
            <circle cx="268" cy="76" r="2.6" fill="#C88946" opacity="0.45" />

            {/* Expressive eyebrows */}
            <path
              d="M225 84 Q234 78 244 82"
              stroke="#1C1412"
              strokeWidth="3.2"
              strokeLinecap="round"
            />
            <path
              d="M261 82 Q271 78 280 84"
              stroke="#1C1412"
              strokeWidth="3.2"
              strokeLinecap="round"
            />

            {/* Cheeky glancing eyes with blink */}
            <g className="sk-promo-eyes">
              <ellipse
                cx="235"
                cy="96"
                rx="10.5"
                ry="5.5"
                fill="#FFFFFF"
                stroke="#1C1412"
                strokeWidth="2.6"
              />
              <circle cx="231" cy="96" r="3" fill="#1C1412" />

              <ellipse
                cx="269"
                cy="96"
                rx="10.5"
                ry="5.5"
                fill="#FFFFFF"
                stroke="#1C1412"
                strokeWidth="2.6"
              />
              <circle cx="265" cy="96" r="3" fill="#1C1412" />
            </g>

            {/* Rosy cheeks */}
            <ellipse cx="218" cy="110" rx="8.5" ry="4.5" fill="#EC7C6E" opacity="0.78" />
            <ellipse cx="285" cy="110" rx="8.5" ry="4.5" fill="#EC7C6E" opacity="0.78" />

            {/* Happy open smile */}
            <path
              d="M235 109 Q252 114 269 109 C268 124 261 130 252 130 C243 130 236 124 235 109 Z"
              fill="#2A1410"
              stroke="#1C1412"
              strokeWidth="2.8"
              strokeLinejoin="round"
            />
            {/* Tongue */}
            <path
              d="M242 124 C246 119 258 119 262 124 C259 128 255 129 252 129 C249 129 245 128 242 124 Z"
              fill="#E35A4A"
            />
          </g>
        </g>

        {/* Dangling waving SAVE tag hanging below right paw */}
        {saveLabel && (
          <g data-testid="promo-waving-save-tag" className="sk-promo-tag-wave">
            {/* String shadow + cream string */}
            <line
              x1="288"
              y1="142"
              x2="288"
              y2="165"
              stroke="#1C1412"
              strokeWidth="5"
              strokeLinecap="round"
            />
            <line
              x1="288"
              y1="142"
              x2="288"
              y2="165"
              stroke="#FFF7EC"
              strokeWidth="2.6"
              strokeLinecap="round"
            />

            {/* Golden-yellow pointed price tag */}
            <path
              d="M288 156 L316 172 L316 218 Q316 225 309 225 L267 225 Q260 225 260 218 L260 172 Z"
              fill="#F4A62A"
              stroke="#1C1412"
              strokeWidth="3"
              strokeLinejoin="round"
              style={{ filter: 'drop-shadow(0 6px 10px rgba(0, 0, 0, 0.35))' }}
            />
            {/* Eyelet hole */}
            <circle cx="288" cy="168" r="4" fill="#1C1412" />
            {/* SAVE label */}
            <text
              x="288"
              y="186"
              textAnchor="middle"
              fill="#1C1412"
              fontFamily="var(--font-barlow), system-ui, sans-serif"
              fontWeight="800"
              fontSize="11"
              letterSpacing="0.8"
            >
              SAVE
            </text>
            {/* Dynamic save amount */}
            <text
              x="288"
              y={priceY}
              textAnchor="middle"
              fill="#1C1412"
              fontFamily="var(--font-barlow), system-ui, sans-serif"
              fontWeight="900"
              fontSize={priceFontSize}
            >
              {saveLabel}
            </text>
          </g>
        )}

        {/* Left paw gripping top border of the promo card */}
        <g>
          <path
            d="M190 134 C190 123 198 117 208 117 C218 117 226 123 226 134 C226 142 223 146 219 146 C216 146 214 143 214 138 C214 144 211 148 208 148 C205 148 202 144 202 138 C202 143 200 146 197 146 C193 146 190 142 190 134 Z"
            fill="#F0BE7C"
            stroke="#1C1412"
            strokeWidth="3.4"
            strokeLinejoin="round"
          />
          <path
            d="M202 132 L202 139 M214 132 L214 139"
            stroke="#1C1412"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
        </g>

        {/* Right paw gripping top border and holding the tag string */}
        <g>
          <path
            d="M270 134 C270 123 278 117 288 117 C298 117 306 123 306 134 C306 142 303 146 299 146 C296 146 294 143 294 138 C294 144 291 148 288 148 C285 148 282 144 282 138 C282 143 280 146 277 146 C273 146 270 142 270 134 Z"
            fill="#F0BE7C"
            stroke="#1C1412"
            strokeWidth="3.4"
            strokeLinejoin="round"
          />
          <path
            d="M282 132 L282 139 M294 132 L294 139"
            stroke="#1C1412"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
        </g>
      </svg>
    </div>
  );
}
