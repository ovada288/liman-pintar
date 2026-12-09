/**
 * Konfigurasi Supabase yang GAGAL-AMAN: bila variabel lingkungan tidak ada, lempar error
 * (bukan diam-diam memakai URL/kunci contoh atau menurunkan service key menjadi anon key).
 *
 * Catatan: NEXT_PUBLIC_* harus dirujuk secara literal agar ikut di-inline oleh bundler klien.
 */
export function getSupabaseEnv(): { url: string; anonKey: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()
    .replace(/\/rest\/v1\/?$/, "")
    .replace(/\/+$/, "");
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (!url || !/^https?:\/\//.test(url) || !anonKey || anonKey.includes("TEMPEL")) {
    throw new Error(
      "Konfigurasi Supabase tidak lengkap: isi NEXT_PUBLIC_SUPABASE_URL dan NEXT_PUBLIC_SUPABASE_ANON_KEY."
    );
  }
  return { url, anonKey };
}

/** Hanya untuk server. Tidak pernah jatuh ke anon key. */
export function getServiceRoleKey(): string {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!key || key.includes("TEMPEL")) {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY belum dikonfigurasi di lingkungan server.");
  }
  return key;
}
