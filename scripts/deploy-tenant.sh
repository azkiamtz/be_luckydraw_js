#!/usr/bin/env bash
#
# deploy-tenant.sh — Deploy SATU backend tenant Lucky Draw baru.
# Asumsi: server SUDAH disiapkan (Node/nvm via user deployer, PostgreSQL, Redis,
# Nginx, PM2, Certbot sudah terpasang — lihat DEPLOYMENT.md).
#
# Jalankan sebagai user "deployer" (yang punya sudo):
#   bash deploy-tenant.sh
#
# Skrip akan: buat DB -> clone -> .env (isi via variabel) -> npm install ->
# build frontend & backend -> migrate + seed -> PM2 -> Nginx -> Certbot.

set -euo pipefail

# ======================= KONFIGURASI TETAP (edit sekali) =======================
REPO_URL="https://github.com/azkiamtz/be_luckydraw_js.git"   # <-- ganti dengan repo kamu
BASE_DIR="/var/www"

PG_USER="luckydraw"
PG_PASS="Kondel235##"   # tulis password ASLI (mentah); skrip meng-URL-encode otomatis untuk DATABASE_URL

ADMIN_EMAIL="kahyalitafika@gmail.com"

# AWS S3 (nilai tetap, bukan rahasia). Access key & secret diminta saat runtime.
AWS_BUCKET="livenobar"
AWS_URL="https://d2l5d4kc62q3c1.cloudfront.net"
AWS_DEFAULT_REGION="ap-southeast-1"
# Folder S3 per grup -> AWS_DIR_PREFIX + GROUP_CODE (mis. luckyv2dhx4d)
AWS_DIR_PREFIX="luckyv2"
# ===============================================================================

RED='\033[0;31m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'; NC='\033[0m'
info() { echo -e "${GREEN}==>${NC} $*"; }
warn() { echo -e "${YELLOW}!!${NC} $*"; }
err()  { echo -e "${RED}xx${NC} $*" >&2; }
trap 'err "Gagal pada baris $LINENO."' ERR

# URL-encode string (untuk password di DATABASE_URL).
urlencode() {
  local s="$1" out="" c i hex
  for (( i=0; i<${#s}; i++ )); do
    c="${s:$i:1}"
    case "$c" in
      [a-zA-Z0-9.~_-]) out+="$c" ;;
      *) printf -v hex '%%%02X' "'$c"; out+="$hex" ;;
    esac
  done
  printf '%s' "$out"
}

# --- Load nvm (Node ada di user deployer) ---
export NVM_DIR="$HOME/.nvm"
# shellcheck disable=SC1090
[ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh"
command -v node >/dev/null || { err "node tidak ditemukan (nvm?)."; exit 1; }

# ============================== INPUT ==============================
read -rp "NAME (nama folder clone, mis. luckydhx): " NAME
read -rp "DOMAIN (mis. panel.domainku.com): " DOMAIN
read -rp "GROUP_NAME (mis. LUCKY DHX): " GROUP_NAME
read -rp "GROUP_CODE (mis. dhx4d): " GROUP_CODE
read -rp "GROUP_PRIMARY_COLOR (mis. #df0000): " GROUP_PRIMARY_COLOR
read -rp "GROUP_SECONDARY_COLOR (mis. #ffba00): " GROUP_SECONDARY_COLOR
read -rp "PORT (mis. 3001): " PORT

echo
echo "AWS S3 credentials (untuk upload asset; boleh dikosongkan jika belum dipakai):"
read -rp "  AWS_ACCESS_KEY_ID: " AWS_ACCESS_KEY_ID
read -rsp "  AWS_SECRET_ACCESS_KEY: " AWS_SECRET_ACCESS_KEY; echo

# --- Validasi dasar ---
[ -n "$NAME" ] && [ -n "$DOMAIN" ] && [ -n "$GROUP_CODE" ] && [ -n "$PORT" ] || {
  err "NAME, DOMAIN, GROUP_CODE, dan PORT wajib diisi."; exit 1;
}
[[ "$GROUP_CODE" =~ ^[a-zA-Z0-9_]+$ ]] || { err "GROUP_CODE hanya boleh huruf/angka/underscore."; exit 1; }
[[ "$PORT" =~ ^[0-9]+$ ]] || { err "PORT harus angka."; exit 1; }

# --- Nilai turunan ---
PROJECT_DIR="$BASE_DIR/$NAME"
DB_NAME="luckydraw_${GROUP_CODE}"
CACHE_PREFIX="lucky-cache-${GROUP_CODE}"
APP_URL="https://${DOMAIN}"
APP_KEY="base64:$(openssl rand -base64 32)"
JWT_SECRET="$(openssl rand -hex 48)"
PG_PASS_ENC="$(urlencode "$PG_PASS")"
# Migrate & seed pakai koneksi LANGSUNG (5432); runtime app pakai PgBouncer (6432).
DATABASE_URL_DIRECT="postgresql://${PG_USER}:${PG_PASS_ENC}@localhost:5432/${DB_NAME}?schema=public"
DATABASE_URL_POOLED="postgresql://${PG_USER}:${PG_PASS_ENC}@localhost:6432/${DB_NAME}?schema=public&pgbouncer=true&connection_limit=5"
PM2_NAME="lucky-${GROUP_CODE}"
GROUP_URL_LOGO="https://assets.luckyapi.xyz/logo/${GROUP_CODE}.avif"
GROUP_URL_FAVICON="https://assets.luckyapi.xyz/favicon/${GROUP_CODE}.avif"
AWS_ASSET_DIRECTORY="${AWS_DIR_PREFIX}${GROUP_CODE}"

echo
info "Ringkasan:"
echo "  Folder    : $PROJECT_DIR"
echo "  Domain    : $DOMAIN  (PORT $PORT)"
echo "  Database  : $DB_NAME  (user $PG_USER)"
echo "  Cache     : $CACHE_PREFIX"
echo "  PM2 name  : $PM2_NAME"
read -rp "Lanjut? (y/n) " OK; [[ "$OK" =~ ^[Yy]$ ]] || exit 1

# ============================== 1. DATABASE ==============================
info "Membuat database & user PostgreSQL..."
if ! sudo -u postgres psql -tAc "SELECT 1 FROM pg_roles WHERE rolname='${PG_USER}'" | grep -q 1; then
  sudo -u postgres psql -c "CREATE ROLE \"${PG_USER}\" LOGIN PASSWORD '${PG_PASS}';"
fi
if ! sudo -u postgres psql -tAc "SELECT 1 FROM pg_database WHERE datname='${DB_NAME}'" | grep -q 1; then
  sudo -u postgres createdb -O "${PG_USER}" "${DB_NAME}"
  info "Database ${DB_NAME} dibuat."
else
  warn "Database ${DB_NAME} sudah ada, dilewati."
fi
sudo -u postgres psql -d "${DB_NAME}" -c "GRANT ALL ON SCHEMA public TO \"${PG_USER}\";"

# ============================== 2. CLONE ==============================
[ -d "$PROJECT_DIR" ] && { err "Folder $PROJECT_DIR sudah ada."; exit 1; }
info "Clone repo ke $PROJECT_DIR..."
sudo git clone "$REPO_URL" "$PROJECT_DIR"
sudo chown -R "$(id -un)":"$(id -gn)" "$PROJECT_DIR"

# ============================== 3. .ENV ==============================
info "Menyiapkan .env..."
cd "$PROJECT_DIR/backend"
cp .env.example .env

# set_env KEY VALUE  -> ganti/isi key di .env secara aman (tanpa masalah escaping sed)
set_env() {
  local key="$1"; shift; local val="$*"
  grep -v -E "^${key}=" .env > .env.__tmp || true
  mv .env.__tmp .env
  printf '%s="%s"\n' "$key" "$val" >> .env
}

set_env APP_NAME             "$GROUP_NAME"
set_env APP_ENV              "production"
set_env APP_URL              "$APP_URL"
set_env PORT                 "$PORT"
set_env APP_KEY              "$APP_KEY"
set_env JWT_SECRET           "$JWT_SECRET"
set_env DATABASE_URL         "$DATABASE_URL_POOLED"
set_env DIRECT_URL           "$DATABASE_URL_DIRECT"
set_env CACHE_PREFIX         "$CACHE_PREFIX"
set_env GROUP_NAME           "$GROUP_NAME"
set_env GROUP_CODE           "$GROUP_CODE"
set_env GROUP_PRIMARY_COLOR  "$GROUP_PRIMARY_COLOR"
set_env GROUP_SECONDARY_COLOR "$GROUP_SECONDARY_COLOR"
set_env GROUP_URL_LOGO       "$GROUP_URL_LOGO"
set_env GROUP_URL_FAVICON    "$GROUP_URL_FAVICON"
set_env AWS_ACCESS_KEY_ID    "$AWS_ACCESS_KEY_ID"
set_env AWS_SECRET_ACCESS_KEY "$AWS_SECRET_ACCESS_KEY"
set_env AWS_BUCKET           "$AWS_BUCKET"
set_env AWS_URL              "$AWS_URL"
set_env AWS_DEFAULT_REGION   "$AWS_DEFAULT_REGION"
set_env AWS_ASSET_DIRECTORY  "$AWS_ASSET_DIRECTORY"
info ".env selesai (TELEGRAM_* memakai nilai default dari .env.example — sesuaikan bila perlu)."

# ============================== 4. BUILD FRONTEND ==============================
info "Install & build frontend..."
cd "$PROJECT_DIR/frontend"
npm install
npm run build     # emit ke ../backend/public

# ============================== 5. BACKEND ==============================
info "Install backend, migrate, seed, build..."
cd "$PROJECT_DIR/backend"
npm install
npx prisma generate
npx prisma migrate deploy    # otomatis via DIRECT_URL (5432)
npm run seed                 # via DATABASE_URL (PgBouncer, aman untuk upsert)
npm run build

# ============================== 6. PM2 ==============================
info "Menjalankan via PM2 ($PM2_NAME)..."
pm2 delete "$PM2_NAME" >/dev/null 2>&1 || true
pm2 start ecosystem.config.js
pm2 save

# ============================== 7. NGINX ==============================
info "Konfigurasi Nginx untuk $DOMAIN -> 127.0.0.1:$PORT..."
sudo tee "/etc/nginx/sites-available/${NAME}" >/dev/null <<NGINX
upstream ${PM2_NAME//./_}_up {
    server 127.0.0.1:${PORT};
    keepalive 64;
}

server {
    listen 80;
    listen [::]:80;
    server_name ${DOMAIN};

    client_max_body_size 20M;

    gzip on;
    gzip_comp_level 5;
    gzip_min_length 1024;
    gzip_proxied any;
    gzip_types text/plain text/css application/javascript application/json image/svg+xml application/xml;

    # Serve built panel assets directly from disk (offload Node), cache 1y (hashed names).
    location /admin/assets/ {
        alias ${PROJECT_DIR}/backend/public/assets/;
        access_log off;
        expires 1y;
        add_header Cache-Control "public, immutable";
        try_files \$uri =404;
    }

    # Everything else (API, /admin routing, index.html) -> Node.
    location / {
        proxy_pass http://${PM2_NAME//./_}_up;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_set_header CF-Connecting-IP \$http_cf_connecting_ip;
        proxy_read_timeout 300;
        proxy_send_timeout 300;
    }
}
NGINX
sudo ln -sf "/etc/nginx/sites-available/${NAME}" "/etc/nginx/sites-enabled/${NAME}"
sudo nginx -t
sudo systemctl reload nginx

# ============================== 8. SSL (Certbot) ==============================
info "Memasang SSL via Certbot..."
if [ -n "$ADMIN_EMAIL" ]; then
  sudo certbot --nginx -d "$DOMAIN" --non-interactive --agree-tos -m "$ADMIN_EMAIL" \
    || warn "Certbot gagal. Jalankan manual: sudo certbot --nginx -d $DOMAIN"
else
  sudo certbot --nginx -d "$DOMAIN" \
    || warn "Certbot gagal/di-skip. Jalankan manual: sudo certbot --nginx -d $DOMAIN"
fi

# ============================== SELESAI ==============================
echo
info "SELESAI. Tenant '${GROUP_CODE}' aktif."
echo "  URL     : ${APP_URL}/admin"
echo "  API     : ${APP_URL}/api"
echo "  PM2     : ${PM2_NAME}  (pm2 logs ${PM2_NAME})"
echo "  DB      : ${DB_NAME}"
echo "  Login   : admin@gmail.com / 123  (dan dev@system.local / dev12345)"
warn "Ganti password default admin & dev, lalu set Backend Domain di panel."
