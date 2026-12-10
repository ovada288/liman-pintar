# Laporan Audit Keamanan & Hak Akses — LIMAN PINTAR

RT 006 / RW 003, Desa Munjul · Diperiksa 10 Desember 2026

---

## 1. Ringkasan singkat

| Pertanyaan | Jawaban |
|---|---|
| Apakah ada kegagalan saat diuji? | **Tidak lagi.** Migrasi keamanan 005, 006, dan 007 **sudah dipasang di database live** pada 10 Desember 2026. |
| Apakah data warga bisa bocor sekarang? | **Celah yang ditemukan audit sudah tertutup.** Sudah diuji langsung di database live, lihat bagian 2. |
| Apakah halaman sudah sesuai peran? | **Sudah, di kode terbaru.** Sebelumnya semua pengurus melihat hal yang sama. Lihat bagian 4. |
| Apakah alur aplikasi jelas? | **Ya.** Setiap peran langsung diarahkan ke halaman yang tepat. Lihat bagian 5. |

**Sudah dikerjakan:** migrasi 005 → 006 → 007 dijalankan di Supabase (`liman-pintar`). Data yang ada tidak diubah.

**Yang masih harus dilakukan pengurus sendiri (tidak bisa dari sini):**

1. Deploy kode terbaru dari branch ini. Kode lama memakai jalur yang sekarang ditutup, misalnya halaman verifikasi lama.
2. Di dashboard Supabase → Authentication:
   - matikan pendaftaran akun bebas ("Allow new users to sign up");
   - nyalakan "Leaked password protection".
3. Buat akun **Ketua RT**. Saat ini belum ada, jadi belum ada yang bisa mengesahkan surat.
4. Periksa apakah baris di tabel live adalah data uji. Bila ya, hapus sebelum warga mulai memakai aplikasi.

---

## 2. Celah di database live (sudah ditutup 10 Desember 2026)

Semula database live hanya berisi migrasi 001–004. Kini 005, 006, dan 007 sudah dipasang dan seluruh celah di bawah tertutup.

| No | Celah | Siapa yang bisa | Data yang bocor / akibatnya | Ditutup oleh |
|---|---|---|---|---|
| 1 | Membaca semua surat yang sudah disetujui | **Siapa saja, tanpa login** | NIK, nomor KK, nama, alamat | 005 |
| 2 | Mendaftar akun langsung sebagai admin | Siapa saja | Akses penuh ke semua data | 005 |
| 3 | Mengganti nomor KK di profil sendiri | Warga | Data keluarga lain: NIK, tanggal lahir | 005 |
| 4 | Membuka kunci login akun orang lain | Siapa saja, tanpa login | Kata sandi bisa ditebak tanpa batas | 005 |
| 5 | Menebak nomor surat berurutan di halaman verifikasi | Siapa saja | Daftar nama pemohon surat | 005 |
| 6 | Mengubah tagihan sendiri menjadi "lunas" | Warga | Kas tidak sesuai | 005 |
| 7 | Membaca dan mengubah rekening bank kas | Tamu (baca), sekretaris (ubah) | Uang warga bisa salah transfer | 005 |
| 8 | Memalsukan catatan audit | Warga | Jejak pemeriksaan tidak bisa dipercaya | 005 |
| 9 | Bendahara membaca semua data warga perorangan | Bendahara | NIK dan data pribadi | 006 |
| 10 | Bendahara/sekretaris mengesahkan surat | Bendahara, sekretaris | Surat resmi tanpa Ketua RT | 006 |
| 11 | Bendahara menerbitkan pengumuman dan menambah KK | Bendahara | Tidak sesuai tugasnya | 006 |

### Hasil uji serangan (database tiruan lokal, bukan database asli)

| Kondisi database | Serangan berhasil | Alur normal |
|---|---|---|
| Seperti live sekarang (001–004) | **21 dari 22** | — |
| Setelah 005 | 7 dari 22 (masalah peran, no. 9–11) | lancar |
| Setelah 005 + 006 | 0 dari 22 | 65 pemeriksaan lolos |
| **Setelah 005 + 006 + 007 (sama dengan live)** | **0 dari 22**, dan fungsi internal tertutup | **74 pemeriksaan lolos** |

Alur normal yang dipastikan tetap jalan setelah 005 + 006:
- warga membayar iuran dan mengajukan surat;
- bendahara menyetujui pembayaran dan membaca daftar KK untuk menagih;
- sekretaris membaca data warga, menolak surat, dan menerbitkan pengumuman;
- Ketua RT mengesahkan surat dan membuka kunci akun.

Cara mengulang uji ini: `supabase/tests/pglite-harness.mjs`, fase `A`, `B`, `C`, `D`.

### Bukti di database live (setelah dipasang)

| Pemeriksaan | Hasil |
|---|---|
| Tamu tanpa login membaca tabel apa pun | **Ditolak** (0 hak akses, 0 aturan untuk tamu) |
| Tamu memakai fungsi buka-kunci / cek login | **Ditolak**, hanya server |
| Bendahara membaca data warga perorangan | **0 baris**; daftar KK untuk menagih tetap terbaca |
| Warga membaca data | Hanya keluarganya sendiri dan profilnya sendiri |
| Verifikasi dokumen publik | Berjalan; kode asal ditolak |
| Peringatan Supabase Security Advisor | Dari 19 menjadi 1 yang perlu tindakan (Leaked password protection). Sisanya fungsi yang memang sengaja bisa dipanggil dan sudah memeriksa peran di dalamnya. |

**Cadangan / pemulihan:** isi aturan sebelum perubahan sama dengan file migrasi 001–004 di repo. Bila perlu kembali, jalankan ulang definisi dari file itu, atau pakai backup harian Supabase.

---

## 3. Celah di kode aplikasi (sudah diperbaiki)

| Masalah | Akibat sebelumnya | Sekarang |
|---|---|---|
| Rekening contoh "1310019283741 Bank Mandiri" muncul bila rekening belum diatur | Warga bisa transfer ke rekening yang bukan milik RT | Muncul peringatan "jangan transfer dulu" |
| QRIS palsu dari situs luar (api.qrserver.com) | Kode tidak bisa dibayar, dan nominal terkirim ke pihak luar | Dihapus |
| Nomor WhatsApp contoh 6281234567890 | Nama warga dan nomor surat terkirim ke orang asing | WhatsApp membuka daftar kontak |
| Halaman verifikasi publik memakai kunci server | Nomor KK lengkap tampil, ID bisa ditebak sebagian | Hanya lewat fungsi aman; bila gagal, menolak |
| Tagihan Rp 20.000 dan kuitansi "LUNAS" buatan | Bukti lunas palsu | Hanya tagihan nyata dari database |
| NIK tersimpan permanen di HP setelah login | Terbaca orang lain di HP bersama | Terhapus saat browser ditutup |
| Paket dependensi rentan (postcss, minimatch) | 2 tinggi, 2 sedang, 1 rendah | 0 kerentanan |
| Placeholder mirip data asli ("Budi Santoso", nomor rekening) | Membingungkan | Diganti teks netral |

Sudah aman sejak awal, tidak diubah:
- header keamanan (CSP, HSTS, anti-iframe);
- kunci server tidak pernah sampai ke browser;
- tautan berkas kedaluwarsa dalam 5 menit;
- tidak ada celah XSS (`dangerouslySetInnerHTML`);
- setiap aksi server memeriksa peran.

---

## 4. Halaman yang muncul per peran (hasil uji otomatis)

✅ = bisa dibuka · ➜ = dialihkan otomatis · — = tidak ada

| Halaman | Tamu | Warga | Ketua RT/RW | Admin | Sekretaris | Bendahara |
|---|---|---|---|---|---|---|
| Beranda pengurus `/` | ➜ login | ➜ Beranda Warga | ✅ | ✅ | ✅ | ✅ |
| Beranda Warga | ➜ login | ✅ | ✅ | ✅ | ✅ | ✅ |
| Data Warga & KK | ➜ login | ➜ Beranda Warga | ✅ | ✅ | ✅ | ➜ Beranda |
| Layanan Surat | ➜ login | ➜ Beranda Warga | ✅ | ✅ | ✅ | ➜ Beranda |
| Kas & Iuran | ➜ login | ✅ lihat saja | ✅ | ✅ | ✅ lihat saja | ✅ |
| Aduan | ➜ login | ✅ | ✅ | ✅ | ✅ | ✅ |
| Pengumuman | ➜ login | ✅ baca | ✅ | ✅ | ✅ | ✅ baca |
| Hak Akses | ➜ login | ➜ Beranda Warga | ✅ | ✅ | ✅ | ➜ Beranda |
| Verifikasi dokumen | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |

### Tombol penting per peran

| Tombol | Warga | Ketua RT/RW | Admin | Sekretaris | Bendahara |
|---|---|---|---|---|---|
| Bayar iuran / Ajukan surat | ✅ | ✅ | ✅ | ✅ | ✅ |
| Tambah KK Baru | — | ✅ | ✅ | ✅ | — |
| **Setujui & Terbitkan QR surat** | — | ✅ | ✅ | — | — |
| Buat Tagihan / Catat Transaksi Kas | — | ✅ | ✅ | — | ✅ |
| Terbitkan Pengumuman | — | ✅ | ✅ | ✅ | — |
| Buka Kunci / Reset Sandi warga | — | ✅ | ✅ | ✅ | — |
| Proses Laporan aduan | — | ✅ | ✅ | ✅ | ✅ |

**Sebelum perbaikan:** sekretaris dan bendahara melihat semua tombol di atas, termasuk "Setujui & Terbitkan QR".

Aturan ini dijaga di tiga lapis:
1. **menu dan tombol** disembunyikan sesuai peran;
2. **alamat halaman** dialihkan oleh middleware;
3. **database** menolak lewat RLS migrasi 006.

Lapis 3 tetap menjaga data walaupun seseorang mengakali tampilan aplikasi.

---

## 5. Alur aplikasi per peran

- **Tamu:**
  - Hanya bisa membuka halaman masuk dan halaman verifikasi dokumen (scan QR).
  - Halaman lain mengarah ke login.
- **Warga:**
  - Masuk ke Beranda Warga, yang berisi status iuran, tombol Bayar, dan tombol Ajukan Surat.
  - Kartu di beranda mengarah ke Kas, Aduan, dan Pengumuman.
  - Setiap halaman punya tombol kembali ke beranda.
- **Ketua RT/RW dan Admin:**
  - Masuk ke Beranda pengurus.
  - Semua menu tersedia; hanya mereka yang mengesahkan surat.
- **Sekretaris:**
  - Mengurus data warga dan KK, memeriksa berkas surat (menolak bila kurang), pengumuman, dan buka kunci akun.
  - Tidak mengesahkan surat dan tidak mencatat kas.
- **Bendahara:**
  - Mengurus kas, tagihan, verifikasi pembayaran, dan rekening.
  - Menu Data Warga, Surat, dan Hak Akses tidak tampil.

---

## 6. Yang belum diuji

- Pengujian dengan database Supabase asli. Semua uji memakai database tiruan, karena database asli belum boleh diubah.
- Login sungguhan, pengiriman email reset sandi, dan mode offline lewat service worker di HP nyata.
- Batas jumlah permintaan (rate limit) pada halaman verifikasi publik.
- Isi data di tabel live (1 pengumuman, 1 aduan, 2 surat, dan seterusnya) belum dicek apakah data uji. Tidak ada data yang dihapus.
