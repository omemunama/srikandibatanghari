# Tinjauan prarilis SBI · 14 Desember 2026

Cabang `company-profile`, titik awal `7332923`. Build dan pengujian lokal lulus setelah perbaikan. Rilis domain masih menunggu verifikasi produksi di [daftar periksa peluncuran](launch-checklist.md).

## Temuan yang sudah diperbaiki

| Area | Temuan dan dampak | Perbaikan |
| --- | --- | --- |
| Dependensi | Audit npm mencatat tiga temuan moderate pada `css-what` dan satu pada `esbuild` di jalur alat build dan migrasi. | Batasi versi melalui tiga override pada dependensi induk. Audit ulang bersih, optimasi SVG dan pemeriksaan Drizzle lulus. [Rincian versi](security-checklist.md) |
| Form CMS | Saat membuka ulang item, form bisa mengambil salinan lama dan menimpa perubahan yang lebih baru. Pengaturan juga bisa menampilkan data lama saat pemuatan gagal. | Tunggu respons baru yang berhasil sebelum membuka editor. Jika pembaruan di latar belakang gagal saat sedang menyunting, pertahankan isian. |
| Foto dan penyimpanan | Admin bisa menyimpan saat unggahan belum selesai atau mengubah isian saat respons penyimpanan akan mengatur ulang form. | Tunggu unggahan selesai, kunci pilihan gambar yang sedang diunggah dan cegah pengeditan selama penyimpanan. |
| Pemulihan draf | Saat kuota penyimpanan tab penuh, nilai lama dapat terbaca meskipun perubahan terbaru ada di memori. Pesan sukses lama juga dapat menutupi peringatan draf. | Utamakan nilai terbaru di memori dan tampilkan peringatan pemulihan. Saat browser menolak penyimpanan, salinan memori hanya bertahan selama halaman terbuka. |
| API | Batas JSON memakai jumlah karakter setelah seluruh isi dibaca. Galat mentah bisa memuat parameter database. | Hitung byte selama pembacaan dengan batas 1 MiB. Batasi log galat API dan media ke jenis galat. |
| Publikasi | HTML publik tidak menetapkan kebijakan cache secara eksplisit. HTML admin masih bisa tersimpan. | Terapkan `no-store` pada HTML, jaga `private, no-store` untuk pratinjau dan tambahkan header `noindex` pada HTML admin. |
| Bahasa dan navigasi | Markup editor kosong bisa menghalangi terjemahan Indonesia. Menu bisa menautkan galeri tanpa keterangan atau profil yang hanya berisi teks bahasa lain. | Kenali markup kosong saat baca dan simpan. Periksa bahasa dan keterangan foto saat menyusun menu. |
| SEO | Nilai `APP_ORIGIN` yang mengandung path, parameter atau kredensial dapat menghasilkan URL absolut yang keliru. | Validasi origin dan pakai hasil normalisasi URL. |
| Cadangan | Suntingan CMS selama ekspor bertahap bisa mencampur versi data. Penghitung permintaan lama terus tersimpan. | Periksa urutan audit sebelum dan sesudah ekspor. Ulangi sekali bila berubah dan gagalkan ekspor jika masih berubah. Setelah berhasil, bersihkan penghitung lama serta sesi kedaluwarsa. Perubahan SQL manual di luar CMS tetap perlu dijadwalkan terpisah. |
| Data awal | Prosedur manual untuk mengekspor misi multibaris memerlukan penggantian fungsi SQLite `unistr()`. | `db:seed:sql` menerima lokasi keluaran dan menghasilkan SQL siap impor dengan `char(10)`. Ekspor memerlukan basis data sementara kosong dan menolak menimpa file. |
| Pemeriksaan rilis | Empat pemeriksaan salah gagal saat seluruh daftar masih draf. Slug bawaan juga bisa sudah terbit. | Sediakan mode `--drafts`, `--published`, dan pengujian dengan slug draf tertentu. Periksa halaman detail kedua bahasa, pratinjau tanpa sesi dan sitemap. |
| Admin | JavaScript awal 532,55 kB dan permintaan ikon tab gagal 404. | Muat halaman sesuai kebutuhan sehingga berkas awal menjadi 341,06 kB sebelum gzip. Pakai favicon proyek. |
| Konten | Catatan izin dan ejaan klien berbeda di dua dokumen. | Selaraskan [tinjauan konten](content-review.md) dengan [keputusan pemilik bagian 13](design/direction.md#13-keputusan-pemilik-2026-12-13). |

## Hasil pengujian lokal

- Seluruh 1.116 tes dalam 68 berkas lulus. Build admin dan web, pemeriksaan TypeScript admin, core, API dan titik masuk web, serta `drizzle-kit check` lulus.
- Chrome pada lebar 1.440 dan 390 piksel memeriksa 18 URL sitemap, bahasa, canonical, tautan internal, gambar, lebar halaman, menu, galeri, pergantian bahasa dan pengalihan ke login. Pengujian delapan menu admin dan simpan draf memakai respons API simulasi. Pemeriksaan akhir bersih dari galat konsol yang tak terduga.
- Tiga kondisi salinan D1 lulus `scripts/smoke.sh`. Sitemap berisi 6 URL untuk seluruh daftar draf, 16 URL saat satu layanan masih draf, dan 18 URL saat semua terbit.
- Migrasi dan impor 68 pernyataan SQL ke D1 lokal kosong menghasilkan data identik di 18 tabel aplikasi, tanpa pelanggaran foreign key. Kedua bahasa mempertahankan tiga butir misi. Seed media diuji dalam mode simulasi.

## Yang masih perlu diverifikasi

- ID D1 produksi masih berupa placeholder di [konfigurasi Worker](../apps/web/wrangler.jsonc). Cek akun dan paket Workers, bucket R2, DNS serta layanan email sebelum perpindahan domain.
- Verifikasi login Google dengan akun yang diizinkan dan ditolak, pengiriman gambar melalui subdomain media, akses privat bucket cadangan, cron pertama dan latihan pemulihan di lingkungan uji.
- Tinjau foto 6 dan konten yang akan diterbitkan. Uji animasi serta tautan kontak pada ponsel fisik. Angka CPU p95 40 ms berasal dari [POC lama](poc-report.md). Ukur ulang setelah konfigurasi produksi aktif.
- Saat instalasi, pnpm menandai `arctic@3.7.0` dan tujuh dependensi transitif sebagai deprecated. Evaluasi penggantian pustaka OAuth secara terpisah dengan pengujian login Google. Dua admin yang menyimpan bersamaan masih mengikuti aturan penyimpanan terakhir sesuai keputusan fase pertama.
