#!/usr/bin/env bash
# Backup harian: dump database + berkas unggahan asesmen. Jalankan lewat cron di server.
# Kredensial DB dibaca dari file opsi MySQL (chmod 600), BUKAN dari argumen perintah:
#   ~/.lazismu-backup.cnf  ->  [client]\n user=...\n password=...\n host=127.0.0.1
# Pemakaian: DB_NAME=lazismu APP_DIR=/var/www/lazismu/backend BACKUP_DIR=/var/backups/lazismu ./backup.sh
set -euo pipefail
: "${DB_NAME:?}"; : "${APP_DIR:?}"; : "${BACKUP_DIR:?}"
CNF="${CNF:-$HOME/.lazismu-backup.cnf}"; KEEP_DAYS="${KEEP_DAYS:-14}"
umask 077; mkdir -p "$BACKUP_DIR"; ts="$(date +%Y%m%d-%H%M%S)"
mysqldump --defaults-extra-file="$CNF" --single-transaction --no-tablespaces --routines --triggers "$DB_NAME" | gzip > "$BACKUP_DIR/db-$ts.sql.gz"
[ "$(gzip -dc "$BACKUP_DIR/db-$ts.sql.gz" | grep -c "^CREATE TABLE")" -gt 0 ] || { echo "GAGAL: dump database kosong/tidak valid" >&2; exit 1; }
if [ -d "$APP_DIR/storage/app/private/assessment-files" ]; then
  tar -C "$APP_DIR/storage/app/private" -czf "$BACKUP_DIR/files-$ts.tgz" assessment-files
else
  echo "PERHATIAN: folder berkas unggahan belum ada (belum ada unggahan?), dilewati." >&2
fi
find "$BACKUP_DIR" -type f \( -name 'db-*.sql.gz' -o -name 'files-*.tgz' \) -mtime +"$KEEP_DAYS" -delete
echo "Backup selesai: $BACKUP_DIR (db-$ts, files-$ts). Salin juga ke lokasi LUAR server ini, lalu uji pemulihan."
