import React from 'react';

interface KebabCartIconProps {
  className?: string;
}

/**
 * Bespoke Star Kebab cart/takeaway icon:
 * A warm takeaway bag topped with a charcoal kebab skewer & flame accent,
 * stamped with the signature 8-point Star Kebab emblem.
 */
export function KebabCartIcon({ className = 'h-6 w-6' }: KebabCartIconProps) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Bag handle */}
      <path
        d="M11.5 11.5V8.5C11.5 6.015 13.515 4 16 4C18.485 4 20.5 6.015 20.5 8.5V11.5"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
      />

      {/* Kebab skewer poking diagonally out of the bag */}
      <path
        d="M20.5 11.5L26.5 5.5"
        stroke="var(--saffron, #F4A62A)"
        strokeWidth="2"
        strokeLinecap="round"
      />
      {/* Charcoal-seared kebab cubes on the skewer */}
      <rect
        x="20.4"
        y="7.6"
        width="3.4"
        height="3.4"
        rx="0.9"
        transform="rotate(-45 20.4 7.6)"
        fill="var(--saffron, #F4A62A)"
      />
      <rect
        x="23.2"
        y="4.8"
        width="2.8"
        height="2.8"
        rx="0.8"
        transform="rotate(-45 23.2 4.8)"
        fill="var(--cream, #FFF7EC)"
      />

      {/* Takeaway bag body */}
      <path
        d="M6.5 12.2C6.5 11.26 7.26 10.5 8.2 10.5H23.8C24.74 10.5 25.5 11.26 25.5 12.2L26.8 25.6C26.95 27.15 25.73 28.5 24.17 28.5H7.83C6.27 28.5 5.05 27.15 5.2 25.6L6.5 12.2Z"
        fill="var(--char, #1C1412)"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />

      {/* Subtle fold line near bag top */}
      <path
        d="M7.8 14H24.2"
        stroke="currentColor"
        strokeOpacity="0.25"
        strokeWidth="1.2"
        strokeLinecap="round"
      />

      {/* Signature 8-point Star Kebab emblem on the bag */}
      <path
        d="M16 15.6L17.1 18.5L20 17.2L18.7 20.1L21.6 21.2L18.7 22.3L20 25.2L17.1 23.9L16 26.8L14.9 23.9L12 25.2L13.3 22.3L10.4 21.2L13.3 20.1L12 17.2L14.9 18.5L16 15.6Z"
        fill="var(--saffron, #F4A62A)"
      />
      <circle cx="16" cy="21.2" r="1.25" fill="var(--ember, #C8401E)" />
    </svg>
  );
}
