"use server";

import { createClient, createAdminClient, getCurrentUser } from "@/lib/supabase/server";
import { reportErrorToApmia } from "@/lib/apmiaReporter";
import { revalidatePath } from "next/cache";
import { requireRole, requireVerifiedUser, ROLES_KEUANGAN, ROLES_PENGURUS } from "@/lib/auth/guards";
import { isDigitsOnly, normalizeWaNumber } from "@/lib/security";
import type { PengaturanLingkungan } from "@/types/database";

export interface IuranActionResponse {
  success: boolean;
  message?: string;
  error?: string;
  data?: any;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ID_LINGKUNGAN = "rt006_rw003";
const DENIED_KEUANGAN = "Akses ditolak: Hanya Bendahara atau Ketua RT/RW terverifikasi yang berwenang.";

function validIds(ids: unknown, max = 50): ids is string[] {
  return Array.isArray(ids) && ids.length > 0 && ids.length <= max && ids.every((x) => typeof x === "string" && UUID_RE.test(x));
}

/** Pesan dari RAISE EXCEPTION di fungsi SQL aman ditampilkan; kesalahan DB lain disamarkan. */
function rpcMessage(err: { code?: string; message?: string }, fallback: string): string {
  return err.code === "P0001" || err.code === "42501" ? err.message || fallback : fallback;
}

function revalidateKeuangan() {
  revalidatePath("/kas");
  revalidatePath("/beranda-warga");
  revalidatePath("/");
}

/**
 * Terbitkan tagihan bulanan untuk semua KK aktif. Hanya peran keuangan terverifikasi.
 * Tarif diambil dari payload atau dari pengaturan_lingkungan; tidak ada angka bawaan.
 */
export async function generateTagihanBulananAction(payload: {
  periode: string;
  nominal: number;
}): Promise<IuranActionResponse> {
  try {
    const guard = await requireRole(ROLES_KEUANGAN, DENIED_KEUANGAN);
    if (!guard.ok) return { success: false, error: guard.error };
    const { user, profile } = guard;

    const cleanPeriode = payload.periode?.trim();
    if (!cleanPeriode || cleanPeriode.length < 3 || cleanPeriode.length > 50) {
      return { success: false, error: "Periode iuran tidak valid (contoh: 'November 2026')." };
    }

    const admin = createAdminClient();
    let nominal = Number(payload.nominal);

    if (!Number.isFinite(nominal) || nominal <= 0) {
      const { data: cfg } = await admin
        .from("pengaturan_lingkungan")
        .select("iuran_pokok_nominal")
        .eq("id", ID_LINGKUNGAN)
        .maybeSingle();
      nominal = Number(cfg?.iuran_pokok_nominal);
    }
    if (!Number.isInteger(nominal) || nominal <= 0 || nominal > 10_000_000) {
      return {
        success: false,
        error: "Nominal iuran belum ditentukan. Isi nominal atau atur tarif iuran pokok di Pengaturan Lingkungan.",
      };
    }

    const [kkRes, existingRes] = await Promise.all([
      admin
        .from("kartu_keluarga")
        .select("nomor_kk, kepala_keluarga, alamat, rt, rw")
        .or("status_keaktifan.eq.aktif,status_keaktifan.is.null")
        .order("nomor_kk", { ascending: true }),
      admin.from("iuran_warga").select("nomor_kk").eq("periode", cleanPeriode),
    ]);

    if (kkRes.error) return { success: false, error: `Gagal memuat data Kartu Keluarga: ${kkRes.error.message}` };
    const allKK = kkRes.data ?? [];
    if (allKK.length === 0) {
      return {
        success: false,
        error: "Belum ada data Kartu Keluarga aktif di sistem. Daftarkan KK terlebih dahulu di menu Data Warga & KK.",
      };
    }
    if (existingRes.error) return { success: false, error: `Gagal memeriksa tagihan eksisting: ${existingRes.error.message}` };

    const existing = new Set((existingRes.data ?? []).map((b: { nomor_kk: string }) => b.nomor_kk.trim()));
    const toCreate = allKK.filter((kk) => !existing.has(kk.nomor_kk.trim()));
    if (toCreate.length === 0) {
      return {
        success: false,
        error: `Seluruh (${allKK.length}) Kartu Keluarga sudah memiliki tagihan iuran untuk periode ${cleanPeriode}.`,
      };
    }

    const { data: inserted, error: insertError } = await admin
      .from("iuran_warga")
      .upsert(
        toCreate.map((kk) => ({
          nomor_kk: kk.nomor_kk.trim(),
          nama_kepala_keluarga: kk.kepala_keluarga.trim(),
          blok_rumah: kk.alamat ? kk.alamat.trim() : `RT ${kk.rt} / RW ${kk.rw}`,
          periode: cleanPeriode,
          nominal_pokok: nominal,
          denda: 0,
          nominal,
          status: "belum_lunas",
          petugas_id: user.id,
        })),
        { onConflict: "nomor_kk,periode", ignoreDuplicates: true }
      )
      .select("id");

    if (insertError) return { success: false, error: `Gagal menerbitkan tagihan iuran: ${insertError.message}` };

    const created = inserted?.length ?? 0;
    const skipped = allKK.length - created;

    await admin.from("audit_logs").insert({
      user_id: user.id,
      role: profile.role,
      action: "GENERATE_IURAN_BULANAN",
      target_table: "iuran_warga",
      details: { periode: cleanPeriode, nominal, total_kk: allKK.length, created_count: created, skipped_count: skipped },
    });

    revalidateKeuangan();
    return {
      success: true,
      message:
        skipped > 0
          ? `Berhasil menerbitkan ${created} tagihan iuran ${cleanPeriode} (${skipped} KK dilewati karena sudah memiliki tagihan).`
          : `Berhasil menerbitkan ${created} tagihan iuran ${cleanPeriode} untuk seluruh Kartu Keluarga.`,
      data: { created, skipped },
    };
  } catch (err: unknown) {
    await reportErrorToApmia(err, { route: "/actions/iuran", method: "POST", source: "generateTagihanBulananAction", severity: "SEV-1" });
    return { success: false, error: err instanceof Error ? err.message : "Terjadi kesalahan saat membuat tagihan." };
  }
}

/**
 * Catat pembayaran tunai/manual: tagihan dilunasi dan kas dibukukan dalam SATU transaksi
 * database (fungsi SQL record_iuran_manual). Otorisasi diperiksa di database.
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
    const cleanKK = payload.nomor_kk?.trim();
    const nominal = Number(payload.nominal);
    if (!isDigitsOnly(cleanKK, 16, 16)) return { success: false, error: "Pilih Kartu Keluarga pembayar iuran." };
    if (!payload.periode?.trim()) return { success: false, error: "Periode iuran tidak boleh kosong." };
    if (!Number.isInteger(nominal) || nominal <= 0 || nominal > 100_000_000) {
      return { success: false, error: "Nominal iuran harus bilangan bulat lebih besar dari Rp 0." };
    }
    if (payload.tanggal && !/^\d{4}-\d{2}-\d{2}$/.test(payload.tanggal)) {
      return { success: false, error: "Format tanggal tidak valid." };
    }

    const supabase = await createClient();
    const { data, error } = await supabase.rpc("record_iuran_manual", {
      p_nomor_kk: cleanKK,
      p_periode: payload.periode.trim(),
      p_nominal: nominal,
      p_metode: payload.metode_bayar?.trim() || "Tunai",
      p_tanggal: payload.tanggal || null,
      p_keterangan: payload.keterangan?.trim() || null,
      p_kategori: payload.kategori?.trim() || "Iuran Sampah",
    });

    if (error) return { success: false, error: rpcMessage(error, "Gagal membukukan iuran ke kas.") };

    revalidateKeuangan();
    return {
      success: true,
      message: `Pemasukan kas Rp ${nominal.toLocaleString("id-ID")} berhasil dibukukan dan iuran KK ${cleanKK} (${data?.kepala_keluarga ?? ""}) periode ${data?.periode ?? payload.periode} otomatis LUNAS.`,
    };
  } catch (err: unknown) {
    await reportErrorToApmia(err, { route: "/actions/iuran", method: "POST", source: "catatDanLunaskanIuranAction", severity: "SEV-1" });
    return { success: false, error: err instanceof Error ? err.message : "Gagal memproses transaksi iuran." };
  }
}

/** Konfirmasi pelunasan tagihan (tunai/transfer) oleh peran keuangan; atomik, anti-dobel. */
export async function konfirmasiPembayaranIuranAction(payload: {
  iuran_id: string;
  metode_bayar: string;
}): Promise<IuranActionResponse> {
  try {
    if (!validIds([payload.iuran_id])) return { success: false, error: "Data tagihan iuran tidak valid." };
    if (!payload.metode_bayar?.trim()) {
      return { success: false, error: "Pilih metode pembayaran (Tunai, Transfer, atau QRIS)." };
    }

    const supabase = await createClient();
    const { data, error } = await supabase.rpc("settle_iuran", {
      p_iuran_ids: [payload.iuran_id],
      p_metode: payload.metode_bayar.trim().slice(0, 50),
      p_keterangan: null,
      p_from_proof: false,
      p_kategori: "Iuran Bulanan",
    });
    if (error) return { success: false, error: rpcMessage(error, "Gagal memproses pelunasan.") };

    revalidateKeuangan();
    return {
      success: true,
      message: `Iuran KK ${data?.nomor_kk} (${data?.nama}) periode ${data?.periode} berhasil dilunasi via ${data?.metode}. Penerimaan kas otomatis dibukukan.`,
    };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : "Terjadi kesalahan saat memproses pelunasan." };
  }
}

/** Hapus tagihan yang belum dibayar. Tagihan lunas atau sedang diverifikasi tidak boleh dihapus. */
export async function hapusTagihanIuranAction(payload: { iuran_id: string }): Promise<IuranActionResponse> {
  try {
    const guard = await requireRole(ROLES_KEUANGAN, DENIED_KEUANGAN);
    if (!guard.ok) return { success: false, error: guard.error };
    if (!validIds([payload.iuran_id])) return { success: false, error: "Tagihan tidak valid." };

    const admin = createAdminClient();
    const { data: deleted, error } = await admin
      .from("iuran_warga")
      .delete()
      .eq("id", payload.iuran_id)
      .in("status", ["belum_lunas", "menunggak", "ditolak"])
      .select("nomor_kk, periode");

    if (error) return { success: false, error: `Gagal menghapus tagihan: ${error.message}` };
    if (!deleted || deleted.length === 0) {
      return {
        success: false,
        error: "Tagihan tidak ditemukan, sudah LUNAS, atau sedang menunggu verifikasi sehingga tidak dapat dihapus.",
      };
    }

    await admin.from("audit_logs").insert({
      user_id: guard.user.id,
      role: guard.profile.role,
      action: "DELETE_UNPAID_IURAN",
      target_table: "iuran_warga",
      target_id: payload.iuran_id,
      details: { nomor_kk: deleted[0].nomor_kk, periode: deleted[0].periode },
    });

    revalidatePath("/kas");
    revalidatePath("/beranda-warga");
    return { success: true, message: `Tagihan periode ${deleted[0].periode} untuk KK ${deleted[0].nomor_kk} berhasil dihapus.` };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : "Terjadi kesalahan saat menghapus tagihan." };
  }
}

// ============================================================================
// IURAN SAMPAH OTOMATIS, DENDA & VERIFIKASI PEMBAYARAN
// ============================================================================

// ATURAN BISNIS LAMA yang masih di kode (belum ada di pengaturan_lingkungan): tarif iuran sampah,
// denda per bulan, dan tanggal tagih. Dipertahankan agar tagihan warga tidak berubah diam-diam.
// shortcut: pindahkan ke pengaturan_lingkungan setelah pengurus memutuskan aturan resminya.
const IURAN_SAMPAH_POKOK = 20000;
const DENDA_PER_BULAN = 1000;
const TANGGAL_TAGIH = 8;

const INDONESIAN_MONTHS: Record<string, number> = {
  januari: 1, februari: 2, maret: 3, april: 4, mei: 5, juni: 6,
  juli: 7, agustus: 8, september: 9, oktober: 10, november: 11, desember: 12,
};

function parsePeriodDate(periode: string, periodeBulan?: string | null): { year: number; month: number } | null {
  if (periodeBulan && /^\d{4}-\d{2}$/.test(periodeBulan.trim())) {
    const [y, m] = periodeBulan.trim().split("-");
    return { year: parseInt(y, 10), month: parseInt(m, 10) };
  }
  if (!periode) return null;
  const parts = periode.trim().toLowerCase().split(/\s+/);
  if (parts.length >= 2) {
    const month = INDONESIAN_MONTHS[parts[0]];
    const year = parseInt(parts[1], 10);
    if (month && !isNaN(year)) return { year, month };
  }
  return null;
}

/**
 * Sinkronisasi tagihan iuran sampah & denda keterlambatan.
 * Wajib login. Warga hanya menyinkronkan KK miliknya sendiri; pengurus boleh semua / satu KK.
 */
export async function syncIuranSampahOtomatisAction(targetNomorKK?: string): Promise<IuranActionResponse> {
  try {
    const { user, profile } = await getCurrentUser();
    if (!user || !profile || profile.is_active === false || profile.status_verifikasi !== "terverifikasi") {
      return { success: false, error: "Sesi tidak valid." };
    }

    const isPengurus = ROLES_PENGURUS.includes(profile.role);
    const kkScope = isPengurus ? targetNomorKK?.trim() || undefined : profile.nomor_kk?.trim() || undefined;
    if (!isPengurus && !kkScope) {
      return { success: true, message: "Akun belum terhubung ke Kartu Keluarga.", data: { generatedCount: 0, updatedFinesCount: 0 } };
    }
    if (kkScope && !isDigitsOnly(kkScope, 16, 16)) return { success: false, error: "Nomor KK tidak valid." };

    const admin = createAdminClient();
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth() + 1;
    const currentDay = now.getDate();
    const currentPeriodName = new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric" }).format(now);
    const currentPeriodBulan = `${currentYear}-${String(currentMonth).padStart(2, "0")}`;

    let generatedCount = 0;

    if (currentDay >= TANGGAL_TAGIH) {
      let kkQuery = admin
        .from("kartu_keluarga")
        .select("nomor_kk, kepala_keluarga, alamat, rt, rw")
        .or("status_keaktifan.eq.aktif,status_keaktifan.is.null");
      if (kkScope) kkQuery = kkQuery.eq("nomor_kk", kkScope);
      const { data: allKK, error: kkErr } = await kkQuery;
      if (kkErr) return { success: false, error: kkErr.message };

      if (allKK && allKK.length > 0) {
        const { data: created, error: insErr } = await admin
          .from("iuran_warga")
          .upsert(
            allKK.map((kk) => ({
              nomor_kk: kk.nomor_kk.trim(),
              nama_kepala_keluarga: kk.kepala_keluarga.trim(),
              blok_rumah: kk.alamat ? kk.alamat.trim() : `RT ${kk.rt} / RW ${kk.rw}`,
              periode: currentPeriodName,
              periode_bulan: currentPeriodBulan,
              jenis_iuran: "Iuran Sampah",
              nominal_pokok: IURAN_SAMPAH_POKOK,
              denda: 0,
              nominal: IURAN_SAMPAH_POKOK,
              status: "belum_lunas",
            })),
            { onConflict: "nomor_kk,periode", ignoreDuplicates: true }
          )
          .select("id");
        if (insErr) return { success: false, error: insErr.message };
        generatedCount = created?.length ?? 0;
      }
    }

    // Denda: hanya tagihan yang belum diajukan/dibayar. Tagihan "menunggu_verifikasi" tidak disentuh
    // agar nominalnya tetap cocok dengan total transfer yang dikirim warga.
    let unpaidQuery = admin.from("iuran_warga").select("*").in("status", ["belum_lunas", "menunggak", "ditolak"]);
    if (kkScope) unpaidQuery = unpaidQuery.eq("nomor_kk", kkScope);
    const { data: unpaidBills, error: unpaidErr } = await unpaidQuery;
    if (unpaidErr) return { success: false, error: unpaidErr.message };

    let updatedFinesCount = 0;
    for (const bill of unpaidBills ?? []) {
      const periodDate = parsePeriodDate(bill.periode, bill.periode_bulan);
      if (!periodDate) continue;

      const diffMonths = (currentYear - periodDate.year) * 12 + (currentMonth - periodDate.month);
      const monthsLate = currentDay >= TANGGAL_TAGIH ? Math.max(0, diffMonths) : Math.max(0, diffMonths - 1);
      if (monthsLate < 1) continue;

      const expectedDenda = monthsLate * DENDA_PER_BULAN;
      const pokok = bill.nominal_pokok || IURAN_SAMPAH_POKOK;
      const newNominal = pokok + expectedDenda;
      const newStatus = bill.status === "belum_lunas" ? "menunggak" : bill.status;

      if (bill.status !== newStatus || bill.denda !== expectedDenda || bill.nominal !== newNominal) {
        const { error: updErr } = await admin
          .from("iuran_warga")
          .update({ status: newStatus, denda: expectedDenda, nominal_pokok: pokok, nominal: newNominal, updated_at: new Date().toISOString() })
          .eq("id", bill.id)
          .in("status", ["belum_lunas", "menunggak", "ditolak"]);
        if (!updErr) updatedFinesCount++;
      }
    }

    return {
      success: true,
      message: "Sinkronisasi iuran sampah dan denda berhasil dijalankan.",
      data: { generatedCount, updatedFinesCount },
    };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : "Gagal sinkronisasi iuran sampah otomatis." };
  }
}

/**
 * Warga mengirim bukti transfer untuk tagihan KK-nya sendiri. Semua pemeriksaan (kepemilikan KK,
 * status tagihan, folder bukti milik sendiri, kode unik, total = jumlah tagihan + kode unik) dilakukan
 * di fungsi SQL submit_iuran_proof; total_transfer dari klien diabaikan.
 */
export async function kirimBuktiPembayaranAction(payload: {
  iuran_ids: string[];
  nama_pengirim: string;
  metode_bayar: string;
  kode_unik: number;
  bukti_bayar_url: string;
  nomor_kk?: string;
  total_transfer?: number;
}): Promise<IuranActionResponse> {
  try {
    if (!validIds(payload.iuran_ids, 36)) return { success: false, error: "Tidak ada tagihan yang dipilih untuk dibayar." };
    if (!payload.nama_pengirim?.trim()) return { success: false, error: "Nama pengirim / pemilik rekening harus diisi." };
    if (!payload.bukti_bayar_url?.trim()) return { success: false, error: "Unggah foto bukti transfer sebelum mengirim." };

    const supabase = await createClient();
    const { data, error } = await supabase.rpc("submit_iuran_proof", {
      p_iuran_ids: payload.iuran_ids,
      p_nama_pengirim: payload.nama_pengirim.trim(),
      p_metode: payload.metode_bayar?.trim().slice(0, 50) || "Transfer Bank",
      p_kode_unik: Number(payload.kode_unik),
      p_bukti_path: payload.bukti_bayar_url.trim(),
    });
    if (error) return { success: false, error: rpcMessage(error, "Gagal mengirim bukti transfer.") };

    revalidatePath("/beranda-warga");
    revalidatePath("/kas");
    return {
      success: true,
      message: `Bukti transfer sebesar Rp ${Number(data?.total_transfer).toLocaleString("id-ID")} berhasil dikirim. Menunggu verifikasi dari Bendahara RT.`,
      data: { total_transfer: data?.total_transfer },
    };
  } catch (err: unknown) {
    await reportErrorToApmia(err, { route: "/actions/iuran", method: "POST", source: "kirimBuktiPembayaranAction", severity: "SEV-1" });
    return { success: false, error: err instanceof Error ? err.message : "Terjadi kesalahan saat mengirim bukti transfer." };
  }
}

/** Bendahara/Ketua menyetujui bukti transfer: tagihan lunas + kas dibukukan, atomik dan anti-dobel. */
export async function setujuiPembayaranIuranAction(payload: {
  iuran_ids: string[];
  keterangan?: string;
}): Promise<IuranActionResponse> {
  try {
    if (!validIds(payload.iuran_ids)) return { success: false, error: "Pilih transaksi iuran yang akan disetujui." };

    const supabase = await createClient();
    const { data, error } = await supabase.rpc("settle_iuran", {
      p_iuran_ids: payload.iuran_ids,
      p_metode: null,
      p_keterangan: payload.keterangan?.trim() || null,
      p_from_proof: true,
      p_kategori: "Iuran Sampah",
    });
    if (error) {
      await reportErrorToApmia(new Error(`settle_iuran gagal: ${error.message}`), {
        route: "/actions/iuran", method: "POST", source: "setujuiPembayaranIuranAction", severity: "SEV-2",
      });
      return { success: false, error: rpcMessage(error, "Gagal memverifikasi pembayaran.") };
    }

    revalidateKeuangan();
    return {
      success: true,
      message: `Pembayaran iuran KK ${data?.nomor_kk} (${data?.nama}) sebesar Rp ${Number(data?.nominal).toLocaleString("id-ID")} berhasil disetujui & otomatis masuk ke kas RT.`,
    };
  } catch (err: unknown) {
    await reportErrorToApmia(err, { route: "/actions/iuran", method: "POST", source: "setujuiPembayaranIuranAction", severity: "SEV-1" });
    return { success: false, error: err instanceof Error ? err.message : "Gagal memverifikasi pembayaran." };
  }
}

/** Tolak bukti transfer (hanya yang sedang menunggu verifikasi) dengan alasan. */
export async function tolakPembayaranIuranAction(payload: {
  iuran_ids: string[];
  catatan_penolakan: string;
}): Promise<IuranActionResponse> {
  try {
    const guard = await requireRole(ROLES_KEUANGAN, DENIED_KEUANGAN);
    if (!guard.ok) return { success: false, error: guard.error };
    if (!validIds(payload.iuran_ids)) return { success: false, error: "Pilih transaksi iuran yang akan ditolak." };

    const alasan = (payload.catatan_penolakan?.trim() || "Bukti transfer tidak sesuai atau tidak valid.").slice(0, 500);
    const admin = createAdminClient();

    const { data: rejected, error } = await admin
      .from("iuran_warga")
      .update({ status: "ditolak", catatan_penolakan: alasan, updated_at: new Date().toISOString() })
      .in("id", payload.iuran_ids)
      .eq("status", "menunggu_verifikasi")
      .select("id");

    if (error) return { success: false, error: `Gagal memperbarui status penolakan: ${error.message}` };
    if (!rejected || rejected.length === 0) {
      return { success: false, error: "Tidak ada tagihan berstatus menunggu verifikasi yang dapat ditolak." };
    }

    await admin.from("audit_logs").insert({
      user_id: guard.user.id,
      role: guard.profile.role,
      action: "REJECT_IURAN_PAYMENT",
      target_table: "iuran_warga",
      details: { iuran_ids: rejected.map((r: { id: string }) => r.id), alasan },
    });

    revalidatePath("/kas");
    revalidatePath("/beranda-warga");
    return {
      success: true,
      message: `Bukti transfer berhasil ditolak dengan catatan: "${alasan}". Warga dapat mengunggah ulang bukti pembayaran.`,
    };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : "Gagal menolak bukti transfer." };
  }
}

/**
 * Pengaturan lingkungan (tarif, rekening, WhatsApp). Wajib login (RLS: hanya authenticated).
 * Tidak ada nilai bawaan: bila belum diisi pengurus, dikembalikan sebagai belum tersedia.
 */
export async function getPengaturanLingkunganAction(): Promise<{
  success: boolean;
  data?: PengaturanLingkungan;
  error?: string;
}> {
  try {
    const guard = await requireVerifiedUser("Silakan login dengan akun terverifikasi untuk melihat pengaturan lingkungan.");
    if (!guard.ok) return { success: false, error: guard.error };

    const supabase = await createClient();
    const { data, error } = await supabase
      .from("pengaturan_lingkungan")
      .select("*")
      .eq("id", ID_LINGKUNGAN)
      .maybeSingle();

    if (error) return { success: false, error: error.message };
    if (!data) return { success: false, error: "Pengaturan lingkungan belum diisi oleh Pengurus." };
    return { success: true, data: data as PengaturanLingkungan };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : "Gagal memuat pengaturan lingkungan." };
  }
}

function cleanText(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

/** Ubah pengaturan lingkungan. Hanya peran keuangan; semua kolom wajib valid (tanpa nilai bawaan). */
export async function simpanPengaturanLingkunganAction(
  payload: Partial<PengaturanLingkungan>
): Promise<IuranActionResponse> {
  try {
    const guard = await requireRole(ROLES_KEUANGAN, "Akses ditolak: Hanya Bendahara atau Pengurus yang berwenang mengubah pengaturan lingkungan.");
    if (!guard.ok) return { success: false, error: guard.error };

    const v = {
      nama_lingkungan: cleanText(payload.nama_lingkungan, 100),
      rt: cleanText(payload.rt, 10),
      rw: cleanText(payload.rw, 10),
      desa: cleanText(payload.desa, 100),
      kecamatan: cleanText(payload.kecamatan, 100),
      nama_bank: cleanText(payload.nama_bank, 50),
      nomor_rekening: cleanText(payload.nomor_rekening, 50).replace(/[\s-]/g, ""),
      nama_pemilik_rekening: cleanText(payload.nama_pemilik_rekening, 100),
      nama_bank_sekunder: cleanText(payload.nama_bank_sekunder, 50),
      nomor_rekening_sekunder: cleanText(payload.nomor_rekening_sekunder, 50).replace(/[\s-]/g, ""),
      nama_pemilik_rekening_sekunder: cleanText(payload.nama_pemilik_rekening_sekunder, 100),
    };
    const iuran = Number(payload.iuran_pokok_nominal);
    const denda = Number(payload.denda_keterlambatan_nominal);
    const jatuhTempo = Number(payload.tanggal_jatuh_tempo);
    const waBendahara = normalizeWaNumber(payload.no_wa_bendahara);
    const waKetua = normalizeWaNumber(payload.no_wa_ketua_rt);

    if (!v.nama_lingkungan || !v.rt || !v.rw || !v.desa || !v.kecamatan) {
      return { success: false, error: "Nama lingkungan, RT, RW, desa, dan kecamatan wajib diisi." };
    }
    if (!Number.isInteger(iuran) || iuran <= 0 || iuran > 10_000_000) {
      return { success: false, error: "Iuran pokok harus bilangan bulat lebih besar dari 0." };
    }
    if (!Number.isInteger(denda) || denda < 0 || denda > 10_000_000) {
      return { success: false, error: "Denda keterlambatan harus bilangan bulat 0 atau lebih." };
    }
    if (!Number.isInteger(jatuhTempo) || jatuhTempo < 1 || jatuhTempo > 28) {
      return { success: false, error: "Tanggal jatuh tempo harus antara 1 dan 28." };
    }
    if (!v.nama_bank || !v.nama_pemilik_rekening || !isDigitsOnly(v.nomor_rekening, 5, 30)) {
      return { success: false, error: "Rekening utama wajib lengkap: nama bank, nomor rekening (angka), dan nama pemilik." };
    }
    const sekunderTerisi = [v.nama_bank_sekunder, v.nomor_rekening_sekunder, v.nama_pemilik_rekening_sekunder].filter(Boolean).length;
    if (sekunderTerisi !== 0 && (sekunderTerisi !== 3 || !isDigitsOnly(v.nomor_rekening_sekunder, 5, 30))) {
      return { success: false, error: "Rekening sekunder harus diisi lengkap (bank, nomor angka, pemilik) atau dikosongkan seluruhnya." };
    }
    if (!waBendahara || !waKetua) {
      return { success: false, error: "Nomor WhatsApp Bendahara dan Ketua RT wajib diisi (diawali 62, tanpa spasi)." };
    }

    // Lewat sesi pengguna: RLS (is_keuangan) menegakkan otorisasi dan trigger database mencatat audit.
    const supabase = await createClient();
    const { data: updated, error } = await supabase
      .from("pengaturan_lingkungan")
      .update({
        ...v,
        iuran_pokok_nominal: iuran,
        denda_keterlambatan_nominal: denda,
        tanggal_jatuh_tempo: jatuhTempo,
        no_wa_bendahara: waBendahara,
        no_wa_ketua_rt: waKetua,
        updated_at: new Date().toISOString(),
        updated_by: guard.user.id,
      })
      .eq("id", ID_LINGKUNGAN)
      .select("id");

    if (error) return { success: false, error: `Gagal menyimpan pengaturan: ${error.message}` };
    if (!updated || updated.length === 0) {
      return { success: false, error: "Baris pengaturan lingkungan belum ada di database. Hubungi admin sistem." };
    }

    revalidatePath("/kas");
    revalidatePath("/beranda-warga");
    return { success: true, message: `Pengaturan lingkungan ${v.nama_lingkungan} berhasil disimpan.` };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : "Gagal menyimpan pengaturan lingkungan." };
  }
}
