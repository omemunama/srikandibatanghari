# Company Profile PT Srikandi Batanghari Indonesia — Rencana Implementasi

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Membangun website company profile dua bahasa (Indonesia dan English) dengan CMS admin buatan sendiri, berjalan dalam satu Cloudflare Worker, dan tayang di `srikandibatanghari.co.id`.

**Architecture:** Satu Worker berisi Astro SSR (halaman publik, tanpa cache HTML) dan Hono (`/api/*`); CMS React + Vite dilayani sebagai Static Assets di `/admin`. Halaman publik memanggil service layer langsung; CMS memanggil Hono. Data di D1 (Drizzle), gambar di R2. Monorepo pnpm: `@sbi/shared` (tipe, validasi, util murni), `@sbi/core` (skema, repositori, service), `@sbi/api` (Hono, auth), `@sbi/web` (Astro + entrypoint Worker), `@sbi/admin` (React).

**Tech Stack:** Astro 7.5.0, `@astrojs/cloudflare` 14.4.11, Hono, React + Vite, Tailwind CSS, GSAP + ScrollTrigger, shadcn/ui, TanStack Query, React Hook Form + Zod, Tiptap, Drizzle ORM + Drizzle Kit, Cloudflare D1 dan R2, Arctic (Google OAuth), Vitest, pnpm, Wrangler `^4.125.0`, Node `>=22.23.4`.

**Spec:** `/Users/nursulaeman/Projects/imel/srikandibatanghari/company-profile-tech-stack.md` (disetujui pemilik). Rencana ini dan spec dibaca bersama.

## Global Constraints

- Versi: `astro` 7.5.0, `@astrojs/cloudflare` 14.4.11 (peer: `astro ^7.4.0`, `wrangler ^4.125.0`), Node `>=22.23.4`, pnpm; versi dikunci di lockfile.
- Halaman publik dirender SSR pada setiap request, **tanpa cache HTML**. Respons admin, auth, draft, dan pratinjau tidak boleh di-cache.
- Bahasa: Indonesia di `/`, English di `/en/`, satu slug untuk kedua bahasa, `hreflang` di setiap halaman. Antarmuka admin hanya Bahasa Indonesia.
- Field dua bahasa: isian Indonesia wajib untuk publish; English opsional dan **jatuh ke teks Indonesia per field** bila kosong.
- Field tetap per jenis konten; tanpa page builder. Tiptap hanya untuk kolom deskripsi panjang.
- Draft/Published: satu baris per item; menyimpan item Published langsung mengubah situs. Pengaturan Perusahaan dan Tentang Kami tanpa status. Bagian dengan field kosong disembunyikan di situs publik.
- Kontak hanya WhatsApp dan email; **tanpa formulir**, tanpa Turnstile di Phase 1. Nomor WhatsApp `087872611698` → `https://wa.me/6287872611698`.
- Di luar Phase 1: artikel, portofolio, animasi 3D, formulir kontak, peran admin tambahan.
- Warna brand hijau `#008352`. Hero tidak dibangun dari satu foto layar penuh (foto asli beresolusi rendah, lebar maksimum 1265 px).
- Hosting **Workers Free**, sesuai koreksi pemilik 15 Desember 2026. Jika p95 CPU belum di bawah 10 ms, optimalkan dan uji ulang; upgrade bukan bagian rencana release.
- Dua lingkungan saja: lokal dan production. Tanpa staging dan tanpa CI/CD; deploy lewat Wrangler. Migrasi diuji di D1 lokal dulu.
- Domain `srikandibatanghari.co.id`; `www` dialihkan ke domain utama. Akun Cloudflare dan Google Cloud: `srikandibatangharidev@gmail.com`.
- Keamanan (spec bagian 9): sanitasi HTML Tiptap di server, CSP, cookie `HttpOnly` + `Secure` + `SameSite`, cek `Origin` pada request mengubah data, allowlist email admin + `email_verified`, validasi upload (MIME, ukuran, tanpa SVG), rate limiting login dan upload, audit log, secrets lewat `wrangler secret` (`.dev.vars` tidak di-commit), ekspor D1 berkala.
- Batas upload server 10 MB; gambar diperkecil di browser admin (sisi terpanjang 2400 px) sebelum diunggah. Layanan transformasi gambar berbayar tidak dipakai.

## Review Focus

1. Item Draft atau belum terbit tidak boleh terlihat lewat URL langsung, sitemap, atau halaman bahasa lain: harus 404.
2. Isian English kosong menampilkan teks Indonesia (bukan kosong atau `undefined`), dan `hreflang` tetap terbit.
3. Nomor WhatsApp dengan format tak seragam (`0878…`, `+62 878-7261-1698`, spasi, tanda hubung) menghasilkan tautan `wa.me` yang benar; nomor tak valid menyembunyikan tombol, bukan tautan rusak.
4. Refresh dan deep link `/admin/...` memuat SPA, tetapi `/api/...` yang tak dikenal dan aset `/admin/...` yang hilang mengembalikan 404 (JSON untuk API), bukan halaman HTML SPA.
5. Upload ganjil (0 byte, MIME tidak cocok dengan isi, SVG menyamar, di atas 10 MB) ditolak, dan HTML Tiptap berbahaya dibersihkan.

## Urutan dan Gerbang

- **POC** = Task 1–4 dan 6. Task 5 (riset dan arah desain) boleh berjalan paralel dengan POC.
- **Gerbang 1 (setelah Task 6):** hasil `docs/poc-report.md` dibahas dengan pemilik sebelum Task 7 dan seterusnya.
- **Gerbang 2:** Task 16 tidak dimulai sebelum pemilik menyetujui `docs/design/direction.md` (Task 5).
- Task 7–15 (API dan admin) tidak bergantung pada desain visual. Task 22 (peluncuran) memerlukan tindakan pemilik yang ditandai **[Pemilik]**.

## Struktur File

```text
package.json  pnpm-workspace.yaml  tsconfig.base.json  vitest.workspace.ts  .gitignore  .dev.vars.example
packages/shared/src/   locale.ts kinds.ts validation.ts contact.ts media-rules.ts   (murni, tanpa Drizzle/DOM)
packages/core/src/     schema.ts db.ts public-service.ts admin-service.ts sanitize.ts audit.ts backup.ts seed/   migrations/
packages/api/src/      app.ts env.ts auth/ routes/ middleware/
apps/web/src/          worker.ts router.ts host-policy.ts pages/ pages/en/ views/ layouts/ components/ lib/ scripts/
apps/admin/src/        api/ auth/ layout/ pages/ fields/ lib/
docs/                  design/ poc-report.md security-checklist.md launch-checklist.md
scripts/               smoke.sh prepare-assets.sh
```

---

### Task 1: Monorepo dan satu Worker (Astro + Hono)

**Files:**
- Create: `package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`, `.gitignore`, `vitest.workspace.ts`, `.dev.vars.example`
- Create: `packages/api/{package.json,src/env.ts,src/app.ts,src/app.test.ts}`
- Create: `apps/web/{package.json,astro.config.ts,wrangler.jsonc,src/worker.ts,src/router.ts,src/router.test.ts,src/pages/index.astro}`

**Interfaces:**
- Produces:
  ```ts
  // packages/api/src/env.ts
  export type Env = { DB: D1Database; MEDIA: R2Bucket; BACKUPS: R2Bucket; ASSETS: Fetcher;
    GOOGLE_CLIENT_ID: string; GOOGLE_CLIENT_SECRET: string; ADMIN_EMAILS: string;
    APP_ORIGIN: string; MEDIA_BASE_URL: string }
  // packages/api/src/app.ts
  export function createApi(): Hono<{ Bindings: Env }>   // GET /api/health → {"ok":true}
  // apps/web/src/router.ts
  export type Deps = { api: { fetch(r: Request, e: Env, c: ExecutionContext): Response | Promise<Response> };
                       astro: (r: Request, e: Env, c: ExecutionContext) => Promise<Response> }
  export function routeRequest(r: Request, e: Env, c: ExecutionContext, d: Deps): Promise<Response>
  ```

- [ ] **Step 1:** `git init`; buat workspace pnpm dengan `engines.node >=22.23.4`; pasang `astro@7.5.0`, `@astrojs/cloudflare@14.4.11`, `wrangler@^4.125.0`, `hono`, `vitest`, `typescript`. `.gitignore` memuat `node_modules`, `dist`, `.wrangler`, `.dev.vars`. Commit.
- [ ] **Step 2: Tulis tes yang gagal.** `router.test.ts`: `routes /api/health to api`, `routes /api (tanpa sub-path) to api`, `routes / to astro`. `app.test.ts`: `GET /api/health returns 200 and {ok:true}` lewat `createApi().request('/api/health')`.
- [ ] **Step 3:** Jalankan `pnpm vitest run` — Expected: FAIL (modul belum ada).
- [ ] **Step 4:** Implementasikan `createApi` dan `routeRequest` (jalur `/api` atau `/api/*` → `api`, selain itu → `astro`).
- [ ] **Step 5:** Pasang entrypoint `apps/web/src/worker.ts` sesuai dokumentasi adapter: `main` di `wrangler.jsonc` menunjuk file ini, mengimpor `handle` dari `@astrojs/cloudflare/handler` (periksa tanda tangan fungsinya di dokumentasi adapter 14.4.11), dan mengekspor `{ fetch }` yang memanggil `routeRequest`. Aktifkan `nodejs_compat`. `astro.config.ts`: `output: 'server'`, adapter Cloudflare.
- [ ] **Step 6: Verifikasi.** `pnpm vitest run` → PASS. `pnpm --filter @sbi/web build` sukses. `pnpm --filter @sbi/web dev`, lalu `curl -s localhost:4321/api/health` → `{"ok":true}` dan `curl -sI localhost:4321/` → `200`. Ini memenuhi kriteria POC 1. Commit.

### Task 2: Shell CMS di `/admin` dengan fallback SPA terbatas

**Files:**
- Create: `apps/admin/{package.json,vite.config.ts,index.html,src/main.tsx,src/App.tsx}`
- Modify: `apps/web/src/router.ts`, `apps/web/src/router.test.ts`, `apps/web/wrangler.jsonc`, `package.json` (skrip `build`)

**Interfaces:**
- Consumes: `routeRequest`, `Env.ASSETS` dari Task 1.
- Produces: `routeRequest` menangani `/admin` dan `/admin/*`; admin dibangun ke `apps/web/public/admin` dengan `base: '/admin/'`. Skrip root `build` = build admin lalu build web. Proxy dev Vite meneruskan `/api` ke `http://localhost:4321` dengan header `origin` diganti `http://localhost:4321` (supaya cek Origin di Task 7 lolos saat dev).

- [ ] **Step 1: Tes gagal** di `router.test.ts` (ASSETS berupa stub): `admin deep link falls back to index.html` (`/admin/layanan/3` → ASSETS 404 → isi `/admin/index.html`); `admin missing asset stays 404` (`/admin/assets/missing.js` → 404, bukan HTML); `public path unaffected` (`/tentang` → `astro` dipanggil); `unknown api path returns json 404` (`/api/nope` → 404 dengan `content-type` JSON).
- [ ] **Step 2:** Jalankan tes → FAIL.
- [ ] **Step 3:** Implementasi: untuk `/admin*`, panggil `env.ASSETS.fetch(req)`; bila 404 **dan** segmen terakhir path tanpa ekstensi → kembalikan `ASSETS.fetch('/admin/index.html')`. `app.notFound` di Hono mengembalikan `{"error":{"code":"not_found"}}` 404. Atur `assets.run_worker_first` hanya untuk `/api/*` dan `/admin*` di `wrangler.jsonc` (cek sintaks pola di dokumentasi Wrangler).
- [ ] **Step 4:** Buat shell React minimal yang merender `<div id="root">Admin</div>`.
- [ ] **Step 5: Verifikasi.** Tes PASS. `pnpm build`, lalu `pnpm --filter @sbi/web exec wrangler dev` dan `curl -s localhost:8787/admin/layanan/3 | grep 'id="root"'` menghasilkan baris; `curl -s -o /dev/null -w '%{http_code}' localhost:8787/admin/assets/nope.js` → `404`. Memenuhi kriteria POC 2. Commit.

### Task 3: Skema konten, migrasi, repositori, dan harness uji

**Files:**
- Create: `packages/shared/src/{locale.ts,kinds.ts,locale.test.ts}`
- Create: `packages/core/{package.json,drizzle.config.ts,src/schema.ts,src/db.ts,src/public-service.ts,src/public-service.test.ts,migrations/,vitest.config.ts}`

**Interfaces:**
- Produces (shared):
  ```ts
  export type Locale = 'id' | 'en'; export const defaultLocale: Locale = 'id'
  export type Status = 'draft' | 'published'
  export type ListKind = 'services'|'fleet'|'areas'|'industries'|'clients'|'gallery'
  export function localize<T extends object>(rows: Array<T & { locale: Locale }>, locale: Locale): Omit<T,'locale'> & { fellBack: boolean }
  ```
- Produces (core):
  ```ts
  export type Db = DrizzleD1Database<typeof schema>
  export function getDb(d1: D1Database): Db
  export function createPublicService(db: Db, opts?: { includeDrafts?: boolean }): {
    getHome(locale: Locale): Promise<HomeData>
    listServices(locale: Locale): Promise<ServiceView[]>
    getService(slug: string, locale: Locale): Promise<ServiceView | null>
    listFleet(l: Locale): Promise<FleetView[]>; listGallery(l: Locale): Promise<GalleryView[]>
    getAbout(l: Locale): Promise<AboutView | null>; getSettings(l: Locale): Promise<SettingsView | null>
    listPublishedSlugs(): Promise<string[]> }
  ```
- Skema (Drizzle sqlite): setiap entitas daftar punya `id`, `status`, `sortOrder`, `createdAt`, `updatedAt` dan tabel `<entitas>_translation (entityId, locale, …)` dengan primary key `(entityId, locale)`. Entitas dan field tak-terjemahan: `service(slug unique, photoMediaId)`, `fleet_item(category: dump_truck|excavator|barge|tugboat|other, name, quantity, photoMediaId)`, `service_area(name, province, kind: city|port)`, `industry(icon)`, `client(name, logoMediaId?)`, `gallery_item(mediaId, category: fleet|office)`; singleton `settings(id=1: companyName, phone, whatsapp, email, address, socialLinks json, logoMediaId, ogMediaId)`, `about(id=1: foundedYear, photoMediaId, legalDocs json)`; lain-lain `media(key, mime, size, width, height)`, `admin_session(idHash, email, expiresAt)`, `audit_log(actorEmail, action, entity, entityId, at)`, `rate_limit(key, windowStart, count)`. Field terjemahan: `service(title, summary, descriptionHtml, photoAlt, metaTitle, metaDescription)`, `fleet_item(specs)`, `industry(name, description)`, `gallery_item(caption, alt)`, `settings(tagline, seoTitle, seoDescription)`, `about(title, bodyHtml, vision, mission, metaTitle, metaDescription)`.

- [ ] **Step 1: Tes gagal** di `locale.test.ts`: `localize en falls back per field to id when en empty`, `localize en uses en when present`, `localize id ignores en`, `localize marks fellBack true only when any field fell back`.
- [ ] **Step 2:** Implementasikan `localize` → tes PASS. Commit.
- [ ] **Step 3: Harness uji D1.** Konfigurasikan Vitest untuk runtime Workers dengan `@cloudflare/vitest-pool-workers` (binding D1, migrasi diterapkan di setup). Bila paket tidak mendukung versi vitest/wrangler terpasang, pakai `better-sqlite3` + `drizzle-orm/better-sqlite3` dan catat pilihan di `docs/poc-report.md`. Ini memenuhi kriteria POC 6.
- [ ] **Step 4:** Tulis `schema.ts`, jalankan `drizzle-kit generate` → `migrations/`. Skrip `db:migrate:local` memakai `wrangler d1 migrations apply --local`.
- [ ] **Step 5: Tes gagal** di `public-service.test.ts`: `listServices excludes draft`, `listServices orders by sortOrder`, `getService returns null for draft slug`, `getService with includeDrafts returns draft`, `getService en falls back to id title when en empty`, `getHome calls D1Database.batch exactly once` (bungkus `env.DB` dengan Proxy penghitung), `listPublishedSlugs excludes draft`.
- [ ] **Step 6:** Implementasikan `createPublicService`; `getHome` mengumpulkan settings, layanan, industri, armada, area, dan klien dalam satu `db.batch`. Jalankan tes → PASS. Commit.

### Task 4: Routing dua bahasa dan Beranda dari D1

**Files:**
- Create: `apps/web/src/i18n/{locales.ts,hreflang.ts,hreflang.test.ts,ui.ts}`, `apps/web/src/layouts/Base.astro`, `apps/web/src/pages/en/index.astro`, `packages/core/src/seed/dev-seed.ts`
- Modify: `apps/web/astro.config.ts`, `apps/web/src/pages/index.astro`

**Interfaces:**
- Consumes: `createPublicService`, `Locale` (Task 3).
- Produces:
  ```ts
  export function localePath(locale: Locale, path: string): string
  export function alternateLinks(origin: string, pathWithoutLocale: string): { hreflang: 'id'|'en'|'x-default'; href: string }[]
  export function applySeed(db: Db): Promise<void>   // idempotent; fixture dev minimal (3 layanan, armada, klien)
  ```

- [ ] **Step 1: Tes gagal** `hreflang.test.ts`: `localePath('en','/') === '/en/'`; `localePath('id','/layanan/sewa-tongkang') === '/layanan/sewa-tongkang'`; `localePath('en','/layanan/sewa-tongkang') === '/en/layanan/sewa-tongkang'`; `alternateLinks('https://srikandibatanghari.co.id','/')` berisi `id` → `https://srikandibatanghari.co.id/`, `en` → `https://srikandibatanghari.co.id/en/`, `x-default` sama dengan `id`.
- [ ] **Step 2:** Jalankan → FAIL; implementasikan → PASS.
- [ ] **Step 3:** Konfigurasikan i18n Astro: `defaultLocale: 'id'`, `locales: ['id','en']`, tanpa prefix untuk default (periksa nama opsi di dokumentasi Astro 7). Pastikan `/admin` dan `/api` tidak dibajak routing i18n.
- [ ] **Step 4:** `Base.astro` memuat `<html lang>`, tautan `hreflang` dari `alternateLinks`. Beranda memanggil `createPublicService(getDb(env.DB)).getHome(locale)` dan merender judul perusahaan, tagline, dan daftar layanan (tampilan sementara; desain final di Task 16). Tulis `dev-seed.ts` dan skrip `db:seed:local`.
- [ ] **Step 5: Verifikasi.** `pnpm --filter @sbi/core db:migrate:local && pnpm --filter @sbi/core db:seed:local`; `pnpm --filter @sbi/web dev`; `curl -s localhost:4321/ | grep 'YOUR TRUSTED PARTNER IN MINING, TRANSPORTATION & LOGISTICS'`; `curl -s localhost:4321/en/ | grep '<html lang="en"'`; kedua halaman memuat `hreflang`; `/admin/` dan `/api/health` tetap berfungsi. Memenuhi kriteria POC 8. Commit.

### Task 5: Riset referensi dan arah desain (Gerbang 2)

**Files:** Create `docs/design/references.md`, `docs/design/direction.md`

- [ ] **Step 1:** Kumpulkan minimal 8 situs company profile perusahaan sejenis (logistik, transportasi tambang, sewa truk/tongkang/alat berat; lokal dan internasional) memakai peramban bawaan atau pencarian web. Catat URL, kekuatan, dan kelemahan tiap situs di `references.md`.
- [ ] **Step 2:** Pilih 3 terbaik dan ekstrak pola untuk: struktur halaman, hero, penyajian armada, penyajian klien dan kepercayaan, ajakan menghubungi, dan penanganan foto beresolusi rendah.
- [ ] **Step 3:** Panggil skill `frontend-design` dengan masukan: palet berbasis `#008352`, tipografi, bahasa animasi GSAP (parallax, scroll animation, page transition), hero tanpa foto layar penuh, foto dipakai dalam bingkai sedang. Tulis hasilnya di `direction.md` beserta token desain (warna, skala tipografi, spasi).
- [ ] **Step 4:** Tunjukkan `references.md` dan `direction.md` ke pemilik. **Jangan lanjut ke Task 16 sebelum pemilik menyetujui**; tulis "Disetujui pemilik pada <tanggal>" di `direction.md`. Commit.

### Task 6: Kebijakan host, deploy POC ke workers.dev, dan verifikasi Workers Free (Gerbang 1)

**Files:**
- Create: `apps/web/src/host-policy.ts`, `apps/web/src/host-policy.test.ts`, `docs/poc-report.md`
- Modify: `apps/web/src/router.ts`

**Interfaces:**
- Produces: `export function applyHostPolicy(req: Request, env: Pick<Env,'APP_ORIGIN'>): Response | null` (balasan 301 atau `null`) dan `export function withHostHeaders(req: Request, res: Response): Response`. `routeRequest` memanggil keduanya.

- [ ] **Step 1: Tes gagal:** `www host redirects 301 preserving path and query` (`https://www.srikandibatanghari.co.id/layanan?a=1` → `https://srikandibatanghari.co.id/layanan?a=1`); `apex host passes through`; `workers.dev host adds X-Robots-Tag noindex`; `custom domain has no X-Robots-Tag`.
- [ ] **Step 2:** Jalankan → FAIL; implementasikan → PASS. Commit.
- [ ] **Step 3: [Pemilik]** login Wrangler ke akun `srikandibatangharidev@gmail.com`. Buat D1 (dengan location hint Asia-Pasifik) dan bucket R2 `sbi-media` dan `sbi-backups`; isi ID di `wrangler.jsonc`. Terapkan migrasi dan seed ke remote setelah memastikan `wrangler d1 time-travel info` berjalan.
- [ ] **Step 4:** Deploy ke `*.workers.dev`. Kirim minimal 200 request ke `/` dan `/en/` (selang 1 detik), lalu baca p95 CPU time dan jumlah round trip D1 per halaman dari Workers Observability/dasbor.
- [ ] **Step 5:** Tulis `docs/poc-report.md`: p95 CPU `/` dan `/en/`, round trip D1, hasil kriteria POC 1–8 (kriteria 3 dan 4 diukur di sini), dan kesiapan Workers Free: target p95 < 10 ms; bila belum terpenuhi, catat optimasi yang diperlukan dan uji ulang tanpa upgrade paket. Kriteria 9 (subdomain media) diverifikasi di Task 22 karena memerlukan domain di Cloudflare.
- [ ] **Step 6:** Bahas laporan dengan pemilik (**Gerbang 1**). Commit.

### Task 7: Autentikasi admin (Google OAuth, sesi, Origin, rate limit)

**Files:**
- Create: `packages/api/src/auth/{allowlist.ts,session.ts,google.ts,routes.ts}`, `packages/api/src/middleware/{require-admin.ts,same-origin.ts,rate-limit.ts,no-store.ts}`, `*.test.ts` untuk tiap file
- Modify: `packages/api/src/app.ts`, `.dev.vars.example`

**Interfaces:**
- Consumes: `Env`, `Db`, tabel `admin_session`, `rate_limit` (Task 1, 3).
- Produces:
  ```ts
  export function isAllowedAdmin(email: string, emailVerified: boolean, allowlist: string): boolean
  export function createSession(db: Db, email: string, now?: number): Promise<{ token: string; expiresAt: number }>
  export function getSession(db: Db, token: string, now?: number): Promise<{ email: string } | null>
  export function sessionCookie(token: string, o: { secure: boolean; maxAgeSec: number }): string
  export const requireAdmin: MiddlewareHandler<{ Bindings: Env; Variables: { adminEmail: string } }>
  export const requireSameOrigin: MiddlewareHandler<{ Bindings: Env }>
  export function rateLimit(o: { key: (c) => string; limit: number; windowSec: number }): MiddlewareHandler
  ```

- [ ] **Step 1: Tes gagal:** `isAllowedAdmin`: `rejects email not in allowlist`, `rejects unverified email`, `matches case-insensitively`, `accepts listed verified email`. Sesi: `expired session returns null`, `stored session id is hashed (no plaintext token in db)`. Cookie: `contains HttpOnly, SameSite=Lax, Path=/`, `has Secure when secure=true`, `has no Secure when secure=false`. Middleware: `requireAdmin without cookie → 401 json`; `requireSameOrigin POST with other Origin → 403`; `requireSameOrigin GET without Origin passes`; `rateLimit 11th request in a minute → 429` (batas login 10/menit per IP); `admin and auth responses carry Cache-Control: no-store`.
- [ ] **Step 2:** Jalankan → FAIL; implementasikan tiap unit → PASS. Token sesi acak 32 byte, disimpan sebagai hash SHA-256; masa berlaku 7 hari. `secure` diturunkan dari `APP_ORIGIN` (tanpa `Secure` pada `http://localhost`).
- [ ] **Step 3:** Rute Arctic: `GET /api/auth/google` (state dan code verifier di cookie pendek), `GET /api/auth/google/callback` (tolak state tak cocok → 400; ambil email dan `email_verified`; cek `isAllowedAdmin` terhadap `ADMIN_EMAILS`; buat sesi; arahkan ke `/admin/`), `POST /api/auth/logout`, `GET /api/auth/me`. Tes: `callback rejects state mismatch with 400`, `callback rejects non-allowlisted email with 403 and creates no session`.
- [ ] **Step 4:** Pasang `noStore` pada `/api/auth/*` dan `/api/admin/*`; `requireSameOrigin` dan `requireAdmin` pada `/api/admin/*`. Dokumentasikan di `.dev.vars.example`: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `ADMIN_EMAILS`, `APP_ORIGIN=http://localhost:4321`; kredensial OAuth lokal terpisah dari production.
- [ ] **Step 5: Verifikasi.** Semua tes PASS. **[Pemilik]** buat kredensial OAuth lokal (redirect `http://localhost:4321/api/auth/google/callback`), isi `.dev.vars`; login manual dengan email di allowlist berhasil dan email lain ditolak. Memenuhi kriteria POC 5. Commit.

### Task 8: Sanitasi HTML dan audit log

**Files:** Create `packages/core/src/sanitize.ts`, `packages/core/src/sanitize.test.ts`, `packages/core/src/audit.ts`, `packages/core/src/audit.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export function sanitizeRichText(html: string): string
  export type AuditEntry = { actorEmail: string; action: 'create'|'update'|'delete'|'publish'|'unpublish'|'upload'; entity: string; entityId: string | number }
  export function recordAudit(db: Db, e: AuditEntry, now?: number): Promise<void>
  ```
  Allowlist tag: `p br strong em u s ul ol li h2 h3 blockquote a`; atribut hanya `href` pada `a` (skema `http`, `https`, `mailto`, `tel`), ditambah `rel="noopener noreferrer"`.

- [ ] **Step 1: Tes gagal** (`sanitizeRichText`): `<script>alert(1)</script><p>ok</p>` → `<p>ok</p>`; `<img src=x onerror=alert(1)>` → ``; `<a href="javascript:alert(1)">x</a>` → `<a>x</a>`; `<a href=" JaVaScRiPt:alert(1)">x</a>` → `<a>x</a>`; `<a href="data:text/html,x">x</a>` → `<a>x</a>`; `<a href="https://a.com" target="_blank">x</a>` → `<a href="https://a.com" rel="noopener noreferrer">x</a>`; `<iframe src="https://e.com"></iframe>` → ``; `<p style="color:red">x</p>` → `<p>x</p>`; `<ScRiPt>x</ScRiPt>` → ``; `<svg onload=alert(1)>` → ``; `<p>aman</p>` tidak berubah. Audit: `recordAudit inserts a row with actor, action, entity, entityId and timestamp`.
- [ ] **Step 2:** Jalankan → FAIL.
- [ ] **Step 3:** Implementasikan `sanitizeRichText` dengan pustaka sanitasi yang berjalan di runtime Workers tanpa DOM (mis. `sanitize-html` atau pustaka berbasis `HTMLRewriter`; verifikasi kompatibilitasnya di Workers), **bukan regex**. Implementasikan `recordAudit`.
- [ ] **Step 4:** Jalankan tes → PASS. Commit.

### Task 9: Service dan API konten daftar (6 jenis)

**Files:**
- Create: `packages/shared/src/validation.ts`, `packages/core/src/admin-service.ts`, `packages/core/src/admin-service.test.ts`, `packages/api/src/routes/content.ts`, `packages/api/src/routes/content.test.ts`

**Interfaces:**
- Consumes: `ListKind`, `Locale`, `Status` (Task 3); `sanitizeRichText`, `recordAudit` (Task 8); `requireAdmin`, `requireSameOrigin` (Task 7).
- Produces:
  ```ts
  export class ValidationError extends Error { fields: Record<string,string> }
  export function createAdminService(db: Db, kind: ListKind): {
    list(): Promise<AdminItem[]>; get(id: number): Promise<AdminItem | null>
    create(input: unknown, actor: string): Promise<AdminItem>
    update(id: number, input: unknown, actor: string): Promise<AdminItem>
    remove(id: number, actor: string): Promise<void>
    reorder(ids: number[], actor: string): Promise<void> }
  // shared/validation.ts: export const itemSchemas: Record<ListKind, ZodType>  (translations: { id: {...}, en?: {...} })
  ```
  Rute: `GET|POST /api/admin/:kind`, `GET|PUT|DELETE /api/admin/:kind/:id`, `PUT /api/admin/:kind/reorder`; `:kind` tak dikenal → 404 JSON; galat validasi → `422 {error:{code:'validation',fields}}`. Satu entri registri per jenis, bukan rute yang disalin.

- [ ] **Step 1: Tes gagal** (`admin-service.test.ts`): `create service rejects empty id title`; `en translation is optional`; `slug 'Sewa Tongkang!' rejected and 'sewa-tongkang' accepted`; `duplicate slug rejected`; `descriptionHtml is sanitized on save`; `publishing item with empty id title is rejected`; `reorder rewrites sortOrder to consecutive 0..n-1`; `remove then reorder leaves no gaps`; `saving a published item is immediately visible to createPublicService.listServices`; `every mutation writes an audit row`.
- [ ] **Step 2:** Jalankan → FAIL.
- [ ] **Step 3:** Implementasikan skema zod per jenis di `shared/validation.ts` (field sesuai spec bagian 5.1; `client` memakai `status` sebagai "tampil/sembunyikan") dan `createAdminService` (terjemahan di-upsert per locale; HTML disanitasi sebelum simpan).
- [ ] **Step 4:** Tes rute (`content.test.ts`): `unauthenticated → 401`, `unknown kind → 404 json`, `invalid body → 422 with fields`, `valid create → 201`. Implementasikan `content.ts` dan pasang di `createApi`.
- [ ] **Step 5:** Semua tes PASS. Commit.

### Task 10: Pengaturan, Tentang Kami, dan util kontak

**Files:**
- Create: `packages/shared/src/contact.ts`, `packages/shared/src/contact.test.ts`
- Modify: `packages/core/src/admin-service.ts`, `packages/core/src/admin-service.test.ts`, `packages/api/src/routes/content.ts`

**Interfaces:**
- Produces:
  ```ts
  export function toWhatsAppDigits(input: string): string | null
  export function whatsappUrl(digits: string, message: string): string
  export function mailtoUrl(email: string): string
  export function createSingletonService(db: Db, which: 'settings' | 'about'): { get(): Promise<SingletonItem>; save(input: unknown, actor: string): Promise<SingletonItem> }
  ```
  Rute: `GET|PUT /api/admin/settings`, `GET|PUT /api/admin/about`.

- [ ] **Step 1: Tes gagal** (`contact.test.ts`): `toWhatsAppDigits('087872611698') === '6287872611698'`; `toWhatsAppDigits('+62 878-7261-1698') === '6287872611698'`; `toWhatsAppDigits('6287872611698') === '6287872611698'`; `toWhatsAppDigits('abc') === null`; `toWhatsAppDigits('') === null`; `whatsappUrl('6287872611698','Halo, apa kabar') === 'https://wa.me/6287872611698?text=Halo%2C%20apa%20kabar'`; `mailtoUrl('a@b.co') === 'mailto:a@b.co'`.
- [ ] **Step 2:** Jalankan → FAIL; implementasikan → PASS.
- [ ] **Step 3: Tes gagal** singleton: `settings save requires companyName`; `settings stores whatsapp as entered and exposes normalized digits`; `about legalDocs accepts at most 20 rows of {name, number} and trims them`; `about bodyHtml is sanitized`; `settings and about saves take effect immediately (no status)`.
- [ ] **Step 4:** Implementasikan `createSingletonService` dan rute (dengan `requireAdmin`, `requireSameOrigin`, audit). Tes PASS. Commit.

### Task 11: Unggah media ke R2

**Files:**
- Create: `packages/shared/src/media-rules.ts`, `packages/shared/src/media-rules.test.ts`, `packages/api/src/routes/media.ts`, `packages/api/src/routes/media.test.ts`, `apps/admin/src/lib/resize.ts`, `apps/admin/src/lib/resize.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024
  export type UploadCheck = { ok: true; mime: 'image/jpeg'|'image/png'|'image/webp' } | { ok: false; reason: 'empty'|'too_large'|'type_not_allowed'|'content_mismatch' }
  export function validateUpload(f: { type: string; size: number; head: Uint8Array }): UploadCheck
  export function fitWithin(w: number, h: number, maxEdge: number): { w: number; h: number }     // admin/lib/resize.ts memakainya
  export function resizeImage(file: File, maxEdge?: number, quality?: number): Promise<Blob>      // default 2400, 0.85
  export function mediaUrl(key: string, env: Pick<Env,'MEDIA_BASE_URL'>): string
  ```
  Rute: `POST /api/admin/media` (multipart, rate limit 30/menit), `GET /api/admin/media`, `DELETE /api/admin/media/:id` (409 bila masih dipakai). Kunci R2: `media/<yyyy>/<uuid>.<ext>`. Di lokal, `GET /api/dev-media/*` mengalirkan dari binding R2 hanya bila `APP_ORIGIN` berawalan `http://localhost`.

- [ ] **Step 1: Tes gagal:** `0 bytes → empty`; `10 MB + 1 → too_large`; `svg content with image/svg+xml → type_not_allowed`; `svg content declared as image/png → content_mismatch`; `jpeg bytes (FFD8FF) with image/jpeg ok`; `png magic bytes ok`; `webp (RIFF....WEBP) ok`; `png declared but jpeg bytes → content_mismatch`. `fitWithin(4000,3000,2400)` → `{w:2400,h:1800}`; `fitWithin(1000,500,2400)` → `{w:1000,h:500}`. Rute: `upload stores object and media row and writes audit`, `upload with bad file → 422 and nothing stored`, `delete in-use media → 409`.
- [ ] **Step 2:** Jalankan → FAIL; implementasikan (`validateUpload` memeriksa magic bytes, bukan hanya `type`) → PASS. Commit.

### Task 12: Shell admin, login, dan penjaga sesi

**Files:**
- Create: `apps/admin/src/api/client.ts`, `apps/admin/src/auth/useSession.ts`, `apps/admin/src/layout/Shell.tsx`, `apps/admin/src/pages/Login.tsx`, `apps/admin/src/lib/useFormDraft.ts`, tes di samping tiap file
- Modify: `apps/admin/src/App.tsx`, `apps/admin/package.json` (React Router, TanStack Query, shadcn/ui, Testing Library)

**Interfaces:**
- Produces:
  ```ts
  export class ApiError extends Error { status: number; code: string; fields?: Record<string,string> }
  export function apiFetch<T>(path: string, init?: RequestInit): Promise<T>   // 401 → ApiError('unauthorized') + event 'session-expired'
  export function useFormDraft<T>(key: string, initial: T): [T, (v: T) => void, () => void]  // simpan ke sessionStorage, pulihkan, bersihkan
  ```

- [ ] **Step 1: Tes gagal:** `redirects to login when /api/auth/me returns 401`; `sidebar shows the eight menus in Indonesian` (Pengaturan Perusahaan, Layanan, Armada, Area Layanan, Industri yang Dilayani, Klien, Galeri, Halaman Tentang Kami); `apiFetch maps 401 to ApiError unauthorized and emits session-expired`; `useFormDraft restores saved values after remount`; `useFormDraft clear removes the draft`.
- [ ] **Step 2:** Jalankan → FAIL; implementasikan → PASS. Saat `session-expired`, tampilkan banner "Sesi berakhir, masuk lagi" dengan tautan login; draf formulir dipulihkan setelah login ulang.
- [ ] **Step 3:** Verifikasi manual di dev: login Google lalu terlihat shell dengan delapan menu; logout mengembalikan ke layar login. Commit.

### Task 13: Layar admin untuk enam jenis konten daftar

**Files:**
- Create: `apps/admin/src/pages/list/{ListPage.tsx,ItemForm.tsx,kinds.ts}`, `apps/admin/src/fields/{LocaleTabs.tsx,RichTextField.tsx,MediaPicker.tsx,StatusToggle.tsx}`, tes di samping tiap file

**Interfaces:**
- Consumes: `apiFetch`, `useFormDraft` (Task 12); `itemSchemas` (Task 9); `resizeImage` (Task 11).
- Produces: `export const kindConfigs: Record<ListKind, { label: string; path: string; fields: FieldDef[] }>`; `FieldDef = { name: string; label: string; type: 'text'|'textarea'|'rich'|'number'|'select'|'media'; translatable: boolean; required?: 'id'|'always' }`.

- [ ] **Step 1: Tes gagal:** `locale tabs mark ID required and EN optional`; `publish is disabled until the ID title is filled`; `list row shows "terjemahan belum lengkap" badge when EN is empty`; `reorder buttons call PUT reorder with the new id order`; `Pratinjau opens the item's public path with ?preview=1 in a new tab`; `RichTextField extensions exclude image and iframe` (periksa nama ekstensi Tiptap; toolbar hanya bold, italic, daftar, heading 2–3, tautan); `media field resizes with resizeImage before upload`.
- [ ] **Step 2:** Jalankan → FAIL.
- [ ] **Step 3:** Implementasikan komponen dengan satu `ListPage` dan satu `ItemForm` yang digerakkan `kindConfigs` (tanpa salinan per jenis). Formulir memakai React Hook Form + Zod dari `itemSchemas`; teks galat dalam Bahasa Indonesia.
- [ ] **Step 4:** Tes PASS; verifikasi manual satu siklus buat → simpan Draft → pratinjau → Published → ubah → urutkan → hapus untuk tiap jenis. Commit.

### Task 14: Layar admin Pengaturan Perusahaan dan Tentang Kami

**Files:** Create `apps/admin/src/pages/settings/SettingsPage.tsx`, `apps/admin/src/pages/about/AboutPage.tsx`, `apps/admin/src/fields/LegalDocsField.tsx`, tes di samping tiap file

**Interfaces:** Consumes `apiFetch`, `LocaleTabs`, `RichTextField`, `MediaPicker` (Task 12–13), `toWhatsAppDigits`, `whatsappUrl` (Task 10).

- [ ] **Step 1: Tes gagal:** `settings phone input shows wa.me preview 6287872611698 for 087872611698`; `invalid phone shows "Nomor tidak valid" and blocks save`; `legal docs field adds and removes rows and stops at 20`; `about page has no status control`.
- [ ] **Step 2:** Jalankan → FAIL; implementasikan → PASS.
- [ ] **Step 3:** Verifikasi manual: simpan, muat ulang halaman, nilai tetap. Commit.

### Task 15: Pratinjau publik dan akses draf

**Files:** Create `apps/web/src/lib/preview.ts`, `apps/web/src/lib/preview.test.ts`; Modify `apps/web/src/pages/**` agar memakai `getPublicService(Astro)`

**Interfaces:**
- Consumes: `getSession` (Task 7), `createPublicService` (Task 3).
- Produces: `export function isPreviewRequest(req: Request, env: Env): Promise<boolean>` (benar hanya bila `?preview=1` **dan** cookie sesi admin valid); `export function getPublicService(req: Request, env: Env): Promise<{ service: PublicService; preview: boolean }>`; respons pratinjau membawa `Cache-Control: private, no-store` dan `X-Robots-Tag: noindex`.

- [ ] **Step 1: Tes gagal:** `preview=1 without session behaves as public`; `preview=1 with valid session includes drafts`; `valid session without preview=1 still excludes drafts`; `draft slug is 404 for public and 200 in preview`; `preview responses set Cache-Control private, no-store and noindex`.
- [ ] **Step 2:** Jalankan → FAIL; implementasikan → PASS.
- [ ] **Step 3:** Pastikan setiap halaman publik mengambil service lewat `getPublicService`. Commit.

### Task 16: Template publik, navigasi, dan animasi (setelah Gerbang 2)

**Files:**
- Create: `apps/web/src/components/{Nav,LanguageSwitcher,Hero,ServicesSection,IndustriesSection,FleetSection,AreasSection,ClientsSection,CtaSection,Footer}.astro`, `apps/web/src/scripts/animations.ts`, `apps/web/src/lib/visibility.ts`, `apps/web/src/lib/visibility.test.ts`, `apps/web/src/styles/global.css`
- Modify: `apps/web/src/layouts/Base.astro`, `apps/web/src/views/Home.astro`

**Interfaces:**
- Produces: `export function hasContent(v: unknown): boolean`; `export function shouldAnimate(mq: (q: string) => { matches: boolean }): boolean`.

- [ ] **Step 1: Tes gagal:** `hasContent([]) false`; `hasContent([{a:1}]) true`; `hasContent('') false`; `hasContent('  ') false`; `hasContent(null) false`; `hasContent('x') true`; `shouldAnimate false when prefers-reduced-motion: reduce matches`; `shouldAnimate true otherwise`.
- [ ] **Step 2:** Jalankan → FAIL; implementasikan → PASS.
- [ ] **Step 3:** Terapkan token desain dari `docs/design/direction.md` ke Tailwind (`global.css`). Bangun komponen dengan skill `frontend-design`; setiap bagian dibungkus `hasContent` sehingga bagian kosong tidak dirender. Pasang GSAP + ScrollTrigger, Astro View Transitions, pengalih bahasa yang menjaga halaman setara (`localePath`), dan Lenis hanya bila arah desain meminta. Animasi dijalankan lewat `shouldAnimate`.
- [ ] **Step 4: Verifikasi.** `pnpm dev`, ambil tangkapan layar Beranda ID dan EN pada lebar 375 dan 1440 px; pemilik meninjau terhadap `direction.md`. Uji di ponsel nyata (kriteria POC 7): animasi mulus dan `prefers-reduced-motion` mematikan animasi. Tidak ada bagian kosong yang menyisakan judul tanpa isi. Commit.

### Task 17: Halaman Tentang Kami, Layanan, Armada, Galeri, dan Kontak

**Files:**
- Create: `apps/web/src/views/{About,Services,ServiceDetail,Fleet,Gallery,Contact}.astro`; rute tipis `apps/web/src/pages/{tentang,layanan/index,layanan/[slug],armada,galeri,kontak}.astro` dan `apps/web/src/pages/en/…` yang sama
- Create: `apps/web/src/lib/contact-links.ts`, `apps/web/src/lib/contact-links.test.ts`

**Interfaces:**
- Consumes: `createPublicService`/`getPublicService`, `localePath`, `whatsappUrl`, `mailtoUrl`, `toWhatsAppDigits`, `hasContent`.
- Produces: `export function contactLinks(s: { whatsapp: string | null; email: string | null }, locale: Locale): { whatsapp: string | null; mailto: string | null }`. Pesan awal: ID `Halo PT Srikandi Batanghari Indonesia, saya ingin bertanya tentang layanan Anda.`; EN `Hello PT Srikandi Batanghari Indonesia, I would like to ask about your services.`

- [ ] **Step 1: Tes gagal** (`contact-links.test.ts`): `id link equals https://wa.me/6287872611698?text=Halo%20PT%20Srikandi%20Batanghari%20Indonesia%2C%20saya%20ingin%20bertanya%20tentang%20layanan%20Anda.`; `en link uses the English message`; `invalid whatsapp yields null (button hidden)`; `empty email yields null mailto`.
- [ ] **Step 2:** Jalankan → FAIL; implementasikan → PASS.
- [ ] **Step 3:** Bangun halaman memakai view bersama untuk ID dan EN. `layanan/[slug]` mengembalikan 404 untuk slug tak dikenal maupun Draft. Halaman Tentang menyembunyikan visi, misi, legalitas, dan tahun berdiri bila kosong; Galeri tidak menampilkan kategori `office` bila kosong; Kontak menampilkan tombol WhatsApp dan email saja (tanpa formulir).
- [ ] **Step 4:** Tulis `scripts/smoke.sh <base-url>`: memeriksa `/`, `/en/`, `/layanan`, `/en/layanan`, `/armada`, `/galeri`, `/kontak` → 200; slug Draft → 404; `/api/health` → 200; mencetak `ALL OK` bila semua lulus.
- [ ] **Step 5: Verifikasi.** `pnpm dev` lalu `bash scripts/smoke.sh http://localhost:4321` → `ALL OK`. Commit.

### Task 18: SEO (meta, Open Graph, sitemap, robots, JSON-LD)

**Files:**
- Create: `apps/web/src/lib/seo.ts`, `apps/web/src/lib/seo.test.ts`, `apps/web/src/components/Seo.astro`, `apps/web/src/pages/sitemap.xml.ts`, `apps/web/src/pages/robots.txt.ts`

**Interfaces:**
- Produces:
  ```ts
  export type MetaInput = { title: string; description: string; ogImage?: string; path: string; locale: Locale; origin: string }
  export function buildMeta(i: MetaInput): { title: string; description: string; canonical: string; og: Record<string,string>; alternates: { hreflang: string; href: string }[] }
  export function buildSitemap(paths: string[], origin: string): string
  export function buildRobots(host: string, origin: string): string
  export function organizationJsonLd(s: SettingsView, origin: string): object
  ```
  Judul dan deskripsi meta jatuh ke default Pengaturan Perusahaan bila kosong; `og:image` jatuh ke foto utama lalu ke gambar OG default.

- [ ] **Step 1: Tes gagal:** `sitemap lists each path in id and en with xhtml:link alternates`; `sitemap contains https://srikandibatanghari.co.id/layanan/sewa-tongkang and https://srikandibatanghari.co.id/en/layanan/sewa-tongkang`; `sitemap never contains a draft slug` (dibangun dari `listPublishedSlugs`); `robots on workers.dev host is Disallow: /`; `robots on custom domain references the sitemap`; `buildMeta falls back to settings seo when page meta empty`; `canonical for en path is the /en/ url`.
- [ ] **Step 2:** Jalankan → FAIL; implementasikan → PASS. JSON-LD `Organization` memuat `name`, `url`, `logo`.
- [ ] **Step 3:** Pasang `Seo.astro` di `Base.astro`. Verifikasi: `curl -s localhost:4321/sitemap.xml` valid dan tanpa Draft. Pengelolaan redirect di luar Phase 1 (hanya pengalihan `www`). Commit.

### Task 19: Header keamanan dan pengerasan

**Files:** Create `apps/web/src/security-headers.ts`, `apps/web/src/security-headers.test.ts`, `docs/security-checklist.md`; Modify `apps/web/src/router.ts`

**Interfaces:** Produces `export function withSecurityHeaders(res: Response, o: { mediaOrigin: string }): Response`.

- [ ] **Step 1: Tes gagal:** `adds Content-Security-Policy with frame-ancestors 'none', base-uri 'self', form-action 'self'`; `img-src allows self, the media origin and data:`; `adds X-Content-Type-Options nosniff`; `adds Referrer-Policy strict-origin-when-cross-origin`; `does not overwrite an existing Cache-Control`; `.gitignore contains .dev.vars`.
- [ ] **Step 2:** Jalankan → FAIL; implementasikan → PASS. Sesuaikan `script-src` agar Astro, GSAP, dan Vite admin berjalan tanpa `unsafe-eval`; sebutkan kompromi di checklist bila perlu `unsafe-inline`.
- [ ] **Step 3:** Tulis `docs/security-checklist.md`: tiap butir spec bagian 9 dipetakan ke file tes yang membuktikannya. Jalankan `pnpm audit` dan catat hasilnya. Commit.

### Task 20: Ekspor D1 berkala ke R2

**Files:** Create `packages/core/src/backup.ts`, `packages/core/src/backup.test.ts`; Modify `apps/web/src/worker.ts`, `apps/web/wrangler.jsonc`

**Interfaces:** Produces `export function exportDatabaseToR2(env: Pick<Env,'DB'|'BACKUPS'>, now: Date): Promise<{ key: string; tables: number }>`; Worker mengekspor `scheduled` yang memanggilnya (cron mingguan). Ekspor ke bucket **terpisah** `BACKUPS` karena subdomain media membuka seluruh bucket media ke publik.

- [ ] **Step 1: Tes gagal:** `key is backups/2026-12-12.json for 2026-12-12`; `export excludes admin_session and rate_limit`; `export includes all content tables`; `prunes to the 8 newest backups`.
- [ ] **Step 2:** Jalankan → FAIL; implementasikan → PASS.
- [ ] **Step 3:** Pasang `scheduled` di `worker.ts` dan `triggers.crons` di `wrangler.jsonc`. Verifikasi lokal dengan `wrangler dev --test-scheduled` dan `curl "localhost:8787/__scheduled"`; objek muncul di bucket lokal. Commit.

### Task 21: Aset dan konten awal

**Files:**
- Create: `scripts/prepare-assets.sh`, `packages/core/src/seed/content.ts`, `packages/core/src/seed/content.test.ts`, `apps/web/public/brand/logo.svg`, `docs/content-review.md`

**Interfaces:** Produces `export const seedContent` dan `export function applyContentSeed(db: Db, mediaKeys: Record<string, number>): Promise<void>` (idempotent).

- [ ] **Step 1: Tes gagal** (`content.test.ts`): `seed has 3 services each with an id title`; `seed fleet has dump truck quantity 4 and barge quantity 1 and no excavator or tugboat item`; `seed has exactly the 11 clients from spec section 13`; `seed areas are Kalimantan, Jambi, Palembang, Pekanbaru`; `seed settings whatsapp normalizes to 6287872611698`; `seed tagline is YOUR TRUSTED PARTNER IN MINING, TRANSPORTATION & LOGISTICS`; `every seeded item is draft`; `seed copy contains no digits other than the fleet quantities and contacts` (tidak ada klaim angka karangan).
- [ ] **Step 2:** Jalankan → FAIL.
- [ ] **Step 3:** Tulis `seedContent`: data dari spec bagian 13, serta draf teks Indonesia dan English yang umum (layanan, industri, Tentang Kami) tanpa klaim, angka, atau legalitas yang tidak diberikan pemilik. Penugasan foto: ekspedisi → `foto3`, sewa truk → `foto5`, sewa tongkang → `foto7`; Armada dump truck → `foto5`, tongkang → `foto4`; Galeri → `foto1`, `foto2`, `foto3`, `foto6`, `foto8`. Semua item `draft`. Hapus `dev-seed.ts` (Task 4); skrip `db:seed:local` sekarang memanggil `applyContentSeed`.
- [ ] **Step 4:** `prepare-assets.sh`: ubah `assets/LOGO Asli.pdf` ke SVG dengan `pdftocairo -svg`, **hilangkan latar putih**, hasilnya di `apps/web/public/brand/logo.svg` (tambahkan PNG transparan sebagai cadangan). Verifikasi: buka SVG di peramban dan latar transparan. Unggah foto ke R2 dan buat baris `media` (lokal lalu remote).
- [ ] **Step 5:** Tulis `docs/content-review.md`: daftar semua teks draf, ejaan nama klien yang perlu dikonfirmasi (`PT MAF Muhammad Alif Al Paqih`, `Difan Agro Perkasa`), izin menampilkan klien, serta data yang belum ada (alamat, telepon, tahun berdiri, visi dan misi, legalitas, foto kantor). Tes PASS. Commit.

### Task 22: Peluncuran ke `srikandibatanghari.co.id`

**Files:** Create `docs/launch-checklist.md`; Modify `apps/web/wrangler.jsonc` (custom domain, `workers_dev` dinonaktifkan setelah tayang)

- [ ] **Step 1: [Pemilik]** Ekspor atau catat seluruh record DNS di Rumahweb (terutama MX dan TXT email). Putuskan apakah domain sudah dipakai layanan lain (email, situs lama); hasilnya ditulis di `launch-checklist.md`.
- [ ] **Step 2:** Tambahkan domain ke Cloudflare, salin semua record DNS dari Step 1. **[Pemilik]** ubah nameserver di Rumahweb ke nameserver Cloudflare; tunggu status zona aktif dan pastikan email tetap berjalan.
- [ ] **Step 3: [Pemilik]** Buat kredensial OAuth production (redirect `https://srikandibatanghari.co.id/api/auth/google/callback`) di akun `srikandibatangharidev@gmail.com`. Atur secrets: `wrangler secret put GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `ADMIN_EMAILS` (daftar email admin diberikan pemilik; jangan diasumsikan).
- [ ] **Step 4:** Periksa Time Travel (`wrangler d1 time-travel info`), terapkan migrasi dan seed ke D1 remote. Pasang custom domain Worker untuk apex dan `www` (dialihkan oleh `applyHostPolicy`), dan custom domain `media.srikandibatanghari.co.id` pada bucket `sbi-media`; atur `MEDIA_BASE_URL`.
- [ ] **Step 5: Verifikasi (kriteria POC 9 dan 2, 5, 8 di domain asli).** Unggah gambar dari admin production, pastikan URL `media.srikandibatanghari.co.id/...` tampil tanpa melewati Worker; login Google dengan email allowlist berhasil dan email lain ditolak; `hreflang` dan sitemap memakai domain asli; `bash scripts/smoke.sh https://srikandibatanghari.co.id` → `ALL OK`; `X-Robots-Tag: noindex` tidak ada di domain utama; `workers.dev` dinonaktifkan.
- [ ] **Step 6: [Pemilik]** Tinjau semua konten Draft di admin, perbarui sesuai `docs/content-review.md`, lalu Publish. Cek "siap tayang" spec bagian 5.3. Commit dan beri tag rilis awal.
