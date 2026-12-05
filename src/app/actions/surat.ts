"use server";

import { createClient, getCurrentUser } from "@/lib/supabase/server";
import { validateSuratPengantarInput, validateNIK, validateNomorKK } from "@/lib/validation";
import { reportErrorToApmia } from "@/lib/apmiaReporter";
import { revalidatePath } from "next/cache";

export interface SubmitSuratResponse {
  success: boolean;
  message?: string;
  error?: string;
  data?: any;
}

export async function submitSuratPengantarAction(payload: {
  nama_pemohon: string;
  nik_pemohon: string;
  nomor_kk: string;
  jenis_surat: string;
  keperluan: string;
  dokumen_syarat_url?: string | null;
}): Promise<SubmitSuratResponse> {
  try {
    // 1. Verify Authentication & Cached Profile in single memoized server lookup
    const [{ user, profile }, supabase] = await Promise.all([
      getCurrentUser(),
      createClient(),
    ]);

    if (!user) {
      return {
        success: false,
        error: "Sesi Anda tidak valid atau telah berakhir. Silakan login kembali.",
      };
    }

    const isVerified = profile?.status_verifikasi === "terverifikasi";
    const isPengurus =
      profile?.role &&
      ["ketua_rt", "ketua_rw", "sekretaris", "bendahara", "admin"].includes(profile.role);

    if (!isVerified && !isPengurus) {
      return {
        success: false,
        error:
          "Akun Anda berstatus 'Menunggu Verifikasi Pengurus RT'. Pengajuan surat pengantar resmi hanya dapat diproses setelah identitas kependudukan diverifikasi oleh pengurus.",
      };
    }

    // 3. Strict Server-Side Input Validation
    const nikCheck = validateNIK(payload.nik_pemohon);
    if (!nikCheck.isValid) {
      return { success: false, error: nikCheck.error };
    }

    const kkCheck = validateNomorKK(payload.nomor_kk);
    if (!kkCheck.isValid) {
      return { success: false, error: kkCheck.error };
    }

    if (!payload.nama_pemohon || payload.nama_pemohon.trim().length < 3) {
      return {
        success: false,
        error: "Nama pemohon wajib diisi minimal 3 karakter sesuai KTP.",
      };
    }

    if (!payload.keperluan || payload.keperluan.trim().length < 5) {
      return {
        success: false,
        error: "Keperluan surat wajib dijelaskan secara rinci (minimal 5 karakter).",
      };
    }

    // 4. Insert into surat_pengantar table
    const { data, error: insertError } = await (supabase.from("surat_pengantar") as any)
      .insert({
        user_id: user.id,
        nama_pemohon: payload.nama_pemohon.trim(),
        nik_pemohon: payload.nik_pemohon.trim(),
        nomor_kk: payload.nomor_kk.trim(),
        jenis_surat: payload.jenis_surat,
        keperluan: payload.keperluan.trim(),
        dokumen_syarat_url: payload.dokumen_syarat_url || null,
        status: "menunggu_rt",
        rt: profile?.rt || "006",
        rw: profile?.rw || "003",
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
      return {
        success: false,
        error: `Gagal menyimpan permohonan surat: ${insertError.message}`,
      };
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
    const message = err instanceof Error ? err.message : "Terjadi kesalahan server tidak terduga.";
    return { success: false, error: message };
  }
}
