-- Migration 004: Performance Indexes for High-Frequency Queries & Filtering
-- Klien Resmi: RT 006 / RW 003, Desa Munjul, Kecamatan Munjul
-- LIMAN PINTAR — Engineered by Programmer Ovada Dharma Yudha

-- 1. Indeks pada tabel iuran_warga (sering difilter per KK, status tagihan, dan periode)
CREATE INDEX IF NOT EXISTS idx_iuran_warga_nomor_kk
  ON public.iuran_warga (nomor_kk);

CREATE INDEX IF NOT EXISTS idx_iuran_warga_status
  ON public.iuran_warga (status);

CREATE INDEX IF NOT EXISTS idx_iuran_warga_periode_bulan
  ON public.iuran_warga (periode_bulan);

CREATE INDEX IF NOT EXISTS idx_iuran_warga_kk_status_periode
  ON public.iuran_warga (nomor_kk, status, periode_bulan);

CREATE INDEX IF NOT EXISTS idx_iuran_warga_created_at_desc
  ON public.iuran_warga (created_at DESC);

-- 2. Indeks pada tabel surat_pengantar (sering difilter per KK, status persetujuan, dan urutan waktu)
CREATE INDEX IF NOT EXISTS idx_surat_pengantar_nomor_kk
  ON public.surat_pengantar (nomor_kk);

CREATE INDEX IF NOT EXISTS idx_surat_pengantar_status
  ON public.surat_pengantar (status);

CREATE INDEX IF NOT EXISTS idx_surat_pengantar_created_at_desc
  ON public.surat_pengantar (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_surat_pengantar_kk_status_created
  ON public.surat_pengantar (nomor_kk, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_surat_pengantar_user_id_created
  ON public.surat_pengantar (user_id, created_at DESC);

-- 3. Indeks pada tabel kas_lingkungan (sering difilter berdasarkan tanggal dan tipe masuk/keluar)
CREATE INDEX IF NOT EXISTS idx_kas_lingkungan_tanggal_desc
  ON public.kas_lingkungan (tanggal DESC);

CREATE INDEX IF NOT EXISTS idx_kas_lingkungan_tipe
  ON public.kas_lingkungan (tipe);

CREATE INDEX IF NOT EXISTS idx_kas_lingkungan_tanggal_tipe
  ON public.kas_lingkungan (tanggal DESC, tipe);

-- 4. Indeks pada tabel profiles (lookup hak akses role dan relasi Kartu Keluarga)
CREATE INDEX IF NOT EXISTS idx_profiles_nomor_kk
  ON public.profiles (nomor_kk);

CREATE INDEX IF NOT EXISTS idx_profiles_role
  ON public.profiles (role);

CREATE INDEX IF NOT EXISTS idx_profiles_kk_role
  ON public.profiles (nomor_kk, role);

-- 5. Indeks pendukung untuk modul kependudukan, aduan, dan pengumuman
CREATE INDEX IF NOT EXISTS idx_warga_nomor_kk
  ON public.warga (nomor_kk);

CREATE INDEX IF NOT EXISTS idx_aduan_warga_status_created
  ON public.aduan_warga (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_pengumuman_published_created
  ON public.pengumuman (is_published, created_at DESC);
