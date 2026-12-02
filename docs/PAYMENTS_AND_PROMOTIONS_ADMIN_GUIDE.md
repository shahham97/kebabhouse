# Admin & Staff Guide — Payments, Cash on Delivery & Promotions

This guide explains how Star Kebab Admins, Cashiers, Kitchen Staff, and Drivers access, configure, and use the online payment methods (Stripe All-in-One, PayPal / Pay in 4), Cash on Delivery / Pay on Pickup, and dynamic Promotions & Deals.

---

## 1. Quick Route Directory

| Screen | URL | Who Uses It | Purpose |
| :--- | :--- | :--- | :--- |
| **Admin Portal Login** | `/admin/login` | Owner / Manager / Admin | Sign in with email & password |
| **Staff / Till Login** | `/staff/login` | Cashiers / Kitchen / Drivers | Sign in with email/password or 4–6 digit PIN |
| **Live Orders Ledger** | `/admin/orders` | Admin / Manager | View all orders, payment method, COD badges, 1-click **Mark Cash Collected** |
| **Till POS & Order Board** | `/till` | Cashier / Shift Lead | Manage Kitchen, Ready, Served, Delivery tabs & 1-click **Mark Cash Collected** |
| **Kitchen Display (KDS)** | `/station/all` or `/station/<code>` | Kitchen / Packing Staff | View tickets with high-contrast **COLLECT CASH ($XX.XX)** strip |
| **Deals & Coupons Manager** | `/admin/deals` | Admin / Manager | Create/edit/toggle Combo Deals and Promo/Coupon Codes |
| **CMS & Announcements** | `/admin/cms` | Admin / Manager | Create/edit/toggle top Announcement banners & Hero content |
| **Store Settings** | `/admin/settings` | Admin / Owner | Configure Card Surcharge (bps), GST, Delivery Zones, Online Pause |
| **Finance & Ledger** | `/admin/finance` | Admin / Accountant | Review sales inflows broken down by `CARD_ONLINE`, `PAYPAL`, `CASH`, `CARD_EFTPOS` |

---

## 2. Managing Online Payments (Stripe & PayPal)

### A. Turning On Live Stripe (Cards, Apple Pay, Google Pay, Afterpay)
1. In your **Stripe Dashboard → Settings → Payment methods**, enable:
   - **Cards**
   - **Apple Pay** & **Google Pay** (register your production domain for Apple Pay)
   - **Afterpay / Clearpay** (AUD)
   - **Link** (optional)
2. In **Stripe Dashboard → Developers → Webhooks**, add a webhook endpoint:
   - **URL**: `https://<your-domain>/api/stripe/webhook`
   - **Events**: `payment_intent.succeeded`
3. Add these environment variables in your hosting dashboard (e.g. Vercel) or `aus_kebab/.env`:
   ```env
   NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY="pk_live_..."
   STRIPE_SECRET_KEY="sk_live_..."
   STRIPE_WEBHOOK_SECRET="whsec_..."
   ```
4. **How it behaves automatically**:
   - **Before live keys are added**: The checkout "Card / Wallets" tab shows **Instant Demo Card (Visa •••• 4242)** (`TEST_CARD` fallback) for testing.
   - **Once live keys are added**: `TEST_CARD` is automatically disabled, and customers see the embedded **Stripe Payment Element** (Card, Apple Pay, Google Pay, Afterpay) directly on `/checkout`.
   - **Afterpay / 3DS Redirects**: When a customer completes Afterpay and returns to `/order/[publicId]`, the order confirms immediately and idempotently (even before the webhook arrives), then fires straight to KDS & Till.

### B. Turning On Live PayPal (PayPal & Pay in 4)
1. In the **PayPal Developer Dashboard**, create a Sandbox or Live REST API app and copy the **Client ID** and **Secret**.
2. Add these environment variables:
   ```env
   NEXT_PUBLIC_PAYPAL_CLIENT_ID="..."
   PAYPAL_CLIENT_ID="..."
   PAYPAL_CLIENT_SECRET="..."
   PAYPAL_ENV="sandbox" # change to "live" for production
   ```
3. **How it behaves automatically**:
   - Selecting **PayPal** on `/checkout` renders the official **PayPal** and **Pay in 4** buttons in AUD.
   - Once captured, a `Payment` record (`method: PAYPAL`, `reference: <paypalCaptureId>`) and a `FinancialTransaction` inflow are saved, and the order moves straight to `IN_KITCHEN` (or `SCHEDULED`) and `PAID`.

### C. Card Surcharge Settings
- Go to **`/admin/settings`** to adjust `Card Surcharge (bps)` (for example, `150` = `1.50%`).
- Card / Stripe / PayPal orders automatically include this surcharge.
- **Cash on Delivery / Pay on Pickup orders always skip the card surcharge ($0.00)** both on the checkout summary and on the server-side pricing engine.

---

## 3. Handling Cash on Delivery & Pay on Pickup Orders

When a customer selects **Cash on Delivery** (for Delivery) or **Pay on Pickup** (for Pickup) on `/checkout`:
- The order is created with `paymentStatus: UNPAID` and **$0 card surcharge**.
- Stock is reserved immediately and kitchen tickets fire right away (it does **not** wait in `PENDING_PAYMENT`).
- A pending cash intent is recorded so every staff screen flags it clearly.

### Where Staff See It & How to Collect Cash

1. **Kitchen Display (`/station/all` or `/station/<code>`)**:
   - Tickets for unpaid cash orders show a gold/amber banner right under the order header:
     **`COLLECT CASH ON DELIVERY · $XX.XX`** (or **`COLLECT CASH ON PICKUP · $XX.XX`**).
   - Packing/kitchen staff know immediately to attach a cash-due note to the bag for the driver or counter.

2. **Till Workspace (`/till`)**:
   - On the **Kitchen**, **Ready**, and **Delivery** tabs, unpaid cash orders display an amber **`Collect Cash on Delivery`** / **`Collect Cash on Pickup`** badge.
   - **1-Click Collection**: Click **`Mark Cash Collected`** (requires `payments.take` permission) to record the exact cash amount into the active Cash Drawer session, settle the pending cash intent, log the `FinancialTransaction`, and auto-complete the order once handed off/delivered.
   - **Need to give change or split payment?** Click **`Pay $XX.XX`** / **`Split / Card`** to open the full Take Payment modal where you can enter cash tendered (with automatic change calculation) or take EFTPOS/split tender instead.

3. **Admin Live Orders (`/admin/orders`)**:
   - In the **Payment** column, unpaid COD orders show `UNPAID`, `CASH (Pending)`, and an amber **`Collect Cash on Delivery`** / **`Collect Cash on Pickup`** badge.
   - Admins/Managers with `payments.take` permission see a 1-click **`Mark Cash Collected ($XX.XX)`** button directly in the table row. Clicking it records the cash payment and refreshes the row to `PAID` immediately.

4. **Customer Live Tracker (`/order/[publicId]`)**:
   - The customer sees a clear **Cash on Delivery / Pay Cash on Pickup** notice showing the exact amount due on handover (`Total Due (AUD)`) while watching live kitchen progress.

---

## 4. Managing Promotions, Deals, Coupons & Announcements

All promotions displayed on the storefront are controlled dynamically from two Admin pages—no code changes required:

### A. Announcements (`/admin/cms`)
1. Open **`/admin/cms`** and locate the **Announcements** section.
2. Add or edit an announcement with:
   - **Text** (e.g., *"Free delivery on Newtown orders over $40 — Use code STAR15 for 15% off!"*)
   - **Optional Link** (e.g., `/deals` or `/menu`)
   - **Active toggle** and optional **Start / End dates**
3. **Where it appears automatically**:
   - Top site-wide announcement bar in the header
   - **Home** hero promo strip (`/`)
   - **Menu** top promo bar (`/menu`)
   - **Deals** page top banner (`/deals`)

### B. Combo Deals (`/admin/deals`)
1. Open **`/admin/deals`** and create or edit a **Deal** (name, description, combo price in AUD, badge text like `HOT DEAL`, image, channel `WEB` / `BOTH`, active toggle, and optional schedule window).
2. **Where it appears automatically**:
   - **Home** Active Combos & Deals carousel directly under the hero (`/`)
   - **Menu** top promo bar deal chips (`/menu`)
   - **Deals** page (`/deals`)

### C. Promo / Coupon Codes (`/admin/deals`)
1. Open **`/admin/deals`** and create or edit a **Coupon** (code e.g. `STAR15`, type `PERCENT` or `FIXED`, value, minimum spend, max uses, active toggle, and optional start/end dates).
2. **Where it appears automatically**:
   - **Home** hero promo strip (clickable pills → `/checkout?coupon=CODE`)
   - **Menu** top promo bar (clickable pills → `/checkout?coupon=CODE`)
   - **Deals** page coupon cards (`/deals`)
   - **Slide-out Cart Drawer** quick-apply chips above *Proceed to Checkout*
   - **Checkout Order Summary** quick-apply chips (1-click applies and recalculates the total immediately)

> **Tip:** Whenever you save or toggle a Deal, Coupon, or Announcement in `/admin/deals` or `/admin/cms`, the storefront cache revalidates automatically so changes appear right away.

---

## 5. Required Staff Permissions Reference

If a staff member cannot see a button or page, check their role under **`/admin/roles`**:
- `orders.view` — View `/admin/orders`
- `payments.take` — Use the 1-click **Mark Cash Collected** button (on `/till` and `/admin/orders`) and Take Payment modal
- `till.use` — Access `/till` and dispatch/handoff orders
- `kitchen.view` / `kitchen.prepare` — Access `/station/[code]` KDS screens
- `deals.manage` — Manage Deals & Coupons in `/admin/deals`
- `cms.manage` — Manage Announcements & Hero blocks in `/admin/cms`
- `settings.manage` — Update card surcharge and store settings in `/admin/settings`
