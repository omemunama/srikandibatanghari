# Tinjauan Konten Awal

Dokumen ini untuk pemilik PT Srikandi Batanghari Indonesia. Isinya semua teks draf yang disiapkan pembangun, hal yang perlu dikonfirmasi, dan data yang belum ada. Sumber datanya hanya yang pemilik berikan (spec bagian 13, serta teks Tentang Kami, visi, dan misi dari pemilik, 12-13 Des 2026); teks selebihnya adalah deskripsi umum tanpa angka, klaim, atau legalitas.

Sumber teks ada di `packages/core/src/seed/content.ts`. Daftar di bagian 3 disalin dari berkas itu; tes `content.test.ts` gagal bila ada teks di seed yang tidak tercantum di bagian 3, sehingga daftar ini selalu mencakup semua yang di-seed.

## 1. Yang perlu diputuskan pemilik

### 1.1 Ejaan nama yang perlu dikonfirmasi

| Yang ditulis di draf | Pertanyaan |
|---|---|
| `PT MAF Muhammad Alif Al Paqih` | Apakah ejaan dan huruf besarnya sudah benar? |
| `Difan Agro Perkasa` | Apakah memang tanpa "PT" di depannya? |
| `Mining` (industri) | Data asli tertulis "Minning". Draf memakai "Pertambangan" (ID) dan "Mining" (EN). Setujukah? |
| `srikandibatanghariindonesia@gmail.com` | Apakah akan memakai email di domain sendiri (misalnya di `srikandibatanghari.co.id`)? |

Ejaan di draf mengikuti data pemilik apa adanya. Bila ada yang salah, perbaiki di admin (menu Klien, Industri yang Dilayani, atau Pengaturan Perusahaan).

### 1.2 Izin menampilkan klien

Sebelas nama klien masuk sebagai **disembunyikan** (draf). Sebelum ditampilkan, pemilik perlu memastikan **setiap klien mengizinkan nama (dan logo bila ada) dipajang di situs**. Klien yang belum jelas izinnya dibiarkan disembunyikan; satu per satu bisa ditampilkan kapan saja.

### 1.3 Hal lain yang perlu dilihat

- **Tagline** memakai versi yang disetujui pemilik pada 13 Des 2026 (`docs/design/direction.md` bagian 13, butir 3): huruf besar-kecil untuk English dan versi Indonesia baru.
- **Terjemahan nama industri** ("Pertambangan", "Perkebunan", "Perdagangan dan Distribusi Komoditas") adalah usulan dari "Mining", "Plantation", dan "Perdagangan dan Distribusi Komoditas" di data pemilik.
- **Nama perusahaan** ditulis "PT Srikandi Batanghari Indonesia" (huruf kapital di awal kata), sesuai keputusan pemilik 13 Des 2026.
- **Area layanan:** data hanya memuat nama. Kolom provinsi dikosongkan. Menurut pemilik (13 Des 2026) Kalimantan adalah pulau, jadi tipenya "Pulau" (tampil "Pulau" di situs ID dan "Island" di situs EN); Jambi, Palembang, dan Pekanbaru tetap bertipe "Kota" sebagai nilai awal. Ubah di menu Area Layanan bila perlu.
- **Tentang Kami, visi, dan misi** adalah teks dari pemilik sendiri (12-13 Des 2026), dipakai persis seperti yang diberikan. **Terjemahan English-nya adalah terjemahan draf dari asisten — perlu ditinjau pemilik** (diterjemahkan apa adanya tanpa menambah atau melunakkan klaim; semboyan "Your Trusted Partner in Mining, Transportation & Logistics" tidak diubah). Misi disimpan satu poin per baris dan tampil sebagai daftar di situs.
- **Armada:** kolom spesifikasi dikosongkan karena pemilik hanya memberi model dan jumlah. Hanya dump truck LGMG MT50 (4 unit) dan tongkang (1 unit) yang ditampilkan, sesuai keputusan pemilik. Ekskavator Zoomlion dan kapal tunda milik perusahaan sengaja tidak dimasukkan sebagai item armada; keduanya muncul di foto Galeri saja. Tulisan "TIANA BS 01" di foto tongkang tidak dipakai sebagai nama karena belum dikonfirmasi.
- **Foto 6** (dump truck sedang dimuat) tampilannya mirip foto brosur pabrikan. Pemilik menyatakan unit itu milik perusahaan; mohon pastikan sekali lagi sebelum dipajang di Galeri.
- **Di situs produksi belum ada foto sama sekali** sampai diunggah lewat admin (pemilih foto di Galeri, Armada, dan Layanan). Foto yang ada di folder `assets/` hanya dipakai pada database lokal pengembang.
- **Foto asli beresolusi rendah** (terlebar 1265 px). Foto dapat diganti kapan saja lewat menu Galeri dan Armada.

### 1.4 Redaksi yang sengaja dibuat netral

Pemilik hanya memberi nama layanan, nama industri, armada, dan area. Karena itu teks draf tidak menyebut jenis muatan atau komoditas, kapasitas, kecepatan, tingkat layanan, operator, pengalaman, atau keunggulan, dan tidak mengaitkan industri atau layanan tertentu dengan area tertentu. Kalau pemilik ingin menambahkan hal berikut, isi sendiri lewat admin:

- Deskripsi tiap layanan: sekarang hanya satu kalimat yang mengulang nama layanan. Jenis muatan yang diangkut, rute, dan syarat sewa belum ada.
- Deskripsi tiap industri: sekarang "Layanan transportasi untuk sektor ...". Jenis pekerjaan yang dilayani belum ada.
- Spesifikasi armada (kapasitas, tahun, dan sebagainya): kosong.
- Tentang Kami, visi, dan misi: teks dari pemilik (lihat bagian 3). Sejarah perusahaan dan tahun berdiri belum ada.
- Di luar teks Tentang Kami dari pemilik, area layanan hanya ditampilkan di bagian Area Layanan dan tidak disebut di teks draf lain, karena belum dipastikan semua industri dilayani di semua area.
- Keterangan foto hanya menyebut yang terlihat menurut data pemilik (misalnya "Tongkang", "Dump truck di tepi sungai").

## 2. Data yang belum ada (dibiarkan kosong, bagiannya tersembunyi di situs)

- Alamat kantor
- Nomor telepon (satu-satunya nomor yang ada adalah WhatsApp 087872611698)
- Tahun berdiri
- Dokumen legalitas (NIB dan sejenisnya)
- Foto kantor (kategori "kantor" di Galeri sengaja tidak dipakai)
- Tautan media sosial
- Varian logo satu warna (SVG hitam atau putih) untuk latar gelap. Logo yang ada hanya hijau `#008352`.

Bagian yang datanya kosong tidak ditampilkan di situs publik. Tidak ada teks pengganti yang dikarang.

## 3. Semua teks draf

Semua item di bawah, kecuali Pengaturan Perusahaan dan Tentang Kami, berstatus **draf** dan **belum terlihat** oleh pengunjung. Isian English yang kosong akan memakai teks Indonesia.

**Penting: Pengaturan Perusahaan dan Tentang Kami tidak punya status draf.** Begitu halaman publik menampilkannya, isinya langsung tayang. Karena itu keduanya hanya berisi fakta dari data pemilik (nama, tagline, WhatsApp, email) dan teks Tentang Kami, visi, serta misi yang ditulis pemilik sendiri (12-13 Des 2026; versi English-nya terjemahan draf dari asisten, perlu ditinjau pemilik). Tinjau deskripsi SEO dan terjemahan English sebelum situs diumumkan.

### Pengaturan Perusahaan (langsung tayang, tanpa status)

- Nama PT: PT Srikandi Batanghari Indonesia
- WhatsApp: 087872611698 (menjadi https://wa.me/6287872611698)
- Email: srikandibatanghariindonesia@gmail.com
- Tagline (ID): Mitra tepercaya Anda dalam pertambangan, transportasi, dan logistik
- Judul SEO (ID): PT Srikandi Batanghari Indonesia - Ekspedisi, Sewa Truk, dan Sewa Tongkang
- Deskripsi SEO (ID): Jasa ekspedisi dan pengangkutan, sewa truk dan armada angkutan, serta sewa tongkang dan transportasi sungai.
- Tagline (EN): Your trusted partner in mining, transportation & logistics
- Judul SEO (EN): PT Srikandi Batanghari Indonesia - Expedition, Truck Rental, and Barge Rental
- Deskripsi SEO (EN): Expedition and transportation, truck and transport fleet rental, and barge rental and river transportation services.

### Tentang Kami, visi, dan misi (langsung tayang, tanpa status)

Teks ID di bawah adalah teks dari pemilik sendiri (12-13 Des 2026), dipakai persis. Teks EN adalah **terjemahan draf dari asisten — perlu ditinjau pemilik**.

**ID** - judul: Tentang Kami

> PT Srikandi Batanghari Indonesia adalah perusahaan jasa transportasi dan logistik yang melayani kebutuhan angkutan bagi industri pertambangan, perkebunan, serta perdagangan dan distribusi komoditas.
>
> Kami menyediakan jasa ekspedisi dan pengangkutan, sewa truk dan armada angkutan, serta sewa tongkang untuk transportasi sungai. Armada kami terdiri dari dump truck tambang LGMG MT50 dan tongkang, dengan wilayah layanan di Kalimantan, Jambi, Palembang, dan Pekanbaru.
>
> Sesuai semboyan kami, Your Trusted Partner in Mining, Transportation & Logistics, kami berkomitmen menjadi mitra yang dapat diandalkan bagi setiap klien.

- Visi: Menjadi mitra transportasi dan logistik terpercaya bagi industri pertambangan, perkebunan, dan komoditas di Sumatra dan Kalimantan.
- Misi (satu poin per baris, tampil sebagai daftar):
  - Mengutamakan keselamatan kerja di setiap operasi.
  - Menyediakan armada yang terawat dan siap operasi.
  - Menjaga ketepatan waktu dan keterbukaan biaya.

**EN** (terjemahan draf dari asisten — perlu ditinjau pemilik) - judul: About Us

> PT Srikandi Batanghari Indonesia is a transportation and logistics services company that serves the transportation needs of the mining, plantation, and commodity trading and distribution industries.
>
> We provide expedition and transportation services, truck and transport fleet rental, and barge rental for river transportation. Our fleet consists of LGMG MT50 mining dump trucks and barges, with service areas in Kalimantan, Jambi, Palembang, and Pekanbaru.
>
> In line with our motto, Your Trusted Partner in Mining, Transportation & Logistics, we are committed to being a reliable partner for every client.

- Vision: To become a trusted transportation and logistics partner for the mining, plantation, and commodity industries in Sumatra and Kalimantan.
- Mission:
  - Put work safety first in every operation.
  - Provide a well-maintained fleet that is ready to operate.
  - Maintain punctuality and cost transparency.

Catatan terjemahan: kalimat "Armada kami terdiri dari dump truck tambang LGMG MT50 dan tongkang" diterjemahkan apa adanya ("Our fleet consists of ..."); pemilik juga memiliki ekskavator dan kapal tunda yang tidak disebut di kalimat itu. "Keterbukaan biaya" diterjemahkan "cost transparency", dan "terpercaya" pada visi menjadi "trusted".

### Layanan (draf)

#### Ekspedisi dan Pengangkutan (`ekspedisi-dan-pengangkutan`, foto: foto3)

**ID** - judul: Ekspedisi dan Pengangkutan

- Ringkasan: Jasa ekspedisi dan pengangkutan.
- Teks alternatif foto: Dump truck di tepi sungai
- Deskripsi:

> PT Srikandi Batanghari Indonesia menyediakan jasa ekspedisi dan pengangkutan.

**EN** - judul: Expedition and Transportation

- Ringkasan: Expedition and transportation services.
- Teks alternatif foto: Dump trucks at the river bank
- Deskripsi:

> PT Srikandi Batanghari Indonesia provides expedition and transportation services.

#### Sewa Truk dan Armada Angkutan (`sewa-truk-dan-armada-angkutan`, foto: foto5)

**ID** - judul: Sewa Truk dan Armada Angkutan

- Ringkasan: Jasa sewa truk dan armada angkutan.
- Teks alternatif foto: Dump truck berjajar
- Deskripsi:

> PT Srikandi Batanghari Indonesia menyediakan jasa sewa truk dan armada angkutan.

**EN** - judul: Truck and Transport Fleet Rental

- Ringkasan: Truck and transport fleet rental services.
- Teks alternatif foto: Dump trucks parked in a row
- Deskripsi:

> PT Srikandi Batanghari Indonesia provides truck and transport fleet rental services.

#### Sewa Tongkang dan Transportasi Sungai (`sewa-tongkang-dan-transportasi-sungai`, foto: foto7)

**ID** - judul: Sewa Tongkang dan Transportasi Sungai

- Ringkasan: Jasa sewa tongkang dan transportasi sungai.
- Teks alternatif foto: Tongkang
- Deskripsi:

> PT Srikandi Batanghari Indonesia menyediakan jasa sewa tongkang dan transportasi sungai.

**EN** - judul: Barge Rental and River Transportation

- Ringkasan: Barge rental and river transportation services.
- Teks alternatif foto: A barge
- Deskripsi:

> PT Srikandi Batanghari Indonesia provides barge rental and river transportation services.

### Armada (draf)

| Nama | Jumlah | Foto | Spesifikasi |
|---|---|---|---|
| Dump Truck LGMG MT50 | 4 unit | foto5 | (kosong) |
| Tongkang | 1 unit | foto4 | (kosong) |

### Area Layanan (draf)

- Kalimantan (tipe: Pulau)
- Jambi (tipe: Kota)
- Palembang (tipe: Kota)
- Pekanbaru (tipe: Kota)

### Industri yang Dilayani (draf)

| Nama (ID) | Deskripsi (ID) | Nama (EN) | Deskripsi (EN) |
|---|---|---|---|
| Pertambangan | Layanan transportasi untuk sektor pertambangan. | Mining | Transportation services for the mining sector. |
| Perkebunan | Layanan transportasi untuk sektor perkebunan. | Plantation | Transportation services for the plantation sector. |
| Perdagangan dan Distribusi Komoditas | Layanan transportasi untuk sektor perdagangan dan distribusi komoditas. | Commodity Trading and Distribution | Transportation services for the commodity trading and distribution sector. |

### Klien (draf = disembunyikan)

1. PT Rapisarana Texpro
2. PT Masurai Energi Utama
3. PT Babja Energi Sinar Tama
4. PT Gelora Sukses Bersama
5. PT Kurnia Alam Investama
6. PT Nagame Bara Sinergi
7. PT Bidukmas
8. PT MAF Muhammad Alif Al Paqih
9. PT Tawan Perkasa Mandiri
10. PT Sumber Panca Coal Mining
11. Difan Agro Perkasa

### Galeri (draf, semua kategori Armada)

| Foto | Keterangan (ID) | Teks alternatif (ID) | Keterangan (EN) | Teks alternatif (EN) |
|---|---|---|---|---|
| foto1 | Tambang | Ekskavator dan dump truck kuning di tambang | Mine | Excavator and yellow dump truck at a mine |
| foto2 | Ekskavator dan dump truck | Ekskavator memuat dump truck | Excavator and dump truck | Excavator loading a dump truck |
| foto3 | Dump truck di tepi sungai | Dump truck di tepi sungai | Dump trucks at the river bank | Dump trucks at the river bank |
| foto6 | Dump truck sedang dimuat | Dump truck sedang dimuat | A dump truck being loaded | A dump truck being loaded |
| foto8 | Kapal tunda dan tongkang | Kapal tunda dengan tongkang | Tugboat and barge | Tugboat with a barge |

## 4. Cara menerbitkan dari admin

1. Masuk ke admin (`/admin`) dengan akun Google yang terdaftar.
2. Buka menu (Layanan, Armada, Area Layanan, Industri yang Dilayani, Galeri, atau Klien) dan klik item yang sudah ditinjau.
3. Periksa dan ubah teks Indonesia dan English bila perlu. Foto dapat diganti lewat unggah baru.
4. Tekan **Terbitkan** (untuk Klien: **Simpan & Tampilkan**). Item langsung tayang di situs. Tombol **Pratinjau** menampilkan item draf sebelum diterbitkan.
5. Untuk menyembunyikan lagi: **Jadikan Draf** (Klien: **Sembunyikan**).

Syarat menerbitkan: Layanan perlu judul Indonesia, Industri perlu nama Indonesia, Galeri perlu teks alternatif Indonesia. Seluruh draf di atas sudah memenuhinya.

Perubahan pada item yang **sudah terbit** langsung mengubah situs, tanpa langkah persetujuan lagi.

Saran urutan: tinjau Pengaturan Perusahaan dan Tentang Kami lebih dulu (karena sudah tayang), lalu Layanan, Armada, Area Layanan, Industri, Galeri, dan terakhir Klien setelah izin dari masing-masing klien jelas.

## 5. Catatan teknis

- Kontak yang dipakai hanya WhatsApp `087872611698` (tautan `wa.me/6287872611698`) dan email di atas. Tidak ada alamat atau telepon lain.
- Satu-satunya angka di seluruh teks: nomor kontak, nama model "LGMG MT50", dan jumlah armada (4 dan 1). Tes `seed copy contains no digits other than the fleet quantities and contacts` menjaga hal ini.
- Seed aman dijalankan ulang: satu jenis daftar (layanan, armada, area, industri, klien, galeri) hanya diisi bila jenis itu belum punya baris sama sekali. Begitu ada isinya, seluruh jenis itu dilewati, sehingga koreksi ejaan klien, slug baru, atau foto yang diganti di admin tidak pernah dikembalikan atau digandakan. Pengaturan dan Tentang Kami hanya diisi bila belum pernah disimpan. Pilihan `--force` (mencocokkan per slug, nama, atau foto) hanya untuk menambal secara sengaja dan dapat menghidupkan kembali item asli yang sudah diubah namanya.
- Teks Tentang Kami, visi, dan misi hanya masuk ke database yang belum pernah menyimpan halaman Tentang Kami (seed tidak menimpa). Database produksi belum pernah di-seed, jadi teks ini masuk saat seed pertama di Task 22; database lokal lama perlu di-reset (lihat di bawah).
- Untuk database lokal pengembang: bila masih berisi data contoh lama (klien "Contoh", layanan yang sudah terbit), seed tidak akan mengisi jenis tersebut. Reset dulu (hapus `apps/web/.wrangler/state/v3/d1`, jalankan `db:migrate:local`, lalu `db:seed:local`).
