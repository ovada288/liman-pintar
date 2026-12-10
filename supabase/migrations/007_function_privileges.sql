-- Migration 007: Rapikan hak eksekusi fungsi (sisa temuan Supabase Security Advisor)
-- LIMAN PINTAR — RT 006 / RW 003, Desa Munjul
--
-- Jalankan SETELAH 006. Idempotent. TIDAK mengubah baris data.
--
-- * Fungsi trigger tidak perlu bisa dipanggil siapa pun lewat /rest/v1/rpc.
--   Hak EXECUTE hanya diperiksa saat CREATE TRIGGER, bukan saat trigger berjalan,
--   jadi mencabutnya tidak mematikan trigger.
-- * Fungsi bantu peran (is_pengurus, dst.) dipakai di RLS: tetap untuk authenticated,
--   dicabut dari anon.
-- * Fungsi baru di masa depan tidak otomatis bisa dieksekusi PUBLIC/anon;
--   setiap migrasi wajib GRANT eksplisit (005-006 sudah begitu).

ALTER FUNCTION public.to_roman_month(integer) SET search_path = public, pg_temp;

-- Fungsi trigger: tutup dari semua peran API
REVOKE ALL ON FUNCTION public.fn_audit_row_change() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.fn_guard_aduan_update() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.fn_guard_surat_approval() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.fn_prevent_deleting_lunas_iuran() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.fn_prevent_modifying_disetujui_surat() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.fn_prevent_modifying_lunas_iuran() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.fn_reset_lockout_on_password_change() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.fn_surat_approval_trigger() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.prevent_privilege_escalation() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.sync_profile_to_app_metadata() FROM PUBLIC, anon, authenticated;

-- Fungsi bantu: hanya pengguna login (dipakai RLS)
REVOKE ALL ON FUNCTION public.get_auth_role() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_user_role() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_keuangan() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_pengurus() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.to_roman_month(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_auth_role() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_user_role() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_keuangan() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_pengurus() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.to_roman_month(integer) TO authenticated, service_role;

-- Fungsi baru: tidak otomatis terbuka
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM anon;
ALTER DEFAULT PRIVILEGES REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
