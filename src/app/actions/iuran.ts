"use server";

import { createClient, createAdminClient, getCurrentUser } from "@/lib/supabase/server";
import { reportErrorToApmia } from "@/lib/apmiaReporter";
import { revalidatePath } from "next/cache";
import type { IuranWarga, PengaturanLingkungan } from "@/types/database";

export interface IuranActionResponse {
  success: boolean;
  message?: string;
  error?: string;
  data?: any;
}

/**
 * Server action to generate monthly bills for all active Kartu Keluarga.
 * Strictly restricted to verified Bendahara, Ketua RT/RW, and Admin.
 */
export async function generateTagihanBulananAction(payload: {
  periode: string;
  nominal: number;
}): Promise<IuranActionResponse> {
  try {
    // 1. Verify Authentication & Cached Role
    const { user, profile } = await getCurrentUser();

    if (!user) {
      return { success: false, error: "Sesi autentikasi tidak valid. Silakan login kembali." };
    }

    const isAuthorized =
      profile &&
      ["bendahara", "ketua_rt", "ketua_rw", "admin"].includes(profile.role) &&
      profile.status_verifikasi === "terverifikasi";

    if (!isAuthorized) {
      return {
        success: false,
        error: "Akses ditolak: Hanya Bendahara atau Ketua RT/RW terverifikasi yang berwenang menerbitkan tagihan iuran.",
      };
    }

    // 2. Validate Inputs & Fetch Environment Defaults & Existing Bills in Parallel
    const cleanPeriode = payload.periode?.trim();
    let numNominal = Number(payload.nominal);

    if (!cleanPeriode || cleanPeriode.length < 3) {
      return { success: false, error: "Periode iuran tidak boleh kosong (contoh: 'November 2026')." };
    }

    const admin = createAdminClient();

    const [cfgRes, kkRes, existingRes] = await Promise.all([
      isNaN(numNominal) || numNominal <= 0
        ? admin
            .from("pengaturan_lingkungan")
            .select("iuran_pokok_nominal")
            .eq("id", "rt006_rw003")
            .maybeSingle()
        : Promise.resolve({ data: null }),
      admin
        .from("kartu_keluarga")
        .select("nomor_kk, kepala_keluarga, alamat, rt, rw, status_keaktifan")
        .or("status_keaktifan.eq.aktif,status_keaktifan.is.null")
        .order("nomor_kk", { ascending: true }),
      admin
        .from("iuran_warga")
        .select("nomor_kk")
        .eq("periode", cleanPeriode),
    ]);

    if (isNaN(numNominal) || numNominal <= 0) {
      numNominal = Number(cfgRes.data?.iuran_pokok_nominal) || 25000;
    }

    const { data: allKK, error: kkError } = kkRes;
    if (kkError) {
      return { success: false, error: `Gagal memuat data Kartu Keluarga: ${kkError.message}` };
    }

    if (!allKK || allKK.length === 0) {
      return {
        success: false,
        error: "Belum ada data Kartu Keluarga terdaftar di sistem. Daftarkan KK terlebih dahulu di menu Data Warga & KK.",
      };
    }

    const { data: existingBills, error: checkError } = existingRes;
    if (checkError) {
      return { success: false, error: `Gagal memeriksa tagihan eksisting: ${checkError.message}` };
    }

    const existingKKSet = new Set(
      (existingBills || []).map((b: { nomor_kk: string }) => b.nomor_kk.trim())
    );

    // 5. Filter KKs that do NOT have a bill for this period yet
    const toCreate = allKK.filter((kk) => !existingKKSet.has(kk.nomor_kk.trim()));

    if (toCreate.length === 0) {
      return {
        success: false,
        error: `Seluruh (${allKK.length}) Kartu Keluarga sudah memiliki tagihan iuran untuk periode ${cleanPeriode}. Tidak ada tagihan baru yang perlu diterbitkan.`,
      };
    }

    // 6. Batch Insert New Bills
    const rowsToInsert = toCreate.map((kk) => ({
      nomor_kk: kk.nomor_kk.trim(),
      nama_kepala_keluarga: kk.kepala_keluarga.trim(),
      blok_rumah: kk.alamat ? kk.alamat.trim() : `RT ${kk.rt} / RW ${kk.rw}`,
      periode: cleanPeriode,
      nominal: numNominal,
      status: "belum_lunas" as const,
      metode_bayar: null,
      tanggal_bayar: null,
      petugas_id: user.id,
    }));

    const { data: insertedBills, error: insertError } = await admin
      .from("iuran_warga")
      .insert(rowsToInsert)
      .select();

    if (insertError) {
      return { success: false, error: `Gagal menerbitkan tagihan iuran: ${insertError.message}` };
    }

    // 7. Security Audit Logging
    try {
      await admin.from("audit_logs").insert({
        user_id: user.id,
        role: profile.role,
        action: "GENERATE_IURAN_BULANAN",
        target_table: "iuran_warga",
        details: {
          periode: cleanPeriode,
          nominal: numNominal,
          total_kk: allKK.length,
          created_count: toCreate.length,
          skipped_count: allKK.length - toCreate.length,
        },
      });
    } catch (auditErr) {
      console.warn("Gagal mencatat audit log tagihan iuran:", auditErr);
    }

    // 8. Revalidate Caches
    revalidatePath("/kas");
    revalidatePath("/beranda-warga");
    revalidatePath("/");

    const skipped = allKK.length - toCreate.length;
    const msg =
      skipped > 0
        ? `Berhasil menerbitkan ${toCreate.length} tagihan iuran ${cleanPeriode} (${skipped} KK dilewati karena sudah memiliki tagihan).`
        : `Berhasil menerbitkan ${toCreate.length} tagihan iuran ${cleanPeriode} untuk seluruh Kartu Keluarga.`;

    return {
      success: true,
      message: msg,
      data: { created: toCreate.length, skipped, bills: insertedBills || [] },
    };
  } catch (err: unknown) {
    await reportErrorToApmia(err, {
      route: "/actions/iuran",
      method: "POST",
      source: "generateTagihanBulananAction",
      severity: "SEV-1",
    });
    const errorMsg = err instanceof Error ? err.message : "Terjadi kesalahan saat membuat tagihan.";
    return { success: false, error: errorMsg };
  }
}

/**
 * Server action when Bendahara records an "Iuran Bulanan" transaction from the General Kas modal.
 * Atomically:
 * 1. Inserts the transaction into kas_lingkungan (Pemasukan).
 * 2. Marks/upserts the target KK's iuran_warga record for that period as 'lunas'.
 * 3. Records audit log.
 */
export async function catatDanLunaskanIuranAction(payload: {
  nomor_kk: string;
  periode: string;
  nominal: number;
  metode_bayar: string;
  tanggal?: string;
  keterangan?: string;
  kategori?: string;
}): Promise<IuranActionResponse> {
  try {
    const supabase = await createClient();

    // 1. Verify Authentication & Role
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { success: false, error: "Sesi autentikasi tidak valid. Silakan login kembali." };
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("id, role, rt, rw, status_verifikasi")
      .eq("id", user.id)
      .maybeSingle();

    const isAuthorized =
      profile &&
      ["bendahara", "ketua_rt", "ketua_rw", "admin"].includes(profile.role) &&
      profile.status_verifikasi === "terverifikasi";

    if (!isAuthorized) {
      return {
        success: false,
        error: "Akses ditolak: Hanya Bendahara atau Ketua RT/RW terverifikasi yang berwenang mencatat dan melunasi iuran warga.",
      };
    }

    const cleanKK = payload.nomor_kk?.trim();
    const cleanPeriode = payload.periode?.trim();
    const numNominal = Number(payload.nominal);
    const cleanMetode = payload.metode_bayar?.trim() || "Tunai";

    if (!cleanKK) return { success: false, error: "Pilih Kartu Keluarga pembayar iuran." };
    if (!cleanPeriode) return { success: false, error: "Periode iuran tidak boleh kosong." };
    if (isNaN(numNominal) || numNominal <= 0) {
      return { success: false, error: "Nominal iuran harus lebih besar dari Rp 0." };
    }

    const admin = createAdminClient();

    // 2. Fetch KK details
    const { data: kk, error: kkError } = await admin
      .from("kartu_keluarga")
      .select("nomor_kk, kepala_keluarga, alamat, rt, rw")
      .eq("nomor_kk", cleanKK)
      .maybeSingle();

    if (kkError || !kk) {
      return { success: false, error: "Data Kartu Keluarga tidak ditemukan di database." };
    }

    const nowIso = new Date().toISOString();
    const tanggalKas = payload.tanggal || nowIso.split("T")[0];
    const uraianKas =
      payload.keterangan?.trim() ||
      `Iuran Bulanan ${cleanPeriode} - KK ${cleanKK} (${kk.kepala_keluarga})`;

    // 3. Atomically upsert iuran_warga to 'lunas'
    const { data: existingIuran } = await admin
      .from("iuran_warga")
      .select("id, status")
      .eq("nomor_kk", cleanKK)
      .eq("periode", cleanPeriode)
      .maybeSingle();

    let iuranId = existingIuran?.id;

    if (existingIuran) {
      const { error: updErr } = await admin
        .from("iuran_warga")
        .update({
          status: "lunas",
          nominal: numNominal,
          metode_bayar: cleanMetode,
          tanggal_bayar: nowIso,
          petugas_id: user.id,
          updated_at: nowIso,
        })
        .eq("id", existingIuran.id);

      if (updErr) {
        return { success: false, error: `Gagal memperbarui status iuran: ${updErr.message}` };
      }
    } else {
      const { data: newIuran, error: insErr } = await admin
        .from("iuran_warga")
        .insert({
          nomor_kk: cleanKK,
          nama_kepala_keluarga: kk.kepala_keluarga,
          blok_rumah: kk.alamat || `RT ${kk.rt} / RW ${kk.rw}`,
          periode: cleanPeriode,
          nominal: numNominal,
          status: "lunas",
          metode_bayar: cleanMetode,
          tanggal_bayar: nowIso,
          petugas_id: user.id,
        })
        .select("id")
        .single();

      if (insErr) {
        return { success: false, error: `Gagal membuat data iuran: ${insErr.message}` };
      }
      iuranId = newIuran?.id;
    }

    // 4. Insert into kas_lingkungan (Pemasukan)
    const { error: kasErr } = await admin.from("kas_lingkungan").insert({
      tanggal: tanggalKas,
      kategori: payload.kategori || "Iuran Sampah",
      tipe: "masuk",
      nominal: numNominal,
      keterangan: uraianKas,
      rt: profile.rt || kk.rt || "006",
      rw: profile.rw || kk.rw || "003",
      created_by: user.id,
    });

    if (kasErr) {
      // Rollback iuran status if kas insertion fails
      if (existingIuran) {
        await admin
          .from("iuran_warga")
          .update({ status: existingIuran.status, updated_at: nowIso })
          .eq("id", existingIuran.id);
      } else if (iuranId) {
        await admin.from("iuran_warga").delete().eq("id", iuranId);
      }
      await reportErrorToApmia(new Error(`Kas insertion failed (rolled back): ${kasErr.message}`), {
        route: "/actions/iuran",
        method: "POST",
        source: "catatDanLunaskanIuranAction",
        severity: "SEV-1",
      });
      return { success: false, error: `Gagal membukukan ke kas: ${kasErr.message}` };
    }

    // 5. Audit Log
    try {
      await admin.from("audit_logs").insert({
        user_id: user.id,
        role: profile.role,
        action: "RECORD_IURAN_AND_KAS",
        target_table: "kas_lingkungan",
        target_id: iuranId,
        details: {
          nomor_kk: cleanKK,
          kepala_keluarga: kk.kepala_keluarga,
          periode: cleanPeriode,
          nominal: numNominal,
          metode_bayar: cleanMetode,
        },
      });
    } catch (auditErr) {
      console.warn("Gagal audit log:", auditErr);
    }

    // 6. Revalidate Caches
    revalidatePath("/kas");
    revalidatePath("/beranda-warga");
    revalidatePath("/");

    return {
      success: true,
      message: `Pemasukan kas Rp ${numNominal.toLocaleString("id-ID")} berhasil dibukukan dan status iuran KK ${cleanKK} (${kk.kepala_keluarga}) periode ${cleanPeriode} otomatis LUNAS.`,
    };
  } catch (err: unknown) {
    await reportErrorToApmia(err, {
      route: "/actions/iuran",
      method: "POST",
      source: "catatDanLunaskanIuranAction",
      severity: "SEV-1",
    });
    const errorMsg = err instanceof Error ? err.message : "Gagal memproses transaksi iuran.";
    return { success: false, error: errorMsg };
  }
}

/**
 * Server action to confirm payment for a resident's bill.
 * Atomically:
 * 1. Updates iuran_warga to 'lunas' with payment method and timestamp.
 * 2. Inserts corresponding 'masuk' transaction into kas_lingkungan.
 * 3. Records audit log.
 */
export async function konfirmasiPembayaranIuranAction(payload: {
  iuran_id: string;
  metode_bayar: string;
}): Promise<IuranActionResponse> {
  try {
    const supabase = await createClient();

    // 1. Verify Authentication & Role
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { success: false, error: "Sesi autentikasi tidak valid. Silakan login kembali." };
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("id, role, rt, rw, status_verifikasi")
      .eq("id", user.id)
      .maybeSingle();

    const isAuthorized =
      profile &&
      ["bendahara", "ketua_rt", "ketua_rw", "admin"].includes(profile.role) &&
      profile.status_verifikasi === "terverifikasi";

    if (!isAuthorized) {
      return {
        success: false,
        error: "Akses ditolak: Hanya Bendahara atau Ketua RT/RW terverifikasi yang berwenang mengonfirmasi pelunasan iuran.",
      };
    }

    const cleanMetode = payload.metode_bayar?.trim();
    if (!cleanMetode) {
      return { success: false, error: "Pilih metode pembayaran (Tunai, Transfer, atau QRIS)." };
    }

    const admin = createAdminClient();

    // 2. Fetch Target Iuran
    const { data: iuran, error: fetchError } = await admin
      .from("iuran_warga")
      .select("*")
      .eq("id", payload.iuran_id)
      .maybeSingle();

    if (fetchError || !iuran) {
      return { success: false, error: "Data tagihan iuran tidak ditemukan." };
    }

    if (iuran.status === "lunas") {
      return { success: false, error: "Tagihan iuran ini sudah berstatus LUNAS sebelumnya." };
    }

    const nowIso = new Date().toISOString();
    const todayDate = nowIso.split("T")[0];

    // 3. Atomically Update iuran_warga
    const { error: updateError } = await admin
      .from("iuran_warga")
      .update({
        status: "lunas",
        metode_bayar: cleanMetode,
        tanggal_bayar: nowIso,
        petugas_id: user.id,
        updated_at: nowIso,
      })
      .eq("id", payload.iuran_id);

    if (updateError) {
      return { success: false, error: `Gagal memperbarui status tagihan: ${updateError.message}` };
    }

    // 4. Automatically insert transaction into Buku Kas Umum (kas_lingkungan)
    const uraianKas = `Iuran Bulanan ${iuran.periode} - KK ${iuran.nomor_kk} (${iuran.nama_kepala_keluarga})`;

    const { error: kasError } = await admin.from("kas_lingkungan").insert({
      tanggal: todayDate,
      kategori: "Iuran Bulanan",
      tipe: "masuk",
      nominal: Number(iuran.nominal),
      keterangan: uraianKas,
      rt: profile.rt || "006",
      rw: profile.rw || "003",
      created_by: user.id,
    });

    if (kasError) {
      // Rollback iuran status if kas insertion failed
      await admin
        .from("iuran_warga")
        .update({
          status: "belum_lunas",
          metode_bayar: null,
          tanggal_bayar: null,
          updated_at: nowIso,
        })
        .eq("id", payload.iuran_id);

      return {
        success: false,
        error: `Gagal sinkronisasi ke Buku Kas Umum: ${kasError.message}. Perubahan dibatalkan.`,
      };
    }

    // 5. Security Audit Logging
    try {
      await admin.from("audit_logs").insert({
        user_id: user.id,
        role: profile.role,
        action: "CONFIRM_IURAN_PAYMENT",
        target_table: "iuran_warga",
        target_id: payload.iuran_id,
        details: {
          nomor_kk: iuran.nomor_kk,
          kepala_keluarga: iuran.nama_kepala_keluarga,
          periode: iuran.periode,
          nominal: iuran.nominal,
          metode_bayar: cleanMetode,
          tanggal_bayar: nowIso,
        },
      });
    } catch (auditErr) {
      console.warn("Gagal mencatat audit log pelunasan iuran:", auditErr);
    }

    // 6. Revalidate Caches
    revalidatePath("/kas");
    revalidatePath("/beranda-warga");
    revalidatePath("/");

    return {
      success: true,
      message: `Iuran KK ${iuran.nomor_kk} (${iuran.nama_kepala_keluarga}) periode ${iuran.periode} berhasil dilunasi via ${cleanMetode}. Penerimaan kas otomatis dibukukan.`,
    };
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : "Terjadi kesalahan saat memproses pelunasan.";
    return { success: false, error: errorMsg };
  }
}

/**
 * Server action to delete an unpaid bill (belum_lunas).
 * Useful if Bendahara generated a wrong period or amount.
 * Cannot delete a paid bill (lunas) to preserve ledger integrity.
 */
export async function hapusTagihanIuranAction(payload: {
  iuran_id: string;
}): Promise<IuranActionResponse> {
  try {
    const supabase = await createClient();

    // 1. Verify Authentication & Role
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { success: false, error: "Sesi autentikasi tidak valid. Silakan login kembali." };
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("id, role, status_verifikasi")
      .eq("id", user.id)
      .maybeSingle();

    const isAuthorized =
      profile &&
      ["bendahara", "ketua_rt", "ketua_rw", "admin"].includes(profile.role) &&
      profile.status_verifikasi === "terverifikasi";

    if (!isAuthorized) {
      return {
        success: false,
        error: "Akses ditolak: Hanya Bendahara atau Ketua RT/RW yang berwenang menghapus tagihan iuran.",
      };
    }

    const admin = createAdminClient();

    const { data: iuran, error: fetchError } = await admin
      .from("iuran_warga")
      .select("status, nomor_kk, periode")
      .eq("id", payload.iuran_id)
      .maybeSingle();

    if (fetchError || !iuran) {
      return { success: false, error: "Tagihan tidak ditemukan." };
    }

    if (iuran.status === "lunas") {
      return {
        success: false,
        error: "Tagihan yang sudah LUNAS tidak dapat dihapus karena telah tercatat dalam pembukuan kas.",
      };
    }

    const { error: delError } = await admin.from("iuran_warga").delete().eq("id", payload.iuran_id);

    if (delError) {
      return { success: false, error: `Gagal menghapus tagihan: ${delError.message}` };
    }

    try {
      await admin.from("audit_logs").insert({
        user_id: user.id,
        role: profile.role,
        action: "DELETE_UNPAID_IURAN",
        target_table: "iuran_warga",
        target_id: payload.iuran_id,
        details: {
          nomor_kk: iuran.nomor_kk,
          periode: iuran.periode,
        },
      });
    } catch {}

    revalidatePath("/kas");
    revalidatePath("/beranda-warga");

    return {
      success: true,
      message: `Tagihan periode ${iuran.periode} untuk KK ${iuran.nomor_kk} berhasil dihapus.`,
    };
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : "Terjadi kesalahan saat menghapus tagihan.";
    return { success: false, error: errorMsg };
  }
}

// ============================================================================
// IURAN SAMPAH OTOMATIS TANGGAL 8, DENDA & PAYMENT VERIFICATION ACTIONS
// Engineered by Programmer: Ovada Dharma Yudha
// ============================================================================

const INDONESIAN_MONTHS: Record<string, number> = {
  januari: 1,
  februari: 2,
  maret: 3,
  april: 4,
  mei: 5,
  juni: 6,
  juli: 7,
  agustus: 8,
  september: 9,
  oktober: 10,
  november: 11,
  desember: 12,
};

function parsePeriodDate(periode: string, periodeBulan?: string | null): { year: number; month: number } | null {
  if (periodeBulan && /^\d{4}-\d{2}$/.test(periodeBulan.trim())) {
    const [y, m] = periodeBulan.trim().split("-");
    return { year: parseInt(y, 10), month: parseInt(m, 10) };
  }
  if (!periode) return null;
  const parts = periode.trim().toLowerCase().split(/\s+/);
  if (parts.length >= 2) {
    const monthName = parts[0];
    const yearStr = parts[1];
    const month = INDONESIAN_MONTHS[monthName];
    const year = parseInt(yearStr, 10);
    if (month && !isNaN(year)) {
      return { year, month };
    }
  }
  return null;
}

/**
 * Server action: Sync automatic "Iuran Sampah" bills on the 8th of each month,
 * apply Rp 1.000 / month overdue fines for prior unpaid months, and update status to 'menunggak'.
 * Executed on page load of /beranda-warga and /kas.
 */
export async function syncIuranSampahOtomatisAction(targetNomorKK?: string): Promise<IuranActionResponse> {
  try {
    const admin = createAdminClient();
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth() + 1; // 1-12
    const currentDay = now.getDate(); // 1-31

    const currentPeriodName = new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric" }).format(now);
    const currentPeriodBulan = `${currentYear}-${String(currentMonth).padStart(2, "0")}`;

    let generatedCount = 0;

    // 1. If today is >= 8th of the month, auto-generate current month's "Iuran Sampah" (Rp 20.000) for active KKs
    if (currentDay >= 8) {
      let kkQuery = admin.from("kartu_keluarga").select("nomor_kk, kepala_keluarga, alamat, rt, rw");
      if (targetNomorKK) {
        kkQuery = kkQuery.eq("nomor_kk", targetNomorKK);
      }
      const { data: allKK } = await kkQuery;

      if (allKK && allKK.length > 0) {
        let existingQuery = admin
          .from("iuran_warga")
          .select("nomor_kk, periode")
          .eq("periode", currentPeriodName);

        if (targetNomorKK) {
          existingQuery = existingQuery.eq("nomor_kk", targetNomorKK);
        }
        const { data: existingBills } = await existingQuery;
        const existingSet = new Set((existingBills || []).map((b: { nomor_kk: string }) => b.nomor_kk.trim()));

        const toCreate = allKK.filter((kk) => !existingSet.has(kk.nomor_kk.trim()));
        for (const kk of toCreate) {
          const rowData = {
            nomor_kk: kk.nomor_kk.trim(),
            nama_kepala_keluarga: kk.kepala_keluarga.trim(),
            blok_rumah: kk.alamat ? kk.alamat.trim() : `RT ${kk.rt} / RW ${kk.rw}`,
            periode: currentPeriodName,
            periode_bulan: currentPeriodBulan,
            jenis_iuran: "Iuran Sampah",
            nominal_pokok: 20000,
            denda: 0,
            nominal: 20000,
            status: "belum_lunas",
            metode_bayar: null,
            tanggal_bayar: null,
          };

          const { error: insErr } = await admin.from("iuran_warga").insert(rowData);
          if (insErr && insErr.message.includes("column")) {
            await admin.from("iuran_warga").insert({
              nomor_kk: rowData.nomor_kk,
              nama_kepala_keluarga: rowData.nama_kepala_keluarga,
              blok_rumah: rowData.blok_rumah,
              periode: rowData.periode,
              nominal: 20000,
              status: "belum_lunas",
            });
          }
          generatedCount++;
        }
      }
    }

    // 2. Scan all unpaid bills for overdue fines & status update
    let unpaidQuery = admin
      .from("iuran_warga")
      .select("*")
      .not("status", "in", '("lunas","Lunas")');

    if (targetNomorKK) {
      unpaidQuery = unpaidQuery.eq("nomor_kk", targetNomorKK);
    }

    const { data: unpaidBills } = await unpaidQuery;
    let updatedFinesCount = 0;

    if (unpaidBills && unpaidBills.length > 0) {
      for (const bill of unpaidBills) {
        const periodDate = parsePeriodDate(bill.periode, bill.periode_bulan);
        if (!periodDate) continue;

        const diffMonths = (currentYear - periodDate.year) * 12 + (currentMonth - periodDate.month);
        // Overdue rule: if diffMonths >= 1 and currentDay >= 8 -> diffMonths months late!
        // if diffMonths >= 1 and currentDay < 8 -> (diffMonths - 1) months late!
        const monthsLate = currentDay >= 8 ? Math.max(0, diffMonths) : Math.max(0, diffMonths - 1);

        if (monthsLate >= 1) {
          const expectedDenda = monthsLate * 1000;
          const pokok = bill.nominal_pokok || 20000;
          const newNominal = pokok + expectedDenda;
          const newStatus = "menunggak";

          const normalizedStatus = (bill.status || "").toLowerCase();
          if (
            normalizedStatus === "belum_lunas" ||
            bill.denda !== expectedDenda ||
            bill.nominal !== newNominal
          ) {
            const updatePayload = {
              status: newStatus,
              denda: expectedDenda,
              nominal_pokok: pokok,
              nominal: newNominal,
              updated_at: new Date().toISOString(),
            };
            const { error: updErr } = await admin
              .from("iuran_warga")
              .update(updatePayload)
              .eq("id", bill.id);

            if (updErr && updErr.message.includes("column")) {
              await admin
                .from("iuran_warga")
                .update({
                  status: newStatus,
                  nominal: newNominal,
                  updated_at: new Date().toISOString(),
                })
                .eq("id", bill.id);
            }
            updatedFinesCount++;
          }
        }
      }
    }

    return {
      success: true,
      message: "Sinkronisasi iuran sampah dan denda berhasil dijalankan.",
      data: { generatedCount, updatedFinesCount },
    };
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : "Gagal sinkronisasi iuran sampah otomatis.";
    return { success: false, error: errorMsg };
  }
}

/**
 * Server action: Submit payment proof for one or multiple unpaid bills with unique 3-digit code.
 */
export async function kirimBuktiPembayaranAction(payload: {
  nomor_kk: string;
  iuran_ids: string[];
  nama_pengirim: string;
  metode_bayar: string;
  kode_unik: number;
  total_transfer: number;
  bukti_bayar_url: string;
}): Promise<IuranActionResponse> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { success: false, error: "Sesi login tidak valid. Silakan login kembali." };
    }

    if (!payload.iuran_ids || payload.iuran_ids.length === 0) {
      return { success: false, error: "Tidak ada tagihan yang dipilih untuk dibayar." };
    }

    if (!payload.nama_pengirim?.trim()) {
      return { success: false, error: "Nama pengirim / pemilik rekening harus diisi." };
    }

    if (!payload.bukti_bayar_url?.trim()) {
      return { success: false, error: "Unggah foto bukti transfer sebelum mengirim." };
    }

    const admin = createAdminClient();
    const nowIso = new Date().toISOString();

    const updateData = {
      status: "menunggu_verifikasi",
      kode_unik: payload.kode_unik,
      total_transfer: payload.total_transfer,
      nama_pengirim: payload.nama_pengirim.trim(),
      metode_bayar: payload.metode_bayar || "Transfer Bank",
      bukti_bayar_url: payload.bukti_bayar_url.trim(),
      catatan_penolakan: null,
      updated_at: nowIso,
    };

    const { error: updErr } = await admin
      .from("iuran_warga")
      .update(updateData)
      .in("id", payload.iuran_ids);

    if (updErr) {
      if (updErr.message.includes("column")) {
        await admin
          .from("iuran_warga")
          .update({
            status: "menunggu_verifikasi",
            metode_bayar: payload.metode_bayar || "Transfer Bank",
            updated_at: nowIso,
          })
          .in("id", payload.iuran_ids);
      } else {
        return { success: false, error: `Gagal memperbarui status pembayaran: ${updErr.message}` };
      }
    }

    try {
      await admin.from("audit_logs").insert({
        user_id: user.id,
        action: "SUBMIT_IURAN_PAYMENT_PROOF",
        target_table: "iuran_warga",
        details: {
          nomor_kk: payload.nomor_kk,
          iuran_ids: payload.iuran_ids,
          kode_unik: payload.kode_unik,
          total_transfer: payload.total_transfer,
          nama_pengirim: payload.nama_pengirim,
          metode_bayar: payload.metode_bayar,
        },
      });
    } catch {}

    revalidatePath("/beranda-warga");
    revalidatePath("/kas");
    revalidatePath("/");

    return {
      success: true,
      message: `Bukti transfer sebesar Rp ${payload.total_transfer.toLocaleString("id-ID")} berhasil dikirim. Menunggu verifikasi dari Bendahara RT.`,
    };
  } catch (err: unknown) {
    await reportErrorToApmia(err, {
      route: "/actions/iuran",
      method: "POST",
      source: "kirimBuktiPembayaranAction",
      severity: "SEV-1",
    });
    const errorMsg = err instanceof Error ? err.message : "Terjadi kesalahan saat mengirim bukti transfer.";
    return { success: false, error: errorMsg };
  }
}

/**
 * Server action: Bendahara / Ketua RT verifies and approves payment.
 * Automatically marks target bills as 'lunas' and inserts general cash flow into kas_lingkungan.
 */
export async function setujuiPembayaranIuranAction(payload: {
  iuran_ids: string[];
  keterangan?: string;
}): Promise<IuranActionResponse> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { success: false, error: "Sesi login tidak valid." };
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("id, role, status_verifikasi, rt, rw")
      .eq("id", user.id)
      .maybeSingle();

    const isAuthorized =
      profile &&
      ["bendahara", "ketua_rt", "ketua_rw", "admin"].includes(profile.role) &&
      profile.status_verifikasi === "terverifikasi";

    if (!isAuthorized) {
      return {
        success: false,
        error: "Akses ditolak: Hanya Bendahara atau Pengurus yang berwenang memverifikasi iuran.",
      };
    }

    if (!payload.iuran_ids || payload.iuran_ids.length === 0) {
      return { success: false, error: "Pilih transaksi iuran yang akan disetujui." };
    }

    const admin = createAdminClient();
    const nowIso = new Date().toISOString();
    const todayDate = nowIso.split("T")[0];

    // Fetch the target bills
    const { data: targetBills, error: fetchErr } = await admin
      .from("iuran_warga")
      .select("*")
      .in("id", payload.iuran_ids);

    if (fetchErr || !targetBills || targetBills.length === 0) {
      return { success: false, error: "Data tagihan iuran tidak ditemukan." };
    }

    const sample = targetBills[0];
    const nomorKK = sample.nomor_kk;
    const namaKK = sample.nama_kepala_keluarga;
    const periods = targetBills.map((b) => b.periode).join(", ");
    const totalAmount =
      sample.total_transfer ||
      targetBills.reduce((acc, curr) => acc + (Number(curr.nominal) || 20000), 0);
    const metode = sample.metode_bayar || "Transfer Bank";

    // 1. Update bills to 'lunas'
    const { error: updErr } = await admin
      .from("iuran_warga")
      .update({
        status: "lunas",
        tanggal_bayar: nowIso,
        petugas_id: user.id,
        updated_at: nowIso,
      })
      .in("id", payload.iuran_ids);

    if (updErr) {
      return { success: false, error: `Gagal memperbarui status iuran: ${updErr.message}` };
    }

    // 2. Insert into kas_lingkungan (Pemasukan RT)
    const uraianKas =
      payload.keterangan ||
      `Penerimaan Iuran Sampah (${periods}) - KK ${nomorKK} (${namaKK}) via ${metode}`;

    const { error: kasErr } = await admin.from("kas_lingkungan").insert({
      tanggal: todayDate,
      kategori: "Iuran Sampah",
      tipe: "masuk",
      nominal: Number(totalAmount),
      keterangan: uraianKas,
      rt: profile.rt || "006",
      rw: profile.rw || "003",
      created_by: user.id,
    });

    if (kasErr) {
      console.warn("Gagal membukukan ke kas umum:", kasErr.message);
      await reportErrorToApmia(new Error(`Kas insertion failed after iuran approval: ${kasErr.message}`), {
        route: "/actions/iuran",
        method: "POST",
        source: "setujuiPembayaranIuranAction",
        severity: "SEV-1",
      });
    }

    // 3. Security Audit Logging
    try {
      await admin.from("audit_logs").insert({
        user_id: user.id,
        role: profile.role,
        action: "APPROVE_IURAN_PAYMENT",
        target_table: "iuran_warga",
        details: {
          nomor_kk: nomorKK,
          kepala_keluarga: namaKK,
          iuran_ids: payload.iuran_ids,
          total_transfer: totalAmount,
          periode: periods,
        },
      });
    } catch {}

    revalidatePath("/kas");
    revalidatePath("/beranda-warga");
    revalidatePath("/");

    return {
      success: true,
      message: `Pembayaran iuran KK ${nomorKK} (${namaKK}) sebesar Rp ${Number(totalAmount).toLocaleString("id-ID")} berhasil disetujui & otomatis masuk ke kas RT.`,
    };
  } catch (err: unknown) {
    await reportErrorToApmia(err, {
      route: "/actions/iuran",
      method: "POST",
      source: "setujuiPembayaranIuranAction",
      severity: "SEV-1",
    });
    const errorMsg = err instanceof Error ? err.message : "Gagal memverifikasi pembayaran.";
    return { success: false, error: errorMsg };
  }
}

/**
 * Server action: Bendahara / Ketua RT rejects payment proof with a reason.
 */
export async function tolakPembayaranIuranAction(payload: {
  iuran_ids: string[];
  catatan_penolakan: string;
}): Promise<IuranActionResponse> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { success: false, error: "Sesi login tidak valid." };
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("id, role, status_verifikasi")
      .eq("id", user.id)
      .maybeSingle();

    const isAuthorized =
      profile &&
      ["bendahara", "ketua_rt", "ketua_rw", "admin"].includes(profile.role) &&
      profile.status_verifikasi === "terverifikasi";

    if (!isAuthorized) {
      return {
        success: false,
        error: "Akses ditolak: Hanya Bendahara atau Pengurus yang berwenang menolak bukti iuran.",
      };
    }

    const alasan = payload.catatan_penolakan?.trim() || "Bukti transfer tidak sesuai atau tidak valid.";

    const admin = createAdminClient();
    const nowIso = new Date().toISOString();

    const { error: updErr } = await admin
      .from("iuran_warga")
      .update({
        status: "ditolak",
        catatan_penolakan: alasan,
        updated_at: nowIso,
      })
      .in("id", payload.iuran_ids);

    if (updErr) {
      if (updErr.message.includes("column")) {
        await admin
          .from("iuran_warga")
          .update({
            status: "ditolak",
            updated_at: nowIso,
          })
          .in("id", payload.iuran_ids);
      } else {
        return { success: false, error: `Gagal memperbarui status penolakan: ${updErr.message}` };
      }
    }

    try {
      await admin.from("audit_logs").insert({
        user_id: user.id,
        role: profile.role,
        action: "REJECT_IURAN_PAYMENT",
        target_table: "iuran_warga",
        details: {
          iuran_ids: payload.iuran_ids,
          alasan: alasan,
        },
      });
    } catch {}

    revalidatePath("/kas");
    revalidatePath("/beranda-warga");

    return {
      success: true,
      message: `Bukti transfer berhasil ditolak dengan catatan: "${alasan}". Warga dapat mengunggah ulang bukti pembayaran.`,
    };
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : "Gagal menolak bukti transfer.";
    return { success: false, error: errorMsg };
  }
}

/**
 * Server action: Get environment settings (rates, bank accounts, WhatsApp numbers).
 */
export async function getPengaturanLingkunganAction(): Promise<{
  success: boolean;
  data?: PengaturanLingkungan;
  error?: string;
}> {
  try {
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("pengaturan_lingkungan")
      .select("*")
      .eq("id", "rt006_rw003")
      .maybeSingle();

    if (error) {
      return { success: false, error: error.message };
    }

    const defaultData: PengaturanLingkungan = {
      id: "rt006_rw003",
      nama_lingkungan: "RT 006 / RW 003, Desa Munjul",
      rt: "006",
      rw: "003",
      desa: "Desa Munjul",
      kecamatan: "Kecamatan Munjul",
      iuran_pokok_nominal: 25000,
      denda_keterlambatan_nominal: 5000,
      tanggal_jatuh_tempo: 10,
      nama_bank: "Bank Mandiri",
      nomor_rekening: "1310019283741",
      nama_pemilik_rekening: "Kas RT 006 / RW 003",
      nama_bank_sekunder: "Bank BRI",
      nomor_rekening_sekunder: "012301098765501",
      nama_pemilik_rekening_sekunder: "Kas RT 006",
      no_wa_bendahara: "6281234567890",
      no_wa_ketua_rt: "6281234567891",
      updated_at: new Date().toISOString(),
    };

    return {
      success: true,
      data: (data as PengaturanLingkungan) || defaultData,
    };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Gagal memuat pengaturan lingkungan.",
    };
  }
}

/**
 * Server action: Update environment settings (rates, bank accounts, WhatsApp contacts).
 * Strictly restricted to verified Bendahara, Ketua RT/RW, or Admin.
 */
export async function simpanPengaturanLingkunganAction(
  payload: Partial<PengaturanLingkungan>
): Promise<IuranActionResponse> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { success: false, error: "Sesi login tidak valid." };
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("id, role, status_verifikasi")
      .eq("id", user.id)
      .maybeSingle();

    const isAuthorized =
      profile &&
      ["bendahara", "ketua_rt", "ketua_rw", "admin"].includes(profile.role) &&
      profile.status_verifikasi === "terverifikasi";

    if (!isAuthorized) {
      return {
        success: false,
        error: "Akses ditolak: Hanya Bendahara atau Pengurus yang berwenang mengubah pengaturan lingkungan.",
      };
    }

    const admin = createAdminClient();
    const updatePayload = {
      nama_lingkungan: payload.nama_lingkungan?.trim() || "RT 006 / RW 003, Desa Munjul",
      rt: payload.rt?.trim() || "006",
      rw: payload.rw?.trim() || "003",
      desa: payload.desa?.trim() || "Desa Munjul",
      kecamatan: payload.kecamatan?.trim() || "Kecamatan Munjul",
      iuran_pokok_nominal: Number(payload.iuran_pokok_nominal) || 25000,
      denda_keterlambatan_nominal: Number(payload.denda_keterlambatan_nominal) || 5000,
      tanggal_jatuh_tempo: Number(payload.tanggal_jatuh_tempo) || 10,
      nama_bank: payload.nama_bank?.trim() || "Bank Mandiri",
      nomor_rekening: payload.nomor_rekening?.trim() || "1310019283741",
      nama_pemilik_rekening: payload.nama_pemilik_rekening?.trim() || "Kas RT 006 / RW 003",
      nama_bank_sekunder: payload.nama_bank_sekunder?.trim() || "Bank BRI",
      nomor_rekening_sekunder: payload.nomor_rekening_sekunder?.trim() || "012301098765501",
      nama_pemilik_rekening_sekunder: payload.nama_pemilik_rekening_sekunder?.trim() || "Kas RT 006",
      no_wa_bendahara: payload.no_wa_bendahara?.replace(/[^0-9]/g, "") || "6281234567890",
      no_wa_ketua_rt: payload.no_wa_ketua_rt?.replace(/[^0-9]/g, "") || "6281234567891",
      updated_at: new Date().toISOString(),
      updated_by: user.id,
    };

    const { error: upsertErr } = await admin
      .from("pengaturan_lingkungan")
      .upsert({ id: "rt006_rw003", ...updatePayload });

    if (upsertErr) {
      return { success: false, error: `Gagal menyimpan pengaturan: ${upsertErr.message}` };
    }

    try {
      await admin.from("audit_logs").insert({
        user_id: user.id,
        role: profile.role,
        action: "UPDATE_PENGATURAN_LINGKUNGAN",
        target_table: "pengaturan_lingkungan",
        details: updatePayload,
      });
    } catch {}

    revalidatePath("/kas");
    revalidatePath("/beranda-warga");

    return {
      success: true,
      message: "Pengaturan lingkungan RT 006 / RW 003 berhasil disimpan.",
    };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Gagal menyimpan pengaturan lingkungan.",
    };
  }
}
