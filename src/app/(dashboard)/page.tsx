"use client";

import React, { useState, useEffect, useCallback } from "react";
import { SiLiman } from "@/components/ui/SiLiman";
import Link from "next/link";
import {
  FilePlus,
  HouseLine,
  Wallet,
  Clock,
  CheckCircle,
  Printer,
  CaretRight,
  Megaphone,
  Plus,
  ArrowsClockwise,
} from "@/components/ui/icons";
import dynamic from "next/dynamic";
import { formatRupiah } from "@/lib/utils";

// Lazy-loaded heavy modals for code-splitting
const ModalAjukanSurat = dynamic(
  () => import("@/components/modals/ModalAjukanSurat").then((m) => m.ModalAjukanSurat),
  { ssr: false }
);
const ModalTambahKK = dynamic(
  () => import("@/components/modals/ModalTambahKK").then((m) => m.ModalTambahKK),
  { ssr: false }
);

import { createClient } from "@/lib/supabase/client";
import { fetchWithMemoryCache } from "@/lib/cache";
import type { SuratPengantar, Pengumuman, KasLingkungan } from "@/types/database";
import { useCurrentUser } from "@/lib/hooks/useCurrentUser";
import { canApproveSurat, canSeeDataWarga } from "@/lib/auth/roles";

export default function DashboardPage() {
  const { profile } = useCurrentUser();
  const [isModalSuratOpen, setIsModalSuratOpen] = useState(false);
  const [isModalKKOpen, setIsModalKKOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  // Real Database Metrics State
  const [totalKK, setTotalKK] = useState(0);
  const [saldoKas, setSaldoKas] = useState(0);
  const [suratDiprosesCount, setSuratDiprosesCount] = useState(0);
  const [aduanSelesaiPercent, setAduanSelesaiPercent] = useState("100%");
  const [aduanRatio, setAduanRatio] = useState("0 Laporan");

  // Real Queues & Panels
  const [lettersQueue, setLettersQueue] = useState<SuratPengantar[]>([]);
  const [agendas, setAgendas] = useState<Pengumuman[]>([]);
  const [recentKas, setRecentKas] = useState<KasLingkungan[]>([]);

  const fetchDashboardData = useCallback(async () => {
    setIsLoading(true);
    try {
      const supabase = createClient();

      // Parallel data fetching via Promise.all (optimized 1 roundtrip)
      const [
        countKKRes,
        kasDataRes,
        countSuratRes,
        allAduanRes,
        suratListRes,
        pengumumanList,
        kasListRes,
      ] = await Promise.all([
        // 1. Total Kartu Keluarga
        supabase
          .from("kartu_keluarga")
          .select("*", { count: "exact", head: true }),

        // 2. Saldo Kas Lingkungan (Inflow - Outflow)
        supabase
          .from("kas_lingkungan")
          .select("tipe, nominal"),

        // 3. Pending Surat Pengantar Count
        supabase
          .from("surat_pengantar")
          .select("*", { count: "exact", head: true })
          .eq("status", "menunggu_rt"),

        // 4. Aduan Warga Stats
        supabase
          .from("aduan_warga")
          .select("status"),

        // 5. Antrean Surat Pengantar (Specific columns only, limit 5)
        supabase
          .from("surat_pengantar")
          .select("id, nomor_surat, keperluan, jenis_surat, status, created_at, nama_pemohon, nik_pemohon")
          .order("created_at", { ascending: false })
          .limit(5),

        // 6. Agenda & Pengumuman Warga (Memory cached SWR 45s)
        fetchWithMemoryCache("dashboard_agendas", async () => {
          const { data } = await supabase
            .from("pengumuman")
            .select("id, judul, isi, kategori, prioritas, tanggal_kegiatan, lokasi_kegiatan, created_at")
            .eq("is_published", true)
            .order("created_at", { ascending: false })
            .limit(3);
          return (data as unknown as Pengumuman[]) || [];
        }, 45),

        // 7. Recent Kas Transactions (Specific columns only, limit 3)
        supabase
          .from("kas_lingkungan")
          .select("id, tanggal, keterangan, nominal, tipe, kategori")
          .order("tanggal", { ascending: false })
          .limit(3),
      ]);

      // Set KK Count
      setTotalKK(countKKRes.count || 0);

      // Set Kas Balance
      if (kasDataRes.data) {
        const totalMasuk = kasDataRes.data
          .filter((k) => k.tipe === "masuk")
          .reduce((sum, k) => sum + Number(k.nominal), 0);
        const totalKeluar = kasDataRes.data
          .filter((k) => k.tipe === "keluar")
          .reduce((sum, k) => sum + Number(k.nominal), 0);
        setSaldoKas(totalMasuk - totalKeluar);
      }

      // Set Pending Letters
      setSuratDiprosesCount(countSuratRes.count || 0);

      // Set Aduan Stats
      if (allAduanRes.data && allAduanRes.data.length > 0) {
        const selesaiCount = allAduanRes.data.filter((a) => a.status === "selesai").length;
        const pct = Math.round((selesaiCount / allAduanRes.data.length) * 100);
        setAduanSelesaiPercent(`${pct}% Tuntas`);
        setAduanRatio(`${selesaiCount} dari ${allAduanRes.data.length} Laporan`);
      } else {
        setAduanSelesaiPercent("0 Laporan");
        setAduanRatio("Belum Ada Aduan");
      }

      // Set Queues and Panels
      setLettersQueue((suratListRes.data as unknown as SuratPengantar[]) || []);
      setAgendas(pengumumanList || []);
      setRecentKas((kasListRes.data as unknown as KasLingkungan[]) || []);
    } catch (err) {
      console.warn("Gagal memuat data dashboard:", err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboardData();
  }, [fetchDashboardData]);

  const handleApprove = async (id: string) => {
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("surat_pengantar")
        .update({
          status: "disetujui_rt",
          approved_at: new Date().toISOString(),
        })
        .eq("id", id);

      if (error) throw error;
      fetchDashboardData();
    } catch (err) {
      console.error("Gagal menyetujui surat:", err);
    }
  };

  const kpis = [
    {
      title: "Total Kepala Keluarga",
      value: `${totalKK} KK`,
      badge: totalKK > 0 ? "Data Terdaftar" : "Belum Ada KK",
      badgeType: "mint" as const,
      icon: HouseLine,
    },
    {
      title: "Saldo Kas Lingkungan",
      value: formatRupiah(saldoKas),
      badge: "Transparan & Terbuka",
      badgeType: "primary" as const,
      icon: Wallet,
    },
    {
      title: "Surat Pengantar Diproses",
      value: `${suratDiprosesCount} Pengajuan`,
      badge: suratDiprosesCount > 0 ? "Menunggu TTD RT" : "Antrean Bersih",
      badgeType: suratDiprosesCount > 0 ? ("sunshine" as const) : ("mint" as const),
      icon: Clock,
    },
    {
      title: "Aduan Warga Selesai",
      value: aduanSelesaiPercent,
      badge: aduanRatio,
      badgeType: "mint" as const,
      icon: CheckCircle,
    },
  ];

  return (
    <div className="flex flex-col gap-6 lg:gap-8">
      {/* 1. Welcome & Quick-Action Hero Banner */}
      <section
        aria-labelledby="hero-heading"
        className="bg-white border border-border-primary border-t-[3px] border-t-logo-sky rounded-lg p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6"
      >
        <div className="flex items-center gap-4">
          <span className="hidden sm:block shrink-0"><SiLiman pose="sapa" width={88} /></span>
          <div className="flex flex-col gap-1 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center px-3 py-1 rounded-badge bg-primary-container text-on-primary-container font-label text-xs font-semibold">
                Portal Pengurus RT / RW
              </span>
              <span className="font-label text-xs font-medium text-on-surface-secondary">
                Sistem Pelayanan Terpadu LIMAN PINTAR
              </span>
            </div>

            <h1
              id="hero-heading"
              className="font-headline text-2xl sm:text-headline-lg font-bold text-on-surface"
            >
              Dashboard Utama & Pelayanan Warga
            </h1>
            <p className="font-body text-body-md text-on-surface-secondary">
              Pantau permohonan surat pengantar ber-QR Code, akuntabilitas buku kas umum, dan data kependudukan secara terpadu.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2.5 w-full lg:w-auto">
          <div className="flex items-center gap-2.5 w-full sm:w-auto">
            <button
              type="button"
              onClick={fetchDashboardData}
              title="Muat ulang data"
              className="inline-flex items-center justify-center w-11 h-11 rounded-md bg-white border border-border-primary text-on-surface-secondary hover:text-primary transition-colors shrink-0"
            >
              <ArrowsClockwise size={18} weight="bold" className={isLoading ? "animate-spin" : ""} />
            </button>

            <button
              type="button"
              onClick={() => setIsModalSuratOpen(true)}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded bg-primary text-on-primary hover:bg-logo-sky font-label text-sm font-semibold transition-colors whitespace-nowrap"
            >
              <FilePlus size={18} weight="bold" className="shrink-0" />
              <span>Buat Surat Pengantar</span>
            </button>
          </div>

          {canSeeDataWarga(profile?.role) && (
          <button
            type="button"
            onClick={() => setIsModalKKOpen(true)}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded bg-mint-container text-mint-text border border-logo-mint/30 hover:bg-mint-container/80 font-label text-sm font-semibold transition-colors whitespace-nowrap"
          >
            <Plus size={18} weight="bold" className="shrink-0" />
            <span>Tambah KK Baru</span>
          </button>
          )}
        </div>
      </section>

      {/* 2. Four Key Performance Indicators (KPIs) */}
      <section aria-labelledby="kpi-heading" className="flex flex-col gap-4">
        <h2 id="kpi-heading" className="sr-only">
          Statistik Utama Lingkungan
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {kpis.map((kpi, idx) => {
            const Icon = kpi.icon;
            const iconColor =
              kpi.badgeType === "mint"
                ? "text-brand-green-dark"
                : kpi.badgeType === "sunshine"
                ? "text-brand-amber-dark"
                : "text-brand-blue-press";

            return (
              <article
                key={idx}
                className="bg-white border border-border-primary rounded-xl p-5 flex flex-col justify-between gap-3 hover:border-primary-highlight transition-colors"
              >
                <header className="flex items-center justify-between">
                  <span className="font-label text-sm font-semibold text-on-surface-secondary">
                    {kpi.title}
                  </span>
                  <span className="inline-flex items-center justify-center bg-page-bg border border-border-primary rounded-xl p-2.5">
                    <Icon size={26} weight="duotone" className={iconColor} aria-hidden />
                  </span>
                </header>

                <div>
                  <p className="font-headline text-xl sm:text-headline-md font-bold text-on-surface tabular-nums">
                    {isLoading ? "..." : kpi.value}
                  </p>
                </div>

                <div>
                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-badge font-label text-xs font-semibold ${
                      kpi.badgeType === "sunshine"
                        ? "bg-sunshine-container text-sunshine-text border border-sunshine-accent/20"
                        : kpi.badgeType === "mint"
                        ? "bg-mint-container text-mint-text border border-logo-mint/20"
                        : "bg-primary-container text-on-primary-container border border-primary/20"
                    }`}
                  >
                    {kpi.badge}
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* 3. Main Split (8 cols Left + 4 cols Right) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left Column (8 cols): Antrean Surat Pengantar */}
        <section
          aria-labelledby="table-heading"
          className="xl:col-span-8 flex flex-col gap-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2
                id="table-heading"
                className="font-headline text-lg sm:text-headline-md font-bold text-on-surface"
              >
                Antrean Surat Pengantar & Administrasi
              </h2>
              <p className="font-body text-xs sm:text-body-md text-on-surface-secondary">
                Daftar permohonan surat warga yang memerlukan verifikasi tanda tangan digital RT
              </p>
            </div>
            {canSeeDataWarga(profile?.role) && (
            <Link
              href="/surat"
              prefetch={true}
              className="inline-flex items-center gap-1 min-h-[44px] text-label text-brand-blue-press hover:text-brand-blue-press"
            >
              <span>Lihat Semua Arsip</span>
              <CaretRight size={16} weight="bold" />
            </Link>
            )}
          </div>

          {/* Cards Table Container */}
          <div className="bg-white border border-border-primary rounded-xl overflow-hidden divide-y divide-border-primary">
            {isLoading ? (
              <div className="p-8 text-center text-on-surface-secondary text-sm">
                Memuat antrean surat pengantar...
              </div>
            ) : lettersQueue.length === 0 ? (
              <div className="p-8 text-center flex flex-col items-center justify-center gap-2">
                <Clock size={40} weight="duotone" className="text-on-surface-secondary/40" />
                <p className="font-headline font-semibold text-base text-on-surface">
                  Belum Ada Antrean Surat
                </p>
                <p className="font-body text-xs text-on-surface-secondary max-w-sm">
                  Saat ini tidak ada permohonan surat pengantar dari warga yang menunggu verifikasi.
                </p>
              </div>
            ) : (
              lettersQueue.map((item) => (
                <div
                  key={item.id}
                  className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-surface-snow transition-colors"
                >
                  <div className="flex items-start gap-3">
                    <span
                      className={`inline-flex items-center justify-center w-10 h-10 rounded-xl border shrink-0 mt-0.5 ${
                        item.status === "menunggu_rt"
                          ? "bg-sunshine-container text-sunshine-text border-sunshine-accent/20"
                          : "bg-mint-container text-mint-text border-logo-mint/20"
                      }`}
                    >
                      <Clock size={20} weight="duotone" />
                    </span>

                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs font-bold text-on-surface-secondary">
                          {item.nomor_surat || "DRAFT"}
                        </span>
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-badge text-xs font-semibold ${
                            item.status === "menunggu_rt"
                              ? "bg-sunshine-container text-sunshine-text border border-sunshine-accent/20"
                              : "bg-mint-container text-mint-text border border-logo-mint/20"
                          }`}
                        >
                          {item.status === "menunggu_rt" ? "Menunggu TTD RT" : "Disetujui RT"}
                        </span>
                        <span className="text-xs text-on-surface-secondary">
                          {new Date(item.created_at).toLocaleDateString("id-ID")}
                        </span>
                      </div>

                      <h3 className="font-headline font-semibold text-base text-on-surface mt-1">
                        {item.jenis_surat}
                      </h3>
                      <p className="font-body text-xs sm:text-sm text-on-surface-secondary">
                        Pemohon: <strong className="text-on-surface">{item.nama_pemohon}</strong>
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                    <Link
                      href={`/surat/${item.id}/cetak`}
                      prefetch={true}
                      className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-1.5 rounded-md bg-white border border-border-primary text-on-surface hover:border-primary-highlight font-label text-xs font-semibold transition-colors"
                    >
                      <Printer size={16} weight="bold" className="text-on-surface-secondary" />
                      <span>Pratinjau Kop A4</span>
                    </Link>

                    {item.status === "menunggu_rt" && canApproveSurat(profile?.role) && (
                      <button
                        type="button"
                        onClick={() => handleApprove(item.id)}
                        className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-1.5 rounded-md bg-primary text-on-primary hover:bg-logo-sky font-label text-xs font-semibold transition-colors"
                      >
                        <CheckCircle size={16} weight="bold" />
                        <span>Setujui</span>
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Right Column (4 cols): Agenda & Kas Lingkungan */}
        <div className="xl:col-span-4 flex flex-col gap-6">
          {/* Agenda Warga Card */}
          <section
            aria-labelledby="agenda-heading"
            className="bg-white border border-border-primary rounded-xl p-5 flex flex-col gap-4"
          >
            <div className="flex items-center justify-between pb-3 border-b border-border-primary">
              <div className="flex items-center gap-2">
                <Megaphone size={20} weight="duotone" className="text-primary" />
                <h3 id="agenda-heading" className="font-headline text-base font-bold text-on-surface">
                  Agenda & Kegiatan Warga
                </h3>
              </div>
              <Link href="/pengumuman" prefetch={true} className="inline-flex items-center min-h-[44px] px-1 text-label text-brand-blue-press hover:underline">
                Buka Papan
              </Link>
            </div>

            <div className="flex flex-col gap-3">
              {agendas.length === 0 ? (
                <div className="py-6 text-center text-on-surface-secondary text-xs">
                  Belum ada agenda kegiatan mendatang.
                </div>
              ) : (
                agendas.map((ag) => (
                  <div
                    key={ag.id}
                    className="p-3 rounded-lg bg-surface-snow border border-border-primary flex flex-col gap-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="px-2 py-0.5 rounded-badge bg-sunshine-container text-sunshine-text font-label text-xs font-bold">
                        {ag.kategori}
                      </span>
                      <span className="text-xs text-on-surface-secondary">
                        {ag.tanggal_kegiatan
                          ? new Date(ag.tanggal_kegiatan).toLocaleDateString("id-ID")
                          : new Date(ag.created_at).toLocaleDateString("id-ID")}
                      </span>
                    </div>
                    <h4 className="font-headline font-semibold text-sm text-on-surface">
                      {ag.judul}
                    </h4>
                    <p className="font-body text-xs text-on-surface-secondary line-clamp-2">
                      {ag.isi}
                    </p>
                  </div>
                ))
              )}
            </div>
          </section>

          {/* Kas Mini Ledger */}
          <section
            aria-labelledby="kas-heading"
            className="bg-white border border-border-primary rounded-xl p-5 flex flex-col gap-3"
          >
            <div className="flex items-center justify-between pb-3 border-b border-border-primary">
              <div className="flex items-center gap-2">
                <Wallet size={20} weight="duotone" className="text-brand-green-dark" />
                <h3 id="kas-heading" className="font-headline text-base font-bold text-on-surface">
                  Arus Kas Lingkungan
                </h3>
              </div>
              <Link href="/kas" prefetch={true} className="inline-flex items-center min-h-[44px] px-1 text-label text-brand-blue-press hover:underline">
                Rincian
              </Link>
            </div>

            <div className="flex flex-col gap-2.5 text-xs">
              {recentKas.length === 0 ? (
                <div className="py-4 text-center text-on-surface-secondary text-xs">
                  Belum ada mutasi kas lingkungan tercatat.
                </div>
              ) : (
                recentKas.map((k) => (
                  <div
                    key={k.id}
                    className="flex items-center justify-between py-1.5 border-b border-border-hairline last:border-b-0"
                  >
                    <div className="flex flex-col truncate max-w-[200px]">
                      <span className="text-on-surface font-medium truncate">{k.keterangan}</span>
                      <span className="text-on-surface-secondary text-xs">{k.kategori}</span>
                    </div>
                    <span
                      className={`font-semibold tabular-nums shrink-0 ${
                        k.tipe === "masuk" ? "text-mint-text" : "text-expense-text"
                      }`}
                    >
                      {k.tipe === "masuk" ? "+" : "-"}
                      {formatRupiah(k.nominal)}
                    </span>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      </div>

      {/* Modals */}
      <ModalAjukanSurat
        isOpen={isModalSuratOpen}
        onClose={() => setIsModalSuratOpen(false)}
        onSubmitSuccess={fetchDashboardData}
      />
      <ModalTambahKK
        isOpen={isModalKKOpen}
        onClose={() => setIsModalKKOpen(false)}
        onSubmitSuccess={fetchDashboardData}
      />
    </div>
  );
}
