"use server";

import { createClient, getCurrentUser } from "@/lib/supabase/server";
import { validateNIK, validateNomorKK, validateKartuKeluargaInput } from "@/lib/validation";
import { revalidatePath } from "next/cache";

export interface ActionResponse {
  success: boolean;
  message?: string;
  error?: string;
  data?: any;
}

/**
 * Server action to register a new Kartu Keluarga and head of household.
 * Only authorized Pengurus RT/RW can execute this.
 */
export async function tambahKartuKeluargaAction(payload: {
  nomor_kk: string;
  nama_kepala: string;
  nik_kepala: string;
  alamat_blok: string;
  no_wa?: string;
  status_hunian?: string;
  scan_kk_url?: string | null;
}): Promise<ActionResponse> {
  try {
    // 1. Verify Authentication & Cached Pengurus Role strictly from public.profiles
    const [{ user, profile }, supabase] = await Promise.all([
      getCurrentUser(),
      createClient(),
    ]);

    if (!user) {
      return { success: false, error: "Sesi tidak valid. Silakan login kembali." };
    }

    const isPengurus =
      profile?.role &&
      ["ketua_rt", "ketua_rw", "sekretaris", "bendahara", "admin"].includes(profile.role);

    if (!isPengurus) {
      return {
        success: false,
        error: "Akses ditolak: Hanya Pengurus RT/RW yang berwenang menambahkan data Kartu Keluarga.",
      };
    }

    // 2. Strict Input Validation
    const valKK = validateNomorKK(payload.nomor_kk);
    if (!valKK.isValid) return { success: false, error: valKK.error };

    const valNIK = validateNIK(payload.nik_kepala);
    if (!valNIK.isValid) return { success: false, error: valNIK.error };

    if (!payload.nama_kepala || payload.nama_kepala.trim().length < 3) {
      return { success: false, error: "Nama kepala keluarga wajib diisi minimal 3 karakter." };
    }

    if (!payload.alamat_blok || payload.alamat_blok.trim().length < 3) {
      return { success: false, error: "Alamat/Blok rumah wajib diisi dengan jelas." };
    }

    const cleanKK = payload.nomor_kk.trim();
    const cleanNIK = payload.nik_kepala.trim();

    // 3. Insert Kartu Keluarga
    const { data: insertedKK, error: kkError } = await (supabase.from("kartu_keluarga") as any)
      .insert({
        nomor_kk: cleanKK,
        kepala_keluarga: payload.nama_kepala.trim(),
        alamat: payload.alamat_blok.trim(),
        rt: profile?.rt || "006",
        rw: profile?.rw || "003",
        status_hunian: payload.status_hunian || "Tetap",
        status_keaktifan: "aktif",
        scan_kk_url: payload.scan_kk_url || null,
      })
      .select()
      .single();

    if (kkError) {
      if (
        kkError.code === "23505" ||
        kkError.message?.toLowerCase().includes("duplicate") ||
        kkError.message?.toLowerCase().includes("unique")
      ) {
        return {
          success: false,
          error: "Nomor Kartu Keluarga (KK) ini sudah terdaftar dalam sistem LIMAN PINTAR. Silakan periksa kembali data kependudukan warga.",
        };
      }
      return { success: false, error: `Gagal menyimpan Kartu Keluarga: ${kkError.message}` };
    }

    // 4. Insert Kepala Keluarga into warga
    const { error: wargaError } = await (supabase.from("warga") as any).insert({
      nomor_kk: cleanKK,
      nik: cleanNIK,
      nama_lengkap: payload.nama_kepala.trim(),
      hubungan_keluarga: "Kepala Keluarga",
      jenis_kelamin: "Laki-laki",
      no_telepon: payload.no_wa?.trim() || null,
    });

    if (wargaError) {
      if (
        wargaError.code === "23505" ||
        wargaError.message?.toLowerCase().includes("duplicate") ||
        wargaError.message?.toLowerCase().includes("unique")
      ) {
        return {
          success: false,
          error: "Nomor Induk Kependudukan (NIK) kepala keluarga ini sudah terdaftar dalam sistem LIMAN PINTAR. Satu NIK hanya dapat didaftarkan satu kali.",
        };
      }
      console.warn("Warga kepala keluarga warning:", wargaError.message);
    }

    // 5. Initial entry for iuran_warga
    const currentMonth = new Date().toLocaleString("id-ID", { month: "long", year: "numeric" });
    await (supabase.from("iuran_warga") as any).insert({
      nomor_kk: cleanKK,
      nama_kepala_keluarga: payload.nama_kepala.trim(),
      blok_rumah: payload.alamat_blok.trim(),
      periode: currentMonth,
      nominal: 50000,
      status: "belum_lunas",
    });

    revalidatePath("/warga");
    revalidatePath("/kas");

    return {
      success: true,
      message: `Kartu Keluarga No. ${cleanKK} berhasil didaftarkan.`,
      data: insertedKK
        ? { ...insertedKK, jumlah_anggota: 1 }
        : {
            nomor_kk: cleanKK,
            kepala_keluarga: payload.nama_kepala.trim(),
            alamat: payload.alamat_blok.trim(),
            rt: profile?.rt || "006",
            rw: profile?.rw || "003",
            status_hunian: payload.status_hunian || "Tetap",
            status_keaktifan: "aktif",
            jumlah_anggota: 1,
            created_at: new Date().toISOString(),
          },
    };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Terjadi kesalahan internal server.";
    return { success: false, error: msg };
  }
}

/**
 * Server action to add a family member (warga) to an existing Kartu Keluarga.
 */
export async function tambahAnggotaWargaAction(payload: {
  nomor_kk: string;
  nik: string;
  nama_lengkap: string;
  hubungan_keluarga: string;
  jenis_kelamin: string;
  tempat_lahir?: string;
  tanggal_lahir?: string;
  agama?: string;
  pekerjaan?: string;
  status_kawin?: string;
  no_telepon?: string;
  foto_ktp_url?: string | null;
}): Promise<ActionResponse> {
  try {
    const supabase = await createClient();

    // 1. Verify Authentication & Role strictly from public.profiles
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { success: false, error: "Sesi login tidak valid." };
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();

    const isPengurus =
      profile?.role &&
      ["ketua_rt", "ketua_rw", "sekretaris", "bendahara", "admin"].includes(profile.role);

    if (!isPengurus) {
      return {
        success: false,
        error: "Akses ditolak: Hanya Pengurus RT/RW yang berwenang menambahkan anggota keluarga.",
      };
    }

    // 2. Strict Input Validation
    const valKK = validateNomorKK(payload.nomor_kk);
    if (!valKK.isValid) return { success: false, error: valKK.error };

    const valNIK = validateNIK(payload.nik);
    if (!valNIK.isValid) return { success: false, error: valNIK.error };

    if (!payload.nama_lengkap || payload.nama_lengkap.trim().length < 3) {
      return { success: false, error: "Nama lengkap anggota keluarga wajib diisi minimal 3 karakter." };
    }

    const cleanNIK = payload.nik.trim();
    const cleanKK = payload.nomor_kk.trim();

    // 3. Insert into warga
    const { data, error: insertError } = await (supabase.from("warga") as any)
      .insert({
        nomor_kk: cleanKK,
        nik: cleanNIK,
        nama_lengkap: payload.nama_lengkap.trim(),
        hubungan_keluarga: payload.hubungan_keluarga,
        jenis_kelamin: payload.jenis_kelamin,
        tempat_lahir: payload.tempat_lahir?.trim() || null,
        tanggal_lahir: payload.tanggal_lahir || null,
        agama: payload.agama || "Islam",
        pekerjaan: payload.pekerjaan?.trim() || null,
        status_kawin: payload.status_kawin || "Belum Kawin",
        no_telepon: payload.no_telepon?.trim() || null,
        foto_ktp_url: payload.foto_ktp_url || null,
      })
      .select()
      .single();

    if (insertError) {
      if (
        insertError.code === "23505" ||
        insertError.message?.toLowerCase().includes("duplicate") ||
        insertError.message?.toLowerCase().includes("unique")
      ) {
        return {
          success: false,
          error: "Nomor Induk Kependudukan (NIK) anggota keluarga ini sudah terdaftar dalam sistem LIMAN PINTAR. Satu NIK hanya dapat didaftarkan satu kali.",
        };
      }
      return {
        success: false,
        error: `Gagal menambahkan anggota keluarga: ${insertError.message}`,
      };
    }

    revalidatePath(`/warga/${cleanKK}`);
    revalidatePath("/warga");

    return {
      success: true,
      message: `Anggota keluarga (${payload.nama_lengkap}) berhasil ditambahkan ke KK.`,
      data,
    };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Terjadi kesalahan internal server.";
    return { success: false, error: msg };
  }
}

/**
 * Server action to update Kartu Keluarga active status ('aktif' | 'pindah' | 'nonaktif').
 * Replaces permanent deletion to prevent foreign key errors.
 */
export async function ubahStatusKeaktifanKKAction(payload: {
  nomor_kk: string;
  status_keaktifan: "aktif" | "pindah" | "nonaktif";
}): Promise<ActionResponse> {
  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { success: false, error: "Sesi tidak valid. Silakan login kembali." };
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();

    const isPengurus =
      profile?.role &&
      ["ketua_rt", "ketua_rw", "sekretaris", "admin"].includes(profile.role);

    if (!isPengurus) {
      return {
        success: false,
        error: "Akses ditolak: Hanya Pengurus RT/RW yang berwenang mengubah status keaktifan Kartu Keluarga.",
      };
    }

    const cleanKK = payload.nomor_kk?.trim();
    if (!cleanKK) {
      return { success: false, error: "Nomor KK tidak valid." };
    }

    const newStatus = payload.status_keaktifan;
    if (!["aktif", "pindah", "nonaktif"].includes(newStatus)) {
      return { success: false, error: "Status keaktifan harus berupa 'aktif', 'pindah', atau 'nonaktif'." };
    }

    const { error: updError } = await (supabase.from("kartu_keluarga") as any)
      .update({
        status_keaktifan: newStatus,
        updated_at: new Date().toISOString(),
      })
      .eq("nomor_kk", cleanKK);

    if (updError) {
      return { success: false, error: `Gagal memperbarui status keaktifan KK: ${updError.message}` };
    }

    revalidatePath(`/warga/${cleanKK}`);
    revalidatePath("/warga");
    revalidatePath("/kas");

    return {
      success: true,
      message: `Status keaktifan Kartu Keluarga ${cleanKK} berhasil diubah menjadi "${newStatus.toUpperCase()}".`,
    };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Terjadi kesalahan internal server.";
    return { success: false, error: msg };
  }
}
