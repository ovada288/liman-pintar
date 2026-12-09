"use server";

import { createClient } from "@/lib/supabase/server";
import { requireRole, ROLES_PENGURUS, ROLES_KUNCI_AKUN } from "@/lib/auth/guards";
import { getRtRw } from "@/lib/lingkungan";
import { validateNIK, validateNomorKK } from "@/lib/validation";
import { revalidatePath } from "next/cache";

export interface ActionResponse {
  success: boolean;
  message?: string;
  error?: string;
  data?: any;
}

const JENIS_KELAMIN = ["Laki-laki", "Perempuan"];
const STATUS_HUNIAN = ["Tetap", "Kontrak", "Kos"];

function isUniqueViolation(err: { code?: string; message?: string }): boolean {
  const m = err.message?.toLowerCase() ?? "";
  return err.code === "23505" || m.includes("duplicate") || m.includes("unique");
}

/** Daftarkan KK baru beserta kepala keluarga. Hanya Pengurus terverifikasi. */
export async function tambahKartuKeluargaAction(payload: {
  nomor_kk: string;
  nama_kepala: string;
  nik_kepala: string;
  alamat_blok: string;
  jenis_kelamin: string;
  no_wa?: string;
  status_hunian?: string;
  scan_kk_url?: string | null;
}): Promise<ActionResponse> {
  try {
    const guard = await requireRole(ROLES_PENGURUS, "Akses ditolak: Hanya Pengurus RT/RW yang berwenang menambahkan data Kartu Keluarga.");
    if (!guard.ok) return { success: false, error: guard.error };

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
    if (!JENIS_KELAMIN.includes(payload.jenis_kelamin)) {
      return { success: false, error: "Jenis kelamin kepala keluarga wajib dipilih." };
    }
    const statusHunian = payload.status_hunian || "Tetap";
    if (!STATUS_HUNIAN.includes(statusHunian)) {
      return { success: false, error: "Status hunian tidak valid." };
    }

    const supabase = await createClient();
    const wilayah = await getRtRw(supabase);
    if (!wilayah) {
      return { success: false, error: "RT/RW belum diatur. Lengkapi Pengaturan Lingkungan terlebih dahulu." };
    }

    const cleanKK = payload.nomor_kk.trim();
    const cleanNIK = payload.nik_kepala.trim();
    const namaKepala = payload.nama_kepala.trim();

    const { data: insertedKK, error: kkError } = await (supabase.from("kartu_keluarga") as any)
      .insert({
        nomor_kk: cleanKK,
        kepala_keluarga: namaKepala,
        alamat: payload.alamat_blok.trim(),
        rt: wilayah.rt,
        rw: wilayah.rw,
        status_hunian: statusHunian,
        status_keaktifan: "aktif",
        scan_kk_url: payload.scan_kk_url || null,
      })
      .select()
      .single();

    if (kkError) {
      if (isUniqueViolation(kkError)) {
        return {
          success: false,
          error: "Nomor Kartu Keluarga (KK) ini sudah terdaftar dalam sistem LIMAN PINTAR. Silakan periksa kembali data kependudukan warga.",
        };
      }
      return { success: false, error: `Gagal menyimpan Kartu Keluarga: ${kkError.message}` };
    }

    const { error: wargaError } = await (supabase.from("warga") as any).insert({
      nomor_kk: cleanKK,
      nik: cleanNIK,
      nama_lengkap: namaKepala,
      hubungan_keluarga: "Kepala Keluarga",
      jenis_kelamin: payload.jenis_kelamin,
      no_telepon: payload.no_wa?.trim() || null,
    });

    if (wargaError) {
      // KK sudah terlanjur tersimpan; kembalikan agar tidak ada KK tanpa kepala keluarga.
      await (supabase.from("kartu_keluarga") as any).delete().eq("nomor_kk", cleanKK);
      if (isUniqueViolation(wargaError)) {
        return {
          success: false,
          error: "Nomor Induk Kependudukan (NIK) kepala keluarga ini sudah terdaftar dalam sistem LIMAN PINTAR. Satu NIK hanya dapat didaftarkan satu kali.",
        };
      }
      return { success: false, error: `Gagal menyimpan kepala keluarga: ${wargaError.message}` };
    }

    // Tagihan iuran untuk KK baru diterbitkan oleh sinkronisasi iuran (sesuai tarif resmi),
    // bukan dengan nominal bawaan di sini.
    revalidatePath("/warga");
    revalidatePath("/kas");

    return {
      success: true,
      message: `Kartu Keluarga No. ${cleanKK} berhasil didaftarkan.`,
      data: { ...insertedKK, jumlah_anggota: 1 },
    };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : "Terjadi kesalahan internal server." };
  }
}

/** Tambah anggota keluarga ke KK yang sudah ada. Hanya Pengurus terverifikasi. */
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
    const guard = await requireRole(ROLES_PENGURUS, "Akses ditolak: Hanya Pengurus RT/RW yang berwenang menambahkan anggota keluarga.");
    if (!guard.ok) return { success: false, error: guard.error };

    const valKK = validateNomorKK(payload.nomor_kk);
    if (!valKK.isValid) return { success: false, error: valKK.error };
    const valNIK = validateNIK(payload.nik);
    if (!valNIK.isValid) return { success: false, error: valNIK.error };
    if (!payload.nama_lengkap || payload.nama_lengkap.trim().length < 3) {
      return { success: false, error: "Nama lengkap anggota keluarga wajib diisi minimal 3 karakter." };
    }
    if (!JENIS_KELAMIN.includes(payload.jenis_kelamin)) {
      return { success: false, error: "Jenis kelamin wajib dipilih." };
    }
    if (!payload.hubungan_keluarga?.trim()) {
      return { success: false, error: "Hubungan keluarga wajib dipilih." };
    }

    const cleanNIK = payload.nik.trim();
    const cleanKK = payload.nomor_kk.trim();
    const supabase = await createClient();

    const { data, error: insertError } = await (supabase.from("warga") as any)
      .insert({
        nomor_kk: cleanKK,
        nik: cleanNIK,
        nama_lengkap: payload.nama_lengkap.trim(),
        hubungan_keluarga: payload.hubungan_keluarga.trim(),
        jenis_kelamin: payload.jenis_kelamin,
        tempat_lahir: payload.tempat_lahir?.trim() || null,
        tanggal_lahir: payload.tanggal_lahir || null,
        agama: payload.agama || null,
        pekerjaan: payload.pekerjaan?.trim() || null,
        status_kawin: payload.status_kawin || null,
        no_telepon: payload.no_telepon?.trim() || null,
        foto_ktp_url: payload.foto_ktp_url || null,
      })
      .select()
      .single();

    if (insertError) {
      if (isUniqueViolation(insertError)) {
        return {
          success: false,
          error: "Nomor Induk Kependudukan (NIK) anggota keluarga ini sudah terdaftar dalam sistem LIMAN PINTAR. Satu NIK hanya dapat didaftarkan satu kali.",
        };
      }
      return { success: false, error: `Gagal menambahkan anggota keluarga: ${insertError.message}` };
    }

    revalidatePath(`/warga/${cleanKK}`);
    revalidatePath("/warga");
    return { success: true, message: `Anggota keluarga (${payload.nama_lengkap}) berhasil ditambahkan ke KK.`, data };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : "Terjadi kesalahan internal server." };
  }
}

/** Ubah status keaktifan KK ('aktif' | 'pindah' | 'nonaktif') — pengganti penghapusan permanen. */
export async function ubahStatusKeaktifanKKAction(payload: {
  nomor_kk: string;
  status_keaktifan: "aktif" | "pindah" | "nonaktif";
}): Promise<ActionResponse> {
  try {
    const guard = await requireRole(ROLES_KUNCI_AKUN, "Akses ditolak: Hanya Pengurus RT/RW yang berwenang mengubah status keaktifan Kartu Keluarga.");
    if (!guard.ok) return { success: false, error: guard.error };

    const cleanKK = payload.nomor_kk?.trim();
    if (!validateNomorKK(cleanKK).isValid) return { success: false, error: "Nomor KK tidak valid." };
    if (!["aktif", "pindah", "nonaktif"].includes(payload.status_keaktifan)) {
      return { success: false, error: "Status keaktifan harus berupa 'aktif', 'pindah', atau 'nonaktif'." };
    }

    const supabase = await createClient();
    const { data: updated, error: updError } = await (supabase.from("kartu_keluarga") as any)
      .update({ status_keaktifan: payload.status_keaktifan, updated_at: new Date().toISOString() })
      .eq("nomor_kk", cleanKK)
      .select("nomor_kk");

    if (updError) return { success: false, error: `Gagal memperbarui status keaktifan KK: ${updError.message}` };
    if (!updated || updated.length === 0) return { success: false, error: "Kartu Keluarga tidak ditemukan." };

    revalidatePath(`/warga/${cleanKK}`);
    revalidatePath("/warga");
    revalidatePath("/kas");
    return {
      success: true,
      message: `Status keaktifan Kartu Keluarga ${cleanKK} berhasil diubah menjadi "${payload.status_keaktifan.toUpperCase()}".`,
    };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : "Terjadi kesalahan internal server." };
  }
}
