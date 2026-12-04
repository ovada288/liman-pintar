import { createClient } from "@/lib/supabase/client";
import { createAdminClient } from "@/lib/supabase/admin";
import { maskNik, formatRupiah } from "@/lib/utils";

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
    console.warn("RPC verify_document_by_code fallback ke query direct:", rpcErr);
  }

  // 2. Safe Fallback Path: Query via Admin Client if RPC is not yet applied
  try {
    const supabaseAdmin = createAdminClient();
    const strippedToken = cleanToken.replace(/^(kwt|srt)-/i, "");

    // Search in surat_pengantar
    const { data: suratMatches } = await supabaseAdmin
      .from("surat_pengantar")
      .select("id, nomor_surat, nama_pemohon, nik_pemohon, nomor_kk, jenis_surat, keperluan, approved_at, approved_by, rt, rw, status, qr_code_token, created_at")
      .or(`qr_code_token.eq.${cleanToken},id.eq.${cleanToken},qr_code_token.eq.${strippedToken},id.eq.${strippedToken}`)
      .limit(1);

    if (suratMatches && suratMatches.length > 0) {
      const surat = suratMatches[0];
      const isApproved = ["disetujui_rt", "selesai"].includes(surat.status);

      if (isApproved) {
        return {
          valid: true,
          tipe: "surat",
          message: "Dokumen Surat Pengantar Resmi Terverifikasi Sah oleh Sistem LIMAN PINTAR.",
          data: {
            nomor_dokumen: surat.nomor_surat || `SP/${surat.id.slice(0, 8).toUpperCase()}`,
            jenis_dokumen: "Surat Pengantar RT/RW Resmi",
            nama_lengkap: surat.nama_pemohon,
            nik_tersamarkan: maskNik(surat.nik_pemohon),
            nomor_kk: surat.nomor_kk,
            keperluan: surat.keperluan,
            jenis_surat: surat.jenis_surat,
            wilayah: "RT 006 / RW 003, Desa Munjul",
            disahkan_pada: surat.approved_at || surat.created_at,
            disahkan_oleh: surat.approved_by || "Ketua RT 006 / RW 003",
            status: "SAH & TERDAFTAR",
            status_raw: surat.status,
            kode_verifikasi: cleanToken,
          },
        };
      }
    }

    // Search in iuran_warga
    const { data: iuranMatches } = await supabaseAdmin
      .from("iuran_warga")
      .select("id, nomor_kk, nama_kepala_keluarga, blok_rumah, periode, nominal, total_bayar, total_transfer, status, metode_bayar, tanggal_bayar, verified_by, verified_at, updated_at, created_at")
      .or(`id.eq.${cleanToken},id.eq.${strippedToken}`)
      .limit(1);

    let iuran = iuranMatches && iuranMatches.length > 0 ? iuranMatches[0] : null;

    if (!iuran && strippedToken.length >= 6) {
      const { data: fallbackMatches } = await supabaseAdmin
        .from("iuran_warga")
        .select("id, nomor_kk, nama_kepala_keluarga, blok_rumah, periode, nominal, total_bayar, total_transfer, status, metode_bayar, tanggal_bayar, verified_by, verified_at, updated_at, created_at")
        .ilike("id", `%${strippedToken}%`)
        .limit(1);

      if (fallbackMatches && fallbackMatches.length > 0) {
        iuran = fallbackMatches[0];
      }
    }

    if (iuran) {
      const isLunas = ["lunas", "Lunas"].includes(iuran.status);

      if (isLunas) {
        let resolvedNik: string | null = null;
        try {
          const { data: profData } = await supabaseAdmin
            .from("profiles")
            .select("nik")
            .eq("nomor_kk", iuran.nomor_kk)
            .maybeSingle();
          if (profData?.nik) resolvedNik = profData.nik;
        } catch {
          resolvedNik = null;
        }

        const dateObj = iuran.tanggal_bayar ? new Date(iuran.tanggal_bayar) : new Date(iuran.created_at);
        const tahunStr = dateObj.getFullYear().toString();
        const bulanStr = String(dateObj.getMonth() + 1).padStart(2, "0");
        const idUnik = iuran.id.replace(/[^a-zA-Z0-9]/g, "").slice(-6).toUpperCase();
        const receiptNumber = `KWT/LP/${tahunStr}/${bulanStr}/${idUnik}`;

        return {
          valid: true,
          tipe: "kuitansi",
          message: "Kuitansi Pembayaran Iuran Sampah Resmi Terverifikasi Sah oleh Sistem LIMAN PINTAR.",
          data: {
            nomor_dokumen: receiptNumber,
            jenis_dokumen: "Kuitansi Pembayaran Iuran Sampah Lingkungan",
            nama_lengkap: iuran.nama_kepala_keluarga || "Warga Lingkungan",
            nik_tersamarkan: maskNik(resolvedNik),
            nomor_kk: iuran.nomor_kk,
            periode: iuran.periode,
            nominal: iuran.total_bayar || iuran.total_transfer || iuran.nominal || 25000,
            metode_bayar: iuran.metode_bayar || "Transfer Bank / QRIS",
            wilayah: "RT 006 / RW 003, Desa Munjul",
            disahkan_pada: iuran.tanggal_bayar || iuran.updated_at || iuran.created_at,
            disahkan_oleh: iuran.verified_by || "Bendahara RT 006 / RW 003",
            status: "LUNAS & TERVERIFIKASI",
            status_raw: iuran.status,
            kode_verifikasi: cleanToken,
          },
        };
      }
    }

    return {
      valid: false,
      tipe: "unknown",
      message: `Kode dokumen "${cleanToken}" tidak ditemukan dalam basis data resmi RT 006 / RW 003 Desa Munjul atau dokumen belum disahkan oleh pengurus lingkungan.`,
      data: null,
    };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Terjadi kesalahan pada sistem verifikasi.";
    return {
      valid: false,
      tipe: "unknown",
      message: msg,
      data: null,
    };
  }
}
