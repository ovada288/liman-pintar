import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * RT/RW resmi diambil dari tabel pengaturan_lingkungan (sumber data nyata),
 * bukan dari nilai bawaan di kode. Mengembalikan null bila belum dikonfigurasi.
 */
export async function getRtRw(supabase: SupabaseClient<any>): Promise<{ rt: string; rw: string } | null> {
  const { data } = await supabase
    .from("pengaturan_lingkungan")
    .select("rt, rw")
    .eq("id", "rt006_rw003")
    .maybeSingle();
  return data?.rt && data?.rw ? { rt: data.rt, rw: data.rw } : null;
}
