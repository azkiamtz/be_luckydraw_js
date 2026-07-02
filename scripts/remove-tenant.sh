#!/usr/bin/env bash
#
# remove-tenant.sh — Cabut SATU tenant dengan rapi.
# Jalankan sebagai user "deployer".
#   bash remove-tenant.sh <NAME>
#
# Menghapus: proses PM2, Nginx server block. Opsional (ditanya): SSL cert,
# database, dan folder proyek. Operasi DESTRUKTIF — ada konfirmasi.

set -uo pipefail

BASE_DIR="/var/www"

GREEN='\033[0;32m'; YELLOW='\033[1;33m'; RED='\033[0;31m'; NC='\033[0m'
info() { echo -e "${GREEN}==>${NC} $*"; }
warn() { echo -e "${YELLOW}!!${NC} $*"; }
err()  { echo -e "${RED}xx${NC} $*" >&2; }

# Load nvm (untuk pm2)
export NVM_DIR="$HOME/.nvm"
# shellcheck disable=SC1090
[ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh"

# Input NAME
NAME="${1:-}"
[ -z "$NAME" ] && read -rp "NAME (folder tenant di $BASE_DIR): " NAME
PROJECT_DIR="$BASE_DIR/$NAME"
[ -d "$PROJECT_DIR" ] || { err "Folder tenant tidak ditemukan: $PROJECT_DIR"; exit 1; }

# Ambil info dari .env
ENV_FILE="$PROJECT_DIR/backend/.env"
get_env() { grep -E "^$1=" "$ENV_FILE" 2>/dev/null | head -n1 | cut -d= -f2- | tr -d '"' | tr -d "'"; }

GROUP_CODE="$(get_env GROUP_CODE)"
APP_URL="$(get_env APP_URL)"
DOMAIN="${APP_URL#http://}"; DOMAIN="${DOMAIN#https://}"; DOMAIN="${DOMAIN%%/*}"
PM2_NAME="lucky-${GROUP_CODE}"
DB_NAME="luckydraw_${GROUP_CODE}"

echo
warn "Akan mencabut tenant berikut:"
echo "  Folder    : $PROJECT_DIR"
echo "  PM2 name  : $PM2_NAME"
echo "  Domain    : ${DOMAIN:-<tidak diketahui>}"
echo "  Database  : $DB_NAME"
echo
read -rp "Ketik ulang NAME ('$NAME') untuk konfirmasi: " CONFIRM
[ "$CONFIRM" = "$NAME" ] || { err "Konfirmasi tidak cocok. Batal."; exit 1; }

# 1. Stop & hapus proses PM2
info "Menghentikan PM2 ($PM2_NAME)..."
pm2 delete "$PM2_NAME" >/dev/null 2>&1 && pm2 save >/dev/null 2>&1 || warn "Proses PM2 tidak ditemukan / sudah berhenti."

# 2. Hapus Nginx server block
info "Menghapus konfigurasi Nginx..."
sudo rm -f "/etc/nginx/sites-enabled/${NAME}" "/etc/nginx/sites-available/${NAME}"
sudo nginx -t && sudo systemctl reload nginx || warn "Nginx reload gagal, cek manual."

# 3. (Opsional) Hapus sertifikat SSL
if [ -n "$DOMAIN" ]; then
  read -rp "Hapus sertifikat SSL untuk ${DOMAIN}? (y/n) " DELCERT
  if [[ "$DELCERT" =~ ^[Yy]$ ]]; then
    sudo certbot delete --cert-name "$DOMAIN" --non-interactive || warn "Gagal hapus cert (mungkin nama berbeda)."
  fi
fi

# 4. (Opsional) Drop database
read -rp "DROP database ${DB_NAME}? Ini menghapus semua datanya! (y/n) " DROPDB
if [[ "$DROPDB" =~ ^[Yy]$ ]]; then
  sudo -u postgres dropdb --if-exists "$DB_NAME" && info "Database $DB_NAME dihapus." || warn "Gagal drop database."
fi

# 5. (Opsional) Hapus folder proyek
read -rp "Hapus folder proyek ${PROJECT_DIR}? (y/n) " DELDIR
if [[ "$DELDIR" =~ ^[Yy]$ ]]; then
  sudo rm -rf "$PROJECT_DIR" && info "Folder dihapus."
fi

echo
info "SELESAI. Tenant '$NAME' telah dicabut."
warn "Catatan: user PostgreSQL & data Redis (prefix lucky-cache-${GROUP_CODE}) tidak dihapus."
warn "Bersihkan cache Redis bila perlu: redis-cli --scan --pattern 'lucky-cache-${GROUP_CODE}*' | xargs -r redis-cli del"
