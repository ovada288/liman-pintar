# LIMAN PINTAR — Sistem Informasi & Pelayanan Lingkungan Terintegrasi

*Platform PWA Manajemen Administrasi, Transparansi Kas, Iuran Bulanan, & Surat Pengantar Ber-QR Code untuk RT 006 / RW 003, Desa Munjul, Kecamatan Munjul, Kabupaten Pandeglang, Banten.*

![Next.js](https://img.shields.io/badge/Next.js-15-000000?style=flat-square&logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React-19-20232A?style=flat-square&logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3.4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-SSR_%26_Auth-3ECF8E?style=flat-square&logo=supabase&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-RLS_%26_RPC-4169E1?style=flat-square&logo=postgresql&logoColor=white)
![PWA](https://img.shields.io/badge/PWA-Serwist-5A0FC8?style=flat-square&logo=pwa&logoColor=white)

---

## Ringkasan Proyek & Masalah yang Diselesaikan

Administrasi tingkat Rukun Tetangga (RT) dan Rukun Warga (RW) umumnya masih bergantung pada buku tulis manual, rekapitulasi spreadsheet terpisah, permohonan surat pengantar tatap muka tanpa pelacakan status, serta konfirmasi pembayaran iuran yang sulit diaudit secara transparan.

**LIMAN PINTAR** menggantikan proses birokrasi kertas manual tersebut menjadi layanan digital mandiri berbasis **Progressive Web App (PWA)** *mobile-first* yang dapat dipasang langsung di ponsel warga maupun pengurus. Seluruh alur kerja—mulai dari pendataan Kartu Keluarga (KK), penagihan dan verifikasi iuran bulanan dengan kode unik transfer, pembukuan kas umum, pengajuan hingga pengesahan surat pengantar ber-QR Code, pelaporan aduan lingkungan, sampai verifikasi keaslian dokumen publik—terintegrasi dalam satu sistem berbasis PostgreSQL dengan perlindungan data setara standar privasi data pribadi (UU PDP).

---

## Fitur Utama

### 1. Portal Warga Mandiri (`/beranda-warga`)
- **Tagihan Iuran Sampah Bulanan & Kode Unik Transfer:** Menampilkan rincian iuran pokok, denda keterlambatan (jika ada), serta kode unik transfer agar identifikasi pembayaran akurat.
- **Pelunasan Tunggakan Multi-Bulan:** Mendukung pemilihan dan pembayaran satu atau beberapa periode tagihan sekaligus dalam satu transaksi bukti bayar.
- **Unggah Bukti Bayar Terkompresi Otomatis:** Kompresi gambar di sisi klien berbasis HTML5 Canvas (`src/lib/imageCompression.ts`, lebar maksimal `1280px`, kualitas JPEG `0.75`) untuk memperkecil foto kamera sebelum diunggah ke penyimpanan privat.
- **Konfirmasi Instan via WhatsApp (`wa.me`):** Tautan pesan terformat otomatis menuju nomor WhatsApp Bendahara/Pengurus yang diambil dinamis dari pengaturan lingkungan.
- **Unduh Kuitansi Digital PDF Ber-QR Code:** Pratinjau responsif (`KuitansiModal`) dengan fitur ekspor vektor PDF ukuran cetak (`jsPDF`) dan cetak browser lengkap dengan QR Code validasi.
- **Pengajuan Surat Pengantar:** Formulir pengajuan surat pengantar online beserta unggahan dokumen pendukung dan pemantauan status persetujuan RT/RW secara real-time, serta pratinjau cetak A4 (`/surat/[id]/cetak`).
- **Laporan Aduan Lingkungan:** Penyampaian keluhan warga lengkap dengan lampiran foto dan pelacakan progres penanganan pengurus.
- **Papan Pengumuman & Agenda:** Menampilkan pengumuman dan jadwal kegiatan lingkungan yang dipublikasikan pengurus.
- **Ubah Kata Sandi Mandiri:** Pembaruan kredensial akun langsung oleh warga melalui `ModalUbahPassword`.

### 2. Dashboard Pengurus (`Ketua RT`, `Ketua RW`, `Sekretaris`, `Bendahara`, `Admin`)
- **Manajemen Data Kependudukan & Kartu Keluarga (`/warga`, `/warga/[id]`):** Pengelolaan data kepala keluarga, anggota keluarga, dan status keaktifan KK (`aktif`, `pindah`, `nonaktif`) sebagai pengganti penghapusan permanen agar riwayat administrasi tetap terjaga.
- **Verifikasi & Pengesahan Surat Pengantar Ber-QR Code (`/surat`, `/surat/[id]/cetak`):** Pemeriksaan berkas permohonan warga, penomoran surat otomatis (termasuk format bulan Romawi via trigger/fungsi database), tanda tangan pengesahan digital ber-QR Code, serta tata letak cetak A4 standar Desa Munjul.
- **Buku Kas Umum & Ekspor `.CSV` (`/kas`):** Pencatatan pemasukan dan pengeluaran kas lingkungan secara transparan lengkap dengan ekspor laporan format `.csv` untuk audit dan arsip pengurus.
- **Verifikasi Bukti Transfer Iuran (`/kas`):** Tinjauan bukti transfer pada lightbox aman berbasis *Signed URL*, persetujuan pelunasan otomatis ke kas lingkungan, atau penolakan dengan catatan alasan.
- **Pengaturan Lingkungan Dinamis (`pengaturan_lingkungan`):** Konfigurasi tarif iuran pokok, denda keterlambatan, tanggal jatuh tempo, rekening bank utama/sekunder, dan nomor WhatsApp Bendahara/Ketua RT tanpa perlu mengubah kode program.
- **Manajemen Aduan & Broadcast Pengumuman (`/aduan`, `/pengumuman`):** Tindak lanjut laporan warga dengan perubahan status (`baru`, `diproses`, `selesai`, `ditolak`) serta penerbitan pengumuman prioritas.
- **Kontrol Hak Akses & Audit Log (`/hak-akses`):** Pengaturan peran pengguna, pembukaan kunci akun warga yang terblokir, reset sandi oleh admin, serta pencatatan aktivitas administratif pada tabel `audit_logs`.

### 3. Layanan Verifikasi Publik (`/verifikasi` & `/verifikasi/[kode]`)
- **Validasi Dokumen Tanpa Login:** Warga, instansi, atau pihak eksternal dapat memindai QR Code pada Surat Pengantar maupun Kuitansi Digital (atau memasukkan kode melalui `/verifikasi` dan API `/api/verify`) untuk memeriksa status keabsahan dokumen langsung dari browser smartphone.

---

## Arsitektur Keamanan & Perlindungan Data (UU PDP)

1. **6 Role RBAC & Next.js Middleware Zero-Trust (`src/lib/supabase/middleware.ts`):**
   - Sistem membagi hak akses menjadi 6 peran: `ketua_rt`, `ketua_rw`, `sekretaris`, `bendahara`, `admin`, dan `warga`.
   - Middleware memvalidasi sesi server menggunakan `supabase.auth.getUser()` (bukan `getSession()` lokal) dan mengambil peran secara langsung dari tabel `public.profiles` (*Zero-Trust*, tidak mengandalkan `user_metadata` dari sisi klien), lalu memblokir peran `warga` agar tidak dapat mengakses rute khusus pengurus.
2. **PostgreSQL *Row Level Security* (RLS) Aktif di Seluruh Tabel:**
   - Seluruh **11 tabel `public`** (`kartu_keluarga`, `warga`, `profiles`, `surat_pengantar`, `kas_lingkungan`, `iuran_warga`, `aduan_warga`, `pengumuman`, `audit_logs`, `login_lockouts`, dan `pengaturan_lingkungan`) mengaktifkan RLS.
   - Fondasi `001` membangun 31 kebijakan awal (26 kebijakan tabel `public` + 5 kebijakan storage) yang kemudian diperketat pada migrasi `002`–`003`, menghasilkan 29 kebijakan aktif di tabel `public` dan 6 kebijakan privat di `storage.objects`.
3. ***Role-Based Session Timeout* Ganda (Server & Client):**
   - Batas durasi sesi dibedakan berdasarkan peran dan diawasi ganda di server (`src/lib/supabase/middleware.ts`) serta klien (`src/components/auth/SessionTimeoutGuard.tsx`): **2 jam** untuk `warga` dan **12 jam** untuk `pengurus` dengan referensi timestamp otentik `last_sign_in_at` dari Supabase Auth.
4. **Proteksi *Brute-Force Lockout* & Peringatan Keamanan Email:**
   - Tabel `login_lockouts` (akses langsung klien ditolak sepenuhnya melalui kebijakan `USING (false)`) bersama fungsi RPC `SECURITY DEFINER` (`check_login_lockout`, `record_failed_login`, `reset_login_lockout`, `admin_unlock_resident_account`) melacak kegagalan login lintas pengenal (Email maupun NIK 16 digit).
   - Setelah **5 kali** percobaan sandi salah berturut-turut, akun **dikunci otomatis selama 5 jam** dan sistem mengirimkan email peringatan keamanan melalui **Resend API** (`src/lib/email/securityAlert.ts`).
5. ***Private Storage Bucket* & *Signed URLs* Berdurasi Terbatas:**
   - Bucket `documents` dan `bukti-pembayaran` diatur menjadi privat (`public = false` pada migrasi `003`), hanya dapat diakses oleh pemilik berkas atau pengurus melalui *Signed URL* berdurasi **5 menit (300 detik)** (`src/lib/supabase/storage.ts`).
6. ***Database Immutability Triggers* & Anti-Privilege Escalation:**
   - `trg_prevent_modifying_lunas_iuran` mencegah perubahan status atau manipulasi angka nominal pada tagihan iuran yang sudah berstatus `lunas`.
   - `trg_prevent_modifying_disetujui_surat` mengunci nomor surat, token QR, nama, NIK, dan keperluan surat yang telah berstatus `disetujui_rt`.
   - `trg_prevent_privilege_escalation` mencegah pengguna non-admin mengubah `role`, `status_verifikasi`, atau `nomor_kk` miliknya sendiri.
7. **Verifikasi QR Publik dengan Penyensoran NIK Otomatis:**
   - Endpoint `/api/verify` dan halaman `/verifikasi/[kode]` memanggil RPC `SECURITY DEFINER` `public.verify_document_by_code(p_kode)` yang hanya mengembalikan metadata pengesahan dengan NIK pemohon/kepala keluarga disamarkan otomatis (contoh format: `360101******0005`).

---

## Tech Stack & Struktur Direktori

### Tech Stack (Sesuai `package.json`)

| Lapisan | Teknologi / Paket | Versi (`package.json`) | Peran Utama |
| :--- | :--- | :--- | :--- |
| Framework | Next.js (App Router) | `^15.1.7` | SSR, Server Actions, Routing, & Middleware |
| UI Library | React & React DOM | `^19.0.0` | Antarmuka interaktif berbasis komponen |
| Bahasa | TypeScript | `^5.7.3` | Keamanan tipe statis end-to-end |
| Styling | Tailwind CSS, `clsx`, `tailwind-merge` | `^3.4.17` | Desain UI responsif *mobile-first* |
| Backend & DB | `@supabase/supabase-js`, `@supabase/ssr` | `^2.48.1` / `^0.5.2` | PostgreSQL, Auth SSR, Storage Privat, RPC |
| PWA | `@serwist/next`, `serwist` | `^9.0.11` | Service Worker (`/sw.js`) & halaman offline (`/~offline`) |
| Dokumen & QR | `jspdf`, `qrcode`, `qrcode.react`, `html2canvas` | `^4.2.1` / `^1.5.4` / `^4.2.0` | Generator Kuitansi PDF vektor & QR verifikasi |
| Ikonografi | `lucide-react`, `@phosphor-icons/react` | `^0.475.0` / `^2.1.10` | Ikon UI konsisten di portal warga & pengurus |
| Notifikasi Email | Resend REST API | `fetch` (Server-side) | Email peringatan keamanan *brute-force lockout* |

### Struktur Direktori Ringkas

```text
LIMAN PINTAR/
├── .env.example
├── package.json
├── tailwind.config.ts
├── supabase/
│   └── migrations/
│       ├── 001_liman_pintar_production.sql
│       ├── 002_iuran_sampah_and_payment_proof.sql
│       ├── 003_security_hardening_and_operational_refinements.sql
│       └── 004_performance_indexes.sql
└── src/
    ├── app/
    │   ├── (auth)/login/page.tsx
    │   ├── (dashboard)/
    │   │   ├── page.tsx
    │   │   ├── aduan/page.tsx
    │   │   ├── hak-akses/page.tsx
    │   │   ├── kas/page.tsx
    │   │   ├── pengumuman/page.tsx
    │   │   ├── surat/page.tsx & [id]/cetak/page.tsx
    │   │   └── warga/page.tsx & [id]/page.tsx
    │   ├── (warga)/beranda-warga/page.tsx
    │   ├── actions/                # Server Actions (auth, iuran, surat, warga)
    │   ├── api/verify/route.ts     # Endpoint verifikasi dokumen QR publik
    │   ├── verifikasi/             # Halaman publik validasi surat & kuitansi
    │   ├── ~offline/page.tsx       # Fallback offline PWA
    │   ├── manifest.ts & sw.ts
    │   └── layout.tsx & globals.css
    ├── components/
    │   ├── announcement/           # Modal & popup pengumuman
    │   ├── auth/                   # SessionTimeoutGuard
    │   ├── iuran/                  # KuitansiModal, LightboxBuktiTransfer, ModalBayarIuranSampah
    │   ├── layout/                 # Navbar, Sidebar, MobileBottomNav, MobileDrawer, Footer
    │   ├── modals/                 # ModalAjukanSurat, ModalTambahKK, ModalUbahPassword
    │   ├── pwa/                    # PwaRegister
    │   └── ui/                     # Badge, Button, Card, Input, LimanLogo
    └── lib/
        ├── email/securityAlert.ts  # Pengiriman email peringatan lockout (Resend)
        ├── hooks/useCurrentUser.ts
        ├── supabase/               # client, server, admin, middleware, storage
        ├── validation/index.ts
        ├── cache.ts
        ├── imageCompression.ts     # Kompresi gambar HTML5 Canvas di klien
        ├── utils.ts
        └── verification.ts         # Helper verifikasi QR (RPC + masking fallback)
```

---

## Panduan Instalasi Lokal & Setup Database

### 1. Prasyarat
- **Node.js** versi `20.x` atau lebih baru
- **npm** (atau `pnpm`)
- Proyek **Supabase** aktif (PostgreSQL + Auth + Storage)
- Akun **Resend** (opsional untuk pengiriman email peringatan keamanan nyata; jika kosong, sistem berjalan dalam mode log simulasi)

### 2. Kloning Repositori & Instalasi Dependensi

```bash
git clone https://github.com/ovada288/liman-pintar.git
cd liman-pintar
npm install
```

### 3. Konfigurasi Variabel Lingkungan (`.env.local`)

Salin berkas `.env.example` menjadi `.env.local`, lalu isi dengan kredensial proyek Supabase Anda (jangan pernah melakukan commit `.env.local` ke repositori):

```env
# Konfigurasi Proyek Supabase
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-publishable-key-here
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key-here

# Metadata Aplikasi
NEXT_PUBLIC_APP_NAME="LIMAN PINTAR"
NEXT_PUBLIC_APP_URL=http://localhost:3000

# Notifikasi Email Keamanan (Resend)
RESEND_API_KEY=your-resend-api-key-here
SECURITY_ALERT_FROM_EMAIL=onboarding@resend.dev
```

### 4. Setup Database Supabase (Urutan Eksekusi Migrasi SQL)

Buka **SQL Editor** pada dashboard Supabase Anda, lalu jalankan seluruh berkas di folder `supabase/migrations/` **secara berurutan dari `001` hingga `004`**:

1. **`supabase/migrations/001_liman_pintar_production.sql`**
   Membangun skema tabel utama, fungsi helper RBAC, trigger autentikasi/anti-eskalasi hak akses, kebijakan RLS awal, serta sistem brute-force lockout.
2. **`supabase/migrations/002_iuran_sampah_and_payment_proof.sql`**
   Menambahkan kolom rincian iuran sampah, denda, kode unik transfer, tautan bukti bayar, serta kebijakan penagihan dan pengajuan bukti pembayaran warga.
3. **`supabase/migrations/003_security_hardening_and_operational_refinements.sql`**
   Menambahkan status keaktifan KK (`aktif`/`pindah`/`nonaktif`), tabel `pengaturan_lingkungan` dinamis, trigger *immutability* iuran lunas & surat disetujui, pengetatan storage privat (`public = false`), serta RPC `verify_document_by_code` untuk verifikasi QR publik dengan penyensoran NIK.
4. **`supabase/migrations/004_performance_indexes.sql`**
   Menambahkan indeks komposit pada tabel frekuensi tinggi (`iuran_warga`, `surat_pengantar`, `kas_lingkungan`, `profiles`, `warga`, `aduan_warga`, `pengumuman`) untuk mempercepat kueri dan penyaringan data.

> **Catatan Operasional:** Setelah migrasi selesai, perbarui data awal pada tabel `pengaturan_lingkungan` (nomor rekening kas resmi, nominal iuran/denda, dan kontak WhatsApp Bendahara/Ketua RT) langsung melalui menu pengaturan pengurus di aplikasi atau Supabase Table Editor.

### 5. Menjalankan Aplikasi

- **Mode Pengembangan (Development):**
  ```bash
  npm run dev
  ```
  Aplikasi dapat diakses di `http://localhost:3000`.

- **Mode Produksi (Build & Start):**
  ```bash
  npm run build && npm run start
  ```

- **Pemeriksaan Lint:**
  ```bash
  npm run lint
  ```

---

## Pengembang & Lisensi

- **Pengembang Utama:** **Ovada Dharma Yudha** ([GitHub: `@ovada288`](https://github.com/ovada288)) — *Full Stack Web Developer*
- **Pengguna / Klien Nyata:** Pengurus & Warga **RT 006 / RW 003, Desa Munjul, Kecamatan Munjul, Kabupaten Pandeglang, Banten**.
- **Catatan Penggunaan:** Proyek ini dirancang, dibangun, dan dioperasikan untuk mendukung layanan administrasi serta transparansi keuangan nyata di lingkungan RT 006 / RW 003, Desa Munjul. Penggunaan ulang atau modifikasi kode wajib menjaga kepatuhan terhadap perlindungan data pribadi warga.
