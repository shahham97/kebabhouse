export interface FaqEntry {
  question: string;
  answer: string;
  category: 'Location & Hours' | 'Halal & Dietary' | 'Menu & HSP' | 'Ordering & Delivery' | 'Catering & Rewards';
}

export const STAR_KEBAB_FAQS: FaqEntry[] = [
  // Location & Hours
  {
    category: 'Location & Hours',
    question: 'Where is Star Kebab House located in Gungahlin?',
    answer:
      'Star Kebab House is located at Shop 9, 33 Hibberson Street, Gungahlin ACT 2912, right in the heart of Gungahlin Town Centre near Marketplace Gungahlin and the Gungahlin Place light rail terminus. Call us on (02) 5136 1143.',
  },
  {
    category: 'Location & Hours',
    question: 'What are Star Kebab House Gungahlin’s opening hours? Are you open late?',
    answer:
      'We are open 7 days a week from 10:00am to 9:00pm (Sunday to Thursday) and stay open late until 2:00am every Friday and Saturday night — making Star Kebab House one of Gungahlin’s best late-night spots for fresh kebabs, loaded HSPs, and Turkish pide.',
  },
  {
    category: 'Location & Hours',
    question: 'Is there parking or light rail access near Star Kebab House on Hibberson Street?',
    answer:
      'Yes. Convenient parking is available at Marketplace Gungahlin and surrounding Hibberson Street / Gozzard Street car parks just steps from Shop 9. We are also a 2-minute walk from the Gungahlin Place Light Rail stop.',
  },

  // Halal & Dietary
  {
    category: 'Halal & Dietary',
    question: 'Is Star Kebab House Gungahlin 100% Halal certified?',
    answer:
      'Yes. Every single meat item at Star Kebab House Gungahlin — including spit-roasted lamb, marinated chicken, beef skewers, lamb cutlets, Turkish salami, burgers, and Halal Snack Packs (HSP) — is 100% Australian Halal certified, with zero pork and zero alcohol on premises.',
  },
  {
    category: 'Halal & Dietary',
    question: 'Do you have vegetarian and vegan options on the menu?',
    answer:
      'Yes. Popular vegetarian and plant-based choices include Falafel Kebab Rolls, Zucchini Kebab Rolls, Spinach & Feta or Potato Gozleme, Vegetarian & Halloumi Pizzas, Spinach & Feta Turkish Pide, Dolma Vine Leaves, Zucchini Balls, and homemade Hummus, Eggplant, Beetroot, and Carrot dips.',
  },
  {
    category: 'Halal & Dietary',
    question: 'Can you accommodate gluten-conscious or allergen requests?',
    answer:
      'Yes. Grilled lamb, chicken, and mixed meat skewers, rice plates, garden salads, and selected homemade dips can be ordered without bread or wraps. Please note your allergy or dietary preference in the order notes or call (02) 5136 1143 before ordering so our kitchen can take extra care.',
  },

  // Menu & HSP
  {
    category: 'Menu & HSP',
    question: 'What is on the Star Kebab House Gungahlin menu?',
    answer:
      'Our 100% Halal Turkish & grill menu includes Kebab Rolls ($15–$16), Regular ($18) & Large ($22) Halal Snack Packs (HSP), 14 stone-baked Turkish Pides, 30+ Gourmet Pizzas, handmade Gozleme, Charcoal Skewers & Mains, Lunch Boxes, Turkish Burgers (including Camel Burger), Hot Entrees, Homemade Dips, Group Banquets, and Pistachio/Walnut Baklava.',
  },
  {
    category: 'Menu & HSP',
    question: 'What comes in a Halal Snack Pack (HSP) at Star Kebab House?',
    answer:
      'Our Regular ($18) and Large ($22) Halal Snack Packs layer crispy golden seasoned chips with melted cheese, generous freshly carved Halal chicken, lamb, or mixed doner meat, and your choice of up to 3 signature sauces — including our house-made garlic toum, smoky chilli, BBQ, sweet chilli, or hummus.',
  },
  {
    category: 'Menu & HSP',
    question: 'What makes your Turkish pide and gozleme different?',
    answer:
      'Our Turkish pide dough is cold-fermented for 24 hours and baked to order on a blazing stone deck oven for a blistered, crisp crust. Our gozleme is hand-rolled thin and filled fresh to order with spinach & feta, spiced lamb, chicken, potato, or Turkish salami.',
  },
  {
    category: 'Menu & HSP',
    question: 'Do you really serve a Halal Camel Burger in Canberra?',
    answer:
      'Yes! Alongside our Beef, Grilled Chicken, and Vege Turkish Burgers ($16), Star Kebab House serves a signature 100% Halal Camel Burger on freshly baked Turkish bread with crisp salad and house sauces — a local Gungahlin favourite.',
  },

  // Ordering & Delivery
  {
    category: 'Ordering & Delivery',
    question: 'Which Gungahlin and Canberra suburbs do you deliver to?',
    answer:
      'We deliver directly across Gungahlin and North Canberra postcodes 2911, 2912, 2913, and 2914 — including Gungahlin, Franklin, Harrison, Crace, Mitchell, Palmerston, Amaroo, Bonner, Forde, Ngunnawal, Nicholls, Casey, Moncrieff, Taylor, Throsby, and Jacka.',
  },
  {
    category: 'Ordering & Delivery',
    question: 'Why is ordering direct on starkebabhouse.com.au cheaper than Uber Eats or DoorDash?',
    answer:
      'Ordering directly at starkebabhouse.com.au avoids third-party delivery app commissions and 25–35% menu markups. You get our real in-store menu prices, access to direct-only combo deals and promo codes, Star Rewards points on every dollar spent, and live kitchen-to-door order tracking.',
  },
  {
    category: 'Ordering & Delivery',
    question: 'Can I schedule a pre-order in advance for pickup or delivery?',
    answer:
      'Yes. You can order ASAP or schedule pickup and local delivery up to 7 days in advance directly at checkout — ideal for Friday night family dinners, office lunches, and weekend group feasts.',
  },
  {
    category: 'Ordering & Delivery',
    question: 'What payment methods do you accept online and in-store?',
    answer:
      'We accept Visa, Mastercard, American Express, Apple Pay, Google Pay, PayPal, EFTPOS, and Cash (for eligible pickup/in-store orders). All displayed prices are in Australian Dollars (AUD) and include GST.',
  },
  {
    category: 'Ordering & Delivery',
    question: 'How do I track my Star Kebab House order live?',
    answer:
      'Every online order receives a live tracking link and order number. Visit starkebabhouse.com.au/track anytime to watch your order move from Received → On The Grill → Packing → Ready for Pickup or Out for Delivery in real time.',
  },

  // Catering & Rewards
  {
    category: 'Catering & Rewards',
    question: 'Do you offer 100% Halal catering and group banquets in Canberra?',
    answer:
      'Yes. We cater for 6 to 250+ guests across Gungahlin and Canberra with transparent packages starting from $22/person (Office Lunch Platters), $28/person (Turkish Group Banquet), and $35/person (Corporate & Event Feast), plus custom large event menus with full ABN GST tax invoices.',
  },
  {
    category: 'Catering & Rewards',
    question: 'How much notice do you need for catering orders in Canberra?',
    answer:
      'We recommend 24–48 hours notice for groups of 15+ guests so we can reserve dedicated grill and stone-oven prep time. For smaller group banquets (2–10 guests) or urgent same-day platters, order online or call (02) 5136 1143.',
  },
  {
    category: 'Catering & Rewards',
    question: 'How does the Star Rewards Club work?',
    answer:
      'Join free with just your email at starkebabhouse.com.au/star-rewards — no app or password required. You earn 1 Star Point for every $1 spent on direct online orders, unlocking $5 rewards every 100 points plus exclusive member-only promo drops.',
  },
];

export interface DeliverySuburb {
  slug: string;
  name: string;
  postcode: string;
  distanceKm: string;
  driveMinutes: string;
  landmark: string;
  localIntro: string;
  nearbySlugs: string[];
}

export const DELIVERY_SUBURBS: DeliverySuburb[] = [
  {
    slug: 'gungahlin',
    name: 'Gungahlin',
    postcode: '2912',
    distanceKm: '0.2 km',
    driveMinutes: '5–15 min',
    landmark: 'Marketplace Gungahlin, Hibberson Street & Gungahlin Town Centre',
    localIntro:
      'Located right at Shop 9, 33 Hibberson Street in the heart of Gungahlin Town Centre, Star Kebab House delivers piping-hot 100% Halal kebabs, loaded HSPs, stone-baked Turkish pides, and gourmet pizzas straight to Gungahlin apartments, offices, and homes — or grab fast counter pickup steps from the light rail.',
    nearbySlugs: ['franklin', 'harrison', 'palmerston', 'amaroo'],
  },
  {
    slug: 'franklin',
    name: 'Franklin',
    postcode: '2913',
    distanceKm: '2.1 km',
    driveMinutes: '15–25 min',
    landmark: 'Flemington Road, Nullarbor Avenue & Franklin Woolworths precinct',
    localIntro:
      'Just minutes down Flemington Road from our Hibberson Street kitchen, Franklin locals order direct from Star Kebab House for fast hot delivery of freshly carved lamb & chicken kebabs, Regular & Large HSPs, handmade gozleme, and 30+ Halal gourmet pizzas without delivery-app markups.',
    nearbySlugs: ['gungahlin', 'harrison', 'palmerston', 'mitchell'],
  },
  {
    slug: 'harrison',
    name: 'Harrison',
    postcode: '2914',
    distanceKm: '2.4 km',
    driveMinutes: '15–25 min',
    landmark: 'Nullarbor Avenue, Mapleton Avenue & Harrison School precinct',
    localIntro:
      'Craving a late-night HSP, family pizza feast, or stone-baked Turkish pide in Harrison? We cook every kebab and skewer fresh to order in Gungahlin and deliver direct to Harrison 2914 — including late-night Friday & Saturday trading until 2:00am.',
    nearbySlugs: ['franklin', 'gungahlin', 'throsby', 'mitchell'],
  },
  {
    slug: 'crace',
    name: 'Crace',
    postcode: '2911',
    distanceKm: '3.6 km',
    driveMinutes: '18–28 min',
    landmark: 'Crace Central, Abena Avenue & Gungahlin Drive',
    localIntro:
      'Star Kebab House delivers authentic 100% Halal Turkish food straight to Crace 2911. From family banquet feasts and charcoal lamb skewers to crispy Halal Snack Packs drenched in house-made garlic toum, order direct online and track your meal live from our grill to your door.',
    nearbySlugs: ['palmerston', 'nicholls', 'gungahlin', 'mitchell'],
  },
  {
    slug: 'mitchell',
    name: 'Mitchell',
    postcode: '2911',
    distanceKm: '4.2 km',
    driveMinutes: '18–28 min',
    landmark: 'Flemington Road, Lysaght Street & Mitchell business precinct',
    localIntro:
      'Feeding the crew at a Mitchell warehouse, showroom, or office? Star Kebab House offers fast weekday lunch delivery, kebab roll catering boxes, and hearty lunch boxes to Mitchell 2911 — plus ABN GST tax invoices for corporate orders.',
    nearbySlugs: ['franklin', 'harrison', 'crace', 'palmerston'],
  },
  {
    slug: 'palmerston',
    name: 'Palmerston',
    postcode: '2913',
    distanceKm: '2.0 km',
    driveMinutes: '15–22 min',
    landmark: 'Palmerston shops, Kosciuszko Avenue & Gundaroo Drive',
    localIntro:
      'Right next door to Gungahlin Town Centre, Palmerston 2913 enjoys some of our fastest hot delivery times. Order 100% Halal kebab rolls, stone-baked Turkish pide, handmade gozleme, and family combos direct online and save up to 30% compared to third-party apps.',
    nearbySlugs: ['gungahlin', 'crace', 'nicholls', 'franklin'],
  },
  {
    slug: 'amaroo',
    name: 'Amaroo',
    postcode: '2914',
    distanceKm: '2.6 km',
    driveMinutes: '15–25 min',
    landmark: 'Amaroo Village, Horse Park Drive & Yerrabi Pond',
    localIntro:
      'Whether you are relaxing near Yerrabi Pond or ordering dinner for the family in Amaroo 2914, Star Kebab House delivers freshly carved doner kebabs, loaded HSPs, 24-hour fermented Turkish pides, and pistachio baklava hot from our Hibberson Street kitchen.',
    nearbySlugs: ['gungahlin', 'bonner', 'forde', 'ngunnawal'],
  },
  {
    slug: 'bonner',
    name: 'Bonner',
    postcode: '2914',
    distanceKm: '3.9 km',
    driveMinutes: '18–28 min',
    landmark: 'Bonner Shops, Mabo Boulevard & Horse Park Drive',
    localIntro:
      'Looking for authentic 100% Halal kebabs, stone-baked Turkish pide, or late-night HSP delivery in Bonner 2914? Star Kebab House stays open until 2:00am every Friday and Saturday night with direct online ordering, real in-store pricing, and Star Rewards points.',
    nearbySlugs: ['amaroo', 'forde', 'jacka', 'gungahlin'],
  },
  {
    slug: 'forde',
    name: 'Forde',
    postcode: '2914',
    distanceKm: '3.3 km',
    driveMinutes: '18–26 min',
    landmark: 'Forde Village, Francis Forde Boulevard & Mulligans Flat',
    localIntro:
      'Star Kebab House brings freshly grilled Turkish banquets, lamb & chicken skewers, handmade gozleme, and loaded Halal Snack Packs right to Forde 2914. Order direct online for ASAP delivery or schedule your weekend family feast up to 7 days ahead.',
    nearbySlugs: ['amaroo', 'bonner', 'throsby', 'gungahlin'],
  },
  {
    slug: 'ngunnawal',
    name: 'Ngunnawal',
    postcode: '2913',
    distanceKm: '3.2 km',
    driveMinutes: '16–26 min',
    landmark: 'Ngunnawal Shops, Mirrabei Drive & Paul Coe Crescent',
    localIntro:
      'Families across Ngunnawal 2913 love Star Kebab House for generous 100% Halal portions, freshly baked Turkish pide, 30+ gourmet pizzas, and kids meals. Order direct on starkebabhouse.com.au for live kitchen-to-door tracking and zero aggregator surcharges.',
    nearbySlugs: ['amaroo', 'nicholls', 'casey', 'gungahlin'],
  },
  {
    slug: 'nicholls',
    name: 'Nicholls',
    postcode: '2913',
    distanceKm: '3.8 km',
    driveMinutes: '18–28 min',
    landmark: 'Gold Creek Village, Federation Square & Kelleway Avenue',
    localIntro:
      'From Gold Creek Village to Nicholls residential streets, Star Kebab House delivers hot 100% Halal kebabs, mixed grill platters, crispy HSPs, and homemade dips to Nicholls 2913 — prepared fresh to order every single day.',
    nearbySlugs: ['ngunnawal', 'palmerston', 'crace', 'casey'],
  },
  {
    slug: 'casey',
    name: 'Casey',
    postcode: '2913',
    distanceKm: '4.6 km',
    driveMinutes: '20–30 min',
    landmark: 'Casey Market Town, Kingsland Parade & Clarrie Hermes Drive',
    localIntro:
      'Craving authentic Turkish charcoal skewers, late-night HSPs, or gourmet Halal pizzas in Casey 2913? Star Kebab House delivers direct from Gungahlin Town Centre with full live tracking, direct-only combo deals, and late weekend hours till 2:00am.',
    nearbySlugs: ['ngunnawal', 'nicholls', 'moncrieff', 'taylor'],
  },
  {
    slug: 'moncrieff',
    name: 'Moncrieff',
    postcode: '2914',
    distanceKm: '4.8 km',
    driveMinutes: '20–30 min',
    landmark: 'Moncrieff Community Recreation Park & Mirrabei Drive',
    localIntro:
      'Star Kebab House delivers freshly carved 100% Halal kebabs, Regular & Large HSPs, handmade gozleme, and family Turkish banquets directly to Moncrieff 2914. Order online in seconds with no account required and earn Star Rewards on every order.',
    nearbySlugs: ['casey', 'taylor', 'amaroo', 'ngunnawal'],
  },
  {
    slug: 'taylor',
    name: 'Taylor',
    postcode: '2913',
    distanceKm: '5.5 km',
    driveMinutes: '22–32 min',
    landmark: 'Margaret Hendry School, Horse Park Drive & Taylor parkland',
    localIntro:
      'One of Gungahlin’s fastest-growing suburbs deserves hot, reliable Halal takeaway. Star Kebab House delivers kebabs, loaded HSPs, stone-baked pides, and 30+ Halal pizzas straight to Taylor 2913 — freshly grilled to order and packed hot for the drive.',
    nearbySlugs: ['moncrieff', 'casey', 'jacka', 'amaroo'],
  },
  {
    slug: 'throsby',
    name: 'Throsby',
    postcode: '2914',
    distanceKm: '3.4 km',
    driveMinutes: '18–26 min',
    landmark: 'Throsby School, Bettong Avenue & Horse Park Drive',
    localIntro:
      'Just minutes across Horse Park Drive from our Gungahlin kitchen, Throsby 2914 gets fast direct delivery of 100% Halal Turkish kebabs, charcoal grill plates, stone-baked pide, and family banquet packs — with zero third-party app markups.',
    nearbySlugs: ['harrison', 'forde', 'gungahlin', 'franklin'],
  },
  {
    slug: 'jacka',
    name: 'Jacka',
    postcode: '2914',
    distanceKm: '4.4 km',
    driveMinutes: '20–30 min',
    landmark: 'Horse Park Drive, Romaine Street & Mulligans Flat border',
    localIntro:
      'Star Kebab House delivers hot 100% Halal kebabs, HSPs, Turkish pides, gozleme, and charcoal skewers direct to Jacka 2914. Skip third-party delivery fees and order straight from our Hibberson Street kitchen with live tracking.',
    nearbySlugs: ['bonner', 'amaroo', 'taylor', 'moncrieff'],
  },
];

export function getDeliverySuburbBySlug(slug: string): DeliverySuburb | undefined {
  return DELIVERY_SUBURBS.find((s) => s.slug === slug.toLowerCase());
}

export interface CanberraGuideSection {
  heading: string;
  body: string[];
  bullets?: string[];
}

export interface CanberraGuide {
  slug: string;
  title: string;
  metaTitle: string;
  metaDescription: string;
  eyebrow: string;
  publishedAt: string;
  updatedAt: string;
  readingTime: string;
  heroImage: string;
  heroAlt: string;
  summary: string;
  quickAnswer: string;
  sections: CanberraGuideSection[];
  faqs: Array<{ question: string; answer: string }>;
  ctaLabel: string;
  ctaHref: string;
}

export const CANBERRA_GUIDES: CanberraGuide[] = [
  {
    slug: 'best-halal-snack-pack-hsp-canberra-gungahlin',
    title: 'The Complete Guide to Halal Snack Packs (HSP) in Gungahlin & Canberra',
    metaTitle: 'Best Halal Snack Pack (HSP) in Gungahlin & Canberra — Complete Local Guide',
    metaDescription:
      'Discover what makes the best Halal Snack Pack (HSP) in Gungahlin & Canberra: crispy chips, melted cheese, 100% Halal lamb & chicken doner, house garlic toum & late-night delivery till 2am.',
    eyebrow: 'Canberra HSP Guide',
    publishedAt: '2026-01-15',
    updatedAt: '2026-12-24',
    readingTime: '4 min read',
    heroImage: '/images/hsp-box.jpg',
    heroAlt: 'Loaded Halal Snack Pack with melted cheese and signature sauces in Gungahlin Canberra',
    summary:
      'Everything Canberra locals want to know about ordering a top-tier Halal Snack Pack in Gungahlin — from meat combos and the holy trinity of sauces to saving up to 30% by ordering direct.',
    quickAnswer:
      'A proper Halal Snack Pack (HSP) at Star Kebab House Gungahlin (Shop 9, 33 Hibberson St) starts at $18 Regular and $22 Large — layered with crispy seasoned chips, melted cheese, 100% Halal carved lamb, chicken, or mixed meat, and up to 3 house-made sauces including garlic toum, smoky chilli, and BBQ.',
    sections: [
      {
        heading: 'What Separates an Average HSP from a Great Canberra HSP?',
        body: [
          'Ask any North Canberra local and they will tell you an HSP succeeds or fails on four details: chip crispiness under heat, real spit-roasted meat seasoning, proper cheese melt, and sauce balance.',
          'At Star Kebab House on Hibberson Street, we fry thick-cut golden chips fresh per order, melt cheese directly over the hot bed, then carve 100% Australian Halal lamb and marinated chicken straight off the vertical rotisserie so the meat stays juicy right to the bottom of the box.',
        ],
        bullets: [
          'Regular HSP ($18) — generous solo feed packed with meat, chips, cheese & up to 3 sauces',
          'Large HSP ($22) — heavy-duty portion built for big appetites or sharing',
          'Meat options: Spit-roasted Lamb/Beef, Marinated Chicken, or Mixed Meats (the Gungahlin favourite)',
        ],
      },
      {
        heading: 'The Holy Trinity of HSP Sauces (Plus House Upgrades)',
        body: [
          'The classic Australian HSP "Holy Trinity" is Garlic, Chilli, and BBQ sauce. Because we whip our creamy garlic toum and smoky Turkish chilli fresh in-house daily, you get bold flavour without watery bottled sweetness.',
        ],
        bullets: [
          'Classic Canberra Combo: House Garlic Toum + Smoky Chilli + BBQ',
          'Creamy Mild Combo: Garlic Toum + Sweet Chilli + Hummus',
          'Heat Seeker Combo: Double Chilli + Garlic Toum + Jalapeños on the side',
        ],
      },
      {
        heading: 'Direct Online Pricing vs. Delivery Apps in Gungahlin',
        body: [
          'Many Canberra diners do not realise third-party delivery apps often mark up an HSP by $4–$6 per box plus service fees. Ordering directly at starkebabhouse.com.au gives you true in-store prices ($18 Regular / $22 Large), live order tracking, and Star Rewards points on every order.',
        ],
      },
    ],
    faqs: [
      {
        question: 'How much is a Halal Snack Pack at Star Kebab House Gungahlin?',
        answer:
          'Direct online and in-store prices are $18 for a Regular HSP and $22 for a Large HSP (AUD, GST included), with your choice of Chicken, Lamb/Beef, or Mixed meat and up to 3 sauces.',
      },
      {
        question: 'Can I get a late-night HSP in Gungahlin on Friday or Saturday?',
        answer:
          'Yes! Star Kebab House at Shop 9, 33 Hibberson Street stays open until 2:00am every Friday and Saturday night for pickup and direct local Gungahlin delivery.',
      },
    ],
    ctaLabel: 'Order Your HSP Direct Online',
    ctaHref: '/menu/category/halal-snack-packs',
  },
  {
    slug: 'late-night-halal-food-gungahlin-canberra',
    title: 'Late-Night Halal Food in Gungahlin: Open Till 2am Fri–Sat',
    metaTitle: 'Late-Night Halal Food Gungahlin Canberra — Open Till 2am Fri & Sat',
    metaDescription:
      'Hungry after 10pm in Gungahlin? Star Kebab House at 33 Hibberson St serves 100% Halal kebabs, HSPs, Turkish pide & pizzas until 2:00am every Friday and Saturday night.',
    eyebrow: 'Late-Night Canberra Eats',
    publishedAt: '2026-01-20',
    updatedAt: '2026-12-24',
    readingTime: '3 min read',
    heroImage: '/images/kebab-wrap.jpg',
    heroAlt: 'Freshly carved late-night Halal kebab wrap in Gungahlin ACT',
    summary:
      'Most Canberra kitchens close by 9:00pm. Here is where Gungahlin and North Canberra locals go for hot, freshly grilled 100% Halal food late into Friday and Saturday night.',
    quickAnswer:
      'Star Kebab House (Shop 9, 33 Hibberson Street, Gungahlin ACT 2912) stays open until 2:00am every Friday and Saturday night, serving freshly carved 100% Halal kebabs, Regular & Large HSPs, stone-baked Turkish pides, and gourmet pizzas for pickup or direct North Canberra delivery.',
    sections: [
      {
        heading: 'Why Gungahlin Locals Choose Star Kebab House After 10pm',
        body: [
          'When you finish a late shift, come home from Civic on the light rail, or host friends on a Friday or Saturday night, finding real hot food in North Canberra gets tough fast.',
          'Our Hibberson Street kitchen keeps the vertical spit and stone deck oven firing until 2:00am on Fridays and Saturdays — never serving reheated leftovers. Everything is grilled and wrapped fresh to order.',
        ],
        bullets: [
          '2-minute walk from the Gungahlin Place Light Rail terminus',
          'Full 100% Halal menu available late — Kebabs, HSPs, Pides, Pizzas & Burgers',
          'Order ahead on your phone and walk straight to the counter when it is ready',
        ],
      },
      {
        heading: 'Top Late-Night Orders in Gungahlin',
        body: [
          'Our most-ordered late-night dishes across Gungahlin, Franklin, Harrison, Amaroo, and Bonner are built to travel hot and satisfy immediately:',
        ],
        bullets: [
          'Mixed Meat Large HSP ($22) with garlic toum, chilli & BBQ',
          'Lamb or Chicken Kebab Roll ($15–$16) — upgrade to a meal with chips & drink for +$5',
          'Meat Lover or Shaved Meat Stone-Baked Turkish Pide',
          'Peri Peri Chicken or Tandoori Chicken 100% Halal Gourmet Pizza',
        ],
      },
    ],
    faqs: [
      {
        question: 'What time does Star Kebab House Gungahlin close on weekends?',
        answer:
          'We stay open late until 2:00am every Friday and Saturday night at Shop 9, 33 Hibberson Street, Gungahlin ACT 2912.',
      },
      {
        question: 'Do you deliver late at night across Gungahlin?',
        answer:
          'Yes — direct online ordering supports both pickup and local delivery across postcodes 2911, 2912, 2913, and 2914 during our trading hours.',
      },
    ],
    ctaLabel: 'Order Late-Night Pickup or Delivery',
    ctaHref: '/menu',
  },
  {
    slug: 'halal-catering-canberra-guide',
    title: '100% Halal Turkish Catering & Group Banquets in Canberra',
    metaTitle: 'Halal Catering Canberra & Gungahlin — Corporate, Eid & Event Banquet Guide',
    metaDescription:
      'Plan effortless 100% Halal Turkish catering in Canberra & Gungahlin for 6 to 250+ guests. Transparent per-person packages from $22/pp with ABN GST tax invoices.',
    eyebrow: 'Canberra Catering Guide',
    publishedAt: '2026-02-01',
    updatedAt: '2026-12-24',
    readingTime: '4 min read',
    heroImage: '/images/grill-plate.jpg',
    heroAlt: '100% Halal Turkish catering mixed grill platters and banquets in Canberra',
    summary:
      'Planning an ACT Government office lunch, ANU/UC student society event, Eid celebration, or family milestone? Here is how to build a crowd-pleasing 100% Halal Turkish spread in Canberra.',
    quickAnswer:
      'Star Kebab House Gungahlin provides 100% Halal Turkish catering across Canberra for 6 to 250+ guests, with transparent per-person packages starting at $22/pp (Office Lunch Platters), $28/pp (Turkish Group Banquet), and $35/pp (Corporate & Event Feast), complete with ABN GST tax invoices.',
    sections: [
      {
        heading: 'Inclusive Catering That Works for Every Guest',
        body: [
          'Turkish charcoal cuisine is one of the easiest catering choices for diverse Canberra teams and families. Because our entire kitchen is 100% Halal certified with zero pork or alcohol, Muslim guests can eat everything freely — while vegetarian and vegan guests enjoy handmade falafel, spinach & feta gozleme, vine leaves, tabbouleh, and house-made dips.',
        ],
        bullets: [
          'Office Lunch Platter ($22/pp, min. 10 guests): Assorted Lamb, Chicken & Falafel wraps, crispy chips, salads & drinks',
          'Turkish Group Banquet ($28/pp, min. 6 guests): Warm Turkish bread, dip trio, mixed skewers, pilaf rice, pide slices & pistachio baklava',
          'Corporate & Event Feast ($35/pp, min. 15 guests): Full hot-buffet mezze, doner & skewer trays, rice, salads, baklava & eco servingware',
          'Custom Large Events (30–250+ guests): Tailored menus for weddings, Eid, sporting clubs & conferences',
        ],
      },
      {
        heading: 'ACT Government & Corporate Procurement Ready',
        body: [
          'We work seamlessly with Canberra workplaces, government departments, schools, and university societies. Every catering booking includes a clear itemised quote, full Australian GST tax invoice with ABN, and timed fresh-off-the-grill handover so trays arrive hot.',
        ],
      },
    ],
    faqs: [
      {
        question: 'Can you provide a formal GST tax invoice with ABN for ACT Government catering?',
        answer:
          'Yes. All corporate, school, and government catering orders include a full Australian GST tax invoice with our ABN.',
      },
      {
        question: 'How far in advance should I book Halal catering in Canberra?',
        answer:
          'We recommend 24–48 hours notice for groups of 15+ guests, though smaller group banquets can be ordered online immediately or by calling (02) 5136 1143.',
      },
    ],
    ctaLabel: 'Explore Catering Packages & Request Quote',
    ctaHref: '/catering',
  },
  {
    slug: 'turkish-pide-gozleme-guide-canberra',
    title: 'Stone-Baked Turkish Pide & Handmade Gozleme in Gungahlin',
    metaTitle: 'Authentic Stone-Baked Turkish Pide & Handmade Gozleme in Gungahlin, Canberra',
    metaDescription:
      'Discover 14 stone-baked Turkish pides made with 24-hour fermented dough and handmade gozleme at Star Kebab House Gungahlin ACT 2912. 100% Halal.',
    eyebrow: 'Turkish Bakery Craft',
    publishedAt: '2026-02-10',
    updatedAt: '2026-12-24',
    readingTime: '3 min read',
    heroImage: '/images/turkish-pizza.jpg',
    heroAlt: 'Stone-baked Turkish pide fresh from the oven at Star Kebab House Gungahlin',
    summary:
      'Why 24-hour cold-fermented dough and stone-deck baking transform Turkish pide and handmade gozleme into Canberra’s ultimate comfort food.',
    quickAnswer:
      'Star Kebab House Gungahlin bakes 14 traditional Turkish pides ($16–$18 Regular / $26–$28 Large) using 24-hour fermented dough on a blazing stone deck oven, alongside 6 varieties of handmade gozleme ($16 Regular / $26 Large) rolled fresh to order.',
    sections: [
      {
        heading: 'What Is Traditional Turkish Pide?',
        body: [
          'Often called Turkish pizza, authentic pide is hand-stretched into a signature boat shape with folded golden edges that lock in melted cheese, spiced meats, and herbs.',
          'Our dough ferments slowly for 24 hours before hitting our stone deck oven, creating a light, airy interior with a crisp, blistered base that never turns soggy.',
        ],
        bullets: [
          'Customer Favourites: Minced Lamb (Kıymalı), Shaved Meat, Meat Lover, Lahmacun & Spinach & Feta',
          'Available in Regular (great for 1) and Large (ideal for sharing with dips)',
          'Pair with house-made Hummus, Cacik (Cucumber), Eggplant, or Chilli dip',
        ],
      },
      {
        heading: 'Handmade Gozleme Rolled Fresh to Order',
        body: [
          'Every gozleme at Star Kebab House is hand-rolled thin, generously filled with fresh ingredients, and griddled golden until flaky and crisp on the outside — served hot with lemon wedges.',
        ],
        bullets: [
          '6 Classic Varieties: Spinach & Feta, Chicken, Mix Lamb, Salami, Potato, and Classic Cheese',
          '100% Halal certified ingredients with strong vegetarian choices',
        ],
      },
    ],
    faqs: [
      {
        question: 'How many Turkish pide varieties are on the Star Kebab House menu?',
        answer:
          'We bake 14 traditional Turkish pide varieties — including Spinach & Feta, Minced Lamb, Shaved Meat, Lahmacun, Meat Lover, and Aussie — in both Regular and Large sizes.',
      },
      {
        question: 'Is your gozleme made fresh to order?',
        answer:
          'Yes, all 6 varieties of our handmade gozleme are rolled and griddled fresh to order for crisp edges and hot, melted fillings.',
      },
    ],
    ctaLabel: 'Browse Stone-Baked Pides & Gozleme',
    ctaHref: '/menu/category/turkish-pides',
  },
];

export function getCanberraGuideBySlug(slug: string): CanberraGuide | undefined {
  return CANBERRA_GUIDES.find((g) => g.slug === slug.toLowerCase());
}
