"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  UsersThree,
  UserPlus,
  MagnifyingGlass,
  Funnel,
  ShieldCheck,
  CaretRight,
  ArrowsClockwise,
} from "@/components/ui/icons";
import dynamic from "next/dynamic";

// Lazy-loaded heavy modal for code-splitting
const ModalTambahKK = dynamic(
  () => import("@/components/modals/ModalTambahKK").then((m) => m.ModalTambahKK),
  { ssr: false }
);

import { createClient } from "@/lib/supabase/client";
import type { KartuKeluarga } from "@/types/database";

export default function WargaPage() {
  const [searchTerm, setSearchTerm] = useState("");
  const [filterType, setFilterType] = useState<string>("semua");
  const [isModalKKOpen, setIsModalKKOpen] = useState(false);
  const [kkList, setKkList] = useState<KartuKeluarga[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const fetchKkData = useCallback(async () => {
    setIsLoading(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("kartu_keluarga")
        .select(`
          nomor_kk, kepala_keluarga, alamat, rt, rw, status_hunian, scan_kk_url, created_at,
          warga (id)
        `)
        .order("created_at", { ascending: false })
        .limit(50);

      if (error) throw error;

      if (data) {
        const formatted: KartuKeluarga[] = data.map((item: any) => ({
          ...item,
          jumlah_anggota: item.warga ? item.warga.length : 0,
        }));
        setKkList(formatted);
      }
    } catch (err) {
      console.warn("Gagal mengambil data KK:", err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchKkData();
  }, [fetchKkData]);

  const filtered = kkList.filter((item) => {
    const matchesSearch =
      item.kepala_keluarga.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.alamat.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.nomor_kk.includes(searchTerm);

    if (filterType === "semua") return matchesSearch;
    return matchesSearch && item.status_hunian.toLowerCase() === filterType.toLowerCase();
  });

  return (
    <div className="flex flex-col gap-6 lg:gap-8">
      {/* 1. Page Header & Primary Actions */}
      <section
        aria-labelledby="page-heading"
        className="bg-white border border-border-primary border-t-[3px] border-t-logo-sky rounded-xl p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4"
      >
        <div className="flex flex-col gap-1 max-w-2xl">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center px-3 py-1 rounded-badge bg-primary-container text-on-primary-container font-label text-xs font-semibold">
              Kependudukan Lingkungan
            </span>
            <span className="font-label text-xs font-medium text-on-surface-secondary">
              Basis Data Resmi RT/RW
            </span>
          </div>

          <h1
            id="page-heading"
            className="font-headline text-2xl sm:text-headline-lg font-bold text-on-surface"
          >
            Data Warga & Kartu Keluarga (KK)
          </h1>
          <p className="font-body text-body-md text-on-surface-secondary">
            Pengelolaan buku induk kependudukan lingkungan, verifikasi nomor KK, dan perlindungan privasi data keluarga.
          </p>
        </div>

        <div className="flex items-center gap-2.5 w-full lg:w-auto">
          <button
            type="button"
            onClick={fetchKkData}
            title="Muat ulang data"
            className="inline-flex items-center justify-center w-11 h-11 rounded-md bg-white border border-border-primary text-on-surface-secondary hover:text-primary transition-colors shrink-0"
          >
            <ArrowsClockwise size={18} weight="bold" className={isLoading ? "animate-spin" : ""} />
          </button>

          <button
            type="button"
            onClick={() => setIsModalKKOpen(true)}
            className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded bg-primary text-on-primary hover:bg-logo-sky font-label text-sm font-semibold transition-colors whitespace-nowrap"
          >
            <UserPlus size={18} weight="bold" className="shrink-0" />
            <span>Tambah KK Baru</span>
          </button>
        </div>
      </section>

      {/* 2. Search & Filter Bar */}
      <div className="bg-white border border-border-primary rounded-xl p-4 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="relative flex-1 lg:max-w-md w-full">
          <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-on-surface-secondary">
            <MagnifyingGlass size={16} weight="bold" />
          </span>
          <input
            type="search"
            placeholder="Cari nama KK atau nomor..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full min-h-[52px] pl-10 pr-4 rounded-md bg-white border border-border-input font-body text-base text-on-surface placeholder:text-on-surface-secondary focus:border-brand-amber focus:outline-none focus:ring-[3px] focus:ring-brand-amber"
          />
        </div>

        <div className="w-full lg:w-auto min-w-0">
          <span className="block text-xs font-medium text-slate-500 mb-2 flex items-center gap-1.5">
            <Funnel size={14} weight="bold" />
            Status Hunian:
          </span>
          <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
            {(["semua", "tetap", "kontrak", "kos"] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setFilterType(t)}
                className={`shrink-0 min-h-[44px] px-3.5 py-1.5 rounded-badge font-label text-xs font-semibold transition-all capitalize whitespace-nowrap ${
                  filterType === t
                    ? "bg-primary text-on-primary"
                    : "bg-surface-snow text-on-surface-secondary hover:text-on-surface border border-border-hairline"
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 3. KK Grid Cards */}
      <section aria-labelledby="kk-list-heading" className="flex flex-col gap-4">
        <h2 id="kk-list-heading" className="sr-only">
          Daftar Kartu Keluarga
        </h2>

        {isLoading ? (
          <div className="p-12 text-center text-on-surface-secondary text-sm bg-white rounded-xl border border-border-primary">
            Memuat data kependudukan Kartu Keluarga...
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center flex flex-col items-center justify-center gap-3 bg-white rounded-xl border border-border-primary">
            <UsersThree size={48} weight="duotone" className="text-on-surface-secondary/40" />
            <h3 className="font-headline font-bold text-lg text-on-surface">
              Belum Ada Data Kartu Keluarga
            </h3>
            <p className="font-body text-xs sm:text-sm text-on-surface-secondary max-w-sm">
              {searchTerm || filterType !== "semua"
                ? "Tidak ada Kartu Keluarga yang cocok dengan filter atau pencarian Anda."
                : "Belum ada data Kartu Keluarga terdaftar di RT/RW ini. Klik 'Tambah KK Baru' untuk mendaftarkan keluarga."}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filtered.map((kk) => (
              <article
                key={kk.nomor_kk}
                className="bg-white border border-border-primary rounded-xl p-5 hover:border-primary-highlight transition-all flex flex-col justify-between gap-4"
              >
                <div className="flex flex-col gap-3">
                  <div className="flex items-start justify-between gap-2">
                    <span className="inline-flex items-center px-2.5 py-1 rounded-badge font-mono text-xs font-bold bg-primary-container text-brand-blue-press">
                      {kk.nomor_kk}
                    </span>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-badge font-label text-xs font-bold ${
                          (kk.status_keaktifan || "aktif") === "aktif"
                            ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                            : (kk.status_keaktifan || "aktif") === "pindah"
                            ? "bg-amber-100 text-amber-800 border border-amber-300"
                            : "bg-slate-200 text-slate-700 border border-slate-300"
                        }`}
                      >
                        {kk.status_keaktifan || "aktif"}
                      </span>
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-badge font-label text-xs font-semibold capitalize ${
                          kk.status_hunian.toLowerCase() === "tetap"
                            ? "bg-mint-container text-mint-text border border-logo-mint/20"
                            : "bg-sunshine-container text-sunshine-text border border-sunshine-accent/20"
                        }`}
                      >
                        {kk.status_hunian}
                      </span>
                    </div>
                  </div>

                  <div>
                    <h3 className="font-headline text-base font-bold text-on-surface">
                      {kk.kepala_keluarga}
                    </h3>
                    <p className="font-body text-xs text-on-surface-secondary mt-0.5">
                      {kk.alamat} • RT {kk.rt} / RW {kk.rw}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-2 p-2.5 rounded-md bg-surface-snow border border-border-primary text-xs">
                    <div>
                      <span className="text-on-surface-secondary block text-xs">Anggota</span>
                      <strong className="text-on-surface font-semibold">
                        {kk.jumlah_anggota ?? 0} Jiwa
                      </strong>
                    </div>
                    <div>
                      <span className="text-on-surface-secondary block text-xs">Wilayah</span>
                      <strong className="text-on-surface font-semibold">
                        RT {kk.rt} / RW {kk.rw}
                      </strong>
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-border-primary flex items-center justify-between">
                  <span className="font-label text-xs text-on-surface-secondary flex items-center gap-1">
                    <ShieldCheck size={16} weight="duotone" className="text-logo-mint" />
                    Terverifikasi
                  </span>

                  <Link
                    href={`/warga/${kk.nomor_kk}`}
                    prefetch={true}
                    className="inline-flex items-center gap-1 min-h-[44px] text-label text-brand-blue-press hover:text-brand-blue-press"
                  >
                    <span>Detail Anggota</span>
                    <CaretRight size={16} weight="bold" />
                  </Link>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Modal Tambah KK */}
      <ModalTambahKK
        isOpen={isModalKKOpen}
        onClose={() => setIsModalKKOpen(false)}
        onSubmitSuccess={(newKK) => {
          if (newKK) {
            setKkList((prev) => [newKK, ...prev]);
          } else {
            fetchKkData();
          }
        }}
      />
    </div>
  );
}
