'use client';

import React from 'react';

/**
 * Custom animated disheartened Star Kebab chef/kebab character for the 404 page.
 * Pure SVG + lightweight CSS keyframes (zero external assets, respects reduced motion).
 */
export function DisheartenedKebabMascot() {
  return (
    <div className="relative mx-auto flex h-64 w-64 sm:h-72 sm:w-72 items-center justify-center select-none">
      <style>{`
        @keyframes sk404Breathe {
          0%, 100% { transform: translateY(0px) scaleY(1); }
          50% { transform: translateY(3px) scaleY(0.985); }
        }
        @keyframes sk404HatDroop {
          0%, 100% { transform: rotate(-6deg) translateY(0px); }
          50% { transform: rotate(-10deg) translateY(2px); }
        }
        @keyframes sk404Blink {
          0%, 44%, 48%, 100% { transform: scaleY(1); }
          46% { transform: scaleY(0.12); }
        }
        @keyframes sk404Tear {
          0% { transform: translateY(0px) scale(0.7); opacity: 0; }
          20% { transform: translateY(4px) scale(1); opacity: 0.95; }
          80% { transform: translateY(24px) scale(0.95); opacity: 0.8; }
          100% { transform: translateY(32px) scale(0.6); opacity: 0; }
        }
        @keyframes sk404Sigh {
          0% { transform: translate(0px, 0px) scale(0.75); opacity: 0; }
          25% { transform: translate(8px, -8px) scale(1); opacity: 0.75; }
          85% { transform: translate(20px, -24px) scale(1.15); opacity: 0.25; }
          100% { transform: translate(24px, -30px) scale(1.2); opacity: 0; }
        }
        @keyframes sk404FloatQ {
          0%, 100% { transform: translateY(0px) rotate(-6deg); opacity: 0.85; }
          50% { transform: translateY(-7px) rotate(4deg); opacity: 1; }
        }
        @keyframes sk404Shadow {
          0%, 100% { transform: scaleX(1); opacity: 0.22; }
          50% { transform: scaleX(1.04); opacity: 0.28; }
        }
        .sk404-body {
          transform-origin: 140px 210px;
          animation: sk404Breathe 3.4s ease-in-out infinite;
        }
        .sk404-hat {
          transform-origin: 140px 76px;
          animation: sk404HatDroop 3.4s ease-in-out infinite;
        }
        .sk404-eyes {
          transform-origin: 140px 136px;
          animation: sk404Blink 4.8s ease-in-out infinite;
        }
        .sk404-tear {
          animation: sk404Tear 3.6s ease-in infinite;
        }
        .sk404-sigh {
          animation: sk404Sigh 3.4s ease-out infinite;
        }
        .sk404-q {
          transform-origin: 215px 78px;
          animation: sk404FloatQ 2.8s ease-in-out infinite;
        }
        .sk404-shadow {
          transform-origin: 140px 236px;
          animation: sk404Shadow 3.4s ease-in-out infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .sk404-body, .sk404-hat, .sk404-eyes, .sk404-tear, .sk404-sigh, .sk404-q, .sk404-shadow {
            animation: none !important;
          }
        }
      `}</style>

      {/* Warm ambient glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-4 rounded-full bg-saffron/20 blur-2xl"
      />

      <svg
        viewBox="0 0 280 260"
        className="relative h-full w-full drop-shadow-[0_12px_24px_rgba(28,20,18,0.14)]"
        role="img"
        aria-label="A disheartened little kebab chef character looking sad because the page was not found"
      >
        {/* Ground shadow */}
        <ellipse
          cx="140"
          cy="236"
          rx="76"
          ry="12"
          fill="#1C1412"
          className="sk404-shadow"
        />

        {/* Serving plate */}
        <ellipse cx="140" cy="226" rx="84" ry="16" fill="#F4E6D2" stroke="#E5D5C0" strokeWidth="3" />
        <ellipse cx="140" cy="224" rx="64" ry="9" fill="#FFF7EC" />

        {/* Floating "?" thought bubble */}
        <g className="sk404-q">
          <circle cx="215" cy="74" r="18" fill="#1C1412" stroke="#F4A62A" strokeWidth="2.5" />
          <text
            x="215"
            y="81"
            textAnchor="middle"
            fill="#F4A62A"
            fontFamily="var(--font-barlow), system-ui, sans-serif"
            fontWeight="800"
            fontSize="22"
          >
            ?
          </text>
          <circle cx="195" cy="96" r="4.5" fill="#1C1412" stroke="#F4A62A" strokeWidth="1.5" />
          <circle cx="186" cy="105" r="2.8" fill="#1C1412" stroke="#F4A62A" strokeWidth="1.2" />
        </g>

        {/* Main breathing body group */}
        <g className="sk404-body">
          {/* Little dangling feet */}
          <ellipse cx="114" cy="218" rx="13" ry="7" fill="#2A1F1C" />
          <ellipse cx="166" cy="218" rx="13" ry="7" fill="#2A1F1C" />

          {/* Kebab wrap body (toasted flatbread cylinder) */}
          <rect
            x="88"
            y="88"
            width="104"
            height="126"
            rx="46"
            fill="#E8B97E"
            stroke="#1C1412"
            strokeWidth="3.5"
          />

          {/* Toasted grill marks on flatbread */}
          <path d="M100 108 Q112 104 122 108" stroke="#C58B47" strokeWidth="3" strokeLinecap="round" fill="none" opacity="0.65" />
          <path d="M162 114 Q172 110 180 115" stroke="#C58B47" strokeWidth="3" strokeLinecap="round" fill="none" opacity="0.65" />

          {/* Peeking fresh lettuce & tomato collar under hat */}
          <path
            d="M94 98 Q106 84 120 96 Q134 82 148 95 Q162 83 176 96 Q184 90 188 100 L186 106 Q140 100 94 106 Z"
            fill="#2F7D4A"
            stroke="#1C1412"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <circle cx="116" cy="95" r="5" fill="#C8401E" />
          <circle cx="164" cy="95" r="5" fill="#C8401E" />

          {/* Foil / parchment wrapper around lower half */}
          <path
            d="M88 164 L192 164 L188 190 C186 206 168 214 140 214 C112 214 94 206 92 190 Z"
            fill="#FFF7EC"
            stroke="#1C1412"
            strokeWidth="3.5"
            strokeLinejoin="round"
          />
          {/* Ember stripe on wrapper */}
          <path d="M90 176 L190 176 L189 185 L91 185 Z" fill="#C8401E" />
          {/* Little 404 stamp on wrapper */}
          <text
            x="140"
            y="204"
            textAnchor="middle"
            fill="#6B5E55"
            fontFamily="var(--font-jetbrains), monospace"
            fontWeight="700"
            fontSize="12"
            letterSpacing="1.5"
          >
            #404
          </text>

          {/* Drooping chef hat */}
          <g className="sk404-hat">
            <path
              d="M104 82 C94 64 108 46 126 50 C134 38 156 38 162 52 C178 48 188 64 176 82 Z"
              fill="#FFFFFF"
              stroke="#1C1412"
              strokeWidth="3.5"
              strokeLinejoin="round"
            />
            <rect
              x="106"
              y="76"
              width="68"
              height="14"
              rx="4"
              fill="#FFF7EC"
              stroke="#1C1412"
              strokeWidth="3"
            />
            {/* Tiny golden star emblem on hat */}
            <polygon
              points="140,56 142.4,61.2 148,61.8 143.8,65.5 145,71 140,68 135,71 136.2,65.5 132,61.8 137.6,61.2"
              fill="#F4A62A"
              stroke="#1C1412"
              strokeWidth="1.2"
            />
          </g>

          {/* Rosy cheeks */}
          <ellipse cx="109" cy="147" rx="8" ry="4.5" fill="#C8401E" opacity="0.22" />
          <ellipse cx="171" cy="147" rx="8" ry="4.5" fill="#C8401E" opacity="0.22" />

          {/* Disheartened eyebrows (tilted upward in the center) */}
          <path
            d="M111 124 Q120 122 128 117"
            stroke="#1C1412"
            strokeWidth="3.2"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M169 124 Q160 122 152 117"
            stroke="#1C1412"
            strokeWidth="3.2"
            strokeLinecap="round"
            fill="none"
          />

          {/* Sad glossy eyes with blink */}
          <g className="sk404-eyes">
            <circle cx="121" cy="136" r="7.5" fill="#1C1412" />
            <circle cx="118.5" cy="133.5" r="2.6" fill="#FFFFFF" />
            <circle cx="123.5" cy="138.5" r="1.2" fill="#FFFFFF" />

            <circle cx="159" cy="136" r="7.5" fill="#1C1412" />
            <circle cx="156.5" cy="133.5" r="2.6" fill="#FFFFFF" />
            <circle cx="161.5" cy="138.5" r="1.2" fill="#FFFFFF" />
          </g>

          {/* Animated little teardrop */}
          <path
            d="M115 144 C115 144 110 151 110 154 C110 156.8 112.2 159 115 159 C117.8 159 120 156.8 120 154 C120 151 115 144 115 144 Z"
            fill="#60A5FA"
            stroke="#1C1412"
            strokeWidth="1.5"
            className="sk404-tear"
          />

          {/* Sad quivering frown */}
          <path
            d="M128 156 Q140 147 152 156"
            stroke="#1C1412"
            strokeWidth="3.2"
            strokeLinecap="round"
            fill="none"
          />

          {/* Soft sigh puff */}
          <g className="sk404-sigh">
            <path
              d="M158 154 C164 150 172 151 174 156 C176 160 170 164 165 162"
              stroke="#6B5E55"
              strokeWidth="2.2"
              strokeLinecap="round"
              fill="none"
            />
          </g>

          {/* Slumped arms resting down */}
          <path
            d="M88 148 Q70 166 84 188"
            stroke="#1C1412"
            strokeWidth="4"
            strokeLinecap="round"
            fill="none"
          />
          <circle cx="84" cy="189" r="5" fill="#E8B97E" stroke="#1C1412" strokeWidth="2.8" />

          <path
            d="M192 148 Q210 166 196 188"
            stroke="#1C1412"
            strokeWidth="4"
            strokeLinecap="round"
            fill="none"
          />
          <circle cx="196" cy="189" r="5" fill="#E8B97E" stroke="#1C1412" strokeWidth="2.8" />
        </g>
      </svg>
    </div>
  );
}
