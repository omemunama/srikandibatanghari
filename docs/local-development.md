# Menjalankan di komputer lokal

Semua perintah dijalankan dari folder root repo. Semuanya lokal: tidak ada login Cloudflare, deploy, atau akses ke data produksi.

## Dua cara menjalankan

| Perintah | Isi | Alamat |
| --- | --- | --- |
| `pnpm dev` | Server pengembangan Astro, hot reload. CSP **dilonggarkan** khusus mode ini. | http://localhost:4321 |
| `pnpm preview:local` | Build nyata (`pnpm build`) dilayani `wrangler dev --local`. CSP **ketat**, persis produksi. | http://localhost:8787 |

Keduanya membaca D1 dan R2 lokal yang sama: `apps/web/.wrangler/state/v3` (yang diisi `db:seed:local` dan `db:seed:media:local`). Pakai `pnpm preview:local` untuk memeriksa tampilan akhir dan CSP; `pnpm dev` untuk menyunting.

Mengapa CSP dilonggarkan di `pnpm dev`: Vite menyisipkan `<style>` dan `<script>` inline serta websocket HMR, yang diblokir CSP produksi (halaman tampil tanpa gaya). Pelonggaran (`'unsafe-inline'` untuk script dan style, `ws://localhost:*` dan `ws://127.0.0.1:*` untuk connect) hanya aktif lewat `import.meta.env.DEV`, ada di `apps/web/src/security-headers-dev.ts`, dan tidak ikut ke build. Periksa: setelah `pnpm build`, `grep -rn "ws://localhost" apps/web/dist` tidak menemukan apa pun.

## Mengapa daftar kosong

Item seed berstatus **Draft** dan halaman publik hanya menampilkan yang Terbit. Terbitkan lewat admin, atau untuk melihat tampilan cepat (hanya D1 lokal):

```
pnpm --filter @sbi/web exec wrangler d1 execute DB --local --persist-to .wrangler/state --command "UPDATE service SET status='published'; UPDATE client SET status='published'; UPDATE fleet_item SET status='published'; UPDATE industry SET status='published'; UPDATE gallery_item SET status='published'; UPDATE service_area SET status='published';"
```

Kembalikan ke Draft (kondisi seed):

```
pnpm --filter @sbi/web exec wrangler d1 execute DB --local --persist-to .wrangler/state --command "UPDATE service SET status='draft'; UPDATE client SET status='draft'; UPDATE fleet_item SET status='draft'; UPDATE industry SET status='draft'; UPDATE gallery_item SET status='draft'; UPDATE service_area SET status='draft';"
```

Halaman Tentang dan Pengaturan tidak punya status Draft, jadi selalu tampil. Setelah mengubah data, muat ulang peramban.

## Mengatur ulang database lokal

```
rm -rf apps/web/.wrangler/state/v3/d1
pnpm --filter @sbi/core db:migrate:local
pnpm --filter @sbi/core db:seed:media:local
pnpm --filter @sbi/core db:seed:local
```

Seed tidak menimpa data yang sudah ada, jadi hapus `d1` dulu bila ingin isi seed terbaru. Foto ada di R2 lokal (`state/v3/r2`) dan disajikan lewat `/api/dev-media/...`; rute itu hanya menjawab bila `APP_ORIGIN` adalah origin http lokal (di `pnpm dev` diisi otomatis, di `pnpm preview:local` diset ke `http://localhost:8787`).

## Login admin secara lokal

Perlu klien OAuth Google **khusus lokal** (bukan yang produksi) dengan redirect URI `http://localhost:<port>/api/auth/google/callback` (4321 untuk `pnpm dev`, 8787 untuk `pnpm preview:local`). Salin `.dev.vars.example` ke `apps/web/.dev.vars`, isi `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, dan `ADMIN_EMAILS`. File itu di-gitignore: **jangan pernah di-commit**. `pnpm preview:local` menyalinnya ke `dist/server/.dev.vars` (tanpa baris `APP_ORIGIN`) setiap kali dijalankan. Bundel admin (`/admin`) dibangun oleh `pnpm build`, jadi tersedia di `pnpm preview:local`.

## Tangkapan layar

`docs/screens-local/` berisi tangkapan layar dari `pnpm preview:local` (desktop 1440 dan mobile 390, bahasa Indonesia) dengan item seed diterbitkan sementara di D1 lokal.
