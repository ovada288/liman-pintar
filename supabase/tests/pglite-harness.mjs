// Uji migrasi 005 di Postgres WASM (pglite) LOKAL — tidak menyentuh database mana pun.
// Fase A = migrasi 001-004 (membuktikan serangan BERHASIL), Fase B = + 005 (serangan harus TERBLOKIR
// kecuali uji peran R*), Fase C = + 006 (uji peran R* juga harus TERBLOKIR)
// dan alur normal tetap jalan).
//
// Cara pakai (pglite sengaja TIDAK dijadikan dependensi proyek):
//   1. mkdir %TEMP%\pgtest && cd %TEMP%\pgtest && npm init -y && npm i @electric-sql/pglite
//   2. salin berkas ini ke folder itu, lalu:
//        set MIGRATIONS_DIR=<path repo>\supabase\migrations
//        node pglite-harness.mjs A     (atau B)
//
// Batasan: auth/storage di-stub; ekstensi pgcrypto di-shim. Ini menguji logika SQL/RLS, bukan Supabase asli.
// Harness uji migrasi di Postgres WASM (pglite) LOKAL. Tidak menyentuh database apa pun di luar memori.
import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";

const MIG = (process.env.MIGRATIONS_DIR || "./supabase/migrations").replace(/[\\/]?$/, "/");
const phase = process.argv[2]; // "A" (001-004) | "B" (001-005) | "C" (001-006) | "D" (001-007)
const files = ["001_liman_pintar_production.sql", "002_iuran_sampah_and_payment_proof.sql",
  "003_security_hardening_and_operational_refinements.sql", "004_performance_indexes.sql"];
if (["B","C","D"].includes(phase)) files.push("005_security_hardening_audit_fixes.sql");
if (phase === "C" || phase === "D") files.push("006_role_matrix_enforcement.sql");
if (phase === "D") files.push("007_function_privileges.sql");
// fase A: simulasikan kolom hasil perubahan manual di dashboard (drift) agar RPC verifikasi bisa jalan
const DRIFT = `ALTER TABLE surat_pengantar ADD COLUMN IF NOT EXISTS kode_verifikasi varchar(64), ADD COLUMN IF NOT EXISTS rejection_reason text, ADD COLUMN IF NOT EXISTS qr_code_url text; ALTER TABLE iuran_warga ADD COLUMN IF NOT EXISTS kode_verifikasi varchar(64), ADD COLUMN IF NOT EXISTS verified_at timestamptz, ADD COLUMN IF NOT EXISTS verified_by uuid;`;

const db = new PGlite();

const STUBS = `
CREATE SCHEMA extensions;
CREATE FUNCTION extensions.gen_random_bytes(n int) RETURNS bytea LANGUAGE sql VOLATILE AS $$ SELECT decode(substr(md5(random()::text) || md5(random()::text) || md5(random()::text), 1, n*2), 'hex') $$;
SET search_path = public, extensions;
CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE SCHEMA auth; CREATE SCHEMA storage;
GRANT USAGE ON SCHEMA public, auth, storage TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON FUNCTIONS TO anon, authenticated, service_role;
CREATE TABLE auth.users (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email text, encrypted_password text,
  raw_user_meta_data jsonb DEFAULT '{}', raw_app_meta_data jsonb DEFAULT '{}');
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
GRANT SELECT ON auth.users TO service_role;
CREATE TABLE storage.buckets (id text PRIMARY KEY, name text, public boolean DEFAULT false, file_size_limit bigint, allowed_mime_types text[]);
CREATE TABLE storage.objects (id uuid DEFAULT gen_random_uuid(), bucket_id text, name text, owner uuid);
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
CREATE FUNCTION storage.foldername(name text) RETURNS text[] LANGUAGE sql IMMUTABLE AS $$
  SELECT (string_to_array(name, '/'))[1:greatest(array_length(string_to_array(name, '/'),1)-1,0)] $$;
GRANT ALL ON storage.objects, storage.buckets TO authenticated, service_role, anon;
`;
await db.exec(STUBS);
for (const f of files) {
  try { await db.exec(fs.readFileSync(MIG + f, "utf8").replace(/CREATE EXTENSION IF NOT EXISTS[^;]*;/g, "")); console.log("  applied", f); }
  catch (e) { console.log("  !! GAGAL", f, "->", e.message); process.exit(1); }
}

if (phase === "A") await db.exec(DRIFT);
// ---- fixtures (sebagai superuser) ----
const U = { w1: "11111111-1111-1111-1111-111111111111", w2: "22222222-2222-2222-2222-222222222222",
  bdh: "33333333-3333-3333-3333-333333333333", rt: "44444444-4444-4444-4444-444444444444",
  sek: "55555555-5555-5555-5555-555555555555" };
const KKA = "3201010101010001", KKB = "3201010101010002";
await db.exec(`
INSERT INTO kartu_keluarga (nomor_kk, kepala_keluarga, alamat, rt, rw) VALUES
 ('${KKA}','Budi A','Blok A','006','003'),('${KKB}','Sari B','Blok B','006','003');
INSERT INTO warga (nomor_kk, nik, nama_lengkap, hubungan_keluarga, jenis_kelamin) VALUES
 ('${KKA}','3201010101010011','Budi A','Kepala Keluarga','Laki-laki'),
 ('${KKB}','3201010101010022','Sari B','Kepala Keluarga','Perempuan');
INSERT INTO auth.users (id, email) VALUES
 ('${U.w1}','3201010101010011@limanpintar.id'),('${U.w2}','sari@example.com'),
 ('${U.bdh}','bendahara@example.com'),('${U.rt}','rt@example.com'),('${U.sek}','sek@example.com');
UPDATE profiles SET status_verifikasi='terverifikasi', nomor_kk='${KKA}', nik='3201010101010011' WHERE id='${U.w1}';
UPDATE profiles SET status_verifikasi='terverifikasi', nomor_kk='${KKB}', nik='3201010101010022' WHERE id='${U.w2}';
UPDATE profiles SET role='bendahara', status_verifikasi='terverifikasi' WHERE id='${U.bdh}';
UPDATE profiles SET role='ketua_rt', status_verifikasi='terverifikasi' WHERE id='${U.rt}';
UPDATE profiles SET role='sekretaris', status_verifikasi='terverifikasi' WHERE id='${U.sek}';
INSERT INTO iuran_warga (nomor_kk, nama_kepala_keluarga, blok_rumah, periode, nominal, nominal_pokok, status) VALUES
 ('${KKA}','Budi A','Blok A','November 2026',20000,20000,'belum_lunas'),
 ('${KKB}','Sari B','Blok B','November 2026',20000,20000,'belum_lunas');
`);

// ---- util ----
async function as(role, uid, sql) {
  await db.exec(`SET ROLE ${role}; SELECT set_config('request.jwt.claim.sub', '${uid ?? ""}', false);`);
  try { const r = await db.query(sql); return { ok: true, rows: r.rows, n: r.affectedRows ?? r.rows.length }; }
  catch (e) { return { ok: false, err: e.message.split("\n")[0] }; }
  finally { await db.exec(`RESET ROLE; SELECT set_config('request.jwt.claim.sub','',false);`); }
}
const results = [];
function check(name, exploitWorks, detail) {
  const mark = phase === "A" ? (exploitWorks ? "EKSPLOIT BERHASIL (rentan)" : "terblokir") : (exploitWorks ? "!! MASIH RENTAN" : "OK terblokir");
  results.push([name, exploitWorks]);
  console.log(`  [${mark}] ${name}${detail ? "  — " + detail : ""}`);
}

console.log(`\n=== FASE ${phase}: serangan ===`);
// K4 signUp dengan metadata role admin
{
  await db.exec(`INSERT INTO auth.users (id,email,raw_user_meta_data) VALUES ('99999999-9999-9999-9999-999999999999','evil@example.com','{"role":"admin","nama_lengkap":"Evil"}')`);
  const r = await db.query(`SELECT role, status_verifikasi FROM profiles WHERE id='99999999-9999-9999-9999-999999999999'`);
  check("K4 signUp(user_metadata.role='admin') jadi admin terverifikasi", r.rows[0].role === "admin", JSON.stringify(r.rows[0]));
}
// K3 warga pindah nomor_kk
{
  const r = await as("authenticated", U.w1, `UPDATE profiles SET nomor_kk='${KKB}' WHERE id='${U.w1}'`);
  const k = await as("authenticated", U.w1, `SELECT nomor_kk FROM kartu_keluarga`);
  check("K3 warga ganti profiles.nomor_kk lalu baca KK lain", r.ok && k.rows.some(x => x.nomor_kk.trim() === KKB), r.ok ? `kini terbaca ${k.rows.length} KK` : r.err);
  await db.exec(`UPDATE profiles SET nomor_kk='${KKA}' WHERE id='${U.w1}'`);
}
// K1 warga set lunas
{
  const r = await as("authenticated", U.w1, `UPDATE iuran_warga SET status='lunas', nominal=0 WHERE nomor_kk='${KKA}'`);
  const c = await db.query(`SELECT status FROM iuran_warga WHERE nomor_kk='${KKA}'`);
  check("K1 warga UPDATE iuran sendiri jadi lunas/nominal 0", c.rows[0].status === "lunas", r.ok ? `rows=${r.n}` : r.err);
  if (c.rows[0].status === "lunas") await db.exec(`ALTER TABLE iuran_warga DISABLE TRIGGER ALL; UPDATE iuran_warga SET status='belum_lunas', nominal=20000 WHERE nomor_kk='${KKA}'; ALTER TABLE iuran_warga ENABLE TRIGGER ALL;`);
}
// K2 warga INSERT surat langsung disetujui
{
  const r = await as("authenticated", U.w1, `INSERT INTO surat_pengantar (user_id,nama_pemohon,nik_pemohon,nomor_kk,jenis_surat,keperluan,status,qr_code_token,nomor_surat)
    VALUES ('${U.w1}','Budi A','3201010101010011','${KKA}','Domisili','palsu','disetujui_rt','FORGEDTOKEN0001','LP/999/RT006-RW003/XI/2026')`);
  check("K2 warga INSERT surat status=disetujui_rt + token sendiri", r.ok, r.ok ? "" : r.err);
}
// K7 anon baca surat disetujui (sisipkan 1 surat sah via superuser)
{
  await db.exec(`INSERT INTO surat_pengantar (user_id,nama_pemohon,nik_pemohon,nomor_kk,jenis_surat,keperluan,status)
    VALUES ('${U.w2}','Sari B','3201010101010022','${KKB}','SKCK','melamar kerja','menunggu_rt')`);
  await db.exec(`UPDATE surat_pengantar SET status='disetujui_rt', approved_by='${U.rt}' WHERE nama_pemohon='Sari B'`);
  const r = await as("anon", null, `SELECT nik_pemohon, nomor_kk, qr_code_token FROM surat_pengantar`);
  check("K7 anon SELECT surat_pengantar (NIK/KK/token)", r.ok && r.rows.length > 0, r.ok ? `${r.rows.length} baris, NIK=${r.rows[0]?.nik_pemohon}` : r.err);
}
// K5 anon RPC lockout
{
  const r1 = await as("anon", null, `SELECT * FROM record_failed_login('3201010101010011')`);
  check("K5a anon record_failed_login membocorkan email+nama", r1.ok && r1.rows[0]?.user_email?.includes("@"), r1.ok ? JSON.stringify(r1.rows[0]) : r1.err);
  const r2 = await as("anon", null, `SELECT reset_login_lockout('3201010101010011')`);
  check("K5b anon reset_login_lockout", r2.ok, r2.ok ? "" : r2.err);
}
// S1 verifikasi lewat nomor_surat yang berurutan
{
  const n = (await db.query(`SELECT nomor_surat FROM surat_pengantar WHERE nama_pemohon='Sari B'`)).rows[0].nomor_surat;
  const r = await as("anon", null, `SELECT verify_document_by_code('${n}') AS j`);
  const j = r.ok ? (typeof r.rows[0].j === "string" ? JSON.parse(r.rows[0].j) : r.rows[0].j) : null;
  check("S1 anon verifikasi dengan nomor_surat berurutan", r.ok && j?.found === true, r.ok ? `found=${j?.found}` : r.err);
  const anyId = (await db.query(`SELECT id::text AS id FROM iuran_warga LIMIT 1`)).rows[0].id;
  const r2 = await as("anon", null, `SELECT verify_document_by_code('kwt-' || substring('${anyId}' FROM 1 FOR 8)) AS j`);
  const j2 = r2.ok ? (typeof r2.rows[0].j === "string" ? JSON.parse(r2.rows[0].j) : r2.rows[0].j) : null;
  check("S1b anon verifikasi kuitansi lewat prefiks 8 karakter UUID", r2.ok && j2?.found === true, r2.ok ? `found=${j2?.found}` : r2.err);
}
// T6 audit_logs palsu
{
  const r = await as("authenticated", U.w1, `INSERT INTO audit_logs (user_id, role, action, target_table) VALUES ('${U.rt}','ketua_rt','FAKE','x')`);
  check("T6 warga menulis audit_logs palsu atas nama ketua_rt", r.ok, r.ok ? "" : r.err);
}
// T6b bendahara hapus iuran lunas / ubah kas tanpa jejak
{
  await db.exec(`INSERT INTO iuran_warga (nomor_kk,nama_kepala_keluarga,blok_rumah,periode,nominal,nominal_pokok,status) VALUES ('${KKA}','Budi A','Blok A','Oktober 2026',20000,20000,'lunas')`);
  const r = await as("authenticated", U.bdh, `DELETE FROM iuran_warga WHERE periode='Oktober 2026'`);
  check("T6b bendahara DELETE iuran berstatus lunas via REST", r.ok && r.n > 0, r.ok ? `rows=${r.n}` : r.err);
}
// S8 aduan
{
  await db.exec(`INSERT INTO aduan_warga (user_id,nama_pelapor,kategori,judul,lokasi,deskripsi) VALUES ('${U.w1}','Budi','Kebersihan','x','y','z')`);
  const r = await as("authenticated", U.w1, `UPDATE aduan_warga SET tanggapan_pengurus='Disetujui Ketua RT' WHERE user_id='${U.w1}'`);
  check("S8a pemilik aduan menulis tanggapan resmi pengurus", r.ok && r.n > 0, r.ok ? `rows=${r.n}` : r.err);
  const r2 = await as("authenticated", U.w1, `INSERT INTO aduan_warga (user_id,nama_pelapor,kategori,judul,lokasi,deskripsi) VALUES ('${U.w2}','Sari','k','j','l','d')`);
  check("S8b aduan atas nama user lain", r2.ok, r2.ok ? "" : r2.err);
}
// T5 sekretaris ubah rekening
{
  const r = await as("authenticated", U.sek, `UPDATE pengaturan_lingkungan SET nomor_rekening='0000000000' WHERE id='rt006_rw003'`);
  check("T5 sekretaris ubah rekening bank via REST", r.ok && r.n > 0, r.ok ? `rows=${r.n}` : r.err);
  const r2 = await as("anon", null, `SELECT nomor_rekening FROM pengaturan_lingkungan`);
  check("T5b anon membaca rekening bank", r2.ok && r2.rows.length > 0, r2.ok ? `${r2.rows.length} baris` : r2.err);
}

// ---- R*: pemisahan peran antar pengurus (matriks /hak-akses) ----
{
  const mk = async (nama) => (await db.query(`INSERT INTO surat_pengantar (user_id,nama_pemohon,nik_pemohon,nomor_kk,jenis_surat,keperluan,status)
    VALUES ('${U.w1}','${nama}','3201010101010011','${KKA}','Domisili','uji peran','menunggu_rt') RETURNING id`)).rows[0].id;
  let r = await as("authenticated", U.bdh, `SELECT nik FROM warga`);
  check("R1 bendahara membaca data warga perorangan (NIK)", r.ok && r.rows.length > 0, r.ok ? `${r.rows.length} baris` : r.err);
  const s1 = await mk("Uji R2");
  r = await as("authenticated", U.bdh, `UPDATE surat_pengantar SET status='disetujui_rt' WHERE id='${s1}'`);
  let st = (await db.query(`SELECT status FROM surat_pengantar WHERE id='${s1}'`)).rows[0].status;
  check("R2 bendahara mengesahkan surat", st === "disetujui_rt", r.ok ? `rows=${r.n}` : r.err);
  const s2 = await mk("Uji R3");
  r = await as("authenticated", U.sek, `UPDATE surat_pengantar SET status='disetujui_rt' WHERE id='${s2}'`);
  st = (await db.query(`SELECT status FROM surat_pengantar WHERE id='${s2}'`)).rows[0].status;
  check("R3 sekretaris mengesahkan surat", st === "disetujui_rt", r.ok ? `rows=${r.n}` : r.err);
  r = await as("authenticated", U.bdh, `INSERT INTO surat_pengantar (user_id,nama_pemohon,nik_pemohon,nomor_kk,jenis_surat,keperluan,status)
    VALUES ('${U.bdh}','Uji R4','3201010101010022','${KKB}','SKCK','palsu','disetujui_rt')`);
  check("R4 bendahara INSERT surat langsung berstatus disetujui", r.ok, r.ok ? "" : r.err);
  r = await as("authenticated", U.bdh, `SELECT nik_pemohon FROM surat_pengantar WHERE user_id <> '${U.bdh}'`);
  check("R5 bendahara membaca surat milik warga lain", r.ok && r.rows.length > 0, r.ok ? `${r.rows.length} baris` : r.err);
  r = await as("authenticated", U.bdh, `INSERT INTO pengumuman (judul,isi,kategori) VALUES ('Uji','uji','Umum')`);
  check("R6 bendahara menerbitkan pengumuman", r.ok, r.ok ? "" : r.err);
  r = await as("authenticated", U.bdh, `INSERT INTO kartu_keluarga (nomor_kk,kepala_keluarga,alamat,rt,rw) VALUES ('3201010101019999','Uji','Blok Z','006','003')`);
  check("R7 bendahara menambah KK", r.ok, r.ok ? "" : r.err);
}

if (phase !== "A") {
  console.log(`\n=== FASE ${phase}: alur normal (harus BERHASIL) ===`);
  const ok = (name, cond, d) => { console.log(`  [${cond ? "OK" : "!! GAGAL"}] ${name}${d ? "  — " + d : ""}`); if (!cond) results.push([name, true]); };

  // reset fixtures yang dirusak fase serangan (tidak ada yang berubah bila terblokir, tapi pastikan)
  await db.exec(`DELETE FROM surat_pengantar WHERE nama_pemohon='Budi A'`);

  const bills = (await db.query(`SELECT id, nomor_kk FROM iuran_warga WHERE periode='November 2026' ORDER BY nomor_kk`)).rows;
  const billA = bills.find(b => b.nomor_kk.trim() === KKA).id, billB = bills.find(b => b.nomor_kk.trim() === KKB).id;

  let r = await as("authenticated", U.w1, `SELECT submit_iuran_proof(ARRAY['${billB}']::uuid[], 'Budi', 'Transfer', 123, '${U.w1}/a.jpg')`);
  ok("warga TIDAK bisa mengajukan bukti untuk tagihan KK lain", !r.ok, r.err);
  r = await as("authenticated", U.w1, `SELECT submit_iuran_proof(ARRAY['${billA}']::uuid[], 'Budi', 'Transfer', 123, '${U.w2}/a.jpg')`);
  ok("bukti harus berada di folder milik sendiri", !r.ok, r.err);
  r = await as("authenticated", U.w1, `SELECT submit_iuran_proof(ARRAY['${billA}']::uuid[], 'Budi', 'Transfer', 5, '${U.w1}/a.jpg')`);
  ok("kode unik di luar 101-999 ditolak", !r.ok, r.err);
  r = await as("authenticated", U.w1, `SELECT submit_iuran_proof(ARRAY['${billA}']::uuid[], 'Budi', 'Transfer', 147, '${U.w1}/a.jpg') AS j`);
  ok("warga mengajukan bukti untuk tagihan KK sendiri; total dihitung server", r.ok && Number((r.rows[0].j).total_transfer) === 20147, r.ok ? JSON.stringify(r.rows[0].j) : r.err);

  r = await as("authenticated", U.w1, `SELECT settle_iuran(ARRAY['${billA}']::uuid[], 'Transfer')`);
  ok("warga TIDAK bisa memanggil settle_iuran", !r.ok, r.err);
  r = await as("authenticated", U.sek, `SELECT settle_iuran(ARRAY['${billA}']::uuid[], 'Transfer')`);
  ok("sekretaris TIDAK bisa memanggil settle_iuran", !r.ok, r.err);
  r = await as("authenticated", U.bdh, `SELECT settle_iuran(ARRAY['${billB}']::uuid[], 'Transfer')`);
  ok("tagihan tanpa bukti (belum menunggu_verifikasi) tidak bisa disetujui", !r.ok, r.err);
  r = await as("authenticated", U.bdh, `SELECT settle_iuran(ARRAY['${billA}']::uuid[], NULL) AS j`);
  ok("bendahara menyetujui bukti: lunas + kas = total_transfer", r.ok && Number(r.rows[0].j.nominal) === 20147, r.ok ? JSON.stringify(r.rows[0].j) : r.err);
  r = await as("authenticated", U.bdh, `SELECT settle_iuran(ARRAY['${billA}']::uuid[], NULL)`);
  ok("persetujuan kedua (dobel) ditolak", !r.ok, r.err);
  const kas = (await db.query(`SELECT count(*)::int AS n, sum(nominal)::int AS s FROM kas_lingkungan`)).rows[0];
  ok("kas hanya tercatat SEKALI", kas.n === 1 && kas.s === 20147, JSON.stringify(kas));
  r = await as("authenticated", U.w1, `UPDATE iuran_warga SET status='belum_lunas' WHERE id='${billA}'`);
  const st = (await db.query(`SELECT status FROM iuran_warga WHERE id='${billA}'`)).rows[0].status;
  ok("iuran lunas tidak bisa dibalik", st === "lunas", st);

  r = await as("authenticated", U.bdh, `SELECT record_iuran_manual('${KKB}', 'Desember 2026', 20000, 'Tunai') AS j`);
  ok("catat bayar tunai (tagihan baru) berhasil", r.ok, r.ok ? JSON.stringify(r.rows[0].j) : r.err);
  r = await as("authenticated", U.bdh, `SELECT record_iuran_manual('${KKB}', 'Desember 2026', 20000, 'Tunai')`);
  ok("catat bayar tunai kedua untuk periode sama ditolak", !r.ok, r.err);
  r = await as("authenticated", U.bdh, `SELECT record_iuran_manual('${KKB}', 'Januari 2027', -5, 'Tunai')`);
  ok("nominal negatif ditolak", !r.ok, r.err);

  // verifikasi publik
  const code = (await db.query(`SELECT kode_verifikasi FROM iuran_warga WHERE id='${billA}'`)).rows[0].kode_verifikasi;
  r = await as("anon", null, `SELECT verify_document_by_code('${code}') AS j`);
  ok("anon verifikasi kuitansi lunas via kode_verifikasi", r.ok && r.rows[0].j.found === true && r.rows[0].j.nik_tersamarkan.includes("******"), r.ok ? JSON.stringify(r.rows[0].j).slice(0, 160) : r.err);
  r = await as("anon", null, `SELECT verify_document_by_code('${billB}') AS j`);
  ok("tagihan belum lunas dianggap tidak ditemukan", r.ok && r.rows[0].j.found === false, r.ok ? "" : r.err);

  // surat: alur sah
  r = await as("authenticated", U.w2, `INSERT INTO surat_pengantar (user_id,nama_pemohon,nik_pemohon,nomor_kk,jenis_surat,keperluan,rt,rw) VALUES ('${U.w2}','Sari B','3201010101010022','${KKB}','SKU','usaha warung','006','003') RETURNING id`);
  ok("warga mengajukan surat (menunggu_rt) berhasil", r.ok, r.ok ? "" : r.err);
  const sid = r.rows?.[0]?.id;
  r = await as("authenticated", U.w2, `UPDATE surat_pengantar SET qr_code_token='SENDIRIAN12345' WHERE id='${sid}'`);
  ok("warga TIDAK bisa menanam qr_code_token sendiri", !r.ok, r.err);
  r = await as("authenticated", U.rt, `UPDATE surat_pengantar SET status='disetujui_rt' WHERE id='${sid}' RETURNING nomor_surat, qr_code_token, approved_by`);
  ok("ketua RT menyetujui: trigger menerbitkan nomor + token + approved_by", r.ok && r.rows[0].nomor_surat && r.rows[0].qr_code_token && r.rows[0].approved_by, r.ok ? r.rows[0].nomor_surat : r.err);
  const tok = r.rows?.[0]?.qr_code_token;
  r = await as("anon", null, `SELECT verify_document_by_code('${tok}') AS j`);
  ok("anon verifikasi surat sah via qr_code_token (NIK tersamar)", r.ok && r.rows[0].j.found && r.rows[0].j.nik_tersamarkan === "320101******0022", r.ok ? r.rows[0].j.nik_tersamarkan : r.err);
  r = await as("authenticated", U.rt, `UPDATE surat_pengantar SET status='ditolak_rt' WHERE id='${sid}'`);
  ok("surat yang sudah disetujui tidak bisa dibatalkan", !r.ok, r.err);

  // profiles
  r = await as("authenticated", U.w1, `UPDATE profiles SET no_wa='08123456789', alamat_blok='A1' WHERE id='${U.w1}'`);
  ok("warga tetap bisa ubah no_wa/alamat sendiri", r.ok && r.n === 1, r.ok ? "" : r.err);
  r = await as("authenticated", U.sek, `UPDATE profiles SET nomor_kk='${KKA}' WHERE id='${U.w2}'`);
  ok("pengurus tetap bisa menautkan nomor_kk warga", r.ok && r.n === 1, r.ok ? "" : r.err);
  await db.exec(`UPDATE profiles SET nomor_kk='${KKB}' WHERE id='${U.w2}'`);
  r = await as("authenticated", U.sek, `UPDATE profiles SET role='admin' WHERE id='${U.sek}'`);
  ok("sekretaris TIDAK bisa menaikkan perannya", !r.ok, r.err);
  r = await as("authenticated", U.rt, `UPDATE profiles SET status_verifikasi='terverifikasi' WHERE id='${U.w2}'`);
  ok("ketua RT tetap bisa mengubah status verifikasi", r.ok, r.ok ? "" : r.err);

  // app_metadata role dihormati
  await db.exec(`INSERT INTO auth.users (id,email,raw_app_meta_data) VALUES ('88888888-8888-8888-8888-888888888888','pengurus@example.com','{"role":"bendahara"}')`);
  const pr = (await db.query(`SELECT role,status_verifikasi FROM profiles WHERE id='88888888-8888-8888-8888-888888888888'`)).rows[0];
  ok("akun dibuat admin dengan app_metadata.role='bendahara' tetap jadi bendahara", pr.role === "bendahara" && pr.status_verifikasi === "terverifikasi", JSON.stringify(pr));

  // lockout
  for (let i = 0; i < 5; i++) await as("service_role", null, `SELECT * FROM record_failed_login('3201010101010011')`);
  r = await as("service_role", null, `SELECT * FROM check_login_lockout('3201010101010011')`);
  ok("service_role: 5x gagal => terkunci", r.ok && r.rows[0].is_locked === true, r.ok ? "" : r.err);
  r = await as("service_role", null, `SELECT * FROM resolve_login_identifier('3201010101010011')`);
  ok("resolve_login_identifier (service_role) menemukan akun via NIK", r.ok && r.rows[0]?.email?.includes("@"), r.ok ? JSON.stringify(r.rows[0]) : r.err);
  r = await as("anon", null, `SELECT * FROM resolve_login_identifier('3201010101010011')`);
  ok("anon TIDAK bisa resolve_login_identifier", !r.ok, r.err);
  await db.exec(`UPDATE auth.users SET encrypted_password='hash-baru' WHERE id='${U.w1}'`);
  r = await as("service_role", null, `SELECT * FROM check_login_lockout('3201010101010011')`);
  ok("ganti password sungguhan membuka lockout (trigger)", r.ok && r.rows[0].is_locked === false, r.ok ? "" : r.err);
  r = await as("authenticated", U.rt, `SELECT admin_unlock_resident_account('3201010101010011')`);
  ok("ketua RT bisa membuka kunci via RPC (get_user_role sudah ada)", r.ok, r.ok ? "" : r.err);
  r = await as("authenticated", U.bdh, `SELECT admin_unlock_resident_account('3201010101010011')`);
  ok("bendahara TIDAK bisa membuka kunci via RPC", !r.ok, r.err);

  // audit otomatis
  const au = (await db.query(`SELECT count(*)::int n FROM audit_logs WHERE action LIKE 'DB_%'`)).rows[0].n;
  ok("trigger audit mencatat perubahan kas/iuran/surat", au > 0, `${au} baris`);
  r = await as("authenticated", U.bdh, `UPDATE pengaturan_lingkungan SET no_wa_bendahara='6285700000000' WHERE id='rt006_rw003'`);
  ok("bendahara tetap bisa ubah pengaturan lingkungan", r.ok && r.n === 1, r.ok ? "" : r.err);
  r = await as("authenticated", U.w1, `SELECT count(*)::int n FROM pengaturan_lingkungan`);
  ok("pengguna login tetap bisa baca pengaturan lingkungan", r.ok && r.rows[0].n === 1, r.ok ? "" : r.err);

  if (phase === "C" || phase === "D") {
    r = await as("authenticated", U.sek, `SELECT count(*)::int n FROM warga`);
    ok("sekretaris tetap bisa membaca data warga", r.ok && r.rows[0].n >= 2, r.ok ? `${r.rows[0].n} baris` : r.err);
    r = await as("authenticated", U.sek, `INSERT INTO pengumuman (judul,isi,kategori) VALUES ('Rapat','rapat warga','Rapat') RETURNING id`);
    ok("sekretaris tetap bisa menerbitkan pengumuman", r.ok, r.ok ? "" : r.err);
    r = await as("authenticated", U.bdh, `SELECT count(*)::int n FROM kartu_keluarga`);
    ok("bendahara tetap bisa membaca daftar KK untuk tagihan", r.ok && r.rows[0].n >= 2, r.ok ? `${r.rows[0].n} KK` : r.err);
    r = await as("authenticated", U.bdh, `SELECT count(*)::int n FROM iuran_warga`);
    ok("bendahara tetap bisa membaca semua iuran", r.ok && r.rows[0].n >= 2, r.ok ? "" : r.err);
    const sid = (await db.query(`INSERT INTO surat_pengantar (user_id,nama_pemohon,nik_pemohon,nomor_kk,jenis_surat,keperluan,status,rt,rw)
      VALUES ('${U.w1}','Uji C','3201010101010011','${KKA}','Domisili','uji','menunggu_rt','006','003') RETURNING id`)).rows[0].id;
    r = await as("authenticated", U.sek, `UPDATE surat_pengantar SET status='ditolak_rt', catatan_penolakan='berkas kurang' WHERE id='${sid}'`);
    ok("sekretaris tetap bisa menolak surat (verifikasi berkas)", r.ok && r.n === 1, r.ok ? "" : r.err);
    const sid2 = (await db.query(`INSERT INTO surat_pengantar (user_id,nama_pemohon,nik_pemohon,nomor_kk,jenis_surat,keperluan,status,rt,rw)
      VALUES ('${U.w1}','Uji C2','3201010101010011','${KKA}','Domisili','uji','menunggu_rt','006','003') RETURNING id`)).rows[0].id;
    r = await as("authenticated", U.rt, `UPDATE surat_pengantar SET status='disetujui_rt' WHERE id='${sid2}' RETURNING nomor_surat`);
    ok("ketua RT tetap bisa mengesahkan surat", r.ok && r.rows[0]?.nomor_surat, r.ok ? r.rows[0]?.nomor_surat : r.err);
    r = await as("authenticated", U.w1, `SELECT count(*)::int n FROM warga`);
    ok("warga tetap bisa melihat anggota keluarganya sendiri", r.ok && r.rows[0].n === 1, r.ok ? `${r.rows[0].n} baris` : r.err);
    r = await as("authenticated", U.w1, `SELECT count(*)::int n FROM surat_pengantar`);
    ok("warga tetap bisa melihat suratnya sendiri", r.ok && r.rows[0].n >= 1, r.ok ? `${r.rows[0].n} surat` : r.err);
  }
}

const bad = results.filter(([, v]) => v).length;
if (phase === "D") {
  console.log(`\n=== FASE D: hak eksekusi fungsi ===`);
  const priv = async (role, fn) => (await db.query(`SELECT has_function_privilege('${role}', '${fn}', 'execute') x`)).rows[0].x;
  for (const fn of ["public.fn_audit_row_change()", "public.handle_new_user()", "public.prevent_privilege_escalation()", "public.is_pengurus()", "public.is_keuangan()", "public.get_user_role()"])
    check(`D anon EXECUTE ${fn}`, await priv("anon", fn));
  check("D authenticated EXECUTE trigger fn_audit_row_change()", await priv("authenticated", "public.fn_audit_row_change()"));
  const keep = await priv("authenticated", "public.is_pengurus()") && await priv("anon", "public.verify_document_by_code(text)");
  check("D is_pengurus untuk authenticated & verifikasi publik untuk anon HILANG", !keep);
  const v = await as("anon", null, `SELECT public.verify_document_by_code('abcdefgh') r`);
  check("D anon tidak bisa memanggil verify_document_by_code", !v.ok, v.err);
}

console.log(`\nRingkasan fase ${phase}: ${phase === "A" ? bad + " eksploit berhasil dari " + results.length + " serangan" : bad + " masalah tersisa"}`);
process.exit(phase !== "A" && bad > 0 ? 2 : 0);
