#!/usr/bin/env bash
#
# update-tenant.sh — Update SATU tenant yang sudah jalan (git pull + build + reload).
# Jalankan sebagai user "deployer".
#   bash update-tenant.sh <NAME>
# atau tanpa argumen (akan ditanya NAME).

set -euo pipefail

BASE_DIR="/var/www"

GREEN='\033[0;32m'; YELLOW='\033[1;33m'; RED='\033[0;31m'; NC='\033[0m'
info() { echo -e "${GREEN}==>${NC} $*"; }
warn() { echo -e "${YELLOW}!!${NC} $*"; }
err()  { echo -e "${RED}xx${NC} $*" >&2; }
trap 'err "Gagal pada baris $LINENO."' ERR

# Load nvm (Node ada di user deployer)
export NVM_DIR="$HOME/.nvm"
# shellcheck disable=SC1090
[ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh"
command -v node >/dev/null || { err "node tidak ditemukan (nvm?)."; exit 1; }

# Input NAME (argumen atau prompt)
NAME="${1:-}"
[ -z "$NAME" ] && read -rp "NAME (folder tenant di $BASE_DIR): " NAME
PROJECT_DIR="$BASE_DIR/$NAME"
[ -d "$PROJECT_DIR/backend" ] || { err "Tenant tidak ditemukan: $PROJECT_DIR"; exit 1; }

info "Update tenant: $PROJECT_DIR"

# 1. Ambil kode terbaru
cd "$PROJECT_DIR"
info "git pull..."
git pull

# 2. Build frontend
info "Build frontend..."
cd "$PROJECT_DIR/frontend"
npm install
npm run build

# 3. Backend: deps, migrasi, build
info "Update backend..."
cd "$PROJECT_DIR/backend"
npm install

# Pastikan DIRECT_URL ada SEBELUM perintah prisma (generate/migrate membaca config env).
# Untuk tenant lama: turunkan dari DATABASE_URL (6432 -> 5432, buang pgbouncer=true).
if ! grep -q '^DIRECT_URL=' .env 2>/dev/null; then
  DBLINE="$(grep '^DATABASE_URL=' .env | head -n1 | cut -d= -f2-)"
  DBVAL="${DBLINE%\"}"; DBVAL="${DBVAL#\"}"
  DIRECT="${DBVAL/:6432/:5432}"
  DIRECT="${DIRECT/&pgbouncer=true/}"
  DIRECT="${DIRECT/pgbouncer=true&/}"
  DIRECT="${DIRECT/\?pgbouncer=true/\?}"
  printf 'DIRECT_URL="%s"\n' "$DIRECT" >> .env
  info "DIRECT_URL ditambahkan ke .env."
fi

npx prisma generate
npx prisma migrate deploy    # otomatis via DIRECT_URL (5432)
npm run build

# 4. Reload PM2 (nama otomatis lucky-<GROUP_CODE> dari ecosystem.config.js)
info "Reload PM2..."
pm2 reload ecosystem.config.js
pm2 save

info "SELESAI. Tenant '$NAME' sudah diperbarui."
