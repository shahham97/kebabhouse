import { formatAUD } from '@/lib/money';
import { formatStoreDateTime } from '@/lib/time';
import { resolveAdminPortalOrigin } from '@/lib/security-policy';

export const DEFAULT_PUBLIC_SITE_URL = 'https://starkebabhouse.com.au';

export interface OfferDesignConfig {
  badgeText: string;
  headline: string;
  subheadline: string;
  body: string;
  couponCode: string;
  couponNote: string;
  ctaLabel: string;
  ctaHref: string;
  heroImageUrl: string;
  theme: 'charcoal' | 'cream' | 'ember';
  showLogo: boolean;
  footerNote: string;
}

export interface ReplyTemplateDesign {
  greeting: string;
  body: string;
  calloutTitle: string;
  calloutText: string;
  signOff: string;
  showLogo: boolean;
}

export interface StoreEmailContext {
  name: string;
  phone: string;
  email: string;
  address: string;
  abn?: string;
  timezone?: string;
}

export interface DefaultOfferTemplateSeed {
  name: string;
  description: string;
  subject: string;
  previewText: string;
  isDefault: boolean;
  design: OfferDesignConfig;
}

export interface DefaultReplyTemplateSeed {
  name: string;
  description: string;
  subject: string;
  previewText: string;
  isDefault: boolean;
  design: ReplyTemplateDesign;
}

export const DEFAULT_OFFER_TEMPLATES: DefaultOfferTemplateSeed[] = [
  {
    name: 'Weekend Grill Feast',
    description: 'Warm dark header with Star Kebab logo, featured grill photo, and promo code box.',
    subject: '🔥 Weekend Grill Feast at Star Kebab House — Save with Code!',
    previewText: '100% Halal grilled kebabs, HSPs & stone-baked pides in Gungahlin.',
    isDefault: true,
    design: {
      badgeText: 'WEEKEND SPECIAL',
      headline: 'Fresh Off the Grill',
      subheadline: 'Treat yourself & the family to authentic Halal kebabs, HSPs, and stone-baked pides.',
      body: 'Order direct from Star Kebab House Gungahlin for fast pickup on Hibberson Street or local delivery across 2911–2914.\n\nNo third-party app markups — just piping-hot grilled flavour, house-made garlic toum, and crispy chips straight to your table.',
      couponCode: 'STAR10',
      couponNote: 'Apply at checkout on direct online orders over $35',
      ctaLabel: 'Order Direct Now',
      ctaHref: '/menu',
      heroImageUrl: '/images/hero-grill.jpg',
      theme: 'charcoal',
      showLogo: true,
      footerNote: 'Valid for a limited time on direct orders at starkebabhouse.com.au. 100% Halal Certified.',
    },
  },
  {
    name: 'HSP & Late-Night Cravings',
    description: 'High-contrast ember theme highlighting Halal Snack Packs & Friday/Saturday late hours.',
    subject: '🧀 Late-Night HSP Cravings? Open Until 2am Fri & Sat!',
    previewText: 'Crispy chips, melted cheese, freshly carved doner & holy trinity sauces.',
    isDefault: false,
    design: {
      badgeText: 'LATE NIGHT GRILL',
      headline: 'Gungahlin’s Favourite Halal Snack Pack',
      subheadline: 'Open until 2:00am every Friday & Saturday night — skip the queue and order ahead.',
      body: 'Loaded with freshly carved lamb or marinated chicken, golden seasoned chips, melted mozzarella, and our signature garlic, chilli & BBQ sauces.\n\nOrder online now and track your pack live from the spit to your door.',
      couponCode: '',
      couponNote: '',
      ctaLabel: 'Build Your HSP',
      ctaHref: '/menu',
      heroImageUrl: '/images/hsp-box.jpg',
      theme: 'ember',
      showLogo: true,
      footerNote: 'Shop 9, 33 Hibberson Street, Gungahlin ACT 2912 · (02) 5136 1143',
    },
  },
  {
    name: 'Group Banquet & Catering Offer',
    description: 'Cream invitation layout tailored for family dinners, office lunches, and catering.',
    subject: '🍽️ Planning a Group Feast or Office Lunch in Gungahlin?',
    previewText: 'Turkish Group Banquets starting from $25 per person — freshly grilled to order.',
    isDefault: false,
    design: {
      badgeText: 'CATERING & BANQUETS',
      headline: 'Share a Traditional Turkish Banquet',
      subheadline: 'Handmade dips, warm Turkish bread, mixed grilled skewers & pistachio baklava.',
      body: 'Hosting family, friends, or a team lunch in North Canberra? Our Turkish Group Banquets scale effortlessly from 2 to 20+ guests.\n\nReply to this email or order online with your preferred pickup or delivery time up to 7 days in advance.',
      couponCode: '',
      couponNote: '',
      ctaLabel: 'Explore Deals & Banquets',
      ctaHref: '/deals',
      heroImageUrl: '/images/grill-plate.jpg',
      theme: 'cream',
      showLogo: true,
      footerNote: 'Questions about large catering orders? Simply reply to reach our team.',
    },
  },
];

export const DEFAULT_REPLY_TEMPLATES: DefaultReplyTemplateSeed[] = [
  {
    name: 'General Friendly Reply',
    description: 'Warm Star Kebab House branded response for everyday customer questions.',
    subject: 'Re: Your inquiry with Star Kebab House Gungahlin',
    previewText: 'Thank you for reaching out to Star Kebab House.',
    isDefault: true,
    design: {
      greeting: 'Hi {{customerName}},',
      body: 'Thank you for contacting Star Kebab House Gungahlin!\n\nWe have reviewed your message and wanted to follow up right away:\n\n[Write your personalised response here]',
      calloutTitle: 'Need immediate assistance?',
      calloutText: 'Call our Gungahlin shop directly on (02) 5136 1143 or visit us at Shop 9, 33 Hibberson Street, Gungahlin ACT 2912.',
      signOff: 'Warm regards,\nStar Kebab House Team',
      showLogo: true,
    },
  },
  {
    name: 'Order Status & Pickup/Delivery Update',
    description: 'Quick update regarding an online order, pickup readiness, or delivery timing.',
    subject: 'Update on your Star Kebab House order',
    previewText: 'Here is the latest update on your order.',
    isDefault: false,
    design: {
      greeting: 'Hi {{customerName}},',
      body: 'Thanks for ordering with Star Kebab House!\n\nRegarding your order, our kitchen team has confirmed the following update:\n\n[Insert order number & timing details here]',
      calloutTitle: 'Track Your Order Live',
      calloutText: 'You can always watch real-time kitchen & delivery progress anytime at starkebabhouse.com.au/track.',
      signOff: 'See you soon,\nStar Kebab House Team',
      showLogo: true,
    },
  },
  {
    name: 'Catering & Group Banquet Enquiry',
    description: 'Detailed info on group banquets, advance scheduling, and custom platters.',
    subject: 'Star Kebab House Catering & Group Banquets Info',
    previewText: '100% Halal Turkish banquets & catering for Gungahlin and North Canberra.',
    isDefault: false,
    design: {
      greeting: 'Hi {{customerName}},',
      body: 'Thank you for considering Star Kebab House for your upcoming event!\n\nWe offer 100% Halal Group Banquets starting from $25 per person (minimum 2 guests), complete with warm Turkish bread, homemade dips, mixed skewers, rice, salad, and baklava.\n\nLet us know your event date, guest count, and preferred pickup or delivery time, and we will prepare everything fresh off the grill.',
      calloutTitle: 'Schedule Up to 7 Days Ahead',
      calloutText: 'You can schedule group orders directly at starkebabhouse.com.au/menu or call us on (02) 5136 1143 for large custom trays.',
      signOff: 'Best regards,\nStar Kebab House Catering Team',
      showLogo: true,
    },
  },
  {
    name: 'Halal & Allergen Assurance',
    description: 'Reassures guests about 100% Halal certification and dietary/allergen options.',
    subject: 'Halal & Dietary Information — Star Kebab House',
    previewText: '100% Halal certified meats with vegetarian, vegan & gluten-conscious options.',
    isDefault: false,
    design: {
      greeting: 'Hi {{customerName}},',
      body: 'Thank you for checking with us!\n\nEvery meat item at Star Kebab House Gungahlin is 100% Halal certified, and our kitchen operates with zero pork and zero alcohol on premises.\n\nRegarding your specific dietary question:\n[Add allergen / ingredient notes here]',
      calloutTitle: 'Important Kitchen Note',
      calloutText: 'While we take utmost care with dietary requests, our kitchen handles gluten (flatbread/pide), dairy, and sesame. Please let us know any severe allergies when ordering.',
      signOff: 'Kind regards,\nStar Kebab House Team',
      showLogo: true,
    },
  },
  {
    name: 'Issue Resolution & Make-Good',
    description: 'Empathetic apology and resolution for an order mix-up or feedback.',
    subject: 'Following up on your recent Star Kebab House visit',
    previewText: 'We appreciate your feedback and want to make this right.',
    isDefault: false,
    design: {
      greeting: 'Hi {{customerName}},',
      body: 'Thank you for bringing this to our attention, and please accept our sincere apologies for the inconvenience on your recent order.\n\nCustomer satisfaction means everything to our family-run Gungahlin kitchen. To make this right:\n[Specify replacement, refund, or voucher details here]',
      calloutTitle: 'We Value Your Feedback',
      calloutText: 'Simply reply to this email anytime if there is anything else we can help you with.',
      signOff: 'Sincerely,\nStar Kebab House Management',
      showLogo: true,
    },
  },
];

export function escapeHtml(input: string): string {
  return String(input ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatBodyParagraphsHtml(text: string, textColor = '#3A312C'): string {
  const normalized = (text || '').replace(/\r\n/g, '\n').trim();
  if (!normalized) return '';
  return normalized
    .split(/\n{2,}/)
    .map((para) => {
      const lines = para
        .split('\n')
        .map((line) => escapeHtml(line))
        .join('<br />');
      return `<p style="margin:0 0 14px 0;font-size:15px;line-height:1.65;color:${textColor};">${lines}</p>`;
    })
    .join('');
}

export function resolvePublicSiteUrl(candidate?: string): string {
  const raw = (candidate || '').trim().replace(/\/$/, '');
  if (!raw) return DEFAULT_PUBLIC_SITE_URL;
  try {
    const parsed = new URL(raw);
    const host = parsed.hostname.toLowerCase();
    if (host === 'starkebabhouse.com.au') {
      return DEFAULT_PUBLIC_SITE_URL;
    }
    return DEFAULT_PUBLIC_SITE_URL;
  } catch {
    return DEFAULT_PUBLIC_SITE_URL;
  }
}

export function resolveAssetUrl(pathOrUrl: string, siteUrl?: string): string {
  const trimmed = (pathOrUrl || '').trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  const base = (siteUrl || DEFAULT_PUBLIC_SITE_URL).replace(/\/$/, '');
  const cleanPath = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return `${base}${cleanPath}`;
}

export function applyTemplateTokens(
  text: string,
  tokens: { customerName?: string; storeName?: string }
): string {
  const name = (tokens.customerName || '').trim() || 'Valued Guest';
  const storeName = (tokens.storeName || '').trim() || 'Star Kebab House';
  return (text || '')
    .replace(/\{\{\s*customerName\s*\}\}/gi, name)
    .replace(/\{\{\s*storeName\s*\}\}/gi, storeName);
}

const OFFER_THEMES = {
  charcoal: {
    headerBg: '#1D1815',
    headerText: '#FAF6EE',
    accent: '#C8401E',
    badgeBg: '#F4A62A',
    badgeText: '#1D1815',
    cardBg: '#FFFFFF',
    bodyText: '#2E2622',
    mutedText: '#6B5E55',
  },
  ember: {
    headerBg: '#9B2C12',
    headerText: '#FAF6EE',
    accent: '#C8401E',
    badgeBg: '#1D1815',
    badgeText: '#F4A62A',
    cardBg: '#FFFFFF',
    bodyText: '#2E2622',
    mutedText: '#6B5E55',
  },
  cream: {
    headerBg: '#F4EDE0',
    headerText: '#1D1815',
    accent: '#C8401E',
    badgeBg: '#C8401E',
    badgeText: '#FAF6EE',
    cardBg: '#FFFFFF',
    bodyText: '#2E2622',
    mutedText: '#6B5E55',
  },
} as const;

export function renderOfferEmail(args: {
  design: OfferDesignConfig;
  store: StoreEmailContext;
  siteUrl?: string;
  unsubscribeUrl?: string;
  recipientName?: string;
}): { html: string; text: string } {
  const { design, store } = args;
  const theme = OFFER_THEMES[design.theme] ?? OFFER_THEMES.charcoal;
  const publicBase = resolvePublicSiteUrl(args.siteUrl);
  const logoUrl = resolveAssetUrl('/images/logo-transparent.png', args.siteUrl || publicBase);
  const heroUrl = design.heroImageUrl
    ? resolveAssetUrl(design.heroImageUrl, args.siteUrl || publicBase)
    : '';
  const ctaUrl = resolveAssetUrl(design.ctaHref || '/menu', publicBase);
  const unsubUrl = args.unsubscribeUrl || `${publicBase}/contact`;

  const greetingLine = args.recipientName?.trim()
    ? `Hi ${args.recipientName.trim()},`
    : '';
  const bodyWithGreeting = greetingLine ? `${greetingLine}\n\n${design.body}` : design.body;

  const logoBlock = design.showLogo
    ? `<div style="margin-bottom:14px;">
        <img src="${escapeHtml(logoUrl)}" alt="${escapeHtml(store.name)}" width="118" style="display:inline-block;height:auto;max-width:128px;border:0;" />
      </div>`
    : '';

  const badgeBlock = design.badgeText.trim()
    ? `<div style="display:inline-block;background:${theme.badgeBg};color:${theme.badgeText};font-size:11px;font-weight:800;letter-spacing:1.6px;text-transform:uppercase;padding:6px 12px;border-radius:999px;margin-bottom:14px;">
        ${escapeHtml(design.badgeText.trim())}
      </div>`
    : '';

  const heroBlock = heroUrl
    ? `<tr>
        <td style="padding:0;background:#1D1815;">
          <img src="${escapeHtml(heroUrl)}" alt="${escapeHtml(design.headline)}" width="600" style="display:block;width:100%;max-height:260px;object-fit:cover;border:0;" />
        </td>
      </tr>`
    : '';

  const couponBlock = design.couponCode.trim()
    ? `<div style="margin:22px 0;padding:18px 20px;background:#FAF6EE;border:2px dashed #C8401E;border-radius:14px;text-align:center;">
        <div style="font-size:11px;font-weight:700;letter-spacing:1.4px;text-transform:uppercase;color:#6B5E55;margin-bottom:6px;">Use Promo Code at Checkout</div>
        <div style="font-family:Consolas,Monaco,monospace;font-size:24px;font-weight:800;letter-spacing:2px;color:#C8401E;">${escapeHtml(design.couponCode.trim().toUpperCase())}</div>
        ${
          design.couponNote.trim()
            ? `<div style="margin-top:6px;font-size:12px;color:#6B5E55;">${escapeHtml(design.couponNote.trim())}</div>`
            : ''
        }
      </div>`
    : '';

  const ctaBlock = design.ctaLabel.trim()
    ? `<div style="margin:26px 0 8px 0;text-align:center;">
        <a href="${escapeHtml(ctaUrl)}" style="display:inline-block;background:${theme.accent};color:#FAF6EE;text-decoration:none;font-size:15px;font-weight:700;padding:14px 28px;border-radius:999px;">
          ${escapeHtml(design.ctaLabel.trim())} &rarr;
        </a>
      </div>`
    : '';

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${escapeHtml(design.headline)}</title>
</head>
<body style="margin:0;padding:0;background-color:#F3ECE0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:${theme.bodyText};">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F3ECE0;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width:600px;width:100%;background:${theme.cardBg};border-radius:20px;overflow:hidden;border:1px solid #E5DAC7;box-shadow:0 8px 30px rgba(29,24,21,0.08);">
          <tr>
            <td style="background:${theme.headerBg};color:${theme.headerText};padding:28px 32px;text-align:center;">
              ${logoBlock}
              ${badgeBlock}
              <h1 style="margin:0;font-size:28px;line-height:1.2;font-weight:800;color:${theme.headerText};">
                ${escapeHtml(design.headline)}
              </h1>
              ${
                design.subheadline.trim()
                  ? `<p style="margin:10px 0 0 0;font-size:15px;line-height:1.5;opacity:0.88;color:${theme.headerText};">${escapeHtml(design.subheadline.trim())}</p>`
                  : ''
              }
            </td>
          </tr>
          ${heroBlock}
          <tr>
            <td style="padding:30px 32px 24px 32px;">
              ${formatBodyParagraphsHtml(bodyWithGreeting, theme.bodyText)}
              ${couponBlock}
              ${ctaBlock}
              ${
                design.footerNote.trim()
                  ? `<p style="margin:22px 0 0 0;font-size:12px;line-height:1.5;color:${theme.mutedText};text-align:center;">${escapeHtml(design.footerNote.trim())}</p>`
                  : ''
              }
            </td>
          </tr>
          <tr>
            <td style="background:#FAF6EE;border-top:1px solid #E5DAC7;padding:20px 32px;text-align:center;font-size:12px;line-height:1.6;color:#6B5E55;">
              <strong style="color:#1D1815;">${escapeHtml(store.name)}</strong><br />
              ${escapeHtml(store.address)} &middot; ${escapeHtml(store.phone)}<br />
              100% Halal Certified &middot; <a href="${escapeHtml(publicBase)}" style="color:#C8401E;text-decoration:none;">${escapeHtml(publicBase.replace(/^https?:\/\//, ''))}</a><br />
              <span style="display:inline-block;margin-top:8px;">
                Don&apos;t want promotional emails? <a href="${escapeHtml(unsubUrl)}" style="color:#6B5E55;text-decoration:underline;">Unsubscribe here</a>
              </span>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const textParts = [
    `${store.name} — ${design.badgeText}`,
    design.headline,
    design.subheadline,
    '',
    bodyWithGreeting,
    design.couponCode ? `\nPromo Code: ${design.couponCode.toUpperCase()} (${design.couponNote})` : '',
    design.ctaLabel ? `\n${design.ctaLabel}: ${ctaUrl}` : '',
    '',
    `${store.name} | ${store.address} | ${store.phone}`,
    `Unsubscribe: ${unsubUrl}`,
  ].filter((part) => part !== undefined);

  return { html, text: textParts.join('\n') };
}

export function renderInquiryReplyEmail(args: {
  subject: string;
  bodyText: string;
  customerName?: string;
  store: StoreEmailContext;
  siteUrl?: string;
  calloutTitle?: string;
  calloutText?: string;
  signOff?: string;
  showLogo?: boolean;
}): { html: string; text: string } {
  const publicBase = resolvePublicSiteUrl(args.siteUrl);
  const logoUrl = resolveAssetUrl('/images/logo-transparent.png', args.siteUrl || publicBase);
  const showLogo = args.showLogo ?? true;
  const resolvedBody = applyTemplateTokens(args.bodyText, {
    customerName: args.customerName,
    storeName: args.store.name,
  });
  const signOff = (args.signOff || `Warm regards,\n${args.store.name} Team`).trim();

  const calloutHtml =
    args.calloutTitle?.trim() || args.calloutText?.trim()
      ? `<div style="margin:20px 0;padding:16px 18px;background:#FAF6EE;border-left:4px solid #C8401E;border-radius:10px;">
          ${
            args.calloutTitle?.trim()
              ? `<div style="font-size:13px;font-weight:700;color:#1D1815;margin-bottom:4px;">${escapeHtml(args.calloutTitle.trim())}</div>`
              : ''
          }
          ${
            args.calloutText?.trim()
              ? `<div style="font-size:13px;line-height:1.55;color:#5D514A;">${escapeHtml(args.calloutText.trim())}</div>`
              : ''
          }
        </div>`
      : '';

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${escapeHtml(args.subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#F3ECE0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#2E2622;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F3ECE0;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width:600px;width:100%;background:#FFFFFF;border-radius:18px;overflow:hidden;border:1px solid #E5DAC7;">
          <tr>
            <td style="background:#1D1815;padding:20px 28px;color:#FAF6EE;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="vertical-align:middle;">
                    ${
                      showLogo
                        ? `<img src="${escapeHtml(logoUrl)}" alt="${escapeHtml(args.store.name)}" width="86" style="display:inline-block;height:auto;vertical-align:middle;border:0;" />`
                        : `<strong style="font-size:18px;color:#FAF6EE;">${escapeHtml(args.store.name)}</strong>`
                    }
                  </td>
                  <td align="right" style="vertical-align:middle;font-size:11px;font-weight:700;letter-spacing:1.3px;text-transform:uppercase;color:#F4A62A;">
                    Customer Support
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:28px 30px 24px 30px;">
              ${formatBodyParagraphsHtml(resolvedBody)}
              ${calloutHtml}
              <div style="margin-top:20px;padding-top:16px;border-top:1px solid #EFE7DA;font-size:14px;line-height:1.6;color:#2E2622;">
                ${escapeHtml(signOff).replace(/\n/g, '<br />')}
              </div>
            </td>
          </tr>
          <tr>
            <td style="background:#FAF6EE;border-top:1px solid #E5DAC7;padding:16px 28px;font-size:12px;color:#6B5E55;text-align:center;">
              <strong style="color:#1D1815;">${escapeHtml(args.store.name)}</strong> &middot; ${escapeHtml(args.store.address)} &middot; ${escapeHtml(args.store.phone)}<br />
              Just reply to this email anytime to continue this conversation.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const textParts = [
    resolvedBody,
    args.calloutTitle || args.calloutText
      ? `\n${args.calloutTitle ? `${args.calloutTitle}: ` : ''}${args.calloutText ?? ''}`
      : '',
    `\n${signOff}`,
    `---\n${args.store.name} | ${args.store.address} | ${args.store.phone}`,
  ].filter(Boolean);

  return { html, text: textParts.join('\n') };
}

export interface OrderEmailItem {
  productName: string;
  variantName: string;
  quantity: number;
  lineTotalCents: number;
  modifiersJson?: unknown;
  notes?: string;
}

export interface OrderEmailInput {
  publicId: string;
  number: string;
  channel: string;
  fulfilment: string;
  tableNumber?: string | null;
  timing: string;
  scheduledFor?: Date | string | null;
  promisedAt?: Date | string | null;
  status: string;
  paymentStatus: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  deliveryAddress?: string | null;
  deliverySuburb?: string | null;
  deliveryPostcode?: string | null;
  notes?: string;
  subtotalCents: number;
  discountCents: number;
  couponCode?: string | null;
  deliveryFeeCents: number;
  surchargeCents: number;
  gstCents: number;
  totalCents: number;
  trackingToken: string;
  items: OrderEmailItem[];
}

const CUSTOMER_EVENT_COPY: Record<
  string,
  { badge: string; heading: string; intro: string }
> = {
  RECEIVED: {
    badge: 'ORDER CONFIRMED',
    heading: 'We’ve Got Your Order on the Grill!',
    intro: 'Thanks for ordering with Star Kebab House. Our kitchen is preparing your food fresh.',
  },
  SCHEDULED: {
    badge: 'ORDER SCHEDULED',
    heading: 'Your Pre-Order Is Locked In',
    intro: 'Thanks for scheduling ahead with Star Kebab House. We will fire your order right on time.',
  },
  READY: {
    badge: 'READY FOR PICKUP',
    heading: 'Your Order Is Hot & Ready!',
    intro: 'Your order is freshly packed and waiting at the counter.',
  },
  OUT_FOR_DELIVERY: {
    badge: 'OUT FOR DELIVERY',
    heading: 'Your Order Is On Its Way!',
    intro: 'Our driver has left the shop and is heading to your delivery address.',
  },
  CANCELLED: {
    badge: 'ORDER CANCELLED',
    heading: 'Order Cancelled',
    intro: 'Your order has been cancelled. If you have any questions, simply reply to this email.',
  },
  REFUNDED: {
    badge: 'ORDER REFUNDED',
    heading: 'Refund Processed',
    intro: 'A refund has been processed for your order. Please allow standard bank processing times.',
  },
};

function formatModifiersLine(modifiersJson: unknown): string {
  if (!Array.isArray(modifiersJson)) return '';
  const labels = modifiersJson
    .map((m) => {
      if (!m || typeof m !== 'object') return '';
      const rec = m as { optionName?: string };
      return rec.optionName ? String(rec.optionName) : '';
    })
    .filter(Boolean);
  return labels.join(', ');
}

export function renderOrderEmail(args: {
  event: string;
  order: OrderEmailInput;
  store: StoreEmailContext;
  siteUrl?: string;
  recipientRole: 'customer' | 'admin';
}): { subject: string; html: string; text: string } {
  const { event, order, store, recipientRole } = args;
  const publicBase = resolvePublicSiteUrl(args.siteUrl);
  const logoUrl = resolveAssetUrl('/images/logo-transparent.png', args.siteUrl || publicBase);
  const tz = store.timezone || 'Australia/Sydney';

  const trackUrl = `${publicBase}/order/${encodeURIComponent(order.publicId)}?t=${encodeURIComponent(order.trackingToken)}`;
  const adminOrdersUrl = `${resolveAdminPortalOrigin()}/orders`;

  const copy =
    recipientRole === 'admin'
      ? {
          badge: `NEW ${order.channel} ORDER`,
          heading: `New Order ${order.number} (${order.fulfilment.replaceAll('_', ' ')})`,
          intro: `${order.customerName || 'Guest'} placed a ${order.fulfilment.toLowerCase()} order for ${formatAUD(order.totalCents)}.`,
        }
      : CUSTOMER_EVENT_COPY[event] ?? {
          badge: `ORDER ${event}`,
          heading: `Order ${order.number} Update`,
          intro: 'Here are the latest details for your Star Kebab House order.',
        };

  const subject =
    recipientRole === 'admin'
      ? `[New Order ${order.number}] ${formatAUD(order.totalCents)} · ${order.fulfilment} · ${order.customerName}`
      : `${store.name} — Order ${order.number}: ${copy.badge}`;

  const itemRowsHtml = order.items
    .map((item) => {
      const mods = formatModifiersLine(item.modifiersJson);
      const note = item.notes?.trim() ? `Note: ${item.notes.trim()}` : '';
      return `<tr>
        <td style="padding:10px 0;border-bottom:1px solid #EFE7DA;vertical-align:top;">
          <div style="font-size:14px;font-weight:700;color:#1D1815;">
            ${item.quantity}&times; ${escapeHtml(item.productName)} <span style="font-weight:500;color:#6B5E55;">(${escapeHtml(item.variantName)})</span>
          </div>
          ${mods ? `<div style="margin-top:2px;font-size:12px;color:#6B5E55;">${escapeHtml(mods)}</div>` : ''}
          ${note ? `<div style="margin-top:2px;font-size:12px;color:#C8401E;font-style:italic;">${escapeHtml(note)}</div>` : ''}
        </td>
        <td align="right" style="padding:10px 0 10px 12px;border-bottom:1px solid #EFE7DA;vertical-align:top;font-family:Consolas,Monaco,monospace;font-size:13px;font-weight:700;color:#1D1815;white-space:nowrap;">
          ${formatAUD(item.lineTotalCents)}
        </td>
      </tr>`;
    })
    .join('');

  const deliveryBlock =
    order.fulfilment === 'DELIVERY'
      ? `<div><strong>Delivery To:</strong> ${escapeHtml(
          [order.deliveryAddress, order.deliverySuburb, order.deliveryPostcode].filter(Boolean).join(', ')
        )}</div>`
      : order.fulfilment === 'DINE_IN'
        ? `<div><strong>Table:</strong> ${escapeHtml(order.tableNumber || 'Counter')}</div>`
        : `<div><strong>Pickup Location:</strong> ${escapeHtml(store.address)}</div>`;

  const timingLine =
    order.timing === 'SCHEDULED' && order.scheduledFor
      ? `Scheduled for ${formatStoreDateTime(order.scheduledFor, tz)}`
      : order.promisedAt
        ? `ASAP (est. ${formatStoreDateTime(order.promisedAt, tz)})`
        : 'ASAP';

  const ctaUrl = recipientRole === 'admin' ? adminOrdersUrl : trackUrl;
  const ctaText = recipientRole === 'admin' ? 'Open Admin Orders Board' : 'Track Your Order Live';

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#F3ECE0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#2E2622;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F3ECE0;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width:600px;width:100%;background:#FFFFFF;border-radius:18px;overflow:hidden;border:1px solid #E5DAC7;">
          <tr>
            <td style="background:#1D1815;padding:24px 28px;color:#FAF6EE;text-align:center;">
              <img src="${escapeHtml(logoUrl)}" alt="${escapeHtml(store.name)}" width="102" style="display:inline-block;height:auto;margin-bottom:10px;border:0;" /><br />
              <span style="display:inline-block;background:#F4A62A;color:#1D1815;font-size:11px;font-weight:800;letter-spacing:1.4px;text-transform:uppercase;padding:5px 12px;border-radius:999px;">
                ${escapeHtml(copy.badge)} &middot; ${escapeHtml(order.number)}
              </span>
              <h1 style="margin:12px 0 6px 0;font-size:24px;line-height:1.25;color:#FAF6EE;">
                ${escapeHtml(copy.heading)}
              </h1>
              <p style="margin:0;font-size:14px;color:#E7DFD1;">
                ${escapeHtml(copy.intro)}
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:24px 28px;">
              <div style="background:#FAF6EE;border:1px solid #E5DAC7;border-radius:12px;padding:14px 16px;font-size:13px;line-height:1.6;margin-bottom:20px;">
                <div><strong>Order Number:</strong> <span style="font-family:Consolas,Monaco,monospace;">${escapeHtml(order.number)}</span></div>
                <div><strong>Customer:</strong> ${escapeHtml(order.customerName)} ${order.customerPhone ? `&middot; ${escapeHtml(order.customerPhone)}` : ''} ${order.customerEmail ? `&middot; ${escapeHtml(order.customerEmail)}` : ''}</div>
                <div><strong>Fulfilment:</strong> ${escapeHtml(order.fulfilment.replaceAll('_', ' '))} &middot; <strong>Timing:</strong> ${escapeHtml(timingLine)}</div>
                ${deliveryBlock}
                <div><strong>Payment Status:</strong> ${escapeHtml(order.paymentStatus.replaceAll('_', ' '))}</div>
                ${order.notes?.trim() ? `<div><strong>Order Notes:</strong> ${escapeHtml(order.notes.trim())}</div>` : ''}
              </div>

              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                ${itemRowsHtml}
              </table>

              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-top:14px;font-size:13px;color:#5D514A;">
                <tr>
                  <td style="padding:3px 0;">Subtotal</td>
                  <td align="right" style="font-family:Consolas,Monaco,monospace;">${formatAUD(order.subtotalCents)}</td>
                </tr>
                ${
                  order.discountCents > 0
                    ? `<tr><td style="padding:3px 0;color:#2F7D4A;">Discount ${order.couponCode ? `(${escapeHtml(order.couponCode)})` : ''}</td><td align="right" style="font-family:Consolas,Monaco,monospace;color:#2F7D4A;">-${formatAUD(order.discountCents)}</td></tr>`
                    : ''
                }
                ${
                  order.deliveryFeeCents > 0
                    ? `<tr><td style="padding:3px 0;">Delivery Fee</td><td align="right" style="font-family:Consolas,Monaco,monospace;">${formatAUD(order.deliveryFeeCents)}</td></tr>`
                    : ''
                }
                ${
                  order.surchargeCents > 0
                    ? `<tr><td style="padding:3px 0;">Card Surcharge</td><td align="right" style="font-family:Consolas,Monaco,monospace;">${formatAUD(order.surchargeCents)}</td></tr>`
                    : ''
                }
                <tr>
                  <td style="padding:3px 0;">Included GST</td>
                  <td align="right" style="font-family:Consolas,Monaco,monospace;">${formatAUD(order.gstCents)}</td>
                </tr>
                <tr>
                  <td style="padding:10px 0 0 0;border-top:2px solid #1D1815;font-size:16px;font-weight:800;color:#1D1815;">Total</td>
                  <td align="right" style="padding:10px 0 0 0;border-top:2px solid #1D1815;font-family:Consolas,Monaco,monospace;font-size:16px;font-weight:800;color:#C8401E;">${formatAUD(order.totalCents)}</td>
                </tr>
              </table>

              <div style="margin:24px 0 6px 0;text-align:center;">
                <a href="${escapeHtml(ctaUrl)}" style="display:inline-block;background:#C8401E;color:#FAF6EE;text-decoration:none;font-size:14px;font-weight:700;padding:12px 24px;border-radius:999px;">
                  ${escapeHtml(ctaText)} &rarr;
                </a>
              </div>
            </td>
          </tr>
          <tr>
            <td style="background:#FAF6EE;border-top:1px solid #E5DAC7;padding:16px 28px;text-align:center;font-size:12px;color:#6B5E55;">
              <strong style="color:#1D1815;">${escapeHtml(store.name)}</strong>${store.abn ? ` &middot; ABN ${escapeHtml(store.abn)}` : ''}<br />
              ${escapeHtml(store.address)} &middot; ${escapeHtml(store.phone)}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const textItems = order.items
    .map((i) => `- ${i.quantity}x ${i.productName} (${i.variantName}) = ${formatAUD(i.lineTotalCents)}`)
    .join('\n');

  const text = [
    subject,
    '',
    `Order: ${order.number} (${order.fulfilment} · ${timingLine})`,
    `Customer: ${order.customerName} | ${order.customerPhone} | ${order.customerEmail}`,
    `Payment: ${order.paymentStatus}`,
    '',
    textItems,
    '',
    `Total: ${formatAUD(order.totalCents)} (incl. GST ${formatAUD(order.gstCents)})`,
    `${ctaText}: ${ctaUrl}`,
  ].join('\n');

  return { subject, html, text };
}

export function renderSupportForwardEmail(args: {
  fromEmail: string;
  fromName: string;
  subject: string;
  textBody: string;
  channel: string;
  adminMailUrl: string;
  storeName: string;
}): { subject: string; html: string; text: string } {
  const displaySender = args.fromName ? `${args.fromName} <${args.fromEmail}>` : args.fromEmail;
  const subject = `[Support Inquiry] ${args.subject || 'New customer message'} — ${args.fromEmail}`;

  const html = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8" /></head>
<body style="margin:0;padding:20px;background:#F3ECE0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#1D1815;">
  <div style="max-width:580px;margin:0 auto;background:#FFFFFF;border:1px solid #E5DAC7;border-radius:14px;padding:24px;">
    <div style="font-size:11px;font-weight:800;letter-spacing:1.4px;text-transform:uppercase;color:#C8401E;margin-bottom:8px;">
      ${escapeHtml(args.storeName)} &middot; ${escapeHtml(args.channel === 'CONTACT_FORM' ? 'Website Contact Form' : 'Support Inbox')}
    </div>
    <h2 style="margin:0 0 12px 0;font-size:18px;">${escapeHtml(args.subject || 'New customer inquiry')}</h2>
    <p style="margin:0 0 14px 0;font-size:13px;color:#5D514A;">
      <strong>From:</strong> ${escapeHtml(displaySender)}
    </p>
    <div style="background:#FAF6EE;border-radius:10px;padding:14px 16px;border:1px solid #EFE7DA;">
      ${formatBodyParagraphsHtml(args.textBody)}
    </div>
    <p style="margin:18px 0 0 0;">
      <a href="${escapeHtml(args.adminMailUrl)}" style="display:inline-block;background:#C8401E;color:#FAF6EE;text-decoration:none;font-size:13px;font-weight:700;padding:10px 18px;border-radius:999px;">
        Reply in Admin Portal &rarr;
      </a>
    </p>
  </div>
</body>
</html>`;

  const text = `${args.storeName} Support Inquiry\nFrom: ${displaySender}\nSubject: ${args.subject}\n\n${args.textBody}\n\nReply in Admin Portal: ${args.adminMailUrl}`;
  return { subject, html, text };
}

export interface SecurityLockoutEmailArgs {
  storeName: string;
  ip: string;
  deviceLabel: string;
  deviceKeyShort: string;
  userAgent: string;
  durationLabel: string;
  lockoutLevel: number;
  lockedUntilFormatted: string;
  occurredAtFormatted: string;
  wrongPasswordCount: number;
  wrongPinCount: number;
  failureBreakdown: string;
  portal: string;
  attemptedEmails: string[];
  securityAuditUrl: string;
}

export function renderSecurityLockoutEmail(
  args: SecurityLockoutEmailArgs
): { subject: string; html: string; text: string } {
  const portalLabel = args.portal === 'admin' ? 'Admin Portal' : 'Staff Portal';
  const subject = `[SECURITY ALERT] Device Locked (IP ${args.ip || 'unknown'}) — ${args.durationLabel} Lockout`;
  const emailsLine =
    args.attemptedEmails.length > 0
      ? args.attemptedEmails.join(', ')
      : 'None provided (PIN pad attempts)';

  const html = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8" /></head>
<body style="margin:0;padding:20px;background:#F3ECE0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#1D1815;">
  <div style="max-width:620px;margin:0 auto;background:#FFFFFF;border:2px solid #B42318;border-radius:16px;overflow:hidden;">
    <div style="background:#1D1815;padding:20px 24px;border-bottom:3px solid #C8401E;">
      <div style="font-size:11px;font-weight:800;letter-spacing:1.6px;text-transform:uppercase;color:#F4A62A;">
        ${escapeHtml(args.storeName)} &middot; Security Alert
      </div>
      <h1 style="margin:6px 0 0 0;font-size:20px;color:#FAF6EE;line-height:1.3;">
        Device Automatically Locked After Repeated Failed Logins
      </h1>
    </div>

    <div style="padding:24px;">
      <div style="background:#FEF2F2;border:1px solid #FECACA;border-radius:12px;padding:14px 16px;margin-bottom:18px;">
        <div style="font-size:13px;font-weight:700;color:#991B1B;">
          Strike #${args.lockoutLevel} &mdash; Locked for ${escapeHtml(args.durationLabel)}
        </div>
        <div style="font-size:13px;color:#7F1D1D;margin-top:4px;">
          ${escapeHtml(args.failureBreakdown)}
        </div>
      </div>

      <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:18px;">
        <tr>
          <td style="padding:8px 10px;border-bottom:1px solid #EFE7DA;color:#5D514A;width:40%;font-weight:600;">Device IP Address</td>
          <td style="padding:8px 10px;border-bottom:1px solid #EFE7DA;font-family:monospace;font-weight:700;color:#1D1815;">${escapeHtml(args.ip || 'Unknown')}</td>
        </tr>
        <tr>
          <td style="padding:8px 10px;border-bottom:1px solid #EFE7DA;color:#5D514A;font-weight:600;">Device / Browser</td>
          <td style="padding:8px 10px;border-bottom:1px solid #EFE7DA;color:#1D1815;">${escapeHtml(args.deviceLabel)} (${escapeHtml(args.deviceKeyShort)})</td>
        </tr>
        <tr>
          <td style="padding:8px 10px;border-bottom:1px solid #EFE7DA;color:#5D514A;font-weight:600;">Target Portal</td>
          <td style="padding:8px 10px;border-bottom:1px solid #EFE7DA;color:#1D1815;">${escapeHtml(portalLabel)}</td>
        </tr>
        <tr>
          <td style="padding:8px 10px;border-bottom:1px solid #EFE7DA;color:#5D514A;font-weight:600;">Wrong Entries Breakdown</td>
          <td style="padding:8px 10px;border-bottom:1px solid #EFE7DA;color:#1D1815;">${args.wrongPasswordCount} wrong password/credentials, ${args.wrongPinCount} wrong PIN</td>
        </tr>
        <tr>
          <td style="padding:8px 10px;border-bottom:1px solid #EFE7DA;color:#5D514A;font-weight:600;">Attempted Account(s)</td>
          <td style="padding:8px 10px;border-bottom:1px solid #EFE7DA;font-family:monospace;color:#1D1815;">${escapeHtml(emailsLine)}</td>
        </tr>
        <tr>
          <td style="padding:8px 10px;border-bottom:1px solid #EFE7DA;color:#5D514A;font-weight:600;">Locked At</td>
          <td style="padding:8px 10px;border-bottom:1px solid #EFE7DA;color:#1D1815;">${escapeHtml(args.occurredAtFormatted)}</td>
        </tr>
        <tr>
          <td style="padding:8px 10px;border-bottom:1px solid #EFE7DA;color:#5D514A;font-weight:600;">Locked Until</td>
          <td style="padding:8px 10px;border-bottom:1px solid #EFE7DA;font-weight:700;color:#B42318;">${escapeHtml(args.lockedUntilFormatted)}</td>
        </tr>
      </table>

      <p style="margin:0 0 16px 0;font-size:12px;color:#5D514A;line-height:1.5;">
        Only this specific device/browser profile has been locked; valid staff accounts remain accessible from other authorized devices. If this was a legitimate staff member, you can unlock the device immediately from the Security Audit tab.
      </p>

      <p style="margin:0 0 18px 0;">
        <a href="${escapeHtml(args.securityAuditUrl)}" style="display:inline-block;background:#C8401E;color:#FAF6EE;text-decoration:none;font-size:13px;font-weight:700;padding:11px 20px;border-radius:999px;">
          Open Security Audit &amp; Manage Lockouts &rarr;
        </a>
      </p>

      <div style="font-size:11px;color:#8A7D74;border-top:1px solid #EFE7DA;padding-top:12px;word-break:break-all;">
        User-Agent: ${escapeHtml(args.userAgent || 'Unknown')}
      </div>
    </div>
  </div>
</body>
</html>`;

  const text = [
    `${args.storeName} — SECURITY ALERT: DEVICE LOCKED`,
    `================================================`,
    `Strike #${args.lockoutLevel} — Locked for ${args.durationLabel}`,
    `Reason: ${args.failureBreakdown}`,
    ``,
    `Device IP Address: ${args.ip || 'Unknown'}`,
    `Device / Browser: ${args.deviceLabel} (${args.deviceKeyShort})`,
    `Target Portal: ${portalLabel}`,
    `Wrong Entries: ${args.wrongPasswordCount} wrong password/credentials, ${args.wrongPinCount} wrong PIN`,
    `Attempted Account(s): ${emailsLine}`,
    `Locked At: ${args.occurredAtFormatted}`,
    `Locked Until: ${args.lockedUntilFormatted}`,
    `User-Agent: ${args.userAgent || 'Unknown'}`,
    ``,
    `Only this specific device has been locked. To review or unlock immediately:`,
    args.securityAuditUrl,
  ].join('\n');

  return { subject, html, text };
}
