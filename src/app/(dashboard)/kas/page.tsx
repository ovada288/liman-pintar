"use client";

import { useDialogFocus } from "@/components/ui/Modal";
import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { SiLiman } from "@/components/ui/SiLiman";
import {
  Wallet,
  ArrowUpRight,
  ArrowDownLeft,
  Plus,
  MagnifyingGlass,
  Funnel,
  CheckCircle,
  ArrowsClockwise,
  X,
  WarningCircle,
  ShieldWarning,
  Receipt,
  UsersThree,
  Check,
  Clock,
  Trash,
  PlusCircle,
  CalendarCheck,
  Coins,
  CreditCard,
  ShieldCheck,
  Eye,
  Image,
  FileText,
  Gear,
  DownloadSimple,
  WhatsappLogo,
} from "@/components/ui/icons";
import dynamic from "next/dynamic";
import { formatRupiah, formatWhatsAppUrl, exportToCsv } from "@/lib/utils";
import { createClient } from "@/lib/supabase/client";
import { useCurrentUser } from "@/lib/hooks/useCurrentUser";

// Lazy-loaded heavy components for code-splitting (PDF & QR generators load only when opened)
const KuitansiModal = dynamic(
  () => import("@/components/iuran/KuitansiModal").then((m) => m.KuitansiModal),
  { ssr: false }
);
const LightboxBuktiTransfer = dynamic(
  () => import("@/components/iuran/LightboxBuktiTransfer").then((m) => m.LightboxBuktiTransfer),
  { ssr: false }
);
import type { VerificationSubmission } from "@/components/iuran/LightboxBuktiTransfer";
import {
  generateTagihanBulananAction,
  konfirmasiPembayaranIuranAction,
  hapusTagihanIuranAction,
  catatDanLunaskanIuranAction,
  syncIuranSampahOtomatisAction,
  setujuiPembayaranIuranAction,
  tolakPembayaranIuranAction,
  getPengaturanLingkunganAction,
  simpanPengaturanLingkunganAction,
} from "@/app/actions/iuran";
import type { KasLingkungan, IuranWarga, TipeKas, KartuKeluarga, PengaturanLingkungan } from "@/types/database";

export default function KasPage() {
  const { profile } = useCurrentUser();
  const isPengurus =
    profile?.role &&
    ["ketua_rt", "ketua_rw", "sekretaris", "bendahara", "admin"].includes(profile.role);
  const isBendaharaOrRT =
    profile?.role &&
    ["bendahara", "ketua_rt", "ketua_rw", "admin"].includes(profile.role);
  const isVerified = profile?.status_verifikasi === "terverifikasi" || isPengurus;

  // Workspace Tabs (visible only to Bendahara / Ketua RT)
  const [activeTab, setActiveTab] = useState<"kas_umum" | "verifikasi_iuran" | "iuran_kk" | "pengaturan">("kas_umum");

  // State for Pengaturan Lingkungan (Item 7)
  const [pengaturanData, setPengaturanData] = useState<PengaturanLingkungan | null>(null);
  const [isSavingPengaturan, setIsSavingPengaturan] = useState(false);
  const [pengaturanFeedback, setPengaturanFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // State for Verifikasi Pembayaran Tab & Lightbox
  const [selectedSubmissionForLightbox, setSelectedSubmissionForLightbox] = useState<VerificationSubmission | null>(null);
  const [isProcessingVerification, setIsProcessingVerification] = useState(false);
  const [verificationSubTab, setVerificationSubTab] = useState<"pending" | "history">("pending");
  const [verificationSearchTerm, setVerificationSearchTerm] = useState("");

  // Kas Umum (Ledger) filters
  const [filterType, setFilterType] = useState<"all" | "masuk" | "keluar">("all");
  const [searchTerm, setSearchTerm] = useState("");
  const [isLoading, setIsLoading] = useState(true);

  // Raw Database Data
  const [transactions, setTransactions] = useState<KasLingkungan[]>([]);
  const [duesList, setDuesList] = useState<IuranWarga[]>([]);
  const [kkList, setKkList] = useState<KartuKeluarga[]>([]);

  // Feedback Notification Banner
  const [feedbackMessage, setFeedbackMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Periode Default (Bulan dan Tahun Berjalan)
  const defaultPeriodeName = useMemo(() => {
    return new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric" }).format(new Date());
  }, []);

  // Modal 1: Catat Transaksi Kas Umum & Iuran Bulanan
  const [isModalOpen, setIsModalOpen] = useState(false);
  const isModalOpenRef = useRef<HTMLDivElement>(null);
  useDialogFocus(isModalOpen, isModalOpenRef, () => setIsModalOpen(false));
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [formState, setFormState] = useState({
    kategori: "Iuran Bulanan",
    tipe: "masuk" as TipeKas,
    nominal: "20000",
    keterangan: "",
    tanggal: new Date().toISOString().split("T")[0],
    nomor_kk: "",
    periode: defaultPeriodeName,
    metode_bayar: "Tunai",
  });

  // Modal 2: Buat Tagihan Iuran Bulanan
  const [isGenerateModalOpen, setIsGenerateModalOpen] = useState(false);
  const isGenerateModalOpenRef = useRef<HTMLDivElement>(null);
  useDialogFocus(isGenerateModalOpen, isGenerateModalOpenRef, () => setIsGenerateModalOpen(false));
  const [isGenerating, setIsGenerating] = useState(false);
  const [generateError, setGenerateError] = useState<string | null>(null);
  const [generatePeriode, setGeneratePeriode] = useState(defaultPeriodeName);
  const [generateNominal, setGenerateNominal] = useState("20000");

  // Modal 3: Tandai Lunas Pembayaran Iuran
  const [isConfirmPaymentModalOpen, setIsConfirmPaymentModalOpen] = useState(false);
  const isConfirmPaymentModalOpenRef = useRef<HTMLDivElement>(null);
  useDialogFocus(isConfirmPaymentModalOpen, isConfirmPaymentModalOpenRef, () => setIsConfirmPaymentModalOpen(false));
  const [isConfirmingPayment, setIsConfirmingPayment] = useState(false);
  const [confirmPaymentError, setConfirmPaymentError] = useState<string | null>(null);
  const [selectedIuranToPay, setSelectedIuranToPay] = useState<IuranWarga | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<string>("Tunai");

  // Modal 4: Kuitansi Viewer
  const [selectedIuranForReceipt, setSelectedIuranForReceipt] = useState<IuranWarga | null>(null);
  const [isReceiptModalOpen, setIsReceiptModalOpen] = useState(false);

  // Tab 2 (Tagihan Per KK) Filters
  const [iuranSearchTerm, setIuranSearchTerm] = useState("");
  const [iuranStatusFilter, setIuranStatusFilter] = useState<"all" | "belum_lunas" | "lunas">("all");
  const [iuranPeriodeFilter, setIuranPeriodeFilter] = useState<string>("all");

  const fetchKasData = useCallback(async () => {
    setIsLoading(true);
    try {
      const supabase = createClient();

      // Parallel data fetching for Kas Umum, Iuran Records, Kartu Keluarga, and Environment Settings in 1 roundtrip
      const [kasRes, iuranRes, kkRes, settingsRes] = await Promise.all([
        supabase
          .from("kas_lingkungan")
          .select("id, nomor_transaksi, tanggal, keterangan, nominal, tipe, kategori, penanggung_jawab, bukti_url, created_at")
          .order("tanggal", { ascending: false })
          .limit(100),

        supabase
          .from("iuran_warga")
          .select("id, nomor_kk, kepala_keluarga, nama_kepala_keluarga, blok_rumah, periode, nominal, status, tanggal_bayar, metode_bayar, jenis_iuran, denda, total_bayar, total_transfer, kode_unik, nama_pengirim, bukti_bayar_url, bukti_transfer_url, verified_at, verified_by, catatan_penolakan, created_at, updated_at")
          .order("created_at", { ascending: false })
          .limit(100),

        supabase
          .from("kartu_keluarga")
          .select("nomor_kk, kepala_keluarga, alamat, rt, rw")
          .order("kepala_keluarga", { ascending: true })
          .limit(100),

        getPengaturanLingkunganAction(),
      ]);

      if (kasRes.error) {
        console.warn("Info pembatasan kas:", kasRes.error.message);
        setTransactions([]);
      } else {
        setTransactions((kasRes.data as unknown as KasLingkungan[]) || []);
      }

      if (iuranRes.error) {
        console.warn("Info pembatasan iuran:", iuranRes.error.message);
        setDuesList([]);
      } else {
        setDuesList((iuranRes.data as unknown as IuranWarga[]) || []);
      }

      if (!kkRes.error && kkRes.data) {
        setKkList(kkRes.data as unknown as KartuKeluarga[]);
      }

      if (settingsRes.success && settingsRes.data) {
        setPengaturanData(settingsRes.data);
      }

      // Trigger background monthly 8th auto-sync non-blockingly once per session
      if (typeof window !== "undefined" && !sessionStorage.getItem("liman_kas_synced")) {
        sessionStorage.setItem("liman_kas_synced", "1");
        syncIuranSampahOtomatisAction().catch((syncErr) => {
          console.warn("Info auto-sync iuran sampah:", syncErr);
        });
      }
    } catch (err) {
      console.warn("Gagal memuat data kas:", err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchKasData();
  }, [fetchKasData]);

  // Derived Financial Calculations
  const totalMasuk = transactions
    .filter((t) => t.tipe === "masuk")
    .reduce((sum, t) => sum + Number(t.nominal || 0), 0);

  const totalKeluar = transactions
    .filter((t) => t.tipe === "keluar")
    .reduce((sum, t) => sum + Number(t.nominal || 0), 0);

  const saldoTotal = totalMasuk - totalKeluar;

  const totalIuranCount = duesList.length;
  const lunasCount = duesList.filter((d) => d.status === "lunas").length;
  const unpaidCount = duesList.filter((d) => d.status === "belum_lunas").length;
  const capaianIuran = totalIuranCount > 0 ? Math.round((lunasCount / totalIuranCount) * 100) : 0;

  // Unique list of periods for filter dropdown
  const uniquePeriods = useMemo(() => {
    const set = new Set<string>();
    duesList.forEach((d) => {
      if (d.periode) set.add(d.periode.trim());
    });
    return Array.from(set);
  }, [duesList]);

  // Handle Add Kas Transaction (With Automatic KK Iuran Sync & Optimistic State Update)
  const handleAddTransaction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setIsSubmitting(true);
    setModalError(null);

    try {
      if (!isPengurus) {
        throw new Error("Akses ditolak: Hanya Pengurus RT (Bendahara/Ketua) yang berwenang mencatat transaksi kas.");
      }

      const numNominal = parseInt(formState.nominal.replace(/[^0-9]/g, ""), 10);
      if (isNaN(numNominal) || numNominal <= 0) {
        throw new Error("Nominal transaksi harus berupa angka positif lebih besar dari Rp 0.");
      }

      // If category is "Iuran Bulanan" or "Iuran Sampah" and type is "masuk", perform atomic dual-sync
      if (formState.tipe === "masuk" && ["Iuran Bulanan", "Iuran Sampah"].includes(formState.kategori)) {
        if (!formState.nomor_kk) {
          throw new Error("Pilih Nama Kepala Keluarga (KK) yang membayarkan iuran.");
        }

        const targetKK = kkList.find((k) => k.nomor_kk === formState.nomor_kk);
        const periodeTarget = formState.periode || defaultPeriodeName;
        const metodeTarget = formState.metode_bayar || "Tunai";
        const keteranganText =
          formState.keterangan ||
          `${formState.kategori} ${periodeTarget} - KK ${formState.nomor_kk} (${targetKK?.kepala_keluarga || "Warga"})`;

        const res = await catatDanLunaskanIuranAction({
          nomor_kk: formState.nomor_kk,
          periode: periodeTarget,
          nominal: numNominal,
          metode_bayar: metodeTarget,
          tanggal: formState.tanggal,
          keterangan: formState.keterangan,
          kategori: formState.kategori,
        });

        if (!res.success) {
          throw new Error(res.error || "Gagal memproses pembayaran iuran warga.");
        }

        // Instant UI state updates for Kas Ledger & Iuran KK without full re-fetch
        const nowIso = new Date().toISOString();
        const newKasRow: KasLingkungan = {
          id: `temp-${Date.now()}`,
          tanggal: formState.tanggal,
          kategori: formState.kategori,
          tipe: "masuk",
          nominal: numNominal,
          keterangan: keteranganText,
          rt: profile?.rt || "006",
          rw: profile?.rw || "003",
          created_at: nowIso,
        };
        setTransactions((prev) => [newKasRow, ...prev]);

        setDuesList((prev) => {
          const exists = prev.some(
            (d) =>
              d.nomor_kk === formState.nomor_kk &&
              d.periode.toLowerCase() === periodeTarget.toLowerCase()
          );
          if (exists) {
            return prev.map((d) =>
              d.nomor_kk === formState.nomor_kk &&
              d.periode.toLowerCase() === periodeTarget.toLowerCase()
                ? {
                    ...d,
                    status: "lunas",
                    metode_bayar: metodeTarget,
                    tanggal_bayar: nowIso,
                    nominal: numNominal,
                  }
                : d
            );
          }
          const newDue: IuranWarga = {
            id: res.data?.iuran_id || `temp-iuran-${Date.now()}`,
            nomor_kk: formState.nomor_kk,
            nama_kepala_keluarga: targetKK?.kepala_keluarga || "Warga",
            blok_rumah: targetKK?.alamat || `RT ${profile?.rt || "006"}`,
            periode: periodeTarget,
            nominal: numNominal,
            status: "lunas",
            metode_bayar: metodeTarget,
            tanggal_bayar: nowIso,
            created_at: nowIso,
            updated_at: nowIso,
          };
          return [newDue, ...prev];
        });

        setIsModalOpen(false);
        setFormState({
          kategori: "Iuran Bulanan",
          tipe: "masuk",
          nominal: "20000",
          keterangan: "",
          tanggal: new Date().toISOString().split("T")[0],
          nomor_kk: "",
          periode: defaultPeriodeName,
          metode_bayar: "Tunai",
        });
        setFeedbackMessage({
          type: "success",
          text: res.message || "Pemasukan kas berhasil dicatat dan status iuran KK otomatis Lunas.",
        });
        return;
      }

      // Other General Kas Transactions
      const supabase = createClient();
      const { data: insertedTx, error } = await (supabase.from("kas_lingkungan") as any)
        .insert({
          tanggal: formState.tanggal,
          kategori: formState.kategori,
          tipe: formState.tipe,
          nominal: numNominal,
          keterangan: formState.keterangan,
          rt: profile?.rt || "006",
          rw: profile?.rw || "003",
        })
        .select("id, nomor_transaksi, tanggal, keterangan, nominal, tipe, kategori, penanggung_jawab, bukti_url, created_at")
        .single();

      if (error) throw error;

      // Instant prepend to ledger state
      if (insertedTx) {
        setTransactions((prev) => [insertedTx as KasLingkungan, ...prev]);
      }

      setIsModalOpen(false);
      setFormState({
        kategori: "Iuran Bulanan",
        tipe: "masuk",
        nominal: "20000",
        keterangan: "",
        tanggal: new Date().toISOString().split("T")[0],
        nomor_kk: "",
        periode: defaultPeriodeName,
        metode_bayar: "Tunai",
      });
      setFeedbackMessage({
        type: "success",
        text: "Transaksi kas umum berhasil dicatat ke buku kas lingkungan.",
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Gagal menyimpan transaksi kas.";
      setModalError(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handle Generate Monthly Bills
  const handleGenerateBills = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isGenerating) return;
    setIsGenerating(true);
    setGenerateError(null);

    try {
      const numNominal = parseInt(generateNominal.replace(/[^0-9]/g, ""), 10);
      const res = await generateTagihanBulananAction({
        periode: generatePeriode,
        nominal: numNominal,
      });

      if (!res.success) {
        setGenerateError(res.error || "Gagal menerbitkan tagihan iuran.");
        return;
      }

      if (res.data?.bills && Array.isArray(res.data.bills) && res.data.bills.length > 0) {
        setDuesList((prev) => [...(res.data.bills as IuranWarga[]), ...prev]);
      } else {
        fetchKasData();
      }

      setIsGenerateModalOpen(false);
      setFeedbackMessage({
        type: "success",
        text: res.message || "Tagihan iuran bulanan berhasil diterbitkan.",
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Terjadi kesalahan saat memproses penerbitan tagihan.";
      setGenerateError(msg);
    } finally {
      setIsGenerating(false);
    }
  };

  // Open Payment Confirmation Modal
  const openConfirmPaymentModal = (iuran: IuranWarga) => {
    setSelectedIuranToPay(iuran);
    setPaymentMethod("Tunai");
    setConfirmPaymentError(null);
    setIsConfirmPaymentModalOpen(true);
  };

  // Submit Payment Confirmation (Tandai Lunas - Optimistic & Immediate State Sync)
  const handleConfirmPayment = async () => {
    if (!selectedIuranToPay || isConfirmingPayment) return;
    setIsConfirmingPayment(true);
    setConfirmPaymentError(null);

    const targetBill = selectedIuranToPay;
    const nowIso = new Date().toISOString();

    try {
      const res = await konfirmasiPembayaranIuranAction({
        iuran_id: targetBill.id,
        metode_bayar: paymentMethod,
      });

      if (!res.success) {
        setConfirmPaymentError(res.error || "Gagal mengonfirmasi pelunasan iuran.");
        return;
      }

      // Immediate UI state updates without full re-fetch
      setDuesList((prev) =>
        prev.map((d) =>
          d.id === targetBill.id
            ? {
                ...d,
                status: "lunas",
                metode_bayar: paymentMethod,
                tanggal_bayar: nowIso,
                updated_at: nowIso,
              }
            : d
        )
      );

      const newKasEntry: KasLingkungan = {
        id: `kas-${targetBill.id}`,
        tanggal: nowIso.split("T")[0],
        kategori: "Iuran Bulanan",
        tipe: "masuk",
        nominal: Number(targetBill.nominal),
        keterangan: `Iuran Bulanan ${targetBill.periode} - KK ${targetBill.nomor_kk} (${targetBill.nama_kepala_keluarga})`,
        rt: profile?.rt || "006",
        rw: profile?.rw || "003",
        created_at: nowIso,
      };
      setTransactions((prev) => [newKasEntry, ...prev]);

      setIsConfirmPaymentModalOpen(false);
      setSelectedIuranToPay(null);
      setFeedbackMessage({
        type: "success",
        text: res.message || "Pelunasan iuran berhasil dicatat dan disinkronkan ke Buku Kas Umum.",
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Terjadi kesalahan sistem saat pelunasan.";
      setConfirmPaymentError(msg);
    } finally {
      setIsConfirmingPayment(false);
    }
  };

  // Handle Delete Unpaid Bill (Optimistic Removal)
  const handleDeleteUnpaidIuran = async (iuranId: string, nomorKK: string) => {
    if (!confirm(`Hapus tagihan belum lunas untuk KK ${nomorKK}?`)) return;

    const previousList = duesList;
    setDuesList((prev) => prev.filter((d) => d.id !== iuranId));

    try {
      const res = await hapusTagihanIuranAction({ iuran_id: iuranId });
      if (!res.success) {
        setDuesList(previousList);
        alert(res.error || "Gagal menghapus tagihan.");
        return;
      }
      setFeedbackMessage({
        type: "success",
        text: res.message || "Tagihan berhasil dihapus.",
      });
    } catch {
      setDuesList(previousList);
      alert("Terjadi kesalahan saat menghapus tagihan.");
    }
  };

  // Handlers for Verifikasi Pembayaran Iuran Sampah (Immediate State Update)
  const handleApproveSubmission = async (iuran_ids: string[]) => {
    if (isProcessingVerification) return;
    setIsProcessingVerification(true);
    const activeSubmission = selectedSubmissionForLightbox;
    const nowIso = new Date().toISOString();

    try {
      const res = await setujuiPembayaranIuranAction({ iuran_ids });
      if (!res.success) {
        setFeedbackMessage({
          type: "error",
          text: res.error || "Gagal menyetujui pembayaran.",
        });
        return;
      }

      setDuesList((prev) =>
        prev.map((d) =>
          iuran_ids.includes(d.id)
            ? { ...d, status: "lunas", verified_at: nowIso, tanggal_bayar: nowIso, updated_at: nowIso }
            : d
        )
      );

      if (activeSubmission) {
        const kasEntry: KasLingkungan = {
          id: `kas-verif-${Date.now()}`,
          tanggal: nowIso.split("T")[0],
          kategori: "Iuran Sampah",
          tipe: "masuk",
          nominal: Number(activeSubmission.total_transfer || 0),
          keterangan: `Penerimaan Iuran Sampah (${activeSubmission.periods.join(", ")}) - KK ${activeSubmission.nomor_kk} (${activeSubmission.nama_kepala_keluarga}) via ${activeSubmission.metode_bayar}`,
          rt: profile?.rt || "006",
          rw: profile?.rw || "003",
          created_at: nowIso,
        };
        setTransactions((prev) => [kasEntry, ...prev]);
      }

      setFeedbackMessage({
        type: "success",
        text: res.message || "Pembayaran berhasil disetujui & otomatis masuk ke kas umum RT.",
      });
      setSelectedSubmissionForLightbox(null);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Gagal memproses persetujuan.";
      setFeedbackMessage({ type: "error", text: msg });
    } finally {
      setIsProcessingVerification(false);
    }
  };

  const handleRejectSubmission = async (iuran_ids: string[], reason: string) => {
    if (isProcessingVerification) return;
    setIsProcessingVerification(true);
    const nowIso = new Date().toISOString();

    try {
      const res = await tolakPembayaranIuranAction({
        iuran_ids,
        catatan_penolakan: reason,
      });
      if (!res.success) {
        setFeedbackMessage({
          type: "error",
          text: res.error || "Gagal menolak pembayaran.",
        });
        return;
      }

      setDuesList((prev) =>
        prev.map((d) =>
          iuran_ids.includes(d.id)
            ? { ...d, status: "ditolak", catatan_penolakan: reason, updated_at: nowIso }
            : d
        )
      );

      setFeedbackMessage({
        type: "success",
        text: res.message || "Bukti transfer berhasil ditolak.",
      });
      setSelectedSubmissionForLightbox(null);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Gagal memproses penolakan.";
      setFeedbackMessage({ type: "error", text: msg });
    } finally {
      setIsProcessingVerification(false);
    }
  };

  // Group pending verification submissions
  const pendingVerifications: VerificationSubmission[] = useMemo(() => {
    const waiting = duesList.filter((d) =>
      ["menunggu_verifikasi", "Menunggu Verifikasi"].includes(d.status)
    );
    const map = new Map<string, VerificationSubmission>();
    for (const item of waiting) {
      const key = `${item.nomor_kk}-${item.bukti_bayar_url || item.id}`;
      if (!map.has(key)) {
        map.set(key, {
          nomor_kk: item.nomor_kk,
          nama_kepala_keluarga: item.nama_kepala_keluarga,
          blok_rumah: item.blok_rumah,
          periods: [item.periode],
          iuran_ids: [item.id],
          total_transfer: Number(item.total_transfer || item.nominal || 0),
          kode_unik: item.kode_unik,
          nama_pengirim: item.nama_pengirim || item.nama_kepala_keluarga,
          metode_bayar: item.metode_bayar || "Transfer Bank",
          bukti_bayar_url: item.bukti_bayar_url || "",
          status: item.status,
          updated_at: item.updated_at,
          catatan_penolakan: item.catatan_penolakan,
        });
      } else {
        const existing = map.get(key)!;
        existing.periods.push(item.periode);
        existing.iuran_ids.push(item.id);
      }
    }
    return Array.from(map.values());
  }, [duesList]);

  // Group history verification submissions (lunas or ditolak that had proof or transfer)
  const historyVerifications: VerificationSubmission[] = useMemo(() => {
    const history = duesList.filter(
      (d) =>
        ["lunas", "Lunas", "ditolak", "Ditolak"].includes(d.status) &&
        (d.bukti_bayar_url || d.total_transfer || d.kode_unik)
    );
    const map = new Map<string, VerificationSubmission>();
    for (const item of history) {
      const key = `${item.nomor_kk}-${item.bukti_bayar_url || item.id}`;
      if (!map.has(key)) {
        map.set(key, {
          nomor_kk: item.nomor_kk,
          nama_kepala_keluarga: item.nama_kepala_keluarga,
          blok_rumah: item.blok_rumah,
          periods: [item.periode],
          iuran_ids: [item.id],
          total_transfer: Number(item.total_transfer || item.nominal || 0),
          kode_unik: item.kode_unik,
          nama_pengirim: item.nama_pengirim || item.nama_kepala_keluarga,
          metode_bayar: item.metode_bayar || "Transfer Bank",
          bukti_bayar_url: item.bukti_bayar_url || "",
          status: item.status,
          updated_at: item.updated_at,
          catatan_penolakan: item.catatan_penolakan,
        });
      } else {
        const existing = map.get(key)!;
        existing.periods.push(item.periode);
        existing.iuran_ids.push(item.id);
      }
    }
    return Array.from(map.values());
  }, [duesList]);

  // Filtered Ledger (Buku Kas Umum)
  const filteredKas = transactions.filter((t) => {
    const matchesSearch =
      t.keterangan.toLowerCase().includes(searchTerm.toLowerCase()) ||
      t.kategori.toLowerCase().includes(searchTerm.toLowerCase());
    if (filterType === "all") return matchesSearch;
    return matchesSearch && t.tipe === filterType;
  });

  // Filtered Iuran Per KK
  const filteredIuran = duesList.filter((d) => {
    const matchesSearch =
      d.nomor_kk.toLowerCase().includes(iuranSearchTerm.toLowerCase()) ||
      d.nama_kepala_keluarga.toLowerCase().includes(iuranSearchTerm.toLowerCase()) ||
      d.blok_rumah.toLowerCase().includes(iuranSearchTerm.toLowerCase());

    const matchesStatus =
      iuranStatusFilter === "all" ? true : d.status === iuranStatusFilter;

    const matchesPeriode =
      iuranPeriodeFilter === "all" ? true : d.periode.trim() === iuranPeriodeFilter.trim();

    return matchesSearch && matchesStatus && matchesPeriode;
  });

  // Settings loaded inside fetchKasData Promise.all to avoid extra waterfall

  // Handler for Exporting Kas Umum to CSV (Item 8)
  const handleExportKasCsv = () => {
    const headers = [
      "ID Transaksi",
      "Tanggal",
      "Kategori",
      "Tipe Mutasi",
      "Nominal (Rp)",
      "Keterangan",
    ];
    const rows = filteredKas.map((tx) => [
      tx.id,
      tx.tanggal,
      tx.kategori,
      tx.tipe === "masuk" ? "Pemasukan" : "Pengeluaran",
      tx.nominal,
      tx.keterangan,
    ]);
    exportToCsv(
      `Laporan_Kas_RT006_RW003_${new Date().toISOString().slice(0, 10)}`,
      headers,
      rows
    );
  };

  // Handler for Exporting Iuran KK to CSV (Item 8)
  const handleExportIuranCsv = () => {
    const headers = [
      "ID Tagihan",
      "Nomor KK",
      "Nama Kepala Keluarga",
      "Blok Rumah",
      "Periode",
      "Nominal Pokok (Rp)",
      "Denda (Rp)",
      "Total Tagihan (Rp)",
      "Status",
      "Metode Bayar",
      "Tanggal Bayar",
    ];
    const rows = filteredIuran.map((bill) => [
      bill.id,
      bill.nomor_kk,
      bill.nama_kepala_keluarga || bill.kepala_keluarga || "-",
      bill.blok_rumah,
      bill.periode,
      bill.nominal_pokok ?? 0,
      bill.denda ?? 0,
      bill.nominal,
      bill.status,
      bill.metode_bayar || "-",
      bill.tanggal_bayar || "-",
    ]);
    exportToCsv(
      `Rekap_Iuran_RT006_RW003_${new Date().toISOString().slice(0, 10)}`,
      headers,
      rows
    );
  };

  // Handler for Saving Environment Settings (Item 7)
  const handleSavePengaturan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pengaturanData) return;
    setIsSavingPengaturan(true);
    setPengaturanFeedback(null);
    try {
      const res = await simpanPengaturanLingkunganAction(pengaturanData);
      if (res.success) {
        setPengaturanFeedback({
          type: "success",
          text: "Pengaturan parameter lingkungan RT 006 / RW 003 berhasil disimpan.",
        });
        setTimeout(() => setPengaturanFeedback(null), 4000);
      } else {
        setPengaturanFeedback({
          type: "error",
          text: res.error || "Gagal menyimpan pengaturan lingkungan.",
        });
      }
    } catch (err: unknown) {
      setPengaturanFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Terjadi kesalahan sistem saat menyimpan.",
      });
    } finally {
      setIsSavingPengaturan(false);
    }
  };

  return (
    <div className="flex flex-col gap-6 lg:gap-8">
      {/* 1. Page Header & Actions */}
      <section
        aria-labelledby="page-heading"
        className="bg-white border border-border-primary border-t-[3px] border-t-logo-sky rounded-xl p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4"
      >
        <div className="flex items-center gap-4">
          <span className="hidden sm:block shrink-0"><SiLiman pose="melayani" width={88} /></span>
          <div className="flex flex-col gap-1 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center px-3 py-1 rounded-badge bg-primary-container text-on-primary-container font-label text-xs font-semibold">
                Transparansi Keuangan Lingkungan
              </span>
              <span className="font-label text-xs font-medium text-on-surface-secondary">
                Akuntabilitas Kas RT {profile?.rt || "006"} / RW {profile?.rw || "003"}
              </span>
            </div>

            <h1
              id="page-heading"
              className="font-headline text-2xl sm:text-headline-lg font-bold text-on-surface"
            >
              Kas & Iuran Lingkungan Transparan
            </h1>
            <p className="font-body text-body-md text-on-surface-secondary">
              Buku kas umum lingkungan terbuka untuk seluruh warga, memantau mutasi iuran bulanan dan pengeluaran fasilitas secara transparan.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2.5 w-full lg:w-auto">
          <div className="flex items-center gap-2.5 w-full sm:w-auto">
            <button
              type="button"
              onClick={fetchKasData}
              title="Muat ulang data"
              className="inline-flex items-center justify-center w-11 h-11 rounded-md bg-white border border-border-primary text-on-surface-secondary hover:text-primary transition-colors shrink-0"
            >
              <ArrowsClockwise size={18} weight="bold" className={isLoading ? "animate-spin" : ""} />
            </button>

            {isBendaharaOrRT && (
              <button
                type="button"
                onClick={() => {
                  setGenerateError(null);
                  setGeneratePeriode(defaultPeriodeName);
                  setIsGenerateModalOpen(true);
                }}
                className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded bg-brand-blue text-white hover:bg-brand-blue font-label text-sm font-semibold transition-colors whitespace-nowrap"
              >
                <CalendarCheck size={18} weight="bold" className="shrink-0" />
                <span>Buat Tagihan Bulanan</span>
              </button>
            )}
          </div>

          {isBendaharaOrRT && (
            <button
              type="button"
              onClick={() => setIsModalOpen(true)}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded bg-primary text-on-primary hover:bg-logo-sky font-label text-sm font-semibold transition-colors whitespace-nowrap"
            >
              <Plus size={18} weight="bold" className="shrink-0" />
              <span>Catat Transaksi Kas</span>
            </button>
          )}
        </div>
      </section>

      {/* Feedback Banner */}
      {feedbackMessage && (
        <div
          className={`p-4 rounded-xl border flex items-center justify-between gap-3 text-xs sm:text-sm transition-all ${
            feedbackMessage.type === "success"
              ? "bg-emerald-50 border-emerald-300 text-emerald-900"
              : "bg-rose-50 border-rose-300 text-rose-900"
          }`}
        >
          <div className="flex items-center gap-2">
            {feedbackMessage.type === "success" ? (
              <CheckCircle size={20} weight="fill" className="text-emerald-600 shrink-0" />
            ) : (
              <WarningCircle size={20} weight="fill" className="text-rose-600 shrink-0" />
            )}
            <span>{feedbackMessage.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackMessage(null)}
            className="text-slate-400 hover:text-slate-700"
          >
            <X size={16} weight="bold" />
          </button>
        </div>
      )}

      {/* Unverified Resident Restricted Banner */}
      {!isVerified && !isPengurus && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-sm">
          <div className="flex items-start gap-3">
            <span className="p-2 rounded-xl bg-amber-200/70 text-amber-900 shrink-0 mt-0.5">
              <ShieldWarning size={22} weight="duotone" className="text-amber-700" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-amber-900">
                Akses Terbatas: Akun Menunggu Verifikasi Pengurus RT
              </h2>
              <p className="text-xs text-amber-800 mt-0.5">
                Rincian buku kas dan arus keuangan lingkungan hanya dapat diakses oleh warga yang data kependudukannya telah diverifikasi oleh Pengurus RT demi privasi dan keamanan bersama.
              </p>
            </div>
          </div>
          <span className="inline-flex items-center px-3 py-1 rounded-badge bg-amber-200/80 text-amber-900 text-xs font-semibold shrink-0">
            Menunggu Verifikasi
          </span>
        </div>
      )}

      {/* 2. Financial KPI Cards */}
      <section aria-labelledby="kpi-heading" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <h2 id="kpi-heading" className="sr-only">
          Ringkasan Finansial Lingkungan
        </h2>

        {/* Total Saldo */}
        <article className="bg-white border border-border-primary rounded-xl p-5 flex flex-col justify-between gap-3">
          <header className="flex items-center justify-between">
            <span className="font-label text-sm font-semibold text-on-surface-secondary">
              Total Saldo Kas Bersih
            </span>
            <span className="inline-flex items-center justify-center bg-page-bg border border-border-primary rounded-xl p-2.5">
              <Wallet size={26} weight="duotone" className="text-brand-blue-press" />
            </span>
          </header>
          <div>
            <p className="font-headline text-xl sm:text-headline-md font-bold text-on-surface tabular-nums">
              {isLoading ? "..." : formatRupiah(saldoTotal)}
            </p>
          </div>
          <div>
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-badge font-label text-xs font-semibold bg-primary-container text-brand-blue-press">
              Saldo Siap Pakai
            </span>
          </div>
        </article>

        {/* Pemasukan */}
        <article className="bg-white border border-border-primary rounded-xl p-5 flex flex-col justify-between gap-3">
          <header className="flex items-center justify-between">
            <span className="font-label text-sm font-semibold text-on-surface-secondary">
              Total Penerimaan
            </span>
            <span className="inline-flex items-center justify-center bg-page-bg border border-border-primary rounded-xl p-2.5">
              <ArrowDownLeft size={26} weight="bold" className="text-brand-green-dark" />
            </span>
          </header>
          <div>
            <p className="font-headline text-xl sm:text-headline-md font-bold text-mint-text tabular-nums">
              {isLoading ? "..." : formatRupiah(totalMasuk)}
            </p>
          </div>
          <div>
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-badge font-label text-xs font-semibold bg-mint-container text-mint-text">
              Iuran & Sumbangan
            </span>
          </div>
        </article>

        {/* Pengeluaran */}
        <article className="bg-white border border-border-primary rounded-xl p-5 flex flex-col justify-between gap-3">
          <header className="flex items-center justify-between">
            <span className="font-label text-sm font-semibold text-on-surface-secondary">
              Total Pengeluaran
            </span>
            <span className="inline-flex items-center justify-center bg-page-bg border border-border-primary rounded-xl p-2.5">
              <ArrowUpRight size={26} weight="bold" className="text-rose-600" />
            </span>
          </header>
          <div>
            <p className="font-headline text-xl sm:text-headline-md font-bold text-expense-text tabular-nums">
              {isLoading ? "..." : formatRupiah(totalKeluar)}
            </p>
          </div>
          <div>
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-badge font-label text-xs font-semibold bg-rose-50 text-expense-text">
              Pemeliharaan & Fasilitas
            </span>
          </div>
        </article>

        {/* Capaian Iuran */}
        <article className="bg-white border border-border-primary rounded-xl p-5 flex flex-col justify-between gap-3">
          <header className="flex items-center justify-between">
            <span className="font-label text-sm font-semibold text-on-surface-secondary">
              Capaian Iuran Warga
            </span>
            <span className="inline-flex items-center justify-center bg-page-bg border border-border-primary rounded-xl p-2.5">
              <CheckCircle size={26} weight="duotone" className="text-brand-amber-dark" />
            </span>
          </header>
          <div>
            <p className="font-headline text-xl sm:text-headline-md font-bold text-on-surface tabular-nums">
              {isLoading ? "..." : `${capaianIuran}%`}
            </p>
          </div>
          <div>
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-badge font-label text-xs font-semibold bg-sunshine-container text-sunshine-text">
              {lunasCount} dari {totalIuranCount || 0} KK Lunas
            </span>
          </div>
        </article>
      </section>

      {/* 3. Dual-Section Workspace Tabs (Visible strictly to Bendahara & Ketua RT) */}
      {isBendaharaOrRT && (
        <div className="flex items-center gap-2 border-b border-border-primary pb-2 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setActiveTab("kas_umum")}
            className={`shrink-0 whitespace-nowrap flex items-center gap-1.5 sm:gap-2 min-h-[44px] sm:min-h-[44px] px-3 sm:px-4 py-2 rounded-lg font-label text-xs sm:text-sm font-semibold transition-all ${
              activeTab === "kas_umum"
                ? "bg-brand-blue-tint text-brand-blue-press border border-sky-300 shadow-sm"
                : "text-slate-600 hover:text-slate-900 hover:bg-slate-50"
            }`}
          >
            <Wallet className="w-4 h-4 shrink-0" weight={activeTab === "kas_umum" ? "duotone" : "regular"} />
            <span className="sm:hidden">Kas Umum</span>
            <span className="hidden sm:inline">Buku Kas Umum</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("verifikasi_iuran")}
            className={`shrink-0 whitespace-nowrap flex items-center gap-1.5 sm:gap-2 min-h-[44px] sm:min-h-[44px] px-3 sm:px-4 py-2 rounded-lg font-label text-xs sm:text-sm font-semibold transition-all relative ${
              activeTab === "verifikasi_iuran"
                ? "bg-amber-50 text-amber-900 border border-amber-300 shadow-sm"
                : "text-slate-600 hover:text-slate-900 hover:bg-slate-50"
            }`}
          >
            <ShieldCheck className="w-4 h-4 shrink-0" weight={activeTab === "verifikasi_iuran" ? "duotone" : "regular"} />
            <span className="sm:hidden">Verifikasi</span>
            <span className="hidden sm:inline">Verifikasi Pembayaran Iuran Sampah</span>
            {pendingVerifications.length > 0 && (
              <span className="ml-0.5 px-1.5 sm:px-2 py-0.5 rounded-badge bg-brand-amber text-ink text-xs sm:text-xs font-bold">
                {pendingVerifications.length}
                <span className="hidden sm:inline"> Menunggu</span>
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("iuran_kk")}
            className={`shrink-0 whitespace-nowrap flex items-center gap-1.5 sm:gap-2 min-h-[44px] sm:min-h-[44px] px-3 sm:px-4 py-2 rounded-lg font-label text-xs sm:text-sm font-semibold transition-all relative ${
              activeTab === "iuran_kk"
                ? "bg-brand-green-tint text-brand-green-dark border border-emerald-300 shadow-sm"
                : "text-slate-600 hover:text-slate-900 hover:bg-slate-50"
            }`}
          >
            <Receipt className="w-4 h-4 shrink-0" weight={activeTab === "iuran_kk" ? "duotone" : "regular"} />
            <span className="sm:hidden">Tagihan KK</span>
            <span className="hidden sm:inline">Tagihan Iuran Warga (Per KK)</span>
            {unpaidCount > 0 && (
              <span className="ml-0.5 px-1.5 sm:px-2 py-0.5 rounded-badge bg-amber-100 text-amber-800 text-xs sm:text-xs font-bold border border-amber-300">
                {unpaidCount}
                <span className="hidden sm:inline"> Belum Lunas</span>
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("pengaturan")}
            className={`shrink-0 whitespace-nowrap flex items-center gap-1.5 sm:gap-2 min-h-[44px] sm:min-h-[44px] px-3 sm:px-4 py-2 rounded-lg font-label text-xs sm:text-sm font-semibold transition-all ${
              activeTab === "pengaturan"
                ? "bg-slate-100 text-slate-900 border border-slate-400 shadow-sm"
                : "text-slate-600 hover:text-slate-900 hover:bg-slate-50"
            }`}
          >
            <Gear className="w-4 h-4 shrink-0" weight={activeTab === "pengaturan" ? "duotone" : "regular"} />
            <span className="sm:hidden">Pengaturan</span>
            <span className="hidden sm:inline">Pengaturan Lingkungan</span>
          </button>
        </div>
      )}

      {/* ========================================================= */}
      {/* PANEL 1: BUKU KAS UMUM                                    */}
      {/* ========================================================= */}
      {(!isBendaharaOrRT || activeTab === "kas_umum") && (
        <div className="flex flex-col gap-4">
          {/* Search & Filter Bar */}
          <div className="bg-white border border-border-primary rounded-xl p-4 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div className="relative flex-1 lg:max-w-md w-full">
              <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-on-surface-secondary">
                <MagnifyingGlass size={16} weight="bold" />
              </span>
              <input
                type="search"
                placeholder="Cari transaksi kas..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full min-h-[52px] pl-10 pr-4 rounded-md bg-white border border-border-input font-body text-base text-on-surface placeholder:text-on-surface-secondary focus:border-brand-amber focus:outline-none focus:ring-[3px] focus:ring-brand-amber"
              />
            </div>

            <div className="flex flex-col sm:flex-row sm:items-end gap-3 w-full lg:w-auto min-w-0">
              <div className="w-full sm:w-auto min-w-0">
                <span className="block text-xs font-medium text-slate-500 mb-2 flex items-center gap-1.5">
                  <Funnel size={14} weight="bold" />
                  Tipe Mutasi:
                </span>
                <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
                  {[
                    { id: "all", label: "Semua" },
                    { id: "masuk", label: "Pemasukan (+)" },
                    { id: "keluar", label: "Pengeluaran (-)" },
                  ].map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setFilterType(t.id as any)}
                      className={`shrink-0 min-h-[44px] px-3.5 py-1.5 rounded-badge font-label text-xs font-semibold transition-all whitespace-nowrap ${
                        filterType === t.id
                          ? "bg-primary text-on-primary"
                          : "bg-surface-snow text-on-surface-secondary hover:text-on-surface border border-border-hairline"
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={handleExportKasCsv}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 py-1.5 rounded-lg bg-white border border-border-primary text-slate-700 hover:bg-slate-50 text-xs font-semibold shadow-sm transition-colors shrink-0"
                title="Unduh seluruh data buku kas umum ke file spreadsheet CSV"
              >
                <DownloadSimple size={15} weight="bold" />
                <span>Unduh Laporan Kas (.CSV)</span>
              </button>
            </div>
          </div>

          {/* Ledger Table & Mobile Card List */}
          <section aria-labelledby="ledger-heading" className="flex flex-col gap-4">
            <h2 id="ledger-heading" className="sr-only">
              Buku Kas Umum Lingkungan
            </h2>

            {isLoading ? (
              <div className="bg-white border border-border-primary rounded-xl p-10 text-center text-on-surface-secondary text-sm shadow-sm">
                Memuat buku kas umum...
              </div>
            ) : filteredKas.length === 0 ? (
              <div className="bg-white border border-border-primary rounded-xl p-10 sm:p-12 text-center flex flex-col items-center justify-center gap-2 text-on-surface-secondary shadow-sm">
                <Wallet size={40} weight="duotone" className="text-on-surface-secondary/40" />
                <p className="font-semibold text-base text-on-surface">
                  Belum Ada Transaksi Kas
                </p>
                <p className="text-xs max-w-sm">
                  Belum ada catatan mutasi kas lingkungan untuk pencarian ini.
                </p>
              </div>
            ) : (
              <>
                {/* Mobile Card List */}
                <div className="block md:hidden space-y-3">
                  {filteredKas.map((tx) => (
                    <article
                      key={tx.id}
                      className="bg-white border border-border-primary rounded-xl p-4 flex flex-col gap-2.5 shadow-sm"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="inline-flex px-2 py-0.5 rounded text-xs font-semibold bg-surface-snow border border-border-hairline text-on-surface">
                            {tx.kategori}
                          </span>
                          <span
                            className={`inline-flex px-2 py-0.5 rounded-badge text-xs font-semibold capitalize ${
                              tx.tipe === "masuk"
                                ? "bg-mint-container text-mint-text border border-logo-mint/20"
                                : "bg-rose-50 text-expense-text border border-rose-200"
                            }`}
                          >
                            {tx.tipe === "masuk" ? "Pemasukan" : "Pengeluaran"}
                          </span>
                        </div>
                        <span className="text-xs text-on-surface-secondary whitespace-nowrap">
                          {new Date(tx.tanggal).toLocaleDateString("id-ID", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })}
                        </span>
                      </div>

                      <p className="font-medium text-sm text-on-surface break-words">
                        {tx.keterangan}
                      </p>

                      <div className="pt-2 border-t border-border-hairline flex items-center justify-between">
                        <span className="text-xs text-on-surface-secondary">Nominal Transaksi</span>
                        <span
                          className={`font-headline font-bold tabular-nums text-sm ${
                            tx.tipe === "masuk" ? "text-mint-text" : "text-expense-text"
                          }`}
                        >
                          {tx.tipe === "masuk" ? "+" : "-"}
                          {formatRupiah(tx.nominal)}
                        </span>
                      </div>
                    </article>
                  ))}
                </div>

                {/* Desktop Table */}
                <div className="hidden md:block bg-white border border-border-primary rounded-xl overflow-hidden shadow-sm">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="bg-surface-snow border-b border-border-hairline font-label text-on-surface-secondary font-semibold">
                          <th scope="col" className="py-3.5 px-4 whitespace-nowrap">Tanggal</th>
                          <th scope="col" className="py-3.5 px-4 whitespace-nowrap">Kategori</th>
                          <th scope="col" className="py-3.5 px-4">Uraian / Keterangan</th>
                          <th scope="col" className="py-3.5 px-4 whitespace-nowrap">Tipe</th>
                          <th scope="col" className="py-3.5 px-4 text-right whitespace-nowrap">Nominal</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border-hairline">
                        {filteredKas.map((tx) => (
                          <tr key={tx.id} className="hover:bg-surface-snow/60 transition-colors">
                            <td className="py-3.5 px-4 text-on-surface-secondary whitespace-nowrap">
                              {new Date(tx.tanggal).toLocaleDateString("id-ID", {
                                day: "numeric",
                                month: "short",
                                year: "numeric",
                              })}
                            </td>
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <span className="inline-flex px-2 py-0.5 rounded text-xs font-semibold bg-surface-snow border border-border-hairline text-on-surface">
                                {tx.kategori}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 font-medium text-on-surface">
                              {tx.keterangan}
                            </td>
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <span
                                className={`inline-flex px-2 py-0.5 rounded-badge text-xs font-semibold capitalize ${
                                  tx.tipe === "masuk"
                                    ? "bg-mint-container text-mint-text border border-logo-mint/20"
                                    : "bg-rose-50 text-expense-text border border-rose-200"
                                }`}
                              >
                                {tx.tipe}
                              </span>
                            </td>
                            <td
                              className={`py-3.5 px-4 text-right font-semibold tabular-nums text-sm whitespace-nowrap ${
                                tx.tipe === "masuk" ? "text-mint-text" : "text-expense-text"
                              }`}
                            >
                              {tx.tipe === "masuk" ? "+" : "-"}
                              {formatRupiah(tx.nominal)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}
          </section>
        </div>
      )}

      {/* ========================================================= */}
      {/* PANEL: VERIFIKASI PEMBAYARAN IURAN SAMPAH                 */}
      {/* ========================================================= */}
      {isBendaharaOrRT && activeTab === "verifikasi_iuran" && (
        <div className="flex flex-col gap-4">
          {/* Sub-Tabs & Search Filter Bar */}
          <div className="bg-white border border-border-primary rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
            <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0 no-scrollbar">
              <button
                type="button"
                onClick={() => setVerificationSubTab("pending")}
                className={`shrink-0 whitespace-nowrap min-h-[44px] px-3.5 py-1.5 rounded-lg font-label text-xs sm:text-sm font-semibold flex items-center gap-2 transition-all ${
                  verificationSubTab === "pending"
                    ? "bg-brand-blue text-white shadow-sm"
                    : "bg-page-bg text-slate-600 hover:text-slate-900 border border-border-primary"
                }`}
              >
                <span>Menunggu Verifikasi</span>
                {pendingVerifications.length > 0 && (
                  <span
                    className={`px-2 py-0.5 rounded-badge text-xs font-bold ${
                      verificationSubTab === "pending"
                        ? "bg-white text-sky-800"
                        : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {pendingVerifications.length}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setVerificationSubTab("history")}
                className={`shrink-0 whitespace-nowrap min-h-[44px] px-3.5 py-1.5 rounded-lg font-label text-xs sm:text-sm font-semibold flex items-center gap-2 transition-all ${
                  verificationSubTab === "history"
                    ? "bg-brand-blue text-white shadow-sm"
                    : "bg-page-bg text-slate-600 hover:text-slate-900 border border-border-primary"
                }`}
              >
                <span>Riwayat ({historyVerifications.length})</span>
              </button>
            </div>

            <div className="relative flex-1 sm:max-w-sm w-full">
              <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-slate-400">
                <MagnifyingGlass size={16} weight="bold" />
              </span>
              <input
                type="search"
                placeholder="Cari KK, pengirim, kode..."
                value={verificationSearchTerm}
                onChange={(e) => setVerificationSearchTerm(e.target.value)}
                className="w-full min-h-[52px] pl-10 pr-4 rounded-md bg-white border border-border-interactive font-body text-base text-slate-800 placeholder:text-slate-400 focus:border-brand-amber focus:outline-none"
              />
            </div>
          </div>

          {/* Submissions List */}
          {verificationSubTab === "pending" ? (
            (() => {
              const filteredPending = pendingVerifications.filter((sub) => {
                const q = verificationSearchTerm.toLowerCase();
                return (
                  sub.nomor_kk.toLowerCase().includes(q) ||
                  sub.nama_kepala_keluarga.toLowerCase().includes(q) ||
                  sub.nama_pengirim.toLowerCase().includes(q) ||
                  (sub.kode_unik && sub.kode_unik.toString().includes(q))
                );
              });

              if (filteredPending.length === 0) {
                return (
                  <div className="bg-white border border-border-primary rounded-xl p-10 text-center flex flex-col items-center justify-center gap-3 text-slate-500 shadow-sm">
                    <div className="w-14 h-14 rounded-control bg-emerald-50 text-emerald-600 flex items-center justify-center">
                      <CheckCircle size={32} weight="duotone" />
                    </div>
                    <h3 className="font-headline text-base font-bold text-slate-800">
                      Tidak Ada Pembayaran Menunggu Verifikasi
                    </h3>
                    <p className="text-xs text-slate-500 max-w-md">
                      {verificationSearchTerm
                        ? "Tidak ditemukan data pembayaran menunggu verifikasi untuk kata kunci tersebut."
                        : "Semua bukti transfer iuran sampah yang diajukan oleh warga telah diverifikasi."}
                    </p>
                  </div>
                );
              }

              return (
                <>
                  {/* Mobile Card List */}
                  <div className="block md:hidden space-y-3">
                    {filteredPending.map((sub, idx) => (
                      <article
                        key={idx}
                        className="bg-white border border-border-primary rounded-xl p-4 flex flex-col gap-3 shadow-sm"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h3 className="font-headline font-bold text-sm text-slate-900 break-words">
                              {sub.nama_kepala_keluarga}
                            </h3>
                            <span className="font-mono text-xs text-slate-500 block">
                              KK: {sub.nomor_kk}
                            </span>
                            <span className="text-xs text-slate-400 block">
                              {sub.blok_rumah}
                            </span>
                          </div>
                          <span className="inline-flex items-center px-2 py-0.5 rounded bg-sky-100 text-sky-900 font-mono text-xs font-bold shrink-0">
                            Kode: {sub.kode_unik || "—"}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-2 p-2.5 rounded-lg bg-page-bg border border-border-primary text-xs">
                          <div>
                            <span className="text-xs text-slate-500 block">Periode Dibayar</span>
                            <strong className="font-semibold text-sky-800 break-words">
                              {sub.periods.join(", ")} ({sub.periods.length} Bln)
                            </strong>
                          </div>
                          <div className="text-right">
                            <span className="text-xs text-slate-500 block">Total Ditransfer</span>
                            <strong className="font-extrabold text-brand-blue-press font-headline text-sm tabular-nums">
                              {formatRupiah(sub.total_transfer)}
                            </strong>
                          </div>
                          <div>
                            <span className="text-xs text-slate-500 block">Pengirim ({sub.metode_bayar})</span>
                            <span className="font-medium text-slate-800">{sub.nama_pengirim}</span>
                          </div>
                          <div className="text-right">
                            <span className="text-xs text-slate-500 block">Waktu Ajuan</span>
                            <span className="text-slate-600">
                              {sub.updated_at
                                ? new Date(sub.updated_at).toLocaleDateString("id-ID", {
                                    day: "numeric",
                                    month: "short",
                                  })
                                : "—"}
                            </span>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <a
                            href={formatWhatsAppUrl(
                              "", // pilih kontak warga di WhatsApp; jangan kirim ke nomor bendahara/contoh
                              `Halo Bapak/Ibu ${sub.nama_kepala_keluarga}, kami dari Pengurus RT 006 / RW 003 Desa Munjul mengonfirmasi bukti pembayaran iuran KK ${sub.nomor_kk} periode ${sub.periods.join(', ')} sebesar ${formatRupiah(sub.total_transfer)}. Terima kasih.`
                            )}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="w-full inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 py-2 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-semibold transition-colors"
                          >
                            <WhatsappLogo size={16} weight="fill" />
                            <span>Hubungi WA</span>
                          </a>

                          <button
                            type="button"
                            onClick={() => setSelectedSubmissionForLightbox(sub)}
                            className="w-full inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-lg bg-brand-blue hover:bg-brand-blue text-white text-xs font-bold shadow-sm transition-all active:scale-[0.98]"
                          >
                            <Eye size={16} weight="bold" />
                            <span>Lihat Bukti Transfer</span>
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>

                  {/* Desktop Table */}
                  <div className="hidden md:block bg-white border border-border-primary rounded-xl overflow-hidden shadow-sm">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs sm:text-sm">
                        <thead>
                          <tr className="border-b border-border-primary bg-page-bg text-slate-600 font-label text-xs">
                            <th scope="col" className="py-3 px-4 font-semibold">Kepala Keluarga / KK</th>
                            <th scope="col" className="py-3 px-4 font-semibold">Periode Dibayar</th>
                            <th scope="col" className="py-3 px-4 font-semibold">Total Ditransfer & Kode</th>
                            <th scope="col" className="py-3 px-4 font-semibold">Nama Pengirim & Metode</th>
                            <th scope="col" className="py-3 px-4 font-semibold">Waktu Pengajuan</th>
                            <th scope="col" className="py-3 px-4 font-semibold text-right">Aksi</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border-primary font-body">
                          {filteredPending.map((sub, idx) => (
                            <tr key={idx} className="hover:bg-slate-50/80 transition-colors">
                              <td className="py-3 px-4">
                                <span className="font-bold text-slate-900 block">
                                  {sub.nama_kepala_keluarga}
                                </span>
                                <span className="font-mono text-xs text-slate-500 block">
                                  KK: {sub.nomor_kk}
                                </span>
                                <span className="text-xs text-slate-400 block">
                                  {sub.blok_rumah}
                                </span>
                              </td>

                              <td className="py-3 px-4">
                                <span className="font-semibold text-sky-800 block">
                                  {sub.periods.join(", ")}
                                </span>
                                <span className="text-xs text-slate-500">
                                  {sub.periods.length} Bulan
                                </span>
                              </td>

                              <td className="py-3 px-4">
                                <span className="font-extrabold text-brand-blue-press font-headline text-sm block tabular-nums">
                                  {formatRupiah(sub.total_transfer)}
                                </span>
                                <span className="inline-flex items-center px-2 py-0.5 rounded bg-sky-100 text-sky-900 font-mono text-xs font-bold">
                                  Kode: {sub.kode_unik || "—"}
                                </span>
                              </td>

                              <td className="py-3 px-4">
                                <span className="font-medium text-slate-800 block">
                                  {sub.nama_pengirim}
                                </span>
                                <span className="text-xs text-slate-500">
                                  {sub.metode_bayar}
                                </span>
                              </td>

                              <td className="py-3 px-4 text-xs text-slate-500 whitespace-nowrap">
                                {sub.updated_at
                                  ? new Date(sub.updated_at).toLocaleString("id-ID", {
                                      day: "numeric",
                                      month: "short",
                                      year: "numeric",
                                      hour: "2-digit",
                                      minute: "2-digit",
                                    })
                                  : "—"}
                              </td>

                              <td className="py-3 px-4 text-right">
                                <div className="inline-flex items-center gap-1.5 justify-end">
                                  <a
                                    href={formatWhatsAppUrl(
                                      "", // pilih kontak warga di WhatsApp; jangan kirim ke nomor bendahara/contoh
                                      `Halo Bapak/Ibu ${sub.nama_kepala_keluarga}, kami dari Pengurus RT 006 / RW 003 Desa Munjul mengonfirmasi bukti pembayaran iuran KK ${sub.nomor_kk} periode ${sub.periods.join(', ')} sebesar ${formatRupiah(sub.total_transfer)}. Terima kasih.`
                                    )}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 min-h-[44px] px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-semibold transition-colors"
                                    title="Hubungi Warga via WhatsApp"
                                  >
                                    <WhatsappLogo size={16} weight="fill" />
                                    <span className="hidden sm:inline">Hubungi WA</span>
                                  </a>

                                  <button
                                    type="button"
                                    onClick={() => setSelectedSubmissionForLightbox(sub)}
                                    className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-1.5 rounded-lg bg-brand-blue hover:bg-brand-blue text-white text-xs font-bold shadow-sm transition-all active:scale-[0.98]"
                                  >
                                    <Eye size={16} weight="bold" />
                                    <span>Lihat Bukti Transfer</span>
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </>
              );
            })()
          ) : (
            /* History Sub-tab */
            (() => {
              const filteredHistory = historyVerifications.filter((sub) => {
                const q = verificationSearchTerm.toLowerCase();
                return (
                  sub.nomor_kk.toLowerCase().includes(q) ||
                  sub.nama_kepala_keluarga.toLowerCase().includes(q) ||
                  sub.nama_pengirim.toLowerCase().includes(q)
                );
              });

              if (filteredHistory.length === 0) {
                return (
                  <div className="bg-white border border-border-primary rounded-xl p-10 text-center flex flex-col items-center justify-center gap-2 text-slate-500 shadow-sm">
                    <Receipt size={36} weight="duotone" className="text-slate-300" />
                    <p className="font-semibold text-sm text-slate-700">
                      Belum Ada Riwayat Verifikasi
                    </p>
                    <p className="text-xs text-slate-400">
                      {verificationSearchTerm
                        ? "Tidak ditemukan riwayat verifikasi untuk pencarian tersebut."
                        : "Belum ada riwayat verifikasi iuran sampah."}
                    </p>
                  </div>
                );
              }

              return (
                <>
                  {/* Mobile Card List */}
                  <div className="block md:hidden space-y-3">
                    {filteredHistory.map((sub, idx) => {
                      const isLunas = ["lunas", "Lunas"].includes(sub.status);
                      return (
                        <article
                          key={idx}
                          className="bg-white border border-border-primary rounded-xl p-4 flex flex-col gap-2.5 shadow-sm"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <h3 className="font-headline font-bold text-sm text-slate-900 break-words">
                                {sub.nama_kepala_keluarga}
                              </h3>
                              <span className="font-mono text-xs text-slate-500 block">
                                KK: {sub.nomor_kk}
                              </span>
                            </div>
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-badge text-xs font-bold capitalize shrink-0 ${
                                isLunas
                                  ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                                  : "bg-rose-100 text-rose-800 border border-rose-300"
                              }`}
                            >
                              {isLunas ? "Lunas Disetujui" : "Ditolak"}
                            </span>
                          </div>

                          <div className="grid grid-cols-2 gap-2 text-xs bg-page-bg p-2.5 rounded-lg border border-border-primary">
                            <div>
                              <span className="text-xs text-slate-500 block">Periode</span>
                              <span className="font-medium text-slate-800">{sub.periods.join(", ")}</span>
                            </div>
                            <div className="text-right">
                              <span className="text-xs text-slate-500 block">Nominal</span>
                              <strong className="font-bold text-slate-900 tabular-nums">
                                {formatRupiah(sub.total_transfer)}
                              </strong>
                            </div>
                          </div>

                          <p className="text-xs text-slate-600">
                            {sub.catatan_penolakan ? (
                              <span className="text-rose-700 italic">&quot;{sub.catatan_penolakan}&quot;</span>
                            ) : (
                              <span className="text-slate-500">
                                Pengirim: {sub.nama_pengirim} ({sub.metode_bayar})
                              </span>
                            )}
                          </p>

                          {sub.bukti_bayar_url && (
                            <button
                              type="button"
                              onClick={() => setSelectedSubmissionForLightbox(sub)}
                              className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold"
                            >
                              <Eye size={14} weight="bold" />
                              <span>Lihat Bukti Transfer</span>
                            </button>
                          )}
                        </article>
                      );
                    })}
                  </div>

                  {/* Desktop Table */}
                  <div className="hidden md:block bg-white border border-border-primary rounded-xl overflow-hidden shadow-sm">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs sm:text-sm">
                        <thead>
                          <tr className="border-b border-border-primary bg-page-bg text-slate-600 font-label text-xs">
                            <th scope="col" className="py-3 px-4 font-semibold">Kepala Keluarga / KK</th>
                            <th scope="col" className="py-3 px-4 font-semibold">Periode</th>
                            <th scope="col" className="py-3 px-4 font-semibold">Nominal & Kode</th>
                            <th scope="col" className="py-3 px-4 font-semibold">Status</th>
                            <th scope="col" className="py-3 px-4 font-semibold">Catatan / Detail</th>
                            <th scope="col" className="py-3 px-4 font-semibold text-right">Bukti</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border-primary font-body">
                          {filteredHistory.map((sub, idx) => {
                            const isLunas = ["lunas", "Lunas"].includes(sub.status);
                            return (
                              <tr key={idx} className="hover:bg-slate-50/80 transition-colors">
                                <td className="py-3 px-4">
                                  <span className="font-bold text-slate-900 block">
                                    {sub.nama_kepala_keluarga}
                                  </span>
                                  <span className="font-mono text-xs text-slate-500">
                                    KK: {sub.nomor_kk}
                                  </span>
                                </td>
                                <td className="py-3 px-4 font-medium text-slate-800">
                                  {sub.periods.join(", ")}
                                </td>
                                <td className="py-3 px-4 font-bold tabular-nums">
                                  {formatRupiah(sub.total_transfer)}
                                  {sub.kode_unik && (
                                    <span className="block text-xs font-mono text-slate-400">
                                      Kode: {sub.kode_unik}
                                    </span>
                                  )}
                                </td>
                                <td className="py-3 px-4">
                                  <span
                                    className={`inline-flex items-center px-2.5 py-0.5 rounded-badge text-xs font-bold capitalize ${
                                      isLunas
                                        ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                                        : "bg-rose-100 text-rose-800 border border-rose-300"
                                    }`}
                                  >
                                    {isLunas ? "Lunas Disetujui" : "Ditolak"}
                                  </span>
                                </td>
                                <td className="py-3 px-4 text-xs text-slate-600 max-w-xs">
                                  {sub.catatan_penolakan ? (
                                    <span className="text-rose-700 italic">
                                      &quot;{sub.catatan_penolakan}&quot;
                                    </span>
                                  ) : (
                                    <span className="text-slate-500">
                                      Pengirim: {sub.nama_pengirim} ({sub.metode_bayar})
                                    </span>
                                  )}
                                </td>
                                <td className="py-3 px-4 text-right">
                                  {sub.bukti_bayar_url ? (
                                    <button
                                      type="button"
                                      onClick={() => setSelectedSubmissionForLightbox(sub)}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold"
                                    >
                                      <Eye size={14} weight="bold" />
                                      <span>Bukti</span>
                                    </button>
                                  ) : (
                                    <span className="text-slate-400 text-xs">—</span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </>
              );
            })()
          )}
        </div>
      )}

      {/* ========================================================= */}
      {/* PANEL 2: TAGIHAN IURAN WARGA (PER KK) - BENDAHARA & KETUA RT*/}
      {/* ========================================================= */}
      {isBendaharaOrRT && activeTab === "iuran_kk" && (
        <div className="flex flex-col gap-4">
          {/* Action & Filter Bar */}
          <div className="bg-white border border-border-primary rounded-xl p-4 flex flex-col gap-4 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center gap-3 w-full">
              <div className="relative flex-1 sm:max-w-sm">
                <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-slate-400">
                  <MagnifyingGlass size={16} weight="bold" />
                </span>
                <input
                  type="search"
                  placeholder="Cari KK, nama, atau blok..."
                  value={iuranSearchTerm}
                  onChange={(e) => setIuranSearchTerm(e.target.value)}
                  className="w-full min-h-[52px] pl-10 pr-4 rounded-md bg-white border border-border-interactive font-body text-base sm:text-base text-slate-800 placeholder:text-slate-400 focus:border-brand-amber focus:outline-none focus:ring-[3px] focus:ring-brand-amber"
                />
              </div>

              {/* Periode Dropdown */}
              <div className="flex items-center gap-2 w-full sm:w-auto">
                <span className="text-xs text-slate-500 font-semibold whitespace-nowrap">
                  Periode:
                </span>
                <select
                  value={iuranPeriodeFilter}
                  onChange={(e) => setIuranPeriodeFilter(e.target.value)}
                  className="flex-1 sm:flex-initial min-h-[52px] px-3 rounded-md bg-white border border-border-interactive font-body text-base text-slate-800 font-medium focus:border-brand-amber focus:outline-none"
                >
                  <option value="all">Semua Periode</option>
                  {uniquePeriods.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Status Filter Pills & Action Toolbar */}
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pt-2 border-t border-slate-100">
              <div className="w-full lg:w-auto min-w-0">
                <span className="block text-xs font-medium text-slate-500 mb-2">
                  Status:
                </span>
                <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
                  {[
                    { id: "all", label: "Semua" },
                    { id: "belum_lunas", label: "Belum Lunas" },
                    { id: "lunas", label: "Lunas" },
                  ].map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setIuranStatusFilter(s.id as any)}
                      className={`shrink-0 min-h-[44px] px-3.5 py-1.5 rounded-badge font-label text-xs font-semibold transition-all whitespace-nowrap ${
                        iuranStatusFilter === s.id
                          ? "bg-brand-blue text-white shadow-sm"
                          : "bg-page-bg text-slate-600 hover:text-slate-900 border border-border-primary"
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2.5 w-full lg:w-auto">
                <button
                  type="button"
                  onClick={handleExportIuranCsv}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 py-1.5 rounded-md bg-white border border-border-interactive text-slate-700 hover:bg-slate-50 font-label text-xs font-semibold shadow-sm transition-colors shrink-0"
                  title="Unduh seluruh daftar tagihan iuran ke format CSV"
                >
                  <DownloadSimple size={16} weight="bold" />
                  <span>Unduh Rekap (.CSV)</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setGenerateError(null);
                    setGeneratePeriode(defaultPeriodeName);
                    setIsGenerateModalOpen(true);
                  }}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 py-1.5 rounded-md bg-brand-green-dark text-white hover:bg-brand-green-dark font-label text-xs font-semibold shadow-sm transition-colors shrink-0"
                >
                  <PlusCircle size={16} weight="bold" />
                  <span>Buat Tagihan Bulanan</span>
                </button>
              </div>
            </div>
          </div>

          {/* Iuran Warga List & Table */}
          {isLoading ? (
            <div className="bg-white border border-border-primary rounded-xl p-10 text-center text-slate-500 text-sm shadow-sm">
              Memuat data tagihan iuran warga...
            </div>
          ) : filteredIuran.length === 0 ? (
            <div className="bg-white border border-border-primary rounded-xl p-10 sm:p-12 text-center flex flex-col items-center justify-center gap-2 text-slate-500 shadow-sm">
              <UsersThree size={40} weight="duotone" className="text-slate-300" />
              <p className="font-semibold text-base text-slate-800">
                Belum Ada Data Tagihan Iuran
              </p>
              <p className="text-xs max-w-sm text-slate-500">
                Klik tombol &quot;Buat Tagihan Bulanan&quot; untuk menerbitkan tagihan iuran baru bagi seluruh Kartu Keluarga terdaftar.
              </p>
              <button
                type="button"
                onClick={() => {
                  setGenerateError(null);
                  setIsGenerateModalOpen(true);
                }}
                className="mt-2 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-md bg-brand-blue text-white text-xs font-semibold hover:bg-brand-blue transition-colors"
              >
                <CalendarCheck size={16} weight="bold" />
                <span>Terbitkan Tagihan Iuran Sekarang</span>
              </button>
            </div>
          ) : (
            <>
              {/* Mobile Card List */}
              <div className="block md:hidden space-y-3">
                {filteredIuran.map((item) => (
                  <article
                    key={item.id}
                    className="bg-white border border-border-primary rounded-xl p-4 flex flex-col gap-3 shadow-sm"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="text-xs font-bold text-brand-blue-press block">
                          {item.periode}
                        </span>
                        <h3 className="font-headline font-bold text-sm text-slate-900 break-words">
                          {item.nama_kepala_keluarga}
                        </h3>
                        <span className="font-mono text-xs text-slate-500 block">
                          KK: {item.nomor_kk}
                        </span>
                        <span className="text-xs text-slate-400 block">
                          {item.blok_rumah}
                        </span>
                      </div>

                      {item.status === "lunas" ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-badge text-xs font-bold bg-brand-green-tint text-brand-green-dark border border-emerald-200 shrink-0">
                          <CheckCircle size={14} weight="fill" />
                          <span>Lunas</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-badge text-xs font-bold bg-amber-100 text-amber-800 border border-amber-300 shrink-0">
                          <Clock size={14} weight="bold" />
                          <span>Belum Lunas</span>
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2 p-2.5 rounded-lg bg-page-bg border border-border-primary text-xs">
                      <div>
                        <span className="text-xs text-slate-500 block">Metode Bayar</span>
                        <span className="font-medium text-slate-700">{item.metode_bayar || "—"}</span>
                      </div>
                      <div className="text-right">
                        <span className="text-xs text-slate-500 block">Nominal Tagihan</span>
                        <strong className="font-bold text-slate-900 tabular-nums text-sm">
                          {formatRupiah(item.nominal)}
                        </strong>
                      </div>
                    </div>

                    {item.status === "belum_lunas" ? (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openConfirmPaymentModal(item)}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 py-2 rounded-lg bg-brand-green-dark text-white hover:bg-brand-green-dark font-label text-xs font-semibold shadow-sm transition-colors"
                        >
                          <Check size={14} weight="bold" />
                          <span>Tandai Lunas</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteUnpaidIuran(item.id, item.nomor_kk)}
                          title="Hapus tagihan yang salah"
                          className="w-10 h-10 rounded-lg border border-slate-200 flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors shrink-0"
                        >
                          <Trash size={16} weight="bold" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedIuranForReceipt(item);
                          setIsReceiptModalOpen(true);
                        }}
                        className="w-full inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 py-2 rounded-lg bg-white border border-border-interactive text-brand-blue-press hover:border-brand-blue hover:bg-brand-blue-tint font-label text-xs font-semibold transition-colors"
                      >
                        <Receipt size={15} weight="duotone" />
                        <span>Lihat Kuitansi</span>
                      </button>
                    )}
                  </article>
                ))}
              </div>

              {/* Desktop Table */}
              <div className="hidden md:block bg-white border border-border-primary rounded-xl overflow-hidden shadow-sm">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-page-bg border-b border-border-primary font-label text-slate-600 font-semibold">
                        <th scope="col" className="py-3.5 px-4 whitespace-nowrap">Periode</th>
                        <th scope="col" className="py-3.5 px-4 whitespace-nowrap">Nomor KK</th>
                        <th scope="col" className="py-3.5 px-4">Kepala Keluarga & Alamat</th>
                        <th scope="col" className="py-3.5 px-4 text-right whitespace-nowrap">Nominal</th>
                        <th scope="col" className="py-3.5 px-4 whitespace-nowrap">Metode Bayar</th>
                        <th scope="col" className="py-3.5 px-4 whitespace-nowrap">Status Tagihan</th>
                        <th scope="col" className="py-3.5 px-4 text-center whitespace-nowrap">Aksi Bendahara</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-primary">
                      {filteredIuran.map((item) => (
                        <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-3.5 px-4 whitespace-nowrap font-semibold text-slate-900">
                            {item.periode}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap font-mono text-slate-700">
                            {item.nomor_kk}
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="flex flex-col">
                              <span className="font-semibold text-slate-900">
                                {item.nama_kepala_keluarga}
                              </span>
                              <span className="text-xs text-slate-500">
                                {item.blok_rumah}
                              </span>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-right font-bold text-slate-900 tabular-nums whitespace-nowrap">
                            {formatRupiah(item.nominal)}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap text-slate-600">
                            {item.metode_bayar || "—"}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            {item.status === "lunas" ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-badge text-xs font-bold bg-brand-green-tint text-brand-green-dark border border-emerald-200">
                                <CheckCircle size={14} weight="fill" />
                                <span>Lunas</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-badge text-xs font-bold bg-amber-100 text-amber-800 border border-amber-300">
                                <Clock size={14} weight="bold" />
                                <span>Belum Lunas</span>
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-center whitespace-nowrap">
                            {item.status === "belum_lunas" ? (
                              <div className="flex items-center justify-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openConfirmPaymentModal(item)}
                                  className="inline-flex items-center gap-1 min-h-[44px] px-3 py-1 rounded bg-brand-green-dark text-white hover:bg-brand-green-dark font-label text-xs font-semibold shadow-sm transition-colors"
                                >
                                  <Check size={14} weight="bold" />
                                  <span>Tandai Lunas</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteUnpaidIuran(item.id, item.nomor_kk)}
                                  title="Hapus tagihan yang salah"
                                  className="w-11 h-11 rounded flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                                >
                                  <Trash size={16} weight="bold" />
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedIuranForReceipt(item);
                                  setIsReceiptModalOpen(true);
                                }}
                                className="inline-flex items-center gap-1 min-h-[44px] px-3 py-1 rounded bg-white border border-border-interactive text-brand-blue-press hover:border-brand-blue hover:bg-brand-blue-tint font-label text-xs font-semibold transition-colors"
                              >
                                <Receipt size={14} weight="duotone" />
                                <span>Lihat Kuitansi</span>
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* ========================================================= */}
      {/* PANEL 4: PENGATURAN LINGKUNGAN DINAMIS                    */}
      {/* ========================================================= */}
      {isBendaharaOrRT && activeTab === "pengaturan" && (
        <div className="bg-white border border-border-primary rounded-xl p-5 sm:p-7 shadow-sm flex flex-col gap-6">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-border-primary">
            <div className="flex items-center gap-3">
              <span className="w-11 h-11 rounded-xl bg-sky-100 text-brand-blue-press flex items-center justify-center shrink-0">
                <Gear size={24} weight="duotone" />
              </span>
              <div>
                <h3 className="font-headline text-base sm:text-lg font-bold text-slate-900">
                  Pengaturan Parameter Lingkungan RT 006 / RW 003, Desa Munjul
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Kelola tarif iuran bulanan, denda keterlambatan, rekening bank kas resmi, dan nomor kontak WhatsApp.
                </p>
              </div>
            </div>

            <span className="self-start sm:self-auto px-2.5 py-1 rounded-badge bg-sky-50 text-sky-800 border border-sky-200 text-xs font-semibold">
              Otoritas Bendahara & Ketua RT
            </span>
          </div>

          {/* Feedback Alert */}
          {pengaturanFeedback && (
            <div
              className={`p-4 rounded-xl text-xs sm:text-sm flex items-start gap-2.5 ${
                pengaturanFeedback.type === "success"
                  ? "bg-emerald-50 border border-emerald-200 text-emerald-800"
                  : "bg-rose-50 border border-rose-200 text-rose-800"
              }`}
            >
              {pengaturanFeedback.type === "success" ? (
                <CheckCircle size={20} weight="fill" className="text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <WarningCircle size={20} weight="fill" className="text-rose-600 shrink-0 mt-0.5" />
              )}
              <span className="font-medium leading-relaxed">{pengaturanFeedback.text}</span>
            </div>
          )}

          {pengaturanData ? (
            <form onSubmit={handleSavePengaturan} className="flex flex-col gap-6">
              {/* 1. Tarif & Jatuh Tempo */}
              <div className="p-4 sm:p-5 rounded-xl bg-slate-50 border border-slate-200 flex flex-col gap-4">
                <div className="flex items-center gap-2 text-slate-800 font-bold text-xs">
                  <Coins size={16} weight="duotone" className="text-brand-blue-press" />
                  <span>1. Tarif Iuran Lingkungan & Aturan Jatuh Tempo</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="f-tarif-iuran-pokok-bulanan-rp" className="text-xs font-semibold text-slate-700">
                      Tarif Iuran Pokok Bulanan (Rp) <span className="text-rose-500">*</span>
                    </label>
                    <input id="f-tarif-iuran-pokok-bulanan-rp"
                      type="number"
                      required
                      min={0}
                      step={1000}
                      value={pengaturanData.iuran_pokok_nominal || 25000}
                      onChange={(e) =>
                        setPengaturanData({
                          ...pengaturanData,
                          iuran_pokok_nominal: Number(e.target.value),
                        })
                      }
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-slate-900 text-base sm:text-base font-semibold focus:ring-[3px] focus:ring-brand-amber focus:border-brand-amber outline-none bg-white"
                    />
                    <span className="text-xs text-slate-500">
                      Tarif default tagihan bulanan: {formatRupiah(pengaturanData.iuran_pokok_nominal || 25000)}
                    </span>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="f-denda-keterlambatan-rp" className="text-xs font-semibold text-slate-700">
                      Denda Keterlambatan (Rp) <span className="text-rose-500">*</span>
                    </label>
                    <input id="f-denda-keterlambatan-rp"
                      type="number"
                      required
                      min={0}
                      step={500}
                      value={pengaturanData.denda_keterlambatan_nominal || 5000}
                      onChange={(e) =>
                        setPengaturanData({
                          ...pengaturanData,
                          denda_keterlambatan_nominal: Number(e.target.value),
                        })
                      }
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-slate-900 text-base sm:text-base font-semibold focus:ring-[3px] focus:ring-brand-amber focus:border-brand-amber outline-none bg-white"
                    />
                    <span className="text-xs text-slate-500">
                      Dikenakan jika melewati tanggal jatuh tempo
                    </span>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="f-tanggal-jatuh-tempo-bulanan" className="text-xs font-semibold text-slate-700">
                      Tanggal Jatuh Tempo Bulanan <span className="text-rose-500">*</span>
                    </label>
                    <input id="f-tanggal-jatuh-tempo-bulanan"
                      type="number"
                      required
                      min={1}
                      max={28}
                      value={pengaturanData.tanggal_jatuh_tempo || 10}
                      onChange={(e) =>
                        setPengaturanData({
                          ...pengaturanData,
                          tanggal_jatuh_tempo: Number(e.target.value),
                        })
                      }
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-slate-900 text-base sm:text-base font-semibold focus:ring-[3px] focus:ring-brand-amber focus:border-brand-amber outline-none bg-white"
                    />
                    <span className="text-xs text-slate-500">
                      Tanggal {pengaturanData.tanggal_jatuh_tempo || 10} setiap bulan
                    </span>
                  </div>
                </div>
              </div>

              {/* 2. Rekening Bank Kas RT Utama */}
              <div className="p-4 sm:p-5 rounded-xl bg-slate-50 border border-slate-200 flex flex-col gap-4">
                <div className="flex items-center gap-2 text-slate-800 font-bold text-xs">
                  <CreditCard size={16} weight="duotone" className="text-brand-blue-press" />
                  <span>2. Rekening Kas RT Utama (Tujuan Transfer Warga)</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="f-nama-bank-utama" className="text-xs font-semibold text-slate-700">
                      Nama Bank Utama <span className="text-rose-500">*</span>
                    </label>
                    <input id="f-nama-bank-utama"
                      type="text"
                      required
                      value={pengaturanData.nama_bank || ""}
                      onChange={(e) =>
                        setPengaturanData({
                          ...pengaturanData,
                          nama_bank: e.target.value,
                        })
                      }
                      placeholder="Contoh: Bank Mandiri"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-slate-900 text-base sm:text-base focus:ring-[3px] focus:ring-brand-amber focus:border-brand-amber outline-none bg-white"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="f-nomor-rekening-utama" className="text-xs font-semibold text-slate-700">
                      Nomor Rekening Utama <span className="text-rose-500">*</span>
                    </label>
                    <input id="f-nomor-rekening-utama"
                      type="text"
                      required
                      value={pengaturanData.nomor_rekening || ""}
                      onChange={(e) =>
                        setPengaturanData({
                          ...pengaturanData,
                          nomor_rekening: e.target.value,
                        })
                      }
                      placeholder="Nomor rekening tanpa spasi"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-slate-900 text-base sm:text-base font-mono font-semibold focus:ring-[3px] focus:ring-brand-amber focus:border-brand-amber outline-none bg-white"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="f-atas-nama-rekening" className="text-xs font-semibold text-slate-700">
                      Atas Nama Rekening <span className="text-rose-500">*</span>
                    </label>
                    <input id="f-atas-nama-rekening"
                      type="text"
                      required
                      value={pengaturanData.nama_pemilik_rekening || ""}
                      onChange={(e) =>
                        setPengaturanData({
                          ...pengaturanData,
                          nama_pemilik_rekening: e.target.value,
                        })
                      }
                      placeholder="Contoh: Kas RT 006 / RW 003"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-slate-900 text-base sm:text-base focus:ring-[3px] focus:ring-brand-amber focus:border-brand-amber outline-none bg-white"
                    />
                  </div>
                </div>
              </div>

              {/* 3. Rekening Bank Kas Sekunder (Opsional) */}
              <div className="p-4 sm:p-5 rounded-xl bg-slate-50 border border-slate-200 flex flex-col gap-4">
                <div className="flex items-center gap-2 text-slate-800 font-bold text-xs">
                  <CreditCard size={16} weight="duotone" className="text-slate-500" />
                  <span>3. Rekening Kas Cadangan / Sekunder (Opsional)</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="f-nama-bank-sekunder" className="text-xs font-semibold text-slate-700">
                      Nama Bank Sekunder
                    </label>
                    <input id="f-nama-bank-sekunder"
                      type="text"
                      value={pengaturanData.nama_bank_sekunder || ""}
                      onChange={(e) =>
                        setPengaturanData({
                          ...pengaturanData,
                          nama_bank_sekunder: e.target.value,
                        })
                      }
                      placeholder="Contoh: Bank BRI"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-slate-900 text-base sm:text-base focus:ring-[3px] focus:ring-brand-amber focus:border-brand-amber outline-none bg-white"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="f-nomor-rekening-sekunder" className="text-xs font-semibold text-slate-700">
                      Nomor Rekening Sekunder
                    </label>
                    <input id="f-nomor-rekening-sekunder"
                      type="text"
                      value={pengaturanData.nomor_rekening_sekunder || ""}
                      onChange={(e) =>
                        setPengaturanData({
                          ...pengaturanData,
                          nomor_rekening_sekunder: e.target.value,
                        })
                      }
                      placeholder="Nomor rekening tanpa spasi"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-slate-900 text-base sm:text-base font-mono focus:ring-[3px] focus:ring-brand-amber focus:border-brand-amber outline-none bg-white"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="f-atas-nama-rekening-sekunder" className="text-xs font-semibold text-slate-700">
                      Atas Nama Rekening Sekunder
                    </label>
                    <input id="f-atas-nama-rekening-sekunder"
                      type="text"
                      value={pengaturanData.nama_pemilik_rekening_sekunder || ""}
                      onChange={(e) =>
                        setPengaturanData({
                          ...pengaturanData,
                          nama_pemilik_rekening_sekunder: e.target.value,
                        })
                      }
                      placeholder="Contoh: Kas RT 006"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-slate-900 text-base sm:text-base focus:ring-[3px] focus:ring-brand-amber focus:border-brand-amber outline-none bg-white"
                    />
                  </div>
                </div>
              </div>

              {/* 4. Kontak Resmi WhatsApp Pengurus */}
              <div className="p-4 sm:p-5 rounded-xl bg-slate-50 border border-slate-200 flex flex-col gap-4">
                <div className="flex items-center gap-2 text-slate-800 font-bold text-xs">
                  <WhatsappLogo size={16} weight="fill" className="text-brand-green-dark" />
                  <span>4. Kontak Resmi WhatsApp Petugas Lingkungan</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="f-nomor-whatsapp-bendahara-rt" className="text-xs font-semibold text-slate-700">
                      Nomor WhatsApp Bendahara RT <span className="text-rose-500">*</span>
                    </label>
                    <input id="f-nomor-whatsapp-bendahara-rt"
                      type="text"
                      required
                      value={pengaturanData.no_wa_bendahara || ""}
                      onChange={(e) =>
                        setPengaturanData({
                          ...pengaturanData,
                          no_wa_bendahara: e.target.value,
                        })
                      }
                      placeholder="Diawali 62, tanpa spasi"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-slate-900 text-base sm:text-base font-mono focus:ring-[3px] focus:ring-brand-amber focus:border-brand-amber outline-none bg-white"
                    />
                    <span className="text-xs text-slate-500">
                      Warga akan diarahkan ke nomor ini saat konfirmasi bukti pembayaran
                    </span>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="f-nomor-whatsapp-ketua-rt" className="text-xs font-semibold text-slate-700">
                      Nomor WhatsApp Ketua RT <span className="text-rose-500">*</span>
                    </label>
                    <input id="f-nomor-whatsapp-ketua-rt"
                      type="text"
                      required
                      value={pengaturanData.no_wa_ketua_rt || ""}
                      onChange={(e) =>
                        setPengaturanData({
                          ...pengaturanData,
                          no_wa_ketua_rt: e.target.value,
                        })
                      }
                      placeholder="Diawali 62, tanpa spasi"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-slate-900 text-base sm:text-base font-mono focus:ring-[3px] focus:ring-brand-amber focus:border-brand-amber outline-none bg-white"
                    />
                    <span className="text-xs text-slate-500">
                      Warga akan diarahkan ke nomor ini saat konfirmasi pengajuan surat pengantar
                    </span>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
                <button
                  type="submit"
                  disabled={isSavingPengaturan}
                  className={`min-h-[44px] px-6 py-2.5 rounded-xl font-bold text-xs sm:text-sm text-white flex items-center gap-2 shadow-sm transition-all ${
                    isSavingPengaturan
                      ? "bg-slate-400 cursor-not-allowed"
                      : "bg-brand-blue hover:bg-brand-blue active:scale-[0.99]"
                  }`}
                >
                  {isSavingPengaturan ? (
                    <>
                      <ArrowsClockwise size={18} weight="bold" className="animate-spin" />
                      <span>Menyimpan Pengaturan...</span>
                    </>
                  ) : (
                    <>
                      <Check size={18} weight="bold" />
                      <span>Simpan Pengaturan Lingkungan</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          ) : (
            <div className="p-8 text-center text-slate-500 flex flex-col items-center justify-center gap-2">
              <ArrowsClockwise size={24} weight="bold" className="animate-spin text-brand-blue-press" />
              <span className="text-xs">Memuat data pengaturan lingkungan...</span>
            </div>
          )}
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 1: CATAT TRANSAKSI KAS UMUM (kas_lingkungan)        */}
      {/* ========================================================= */}
      {isModalOpen && (
        <div ref={isModalOpenRef} tabIndex={-1} role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/50 animate-in fade-in duration-200">
          <div className="bg-white border border-border-input w-full max-w-lg rounded-xl shadow-xl overflow-hidden flex flex-col max-h-[90vh]">
            <header className="flex items-center justify-between p-4 border-b border-border-hairline bg-surface">
              <h3 className="font-headline text-base font-bold text-on-surface">
                Catat Transaksi Kas Lingkungan
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                aria-label="Tutup jendela"
                className="shrink-0 w-11 h-11 rounded flex items-center justify-center text-on-surface-secondary hover:text-primary"
              >
                <X size={20} weight="bold" />
              </button>
            </header>

            <form onSubmit={handleAddTransaction} className="p-4 sm:p-6 flex flex-col gap-4 overflow-y-auto overflow-x-hidden">
              {modalError && (
                <div className="p-3 rounded bg-rose-50 border border-rose-200 text-expense-text text-xs flex items-center gap-2">
                  <WarningCircle size={16} weight="bold" className="shrink-0" />
                  <span>{modalError}</span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <div className="flex flex-col gap-1">
                  <label htmlFor="f-tipe-mutasi" className="text-xs font-semibold text-on-surface">Tipe Mutasi</label>
                  <select id="f-tipe-mutasi"
                    value={formState.tipe}
                    onChange={(e) => setFormState({ ...formState, tipe: e.target.value as TipeKas })}
                    className="min-h-[52px] px-3 rounded border border-border-input text-base font-semibold bg-white"
                  >
                    <option value="masuk">Pemasukan (+)</option>
                    <option value="keluar">Pengeluaran (-)</option>
                  </select>
                </div>

                <div className="flex flex-col gap-1">
                  <label htmlFor="f-tanggal-transaksi" className="text-xs font-semibold text-on-surface">Tanggal Transaksi</label>
                  <input id="f-tanggal-transaksi"
                    type="date"
                    required
                    value={formState.tanggal}
                    onChange={(e) => setFormState({ ...formState, tanggal: e.target.value })}
                    className="min-h-[52px] px-3 rounded border border-border-input text-base bg-white"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="f-kategori-transaksi" className="text-xs font-semibold text-on-surface">Kategori Transaksi</label>
                <select id="f-kategori-transaksi"
                  value={formState.kategori}
                  onChange={(e) =>
                    setFormState({
                      ...formState,
                      kategori: e.target.value,
                      nominal: e.target.value === "Iuran Bulanan" && !formState.nominal ? "20000" : formState.nominal,
                    })
                  }
                  className="min-h-[52px] px-3 rounded border border-border-input text-base font-semibold bg-white"
                >
                  <option value="Iuran Sampah">Iuran Sampah (Wajib Bulanan)</option>
                  <option value="Iuran Bulanan">Iuran Bulanan (Umum)</option>
                  <option value="Sumbangan & Donasi">Sumbangan & Donasi Warga</option>
                  <option value="Fasilitas Umum">Fasilitas Umum & Lampu Jalan</option>
                  <option value="Kebersihan">Kebersihan & Sampah</option>
                  <option value="Sosial & Duka">Sosial & Tali Asih Warga</option>
                  <option value="Keamanan">Keamanan & Pos Ronda</option>
                  <option value="Lainnya">Lainnya</option>
                </select>
              </div>

              {/* Dynamic KK Selection & Period for Iuran Bulanan / Iuran Sampah Pemasukan */}
              {formState.tipe === "masuk" && ["Iuran Bulanan", "Iuran Sampah"].includes(formState.kategori) && (
                <>
                  <div className="flex flex-col gap-1">
                    <label htmlFor="f-pilih-kepala-keluarga-kk" className="text-xs font-bold text-slate-800">
                      Pilih Kepala Keluarga (KK) <span className="text-rose-500">*</span>
                    </label>
                    <select id="f-pilih-kepala-keluarga-kk"
                      required
                      value={formState.nomor_kk}
                      onChange={(e) => {
                        const selectedKK = kkList.find((k) => k.nomor_kk === e.target.value);
                        setFormState({
                          ...formState,
                          nomor_kk: e.target.value,
                          keterangan: selectedKK
                            ? `${formState.kategori} ${formState.periode || defaultPeriodeName} - KK ${selectedKK.nomor_kk} (${selectedKK.kepala_keluarga})`
                            : "",
                        });
                      }}
                      className="min-h-[52px] px-3 rounded-lg border border-border-interactive bg-white text-base font-semibold text-slate-900 focus:border-brand-amber focus:outline-none"
                    >
                      <option value="">-- Pilih Kartu Keluarga Pembayar Iuran --</option>
                      {kkList.map((kk) => (
                        <option key={kk.nomor_kk} value={kk.nomor_kk}>
                          {kk.kepala_keluarga} — No. KK: {kk.nomor_kk} ({kk.alamat || `RT ${kk.rt}`})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div className="flex flex-col gap-1">
                      <label htmlFor="f-periode-bulan-tahun" className="text-xs font-semibold text-slate-800">
                        Periode Bulan & Tahun <span className="text-rose-500">*</span>
                      </label>
                      <input id="f-periode-bulan-tahun"
                        type="text"
                        required
                        value={formState.periode}
                        onChange={(e) => setFormState({ ...formState, periode: e.target.value })}
                        placeholder="Contoh: November 2026"
                        className="min-h-[52px] px-3 rounded-lg border border-border-interactive bg-white text-base font-semibold text-slate-900 focus:border-brand-amber focus:outline-none"
                      />
                    </div>

                    <div className="flex flex-col gap-1">
                      <label htmlFor="f-metode-pembayaran" className="text-xs font-semibold text-slate-800">
                        Metode Pembayaran <span className="text-rose-500">*</span>
                      </label>
                      <select id="f-metode-pembayaran"
                        value={formState.metode_bayar}
                        onChange={(e) => setFormState({ ...formState, metode_bayar: e.target.value })}
                        className="min-h-[52px] px-3 rounded-lg border border-border-interactive bg-white text-base font-semibold text-slate-900 focus:border-brand-amber focus:outline-none"
                      >
                        <option value="Tunai">Tunai</option>
                        <option value="Transfer">Transfer Bank</option>
                        <option value="QRIS">QRIS</option>
                      </select>
                    </div>
                  </div>
                </>
              )}

              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-on-surface">Nominal (Rupiah)</label>
                  {formState.kategori === "Iuran Bulanan" && (
                    <span className="text-xs text-brand-blue-press font-semibold">
                      Tarif RT: Rp 20.000 / KK
                    </span>
                  )}
                </div>
                <input
                  type="number"
                  required
                  min={1000}
                  step={1000}
                  placeholder="20000"
                  value={formState.nominal}
                  onChange={(e) => setFormState({ ...formState, nominal: e.target.value })}
                  className="min-h-[52px] px-3 rounded border border-border-input text-base font-mono font-bold bg-white"
                />

                {formState.kategori === "Iuran Bulanan" && (
                  <div className="flex items-center flex-wrap gap-2 mt-1">
                    <span className="text-xs text-slate-500 font-medium">Pilihan cepat:</span>
                    {["20000", "25000", "50000"].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setFormState({ ...formState, nominal: preset })}
                        className={`min-h-[44px] px-3 rounded-control text-label border transition-colors ${
                          formState.nominal === preset
                            ? "bg-brand-blue text-white border-brand-blue"
                            : "bg-page-bg text-slate-600 border-border-primary hover:bg-slate-100"
                        }`}
                      >
                        {formatRupiah(Number(preset))} {preset === "20000" && "(Default)"}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Informational Dual-Sync Note */}
              {formState.tipe === "masuk" && formState.kategori === "Iuran Bulanan" && (
                <div className="p-3 rounded-xl bg-brand-green-tint border border-emerald-200 text-xs text-brand-green-dark flex flex-col gap-0.5">
                  <span className="font-bold flex items-center gap-1 text-brand-green-dark">
                    <CheckCircle size={15} weight="fill" />
                    Otomatisasi Dua Arah
                  </span>
                  <span>
                    Menyimpan transaksi ini otomatis: 1) Menambahkan saldo Pemasukan kas lingkungan, dan 2) Menandai status iuran KK tersebut pada periode ini sebagai LUNAS.
                  </span>
                </div>
              )}

              <div className="flex flex-col gap-1">
                <label htmlFor="f-uraian-keterangan" className="text-xs font-semibold text-on-surface">Uraian / Keterangan</label>
                <textarea id="f-uraian-keterangan"
                  rows={2}
                  required
                  placeholder="Rincian keterangan transaksi kas..."
                  value={formState.keterangan}
                  onChange={(e) => setFormState({ ...formState, keterangan: e.target.value })}
                  className="p-3 rounded border border-border-input text-base resize-none"
                />
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full min-h-[44px] px-4 rounded bg-primary text-on-primary font-semibold text-xs mt-2 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
              >
                {isSubmitting ? "Menyimpan Transaksi..." : "Simpan Transaksi Kas"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 2: BUAT TAGIHAN IURAN BULANAN (PER KK)               */}
      {/* ========================================================= */}
      {isGenerateModalOpen && (
        <div ref={isGenerateModalOpenRef} tabIndex={-1} role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/50 animate-in fade-in duration-200">
          <div className="bg-white border border-border-primary w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
            <header className="flex items-center justify-between p-5 border-b border-border-primary bg-page-bg">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-brand-blue-tint text-brand-blue-press flex items-center justify-center">
                  <CalendarCheck size={20} weight="duotone" />
                </div>
                <div>
                  <h3 className="font-headline text-base font-bold text-slate-900">
                    Terbitkan Tagihan Iuran Bulanan
                  </h3>
                  <p className="text-xs text-slate-500">
                    Penerbitan otomatis untuk seluruh Kartu Keluarga terdaftar
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsGenerateModalOpen(false)}
                aria-label="Tutup jendela"
                className="shrink-0 w-11 h-11 rounded-md flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
              >
                <X size={18} weight="bold" />
              </button>
            </header>

            <form onSubmit={handleGenerateBills} className="p-4 sm:p-6 flex flex-col gap-4 overflow-y-auto overflow-x-hidden">
              {generateError && (
                <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
                  <WarningCircle size={18} weight="bold" className="shrink-0 text-rose-600" />
                  <span>{generateError}</span>
                </div>
              )}

              <div className="flex flex-col gap-1.5">
                <label htmlFor="f-periode-iuran" className="text-xs font-bold text-slate-700">
                  Periode Iuran
                </label>
                <input id="f-periode-iuran"
                  type="text"
                  required
                  placeholder="Contoh: November 2026 atau Desember 2026"
                  value={generatePeriode}
                  onChange={(e) => setGeneratePeriode(e.target.value)}
                  className="min-h-[52px] px-3.5 rounded-lg border border-border-interactive bg-white text-base font-semibold text-slate-900 focus:border-brand-amber focus:ring-[3px] focus:ring-brand-amber outline-none"
                />
                <span className="text-xs text-slate-500">
                  Format disarankan: [Bulan] [Tahun], misalnya &quot;{defaultPeriodeName}&quot;.
                </span>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-bold text-slate-700">
                  Nominal Iuran per KK (Rupiah)
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-slate-400 font-bold text-xs">
                    Rp
                  </span>
                  <input
                    type="number"
                    required
                    min={1000}
                    step={1000}
                    placeholder="50000"
                    value={generateNominal}
                    onChange={(e) => setGenerateNominal(e.target.value)}
                    className="w-full min-h-[52px] pl-10 pr-4 rounded-lg border border-border-interactive bg-white text-base font-mono font-bold text-slate-900 focus:border-brand-amber focus:ring-[3px] focus:ring-brand-amber outline-none"
                  />
                </div>

                {/* Nominal Presets */}
                <div className="flex items-center flex-wrap gap-2 mt-1">
                  <span className="text-xs text-slate-500 font-medium">Pilihan cepat:</span>
                  {["20000", "25000", "50000", "100000"].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setGenerateNominal(preset)}
                      className={`min-h-[44px] px-3 rounded-control text-label border transition-colors ${
                        generateNominal === preset
                          ? "bg-brand-blue text-white border-brand-blue"
                          : "bg-page-bg text-slate-600 border-border-primary hover:bg-slate-100"
                      }`}
                    >
                      {formatRupiah(Number(preset))}
                    </button>
                  ))}
                </div>
              </div>

              {/* Informational Assurance Card */}
              <div className="p-3.5 rounded-xl bg-brand-blue-tint border border-sky-200 text-xs text-slate-700 flex flex-col gap-1.5">
                <div className="flex items-center gap-2 font-bold text-brand-blue-press">
                  <CheckCircle size={16} weight="fill" />
                  <span>Perlindungan Anti-Duplikasi Otomatis</span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Sistem akan memindai seluruh Kartu Keluarga terdaftar. Kartu Keluarga yang telah memiliki tagihan pada periode &quot;{generatePeriode}&quot; akan dilewati secara otomatis sehingga tidak akan ada tagihan ganda.
                </p>
              </div>

              <div className="pt-2 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsGenerateModalOpen(false)}
                  className="min-h-[44px] px-4 rounded-lg border border-border-interactive text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isGenerating}
                  className="min-h-[44px] px-5 rounded-lg bg-brand-blue text-white hover:bg-brand-blue text-xs font-bold disabled:opacity-50 transition-all flex items-center gap-2 shadow-sm"
                >
                  <Coins size={16} weight="bold" />
                  <span>{isGenerating ? "Menerbitkan Tagihan..." : "Terbitkan Tagihan Iuran"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 3: KONFIRMASI PELUNASAN IURAN (TANDAI LUNAS)        */}
      {/* ========================================================= */}
      {isConfirmPaymentModalOpen && selectedIuranToPay && (
        <div ref={isConfirmPaymentModalOpenRef} tabIndex={-1} role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/50 animate-in fade-in duration-200">
          <div className="bg-white border border-border-primary w-full max-w-md rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
            <header className="flex items-center justify-between p-5 border-b border-border-primary bg-page-bg">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-brand-green-tint text-brand-green-dark flex items-center justify-center">
                  <CheckCircle size={20} weight="duotone" />
                </div>
                <div>
                  <h3 className="font-headline text-base font-bold text-slate-900">
                    Konfirmasi Pelunasan Iuran
                  </h3>
                  <p className="text-xs text-slate-500">
                    Otorisasi Bendahara RT {profile?.rt || "006"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsConfirmPaymentModalOpen(false)}
                aria-label="Tutup jendela"
                className="shrink-0 w-11 h-11 rounded-md flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
              >
                <X size={18} weight="bold" />
              </button>
            </header>

            <div className="p-4 sm:p-6 flex flex-col gap-4 overflow-y-auto overflow-x-hidden font-body text-slate-800">
              {confirmPaymentError && (
                <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
                  <WarningCircle size={18} weight="bold" className="shrink-0 text-rose-600" />
                  <span>{confirmPaymentError}</span>
                </div>
              )}

              {/* Bill Details Summary Card */}
              <div className="p-4 rounded-xl bg-page-bg border border-border-primary flex flex-col gap-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Kepala Keluarga:</span>
                  <strong className="text-slate-900 font-bold">
                    {selectedIuranToPay.nama_kepala_keluarga}
                  </strong>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Nomor Kartu Keluarga:</span>
                  <span className="font-mono text-slate-800">{selectedIuranToPay.nomor_kk}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Alamat / Blok:</span>
                  <span className="text-slate-800">{selectedIuranToPay.blok_rumah}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Periode Tagihan:</span>
                  <span className="font-semibold text-slate-900">{selectedIuranToPay.periode}</span>
                </div>
                <div className="pt-2 border-t border-slate-200 flex items-center justify-between">
                  <span className="text-slate-700 font-bold">Nominal Pembayaran:</span>
                  <span className="font-headline text-lg font-bold text-brand-green-dark tabular-nums">
                    {formatRupiah(selectedIuranToPay.nominal)}
                  </span>
                </div>
              </div>

              {/* Payment Method Selector */}
              <div className="flex flex-col gap-2">
                <label className="text-xs font-bold text-slate-800">
                  Pilih Metode Pembayaran
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: "Tunai", label: "Tunai" },
                    { id: "Transfer QRIS", label: "QRIS" },
                    { id: "Transfer Bank", label: "Transfer" },
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setPaymentMethod(m.id)}
                      className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold border transition-all ${
                        paymentMethod === m.id
                          ? "bg-brand-green-tint text-brand-green-dark border-brand-green-dark ring-2 ring-emerald-200"
                          : "bg-white text-slate-600 border-border-interactive hover:bg-slate-50"
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Automatic Ledger Sync Alert */}
              <div className="p-3.5 rounded-xl bg-brand-green-tint border border-emerald-200 text-xs text-brand-green-dark flex flex-col gap-1">
                <div className="flex items-center gap-1.5 font-bold">
                  <CheckCircle size={16} weight="fill" className="text-brand-green-dark" />
                  <span>Sinkronisasi Otomatis ke Buku Kas Umum</span>
                </div>
                <p className="text-xs text-brand-green-dark">
                  Penerimaan kas sebesar <strong>{formatRupiah(selectedIuranToPay.nominal)}</strong> akan otomatis dibukukan ke saldo kas lingkungan, persentase capaian iuran diperbarui, dan kuitansi resmi warga langsung aktif.
                </p>
              </div>

              <div className="pt-2 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsConfirmPaymentModalOpen(false)}
                  className="min-h-[44px] px-4 rounded-lg border border-border-interactive text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleConfirmPayment}
                  disabled={isConfirmingPayment}
                  className="min-h-[44px] px-5 rounded-lg bg-brand-green-dark text-white hover:bg-brand-green-dark text-xs font-bold disabled:opacity-50 transition-all flex items-center gap-2 shadow-sm"
                >
                  <CheckCircle size={16} weight="bold" />
                  <span>{isConfirmingPayment ? "Memproses Pelunasan..." : "Konfirmasi Lunas & Simpan Kas"}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 4: KUITANSI RESMI DIGITAL                           */}
      {/* ========================================================= */}
      {isReceiptModalOpen && (
        <KuitansiModal
          isOpen={isReceiptModalOpen}
          onClose={() => {
            setIsReceiptModalOpen(false);
            setSelectedIuranForReceipt(null);
          }}
          iuran={selectedIuranForReceipt}
          rt={profile?.rt || "006"}
          rw={profile?.rw || "003"}
          bendaharaNama={profile?.nama_lengkap || null}
        />
      )}

      {/* ========================================================= */}
      {/* MODAL 5: LIGHTBOX VERIFIKASI BUKTI TRANSFER IURAN SAMPAH  */}
      {/* ========================================================= */}
      {Boolean(selectedSubmissionForLightbox) && (
        <LightboxBuktiTransfer
          isOpen={Boolean(selectedSubmissionForLightbox)}
          onClose={() => setSelectedSubmissionForLightbox(null)}
          submission={selectedSubmissionForLightbox}
          onApprove={handleApproveSubmission}
          onReject={handleRejectSubmission}
          isProcessing={isProcessingVerification}
        />
      )}
    </div>
  );
}
