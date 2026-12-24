import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { MapPin, Phone, Clock, ShieldCheck, Mail, Link2, ArrowRight } from 'lucide-react';
import { NewsletterSignupForm } from './NewsletterSignupForm';
import { PaymentMethodLogos } from './PaymentMethodLogos';

interface OpeningHourRow {
  dayOfWeek: number;
  openTime: string;
  closeTime: string;
  isClosed: boolean;
}

interface FooterNavItem {
  id: string;
  label: string;
  href: string;
}

interface StoreFooterProps {
  store: {
    name: string;
    abn: string;
    phone: string;
    email: string;
    address: string;
  };
  openingHours: OpeningHourRow[];
  footerNav: FooterNavItem[];
  supportEmail?: string;
}

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function formatHourRange(open: string, close: string, isClosed: boolean) {
  if (isClosed) return 'Closed';
  const to12 = (t: string) => {
    const [hStr, mStr] = t.split(':');
    const h = Number(hStr);
    const suffix = h >= 12 ? 'pm' : 'am';
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return mStr === '00' ? `${h12}${suffix}` : `${h12}:${mStr}${suffix}`;
  };
  return `${to12(open)} – ${to12(close)}`;
}

export function StoreFooter({ store, openingHours, footerNav, supportEmail }: StoreFooterProps) {
  const publicEmail = supportEmail || store.email || 'support@starkebabhouse.com.au';

  const baseLinks: FooterNavItem[] =
    footerNav.length > 0
      ? footerNav
      : [
          { id: 'f-menu', label: 'Menu', href: '/menu' },
          { id: 'f-catering', label: 'Catering', href: '/catering' },
          { id: 'f-deals', label: 'Deals', href: '/deals' },
          { id: 'f-reviews', label: 'Reviews', href: '/reviews' },
          { id: 'f-about', label: 'About', href: '/about' },
          { id: 'f-contact', label: 'Contact & Hours', href: '/contact' },
          { id: 'f-faq', label: 'FAQ', href: '/faq' },
        ];

  // Ensure essential links (including Contact & Hours) are present and deduplicated in footer navigation
  const links: FooterNavItem[] = [];
  const seenHrefs = new Set<string>();
  const seenLabels = new Set<string>();
  const pushUnique = (item: FooterNavItem) => {
    const normHref = item.href.trim().toLowerCase().replace(/\/+$/, '') || '/';
    const normLabel = item.label.trim().toLowerCase().replace(/\s+/g, ' ');
    if (seenHrefs.has(normHref) || seenLabels.has(normLabel)) return;
    seenHrefs.add(normHref);
    seenLabels.add(normLabel);
    links.push(item);
  };

  for (const item of baseLinks) {
    pushUnique(item);
  }
  const requiredLinks: FooterNavItem[] = [
    { id: 'f-catering', label: 'Catering', href: '/catering' },
    { id: 'f-delivery', label: 'Delivery Suburbs', href: '/delivery' },
    { id: 'f-guides', label: 'Canberra Guides', href: '/guides' },
    { id: 'f-reviews', label: 'Reviews', href: '/reviews' },
    { id: 'f-about', label: 'About', href: '/about' },
    { id: 'f-contact', label: 'Contact & Hours', href: '/contact' },
    { id: 'f-faq', label: 'FAQ', href: '/faq' },
  ];
  for (const req of requiredLinks) {
    pushUnique(req);
  }

  return (
    <footer className="bg-char text-cream border-t border-saffron/20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 py-12">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-2 lg:grid-cols-4 items-start">
          {/* Column 1: Brand Story */}
          <div className="space-y-4">
            <Link href="/" className="inline-block group" aria-label={store.name}>
              <Image
                src="/images/logo-transparent.png"
                alt={`${store.name} logo`}
                width={124}
                height={81}
                sizes="124px"
                className="h-18 sm:h-20 w-auto object-contain drop-shadow-[0_2px_10px_rgba(255,255,255,0.14)] transition-transform duration-300 group-hover:scale-105"
              />
            </Link>
            <p className="text-sm leading-relaxed text-cream/75">
              Freshly carved to order and wrapped in blistered stone-baked bread with house-made
              garlic toum &amp; chilli sauces.
            </p>
            <div className="inline-flex items-center gap-2 rounded-full border border-herb/40 bg-herb/15 px-3 py-1 text-xs font-semibold text-cream">
              <ShieldCheck className="h-3.5 w-3.5 text-saffron" />
              100% Halal Certified Meat
            </div>
          </div>

          {/* Column 2: Opening Hours */}
          <div className="space-y-3">
            <h3 className="flex items-center gap-2 font-display text-lg font-bold uppercase tracking-wider text-saffron">
              <Clock className="h-4 w-4" /> Opening Hours
            </h3>
            <ul className="space-y-1.5 text-sm text-cream/80">
              {openingHours.map((row) => {
                const isLate = row.dayOfWeek === 5 || row.dayOfWeek === 6;
                return (
                  <li key={row.dayOfWeek} className="flex justify-between gap-4">
                    <span className={isLate ? 'font-semibold text-saffron' : 'text-cream/70'}>
                      {DAY_NAMES[row.dayOfWeek]}
                    </span>
                    <span className="font-mono text-xs tabular-nums">
                      {formatHourRange(row.openTime, row.closeTime, row.isClosed)}
                      {isLate && !row.isClosed ? ' (Late!)' : ''}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Column 3: Contact & Location */}
          <div className="space-y-3">
            <h3 className="font-display text-lg font-bold uppercase tracking-wider text-saffron">
              Find Us
            </h3>
            <ul className="space-y-2.5 text-sm text-cream/80">
              <li className="flex items-start gap-2.5">
                <MapPin className="h-4 w-4 shrink-0 text-ember mt-0.5" />
                <span>{store.address || 'Shop 9, 33 Hibberson Street, Gungahlin ACT 2912'}</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Phone className="h-4 w-4 shrink-0 text-ember" />
                <a
                  href={`tel:${store.phone.replace(/[^0-9+]/g, '')}`}
                  className="hover:text-saffron transition"
                >
                  {store.phone || '(02) 5136 1143'}
                </a>
              </li>
              <li className="flex items-center gap-2.5">
                <Mail className="h-4 w-4 shrink-0 text-ember" />
                <a href={`mailto:${publicEmail}`} className="hover:text-saffron transition">
                  {publicEmail}
                </a>
              </li>
            </ul>
            {store.abn && (
              <p className="pt-2 font-mono text-xs text-cream/55">
                ABN {store.abn} · All prices in AUD incl. GST
              </p>
            )}
          </div>

          {/* Column 4: Explore (balanced proportions, minimal fading status text, no bulky cards) */}
          <div className="space-y-3">
            <h3 className="font-display text-lg font-bold uppercase tracking-wider text-saffron">
              Explore
            </h3>
            <ul className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm text-cream/80">
              {links.map((item) => (
                <li key={item.id}>
                  <Link href={item.href} className="hover:text-saffron transition">
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>

            {/* Minimal, subtle fading Live Order Status link */}
            <div className="pt-3 border-t border-cream/10">
              <Link
                href="/track"
                className="group inline-flex items-center gap-2 text-xs text-cream/70 hover:text-saffron transition"
              >
                <span className="h-2 w-2 rounded-full bg-herb animate-pulse shrink-0" />
                <span>Live Order Status — Track in real time</span>
                <ArrowRight className="h-3 w-3 opacity-70 transition-transform group-hover:translate-x-0.5" />
              </Link>
            </div>

            <NewsletterSignupForm />
          </div>
        </div>

        {/* Accepted Payment Methods Bar */}
        <div className="mt-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-t border-cream/10 pt-6">
          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-cream/55">
              Accepted Payment Methods
            </p>
            <PaymentMethodLogos variant="dark" />
          </div>

          {/* Minimal, professional Developed & Managed By link (no photo/image) */}
          <a
            href="https://www.hammadsaif.tech/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs text-cream/55 hover:text-saffron transition"
          >
            <Link2 className="h-3.5 w-3.5 shrink-0" />
            <span>Developed &amp; managed by hammadsaif.tech</span>
          </a>
        </div>

        {/* Bottom Copyright & Legal Bar */}
        <div className="mt-5 flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-cream/10 pt-5 text-xs text-cream/55">
          <p>
            © {new Date().getFullYear()} {store.name}. Crafted fresh daily in Gungahlin, Canberra
            ACT.
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <Link href="/legal/privacy" className="hover:text-cream transition">
              Privacy
            </Link>
            <Link href="/legal/terms" className="hover:text-cream transition">
              Terms
            </Link>
            <Link href="/faq" className="hover:text-cream transition">
              FAQ
            </Link>
            <Link href="/star-rewards" className="hover:text-cream transition">
              Star Rewards
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
