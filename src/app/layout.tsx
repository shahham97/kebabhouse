import type { Metadata } from 'next';
import { Barlow_Condensed, Plus_Jakarta_Sans, JetBrains_Mono } from 'next/font/google';
import { SITE_URL } from '@/lib/seo';
import './globals.css';

const barlow = Barlow_Condensed({
  subsets: ['latin'],
  weight: ['600', '700', '800'],
  variable: '--font-barlow',
  display: 'swap',
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-jakarta',
  display: 'swap',
});

const jetbrains = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['500', '700'],
  variable: '--font-jetbrains',
  display: 'swap',
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: 'Star Kebab House Gungahlin — 100% Halal Kebabs, HSP, Turkish Pide & Pizza | Canberra',
    template: '%s | Star Kebab House Gungahlin',
  },
  description:
    'Order 100% Halal kebabs, Halal Snack Packs (HSP), stone-baked Turkish pide, gourmet pizzas, handmade gozleme, skewers & banquets from Star Kebab House, Shop 9/33 Hibberson St, Gungahlin ACT 2912. Fast Canberra pickup & delivery.',
  keywords: [
    'Star Kebab House',
    'Star Kebab House Gungahlin',
    'kebab Gungahlin',
    'best kebab Canberra',
    'halal kebab Gungahlin',
    'Halal Snack Pack Gungahlin',
    'HSP Gungahlin',
    'HSP Canberra',
    'Turkish pide Gungahlin',
    'gourmet halal pizza Gungahlin',
    'handmade gozleme Canberra',
    'halal restaurant Gungahlin ACT 2912',
    'Turkish takeaway Marketplace Gungahlin',
    'grilled lamb skewers Canberra',
    'Turkish banquet catering Canberra',
    'fresh baklava Gungahlin',
  ],
  authors: [{ name: 'Star Kebab House', url: SITE_URL }],
  creator: 'Star Kebab House',
  publisher: 'Star Kebab House',
  category: 'food',
  formatDetection: {
    telephone: true,
    email: true,
    address: true,
  },
  alternates: {
    canonical: '/',
    languages: {
      'en-AU': '/',
    },
    types: {
      'text/plain': '/llms.txt',
    },
  },
  verification: {
    google: process.env.GOOGLE_SITE_VERIFICATION || undefined,
    other: process.env.BING_SITE_VERIFICATION
      ? { 'msvalidate.01': process.env.BING_SITE_VERIFICATION }
      : undefined,
  },
  icons: {
    icon: [
      { url: '/icon.png', type: 'image/png', sizes: '512x512' },
      { url: '/favicon.png', type: 'image/png', sizes: '64x64' },
    ],
    apple: [{ url: '/apple-icon.png', sizes: '180x180', type: 'image/png' }],
    shortcut: ['/favicon.png'],
  },
  openGraph: {
    type: 'website',
    locale: 'en_AU',
    url: SITE_URL,
    siteName: 'Star Kebab House',
    title: 'Star Kebab House Gungahlin — 100% Halal Kebabs, HSP, Turkish Pide & Pizza',
    description:
      'Authentic 100% Halal Turkish kebabs, loaded HSP, stone-baked pide, gourmet pizzas & gozleme at Shop 9/33 Hibberson St, Gungahlin ACT 2912. Order online for fast pickup or delivery.',
    images: [
      {
        url: '/images/hero-kebab-steak-bg.jpg',
        width: 1200,
        height: 675,
        alt: 'Star Kebab House grilled kebab skewers and seared steak',
      },
      {
        url: '/images/hero-grill.jpg',
        width: 1200,
        height: 630,
        alt: 'Star Kebab House signature kebab and grill feast',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Star Kebab House Gungahlin — 100% Halal Kebabs, HSP, Pide & Pizza',
    description:
      '100% Halal kebabs, Halal Snack Packs, stone-baked pide, gourmet pizzas & gozleme in Gungahlin ACT 2912. Order direct online.',
    images: ['/images/hero-kebab-steak-bg.jpg'],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-image-preview': 'large',
      'max-snippet': -1,
      'max-video-preview': -1,
    },
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-AU" className={`${barlow.variable} ${jakarta.variable} ${jetbrains.variable}`}>
      <body className="min-h-screen overflow-x-clip bg-cream text-char antialiased selection:bg-saffron/40 selection:text-char">
        {children}
      </body>
    </html>
  );
}
