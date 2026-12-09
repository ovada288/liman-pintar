-- Pemeriksaan MANUAL untuk database staging/produksi SETELAH migrasi 005 dijalankan.
-- Semua query bersifat baca-saja (SELECT). Tinjau hasilnya.

-- 1. Data hasil eksploit lama: surat berstatus disetujui tetapi tanpa nomor/pengesah (indikasi pemalsuan).
SELECT id, nama_pemohon, status, nomor_surat, approved_by, qr_code_token IS NOT NULL AS punya_token, created_at
FROM public.surat_pengantar
WHERE status IN ('disetujui_rt', 'selesai')
  AND (nomor_surat IS NULL OR approved_by IS NULL OR approved_at IS NULL);

-- 2. Tagihan lunas tanpa catatan kas yang cocok (indikasi dilunasi sendiri lewat celah K1).
SELECT i.id, i.nomor_kk, i.periode, i.nominal, i.tanggal_bayar, i.petugas_id
FROM public.iuran_warga i
WHERE i.status = 'lunas'
  AND (i.petugas_id IS NULL OR i.nominal = 0)
ORDER BY i.tanggal_bayar DESC NULLS LAST;

-- 3. Profil yang perannya bukan 'warga' (pastikan semuanya memang pengurus yang sah).
SELECT p.id, p.nama_lengkap, p.role, p.status_verifikasi, p.is_active, p.created_at
FROM public.profiles p
WHERE p.role <> 'warga'
ORDER BY p.created_at;

-- 4. Profil dengan nomor_kk yang tidak sama dengan KK pemilik NIK-nya (indikasi celah K3).
SELECT p.id, p.nama_lengkap, p.nik, p.nomor_kk AS kk_profil, w.nomor_kk AS kk_menurut_warga
FROM public.profiles p
JOIN public.warga w ON w.nik = p.nik
WHERE p.role = 'warga' AND p.nomor_kk IS DISTINCT FROM w.nomor_kk;

-- 5. Rekening & WhatsApp di pengaturan: pastikan BUKAN nilai contoh dari migrasi 003
--    (1310019283741, 012301098765501, 6281234567890, 6281234567891).
SELECT nama_bank, nomor_rekening, nama_bank_sekunder, nomor_rekening_sekunder, no_wa_bendahara, no_wa_ketua_rt, updated_at
FROM public.pengaturan_lingkungan;

-- 6. Fungsi lockout tidak boleh bisa dipanggil anon (harus kosong).
SELECT p.proname, r.rolname
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace AND n.nspname = 'public'
CROSS JOIN pg_roles r
WHERE p.proname IN ('check_login_lockout', 'record_failed_login', 'reset_login_lockout', 'resolve_login_identifier')
  AND r.rolname IN ('anon', 'authenticated')
  AND has_function_privilege(r.rolname, p.oid, 'EXECUTE');

-- 7. Tidak boleh ada policy untuk peran anon pada tabel public (harus kosong).
SELECT schemaname, tablename, policyname, roles
FROM pg_policies
WHERE schemaname = 'public' AND ('anon' = ANY (roles) OR 'public' = ANY (roles));
