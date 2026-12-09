"use server";

import { createClient } from "@/lib/supabase/server";
import { requireVerifiedUser, ROLES_PENGURUS } from "@/lib/auth/guards";
import { getRtRw } from "@/lib/lingkungan";
import { isOwnStoragePath } from "@/lib/security";
import { validateNIK } from "@/lib/validation";
import { reportErrorToApmia } from "@/lib/apmiaReporter";
import { revalidatePath } from "next/cache";

export interface SubmitSuratResponse {
  success: boolean;
  message?: string;
  error?: string;
  data?: any;
}

/**
 * Ajukan surat pengantar. Identitas pemohon (nama, nomor KK) diambil dari data kependudukan
 * (tabel warga) berdasarkan NIK — bukan dari isian klien. Warga hanya boleh mengajukan untuk
 * anggota KK-nya sendiri; pengurus boleh untuk warga mana pun.
 */
export async function submitSuratPengantarAction(payload: {
  nama_pemohon?: string;
  nik_pemohon: string;
  nomor_kk?: string;
  jenis_surat: string;
  keperluan: string;
  dokumen_syarat_url?: string | null;
}): Promise<SubmitSuratResponse> {
  try {
    const guard = await requireVerifiedUser(
      "Akun Anda berstatus 'Menunggu Verifikasi Pengurus RT'. Pengajuan surat pengantar resmi hanya dapat diproses setelah identitas kependudukan diverifikasi oleh pengurus."
    );
    if (!guard.ok) return { success: false, error: guard.error };
    const { user, profile } = guard;
    const isPengurus = ROLES_PENGURUS.includes(profile.role);

    const nikCheck = validateNIK(payload.nik_pemohon);
    if (!nikCheck.isValid) return { success: false, error: nikCheck.error };

    const jenisSurat = payload.jenis_surat?.trim();
    if (!jenisSurat || jenisSurat.length > 100) {
      return { success: false, error: "Jenis surat pengantar wajib dipilih." };
    }
    const keperluan = payload.keperluan?.trim();
    if (!keperluan || keperluan.length < 5) {
      return { success: false, error: "Keperluan surat wajib dijelaskan secara rinci (minimal 5 karakter)." };
    }
    if (keperluan.length > 1000) {
      return { success: false, error: "Keperluan surat terlalu panjang (maksimal 1000 karakter)." };
    }
    if (payload.dokumen_syarat_url && !isOwnStoragePath(payload.dokumen_syarat_url, user.id)) {
      return { success: false, error: "Berkas persyaratan tidak valid. Unggah ulang dokumen Anda." };
    }

    const supabase = await createClient();

    // Data kependudukan resmi. RLS membatasi warga hanya pada anggota KK-nya sendiri.
    const { data: warga } = await supabase
      .from("warga")
      .select("nik, nama_lengkap, nomor_kk")
      .eq("nik", payload.nik_pemohon.trim())
      .maybeSingle();

    if (!warga || (!isPengurus && warga.nomor_kk?.trim() !== profile.nomor_kk?.trim())) {
      return {
        success: false,
        error: "NIK pemohon tidak ditemukan pada data Kartu Keluarga Anda. Hubungi Pengurus RT bila data belum terdaftar.",
      };
    }

    const wilayah = await getRtRw(supabase);
    if (!wilayah) {
      return { success: false, error: "RT/RW belum diatur. Hubungi Pengurus untuk melengkapi Pengaturan Lingkungan." };
    }

    const { data, error: insertError } = await (supabase.from("surat_pengantar") as any)
      .insert({
        user_id: user.id,
        nama_pemohon: warga.nama_lengkap,
        nik_pemohon: warga.nik.trim(),
        nomor_kk: warga.nomor_kk.trim(),
        jenis_surat: jenisSurat,
        keperluan,
        dokumen_syarat_url: payload.dokumen_syarat_url || null,
        status: "menunggu_rt",
        rt: wilayah.rt,
        rw: wilayah.rw,
      })
      .select()
      .single();

    if (insertError) {
      console.error("Kesalahan database saat menyimpan surat pengantar:", insertError);
      await reportErrorToApmia(new Error(insertError.message), {
        route: "/actions/surat",
        method: "POST",
        source: "submitSuratPengantarAction",
        severity: "SEV-1",
      });
      return { success: false, error: "Gagal menyimpan permohonan surat. Silakan coba lagi." };
    }

    revalidatePath("/surat");
    revalidatePath("/beranda-warga");

    return {
      success: true,
      message: "Permohonan surat pengantar berhasil diajukan dan sedang menunggu verifikasi RT.",
      data,
    };
  } catch (err: unknown) {
    await reportErrorToApmia(err, {
      route: "/actions/surat",
      method: "POST",
      source: "submitSuratPengantarAction",
      severity: "SEV-1",
    });
    return { success: false, error: "Terjadi kesalahan server tidak terduga." };
  }
}
