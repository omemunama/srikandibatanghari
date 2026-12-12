# Riset Referensi Desain

Tanggal riset: 2026-12-12. Dikerjakan untuk Task 5 (spec bagian 6: referensi dipakai untuk belajar pola, bukan meniru tampilan). Semua ringkasan memakai kata-kata sendiri; tidak ada teks situs yang disalin.

## Cara verifikasi

Setiap URL dibuka dari lingkungan kerja ini pada tanggal di atas. Kolom "Verifikasi" memberi tahu seberapa dekat saya melihat situsnya.

- **Peramban:** halaman dimuat di peramban bawaan, teks dan tampilan paling atas (hero) dilihat langsung.
- **Fetch:** halaman diambil lewat WebFetch yang mengembalikan ringkasan struktur. Cukup untuk struktur dan pola, tetapi tampilan visual (warna, font) tidak saya nilai.

Situs yang tidak bisa dibuka dari sini (lihat bagian paling bawah) dibuang dari daftar, bukan dinilai dari mesin pencari.

## Daftar referensi (11 situs terverifikasi)

| # | Situs | Jenis | Verifikasi |
|---|---|---|---|
| 1 | [Arta Daya Taruna](https://artadayataruna.co.id/) | Kontraktor tambang dan sewa alat berat, Indonesia | Peramban |
| 2 | [Runa Mining Group](https://runapersada.co.id/en) | Kontraktor tambang dan sewa alat berat, Indonesia | Peramban |
| 3 | [DSK Transportasi Indonesia](https://www.dsktransportasi.co.id/) | Logistik proyek dan heavy-lift, Indonesia | Peramban (hero) + fetch |
| 4 | [Interport](https://interport.co.id/) | Pelabuhan, tongkang batubara, logistik, Indonesia | Peramban (hero) + fetch |
| 5 | [McDonough Marine Service](https://www.mcdonoughmarine.com/) | Sewa tongkang, AS | Peramban |
| 6 | [Boskalis, Fleet and equipment](https://boskalis.com/about-us/fleet-and-equipment) | Armada kapal dan marine contractor, internasional | Fetch |
| 7 | [Mammoet, Heavy transport](https://www.mammoet.com/heavy-transport/) | Heavy transport, internasional | Fetch |
| 8 | [Karya Cipta Indoenergi (KCIE)](https://kcie.co.id/service-kcie-english/) | Sewa alat berat, tugboat dan tongkang, Indonesia | Fetch |
| 9 | [Nyala Sarana Prima](https://www.nyalasarana.com/) | Earthmoving, hauling, sewa alat, Indonesia | Fetch |
| 10 | [Adi Siringan Rajaki (ASR)](https://www.asr.co.id/) | Perusahaan jasa Kalimantan Selatan | Fetch |
| 11 | [Kirby Corporation](https://kirbycorp.com/) | Operator tongkang tangki, AS | Fetch |

### 1. Arta Daya Taruna (artadayataruna.co.id)

- **Kekuatan:** hero murni tipografi tanpa foto (latar gelap, judul besar, dua tombol); satu halaman yang ringkas dengan alur jelas: tentang, angka perusahaan, layanan, alasan memilih, kontak; ada saklar bahasa ID/EN di header; tombol "Get in Touch" selalu ada di header.
- **Kelemahan:** kontak hanya email dan LinkedIn (tidak ada WhatsApp, padahal itu kanal utama di sektor ini); tidak ada klien atau bukti kerja; angka armada (ratusan unit) berupa klaim tanpa foto atau spesifikasi; font bawaan Inter sehingga terkesan templat; satu foto armada banner dipakai melebihi resolusi aslinya (960 px asli, tampil 1024 px).
- **Relevansi:** bukti bahwa hero tanpa foto bisa terlihat meyakinkan di sektor tambang.

### 2. Runa Mining Group (runapersada.co.id/en)

- **Kekuatan:** warna brand hijau yang konsisten (paling dekat dengan brand SBI); foto pekerja dan truk dipakai dalam bingkai di samping teks, bukan latar layar penuh; bagian "Featured Projects" memberi bukti kerja dengan format tetap (klien, lokasi, jenis pekerjaan, "sejak tahun"); dua bahasa dengan saklar di header; layanan dijabarkan dalam daftar pendek, bukan paragraf.
- **Kelemahan:** hero bergantung pada satu foto besar; satu gambar utama dimuat dengan lebar asli sekitar 560 px dan tampil sekitar 1024 px (hampir dua kali lipat), sehingga berisiko tampak lembek; banner cookie menutupi bagian bawah layar; penyajian armada hanya berupa tiga butir teks; ajakan menghubungi generik, tanpa WhatsApp.
- **Relevansi:** pola hijau plus foto berbingkai, dan format bukti kerja per klien.

### 3. DSK Transportasi Indonesia (dsktransportasi.co.id)

- **Kekuatan:** hero punya dua tombol dengan fungsi berbeda (minta penawaran lewat WhatsApp, dan jelajahi proyek dan armada); tiga sorotan singkat (jangkauan, armada, pelacakan) tepat di bawah tombol; strip logo mitra langsung setelah hero; kartu proyek berisi rute, muatan, dan armada yang dipakai; tombol WhatsApp mengambang di semua halaman.
- **Kelemahan:** hero memakai foto layar penuh dengan lapisan biru, pendekatan yang tidak bisa kami tiru dengan foto sekecil ini; hanya satu bahasa (English); campuran foto asli dan foto stok; kalkulator tarif dan testimoni berperingkat bintang di luar cakupan Phase 1 dan menambah klaim yang sulit diverifikasi.
- **Relevansi:** pola ajakan menghubungi dan penempatan bukti kepercayaan.

### 4. Interport (interport.co.id)

- **Kekuatan:** dinding logo klien besar (sekitar 22 perusahaan) dan strip asosiasi industri; menu layanan terstruktur (mega menu) untuk 17 layanan; versi Indonesia di jalur `/id/` dengan saklar bendera di header; bagian lokasi per kota atau pelabuhan.
- **Kelemahan:** hero berupa carousel foto layar penuh dengan teks di atas foto (bergantung pada foto besar); banner cookie menutupi bagian bawah; armada hanya muncul lewat kartu layanan, tanpa daftar unit; kanal kontak telepon dan alamat saja, tanpa WhatsApp; terlalu besar untuk perusahaan kecil.
- **Relevansi:** cara menyajikan banyak klien sebagai dinding logo yang tenang, dan pembagian per lokasi.

### 5. McDonough Marine Service (mcdonoughmarine.com)

- **Kekuatan:** taksonomi armada jelas (jenis tongkang, jasa, industri yang dilayani) sehingga pengunjung langsung menemukan produk; strip angka (tahun beroperasi, jumlah tongkang, lokasi, tugboat); bilah atas yang selalu berisi nomor telepon dan tombol "Request a Quote"; tiga ajakan bertindak yang konsisten.
- **Kelemahan:** hero foto lebar yang menuntut foto profesional beresolusi tinggi; menu dan konten banyak (khas perusahaan besar); detail teknis (ukuran, kapasitas) tidak terlihat di beranda.
- **Relevansi:** cara menyebut armada tongkang dengan label jenis yang tegas, dan bilah ajakan yang selalu terlihat.

### 6. Boskalis, Fleet and equipment (boskalis.com)

- **Kekuatan:** halaman armada berupa grid kartu seragam: foto lanskap, nama, label jenis, satu spesifikasi kunci, tautan lembar data; filter kategori dengan jumlah per kategori; urutan dan konsistensi kartu mudah dipindai.
- **Kelemahan:** skala 500 kapal tidak relevan; banner foto besar memerlukan fotografi profesional; belum menyediakan tombol hubungi per unit.
- **Relevansi:** struktur kartu armada (label jenis, nama, satu spesifikasi kunci) dipakai untuk dua unit kami.

### 7. Mammoet, Heavy transport (mammoet.com)

- **Kekuatan:** satu ajakan tegas ("hubungi spesialis") setelah penjelasan; narasi armada berupa teks dengan tautan ke jenis alat; banyak ruang kosong sehingga kesan kokoh.
- **Kelemahan:** hero foto layar penuh; halaman panjang; mengandalkan video dan studi kasus yang kami tidak punya.
- **Relevansi:** menahan diri: satu ajakan utama lebih kuat daripada banyak tombol.

### 8. KCIE (kcie.co.id)

- **Kekuatan:** situs empat halaman yang sederhana; layanan tugboat dan tongkang disajikan dengan banner seragam berformat 16:9; widget WhatsApp mengambang plus kode QR; dua kantor tercantum.
- **Kelemahan:** semua jenis armada hanya disebut kategori, tanpa model, kapasitas, atau jumlah; tidak ada klien atau legalitas; satu bahasa pada halaman yang saya lihat.
- **Relevansi:** pembanding terdekat dari sisi cakupan (tongkang dan tugboat, kecil) dan contoh yang harus dilampaui dari segi data armada.

### 9. Nyala Sarana Prima (nyalasarana.com)

- **Kekuatan:** angka armada ditampilkan besar dengan label pendek (jumlah per jenis alat); garis waktu pengalaman per periode; hero teks saja dan langsung ke inti (dari pit ke pelabuhan).
- **Kelemahan:** tidak ada ajakan menghubungi sama sekali; tidak ada klien, tidak ada foto armada; navigasi hampir tidak ada.
- **Relevansi:** angka jumlah per jenis ("4 unit") sebagai elemen visual untuk armada kami.

### 10. Adi Siringan Rajaki (asr.co.id)

- **Kekuatan:** WhatsApp sebagai ajakan utama di hero dan di tengah halaman; navigasi pendek (Beranda, Tentang Kami, Layanan, Kontak, Form Pemesanan); bahasa Indonesia.
- **Kelemahan:** pada saat dicek, isi beranda adalah jasa pengolahan limbah dengan gambar berupa placeholder kosong (kemungkinan situs digunakan ulang); tidak ada klien; bukan referensi visual yang baik.
- **Relevansi:** hanya sebagai contoh pola WhatsApp-first dan navigasi pendek di pasar lokal.

### 11. Kirby Corporation (kirbycorp.com)

- **Kekuatan:** hero tipografi tanpa janji berlebihan; struktur menu bersih; penjelasan armada berdasarkan jenis muatan dan sungai yang dilayani.
- **Kelemahan:** orientasinya investor (harga saham, laporan keuangan), bukan calon pelanggan; tidak ada dorongan menghubungi untuk pelanggan baru.
- **Relevansi:** terbatas; dicatat karena hero teks tanpa foto yang tenang.

## Situs yang dibuang (tidak dapat diverifikasi)

Dicoba pada 2026-12-12 dan gagal dibuka dari lingkungan ini, sehingga tidak dinilai:

| Situs | Masalah |
|---|---|
| adiljaya.co.id | Sertifikat TLS kedaluwarsa |
| pka-group.co.id | Koneksi ditolak |
| karyabumi.co.id | Tidak menjawab dalam 30 detik |
| intanmitrasolusi.com | Nama domain tidak ditemukan |
| tmju.co.id | Nama domain tidak ditemukan |
| navioslogistics.com | Nama domain tidak ditemukan |
| milminingcontractor.com, jayamakmurabadi.co.id, rimaugroup.com | Tidak dapat dibuka dari lingkungan ini |

Kegagalan bisa saja bersifat sementara atau khusus jaringan ini; mereka dibuang dari riset karena tidak dapat dilihat langsung.

## Tiga pilihan terbaik dan alasannya

Penilaian terhadap kendala nyata SBI: hero tidak boleh bergantung pada satu foto layar penuh (foto 600-1265 px), foto hanya pada bingkai sedang, kontak hanya WhatsApp dan email, armada hanya dua jenis (4 dump truck, 1 tongkang), 11 klien B2B, dua bahasa, bagian kosong disembunyikan.

1. **Arta Daya Taruna.** Satu-satunya referensi yang membuktikan hero tanpa foto bisa bekerja di sektor tambang. Struktur satu halaman dan saklar bahasa mirip kebutuhan kami. Kelemahannya (tanpa WhatsApp, tanpa bukti, font generik) kami perbaiki.
2. **Runa Mining Group.** Hijau, ada foto berbingkai di samping teks, dua bahasa, dan format bukti kerja per klien. Hero fotonya yang lembek menjadi peringatan nyata tentang foto beresolusi rendah yang diperbesar.
3. **DSK Transportasi Indonesia.** Pola ajakan terbaik: dua tombol berbeda fungsi di hero (WhatsApp dan jelajahi), tiga sorotan di bawahnya, strip kepercayaan tepat setelah hero, tombol WhatsApp mengambang. Pola ini dipakai tanpa foto layar penuhnya.

Dua referensi tambahan dipakai hanya untuk satu pola masing-masing: Boskalis (kartu armada seragam) dan McDonough Marine (strip angka dan bilah ajakan yang selalu terlihat).

## Ekstraksi pola

| Aspek | Arta Daya Taruna | Runa Mining Group | DSK Transportasi | Keputusan untuk SBI |
|---|---|---|---|---|
| Struktur halaman | Satu halaman pendek: hero, tentang, angka, layanan, alasan, kontak. Menu empat item. | Hero, cerita, dua blok layanan, enam alasan, dua proyek, penutup. Menu lima item. | Panjang: hero, klien, tentang, enam layanan, kalkulator, alasan, kasus, testimoni, banner. | Menu enam item sesuai peta halaman spec. Beranda mengikuti urutan spec, bagian kosong dibuang. Tidak ada kalkulator atau testimoni. |
| Hero | Judul tipografi besar, satu baris keterangan, dua tombol, latar gelap polos. | Satu foto besar plus teks hijau; terkesan lembek karena foto diperbesar. | Foto layar penuh, judul, dua tombol, tiga sorotan. | Hero warna brand hijau penuh, judul tagline sangat besar, ilustrasi sungai bergaris yang menggambar sendiri, dua ajakan. Tanpa foto di dalam hero. |
| Armada | Hanya angka (200+ unit) dan daftar jenis. | Tiga butir teks tentang sewa alat. | Disebut di hero dan di dalam kartu kasus (rute, muatan, armada). | Halaman Armada berisi "plat unit" per jenis: foto berbingkai, jumlah unit sebagai angka besar, tabel spesifikasi. Kartu seragam (pola Boskalis). |
| Klien dan kepercayaan | Tidak ada. | Proyek unggulan dengan klien, lokasi, jenis pekerjaan, sejak tahun. | Strip logo mitra, testimoni, angka. | Grid nama klien (logo bila ada), tenang, tanpa carousel. Hanya data yang ada: jumlah klien, area, tahun berdiri bila diisi. Tanpa testimoni atau klaim angka. |
| Ajakan menghubungi | Tombol "Get in Touch" di header dan hero. | Tombol generik, tanpa WhatsApp. | WhatsApp mengambang, tombol WhatsApp di hero dan banner. | WhatsApp sebagai tombol utama di header, hero, band penutup, dan bar bawah di ponsel; email sebagai ajakan kedua. Pesan awal sesuai bahasa. Tanpa formulir. |
| Foto beresolusi rendah | Satu foto banner armada tampil sedikit di atas lebar aslinya (960 px menjadi 1024 px); tampilan paling atas tidak bergantung pada foto. | Gambar utama 562 px tampil sekitar 1024 px (hampir dua kali lipat). | Mengandalkan foto besar profesional. | Foto selalu di bingkai sedang dengan lebar tampil maksimum 640-880 px, tidak pernah melebihi lebar asli; grain halus; tanpa zoom besar; parallax dibatasi. |

## Pelajaran terpenting

1. Dua situs lokal teratas yang kami ukur (lebar asli gambar dibanding lebar tampil lewat peramban) memperbesar gambar utama melebihi lebar aslinya, satu bahkan hampir dua kali lipat. Itu argumen untuk aturan "lebar tampil tidak melebihi lebar asli".
2. Tidak satu pun referensi lokal menjadikan WhatsApp sebagai ajakan utama sambil punya hero yang kuat; kombinasi itu adalah celah yang bisa kami isi.
3. Hero tanpa foto sudah terbukti di sektor ini (Arta Daya Taruna, Kirby), tetapi keduanya generik; yang membedakan di sini adalah motif sungai dari logo SBI.
4. Font bawaan Inter terdeteksi di dua situs lokal teratas (Arta Daya Taruna dan Runa). Pilihan font bermerek akan langsung terlihat berbeda.
