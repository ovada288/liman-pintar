"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  FileText,
  FilePlus,
  Printer,
  MagnifyingGlass,
  Funnel,
  Check,
  ArrowsClockwise,
  WhatsappLogo,
} from "@phosphor-icons/react";
import dynamic from "next/dynamic";
import { formatWhatsAppUrl } from "@/lib/utils";

// Lazy-loaded heavy modal for code-splitting
const ModalAjukanSurat = dynamic(
  () => import("@/components/modals/ModalAjukanSurat").then((m) => m.ModalAjukanSurat),
  { ssr: false }
);

import { createClient } from "@/lib/supabase/client";
import type { SuratPengantar } from "@/types/database";

export default function SuratPage() {
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [searchTerm, setSearchTerm] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [suratList, setSuratList] = useState<SuratPengantar[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [approvingId, setApprovingId] = useState<string | null>(null);

  const fetchSuratData = useCallback(async () => {
    setIsLoading(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("surat_pengantar")
        .select("id, user_id, nomor_surat, jenis_surat, keperluan, status, approved_at, rejection_reason, created_at, updated_at, nama_pemohon, nik_pemohon, nomor_kk, rt, rw, qr_code_url")
        .order("created_at", { ascending: false })
        .limit(50);

      if (error) throw error;
      setSuratList((data as unknown as SuratPengantar[]) || []);
    } catch (err) {
      console.warn("Gagal memuat data surat pengantar:", err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSuratData();
  }, [fetchSuratData]);

  const handleApprove = async (id: string) => {
    if (approvingId) return;
    setApprovingId(id);
    const nowIso = new Date().toISOString();

    // Optimistic immediate UI update
    setSuratList((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, status: "disetujui_rt", approved_at: nowIso } : item
      )
    );

    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("surat_pengantar")
        .update({
          status: "disetujui_rt",
          approved_at: nowIso,
        })
        .eq("id", id)
        .select("id, user_id, nomor_surat, jenis_surat, keperluan, status, approved_at, rejection_reason, created_at, updated_at, nama_pemohon, nik_pemohon, nomor_kk, rt, rw, qr_code_url")
        .single();

      if (error) throw error;
      if (data) {
        setSuratList((prev) =>
          prev.map((item) => (item.id === id ? (data as unknown as SuratPengantar) : item))
        );
      }
    } catch (err) {
      console.error("Gagal menyetujui surat:", err);
      // Rollback on failure
      fetchSuratData();
    } finally {
      setApprovingId(null);
    }
  };

  const filteredSurat = suratList.filter((item) => {
    const matchesSearch =
      item.nama_pemohon.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.jenis_surat.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (item.nomor_surat && item.nomor_surat.toLowerCase().includes(searchTerm.toLowerCase()));

    if (filterStatus === "all") return matchesSearch;
    return matchesSearch && item.status === filterStatus;
  });

  return (
    <div className="flex flex-col gap-6 lg:gap-8">
      {/* 1. Page Header & Primary Action */}
      <section
        aria-labelledby="page-heading"
        className="bg-white border border-[#E2E8F0] border-t-[3px] border-t-logo-sky rounded-xl p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4"
      >
        <div className="flex items-center gap-4">
          <img
            src="/mascot/mbak-sari.png"
            alt="Maskot Mbak Sari - Layanan Surat"
            className="hidden sm:block h-[72px] lg:h-[92px] w-auto object-contain drop-shadow-sm select-none pointer-events-none animate-mascot shrink-0"
          />
          <div className="flex flex-col gap-1 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center px-3 py-1 rounded-full bg-primary-container text-on-primary-container font-label text-xs font-semibold">
                Layanan Administrasi Digital
              </span>
              <span className="font-label text-xs font-medium text-on-surface-secondary">
                Verifikasi & TTD Digital Resmi RT
              </span>
            </div>

            <h1
              id="page-heading"
              className="font-headline text-2xl sm:text-headline-lg font-bold text-on-surface"
            >
              Layanan Surat Pengantar & Approval
            </h1>
            <p className="font-body text-body-md text-on-surface-secondary">
              Pusat verifikasi permohonan surat warga, penerbitan tanda tangan digital berbasis QR Code, dan pratinjau cetak kop resmi A4.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 w-full lg:w-auto">
          <button
            type="button"
            onClick={fetchSuratData}
            title="Muat ulang data"
            className="inline-flex items-center justify-center w-11 h-11 rounded-md bg-white border border-[#E2E8F0] text-on-surface-secondary hover:text-primary transition-colors shrink-0"
          >
            <ArrowsClockwise size={18} weight="bold" className={isLoading ? "animate-spin" : ""} />
          </button>

          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded bg-primary text-on-primary hover:bg-logo-sky font-label text-sm font-semibold transition-colors whitespace-nowrap"
          >
            <FilePlus size={18} weight="bold" className="shrink-0" />
            <span>Ajukan Surat Baru</span>
          </button>
        </div>
      </section>

      {/* 2. Search & Filter Bar */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="relative flex-1 lg:max-w-md w-full">
          <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-on-surface-secondary">
            <MagnifyingGlass size={16} weight="bold" />
          </span>
          <input
            type="search"
            placeholder="Cari pemohon atau jenis surat..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full min-h-[44px] pl-10 pr-4 rounded-md bg-surface-snow border border-border-input font-body text-sm text-on-surface placeholder:text-on-surface-secondary focus:bg-white focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
          />
        </div>

        <div className="w-full lg:w-auto min-w-0">
          <span className="block text-xs font-medium text-slate-500 mb-2 flex items-center gap-1.5">
            <Funnel size={14} weight="bold" />
            Status:
          </span>
          <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
            {[
              { id: "all", label: "Semua" },
              { id: "menunggu_rt", label: "Menunggu RT" },
              { id: "disetujui_rt", label: "Disetujui" },
              { id: "selesai", label: "Selesai" },
            ].map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setFilterStatus(s.id)}
                className={`shrink-0 min-h-[38px] px-3.5 py-1.5 rounded-full font-label text-xs font-semibold transition-all whitespace-nowrap ${
                  filterStatus === s.id
                    ? "bg-primary text-on-primary"
                    : "bg-surface-snow text-on-surface-secondary hover:text-on-surface border border-border-hairline"
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 3. Letters Queue List */}
      <section aria-labelledby="surat-list-heading" className="flex flex-col gap-4">
        <h2 id="surat-list-heading" className="sr-only">
          Daftar Surat Pengantar
        </h2>

        {isLoading ? (
          <div className="p-12 text-center text-on-surface-secondary text-sm bg-white rounded-xl border border-[#E2E8F0]">
            Memuat permohonan surat pengantar...
          </div>
        ) : filteredSurat.length === 0 ? (
          <div className="p-10 sm:p-12 text-center flex flex-col items-center justify-center gap-3 bg-white rounded-xl border border-[#E2E8F0]">
            <img
              src="/mascot/mbak-sari.png"
              alt="Maskot Mbak Sari - Layanan Surat Pengantar"
              className="h-[80px] sm:h-[104px] w-auto object-contain drop-shadow-sm select-none pointer-events-none animate-mascot"
            />
            <h3 className="font-headline font-bold text-lg text-on-surface">
              Belum Ada Permohonan Surat
            </h3>
            <p className="font-body text-xs sm:text-sm text-on-surface-secondary max-w-sm">
              {searchTerm || filterStatus !== "all"
                ? "Tidak ada permohonan surat yang cocok dengan filter atau kata kunci pencarian Anda."
                : "Belum ada permohonan surat pengantar yang diajukan oleh warga saat ini."}
            </p>
          </div>
        ) : (
          <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden divide-y divide-[#E2E8F0]">
            {filteredSurat.map((surat) => (
              <article
                key={surat.id}
                className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-surface-snow/70 transition-colors"
              >
                <div className="flex items-start gap-4">
                  <span
                    className={`inline-flex items-center justify-center w-11 h-11 rounded-xl border shrink-0 mt-0.5 ${
                      surat.status === "menunggu_rt"
                        ? "bg-sunshine-container text-sunshine-text border-sunshine-accent/20"
                        : "bg-mint-container text-mint-text border-logo-mint/20"
                    }`}
                  >
                    <FileText size={22} weight="duotone" />
                  </span>

                  <div className="flex flex-col gap-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-xs font-bold text-on-surface">
                        {surat.nomor_surat || "DRAFT PERMOHONAN"}
                      </span>
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                          surat.status === "menunggu_rt"
                            ? "bg-sunshine-container text-sunshine-text border border-sunshine-accent/20"
                            : "bg-mint-container text-mint-text border border-logo-mint/20"
                        }`}
                      >
                        {surat.status === "menunggu_rt" ? "Menunggu TTD RT" : "Disetujui RT"}
                      </span>
                      <span className="text-xs text-on-surface-secondary">
                        {new Date(surat.created_at).toLocaleDateString("id-ID", {
                          day: "numeric",
                          month: "long",
                          year: "numeric",
                        })}
                      </span>
                    </div>

                    <h3 className="font-headline font-bold text-base text-on-surface">
                      {surat.jenis_surat}
                    </h3>
                    <p className="font-body text-xs text-on-surface-secondary">
                      Pemohon: <strong className="text-on-surface">{surat.nama_pemohon}</strong> (NIK: {surat.nik_pemohon})
                    </p>
                    <p className="font-body text-xs text-on-surface-secondary bg-surface-snow p-2 rounded border border-[#E2E8F0] mt-1">
                      Keperluan: {surat.keperluan}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2.5 w-full lg:w-auto lg:self-center shrink-0">
                  <Link
                    href={`/surat/${surat.id}/cetak`}
                    prefetch={true}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 rounded-md bg-white border border-[#E2E8F0] text-on-surface hover:border-primary-highlight font-label text-xs font-semibold transition-colors"
                  >
                    <Printer size={16} weight="bold" className="text-on-surface-secondary" />
                    <span>Cetak Kop A4</span>
                  </Link>

                  {surat.status === "disetujui_rt" && (
                    <a
                      href={formatWhatsAppUrl(
                        "6281234567890",
                        `Halo Bapak/Ibu ${surat.nama_pemohon}, permohonan surat pengantar Anda (${surat.jenis_surat}) telah DISETUJUI oleh Ketua RT 006 / RW 003 Desa Munjul.\n\nNomor Surat: ${surat.nomor_surat || "Resmi Terbit"}\nDokumen resmi ber-QR Code dapat diunduh atau dicetak langsung melalui portal warga LIMAN PINTAR. Terima kasih.`
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-md bg-[#ECFDF5] hover:bg-[#D1FAE5] text-[#059669] border border-emerald-200 font-label text-xs font-semibold transition-colors shadow-sm"
                      title="Kabari Warga via WhatsApp"
                    >
                      <WhatsappLogo size={16} weight="fill" />
                      <span>Kabari via WA</span>
                    </a>
                  )}

                  {surat.status === "menunggu_rt" && (
                    <button
                      type="button"
                      disabled={approvingId === surat.id}
                      onClick={() => handleApprove(surat.id)}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 rounded-md bg-primary text-on-primary hover:bg-logo-sky font-label text-xs font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {approvingId === surat.id ? (
                        <ArrowsClockwise size={16} weight="bold" className="animate-spin" />
                      ) : (
                        <Check size={16} weight="bold" />
                      )}
                      <span>{approvingId === surat.id ? "Menyetujui..." : "Setujui & Terbitkan QR"}</span>
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Modal Ajukan Surat */}
      <ModalAjukanSurat
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSubmitSuccess={(newSurat) => {
          if (newSurat) {
            setSuratList((prev) => [newSurat, ...prev]);
          } else {
            fetchSuratData();
          }
        }}
      />
    </div>
  );
}
