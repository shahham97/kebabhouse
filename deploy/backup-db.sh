#!/usr/bin/env bash
set -euo pipefail

# Daily automated MySQL/MariaDB backup with 14-day retention.
# Install via cron (e.g. 0 3 * * * /var/www/aus_kebab/deploy/backup-db.sh >> /var/log/db-backup.log 2>&1)

BACKUP_DIR="/var/backups/starkebab-db"
DB_NAME="${DB_NAME:-starkebab}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
TIMESTAMP="$(date +%Y%m%d_%H%M%S)"
OUT_FILE="${BACKUP_DIR}/${DB_NAME}_${TIMESTAMP}.sql.gz"

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"

mysqldump --single-transaction --routines --triggers --quick "$DB_NAME" | gzip > "$OUT_FILE"
chmod 600 "$OUT_FILE"

find "$BACKUP_DIR" -name "${DB_NAME}_*.sql.gz" -type f -mtime +"$RETENTION_DAYS" -delete

echo "[$(date -Is)] Backup saved: $OUT_FILE ($(du -h "$OUT_FILE" | cut -f1))"
