# Star Kebab House — brag plan

**What it is:** Star Kebab House's own online ordering + kitchen platform. Customers order online (pickup or delivery), the Till receives the order and automatically routes every item to the right kitchen station screen, chefs tap READY, and customers track it live.
**For:** A 100% Halal charcoal kebab shop on King St, Newtown (open Fri–Sat till 2am), and its late-night crowd.
**Sets it apart:** One order fans out to Kebab / Snack Pack (HSP) / Pizza & Pide / Fryer screens automatically; the Till sees READY as soon as every station finishes; the customer gets email, browser push, and a live tracking link.
**Angle:** Friday, 1:47 AM: the 2am rush hits King Street and the platform handles every order from click to kitchen to doorstep without paper dockets.
**Tone:** Polished + cinematic ("extreme professional"), 1920×1080, 30 fps, **21.30 s** (`639` frames), using Star Kebab House's real palette (`#1C1412` char, `#FFF7EC` cream, `#C8401E` ember, `#F4A62A` saffron, `#2F7D4A` herb) and fonts (`Barlow Condensed`, `Plus Jakarta Sans`, `JetBrains Mono`).
**Share caption:** "Friday 1:47 AM on King St. The 2am rush, handled."

## Audio
User-supplied track (`track.mp3`, **115.000 BPM**, beat `0.52174 s`, bar `2.08696 s`).
- **Arrangement:** Part A (`Bars 22–27`, `45.941 s → 58.463 s`, `12.522 s`) carries the 2-bar breakdown, dramatic stop/bass-slide pickup (`3.26 s → 4.174 s`), **full-band DROP at `4.174 s` (Beat 8)**, and 4 drop bars. Crossfaded (`25 ms` raised-cosine, `0.9685` waveform correlation) into Part B (`Bars 52–55 + natural tail`, `108.550 s → 117.328 s`), resolving on the track's final guitar stinger chord at **Beat 38 (`19.826 s`)** and ringing out to silence at `21.30 s`.
- **SFX & Mix:** Warm, 6.5 kHz low-passed Kenney SFX with subtle stereo room tap (`drop_001/002`, `impactSoft_heavy_003`, `impactBell_heavy_000/003`, `ui/click2`, `bong_001`, `card-place-1..4`, `click_003`, `impactSoft_medium_001/002/004`), soft-knee limited at `-1.66 dBFS`.
- **Audio-reactive treatment:** Subtle per-frame bass (35–140 Hz) and RMS envelope (`energy.json`) modulates the radial studio glow and rising ember brightness (`+12%`) without waveforms or strobing.

## Storyboard (`21.30 s` · 6 beat-locked scenes)
| # | Time | Beats | Scene | On-screen copy |
|---|---|---|---|---|
| 1 | 0.000–4.174 | 0–8 | **Hook.** Ironbark charcoal grill photo (`hero-kebab-steak-bg.jpg`) push-in + rising embers. Real `StaffOrderNotifier` toasts (`#SK-1042` .. `#SK-1046`) stack on Beats 1–5. Camera tightens into the `3.26–4.17 s` pre-drop pickup. | `FRI · 1:47 AM · KING ST, NEWTOWN` / **THE 2AM RUSH.** |
| 2 | 4.174–8.348 | 8–16 | **The Drop / Storefront Reveal.** Ember/saffron flash reveals the real storefront hero (`CARVED OFF THE CHARCOAL SPIT`, `logo-transparent.png`, `hero-grill.jpg`) in a 3D browser frame. Cursor glides and clicks `Order Delivery` on Beat 13 (`6.78 s`) → `#SK-1042 Confirmed · Sent to Till` pill pops in. | `01 — ONLINE STOREFRONT` / **ORDER IN SECONDS.** / Pickup or delivery, straight from the real menu. |
| 3 | 8.348–12.522 | 16–24 | **Auto-Split Till.** Till ticket `#SK-1042` routes each item across a `230 px` Bezier corridor on Beats 18–21 (`9.39–10.96 s`) to the 4 real kitchen stations (`Kebab Station`, `Snack Pack (HSP)`, `Pizza & Pide Oven`, `Fryer & Entrées`), flipping counts `0 → 1`. | `02 — SMART ROUTING` / **ONE ORDER. EVERY STATION.** / Splits to Kebab, HSP, Oven & Fryer automatically. |
| 4 | 12.522–15.652 | 24–30 | **Live Kitchen KDS → Till Ready.** Real `StationKdsBoard` (`KEBAB STATION · LIVE`). Touch tap hits `READY` on Beat 26 (`13.57 s`) → green `READY` stamp → card collapses (`3 → 2`) on Beat 27 (`14.09 s`) as `TILL · #SK-1042 READY` slides in. | `03 — KITCHEN DISPLAY` / **TAP READY. TILL KNOWS.** / Every station synced — zero paper dockets. |
| 5 | 15.652–18.783 | 30–36 | **Customer Live Tracker.** Phone frame running `LiveOrderTracker` (`#SK-1042` advancing to `Out for Delivery` on Beat 31.5 + push alert on Beat 32.5) paired with real dish photography (`hsp-box.jpg`, `kebab-wrap.jpg`). | `04 — LIVE TRACKING` / **WATCH IT LIVE.** / Instant push alerts & live tracking link. |
| 6 | 18.783–21.300 | 36–40.8 | **Brand Outro.** Charcoal grill crest + `logo-transparent.png`. Golden sheen sweeps across the headline on Beat 38 (`19.826 s`, final stinger chord), holding crisp until `20.95 s` before a `0.35 s` fade to black. | **ORDER ONLINE.** / `100% HALAL CERTIFIED · OPEN FRI–SAT TILL 2AM · 148 KING ST, NEWTOWN` |

Customer names, order numbers and totals are fictional stand-ins (`#SK-1042` uses the codebase's `#SK-0000` format; menu items, prices, station names and colours come directly from `prisma/seed.ts`).
