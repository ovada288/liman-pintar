import React from "react";
import Link from "next/link";
import type { Metadata } from "next";
import {
  ShieldCheck,
  WarningCircle,
  CheckCircle,
  FileText,
  Receipt,
  User,
  IdentificationCard,
  CalendarBlank,
  Bank,
  Check,
  House,
  MagnifyingGlass,
  ArrowLeft,
  ShareNetwork,
} from "@phosphor-icons/react/dist/ssr";
import { LimanLogo } from "@/components/ui/LimanLogo";
import { verifyDocumentCode } from "@/lib/verification";
import { formatRupiah } from "@/lib/utils";

interface PageProps {
  params: Promise<{ kode: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { kode } = await params;
  const decoded = decodeURIComponent(kode);
  return {
    title: `Verifikasi Dokumen: ${decoded} — LIMAN PINTAR RT 006 / RW 003 Desa Munjul`,
    description: `Sistem Verifikasi Digital Dokumen Resmi Kuitansi & Surat Pengantar Lingkungan RT 006 / RW 003 Desa Munjul.`,
  };
}

export default async function VerifikasiDokumenPage({ params }: PageProps) {
  const { kode } = await params;
  const decodedKode = decodeURIComponent(kode);
  const result = await verifyDocumentCode(decodedKode);

  const formatTanggalJamWIB = (dateStr?: string | null) => {
    if (!dateStr) return "Tercatat di Sistem";
    try {
      const d = new Date(dateStr);
      const datePart = d.toLocaleDateString("id-ID", {
        day: "numeric",
        month: "short",
        year: "numeric",
      });
      const timePart = d.toLocaleTimeString("id-ID", {
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Asia/Jakarta",
      });
      return `${datePart}, ${timePart} WIB`;
    } catch {
      return dateStr;
    }
  };

  const isKuitansi = result.tipe === "kuitansi";
  const docData = result.data;

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-800 font-body flex flex-col justify-between items-center p-4 sm:p-6 lg:p-8">
      {/* Top Header Resmi Desa Munjul */}
      <header className="w-full max-w-xl mx-auto flex items-center justify-between pb-6 pt-2">
        <div className="flex items-center gap-3">
          <LimanLogo size={42} />
          <div className="flex flex-col">
            <div className="flex items-center gap-2">
              <span className="font-headline text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
                LIMAN PINTAR
              </span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-sky-100 text-[#0369A1] uppercase tracking-wider">
                Verifikasi Resmi
              </span>
            </div>
            <span className="text-xs text-slate-600 font-medium">
              RT 006 / RW 003, Desa Munjul
            </span>
          </div>
        </div>

        <Link
          href="/login"
          className="text-xs font-semibold text-[#0369A1] hover:underline flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-[#E2E8F0] hover:bg-slate-50 transition-colors"
        >
          <ArrowLeft size={14} weight="bold" />
          <span>Masuk Portal</span>
        </Link>
      </header>

      {/* Main Container */}
      <main className="w-full max-w-xl mx-auto my-auto flex flex-col gap-5">
        {result.valid && docData ? (
          /* =========================================================================
             KARTU SUKSES: DOKUMEN ASLI & TERVERIFIKASI SISTEM
             ========================================================================= */
          <div className="w-full bg-white border border-[#E2E8F0] rounded-2xl shadow-sm overflow-hidden flex flex-col">
            {/* Top Emerald Accent Strip (DESIGN.md standard) */}
            <div className="h-1.5 w-full bg-[#10B981]" />

            <div className="p-6 sm:p-8 flex flex-col gap-6">
              {/* Badge & Title Header */}
              <div className="flex flex-col items-center text-center gap-3">
                <div className="w-16 h-16 rounded-2xl bg-[#ECFDF5] border-2 border-[#A7F3D0] text-[#059669] flex items-center justify-center shadow-sm">
                  <ShieldCheck size={38} weight="fill" />
                </div>

                <div className="flex flex-col items-center gap-1.5">
                  <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0] text-xs font-bold tracking-wide">
                    <CheckCircle size={15} weight="fill" className="text-[#059669]" />
                    <span>DOKUMEN ASLI & TERVERIFIKASI SISTEM</span>
                  </span>
                  <h1 className="font-headline text-xl sm:text-2xl font-bold text-slate-900 mt-1">
                    {docData.jenis_dokumen}
                  </h1>
                  <p className="text-xs text-slate-500 max-w-md">
                    Dokumen ini tercatat sah secara digital di arsip basis data resmi RT 006 / RW 003 Desa Munjul.
                  </p>
                </div>
              </div>

              {/* Document Key Information Card (#F8FAFC) */}
              <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-4 sm:p-5 flex flex-col gap-3 text-xs sm:text-sm">
                {/* Nomor Dokumen */}
                <div className="flex items-start justify-between pb-2.5 border-b border-[#E2E8F0] gap-2">
                  <span className="text-slate-500 font-medium shrink-0">Nomor Registrasi:</span>
                  <strong className="font-mono text-slate-900 text-right break-all">
                    {docData.nomor_dokumen}
                  </strong>
                </div>

                {/* Nama Lengkap */}
                <div className="flex items-start justify-between pb-2.5 border-b border-[#E2E8F0] gap-2">
                  <span className="text-slate-500 font-medium shrink-0">
                    {isKuitansi ? "Nama Pembayar / KK:" : "Nama Pemohon:"}
                  </span>
                  <strong className="text-slate-900 text-right">
                    {docData.nama_lengkap}
                  </strong>
                </div>

                {/* NIK Masked (UU PDP) */}
                <div className="flex items-start justify-between pb-2.5 border-b border-[#E2E8F0] gap-2">
                  <span className="text-slate-500 font-medium shrink-0">NIK (UU PDP):</span>
                  <span className="font-mono font-semibold text-slate-800 text-right">
                    {docData.nik_tersamarkan}
                  </span>
                </div>

                {/* Nomor KK */}
                <div className="flex items-start justify-between pb-2.5 border-b border-[#E2E8F0] gap-2">
                  <span className="text-slate-500 font-medium shrink-0">Nomor Kartu Keluarga:</span>
                  <span className="font-mono text-slate-800 text-right">
                    {docData.nomor_kk || "-"}
                  </span>
                </div>

                {/* Periode / Keperluan */}
                <div className="flex items-start justify-between pb-2.5 border-b border-[#E2E8F0] gap-2">
                  <span className="text-slate-500 font-medium shrink-0">
                    {isKuitansi ? "Periode Iuran:" : "Keperluan Surat:"}
                  </span>
                  <strong className="text-slate-900 text-right">
                    {docData.periode || docData.keperluan || "-"}
                  </strong>
                </div>

                {/* Nominal & Metode Bayar (Khusus Kuitansi) */}
                {isKuitansi && docData.nominal !== undefined && (
                  <>
                    <div className="flex items-start justify-between pb-2.5 border-b border-[#E2E8F0] gap-2">
                      <span className="text-slate-500 font-medium shrink-0">Total Diterima:</span>
                      <strong className="font-headline text-base sm:text-lg font-bold text-[#0369A1] tabular-nums text-right">
                        {formatRupiah(docData.nominal)}
                      </strong>
                    </div>

                    <div className="flex items-start justify-between pb-2.5 border-b border-[#E2E8F0] gap-2">
                      <span className="text-slate-500 font-medium shrink-0">Metode Bayar:</span>
                      <span className="font-semibold text-slate-800 text-right">
                        {docData.metode_bayar || "Transfer Bank / QRIS"}
                      </span>
                    </div>
                  </>
                )}

                {/* Wilayah */}
                <div className="flex items-start justify-between pb-2.5 border-b border-[#E2E8F0] gap-2">
                  <span className="text-slate-500 font-medium shrink-0">Wilayah Yurisdiksi:</span>
                  <span className="text-slate-800 text-right font-medium">
                    {docData.wilayah}
                  </span>
                </div>

                {/* Tanggal Pengesahan */}
                <div className="flex items-start justify-between pb-2.5 border-b border-[#E2E8F0] gap-2">
                  <span className="text-slate-500 font-medium shrink-0">Waktu Pengesahan:</span>
                  <span className="text-slate-800 text-right font-medium">
                    {formatTanggalJamWIB(docData.disahkan_pada)}
                  </span>
                </div>

                {/* Disahkan Oleh */}
                <div className="flex items-start justify-between pb-2.5 border-b border-[#E2E8F0] gap-2">
                  <span className="text-slate-500 font-medium shrink-0">Disahkan Oleh:</span>
                  <span className="font-semibold text-slate-900 text-right">
                    {docData.disahkan_oleh}
                  </span>
                </div>

                {/* Status Keabsahan */}
                <div className="flex items-center justify-between pt-1">
                  <span className="text-slate-500 font-medium shrink-0">Status Legalitas:</span>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0] text-xs font-bold font-mono">
                    <Check size={14} weight="bold" />
                    <span>{docData.status}</span>
                  </span>
                </div>
              </div>

              {/* Notice Box Keamanan */}
              <div className="p-3.5 rounded-xl bg-[#F0FDF4] border border-[#DCFCE7] text-xs text-emerald-900 flex items-start gap-2.5">
                <CheckCircle size={18} weight="fill" className="text-[#059669] shrink-0 mt-0.5" />
                <p className="leading-relaxed">
                  Tanda bukti pembayaran atau surat pengantar ini sah tanpa memerlukan tanda tangan basah, karena telah diproses dan diverifikasi melalui sistem digital LIMAN PINTAR RT 006 / RW 003 Desa Munjul.
                </p>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-col sm:flex-row items-center gap-3 pt-2">
                <Link
                  href="/"
                  className="w-full sm:flex-1 min-h-[44px] px-4 py-2.5 rounded-lg bg-[#0369A1] hover:bg-[#0284C7] text-white font-label text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 shadow-sm transition-colors text-center"
                >
                  <House size={16} weight="bold" />
                  <span>Buka Portal LIMAN PINTAR</span>
                </Link>

                <Link
                  href="/verifikasi"
                  className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 rounded-lg bg-white border border-[#E2E8F0] hover:bg-slate-50 text-slate-700 font-label text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors text-center"
                >
                  <MagnifyingGlass size={16} weight="bold" />
                  <span>Periksa Kode Lain</span>
                </Link>
              </div>
            </div>
          </div>
        ) : (
          /* =========================================================================
             KARTU ERROR / PERINGATAN: DOKUMEN TIDAK TERDAFTAR / TIDAK VALID
             ========================================================================= */
          <div className="w-full bg-white border border-rose-200 rounded-2xl shadow-sm overflow-hidden flex flex-col">
            {/* Top Red Accent Strip */}
            <div className="h-1.5 w-full bg-rose-500" />

            <div className="p-6 sm:p-8 flex flex-col gap-6">
              {/* Badge & Title Warning Header */}
              <div className="flex flex-col items-center text-center gap-3">
                <div className="w-16 h-16 rounded-2xl bg-[#FFF1F2] border-2 border-[#FECDD3] text-[#E11D48] flex items-center justify-center shadow-sm">
                  <WarningCircle size={40} weight="fill" />
                </div>

                <div className="flex flex-col items-center gap-1.5">
                  <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#FFF1F2] text-[#9F1239] border border-[#FECDD3] text-xs font-bold tracking-wide">
                    <WarningCircle size={15} weight="fill" className="text-[#E11D48]" />
                    <span>DOKUMEN TIDAK TERDAFTAR / TIDAK VALID</span>
                  </span>
                  <h1 className="font-headline text-xl sm:text-2xl font-bold text-slate-900 mt-1">
                    Verifikasi Gagal
                  </h1>
                  <p className="text-xs sm:text-sm text-slate-600 max-w-md leading-relaxed">
                    Kode verifikasi <strong className="font-mono text-rose-700 font-bold bg-rose-50 px-1.5 py-0.5 rounded border border-rose-200">{decodedKode}</strong> tidak ditemukan dalam basis data resmi RT 006 / RW 003 Desa Munjul.
                  </p>
                </div>
              </div>

              {/* Warning Explanation Box */}
              <div className="p-4 rounded-xl bg-[#FFF1F2] border border-[#FECDD3] text-xs text-rose-950 flex flex-col gap-2">
                <span className="font-bold uppercase tracking-wider text-[#9F1239] flex items-center gap-1.5">
                  <WarningCircle size={16} weight="bold" />
                  <span>Peringatan Keamanan Lingkungan</span>
                </span>
                <p className="leading-relaxed text-rose-900">
                  Kemungkinan dokumen ini palsu, belum diverifikasi dan disahkan oleh pengurus lingkungan RT/RW, atau nomor pendaftaran yang dipindai tidak lengkap.
                </p>
                <div className="pt-2 border-t border-rose-200/80 text-[11px] text-rose-800">
                  <strong>Pencegahan Penipuan:</strong> Jangan menerima tanda bayar atau surat permohonan yang tidak memiliki validasi resmi di portal LIMAN PINTAR. Harap segera melapor atau mengonfirmasi langsung ke Pengurus RT 006 / RW 003 Desa Munjul.
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-col sm:flex-row items-center gap-3 pt-2">
                <Link
                  href="/verifikasi"
                  className="w-full sm:flex-1 min-h-[44px] px-4 py-2.5 rounded-lg bg-[#0369A1] hover:bg-[#0284C7] text-white font-label text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 shadow-sm transition-colors text-center"
                >
                  <MagnifyingGlass size={16} weight="bold" />
                  <span>Cek Kode Dokumen Lain</span>
                </Link>

                <Link
                  href="/"
                  className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 rounded-lg bg-white border border-[#E2E8F0] hover:bg-slate-50 text-slate-700 font-label text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors text-center"
                >
                  <House size={16} weight="bold" />
                  <span>Kembali ke Halaman Utama</span>
                </Link>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Footer Legal & Programmer Credit */}
      <footer className="w-full max-w-xl mx-auto pt-6 pb-2 text-center flex flex-col gap-1 text-[11px] text-slate-500 font-medium">
        <p>
          Dokumen ini diverifikasi secara real-time melalui sistem kriptografi basis data LIMAN PINTAR • RT 006 / RW 003, Desa Munjul
        </p>
        <p>
          Programmer: <strong className="text-slate-800 font-semibold">Ovada Dharma Yudha</strong>
        </p>
      </footer>
    </div>
  );
}
