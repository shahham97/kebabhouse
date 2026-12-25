---
trigger: glob
globs: prisma/**, src/**/service.ts, src/**/queries.ts, src/**/actions.ts, src/lib/db.ts
description: Database rules for self-hosted MySQL/MariaDB on dedicated VPS + Prisma
---

# Database (Self-hosted MySQL / MariaDB on Dedicated VPS, via Prisma)

- Both the application and database run on the same **dedicated VPS** (**NOT TiDB Cloud**). Ignore legacy `isrgrootx1.pem` — no `@tidbcloud/prisma-adapter` is used.
- Runtime client uses standard `PrismaClient` (`provider = "mysql"`) exported from `src/lib/db.ts` (single instance) with `DATABASE_URL` / `DIRECT_DATABASE_URL`.
- Migrations use standard Prisma MySQL commands: `prisma migrate dev` locally and `prisma migrate deploy` on the VPS against self-hosted MySQL/MariaDB.
- Automated daily backups run via VPS cron using `deploy/backup-db.sh` (`mysqldump` → `/var/backups/starkebab-db`, 14-day retention).
- IDs: app-generated strings (cuid/cuid2/ULID). Do not rely on AUTO_INCREMENT order. Human order numbers come from `OrderCounter` inside the order transaction.
- Money `Int` (cents). Quantities `Decimal(12,3)`. Timestamps `DateTime(3)` in UTC.
- Index every FK and every column used in list filters/sorts. Add composite indexes matching real queries (e.g. `StationTicket(stationId, status, releaseAt)`, `Order(storeId, status, createdAt)`).
- Query discipline: always `select` only needed columns, paginate (cursor for big tables), aggregate in SQL, cache read-heavy data with tags. No unbounded `findMany()` without `take`.
- Transactions: use `prisma.$transaction(async tx => …)` for multi-row business operations; keep them short; no network calls (Stripe, email, Ably) inside — do those after commit.
- Concurrency: state changes via conditional `updateMany({ where: { id, status: from } })` and check `count === 1`; otherwise throw `Conflict`.
- Idempotency through unique constraints (order idempotencyKey, StripeEvent.id, ledger source keys); catch the unique violation and return the existing record.
- Never hard-delete business records; no `onDelete: Cascade` on business data. Soft-disable fields where the spec allows.
- Migrations are reviewed SQL: expand → backfill → contract. Never drop/rename a column in the same release that stops writing it.
- Use real MySQL foreign keys (default Prisma relation mode) and add `@@index` for every relation field.
