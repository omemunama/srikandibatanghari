# Tinjauan Konten Awal

Dokumen ini untuk pemilik PT Srikandi Batanghari Indonesia. Isinya semua teks draf yang disiapkan pembangun, hal yang perlu dikonfirmasi, dan data yang belum ada. Sumber datanya hanya yang pemilik berikan (spec bagian 13); teks selebihnya adalah deskripsi umum tanpa angka, klaim, atau legalitas.

Sumber teks ada di `packages/core/src/seed/content.ts`. Daftar di bagian 3 dihasilkan langsung dari berkas itu.

## 1. Yang perlu diputuskan pemilik

### 1.1 Ejaan nama yang perlu dikonfirmasi

| Yang ditulis di draf | Pertanyaan |
|---|---|
| `PT MAF Muhammad Alif Al Paqih` | Apakah ejaan dan huruf besarnya sudah benar? |
| `Difan Agro Perkasa` | Apakah memang tanpa "PT" di depannya? |
| `Mining` (industri) | Data asli tertulis "Minning". Draf memakai "Pertambangan" (ID) dan "Mining" (EN). Setujukah? |
| `PT Srikandi Batanghari Indonesia` | Data asli menulis nama dengan huruf kapital semua. Draf memakai huruf kapital di awal kata saja. Pilih salah satu. |
| `srikandibatanghariindonesia@gmail.com` | Apakah akan memakai email di domain sendiri (misalnya di `srikandibatanghari.co.id`)? |

Ejaan di draf mengikuti data pemilik apa adanya. Bila ada yang salah, perbaiki di admin (menu Klien, Industri yang Dilayani, atau Pengaturan Perusahaan).

### 1.2 Izin menampilkan klien

Sebelas nama klien masuk sebagai **disembunyikan** (draf). Sebelum ditampilkan, pemilik perlu memastikan **setiap klien mengizinkan nama (dan logo bila ada) dipajang di situs**. Klien yang belum jelas izinnya dibiarkan disembunyikan; satu per satu bisa ditampilkan kapan saja.

### 1.3 Hal lain yang perlu dilihat

- **Tagline versi Indonesia belum ada.** Tagline English dari pemilik dipakai untuk kedua bahasa.
- **Terjemahan nama industri** ("Pertambangan", "Perkebunan", "Perdagangan dan Distribusi Komoditas") adalah usulan dari "Mining", "Plantation", dan "Perdagangan dan Distribusi Komoditas" di data pemilik.
- **Area layanan:** data hanya memuat nama. Kolom provinsi dikosongkan dan tipe diisi "kota" sebagai nilai awal (Kalimantan sebenarnya wilayah, bukan kota). Ubah di menu Area Layanan bila perlu.
- **Armada:** hanya dump truck LGMG MT50 (4 unit) dan tongkang (1 unit) yang ditampilkan, sesuai keputusan pemilik. Ekskavator Zoomlion dan kapal tunda milik perusahaan sengaja tidak dimasukkan sebagai item armada; keduanya muncul di foto Galeri saja. Tulisan "TIANA BS 01" di foto tongkang tidak dipakai sebagai nama karena belum dikonfirmasi.
- **Foto 6** (dump truck sedang dimuat) tampilannya mirip foto brosur pabrikan. Pemilik menyatakan unit itu milik perusahaan; mohon pastikan sekali lagi sebelum dipajang di Galeri.
- **Foto asli beresolusi rendah** (terlebar 1265 px). Foto dapat diganti kapan saja lewat menu Galeri dan Armada.

## 2. Data yang belum ada (dibiarkan kosong, bagiannya tersembunyi di situs)

- Alamat kantor
- Nomor telepon (satu-satunya nomor yang ada adalah WhatsApp 087872611698)
- Tahun berdiri
- Visi dan misi
- Dokumen legalitas (NIB dan sejenisnya)
- Foto kantor (kategori "kantor" di Galeri sengaja tidak dipakai)
- Tautan media sosial
- Varian logo satu warna (SVG hitam atau putih) untuk latar gelap. Logo yang ada hanya hijau `#008352`.

Bagian yang datanya kosong tidak ditampilkan di situs publik. Tidak ada teks pengganti yang dikarang.

## 3. Semua teks draf

Semua item di bawah, kecuali Pengaturan Perusahaan dan Tentang Kami, berstatus **draf** dan **belum terlihat** oleh pengunjung. Isian English yang kosong akan memakai teks Indonesia.

**Penting: Pengaturan Perusahaan dan Tentang Kami tidak punya status draf.** Begitu halaman publik menampilkannya, isinya langsung tayang. Karena itu keduanya hanya berisi fakta dari data pemilik (nama, tagline, WhatsApp, email, dan satu deskripsi umum tiga layanan, industri, serta area). Tinjau teks "Tentang Kami" dan deskripsi SEO sebelum situs diumumkan.

### Pengaturan Perusahaan (langsung tayang, tanpa status)

- Nama PT: PT Srikandi Batanghari Indonesia
- WhatsApp: 087872611698 (menjadi https://wa.me/6287872611698)
- Email: srikandibatanghariindonesia@gmail.com
- Tagline (ID): YOUR TRUSTED PARTNER IN MINING, TRANSPORTATION & LOGISTICS
- Judul SEO (ID): PT Srikandi Batanghari Indonesia - Ekspedisi, Sewa Truk, dan Sewa Tongkang
- Deskripsi SEO (ID): Jasa ekspedisi dan pengangkutan, sewa truk dan armada angkutan, serta sewa tongkang dan transportasi sungai.
- Tagline (EN): YOUR TRUSTED PARTNER IN MINING, TRANSPORTATION & LOGISTICS
- Judul SEO (EN): PT Srikandi Batanghari Indonesia - Expedition, Truck Rental, and Barge Rental
- Deskripsi SEO (EN): Expedition and transportation, truck and transport fleet rental, and barge rental and river transportation services.

### Tentang Kami (langsung tayang, tanpa status)

**ID** - judul: Tentang Kami

> PT Srikandi Batanghari Indonesia menyediakan jasa ekspedisi dan pengangkutan, sewa truk dan armada angkutan, serta sewa tongkang dan transportasi sungai.
>
> Kami melayani kebutuhan sektor pertambangan, perkebunan, serta perdagangan dan distribusi komoditas di Kalimantan, Jambi, Palembang, dan Pekanbaru.

**EN** - judul: About Us

> PT Srikandi Batanghari Indonesia provides expedition and transportation, truck and transport fleet rental, and barge rental and river transportation services.
>
> We serve the mining, plantation, and commodity trading and distribution sectors in Kalimantan, Jambi, Palembang, and Pekanbaru.

### Layanan (draf)

#### Ekspedisi dan Pengangkutan (`ekspedisi-dan-pengangkutan`, foto: foto3)

**ID** - judul: Ekspedisi dan Pengangkutan

- Ringkasan: Jasa ekspedisi dan pengangkutan barang untuk kebutuhan pertambangan, perkebunan, serta perdagangan dan distribusi komoditas.
- Teks alternatif foto: Dump truck menurunkan muatan di tepi sungai
- Deskripsi:

> Kami menyediakan jasa ekspedisi dan pengangkutan untuk memindahkan barang dan muatan dari lokasi asal ke tujuan.
>
> Layanan ini melayani kebutuhan sektor pertambangan, perkebunan, serta perdagangan dan distribusi komoditas di Kalimantan, Jambi, Palembang, dan Pekanbaru.

**EN** - judul: Expedition and Transportation

- Ringkasan: Expedition and transportation services for mining, plantation, and commodity trading and distribution.
- Teks alternatif foto: Dump trucks unloading at the river bank
- Deskripsi:

> We provide expedition and transportation services to move goods and cargo from origin to destination.
>
> This service supports the mining, plantation, and commodity trading and distribution sectors in Kalimantan, Jambi, Palembang, and Pekanbaru.

#### Sewa Truk dan Armada Angkutan (`sewa-truk-dan-armada-angkutan`, foto: foto5)

**ID** - judul: Sewa Truk dan Armada Angkutan

- Ringkasan: Jasa sewa truk dan armada angkutan untuk mengangkut material dan komoditas.
- Teks alternatif foto: Dump truck berjajar
- Deskripsi:

> Kami menyewakan truk dan armada angkutan untuk kebutuhan pengangkutan material dan komoditas.
>
> Armada kami mencakup dump truck LGMG MT50.

**EN** - judul: Truck and Transport Fleet Rental

- Ringkasan: Truck and transport fleet rental for hauling materials and commodities.
- Teks alternatif foto: Dump trucks parked in a row
- Deskripsi:

> We rent out trucks and transport fleet for hauling materials and commodities.
>
> Our fleet includes the LGMG MT50 dump truck.

#### Sewa Tongkang dan Transportasi Sungai (`sewa-tongkang-dan-transportasi-sungai`, foto: foto7)

**ID** - judul: Sewa Tongkang dan Transportasi Sungai

- Ringkasan: Jasa sewa tongkang dan transportasi sungai untuk mengangkut muatan melalui jalur sungai.
- Teks alternatif foto: Tongkang di sungai
- Deskripsi:

> Kami menyewakan tongkang dan menyediakan layanan transportasi sungai untuk mengangkut muatan melalui jalur sungai.
>
> Layanan ini melengkapi pengangkutan darat untuk kebutuhan pertambangan, perkebunan, serta perdagangan dan distribusi komoditas.

**EN** - judul: Barge Rental and River Transportation

- Ringkasan: Barge rental and river transportation for carrying cargo along rivers.
- Teks alternatif foto: A barge on the river
- Deskripsi:

> We rent out barges and provide river transportation to carry cargo along rivers.
>
> This service complements land transportation for mining, plantation, and commodity trading and distribution.

### Armada (draf)

| Nama | Jumlah | Foto | Spesifikasi (ID) | Spesifikasi (EN) |
|---|---|---|---|---|
| Dump Truck LGMG MT50 | 4 unit | foto5 | Dump truck untuk mengangkut material dan komoditas. | Dump truck for hauling materials and commodities. |
| Tongkang | 1 unit | foto4 | Tongkang untuk mengangkut muatan melalui sungai. | Barge for carrying cargo along rivers. |

### Area Layanan (draf)

- Kalimantan
- Jambi
- Palembang
- Pekanbaru

### Industri yang Dilayani (draf)

| Nama (ID) | Deskripsi (ID) | Nama (EN) | Deskripsi (EN) |
|---|---|---|---|
| Pertambangan | Pengangkutan material dan muatan untuk kegiatan pertambangan. | Mining | Transport of materials and cargo for mining operations. |
| Perkebunan | Pengangkutan hasil dan kebutuhan kegiatan perkebunan. | Plantation | Transport of produce and supplies for plantation operations. |
| Perdagangan dan Distribusi Komoditas | Pengangkutan komoditas untuk kegiatan perdagangan dan distribusi. | Commodity Trading and Distribution | Commodity transport for trading and distribution. |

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
| foto1 | Area tambang | Ekskavator dan dump truck kuning di area tambang | Mine site | Excavator and yellow dump truck at a mine site |
| foto2 | Pemuatan dump truck | Ekskavator memuat dump truck | Loading a dump truck | Excavator loading a dump truck |
| foto3 | Bongkar muatan di tepi sungai | Dump truck menurunkan muatan di tepi sungai | Unloading at the river bank | Dump trucks unloading at the river bank |
| foto6 | Dump truck sedang dimuat | Dump truck sedang dimuat | A dump truck being loaded | A dump truck being loaded |
| foto8 | Kapal tunda dan tongkang | Kapal tunda menarik tongkang | Tugboat and barge | Tugboat with a barge |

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
- Seed bersifat idempoten dan tidak menimpa: item yang sudah ada (dikenali dari slug, nama, atau foto) dilewati, dan Pengaturan serta Tentang Kami hanya diisi bila belum pernah disimpan. Perubahan yang sudah dibuat di admin tidak hilang bila seed dijalankan ulang.
