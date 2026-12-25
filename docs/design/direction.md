Status: DISETUJUI pemilik pada 2026-12-13 (dengan keputusan di bagian 13)

# Arah Desain: PT Srikandi Batanghari Indonesia

Tanggal draf: 2026-12-12. Dasar: spec `company-profile-tech-stack.md` (bagian 5, 6, 13), riset di `docs/design/references.md`, dan delapan foto asli di `assets/`. Dokumen ini ditulis agar pengembang bisa membuat template tanpa menebak. Semua angka di sini adalah usulan awal yang boleh disetel saat implementasi, tetapi perubahan atas warna, font, dan aturan foto harus kembali ke pemilik.

Sketsa hero (hasil render uji di peramban, bukan desain final; font dimuat dari CDN hanya untuk sketsa ini): `docs/design/hero-sketch.jpg`.

## 1. Gagasan inti: "Alur"

Logo SBI adalah blok hijau yang dibelah aliran sungai berkelok. Bisnis SBI adalah jalur: truk di darat, tongkang di sungai, dari tambang dan kebun ke pelabuhan. Seluruh desain memakai satu motif: **alur** (garis sungai/rute yang berkelok).

- Satu hal yang diingat orang: hero berupa bidang hijau brand penuh dengan pita sungai besar yang menggambar dirinya sendiri, dan judul tagline berukuran sangat besar. Tidak ada foto di dalam hero.
- Motif yang sama muncul lagi, lebih halus, di dua tempat yang memang berisi informasi: garis rel di tepi bagian (progres membaca) dan diagram Area Layanan (empat titik pada satu garis).
- Selebihnya sengaja tenang: bidang datar, tanpa bayangan, tanpa kartu bersudut bulat, tanpa gradasi.
- Foto asli (kuning dump truck, tongkang oranye, tanah merah) menjadi satu-satunya warna hangat di halaman. Karena itu palet dasarnya hijau dingin, bukan krem.

### Peninjauan terhadap pola generik

Rencana pertama saya periksa terhadap pola bawaan yang biasa muncul pada halaman semacam ini, lalu direvisi:

| Rencana awal | Mengapa generik | Revisi |
|---|---|---|
| Hero gelap dengan aksen kuning | Mirip situs referensi sektor ini dan pola "gelap plus satu aksen terang" | Hero memakai hijau brand penuh; kuning hanya dipakai di permukaan gelap dan pada label unit |
| Krem hangat plus serif plus aksen tanah | Pola paling umum untuk halaman "berkarakter" | Kertas diberi nuansa hijau dingin (`#F5F8F3`); tidak ada aksen tanah |
| Layanan sebagai tiga kartu sama rupa | Gaya "kartu SaaS" | Layanan sebagai baris lebar berpemisah garis tipis, dengan foto kecil di kanan |
| Penomoran 01, 02, 03 pada layanan | Layanan bukan urutan | Tidak ada penomoran. Angka hanya dipakai bila datanya memang angka (jumlah unit) |
| Label huruf kapital kecil di atas setiap judul | Hiasan, bukan informasi | Tidak ada label di atas judul |
| Ticker logo klien bergerak terus | Gerak yang tidak diminta dan menyulitkan | Grid statis |
| Elemen muncul memudar dari bawah di setiap bagian | Tanda khas halaman hasil generator | Hanya lima momen gerak yang punya alasan (bagian 8) |
| Font monospace untuk data | Gaya templat teknis | Barlow Semi Condensed untuk spesifikasi dan label unit |
| Panah di akhir tautan | Hiasan | Tautan bergaris bawah, tanpa panah |

## 2. Token desain

Semua token ditulis sebagai CSS custom property di `:root` dan dipetakan ke tema Tailwind dengan nama yang sama.

### 2.1 Warna

Warna inti (semua dihitung terhadap rumus kontras WCAG 2.x):

| Token | Hex | Peran |
|---|---|---|
| `--sungai-600` | `#008352` | Brand (diambil dari logo PDF). Latar hero dan pita judul halaman, logo di latar terang |
| `--sungai-700` | `#006A41` | Hijau teks dan tautan pada latar terang, tombol utama di latar terang, pita sungai di hero |
| `--sungai-800` | `#005233` | Hover tombol di latar terang |
| `--sungai-900` | `#06301F` | Permukaan gelap (Armada di Beranda, panel menu ponsel) |
| `--sungai-950` | `#031D12` | Footer dan bar bawah ponsel |
| `--sungai-100` | `#DCEFE4` | Garis halus dan isian lembut di latar hijau; teks besar saja |
| `--sungai-50` | `#EEF6F1` | Latar baris saat hover |
| `--kapur` | `#F5F8F3` | Latar halaman utama (kertas) |
| `--kapur-2` | `#E8EEE6` | Latar bagian selang-seling |
| `--tinta` | `#0F2218` | Teks utama (hijau hampir hitam, bukan hitam murni) |
| `--tinta-redam` | `#475B50` | Teks sekunder pada latar terang |
| `--kabut` | `#A9C2B3` | Teks sekunder pada latar gelap |
| `--kuning` | `#F2B600` | Warna livery unit MT50 dan garis tongkang. Aksen tombol di latar gelap dan label unit |
| `--kuning-hover` | `#FFC933` | Hover untuk `--kuning` |
| `--garis` | `#C9D6CC` | Garis tipis dekoratif di latar terang (bukan pembawa informasi) |
| `--garis-gelap` | `rgba(255,255,255,0.18)` | Garis tipis dekoratif di latar gelap |

Aturan pemakaian: `--kuning` tidak lebih dari sekitar 5 persen luas halaman. Tidak ada warna status di situs publik (tidak ada formulir).

#### Permukaan (surface)

Setiap bagian halaman memilih satu permukaan; token teks mengikuti permukaan itu. Tidak ada tema gelap otomatis mengikuti sistem pengguna (lihat bagian 12, keputusan untuk pemilik).

| Permukaan | Latar | Teks utama | Teks sekunder | Tautan | Garis | Dipakai di |
|---|---|---|---|---|---|---|
| `brand` | `#008352` | `#FFFFFF` | tidak ada (hanya putih) | putih bergaris bawah | `#DCEFE4` (dekorasi) | Hero, pita judul halaman dalam, band penutup |
| `kapur` | `#F5F8F3` | `#0F2218` | `#475B50` | `#006A41` | `#C9D6CC` | Isi halaman |
| `kapur-2` | `#E8EEE6` | `#0F2218` | `#475B50` | `#006A41` | `#C9D6CC` | Bagian selang-seling |
| `gelap` | `#06301F` | `#FFFFFF` | `#A9C2B3` | `#F2B600` bergaris bawah | `rgba(255,255,255,.18)` | Armada (Beranda), panel menu |
| `dalam` | `#031D12` | `#FFFFFF` | `#A9C2B3` | `#F2B600` bergaris bawah | `rgba(255,255,255,.18)` | Footer, bar bawah ponsel |

Pada permukaan `brand`, teks hanya boleh `#FFFFFF`. Warna `--kapur` dan `--sungai-100` di atas `#008352` gagal AA untuk teks kecil (lihat tabel).

#### Rasio kontras (dihitung dengan rumus WCAG, bukan perkiraan)

Rasio dihitung dari luminans relatif sRGB: `(L1 + 0,05) / (L2 + 0,05)`. Ambang: teks normal 4,5, teks besar (24 px reguler atau 18,66 px tebal ke atas) dan komponen UI/grafis 3,0.

| Pasangan (depan di atas belakang) | Rasio | Hasil | Catatan pemakaian |
|---|---|---|---|
| `#FFFFFF` di atas `#008352` | 4,81 | Lulus AA | Semua teks di hero dan band brand |
| `#F5F8F3` di atas `#008352` | 4,49 | Gagal teks kecil, lulus teks besar | Dilarang untuk teks di bawah 24 px |
| `#DCEFE4` di atas `#008352` | 4,01 | Hanya teks besar dan dekorasi | Garis di hero |
| `#F2B600` di atas `#008352` | 2,62 | Gagal | Kuning tidak dipakai di atas hijau brand |
| `#0F2218` di atas `#008352` | 3,46 | Hanya teks besar dan UI | Dipakai hanya sebagai cincin fokus |
| `#FFFFFF` di atas `#006A41` (pita sungai) | 6,69 | Lulus AA | Teks hero yang melintasi pita tetap terbaca |
| `#008352` di atas `#F5F8F3` | 4,49 | Teks besar saja | Angka besar dan logo (logo dikecualikan dari syarat kontras) |
| `#006A41` di atas `#F5F8F3` | 6,25 | Lulus AA | Tautan dan teks hijau di latar terang |
| `#006A41` di atas `#E8EEE6` | 5,67 | Lulus AA | Sama, di latar selang-seling |
| `#0F2218` di atas `#F5F8F3` | 15,53 | Lulus AAA | Teks utama |
| `#0F2218` di atas `#E8EEE6` | 14,10 | Lulus AAA | Teks utama di latar selang-seling |
| `#475B50` di atas `#F5F8F3` | 6,81 | Lulus AA | Teks sekunder |
| `#475B50` di atas `#E8EEE6` | 6,18 | Lulus AA | Teks sekunder di latar selang-seling |
| `#0F2218` di atas `#F2B600` | 9,08 | Lulus AAA | Teks tombol kuning |
| `#0F2218` di atas `#FFC933` | 10,82 | Lulus AAA | Tombol kuning saat hover |
| `#0F2218` di atas `#FFFFFF` | 16,64 | Lulus AAA | Teks tombol putih di hero |
| `#FFFFFF` di atas `#06301F` | 14,48 | Lulus AAA | Teks utama di latar gelap |
| `#A9C2B3` di atas `#06301F` | 7,62 | Lulus AAA | Teks sekunder di latar gelap |
| `#F2B600` di atas `#06301F` | 7,91 | Lulus AAA | Tautan, angka, dan titik di latar gelap |
| `#008352` di atas `#06301F` | 3,01 | Hanya grafis | Tidak untuk teks |
| `#FFFFFF` di atas `#031D12` | 17,67 | Lulus AAA | Footer |
| `#A9C2B3` di atas `#031D12` | 9,30 | Lulus AAA | Teks footer sekunder |
| `#F2B600` di atas `#031D12` | 9,65 | Lulus AAA | Tombol di bar bawah ponsel |
| `#FFFFFF` di atas `#005233` | 9,31 | Lulus AAA | Hover tombol hijau |
| `#F2B600` di atas `#F5F8F3` | 1,71 | Gagal | Kuning tidak dipakai sebagai warna di latar terang, kecuali pada label unit berlatar kuning dengan teks tinta (9,08) |
| `#C9D6CC` di atas `#F5F8F3` | 1,40 | Dekorasi saja | Garis tipis tidak boleh jadi satu-satunya penanda |

Konsekuensi untuk template:
1. Tombol utama per permukaan: `brand` memakai latar putih dan teks tinta; `kapur` dan `kapur-2` memakai latar `#006A41` dan teks putih; `gelap` dan `dalam` memakai latar `#F2B600` dan teks tinta. Tombol kuning di atas hijau brand dihindari karena batas tombolnya hanya 2,62; di sana tombolnya putih.
2. Teks 16-18 px berwarna hijau pada latar terang selalu `#006A41`, bukan `#008352`.
3. Teks tidak pernah diletakkan langsung di atas foto. Keterangan berada di bawah foto, pada strip berlatar solid (bagian 6).
4. Cincin fokus ganda: `outline: 2px solid #FFFFFF; outline-offset: 2px; box-shadow: 0 0 0 4px #0F2218;`. Cincin putih terlihat di latar gelap dan hijau (4,81); cincin tinta terluar terlihat di latar terang (15,53) dan di atas hijau brand (3,46).

### 2.2 Tipografi

Dua keluarga, jelas berbeda, plus satu varian padat untuk data:

| Peran | Font | Bobot | Lisensi | Alasan |
|---|---|---|---|---|
| Tampilan (judul, angka besar) | **Marcellus** | 400 (satu-satunya bobot, jangan dipalsukan tebal) | SIL OFL 1.1 | Serif bergelombang (flared) yang bersaudara dengan kata "SRIKANDI BATANGHARI" pada logo; tegas di ukuran besar |
| Teks (badan, menu, tombol) | **Barlow** | 400, 500, 600 | SIL OFL 1.1 | Sans humanis berakar rambu jalan dan pelat nomor, pas untuk dunia truk; sangat terbaca di layar ponsel kelas menengah |
| Data (spesifikasi, label unit, keterangan foto) | **Barlow Semi Condensed** | 600 | SIL OFL 1.1 | Padat sehingga muat di label dan kolom spesifikasi, tampak seperti plat unit |

Ketiganya mencakup huruf Latin dasar yang dibutuhkan bahasa Indonesia dan English (termasuk tanda baca tipografis).

**Cara memuat tanpa biaya tambahan:**
- Dihost sendiri dari paket npm `@fontsource/marcellus`, `@fontsource/barlow`, `@fontsource/barlow-semi-condensed` (OFL, bebas biaya, tanpa Google Fonts CDN sehingga tidak ada permintaan ke pihak ketiga dan CSP cukup `font-src 'self'`). Bila Fonts API bawaan Astro tersedia di versi terkunci, boleh dipakai dengan provider Fontsource; hasilnya sama (berkas di aset statis Worker).
- Hanya subset `latin`, format woff2. Ukuran berkas terbitan paket saat ini: Marcellus 400 sekitar 14,5 KB; Barlow 400, 500, 600 masing-masing sekitar 22 KB; Barlow Semi Condensed 600 sekitar 23 KB. Total sekitar 104 KB. Barlow Semi Condensed hanya dimuat pada bobot 600 (dipakai untuk semua teks data, termasuk keterangan foto).
- `font-display: swap`; `<link rel="preload" as="font" type="font/woff2" crossorigin>` untuk Marcellus 400 dan Barlow 400 saja (sekitar 37 KB).
- Font cadangan dengan penyesuaian metrik agar CLS di bawah 0,05: Marcellus -> `"Iowan Old Style", "Palatino Linotype", Georgia, serif`; Barlow -> `system-ui, "Segoe UI", Roboto, sans-serif`. Hitung `size-adjust`, `ascent-override` dan sejenisnya dengan alat otomatis saat implementasi (misalnya `fontaine` atau Fonts API Astro) dan jangan ditebak.
- Berkas font berada di aset statis Worker (gratis, tidak menyentuh kuota request Worker untuk SSR), dengan nama ber-hash dan `Cache-Control: public, max-age=31536000, immutable`.

```css
--font-tampilan: "Marcellus", "Iowan Old Style", "Palatino Linotype", Georgia, serif;
--font-teks: "Barlow", system-ui, "Segoe UI", Roboto, sans-serif;
--font-data: "Barlow Semi Condensed", "Barlow", system-ui, sans-serif;
```

#### Skala tipografi

Fluid antara lebar layar 360 px dan 1440 px (`clamp(min, intersep + kemiringan·vw, maks)`). Rem berbasis 16 px.

| Token | Font, bobot | 360 px | 1440 px | `clamp()` | Line-height | Tracking | Pemakaian |
|---|---|---|---|---|---|---|---|
| `t-display` | Marcellus 400 | 40 px | 92 px | `clamp(2.5rem, 1.417rem + 4.815vw, 5.75rem)` | 1,06 | -0,005em | Judul hero Beranda |
| `t-h1` | Marcellus 400 | 40 px | 68 px | `clamp(2.5rem, 1.917rem + 2.593vw, 4.25rem)` | 1,08 | -0,005em | Judul halaman dalam |
| `t-h2` | Marcellus 400 | 32 px | 52 px | `clamp(2rem, 1.583rem + 1.852vw, 3.25rem)` | 1,12 | 0 | Judul bagian |
| `t-h3` | Marcellus 400 | 24 px | 32 px | `clamp(1.5rem, 1.333rem + 0.7407vw, 2rem)` | 1,2 | 0 | Judul layanan, nama armada |
| `t-numeral` | Marcellus 400 | 88 px | 176 px | `clamp(5.5rem, 3.667rem + 8.148vw, 11rem)` | 0,9 | -0,02em | Jumlah unit pada plat armada |
| `t-lead` | Barlow 400 | 19 px | 24 px | `clamp(1.188rem, 1.083rem + 0.463vw, 1.5rem)` | 1,5 | 0 | Paragraf pembuka |
| `t-base` | Barlow 400 | 16 px | 18 px | `clamp(1rem, 0.9583rem + 0.1852vw, 1.125rem)` | 1,6 | 0 | Teks badan |
| `t-ui` | Barlow 500/600 | 16 px | 16 px | `1rem` | 1,25 | 0,01em | Menu, tombol, tautan |
| `t-spec` | Barlow Semi Condensed 600 | 14 px | 15 px | `clamp(0.875rem, 0.8542rem + 0.09259vw, 0.9375rem)` | 1,4 | 0,01em | Spesifikasi, label unit, keterangan foto |

Aturan:
- Judul memakai huruf besar-kecil biasa (sentence case). Tidak ada teks kapital semua untuk label. Tagline pemilik ditulis kapital semua di data (lihat bagian 12); tampilkan apa adanya sesuai CMS, jangan dipaksa `text-transform`.
- Judul memakai `text-wrap: balance`; paragraf memakai `text-wrap: pretty`. Panjang baris teks badan maksimum `64ch`; judul hero maksimum `15ch` (sekitar 4 baris pada tagline English yang panjang). Bila tagline lebih dari 60 karakter, template memakai `t-h1` untuk menjaga hero tidak melebihi empat baris.
- Marcellus hanya satu bobot: dilarang `font-weight: bold` pada Marcellus (`font-synthesis: none` global).
- Barlow Semi Condensed dan angka data memakai `font-variant-numeric: tabular-nums`.
- Tidak ada italic.
- Satu kata pada judul tidak diberi warna atau gaya lain dari kata di sekitarnya.

### 2.3 Spasi dan tata letak

Basis 4 px.

| Token | px | Pemakaian |
|---|---|---|
| `space-1` | 4 | Jarak ikon-teks |
| `space-2` | 8 | Jarak dalam label |
| `space-3` | 12 | Padding keterangan foto |
| `space-4` | 16 | Jarak antar paragraf kecil, gap grid ponsel |
| `space-5` | 24 | Gap grid desktop, padding tombol horizontal |
| `space-6` | 32 | Jarak judul ke isi pada ponsel |
| `space-7` | 48 | Jarak judul ke isi pada desktop, gutter maksimum |
| `space-8` | 64 | Padding vertikal bagian pada ponsel |
| `space-9` | 96 | Tumpang tindih foto dengan hero (desktop) |
| `space-10` | 128 | Padding vertikal bagian pada desktop |

- **Padding vertikal bagian:** `clamp(4rem, 2.5rem + 6vw, 8rem)` (64 sampai 128 px).
- **Kontainer:** lebar maksimum 1240 px; gutter horizontal `clamp(1.25rem, 0.5rem + 3.2vw, 3rem)` (20 sampai 48 px). Teks panjang (deskripsi layanan, Tentang) memakai kolom 64ch di dalam kontainer.
- **Grid:** 12 kolom, gap 24 px mulai 768 px; di bawahnya satu kolom dengan gap 16 px.
- **Titik henti:** bawaan Tailwind (`sm` 640, `md` 768, `lg` 1024, `xl` 1280, `2xl` 1536), ditambah dua khusus: menu penuh tampil mulai `lg` (1024); tombol WhatsApp di header tampil mulai 1180 px.
- **Sudut:** foto dan bingkai 2 px; tombol dan kontrol 8 px; saklar bahasa dan label unit berbentuk pil atau 2 px (lihat komponen). Tidak ada sudut lain.
- **Bayangan:** tidak ada. Kedalaman dibuat lewat selisih warna permukaan dan garis tipis 1 px.
- **Sentuh:** tinggi minimum target 48 px pada ponsel.

### 2.4 Gerak (token)

| Token | Nilai | Kegunaan |
|---|---|---|
| `dur-cepat` | 200 ms | Hover, fokus, tautan |
| `dur-dasar` | 400 ms | Pop titik, fade teks, header |
| `dur-lambat` | 900 ms | Pembukaan foto, judul hero |
| `dur-gambar` | 1800 ms | Pita sungai di hero |
| `ease-keluar` | CSS `cubic-bezier(0.215, 0.61, 0.355, 1)`; GSAP `power3.out` | Elemen masuk |
| `ease-kerja` | CSS `cubic-bezier(0.645, 0.045, 0.355, 1)`; GSAP `power2.inOut` | Menggambar garis, tirai, panel |
| `ease-pop` | GSAP `back.out(2)` | Titik pada diagram |
| `ease-scrub` | GSAP `none` (linier) | Hubungan langsung dengan scroll |

## 3. Layout dan komponen bersama

### 3.1 Header dan saklar bahasa

```text
Desktop >= 1180 px (tinggi 88 px)
[Logo]        Beranda  Tentang Kami  Layanan  Armada  Galeri  Kontak     [ID|EN]  [WhatsApp]

Desktop 1024-1179 px: sama tanpa tombol WhatsApp.

Ponsel < 1024 px (tinggi 72 px)
[Logo]                                                         [ID|EN]  [menu]
```

- **Logo:** SVG satu warna dengan `fill: currentColor` (ekspor dari PDF; tugas ekspor ada di rencana lain). Putih di atas permukaan `brand`, `gelap`, `dalam`; `#008352` di atas `kapur`. Logo dikecualikan dari syarat kontras teks.
- **Saklar bahasa:** dua tautan `ID` dan `EN` dalam satu pil (tinggi 36 px; target sentuh 48 px lewat area klik), selalu terlihat di header pada semua ukuran (di ponsel di sebelah tombol menu, tidak disembunyikan di dalam menu). Bahasa aktif berlatar solid (`brand`: latar putih, teks tinta; `kapur`: latar `#006A41`, teks putih) dan memakai `aria-current="true"`. Tiap tautan membawa `lang` dan `hreflang`, dan menuju halaman padanan yang sama (satu slug untuk dua bahasa). Tidak ada pengalihan otomatis berdasarkan bahasa peramban. Labelnya "ID" dan "EN" dengan `aria-label` penuh ("Bahasa Indonesia", "English").
- **Menu:** teks Barlow 500, 16 px, jarak 28 px, hijau `#006A41` di latar terang atau putih di atas hero. Halaman aktif ditandai garis bawah 2 px dan `aria-current="page"`.
- **Tombol WhatsApp di header:** gaya tombol menurut permukaan (bagian 2.1). Label "Hubungi via WhatsApp" (ID) atau "Chat on WhatsApp" (EN). Pada lebar 1024-1179 px disembunyikan karena ruang habis; ajakan tetap ada di hero, band penutup, dan footer.
- **Perilaku saat scroll:** di atas bagian `brand` header transparan dengan teks putih. Setelah scroll 64 px, latar menjadi solid `#F5F8F3` dengan garis bawah 1 px `--garis` dan teks tinta (transisi 200 ms). Header bersembunyi saat scroll ke bawah (setelah 160 px) dan muncul lagi saat scroll ke atas (300 ms, `ease-keluar`).
- **Menu ponsel:** tombol membuka panel layar penuh berlatar `#06301F`. Isi: tautan halaman dalam Marcellus 32 px putih, dua tombol di bawah (WhatsApp kuning penuh lebar, email dengan garis tepi putih). Fokus terkunci di dalam panel, `Esc` menutup, konten di belakang diberi `inert`. Animasi pada bagian 8.

### 3.2 Bar kontak bawah (ponsel)

Pada lebar di bawah 1024 px, bar tetap setinggi 64 px di tepi bawah layar, latar `#031D12`, dengan dua tombol berdampingan: WhatsApp (kuning, lebar fleksibel) dan Email (garis tepi putih, ikon dan label). Menghormati `env(safe-area-inset-bottom)`. Disembunyikan di halaman Kontak dan saat footer terlihat. Konten diberi `padding-bottom: 80px` agar tidak tertutup. Di desktop tidak ada bar bawah (cukup tombol di header, hero, band penutup, footer).

### 3.3 Tombol dan tautan

| Varian | Isi | Tinggi | Padding horizontal | Sudut | Hover |
|---|---|---|---|---|---|
| Utama (permukaan menentukan warna, lihat 2.1) | Barlow 600 17 px, ikon WhatsApp 20 px di kiri | 52 px (48 px di bar bawah) | 28 px | 8 px | Warna latar bergeser (kuning ke `#FFC933`, hijau ke `#005233`, putih ke `#DCEFE4`), 200 ms |
| Sekunder (email) | Teks bergaris bawah 2 px, ikon amplop 20 px | 48 px target | 0 | tidak ada | Garis bawah mengisi dari kiri ke kanan, 200 ms |
| Tautan teks | Barlow 500, garis bawah 1 px, jarak 4 px | tidak ada | tidak ada | tidak ada | Tebal garis bawah 2 px |

Tautan tidak diberi panah. Tautan dibedakan dari teks lewat garis bawah, bukan hanya warna.

### 3.4 Bingkai foto ("plat")

Foto hanya muncul di dalam plat: foto lalu keterangan di bawahnya.

```text
+--------------------------------+
|                                |  foto, rasio tetap, sudut 2 px,
|              foto              |  lapisan grain halus di atasnya
|                                |
+--------------------------------+
| [Dump truck]  LGMG MT50, 4 unit|  strip keterangan solid (bukan di atas foto)
+--------------------------------+
```

- **Strip keterangan:** latar sesuai permukaan (`#FFFFFF` di latar terang, `#031D12` di latar gelap), tinggi minimum 44 px, padding 12 px. Isi: label kategori (pil 2 px berlatar `#F2B600`, teks tinta Barlow Semi Condensed 600, 9,08) lalu keterangan Barlow Semi Condensed 600 (`#475B50` di terang, `#A9C2B3` di gelap). Label kategori hanya bila datanya ada (kategori armada atau galeri); strip hilang bila tidak ada keterangan maupun kategori.
- **Preset bingkai (rasio dan lebar tampil maksimum):**

| Preset | Rasio | Lebar maksimum tampil | Dipakai untuk |
|---|---|---|---|
| `lebar` | 16:9 | 880 px | Foto armada utama, jembatan hero, foto utama layanan |
| `panorama` | 21:9 | 760 px | Foto sangat lebar (misalnya kapal tunda dengan tongkang) |
| `standar` | 4:3 | 560 px | Galeri, foto di samping teks, Tentang Kami |
| `persegi` | 1:1 | 480 px | Foto potret atau hampir persegi |
| `mungil` | 3:2 | 280 px | Miniatur di baris layanan |

- **Aturan resolusi rendah (wajib):**
  1. Lebar tampil bingkai tidak pernah melebihi lebar asli foto: `max-width: min(batas preset, lebar asli)`. Komponen menerima lebar dan tinggi asli (disimpan saat upload; lihat bagian 12). Tidak ada foto yang dijadikan latar `cover` selebar layar.
  2. Parallax dalam bingkai hanya menggeser foto 3 persen ke atas dan ke bawah dengan skala tetap 1,06; dimatikan di bawah 768 px dan bila lebar tampil lebih dari 90 persen lebar asli. Tidak ada zoom hover lebih dari 1,03.
  3. Lapisan grain halus: tile noise 128 px (PNG sekitar 3 KB, satu berkas) di atas foto dengan opacity 0,07 dan `mix-blend-mode: soft-light`. Ini menyamarkan kelembekan dan artefak JPEG tanpa mengubah foto.
  4. `object-fit: cover` dengan `object-position` yang bisa diatur per foto di template (bukan CMS) untuk menjaga subjek (truk, tulisan TIANA BS 01).
  5. Tidak ada filter penajam, tidak ada upscaling di server. Gambar dimuat `loading="lazy"` kecuali foto di atas lipatan; `decoding="async"`; atribut `width` dan `height` diisi untuk mencegah CLS.
  6. Teks alternatif wajib dari CMS. Bingkai tanpa teks alternatif tidak ditampilkan.
- **Pemetaan foto aset saat ini (usulan penempatan awal; admin dapat mengubah lewat CMS):**

| Foto | Ukuran asli | Preset | Penempatan awal |
|---|---|---|---|
| `foto5` | 1265x697 | `lebar` | Jembatan hero di Beranda dan plat Dump truck LGMG MT50 di Armada (foto paling kuat) |
| `foto7` | 969x526 | `lebar` | Plat Tongkang TIANA BS 01 di Armada; foto kedua jembatan hero |
| `foto6` | 1162x628 | `lebar` | Detail layanan sewa truk dan armada; Galeri. Tidak untuk hero (mirip foto brosur) |
| `foto4` | 989x880 | `standar` | Detail layanan sewa tongkang; Galeri |
| `foto8` | 931x370 | `panorama` | Layanan transportasi sungai; Galeri |
| `foto3` | 630x678 | `persegi` | Layanan ekspedisi dan pengangkutan; Galeri |
| `foto1` | 657x434 | `standar` (maksimum 560) | Galeri (ekskavator Zoomlion, tidak masuk daftar Armada) |
| `foto2` | 644x637 | `persegi` | Galeri (ekskavator Zoomlion) |

Foto ekskavator dan kapal tunda boleh di Galeri atau ilustrasi, tetapi tidak sebagai item di halaman Armada (spec bagian 13).

Pada layar retina (DPR 2) foto tampil sedikit lebih lembek karena sumbernya kecil; mitigasinya ukuran bingkai yang sedang, grain, dan keterangan di bawah foto. Ini keterbatasan data yang diterima, bukan sesuatu yang bisa disembunyikan sepenuhnya. Ketajaman membaik otomatis bila admin mengunggah foto yang lebih besar (batas server 10 MB, sisi terpanjang 2400 px).

### 3.5 Bagian tanpa isi

Aturan spec: bagian dengan field kosong tidak ditampilkan, tanpa teks pengganti. Template memeriksa isi sebelum merender bagian; pembatas, rel alur, dan jarak vertikal ikut hilang sehingga tidak ada celah kosong. Contoh: tanpa foto kantor, tidak ada kategori "Kantor" di Galeri; tanpa foto armada, plat armada tampil tanpa bingkai foto (lihat 5).

## 4. Hero tanpa foto layar penuh

Hero adalah bidang `brand` penuh: tinggi `min-height: clamp(560px, 86svh, 820px)`, padding atas 160 px (desktop) atau 112 px (ponsel).

```text
Desktop 1440 x ~820 (permukaan brand, #008352)
+--------------------------------------------------------------------------------+
| [Logo]                Beranda Tentang Layanan Armada Galeri Kontak  [ID|EN] [WA]|
|                                                   .  .  .   pita sungai        |
|  Your trusted partner in                      .-''''''''-.   (#006A41,150px)   |
|  mining, transportation                    .'            '.    garis putus-    |
|  & logistics                              :   titik putih   :   putus putih    |
|                                           :   di tengah     :                  |
|  Melayani Kalimantan, Jambi,               '.              .'                  |
|  Palembang, dan Pekanbaru.                   '-.._______..-'                   |
|                                                                                |
|  [ Hubungi via WhatsApp ]   Kirim email                                        |
|                       +----------------------------------------+               |
|        +-------+      |   foto5 (plat lebar, 16:9, <= 880 px)   |  tumpang      |
+--------| foto7 |------|                                        |--tindih 96 px--+
         +-------+      +----------------------------------------+   ke bawah
```

- **Judul (h1):** isi field tagline (`t-display`, putih, rata kiri, `max-width: 15ch`). Kolom teks memakai kolom 1-7 dari grid 12.
- **Keterangan area:** satu kalimat yang dibangun otomatis dari Area Layanan yang terbit ("Melayani Kalimantan, Jambi, Palembang, dan Pekanbaru." atau "Serving ..."), `t-lead`, putih. Bagian ini hilang bila tidak ada area terbit. Tidak ada klaim yang tidak berasal dari data.
- **Ajakan:** tombol utama WhatsApp (putih, teks tinta) dan tautan sekunder email (putih bergaris bawah). Bila nomor WhatsApp tidak valid, tombol disembunyikan (review focus 3); bila email kosong, tautan email disembunyikan.
- **Pita sungai:** SVG inline di belakang teks (`aria-hidden="true"`), `viewBox="0 0 1440 900"`, `preserveAspectRatio="xMaxYMid slice"`. Pita memakai `stroke #006A41`, lebar 150, ujung bulat. Di tengahnya garis titik putih (`stroke #FFFFFF`, lebar 3, `stroke-dasharray: 2 14`, ujung bulat). Jalur (`d`) yang sama untuk keduanya, sebagai titik awal yang boleh disetel pengembang saat implementasi:

  ```text
  M1560 40 C1330 70 1290 300 1060 330 S700 270 640 470 S860 720 560 800 S120 700 -140 880
  ```

  Di ponsel jalur yang sama dipakai (`slice` memotong sisi kiri); periksa pada 360x740 dan 390x844 agar pita tidak menutupi tombol. Teks yang melintasi pita tetap terbaca (putih di atas `#006A41` = 6,69).
- **Jembatan foto:** di bawah hero, satu atau dua plat foto (`lebar` untuk `foto5`, `standar` yang lebih kecil untuk `foto7`) menimpa batas hero ke bagian berikutnya sedalam 96 px (`margin-top: -96px` pada pembungkus foto, `z-index` di atas hero). Ini satu-satunya tempat foto "bersentuhan" dengan hero, dan hero tetap lengkap tanpa foto: bila tidak ada foto terbit, bagian ini tidak dirender dan hero berdiri sendiri.
- **Ponsel (di bawah 768 px):** satu plat `lebar` selebar kontainer menimpa batas hero sedalam 64 px; plat kedua dibuang. Judul `t-display` pada 40 px; dua tombol bertumpuk penuh lebar.

## 5. Halaman per halaman

Setiap halaman tersedia di `/` (Indonesia) dan `/en/` (English). Judul bagian di bawah adalah teks antarmuka tetap (i18n), bukan isi CMS; usulan kata dalam tanda kutip dapat diperbaiki.

### 5.1 Beranda

Urutan mengikuti spec 6. Setiap bagian hilang bila datanya kosong.

| # | Bagian | Permukaan | Isi dan tata letak |
|---|---|---|---|
| 1 | Hero | `brand` | Lihat bagian 4 |
| 2 | Layanan ("Layanan kami" / "Our services") | `kapur` | Dua kolom: judul `t-h2` dan satu kalimat pengantar di kolom 1-4 (lengket saat scroll, `position: sticky`), tiga baris layanan di kolom 5-12. Tiap baris: judul `t-h3`, ringkasan `t-base`, tautan teks "Selengkapnya" ("Read more"); di kanan foto `mungil` 3:2 bila ada. Baris dipisah garis `--garis` 1 px, hover menggeser latar ke `--sungai-50` (200 ms). Seluruh baris adalah satu tautan. |
| 3 | Industri ("Industri yang kami layani") | `kapur-2` | Satu baris horizontal berisi tiga kolom dipisah garis vertikal tipis: ikon (24 px, hijau `#006A41`), nama `t-h3`, deskripsi singkat `t-base`. Ponsel: bertumpuk dengan garis horizontal. Tanpa foto, tanpa kartu. |
| 4 | Armada ("Armada") | `gelap` | Dua plat armada (lihat 5.4) berselang-seling: foto kiri-info kanan, lalu sebaliknya. Tautan "Lihat seluruh armada" di bawah. |
| 5 | Area layanan ("Area layanan") | `kapur` | Diagram "alur": satu garis horizontal 2 px dengan titik per area (lihat bawah) |
| 6 | Klien ("Klien kami") | `kapur-2` | Grid statis 4x3 (desktop), 3 kolom (tablet), 2 kolom (ponsel). Tiap sel: logo bila ada (monokrom, tinggi maksimum 40 px), bila tidak ada nama PT dalam Barlow Semi Condensed 600 18 px di sel berbatas garis tipis. Tanpa carousel dan tanpa gerak. Sel yang disembunyikan di CMS tidak muncul. |
| 7 | Band penutup | `brand` | Judul `t-h2` putih ("Ceritakan kebutuhan angkutan Anda" / "Tell us what you need to move"), satu kalimat penjelasan bahwa kontak lewat WhatsApp atau email, tombol WhatsApp putih dan tautan email. Pita sungai kecil (sama dengan hero, tinggi 60 persen) sebagai latar. |
| 8 | Footer | `dalam` | Logo putih, tagline, kolom tautan halaman, kolom layanan (tiga judul), kolom kontak (WhatsApp, email, alamat dan telepon bila diisi), tautan media sosial bila diisi, saklar bahasa, hak cipta. |

**Diagram Area Layanan (alur):**

```text
Desktop
  o-------------o-------------o-------------o
  Kalimantan    Jambi         Palembang     Pekanbaru
  Kalimantan... Jambi         Sumatera ...  Riau
  (provinsi - tipe)

Ponsel (vertikal)
  o  Kalimantan
  |
  o  Jambi
  |
  o  Palembang
  |
  o  Pekanbaru
```

- Garis 2 px `#006A41`; titik berdiameter 14 px `#006A41` dengan cincin dalam `#F5F8F3`.
- Nama area `t-h3`; di bawahnya provinsi dan tipe (kota atau pelabuhan) dalam `t-spec` `#475B50`.
- Dibaca sebagai daftar `<ul>`; garis dan titik dekoratif (`aria-hidden`).
- Ini diagram skematis, bukan peta: tidak menggambarkan jarak atau rute nyata antar pulau. Teks pengantar bagian tidak boleh menyiratkan itu.
- Urutan mengikuti kolom urutan di CMS. Bila lebih dari lima area, daftar membungkus ke baris berikutnya (setiap item membawa potongan garis di sisi kirinya).

### 5.2 Tentang Kami

Pita judul `brand` (tinggi sekitar 320 px desktop, 240 px ponsel) berisi `t-h1` dan pita sungai kecil; bukan hero besar.

1. **Profil** (`kapur`): dua kolom; isi teks (Tiptap) di kolom 1-7 dengan lebar baris 64ch; foto `standar` di kolom 9-12 (bila ada foto). Tanpa foto: satu kolom 64ch dengan margin kiri sejajar kontainer.
2. **Fakta singkat** (`kapur`, bila tahun berdiri diisi): satu baris besar "Berdiri {tahun}" dalam `t-h1` (Marcellus, `#006A41`) dengan label kecil `t-spec`. Hanya tahun berdiri; tidak ada angka lain karena memang tidak ada datanya.
3. **Visi dan Misi** (`gelap`): dua blok sejajar (visi, misi) dengan judul `t-h3` kuning `#F2B600`; hilang bila kosong.
4. **Legalitas** (`kapur`): daftar definisi, kolom kiri nama dokumen, kolom kanan nomor (Barlow Semi Condensed); hilang bila kosong.
5. **Klien** (`kapur-2`): komponen yang sama dengan Beranda.
6. **Band penutup** (`brand`): sama dengan Beranda.

### 5.3 Layanan

**Daftar (`/layanan`):** pita judul `brand`; tiga blok layanan besar berselang-seling (foto `lebar` di satu sisi 7 kolom, teks di sisi lain 5 kolom), dipisahkan ruang kosong 96 px, bukan kartu. Teks: judul `t-h3`, ringkasan, tautan "Selengkapnya". Tanpa foto: teks satu kolom 64ch.

**Detail (`/layanan/{slug}`):**
1. Pita judul `brand` yang lebih pendek: breadcrumb kecil (Beranda / Layanan) di atas `t-h1` (teks putih).
2. Foto utama `lebar` di kontainer (menimpa pita 64 px), bila ada.
3. Dua kolom: deskripsi Tiptap (kolom 1-7, 64ch) dan di kolom 9-12 panel kontak lengket (`position: sticky; top: 112px`): "Tanya tentang layanan ini", tombol WhatsApp dengan pesan awal yang menyebut judul layanan, tautan email. Di ponsel, panel jatuh di bawah deskripsi dan bar bawah mengambil alih.
4. "Layanan lainnya": dua baris layanan lain (komponen baris dari Beranda).
5. Footer.

### 5.4 Armada

Pita judul `brand`. Isi di `kapur`, dikelompokkan per kategori hanya bila ada lebih dari satu kategori (judul `t-h2` per kategori; bila hanya satu kategori, tanpa judul tambahan).

**Plat armada (komponen):**

```text
Desktop (selang-seling kiri/kanan)
+----------------------------------+   Dump truck               <- label kategori (pil kuning)
|        foto5 (plat lebar)        |   LGMG MT50                <- t-h3
|                                  |
+----------------------------------+    4  unit                 <- t-numeral dan label t-spec
| [Dump truck] SBI, empat unit     |   -----------------------
+----------------------------------+   Spesifikasi: baris-baris dari field spesifikasi
                                       [ Tanya ketersediaan via WhatsApp ]
```

- Kolom: foto 7, info 5 (selang-seling).
- Angka jumlah unit memakai `t-numeral` dalam `#006A41` (di latar terang) atau `#F2B600` (di latar gelap), dengan satu kata "unit" (`t-lead`). Bila armada lebih dari enam item (kelak ditambah admin), angka turun menjadi `t-h2` agar daftar tetap rapi.
- **Spesifikasi:** field spesifikasi berupa teks bebas (ID/EN). Template memecah per baris menjadi daftar; baris dengan pola "Label: nilai" menampilkan label dengan `--tinta-redam` dan nilai dengan Barlow Semi Condensed 600, dengan garis tipis antar baris. Teks pengisi di CMS perlu petunjuk format ini (lihat bagian 12). Tidak ada angka spesifikasi yang dikarang oleh template.
- **Ajakan per plat:** tombol WhatsApp dengan pesan awal menyebut nama armada. Pesan awal contoh: "Halo, saya ingin menanyakan ketersediaan {nama armada}." / "Hello, I'd like to ask about the availability of the {fleet name}."
- Tanpa foto: plat dirender tanpa bingkai; info berpindah ke satu kolom (lebar 8 kolom) dengan angka tetap tampil.
- Armada di Beranda memakai plat yang sama di permukaan `gelap`.

### 5.5 Galeri

- Pita judul `brand`.
- **Filter kategori:** deretan pil (tinggi 44 px) "Semua", "Armada", "Kantor" hanya bila lebih dari satu kategori punya item terbit. Filter berjalan di sisi klien tanpa memuat ulang, tetapi hasil juga tersedia lewat parameter `?kategori=` supaya tautan bisa dibagikan. Bagian "Kantor" tidak muncul sampai ada foto kantor.
- **Grid seragam:** 3 kolom (desktop, tiap sel sekitar 380 px), 2 kolom (tablet dan ponsel). Semua sel dipotong ke 4:3 dengan `object-fit: cover`, sehingga foto beresolusi dan rasio berbeda tampak rapi dan tidak ada yang diperbesar melebihi lebar aslinya (sel 380 px lebih kecil dari semua sumber). Di bawah foto: keterangan (`t-spec`).
- **Lightbox:** elemen `<dialog>` modal; foto ditampilkan dengan `max-width: min(100%, lebar asli)`, keterangan di bawah, tombol Tutup, panah sebelumnya dan berikutnya (juga lewat tombol keyboard kiri dan kanan), `Esc` menutup, fokus kembali ke sel pemicu. Animasi di bagian 8.
- Keterangan di Galeri memakai strip plat yang sama (bagian 3.4), dengan label kategori bila ada.

### 5.6 Kontak

Tanpa formulir (spec).

1. Pita judul `brand` dengan `t-h1`.
2. Dua plat kontak berdampingan (desktop) atau bertumpuk (ponsel) di `kapur`:
   - **WhatsApp:** nomor dalam format tampil `+62 878-7261-1698` (dibentuk dari data), tombol utama "Mulai chat WhatsApp" ("Start a WhatsApp chat") dengan pesan awal sesuai bahasa halaman.
   - **Email:** alamat dalam Barlow Semi Condensed 600 besar (`t-h3`), tombol "Kirim email" (`mailto:`).
3. **Alamat dan telepon** (`kapur-2`): hanya bila diisi di Pengaturan Perusahaan. Tanpa peta.
4. **Area layanan** sebagai daftar teks singkat (komponen diagram dari Beranda, tanpa animasi).
5. Bar bawah ponsel dimatikan di halaman ini (tombol sudah besar di halaman).

Pesan awal WhatsApp (teks antarmuka, versi Indonesia dan English, tanpa klaim): "Halo, saya ingin bertanya tentang layanan PT Srikandi Batanghari Indonesia." / "Hello, I'd like to ask about the services of PT Srikandi Batanghari Indonesia." Tautan dibentuk sebagai `wa.me/6287872611698?text=...` dengan teks di-URL-encode; format nomor mengikuti Review Focus 3.

### 5.7 Halaman 404

Permukaan `brand`, pita sungai statis (tanpa animasi), `t-h1` "Halaman tidak ditemukan", satu kalimat, tautan ke Beranda. Item Draft yang diakses langsung memakai halaman yang sama (Review Focus 1).

## 6. Perilaku di ponsel

- Desain dimulai dari 360 px, satu kolom, grid 4 kolom logis dengan gap 16 px.
- Hero: judul 40 px, tombol bertumpuk penuh lebar (tinggi 52 px), satu plat foto menimpa; pita sungai dipotong dari kiri.
- Header: logo, saklar ID/EN, tombol menu (target 48 px). Menu penuh layar; bar kontak bawah menggantikan tombol header.
- Baris layanan: foto `mungil` pindah ke atas judul; Industri bertumpuk; Klien dua kolom; Armada: foto di atas, info di bawah (angka `t-numeral` skala ponsel 88 px); Galeri dua kolom; Area layanan vertikal.
- Gerak yang dimatikan di bawah 768 px: parallax foto; rel alur mati di bawah 1024 px. Gerak yang tetap: penggambaran pita di hero (sekali), pembukaan foto (lebih ringan, 600 ms), tirai halaman, menu.
- Tidak ada interaksi hover sebagai satu-satunya jalan; target sentuh 48 px; tidak ada teks di bawah 14 px.

## 7. Aksesibilitas

- Kontras terhitung di bagian 2.1; semua teks utama lulus AA, mayoritas AAA.
- Cincin fokus ganda terlihat di semua permukaan; tidak ada `outline: none` tanpa pengganti.
- Tautan lompat "Lewati ke konten" di awal halaman (putih di atas `#06301F`, tampil saat fokus).
- Landmark: `header`, `nav` (label "Utama"), `main`, `footer`; satu `h1` per halaman; urutan heading tanpa lompatan.
- Teks alternatif wajib untuk foto; pita sungai, titik diagram, dan grain `aria-hidden`.
- Informasi tidak hanya lewat warna: halaman aktif punya garis bawah, bahasa aktif punya latar penuh dan `aria-current`.
- `prefers-reduced-motion` dihormati penuh (bagian 8). Tidak ada gerak berulang otomatis (tanpa marquee, tanpa carousel otomatis, tanpa video latar).
- Zoom teks 200 persen tanpa potongan; tidak ada tinggi tetap pada kontainer teks.

## 8. Bahasa animasi (GSAP + ScrollTrigger)

Prinsip: gerak hanya dipakai untuk (a) menunjukkan konsep "alur", (b) membuka foto, (c) menandai perpindahan halaman. Heading dan paragraf tidak ikut bergerak ketika scroll. Tidak ada animasi "muncul dari bawah" di setiap bagian.

### 8.1 Ketentuan pemuatan dan perawatan

- GSAP inti (`gsap`), `ScrollTrigger`, dan `SplitText` (semuanya bagian paket `gsap` yang kini bebas biaya, lisensi "no charge" standar GSAP) dimuat dengan impor dinamis setelah paint pertama. Target tambahan JS untuk gerak: di bawah 60 KB gzip.
- Semua gerak dibungkus `gsap.matchMedia()` dengan dua cabang: `(prefers-reduced-motion: no-preference)` menjalankan animasi, `(prefers-reduced-motion: reduce)` langsung menampilkan keadaan akhir tanpa animasi.
- Elemen yang akan dianimasikan sudah terlihat penuh di HTML; keadaan awal (disembunyikan) diterapkan oleh JS lewat kelas `js` di `<html>` dan hanya di cabang tanpa reduced motion. Bila GSAP gagal dimuat dalam 2,5 detik, CSS animasi cadangan menampilkan semuanya, sehingga konten tidak pernah tersembunyi permanen.
- Tunggu `document.fonts.ready` (maksimum 800 ms) sebelum memecah baris judul agar pemotongan baris akurat.
- Dengan Astro View Transitions (`<ClientRouter />`; periksa nama komponen persis pada versi terkunci): inisialisasi di `astro:page-load`, bersihkan di `astro:before-swap` (`ctx.revert()`, `ScrollTrigger.killAll()`), `ScrollTrigger.refresh()` setelah gambar dimuat.
- Lenis (smooth scroll) tidak dipakai di versi awal: gerak halaman sudah ringan, dan scroll bawaan lebih aman untuk ponsel Android kelas menengah dan aksesibilitas. Dapat ditambahkan kemudian bila pemilik meminta.

### 8.2 Inventaris animasi

| # | Nama | Pemicu | Elemen dan properti | Durasi | Easing | Tunda / stagger | Reduced motion | Ponsel (<768) |
|---|---|---|---|---|---|---|---|---|
| A1a | Pita sungai di hero | Muat halaman pertama | Pita: `stroke-dashoffset` 1 ke 0 (`pathLength="1"`); garis titik terbuka lewat `mask` dengan jalur yang sama | 1800 ms | `power2.inOut` | mulai 0 ms | Pita tergambar penuh, tanpa animasi | Sama |
| A1b | Judul hero | Muat halaman pertama | Baris judul (SplitText `lines` dengan `mask`): `yPercent` 100 ke 0 | 900 ms | `power3.out` | mulai 200 ms, stagger 120 ms | Langsung terlihat | Sama |
| A1c | Keterangan dan tombol hero | Setelah A1b | `opacity` 0 ke 1 dan `y` 12 ke 0 (hanya di sini dipakai fade-slide kecil) | 400 ms | `power3.out` | mulai 900 ms, stagger 80 ms | Langsung terlihat | Sama |
| A1d | Jembatan foto hero | Setelah A1c | Pembukaan foto (A3), stagger 150 ms | 900 ms | `power3.out` | mulai 1100 ms | Langsung terlihat | Satu foto, 600 ms |
| A2 | Rel alur | Scroll pada tiap bagian bertanda `data-alur` (>= 1024 px) | Garis 2 px di tepi kiri kontainer: `scaleY` 0 ke 1 dengan `transform-origin: top`; titik 14 px muncul di judul bagian | scrub (berkaitan dengan scroll), `scrub: 0.5` | `none` | `start: "top 70%"`, `end: "bottom 40%"` | Garis penuh dan titik terlihat | Dimatikan |
| A3 | Pembukaan foto | Plat foto memasuki layar (`start: "top 85%"`, sekali) | Pembungkus foto: `clip-path` `inset(0 100% 0 0)` ke `inset(0 0 0 0)`; foto di dalam: `scale` 1,06 ke 1; strip keterangan: `opacity` 0 ke 1 | Klip 900 ms, skala 1200 ms, keterangan 400 ms | Klip `power3.out`, skala `power2.out`, keterangan `power3.out` | Keterangan tunda 500 ms; beberapa foto dalam satu pemicu stagger 120 ms | Langsung terlihat | Klip 600 ms, tanpa skala |
| A4 | Parallax foto | Foto di dalam plat saat melintasi viewport | `yPercent` -3 ke +3 pada foto, skala tetap 1,06 | scrub, `scrub: 0.5` | `none` | `start: "top bottom"`, `end: "bottom top"` | Dimatikan | Dimatikan |
| A5 | Garis spesifikasi armada | Baris spesifikasi memasuki layar (`start: "top 90%"`, sekali) | Garis tipis antar baris: `scaleX` 0 ke 1, `transform-origin: left` | 600 ms | `power2.out` | stagger 80 ms | Langsung terlihat | Sama |
| A6 | Diagram area layanan | Diagram memasuki layar (`start: "top 80%"`, sekali) | Potongan garis `scaleX` 0 ke 1 (di ponsel `scaleY`), lalu titik `scale` 0 ke 1, lalu teks area `opacity` 0 ke 1 | Garis 350 ms per ruas, titik 400 ms, teks 300 ms | Garis `power2.inOut`, titik `back.out(2)`, teks `power3.out` | Berurutan per area, stagger 350 ms | Semua terlihat | Sama |
| A7 | Tirai pindah halaman | Navigasi antar halaman (tautan internal dan saklar bahasa) | Elemen tetap `#tirai` (latar `#008352`, `position: fixed`, `inset: 0`, `z-index` tertinggi): masuk `clip-path` `inset(0 100% 0 0)` ke `inset(0)`; setelah halaman baru siap, keluar `inset(0)` ke `inset(0 0 0 100%)` | Masuk 380 ms, keluar 480 ms | `power2.inOut` | Keluar mulai setelah `astro:page-load` | Tanpa tirai, perpindahan langsung | Sama |
| A8 | Header | Scroll | Latar solid dan teks tinta setelah 64 px; sembunyi `yPercent` 0 ke -100 setelah 160 px saat scroll ke bawah, muncul saat ke atas | Latar 200 ms; sembunyi/muncul 300 ms | `power3.out` | tidak ada | Perubahan latar langsung, tanpa gerak sembunyi | Sama |
| A9 | Menu ponsel | Tombol menu | Panel: `clip-path` `inset(0 0 100% 0)` ke `inset(0)`; tautan: `opacity` 0 ke 1, `y` 16 ke 0 | Panel 450 ms; tautan 380 ms | Panel `power2.inOut`; tautan `power3.out` | Tautan mulai 250 ms, stagger 50 ms | Panel langsung muncul | Hanya di ponsel |
| A10 | Lightbox Galeri | Klik foto | Dialog: `opacity` 0 ke 1 dan `scale` 0,96 ke 1; penutup: kebalikan | 240 ms masuk, 160 ms keluar | `power3.out` | tidak ada | Langsung | Sama |
| A11 | Interaksi mikro | Hover/fokus | Garis bawah tautan `scaleX`; latar baris layanan; warna tombol | 200 ms | `ease-keluar` (CSS) | tidak ada | Perubahan warna tetap (tanpa gerak) | Hanya fokus |

Detail A7: tirai memakai penimpaan `event.loader` pada `astro:before-preparation` (tunggu tirai masuk lalu muat halaman). Tirai tidak dipakai pada navigasi mundur-maju peramban, pada tautan jangkar `#`, atau bila perpindahan lebih lambat dari 1500 ms (tirai tetap, lalu hilang setelah halaman siap). Total waktu tambahan yang dirasakan sekitar 0,9 detik.

Detail A1a: SVG pita memakai dua `<path>` berjalur sama. Pita lebar (tidak putus-putus) digambar lewat `stroke-dasharray: 1; stroke-dashoffset: 1` pada `pathLength="1"`. Garis titik sudah putus-putus sehingga tidak bisa memakai teknik yang sama; penampakannya diatur oleh `<mask>` berisi jalur tebal yang digambar dengan teknik dash.

### 8.3 Reduced motion (rangkuman)

Pada `prefers-reduced-motion: reduce`: tidak ada animasi GSAP yang berjalan, semua keadaan akhir langsung terlihat, `scroll-behavior: auto`, tidak ada tirai, transisi tampilan bawaan peramban dimatikan (`::view-transition-group(*) { animation: none; }`). Perubahan warna saat hover tetap boleh tanpa durasi gerak spasial. Tidak ada gerak yang diperlukan untuk memahami konten.

## 9. Terang dan gelap

- Tidak ada tombol tema dan situs tidak mengikuti `prefers-color-scheme`; `color-scheme: light` pada `<html>`.
- "Gelap" dipakai per bagian sebagai ritme, bukan tema: Armada di Beranda, panel menu, footer. Ritme Beranda: hijau brand (hero), terang, terang selang-seling, gelap (armada), terang, terang selang-seling, hijau brand (penutup), dalam (footer).
- Setiap permukaan sudah diverifikasi kontrasnya pada 2.1. Foto kuning dan oranye tampil paling kuat di atas `#06301F` dan di atas `#F5F8F3`, itulah alasan Armada dipasang di permukaan gelap.

## 10. Struktur komponen (acuan implementasi, bukan wajib)

Nama berkas boleh disesuaikan dengan struktur `apps/web/src/` di rencana:

- `styles/tokens.css`: semua token di bagian 2 sebagai custom property.
- `components/`: `Header`, `LangSwitch`, `ContactBar`, `Button`, `PhotoFrame` (menerima `preset`, `src`, `alt`, `lebarAsli`, `tinggiAsli`, `kategori`, `keterangan`), `ServiceRow`, `FleetPlate`, `AreaFlow`, `ClientGrid`, `RiverRibbon` (SVG inline), `ClosingBand`, `Footer`.
- `scripts/motion/`: `init.ts` (matchMedia, siklus hidup View Transitions), `hero.ts`, `frames.ts` (A3, A4), `area-flow.ts`, `rail.ts`, `curtain.ts`, `header.ts`, `menu.ts`, `lightbox.ts`.

## 11. Anggaran performa

- Font: sekitar 104 KB woff2 (hanya 2 yang dipreload, sekitar 37 KB).
- JS gerak: di bawah 60 KB gzip, dimuat setelah paint pertama.
- Pita sungai hero: SVG inline di bawah 2 KB; grain: satu PNG sekitar 3 KB.
- LCP (judul hero) kurang dari 2,5 detik pada simulasi 4G ponsel kelas menengah; CLS di bawah 0,05; foto di bawah lipatan lazy.
- Tidak ada video, tidak ada layanan transformasi gambar berbayar.

## 12. Keputusan dan masukan yang diminta dari pemilik

1. **Arah visual:** hero hijau brand penuh dengan pita sungai dan judul besar, tanpa foto di dalam hero; foto hanya dalam bingkai sedang. Setuju atau ada arah lain?
2. **Kuning sebagai aksen:** warna diambil dari livery dump truck MT50 dan garis tongkang, dipakai hemat pada latar gelap dan label unit. Setuju, atau pemilik lebih suka satu warna saja (hijau)?
3. **Tagline:** data pemilik ditulis kapital semua (YOUR TRUSTED PARTNER IN MINING, TRANSPORTATION & LOGISTICS). Untuk keterbacaan pada ukuran besar, usulan ditulis dengan huruf besar-kecil: "Your trusted partner in mining, transportation & logistics". Tagline versi Indonesia belum ada; usulan draf: "Mitra tepercaya Anda dalam pertambangan, transportasi, dan logistik" (untuk ditinjau pemilik).
4. **Foto:** pemilik memberi foto beresolusi rendah; tampilan akan lebih tajam bila ada foto asli yang lebih besar (kamera ponsel) untuk Armada dan Galeri. Foto `foto6` bergaya brosur pabrikan; usulan tidak dijadikan foto sorotan.
5. **Klien:** pemilik perlu memastikan setiap klien mengizinkan nama atau logonya tampil (spec bagian 13). Ejaan "PT MAF Muhammad Alif Al Paqih" dan "Difan Agro Perkasa" juga perlu dicek.
6. **Tanpa mode gelap pengguna:** situs tidak mengikuti pengaturan gelap perangkat. Alasannya satu identitas visual dan biaya perancangan; dapat ditambah belakangan.
7. **Saklar bahasa:** selalu terlihat di header, tanpa pengalihan otomatis menurut bahasa peramban.
8. **Smooth scroll (Lenis):** tidak dipakai di versi awal.

**Konsekuensi untuk tugas lain (perlu diketahui pengembang):**
- Tabel media sebaiknya menyimpan lebar dan tinggi asli gambar saat upload (browser admin sudah mengetahuinya setelah diperkecil); tanpa itu komponen `PhotoFrame` tidak bisa menjaga aturan "tidak melebihi lebar asli".
- Field spesifikasi Armada berupa teks bebas; admin perlu petunjuk singkat: satu baris per spesifikasi, bentuk "Label: nilai" bila ingin tampil sebagai tabel.
- Logo perlu diekspor sebagai SVG satu warna (`fill: currentColor`) agar bisa putih di latar hijau.
- Gambar OG default sebaiknya kartu 1200x630 berlatar hijau brand dengan logo putih, bukan foto yang diperbesar.


## 13. Keputusan pemilik (2026-12-13)

Pemilik menyetujui arah ini dengan keputusan berikut. Bila ada konflik dengan bagian lain dokumen ini, bagian 13 yang berlaku.

1. Arah visual (hero hijau brand penuh, pita sungai, judul besar, tanpa foto di dalam hero; foto hanya di bingkai sedang): **disetujui**.
2. Aksen kuning (hemat, hanya di latar gelap dan label unit): **disetujui**.
3. Tagline: ditulis huruf besar-kecil, "Your trusted partner in mining, transportation & logistics". Tagline Indonesia: "Mitra tepercaya Anda dalam pertambangan, transportasi, dan logistik". **Disetujui.** Catatan: data Pengaturan Perusahaan di seed memakai tagline kapital semua dari pemilik; tampilan hero memakai versi huruf besar-kecil di atas lewat teks tampilan, dan seed Pengaturan diperbarui agar konsisten.
4. Foto: `foto6` tidak dijadikan foto sorotan. **Disetujui.**
5. Klien: semua klien mengizinkan nama atau logonya tampil; ejaan "PT MAF Muhammad Alif Al Paqih" dan "Difan Agro Perkasa" sudah benar.
6. Tanpa mode gelap perangkat: **disetujui**.
7. Saklar bahasa selalu terlihat di header, tanpa pengalihan otomatis: **disetujui**.
8. **Smooth scroll (Lenis): DIPAKAI** (mengubah bagian 8 dan 12 butir 8). Syarat implementasi: tidak berjalan bila `prefers-reduced-motion: reduce`; di layar sentuh tetap memakai scroll bawaan (jangan aktifkan `syncTouch`); terintegrasi dengan ScrollTrigger (`lenis.on('scroll', ScrollTrigger.update)` dan ticker GSAP), tautan jangkar dan fokus keyboard tetap bekerja, dan anggaran performa bagian 11 tetap dipenuhi (ukuran Lenis dihitung).
9. **Tirai pindah halaman: total waktu tambahan sekitar 0,5 detik** (bukan 0,9 detik). Masuk sekitar 220 ms, keluar sekitar 280 ms; semua aturan pengecualian A7 tetap.
10. Teks "Tentang Kami" dan deskripsi layanan: pemilik akan menulis teks aslinya; seed tetap satu kalimat per item.

## 14. Catatan implementasi Task 16 (2026-12-13)

Penyesuaian kecil saat membangun template. Tidak ada perubahan warna, font, atau aturan foto; semuanya masih dalam ruang "angka boleh disetel" di awal dokumen. Bila pemilik tidak setuju, masing-masing mudah dikembalikan.

1. **Lebar kolom judul hero:** kolom 1-7 membuat tagline English 92 px menjadi lima baris. Kolom teks hero dilebarkan menjadi sekitar kolom 1-9 (`max-width: 58rem`) agar tetap paling banyak empat baris (bagian 2.2 dan 4). Kalimat area tetap 40ch.
2. **Jembatan foto hero:** sumbernya foto dari dua item Armada pertama yang punya foto (tidak ada field CMS khusus hero). Foto pertama memakai preset `lebar`, foto kedua `standar` (preset ditentukan per penempatan, bukan per foto; ini menyelesaikan konflik `foto7` antara tabel 3.4 dan bagian 4). Di seed, foto tongkang adalah `foto4`.
3. **Teks alternatif foto Armada:** jenis konten Armada tidak punya field alt; template memakai "{kategori}: {nama}" (data, bukan karangan). Strip keterangan plat Armada hanya berisi label kategori (nama sudah ada di sebelahnya).
4. **A3 dengan parallax:** bila A4 berjalan pada foto itu, skala tetap 1,06 (tanpa tween ke 1) agar parallax punya ruang; tanpa A4, skala turun 1,06 ke 1.
5. **A7, A8, A9, A10** dijalankan dengan CSS transition atau Web Animations API (durasi dan easing sama dengan tabel 8.2), bukan GSAP, agar bekerja sebelum GSAP termuat. Halaman tujuan diambil bersamaan dengan tirai masuk (bukan sesudahnya); waktu tambahan tetap sekitar 0,5 detik (220 ms masuk, 280 ms keluar). Tirai hanya menutup halaman baru bila tirai benar-benar menutup untuk navigasi itu (tautan maju); navigasi mundur-maju peramban, tautan jangkar, dan reduced motion tidak memunculkan tirai sama sekali (diperbaiki di putaran perbaikan 1; versi pertama masih memutar tirai keluar saat tombol Back).
6. **Di bawah 1024 px** semua tata letak memakai versi ponsel (satu kolom; Klien dua kolom). Tidak ada tata letak tablet tersendiri.
7. **Ikon tombol WhatsApp:** ikon gelembung percakapan generik, bukan logo WhatsApp.
8. **Pesan awal WhatsApp umum** mengikuti rencana Task 17 ("Halo PT Srikandi Batanghari Indonesia, saya ingin bertanya tentang layanan Anda." / "Hello PT Srikandi Batanghari Indonesia, I would like to ask about your services."), sedikit berbeda dari kalimat di 5.6. Pesan per armada mengikuti 5.4.
9. **Logo di header dan footer:** salinan `logo.svg` dengan presisi koordinat dibulatkan (25 KB, bukan 65 KB) dipakai sebagai CSS `mask` sehingga warnanya mengikuti `currentColor`.
10. **Font cadangan:** metrik dihitung terhadap Georgia (untuk Marcellus) dan Arial (untuk Barlow dan Barlow Semi Condensed) dengan data `@capsizecss/metrics`.
11. **Ikon Industri:** field "Ikon (nama)" di admin menerima nama `tambang`/`mining`, `kebun`/`plantation`, `dagang`/`trade`/`distribusi`, `truk`/`truck`, `tongkang`/`barge`. Nama lain atau kosong: tanpa ikon.
12. **A1 diubah demi anggaran LCP (bagian 11), perlu konfirmasi pemilik:** judul hero adalah elemen LCP. Bila judul disembunyikan sampai GSAP termuat, LCP terukur 3,1 sampai 4,0 detik pada simulasi 4G lambat dengan CPU 4x. Karena itu judul, kalimat area, tombol, dan jembatan foto kini tampil sejak paint pertama dan tidak dianimasikan (A1b, A1c, A1d tidak dipakai di muat pertama). A1 kini hanya pita sungai yang menggambar dirinya (A1a); hanya pita yang punya keadaan awal tersembunyi, dengan cadangan CSS 1 detik. LCP terukur sekitar 0,68 detik pada kondisi yang sama. SplitText tidak lagi dimuat (JS gerak turun ke sekitar 55 KB gzip).

## 15. Catatan implementasi Task 17 (2026-12-13)

Halaman dalam (Tentang Kami, Layanan dan detailnya, Armada, Galeri, Kontak) dibangun mengikuti bagian 5. Tidak ada perubahan warna, font, atau aturan foto. Penyesuaian:

1. **Halaman tanpa isi:** halaman dalam yang datanya kosong menjawab 404 bertema dan tautannya disembunyikan dari header, menu ponsel, dan footer (aturan di `apps/web/src/lib/nav.ts`): Tentang bila tidak ada profil, visi, misi, tahun berdiri, atau dokumen legal; Layanan, Armada, Galeri bila tidak ada item terlihat; Kontak bila tidak ada WhatsApp/email yang valid, telepon, atau alamat. Beranda selalu ada. Halaman 404/500 (tanpa D1) menampilkan semua tautan.
2. **Plat Armada di halaman Armada** (permukaan `kapur`): angka `#006A41`, satuan tinta, tombol WhatsApp hijau (bukan kuning; kuning di latar terang gagal kontras, bagian 2.1). Plat yang sama tetap kuning di Beranda (permukaan `gelap`).
3. **Galeri:** label kategori di strip keterangan hanya tampil bila ada lebih dari satu kategori (bila semua "Armada", label itu tidak memberi informasi). Nilai `?kategori=` memakai kunci data (`fleet`, `office`) yang sama di kedua bahasa. Sel galeri tidak memakai pembukaan foto A3 (galeri tenang; gerak hanya saat pengguna membuka lightbox, A10). Tombol lightbox (sebelumnya, berikutnya, tutup) berada di bawah foto, tombol tutup kuning di atas latar `#031D12`.
4. **Tentang Kami:** baris tahun berdiri ("Berdiri {tahun}") tanpa label kecil tambahan. Tipe konten Tentang tidak punya field teks alternatif foto; teks alternatif memakai nama perusahaan.
5. **Detail layanan:** pesan awal WhatsApp menyebut judul layanan: "Halo PT Srikandi Batanghari Indonesia, saya ingin bertanya tentang layanan {judul}." / "Hello PT Srikandi Batanghari Indonesia, I would like to ask about your {title} service." Tombol di panel tanya berwarna hijau (permukaan `kapur`).
6. **Kontak:** tanpa band penutup (akan mengulang dua tombol yang sudah besar di halaman) dan tanpa bar kontak ponsel (bagian 5.6). Telepon ditampilkan sebagai teks (kontak hanya WhatsApp dan email).
7. **Jangkar pratinjau admin:** bagian Beranda kini ber-`id` `layanan`, `industri`, `armada`, `area-layanan`, `klien` (cocok dengan `kindMeta` admin). Saat pratinjau admin terverifikasi, semua tautan internal membawa `?preview=1` (`withPreview`), sehingga admin dapat berpindah halaman tanpa keluar dari pratinjau.

## 16. Arah sinematik (keputusan pemilik, 2026-12-25)

Pemilik menilai tampilan terlalu datar dan memilih arah "sinematik" (acuan rasa: bts.id). Warna dan font tetap. Bagian ini menggantikan aturan yang bertentangan di bagian 3, 4, 5.1, 7, dan 8.

1. **Hero:** setinggi layar, foto armada penuh dengan gradasi hijau dan gerak kamera pelan, pergantian dua foto, dan permukaan sungai bergerak di tepi bawah. Foto sumber paling lebar 1265 px; gradasi dan grain menutupi kelembutannya. Foto yang lebih besar akan membuatnya jauh lebih tajam.
2. **Angka:** unit per jenis armada, jumlah area, dan jumlah klien, dihitung dari data terbit. Tidak ada angka lain.
3. **Layanan:** satu panel layar penuh per layanan. Mulai 1024 px (tinggi minimal 660 px) bagian ini dikunci dan panel bergeser ke samping mengikuti scroll. Di ponsel, tanpa JS, atau dengan gerak dikurangi, panel ditumpuk biasa.
4. **Armada (Beranda):** foto sampai tepi layar, selang-seling, angka unit besar.
5. **Industri:** permukaan hijau, ikon di dalam cincin putus-putus yang berputar pelan. Bila field ikon kosong, ikon diambil dari kata pada nama industri.
6. **Halaman dalam:** pita judul memakai foto halaman itu bila ada, ditutup permukaan sungai. Semua pita judul (kecuali detail layanan) tingginya sama, mengikuti pita Kontak (28rem di desktop, 21,25rem di bawah 1024 px), dengan judul di posisi yang sama.
7. **Dihapus:** garis rel di sisi kiri (A2 lama) dan pita di band penutup.
8. **Header:** selalu tampil (tidak lagi bersembunyi saat scroll ke bawah). Setelah 64 px latarnya terang tembus pandang dengan blur, teksnya tinta.
9. **Tetap berlaku:** CSP ketat, `prefers-reduced-motion` mematikan semua gerak, judul hero tidak pernah disembunyikan, isi terlihat tanpa JS.
