# Star Kebab House — 60s Reels / TikTok Brag Plan

**What it is:** Star Kebab House's full online ordering, Till POS, kitchen routing, KDS, live tracking, and recipe inventory platform.
**Format:** Vertical **9:16 Reels / TikTok (`1080×1920`)**, `30 fps`, **`62.60 s`** (`1,878` frames), built with Reels/TikTok safe zones (`x: 68..1012px`, `y: 150..1700px`).
**Angle:** Friday, 1:47 AM on King Street — the 2am rush hits, and Star Kebab House handles every step from storefront order and customisation to Star Rewards, multi-station routing, Solo/Pre-order Till, live KDS, customer tracking, and automated recipe stock.
**Visual Identity:** Star Kebab House's exact dark charcoal (`#1C1412`), cream (`#FFF7EC`), ember (`#C8401E`), saffron (`#F4A62A`), and herb (`#2F7D4A`) palette with `Barlow Condensed`, `Plus Jakarta Sans`, and `JetBrains Mono`, bass-reactive radial glow, rising ironbark embers, and clean staggered downbeat cuts.
**Share caption:** "Friday 1:47 AM on King St. From online order to charcoal spit to doorstep — handled."

## Musical Architecture (`62.60 s` · 30 Bars @ `115.000 BPM`)
User-supplied `track.mp3` (`BEAT = 0.52174 s`, `BAR = 2.08696 s`):
- **Single-splice studio master:** Part A (`Bars 22–25`, `45.941 s → 54.289 s`, `8.348 s`) crossfaded (`25 ms` raised-cosine, `0.9985` waveform correlation) into Part B (`Bars 30–55 + natural tail`, `62.637 s → 116.889 s`), carrying Drop 1 (`4.174 s`), Breakdown 2, Drop 2 (`37.565 s`), and the track's natural final stinger chord at Beat 118 (`61.565 s`).
- **SFX & Mix:** Warm 6.5 kHz low-passed Kenney SFX with subtle stereo room tap (`drop_001/002`, `impactSoft_heavy_003`, `impactBell_heavy_000/003`, `ui/click2`, `bong_001`, `click_002/003/005`, `card-place-1..4`, `switch_002`, `impactSoft_medium_001/002/004`), soft-knee limited at `-1.86 dBFS` (`-16.71 dBFS` integrated RMS).

## Storyboard (`62.60 s` · 10 Beat-Locked Scenes)
| # | Time | Bars | Scene | On-screen copy |
|---|---|---|---|---|
| 1 | 0.000–4.174 | 0–2 | **Hook.** Charcoal grill push-in + rising embers; 4 real `StaffOrderNotifier` toasts (`#SK-1042..1045`) stack on Beats 1–4. | `FRI · 1:47 AM · KING ST, NEWTOWN` / **THE 2AM RUSH.** |
| 2 | 4.174–10.435 | 2–5 | **Drop 1: Storefront.** Vertical storefront window (`CARVED OFF THE CHARCOAL SPIT`, `hero-grill.jpg`). Cursor clicks `Order Delivery` on Beat 14 (`7.30 s`) → `#SK-1042 Started · Delivery Selected`. | `01 — ONLINE STOREFRONT` / **ORDER IN SECONDS.** |
| 3 | 10.435–16.696 | 5–8 | **Customise & Deals.** `ProductCustomizerModal` (`Holy Trinity HSP`, `Large $21.50`), modifier chips light up on Beats 23–25, `STAR15` coupon, tap `Add to Order` on Beat 28. | `02 — CUSTOMISE & DEALS` / **BUILT YOUR WAY.** |
| 4 | 16.696–20.870 | 8–10 | **Checkout & Rewards.** Paid Stripe receipt (`#SK-1042 · $97.45`) + `Star Rewards Club` card filling `+97 pts → $5 Feast Reward Unlocked!` on Beat 35. | `03 — CHECKOUT & REWARDS` / **PAID. POINTS EARNED.** |
| 5 | 20.870–29.217 | 10–14 | **Smart Till Routing.** `#SK-1042` routes across vertical Bezier wires on Beats 44, 46, 48, 50 into the 2×2 grid of real stations (`Kebab`, `HSP`, `Oven`, `Fryer`). | `04 — SMART ROUTING` / **ONE ORDER. EVERY STATION.** |
| 6 | 29.217–37.565 | 14–18 | **Solo & Pre-Order Till.** Pre-order `#SK-1048` auto-fires at Beat 60; Solo Mode toggle ON + tap `MARK ALL READY` at Beat 65; pre-drop tighten into Beat 72. | `05 — TILL OPERATIONS` / **PRE-ORDERS & SOLO MODE.** |
| 7 | 37.565–45.913 | 18–22 | **Drop 2: Live Kitchen KDS.** `StationKdsBoard` (`KEBAB STATION · LIVE`). Tap `READY` at Beat 78 → green stamp → collapse `3 → 2` + `TILL · #SK-1042 READY` toast at Beat 80. | `06 — KITCHEN DISPLAY` / **TAP READY. TILL KNOWS.** |
| 8 | 45.913–54.261 | 22–26 | **Customer Live Tracker.** Phone `LiveOrderTracker` steps to `Out for Delivery` (Beat 92) + push alert (Beat 94), paired with `hsp-box.jpg` & `kebab-wrap.jpg`. | `07 — LIVE TRACKING` / **WATCH IT LIVE.** |
| 9 | 54.261–58.435 | 26–28 | **Owner Command & Recipe Stock.** Live KPIs (`$4,820.50`, `142 Paid Orders`, `$33.95 AOV`) + recipe ledger (`Charcoal Lamb`, `10mm Chips`, `Pide Flour`, `Flatbread`). | `08 — ADMIN & INVENTORY` / **EVERY DOLLAR. EVERY GRAM.** |
| 10 | 58.435–62.600 | 28–30+ | **Brand Outro.** `logo-transparent.png` crest, `ORDER ONLINE.`, CTA pill, Beat 118 final chord glow pulse, crisp fade-out. | **ORDER ONLINE.** / `PICKUP & DELIVERY · STARKEBAB.COM.AU` |

Customer names, order numbers, and daily sales totals are fictional stand-ins (`#SK-1042` uses the app's `#SK-0000` format; menu items, prices, station names, coupons, loyalty rules, and ingredients come directly from `prisma/seed.ts`).
