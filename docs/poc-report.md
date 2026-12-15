# Laporan POC

Dibuat pada Task 6 (13 Des 2026). Bahan untuk **Gerbang 1**: dibahas dengan pemilik sebelum Task 7 dan seterusnya.

## Ringkasan dan keputusan

- Worker POC sudah tayang di `https://sbi-company-profile-poc.srikandibatangharidev.workers.dev` (alamat sementara, `noindex`, `robots.txt` `Disallow: /`, tidak ditautkan ke mana pun).
- **p95 waktu CPU di Workers: `/` = 40 ms, `/en/` = 34 ms** (200 request per halaman, satu request per detik). Median 13 ms. Sekitar dua pertiga request melewati 10 ms. Kriteria p95 < 10 ms **tidak terpenuhi**.
- **Keputusan terbaru, 15 Desember 2026: Workers Free**, sesuai koreksi pemilik. Rekomendasi upgrade sebelumnya tidak berlaku. Hasil pengukuran POC di bawah tetap dipertahankan; kesiapan versi terbaru pada Free belum dibuktikan dan perlu pengukuran ulang serta optimasi sebelum release.
- **Uji ulang 15 Desember 2026, build terbaru pada Worker POC:** 40 request untuk `/` dan 40 untuk `/en/` (bergantian, D1 POC dengan konten daftar terbit). Semua HTTP 200 dan `outcome: ok`. Dari `wrangler tail --format json`, p95 CPU `/` = **95 ms** (p50 19 ms, 5/40 <= 10 ms) dan `/en/` = **85 ms** (p50 19 ms, 4/40 <= 10 ms). Sampel ini belum cukup untuk menyatakan siap release pada Workers Free; perlu profil, optimasi, dan uji ulang. Media POC memakai domain R2 produksi, tetapi database POC belum memiliki foto yang ditautkan.
- **Uji cache revisi pada POC, 15 Desember 2026:** setelah `cachedPublicPage` dipasang, 50 request per bahasa (bergantian) seluruhnya menjawab HTTP 200. `wrangler tail` menangkap 78/100 invokasi (semuanya `outcome: ok`): `/` n=41, CPU p50 **2 ms**, p95 **6 ms**, 41/41 <= 10 ms; `/en/` n=37, CPU p50 **2 ms**, p95 **8 ms**, 36/37 <= 10 ms. Ini sampel halaman berulang setelah cache hangat, bukan bukti semua jalur dan cron lolos batas Free. Cache memakai `max(audit_log.id)` sebagai revisi global; unit test mencakup perubahan revisi dan pengecualian sesi/pratinjau.
- Query D1: satu round trip per halaman (satu `D1Database.batch` berisi 7 statement untuk beranda).
- Dua hal belum bisa dibuktikan di POC ini dan tetap terbuka: kriteria 5 (login Google di domain asli) dan kriteria 9 (subdomain media), serta pengujian animasi di perangkat mobile (kriteria 7). Rinciannya di tabel.
- **R2 belum aktif di akun Cloudflare** (`wrangler r2 bucket list` menjawab kode 10042, "Please enable R2 through the Cloudflare Dashboard"). Bucket `sbi-media` dan `sbi-backups` karena itu belum dibuat, dan Worker POC di-deploy tanpa binding R2. Ini tidak memengaruhi angka CPU halaman publik (halaman tidak membaca R2), tetapi pemilik perlu mengaktifkan R2 di dasbor sebelum Task 22 (lihat "Tindak lanjut Task 22").

Batas paket: [Workers Limits](https://developers.cloudflare.com/workers/platform/limits/).

## Hasil pengukuran

Metode: `wrangler tail --format json` pada Worker POC. Setiap kejadian invokasi memuat `cpuTime` dan `wallTime` (milidetik bulat, jadi resolusi 1 ms). Skrip bergantian meminta `/` dan `/en/` (masing-masing 200 kali, kira-kira satu request per detik), lalu 5 kali `/sitemap.xml` dan `/robots.txt`. Semua request berhasil (HTTP 200, `outcome: ok`). Lokasi: colo Singapura (`SIN`), database D1 dengan location hint `apac`, klien di Indonesia. Isi: seed konten awal; semua item daftar dipublikasikan di database POC supaya halaman benar-benar merender daftar (galeri kosong karena belum ada foto, jadi `/galeri` 404 sesuai desain).

| Halaman | n | min | p50 | rata-rata | p90 | **p95** | p99 | maks | request <= 10 ms |
|---|---|---|---|---|---|---|---|---|---|
| `/` (CPU, ms) | 201 | 6 | 13 | 17.8 | 33 | **40** | 88 | 92 | 69 dari 201 |
| `/en/` (CPU, ms) | 200 | 6 | 13 | 15.8 | 27 | **34** | 44 | 64 | 73 dari 200 |
| `/sitemap.xml` (CPU, ms) | 5 | 8 | 17 | 19.2 | 40 | 40 | 40 | 40 | 2 dari 5 |
| `/robots.txt` (CPU, ms) | 5 | 1 | 2 | 1.8 | 3 | 3 | 3 | 3 | 5 dari 5 |
| `/` (wall, ms) | 201 | 49 | 69 | 76.0 | 101 | 129 | 180 | 247 | - |
| `/en/` (wall, ms) | 200 | 50 | 67 | 72.2 | 93 | 109 | 128 | 148 | - |

Sampel pendukung (metode sama: `wrangler tail` pada Worker POC; setelah uji utama, 12 request `curl` per jalur dengan jeda sekitar 0,7 detik; p50 / maks CPU; sampel kecil, hanya indikatif): `/kontak` 12 / 22 ms, `/layanan` 8 / 32 ms, `/api/health` 2 / 6 ms, 404 halaman publik 4 / 14 ms, `/admin/layanan/3` (Worker meneruskan ke Static Assets) 1 / 2 ms.

- **Dingin vs hangat.** Request pertama setelah deploy: 23, 16 dan 59 ms. Selama uji (satu request per detik, isolate tetap hangat) tidak ada perbedaan yang jelas dari request pertama: lima request pertama `/` = 35, 43, 31, 43, 9 ms dan `/en/` = 27, 9, 15, 51, 21 ms. Sebaran CPU lebar bahkan saat hangat (6 sampai 92 ms), jadi ekor panjang bukan hanya cold start. Pengujian dengan lalu lintas jarang (isolate selalu dingin) tidak dilakukan.
- **Round trip D1.** Satu `D1Database.batch` per halaman: beranda menjalankan 7 statement (pengaturan, layanan, penanda keberadaan bagian, industri, armada, area, klien). Hitungan dari `wrangler d1 insights` (data D1 di sisi server, mungkin tertunda atau diagregasi): statement `settings` tercatat 401 kali, mendekati 400 kunjungan `/` dan `/en/` pada uji beban. Angka itu hanya konsisten dengan satu batch per kunjungan; ia tidak membuktikan bahwa tidak ada query lain (statement lain punya hitungan sendiri, dan kunjungan halaman lain juga menjalankan statement `settings`). Bukti satu batch yang kuat adalah tes Task 3 yang mengunci jumlah panggilan `batch` di `getHome`. Waktu eksekusi D1 per statement 0.07 sampai 0.28 ms; jumlahnya sekitar 1 ms per halaman, baris dibaca sekitar 40 per halaman. Selisih wall dan CPU (sekitar 55 ms pada median) **diduga** terutama perjalanan Worker ke D1 dan jaringan, tetapi itu inferensi: wall juga mencakup hal lain (misalnya pengiriman respons) dan komponennya tidak diukur terpisah. Tes Task 3 mengunci "satu batch" juga untuk varian halaman lain.
- **Apa yang ditunjukkan data CPU.** Jalur tanpa D1 dan tanpa render Astro murah: `/api/health` (rute Hono) p50 2 ms dan `/robots.txt` 2 ms; halaman yang merender dengan D1 (`/`, `/en/`, `/kontak`, `/layanan`) p50 8 sampai 13 ms. Jadi biaya CPU ada pada jalur render halaman Astro beserta pemanggilan D1 dari Worker. Pembagian di dalam jalur itu (render, Drizzle, serialisasi respons, klien D1) **tidak diukur** di POC ini; mengukurnya butuh profil CPU terpisah untuk menentukan optimasi pada Workers Free.
- **Catatan Free.** Meski sekitar 65 persen request melewati 10 ms, tidak ada yang gagal (`outcome` selalu `ok`). Keberhasilan request ini belum membuktikan aplikasi memenuhi batas CPU 10 ms pada Workers Free. Paket yang dipilih tetap Free; tindak lanjutnya adalah mengukur versi terbaru, mengoptimalkan jalur yang melewati batas, lalu menguji ulang. Periksa paket akun di dasbor: Workers & Pages, Plans.
- Angka yang sama dapat dilihat pemilik di dasbor: Workers & Pages, `sbi-company-profile-poc`, tab Metrics, grafik CPU Time (P50 dan P99). Dasbor menyajikan persentil per jendela waktu; angka di atas berasal dari data per request.

## Kriteria POC (spec bagian 10)

| # | Kriteria | Hasil | Bukti |
|---|---|---|---|
| 1 | Astro dan Hono dalam satu Worker lewat custom entrypoint | Lulus | Satu Worker (`src/worker.ts` memanggil `routeRequest`): halaman Astro dan `/api/health` (Hono) dijawab dari alamat POC yang sama. |
| 2 | CMS di `/admin` dari Static Assets, SPA fallback hanya di `/admin` | Lulus | Dicek langsung dengan `curl` ke alamat POC (13 Des 2026): GET `/admin/` 200 `text/html`; GET dan HEAD `/admin/layanan/3` 200 `text/html`; POST `/admin/layanan/3` (tanpa body) 404 tanpa HTML SPA; GET `/admin/assets/missing.js` 404; GET `/api/nope` 404 `application/json` (`{"error":{"code":"not_found"}}`); GET `/administrator` 404 dari Astro (bukan SPA). Tes router mengunci perilaku yang sama, termasuk batas GET/HEAD yang ditambahkan di Task 6. |
| 3 | CPU render p95 < 10 ms | **Belum memenuhi target CPU Free pada POC** | p95 40 ms (`/`) dan 34 ms (`/en/`). Ukur versi terbaru, optimalkan, dan uji ulang pada Workers Free sesuai keputusan 15 Desember 2026. |
| 4 | Query D1 minimal, latensi dengan location hint | Lulus | 1 round trip per halaman (batch 7 statement), sekitar 1 ms waktu D1; D1 dibuat dengan `--location apac`, request dilayani di `SIN`. Wall p50 sekitar 68 ms. |
| 5 | Login Google OAuth dengan allowlist end-to-end | **Belum diverifikasi** | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` dan `ADMIN_EMAILS` sengaja tidak diisi di POC; `/api/auth/me` menjawab 401 dan `/api/auth/google` mengalihkan ke Google dengan `client_id=undefined` (Google menolaknya). Logika (state, PKCE, `email_verified`, allowlist, rate limit) diuji dengan tiruan di Task 7. Perlu klien OAuth Google dan redirect URI domain asli: Task 22 (tindakan pemilik). |
| 6 | Vitest menguji service layer dan Worker di runtime Workers | Lulus | Bagian "Test harness" di bawah. |
| 7 | Animasi GSAP mulus di mobile, `prefers-reduced-motion` didukung | **Sebagian** | Dukungan reduced-motion ada di kode dan tes (`motion-logic.test.ts`). Kemulusan di perangkat mobile nyata belum diuji; pemilik diminta membuka alamat POC di ponsel. |
| 8 | Routing dua bahasa tanpa bentrok, `hreflang` benar | Lulus | `/` (id) dan `/en/` (en) 200; `/admin` dan `/api` tidak bentrok; `hreflang` id, en dan x-default terbit di halaman dan sitemap; draft 404 di kedua bahasa; `scripts/smoke.sh` lulus semua cek kecuali `/galeri` (404 karena galeri kosong, sesuai desain). |
| 9 | Media dari subdomain khusus tanpa lewat Worker, upload dari admin | **Ditunda ke Task 22** | Perlu domain di Cloudflare dan R2 aktif. |

Kebijakan host (Task 6, kode): `www.srikandibatanghari.co.id` dialihkan 301 ke domain utama dengan path dan query; setiap respons di `*.workers.dev` membawa `X-Robots-Tag: noindex` (terverifikasi di POC); domain kustom tidak mendapat header itu. Pengalihan `www` hanya teruji di tes (domain belum dipasang).

## Sumber daya yang dibuat di akun Cloudflare

Hanya nama (id tidak dicatat di repo). Akun Cloudflare milik pemilik.

| Jenis | Nama | Catatan |
|---|---|---|
| Worker | `sbi-company-profile-poc` | Alamat `*.workers.dev` di subdomain akun yang sudah ada. Tanpa domain, rute atau DNS. Tanpa binding R2. Tanpa cron. |
| D1 | `sbi-db-poc` | Location hint `apac`. Migrasi `0000_init` dan seed konten teks (tanpa foto) diterapkan; semua item daftar kemudian dipublikasikan (khusus database POC ini). |
| R2 | belum ada | R2 belum diaktifkan di akun (kode 10042). `sbi-media` dan `sbi-backups` dibuat setelah pemilik mengaktifkan R2. |

Konfigurasi deploy POC ada di `apps/web/wrangler.poc.jsonc` (diabaikan git; memuat id D1). `apps/web/wrangler.jsonc` tetap memuat placeholder. Cara deploy ulang: `pnpm build`, lalu di `apps/web`: `pnpm exec wrangler deploy --config wrangler.poc.jsonc`. `APP_ORIGIN` di POC diisi alamat workers.dev itu sendiri, supaya `canonical`, `hreflang` dan sitemap konsisten; `robots.txt` tetap `Disallow: /`.

### Cara membongkar

Jalankan dari `apps/web` setelah semua yang dibutuhkan dari POC tidak diperlukan lagi (perintah ini menghapus data; jangan dijalankan bila database akan dipakai ulang di Task 22):

```text
pnpm exec wrangler delete --config wrangler.poc.jsonc      # menghapus Worker sbi-company-profile-poc
pnpm exec wrangler d1 delete sbi-db-poc                    # menghapus database POC
# setelah R2 aktif dan bucket dibuat (belum ada saat ini):
pnpm exec wrangler r2 bucket delete sbi-media              # bucket harus kosong
pnpm exec wrangler r2 bucket delete sbi-backups
```

## Tindak lanjut Task 22

1. **Aktifkan R2** di dasbor Cloudflare (Storage & databases, R2). Biasanya meminta metode pembayaran, tindakan pemilik. Lalu buat `sbi-backups` sebelum deploy pertama dengan binding R2, dan `sbi-media`. Jangan aktifkan `r2.dev` dan jangan pasang domain kustom pada `sbi-backups`.
2. **Workers Free:** tetap gunakan paket Free (Workers & Pages, Plans). Upgrade bukan langkah peluncuran. Selesaikan verifikasi performa dan optimasi yang diperlukan pada paket ini.
3. **`workers_dev`:** matikan (`"workers_dev": false`) di konfigurasi produksi, atau terima bahwa alamat workers.dev tetap hidup. Jika dibiarkan hidup, `APP_ORIGIN` di sana harus tetap domain produksi (canonical menuju produksi) dan header `noindex` tetap terkirim lewat `withHostHeaders`.
4. **`APP_ORIGIN` wajib diisi** di produksi (`https://srikandibatanghari.co.id`); aplikasi sengaja gagal bila kosong di luar dev. Isi lewat `vars` di konfigurasi produksi (bukan rahasia). `MEDIA_BASE_URL` diisi setelah subdomain media aktif.
5. **Konfigurasi produksi:** `apps/web/wrangler.jsonc` masih berisi `database_id` placeholder; id nyata hanya di berkas lokal yang diabaikan git. Buat database produksi (`sbi-db`, `--location apac`) atau pakai ulang `sbi-db-poc`; lihat butir 6.
6. **Status database POC yang ditinggalkan:** migrasi `0000_init` terpasang; seed konten teks diterapkan (3 layanan, 3 industri, 2 armada, 4 area, 11 klien, Pengaturan dan Tentang Kami, 25 entri audit oleh `seed@content.local`); **semua item daftar berstatus Published**; tanpa foto, tanpa baris `media`, galeri kosong; tanpa sesi admin. Task 22 sebaiknya membuat database baru dan menyeed ulang (draft), atau mengubah item kembali ke Draft sebelum dipakai, agar tidak ada konten yang terbit tanpa ditinjau pemilik.
7. **Seed ke remote:** `pnpm --filter @sbi/core db:seed:sql` (skrip baru) membuat seed teks di D1 lokal sementara; langkah ekspor ke SQL dan `wrangler d1 execute --remote --file` ada di komentar berkas `packages/core/scripts/seed-sql.ts`. Foto diunggah lewat admin (butuh R2).
8. **Login Google (kriteria 5)** dan **subdomain media (kriteria 9)** diverifikasi di Task 22 setelah domain dipasang di Cloudflare.
9. Sebelum release, ukur ulang CPU pada Workers Free setelah konten asli (foto) terpasang; halaman dengan banyak foto bisa berbeda. Verifikasi halaman publik, alur admin, dan cron backup; optimalkan dan uji ulang jika batas sumber daya terlampaui.
10. Kecil: `/api/auth/google` tidak gagal keras bila `GOOGLE_CLIENT_ID` kosong (mengalihkan dengan `client_id=undefined`); tambahkan pemeriksaan env saat Task 22 atau di perbaikan api berikutnya.
11. Uji kemulusan animasi di ponsel nyata (kriteria 7) dengan alamat POC atau produksi.


## Test harness (kriteria POC 6)

Service layer diuji di runtime Workers (workerd) dengan D1 sungguhan, bukan tiruan.

- Paket: `@cloudflare/vitest-plugin` 1.11.3 (peer `vitest ^4.1.0 || ^5.0.0`). Nama lama `@cloudflare/vitest-pool-workers` 0.23.0 sudah deprecated, hanya mendukung `vitest ^4.1.0`, sedangkan proyek memakai vitest 5.1.2, sehingga yang dipakai adalah penerusnya. Tidak ada penurunan ke `better-sqlite3`.
- Konfigurasi: `packages/core/vitest.config.ts` (binding `DB`, migrasi dari `packages/core/migrations` diterapkan di `test/apply-migrations.ts`). `vitest.config.ts` di root memakai `test.projects`, jadi `pnpm vitest run` menjalankan semua paket; `vitest.workspace.ts` dihapus karena Vitest 5 mengabaikannya.
- Jumlah panggilan `D1Database.batch` diuji dengan Proxy penghitung pada `env.DB` (`getHome` harus tepat satu kali, tanpa statement yang dijalankan di luar batch).
- Temuan: `db.batch` Drizzle memetakan hasil D1 berdasarkan nama kolom, sehingga kolom bernama sama dari tabel yang di-join (misalnya `id`, `locale`) saling menimpa. Query `getHome` memakai alias kolom unik (`pick()` di `public-service.ts`).
