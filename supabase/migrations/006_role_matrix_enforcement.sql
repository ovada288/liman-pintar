-- Migration 006: Tegakkan matriks hak akses per peran di database
-- LIMAN PINTAR — RT 006 / RW 003, Desa Munjul
--
-- Jalankan SETELAH 005. Idempotent. TIDAK menghapus atau mengubah baris data.
--
-- Sumber aturan: matriks di halaman /hak-akses aplikasi.
--   * Data warga perorangan (NIK, tgl lahir, dst.)  : Ketua RT/RW, Sekretaris, Admin
--   * Kelola KK (tambah/ubah/hapus)                 : Ketua RT/RW, Sekretaris, Admin
--     (Bendahara tetap BOLEH MEMBACA daftar KK untuk menagih iuran)
--   * Daftar & proses surat pengantar               : Ketua RT/RW, Sekretaris, Admin
--   * Menyetujui surat (TTD + QR resmi)             : Ketua RT/RW, Admin SAJA
--   * Menerbitkan / mengubah pengumuman             : Ketua RT/RW, Sekretaris, Admin
--
-- Sebelumnya semua aturan di atas memakai is_pengurus(), sehingga Bendahara bisa membaca
-- seluruh data warga dan Bendahara/Sekretaris bisa menyetujui surat langsung dari browser.

-- =========================================================================
-- 1. FUNGSI BANTU
-- =========================================================================
CREATE OR REPLACE FUNCTION public.is_ketua()
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid()
      AND role IN ('ketua_rt', 'ketua_rw', 'admin')
      AND status_verifikasi = 'terverifikasi'
      AND is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION public.is_pengurus_data()
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid()
      AND role IN ('ketua_rt', 'ketua_rw', 'sekretaris', 'admin')
      AND status_verifikasi = 'terverifikasi'
      AND is_active = true
  );
$$;

REVOKE ALL ON FUNCTION public.is_ketua() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_pengurus_data() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_ketua() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_pengurus_data() TO authenticated;

-- =========================================================================
-- 2. DATA WARGA PERORANGAN
-- =========================================================================
DROP POLICY IF EXISTS "Warga can view only their family members, Pengurus can view all" ON public.warga;
CREATE POLICY "Warga can view only their family members, Pengurus can view all"
  ON public.warga FOR SELECT TO authenticated
  USING (
    public.is_pengurus_data()
    OR nomor_kk = (SELECT p.nomor_kk FROM public.profiles p WHERE p.id = auth.uid())
  );

DROP POLICY IF EXISTS "Only Pengurus RT/RW can insert Warga" ON public.warga;
CREATE POLICY "Only Pengurus RT/RW can insert Warga"
  ON public.warga FOR INSERT TO authenticated
  WITH CHECK (public.is_pengurus_data());

DROP POLICY IF EXISTS "Only Pengurus RT/RW can update Warga" ON public.warga;
CREATE POLICY "Only Pengurus RT/RW can update Warga"
  ON public.warga FOR UPDATE TO authenticated
  USING (public.is_pengurus_data())
  WITH CHECK (public.is_pengurus_data());

DROP POLICY IF EXISTS "Only Pengurus RT/RW can delete Warga" ON public.warga;
CREATE POLICY "Only Pengurus RT/RW can delete Warga"
  ON public.warga FOR DELETE TO authenticated
  USING (public.is_pengurus_data());

-- =========================================================================
-- 3. KARTU KELUARGA (baca tetap untuk semua pengurus; kelola tanpa Bendahara)
-- =========================================================================
DROP POLICY IF EXISTS "Only Pengurus RT/RW can insert KK" ON public.kartu_keluarga;
CREATE POLICY "Only Pengurus RT/RW can insert KK"
  ON public.kartu_keluarga FOR INSERT TO authenticated
  WITH CHECK (public.is_pengurus_data());

DROP POLICY IF EXISTS "Only Pengurus RT/RW can update KK" ON public.kartu_keluarga;
CREATE POLICY "Only Pengurus RT/RW can update KK"
  ON public.kartu_keluarga FOR UPDATE TO authenticated
  USING (public.is_pengurus_data())
  WITH CHECK (public.is_pengurus_data());

DROP POLICY IF EXISTS "Only Pengurus RT/RW can delete KK" ON public.kartu_keluarga;
CREATE POLICY "Only Pengurus RT/RW can delete KK"
  ON public.kartu_keluarga FOR DELETE TO authenticated
  USING (public.is_pengurus_data());

-- =========================================================================
-- 4. PENGUMUMAN
-- =========================================================================
DROP POLICY IF EXISTS "Only Pengurus RT/RW can manage announcements" ON public.pengumuman;
CREATE POLICY "Only Pengurus RT/RW can manage announcements"
  ON public.pengumuman FOR ALL TO authenticated
  USING (public.is_pengurus_data())
  WITH CHECK (public.is_pengurus_data());

-- =========================================================================
-- 5. SURAT PENGANTAR
-- =========================================================================
DROP POLICY IF EXISTS "Warga can view own letters, Pengurus can view all letters" ON public.surat_pengantar;
CREATE POLICY "Warga can view own letters, Pengurus can view all letters"
  ON public.surat_pengantar FOR SELECT TO authenticated
  USING (public.is_pengurus_data() OR user_id = auth.uid());

DROP POLICY IF EXISTS "Authenticated users can submit surat pengantar" ON public.surat_pengantar;
CREATE POLICY "Authenticated users can submit surat pengantar"
  ON public.surat_pengantar FOR INSERT TO authenticated
  WITH CHECK (
    public.is_pengurus_data()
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
  ON public.surat_pengantar FOR UPDATE TO authenticated
  USING (
    public.is_pengurus_data()
    OR (user_id = auth.uid() AND status = 'menunggu_rt')
  )
  WITH CHECK (
    public.is_pengurus_data()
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

-- Pengesahan surat (status disetujui_rt) hanya oleh Ketua RT/RW atau Admin,
-- baik lewat UPDATE maupun INSERT langsung. Proses server (service role) tetap diizinkan.
CREATE OR REPLACE FUNCTION public.fn_guard_surat_approval()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  -- auth.uid() NULL = service role / proses internal (sama seperti migrasi 005).
  -- anon tidak bisa sampai ke sini: hak tabelnya dicabut di 005.
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  IF NEW.status = 'disetujui_rt'
     AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'disetujui_rt')
     AND NOT public.is_ketua() THEN
    RAISE EXCEPTION 'Akses ditolak: Hanya Ketua RT/RW yang berwenang mengesahkan surat pengantar.'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_surat_approval ON public.surat_pengantar;
CREATE TRIGGER trg_guard_surat_approval
  BEFORE INSERT OR UPDATE ON public.surat_pengantar
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_guard_surat_approval();
