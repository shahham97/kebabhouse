#!/usr/bin/env bash
set -euo pipefail

APP_DIR="/var/www/aus_kebab"
cd "$APP_DIR"

echo "[1/5] Pulling latest code..."
git pull --ff-only

echo "[2/5] Installing dependencies..."
pnpm install --frozen-lockfile

echo "[3/5] Generating Prisma client..."
pnpm db:generate

echo "[4/5] Building Next.js production bundle..."
pnpm build

echo "[5/5] Reloading PM2 process..."
pm2 reload deploy/ecosystem.config.cjs --update-env
pm2 save

echo "Deploy complete."
