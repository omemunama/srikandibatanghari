# Final Tech Stack — Company Profile

Arsitektur website company profile yang SEO-friendly, mendukung animasi kompleks, memiliki custom CMS yang mudah digunakan admin nonteknis, biaya hosting rendah, dan fleksibel untuk pengembangan fitur bisnis di masa depan.

Klien pertama: **PT Srikandi Batanghari Indonesia** (jasa ekspedisi, sewa truk, sewa tongkang), domain `srikandibatanghari.co.id`. Data awal dan aset ada di bagian 13.

Status dokumen: **stack dan model konten sudah diputuskan; implementasi menunggu hasil proof of concept (POC) di bagian 10 dan keputusan terbuka di bagian 11.**

## 1. Technology Stack

| Layer | Teknologi | Kegunaan |
|---|---|---|
| Public Website | **Astro SSR (tanpa cache)** | Rendering HTML di server pada setiap request, performa dan SEO |
| Internasionalisasi | Routing i18n bawaan Astro + terjemahan di D1 | Dua bahasa: English (default) dan Indonesia |
| Styling | Tailwind CSS | Styling dan responsive design |
| Animation | GSAP + ScrollTrigger | Animasi kompleks, parallax, scroll animation |
| Smooth Scrolling | Lenis (opsional) | Smooth scrolling |
| Page Transition | Astro View Transitions | Transisi antarhalaman |
| Interactive Component | React Islands | Komponen interaktif pada website publik |
| Admin CMS | **React + Vite (CSR)** | Dashboard pengelolaan konten (antarmuka berbahasa Indonesia) |
| Admin UI | shadcn/ui | Komponen UI dashboard |
| Server State | TanStack Query | API fetching dan server state management |
| Form | React Hook Form + Zod | Pengelolaan dan validasi formulir |
| Rich Text Editor | Tiptap | Editor untuk kolom deskripsi panjang di admin |
| Backend API | **Hono** | REST API dan akses ke business logic |
| Database | **Cloudflare D1** | Penyimpanan konten dan data bisnis |
| ORM | Drizzle ORM + Drizzle Kit | Database query, schema dan migration |
| File Storage | **Cloudflare R2** | Penyimpanan gambar dan dokumen |
| Authentication | Arctic + Google OAuth + Session | Login dan autentikasi admin |
| Anti-spam | Cloudflare Turnstile | Disiapkan untuk formulir publik di Phase 2 (tidak dipakai di Phase 1) |
| Language | TypeScript | Bahasa pemrograman utama |
| Package Manager | pnpm | Dependency management |
| Testing | Vitest | Automated testing |
| Deployment | Wrangler | Cloudflare deployment management |
| Hosting | **Cloudflare Workers Free** | Hosting website dan backend |
| Architecture | Modular Monolith | Arsitektur modular dengan target satu deployment |
| Repository | pnpm Monorepo | Pengelolaan frontend, backend dan shared code |

Versi acuan (diverifikasi lewat npm registry pada 2026-12-11; periksa ulang saat memulai proyek):

| Paket | Versi | Catatan |
|---|---|---|
| `astro` | 7.5.0 | Node `>=22.23.4` |
| `@astrojs/cloudflare` | 14.4.11 | Peer dependency: `astro ^7.4.0`, `wrangler ^4.125.0` |
| `wrangler` | `^4.125.0` | Sesuai peer dependency adapter |

Adapter `@astrojs/cloudflare` menargetkan Cloudflare Workers (dukungan Pages sudah dihapus). Kunci versi di lockfile pnpm dan jangan menaikkan Astro tanpa memeriksa kompatibilitas adapter.

## 2. System Architecture

```mermaid
flowchart TD
    Visitor["Pengunjung — srikandibatanghari.co.id"]
    Admin["Admin — srikandibatanghari.co.id/admin"]
    subgraph CF[Cloudflare Workers]
        Web["Astro SSR (tanpa cache)<br/>Tailwind CSS + GSAP + React Islands"]
        CMS["React + Vite — CSR<br/>shadcn/ui + Tiptap + TanStack Query"]
        API["Hono REST API<br/>Auth + Zod"]
        Core["Shared Service Layer<br/>Business Logic + Repository + Drizzle ORM"]
        CMS -->|HTTP API| API
        Web -->|Function call| Core
        API --> Core
    end
    Visitor --> Web
    Admin --> CMS
    Core --> DB[(Cloudflare D1)]
    Core --> Storage[Cloudflare R2]
    Core --> External["External API — OAuth / Payment Gateway (future)"]
```

Alur akses data:

```text
Public Website : Astro → Service → Repository → D1
Admin CMS      : React → Hono API → Service → Repository → D1
Future App     : Mobile App → Hono API → Service → Repository → D1
```

Astro dan Hono berjalan dalam satu Worker melalui custom worker entrypoint (`main` di konfigurasi Wrangler menunjuk file yang mengimpor `handle` dari `@astrojs/cloudflare/handler`). Hono menangani `/api/*`, Astro menangani halaman publik, dan aset statis CMS dilayani dari Static Assets.

## 3. Cara Kerja

| Public Website | Admin CMS |
|---|---|
| Menggunakan SSR | Menggunakan CSR |
| Astro memanggil service layer secara langsung | React mengakses REST API Hono |
| Server menghasilkan HTML lengkap pada setiap request | Browser merender UI |
| JavaScript dikirim seperlunya | JavaScript React dikirim ke browser |
| Fokus pada SEO, performa dan desain | Fokus pada interaktivitas dan produktivitas |

Keduanya menggunakan database dan business logic yang sama, sehingga tidak perlu menduplikasi implementasi.

## 4. Keputusan Arsitektur

### 4.1 Freshness konten: SSR tanpa cache

**Keputusan:** halaman publik dirender SSR pada setiap request, tanpa lapisan cache HTML. Setelah admin menekan publish, kunjungan berikutnya langsung membaca data terbaru dari D1.

**Alasan:**
- Traffic situs diperkirakan rendah dan konten jarang berubah, sehingga manfaat cache kecil.
- Pengalaman klien lebih penting: perubahan konten harus tampil instan, tanpa jeda.
- Cache API Workers hanya berfungsi di custom domain dan hanya tersimpan per data center. `cache.delete` tidak melakukan purge global, sehingga cache akan menyulitkan "publish langsung tampil".

**Alternatif yang dipertimbangkan:**
- SSR dengan cache TTL 5 menit: sederhana, tetapi perubahan tertunda hingga 5 menit.
- Prerender lalu rebuild saat publish: halaman paling cepat, tetapi CMS harus memicu pipeline build dan publish memakan waktu beberapa menit.

**Risiko dan jalan keluar:** render Astro pada setiap kunjungan melewati target CPU Workers Free. **Keputusan pemilik, 15 Desember 2026: tetap Workers Free.** Worker kini menyimpan HTML publik anonim di Cache API selama maksimal lima menit dengan nomor revisi `audit_log` pada kunci cache. Setiap perubahan konten CMS menambah audit sehingga permintaan berikutnya memakai kunci baru di semua lokasi; pratinjau, cookie, Authorization, dan query string melewati cache. Header ke browser tetap `no-store`. Uji POC terbaru menunjukkan CPU p95 di bawah 10 ms pada halaman utama yang berulang (lihat `docs/poc-report.md`); pengujian produksi dan cron masih diperlukan.

Aturan tetap, apa pun pilihannya: halaman admin, draft, session, data pribadi, dan transaksi tidak boleh di-cache.

### 4.2 Latensi D1

Database D1 berada di satu wilayah (primary), sedangkan Worker berjalan di data center terdekat dengan pengunjung, sehingga setiap query menempuh perjalanan jaringan. Pedoman:
- Ambil data satu halaman dengan sesedikit mungkin query; gunakan `batch()` D1 untuk menggabungkan beberapa query dalam satu perjalanan.
- Pasang location hint ke wilayah terdekat dengan target pengunjung (misalnya Asia-Pasifik).
- Beri index pada kolom yang dipakai di `WHERE` (misalnya slug).

### 4.3 Batasan D1 untuk fase berikutnya

D1 tidak mendukung transaksi interaktif (`BEGIN`/`COMMIT`); hanya `batch()` yang atomik. Untuk CMS ini cukup. Untuk order dan pembayaran di Phase 3, desain harus idempoten (webhook payment gateway). Jika kebutuhan transaksi semakin kompleks, evaluasi migrasi D1 ke PostgreSQL. Repository pattern membantu mengisolasi perubahan, tetapi schema, query dan mekanisme transaksi tetap perlu disesuaikan.

### 4.4 Dua bahasa (Indonesia dan English)

**Keputusan:** situs publik tersedia dalam Bahasa Indonesia dan English.

Aturan (poin bertanda *[usulan]* adalah keputusan sementara dari penyusun dokumen, bukan hasil diskusi, dan bisa diubah):
- English adalah bahasa default dan dilayani di `/`. Bahasa Indonesia dilayani di `/id/`; alamat lama `/en/...` dialihkan 301. Isi di CMS tetap ditulis dalam Bahasa Indonesia, dan kolom English yang kosong menampilkan teks Indonesia.
- Satu slug dipakai untuk kedua bahasa (misalnya `/layanan/sewa-tongkang` dan `/id/layanan/sewa-tongkang`). *[usulan]*
- Setiap halaman memuat tag `hreflang` untuk kedua bahasa dan pengalih bahasa yang terlihat di navigasi.
- Hanya teks yang berbeda per bahasa yang disimpan ganda; nama perusahaan, nama klien, angka, dan nama tempat disimpan sekali. Terjemahan disimpan terpisah per bahasa (bukan kolom `_id`/`_en`) agar bahasa ketiga tidak menuntut perubahan skema. Bentuk skema final diputuskan di rencana implementasi. *[usulan]*
- Di admin, setiap field dua bahasa ditampilkan dengan tab **ID | EN**. Isian Indonesia wajib untuk publish. Isian English opsional; bila kosong, halaman English menampilkan teks Indonesia dan admin diberi tanda "terjemahan belum lengkap". *[usulan]*
- Antarmuka admin hanya berbahasa Indonesia.

### 4.5 Domain dan lingkungan

**Domain:** `srikandibatanghari.co.id` (sudah disewa). Situs publik di `/` dan `/en/`, admin di `/admin`.

**Lingkungan:** hanya dua, tanpa staging.

| Lingkungan | Tempat | Database dan file |
|---|---|---|
| Development | Komputer lokal (`wrangler dev` / dev server Astro) | D1 dan R2 lokal (simulasi Wrangler), terpisah dari production |
| Production | Cloudflare Workers di `srikandibatanghari.co.id` | D1 dan R2 production |

Konsekuensi dari tidak ada staging, dan cara menanganinya:
- **Migrasi database langsung berlaku di production.** Selalu uji migrasi di D1 lokal terlebih dahulu, dan pastikan Time Travel D1 aktif sebelum menjalankan migrasi production.
- **Deploy dilakukan dari lokal lewat Wrangler.** Tidak ada CI/CD di Phase 1; ini menggantikan bagian CI/CD di keputusan terbuka. Pipeline otomatis bisa ditambahkan kemudian.
- **Google OAuth** perlu dua alamat redirect: satu untuk `localhost`, satu untuk `srikandibatanghari.co.id`. Gunakan kredensial OAuth terpisah untuk lokal dan production, dan sesuaikan aturan cookie `Secure` agar tetap berjalan di `http://localhost`.
- **Secrets** dipisah: `.dev.vars` untuk lokal, `wrangler secret` untuk production.
- **Custom domain Workers** mensyaratkan DNS domain dikelola Cloudflare. Nameserver domain `.co.id` perlu diarahkan ke Cloudflare di tempat domain disewa (periksa langkah pastinya saat setup).
- **Alur kerja pengembangan:** hampir seluruh pengembangan dilakukan di lokal (Astro, Hono, CMS, D1 dan R2 simulasi lokal), tanpa deploy. Deploy ke production tidak dipakai sebagai tempat mencoba perubahan harian. Satu pengecualian: untuk POC, Worker di-deploy lebih awal ke alamat `*.workers.dev` agar batas CPU dan perilaku nyata Cloudflare bisa diukur. Alamat itu tidak ditautkan ke mana pun, diberi `noindex`, dan domain `srikandibatanghari.co.id` baru dipasang saat siap tayang. Hal yang hanya bisa diverifikasi di Cloudflare (bukan di lokal): waktu CPU nyata per request, login Google dengan domain asli, subdomain media R2, `hreflang` dan SEO di domain asli.
- **Pengalaman sebelumnya:** pemilik pernah menjalankan situs landing dengan Astro 7.4.x (statis, tanpa adapter) di Cloudflare, di-deploy lewat Wrangler dan berjalan aman. Itu memvalidasi alur build dan deploy Astro di Cloudflare, tetapi bukan contoh untuk SSR dan D1 yang dipakai di sini.
- **Pengalihan `www`:** `www.srikandibatanghari.co.id` dialihkan ke domain utama oleh Worker, seperti pada proyek sebelumnya. *[usulan]*
- **Akun dan akses (dikonfirmasi pemilik):** akun Cloudflare dan Google Cloud (OAuth) dipegang oleh `srikandibatangharidev@gmail.com`. Domain disewa di Rumahweb, dan pemilik mengizinkan nameserver dipindah ke Cloudflare.
- **Sebelum memindah nameserver:** catat dan salin semua record DNS yang sekarang ada di Rumahweb (terutama record email seperti MX) ke Cloudflare. Bila tidak, email dan layanan lain pada domain itu bisa berhenti.

## 5. Model Konten dan Sisi Admin

**Keputusan:** field tetap per jenis konten. Admin hanya mengisi konten; layout, animasi, dan urutan bagian halaman ditentukan oleh template yang dibuat developer. Tidak ada page builder. Tiptap hanya dipakai pada kolom deskripsi panjang, dan HTML hasilnya wajib disanitasi di server (bagian 9).

Alasan: isi situs kecil dan jenisnya terbatas, admin nonteknis, dan animasi GSAP dirancang per bagian halaman sehingga mudah rusak bila bagian bisa disusun bebas.

### 5.1 Jenis konten

Tanda **ID/EN** berarti field punya dua bahasa (lihat 4.4).

| Menu admin | Jenis | Field | Draft/Publish |
|---|---|---|---|
| Pengaturan Perusahaan | Satu data (singleton) | Nama PT, tagline (ID/EN), logo, alamat, telepon, WhatsApp, email, tautan media sosial, judul dan deskripsi SEO default (ID/EN), gambar OG default | Tidak, langsung berlaku |
| Layanan | Daftar | Slug, judul (ID/EN), ringkasan (ID/EN), deskripsi dengan editor teks (ID/EN), foto utama dan teks alternatif (ID/EN), judul dan deskripsi meta (ID/EN), urutan | Ya |
| Armada | Daftar | Kategori (dump truck, ekskavator, tongkang, kapal tunda, lainnya), nama/model, jumlah, spesifikasi (ID/EN), foto, urutan | Ya |
| Area Layanan | Daftar | Nama tempat, provinsi, tipe (kota atau pelabuhan), urutan | Ya |
| Industri yang Dilayani | Daftar | Nama (ID/EN), deskripsi singkat (ID/EN), ikon, urutan | Ya |
| Klien | Daftar | Nama, logo (opsional), urutan, tampil atau sembunyikan | Ya |
| Galeri | Daftar | Foto, keterangan (ID/EN), teks alternatif (ID/EN), kategori (armada atau kantor), urutan | Ya |
| Halaman Tentang Kami | Satu data (singleton) | Judul (ID/EN), isi dengan editor teks (ID/EN), visi dan misi (ID/EN), tahun berdiri, legalitas (daftar: nama dokumen dan nomor, opsional), foto, judul dan deskripsi meta (ID/EN) | Tidak, langsung berlaku |

Artikel/berita dan portofolio **tidak masuk Phase 1** karena tidak ada di data perusahaan. Keduanya dapat ditambahkan nanti sebagai jenis konten baru tanpa mengubah yang sudah ada.

### 5.2 Perilaku admin

- **Draft dan publish:** item bertanda "Ya" di atas punya satu baris data dengan status Draft atau Published, tanpa salinan draft terpisah dan tanpa riwayat versi. Item Draft hanya tampil di pratinjau admin. **Menyimpan perubahan pada item yang sudah Published langsung mengubah situs** (sesuai keputusan konten tampil instan, 4.1); untuk menyembunyikan item, admin mengubah statusnya kembali ke Draft. Tombol "Pratinjau" membuka halaman dengan data tersimpan, termasuk item Draft, dan hanya admin yang login yang bisa melihatnya. Pengaturan Perusahaan dan Tentang Kami tidak punya status: selalu tayang, dan bagian yang field-nya kosong disembunyikan. *[usulan]*
- **Akun admin:** 1–2 akun dari allowlist email Google, satu peran "admin". Peran lain baru di Phase 2. *[usulan]*
- **SEO per konten:** Layanan dan Tentang Kami punya judul dan deskripsi meta sendiri; sisanya memakai default dari Pengaturan Perusahaan. Gambar OG diambil dari foto utama. *[usulan]*
- **Media:** upload ke R2 dengan batas ukuran dan tipe file; setiap gambar punya teks alternatif. Gambar diperkecil di browser admin sebelum diunggah (tanpa biaya tambahan), dan server menolak file di atas batas ukuran. Gambar dilayani dari subdomain media khusus yang menunjuk ke bucket R2 (misalnya `media.srikandibatanghari.co.id`), bukan lewat Worker, supaya tidak memakai kuota request dan CPU Worker. Pendekatan ini harus dibuktikan di POC (bagian 10). Layanan transformasi gambar berbayar tidak dipakai di Phase 1. *[usulan]*
- **Urutan:** Layanan, Armada, Area Layanan, Industri, Klien, dan Galeri punya kolom urutan yang bisa diubah admin. *[usulan]*

### 5.3 Konten awal dan syarat siap tayang

Data di bagian 13 hanya memuat nama, daftar, dan kontak. Teks lainnya belum ada: deskripsi layanan dan industri, spesifikasi armada, tagline versi Indonesia, teks SEO, visi dan misi, serta seluruh terjemahan English.

- **Penulisan teks awal** *[usulan]*: pembangun menyusun draf teks Indonesia dan English dari data yang ada, bersifat umum dan tanpa angka, klaim, atau legalitas yang tidak diberikan pemilik. Semua teks ini masuk sebagai Draft untuk ditinjau pemilik sebelum tayang.
- **Bagian dengan field kosong disembunyikan** di situs publik (aturan yang sama dengan foto kantor), bukan diisi teks pengganti.
- **Siap tayang** berarti: nama, tagline, logo, kontak (WhatsApp dan email), tiga layanan, daftar armada, area layanan, dan klien sudah terisi dalam bahasa Indonesia dan disetujui pemilik; terjemahan English boleh menyusul tetapi bagian yang belum diterjemahkan jatuh ke teks Indonesia (4.4); alamat kantor, telepon, tahun berdiri, visi dan misi, serta legalitas boleh menyusul karena bagiannya disembunyikan bila kosong.

## 6. Website Publik dan Kontak

**Desain visual dan animasi:** dirancang oleh pembangun (Claude) dengan skill `frontend-design`, tanpa mockup dari pihak lain. **Sebelum merancang, lakukan riset referensi:** kumpulkan situs company profile perusahaan sejenis (logistik, transportasi tambang, sewa truk, tongkang, dan alat berat; lokal maupun internasional), pilih yang terbaik, lalu ambil polanya (struktur halaman, hero, penyajian armada, penyajian klien dan kepercayaan, ajakan menghubungi). Referensi dipakai untuk belajar pola, bukan untuk meniru tampilan. Hasil riset ditunjukkan ke pemilik bersama usulan arah desain. Arah desain (palet berbasis hijau `#008352`, tipografi, gaya animasi) diusulkan terlebih dahulu dan disetujui pemilik sebelum template halaman dikerjakan. *[usulan]* Template halaman dapat dikerjakan paralel dengan POC.

Peta halaman (usulan; desain visual final menyusul). Setiap halaman tersedia dalam dua bahasa.

```text
Beranda        hero + tagline, ringkasan layanan, industri, armada, area layanan, klien, ajakan menghubungi
Tentang Kami   profil, visi dan misi, legalitas
Layanan        daftar + halaman detail per layanan (3 halaman)
Armada         daftar armada dan foto
Galeri         foto armada dan kantor
Kontak         WhatsApp, email, alamat
```

Area Layanan dan Klien tampil sebagai bagian di Beranda atau Tentang Kami, bukan halaman terpisah.

**Cara menghubungi: hanya WhatsApp dan email.** Tidak ada formulir di Phase 1.
- Tombol WhatsApp memakai tautan `wa.me/<nomor internasional>` dengan pesan awal yang sudah terisi sesuai bahasa halaman.
- Email memakai tautan `mailto:`.
- Karena tidak ada formulir, Turnstile, kotak masuk pesan, dan pemberitahuan email tidak dibuat di Phase 1.

## 7. Keunggulan Stack

- **SEO Friendly:** konten tersedia dalam HTML hasil rendering server.
- **Performance:** SSR, CDN global dan JavaScript seperlunya.
- **Premium Design:** mendukung parallax, scroll animation, animated typography, dan page transition. Animasi 3D dimungkinkan oleh stack ini tetapi memerlukan pustaka tambahan (misalnya Three.js) dan **tidak termasuk Phase 1**.
- **Custom CMS:** admin hanya dapat mengubah isi konten, bukan layout website.
- **Low Cost:** memanfaatkan Cloudflare tanpa menyewa VPS.
- **Extensible:** mendukung penambahan modul bisnis melalui dashboard yang sama.
- **Reusable:** dapat dijadikan starter kit untuk project company profile client lainnya.
- **Low Infrastructure Maintenance:** tidak perlu mengelola OS, Nginx, Docker dan SSL secara mandiri.

## 8. Roadmap Pengembangan

### Phase 1 — Company Profile (MVP)

- Website publik dua bahasa dengan animasi GSAP (parallax dan scroll animation); tanpa animasi 3D.
- CMS untuk delapan menu pada bagian 5.1.
- Media library dan SEO dasar.
- Login admin dengan Google OAuth.
- Kontak lewat WhatsApp dan email.

### Phase 2 — Business Management (Future Enhancement)

- Formulir "Minta Penawaran" (dengan Turnstile) dan contact inbox.
- Customer management.
- Lead management.
- Notifikasi.
- Peran admin tambahan.

### Phase 3 — Transaction System (Future Enhancement)

- Customer login.
- Booking.
- Order management.
- Payment gateway (Midtrans / Xendit).
- Invoice dan reporting.

Layer Hono API dan service layer dipertahankan tipis pada Phase 1. Nilai penuhnya baru terasa pada Phase 2–3 dan aplikasi mobile.

## 9. Persyaratan Keamanan (wajib sebelum rilis)

- **Admin satu origin dengan situs publik.** XSS pada konten publik dapat mengambil alih sesi admin. Wajib: sanitasi HTML hasil Tiptap di server (allowlist tag/atribut), Content Security Policy, cookie session `HttpOnly` + `Secure` + `SameSite`, dan pengecekan header `Origin` (atau token CSRF) pada setiap request API yang mengubah data. Alternatif: pindahkan admin ke subdomain terpisah.
- **Google OAuth.** Hanya email yang ada di allowlist admin yang boleh login; verifikasi `email_verified`. Otorisasi dan role dicek di server, bukan di UI.
- **Turnstile.** Berlaku saat formulir publik ditambahkan (Phase 2): token harus diverifikasi di server (siteverify), bukan hanya dipasang di formulir.
- **Upload ke R2.** Batasi tipe MIME dan ukuran file, tolak atau sanitasi SVG, dan jangan buka bucket untuk listing publik.
- **Rate limiting** untuk login dan upload (serta endpoint formulir publik saat ditambahkan).
- **Audit log** untuk aksi admin (ubah, hapus, publish).
- **Secrets** lewat `wrangler secret`; `.dev.vars` tidak boleh masuk repository.
- **Backup D1.** Time Travel selalu aktif (retensi 7 hari pada paket Free yang dipilih). Tambahkan ekspor berkala ke R2.
- **Dependensi.** Gunakan lockfile pnpm dan audit dependensi secara berkala.

## 10. Proof of Concept dan Kriteria Lulus

POC dikerjakan sebelum implementasi penuh. Stack dianggap valid bila:

1. Astro dan Hono berjalan dalam satu Worker melalui custom entrypoint.
2. CMS React di `/admin` dilayani dari Static Assets dengan SPA fallback yang terbatas pada `/admin`, tanpa mengganggu routing Astro (cek `run_worker_first` dan `not_found_handling`).
3. **Waktu CPU render satu halaman publik representatif** (termasuk React islands dan query D1) berada di bawah batas 10 ms CPU Workers Free pada p95. Bila tidak, ikuti jalan keluar di bagian 4.1.
4. Jumlah query D1 per halaman minimal, dan latensi diukur dengan location hint yang sesuai.
5. Alur login Google OAuth dengan allowlist berjalan end-to-end.
6. Vitest dapat menguji service layer dan Worker di lingkungan yang mendekati runtime Workers (cara pastinya diverifikasi saat POC).
7. Animasi GSAP berjalan mulus di perangkat mobile, dan `prefers-reduced-motion` didukung.
8. Routing dua bahasa (`/` dan `/en/`) berjalan tanpa bentrok dengan `/admin` dan `/api`, dan `hreflang` terbit dengan benar.
9. Gambar dari bucket R2 dapat dilayani lewat subdomain media khusus tanpa melewati Worker, dan upload dari admin (dengan resize di browser) berfungsi.

## 11. Keputusan yang Masih Terbuka

Belum diputuskan; harus dijawab sebelum dokumen ini menjadi acuan development penuh:

1. **Bentuk skema terjemahan** dan cara menandai terjemahan yang belum lengkap (arah sudah ada di 4.4).
2. **Spesifikasi SEO lanjutan:** sitemap dua bahasa, Open Graph, structured data, pengelolaan redirect.
3. **Email perusahaan:** domain sudah ada (`srikandibatanghari.co.id`, disewa di Rumahweb), tetapi alamat kontak masih Gmail. Putuskan apakah akan memakai email dengan domain sendiri dan layanan apa yang dipakai.
4. **Aset brand:** logo dan foto sudah diterima (bagian 13). Masih perlu versi logo untuk web (SVG atau PNG transparan). Foto beresolusi rendah dan tanpa foto kantor diterima untuk saat ini; admin akan menambah dan mengganti foto lewat CMS.
5. **Konfirmasi data:** ejaan nama klien dan izin menampilkan nama atau logo klien (bagian 13).
6. **Struktur monorepo** (pembagian paket frontend, backend, shared). CI/CD tidak dibuat di Phase 1 (bagian 4.5).
7. **Pemakaian domain saat ini:** apakah `srikandibatanghari.co.id` sudah dipakai layanan lain (email di Rumahweb atau situs lama). Harus dipastikan sebelum nameserver dipindah (lihat 4.5).

## 12. Estimasi Biaya Infrastruktur Awal

| Layanan | Paket | Biaya/bulan |
|---|---|---:|
| Cloudflare Workers | Free | Rp0 |
| Cloudflare Static Assets | Free | Rp0 |
| Cloudflare D1 | Free | Rp0 |
| Cloudflare R2 | Free Tier | Rp0 |
| Cloudflare CDN | Free | Rp0 |
| SSL | Free | Rp0 |
| Google OAuth | Standar | Rp0 |
| Cloudflare Turnstile | Free (dipakai mulai Phase 2) | Rp0 |

**Target biaya infrastruktur awal: Rp0/bulan**, selama penggunaan memenuhi kuota gratis dan POC menunjukkan batas CPU Workers Free mencukupi. Di luar domain, development, maintenance, pajak yang berlaku dan penggunaan di luar kuota gratis.

Batas yang sudah diverifikasi pada dokumentasi Cloudflare:

| Layanan | Batas Free |
|---|---|
| Workers | 10 ms CPU per request, 100.000 request/hari, 50 subrequest per request. Melewati kuota membuat request gagal, bukan ditagih. |
| Static Assets | 20.000 file per versi Worker, maksimal 25 MiB per file |
| D1 | 5 juta rows read/hari, 100.000 rows written/hari, 5 GB storage (reset 00:00 UTC) |
| R2 | 10 GB-bulan storage, 1 juta Class A dan 10 juta Class B operasi/bulan, egress gratis |

Workers tetap memakai paket Free. Aktivasi dan penagihan R2 terpisah dari paket Workers; periksa kuota, tarif, dan syarat aktivasinya sebelum deployment. Target Rp0 bukan jaminan seluruh layanan bebas biaya di luar kuota. Biaya payment gateway dan layanan tambahan tidak termasuk.

- [Workers Pricing](https://developers.cloudflare.com/workers/platform/pricing/)
- [Workers Limits](https://developers.cloudflare.com/workers/platform/limits/)
- [D1 Pricing](https://developers.cloudflare.com/d1/platform/pricing/)
- [R2 Pricing](https://developers.cloudflare.com/r2/pricing/)

## 13. Data Awal Konten (PT Srikandi Batanghari Indonesia)

Sumber: data dari pemilik proyek. Item bertanda **[cek]** perlu dikonfirmasi sebelum tayang.

| Data | Isi |
|---|---|
| Nama | PT SRIKANDI BATANGHARI INDONESIA |
| Tagline | YOUR TRUSTED PARTNER IN MINING, TRANSPORTATION & LOGISTICS |
| Layanan | 1. Jasa ekspedisi dan pengangkutan; 2. Jasa sewa truk dan armada angkutan; 3. Jasa sewa tongkang dan transportasi sungai |
| Armada (daftar yang ditampilkan) | Dump truck LGMG MT50 (4 unit); tongkang (1 unit, tertulis "TIANA BS 01" di foto). Hanya dua jenis ini yang ditampilkan di halaman Armada (konfirmasi pemilik). Ekskavator Zoomlion dan kapal tunda yang tampak di foto adalah milik perusahaan tetapi tidak masuk daftar armada; admin dapat menambahkannya kelak lewat CMS. *[usulan]* |
| Area layanan | Kalimantan, Jambi, Palembang, Pekanbaru |
| Industri yang dilayani | Mining (tertulis "Minning" di data asli, **[cek]** ejaan); Plantation; Perdagangan dan Distribusi Komoditas |
| Email | srikandibatanghariindonesia@gmail.com (**[cek]** pakai email domain sendiri) |
| WhatsApp | 087872611698 (menjadi `wa.me/6287872611698`) |
| Domain | srikandibatanghari.co.id |
| Warna brand | Hijau `#008352` (diambil dari logo PDF) |
| Belum ada di data | Alamat kantor, telepon, tahun berdiri, visi dan misi, legalitas (NIB dan sejenisnya), foto kantor |

### Aset yang diterima (folder `assets/`)

| File | Isi | Catatan |
|---|---|---|
| `LOGO Asli.pdf` | Logo "Srikandi Batanghari Indonesia", ikon sungai dan teks, satu warna hijau `#008352` | Vektor, latar putih. Perlu diekspor ke SVG/PNG transparan untuk web. |
| `foto1.jpeg` | Tambang: ekskavator dan dump truck kuning | 657×434 px. Ekskavator Zoomlion (milik perusahaan). |
| `foto2.jpeg` | Ekskavator memuat dump truck MT50 | 644×637 px. Ekskavator Zoomlion (milik perusahaan). |
| `foto3.jpeg` | Empat dump truck menurunkan muatan di tepi sungai | 630×678 px |
| `foto4.jpeg` | Tongkang oranye dengan garis kuning di sungai | 989×880 px |
| `foto5.jpeg` | Empat dump truck MT50 berjajar, kode unit "SBI-GSP" | 1265×697 px. Foto armada paling kuat. |
| `foto6.jpeg` | Dump truck MT50 sedang dimuat | 1162×628 px. Tampilannya mirip foto brosur pabrikan; pemilik menyatakan unit ini milik perusahaan. |
| `foto7.jpeg` | Tongkang "TIANA BS 01" | 969×526 px |
| `foto8.jpeg` | Kapal tunda dengan tongkang, tertulis "TIANA…" | 931×370 px. Kapal tunda milik perusahaan (dikonfirmasi pemilik). |

Temuan dari aset:
- **Resolusi rendah, dan hanya foto ini yang tersedia untuk saat ini.** Foto terlebar hanya 1265 px, sebagian besar 600–1000 px. **Keputusan desain:** desain awal tidak boleh bergantung pada foto layar penuh. Foto dipakai dalam bingkai berukuran sedang (kartu, galeri, bagian samping teks), dan hero dibangun dari warna brand, tipografi, dan animasi, bukan dari satu foto besar. Animasi parallax pada foto dibatasi pada ukuran yang masih tajam.
- **Foto akan diganti dan ditambah oleh admin lewat CMS di kemudian hari** (menu Galeri dan Armada). Karena itu penanganan upload gambar (bagian 5.2) lebih penting: admin bisa mengunggah foto ponsel berukuran besar, sehingga perlu batas ukuran dan resize otomatis agar halaman tetap cepat.
- **Peralatan di foto sudah dikonfirmasi milik perusahaan:** ekskavator (foto1, foto2), kapal tunda (foto8), dan unit pada foto6. Daftar armada yang ditampilkan tetap hanya 4 dump truck dan 1 tongkang. Foto ekskavator dan kapal tunda boleh dipakai di Galeri atau sebagai ilustrasi, tetapi tidak dicantumkan sebagai item di halaman Armada kecuali admin menambahkannya.
- **Belum ada foto kantor.** Bagian atau halaman yang membutuhkannya tidak ditampilkan sampai foto tersedia, bukan diisi foto pengganti.

Klien (11): PT Rapisarana Texpro; PT Masurai Energi Utama; PT Babja Energi Sinar Tama; PT Gelora Sukses Bersama; PT Kurnia Alam Investama; PT Nagame Bara Sinergi; PT Bidukmas; PT MAF Muhammad Alif Al Paqih **[cek]** ejaan; PT Tawan Perkasa Mandiri; PT Sumber Panca Coal Mining; Difan Agro Perkasa **[cek]** tanpa "PT". Pastikan setiap klien mengizinkan nama atau logonya ditampilkan.

## Kesimpulan

**Astro SSR + React CSR + Hono + D1 + Cloudflare Workers** adalah pilihan utama untuk kebutuhan ini, dengan keputusan: konten tampil instan setelah publish (tanpa cache), situs dua bahasa, field tetap per jenis konten, kontak lewat WhatsApp dan email, Workers Free dengan kesiapan performa diverifikasi melalui pengukuran, dan keamanan di bagian 9 wajib dipenuhi.

Bukan sekadar membangun company profile, tetapi membangun **Reusable Company Profile Starter Kit** dengan fondasi CMS dan backend yang dapat dikembangkan menjadi aplikasi bisnis tanpa harus mengganti keseluruhan tech stack.
