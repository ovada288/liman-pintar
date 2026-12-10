import { createClient } from "@/lib/supabase/client";

export interface VerificationResult {
  valid: boolean;
  tipe: "kuitansi" | "surat" | "unknown";
  message: string;
  data: {
    nomor_dokumen: string;
    jenis_dokumen: string;
    nama_lengkap: string;
    nik_tersamarkan: string;
    nomor_kk: string;
    periode?: string;
    keperluan?: string;
    jenis_surat?: string;
    nominal?: number;
    metode_bayar?: string;
    wilayah: string;
    disahkan_pada: string;
    disahkan_oleh: string;
    status: string;
    status_raw: string;
    kode_verifikasi: string;
  } | null;
}

/**
 * Public document & receipt verification function.
 * Prioritizes the SECURITY DEFINER RPC 'verify_document_by_code' using standard anon client.
 * Returns only sanitized non-sensitive data (masked NIK, official ratification).
 */
export async function verifyDocumentCode(rawCode: string): Promise<VerificationResult> {
  const cleanToken = (rawCode || "").trim();

  // Strict token validation
  if (!cleanToken || cleanToken.length > 128 || !/^[a-zA-Z0-9_\-\.]+$/.test(cleanToken)) {
    return {
      valid: false,
      tipe: "unknown",
      message: "Format kode verifikasi tidak valid atau kosong.",
      data: null,
    };
  }

  // 1. Primary Path: Call PostgreSQL RPC 'verify_document_by_code' via anon client
  try {
    const supabase = createClient();
    const { data: rpcData, error: rpcError } = await supabase.rpc("verify_document_by_code", {
      p_kode: cleanToken,
    });

    if (!rpcError && rpcData) {
      const resp = typeof rpcData === "string" ? JSON.parse(rpcData) : rpcData;
      if (resp.found) {
        const isSah = resp.status_sah === "SAH" || resp.status_sah === "LUNAS";
        return {
          valid: isSah,
          tipe: resp.tipe || "unknown",
          message: resp.keterangan || (isSah ? "Dokumen Resmi Terverifikasi Sah." : "Dokumen belum disahkan."),
          data: {
            nomor_dokumen: resp.nomor_dokumen || cleanToken,
            jenis_dokumen: resp.jenis_dokumen || "Dokumen Resmi LIMAN PINTAR",
            nama_lengkap: resp.nama_terkait || "Warga Terdaftar",
            nik_tersamarkan: resp.nik_tersamarkan || "**************",
            nomor_kk: "TERDAFTAR",
            keperluan: resp.tipe === "surat" ? resp.rincian : undefined,
            periode: resp.tipe === "kuitansi" ? resp.rincian : undefined,
            nominal: resp.nominal || 0,
            wilayah: resp.lingkungan || "RT 006 / RW 003, Desa Munjul",
            disahkan_pada: resp.tanggal_pengesahan || new Date().toISOString(),
            disahkan_oleh: resp.petugas_pengesah || "Pengurus RT 006 / RW 003 Desa Munjul",
            status: isSah ? (resp.tipe === "kuitansi" ? "LUNAS & TERVERIFIKASI" : "SAH & TERDAFTAR") : "BELUM DISAHKAN",
            status_raw: resp.status_sah,
            kode_verifikasi: cleanToken,
          },
        };
      } else {
        return {
          valid: false,
          tipe: "unknown",
          message: resp.message || `Kode dokumen "${cleanToken}" tidak ditemukan dalam pangkalan data resmi RT 006 / RW 003 Desa Munjul.`,
          data: null,
        };
      }
    }
  } catch (rpcErr) {
    console.warn("RPC verify_document_by_code gagal:", rpcErr);
  }

  // Gagal tertutup: halaman publik ini TIDAK boleh memakai service role (melewati RLS).
  // Jika fungsi verifikasi di database belum siap, tampilkan bahwa layanan belum tersedia.
  return {
    valid: false,
    tipe: "unknown",
    message: "Layanan verifikasi sedang tidak tersedia. Silakan coba lagi nanti atau hubungi pengurus RT.",
    data: null,
  };
}
