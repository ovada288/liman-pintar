-- ==============================================================================
-- LIMAN PINTAR (Sistem Informasi & Pelayanan Lingkungan RT/RW)
-- Production PostgreSQL Database Migration & Security Schema
-- Designed & Engineered by Programmer: Ovada Dharma Yudha
-- Version: 1.0.0 (Production Migration)
-- ==============================================================================

-- 1. EXTENSIONS
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 2. CUSTOM TYPES / ENUMS
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'user_role') THEN
    CREATE TYPE user_role AS ENUM ('ketua_rt', 'ketua_rw', 'sekretaris', 'bendahara', 'warga', 'admin');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'status_surat') THEN
    CREATE TYPE status_surat AS ENUM ('menunggu_rt', 'disetujui_rt', 'ditolak_rt', 'selesai');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'tipe_kas') THEN
    CREATE TYPE tipe_kas AS ENUM ('masuk', 'keluar');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'status_iuran') THEN
    CREATE TYPE status_iuran AS ENUM ('lunas', 'belum_lunas', 'menunggak', 'menunggu_verifikasi', 'ditolak');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'status_aduan') THEN
    CREATE TYPE status_aduan AS ENUM ('baru', 'diproses', 'selesai', 'ditolak');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'prioritas_pengumuman') THEN
    CREATE TYPE prioritas_pengumuman AS ENUM ('rendah', 'sedang', 'tinggi');
  END IF;
END $$;

-- 3. TABLES DEFINITION

-- 3.1 Kartu Keluarga (KK)
CREATE TABLE IF NOT EXISTS public.kartu_keluarga (
  nomor_kk CHAR(16) PRIMARY KEY,
  kepala_keluarga VARCHAR(255) NOT NULL,
  alamat TEXT NOT NULL,
  rt VARCHAR(5) NOT NULL DEFAULT '002',
  rw VARCHAR(5) NOT NULL DEFAULT '005',
  kode_pos VARCHAR(10) DEFAULT '60111',
  status_hunian VARCHAR(50) NOT NULL DEFAULT 'Tetap', -- 'Tetap', 'Kontrak', 'Kos'
  scan_kk_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 3.2 Warga / Penduduk
CREATE TABLE IF NOT EXISTS public.warga (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nomor_kk CHAR(16) NOT NULL REFERENCES public.kartu_keluarga(nomor_kk) ON UPDATE CASCADE ON DELETE RESTRICT,
  nik CHAR(16) UNIQUE NOT NULL,
  nama_lengkap VARCHAR(255) NOT NULL,
  hubungan_keluarga VARCHAR(50) NOT NULL, -- 'Kepala Keluarga', 'Istri', 'Anak', 'Orang Tua', 'Famili Lain'
  tempat_lahir VARCHAR(100),
  tanggal_lahir DATE,
  jenis_kelamin VARCHAR(20) NOT NULL, -- 'Laki-laki', 'Perempuan'
  agama VARCHAR(30) DEFAULT 'Islam',
  pekerjaan VARCHAR(100),
  status_kawin VARCHAR(30) DEFAULT 'Belum Kawin',
  no_telepon VARCHAR(20),
  foto_ktp_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 3.3 User Profiles (Extends auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  nik CHAR(16) UNIQUE REFERENCES public.warga(nik) ON UPDATE CASCADE,
  nomor_kk CHAR(16) REFERENCES public.kartu_keluarga(nomor_kk) ON UPDATE CASCADE,
  nama_lengkap VARCHAR(255) NOT NULL,
  role user_role NOT NULL DEFAULT 'warga',
  rt VARCHAR(5) NOT NULL DEFAULT '002',
  rw VARCHAR(5) NOT NULL DEFAULT '005',
  alamat_blok VARCHAR(100),
  no_wa VARCHAR(20),
  status_verifikasi VARCHAR(30) NOT NULL DEFAULT 'menunggu_verifikasi', -- 'menunggu_verifikasi', 'terverifikasi', 'ditolak'
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 3.4 Surat Pengantar RT/RW
CREATE TABLE IF NOT EXISTS public.surat_pengantar (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nomor_surat VARCHAR(100) UNIQUE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  warga_id UUID REFERENCES public.warga(id) ON DELETE RESTRICT,
  nama_pemohon VARCHAR(255) NOT NULL,
  nik_pemohon CHAR(16) NOT NULL,
  nomor_kk CHAR(16) NOT NULL,
  alamat_pemohon TEXT,
  rt VARCHAR(5) NOT NULL DEFAULT '002',
  rw VARCHAR(5) NOT NULL DEFAULT '005',
  jenis_surat VARCHAR(100) NOT NULL,
  keperluan TEXT NOT NULL,
  status status_surat NOT NULL DEFAULT 'menunggu_rt',
  dokumen_syarat_url TEXT,
  qr_code_token VARCHAR(64) UNIQUE,
  catatan_penolakan TEXT,
  approved_by UUID REFERENCES public.profiles(id),
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- Sequence for Surat Pengantar Numbering
CREATE SEQUENCE IF NOT EXISTS public.seq_surat_pengantar_rt START WITH 1 INCREMENT BY 1;

-- 3.5 Kas Lingkungan (Buku Kas Umum)
CREATE TABLE IF NOT EXISTS public.kas_lingkungan (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tanggal DATE NOT NULL DEFAULT CURRENT_DATE,
  kategori VARCHAR(100) NOT NULL,
  tipe tipe_kas NOT NULL,
  nominal BIGINT NOT NULL CHECK (nominal > 0),
  keterangan TEXT NOT NULL,
  bukti_url TEXT,
  created_by UUID REFERENCES public.profiles(id),
  rt VARCHAR(5) NOT NULL DEFAULT '002',
  rw VARCHAR(5) NOT NULL DEFAULT '005',
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 3.6 Iuran Warga Bulanan (Iuran Sampah & Iuran Lingkungan)
CREATE TABLE IF NOT EXISTS public.iuran_warga (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nomor_kk CHAR(16) NOT NULL REFERENCES public.kartu_keluarga(nomor_kk) ON UPDATE CASCADE ON DELETE RESTRICT,
  nama_kepala_keluarga VARCHAR(255) NOT NULL,
  blok_rumah VARCHAR(50) NOT NULL,
  periode VARCHAR(50) NOT NULL, -- e.g. 'November 2026'
  periode_bulan VARCHAR(50),    -- e.g. '2026-11'
  jenis_iuran VARCHAR(100) NOT NULL DEFAULT 'Iuran Sampah',
  nominal_pokok BIGINT NOT NULL DEFAULT 20000 CHECK (nominal_pokok >= 0),
  denda BIGINT NOT NULL DEFAULT 0 CHECK (denda >= 0),
  nominal BIGINT NOT NULL DEFAULT 20000 CHECK (nominal >= 0), -- total = pokok + denda
  kode_unik INT, -- 3 digit unik 101-999
  total_transfer BIGINT, -- pokok + denda + kode_unik
  nama_pengirim VARCHAR(255),
  status VARCHAR(50) NOT NULL DEFAULT 'belum_lunas', -- 'belum_lunas', 'menunggak', 'menunggu_verifikasi', 'lunas', 'ditolak'
  tanggal_bayar TIMESTAMPTZ,
  metode_bayar VARCHAR(50) DEFAULT 'Transfer Bank', -- 'Tunai', 'Transfer Bank', 'Transfer QRIS'
  bukti_bayar_url TEXT,
  catatan_penolakan TEXT,
  petugas_id UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  UNIQUE(nomor_kk, periode)
);

-- 3.7 Laporan & Aduan Warga
CREATE TABLE IF NOT EXISTS public.aduan_warga (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  nama_pelapor VARCHAR(255) NOT NULL,
  blok_pelapor VARCHAR(50),
  kategori VARCHAR(100) NOT NULL, -- 'Infrastruktur & Jalan', 'Keamanan & Ketertiban', 'Kebersihan & Sampah', dll.
  judul VARCHAR(255) NOT NULL,
  lokasi VARCHAR(255) NOT NULL,
  deskripsi TEXT NOT NULL,
  foto_url TEXT,
  status status_aduan NOT NULL DEFAULT 'baru',
  tanggapan_pengurus TEXT,
  ditanggapi_oleh UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 3.8 Papan Pengumuman & Agenda
CREATE TABLE IF NOT EXISTS public.pengumuman (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  judul VARCHAR(255) NOT NULL,
  isi TEXT NOT NULL,
  kategori VARCHAR(100) NOT NULL,
  prioritas prioritas_pengumuman NOT NULL DEFAULT 'sedang',
  tanggal_kegiatan DATE,
  lokasi_kegiatan VARCHAR(255),
  penulis_id UUID REFERENCES public.profiles(id),
  penulis_nama VARCHAR(255) NOT NULL DEFAULT 'Pengurus RT 02 / RW 05',
  banner_url TEXT,
  rt VARCHAR(5) NOT NULL DEFAULT '002',
  rw VARCHAR(5) NOT NULL DEFAULT '005',
  is_published BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 3.9 Audit Logs (Immutable Security Log)
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID,
  role VARCHAR(50),
  action VARCHAR(100) NOT NULL,
  target_table VARCHAR(100) NOT NULL,
  target_id VARCHAR(100),
  details JSONB,
  ip_address VARCHAR(50),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 4. SECURITY & HELPER FUNCTIONS

-- Function to get current user role safely
CREATE OR REPLACE FUNCTION public.get_auth_role()
RETURNS user_role AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid();
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- Function to check if caller is RT/RW admin or official
CREATE OR REPLACE FUNCTION public.is_pengurus()
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles 
    WHERE id = auth.uid() 
      AND role IN ('ketua_rt', 'ketua_rw', 'sekretaris', 'bendahara', 'admin')
      AND status_verifikasi = 'terverifikasi'
      AND is_active = true
  );
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- Function to convert month integer to Roman numeral
CREATE OR REPLACE FUNCTION public.to_roman_month(m INT)
RETURNS TEXT AS $$
BEGIN
  RETURN CASE m
    WHEN 1 THEN 'I'
    WHEN 2 THEN 'II'
    WHEN 3 THEN 'III'
    WHEN 4 THEN 'IV'
    WHEN 5 THEN 'V'
    WHEN 6 THEN 'VI'
    WHEN 7 THEN 'VII'
    WHEN 8 THEN 'VIII'
    WHEN 9 THEN 'IX'
    WHEN 10 THEN 'X'
    WHEN 11 THEN 'XI'
    WHEN 12 THEN 'XII'
    ELSE 'I'
  END;
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- 5. TRIGGERS

-- 5.1 Auto Numbering & QR Verification Token Trigger for Surat Pengantar
CREATE OR REPLACE FUNCTION public.fn_surat_approval_trigger()
RETURNS TRIGGER AS $$
DECLARE
  v_seq INT;
  v_num_str TEXT;
  v_month_roman TEXT;
  v_year TEXT;
BEGIN
  -- When status changes to 'disetujui_rt' and nomor_surat is not yet generated
  IF NEW.status = 'disetujui_rt' AND (OLD.status IS DISTINCT FROM 'disetujui_rt' OR NEW.nomor_surat IS NULL) THEN
    SELECT nextval('public.seq_surat_pengantar_rt') INTO v_seq;
    v_month_roman := public.to_roman_month(EXTRACT(MONTH FROM CURRENT_DATE)::INT);
    v_year := EXTRACT(YEAR FROM CURRENT_DATE)::TEXT;
    
    -- Format: LP/001/RT02-RW05/XI/2026
    v_num_str := 'LP/' || LPAD(v_seq::TEXT, 3, '0') || '/RT' || NEW.rt || '-RW' || NEW.rw || '/' || v_month_roman || '/' || v_year;
    NEW.nomor_surat := v_num_str;
    
    -- Cryptographic verification token for QR Code verification
    IF NEW.qr_code_token IS NULL THEN
      NEW.qr_code_token := encode(gen_random_bytes(16), 'hex');
    END IF;
    
    NEW.approved_at := timezone('utc'::text, now());
    NEW.approved_by := COALESCE(NEW.approved_by, auth.uid());
  END IF;

  NEW.updated_at := timezone('utc'::text, now());
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_surat_approval ON public.surat_pengantar;
CREATE TRIGGER trg_surat_approval
BEFORE UPDATE ON public.surat_pengantar
FOR EACH ROW EXECUTE FUNCTION public.fn_surat_approval_trigger();

-- 5.2 Auto-create or link user profile on auth.users sign up
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
DECLARE
  v_nama TEXT;
  v_role public.user_role;
  v_status_verifikasi VARCHAR(30);
  v_raw_role TEXT;
BEGIN
  -- Safe fallback for nama_lengkap from metadata, email prefix, or default 'Warga'
  v_nama := NULLIF(TRIM(COALESCE(
    NEW.raw_user_meta_data->>'nama_lengkap',
    NEW.raw_user_meta_data->>'full_name',
    NULLIF(split_part(NEW.email, '@', 1), ''),
    'Warga'
  )), '');
  
  IF v_nama IS NULL THEN
    v_nama := 'Warga';
  END IF;

  -- Safe fallback for role with EXCEPTION handling to 'warga'::public.user_role
  v_raw_role := LOWER(TRIM(COALESCE(NEW.raw_user_meta_data->>'role', '')));
  BEGIN
    IF v_raw_role <> '' THEN
      v_role := v_raw_role::public.user_role;
    ELSE
      v_role := 'warga'::public.user_role;
    END IF;
  EXCEPTION
    WHEN OTHERS THEN
      v_role := 'warga'::public.user_role;
  END;

  -- Pengurus roles are pre-approved or verified; warga defaults strictly to 'menunggu_verifikasi'
  IF v_role IN ('ketua_rt', 'ketua_rw', 'sekretaris', 'bendahara', 'admin') THEN
    v_status_verifikasi := 'terverifikasi';
  ELSE
    v_status_verifikasi := 'menunggu_verifikasi';
  END IF;

  INSERT INTO public.profiles (id, nama_lengkap, role, rt, rw, status_verifikasi, is_active)
  VALUES (NEW.id, v_nama, v_role, '002', '005', v_status_verifikasi, true)
  ON CONFLICT (id) DO UPDATE
  SET nama_lengkap = EXCLUDED.nama_lengkap,
      role = EXCLUDED.role,
      status_verifikasi = EXCLUDED.status_verifikasi,
      updated_at = timezone('utc'::text, now());

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 5.3 Sync User Role & Verification Status to auth.users.raw_app_meta_data
-- This guarantees that Supabase JWT tokens contain verified, tamper-proof role & status_verifikasi claims in user.app_metadata
CREATE OR REPLACE FUNCTION public.sync_profile_to_app_metadata()
RETURNS TRIGGER AS $$
BEGIN
  UPDATE auth.users
  SET raw_app_meta_data = 
    COALESCE(raw_app_meta_data, '{}'::jsonb) || 
    jsonb_build_object(
      'role', NEW.role,
      'status_verifikasi', NEW.status_verifikasi,
      'rt', NEW.rt,
      'rw', NEW.rw
    )
  WHERE id = NEW.id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_sync_profile_app_metadata ON public.profiles;
CREATE TRIGGER trg_sync_profile_app_metadata
AFTER INSERT OR UPDATE OF role, status_verifikasi, rt, rw ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.sync_profile_to_app_metadata();

-- 5.4 Database-Level Column Protection: Prevent Privilege Escalation
-- Enforces that any non-ketua_rt user attempting to modify 'role' or 'status_verifikasi' via REST API is blocked at the PostgreSQL level.
CREATE OR REPLACE FUNCTION public.prevent_privilege_escalation()
RETURNS TRIGGER AS $$
DECLARE
  v_caller_role public.user_role;
  v_jwt_role TEXT;
BEGIN
  -- If neither role nor status_verifikasi is changing, allow update (e.g. resident updating no_wa, alamat_blok, etc.)
  IF NEW.role IS NOT DISTINCT FROM OLD.role AND NEW.status_verifikasi IS NOT DISTINCT FROM OLD.status_verifikasi THEN
    RETURN NEW;
  END IF;

  -- Allow internal database operations executed by service_role or superuser/trigger without active client JWT
  BEGIN
    v_jwt_role := current_setting('request.jwt.claim.role', true);
  EXCEPTION WHEN OTHERS THEN
    v_jwt_role := NULL;
  END;

  IF v_jwt_role = 'service_role' OR auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  -- For authenticated users, verify that the caller is strictly 'ketua_rt'
  SELECT role INTO v_caller_role
  FROM public.profiles
  WHERE id = auth.uid();

  IF v_caller_role IS DISTINCT FROM 'ketua_rt' THEN
    RAISE EXCEPTION 'Akses ditolak: Hanya Ketua RT yang berhak mengubah peran (role) atau status verifikasi warga.'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_prevent_privilege_escalation ON public.profiles;
CREATE TRIGGER trg_prevent_privilege_escalation
BEFORE UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.prevent_privilege_escalation();

-- 6. ENABLE ROW LEVEL SECURITY (RLS) ON ALL TABLES

ALTER TABLE public.kartu_keluarga ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.warga ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.surat_pengantar ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kas_lingkungan ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.iuran_warga ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.aduan_warga ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pengumuman ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- 7. ROW LEVEL SECURITY POLICIES

-- 7.1 Profiles Policies
CREATE POLICY "Users can view their own profile"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (id = auth.uid() OR public.is_pengurus());

CREATE POLICY "Users can update their own non-sensitive profile"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (id = auth.uid() OR public.is_pengurus())
  WITH CHECK (id = auth.uid() OR public.is_pengurus());

-- 7.2 Kartu Keluarga Policies
CREATE POLICY "Warga can view only own KK, Pengurus can view all"
  ON public.kartu_keluarga FOR SELECT
  TO authenticated
  USING (
    public.is_pengurus() 
    OR nomor_kk = (SELECT nomor_kk FROM public.profiles WHERE id = auth.uid())
  );

CREATE POLICY "Only Pengurus RT/RW can insert KK"
  ON public.kartu_keluarga FOR INSERT
  TO authenticated
  WITH CHECK (public.is_pengurus());

CREATE POLICY "Only Pengurus RT/RW can update KK"
  ON public.kartu_keluarga FOR UPDATE
  TO authenticated
  USING (public.is_pengurus())
  WITH CHECK (public.is_pengurus());

CREATE POLICY "Only Pengurus RT/RW can delete KK"
  ON public.kartu_keluarga FOR DELETE
  TO authenticated
  USING (public.is_pengurus());

-- 7.3 Warga Policies
CREATE POLICY "Warga can view only their family members, Pengurus can view all"
  ON public.warga FOR SELECT
  TO authenticated
  USING (
    public.is_pengurus()
    OR nomor_kk = (SELECT nomor_kk FROM public.profiles WHERE id = auth.uid())
  );

CREATE POLICY "Only Pengurus RT/RW can insert Warga"
  ON public.warga FOR INSERT
  TO authenticated
  WITH CHECK (public.is_pengurus());

CREATE POLICY "Only Pengurus RT/RW can update Warga"
  ON public.warga FOR UPDATE
  TO authenticated
  USING (public.is_pengurus())
  WITH CHECK (public.is_pengurus());

CREATE POLICY "Only Pengurus RT/RW can delete Warga"
  ON public.warga FOR DELETE
  TO authenticated
  USING (public.is_pengurus());

-- 7.4 Surat Pengantar Policies
CREATE POLICY "Warga can view own letters, Pengurus can view all letters"
  ON public.surat_pengantar FOR SELECT
  TO authenticated
  USING (
    public.is_pengurus()
    OR user_id = auth.uid()
  );

CREATE POLICY "Public QR verification for approved letters"
  ON public.surat_pengantar FOR SELECT
  TO anon
  USING (
    status = 'disetujui_rt' AND qr_code_token IS NOT NULL
  );

CREATE POLICY "Authenticated users can submit surat pengantar"
  ON public.surat_pengantar FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_pengurus()
    OR (
      user_id = auth.uid() 
      AND EXISTS (
        SELECT 1 FROM public.profiles 
        WHERE id = auth.uid() 
          AND status_verifikasi = 'terverifikasi' 
          AND is_active = true
      )
    )
  );

CREATE POLICY "Warga can update their pending letters, Pengurus can approve/reject"
  ON public.surat_pengantar FOR UPDATE
  TO authenticated
  USING (
    public.is_pengurus()
    OR (user_id = auth.uid() AND status = 'menunggu_rt')
  )
  WITH CHECK (
    public.is_pengurus()
    OR (user_id = auth.uid() AND status = 'menunggu_rt')
  );

-- 7.5 Kas Lingkungan Policies (Restricted to verified residents and pengurus)
DROP POLICY IF EXISTS "All authenticated users can view Kas Lingkungan" ON public.kas_lingkungan;
DROP POLICY IF EXISTS "Verified residents and pengurus can view Kas Lingkungan" ON public.kas_lingkungan;
CREATE POLICY "Verified residents and pengurus can view Kas Lingkungan"
  ON public.kas_lingkungan FOR SELECT
  TO authenticated
  USING (
    public.is_pengurus()
    OR EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid()
        AND status_verifikasi = 'terverifikasi'
        AND is_active = true
    )
  );

CREATE POLICY "Only Bendahara, Ketua RT/RW, Admin can manage Kas"
  ON public.kas_lingkungan FOR ALL
  TO authenticated
  USING (
    public.get_auth_role() IN ('bendahara', 'ketua_rt', 'ketua_rw', 'admin')
  )
  WITH CHECK (
    public.get_auth_role() IN ('bendahara', 'ketua_rt', 'ketua_rw', 'admin')
  );

-- 7.6 Iuran Warga Policies
DROP POLICY IF EXISTS "Warga can view own KK dues, Pengurus can view all" ON public.iuran_warga;
DROP POLICY IF EXISTS "Verified warga can view own KK dues, Pengurus can view all" ON public.iuran_warga;
CREATE POLICY "Verified warga can view own KK dues, Pengurus can view all"
  ON public.iuran_warga FOR SELECT
  TO authenticated
  USING (
    public.is_pengurus()
    OR (
      nomor_kk = (
        SELECT nomor_kk FROM public.profiles
        WHERE id = auth.uid()
          AND status_verifikasi = 'terverifikasi'
          AND is_active = true
      )
    )
  );

CREATE POLICY "Only Bendahara, Ketua RT/RW, Admin can manage Iuran"
  ON public.iuran_warga FOR ALL
  TO authenticated
  USING (
    public.get_auth_role() IN ('bendahara', 'ketua_rt', 'ketua_rw', 'admin')
  )
  WITH CHECK (
    public.get_auth_role() IN ('bendahara', 'ketua_rt', 'ketua_rw', 'admin')
  );

-- 7.7 Aduan Warga Policies
CREATE POLICY "All authenticated users can view community complaints"
  ON public.aduan_warga FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Authenticated users can submit complaints"
  ON public.aduan_warga FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "Owner can edit pending, Pengurus can update status and response"
  ON public.aduan_warga FOR UPDATE
  TO authenticated
  USING (
    public.is_pengurus()
    OR (user_id = auth.uid() AND status = 'baru')
  )
  WITH CHECK (
    public.is_pengurus()
    OR (user_id = auth.uid() AND status = 'baru')
  );

-- 7.8 Pengumuman Policies
CREATE POLICY "All authenticated users can view published announcements"
  ON public.pengumuman FOR SELECT
  TO authenticated
  USING (is_published = true OR public.is_pengurus());

CREATE POLICY "Only Pengurus RT/RW can manage announcements"
  ON public.pengumuman FOR ALL
  TO authenticated
  USING (public.is_pengurus())
  WITH CHECK (public.is_pengurus());

-- 7.9 Audit Logs Policies (Strict Immobility)
CREATE POLICY "Only Ketua RT/RW and Admin can view audit logs"
  ON public.audit_logs FOR SELECT
  TO authenticated
  USING (public.get_auth_role() IN ('ketua_rt', 'ketua_rw', 'admin'));

CREATE POLICY "System and Pengurus can insert audit logs"
  ON public.audit_logs FOR INSERT
  TO authenticated
  WITH CHECK (true);

-- 8. PRIVATE STORAGE BUCKET: dokumen-warga
-- Ensures bucket exists and is private (public = false) with 5MB max size limit
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'dokumen-warga',
  'dokumen-warga',
  false,
  5242880, -- 5MB limit
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = 5242880;

-- Storage RLS on storage.objects
CREATE POLICY "Allow authenticated users to upload to their folder"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'dokumen-warga'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.is_pengurus()
    )
  );

CREATE POLICY "Allow users and pengurus to view authorized documents via signed url"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'dokumen-warga'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.is_pengurus()
    )
  );

CREATE POLICY "Allow owner and pengurus to delete documents"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'dokumen-warga'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.is_pengurus()
    )
  );

-- 9. STORAGE BUCKET: bukti-pembayaran (Iuran Sampah & Bukti Transfer)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'bukti-pembayaran',
  'bukti-pembayaran',
  true,
  5242880, -- 5MB limit
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE
SET public = true,
    file_size_limit = 5242880,
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp'];

CREATE POLICY "Allow authenticated users to upload payment proofs"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'bukti-pembayaran');

CREATE POLICY "Allow public and authenticated to view payment proofs"
  ON storage.objects FOR SELECT
  TO public
  USING (bucket_id = 'bukti-pembayaran');

-- ============================================================================
-- 10. BRUTE-FORCE PROTECTION & 5-HOUR ACCOUNT LOCKOUT SYSTEM
-- ============================================================================

-- Table to track failed authentication attempts and temporary lockouts
CREATE TABLE IF NOT EXISTS public.login_lockouts (
  identifier TEXT PRIMARY KEY, -- Normalized email or 16-digit NIK
  user_id UUID NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  failed_attempts INT NOT NULL DEFAULT 0,
  locked_until TIMESTAMPTZ NULL,
  last_attempt_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Enable Row Level Security (RLS)
ALTER TABLE public.login_lockouts ENABLE ROW LEVEL SECURITY;

-- Deny direct client queries: only SECURITY DEFINER RPCs or service role can access
DROP POLICY IF EXISTS "Deny direct client access to login_lockouts" ON public.login_lockouts;
CREATE POLICY "Deny direct client access to login_lockouts"
  ON public.login_lockouts
  FOR ALL
  TO public
  USING (false);

-- RPC 1: Check if an account identifier is currently locked (Cross-Identifier Email vs NIK)
CREATE OR REPLACE FUNCTION public.check_login_lockout(p_identifier text)
RETURNS TABLE (
  is_locked boolean,
  locked_until timestamptz,
  failed_attempts int,
  attempts_remaining int
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_norm_id text := lower(trim(p_identifier));
  v_user_id uuid := NULL;
  v_user_email text := NULL;
  v_user_nik text := NULL;
  v_record public.login_lockouts%ROWTYPE;
BEGIN
  -- 1. Resolve user ID, primary email, and NIK to link cross-identifiers
  SELECT u.id, lower(u.email), p.nik
  INTO v_user_id, v_user_email, v_user_nik
  FROM auth.users u
  LEFT JOIN public.profiles p ON p.id = u.id
  WHERE lower(u.email) = v_norm_id 
     OR (p.nik IS NOT NULL AND p.nik = v_norm_id)
     OR lower(u.email) = v_norm_id || '@limanpintar.id'
  LIMIT 1;

  -- 2. Check for active lock on identifier, user_id, email, or nik (prioritize active locks)
  SELECT * INTO v_record 
  FROM public.login_lockouts 
  WHERE identifier = v_norm_id 
     OR (v_user_id IS NOT NULL AND user_id = v_user_id)
     OR (v_user_email IS NOT NULL AND identifier = v_user_email)
     OR (v_user_nik IS NOT NULL AND identifier = v_user_nik)
  ORDER BY 
    CASE WHEN locked_until IS NOT NULL AND locked_until > now() THEN 1 ELSE 2 END,
    failed_attempts DESC
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN QUERY SELECT false, NULL::timestamptz, 0, 5;
    RETURN;
  END IF;

  -- If lock expired, automatically reset across linked identifiers
  IF v_record.locked_until IS NOT NULL AND v_record.locked_until <= now() THEN
    UPDATE public.login_lockouts
    SET failed_attempts = 0, locked_until = NULL, last_attempt_at = now()
    WHERE identifier = v_norm_id 
       OR (v_user_id IS NOT NULL AND user_id = v_user_id)
       OR (v_user_email IS NOT NULL AND identifier = v_user_email)
       OR (v_user_nik IS NOT NULL AND identifier = v_user_nik);

    RETURN QUERY SELECT false, NULL::timestamptz, 0, 5;
    RETURN;
  END IF;

  -- If currently locked
  IF v_record.locked_until IS NOT NULL AND v_record.locked_until > now() THEN
    RETURN QUERY SELECT true, v_record.locked_until, v_record.failed_attempts, 0;
    RETURN;
  END IF;

  -- Not locked, return remaining attempts out of 5
  RETURN QUERY SELECT 
    false, 
    NULL::timestamptz, 
    v_record.failed_attempts, 
    GREATEST(0, 5 - v_record.failed_attempts);
END;
$$;

-- RPC 2: Record a failed login attempt; locks for 5 hours upon 5th failure across both Email & NIK
CREATE OR REPLACE FUNCTION public.record_failed_login(p_identifier text)
RETURNS TABLE (
  just_locked boolean,
  user_email text,
  user_name text,
  locked_until timestamptz,
  attempts_remaining int
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_norm_id text := lower(trim(p_identifier));
  v_attempts int := 0;
  v_locked_until timestamptz := NULL;
  v_just_locked boolean := false;
  v_user_email text := NULL;
  v_user_name text := NULL;
  v_user_nik text := NULL;
  v_user_id uuid := NULL;
  v_existing public.login_lockouts%ROWTYPE;
BEGIN
  -- 1. Lookup user email, resident name & NIK
  SELECT u.id, lower(u.email), COALESCE(p.nama_lengkap, u.raw_user_meta_data->>'nama_lengkap', 'Warga LIMAN PINTAR'), p.nik
  INTO v_user_id, v_user_email, v_user_name, v_user_nik
  FROM auth.users u
  LEFT JOIN public.profiles p ON p.id = u.id
  WHERE lower(u.email) = v_norm_id 
     OR (p.nik IS NOT NULL AND p.nik = v_norm_id)
     OR lower(u.email) = v_norm_id || '@limanpintar.id'
  LIMIT 1;

  -- 2. Check if already actively locked across any linked identifier
  SELECT * INTO v_existing 
  FROM public.login_lockouts 
  WHERE identifier = v_norm_id 
     OR (v_user_id IS NOT NULL AND user_id = v_user_id)
     OR (v_user_email IS NOT NULL AND identifier = v_user_email)
     OR (v_user_nik IS NOT NULL AND identifier = v_user_nik)
  ORDER BY 
    CASE WHEN locked_until IS NOT NULL AND locked_until > now() THEN 1 ELSE 2 END,
    failed_attempts DESC
  LIMIT 1;

  IF v_existing.locked_until IS NOT NULL AND v_existing.locked_until > now() THEN
    -- Account is already actively locked. DO NOT overwrite locked_until or extend duration.
    RETURN QUERY SELECT 
      false,
      COALESCE(v_user_email, v_norm_id),
      COALESCE(v_user_name, 'Warga Lingkungan'),
      v_existing.locked_until,
      0;
    RETURN;
  END IF;

  -- 3. If a previous lock has expired, reset failed_attempts before counting
  IF v_existing.locked_until IS NOT NULL AND v_existing.locked_until <= now() THEN
    UPDATE public.login_lockouts
    SET failed_attempts = 0, locked_until = NULL
    WHERE identifier = v_norm_id 
       OR (v_user_id IS NOT NULL AND user_id = v_user_id)
       OR (v_user_email IS NOT NULL AND identifier = v_user_email)
       OR (v_user_nik IS NOT NULL AND identifier = v_user_nik);
    v_existing.failed_attempts := 0;
  END IF;

  -- 4. Upsert failure counter on primary identifier
  INSERT INTO public.login_lockouts (identifier, user_id, failed_attempts, last_attempt_at)
  VALUES (v_norm_id, v_user_id, 1, now())
  ON CONFLICT (identifier) DO UPDATE
  SET failed_attempts = public.login_lockouts.failed_attempts + 1,
      last_attempt_at = now(),
      user_id = COALESCE(public.login_lockouts.user_id, EXCLUDED.user_id)
  RETURNING public.login_lockouts.failed_attempts INTO v_attempts;

  -- Sync failed_attempts with existing max
  IF v_existing.failed_attempts IS NOT NULL AND v_existing.failed_attempts >= v_attempts THEN
    v_attempts := v_existing.failed_attempts + 1;
    UPDATE public.login_lockouts
    SET failed_attempts = v_attempts
    WHERE identifier = v_norm_id;
  END IF;

  -- 5. Check if 5-attempt threshold reached
  IF v_attempts >= 5 THEN
    v_locked_until := now() + interval '5 hours';
    v_just_locked := true;

    -- Lock primary identifier
    UPDATE public.login_lockouts
    SET locked_until = v_locked_until, failed_attempts = v_attempts
    WHERE identifier = v_norm_id;

    -- Cross-lock linked email if different
    IF v_user_email IS NOT NULL AND v_user_email <> v_norm_id THEN
      INSERT INTO public.login_lockouts (identifier, user_id, failed_attempts, locked_until, last_attempt_at)
      VALUES (v_user_email, v_user_id, v_attempts, v_locked_until, now())
      ON CONFLICT (identifier) DO UPDATE
      SET locked_until = v_locked_until,
          failed_attempts = v_attempts,
          last_attempt_at = now(),
          user_id = COALESCE(public.login_lockouts.user_id, EXCLUDED.user_id);
    END IF;

    -- Cross-lock linked NIK if different
    IF v_user_nik IS NOT NULL AND v_user_nik <> v_norm_id THEN
      INSERT INTO public.login_lockouts (identifier, user_id, failed_attempts, locked_until, last_attempt_at)
      VALUES (v_user_nik, v_user_id, v_attempts, v_locked_until, now())
      ON CONFLICT (identifier) DO UPDATE
      SET locked_until = v_locked_until,
          failed_attempts = v_attempts,
          last_attempt_at = now(),
          user_id = COALESCE(public.login_lockouts.user_id, EXCLUDED.user_id);
    END IF;

    -- Audit log lockout event
    INSERT INTO public.audit_logs (user_id, role, action, target_table, target_id)
    VALUES (
      v_user_id,
      'system',
      'ACCOUNT_LOCKED_5_HOURS',
      'login_lockouts',
      v_norm_id
    );
  END IF;

  RETURN QUERY SELECT 
    v_just_locked,
    COALESCE(v_user_email, v_norm_id),
    COALESCE(v_user_name, 'Warga Lingkungan'),
    v_locked_until,
    GREATEST(0, 5 - v_attempts);
END;
$$;

-- RPC 3: Reset login lockout upon successful authentication or password reset across linked identifiers
CREATE OR REPLACE FUNCTION public.reset_login_lockout(p_identifier text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_norm_id text := lower(trim(p_identifier));
  v_user_id uuid := NULL;
  v_user_email text := NULL;
  v_user_nik text := NULL;
BEGIN
  -- Resolve linked identifiers
  SELECT u.id, lower(u.email), p.nik
  INTO v_user_id, v_user_email, v_user_nik
  FROM auth.users u
  LEFT JOIN public.profiles p ON p.id = u.id
  WHERE lower(u.email) = v_norm_id 
     OR (p.nik IS NOT NULL AND p.nik = v_norm_id)
     OR lower(u.email) = v_norm_id || '@limanpintar.id'
  LIMIT 1;

  UPDATE public.login_lockouts
  SET failed_attempts = 0,
      locked_until = NULL,
      last_attempt_at = now()
  WHERE identifier = v_norm_id
     OR (v_user_id IS NOT NULL AND user_id = v_user_id)
     OR (v_user_email IS NOT NULL AND identifier = v_user_email)
     OR (v_user_nik IS NOT NULL AND identifier = v_user_nik);
END;
$$;

-- RPC 4: Admin manual unlock for Ketua RT / Ketua RW / Sekretaris across linked identifiers
CREATE OR REPLACE FUNCTION public.admin_unlock_resident_account(p_identifier text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_caller_role text := public.get_user_role();
  v_norm_id text := lower(trim(p_identifier));
  v_user_id uuid := NULL;
  v_user_email text := NULL;
  v_user_nik text := NULL;
BEGIN
  -- Strict authority check
  IF v_caller_role NOT IN ('ketua_rt', 'ketua_rw', 'sekretaris') THEN
    RAISE EXCEPTION 'Akses ditolak: Hanya Ketua RT/RW atau Sekretaris yang dapat membuka kunci akun warga.';
  END IF;

  -- Resolve linked identifiers
  SELECT u.id, lower(u.email), p.nik
  INTO v_user_id, v_user_email, v_user_nik
  FROM auth.users u
  LEFT JOIN public.profiles p ON p.id = u.id
  WHERE lower(u.email) = v_norm_id 
     OR (p.nik IS NOT NULL AND p.nik = v_norm_id)
     OR lower(u.email) = v_norm_id || '@limanpintar.id'
  LIMIT 1;

  UPDATE public.login_lockouts
  SET failed_attempts = 0,
      locked_until = NULL,
      last_attempt_at = now()
  WHERE identifier = v_norm_id
     OR (v_user_id IS NOT NULL AND user_id = v_user_id)
     OR (v_user_email IS NOT NULL AND identifier = v_user_email)
     OR (v_user_nik IS NOT NULL AND identifier = v_user_nik);

  -- Audit log admin unlock
  INSERT INTO public.audit_logs (user_id, role, action, target_table, target_id)
  VALUES (
    auth.uid(),
    v_caller_role,
    'ADMIN_UNLOCK_RESIDENT_ACCOUNT',
    'login_lockouts',
    v_norm_id
  );

  RETURN true;
END;
$$;

-- Grant execution permissions on RPC functions
GRANT EXECUTE ON FUNCTION public.check_login_lockout(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_failed_login(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reset_login_lockout(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_unlock_resident_account(text) TO authenticated;

