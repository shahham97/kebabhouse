---
trigger: glob
globs: src/app/**, src/modules/**/components/**, next.config.*, src/proxy.ts, src/middleware.ts
description: Next.js App Router and dedicated VPS (PM2 + Nginx) conventions
---

# Next.js & Dedicated VPS (PM2 + Nginx)

- Server Components by default. Add `'use client'` only to the smallest interactive leaf.
- Routes stay thin: call a `queries.ts` function, render. Business logic lives in `service.ts`.
- Mutations: Server Actions via `defineAction`. Route Handlers only for webhooks, Ably token, push subscribe, signed internal jobs.
- Caching: read-heavy public data via the installed Next.js caching API (`'use cache'` + `cacheTag`/`cacheLife`, or `unstable_cache` on older versions) with tags from `src/lib/cache.ts`. Every admin mutation revalidates the tags it affects. Never cache carts, checkout, order status, staff screens, per-user data.
- Use `after()` (or the equivalent) for post-response work: notifications, realtime publish, analytics.
- Dedicated VPS runtime (NOT Vercel / serverless; ignore legacy `vercel.json`):
  - Single persistent Node.js server managed by **PM2** (`star-kebab`, `fork` mode, `127.0.0.1:3000`, `deploy/ecosystem.config.cjs`) at `/var/www/aus_kebab`, deployed via `deploy/deploy.sh`.
  - Reverse-proxied by **Nginx** (`deploy/nginx.conf` for `starkebabhouse.com.au`, `www.starkebabhouse.com.au`, `admin.starkebabhouse.com.au` with Certbot SSL). Preserve Nginx forwarded headers (`Host`, `X-Forwarded-Host`, `X-Forwarded-Proto`, `X-Real-IP`, `X-Forwarded-For`) and the internal `http://127.0.0.1:3000` rewrite base for admin subdomain routing in `src/middleware.ts`.
  - Process-local in-memory rate limiting (`src/lib/ratelimit.ts`) and in-process `EventEmitter` SSE streaming (`/api/realtime/stream` via `src/lib/realtime.ts`, Nginx `proxy_buffering off` + `3600s` timeout) work reliably on the persistent process. Ably and Upstash are optional, not required.
  - Scheduled tasks and backups run via VPS cron (e.g., `deploy/backup-db.sh`), not Vercel Cron.
- Images: `next/image` with explicit `sizes`; `priority` only for the LCP image.
- Fonts: `next/font`, self-hosted, `display: swap`.
- Staff routes: `export const dynamic = 'force-dynamic'`, `robots: noindex`.
- Env: import only from `src/config/env.ts` (zod-validated). `NEXT_PUBLIC_` only for truly public values (Stripe publishable key, Ably key name is NOT public — use token auth).
- Each page has `loading.tsx` / Suspense fallbacks and an `error.tsx` boundary where data can fail.
