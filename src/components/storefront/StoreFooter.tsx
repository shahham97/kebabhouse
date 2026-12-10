import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { MapPin, Phone, Clock, ShieldCheck, Mail } from 'lucide-react';
import { NewsletterSignupForm } from './NewsletterSignupForm';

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
  return (
    <footer className="bg-char text-cream border-t border-saffron/20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 py-14">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-2 lg:grid-cols-4">
          {/* Brand Story */}
          <div className="space-y-4">
            <Link href="/" className="inline-block group" aria-label={store.name}>
              <Image
                src="/images/logo-transparent.png"
                alt={`${store.name} logo`}
                width={138}
                height={90}
                sizes="138px"
                className="h-20 sm:h-24 w-auto object-contain drop-shadow-[0_2px_10px_rgba(255,255,255,0.14)] transition-transform duration-300 group-hover:scale-105"
              />
            </Link>
            <p className="text-sm leading-relaxed text-cream/75">
              Slow-roasted over live Australian ironbark charcoal, carved fresh to order and wrapped
              in blistered stone-baked bread with house-made garlic toum & chilli sauces.
            </p>
            <div className="inline-flex items-center gap-2 rounded-full border border-herb/40 bg-herb/15 px-3 py-1 text-xs font-semibold text-cream">
              <ShieldCheck className="h-3.5 w-3.5 text-saffron" />
              100% Halal Certified Meat
            </div>
          </div>

          {/* Opening Hours */}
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

          {/* Contact & Location */}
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
                <a href={`tel:${store.phone.replace(/[^0-9+]/g, '')}`} className="hover:text-saffron transition">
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
            <div className="pt-3 border-t border-cream/10">
              <a
                href="https://www.hammadsaif.tech/"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Developed and managed by Hammad Saif Corp. (hammadsaif.tech)"
                title="hammadsaif.tech"
                className="group inline-flex items-center gap-2.5 rounded-xl border border-cream/15 bg-char-soft/70 px-3.5 py-2 text-xs text-cream/75 hover:border-saffron/40 hover:text-cream transition"
              >
                <span>Developed &amp; managed by</span>
                <Image
                  src="/images/hs-logo.svg"
                  alt="Hammad Saif Corp."
                  width={22}
                  height={25}
                  unoptimized
                  className="h-6 w-auto object-contain transition-transform duration-300 group-hover:scale-110"
                />
              </a>
            </div>
          </div>

          {/* Links & Staff Demos */}
          <div className="space-y-4">
            <div>
              <h3 className="font-display text-lg font-bold uppercase tracking-wider text-saffron mb-3">
                Explore
              </h3>
              <ul className="space-y-1.5 text-sm text-cream/80">
                {(footerNav.length > 0
                  ? footerNav
                  : [
                      { id: 'f-menu', label: 'Menu', href: '/menu' },
                      { id: 'f-deals', label: 'Deals & Coupons', href: '/deals' },
                      { id: 'f-about', label: 'Our Story', href: '/about' },
                      { id: 'f-contact', label: 'Contact', href: '/contact' },
                      { id: 'f-privacy', label: 'Privacy Policy', href: '/legal/privacy' },
                      { id: 'f-terms', label: 'Terms of Service', href: '/legal/terms' },
                    ]
                ).map((item) => (
                  <li key={item.id}>
                    <Link href={item.href} className="hover:text-saffron transition">
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-2xl border border-cream/15 bg-char-soft p-3.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-saffron mb-1.5">
                Live Order Status
              </p>
              <p className="text-xs text-cream/75 mb-2.5">
                Placed an order? Watch it go from the charcoal spit to your door in real time.
              </p>
              <Link
                href="/track"
                className="inline-flex items-center justify-center rounded-lg bg-ember px-3 py-1.5 text-xs font-bold text-cream hover:bg-ember-dark transition"
              >
                Track Your Order →
              </Link>
            </div>

            <NewsletterSignupForm />
          </div>
        </div>

        <div className="mt-10 flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-cream/10 pt-6 text-xs text-cream/55">
          <p>© {new Date().getFullYear()} {store.name}. Crafted with charcoal fire in Gungahlin, Canberra ACT.</p>
          <div className="flex items-center gap-4">
            <Link href="/legal/privacy" className="hover:text-cream transition">
              Privacy
            </Link>
            <Link href="/legal/terms" className="hover:text-cream transition">
              Terms
            </Link>
            <Link href="/account" className="hover:text-cream transition">
              Star Rewards
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
