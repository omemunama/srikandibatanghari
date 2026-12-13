# Daftar Periksa Peluncuran: srikandibatanghari.co.id

Untuk pemilik dan asisten. **[Pemilik]** = hanya pemilik yang bisa (akun, pembayaran, login, kredensial, keputusan). **[Asisten]** = asisten menjalankan atau menyiapkan, pemilik cukup menyetujui. Kerjakan berurutan; centang `[x]` setelah hasilnya sesuai "Harapan". Semua perintah `pnpm exec wrangler ...` dijalankan dari `apps/web` setelah `wrangler login` (akun `srikandibatangharidev@gmail.com`; periksa dengan `pnpm exec wrangler whoami`).

Dokumen terkait: `docs/poc-report.md` (hasil POC, "Tindak lanjut Task 22"), `docs/security-checklist.md` (bagian 4), `docs/content-review.md` (konten), `scripts/smoke.sh`.

Aturan keras: tidak ada `--force` pada seed, tidak ada email admin, secret, atau Client Secret yang ditulis di repo atau chat; `r2.dev` dan domain kustom tidak pernah dipasang pada `sbi-backups`.

## 0. Keputusan di muka

- [ ] **[Pemilik]** Workers **Paid** (US$5/bulan): POC mengukur CPU p95 sekitar 40 ms per halaman, di atas batas 10 ms paket Free. Rekomendasi: Paid. Dasbor: Workers & Pages, Plans.
- [ ] **[Pemilik]** Database: **buat baru `sbi-db` (rekomendasi)** atau pakai ulang `sbi-db-poc`. `sbi-db-poc` berisi seed lama dengan semua item berstatus **Published**, tagline lama, dan entri audit `seed@content.local`; seed ulang tidak menimpanya (jenis daftar yang sudah punya baris dilewati; Pengaturan dan Tentang Kami hanya ditulis sekali). Bila tetap dipakai ulang: ubah semua item kembali ke Draft dan perbarui Tagline di admin (Pengaturan Perusahaan).
- [ ] **[Pemilik + Asisten]** Letak id Cloudflare nyata: **rekomendasi: tulis langsung di `apps/web/wrangler.jsonc` dan commit** (id D1 bukan rahasia; tanpa berkas tersembunyi, deploy bisa diulang dari repo). Alternatif: overlay yang diabaikan git seperti POC (`wrangler.poc.jsonc`), tetapi id hilang bila mesin berganti. Saat ini repo masih berisi placeholder (`00000000-0000-0000-0000-000000000000`); ini keputusan pemilik dan lead.
- [ ] **[Pemilik]** Siapkan daftar email Google admin (tidak diasumsikan; hanya dipakai di langkah 5).

## 1. Akun Cloudflare: R2 dan paket

- [ ] **[Pemilik]** Dasbor Cloudflare, Storage & databases, **R2**: aktifkan (minta metode pembayaran). Tanpa ini perintah R2 gagal dengan kode 10042.
- [ ] **[Pemilik]** Upgrade ke Workers Paid (butir 0).
- [ ] **[Asisten]** Periksa: `pnpm exec wrangler r2 bucket list`. Harapan: daftar (boleh kosong), bukan galat 10042.

## 2. DNS lama dan email (SEBELUM nameserver dipindah)

- [ ] **[Pemilik]** Di Rumahweb (panel domain, DNS/Zone Editor): ekspor atau foto-layar **semua** record, terutama **MX, TXT (SPF, DKIM, DMARC, verifikasi), CNAME mail/autodiscover**, dan A/AAAA situs lama. Simpan di luar repo.
- [ ] **[Pemilik]** Catat: apakah domain dipakai email (kotak surat di Rumahweb atau Google Workspace), situs lama, atau layanan lain? Hasil ditulis di bawah (jangan isi alamat email di repo):
  - Email aktif: ya / tidak. Layanan: ______
  - Situs lama di apex/www: ya / tidak.
- [ ] **[Pemilik]** Kirim satu email uji masuk dan satu keluar sekarang, sebagai pembanding.

## 3. Zona Cloudflare dan nameserver

- [ ] **[Pemilik]** Dasbor: Add a domain, `srikandibatanghari.co.id`, paket Free. Cloudflare memindai record; **bandingkan satu per satu dengan ekspor langkah 2** dan tambahkan yang kurang. MX dan record host email (mis. `mail`) harus **DNS only** (awan abu-abu), bukan proxied. Catat dua nameserver yang diberikan.
- [ ] **[Pemilik]** Hapus A/AAAA/CNAME **apex dan `www`** yang menunjuk situs lama (jangan sentuh MX/TXT); domain kustom Worker tidak bisa dipasang bila sudah ada record bentrok.
- [ ] **[Pemilik]** Di Rumahweb, ganti nameserver ke dua nameserver Cloudflare. Tunggu status zona **Active** (menit sampai 24 jam).
- [ ] **[Pemilik]** Kirim ulang email uji masuk dan keluar. Harapan: tetap berjalan. Bila gagal: periksa MX/TXT dan awan abu-abu sebelum lanjut.
- [ ] **[Pemilik]** Zona, SSL/TLS: mode **Full (strict)**; Edge Certificates: **Always Use HTTPS** aktif, **Minimum TLS 1.2**. Jangan aktifkan HSTS preload.
- [ ] **[Asisten]** Catat **Zone ID** (dasbor, Overview, kolom kanan) untuk langkah 4.

## 4. Sumber daya Cloudflare (sebelum deploy pertama)

- [ ] **[Asisten]** Bucket cadangan **tanpa akses publik apa pun**: `pnpm exec wrangler r2 bucket create sbi-backups`. Harapan: `Created bucket 'sbi-backups'`. Jangan jalankan `domain add` atau `dev-url enable` padanya.
- [ ] **[Asisten]** Bucket media: `pnpm exec wrangler r2 bucket create sbi-media`.
- [ ] **[Asisten]** Domain media (butuh zona Active): `pnpm exec wrangler r2 bucket domain add sbi-media --domain media.srikandibatanghari.co.id --zone-id <ZONE_ID> --min-tls 1.2`. Lalu pastikan `r2.dev` mati: `pnpm exec wrangler r2 bucket dev-url get sbi-media` (harapan: disabled; bila tidak, `... dev-url disable sbi-media`). Periksa juga `sbi-backups`: `dev-url get sbi-backups` harus disabled.
- [ ] **[Asisten]** Database: `pnpm exec wrangler d1 create sbi-db --location apac`. Salin `database_id` dari keluarannya.
- [ ] **[Asisten]** Time Travel: `pnpm exec wrangler d1 time-travel info sbi-db`. Harapan: menampilkan bookmark saat ini (aktif otomatis; retensi 7 hari). Catat tanggalnya.

## 5. Konfigurasi di repo (cabang rilis; menyentuh `apps/web/wrangler.jsonc`)

- [ ] **[Asisten]** Isi `database_id` dengan id nyata (butir 0). Tambahkan, bukan rahasia:

  ```jsonc
  "vars": {
    "APP_ORIGIN": "https://srikandibatanghari.co.id",
    "MEDIA_BASE_URL": "https://media.srikandibatanghari.co.id"
  },
  "routes": [
    { "pattern": "srikandibatanghari.co.id", "custom_domain": true },
    { "pattern": "www.srikandibatanghari.co.id", "custom_domain": true }
  ]
  ```

  `www` hanya dialihkan 301 ke apex oleh `applyHostPolicy`. **Tahap pertama biarkan `workers_dev` menyala** (bawaan) untuk jaring pengaman; dimatikan di langkah 9. Selama menyala: `APP_ORIGIN` tetap domain produksi sehingga canonical, hreflang, dan sitemap di alamat workers.dev menunjuk ke domain produksi, `robots.txt` di sana `Disallow: /`, dan header `noindex` tetap dikirim. Admin dan login **hanya berfungsi di domain produksi** (cek Origin dan cookie dikunci ke `APP_ORIGIN`); jangan menguji login di workers.dev.
- [ ] **[Asisten]** `pnpm install --frozen-lockfile && pnpm audit && pnpm test && pnpm build`. Harapan: semua hijau (1047+ tes), build selesai. Lalu `grep -E 'custom_domain|APP_ORIGIN|MEDIA_BASE_URL|database_id' apps/web/dist/server/wrangler.json`: ketiganya ikut terbawa, `database_id` bukan angka nol.
- [ ] **[Asisten]** Commit konfigurasi (pesan mis. `chore(deploy): production ids and custom domains`).

## 6. Migrasi dan seed D1 remote

Urutan: migrasi dulu, baru seed. **Jangan pernah `--force`.** Seed menulis item daftar sebagai **Draft** (tidak terlihat publik), tetapi **Pengaturan Perusahaan dan Tentang Kami langsung tayang** begitu situs hidup (tanpa status draf).

- [ ] **[Asisten]** `pnpm exec wrangler d1 migrations apply DB --remote`. Harapan: `0000_init.sql` berstatus applied (konfirmasi `y`).
- [ ] **[Asisten]** Seed remote (hanya pada database yang masih kosong; SQL tidak idempotent). Prosedur lengkap dan catatan `unistr` ada di komentar atas `packages/core/scripts/seed-sql.ts`. Ringkasnya, dari akar repo:

  ```text
  SCRATCH=$(mktemp -d)
  (cd apps/web && pnpm exec wrangler d1 migrations apply DB --local --persist-to "$SCRATCH" --config wrangler.jsonc)
  pnpm --filter @sbi/core db:seed:sql "$SCRATCH/v3"
  # ekspor tiap tabel ke seed.sql dengan sqlite3 (urutan induk sebelum anak), ganti unistr(...) dengan ' || char(10) || '
  (cd apps/web && pnpm exec wrangler d1 execute DB --remote --file "$SCRATCH/seed.sql")
  ```

  Harapan: tanpa galat. Cek: `pnpm exec wrangler d1 execute DB --remote --command "select status, count(*) from service group by status"` menunjukkan 3 baris `draft`.
- [ ] **[Asisten]** Bila database dipakai ulang atau seed diulang: hanya jenis daftar yang kosong yang terisi; Pengaturan/Tentang Kami tidak ditimpa. Tagline produksi disunting di admin bila seed terdahulu memakai teks lama.
- [ ] **[Asisten]** Foto tidak ikut seed: diunggah lewat admin (langkah 8), karena butuh R2 aktif.

## 7. Login Google dan secrets

- [ ] **[Pemilik]** Google Cloud Console (akun `srikandibatangharidev@gmail.com`), APIs & Services, Credentials: buat **OAuth client ID** tipe Web application **khusus production**, terpisah dari klien lokal. Authorized redirect URI: **`https://srikandibatanghari.co.id/api/auth/google/callback`** (persis, tanpa garis miring akhir). Simpan Client ID dan Client Secret di pengelola kata sandi.
- [ ] **[Pemilik]** Atur secrets (perintah meminta nilai di terminal; tidak masuk riwayat atau repo). Dijalankan setelah Worker ada, jadi lakukan sesudah deploy pertama (langkah 8) bila `secret put` menolak Worker yang belum ada:

  ```text
  pnpm exec wrangler secret put GOOGLE_CLIENT_ID
  pnpm exec wrangler secret put GOOGLE_CLIENT_SECRET
  pnpm exec wrangler secret put ADMIN_EMAILS     # email dipisah koma, mis. a@gmail.com,b@gmail.com
  ```

  Harapan: `Success! Uploaded secret ...`. Tanpa `GOOGLE_CLIENT_ID` atau `GOOGLE_CLIENT_SECRET`, `/api/auth/google` menjawab **503** `{"error":{"code":"oauth_not_configured"}}` (gagal keras, tanpa cookie); tanpa `ADMIN_EMAILS` tidak ada yang bisa masuk (gagal tertutup, `?error=forbidden`).
- [ ] **[Asisten]** Setelah ketiganya terpasang: `curl -s -o /dev/null -w '%{http_code} %{redirect_url}\n' https://srikandibatanghari.co.id/api/auth/google`. Harapan: `302 https://accounts.google.com/...` dengan `client_id=` berisi ID asli (bukan 503, bukan `undefined`).

## 8. Deploy dan verifikasi

- [ ] **[Asisten]** `pnpm build`, lalu di `apps/web`: `pnpm exec wrangler deploy`. Harapan: nama Worker `srikandibatanghari`, dua custom domain terpasang. Bila `deploy` tidak memakai konfigurasi hasil build, tambahkan `--config dist/server/wrangler.json`. Setelah deploy pertama selesaikan secrets (langkah 7) bila belum.
- [ ] **[Asisten]** Smoke test. Item seed masih Draft, jadi slug draf bawaan (`sewa-tongkang-dan-transportasi-sungai`) harus 404: `bash scripts/smoke.sh https://srikandibatanghari.co.id`. Harapan: baris terakhir `ALL OK`. (Bila layanan itu sudah dipublikasikan, beri slug lain yang masih Draft sebagai argumen kedua.)
- [ ] **[Asisten]** Header dan domain:
  - `curl -sI https://srikandibatanghari.co.id/ | grep -i x-robots-tag` → **tanpa keluaran** (tidak ada `noindex` di domain utama).
  - `curl -sI https://srikandibatanghari.co.id/ | grep -iE 'strict-transport|content-security'` → HSTS dan CSP ada; sama untuk `/admin/`.
  - `curl -sI https://www.srikandibatanghari.co.id/layanan?a=1` → `301`, `location: https://srikandibatanghari.co.id/layanan?a=1`.
  - `curl -s https://srikandibatanghari.co.id/robots.txt` → memuat `Disallow: /admin`, `Disallow: /api`, dan `Sitemap: https://srikandibatanghari.co.id/sitemap.xml` (bukan `Disallow: /`).
  - `curl -s https://srikandibatanghari.co.id/sitemap.xml | grep -c workers.dev` → `0`; `curl -s https://srikandibatanghari.co.id/ | grep -o '<link[^>]*hreflang[^>]*>'` → semua `href` berawalan `https://srikandibatanghari.co.id`.
  - Buka `/`, `/en/`, `/admin/` dengan konsol peramban terbuka: tanpa pelanggaran CSP.
- [ ] **[Pemilik]** Login: buka `https://srikandibatanghari.co.id/admin/`, masuk dengan email di allowlist. Harapan: masuk ke dasbor. Coba satu akun Google lain: harapan kembali ke login dengan pesan ditolak (`?error=forbidden`), tanpa sesi.
- [ ] **[Pemilik + Asisten]** Media: unggah satu foto di admin (Galeri). Salin URL gambar; harapan berawalan `https://media.srikandibatanghari.co.id/media/...`. `curl -sI <url>` → `200`, `content-type: image/...`, `x-content-type-options: nosniff`. Bukti tanpa Worker: jalankan `pnpm exec wrangler tail srikandibatanghari` di terminal lain, buka URL gambar itu; **tidak muncul** kejadian untuk permintaannya. Hapus foto uji bila bukan konten sebenarnya.
- [ ] **[Asisten]** Cadangan: tunggu cron pertama (Minggu 19:00 UTC; tidak ada pemicu manual yang diuji), lalu `pnpm exec wrangler r2 object get sbi-backups/backups/<YYYY-MM-DD>.json --remote --file /tmp/backup.json` dan periksa `rowCounts` di berkas itu cocok dengan isi D1.
- [ ] **[Asisten]** Pengukuran ulang CPU produksi setelah Paid aktif dan foto terpasang (`wrangler tail --format json`, cara di `docs/poc-report.md`).

## 9. Penguncian setelah tayang

- [ ] **[Asisten]** Matikan alamat workers.dev: tambahkan `"workers_dev": false` di `apps/web/wrangler.jsonc`, `pnpm build`, `pnpm exec wrangler deploy`. Harapan: `https://srikandibatanghari.<subdomain>.workers.dev/` tidak lagi menjawab. Commit.
- [ ] **[Pemilik + Asisten]** WAF/rate limit Cloudflare di zona (Security, WAF, Rate limiting rules): aturan untuk `URI Path` diawali `/api/auth/`, mis. 20 permintaan per 10 detik per IP, aksi Block. Alasan: pembatas bawaan aplikasi (10 per menit per IP, tabel `rate_limit` di D1) menulis ke D1 pada setiap permintaan, jadi banjir permintaan bisa menghabiskan kuota tulis D1; WAF menahannya sebelum Worker. Batas angka mengikuti paket.
- [ ] **[Pemilik]** Pantau: Worker, Observability atau `wrangler tail` seminggu pertama; Cloudflare, Analytics.
- Yang sudah ada di kode: cron cadangan mingguan (Minggu 19:00 UTC = Senin 02:00 WIB, 8 berkas terbaru disimpan, galat membuat cron tercatat gagal); sesi admin kedaluwarsa dihapus saat login berikutnya. **Yang belum ada:** pemangkasan baris `rate_limit` (satu baris per kunci IP, tumbuh pelan, tidak ikut cadangan; tidak urgen, catat sebagai tugas lanjutan).

## 10. Konten dan tayang

- [ ] **[Pemilik]** Tinjau seluruh teks di `docs/content-review.md` (bagian 1: ejaan nama, izin klien, email domain sendiri; bagian 3: semua teks draf; terjemahan English) langsung di admin, dan sunting yang perlu. Periksa **Pengaturan Perusahaan** dan **Tentang Kami** (sudah tayang): tagline, SEO ID dan EN, WhatsApp, email.
- [ ] **[Pemilik]** Unggah foto asli (Galeri, Armada, Layanan, logo klien bila ada) lewat admin. Foto 6 dikonfirmasi milik perusahaan sebelum dipajang.
- [ ] **[Pemilik]** Cek "siap tayang" (spec bagian 5.3): nama, tagline, logo, kontak (WhatsApp dan email), tiga layanan, daftar armada, area layanan, dan klien terisi dalam Bahasa Indonesia dan disetujui. Klien tayang **hanya** bila klien mengizinkan. Bagian yang masih kosong (alamat, telepon, tahun berdiri, legalitas) otomatis tersembunyi.
- [ ] **[Pemilik]** **Publish** item yang disetujui (satu per satu di admin). Item yang belum jelas tetap Draft.
- [ ] **[Asisten]** Ulangi `bash scripts/smoke.sh https://srikandibatanghari.co.id <slug-yang-masih-draft>` setelah publish. Harapan: `ALL OK`.
- [ ] **[Pemilik]** Uji di **ponsel nyata** (Android dan iPhone bila ada) lewat jaringan seluler: `/`, `/en/`, animasi mulus (kriteria POC 7), tombol WhatsApp membuka `wa.me` dengan nomor benar, email, galeri.
- [ ] **[Asisten]** Lighthouse mobile (Chrome DevTools) pada `/` dan satu halaman layanan; catat skor Performance, SEO, Accessibility. Harapan SEO dan Accessibility tinggi; temuan dicatat sebagai tugas lanjutan, bukan penghambat tayang kecuali berat.
- [ ] **[Pemilik]** Daftarkan situs di Google Search Console (verifikasi lewat TXT DNS di Cloudflare) dan kirim `https://srikandibatanghari.co.id/sitemap.xml`.

## 11. Penutupan

- [ ] **[Asisten]** Perbarui `docs/poc-report.md` kriteria 5 dan 9 (login Google dan media) dengan hasil langkah 8, dan `docs/security-checklist.md` bagian 4 (centang).
- [ ] **[Asisten]** Tag rilis awal setelah semua di atas hijau: `git tag -a v1.0.0 -m "Rilis awal srikandibatanghari.co.id"`. Dorong ke remote hanya atas persetujuan pemilik.
- [ ] **[Pemilik]** Hapus sumber daya POC bila sudah tidak dipakai (menghapus data, tidak bisa dibatalkan): `pnpm exec wrangler delete --config wrangler.poc.jsonc` dan `pnpm exec wrangler d1 delete sbi-db-poc` (cara lengkap di `docs/poc-report.md`, "Cara membongkar").
- [ ] **[Pemilik]** Jadwalkan **latihan pemulihan** (sekali, lalu tiap triwulan): unduh cadangan terbaru (`r2 object get ... --remote`), pastikan `rowCounts` masuk akal, dan latih pemulihan ke database uji (bukan produksi). Catatan: **belum ada skrip pemulihan dari JSON**; jalur utama pemulihan dalam 7 hari adalah D1 Time Travel (`wrangler d1 time-travel restore sbi-db --timestamp=<RFC3339>`; catat bookmark dari `info` sebelum memulihkan). Berkas JSON adalah cadangan lapis kedua dan perlu skrip impor bila dibutuhkan.

## Bila ada yang gagal

| Gejala | Periksa |
|---|---|
| Gambar tidak tampil di situs, konsol berisi pelanggaran CSP `img-src` | `MEDIA_BASE_URL` salah atau kosong; harus `https://media.srikandibatanghari.co.id` |
| `/api/auth/google` 503 | secret Google belum terpasang (langkah 7) |
| Login balik ke `?error=forbidden` | email belum di `ADMIN_EMAILS` atau belum terverifikasi di Google |
| Login menolak atau POST admin 403 | `APP_ORIGIN` tidak sama dengan alamat yang dibuka (mis. workers.dev, atau `www`) |
| Situs 500, robots 500 | `APP_ORIGIN` kosong di produksi |
| Email mati setelah pindah nameserver | MX/TXT belum disalin ke Cloudflare, atau record host email masih proxied |
| `domain add` atau deploy menolak domain | record A/AAAA/CNAME lama masih ada di apex atau `www`, atau zona belum Active |
