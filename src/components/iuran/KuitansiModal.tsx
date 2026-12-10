"use client";

import { useDialogFocus } from "@/components/ui/Modal";
import React, { useState, useRef } from "react";
import {
  X,
  Printer,
  ShieldCheck,
  CheckCircle,
  DownloadSimple,
  CircleNotch,
} from "@/components/ui/icons";
import { QRCodeSVG } from "qrcode.react";
import { LimanLogo } from "@/components/ui/LimanLogo";
import { formatRupiah, terbilangRupiah, maskNik, getVerificationUrl } from "@/lib/utils";
import type { IuranWarga } from "@/types/database";

export interface KuitansiModalProps {
  isOpen: boolean;
  onClose: () => void;
  iuran?: IuranWarga | null;
  rt?: string;
  rw?: string;
  nik?: string | null;
  bendaharaNama?: string | null;
  availableIuranList?: IuranWarga[];
}

export function KuitansiModal({
  isOpen,
  onClose,
  iuran,
  rt = "006",
  rw = "003",
  nik = null,
  bendaharaNama = null,
  availableIuranList = [],
}: KuitansiModalProps) {
  const [selectedIuranState, setSelectedIuranState] = useState<IuranWarga | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);
  const receiptRef = useRef<HTMLDivElement>(null);

  // Sync state when iuran prop changes
  React.useEffect(() => {
    if (iuran) {
      setSelectedIuranState(iuran);
    }
  }, [iuran]);

  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogFocus(isOpen, dialogRef, onClose);

  if (!isOpen) return null;

  const currentMonthName = new Intl.DateTimeFormat("id-ID", {
    month: "long",
    year: "numeric",
  }).format(new Date());

  // Safe fallback if active iuran is null/undefined to guarantee modal always renders
  const activeIuran: IuranWarga = selectedIuranState || iuran || {
    id: "KWT-DEFAULT",
    nomor_kk: "3201010000000001",
    nama_kepala_keluarga: "Warga Lingkungan",
    blok_rumah: `RT ${rt} / RW ${rw}`,
    periode: currentMonthName,
    jenis_iuran: "Iuran Kebersihan & Sampah Bulanan",
    nominal_pokok: 20000,
    denda: 0,
    nominal: 20000,
    total_bayar: 20000,
    status: "lunas",
    metode_bayar: "Transfer Bank / QRIS",
    tanggal_bayar: new Date().toISOString(),
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  // Format Receipt Number: KWT/LP/[TAHUN]/[BULAN]/[ID_UNIK]
  const dateObj = activeIuran.tanggal_bayar ? new Date(activeIuran.tanggal_bayar) : new Date();
  const tahunStr = dateObj.getFullYear().toString();
  const bulanStr = String(dateObj.getMonth() + 1).padStart(2, "0");
  const rawId = activeIuran.id ? activeIuran.id.replace(/[^a-zA-Z0-9]/g, "") : (activeIuran.nomor_kk || "0000");
  const idUnik = rawId.length >= 6 ? rawId.slice(-6).toUpperCase() : rawId.padEnd(6, "0").toUpperCase();
  const receiptNumber = `KWT/LP/${tahunStr}/${bulanStr}/${idUnik}`;

  // Format Tanggal dan Jam Pelunasan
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

  const tanggalBayarFormatted = formatTanggalJamWIB(
    activeIuran.tanggal_bayar || activeIuran.updated_at || activeIuran.created_at
  );

  // Financial calculations
  const nominalPokok = activeIuran.nominal_pokok || (activeIuran.nominal > 0 ? activeIuran.nominal : 20000);
  const denda = activeIuran.denda || 0;
  const kodeUnik = activeIuran.kode_unik || 0;
  const totalNominal = activeIuran.total_bayar || activeIuran.total_transfer || activeIuran.nominal || (nominalPokok + denda + kodeUnik);
  const terbilangText = terbilangRupiah(totalNominal);
  const pembayarNama = activeIuran.nama_kepala_keluarga || activeIuran.kepala_keluarga || "Warga Lingkungan";

  // Resolves unique verification code for kuitansi
  const verificationCode =
    activeIuran.kode_verifikasi ||
    (activeIuran.id && !activeIuran.id.startsWith("draft-")
      ? activeIuran.id
      : `KWT-${idUnik}`);

  // Authenticity QR Payload: Valid absolute URL recognized by iOS Camera & Google Lens
  const qrPayload = getVerificationUrl(verificationCode);

  // DIRECT jsPDF Vector PDF Generator
  // Completely immune to oklch/lab Tailwind colors, instant execution, razor sharp output
  const handleDownloadPDF = async () => {
    if (isDownloading) return;
    setIsDownloading(true);

    try {
      // 1. Dynamic import heavy PDF & QR modules only when user clicks Download PDF
      const [{ jsPDF }, qrModule] = await Promise.all([
        import("jspdf"),
        import("qrcode"),
      ]);
      const QRCodeLib = (qrModule as any).default || qrModule;

      // 2. Generate QR Code image data URL using qrcode library
      let qrDataUrl = "";
      try {
        qrDataUrl = await QRCodeLib.toDataURL(qrPayload, {
          margin: 1,
          width: 260,
          errorCorrectionLevel: "M",
          color: {
            dark: "#0F172A",
            light: "#FFFFFF",
          },
        });
      } catch (qrErr) {
        console.warn("QR code data URL fallback:", qrErr);
      }

      // 3. Initialize jsPDF in A5 Landscape format (210mm x 148mm)
      const pdf = new jsPDF({
        orientation: "landscape",
        unit: "mm",
        format: "a5",
      });

      // Background Canvas
      pdf.setFillColor(255, 255, 255);
      pdf.rect(0, 0, 210, 148, "F");

      // Outer Border (Border halus #E2E8F0)
      pdf.setDrawColor(226, 232, 240);
      pdf.setLineWidth(0.5);
      pdf.roundedRect(8, 8, 194, 132, 3, 3, "S");

      // Top Emerald Accent Stripe (Radius 16px look, top accent 4px)
      pdf.setFillColor(16, 185, 129); // Emerald #10B981
      pdf.rect(8, 8, 194, 1.8, "F");

      // =========================================================================
      // BAGIAN 1 — KOP & IDENTITAS RESMI DOKUMEN
      // =========================================================================
      // Judul Sistem
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(14);
      pdf.setTextColor(15, 23, 42); // #0F172A
      pdf.text("LIMAN PINTAR", 14, 18);

      // Pill Resmi RT/RW (#E0F2FE / #0369A1)
      pdf.setFillColor(224, 242, 254);
      pdf.setDrawColor(186, 230, 253);
      pdf.roundedRect(56, 13.8, 22, 5, 1, 1, "FD");
      pdf.setFontSize(6.5);
      pdf.setTextColor(3, 105, 161);
      pdf.text("RESMI RT/RW", 58.5, 17.3);

      // Subtitle Wilayah & Sekretariat
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(8.5);
      pdf.setTextColor(51, 65, 85); // #334155
      pdf.text(`Sistem Informasi & Pelayanan Lingkungan • RT ${rt} / RW ${rw}`, 14, 23);

      pdf.setFontSize(7);
      pdf.setTextColor(100, 116, 139); // #64748B
      pdf.text(`Sekretariat RT ${rt} / RW ${rw} • Lingkungan Liman • Tata Kelola Akuntabel`, 14, 27);

      // Right Header: Kuitansi Pembayaran Digital
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(11.5);
      pdf.setTextColor(15, 23, 42);
      pdf.text("KUITANSI PEMBAYARAN DIGITAL", 196, 17, { align: "right" });

      pdf.setFont("courier", "bold");
      pdf.setFontSize(8);
      pdf.setTextColor(71, 85, 105);
      pdf.text(`No: ${receiptNumber}`, 196, 21.5, { align: "right" });

      // Status Pill: LUNAS & TERVERIFIKASI (#ECFDF5 / #065F46 / #A7F3D0)
      pdf.setFillColor(236, 253, 245);
      pdf.setDrawColor(167, 243, 208);
      pdf.roundedRect(150, 23.5, 46, 5.5, 1.2, 1.2, "FD");
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(7);
      pdf.setTextColor(6, 95, 70);
      pdf.text("LUNAS & TERVERIFIKASI", 173, 27.2, { align: "center" });

      // Garis Pembatas Kop
      pdf.setDrawColor(15, 23, 42);
      pdf.setLineWidth(0.4);
      pdf.line(14, 31, 196, 31);

      // =========================================================================
      // BAGIAN 2 — INFORMASI WAJIB IURAN (Box #F8FAFC)
      // =========================================================================
      pdf.setFillColor(248, 250, 252);
      pdf.setDrawColor(226, 232, 240);
      pdf.setLineWidth(0.3);
      pdf.roundedRect(14, 34, 182, 18, 2, 2, "FD");

      // Garis Pembagi Kolom Kiri & Kanan
      pdf.setDrawColor(226, 232, 240);
      pdf.line(105, 34.5, 105, 51.5);

      // Kolom Kiri
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(7.5);
      pdf.setTextColor(100, 116, 139);
      pdf.text("Nama Pembayar / KK", 18, 38.5);
      pdf.setFont("helvetica", "bold");
      pdf.setTextColor(15, 23, 42);
      pdf.text(pembayarNama, 102, 38.5, { align: "right" });

      pdf.setFont("helvetica", "normal");
      pdf.setTextColor(100, 116, 139);
      pdf.text("Nomor Kartu Keluarga", 18, 43.5);
      pdf.setFont("courier", "bold");
      pdf.setTextColor(30, 41, 59);
      pdf.text(activeIuran.nomor_kk || "-", 102, 43.5, { align: "right" });

      pdf.setFont("helvetica", "normal");
      pdf.setTextColor(100, 116, 139);
      pdf.text("NIK (UU PDP)", 18, 48.5);
      pdf.setFont("courier", "normal");
      pdf.setTextColor(51, 65, 85);
      pdf.text(maskNik(nik), 102, 48.5, { align: "right" });

      // Kolom Kanan
      pdf.setFont("helvetica", "normal");
      pdf.setTextColor(100, 116, 139);
      pdf.text("Periode Tagihan", 109, 38.5);
      pdf.setFont("helvetica", "bold");
      pdf.setTextColor(15, 23, 42);
      pdf.text(activeIuran.periode || "-", 192, 38.5, { align: "right" });

      pdf.setFont("helvetica", "normal");
      pdf.setTextColor(100, 116, 139);
      pdf.text("Metode Bayar", 109, 43.5);
      pdf.setFont("helvetica", "bold");
      pdf.setTextColor(30, 41, 59);
      pdf.text(activeIuran.metode_bayar || "Transfer Bank", 192, 43.5, { align: "right" });

      pdf.setFont("helvetica", "normal");
      pdf.setTextColor(100, 116, 139);
      pdf.text("Waktu Pelunasan", 109, 48.5);
      pdf.setFont("helvetica", "normal");
      pdf.setTextColor(51, 65, 85);
      pdf.text(tanggalBayarFormatted, 192, 48.5, { align: "right" });

      // =========================================================================
      // BAGIAN 3 — TABEL RINCIAN PEMBAYARAN (tabular-nums)
      // =========================================================================
      // Table Header Row
      pdf.setFillColor(248, 250, 252);
      pdf.setDrawColor(226, 232, 240);
      pdf.rect(14, 55, 182, 5.5, "FD");

      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(7);
      pdf.setTextColor(71, 85, 105);
      pdf.text("No", 17, 58.8);
      pdf.text("Uraian Pembayaran", 28, 58.8);
      pdf.text("Keterangan", 112, 58.8);
      pdf.text("Nominal", 192, 58.8, { align: "right" });

      // Baris 1: Pokok
      let currentTableY = 64;
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(7.5);
      pdf.setTextColor(100, 116, 139);
      pdf.text("1", 17, currentTableY);
      pdf.setFont("helvetica", "bold");
      pdf.setTextColor(15, 23, 42);
      pdf.text(activeIuran.jenis_iuran || "Iuran Kebersihan & Sampah Bulanan", 28, currentTableY);
      pdf.setFont("helvetica", "normal");
      pdf.setTextColor(71, 85, 105);
      pdf.text(`Periode ${activeIuran.periode || "-"}`, 112, currentTableY);
      pdf.setFont("courier", "bold");
      pdf.setTextColor(15, 23, 42);
      pdf.text(formatRupiah(nominalPokok), 192, currentTableY, { align: "right" });

      let rowNumber = 2;
      // Baris Denda Keterlambatan if > 0
      if (denda > 0) {
        currentTableY += 4.5;
        pdf.setFont("helvetica", "normal");
        pdf.setTextColor(100, 116, 139);
        pdf.text(String(rowNumber++), 17, currentTableY);
        pdf.setFont("helvetica", "bold");
        pdf.setTextColor(159, 18, 57);
        pdf.text("Denda Keterlambatan Pembayaran", 28, currentTableY);
        pdf.setFont("helvetica", "normal");
        pdf.setTextColor(190, 18, 60);
        pdf.text("Akumulasi Tunggakan Bulanan", 112, currentTableY);
        pdf.setFont("courier", "bold");
        pdf.text(formatRupiah(denda), 192, currentTableY, { align: "right" });
      }

      // Baris Kode Unik if > 0
      if (kodeUnik > 0) {
        currentTableY += 4.5;
        pdf.setFont("helvetica", "normal");
        pdf.setTextColor(100, 116, 139);
        pdf.text(String(rowNumber++), 17, currentTableY);
        pdf.setFont("helvetica", "bold");
        pdf.setTextColor(30, 41, 59);
        pdf.text("Kode Unik Transfer", 28, currentTableY);
        pdf.setFont("helvetica", "normal");
        pdf.setTextColor(71, 85, 105);
        pdf.text("Verifikasi Otomatis Sistem", 112, currentTableY);
        pdf.setFont("courier", "bold");
        pdf.text(formatRupiah(kodeUnik), 192, currentTableY, { align: "right" });
      }

      // Baris Total Pembayaran Diterima (#F0F9FF & #0369A1)
      const totalBoxY = currentTableY + 3.5;
      pdf.setFillColor(240, 249, 255);
      pdf.setDrawColor(186, 230, 253);
      pdf.rect(14, totalBoxY, 182, 6.5, "FD");

      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(8.5);
      pdf.setTextColor(15, 23, 42);
      pdf.text("Total Pembayaran Diterima", 18, totalBoxY + 4.5);

      pdf.setFont("courier", "bold");
      pdf.setFontSize(10);
      pdf.setTextColor(3, 105, 161);
      pdf.text(formatRupiah(totalNominal), 192, totalBoxY + 4.7, { align: "right" });

      // Sub-baris Terbilang
      const terbilangBoxY = totalBoxY + 6.5;
      pdf.setFillColor(248, 250, 252);
      pdf.setDrawColor(226, 232, 240);
      pdf.rect(14, terbilangBoxY, 182, 5, "FD");

      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(7);
      pdf.setTextColor(71, 85, 105);
      pdf.text("Terbilang: ", 18, terbilangBoxY + 3.5);
      pdf.setFont("helvetica", "italic");
      pdf.setTextColor(3, 105, 161);
      pdf.text(`"${terbilangText}"`, 32, terbilangBoxY + 3.5);

      // =========================================================================
      // BAGIAN 4 — OTENTIKASI QR CODE & PENGESAHAN BENDAHARA
      // =========================================================================
      const authBoxY = terbilangBoxY + 7;

      // Kotak Kiri: QR Code
      pdf.setFillColor(255, 255, 255);
      pdf.setDrawColor(226, 232, 240);
      pdf.roundedRect(14, authBoxY, 112, 23, 2, 2, "FD");

      if (qrDataUrl) {
        pdf.addImage(qrDataUrl, "PNG", 17, authBoxY + 1.8, 19.5, 19.5);
      }

      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(8);
      pdf.setTextColor(15, 23, 42);
      pdf.text("Otentikasi Kuitansi Digital", 39, authBoxY + 6);

      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(6.5);
      pdf.setTextColor(100, 116, 139);
      pdf.text("Pindai QR Code ini untuk memverifikasi keaslian tanda", 39, authBoxY + 10.5);
      pdf.text("bukti pembayaran langsung di portal resmi LIMAN PINTAR.", 39, authBoxY + 14);

      pdf.setFont("courier", "bold");
      pdf.setFontSize(6.5);
      pdf.setTextColor(5, 150, 105);
      pdf.text("STATUS: LUNAS & TERSINKRONISASI", 39, authBoxY + 18.5);

      // Kotak Kanan: Pengesahan Bendahara
      pdf.setFillColor(248, 250, 252);
      pdf.setDrawColor(226, 232, 240);
      pdf.roundedRect(130, authBoxY, 66, 23, 2, 2, "FD");

      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(7);
      pdf.setTextColor(100, 116, 139);
      pdf.text("Disahkan secara elektronik oleh,", 163, authBoxY + 5, { align: "center" });

      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(8);
      pdf.setTextColor(15, 23, 42);
      pdf.text(`Bendahara RT ${rt} / RW ${rw}`, 163, authBoxY + 9, { align: "center" });

      // Stempel cap "TERVERIFIKASI SISTEM"
      pdf.setFillColor(236, 253, 245);
      pdf.setDrawColor(167, 243, 208);
      pdf.roundedRect(141, authBoxY + 11, 44, 4, 1, 1, "FD");
      pdf.setFont("courier", "bold");
      pdf.setFontSize(6);
      pdf.setTextColor(6, 95, 70);
      pdf.text("TERVERIFIKASI SISTEM", 163, authBoxY + 13.8, { align: "center" });

      // Nama Bendahara
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(7.5);
      pdf.setTextColor(30, 41, 59);
      const namaPenandatangan = bendaharaNama || activeIuran.verified_by || `Bendahara RT ${rt}`;
      pdf.text(namaPenandatangan, 163, authBoxY + 19.5, { align: "center" });

      // =========================================================================
      // BAGIAN 5 — FOOTER KUITANSI (Kredit & Legalitas)
      // =========================================================================
      const footerY = 132;
      pdf.setDrawColor(226, 232, 240);
      pdf.setLineWidth(0.3);
      pdf.line(14, footerY, 196, footerY);

      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(6.8);
      pdf.setTextColor(100, 116, 139);
      pdf.text(
        "Dokumen ini sah sebagai bukti pembayaran resmi tanpa memerlukan tanda tangan basah • LIMAN PINTAR — Programmer: Ovada Dharma Yudha",
        105,
        footerY + 4.5,
        { align: "center" }
      );

      // Save file cleanly
      const periodeSlug = (activeIuran.periode || "Bulan").replace(/[^a-zA-Z0-9]/g, "-");
      const namaSlug = pembayarNama.replace(/[^a-zA-Z0-9]/g, "-");
      pdf.save(`Kuitansi-LIMAN-PINTAR-${periodeSlug}-${namaSlug}.pdf`);
    } catch (err) {
      console.error("Gagal membuat PDF kuitansi:", err);
      // Fallback emergency download
      try {
        const { jsPDF: FallbackJsPDF } = await import("jspdf");
        const fallbackPdf = new FallbackJsPDF();
        fallbackPdf.text("Kuitansi LIMAN PINTAR - " + (activeIuran.periode || ""), 20, 20);
        fallbackPdf.text("Nomor KK: " + (activeIuran.nomor_kk || ""), 20, 30);
        fallbackPdf.text("Total: " + formatRupiah(totalNominal), 20, 40);
        fallbackPdf.save("Kuitansi-LIMAN-PINTAR.pdf");
      } catch (fbErr) {
        console.error("Emergency PDF download error:", fbErr);
      }
    } finally {
      setIsDownloading(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div ref={dialogRef} tabIndex={-1}       role="dialog"
      aria-modal="true"
      aria-labelledby="receipt-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-ink/50 animate-in fade-in duration-200"
    >
      <div className="bg-white border border-border-primary w-full max-w-3xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[94vh]">
        {/* Modal Top Control Bar (Hidden on browser print) */}
        <header className="no-print flex items-center justify-between px-3 sm:px-6 py-3 border-b border-border-primary bg-page-bg gap-2 shrink-0">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            <span className="p-1 sm:p-1.5 rounded-md bg-brand-blue-tint text-brand-blue-press shrink-0">
              <ShieldCheck size={18} weight="duotone" />
            </span>
            <div className="flex flex-col min-w-0">
              <h3 id="receipt-modal-title" className="font-headline text-sm sm:text-base font-semibold sm:font-bold text-slate-900 whitespace-nowrap">
                <span className="sm:hidden">Kuitansi Digital</span>
                <span className="hidden sm:inline">Pratinjau Kuitansi Digital</span>
              </h3>
              <span className="text-xs text-slate-500 font-medium hidden sm:inline">
                Dokumen resmi ber-QR Code validasi sistem LIMAN PINTAR
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* Period Selector on Desktop (>= sm) */}
            {availableIuranList && availableIuranList.length > 1 && (
              <div className="hidden sm:flex items-center gap-1.5 mr-1">
                <label htmlFor="select-kuitansi-periode" className="text-xs text-slate-500 font-medium hidden md:inline">
                  Periode:
                </label>
                <select
                  id="select-kuitansi-periode"
                  value={activeIuran.id}
                  onChange={(e) => {
                    const found = availableIuranList.find((item) => item.id === e.target.value);
                    if (found) setSelectedIuranState(found);
                  }}
                  className="text-base font-semibold text-slate-800 bg-white border border-border-interactive rounded-md px-2.5 py-1.5 focus:border-brand-amber focus:outline-none shadow-2xs"
                >
                  {availableIuranList.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.periode}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Download PDF Button */}
            <button
              type="button"
              onClick={handleDownloadPDF}
              disabled={isDownloading}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs sm:px-3.5 sm:py-2 sm:text-sm rounded-md bg-brand-blue hover:bg-brand-blue text-white font-label font-semibold shadow-sm transition-all active:scale-[0.99] disabled:opacity-60 cursor-pointer shrink-0 whitespace-nowrap"
            >
              {isDownloading ? (
                <>
                  <CircleNotch size={15} weight="bold" className="animate-spin shrink-0" />
                  <span className="hidden sm:inline">Membuat PDF...</span>
                  <span className="sm:hidden">PDF...</span>
                </>
              ) : (
                <>
                  <DownloadSimple size={15} weight="bold" className="shrink-0" />
                  <span className="hidden sm:inline">Unduh File PDF</span>
                  <span className="sm:hidden">Unduh PDF</span>
                </>
              )}
            </button>

            {/* Print Button */}
            <button
              type="button"
              onClick={handlePrint}
              aria-label="Cetak kuitansi"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs sm:px-3.5 sm:py-2 sm:text-sm rounded-md bg-white border border-border-primary hover:bg-slate-50 text-slate-700 font-label font-semibold shadow-sm transition-colors cursor-pointer shrink-0"
            >
              <Printer size={15} weight="bold" className="shrink-0" />
              <span className="hidden sm:inline">Cetak / Print</span>
            </button>

            {/* Close Button */}
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup jendela kuitansi"
              className="inline-flex items-center justify-center px-2 py-1.5 sm:px-2.5 sm:py-2 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
            >
              <X size={18} weight="bold" />
            </button>
          </div>
        </header>

        {/* Compact Mobile Period Selector Bar when multiple receipts exist */}
        {availableIuranList && availableIuranList.length > 1 && (
          <div className="no-print sm:hidden flex items-center justify-between gap-2 px-3 py-2 bg-white border-b border-border-primary shrink-0">
            <label htmlFor="select-kuitansi-periode-mobile" className="text-xs text-slate-600 font-medium shrink-0">
              Pilih Periode Kuitansi:
            </label>
            <select
              id="select-kuitansi-periode-mobile"
              value={activeIuran.id}
              onChange={(e) => {
                const found = availableIuranList.find((item) => item.id === e.target.value);
                if (found) setSelectedIuranState(found);
              }}
              className="text-base font-semibold text-slate-800 bg-white border border-border-interactive rounded-md px-2.5 py-1 focus:border-brand-amber focus:outline-none max-w-[170px]"
            >
              {availableIuranList.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.periode}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Modal Scrollable Container */}
        <div className="p-3 sm:p-6 pb-8 sm:pb-6 overflow-y-auto bg-slate-100/60 flex-1 min-h-0">
          {/* A5 Landscape / A4 Proportional Document Canvas */}
          <div
            ref={receiptRef}
            className="w-full max-w-[700px] mx-auto bg-white border border-border-primary rounded-xl shadow-sm p-4 sm:p-8 flex flex-col gap-4 sm:gap-5 text-slate-800 font-body select-none"
          >
            {/* =========================================================================
                BAGIAN 1 — KOP & IDENTITAS DOKUMEN
               ========================================================================= */}
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 sm:gap-4 pb-4 border-b-2 border-slate-900">
              {/* Kiri: Logo + Identitas Wilayah */}
              <div className="flex items-start gap-3">
                <div className="shrink-0 pt-0.5">
                  <LimanLogo size={42} className="w-9 h-9 sm:w-[46px] sm:h-[46px]" />
                </div>
                <div className="flex flex-col min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-headline text-base sm:text-xl font-bold tracking-tight text-slate-900">
                      LIMAN PINTAR
                    </span>
                    <span className="text-xs font-bold px-2 py-0.5 rounded bg-sky-100 text-brand-blue-press shrink-0">
                      Resmi RT/RW
                    </span>
                  </div>
                  <p className="font-headline text-xs sm:text-sm font-semibold text-slate-700 break-words">
                    Sistem Informasi & Pelayanan Lingkungan • RT {rt} / RW {rw}
                  </p>
                  <p className="text-xs text-slate-500 leading-tight mt-0.5 break-words">
                    Sekretariat RT {rt} / RW {rw} • Desa Munjul • Kec. Munjul
                  </p>
                </div>
              </div>

              {/* Kanan: Judul Dokumen, Nomor Kuitansi & Status Pill */}
              <div className="flex flex-col sm:items-end text-left sm:text-right gap-1.5 shrink-0">
                <span className="font-headline text-sm sm:text-lg font-bold text-slate-900 uppercase tracking-tight">
                  Kuitansi Pembayaran Digital
                </span>
                <span className="font-mono text-xs text-slate-600 font-semibold break-all sm:break-normal">
                  No: {receiptNumber}
                </span>
                <div>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-badge bg-brand-green-tint text-brand-green-dark border border-brand-green-border text-xs sm:text-xs font-bold">
                    <CheckCircle size={14} weight="fill" className="text-brand-green-dark shrink-0" />
                    <span>LUNAS & TERVERIFIKASI</span>
                  </span>
                </div>
              </div>
            </div>

            {/* =========================================================================
                BAGIAN 2 — INFORMASI WAJIB IURAN (Grid 2 Kolom dalam Kotak #F8FAFC)
               ========================================================================= */}
            <div className="bg-page-bg border border-border-primary rounded-[10px] p-3.5 sm:p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs sm:text-sm">
              {/* Kolom Kiri */}
              <div className="flex flex-col gap-2 sm:pr-4 sm:border-r border-border-primary min-w-0">
                <div className="flex items-start justify-between gap-3">
                  <span className="text-slate-500 font-medium shrink-0">Nama Pembayar / KK</span>
                  <strong className="text-slate-900 text-right break-words min-w-0">
                    {pembayarNama}
                  </strong>
                </div>
                <div className="flex items-start justify-between gap-3">
                  <span className="text-slate-500 font-medium shrink-0">Nomor Kartu Keluarga</span>
                  <span className="font-mono font-semibold text-slate-800 text-right break-all sm:break-normal">
                    {activeIuran.nomor_kk || "-"}
                  </span>
                </div>
                <div className="flex items-start justify-between gap-3">
                  <span className="text-slate-500 font-medium shrink-0">NIK (UU PDP)</span>
                  <span className="font-mono font-medium text-slate-700 text-right break-all sm:break-normal">
                    {maskNik(nik)}
                  </span>
                </div>
              </div>

              {/* Kolom Kanan */}
              <div className="flex flex-col gap-2 sm:pl-2 min-w-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-border-primary">
                <div className="flex items-start justify-between gap-3">
                  <span className="text-slate-500 font-medium shrink-0">Periode Tagihan</span>
                  <strong className="text-slate-900 text-right break-words min-w-0">
                    {activeIuran.periode || "-"}
                  </strong>
                </div>
                <div className="flex items-start justify-between gap-3">
                  <span className="text-slate-500 font-medium shrink-0">Metode Bayar</span>
                  <span className="font-semibold text-slate-800 text-right break-words min-w-0">
                    {activeIuran.metode_bayar || "Transfer Bank"}
                  </span>
                </div>
                <div className="flex items-start justify-between gap-3">
                  <span className="text-slate-500 font-medium shrink-0">Waktu Pelunasan</span>
                  <span className="font-medium text-slate-700 text-right break-words min-w-0">
                    {tanggalBayarFormatted}
                  </span>
                </div>
              </div>
            </div>

            {/* =========================================================================
                BAGIAN 3 — RINCIAN PEMBAYARAN (Mobile Card Rows + Desktop/Print Table)
               ========================================================================= */}
            <div className="border border-border-primary rounded-lg overflow-hidden text-xs sm:text-sm">
              {/* Mobile Flexible Rows (< 640px, hidden on print) */}
              <div className="sm:hidden print:hidden divide-y divide-border-primary bg-white">
                <div className="bg-page-bg px-3.5 py-2 text-xs font-semibold text-slate-600 flex justify-between">
                  <span>Rincian Pembayaran</span>
                  <span>Nominal</span>
                </div>

                {/* Item 1: Pokok Iuran */}
                <div className="p-3.5 flex justify-between items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-slate-900 break-words leading-snug">
                      {activeIuran.jenis_iuran || "Iuran Kebersihan & Sampah Bulanan"}
                    </p>
                    <span className="text-xs text-slate-500 block mt-0.5 break-words">
                      Periode {activeIuran.periode || "-"}
                    </span>
                  </div>
                  <span className="shrink-0 whitespace-nowrap font-semibold text-slate-900 tabular-nums">
                    {formatRupiah(nominalPokok)}
                  </span>
                </div>

                {/* Item 2: Denda Keterlambatan */}
                {denda > 0 && (
                  <div className="p-3.5 flex justify-between items-start gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-rose-800 break-words leading-snug">
                        Denda Keterlambatan Pembayaran
                      </p>
                      <span className="text-xs text-rose-700 block mt-0.5 break-words">
                        Akumulasi Tunggakan Bulanan
                      </span>
                    </div>
                    <span className="shrink-0 whitespace-nowrap font-semibold text-rose-800 tabular-nums">
                      {formatRupiah(denda)}
                    </span>
                  </div>
                )}

                {/* Item 3: Kode Unik Transfer */}
                {kodeUnik > 0 && (
                  <div className="p-3.5 flex justify-between items-start gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-slate-800 break-words leading-snug">
                        Kode Unik Transfer
                      </p>
                      <span className="text-xs text-slate-500 block mt-0.5">
                        Verifikasi Otomatis Sistem
                      </span>
                    </div>
                    <span className="shrink-0 whitespace-nowrap font-semibold text-slate-800 tabular-nums">
                      {formatRupiah(kodeUnik)}
                    </span>
                  </div>
                )}
              </div>

              {/* Desktop & Print Formal Table (>= 640px or during print) */}
              <div className="hidden sm:block print:block">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-page-bg border-b border-border-primary text-slate-600 font-semibold text-xs">
                      <th scope="col" className="py-2.5 px-3 text-center w-12">No</th>
                      <th scope="col" className="py-2.5 px-3">Uraian Pembayaran</th>
                      <th scope="col" className="py-2.5 px-3">Keterangan</th>
                      <th scope="col" className="py-2.5 px-3 text-right">Nominal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-primary">
                    {/* Baris Pokok Iuran */}
                    <tr>
                      <td className="py-2 px-3 text-center text-slate-500 font-medium">1</td>
                      <td className="py-2 px-3 font-medium text-slate-900">
                        {activeIuran.jenis_iuran || "Iuran Kebersihan & Sampah Bulanan"}
                      </td>
                      <td className="py-2 px-3 text-slate-600">
                        Periode {activeIuran.periode || "-"}
                      </td>
                      <td className="py-2 px-3 text-right font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                        {formatRupiah(nominalPokok)}
                      </td>
                    </tr>

                    {/* Baris Tambahan: Denda Keterlambatan (hanya jika ada) */}
                    {denda > 0 && (
                      <tr>
                        <td className="py-2 px-3 text-center text-slate-500 font-medium">2</td>
                        <td className="py-2 px-3 font-medium text-rose-800">
                          Denda Keterlambatan Pembayaran
                        </td>
                        <td className="py-2 px-3 text-rose-700 text-xs">
                          Akumulasi Tunggakan Bulanan
                        </td>
                        <td className="py-2 px-3 text-right font-semibold text-rose-800 tabular-nums whitespace-nowrap">
                          {formatRupiah(denda)}
                        </td>
                      </tr>
                    )}

                    {/* Baris Tambahan: Kode Unik Transfer (hanya jika ada) */}
                    {kodeUnik > 0 && (
                      <tr>
                        <td className="py-2 px-3 text-center text-slate-500 font-medium">
                          {denda > 0 ? "3" : "2"}
                        </td>
                        <td className="py-2 px-3 font-medium text-slate-800">
                          Kode Unik Transfer
                        </td>
                        <td className="py-2 px-3 text-slate-600 text-xs">
                          Verifikasi Otomatis Sistem
                        </td>
                        <td className="py-2 px-3 text-right font-semibold text-slate-800 tabular-nums whitespace-nowrap">
                          {formatRupiah(kodeUnik)}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* Baris Total Diterima (Responsif & Terjamin Utuh di Mobile & Desktop) */}
              <div className="bg-brand-blue-tint border-t-2 border-brand-blue-border px-3.5 py-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2">
                <span className="font-headline font-bold text-slate-900 text-xs sm:text-base">
                  Total Pembayaran Diterima
                </span>
                <span className="font-headline text-base sm:text-xl font-bold text-brand-blue-press whitespace-nowrap tabular-nums">
                  {formatRupiah(totalNominal)}
                </span>
              </div>

              {/* Sub-baris Terbilang */}
              <div className="bg-brand-blue-tint/60 px-3.5 py-2 border-t border-brand-blue-border/80 text-xs text-slate-700 flex flex-wrap items-center gap-1.5">
                <span className="font-semibold text-slate-600">Terbilang:</span>
                <span className="italic font-medium text-brand-blue-press break-words">
                  &ldquo;{terbilangText}&rdquo;
                </span>
              </div>
            </div>

            {/* =========================================================================
                BAGIAN 4 — OTENTIKASI QR CODE & PENGESAHAN BENDAHARA
               ========================================================================= */}
            <div className="pt-1 grid grid-cols-1 sm:grid-cols-12 gap-3.5 sm:gap-4 items-center">
              {/* Kiri: QR Code Asli & Instruksi Pemindaian */}
              <div className="sm:col-span-7 flex items-center gap-3 p-3 rounded-lg border border-border-primary bg-white">
                <div className="shrink-0 p-1.5 bg-white border border-slate-200 rounded-md shadow-sm">
                  <QRCodeSVG value={qrPayload} size={74} level="M" />
                </div>
                <div className="flex flex-col gap-0.5 min-w-0">
                  <span className="font-headline text-xs font-bold text-slate-900">
                    Otentikasi Kuitansi Digital
                  </span>
                  <p className="text-xs text-slate-500 leading-relaxed break-words">
                    Pindai QR Code ini untuk memverifikasi keaslian kuitansi digital langsung ke database LIMAN PINTAR.
                  </p>
                  <span className="font-mono text-xs text-emerald-700 font-semibold mt-0.5">
                    STATUS: LUNAS & TERSINKRONISASI
                  </span>
                </div>
              </div>

              {/* Kanan: Blok Pengesahan Digital Bendahara */}
              <div className="sm:col-span-5 flex flex-col items-center sm:items-end text-center sm:text-right p-3 rounded-lg border border-border-primary bg-page-bg">
                <span className="text-xs text-slate-500 font-medium">
                  Disahkan secara elektronik oleh,
                </span>
                <strong className="font-headline text-xs sm:text-sm text-slate-900 mt-0.5 break-words">
                  Bendahara RT {rt} / RW {rw}, Desa Munjul
                </strong>
                <div className="my-1.5 px-3 py-1 rounded bg-brand-green-tint border border-brand-green-border text-brand-green-dark font-mono text-xs font-bold">
                  TERVERIFIKASI SISTEM
                </div>
                <span className="text-xs font-semibold text-slate-800 underline decoration-slate-300">
                  {bendaharaNama || activeIuran.verified_by || `Bendahara RT ${rt}`}
                </span>
              </div>
            </div>

            {/* =========================================================================
                BAGIAN 5 — FOOTER KUITANSI
               ========================================================================= */}
            <footer className="pt-3 border-t border-border-primary text-center text-xs sm:text-xs text-slate-500 font-medium leading-relaxed break-words">
              Dokumen ini sah sebagai bukti pembayaran resmi tanpa memerlukan tanda tangan basah • LIMAN PINTAR — Programmer: Ovada Dharma Yudha
            </footer>
          </div>
        </div>
      </div>
    </div>
  );
}

export default KuitansiModal;
