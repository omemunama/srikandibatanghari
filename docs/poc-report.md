# Laporan POC

> Kerangka. Task 6 melengkapi laporan ini.

## Test harness (kriteria POC 6)

Service layer diuji di runtime Workers (workerd) dengan D1 sungguhan, bukan tiruan.

- Paket: `@cloudflare/vitest-plugin` 1.11.3 (peer `vitest ^4.1.0 || ^5.0.0`). Nama lama `@cloudflare/vitest-pool-workers` 0.23.0 sudah deprecated, hanya mendukung `vitest ^4.1.0`, sedangkan proyek memakai vitest 5.1.2, sehingga yang dipakai adalah penerusnya. Tidak ada penurunan ke `better-sqlite3`.
- Konfigurasi: `packages/core/vitest.config.ts` (binding `DB`, migrasi dari `packages/core/migrations` diterapkan di `test/apply-migrations.ts`). `vitest.config.ts` di root memakai `test.projects`, jadi `pnpm vitest run` menjalankan semua paket; `vitest.workspace.ts` dihapus karena Vitest 5 mengabaikannya.
- Jumlah panggilan `D1Database.batch` diuji dengan Proxy penghitung pada `env.DB` (`getHome` harus tepat satu kali, tanpa statement yang dijalankan di luar batch).
- Temuan: `db.batch` Drizzle memetakan hasil D1 berdasarkan nama kolom, sehingga kolom bernama sama dari tabel yang di-join (misalnya `id`, `locale`) saling menimpa. Query `getHome` memakai alias kolom unik (`pick()` di `public-service.ts`).
