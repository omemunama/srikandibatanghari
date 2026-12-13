# Checklist Keamanan

Pemetaan setiap butir **spec bagian 9** (`company-profile-tech-stack.md`, "Persyaratan Keamanan") ke bukti: file tes (nama tes), lokasi konfigurasi, atau langkah peluncuran. Dibuat di Task 19; diperbarui setiap kali ada perubahan yang menyentuh keamanan.

Status: **Terpenuhi** (kode dan tes ada), **Sebagian** (ada celah yang dicatat), **Ditunda Phase 2**, **Tindakan pemilik saat peluncuran** (hanya bisa dilakukan di akun Cloudflare/Google).

Perintah verifikasi: `pnpm test` (seluruh monorepo), `pnpm build`, `pnpm audit`.

## 1. Pemetaan butir spec bagian 9

### 1.1 Admin satu origin dengan situs publik

| Butir spec | Status | Bukti |
|---|---|---|
| Sanitasi HTML Tiptap di server (allowlist tag/atribut) | Terpenuhi | `packages/core/src/sanitize.ts`; `packages/core/src/sanitize.test.ts`: blok `sanitizeRichText > brief payloads` dan `adversarial payloads` (tes per payload), `is idempotent`, `output re-parses to allowed tags and attributes only`, `keeps its invariants on randomised token soup`, tes performa 1 MB. Dipakai saat menyimpan (`admin-service.ts`), bukan hanya di UI. |
| Content Security Policy | Terpenuhi | `apps/web/src/security-headers.ts`; `apps/web/src/security-headers.test.ts`: `adds Content-Security-Policy with frame-ancestors 'none', base-uri 'self', form-action 'self'`, `img-src allows self, the media origin and data:`, `the rest of the public policy is exact: ...`, `the admin policy differs only by allowing inline <style> elements ...`. Terpasang di semua respons Worker oleh `routeRequest` (`apps/web/src/router.test.ts`, blok `routeRequest security headers`). Detail di bagian 2. |
| Cookie session `HttpOnly` + `Secure` + `SameSite` | Terpenuhi | `packages/api/src/auth/session.ts` (`sessionCookie`); `packages/api/src/auth/session.test.ts`: `contains HttpOnly, SameSite=Lax, Path=/`, `has Secure when secure=true`, `has no Secure when secure=false`, `clearSessionCookie expires the cookie`. Awalan `__Host-` di https: `require-admin.test.ts` (`reads the __Host- cookie when APP_ORIGIN is https`). Cookie OAuth: `auth/routes.test.ts` (`marks the OAuth cookies Secure when APP_ORIGIN is https`). Token sesi disimpan sebagai hash: `session.test.ts` (`stored session id is hashed (no plaintext token in db)`). `Secure` hanya aktif bila `APP_ORIGIN` berawalan `https://`, jadi `.dev.vars` produksi wajib memakai https (lihat bagian 4). |
| Cek header `Origin` pada request yang mengubah data | Terpenuhi | `packages/api/src/middleware/same-origin.ts`; `same-origin.test.ts`: `requireSameOrigin POST with other Origin → 403`, `rejects every mutating method without Origin, with Origin "null", or a look-alike origin`, `fails closed when APP_ORIGIN is missing or invalid`. Dipasang pada `/api/auth/*` dan `/api/admin/*` (`app.ts`). Dibuktikan di rute: `content.test.ts` (`a mutating request without a matching Origin is refused`, `a PUT without a matching Origin → 403, and nothing is written`), `media.test.ts` (`a foreign Origin → 403 and nothing stored`, `... nothing deleted`), `auth/routes.test.ts` (`POST /api/auth/logout requires same Origin`). Token CSRF tidak dipakai; lihat bagian 3. |

### 1.2 Google OAuth

| Butir spec | Status | Bukti |
|---|---|---|
| Hanya email di allowlist yang boleh login | Terpenuhi | `packages/api/src/auth/allowlist.ts`; `allowlist.test.ts`: `rejects email not in allowlist`, `matches case-insensitively`, `rejects everyone when the allowlist is empty or blank`, `has no wildcard and no partial matching`; `auth/routes.test.ts`: `callback redirects a non-allowlisted email to forbidden and creates no session`, `rejects everyone when ADMIN_EMAILS is empty`. |
| Verifikasi `email_verified` | Terpenuhi | `allowlist.test.ts` (`rejects unverified email`); `google.test.ts` (`treats anything but boolean true as unverified`, `rejects wrong audience, wrong issuer, expired token, missing email, garbage`); `auth/routes.test.ts` (`redirects an allowlisted but unverified email to forbidden and creates no session`). PKCE + state: `redirects to Google with PKCE (S256) and short-lived, path-scoped state/verifier cookies`, `callback redirects a state mismatch ...`. |
| Otorisasi dan role dicek di server, bukan di UI | Terpenuhi | Semua `/api/admin/*` lewat `requireAdmin` (`app.ts`). `require-admin.test.ts`: `requireAdmin without cookie → 401 json`, `rejects an expired session with 401`, `rejects a live session whose email was removed from ADMIN_EMAILS`. Halaman pratinjau memakai pemeriksaan sesi yang sama: `apps/web/src/lib/preview.test.ts` (`rejects a session whose email is no longer on the allowlist`). Satu peran admin di Phase 1. |

### 1.3 Turnstile

| Butir spec | Status | Bukti |
|---|---|---|
| Token Turnstile diverifikasi di server | Ditunda Phase 2 | Tidak ada formulir publik di Phase 1 (kontak hanya WhatsApp dan email). CSP saat ini `frame-src 'none'` dan `script-src 'self'`; saat Turnstile ditambahkan, CSP harus diperlonggar secukupnya: `script-src https://challenges.cloudflare.com`, `frame-src https://challenges.cloudflare.com`, `connect-src` bila perlu, dan tesnya diperbarui. |

### 1.4 Upload ke R2

| Butir spec | Status | Bukti |
|---|---|---|
| Batasi tipe MIME dan ukuran | Terpenuhi | `packages/shared/src/media-rules.ts`; `media-rules.test.ts`: `0 bytes → empty`, `10 MB + 1 → too_large`, `exactly 10 MB is still allowed`, `png declared but jpeg bytes → content_mismatch`, `types outside the three rasters are refused whatever the content`, `GIF bytes declared as an allowed type → content_mismatch`, `decompression bomb: ...`. Rute: `media.test.ts`: `the key extension and stored type come from the bytes, not the filename`, `a file of 10 MB + 1 → 413 and nothing stored`, `a declared Content-Length over the limit → 413 before the body is read`, `a body larger than the limit without (or with a lying) Content-Length → 413, nothing stored`. |
| Tolak atau sanitasi SVG | Terpenuhi (ditolak) | `media-rules.test.ts`: `svg content with image/svg+xml → type_not_allowed`, `svg content declared as image/png → content_mismatch`, polyglot (`JPEG magic followed directly by <script>`, `PNG with an SVG payload right after IHDR`). Hanya JPEG, PNG, WebP. Logo SVG milik situs sendiri ada di `apps/web/public/brand/` (aset repo, bukan upload); `public/_headers` memberinya CSP `default-src 'none'`. |
| Jangan buka bucket untuk listing publik | Terpenuhi (kode) + Tindakan pemilik saat peluncuran | Kode tidak pernah memakai `list` publik; bucket `MEDIA` hanya diakses lewat binding dan subdomain media (`wrangler.jsonc`, komentar di binding `MEDIA`). Bucket cadangan `BACKUPS` terpisah dan tidak boleh diberi domain kustom atau `r2.dev`. Saat peluncuran: sambungkan hanya **custom domain** subdomain media ke bucket `MEDIA`, nonaktifkan akses `r2.dev` publik, dan jangan beri domain ke `sbi-backups`. |
| Respons dev-media aman | Terpenuhi | `media.test.ts`: `streams the object locally with the stored mime and safe headers`, `outside localhost → 404 json`, `key traversal or odd keys → 404`. |

### 1.5 Rate limiting

| Butir spec | Status | Bukti |
|---|---|---|
| Login | Terpenuhi | `packages/api/src/middleware/rate-limit.ts`; `auth/routes.test.ts`: `login start is rate limited to 10 per minute per IP`; `rate-limit.test.ts`: `rateLimit 11th request in a minute → 429`, `counts each client IP separately`, `starts a fresh window after the minute ends`. |
| Upload | Terpenuhi | `media.test.ts`: `rate limit: the 31st upload in a minute → 429 with Retry-After; per admin`, `GET and DELETE do not touch the rate limiter`. |
| Endpoint formulir publik | Ditunda Phase 2 | Belum ada formulir. |

### 1.6 Audit log

| Butir spec | Status | Bukti |
|---|---|---|
| Aksi admin (ubah, hapus, publish) tercatat | Terpenuhi | `packages/core/src/audit.ts`; `audit.test.ts`: `recordAudit inserts a row with actor, action, entity, entityId and timestamp`; `admin-service.test.ts` blok `audit`: `every mutation writes an audit row`, `a rejected mutation writes no audit row and changes nothing`, `writes one audit row per save, in the same batch as the change`; upload dan hapus media: `media-service.test.ts` (`create inserts the row and an upload audit entry in one go`), `media.test.ts` (`deletes the row and the R2 object and writes audit`). Audit log ikut dicadangkan (`backup.ts`). |

### 1.7 Secrets

| Butir spec | Status | Bukti |
|---|---|---|
| `.dev.vars` tidak masuk repository | Terpenuhi | `.gitignore` memuat `.dev.vars` dan `.dev.vars.*` (kecuali `.dev.vars.example`); tes `apps/web/src/security-headers.test.ts`: `.gitignore contains .dev.vars` dan `.gitignore also covers per-environment .dev.vars.* but keeps the committed example`. Hanya `.dev.vars.example` (placeholder) yang di-commit. |
| Secrets production lewat `wrangler secret` | Tindakan pemilik saat peluncuran | `.dev.vars.example` menyebut ini. Saat peluncuran: `wrangler secret put GOOGLE_CLIENT_SECRET` (dan `GOOGLE_CLIENT_ID`, `ADMIN_EMAILS`); `APP_ORIGIN` (wajib `https://srikandibatanghari.co.id`) dan `MEDIA_BASE_URL` (wajib `https://<subdomain media>`) bukan rahasia dan boleh di `vars`. Klien OAuth production terpisah dari klien lokal. Tidak ada secret di `wrangler.jsonc`. |

### 1.8 Backup D1

| Butir spec | Status | Bukti |
|---|---|---|
| Time Travel aktif | Tindakan pemilik saat peluncuran | Fitur bawaan D1 (retensi 7 hari di Free); otomatis aktif setelah database production dibuat (`wrangler d1 create`). Catat di checklist peluncuran. |
| Ekspor berkala ke R2 | Terpenuhi | `packages/core/src/backup.ts`, cron mingguan di `wrangler.jsonc`; `backup.test.ts`: `prunes to the 8 newest backups`, `never prunes the key it just wrote ...`, `a failed export rejects and deletes nothing`, `export excludes admin_session and rate_limit`; `apps/web/src/scheduled.test.ts`: `logs the error name and message, then rejects so the cron run is recorded as failed`. Bucket cadangan terpisah dari bucket media. |

### 1.9 Dependensi

| Butir spec | Status | Bukti |
|---|---|---|
| Lockfile pnpm | Terpenuhi | `pnpm-lock.yaml` di-commit; versi Astro dan adapter dikunci persis. |
| Audit berkala | Sebagian | `pnpm audit` dijalankan di Task 19 (bagian 5). Belum ada jadwal otomatis (tanpa CI di Phase 1): jalankan `pnpm audit` sebelum setiap deploy. |

### 1.10 Terkait persyaratan proyek lain (bukan butir bagian 9)

| Persyaratan | Status | Bukti |
|---|---|---|
| Pratinjau draf hanya untuk admin, tidak di-cache | Terpenuhi | `apps/web/src/lib/preview.test.ts`: `preview=1 without session behaves as public`, `a client cannot ask for preview with a header`, `preview responses set Cache-Control private, no-store and noindex`, `fails closed when D1 errors: public page, no throw, no drafts`. `withSecurityHeaders` tidak menimpa `Cache-Control` (`does not overwrite an existing Cache-Control`). |
| Respons admin dan auth tidak di-cache | Terpenuhi | `no-store.test.ts`: `admin and auth responses carry Cache-Control: no-store`. Catatan: shell statis `/admin/` dilayani Static Assets dengan `Cache-Control: public, max-age=0, must-revalidate` (selalu revalidasi, tidak berisi data); lihat bagian 3. |

## 2. Content Security Policy dan header

Semua header dipasang oleh `withSecurityHeaders` (`apps/web/src/security-headers.ts`) pada **setiap** respons yang keluar dari Worker, lewat `routeRequest` (`router.ts`): API, aset `/admin` (termasuk 404 dan redirect 307), halaman Astro (termasuk 404 dan galat), dan 500 dari handler yang melempar galat. Aset statis yang dilayani langsung oleh Static Assets (`/_astro/*`, `/brand/*`) tidak melewati Worker; mereka memakai `apps/web/public/_headers`.

### 2.1 CSP per permukaan

Publik (halaman Astro dan `/api`, tanpa HTTPS-upgrade di http):

```text
default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' <origin media> data:; font-src 'self'; connect-src 'self'; object-src 'none'; frame-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests
```

Admin (`/admin*`): sama, ditambah tiga direktif gaya:

```text
... style-src 'self'; style-src-elem 'self' 'unsafe-inline'; style-src-attr 'none'; ...
```

| Sumber | Alasan |
|---|---|
| `default-src 'self'` | Dasar: semua yang tidak disebut hanya dari origin sendiri. |
| `script-src 'self'` | Hasil build admin (Vite) hanya berisi `<script type="module" src>` eksternal (dicek di `apps/web/public/admin/index.html`). Halaman publik: hanya dua modul eksternal `/_astro/*.js` (ClientRouter dan skrip animasi; Task 16, bagian 6.1). Tanpa `unsafe-eval`, tanpa `unsafe-inline`, tanpa hash/nonce. |
| `style-src 'self'` | CSS Tailwind admin eksternal. Publik: `build.inlineStylesheets: "never"` di `astro.config.ts` memaksa CSS Astro menjadi file `/_astro/*.css`. Perubahan gaya lewat JS CSSOM (`el.style.x = ...`, yang dipakai GSAP) tidak dibatasi CSP. |
| Admin: `style-src-elem 'self' 'unsafe-inline'` | **Kompromi.** Tiptap/ProseMirror menyisipkan elemen `<style>` saat editor dibuat (`injectCSS` bawaan; terlihat di build: `createStyleTag`, `injectNonce`). Tanpa ini gaya dasar editor diblokir. Dibatasi pada **elemen** `<style>` dan hanya di `/admin`. |
| Admin: `style-src-attr 'none'` | Atribut `style="..."` inline tidak diizinkan (terverifikasi: tidak ada di admin). |
| `img-src 'self' <media> data:` | `'self'` untuk `/api/dev-media` (lokal) dan logo; `<media>` = origin `MEDIA_BASE_URL` (subdomain R2), hanya bila https dan valid; `data:` untuk gambar inline kecil (ikon CSS). Tanpa `blob:`: admin mengubah ukuran gambar lewat canvas tanpa object URL (tidak ada `createObjectURL`). |
| `font-src 'self'` | Font self-hosted (`@fontsource`, `docs/design/direction.md`); tanpa Google Fonts. |
| `connect-src 'self'` | Admin hanya memanggil `/api`; tidak ada analitik atau API pihak ketiga. |
| `object-src 'none'`, `frame-src 'none'` | Tidak ada plugin atau iframe (peta, video embed) di Phase 1. |
| `base-uri 'self'`, `form-action 'self'` | Mencegah injeksi `<base>` dan pengiriman formulir ke luar. Login admin adalah tautan `<a href="/api/auth/google">` (navigasi tingkat atas, bukan `form` POST) dan callback adalah redirect 302, jadi `form-action` tidak mempengaruhi OAuth (diverifikasi: `Login.tsx` memakai `<a>`). Formulir admin dikirim lewat `fetch` ke origin sendiri. |
| `frame-ancestors 'none'` | Anti-clickjacking (CSP modern); `X-Frame-Options: DENY` menyertai untuk peramban lama. |
| `upgrade-insecure-requests` | Hanya bila permintaan https. Di `http://localhost` direktif ini mengubah subresource menjadi https dan merusak pengembangan lokal. |
| Tanpa `report-uri`/`report-to` | Belum ada endpoint pelaporan (Phase 2). |

`mediaOrigin` berasal dari `mediaOriginFromUrl(env.MEDIA_BASE_URL)`: hanya origin dari URL https yang valid; env kosong, rusak, `http:`, ber-kredensial, atau berisi karakter selain huruf/angka/titik/strip pada host menghasilkan "" (tanpa origin tambahan). Teks mentah env tidak pernah masuk ke CSP (tes `cannot be used to inject CSP directives`).

### 2.2 Header lain

| Header | Nilai | Catatan |
|---|---|---|
| `Strict-Transport-Security` | `max-age=31536000; includeSubDomains` | Hanya di https. **Tanpa `preload`**: preload praktis tidak bisa dibatalkan, dan `includeSubDomains` memengaruhi semua subdomain. Evaluasi `preload` hanya setelah situs stabil berbulan-bulan. Lihat "Tindakan pemilik" di bawah. |
| `X-Content-Type-Options` | `nosniff` | |
| `Referrer-Policy` | `strict-origin-when-cross-origin` | |
| `X-Frame-Options` | `DENY` | Pendamping `frame-ancestors`. |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=(), payment=()` | Minimal; situs tidak memakai fitur tersebut. |
| `Cross-Origin-Opener-Policy` | `same-origin` | Login memakai navigasi tingkat atas, bukan popup, jadi tidak terpengaruh. |
| `Server`, `X-Powered-By` | dihapus bila ada | Cloudflare mengatur header edge-nya sendiri. |

Aturan bila handler sudah mengirim header: `Cache-Control` dan header lain tidak disentuh. Header keamanan non-CSP hanya diisi bila belum ada. CSP milik kita **selalu** dipasang; CSP buatan handler tetap dipertahankan sebagai kebijakan kedua (dipisah koma), sehingga handler hanya bisa memperketat, tidak melonggarkan.

**Tindakan pemilik saat peluncuran:** karena `includeSubDomains`, pastikan semua subdomain `srikandibatanghari.co.id` yang dipakai (subdomain media, webmail/cPanel Rumahweb bila ada) melayani HTTPS sebelum situs diluncurkan. Subdomain http-only akan tidak bisa dibuka di peramban yang sudah mengunjungi situs utama.

### 2.3 Verifikasi di peramban (`wrangler dev` lokal, build nyata)

Build `pnpm build`, lalu `wrangler dev -c apps/web/dist/server/wrangler.json --local` (lokal saja). Dengan sesi admin uji di D1 lokal:

- `/`, `/en/`, `/admin/login`, `/admin/layanan/baru` (editor Tiptap, pemilih media): konsol peramban tanpa pelanggaran CSP. Satu-satunya galat konsol adalah 401 dari pemeriksaan sesi pada halaman login (normal, belum login).
- Probe sengaja di halaman publik diblokir seperti seharusnya: skrip inline, `<style>` inline, atribut `style` inline, gambar dari origin lain; perubahan `el.style.opacity` lewat JS tetap berjalan.
- Elemen `<style>` Tiptap terpasang di admin; `/admin/` tidak punya `[style]` inline.
- Header tiap jalur (`/`, `/en/`, `/admin/`, `/admin/login`, `/api/health`, `/nope`, `/admin/nope.js` 404, `/admin/index.html` 307, `/api/auth/google` 302) diperiksa dengan `curl -i`.

Temuan: halaman 404 bawaan Astro (belum ada `404.astro`) memuat `<style>` inline, sehingga tampil tanpa gaya di bawah CSP. Aman, dan akan diganti halaman 404 bertema di Task 16 (lihat bagian 6). **Selesai di Task 16:** `404.astro` dan `500.astro` bertema (lihat 6.1).

### 2.4 `astro dev` memakai header ini, dengan pelonggaran khusus dev

Pernyataan lama ("`astro dev` tidak melewati `src/worker.ts`") **salah** untuk Astro 7 + `@astrojs/cloudflare` 14: adapter menjalankan dev server lewat `@cloudflare/vite-plugin`, yang memuat `main` dari `wrangler.jsonc` (`src/worker.ts`) di workerd. Jadi `routeRequest` dan `withSecurityHeaders` berlaku juga di `pnpm dev`. Akibatnya CSP produksi memblokir `<style data-vite-dev-id>`, skrip inline, dan HMR milik Vite (halaman tanpa gaya, puluhan galat konsol).

Perbaikan (Task 24), tanpa menyentuh produksi:

- `src/security-headers-dev.ts` (`relaxCspForDev`) menurunkan kebijakan dev dari kebijakan ketat: `'unsafe-inline'` ditambahkan ke `script-src` dan `style-src`, `ws://localhost:*` dan `ws://127.0.0.1:*` ke `connect-src`, `upgrade-insecure-requests` dibuang. Tidak ada `unsafe-eval`, tidak ada `ws:` telanjang. `src/dev-env.ts` mengisi `APP_ORIGIN` dari request loopback bila kosong (agar `/api/dev-media` menyajikan foto tanpa `.dev.vars`).
- `src/worker.ts` memasangnya hanya di bawah `import.meta.env.DEV`, yang diganti `false` saat build; bundler membuang kedua modul. `buildCsp` dan `withSecurityHeaders` tidak berubah perilaku tanpa hook `transformCsp`. Tes menjaga kebijakan ketat (`security-headers.test.ts`, `router.test.ts`: tanpa hook, `script-src`/`style-src` persis `'self'`, `'unsafe-inline'` hanya `style-src-elem` admin).
- Verifikasi build: `pnpm build` lalu `grep -rn "ws://localhost\|relaxCspForDev\|withDevDefaults" apps/web/dist` harus kosong.
- Uji CSP yang sebenarnya tetap lewat build: `pnpm preview:local` (lihat `docs/local-development.md`).

### 2.5 Fitur CSP bawaan Astro

Astro 7.5.0 memiliki `security.csp` (stabil, bukan eksperimental). Tidak dipakai karena: ia hanya mengeluarkan `<meta http-equiv="content-security-policy">` (tanpa header, tanpa `frame-ancestors`); kebijakan meta ditambahkan di atas kebijakan header (keduanya berlaku, irisan), sehingga `script-src 'self'` di header tetap memblokir inline yang di-hash oleh Astro. Selama halaman publik bebas inline (dipaksa lewat dua pengaturan build di `astro.config.ts`), CSP header sudah cukup dan lebih ketat. Bila Task 16 benar-benar butuh script/style inline, opsinya: (a) hindari, jadikan eksternal; (b) aktifkan `security.csp` **dan** hapus `script-src`/`style-src` dari header publik (jadikan meta satu-satunya sumber untuk dua direktif itu), dengan mengubah `buildCsp` dan tesnya; jangan menambahkan `'unsafe-inline'`.

## 3. Risiko yang diterima dan catatan

1. **`style-src-elem 'unsafe-inline'` hanya di `/admin`.** Penyebab: Tiptap menyisipkan `<style>`. Risiko: injeksi `<style>` (eksfiltrasi lewat selector CSS) bila ada XSS di admin; skrip tetap diblokir. Perbaikan di masa depan: buat editor dengan `injectCSS: false` dan sertakan CSS-nya di stylesheet admin, lalu hapus `'unsafe-inline'`. (Perubahan di `apps/admin`, di luar Task 19.)
2. **Tanpa token CSRF.** Perlindungan: cek `Origin` ketat (gagal tertutup, termasuk tanpa header atau `null`) pada semua metode pengubah, serta cookie `SameSite=Lax` dan `HttpOnly` (spec memperbolehkan Origin "atau" token CSRF). Request pengubah dari peramban lama tanpa header `Origin` ditolak, bukan diizinkan.
3. **Tanpa optimistic concurrency pada `PUT`.** Dua admin yang menyunting item yang sama: yang terakhir menyimpan menang. Diterima untuk Phase 1 (satu atau dua admin); semua perubahan tercatat di audit log.
4. **Baris `rate_limit` tidak dipangkas.** Satu baris per kunci (IP atau admin) yang di-upsert; tidak tumbuh per request, tetapi jumlah kunci unik bisa naik pelan. Belum ada cron yang memangkas baris lama. Tabel ini tidak ikut cadangan.
5. **Rate limiting berbasis `CF-Connecting-IP`.** Di balik Cloudflare header ini tepercaya; `wrangler dev` memakai satu kunci bersama.
6. **Turnstile dan rate limit formulir publik** ditunda ke Phase 2 (tidak ada formulir).
7. **Shell admin statis dilayani dengan `Cache-Control: public, max-age=0, must-revalidate`** dari Static Assets (bukan `no-store`). Berisi bundel JS publik tanpa data, selalu direvalidasi; respons API admin dan auth `no-store`. Bila pemilik ingin `no-store` juga untuk shell, tambahkan aturan `/admin/*` di `_headers` (mengorbankan cache bundel ber-hash).
8. **Aset statis langsung** (`/_astro/*`, `/brand/*`) tidak membawa CSP halaman, HSTS, atau COOP (tidak melewati Worker); mereka membawa `nosniff`, `Referrer-Policy`, `X-Frame-Options`, `Permissions-Policy`, dan SVG mendapat CSP `default-src 'none'` (`public/_headers`). HSTS dipasang di respons dokumen, yang selalu dikunjungi lebih dulu.
9. **Galat tak tertangani** di handler menjadi 500 teks polos tanpa isi galat; hanya nama galat yang dicatat di log (tanpa pesan, karena pesan dapat memuat data request seperti cookie).
10. **Log cron cadangan mencatat pesan galat** (D1/R2 tidak menyertakan secret di pesannya) agar kegagalan bisa didiagnosis; cron ditandai gagal (galat dilempar ulang lewat `waitUntil`).
11. **Tanpa `report-uri`** dan tanpa pemantauan pelanggaran CSP di produksi (Phase 2).
12. **Satu peran admin**; semua admin dalam allowlist setara.

## 4. Langkah pemilik saat peluncuran (keamanan)

- [ ] `APP_ORIGIN=https://srikandibatanghari.co.id` (https wajib: mengaktifkan cookie `Secure` + `__Host-` dan cek Origin yang benar).
- [ ] `MEDIA_BASE_URL=https://<subdomain media>` (https; kalau salah atau kosong, gambar dari R2 diblokir CSP).
- [ ] `wrangler secret put` untuk `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `ADMIN_EMAILS`; klien OAuth production dengan redirect URI `https://srikandibatanghari.co.id/api/auth/google/callback`.
- [ ] Bucket media: hanya custom domain; `r2.dev` nonaktif; bucket `sbi-backups` tanpa akses publik apa pun.
- [ ] Pastikan semua subdomain melayani HTTPS (efek `includeSubDomains`). Jangan menambahkan `preload` tanpa keputusan sadar.
- [ ] Cloudflare: aktifkan "Always Use HTTPS" dan TLS minimum 1.2 pada zona.
- [ ] Jalankan `pnpm audit` dan `pnpm test` sebelum deploy pertama.
- [ ] Setelah deploy: `curl -I https://srikandibatanghari.co.id/` dan `/admin/` memuat HSTS dan CSP; buka `/`, `/en/`, `/admin/` dengan konsol terbuka, pastikan tanpa pelanggaran CSP.

## 5. Hasil `pnpm audit` (12 Des 2026, registry publik)

Seluruh dependensi: **4 temuan, semuanya moderate** (0 critical, 0 high, 0 low). Hanya produksi (`--prod`): 3 temuan moderate. Tidak ada dependensi yang diperbarui di Task 19 (hanya dicatat).

| Paket | Advisory | Versi rentan → perbaikan | Jalur | Dampak ke produksi |
|---|---|---|---|---|
| `css-what` 7.0.0 | GHSA-4x64-245j-54h4 (re-emisi delimiter CSS), GHSA-2xp8-p559-r942 (parser stack overflow), GHSA-9j36-46c5-8qff (serialisasi stack overflow) | `<8.1.0` → `>=8.1.0` | `@sbi/web > astro > svgo > css-select > css-what` | Terbawa `astro` (dipakai svgo untuk optimasi SVG saat **build**). Worker tidak memuat atau menjalankan `css-what` pada request; tidak ada input pengguna yang diparse. Risiko praktis rendah. Tunggu rilis Astro yang menaikkan `svgo`/`css-what`. |
| `esbuild` 0.18.20 | GHSA-67mh-4wv8-2f99 (dev server menerima request dari situs mana pun) | `<=0.24.2` → `>=0.25.0` | `@sbi/core > drizzle-kit > @esbuild-kit/esm-loader > ... > esbuild` | Hanya devDependency (alat migrasi), tidak ada di Worker. Hanya relevan bila menjalankan dev server esbuild; kita tidak. |

Tindak lanjut (bukan bagian Task 19): pantau pembaruan `astro` dan `drizzle-kit`; ulangi `pnpm audit` sebelum setiap deploy.

## 6. Yang harus diverifikasi ulang di Task 16 (agar CSP tidak diam-diam rusak atau dilonggarkan)

Task 16 membangun ulang halaman publik. Pengaturan build sudah memaksa semuanya eksternal (`apps/web/astro.config.ts`: `build.inlineStylesheets: "never"` dan `vite.build.assetsInlineLimit: 0`; diuji dengan halaman probe: `<script>` dan `<style>` halaman menjadi `/_astro/*.js` dan `/_astro/*.css`). Setelah Task 16, ulangi di build nyata (`pnpm build`, `wrangler dev -c apps/web/dist/server/wrangler.json --local`) dengan konsol terbuka di `/`, `/en/`, halaman detail, dan halaman 404:

1. **Tidak ada `<script>` tanpa `src` dan tidak ada `<style>` inline** di HTML (`curl -s URL | grep -o '<script[^>]*>\|<style'`). Jangan memakai `is:inline`, `set:html` untuk script, atau `define:vars` (menghasilkan script/style inline). `client:*` (island React) menyisipkan skrip inline `astro-island` dan **melanggar CSP**: hindari island di halaman publik, atau putuskan terlebih dahulu antara hash lewat `security.csp` (bagian 2.5) atau tidak memakai island.
2. **GSAP + ScrollTrigger**: impor dari paket (bundel ke `/_astro/`), bukan CDN. Tanpa `unsafe-eval`. `gsap.set`/`to` memakai CSSOM dan lolos; bila ada kode yang memakai `setAttribute("style", ...)` atau `innerHTML` dengan `style=`, itu diblokir (`style-src-attr` jatuh ke `style-src 'self'`): periksa konsol saat animasi berjalan, termasuk `prefers-reduced-motion`.
3. **View transitions Astro** (bila dipakai): periksa apakah menyisipkan skrip atau gaya inline; bila ya, ganti dengan alternatif tanpa inline.
4. **Font**: self-hosted lewat `@fontsource` dan keluar sebagai file di `/_astro/` (`font-src 'self'`). `assetsInlineLimit: 0` mencegah font kecil di-inline sebagai `data:` (diblokir `font-src 'self'`). Tanpa Google Fonts atau CDN apa pun; bila font dari origin lain dipakai, ubah `font-src` dan tesnya secara sadar.
5. **Gambar**: galeri dan klien dari `MEDIA_BASE_URL` (`img-src` sudah mengizinkan origin itu). Gambar dari origin lain (peta, logo klien eksternal) akan diblokir; jangan menambah origin tanpa memperbarui `buildCsp` dan tes. Latar `url(data:...)` diizinkan hanya untuk gambar.
6. **Halaman 404 dan 500 bertema** (`src/pages/404.astro`, `500.astro`) memakai layout `Base` dengan CSS eksternal; 404 bawaan Astro saat ini memuat `<style>` inline (tampil tanpa gaya).
7. **Embed pihak ketiga** (peta, video, WhatsApp widget, analitik): tidak ada di Phase 1. Tambahan apa pun memerlukan perubahan `frame-src`/`script-src`/`connect-src` di `security-headers.ts` beserta tes `the rest of the public policy is exact`.
8. Setelah selesai, pastikan tes `apps/web/src/security-headers.test.ts` dan `router.test.ts` tetap hijau tanpa kelonggaran baru; kalau terpaksa melonggarkan, catat di bagian 3 dokumen ini.

### 6.1 Hasil verifikasi Task 16 (13 Des 2026)

Build nyata (`pnpm build`), `wrangler dev -c apps/web/dist/server/wrangler.json --local --persist-to .wrangler/state` (lokal saja), Chrome lewat panel peramban dan Chrome headless via DevTools Protocol. **CSP tidak diubah**; `security-headers.test.ts` dan `router.test.ts` tetap hijau tanpa kelonggaran.

| Butir | Hasil |
|---|---|
| 1. Skrip/gaya inline | `curl -s / \| grep -o '<script[^>]*>\|<style\| style="'` pada `/`, `/en/`, 404, dan 500: hanya dua `<script type="module" src="/_astro/...">` (ClientRouter dan `scripts/animations.ts`), nol `<style>`, nol atribut `style`. Tidak ada `is:inline`, `define:vars`, `set:html`, `client:*`, atau `transition:*`. |
| 2. GSAP + ScrollTrigger + Lenis (SplitText dihapus di putaran perbaikan 1) | Paket npm dibundel menjadi chunk `/_astro/` dan diimpor dinamis setelah paint pertama; tanpa CDN, tanpa `unsafe-eval`. Semua gaya lewat CSSOM (`gsap.set/to`, `el.style.x`) atau Web Animations API. Konsol nol pelanggaran setelah: muat awal dan animasi hero, scroll seluruh halaman (A2-A6, parallax), menu ponsel, enam navigasi klien berturut-turut. Catatan: ScrollTrigger berisi `document.body.setAttribute("style", "")` saat inisialisasi (bila `<body>` tanpa atribut style); di Chrome hal itu tidak memunculkan laporan pada halaman ini, sedangkan probe `setAttribute('style', ...)` buatan sendiri di halaman yang sama **dilaporkan dan diblokir** (bukti bahwa pendengar dan konsol memang menangkap pelanggaran). Jangan memakai `pin` atau `Flip` tanpa memeriksa ulang (keduanya memakai `setAttribute("style")`). Dengan `prefers-reduced-motion: reduce` (diemulasikan via CDP `Emulation.setEmulatedMedia`) chunk GSAP dan Lenis sama sekali tidak dimuat. |
| 3. View transitions | Astro 7.5: komponen `<ClientRouter />` dari `astro:transitions`. Skripnya modul terbundel; gaya route announcer ikut CSS eksternal. Router hanya menyisipkan `<script type="module" src="data:...">` bila ada modul inline di halaman (tidak ada di sini, dan `data:` memang diblokir `script-src 'self'`). Direktif `transition:*` tidak dipakai. Animasi bawaan view transition dimatikan di CSS; tirai A7 (220 ms + 280 ms) memakai Web Animations API. Enam navigasi saklar bahasa: `astro:before-preparation` ke `astro:after-swap` sekitar 235 ms, jumlah callback `requestAnimationFrame` per detik sama sebelum dan sesudah (tidak ada loop ganda), nol pelanggaran CSP. |
| 4. Font | `@fontsource` (latin, woff2) keluar sebagai file `/_astro/*.woff2` ber-hash; `assetsInlineLimit: 0` mencegah `data:`. Tanpa Google Fonts. Paket juga mengeluarkan berkas `.woff` cadangan yang tidak diminta peramban modern. |
| 5. Gambar | Foto dan logo klien dari `mediaUrl()` (lokal `/api/dev-media/...`, produksi `MEDIA_BASE_URL`); grain PNG dan logo-mask SVG sebagai file `/_astro/`; favicon `/favicon.svg` (aset statis, CSP SVG dari `_headers`). Tidak ada origin gambar baru. |
| 6. 404 dan 500 | `src/pages/404.astro` (status 404) dan `500.astro` (status 500; diuji dengan instans `wrangler dev` kedua berbasis D1 kosong sehingga `getHome` gagal) memakai layout `Base` dengan CSS eksternal, tanpa akses D1. Data Beranda kini dibaca di frontmatter halaman (sebelum streaming), sehingga galat D1 menjadi halaman 500 bertema, bukan respons yang terputus. |
| 7. Embed pihak ketiga | Tidak ada. |
| 8. Header | `curl -I http://localhost:8787/` dan `/tidak-ada` tetap membawa `Content-Security-Policy` yang sama persis. |

### 6.2 Hasil verifikasi Task 17: halaman dalam (13 Des 2026)

Build nyata (`pnpm --filter @sbi/web build`), `wrangler dev -c apps/web/dist/server/wrangler.json --local --persist-to .wrangler/state` (lokal saja, D1 lokal; tanpa akses remote). Halaman: `/tentang`, `/layanan`, `/layanan/<slug>`, `/armada`, `/galeri` (termasuk `?kategori=`), `/kontak` dan padanan `/en/...`, plus 404 bertema untuk slug tak dikenal/Draft. **CSP tidak diubah.**

| Butir | Hasil |
|---|---|
| 1. Skrip/gaya inline | `curl -s URL \| grep -o '<script[^>]*>\|<style\| style="'` pada semua halaman di atas dan 404: hanya `<script type="module" src="/_astro/...">` (ClientRouter, `scripts/animations.ts`, dan di Galeri saja `scripts/lightbox.ts`), nol `<style>`, nol atribut `style`. Tidak ada `is:inline`, `define:vars`, `client:*`, `transition:*`. |
| 2. `set:html` | Hanya dua tempat, keduanya posisi isi elemen (`<div class="teks-kaya" set:html>`): isi Tentang Kami dan deskripsi layanan. Nilainya sudah disanitasi saat disimpan admin (`admin-service.ts`) dan **disanitasi ulang saat render** (`lib/rich-text.ts`, `sanitizeRichText`), sehingga baris yang ditulis di luar admin pun tidak bisa menyisipkan markup. Keluaran sanitiser hanya berisi tag allowlist dan `href` tervalidasi dengan `rel="noopener noreferrer"` tetap; tidak pernah dipakai di atribut atau `<meta>`. |
| 3. Lightbox Galeri (A10) | `<dialog>` bawaan, modul eksternal `scripts/lightbox.ts` (sekitar 3,4 KB mentah, 1,4 KB gzip; hanya dimuat di Galeri). Gaya hanya lewat Web Animations API; ukuran gambar lewat atribut `width`/`height` (bukan `style`). Penguncian scroll halaman lewat CSS `html:has(.lightbox[open])`. |
| 4. Tautan eksternal | Semua tautan WhatsApp (`wa.me`) dan media sosial memakai `target="_blank" rel="noopener noreferrer"` (sebelumnya `noopener` saja di beberapa komponen Beranda). `mailto:` tanpa `target`. Nomor WhatsApp tak valid menyembunyikan tombol. |
| 5. Gambar | Foto layanan, armada, galeri, dan Tentang dari `mediaUrl()` (lokal `/api/dev-media/...`); tidak ada origin baru. Tautan tanpa JS di sel Galeri menuju berkas gambar di origin yang sama. |
| 6. Pelanggaran CSP di peramban | Pendengar `securitypolicyviolation` dipasang di dokumen, lalu 26 navigasi klien (ClientRouter) melewati semua halaman ID/EN, saklar bahasa bolak-balik, scroll penuh tiap halaman (A2-A5), buka/tutup lightbox dengan keyboard: **nol pelanggaran**, konsol tanpa galat dari navigasi klik nyata. Satu `TimeoutError: Transition was aborted because of timeout in DOM update` muncul hanya saat navigasi beruntun lewat skrip di panel peramban yang tersembunyi (tab latar, `requestAnimationFrame` diperlambat); tidak muncul pada klik nyata. Bukan masalah CSP. |
| 7. Header dan HEAD | `curl -I` pada semua halaman di atas: status sama dengan GET (200; 404 untuk slug Draft/tak dikenal), CSP yang sama persis. 404 slug kini halaman bertema (`text/html`), bukan teks polos. |
| 8. Pratinjau | `?preview=1` tanpa sesi admin = halaman publik (Draft tetap 404, tanpa `Cache-Control: private`). Pratinjau dengan sesi admin tidak diuji di peramban (perlu login Google); diuji di `apps/web/src/lib/preview.test.ts` (termasuk header `private, no-store` + `noindex` pada 404 pratinjau). |
