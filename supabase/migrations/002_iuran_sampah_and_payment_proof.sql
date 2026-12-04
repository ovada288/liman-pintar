-- Migration 002: Iuran Sampah, Overdue Fines & Payment Verification System
-- LIMAN PINTAR - Engineered by Programmer Ovada Dharma Yudha

-- 1. Extend status_iuran enum or alter column status to support all required statuses
DO $$ BEGIN
  ALTER TYPE status_iuran ADD VALUE IF NOT EXISTS 'menunggak';
  ALTER TYPE status_iuran ADD VALUE IF NOT EXISTS 'menunggu_verifikasi';
  ALTER TYPE status_iuran ADD VALUE IF NOT EXISTS 'ditolak';
EXCEPTION
  WHEN others THEN NULL;
END $$;

-- Alter column status to VARCHAR(50) for universal compatibility
ALTER TABLE public.iuran_warga ALTER COLUMN status TYPE VARCHAR(50) USING status::text;

-- 2. Add New Columns to public.iuran_warga
ALTER TABLE public.iuran_warga
  ADD COLUMN IF NOT EXISTS jenis_iuran VARCHAR(100) NOT NULL DEFAULT 'Iuran Sampah',
  ADD COLUMN IF NOT EXISTS periode_bulan VARCHAR(50),
  ADD COLUMN IF NOT EXISTS nominal_pokok BIGINT NOT NULL DEFAULT 20000,
  ADD COLUMN IF NOT EXISTS denda BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS kode_unik INT,
  ADD COLUMN IF NOT EXISTS total_transfer BIGINT,
  ADD COLUMN IF NOT EXISTS nama_pengirim VARCHAR(255),
  ADD COLUMN IF NOT EXISTS bukti_bayar_url TEXT,
  ADD COLUMN IF NOT EXISTS catatan_penolakan TEXT;

-- Sync existing records
UPDATE public.iuran_warga
SET nominal_pokok = COALESCE(nominal, 20000),
    jenis_iuran = COALESCE(jenis_iuran, 'Iuran Sampah'),
    periode_bulan = COALESCE(periode_bulan, periode)
WHERE nominal_pokok IS NULL OR nominal_pokok = 0;

-- 3. Storage Bucket: bukti-pembayaran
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

-- Storage RLS on storage.objects for bukti-pembayaran
DROP POLICY IF EXISTS "Allow authenticated users to upload payment proofs" ON storage.objects;
CREATE POLICY "Allow authenticated users to upload payment proofs"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'bukti-pembayaran');

DROP POLICY IF EXISTS "Allow public and authenticated to view payment proofs" ON storage.objects;
CREATE POLICY "Allow public and authenticated to view payment proofs"
  ON storage.objects FOR SELECT
  TO public
  USING (bucket_id = 'bukti-pembayaran');

DROP POLICY IF EXISTS "Allow pengurus to manage payment proofs" ON storage.objects;
CREATE POLICY "Allow pengurus to manage payment proofs"
  ON storage.objects FOR ALL
  TO authenticated
  USING (
    bucket_id = 'bukti-pembayaran' AND (
      public.is_pengurus() OR (storage.foldername(name))[1] = auth.uid()::text
    )
  );

-- 4. Update RLS policies on iuran_warga so residents can update their own KK bills with payment proof
DROP POLICY IF EXISTS "Warga can submit payment proof for own KK" ON public.iuran_warga;
CREATE POLICY "Warga can submit payment proof for own KK"
  ON public.iuran_warga FOR UPDATE
  TO authenticated
  USING (
    public.is_pengurus() OR (
      nomor_kk = (
        SELECT nomor_kk FROM public.profiles
        WHERE id = auth.uid() AND status_verifikasi = 'terverifikasi'
      )
    )
  )
  WITH CHECK (
    public.is_pengurus() OR (
      nomor_kk = (
        SELECT nomor_kk FROM public.profiles
        WHERE id = auth.uid() AND status_verifikasi = 'terverifikasi'
      )
    )
  );
