# Daftar Periksa Peluncuran: srikandibatanghari.co.id

Untuk pemilik dan asisten. **[Pemilik]** = hanya pemilik yang bisa (akun, pembayaran, login, kredensial, keputusan). **[Asisten]** = asisten menjalankan atau menyiapkan, pemilik cukup menyetujui. Kerjakan berurutan; centang `[x]` setelah hasilnya sesuai "Harapan". Semua perintah `pnpm exec wrangler ...` dijalankan dari `apps/web` setelah `wrangler login` (dengan akun Google proyek; periksa dengan `pnpm exec wrangler whoami`).

Dokumen terkait: `docs/poc-report.md` (hasil POC, "Tindak lanjut Task 22"), `docs/security-checklist.md` (bagian 4), `docs/content-review.md` (konten), `scripts/smoke.sh`.

Aturan keras: tidak ada `--force` pada seed, tidak ada email admin, secret, atau Client Secret yang ditulis di repo atau chat; `r2.dev` dan domain kustom tidak pernah dipasang pada `sbi-backups`.

## 0. Keputusan di muka

- [x] **[Pemilik]** Gunakan **Workers Free**, sesuai koreksi pemilik pada 15 Desember 2026. Zona domain juga memakai paket Free. Tidak ada langkah upgrade Workers. Hasil POC CPU lama masih perlu ditindaklanjuti dengan pengukuran ulang dan optimasi sebelum release.
- [x] **[Pemilik]** Database produksi baru `sbi-db` dibuat terpisah dari `sbi-db-poc` pada 15 Desember 2026.
- [x] **[Asisten]** ID D1 nyata dipasang di `apps/web/wrangler.jsonc`. Commit konfigurasi masih menunggu langkah 5.
- [ ] **[Pemilik]** Siapkan daftar email Google admin (tidak diasumsikan; hanya dipakai di langkah 7b).

## 1. Akun Cloudflare: R2 dan paket

- [x] **[Pemilik]** R2 aktif; dasbor menampilkan `sbi-media` dan `sbi-backups` pada 15 Desember 2026.
- [ ] **[Pemilik]** Pastikan paket akun tetap **Workers Free** di Workers & Pages, Plans. Aktivasi R2 terpisah dari paket Workers; penggunaan R2 mengikuti kuota dan tarifnya sendiri.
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
- [x] **[Pemilik]** Nameserver Rumahweb diganti ke `derek.ns.cloudflare.com` dan `tessa.ns.cloudflare.com`; dasbor Cloudflare menampilkan "Your domain is now protected by Cloudflare" pada 15 Desember 2026.
- [ ] **[Pemilik]** Kirim ulang email uji masuk dan keluar. Harapan: tetap berjalan. Bila gagal: periksa MX/TXT dan awan abu-abu sebelum lanjut.
- [ ] **[Pemilik]** Zona, SSL/TLS: mode **Full (strict)**; Edge Certificates: **Always Use HTTPS** aktif, **Minimum TLS 1.2**. Jangan aktifkan HSTS preload.
- [x] **[Asisten]** Zone ID diperoleh dari pengaturan custom domain R2 dan diverifikasi lewat Wrangler.

## 4. Sumber daya Cloudflare (sebelum deploy pertama)

- [ ] **[Asisten]** Bucket cadangan **tanpa akses publik apa pun**: `pnpm exec wrangler r2 bucket create sbi-backups`. Harapan: `Created bucket 'sbi-backups'`. Jangan jalankan `domain add` atau `dev-url enable` padanya.
- [x] **[Asisten]** Bucket `sbi-media` tersedia; 9 objek awal telah diunggah.
- [x] **[Pemilik + Asisten]** `media.srikandibatanghari.co.id` terhubung ke `sbi-media`, status Active dan akses Enabled (15 Desember 2026). Minimum TLS dinaikkan ke 1.2; `r2.dev` pada `sbi-media` dan `sbi-backups` terverifikasi disabled. Satu foto teruji 200 `image/jpeg` lewat HTTPS.
- [x] **[Asisten]** Database `sbi-db` tersedia; ID sudah diverifikasi lewat Wrangler dan dicatat di konfigurasi produksi.
- [x] **[Asisten]** Time Travel `sbi-db` aktif; bookmark saat ini terverifikasi lewat Wrangler pada 15 Desember 2026 (retensi 7 hari di paket Free).

## 5. Konfigurasi di repo (cabang rilis; menyentuh `apps/web/wrangler.jsonc`)

- [ ] **[Asisten]** Isi `database_id` dengan id nyata (butir 0). Tambahkan, bukan rahasia:

  ```jsonc
  "workers_dev": true,
  "vars": {
    "APP_ORIGIN": "https://srikandibatanghari.co.id",
    "MEDIA_BASE_URL": "https://media.srikandibatanghari.co.id"
  },
  "routes": [
    { "pattern": "srikandibatanghari.co.id", "custom_domain": true },
    { "pattern": "www.srikandibatanghari.co.id", "custom_domain": true }
  ]
  ```

  `www` hanya dialihkan 301 ke apex oleh `applyHostPolicy`. **`"workers_dev": true` harus ditulis eksplisit**: bila `routes` ada dan `workers_dev` tidak ditulis, Wrangler memakai bawaan `false` dan alamat workers.dev mati pada deploy pertama, sehingga jaring pengaman tidak ada. Nilainya dibalik ke `false` di langkah 9. Selama `true`: `APP_ORIGIN` tetap domain produksi sehingga canonical, hreflang, dan sitemap di alamat workers.dev menunjuk ke domain produksi, `robots.txt` di sana `Disallow: /`, dan header `noindex` tetap dikirim. Admin dan login **hanya berfungsi di domain produksi** (cek Origin dan cookie dikunci ke `APP_ORIGIN`); jangan menguji login di workers.dev.
- [x] **[Asisten]** `pnpm audit` bersih, 1.116 tes lulus, build dan `wrangler deploy --dry-run` berhasil (15 Desember 2026). Domain, URL media, dan ID D1 ikut dalam hasil build. `pnpm install --frozen-lockfile` tidak diulang karena lockfile tidak berubah.
- [ ] **[Asisten]** Commit konfigurasi (pesan mis. `chore(deploy): production ids and custom domains`).

## 6. Migrasi dan seed D1 remote

Urutan: migrasi dulu, baru seed. **Jangan pernah `--force`.** Seed menulis item daftar sebagai **Draft** (tidak terlihat publik), tetapi **Pengaturan Perusahaan dan Tentang Kami langsung tayang** begitu situs hidup (tanpa status draf).

- [x] **[Pemilik]** Migrasi `0000_init.sql` diterapkan ke `sbi-db`; `migrations list` menunjukkan tidak ada migrasi tersisa.
- [x] **[Asisten]** SQL awal dibuat di database lokal sementara dan diimpor satu kali ke database produksi yang kosong. Semua item daftar diverifikasi berstatus `draft`.

  ```text
  SCRATCH=$(mktemp -d)
  (cd apps/web && pnpm exec wrangler d1 migrations apply DB --local --persist-to "$SCRATCH" --config wrangler.jsonc)
  pnpm --filter @sbi/core db:seed:sql "$SCRATCH/v3" "$SCRATCH/seed.sql"
  (cd apps/web && pnpm exec wrangler d1 execute DB --remote --file "$SCRATCH/seed.sql")
  ```

  Harapan: tanpa galat. Cek: `pnpm exec wrangler d1 execute DB --remote --command "select status, count(*) from service group by status"` menunjukkan 3 baris `draft`.
- [ ] **[Asisten]** Bila database produksi sudah berisi data, lewati impor SQL. Periksa konten, tagline, serta status terbit di admin. Perilaku melewati jenis yang sudah terisi hanya berlaku saat menjalankan layanan seed secara langsung.
- [x] **[Asisten]** Foto dan logo diisi terpisah setelah seed teks. Terverifikasi: 9 baris media, 5 galeri draf, 3 layanan dan 2 armada memiliki foto, serta logo terpasang. **Jangan diulang setelah pemilik mengubah foto di admin**: ulangan memasang kembali foto yang sudah dikosongkan pemilik dan membuat ulang 5 draf Galeri bila semua item Galeri dihapus. Dari akar repo:

  ```text
  bash scripts/prepare-assets.sh                     # mengisi .local-assets/ dari folder assets/
  pnpm --filter @sbi/core db:seed:media:remote       # dry run (bawaan): hanya mencetak rencana, tidak menyentuh remote
  pnpm --filter @sbi/core db:seed:media:remote -- --apply --bucket sbi-media --database sbi-db --config <file config>
  ```

  Skrip mengunggah 9 objek (8 foto + logo) ke R2 dan menambah baris `media`. Skrip lalu menautkan foto ke Layanan (3), Armada (2), logo Pengaturan, dan membuat 5 item Galeri **Draft** (hanya bila Galeri masih kosong). Tautan hanya mengisi kolom yang masih kosong, jadi foto yang sudah dipilih pemilik di admin tidak ditimpa; baris yang sudah ada dicetak `already present`. `<file config>` adalah file konfigurasi yang memuat `database_id` asli (`apps/web/wrangler.jsonc` bila id asli sudah dikomit, selain itu overlay Anda). Harapan akhir: `media 9, gallery_item 5, services with photo 3, fleet items with photo 2, logo set 1`. Foto bisa diganti atau dihapus kapan saja lewat admin; foto baru dari skrip tampil di situs setelah `MEDIA_BASE_URL` terpasang (langkah 4-5) dan item Galeri dipublikasikan pemilik di langkah 10. Jangan jalankan terhadap `sbi-backups`; skrip menolaknya.

## 7. Klien OAuth Google (7a, sebelum deploy)

- [x] **[Pemilik]** OAuth client tipe Web application khusus produksi dibuat pada 15 Desember 2026. Redirect URI yang diinstruksikan: **`https://srikandibatanghari.co.id/api/auth/google/callback`**. URI dan pengaturan client perlu diverifikasi sebelum uji login; Client ID dan Client Secret disimpan pribadi, lalu dipasang di langkah 8.


## 8. Deploy pertama, secrets (7b), dan verifikasi

- [x] **[Asisten]** Worker `srikandibatanghari` dideploy ke domain utama dan `www` pada 15 Desember 2026. Deploy pertama melaporkan cron invalid (`0 19 * * 0`); konfigurasi diperbaiki menjadi `0 19 * * 1` karena Cloudflare memakai 1=Sunday, lalu deploy ulang berhasil dengan kedua custom domain dan jadwal mingguan. Alamat workers.dev masih aktif dengan `noindex` sampai langkah 9.
- [x] **[Pemilik]** **7b.** Tiga secret dipasang melalui terminal dan nama `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `ADMIN_EMAILS` terverifikasi lewat `wrangler secret list` tanpa membaca nilainya:

  ```text
  pnpm exec wrangler secret put GOOGLE_CLIENT_ID
  pnpm exec wrangler secret put GOOGLE_CLIENT_SECRET
  pnpm exec wrangler secret put ADMIN_EMAILS     # alamat email dipisah koma (diberikan pemilik; tidak ditulis di repo)
  ```

  Harapan: `Success! Uploaded secret ...`. Tanpa `GOOGLE_CLIENT_ID` atau `GOOGLE_CLIENT_SECRET`, `/api/auth/google` menjawab **503** `{"error":{"code":"oauth_not_configured"}}` (gagal keras, tanpa cookie); tanpa `ADMIN_EMAILS` tidak ada yang bisa masuk (gagal tertutup, `?error=forbidden`).
- [x] **[Asisten]** `/api/auth/google` terverifikasi 302 ke `accounts.google.com`, Client ID terisi dan callback tepat `https://srikandibatanghari.co.id/api/auth/google/callback`. Login end-to-end tetap perlu diuji pemilik.
- [x] **[Asisten]** `bash scripts/smoke.sh https://srikandibatanghari.co.id --drafts` menghasilkan `ALL OK` pada 15 Desember 2026 (resolver lokal masih tertinggal; pengujian memakai DNS publik Cloudflare).
- [ ] **[Asisten]** Header dan domain (pemeriksaan HTTP otomatis lulus; konsol peramban dan beberapa header tambahan masih perlu diperiksa):
  - **Prarilis:** `PRE_RELEASE_NO_INDEX=true` membuat domain utama mengirim `X-Robots-Tag: noindex` (terverifikasi 15 Desember 2026). **Sebelum tayang final**, hapus flag ini dari `apps/web/wrangler.jsonc`, build dan deploy ulang; lalu `curl -sI https://srikandibatanghari.co.id/ | grep -i x-robots-tag` harus **tanpa keluaran**.
  - `curl -sI https://srikandibatanghari.co.id/ | grep -iE 'strict-transport|content-security'` → HSTS dan CSP ada; sama untuk `/admin/`.
  - `curl -sI "https://www.srikandibatanghari.co.id/layanan?a=1"` → `301`, `location: https://srikandibatanghari.co.id/layanan?a=1` (tanda kutip wajib di zsh).
  - `curl -s https://srikandibatanghari.co.id/robots.txt` → memuat `Disallow: /admin`, `Disallow: /api`, dan `Sitemap: https://srikandibatanghari.co.id/sitemap.xml` (bukan `Disallow: /`).
  - `curl -s https://srikandibatanghari.co.id/sitemap.xml | grep -c workers.dev` → `0`; `curl -s https://srikandibatanghari.co.id/ | grep -o '<link[^>]*hreflang[^>]*>'` → semua `href` berawalan `https://srikandibatanghari.co.id`.
  - Buka `/`, `/en/`, `/admin/` dengan konsol peramban terbuka: tanpa pelanggaran CSP.
- [ ] **[Pemilik]** Login: buka `https://srikandibatanghari.co.id/admin/`, masuk dengan email di allowlist. Harapan: masuk ke dasbor. Coba satu akun Google lain: harapan kembali ke login dengan pesan ditolak (`?error=forbidden`), tanpa sesi.
  - **Status 15 Desember 2026:** screenshot pemilik menunjukkan login dengan akun yang diizinkan berhasil dan halaman Pengaturan Perusahaan terbuka. Uji akun lain yang tidak diizinkan masih perlu dilakukan.
- [ ] **[Pemilik + Asisten]** Media: unggah satu foto di admin (Galeri). Salin URL gambar; harapan berawalan `https://media.srikandibatanghari.co.id/media/...`. `curl -sI <url>` → `200`, `content-type: image/...`, `x-content-type-options: nosniff`. Bukti tanpa Worker: jalankan `pnpm exec wrangler tail srikandibatanghari` di terminal lain, buka URL gambar itu; **tidak muncul** kejadian untuk permintaannya. Hapus foto uji bila bukan konten sebenarnya.
- [ ] **[Asisten]** Cadangan: tunggu cron pertama (Minggu 19:00 UTC; tidak ada pemicu manual yang diuji), lalu `pnpm exec wrangler r2 object get sbi-backups/backups/<YYYY-MM-DD>.json --remote --file /tmp/backup.json` dan periksa `rowCounts` di berkas itu cocok dengan isi D1.
- [ ] **[Asisten]** Pengukuran ulang CPU pada Workers Free dengan konten dan foto produksi sebelum release; cakup halaman publik, alur admin, dan cron backup. Sampel halaman publik hangat pada 15 Desember 2026: 90 HTTP 200, 85 tertangkap `wrangler tail`, seluruhnya `outcome: ok`; p95 CPU `/` 4 ms, `/en/` 5 ms, `/layanan` 5 ms, `/armada` 3 ms, `/galeri` 8 ms, dan satu detail layanan 2 ms (13–15 sampel per jalur). Pengukuran ini belum mencakup alur admin, cache dingin, atau cron backup. Target p95 CPU halaman publik < 10 ms serta tidak ada galat batas sumber daya. Jika belum terpenuhi, optimalkan dan uji ulang tanpa upgrade paket (`wrangler tail --format json`, cara di `docs/poc-report.md`).
  - **POC cache revisi 15 Desember 2026:** 78 invokasi tertangkap dari 100 request; p95 CPU `/` 6 ms dan `/en/` 8 ms, seluruh outcome `ok`. Ini belum menggantikan pengujian pada domain dan konten produksi maupun cron.

## 9. Penguncian setelah tayang

- [ ] **[Asisten]** Matikan alamat workers.dev: ubah `"workers_dev": true` menjadi `false` di `apps/web/wrangler.jsonc`, `pnpm build`, `pnpm exec wrangler deploy`. Harapan: `https://srikandibatanghari.<subdomain>.workers.dev/` tidak lagi menjawab. Commit.
- [ ] **[Pemilik + Asisten]** WAF/rate limit Cloudflare di zona (Security, WAF, Rate limiting rules): aturan untuk `URI Path` diawali `/api/auth/`, mis. 20 permintaan per 10 detik per IP, aksi Block. Alasan: pembatas bawaan aplikasi (10 per menit per IP, tabel `rate_limit` di D1) menulis ke D1 pada setiap permintaan, jadi banjir permintaan bisa menghabiskan kuota tulis D1; WAF menahannya sebelum Worker. Batas angka mengikuti paket.
- [ ] **[Pemilik]** Pantau: Worker, Observability atau `wrangler tail` seminggu pertama; Cloudflare, Analytics.
- Cron mingguan berjalan Senin 02.00 WIB dan menyimpan delapan cadangan terbaru. Jika ada suntingan CMS selama ekspor, proses mencoba sekali lagi. Jadwalkan perubahan SQL manual di luar waktu ini. Setelah ekspor berhasil, cron membersihkan sesi kedaluwarsa dan penghitung `rate_limit` berumur lebih dari 24 jam.

## 10. Konten dan tayang

- [ ] **[Pemilik]** Tinjau seluruh teks di `docs/content-review.md` (bagian 1: keputusan nama dan izin klien, email domain sendiri; bagian 3: semua teks draf; terjemahan English) langsung di admin, dan sunting yang perlu. Periksa **Pengaturan Perusahaan** dan **Tentang Kami** (sudah tayang): tagline, SEO ID dan EN, WhatsApp, email.
- [ ] **[Pemilik]** Unggah foto asli (Galeri, Armada, Layanan, logo klien bila ada) lewat admin. Foto 6 dikonfirmasi milik perusahaan sebelum dipajang.
- [ ] **[Pemilik]** Cek "siap tayang" (spec bagian 5.3): nama, tagline, logo, kontak (WhatsApp dan email), tiga layanan, daftar armada, area layanan, dan klien terisi dalam Bahasa Indonesia dan disetujui. Klien tayang **hanya** bila klien mengizinkan. Bagian yang masih kosong (alamat, telepon, tahun berdiri, legalitas) otomatis tersembunyi.
- [x] **[Pemilik]** Semua item daftar dipublikasikan lewat admin pada 15 Desember 2026. Pembacaan D1 produksi mengonfirmasi 3 layanan, 2 armada, 4 area, 3 industri, 11 klien, dan 5 foto galeri berstatus `published`, tanpa item draf.
- [x] **[Asisten]** `bash scripts/smoke.sh https://srikandibatanghari.co.id --published` menghasilkan `ALL OK` pada 15 Desember 2026: seluruh halaman daftar, tiga detail layanan dalam dua bahasa, sitemap, robots, dan health merespons sesuai harapan. Sembilan URL media unik di beranda/galeri merespons 200 dengan tipe gambar. Header halaman utama masih mengirim `X-Robots-Tag: noindex` selama prarilis.
- [ ] **[Pemilik]** Uji di **ponsel nyata** (Android dan iPhone bila ada) lewat jaringan seluler: `/`, `/en/`, animasi mulus (kriteria POC 7), tombol WhatsApp membuka `wa.me` dengan nomor benar, email, galeri.
- [ ] **[Asisten]** Lighthouse mobile (Chrome DevTools) pada `/` dan satu halaman layanan; catat skor Performance, SEO, Accessibility. Harapan SEO dan Accessibility tinggi; temuan dicatat sebagai tugas lanjutan, bukan penghambat tayang kecuali berat.
- [ ] **[Pemilik]** Daftarkan situs di Google Search Console (verifikasi lewat TXT DNS di Cloudflare) dan kirim `https://srikandibatanghari.co.id/sitemap.xml`.

## 11. Penutupan

- [ ] **[Asisten]** Perbarui `docs/poc-report.md` kriteria 5 dan 9 (login Google dan media) dengan hasil langkah 8, dan `docs/security-checklist.md` bagian 4 (centang).
- [ ] **[Asisten]** Tag rilis awal setelah semua di atas hijau: `git tag -a v1.0.0 -m "Rilis awal srikandibatanghari.co.id"`. Dorong ke remote hanya atas persetujuan pemilik.
- [ ] **[Pemilik]** Hapus sumber daya POC **hanya bila** database baru `sbi-db` dibuat di langkah 4 dan `apps/web/wrangler.jsonc` menunjuk ke id-nya. **Sebelum menghapus, konfirmasi database_id mana yang hidup di `apps/web/wrangler.jsonc`** dan bandingkan dengan `pnpm exec wrangler d1 list`: id yang dipakai produksi tidak boleh sama dengan id `sbi-db-poc`. **Bila `sbi-db-poc` dipakai ulang sebagai produksi (butir 0), LEWATI langkah ini sepenuhnya**: itu database produksi dan penghapusan tidak bisa dibatalkan. Bila aman: `pnpm exec wrangler delete --config wrangler.poc.jsonc` dan `pnpm exec wrangler d1 delete sbi-db-poc` (cara lengkap di `docs/poc-report.md`, "Cara membongkar").
- [ ] **[Pemilik]** Jadwalkan **latihan pemulihan** (sekali, lalu tiap triwulan): unduh cadangan terbaru (`r2 object get ... --remote`), pastikan `rowCounts` masuk akal, dan latih pemulihan ke database uji (bukan produksi). Catatan: **belum ada skrip pemulihan dari JSON**; jalur utama pemulihan dalam jendela retensi (7 hari pada Workers Free) adalah D1 Time Travel (`wrangler d1 time-travel restore sbi-db --timestamp=<RFC3339>`; catat bookmark dari `info` sebelum memulihkan). Berkas JSON adalah cadangan lapis kedua dan perlu skrip impor bila dibutuhkan.

## Bila ada yang gagal

| Gejala | Periksa |
|---|---|
| Gambar tidak tampil di situs, konsol berisi pelanggaran CSP `img-src` | `MEDIA_BASE_URL` salah atau kosong; harus `https://media.srikandibatanghari.co.id` |
| `/api/auth/google` 503 | secret Google belum terpasang (langkah 7b) |
| Login balik ke `?error=forbidden` | email belum di `ADMIN_EMAILS` atau belum terverifikasi di Google |
| Login menolak atau POST admin 403 | `APP_ORIGIN` tidak sama dengan alamat yang dibuka (mis. workers.dev, atau `www`) |
| Situs 500, robots 500 | `APP_ORIGIN` kosong di produksi |
| Email mati setelah pindah nameserver | MX/TXT belum disalin ke Cloudflare, atau record host email masih proxied |
| `domain add` atau deploy menolak domain | record A/AAAA/CNAME lama masih ada di apex atau `www`, atau zona belum Active |
