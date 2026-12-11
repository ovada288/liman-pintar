-- Migration 005: Perbaikan hasil audit keamanan
-- LIMAN PINTAR — RT 006 / RW 003, Desa Munjul
--
-- Catatan operasional:
--   * Idempotent (aman dijalankan ulang). TIDAK menghapus atau mengubah data baris.
--   * Jalankan SETELAH 001-004, SEBELUM men-deploy kode aplikasi versi baru
--     (kode baru memanggil fungsi settle_iuran / record_iuran_manual / submit_iuran_proof
--      / resolve_login_identifier yang dibuat di sini).
--   * Tinjau dulu di database staging. Skrip uji manual: supabase/tests/005_security_checks.sql
--
-- Ringkasan:
--   0. Kolom yang dipakai kode tapi belum ada di migrasi (schema drift)
--   1. Fungsi bantu + search_path aman
--   2. handle_new_user: peran TIDAK lagi dibaca dari user_metadata (bisa diisi klien)
--   3. profiles: kunci kolom identitas/wilayah/aktif
--   4. iuran_warga / kas_lingkungan: policy ketat + immutability + audit
--   5. surat_pengantar: tutup bocor anon, kunci kolom pengesahan
--   6. aduan_warga, audit_logs, pengaturan_lingkungan
--   7. RPC lockout login: hanya service_role
--   8. RPC verifikasi publik: tanpa tebakan mudah
--   9. RPC transaksi iuran atomik
--  10. Storage

-- =========================================================================
-- 0. SCHEMA DRIFT: kolom yang dipakai kode / RPC tetapi belum dibuat migrasi
-- =========================================================================
ALTER TABLE public.surat_pengantar
  ADD COLUMN IF NOT EXISTS kode_verifikasi VARCHAR(64),
  ADD COLUMN IF NOT EXISTS rejection_reason TEXT,
  ADD COLUMN IF NOT EXISTS qr_code_url TEXT;

ALTER TABLE public.iuran_warga
  ADD COLUMN IF NOT EXISTS kode_verifikasi VARCHAR(64),
  ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS verified_by UUID REFERENCES public.profiles(id);

CREATE UNIQUE INDEX IF NOT EXISTS uq_iuran_kode_verifikasi
  ON public.iuran_warga (kode_verifikasi) WHERE kode_verifikasi IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_surat_kode_verifikasi
  ON public.surat_pengantar (kode_verifikasi) WHERE kode_verifikasi IS NOT NULL;

-- =========================================================================
-- 1. FUNGSI BANTU
-- =========================================================================
CREATE OR REPLACE FUNCTION public.is_keuangan()
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid()
      AND role IN ('bendahara', 'ketua_rt', 'ketua_rw', 'admin')
      AND status_verifikasi = 'terverifikasi'
      AND is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION public.get_user_role()
RETURNS TEXT
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
  SELECT role::text FROM public.profiles WHERE id = auth.uid();
$$;

-- Fungsi SECURITY DEFINER lama tanpa search_path: kunci agar tidak bisa dibajak.
-- 'extensions' disertakan karena di Supabase pgcrypto (gen_random_bytes) ada di schema itu.
ALTER FUNCTION public.get_auth_role() SET search_path = public, extensions, pg_temp;
ALTER FUNCTION public.is_pengurus() SET search_path = public, extensions, pg_temp;
ALTER FUNCTION public.handle_new_user() SET search_path = public, extensions, pg_temp;
ALTER FUNCTION public.sync_profile_to_app_metadata() SET search_path = public, extensions, pg_temp;
ALTER FUNCTION public.prevent_privilege_escalation() SET search_path = public, extensions, pg_temp;
ALTER FUNCTION public.fn_surat_approval_trigger() SET search_path = public, extensions, pg_temp;

-- =========================================================================
-- 2. handle_new_user: peran hanya dari raw_app_meta_data (tidak bisa diisi klien)
--    raw_user_meta_data bisa diisi siapa pun saat signUp(); raw_app_meta_data hanya
--    lewat service role / dashboard. Tanpa app_metadata.role => 'warga' menunggu verifikasi.
-- =========================================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
DECLARE
  v_nama TEXT;
  v_role public.user_role := 'warga';
  v_status_verifikasi VARCHAR(30);
  v_raw_role TEXT;
BEGIN
  v_nama := NULLIF(TRIM(COALESCE(
    NEW.raw_user_meta_data->>'nama_lengkap',
    NEW.raw_user_meta_data->>'full_name',
    NULLIF(split_part(NEW.email, '@', 1), ''),
    'Warga'
  )), '');
  IF v_nama IS NULL THEN v_nama := 'Warga'; END IF;

  v_raw_role := LOWER(TRIM(COALESCE(NEW.raw_app_meta_data->>'role', '')));
  BEGIN
    IF v_raw_role <> '' THEN
      v_role := v_raw_role::public.user_role;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    v_role := 'warga';
  END;

  IF v_role IN ('ketua_rt', 'ketua_rw', 'sekretaris', 'bendahara', 'admin') THEN
    v_status_verifikasi := 'terverifikasi';
  ELSE
    v_status_verifikasi := 'menunggu_verifikasi';
  END IF;

  INSERT INTO public.profiles (id, nama_lengkap, role, rt, rw, status_verifikasi, is_active)
  VALUES (NEW.id, v_nama, v_role, '002', '005', v_status_verifikasi, true)
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions, pg_temp;

-- =========================================================================
-- 3. profiles: kunci kolom sensitif
--    role / status_verifikasi: hanya ketua_rt.
--    nomor_kk / nik / is_active / rt / rw / id: hanya pengurus terverifikasi.
--    (auth.uid() NULL = service role / proses internal: dibiarkan)
-- =========================================================================
CREATE OR REPLACE FUNCTION public.prevent_privilege_escalation()
RETURNS TRIGGER AS $$
DECLARE
  v_caller_role public.user_role;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  IF NEW.role IS DISTINCT FROM OLD.role
     OR NEW.status_verifikasi IS DISTINCT FROM OLD.status_verifikasi THEN
    SELECT role INTO v_caller_role FROM public.profiles WHERE id = auth.uid();
    IF v_caller_role IS DISTINCT FROM 'ketua_rt' THEN
      RAISE EXCEPTION 'Akses ditolak: Hanya Ketua RT yang berhak mengubah peran (role) atau status verifikasi warga.'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  IF (NEW.nomor_kk IS DISTINCT FROM OLD.nomor_kk
      OR NEW.nik IS DISTINCT FROM OLD.nik
      OR NEW.is_active IS DISTINCT FROM OLD.is_active
      OR NEW.rt IS DISTINCT FROM OLD.rt
      OR NEW.rw IS DISTINCT FROM OLD.rw
      OR NEW.id IS DISTINCT FROM OLD.id)
     AND NOT public.is_pengurus() THEN
    RAISE EXCEPTION 'Akses ditolak: NIK, Nomor KK, status aktif, dan wilayah hanya dapat diubah oleh Pengurus.'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions, pg_temp;

-- =========================================================================
-- 4. iuran_warga & kas_lingkungan
-- =========================================================================
-- Warga TIDAK boleh meng-UPDATE tagihan langsung (bisa set status='lunas').
-- Pengajuan bukti lewat RPC submit_iuran_proof() di bawah.
DROP POLICY IF EXISTS "Warga can submit payment proof for own KK" ON public.iuran_warga;

DROP POLICY IF EXISTS "Only Bendahara, Ketua RT/RW, Admin can manage Iuran" ON public.iuran_warga;
CREATE POLICY "Only Bendahara, Ketua RT/RW, Admin can manage Iuran"
  ON public.iuran_warga FOR ALL
  TO authenticated
  USING (public.is_keuangan())
  WITH CHECK (public.is_keuangan());

DROP POLICY IF EXISTS "Only Bendahara, Ketua RT/RW, Admin can manage Kas" ON public.kas_lingkungan;
CREATE POLICY "Only Bendahara, Ketua RT/RW, Admin can manage Kas"
  ON public.kas_lingkungan FOR ALL
  TO authenticated
  USING (public.is_keuangan())
  WITH CHECK (public.is_keuangan());

-- Immutability iuran lunas: null-safe + lebih banyak kolom + tidak bisa dihapus
CREATE OR REPLACE FUNCTION public.fn_prevent_modifying_lunas_iuran()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, extensions, pg_temp
AS $$
BEGIN
  IF OLD.status = 'lunas' THEN
    IF NEW.status IS DISTINCT FROM 'lunas' THEN
      RAISE EXCEPTION 'Keamanan Integritas: Tagihan iuran yang telah berstatus LUNAS tidak dapat diubah statusnya kembali.';
    END IF;
    IF NEW.nominal_pokok IS DISTINCT FROM OLD.nominal_pokok
       OR NEW.nominal IS DISTINCT FROM OLD.nominal
       OR NEW.denda IS DISTINCT FROM OLD.denda
       OR NEW.kode_unik IS DISTINCT FROM OLD.kode_unik
       OR NEW.total_transfer IS DISTINCT FROM OLD.total_transfer
       OR NEW.nomor_kk IS DISTINCT FROM OLD.nomor_kk
       OR NEW.periode IS DISTINCT FROM OLD.periode
       OR NEW.tanggal_bayar IS DISTINCT FROM OLD.tanggal_bayar
       OR NEW.metode_bayar IS DISTINCT FROM OLD.metode_bayar THEN
      RAISE EXCEPTION 'Keamanan Integritas: Nilai finansial pada transaksi iuran yang sudah LUNAS tidak dapat dimanipulasi.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.fn_prevent_deleting_lunas_iuran()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, extensions, pg_temp
AS $$
BEGIN
  IF OLD.status = 'lunas' THEN
    RAISE EXCEPTION 'Keamanan Integritas: Tagihan iuran berstatus LUNAS tidak dapat dihapus.';
  END IF;
  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_deleting_lunas_iuran ON public.iuran_warga;
CREATE TRIGGER trg_prevent_deleting_lunas_iuran
  BEFORE DELETE ON public.iuran_warga
  FOR EACH ROW EXECUTE FUNCTION public.fn_prevent_deleting_lunas_iuran();

-- Audit otomatis di level database (tidak bisa dipalsukan lewat REST)
CREATE OR REPLACE FUNCTION public.fn_audit_row_change()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_role TEXT;
  v_new JSONB := CASE WHEN TG_OP = 'DELETE' THEN NULL ELSE to_jsonb(NEW) END;
  v_old JSONB := CASE WHEN TG_OP = 'INSERT' THEN NULL ELSE to_jsonb(OLD) END;
  v_details JSONB;
BEGIN
  SELECT role::text INTO v_role FROM public.profiles WHERE id = auth.uid();

  IF TG_ARGV[0] = 'status' THEN
    v_details := jsonb_build_object('old_status', v_old->>'status', 'new_status', v_new->>'status');
  ELSE
    v_details := jsonb_build_object('old', v_old, 'new', v_new);
  END IF;

  INSERT INTO public.audit_logs (user_id, role, action, target_table, target_id, details)
  VALUES (
    auth.uid(),
    COALESCE(v_role, 'system'),
    'DB_' || TG_OP,
    TG_TABLE_NAME,
    COALESCE(v_new->>'id', v_old->>'id'),
    v_details
  );
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_kas ON public.kas_lingkungan;
CREATE TRIGGER trg_audit_kas
  AFTER INSERT OR UPDATE OR DELETE ON public.kas_lingkungan
  FOR EACH ROW EXECUTE FUNCTION public.fn_audit_row_change('full');

DROP TRIGGER IF EXISTS trg_audit_iuran ON public.iuran_warga;
CREATE TRIGGER trg_audit_iuran
  AFTER UPDATE ON public.iuran_warga
  FOR EACH ROW
  WHEN (OLD.status IS DISTINCT FROM NEW.status OR OLD.nominal IS DISTINCT FROM NEW.nominal)
  EXECUTE FUNCTION public.fn_audit_row_change('status');

DROP TRIGGER IF EXISTS trg_audit_iuran_delete ON public.iuran_warga;
CREATE TRIGGER trg_audit_iuran_delete
  AFTER DELETE ON public.iuran_warga
  FOR EACH ROW EXECUTE FUNCTION public.fn_audit_row_change('status');

DROP TRIGGER IF EXISTS trg_audit_pengaturan ON public.pengaturan_lingkungan;
CREATE TRIGGER trg_audit_pengaturan
  AFTER INSERT OR UPDATE ON public.pengaturan_lingkungan
  FOR EACH ROW EXECUTE FUNCTION public.fn_audit_row_change('full');

-- =========================================================================
-- 5. surat_pengantar
-- =========================================================================
-- Bocor data: policy anon membuka NIK, KK, alamat, token semua surat yang disetujui.
DROP POLICY IF EXISTS "Public QR verification for approved letters" ON public.surat_pengantar;

DROP POLICY IF EXISTS "Authenticated users can submit surat pengantar" ON public.surat_pengantar;
CREATE POLICY "Authenticated users can submit surat pengantar"
  ON public.surat_pengantar FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_pengurus()
    OR (
      user_id = auth.uid()
      AND status = 'menunggu_rt'
      AND nomor_surat IS NULL
      AND qr_code_token IS NULL
      AND approved_by IS NULL
      AND approved_at IS NULL
      AND kode_verifikasi IS NULL
      AND EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = auth.uid() AND status_verifikasi = 'terverifikasi' AND is_active = true
      )
    )
  );

DROP POLICY IF EXISTS "Warga can update their pending letters, Pengurus can approve/reject" ON public.surat_pengantar;
CREATE POLICY "Warga can update their pending letters, Pengurus can approve/reject"
  ON public.surat_pengantar FOR UPDATE
  TO authenticated
  USING (
    public.is_pengurus()
    OR (user_id = auth.uid() AND status = 'menunggu_rt')
  )
  WITH CHECK (
    public.is_pengurus()
    OR (
      user_id = auth.uid()
      AND status = 'menunggu_rt'
      AND nomor_surat IS NULL
      AND qr_code_token IS NULL
      AND approved_by IS NULL
      AND approved_at IS NULL
      AND kode_verifikasi IS NULL
    )
  );

CREATE OR REPLACE FUNCTION public.fn_prevent_modifying_disetujui_surat()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, extensions, pg_temp
AS $$
BEGIN
  IF OLD.status = 'disetujui_rt' THEN
    IF NEW.status NOT IN ('disetujui_rt', 'selesai') THEN
      RAISE EXCEPTION 'Keamanan Integritas: Surat pengantar yang telah disetujui tidak dapat dikembalikan atau ditolak.';
    END IF;
    IF NEW.nomor_surat IS DISTINCT FROM OLD.nomor_surat
       OR NEW.qr_code_token IS DISTINCT FROM OLD.qr_code_token
       OR NEW.keperluan IS DISTINCT FROM OLD.keperluan
       OR NEW.nama_pemohon IS DISTINCT FROM OLD.nama_pemohon
       OR NEW.nik_pemohon IS DISTINCT FROM OLD.nik_pemohon
       OR NEW.nomor_kk IS DISTINCT FROM OLD.nomor_kk
       OR NEW.jenis_surat IS DISTINCT FROM OLD.jenis_surat
       OR NEW.user_id IS DISTINCT FROM OLD.user_id
       OR NEW.approved_by IS DISTINCT FROM OLD.approved_by
       OR NEW.approved_at IS DISTINCT FROM OLD.approved_at THEN
      RAISE EXCEPTION 'Keamanan Integritas: Surat pengantar yang telah disetujui Ketua RT bersifat sah/resmi dan tidak dapat diubah isinya.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_surat ON public.surat_pengantar;
CREATE TRIGGER trg_audit_surat
  AFTER UPDATE ON public.surat_pengantar
  FOR EACH ROW
  WHEN (OLD.status IS DISTINCT FROM NEW.status)
  EXECUTE FUNCTION public.fn_audit_row_change('status');

-- =========================================================================
-- 6. aduan_warga, audit_logs, pengaturan_lingkungan
-- =========================================================================
DROP POLICY IF EXISTS "All authenticated users can view community complaints" ON public.aduan_warga;
DROP POLICY IF EXISTS "Verified users and owners can view complaints" ON public.aduan_warga;
CREATE POLICY "Verified users and owners can view complaints"
  ON public.aduan_warga FOR SELECT
  TO authenticated
  USING (
    public.is_pengurus()
    OR user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND status_verifikasi = 'terverifikasi' AND is_active = true
    )
  );

DROP POLICY IF EXISTS "Authenticated users can submit complaints" ON public.aduan_warga;
CREATE POLICY "Authenticated users can submit complaints"
  ON public.aduan_warga FOR INSERT
  TO authenticated
  WITH CHECK (user_id = auth.uid());

-- Pemilik tidak boleh menulis tanggapan resmi / mengubah status / memindah kepemilikan.
CREATE OR REPLACE FUNCTION public.fn_guard_aduan_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, extensions, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_pengurus() THEN
    IF NEW.tanggapan_pengurus IS DISTINCT FROM OLD.tanggapan_pengurus
       OR NEW.ditanggapi_oleh IS DISTINCT FROM OLD.ditanggapi_oleh
       OR NEW.status IS DISTINCT FROM OLD.status
       OR NEW.user_id IS DISTINCT FROM OLD.user_id THEN
      RAISE EXCEPTION 'Akses ditolak: tanggapan, status, dan kepemilikan aduan hanya dapat diubah Pengurus.'
        USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_aduan_update ON public.aduan_warga;
CREATE TRIGGER trg_guard_aduan_update
  BEFORE UPDATE ON public.aduan_warga
  FOR EACH ROW EXECUTE FUNCTION public.fn_guard_aduan_update();

-- audit_logs: klien tidak boleh menulis (bisa dipalsukan). Tulis lewat trigger / service role.
DROP POLICY IF EXISTS "System and Pengurus can insert audit logs" ON public.audit_logs;

-- pengaturan_lingkungan: rekening & WA tidak untuk anon; ubah hanya peran keuangan.
DROP POLICY IF EXISTS "Public and authenticated can read pengaturan_lingkungan" ON public.pengaturan_lingkungan;
DROP POLICY IF EXISTS "Authenticated can read pengaturan_lingkungan" ON public.pengaturan_lingkungan;
CREATE POLICY "Authenticated can read pengaturan_lingkungan"
  ON public.pengaturan_lingkungan FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Only Pengurus can update pengaturan_lingkungan" ON public.pengaturan_lingkungan;
DROP POLICY IF EXISTS "Only keuangan can update pengaturan_lingkungan" ON public.pengaturan_lingkungan;
CREATE POLICY "Only keuangan can update pengaturan_lingkungan"
  ON public.pengaturan_lingkungan FOR UPDATE
  TO authenticated
  USING (public.is_keuangan())
  WITH CHECK (public.is_keuangan());

-- Hilangkan nilai bawaan rekening/WA contoh agar tidak pernah tertulis diam-diam.
ALTER TABLE public.pengaturan_lingkungan
  ALTER COLUMN nama_bank DROP DEFAULT,
  ALTER COLUMN nomor_rekening DROP DEFAULT,
  ALTER COLUMN nama_pemilik_rekening DROP DEFAULT,
  ALTER COLUMN nama_bank_sekunder DROP DEFAULT,
  ALTER COLUMN nomor_rekening_sekunder DROP DEFAULT,
  ALTER COLUMN nama_pemilik_rekening_sekunder DROP DEFAULT,
  ALTER COLUMN no_wa_bendahara DROP DEFAULT,
  ALTER COLUMN no_wa_ketua_rt DROP DEFAULT;

-- Anon tidak boleh menyentuh tabel apa pun secara langsung (verifikasi publik lewat RPC).
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon;

-- =========================================================================
-- 7. RPC LOCKOUT LOGIN: hanya service_role (dipanggil dari server action)
--    Sebelumnya di-GRANT ke anon: siapa pun bisa mereset lockout, mengunci akun
--    orang lain, dan membaca email + nama lengkap lewat record_failed_login().
-- =========================================================================
-- Perbaikan bug: RETURNS TABLE(locked_until, failed_attempts, ...) bentrok dengan nama kolom tabel
-- sehingga RPC ini error "column reference is ambiguous" (kode jatuh ke fallback tabel).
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
#variable_conflict use_column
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
#variable_conflict use_column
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

REVOKE ALL ON FUNCTION public.check_login_lockout(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.record_failed_login(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.reset_login_lockout(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_login_lockout(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.record_failed_login(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.reset_login_lockout(text) TO service_role;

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
  -- auth.uid() NULL = service role (server action sudah memeriksa peran pemanggil)
  IF auth.uid() IS NOT NULL AND (
       NOT public.is_pengurus()
       OR v_caller_role NOT IN ('ketua_rt', 'ketua_rw', 'sekretaris', 'admin')
     ) THEN
    RAISE EXCEPTION 'Akses ditolak: Hanya Ketua RT/RW, Sekretaris, atau Admin yang dapat membuka kunci akun warga.';
  END IF;

  SELECT u.id, lower(u.email), p.nik
  INTO v_user_id, v_user_email, v_user_nik
  FROM auth.users u
  LEFT JOIN public.profiles p ON p.id = u.id
  WHERE lower(u.email) = v_norm_id
     OR (p.nik IS NOT NULL AND p.nik = v_norm_id)
     OR lower(u.email) = v_norm_id || '@limanpintar.id'
  LIMIT 1;

  UPDATE public.login_lockouts
  SET failed_attempts = 0, locked_until = NULL, last_attempt_at = now()
  WHERE identifier = v_norm_id
     OR (v_user_id IS NOT NULL AND user_id = v_user_id)
     OR (v_user_email IS NOT NULL AND identifier = v_user_email)
     OR (v_user_nik IS NOT NULL AND identifier = v_user_nik);

  INSERT INTO public.audit_logs (user_id, role, action, target_table, target_id)
  VALUES (auth.uid(), COALESCE(v_caller_role, 'system'), 'ADMIN_UNLOCK_RESIDENT_ACCOUNT', 'login_lockouts', v_norm_id);

  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.admin_unlock_resident_account(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_unlock_resident_account(text) TO authenticated, service_role;

-- Pengganti auth.admin.listUsers(perPage:1000) yang hanya melihat 1000 akun pertama.
CREATE OR REPLACE FUNCTION public.resolve_login_identifier(p_identifier text)
RETURNS TABLE (user_id uuid, email text, nik text, nama text)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
  SELECT u.id, lower(u.email)::text, p.nik::text, p.nama_lengkap::text
  FROM auth.users u
  LEFT JOIN public.profiles p ON p.id = u.id
  WHERE lower(u.email) = lower(trim(p_identifier))
     OR (p.nik IS NOT NULL AND p.nik = trim(p_identifier))
     OR lower(u.email) = lower(trim(p_identifier)) || '@limanpintar.id'
  LIMIT 1;
$$;
REVOKE ALL ON FUNCTION public.resolve_login_identifier(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.resolve_login_identifier(text) TO service_role;

-- Lockout dibuka HANYA saat kata sandi benar-benar diganti (bukan saat sekadar meminta reset).
CREATE OR REPLACE FUNCTION public.fn_reset_lockout_on_password_change()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
BEGIN
  IF NEW.encrypted_password IS DISTINCT FROM OLD.encrypted_password THEN
    UPDATE public.login_lockouts
    SET failed_attempts = 0, locked_until = NULL, last_attempt_at = now()
    WHERE user_id = NEW.id
       OR identifier = lower(NEW.email)
       OR identifier IN (SELECT p.nik::text FROM public.profiles p WHERE p.id = NEW.id AND p.nik IS NOT NULL);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_reset_lockout_on_password_change ON auth.users;
CREATE TRIGGER trg_reset_lockout_on_password_change
  AFTER UPDATE OF encrypted_password ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.fn_reset_lockout_on_password_change();

-- =========================================================================
-- 8. RPC VERIFIKASI PUBLIK
--    - tidak lagi mencocokkan nomor_surat (berurutan) maupun prefiks 8 karakter UUID
--    - dokumen belum sah / belum lunas diperlakukan "tidak ditemukan" (tidak bocor draf)
-- =========================================================================
CREATE OR REPLACE FUNCTION public.verify_document_by_code(p_kode TEXT)
RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_code TEXT := trim(COALESCE(p_kode, ''));
  v_surat RECORD;
  v_iuran RECORD;
  v_nik TEXT;
  v_masked TEXT;
  v_notfound JSONB := jsonb_build_object(
    'found', false, 'tipe', 'unknown', 'status_sah', 'TIDAK_VALID',
    'message', 'Kode dokumen tidak ditemukan dalam pangkalan data resmi atau dokumen belum disahkan oleh pengurus lingkungan.'
  );
BEGIN
  IF length(v_code) < 8 OR length(v_code) > 128 OR v_code !~ '^[A-Za-z0-9_.-]+$' THEN
    RETURN v_notfound;
  END IF;

  SELECT s.id, s.nomor_surat, s.jenis_surat, s.nama_pemohon, s.nik_pemohon, s.keperluan,
         s.approved_at, s.rt, s.rw
  INTO v_surat
  FROM public.surat_pengantar s
  WHERE s.status IN ('disetujui_rt', 'selesai')
    AND s.nomor_surat IS NOT NULL
    AND s.qr_code_token IS NOT NULL
    AND (s.qr_code_token = v_code OR s.kode_verifikasi = v_code OR ('srt-' || s.id::text) = v_code)
  LIMIT 1;

  IF FOUND THEN
    v_masked := CASE WHEN length(v_surat.nik_pemohon) = 16
      THEN substring(v_surat.nik_pemohon FROM 1 FOR 6) || '******' || substring(v_surat.nik_pemohon FROM 13 FOR 4)
      ELSE '**************' END;
    RETURN jsonb_build_object(
      'found', true, 'tipe', 'surat', 'status_sah', 'SAH',
      'nomor_dokumen', v_surat.nomor_surat,
      'jenis_dokumen', v_surat.jenis_surat,
      'nama_terkait', v_surat.nama_pemohon,
      'nik_tersamarkan', v_masked,
      'rincian', v_surat.keperluan,
      'nominal', 0,
      'tanggal_pengesahan', v_surat.approved_at,
      'petugas_pengesah', 'Ketua RT ' || v_surat.rt || ' / RW ' || v_surat.rw,
      'lingkungan', 'RT ' || v_surat.rt || ' / RW ' || v_surat.rw,
      'keterangan', 'Dokumen Surat Pengantar Resmi terdaftar dalam pangkalan data lingkungan.'
    );
  END IF;

  SELECT i.id, i.nomor_kk, i.nama_kepala_keluarga, i.blok_rumah, i.periode, i.periode_bulan,
         i.jenis_iuran, COALESCE(i.total_transfer, i.nominal) AS total_nominal,
         i.kode_verifikasi, COALESCE(i.verified_at, i.tanggal_bayar) AS disahkan_pada,
         (SELECT 'RT ' || k.rt || ' / RW ' || k.rw FROM public.kartu_keluarga k WHERE k.nomor_kk = i.nomor_kk) AS lingkungan
  INTO v_iuran
  FROM public.iuran_warga i
  WHERE lower(i.status) = 'lunas'
    AND (i.kode_verifikasi = v_code OR ('kwt-' || i.id::text) = v_code OR i.id::text = v_code)
  LIMIT 1;

  IF FOUND THEN
    SELECT w.nik INTO v_nik
    FROM public.warga w
    WHERE w.nomor_kk = v_iuran.nomor_kk AND w.hubungan_keluarga = 'Kepala Keluarga'
    LIMIT 1;
    v_masked := CASE WHEN v_nik IS NOT NULL AND length(v_nik) = 16
      THEN substring(v_nik FROM 1 FOR 6) || '******' || substring(v_nik FROM 13 FOR 4)
      ELSE '**************' END;
    RETURN jsonb_build_object(
      'found', true, 'tipe', 'kuitansi', 'status_sah', 'LUNAS',
      'nomor_dokumen', COALESCE(v_iuran.kode_verifikasi, 'KWT-' || substring(v_iuran.id::text FROM 1 FOR 8)),
      'jenis_dokumen', v_iuran.jenis_iuran,
      'nama_terkait', v_iuran.nama_kepala_keluarga,
      'nik_tersamarkan', v_masked,
      'rincian', 'Periode ' || COALESCE(v_iuran.periode_bulan, v_iuran.periode) || ' (Blok ' || COALESCE(v_iuran.blok_rumah, '-') || ')',
      'nominal', v_iuran.total_nominal,
      'tanggal_pengesahan', v_iuran.disahkan_pada,
      'petugas_pengesah', 'Bendahara',
      'lingkungan', v_iuran.lingkungan,
      'keterangan', 'Kuitansi Digital Resmi iuran lingkungan tercatat sah dan lunas.'
    );
  END IF;

  RETURN v_notfound;
END;
$$;
REVOKE ALL ON FUNCTION public.verify_document_by_code(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.verify_document_by_code(text) TO anon, authenticated, service_role;

-- =========================================================================
-- 9. RPC TRANSAKSI IURAN (atomik, nominal dihitung server, tidak bisa dobel)
-- =========================================================================

-- 9a. Warga mengajukan bukti transfer untuk tagihan KK-nya sendiri.
CREATE OR REPLACE FUNCTION public.submit_iuran_proof(
  p_iuran_ids uuid[],
  p_nama_pengirim text,
  p_metode text,
  p_kode_unik int,
  p_bukti_path text
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_kk text;
  v_ids uuid[];
  v_found int;
  v_sum bigint;
  v_total bigint;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sesi login tidak valid.' USING ERRCODE = '42501';
  END IF;

  SELECT nomor_kk INTO v_kk FROM public.profiles
  WHERE id = v_uid AND status_verifikasi = 'terverifikasi' AND is_active = true;
  IF v_kk IS NULL THEN
    RAISE EXCEPTION 'Akun belum terverifikasi atau belum terhubung ke Kartu Keluarga.' USING ERRCODE = '42501';
  END IF;

  SELECT array_agg(DISTINCT x) INTO v_ids FROM unnest(p_iuran_ids) AS x;
  IF v_ids IS NULL OR cardinality(v_ids) = 0 THEN
    RAISE EXCEPTION 'Tidak ada tagihan yang dipilih untuk dibayar.';
  END IF;
  IF cardinality(v_ids) > 36 THEN
    RAISE EXCEPTION 'Terlalu banyak tagihan dalam satu pengajuan.';
  END IF;
  IF trim(COALESCE(p_nama_pengirim, '')) = '' OR length(p_nama_pengirim) > 255 THEN
    RAISE EXCEPTION 'Nama pengirim / pemilik rekening harus diisi.';
  END IF;
  IF p_kode_unik IS NULL OR p_kode_unik < 101 OR p_kode_unik > 999 THEN
    RAISE EXCEPTION 'Kode unik transfer tidak valid.';
  END IF;
  IF p_bukti_path IS NULL OR p_bukti_path NOT LIKE (v_uid::text || '/%') OR position('..' IN p_bukti_path) > 0 THEN
    RAISE EXCEPTION 'Berkas bukti transfer tidak valid.';
  END IF;

  PERFORM 1 FROM public.iuran_warga WHERE id = ANY(v_ids) FOR UPDATE;

  SELECT count(*), COALESCE(sum(nominal), 0) INTO v_found, v_sum
  FROM public.iuran_warga
  WHERE id = ANY(v_ids)
    AND nomor_kk = v_kk
    AND status IN ('belum_lunas', 'menunggak', 'ditolak', 'menunggu_verifikasi');

  IF v_found <> cardinality(v_ids) THEN
    RAISE EXCEPTION 'Sebagian tagihan tidak ditemukan, bukan milik KK Anda, atau sudah lunas.' USING ERRCODE = '42501';
  END IF;

  v_total := v_sum + p_kode_unik;

  UPDATE public.iuran_warga
  SET status = 'menunggu_verifikasi',
      kode_unik = p_kode_unik,
      total_transfer = v_total,
      nama_pengirim = trim(p_nama_pengirim),
      metode_bayar = COALESCE(NULLIF(trim(p_metode), ''), 'Transfer Bank'),
      bukti_bayar_url = p_bukti_path,
      catatan_penolakan = NULL,
      updated_at = now()
  WHERE id = ANY(v_ids);

  INSERT INTO public.audit_logs (user_id, role, action, target_table, details)
  VALUES (v_uid, 'warga', 'SUBMIT_IURAN_PAYMENT_PROOF', 'iuran_warga',
          jsonb_build_object('nomor_kk', v_kk, 'iuran_ids', v_ids, 'total_transfer', v_total));

  RETURN jsonb_build_object('total_transfer', v_total, 'jumlah', v_found);
END;
$$;

-- 9b. Bendahara/Ketua melunasi tagihan yang sudah ada + membukukan kas dalam satu transaksi.
CREATE OR REPLACE FUNCTION public.settle_iuran(
  p_iuran_ids uuid[],
  p_metode text,
  p_keterangan text DEFAULT NULL,
  p_from_proof boolean DEFAULT true,
  p_kategori text DEFAULT 'Iuran Sampah'
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_ids uuid[];
  v_found int;
  v_kk_count int;
  v_kk text;
  v_nama text;
  v_periode text;
  v_nominal bigint;
  v_metode text;
  v_rt text;
  v_rw text;
BEGIN
  IF v_uid IS NULL OR NOT public.is_keuangan() THEN
    RAISE EXCEPTION 'Akses ditolak: Hanya Bendahara atau Ketua RT/RW terverifikasi yang berwenang.' USING ERRCODE = '42501';
  END IF;

  SELECT array_agg(DISTINCT x) INTO v_ids FROM unnest(p_iuran_ids) AS x;
  IF v_ids IS NULL OR cardinality(v_ids) = 0 THEN
    RAISE EXCEPTION 'Pilih tagihan iuran yang akan dilunasi.';
  END IF;

  IF NOT p_from_proof AND NULLIF(trim(COALESCE(p_metode, '')), '') IS NULL THEN
    RAISE EXCEPTION 'Pilih metode pembayaran (Tunai, Transfer, atau QRIS).';
  END IF;

  PERFORM 1 FROM public.iuran_warga WHERE id = ANY(v_ids) FOR UPDATE;

  SELECT count(*), count(DISTINCT i.nomor_kk), min(i.nomor_kk), min(i.nama_kepala_keluarga),
         string_agg(i.periode, ', ' ORDER BY i.periode),
         CASE WHEN p_from_proof THEN COALESCE(max(i.total_transfer), sum(i.nominal)) ELSE sum(i.nominal) END,
         max(i.metode_bayar)
  INTO v_found, v_kk_count, v_kk, v_nama, v_periode, v_nominal, v_metode
  FROM public.iuran_warga i
  WHERE i.id = ANY(v_ids)
    AND CASE WHEN p_from_proof
          THEN i.status = 'menunggu_verifikasi'
          ELSE i.status IN ('belum_lunas', 'menunggak', 'ditolak', 'menunggu_verifikasi')
        END;

  IF v_found <> cardinality(v_ids) THEN
    RAISE EXCEPTION 'Sebagian tagihan tidak ditemukan atau statusnya tidak sesuai (mungkin sudah lunas).';
  END IF;
  IF v_kk_count <> 1 THEN
    RAISE EXCEPTION 'Tagihan yang dipilih harus milik satu Kartu Keluarga yang sama.';
  END IF;
  IF v_nominal IS NULL OR v_nominal <= 0 THEN
    RAISE EXCEPTION 'Nominal pembayaran tidak valid.';
  END IF;

  v_metode := COALESCE(NULLIF(trim(p_metode), ''), v_metode, 'Transfer Bank');
  SELECT k.rt, k.rw INTO v_rt, v_rw FROM public.kartu_keluarga k WHERE k.nomor_kk = v_kk;

  UPDATE public.iuran_warga
  SET status = 'lunas',
      tanggal_bayar = now(),
      metode_bayar = v_metode,
      petugas_id = v_uid,
      verified_by = v_uid,
      verified_at = now(),
      kode_verifikasi = COALESCE(kode_verifikasi, encode(gen_random_bytes(12), 'hex')),
      updated_at = now()
  WHERE id = ANY(v_ids);

  INSERT INTO public.kas_lingkungan (tanggal, kategori, tipe, nominal, keterangan, created_by, rt, rw)
  VALUES (
    (now() AT TIME ZONE 'Asia/Jakarta')::date,
    COALESCE(NULLIF(trim(p_kategori), ''), 'Iuran Sampah'),
    'masuk',
    v_nominal,
    left(COALESCE(NULLIF(trim(p_keterangan), ''),
      'Penerimaan Iuran (' || v_periode || ') - KK ' || v_kk || ' (' || v_nama || ') via ' || v_metode), 500),
    v_uid, v_rt, v_rw
  );

  RETURN jsonb_build_object('nomor_kk', v_kk, 'nama', v_nama, 'periode', v_periode, 'nominal', v_nominal, 'metode', v_metode);
END;
$$;

-- 9c. Catat pembayaran tunai/manual (tagihan boleh belum ada).
CREATE OR REPLACE FUNCTION public.record_iuran_manual(
  p_nomor_kk text,
  p_periode text,
  p_nominal bigint,
  p_metode text,
  p_tanggal date DEFAULT NULL,
  p_keterangan text DEFAULT NULL,
  p_kategori text DEFAULT 'Iuran Sampah'
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_kk public.kartu_keluarga%ROWTYPE;
  v_exist public.iuran_warga%ROWTYPE;
  v_metode text := COALESCE(NULLIF(trim(p_metode), ''), 'Tunai');
  v_periode text := trim(COALESCE(p_periode, ''));
BEGIN
  IF v_uid IS NULL OR NOT public.is_keuangan() THEN
    RAISE EXCEPTION 'Akses ditolak: Hanya Bendahara atau Ketua RT/RW terverifikasi yang berwenang.' USING ERRCODE = '42501';
  END IF;
  IF p_nominal IS NULL OR p_nominal <= 0 THEN
    RAISE EXCEPTION 'Nominal iuran harus lebih besar dari Rp 0.';
  END IF;
  IF v_periode = '' OR length(v_periode) > 50 THEN
    RAISE EXCEPTION 'Periode iuran tidak valid.';
  END IF;

  SELECT * INTO v_kk FROM public.kartu_keluarga WHERE nomor_kk = trim(p_nomor_kk);
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Data Kartu Keluarga tidak ditemukan di database.';
  END IF;

  SELECT * INTO v_exist FROM public.iuran_warga
  WHERE nomor_kk = v_kk.nomor_kk AND periode = v_periode FOR UPDATE;

  IF FOUND THEN
    IF v_exist.status = 'lunas' THEN
      RAISE EXCEPTION 'Tagihan periode % untuk KK ini sudah berstatus LUNAS.', v_periode;
    END IF;
    UPDATE public.iuran_warga
    SET status = 'lunas', nominal = p_nominal, metode_bayar = v_metode,
        tanggal_bayar = now(), petugas_id = v_uid, verified_by = v_uid, verified_at = now(),
        kode_verifikasi = COALESCE(kode_verifikasi, encode(gen_random_bytes(12), 'hex')),
        updated_at = now()
    WHERE id = v_exist.id;
  ELSE
    INSERT INTO public.iuran_warga (nomor_kk, nama_kepala_keluarga, blok_rumah, periode, nominal_pokok, nominal,
                                    status, metode_bayar, tanggal_bayar, petugas_id, verified_by, verified_at, kode_verifikasi)
    VALUES (v_kk.nomor_kk, v_kk.kepala_keluarga, COALESCE(v_kk.alamat, 'RT ' || v_kk.rt || ' / RW ' || v_kk.rw),
            v_periode, p_nominal, p_nominal, 'lunas', v_metode, now(), v_uid, v_uid, now(),
            encode(gen_random_bytes(12), 'hex'));
  END IF;

  INSERT INTO public.kas_lingkungan (tanggal, kategori, tipe, nominal, keterangan, created_by, rt, rw)
  VALUES (
    COALESCE(p_tanggal, (now() AT TIME ZONE 'Asia/Jakarta')::date),
    COALESCE(NULLIF(trim(p_kategori), ''), 'Iuran Sampah'),
    'masuk', p_nominal,
    left(COALESCE(NULLIF(trim(p_keterangan), ''),
      'Iuran Bulanan ' || v_periode || ' - KK ' || v_kk.nomor_kk || ' (' || v_kk.kepala_keluarga || ')'), 500),
    v_uid, v_kk.rt, v_kk.rw
  );

  RETURN jsonb_build_object('nomor_kk', v_kk.nomor_kk, 'kepala_keluarga', v_kk.kepala_keluarga,
                            'periode', v_periode, 'nominal', p_nominal);
END;
$$;

REVOKE ALL ON FUNCTION public.submit_iuran_proof(uuid[], text, text, int, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.settle_iuran(uuid[], text, text, boolean, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.record_iuran_manual(text, text, bigint, text, date, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_iuran_proof(uuid[], text, text, int, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.settle_iuran(uuid[], text, text, boolean, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.record_iuran_manual(text, text, bigint, text, date, text, text) TO authenticated;

-- =========================================================================
-- 10. STORAGE: bucket 'documents' belum punya batas MIME (ON CONFLICT di 003 tidak mengisinya)
-- =========================================================================
UPDATE storage.buckets
SET allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf'],
    file_size_limit = 5242880
WHERE id = 'documents';

UPDATE storage.buckets
SET allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp'],
    file_size_limit = 5242880
WHERE id = 'bukti-pembayaran';
