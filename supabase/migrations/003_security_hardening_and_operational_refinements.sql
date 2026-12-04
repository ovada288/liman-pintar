-- Migration 003: Security Hardening & Operational Refinements
-- Klien Resmi: RT 006 / RW 003, Desa Munjul, Kecamatan Munjul
-- LIMAN PINTAR — Engineered by Programmer Ovada Dharma Yudha

-- =========================================================================
-- 1. PENGATURAN STATUS KEAKTIFAN KARTU KELUARGA (PENGGANTI HAPUS PERMANEN)
-- =========================================================================
ALTER TABLE public.kartu_keluarga
  ADD COLUMN IF NOT EXISTS status_keaktifan VARCHAR(20) NOT NULL DEFAULT 'aktif';

DO $$ BEGIN
  ALTER TABLE public.kartu_keluarga
    ADD CONSTRAINT check_status_keaktifan CHECK (status_keaktifan IN ('aktif', 'pindah', 'nonaktif'));
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- Pastikan semua record KK eksisting memiliki status 'aktif'
UPDATE public.kartu_keluarga
SET status_keaktifan = 'aktif'
WHERE status_keaktifan IS NULL;


-- =========================================================================
-- 2. TABEL PENGATURAN LINGKUNGAN DINAMIS (TARIF IURAN, REKENING, & KONTAK WA)
-- =========================================================================
CREATE TABLE IF NOT EXISTS public.pengaturan_lingkungan (
  id VARCHAR(50) PRIMARY KEY DEFAULT 'rt006_rw003',
  nama_lingkungan VARCHAR(100) NOT NULL DEFAULT 'RT 006 / RW 003, Desa Munjul',
  rt VARCHAR(10) NOT NULL DEFAULT '006',
  rw VARCHAR(10) NOT NULL DEFAULT '003',
  desa VARCHAR(100) NOT NULL DEFAULT 'Desa Munjul',
  kecamatan VARCHAR(100) NOT NULL DEFAULT 'Kecamatan Munjul',
  iuran_pokok_nominal BIGINT NOT NULL DEFAULT 25000,
  denda_keterlambatan_nominal BIGINT NOT NULL DEFAULT 5000,
  tanggal_jatuh_tempo INT NOT NULL DEFAULT 10,
  nama_bank VARCHAR(50) NOT NULL DEFAULT 'Bank Mandiri',
  nomor_rekening VARCHAR(50) NOT NULL DEFAULT '1310019283741',
  nama_pemilik_rekening VARCHAR(100) NOT NULL DEFAULT 'Kas RT 006 / RW 003',
  nama_bank_sekunder VARCHAR(50) NOT NULL DEFAULT 'Bank BRI',
  nomor_rekening_sekunder VARCHAR(50) NOT NULL DEFAULT '012301098765501',
  nama_pemilik_rekening_sekunder VARCHAR(100) NOT NULL DEFAULT 'Kas RT 006',
  no_wa_bendahara VARCHAR(30) NOT NULL DEFAULT '6281234567890',
  no_wa_ketua_rt VARCHAR(30) NOT NULL DEFAULT '6281234567891',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by UUID REFERENCES auth.users(id)
);

-- Seed / Upsert Data Default untuk RT 006 / RW 003 Desa Munjul
INSERT INTO public.pengaturan_lingkungan (
  id, nama_lingkungan, rt, rw, desa, kecamatan,
  iuran_pokok_nominal, denda_keterlambatan_nominal, tanggal_jatuh_tempo,
  nama_bank, nomor_rekening, nama_pemilik_rekening,
  nama_bank_sekunder, nomor_rekening_sekunder, nama_pemilik_rekening_sekunder,
  no_wa_bendahara, no_wa_ketua_rt
)
VALUES (
  'rt006_rw003', 'RT 006 / RW 003, Desa Munjul', '006', '003', 'Desa Munjul', 'Kecamatan Munjul',
  25000, 5000, 10,
  'Bank Mandiri', '1310019283741', 'Kas RT 006 / RW 003',
  'Bank BRI', '012301098765501', 'Kas RT 006',
  '6281234567890', '6281234567891'
)
ON CONFLICT (id) DO UPDATE
SET nama_lingkungan = EXCLUDED.nama_lingkungan,
    rt = EXCLUDED.rt,
    rw = EXCLUDED.rw,
    desa = EXCLUDED.desa,
    kecamatan = EXCLUDED.kecamatan;

-- RLS pada pengaturan_lingkungan
ALTER TABLE public.pengaturan_lingkungan ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public and authenticated can read pengaturan_lingkungan" ON public.pengaturan_lingkungan;
CREATE POLICY "Public and authenticated can read pengaturan_lingkungan"
  ON public.pengaturan_lingkungan FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Only Pengurus can update pengaturan_lingkungan" ON public.pengaturan_lingkungan;
CREATE POLICY "Only Pengurus can update pengaturan_lingkungan"
  ON public.pengaturan_lingkungan FOR UPDATE
  TO authenticated
  USING (public.is_pengurus())
  WITH CHECK (public.is_pengurus());


-- =========================================================================
-- 3. NORMALISASI STATUS IURAN DAN TRIGGER PENGUNCIAN DATA SAH (IMMUTABILITY)
-- =========================================================================

-- Normalisasi nilai status iuran menjadi huruf kecil konsisten
UPDATE public.iuran_warga
SET status = lower(trim(status))
WHERE status IS NOT NULL;

UPDATE public.iuran_warga SET status = 'lunas' WHERE status IN ('lunas', 'Lunas');
UPDATE public.iuran_warga SET status = 'belum_lunas' WHERE status IN ('belum_lunas', 'Belum Lunas');
UPDATE public.iuran_warga SET status = 'menunggu_verifikasi' WHERE status IN ('menunggu_verifikasi', 'Menunggu Verifikasi');
UPDATE public.iuran_warga SET status = 'ditolak' WHERE status IN ('ditolak', 'Ditolak');

-- Trigger Fungsi: Immutability Iuran Lunas
CREATE OR REPLACE FUNCTION public.fn_prevent_modifying_lunas_iuran()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  -- Jika data sebelumnya sudah LUNAS
  IF OLD.status = 'lunas' THEN
    -- Mencegah pengubahan status kembali ke belum_lunas / menunggu_verifikasi / ditolak
    IF NEW.status <> 'lunas' THEN
      RAISE EXCEPTION 'Keamanan Integritas: Tagihan iuran yang telah berstatus LUNAS tidak dapat diubah statusnya kembali.';
    END IF;

    -- Mencegah manipulasi angka finansial yang sudah sah
    IF NEW.nominal_pokok <> OLD.nominal_pokok 
       OR NEW.nominal <> OLD.nominal 
       OR COALESCE(NEW.denda, 0) <> COALESCE(OLD.denda, 0) 
       OR COALESCE(NEW.kode_unik, 0) <> COALESCE(OLD.kode_unik, 0) THEN
      RAISE EXCEPTION 'Keamanan Integritas: Nilai finansial pada transaksi iuran yang sudah LUNAS tidak dapat dimanipulasi.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_modifying_lunas_iuran ON public.iuran_warga;
CREATE TRIGGER trg_prevent_modifying_lunas_iuran
  BEFORE UPDATE ON public.iuran_warga
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_prevent_modifying_lunas_iuran();


-- Trigger Fungsi: Immutability Surat Pengantar Disetujui
CREATE OR REPLACE FUNCTION public.fn_prevent_modifying_disetujui_surat()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD.status = 'disetujui_rt' THEN
    -- Mencegah pengubahan nomor surat atau qr token yang sudah terbit sah
    IF NEW.nomor_surat <> OLD.nomor_surat 
       OR NEW.qr_code_token <> OLD.qr_code_token 
       OR NEW.keperluan <> OLD.keperluan 
       OR NEW.nama_pemohon <> OLD.nama_pemohon 
       OR NEW.nik_pemohon <> OLD.nik_pemohon THEN
      RAISE EXCEPTION 'Keamanan Integritas: Surat pengantar yang telah disetujui Ketua RT bersifat sah/resmi dan tidak dapat diubah isinya.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_modifying_disetujui_surat ON public.surat_pengantar;
CREATE TRIGGER trg_prevent_modifying_disetujui_surat
  BEFORE UPDATE ON public.surat_pengantar
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_prevent_modifying_disetujui_surat();


-- =========================================================================
-- 4. PENGAMANAN STORAGE BUKTI BAYAR & DOKUMEN (PRIVAT & RLS KETAT)
-- =========================================================================

-- Ubah bucket bukti-pembayaran dan documents menjadi privat (public = false)
UPDATE storage.buckets
SET public = false
WHERE id IN ('bukti-pembayaran', 'documents');

-- Tambahkan bucket documents jika belum ada
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'documents',
  'documents',
  false,
  10485760, -- 10MB limit
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = 10485760;

-- Hapus policy akses publik terbuka lama & pastikan idempoten
DROP POLICY IF EXISTS "Allow public and authenticated to view payment proofs" ON storage.objects;
DROP POLICY IF EXISTS "Allow authenticated users to upload payment proofs" ON storage.objects;
DROP POLICY IF EXISTS "Allow owner and pengurus to view payment proofs" ON storage.objects;
DROP POLICY IF EXISTS "Allow pengurus to manage payment proofs" ON storage.objects;
DROP POLICY IF EXISTS "Allow authenticated users to upload private documents" ON storage.objects;
DROP POLICY IF EXISTS "Allow owner and pengurus to view private documents" ON storage.objects;
DROP POLICY IF EXISTS "Allow owner and pengurus to delete private documents" ON storage.objects;

-- Storage Policy: Unggah Bukti Pembayaran (Hanya user terautentikasi ke subfolder milik akun / KK)
CREATE POLICY "Allow authenticated users to upload payment proofs"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'bukti-pembayaran' AND (
      (storage.foldername(name))[1] = auth.uid()::text OR
      public.is_pengurus()
    )
  );

-- Storage Policy: Baca Bukti Pembayaran (Hanya pemilik folder akun / KK atau Pengurus)
CREATE POLICY "Allow owner and pengurus to view payment proofs"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'bukti-pembayaran' AND (
      public.is_pengurus() OR
      (storage.foldername(name))[1] = auth.uid()::text
    )
  );

-- Storage Policy: Pengelolaan Bukti Pembayaran oleh Pengurus
CREATE POLICY "Allow pengurus to manage payment proofs"
  ON storage.objects FOR ALL
  TO authenticated
  USING (
    bucket_id = 'bukti-pembayaran' AND public.is_pengurus()
  );

-- Storage Policy: Unggah Dokumen Privat ('documents': KK, KTP, Surat, Aduan, Pengumuman)
CREATE POLICY "Allow authenticated users to upload private documents"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'documents' AND (
      (storage.foldername(name))[1] = auth.uid()::text OR
      public.is_pengurus()
    )
  );

-- Storage Policy: Baca Dokumen Privat ('documents': Hanya pemilik atau Pengurus via Signed URL)
CREATE POLICY "Allow owner and pengurus to view private documents"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'documents' AND (
      public.is_pengurus() OR
      (storage.foldername(name))[1] = auth.uid()::text
    )
  );

-- Storage Policy: Hapus Dokumen Privat ('documents')
CREATE POLICY "Allow owner and pengurus to delete private documents"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'documents' AND (
      public.is_pengurus() OR
      (storage.foldername(name))[1] = auth.uid()::text
    )
  );


-- =========================================================================
-- 5. RPC KEAMANAN ENDPOINT PUBLIK VERIFIKASI QR DOKUMEN & KUITANSI
-- =========================================================================

CREATE OR REPLACE FUNCTION public.verify_document_by_code(p_kode TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_clean_code TEXT := trim(p_kode);
  v_uuid_candidate UUID := NULL;
  v_result JSONB := NULL;
  v_surat RECORD;
  v_iuran RECORD;
  v_masked_nik TEXT;
BEGIN
  IF v_clean_code IS NULL OR length(v_clean_code) < 3 THEN
    RETURN jsonb_build_object(
      'found', false,
      'tipe', 'unknown',
      'message', 'Kode verifikasi tidak valid atau terlalu pendek.'
    );
  END IF;

  -- 1. Cari pada tabel surat_pengantar
  SELECT 
    s.id,
    s.nomor_surat,
    s.jenis_surat,
    s.nama_pemohon,
    s.nik_pemohon,
    s.nomor_kk,
    s.keperluan,
    s.status,
    s.approved_at,
    s.approved_by,
    s.qr_code_token,
    s.kode_verifikasi,
    s.rt,
    s.rw
  INTO v_surat
  FROM public.surat_pengantar s
  WHERE s.qr_code_token = v_clean_code
     OR s.kode_verifikasi = v_clean_code
     OR ('srt-' || s.id::text) = v_clean_code
     OR s.nomor_surat = v_clean_code
     OR s.id::text = v_clean_code
  LIMIT 1;

  IF FOUND THEN
    -- Samarkan NIK: 320101******0005
    IF length(v_surat.nik_pemohon) = 16 THEN
      v_masked_nik := substring(v_surat.nik_pemohon FROM 1 FOR 6) || '******' || substring(v_surat.nik_pemohon FROM 13 FOR 4);
    ELSE
      v_masked_nik := '**************';
    END IF;

    RETURN jsonb_build_object(
      'found', true,
      'tipe', 'surat',
      'status_sah', CASE WHEN v_surat.status = 'disetujui_rt' THEN 'SAH' ELSE 'BELUM_SAH' END,
      'nomor_dokumen', COALESCE(v_surat.nomor_surat, 'Draft / Belum Diterbitkan'),
      'jenis_dokumen', v_surat.jenis_surat,
      'nama_terkait', v_surat.nama_pemohon,
      'nik_tersamarkan', v_masked_nik,
      'rincian', v_surat.keperluan,
      'nominal', 0,
      'tanggal_pengesahan', v_surat.approved_at,
      'petugas_pengesah', 'Ketua RT ' || COALESCE(v_surat.rt, '006') || ' / RW ' || COALESCE(v_surat.rw, '003'),
      'lingkungan', 'RT 006 / RW 003, Desa Munjul',
      'keterangan', 'Dokumen Surat Pengantar Resmi terdaftar dalam pangkalan data RT 006 / RW 003 Desa Munjul.'
    );
  END IF;

  -- 2. Cari pada tabel iuran_warga (Kuitansi)
  SELECT 
    i.id,
    i.nomor_kk,
    i.nama_kepala_keluarga,
    i.blok_rumah,
    i.periode,
    i.periode_bulan,
    i.jenis_iuran,
    i.nominal_pokok,
    i.denda,
    i.kode_unik,
    COALESCE(i.total_transfer, i.nominal) AS total_nominal,
    i.status,
    i.verified_at,
    i.verified_by,
    i.kode_verifikasi,
    p.nik
  INTO v_iuran
  FROM public.iuran_warga i
  LEFT JOIN public.profiles p ON p.nomor_kk = i.nomor_kk AND p.role = 'warga'
  WHERE i.kode_verifikasi = v_clean_code
     OR ('kwt-' || i.id::text) = v_clean_code
     OR ('kwt-' || substring(i.id::text FROM 1 FOR 8)) = v_clean_code
     OR i.id::text = v_clean_code
  LIMIT 1;

  IF FOUND THEN
    IF v_iuran.nik IS NOT NULL AND length(v_iuran.nik) = 16 THEN
      v_masked_nik := substring(v_iuran.nik FROM 1 FOR 6) || '******' || substring(v_iuran.nik FROM 13 FOR 4);
    ELSE
      v_masked_nik := '**************';
    END IF;

    RETURN jsonb_build_object(
      'found', true,
      'tipe', 'kuitansi',
      'status_sah', CASE WHEN lower(v_iuran.status) = 'lunas' THEN 'LUNAS' ELSE 'BELUM_LUNAS' END,
      'nomor_dokumen', COALESCE(v_iuran.kode_verifikasi, 'KWT-' || substring(v_iuran.id::text FROM 1 FOR 8)),
      'jenis_dokumen', COALESCE(v_iuran.jenis_iuran, 'Iuran Sampah & Lingkungan'),
      'nama_terkait', v_iuran.nama_kepala_keluarga,
      'nik_tersamarkan', v_masked_nik,
      'rincian', 'Periode ' || COALESCE(v_iuran.periode_bulan, v_iuran.periode) || ' (Blok ' || COALESCE(v_iuran.blok_rumah, '-') || ')',
      'nominal', v_iuran.total_nominal,
      'tanggal_pengesahan', v_iuran.verified_at,
      'petugas_pengesah', 'Bendahara RT 006 / RW 003 Desa Munjul',
      'lingkungan', 'RT 006 / RW 003, Desa Munjul',
      'keterangan', 'Kuitansi Digital Resmi iuran lingkungan tercatat sah dan lunas.'
    );
  END IF;

  -- 3. Jika tidak ditemukan sama sekali
  RETURN jsonb_build_object(
    'found', false,
    'tipe', 'unknown',
    'status_sah', 'TIDAK_VALID',
    'message', 'Kode dokumen "' || v_clean_code || '" tidak ditemukan dalam pangkalan data resmi RT 006 / RW 003 Desa Munjul atau dokumen belum disahkan oleh pengurus lingkungan.'
  );
END;
$$;

-- Berikan izin akses eksekusi RPC publik (anon dan authenticated)
GRANT EXECUTE ON FUNCTION public.verify_document_by_code(TEXT) TO anon, authenticated;
