<div align="center">

<img src="public/brand/liman-mark-512.png" alt="Logo LIMAN PINTAR" width="96" />

# LIMAN PINTAR

**Pelayanan warga dan administrasi lingkungan RT dalam satu aplikasi**

Aplikasi web progresif (PWA) yang dipakai sungguhan oleh pengurus dan warga
**RT 006 / RW 003, Desa Munjul, Kabupaten Pandeglang, Banten**

![Next.js](https://img.shields.io/badge/Next.js-15-000000?style=flat-square&logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React-19-20232A?style=flat-square&logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-Auth_%7C_Storage-3ECF8E?style=flat-square&logo=supabase&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-RLS_%7C_RPC-4169E1?style=flat-square&logo=postgresql&logoColor=white)
![PWA](https://img.shields.io/badge/PWA-offline_ready-0B74C4?style=flat-square&logo=pwa&logoColor=white)

<br />

<img src="docs/screenshots/hero.webp" alt="Dashboard pengurus di desktop dan beranda warga di ponsel" width="100%" />

<sub>Semua tangkapan layar memakai data contoh. Tidak ada data warga asli di repositori ini.</sub>

</div>

---

## Daftar isi

- [Masalah yang diselesaikan](#masalah-yang-diselesaikan)
- [Tampilan aplikasi](#tampilan-aplikasi)
- [Fitur per peran](#fitur-per-peran)
- [Keamanan dan perlindungan data warga](#keamanan-dan-perlindungan-data-warga)
- [Arsitektur](#arsitektur)
- [Kualitas dan pengujian](#kualitas-dan-pengujian)
- [Teknologi](#teknologi)
- [Menjalankan secara lokal](#menjalankan-secara-lokal)
- [Pengembang](#pengembang)

---

## Masalah yang diselesaikan

Di banyak RT, administrasi masih berjalan dengan buku tulis, spreadsheet terpisah, dan pesan WhatsApp:

| Sebelum | Dengan LIMAN PINTAR |
|---|---|
| Warga datang ke rumah Ketua RT untuk meminta surat pengantar, tanpa tahu statusnya | Warga mengajukan surat dari ponsel dan melihat statusnya; surat yang disahkan memiliki QR Code |
| Iuran dicatat manual dan bukti transfer tercecer di chat | Tagihan bulanan dengan kode unik transfer, unggah bukti bayar, verifikasi oleh bendahara, kuitansi digital |
| Laporan kas sulit diperiksa warga | Buku kas umum yang terbuka, ekspor `.csv` untuk arsip |
| Keaslian surat tidak bisa dicek pihak luar | Halaman verifikasi publik: pindai QR, tampil status sah dengan NIK disamarkan |
| Data KK dan NIK tersimpan di banyak tempat | Satu basis data dengan hak akses per peran yang ditegakkan di database |

---

## Tampilan aplikasi

Desain mengikuti sistem desain sendiri: tiga warna aksen dari logo (biru, hijau, jingga), huruf Plus Jakarta Sans, target sentuh minimal 44 px, dan kontras teks sesuai WCAG AA. Banyak pengguna adalah warga lanjut usia, jadi keterbacaan menjadi prioritas.

### Desktop (pengurus)

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/dashboard-desktop.webp" alt="Dashboard pengurus" /><br /><b>Dashboard pengurus</b>: ringkasan KK, saldo kas, antrean surat, agenda</td>
    <td width="50%"><img src="docs/screenshots/login-desktop.webp" alt="Halaman masuk" /><br /><b>Masuk</b>: dengan NIK atau email, dilindungi penguncian 5 kali gagal</td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/kas-desktop.webp" alt="Kas dan iuran" /><br /><b>Kas & iuran</b>: penerimaan, pengeluaran, verifikasi bukti transfer, tagihan per KK</td>
    <td><img src="docs/screenshots/surat-desktop.webp" alt="Layanan surat" /><br /><b>Surat pengantar</b>: antrean, persetujuan Ketua RT, terbitkan QR</td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/cetak-desktop.webp" alt="Cetak surat" /><br /><b>Cetak surat A4</b>: kop resmi dan QR verifikasi</td>
    <td><img src="docs/screenshots/hak-desktop.webp" alt="Hak akses" /><br /><b>Hak akses</b>: matriks izin per peran, buka kunci akun, reset sandi</td>
  </tr>
</table>

### Ponsel (warga dan pengurus)

<table>
  <tr>
    <td width="25%"><img src="docs/screenshots/warga-mobile.webp" alt="Beranda warga" /><br /><b>Beranda warga</b></td>
    <td width="25%"><img src="docs/screenshots/login-mobile.webp" alt="Masuk di ponsel" /><br /><b>Masuk</b></td>
    <td width="25%"><img src="docs/screenshots/verif-mobile.webp" alt="Verifikasi dokumen" /><br /><b>Verifikasi publik</b></td>
    <td width="25%"><img src="docs/screenshots/aduan-mobile.webp" alt="Aduan warga" /><br /><b>Aduan warga</b></td>
  </tr>
</table>

---

## Fitur per peran

Aplikasi memiliki enam peran. Menu, tombol, dan data yang tampil menyesuaikan peran, dan aturan yang sama ditegakkan lagi di database.

| Fitur | Warga | Ketua RT/RW | Sekretaris | Bendahara | Admin |
|---|:---:|:---:|:---:|:---:|:---:|
| Lihat tagihan, bayar iuran, unduh kuitansi | ✓ | ✓ | ✓ | ✓ | ✓ |
| Ajukan surat pengantar dan lacak statusnya | ✓ | ✓ | ✓ | ✓ | ✓ |
| Kirim aduan dan lihat pengumuman | ✓ | ✓ | ✓ | ✓ | ✓ |
| Lihat data warga perorangan (NIK, tanggal lahir) | keluarga sendiri | ✓ | ✓ | – | ✓ |
| Kelola Kartu Keluarga | – | ✓ | ✓ | baca saja | ✓ |
| Proses dan **sahkan** surat (tanda tangan + QR) | – | ✓ | proses saja | – | ✓ |
| Catat kas, buat tagihan, verifikasi pembayaran | – | ✓ | – | ✓ | ✓ |
| Terbitkan pengumuman | – | ✓ | ✓ | – | ✓ |
| Buka kunci akun dan reset sandi warga | – | ✓ | ✓ | – | ✓ |
| Ubah peran dan status verifikasi akun | – | Ketua RT | – | – | – |

**Siapa pun, tanpa login**, dapat memeriksa keaslian surat dan kuitansi di `/verifikasi` dengan memindai QR Code.

<details>
<summary><b>Rincian fitur</b></summary>

**Portal warga** (`/beranda-warga`)
- Tagihan iuran per bulan dengan denda keterlambatan dan kode unik transfer; bisa melunasi beberapa bulan sekaligus.
- Unggah bukti transfer yang dikompres di perangkat (HTML5 Canvas, lebar maks. 1280 px) sebelum dikirim ke penyimpanan privat.
- Kuitansi digital ber-QR yang bisa diunduh sebagai PDF.
- Pengajuan surat pengantar dan pelacakan status sampai bisa dicetak.
- Aduan lingkungan dengan foto, pengumuman, dan agenda kegiatan.

**Dashboard pengurus**
- Data KK dan anggota keluarga dengan status `aktif`, `pindah`, `nonaktif` (riwayat tidak dihapus).
- Penomoran surat otomatis (bulan Romawi) lewat fungsi database, kop surat A4 resmi.
- Buku kas umum, ekspor `.csv`, verifikasi bukti transfer melalui Signed URL 5 menit.
- Pengaturan tarif, denda, jatuh tempo, rekening, dan nomor WhatsApp tanpa mengubah kode.
- Tindak lanjut aduan, pengumuman prioritas, buka kunci akun, dan jejak audit.

**PWA**
- Dapat dipasang di layar utama ponsel; halaman cadangan saat offline.

</details>

---

## Keamanan dan perlindungan data warga

Aplikasi ini menyimpan NIK dan data keluarga warga sungguhan, sehingga keamanan dirancang berlapis dan diaudit. Ringkasan audit yang mudah dibaca ada di [`docs/AUDIT-KEAMANAN.md`](docs/AUDIT-KEAMANAN.md).

| Lapisan | Penerapan |
|---|---|
| **Hak akses di database** | Row Level Security aktif di semua tabel. Peran dibaca dari `public.profiles`, tidak pernah dari data yang bisa diisi pengguna. Matriks peran ditegakkan lewat fungsi `is_pengurus_data()`, `is_keuangan()`, dan `is_ketua()`. |
| **Hak akses di aplikasi** | Middleware Next.js memvalidasi sesi di server (`getUser()`), mengarahkan setiap peran ke halaman yang sesuai, dan memblokir halaman data warga untuk peran yang tidak berwenang. |
| **Tamu tanpa login** | Tidak punya hak apa pun atas tabel. Satu-satunya pintu adalah fungsi verifikasi dokumen, yang hanya mengembalikan dokumen sah dengan NIK disamarkan (`360101******0005`). |
| **Integritas transaksi** | Pembayaran iuran dan pelunasan berjalan atomik lewat RPC; nominal dihitung di server. Tagihan lunas dan surat yang disahkan dikunci oleh trigger dan tidak bisa diubah. |
| **Login** | Penguncian 5 jam setelah 5 kali salah sandi, lintas email dan NIK, dengan email peringatan. Fungsi penguncian hanya bisa dipanggil server. Batas sesi 2 jam (warga) dan 12 jam (pengurus). |
| **Berkas** | Bucket penyimpanan privat dengan batas jenis dan ukuran berkas; akses lewat Signed URL 5 menit. |
| **Jejak audit** | Perubahan kas, iuran, surat, dan pengaturan dicatat otomatis oleh trigger database, sehingga tidak bisa dipalsukan dari aplikasi. |
| **Header HTTP** | Content-Security-Policy, HSTS, dan larangan pemuatan dalam frame. |

---

## Arsitektur

```mermaid
flowchart LR
    subgraph Perangkat["Ponsel / laptop"]
        PWA["PWA Next.js<br/>(service worker, offline)"]
    end
    subgraph Server["Server Next.js"]
        MW["Middleware<br/>sesi + peran"]
        SA["Server Actions<br/>& API /api/verify"]
    end
    subgraph Supabase
        AUTH["Auth"]
        DB[("PostgreSQL<br/>RLS + RPC + trigger")]
        ST["Storage privat<br/>Signed URL"]
    end
    PWA --> MW --> SA
    PWA -- "query dengan RLS" --> DB
    SA --> DB
    SA --> ST
    MW --> AUTH
    Publik["Pemindai QR<br/>(tanpa login)"] --> SA
```

Logika yang menyangkut uang dan hak akses berada di database (RPC dan trigger), bukan hanya di antarmuka, sehingga aturan tetap berlaku walaupun seseorang memanggil API secara langsung.

<details>
<summary><b>Struktur direktori</b></summary>

```text
src/
├── app/
│   ├── (auth)/login/            # halaman masuk
│   ├── (dashboard)/             # dashboard pengurus: warga, surat, kas, aduan, pengumuman, hak-akses
│   ├── (warga)/beranda-warga/   # portal warga
│   ├── verifikasi/              # verifikasi dokumen publik
│   ├── actions/                 # Server Actions (auth, iuran, surat, warga)
│   ├── api/verify/              # endpoint verifikasi QR
│   └── ~offline/                # halaman cadangan PWA
├── components/
│   ├── ui/                      # Button, Badge, Card, Input, Modal, Table, LimanLogo, SiLiman
│   ├── layout/                  # Navbar, Sidebar, MobileBottomNav, MobileDrawer, Footer
│   ├── iuran/  modals/  announcement/  auth/  pwa/
└── lib/
    ├── auth/roles.ts            # aturan peran yang dipakai antarmuka
    ├── supabase/                # klien, server, middleware, storage
    └── verification.ts  imageCompression.ts  validation/

supabase/
├── migrations/                  # 001–007, dijalankan berurutan
└── tests/pglite-harness.mjs     # uji serangan dan alur normal pada Postgres lokal
```

</details>

---

## Kualitas dan pengujian

| Pemeriksaan | Cara | Hasil terakhir |
|---|---|---|
| Uji serangan database | `supabase/tests/pglite-harness.mjs` menjalankan 22 skenario serangan (mis. warga mengubah tagihan jadi lunas, bendahara membaca NIK, tamu membaca surat) terhadap Postgres lokal | **0 dari 22** berhasil setelah migrasi 001–007; 74 pemeriksaan alur normal lolos |
| Verifikasi di database produksi | Uji baca-saja per peran setelah migrasi dipasang | Tamu ditolak; bendahara melihat 0 data warga; warga hanya melihat keluarganya |
| Uji unit keamanan | `npm test` | lolos |
| Typecheck dan lint | `npm run typecheck`, `npm run lint` | 0 error |
| Aksesibilitas dan tata letak | Playwright di 14 halaman, layar 320–1440 px: kontras, target sentuh 44 px, tombol bernama, tanpa luberan horizontal, `prefers-reduced-motion` | lolos |
| Alur pengguna | Playwright: masuk, ajukan surat, bayar iuran, verifikasi dokumen, offline | lolos tanpa error JavaScript |
| Dependensi | `pnpm audit --prod` | 0 kerentanan |

---

## Teknologi

| Lapisan | Teknologi |
|---|---|
| Framework | Next.js 15 (App Router, Server Actions, Middleware), React 19 |
| Bahasa | TypeScript |
| Tampilan | Tailwind CSS 3 dengan token desain sendiri, ikon Lucide, maskot animasi CSS |
| Backend | Supabase: PostgreSQL (RLS, RPC, trigger), Auth, Storage |
| PWA | Serwist (service worker, halaman offline) |
| Dokumen | jsPDF, html2canvas, QR Code |
| Email | Resend API untuk peringatan keamanan |
| Pengujian | Node test runner, PGlite (Postgres di proses), Playwright |

---

## Menjalankan secara lokal

**Prasyarat:** Node.js 20+, pnpm (atau npm), dan proyek Supabase.

```bash
git clone https://github.com/ovada288/liman-pintar.git
cd liman-pintar
pnpm install
cp .env.example .env.local   # isi dengan kredensial Supabase Anda
pnpm dev                     # http://localhost:3000
```

> `.env.local` berisi kunci rahasia dan **tidak boleh di-commit**. `.gitignore` sudah mengabaikan semua berkas `.env*` kecuali `.env.example`.

**Database:** jalankan berkas di `supabase/migrations/` **berurutan dari `001` sampai `007`** melalui SQL Editor Supabase atau Supabase CLI. Migrasi 005–007 berisi penguatan keamanan dan wajib dipasang sebelum aplikasi digunakan warga.

**Uji keamanan database (opsional):**

```bash
mkdir -p /tmp/pgtest && cp supabase/tests/pglite-harness.mjs /tmp/pgtest/
(cd /tmp/pgtest && npm i @electric-sql/pglite)
MIGRATIONS_DIR="$PWD/supabase/migrations/" node /tmp/pgtest/pglite-harness.mjs D
```

Fase `A` meniru database sebelum penguatan (serangan diharapkan berhasil), fase `D` memasang semua migrasi (serangan harus terblokir).

**Perintah lain:** `pnpm build && pnpm start` (produksi), `pnpm lint`, `pnpm typecheck`, `pnpm test`.

---

## Pengembang

**Ovada Dharma Yudha** — Full Stack Web Developer · [GitHub @ovada288](https://github.com/ovada288)

Saya merancang dan membangun LIMAN PINTAR dari awal untuk lingkungan tempat tinggal saya, mulai dari analisis kebutuhan bersama pengurus RT, desain antarmuka, skema database dan keamanannya, sampai pengujian dan peluncuran untuk warga.

Hal yang saya kerjakan di proyek ini:

- Mendesain skema PostgreSQL dengan Row Level Security, RPC transaksional, dan trigger audit.
- Membangun aplikasi Next.js 15 yang ramah ponsel dan bisa dipasang sebagai PWA.
- Membuat sistem desain dengan tiga warna, aksesibel untuk warga lanjut usia.
- Mengaudit keamanan, menutup celah kebocoran data, dan menulis uji serangan otomatis.

---

<div align="center">
<sub>Dibuat untuk RT 006 / RW 003, Desa Munjul. Penggunaan ulang kode wajib menjaga kerahasiaan data pribadi warga sesuai UU No. 27 Tahun 2022 tentang Pelindungan Data Pribadi.</sub>
</div>
