# Deployment Guide — Lucky Draw Panel (NestJS + Prisma + PostgreSQL)

Panduan deploy `be_luckydraw_js` dari **server Ubuntu kosong** (fresh 22.04/24.04).
Stack: NestJS (Fastify) + Prisma + PostgreSQL + Redis (cache + BullMQ) + panel React
(di-serve oleh NestJS di `/admin`).

> Ringkas alur: setup server → PostgreSQL + Redis → ambil kode → `.env` → build frontend
> → migrate + seed → build backend → PM2 → Nginx + SSL → verifikasi.

---

## 0. Login & update server

```bash
ssh root@SERVER_IP
apt update && apt upgrade -y
apt install -y git build-essential ufw
```

### Firewall (buka SSH + HTTP/HTTPS saja)
```bash
ufw allow OpenSSH
ufw allow 80
ufw allow 443
ufw enable
```

### Buat user non-root untuk aplikasi (mis. `deployer`)
```bash
adduser deployer
usermod -aG sudo deployer
# lanjut sebagian besar langkah sebagai deployer:
su - deployer
```

---

## 1. Install Node.js (via nvm), PostgreSQL, Redis, Nginx, PM2

### Node.js 20 LTS (sebagai deployer)
```bash
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.7/install.sh | bash
source ~/.nvm/nvm.sh
nvm install 24
nvm alias default 24
node -v && npm -v
npm install -g pm2
```

### PostgreSQL, Redis, Nginx, Certbot, postgresql-client (butuh sudo)
```bash
sudo apt install -y postgresql postgresql-contrib redis-server nginx certbot python3-certbot-nginx
sudo systemctl enable --now postgresql redis-server nginx
redis-cli ping   # -> PONG
```
> `postgresql-client` (menyertakan `pg_dump`) diperlukan untuk fitur **Backup** di menu Dev.

---

## 2. Buat database PostgreSQL (per grup)

Konvensi: **1 database per grup**, dinamai `luckydraw_<GROUP_CODE>` (huruf kecil, diawali
huruf). User DB dibuat **sekali** dan dipakai bersama semua grup. Ganti `aloha4d` dengan
`GROUP_CODE` grup yang kamu deploy.

```bash
sudo -u postgres psql
```
```sql
-- User dibuat sekali saja (lewati jika sudah ada):
CREATE USER luckydraw WITH PASSWORD 'PASSWORD_KUAT';

-- Database untuk grup ini:
CREATE DATABASE luckydraw_aloha4d OWNER luckydraw;
\c luckydraw_aloha4d
GRANT ALL ON SCHEMA public TO luckydraw;   -- wajib untuk PostgreSQL 15+
\q
```

> Untuk menambah grup lain nanti, ulangi hanya bagian `CREATE DATABASE luckydraw_<kode> OWNER
> luckydraw;` + grant schema (user tidak perlu dibuat lagi). Lihat section 10b (multi-tenant).
>
> Catatan: kalau `GROUP_CODE` diawali angka, kutip nama DB-nya (`CREATE DATABASE "luckydraw_4dxx"`).
> Karena sudah ada prefix `luckydraw_`, nama selalu diawali huruf — aman.

---

## 3. Ambil kode

```bash
sudo mkdir -p /var/www/luckydraw
sudo chown -R deployer:deployer /var/www/luckydraw
git clone <repo-url> /var/www/luckydraw
cd /var/www/luckydraw
```

Struktur: `backend/` (NestJS) dan `frontend/` (React).

---

## 4. Konfigurasi `.env` backend

```bash
cd /var/www/luckydraw/backend
cp .env.example .env
nano .env
```

Isi nilai penting:
```env
APP_NAME="LUCKY PANEL"
APP_ENV=production
APP_URL=https://panel.domainkamu.com
PORT=3000

# APP_KEY untuk enkripsi phone (WAJIB format base64:<32 byte>). Generate:
#   node -e "console.log('base64:'+require('crypto').randomBytes(32).toString('base64'))"
APP_KEY=base64:....

# Auth panel
JWT_SECRET=<random-panjang>          # node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
JWT_EXPIRES_IN=120m
BCRYPT_ROUNDS=12

# Database (nama DB per grup: luckydraw_<GROUP_CODE>; connection_limit penting untuk multi-tenant)
DATABASE_URL="postgresql://luckydraw:PASSWORD_KUAT@localhost:5432/luckydraw_aloha4d?schema=public&connection_limit=5"

# Redis (cache + BullMQ). Pakai REDIS_DB berbeda jika Redis dipakai app lain.
REDIS_HOST=127.0.0.1
REDIS_PORT=6379
REDIS_PASSWORD=
CACHE_PREFIX=luckydraw-cache-

# Branding
GROUP_NAME="LUCKY GROUP"
GROUP_CODE="grup1"
GROUP_PRIMARY_COLOR="#df0000"
GROUP_SECONDARY_COLOR="#ffba00"
GROUP_URL_LOGO=""
GROUP_URL_FAVICON=""

# External Node service (api_lucky_node) - untuk export & telegram
TELEGRAM_API_KEY="<sama dengan API_KEY di api_lucky_node>"
TELEGRAM_API_URL="https://api.domainkamu.com"
TELEGRAM_EXPORT_URL="https://api.domainkamu.com/send-exported"
BASE_DOMAIN_SYNC_URL="https://api.domainkamu.com/save-base-domain"

# AWS S3 / CloudFront (untuk upload asset). Kosongkan jika belum dipakai.
AWS_ACCESS_KEY_ID=
AWS_SECRET_ACCESS_KEY=
AWS_DEFAULT_REGION=ap-southeast-1
AWS_BUCKET=
AWS_URL=https://xxxxx.cloudfront.net
AWS_ASSET_DIRECTORY=lucky-assets
AWS_ACL=
```

> Penting:
> - `APP_KEY` harus base64 dari 32 byte. Jangan ganti setelah ada data kontak terenkripsi.
> - `TELEGRAM_API_KEY` harus sama dengan `API_KEY` di service `api_lucky_node`.

---

## 5. Build frontend (menghasilkan `backend/public`)

```bash
cd /var/www/luckydraw/frontend
npm install
npm run build     # emit ke ../backend/public
```

---

## 6. Backend: install, generate Prisma, migrate, seed, build

```bash
cd /var/www/luckydraw/backend
npm install
npx prisma generate
npx prisma migrate deploy      # buat tabel dari migrations
npm run seed                   # admin@gmail.com/123, dev@system.local/dev12345, roles, permissions
npm run build                  # nest build -> dist/
```

---

## 7. Jalankan dengan PM2

```bash
cd /var/www/luckydraw/backend
pm2 start ecosystem.config.js
pm2 save
pm2 startup systemd -u deployer --hp /home/deployer
# ^ jalankan baris 'sudo env ...' yang ditampilkan (sebagai user sudo) agar auto-start saat reboot

pm2 status
curl http://localhost:3000/up        # -> OK
curl http://localhost:3000/admin-api/config   # -> JSON brand
```

---

## 8. Nginx reverse proxy + SSL

Buat `/etc/nginx/sites-available/luckydraw` (ganti `server_name`):
```nginx
upstream luckydraw_panel {
    server 127.0.0.1:3000;
    keepalive 64;
}

server {
    listen 80;
    listen [::]:80;
    server_name panel.domainkamu.com;

    client_max_body_size 20M;   # upload asset + gzip contact/save

    gzip on;
    gzip_comp_level 5;
    gzip_min_length 1024;
    gzip_proxied any;
    gzip_types text/plain text/css application/javascript application/json image/svg+xml application/xml;

    # Serve built panel assets directly from disk (offload Node), cache 1 tahun.
    # Nama file ber-hash, jadi aman di-cache lama; ganti path sesuai folder proyek.
    location /admin/assets/ {
        alias /var/www/luckydraw/backend/public/assets/;
        access_log off;
        expires 1y;
        add_header Cache-Control "public, immutable";
        try_files $uri =404;
    }

    # Sisanya (API, routing /admin, index.html) -> Node.
    location / {
        proxy_pass http://luckydraw_panel;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header CF-Connecting-IP $http_cf_connecting_ip;
        proxy_read_timeout 300;
        proxy_send_timeout 300;
    }
}
```
```bash
sudo ln -sf /etc/nginx/sites-available/luckydraw /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d panel.domainkamu.com
```

---

## 9. Verifikasi

- `https://panel.domainkamu.com/` → halaman **forbidden** (403 page).
- `https://panel.domainkamu.com/admin` → halaman **login** panel.
- Login **admin@gmail.com / 123** → dashboard tampil.
- Login **dev@system.local / dev12345** → ada menu **Dev** (regenerate key + backup).
- Public API: `curl https://panel.domainkamu.com/api/prizes` → envelope JSON.

> Setelah verifikasi, ganti password default admin & dev, dan set Backend Domain di panel
> (agar tersinkron ke service export/telegram).

---

## 10. Integrasi dengan `api_lucky_node`

Panel ini memanggil service `api_lucky_node` untuk export (email/telegram) & sinkron domain.
Pastikan:
- `TELEGRAM_API_KEY` (panel) == `API_KEY` (service).
- `TELEGRAM_API_URL` / `TELEGRAM_EXPORT_URL` / `BASE_DOMAIN_SYNC_URL` menunjuk ke domain service.
- Generate telegram key dari menu **Dev** (atau `npm run telegram:generate-key`).

---

## 10b. Menjalankan banyak panel di satu server (multi-tenant)

Satu server bisa menampung banyak tenant. Pola: **1 proses per tenant** (bukan cluster),
berbagi PostgreSQL & Redis yang sama, tiap tenant punya database + `.env` + port + Nginx
server block sendiri.

Per tenant, yang dibedakan di `.env`:
```env
APP_URL=https://panel-a.domainkamu.com
PORT=3001                         # port unik per tenant
GROUP_CODE=grupA                  # otomatis memisah queue BullMQ (luckydraw-grupA)
CACHE_PREFIX=grupA-cache-         # memisah cache Redis
APP_KEY=base64:...                # unik per tenant (enkripsi phone terpisah)
JWT_SECRET=...                    # unik per tenant (sesi login terpisah)
# Batasi pool Prisma agar koneksi Postgres tidak meledak (lihat catatan di bawah)
DATABASE_URL="postgresql://luckydraw:PASS@localhost:5432/luckydraw_grupA?schema=public&connection_limit=5"
```

Buat DB + jalankan per tenant:
```bash
sudo -u postgres psql -c "CREATE DATABASE luckydraw_grupA OWNER luckydraw;"
# deploy kode (bisa 1 folder per tenant, atau symlink + .env terpisah)
cd /var/www/luckydraw-grupA/backend
npx prisma migrate deploy && npm run seed && npm run build
pm2 start ecosystem.config.js --name luckydraw-grupA
```
> `ecosystem.config.js` sudah default `instances: 1` (fork) — tepat untuk multi-tenant.

### ⚠️ Batas utama: koneksi PostgreSQL
Prisma membuka pool koneksi per proses (default `CPU*2+1`, bisa belasan). Banyak tenant ×
belasan koneksi bisa melebihi `max_connections` Postgres (default 100). Wajib salah satu:
- Set **`connection_limit=5`** (atau lebih kecil) di `DATABASE_URL` tiap tenant, **dan**
  naikkan `max_connections` (mis. 300) di `postgresql.conf`, **atau**
- Pasang **PgBouncer** (transaction pooling) dan arahkan `DATABASE_URL` ke port PgBouncer —
  cara paling scalable untuk > ~20 tenant.

### Di mana `connection_limit` dan `max_connections` diletakkan

**a) `connection_limit` → di `DATABASE_URL` (`.env` backend tiap tenant).**
Ini membatasi ukuran pool Prisma per proses. Tambahkan di query string:
```env
DATABASE_URL="postgresql://luckydraw:PASS@localhost:5432/luckydraw_grupA?schema=public&connection_limit=5"
```
Ganti angka `5` sesuai kebutuhan. Total koneksi ≈ jumlah_tenant × connection_limit.
Untuk 40 tenant × 5 = 200 koneksi.

**b) `max_connections` → di `postgresql.conf` (server Postgres, sekali saja).**
Cari lokasi file config lalu edit:
```bash
sudo -u postgres psql -c 'SHOW config_file;'
# contoh Ubuntu: /etc/postgresql/16/main/postgresql.conf
sudo nano /etc/postgresql/16/main/postgresql.conf
```
Set (contoh untuk 40 tenant di RAM 32 GB):
```conf
max_connections = 300
shared_buffers = 8GB
effective_cache_size = 20GB
work_mem = 16MB
maintenance_work_mem = 512MB
```
Lalu restart:
```bash
sudo systemctl restart postgresql
sudo -u postgres psql -c 'SHOW max_connections;'   # verifikasi -> 300
```
> Aturan aman: `max_connections` ≥ (jumlah_tenant × connection_limit) + cadangan (mis. +50 untuk admin/backup/pg_dump).

### (Opsional, disarankan untuk >20 tenant) PgBouncer

PgBouncer menjaga koneksi fisik ke Postgres tetap kecil walau banyak tenant.
```bash
sudo apt install -y pgbouncer
```
Edit `/etc/pgbouncer/pgbouncer.ini`:
```ini
[databases]
* = host=127.0.0.1 port=5432

[pgbouncer]
listen_addr = 127.0.0.1
listen_port = 6432
auth_type = md5
auth_file = /etc/pgbouncer/userlist.txt
pool_mode = transaction
max_client_conn = 2000
default_pool_size = 20
```
Buat `userlist.txt` (format: `"user" "md5<hash>"` atau plaintext untuk uji):
```
"luckydraw" "PASSWORD_KUAT"
```
Jalankan: `sudo systemctl enable --now pgbouncer`.
Lalu arahkan `DATABASE_URL` tiap tenant ke **port PgBouncer (6432)** dan matikan prepared
statements Prisma:
```env
DATABASE_URL="postgresql://luckydraw:PASS@localhost:6432/luckydraw_grupA?schema=public&pgbouncer=true&connection_limit=5"
```
> Dengan PgBouncer (pool_mode=transaction), tambahkan `pgbouncer=true` agar Prisma tidak
> memakai prepared statement yang tidak kompatibel dengan transaction pooling.

### Estimasi kapasitas (8 vCPU / 32 GB RAM)
- Nyaman: ~30–50 tenant. Maksimal (1 instance/tenant + PgBouncer + tuning): ~60–80 tenant.
- Batas yang paling cepat tercapai biasanya **koneksi PostgreSQL**, bukan RAM.
- **40 tenant**: aman dengan `connection_limit=5` + `max_connections=300` (PgBouncer opsional).

---

## 11. Update / redeploy

```bash
cd /var/www/luckydraw
git pull

# frontend (kalau ada perubahan UI)
cd frontend && npm install && npm run build

# backend
cd ../backend && npm install
npx prisma migrate deploy      # kalau ada migrasi baru
npm run build
pm2 reload ecosystem.config.js
```

---

## 12. Checklist keamanan

- [ ] Port Node (3000) tidak diekspos publik — hanya via Nginx (firewall hanya 80/443/SSH).
- [ ] `APP_ENV=production`.
- [ ] Ganti password default `admin@gmail.com` dan `dev@system.local`.
- [ ] `APP_KEY` & `JWT_SECRET` acak dan dirahasiakan; `.env` tidak masuk git.
- [ ] PostgreSQL & Redis bind ke `127.0.0.1` (default) + password DB kuat.
- [ ] SSL aktif (Certbot auto-renew: `systemctl status certbot.timer`).

---

## 13. Troubleshooting

| Gejala | Penyebab / solusi |
| --- | --- |
| `/admin` blank / 404 aset | frontend belum di-build (`backend/public` kosong) → `cd frontend && npm run build` |
| Login gagal padahal benar | seed belum jalan / DB salah → cek `DATABASE_URL`, `npm run seed` |
| Prisma error "Unable to connect" | `DATABASE_URL` salah / Postgres belum jalan / grant schema public |
| Export/telegram gagal | `TELEGRAM_API_KEY` ≠ `API_KEY` service, atau URL service salah |
| Upload asset gagal | AWS creds kosong/salah, atau bucket ACL (lihat `AWS_ACL`) |
| Backup (Dev) gagal | `pg_dump` tidak ada → `sudo apt install postgresql-client`; cek chat id |
| Redis warning versi | pakai Redis 6.2+ (Ubuntu 24.04 sudah 7.x) |
