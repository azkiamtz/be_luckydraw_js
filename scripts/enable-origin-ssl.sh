#!/usr/bin/env bash
#
# enable-origin-ssl.sh — Pasang HTTPS untuk satu tenant memakai Cloudflare
# Origin Certificate (wildcard), TERPISAH dari deploy-tenant.sh.
#
# Prasyarat (sekali saja): simpan Origin Cert wildcard di server:
#   /etc/ssl/cloudflare/lucky-panel.pem   (Origin Certificate)
#   /etc/ssl/cloudflare/lucky-panel.key   (Private Key, chmod 600)
# Cloudflare SSL/TLS mode: Full (strict), DNS domain: Proxied.
#
# Jalankan sebagai deployer:
#   bash enable-origin-ssl.sh <NAME> <DOMAIN> <PORT>
#
# NAME     = nama file config Nginx (biasanya sama dengan folder tenant di /var/www).
# DOMAIN   = subdomain tenant (mis. nasa4d.lucky-panel.xyz).
# PORT     = port lokal aplikasi (mis. 3021).
#
# Skrip ini otomatis:
#   - Menonaktifkan config Nginx LAIN yang memakai server_name DOMAIN sama
#     (mencegah warning "conflicting server name").
#   - Menemukan folder tenant sebenarnya di /var/www (via APP_URL di .env)
#     supaya alias /admin/assets selalu benar meski NAME berbeda dari folder.

set -euo pipefail

CERT="/etc/ssl/cloudflare/lucky-panel.pem"
KEY="/etc/ssl/cloudflare/lucky-panel.key"
SITES_AVAILABLE="/etc/nginx/sites-available"
SITES_ENABLED="/etc/nginx/sites-enabled"

RED='\033[0;31m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'; NC='\033[0m'
info() { echo -e "${GREEN}==>${NC} $*"; }
warn() { echo -e "${YELLOW}!!${NC} $*"; }
err()  { echo -e "${RED}xx${NC} $*" >&2; }

NAME="${1:-}"; DOMAIN="${2:-}"; PORT="${3:-}"
[ -z "$NAME" ]   && read -rp "NAME (folder config Nginx): " NAME
[ -z "$DOMAIN" ] && read -rp "DOMAIN: " DOMAIN
[ -z "$PORT" ]   && read -rp "PORT: " PORT

[ -n "$NAME" ] && [ -n "$DOMAIN" ] && [ -n "$PORT" ] || { err "NAME, DOMAIN, PORT wajib diisi."; exit 1; }
[[ "$PORT" =~ ^[0-9]+$ ]] || { err "PORT harus angka."; exit 1; }

[ -f "$CERT" ] && [ -f "$KEY" ] || {
  err "Origin cert belum ada di $CERT / $KEY. Buat di Cloudflare -> SSL/TLS -> Origin Server dulu."; exit 1;
}

# --- Tentukan folder tenant sebenarnya (untuk alias /admin/assets) ---
# Prioritas: /var/www/$NAME. Jika tidak ada, cari folder yang .env-nya
# memuat APP_URL yang cocok dengan DOMAIN.
TENANT_DIR=""
if [ -d "/var/www/${NAME}/backend" ]; then
  TENANT_DIR="/var/www/${NAME}"
else
  warn "/var/www/${NAME} tidak ada; mencari folder tenant untuk ${DOMAIN}..."
  while IFS= read -r envf; do
    if grep -qE "^APP_URL=\"?https?://${DOMAIN}/?\"?$" "$envf" 2>/dev/null; then
      TENANT_DIR="$(cd "$(dirname "$envf")/.." && pwd)"
      break
    fi
  done < <(sudo find /var/www -maxdepth 3 -name .env -path '*/backend/.env' 2>/dev/null)
fi

if [ -n "$TENANT_DIR" ]; then
  ASSETS_PATH="${TENANT_DIR}/backend/public/assets/"
  info "Folder tenant: ${TENANT_DIR}"
else
  ASSETS_PATH="/var/www/${NAME}/backend/public/assets/"
  warn "Folder tenant tidak terdeteksi otomatis; alias memakai ${ASSETS_PATH} (cek manual bila aset 404)."
fi

# --- Nonaktifkan config LAIN yang memakai server_name DOMAIN sama ---
info "Memeriksa config Nginx yang bentrok untuk ${DOMAIN}..."
while IFS= read -r conf; do
  [ -z "$conf" ] && continue
  base="$(basename "$conf")"
  # Lewati file target kita sendiri.
  [ "$base" = "$NAME" ] && continue
  # Hanya proses jika benar-benar mendeklarasikan server_name DOMAIN ini.
  if sudo grep -qE "server_name[^;]*\b${DOMAIN}\b" "$conf" 2>/dev/null; then
    if [ -L "$SITES_ENABLED/$base" ] || [ -f "$SITES_ENABLED/$base" ]; then
      warn "Menonaktifkan config bentrok: $base"
      sudo rm -f "$SITES_ENABLED/$base"
    fi
  fi
done < <(sudo find "$SITES_ENABLED" -maxdepth 1 -mindepth 1 2>/dev/null)

# --- Tulis config HTTPS (Origin Cert) ---
info "Menulis config Nginx ${SITES_AVAILABLE}/${NAME}..."
sudo tee "${SITES_AVAILABLE}/${NAME}" >/dev/null <<NGINX
server {
    listen 80;
    listen [::]:80;
    server_name ${DOMAIN};
    return 301 https://\$host\$request_uri;
}

server {
    listen 443 ssl;
    listen [::]:443 ssl;
    server_name ${DOMAIN};

    ssl_certificate     ${CERT};
    ssl_certificate_key ${KEY};

    client_max_body_size 20M;

    gzip on;
    gzip_comp_level 5;
    gzip_min_length 1024;
    gzip_proxied any;
    gzip_types text/plain text/css application/javascript application/json image/svg+xml application/xml;

    # Aset panel dilayani langsung oleh Nginx (offload Node), cache 1 tahun.
    location /admin/assets/ {
        alias ${ASSETS_PATH};
        access_log off;
        expires 1y;
        add_header Cache-Control "public, immutable";
        try_files \$uri =404;
    }

    location / {
        proxy_pass http://127.0.0.1:${PORT};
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

sudo ln -sf "${SITES_AVAILABLE}/${NAME}" "${SITES_ENABLED}/${NAME}"

info "Test & reload Nginx..."
sudo nginx -t
sudo systemctl reload nginx

echo
info "HTTPS aktif untuk ${DOMAIN} via Cloudflare Origin Cert (proxy -> 127.0.0.1:${PORT})."
echo "  Verifikasi : curl -sI https://${DOMAIN}/up"
echo "  Panel      : https://${DOMAIN}/admin"
