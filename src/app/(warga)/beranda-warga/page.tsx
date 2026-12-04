"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import {
  FilePlus,
  Wallet,
  ChatCircleDots,
  CheckCircle,
  Receipt,
  Clock,
  Printer,
  UserCircle,
  ShieldCheck,
  ShieldWarning,
  CaretRight,
  ArrowRight,
  SignOut,
  ArrowsClockwise,
  Check,
  Megaphone,
  CalendarBlank,
  MapPin,
  Key,
} from "@phosphor-icons/react";
import dynamic from "next/dynamic";
import { LimanLogo } from "@/components/ui/LimanLogo";

// Lazy-loaded heavy components for code-splitting (modals, QR, and PDF generator load on demand)
const KuitansiModal = dynamic(
  () => import("@/components/iuran/KuitansiModal").then((m) => m.KuitansiModal),
  { ssr: false }
);
const ModalAjukanSurat = dynamic(
  () => import("@/components/modals/ModalAjukanSurat").then((m) => m.ModalAjukanSurat),
  { ssr: false }
);
const ModalBayarIuranSampah = dynamic(
  () => import("@/components/iuran/ModalBayarIuranSampah").then((m) => m.ModalBayarIuranSampah),
  { ssr: false }
);
const ModalUbahPassword = dynamic(
  () => import("@/components/modals/ModalUbahPassword").then((m) => m.ModalUbahPassword),
  { ssr: false }
);
const AnnouncementPopup = dynamic(
  () => import("@/components/announcement/AnnouncementPopup").then((m) => m.AnnouncementPopup),
  { ssr: false }
);

import { createClient } from "@/lib/supabase/client";
import { useCurrentUser } from "@/lib/hooks/useCurrentUser";
import { formatRupiah } from "@/lib/utils";
import { syncIuranSampahOtomatisAction } from "@/app/actions/iuran";
import { fetchWithMemoryCache } from "@/lib/cache";
import type { SuratPengantar, IuranWarga, Pengumuman } from "@/types/database";

export default function BerandaWargaPage() {
  const { user, profile, signOut } = useCurrentUser();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isReceiptModalOpen, setIsReceiptModalOpen] = useState(false);
  const [selectedIuranForReceipt, setSelectedIuranForReceipt] = useState<IuranWarga | null>(null);
  const [isPayModalOpen, setIsPayModalOpen] = useState(false);
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [mySuratList, setMySuratList] = useState<SuratPengantar[]>([]);
  const [duesList, setDuesList] = useState<IuranWarga[]>([]);
  const [agendaList, setAgendaList] = useState<Pengumuman[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const currentPeriodName = useMemo(() => {
    return new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric" }).format(new Date());
  }, []);

  const fetchWargaData = useCallback(async () => {
    if (!user?.id) return;
    setIsLoading(true);

    try {
      const supabase = createClient();

      // Parallel data fetching for Surat, Dues, and Agendas (Zero sequential waterfall)
      const [suratRes, duesRes, agendaData] = await Promise.all([
        // 1. My Surat Pengantar (Specific columns, limit 20)
        supabase
          .from("surat_pengantar")
          .select("id, nomor_surat, jenis_surat, keperluan, status, approved_at, rejection_reason, created_at, nama_pemohon, qr_code_url")
          .eq("user_id", user.id)
          .order("created_at", { ascending: false })
          .limit(20),

        // 2. Dues records for this KK
        profile?.nomor_kk
          ? supabase
              .from("iuran_warga")
              .select("id, nomor_kk, kepala_keluarga, nama_kepala_keluarga, blok_rumah, periode, nominal, nominal_pokok, denda, status, tanggal_bayar, metode_bayar, jenis_iuran, total_bayar, bukti_transfer_url, verified_at, verified_by, catatan_penolakan, created_at, updated_at")
              .eq("nomor_kk", profile.nomor_kk)
              .order("created_at", { ascending: false })
              .limit(50)
          : Promise.resolve({ data: null, error: null }),

        // 3. Agenda & Kegiatan Warga (Memory cached SWR 45s)
        fetchWithMemoryCache("warga_agendas", async () => {
          const { data } = await supabase
            .from("pengumuman")
            .select("id, judul, isi, kategori, prioritas, tanggal_kegiatan, lokasi_kegiatan, created_at")
            .eq("is_published", true)
            .order("created_at", { ascending: false })
            .limit(3);
          return (data as unknown as Pengumuman[]) || [];
        }, 45),
      ]);

      // Background non-blocking monthly 8th auto-sync once per session
      if (profile?.nomor_kk && typeof window !== "undefined" && !sessionStorage.getItem(`liman_warga_synced_${profile.nomor_kk}`)) {
        sessionStorage.setItem(`liman_warga_synced_${profile.nomor_kk}`, "1");
        syncIuranSampahOtomatisAction(profile.nomor_kk).catch((syncErr) => {
          console.warn("Info sinkronisasi otomatis iuran sampah:", syncErr);
        });
      }

      if (suratRes.error) throw suratRes.error;
      setMySuratList((suratRes.data as unknown as SuratPengantar[]) || []);

      if (profile?.nomor_kk) {
        const allDues = duesRes.data;
        if (!duesRes.error && allDues && allDues.length > 0) {
          setDuesList((allDues as unknown as IuranWarga[]) || []);
        } else {
          // If no record exists yet, provide draft for current month
          setDuesList([
            {
              id: "draft-" + profile.nomor_kk,
              nomor_kk: profile.nomor_kk,
              nama_kepala_keluarga: profile.nama_lengkap || "Warga",
              blok_rumah: profile.alamat_blok || `RT ${profile.rt || "006"}`,
              periode: currentPeriodName,
              jenis_iuran: "Iuran Sampah",
              nominal_pokok: 20000,
              denda: 0,
              nominal: 20000,
              status: "belum_lunas",
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            },
          ]);
        }
      } else {
        setDuesList([]);
      }

      setAgendaList(agendaData || []);
    } catch (err) {
      console.warn("Gagal memuat data warga mandiri:", err);
    } finally {
      setIsLoading(false);
    }
  }, [user?.id, profile?.nomor_kk, profile?.nama_lengkap, profile?.alamat_blok, profile?.rt, currentPeriodName]);

  useEffect(() => {
    fetchWargaData();
  }, [fetchWargaData]);

  const maskedNik = profile?.nik
    ? `${profile.nik.slice(0, 6)}******${profile.nik.slice(-4)}`
    : "Belum terdata";

  const isPengurus =
    profile?.role && ["ketua_rt", "ketua_rw", "sekretaris", "bendahara", "admin"].includes(profile.role);
  const isVerified = profile?.status_verifikasi === "terverifikasi" || isPengurus;

  // Dues calculations
  const unpaidBills = useMemo(() => {
    return duesList.filter((d) => !["lunas", "Lunas"].includes(d.status));
  }, [duesList]);

  const paidBills = useMemo(() => {
    return duesList.filter((d) => ["lunas", "Lunas"].includes(d.status));
  }, [duesList]);

  const latestPaid = paidBills.length > 0 ? paidBills[0] : null;

  const isWaitingVerification = useMemo(() => {
    return unpaidBills.some((d) =>
      ["menunggu_verifikasi", "Menunggu Verifikasi"].includes(d.status)
    );
  }, [unpaidBills]);

  const isOverdue = useMemo(() => {
    return unpaidBills.some((d) => ["menunggak", "Menunggak"].includes(d.status));
  }, [unpaidBills]);

  const isRejected = useMemo(() => {
    return unpaidBills.some((d) => ["ditolak", "Ditolak"].includes(d.status));
  }, [unpaidBills]);

  const waitingItem = useMemo(() => {
    return unpaidBills.find((d) =>
      ["menunggu_verifikasi", "Menunggu Verifikasi"].includes(d.status)
    );
  }, [unpaidBills]);

  const rejectedItem = useMemo(() => {
    return unpaidBills.find(
      (d) => ["ditolak", "Ditolak"].includes(d.status) && d.catatan_penolakan
    );
  }, [unpaidBills]);

  const totalPokok = useMemo(() => {
    return unpaidBills.reduce(
      (acc, b) => acc + (b.nominal_pokok !== undefined ? b.nominal_pokok : 20000),
      0
    );
  }, [unpaidBills]);

  const totalDenda = useMemo(() => {
    return unpaidBills.reduce(
      (acc, b) => acc + (b.denda !== undefined ? b.denda : 0),
      0
    );
  }, [unpaidBills]);

  const totalTagihanMenumpuk = totalPokok + totalDenda;

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-hidden bg-[#F8FAFC] text-slate-800 font-body flex flex-col justify-between">
      {/* Top Header */}
      <header className="sticky top-0 z-30 min-h-[64px] w-full max-w-full bg-white border-b border-[#E2E8F0] px-3 sm:px-6 lg:px-8 flex items-center justify-between gap-1.5 sm:gap-4">
        <div className="flex items-center gap-1.5 sm:gap-3 min-w-0">
          <LimanLogo size={36} className="w-7 h-7 sm:w-9 sm:h-9 shrink-0" />
          <div className="flex flex-col sm:flex-row sm:items-center sm:gap-2 min-w-0">
            <span className="font-headline text-sm sm:text-base lg:text-title-md font-bold text-slate-900 whitespace-nowrap">
              LIMAN PINTAR
            </span>
            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#ECFDF5] text-[#059669] font-label text-[11px] sm:text-xs font-semibold border border-emerald-200 whitespace-nowrap w-fit">
              Portal Warga
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
          {isPengurus && (
            <Link
              href="/"
              prefetch={true}
              className="inline-flex items-center gap-1 sm:gap-1.5 min-h-[36px] sm:min-h-[40px] px-2.5 sm:px-3.5 py-1.5 rounded-full bg-[#F0F9FF] text-[#0369A1] font-label text-xs font-semibold hover:border-[#0369A1] border border-sky-200 transition-colors whitespace-nowrap"
              title="Mode Pengurus RT"
            >
              <span className="hidden sm:inline">Mode Pengurus RT</span>
              <span className="sm:hidden">Pengurus</span>
              <ArrowRight size={14} weight="bold" />
            </Link>
          )}

          <button
            type="button"
            onClick={() => setIsPasswordModalOpen(true)}
            title="Ubah Kata Sandi"
            className="inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-[40px] px-2.5 sm:px-3.5 py-1.5 rounded-md bg-white border border-[#E2E8F0] text-slate-700 hover:text-[#0369A1] hover:border-[#0369A1] text-xs font-semibold transition-colors"
          >
            <Key size={16} weight="bold" />
            <span className="hidden sm:inline">Ubah Sandi</span>
          </button>

          <button
            type="button"
            onClick={signOut}
            title="Keluar Akun"
            className="inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-[40px] px-2.5 sm:px-3.5 py-1.5 rounded-md bg-white border border-[#E2E8F0] text-slate-600 hover:text-rose-600 text-xs font-semibold transition-colors"
          >
            <SignOut size={16} weight="bold" />
            <span className="hidden sm:inline">Keluar Akun</span>
          </button>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 w-full max-w-[1280px] mx-auto p-4 sm:p-6 lg:p-8 pb-28 md:pb-8 flex flex-col gap-6 lg:gap-8 min-w-0">
        {/* Anti-Fake Account Verification Alert Banner */}
        {!isVerified && (
          <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-sm">
            <div className="flex items-start gap-3">
              <span className="p-2 rounded-xl bg-amber-200/70 text-amber-900 shrink-0 mt-0.5">
                <ShieldWarning size={22} weight="duotone" className="text-amber-700" />
              </span>
              <div>
                <h2 className="text-sm font-bold text-amber-900">
                  Status Akun: Menunggu Verifikasi Pengurus RT 006 / RW 003, Desa Munjul
                </h2>
                <p className="text-xs text-amber-800 mt-0.5">
                  Identitas kependudukan Anda sedang dalam tahap verifikasi oleh Pengurus RT/RW demi keamanan data warga. Pembuatan surat pengantar resmi akan aktif setelah NIK & KK diverifikasi.
                </p>
              </div>
            </div>
            <span className="inline-flex items-center px-3 py-1 rounded-full bg-amber-200/80 text-amber-900 text-xs font-semibold shrink-0">
              Menunggu Verifikasi
            </span>
          </div>
        )}

        {/* 1. Senior-Friendly Resident Hero Greeting */}
        <section
          aria-labelledby="resident-heading"
          className="bg-white border border-[#E2E8F0] border-t-[3px] border-t-[#0284C7] rounded-xl p-6 sm:p-8 shadow-sm flex flex-col gap-6"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <span className="inline-flex items-center justify-center w-14 h-14 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-[#059669] shrink-0">
                <UserCircle size={36} weight="duotone" />
              </span>
              <div>
                <span className="text-xs font-semibold text-[#059669] uppercase tracking-wider block">
                  Selamat Datang Warga
                </span>
                <h1
                  id="resident-heading"
                  className="font-headline text-xl sm:text-2xl font-bold text-slate-900"
                >
                  {profile?.nama_lengkap || "Warga Mandiri"}
                </h1>
                <p className="font-body text-xs sm:text-sm text-slate-500 mt-0.5">
                  {profile?.alamat_blok || "Lingkungan LIMAN"} • RT {profile?.rt || "006"} / RW {profile?.rw || "003"}, Desa Munjul
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              {/* Mascot Spot Illustration: Pak Liman RT Waving */}
              <img
                src="/mascot/pak-liman.png"
                alt="Maskot Pak Liman RT"
                className="h-[64px] sm:h-[88px] w-auto object-contain drop-shadow-sm select-none pointer-events-none animate-mascot shrink-0"
              />
              <div className="flex flex-col sm:items-end gap-1">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F8FAFC] border border-[#E2E8F0] text-xs font-mono font-medium text-slate-800">
                  {isVerified ? (
                    <ShieldCheck size={16} weight="duotone" className="text-[#059669]" />
                  ) : (
                    <ShieldWarning size={16} weight="duotone" className="text-[#D97706]" />
                  )}
                  NIK: {maskedNik}
                </span>
                <span className="text-[11px] text-slate-500">
                  {isVerified
                    ? `Data kependudukan terverifikasi aktif di RT ${profile?.rt || "006"}`
                    : `Akun warga menunggu verifikasi pengurus RT ${profile?.rt || "006"}`}
                </span>
              </div>
            </div>
          </div>

          {/* 2. Three Clean Architectural Touch Action Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t border-[#E2E8F0]">
            {/* Action 1: Ajukan Surat */}
            <button
              type="button"
              onClick={() => setIsModalOpen(true)}
              className={`p-5 rounded-xl transition-all flex flex-col justify-between gap-4 text-left group shadow-sm active:scale-[0.99] ${
                isVerified
                  ? "bg-[#0369A1] text-white hover:bg-[#0284C7]"
                  : "bg-slate-100 text-slate-500 border border-slate-200 hover:border-amber-300"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className={`w-12 h-12 rounded-xl flex items-center justify-center ${
                  isVerified ? "bg-white/15 text-white" : "bg-slate-200 text-slate-500"
                }`}>
                  <FilePlus size={28} weight="duotone" />
                </span>
                <CaretRight size={20} weight="bold" className="opacity-70 group-hover:translate-x-1 transition-transform" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className={`font-headline text-lg font-bold ${isVerified ? "text-white" : "text-slate-700"}`}>
                    1. Ajukan Surat Pengantar
                  </h2>
                  {!isVerified && (
                    <span className="text-[10px] px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold border border-amber-200">
                      Menunggu RT
                    </span>
                  )}
                </div>
                <p className={`font-body text-xs mt-1 ${isVerified ? "text-white/80" : "text-slate-500"}`}>
                  {isVerified
                    ? "Surat KTP, SKCK, Domisili, SKU, dan Keterangan RT/RW resmi ber-QR Code"
                    : "Layanan surat aktif otomatis setelah Pengurus RT memverifikasi NIK & KK Anda."}
                </p>
              </div>
            </button>

            {/* Action 2: Cek Kas RT */}
            <Link
              href="/kas"
              prefetch={true}
              className="p-5 rounded-xl bg-white border border-[#E2E8F0] hover:border-emerald-300 transition-all flex flex-col justify-between gap-4 group shadow-sm"
            >
              <div className="flex items-center justify-between">
                <span className="w-12 h-12 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-center text-[#059669]">
                  <Wallet size={28} weight="duotone" />
                </span>
                <CaretRight size={20} weight="bold" className="text-slate-400 group-hover:translate-x-1 transition-transform" />
              </div>
              <div>
                <h2 className="font-headline text-lg font-bold text-slate-900">
                  2. Cek Kas & Iuran Warga
                </h2>
                <p className="font-body text-xs text-slate-500 mt-1">
                  Transparansi buku kas umum RT dan status pembayaran iuran keluarga
                </p>
              </div>
            </Link>

            {/* Action 3: Lapor Masalah */}
            <Link
              href="/aduan"
              prefetch={true}
              className="p-5 rounded-xl bg-white border border-[#E2E8F0] hover:border-sky-300 transition-all flex flex-col justify-between gap-4 group shadow-sm"
            >
              <div className="flex items-center justify-between">
                <span className="w-12 h-12 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-center text-[#0369A1]">
                  <ChatCircleDots size={28} weight="duotone" />
                </span>
                <CaretRight size={20} weight="bold" className="text-slate-400 group-hover:translate-x-1 transition-transform" />
              </div>
              <div>
                <h2 className="font-headline text-lg font-bold text-slate-900">
                  3. Lapor Masalah Lingkungan
                </h2>
                <p className="font-body text-xs text-slate-500 mt-1">
                  Sampaikan laporan lampu jalan padam, saluran air mampet, atau sampah
                </p>
              </div>
            </Link>
          </div>
        </section>

        {/* 3. Status Iuran, Agenda & Personal Letters Split */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Status Iuran & Agenda Warga (4 cols) */}
          <div className="lg:col-span-4 flex flex-col gap-6">
            {/* 3.1 Status Iuran Keluarga Card */}
            <section
              aria-labelledby="dues-heading"
              className="bg-white border border-[#E2E8F0] rounded-xl p-6 shadow-sm flex flex-col gap-4"
            >
              <div className="flex items-center justify-between pb-3 border-b border-[#E2E8F0]">
                <div className="flex items-center gap-2">
                  <h2 id="dues-heading" className="font-headline text-base font-bold text-slate-900">
                    Status Iuran Keluarga
                  </h2>
                  <span className="text-[10px] text-slate-500 font-semibold px-2 py-0.5 rounded bg-slate-100">
                    Iuran Sampah
                  </span>
                </div>

                {!profile?.nomor_kk ? (
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 border border-amber-300">
                    Belum Tertaut
                  </span>
                ) : unpaidBills.length === 0 ? (
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#ECFDF5] text-[#059669] border border-emerald-200">
                    Lunas
                  </span>
                ) : isWaitingVerification ? (
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-sky-100 text-sky-800 border border-sky-300">
                    Menunggu Verifikasi
                  </span>
                ) : isRejected ? (
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-100 text-rose-800 border border-rose-300">
                    Ditolak
                  </span>
                ) : isOverdue ? (
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-100 text-rose-800 border border-rose-300">
                    Menunggak
                  </span>
                ) : (
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 border border-amber-300">
                    Belum Lunas
                  </span>
                )}
              </div>

              {!profile?.nomor_kk ? (
                /* Unlinked KK Alert State */
                <div className="flex flex-col gap-3">
                  <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 flex items-start gap-3">
                    <ShieldWarning size={24} weight="duotone" className="text-amber-700 shrink-0 mt-0.5" />
                    <div className="flex flex-col gap-1">
                      <span className="text-xs font-bold text-amber-950 leading-tight">
                        Akun belum tertaut ke data KK, hubungi Pengurus RT
                      </span>
                      <p className="text-[11px] text-amber-800 leading-relaxed mt-0.5">
                        Data akun Anda belum dihubungkan dengan nomor Kartu Keluarga resmi RT {profile?.rt || "006"}. Hubungi Ketua RT untuk sinkronisasi data KK Anda.
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled
                    className="min-h-[44px] px-4 py-2 rounded-md bg-slate-100 border border-[#E2E8F0] text-slate-400 text-xs font-semibold flex items-center justify-center gap-2 cursor-not-allowed select-none"
                  >
                    <Receipt size={16} weight="duotone" className="text-slate-400" />
                    <span>Unduh Kuitansi PDF</span>
                  </button>
                </div>
              ) : unpaidBills.length > 0 ? (
                /* Unpaid / Overdue / Waiting Verification State */
                <div className="flex flex-col gap-4">
                  {/* Rejected Alert Banner */}
                  {rejectedItem && (
                    <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs flex flex-col gap-1">
                      <div className="flex items-center gap-1.5 font-bold text-rose-800">
                        <ShieldWarning size={16} weight="duotone" className="text-rose-600" />
                        <span>Bukti Pembayaran Ditolak:</span>
                      </div>
                      <p className="text-[11px] text-rose-700 italic">
                        "{rejectedItem.catatan_penolakan}"
                      </p>
                      <span className="text-[10px] text-rose-800 font-medium">
                        Silakan klik tombol "Bayar Sekarang" di bawah untuk mengunggah ulang bukti transfer yang valid.
                      </span>
                    </div>
                  )}

                  {/* Waiting Verification Status Box */}
                  {isWaitingVerification && waitingItem ? (
                    <div className="p-3.5 rounded-xl bg-sky-50 border border-sky-200 text-sky-950 flex flex-col gap-2">
                      <div className="flex items-center gap-2">
                        <Clock size={18} weight="duotone" className="text-sky-700" />
                        <span className="text-xs font-bold">Bukti Transfer Sedang Diverifikasi</span>
                      </div>
                      <p className="text-xs text-sky-800 leading-relaxed">
                        Bukti pembayaran sebesar <strong>{formatRupiah(waitingItem.total_transfer || totalTagihanMenumpuk)}</strong>{" "}
                        (Kode: <strong className="font-mono">{waitingItem.kode_unik || "—"}</strong>) telah dikirim. Menunggu persetujuan Bendahara RT.
                      </p>
                    </div>
                  ) : null}

                  {/* Total Tagihan Menumpuk & Breakdown */}
                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-slate-500">
                        Total Tagihan Menumpuk:
                      </span>
                      <span className="text-[11px] text-slate-400 font-mono">
                        KK: {profile.nomor_kk}
                      </span>
                    </div>
                    <p className="font-headline text-2xl font-bold text-slate-900 tabular-nums">
                      {formatRupiah(totalTagihanMenumpuk)}
                    </p>
                  </div>

                  {/* Breakdown List */}
                  <div className="p-3.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-xs text-slate-600 flex flex-col gap-2">
                    <span className="font-bold text-slate-800 text-[11px] uppercase tracking-wider">
                      Rincian Bulan & Denda:
                    </span>
                    <div className="flex flex-col gap-1.5 max-h-36 overflow-y-auto pr-1">
                      {unpaidBills.map((b) => {
                        const pokok = b.nominal_pokok !== undefined ? b.nominal_pokok : 20000;
                        const denda = b.denda !== undefined ? b.denda : 0;
                        const subtotal = pokok + denda;
                        const isLate = denda > 0 || (b.status || "").toLowerCase() === "menunggak";

                        return (
                          <div key={b.id} className="flex items-center justify-between text-xs py-1 border-b border-slate-200/60 last:border-0">
                            <div>
                              <span className="font-semibold text-slate-800">{b.periode}</span>
                              <span className="text-[10px] text-slate-500 block">
                                Pokok: {formatRupiah(pokok)}
                                {denda > 0 && ` + Denda: ${formatRupiah(denda)}`}
                              </span>
                            </div>
                            <div className="text-right">
                              <span className="font-bold text-slate-900 tabular-nums block">
                                {formatRupiah(subtotal)}
                              </span>
                              {isLate ? (
                                <span className="text-[10px] font-bold text-rose-600">Menunggak</span>
                              ) : (
                                <span className="text-[10px] text-amber-600 font-medium">Belum Lunas</span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Action Buttons: Bayar Sekarang or Waiting State */}
                  {isWaitingVerification ? (
                    <div className="flex flex-col gap-1.5">
                      <button
                        type="button"
                        disabled
                        className="min-h-[44px] px-4 py-2 rounded-md bg-slate-100 border border-[#E2E8F0] text-slate-400 text-xs font-semibold flex items-center justify-center gap-2 cursor-not-allowed select-none"
                      >
                        <Receipt size={16} weight="duotone" className="text-slate-400" />
                        <span>Kuitansi Aktif Setelah Diverifikasi Bendahara</span>
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-2">
                      <button
                        type="button"
                        onClick={() => setIsPayModalOpen(true)}
                        className="min-h-[44px] px-4 py-2 rounded-md bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-bold flex items-center justify-center gap-2 shadow-sm transition-colors active:scale-[0.99]"
                      >
                        <Wallet size={16} weight="bold" />
                        <span>Bayar Sekarang ({formatRupiah(totalTagihanMenumpuk)})</span>
                      </button>
                      <span className="text-[10px] text-slate-500 text-center">
                        Transfer bank / QRIS dengan kode unik 3 digit untuk verifikasi instan.
                      </span>
                    </div>
                  )}

                  {paidBills.length > 0 && (
                    <div className="pt-2 border-t border-slate-200/80 flex items-center justify-between">
                      <span className="text-[11px] text-slate-500 font-medium">
                        Riwayat Kuitansi Lunas:
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedIuranForReceipt(paidBills[0]);
                          setIsReceiptModalOpen(true);
                        }}
                        className="text-xs font-semibold text-[#0369A1] hover:underline inline-flex items-center gap-1"
                      >
                        <Receipt size={14} weight="bold" />
                        <span>Kuitansi {paidBills[0].periode}</span>
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                /* All Bills Paid (Lunas) State */
                <>
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-slate-500">
                        Periode: {latestPaid?.periode || currentPeriodName}
                      </span>
                      <span className="text-[11px] text-slate-400 font-mono">
                        KK: {profile.nomor_kk}
                      </span>
                    </div>
                    <p className="font-headline text-2xl font-bold text-emerald-700 tabular-nums">
                      {formatRupiah(latestPaid?.nominal || 20000)}
                    </p>
                  </div>

                  <div className="p-3.5 rounded-lg bg-[#ECFDF5] border border-emerald-200 text-xs text-slate-700 flex flex-col gap-2">
                    <div className="flex items-center justify-between">
                      <span>Status Iuran:</span>
                      <strong className="text-emerald-800">Lunas Semua Periode</strong>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>Metode Pembayaran:</span>
                      <strong className="text-slate-800">
                        {latestPaid?.metode_bayar || "Transfer Bank"}
                      </strong>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>Tanggal Pelunasan:</span>
                      <strong className="text-slate-800">
                        {latestPaid?.tanggal_bayar
                          ? new Date(latestPaid.tanggal_bayar).toLocaleDateString("id-ID", {
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                            })
                          : "Tercatat di Sistem"}
                      </strong>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      const itemToOpen =
                        latestPaid ||
                        (paidBills.length > 0 ? paidBills[0] : null) ||
                        (duesList.length > 0 ? duesList[0] : null) || {
                          id: "KWT-" + (profile.nomor_kk || "KK"),
                          nomor_kk: profile.nomor_kk || "3201010000000001",
                          nama_kepala_keluarga: profile.nama_lengkap || "Warga Lingkungan",
                          blok_rumah: profile.alamat_blok || `RT ${profile.rt || "006"}`,
                          periode: currentPeriodName,
                          jenis_iuran: "Iuran Kebersihan & Sampah Bulanan",
                          nominal_pokok: 20000,
                          denda: 0,
                          nominal: 20000,
                          total_bayar: 20000,
                          status: "lunas",
                          metode_bayar: "Transfer Bank",
                          tanggal_bayar: new Date().toISOString(),
                          created_at: new Date().toISOString(),
                          updated_at: new Date().toISOString(),
                        };
                      setSelectedIuranForReceipt(itemToOpen);
                      setIsReceiptModalOpen(true);
                    }}
                    className="min-h-[44px] px-4 py-2 rounded-md bg-[#059669] hover:bg-[#047857] text-white text-xs font-semibold flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer active:scale-[0.99]"
                  >
                    <Receipt size={16} weight="bold" />
                    <span>Unduh Kuitansi PDF (QR Code)</span>
                  </button>
                </>
              )}
            </section>

            {/* 3.2 Agenda & Kegiatan Warga (Read-Only) */}
            <section
              aria-labelledby="agenda-heading"
              className="bg-white border border-[#E2E8F0] rounded-xl p-6 shadow-sm flex flex-col gap-4"
            >
              <div className="flex items-center justify-between pb-3 border-b border-[#E2E8F0]">
                <div className="flex items-center gap-2">
                  <Megaphone size={20} weight="duotone" className="text-[#0369A1]" />
                  <h2 id="agenda-heading" className="font-headline text-base font-bold text-slate-900">
                    Agenda & Kegiatan Warga
                  </h2>
                </div>
                <Link
                  href="/pengumuman"
                  prefetch={true}
                  className="text-xs font-semibold text-[#0369A1] hover:underline flex items-center gap-1"
                >
                  <span>Lihat Semua</span>
                  <ArrowRight size={12} weight="bold" />
                </Link>
              </div>

              {agendaList.length === 0 ? (
                <div className="py-6 text-center text-slate-500 flex flex-col items-center justify-center gap-2">
                  <CalendarBlank size={32} weight="duotone" className="text-slate-300" />
                  <p className="text-xs font-medium text-slate-600">
                    Belum ada agenda kegiatan warga terbaru.
                  </p>
                </div>
              ) : (
                <div className="flex flex-col divide-y divide-slate-100">
                  {agendaList.map((item) => (
                    <article key={item.id} className="py-3 first:pt-0 last:pb-0 flex flex-col gap-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-[#F0F9FF] text-[#0369A1] border border-sky-200">
                          {item.kategori}
                        </span>
                        {item.tanggal_kegiatan && (
                          <span className="text-[11px] text-slate-500 flex items-center gap-1">
                            <CalendarBlank size={12} weight="bold" className="text-slate-400" />
                            <span>
                              {new Date(item.tanggal_kegiatan).toLocaleDateString("id-ID", {
                                day: "numeric",
                                month: "short",
                              })}
                            </span>
                          </span>
                        )}
                      </div>

                      <h3 className="font-headline text-sm font-bold text-slate-900 leading-snug">
                        {item.judul}
                      </h3>

                      {item.lokasi_kegiatan && (
                        <div className="flex items-center gap-1 text-[11px] text-slate-500">
                          <MapPin size={12} weight="fill" className="text-rose-500 shrink-0" />
                          <span className="truncate">{item.lokasi_kegiatan}</span>
                        </div>
                      )}

                      <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                        {item.isi}
                      </p>
                    </article>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Right Column: My Letters Queue (8 cols) */}
          <section
            aria-labelledby="letters-heading"
            className="lg:col-span-8 bg-white border border-[#E2E8F0] rounded-xl p-6 shadow-sm flex flex-col gap-4"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#E2E8F0]">
              <div className="flex items-center gap-2">
                <Clock size={20} weight="duotone" className="text-[#0369A1]" />
                <h2 id="letters-heading" className="font-headline text-base font-bold text-slate-900">
                  Lacak Permohonan Surat Anda ({mySuratList.length})
                </h2>
              </div>
              <button
                type="button"
                onClick={fetchWargaData}
                title="Segarkan riwayat surat"
                className="text-slate-400 hover:text-[#0369A1] p-1 transition-colors"
              >
                <ArrowsClockwise size={18} weight="bold" className={isLoading ? "animate-spin" : ""} />
              </button>
            </div>

            {isLoading ? (
              <div className="py-8 text-center text-slate-400 text-xs">
                Memuat riwayat permohonan surat...
              </div>
            ) : mySuratList.length === 0 ? (
              <div className="py-8 text-center flex flex-col items-center justify-center gap-2">
                <Clock size={36} weight="duotone" className="text-slate-300" />
                <p className="font-semibold text-sm text-slate-800">
                  Belum Ada Permohonan Surat
                </p>
                <p className="text-xs text-slate-500 max-w-sm">
                  Anda belum pernah mengajukan surat pengantar. Klik tombol "Ajukan Surat Pengantar" di atas jika membutuhkan surat pengantar resmi.
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {mySuratList.map((item) => (
                  <article
                    key={item.id}
                    className="p-4 rounded-xl border border-[#E2E8F0] hover:border-sky-300 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white"
                  >
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs font-bold text-slate-500">
                          {item.nomor_surat || "DRAFT PERMOHONAN"}
                        </span>
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                            item.status === "disetujui_rt" || item.status === "selesai"
                              ? "bg-[#ECFDF5] text-[#059669] border border-emerald-200"
                              : "bg-amber-100 text-amber-800 border border-amber-300"
                          }`}
                        >
                          {item.status === "disetujui_rt" || item.status === "selesai"
                            ? "Selesai & Sah Ber-QR"
                            : "Menunggu TTD RT"}
                        </span>
                        <span className="text-xs text-slate-400">
                          {new Date(item.created_at).toLocaleDateString("id-ID")}
                        </span>
                      </div>

                      <h3 className="font-headline font-semibold text-sm text-slate-900 mt-0.5">
                        {item.jenis_surat}
                      </h3>
                      <p className="font-body text-xs text-slate-500">
                        Keperluan: {item.keperluan}
                      </p>
                    </div>

                    <div className="self-end sm:self-center shrink-0">
                      <Link
                        href={`/surat/${item.id}/cetak`}
                        prefetch={true}
                        className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-1.5 rounded-md bg-white border border-[#E2E8F0] text-[#0369A1] hover:bg-[#F0F9FF] text-xs font-semibold transition-colors"
                      >
                        <Printer size={16} weight="bold" />
                        <span>Lihat & Cetak PDF</span>
                      </Link>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      </main>

      {/* Grounded Footer */}
      <footer className="w-full bg-white border-t border-[#E2E8F0] py-4 px-4 text-center text-xs text-slate-500 select-none">
        <p>
          © 2026 Lingkungan LIMAN PINTAR — Dikembangkan & Dirancang oleh Programmer:{" "}
          <strong className="text-slate-800 font-semibold">Ovada Dharma Yudha</strong>
        </p>
      </footer>

      {/* Modal Ajukan Surat */}
      <ModalAjukanSurat
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSubmitSuccess={(newSurat) => {
          if (newSurat) {
            setMySuratList((prev) => [newSurat, ...prev]);
          } else {
            fetchWargaData();
          }
        }}
      />

      {/* Modal Kuitansi Pembayaran */}
      {isReceiptModalOpen && (
        <KuitansiModal
          isOpen={isReceiptModalOpen}
          onClose={() => {
            setIsReceiptModalOpen(false);
            setSelectedIuranForReceipt(null);
          }}
          iuran={selectedIuranForReceipt || latestPaid || (paidBills.length > 0 ? paidBills[0] : (duesList.length > 0 ? duesList[0] : null))}
          rt={profile?.rt || "006"}
          rw={profile?.rw || "003"}
          nik={profile?.nik || null}
          availableIuranList={paidBills}
        />
      )}

      {/* Modal Bayar Iuran Sampah */}
      <ModalBayarIuranSampah
        isOpen={isPayModalOpen}
        onClose={() => setIsPayModalOpen(false)}
        unpaidBills={unpaidBills}
        nomorKK={profile?.nomor_kk || ""}
        defaultNama={profile?.nama_lengkap || ""}
        userId={user?.id || ""}
        onSuccess={(updatedInfo) => {
          if (updatedInfo?.iuranIds?.length) {
            const nowIso = new Date().toISOString();
            setDuesList((prev) =>
              prev.map((d) =>
                updatedInfo.iuranIds.includes(d.id)
                  ? {
                      ...d,
                      status: "menunggu_verifikasi",
                      metode_bayar: updatedInfo.metodeBayar,
                      total_transfer: updatedInfo.totalTransfer,
                      updated_at: nowIso,
                    }
                  : d
              )
            );
          } else {
            fetchWargaData();
          }
        }}
      />

      {/* Modal Ubah Kata Sandi Warga */}
      <ModalUbahPassword
        isOpen={isPasswordModalOpen}
        onClose={() => setIsPasswordModalOpen(false)}
      />

      {/* Pop-up Pengumuman & Agenda Terbaru */}
      <AnnouncementPopup />
    </div>
  );
}
