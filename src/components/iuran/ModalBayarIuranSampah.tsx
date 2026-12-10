"use client";

import { useDialogFocus } from "@/components/ui/Modal";
import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  X,
  Copy,
  Check,
  UploadSimple,
  QrCode,
  CreditCard,
  Bank,
  WarningCircle,
  ArrowsClockwise,
  WhatsappLogo,
} from "@/components/ui/icons";
import { formatRupiah, formatWhatsAppUrl } from "@/lib/utils";
import { uploadBuktiPembayaran } from "@/lib/supabase/storage";
import { compressImage } from "@/lib/imageCompression";
import {
  kirimBuktiPembayaranAction,
  getPengaturanLingkunganAction,
} from "@/app/actions/iuran";
import type { IuranWarga, PengaturanLingkungan } from "@/types/database";

interface ModalBayarIuranSampahProps {
  isOpen: boolean;
  onClose: () => void;
  unpaidBills: IuranWarga[];
  nomorKK: string;
  defaultNama: string;
  userId: string;
  onSuccess: (updatedInfo?: { iuranIds: string[]; metodeBayar: string; totalTransfer: number }) => void;
}

export function ModalBayarIuranSampah({
  isOpen,
  onClose,
  unpaidBills,
  nomorKK,
  defaultNama,
  userId,
  onSuccess,
}: ModalBayarIuranSampahProps) {
  const [uniqueCode, setUniqueCode] = useState<number>(101);
  const [namaPengirim, setNamaPengirim] = useState(defaultNama || "");
  const [metodeBayar, setMetodeBayar] = useState<string>("Transfer Bank");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [showQris, setShowQris] = useState<boolean>(false);

  const [copiedNominal, setCopiedNominal] = useState(false);
  const [copiedRekening, setCopiedRekening] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Dynamic environment settings
  const [pengaturan, setPengaturan] = useState<PengaturanLingkungan | null>(null);

  // Multi-month bill selection (Item 8)
  const [selectedBillIds, setSelectedBillIds] = useState<string[]>([]);

  // Post-submission confirmation screen (Item 9)
  const [isSuccess, setIsSuccess] = useState(false);
  const [submittedInfo, setSubmittedInfo] = useState<{
    periodeText: string;
    total: number;
    uniqueCode: number;
    namaPengirim: string;
  } | null>(null);

  // Load environment settings on mount
  useEffect(() => {
    let mounted = true;
    getPengaturanLingkunganAction().then((res) => {
      if (mounted && res.success && res.data) {
        setPengaturan(res.data);
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  // Reset state whenever modal opens
  useEffect(() => {
    if (isOpen) {
      const code = Math.floor(101 + Math.random() * 898);
      setUniqueCode(code);
      setNamaPengirim(defaultNama || "");
      setSelectedFile(null);
      setPreviewUrl(null);
      setErrorMessage(null);
      setShowQris(false);
      setIsSuccess(false);
      setSubmittedInfo(null);
      setSelectedBillIds(unpaidBills.map((b) => b.id));
    }
  }, [isOpen, defaultNama, unpaidBills]);

  // Clean up preview object URL on unmount or file change
  useEffect(() => {
    return () => {
      if (previewUrl && previewUrl.startsWith("blob:")) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  // Filter selected bills
  const selectedBills = useMemo(() => {
    return unpaidBills.filter((b) => selectedBillIds.includes(b.id));
  }, [unpaidBills, selectedBillIds]);

  // Calculate base total for selected bills
  const totalPokokDanDenda = useMemo(() => {
    return selectedBills.reduce((acc, bill) => {
      const pokok = bill.nominal_pokok !== undefined ? bill.nominal_pokok : 25000;
      const denda = bill.denda !== undefined ? bill.denda : 0;
      return acc + (pokok + denda);
    }, 0);
  }, [selectedBills]);

  // Total with unique code
  const totalWajibTransfer = totalPokokDanDenda + uniqueCode;

  const handleToggleBill = (billId: string) => {
    setSelectedBillIds((prev) => {
      if (prev.includes(billId)) {
        if (prev.length === 1) return prev; // Keep at least one bill selected
        return prev.filter((id) => id !== billId);
      } else {
        return [...prev, billId];
      }
    });
  };

  const handleSelectAllBills = () => {
    if (selectedBillIds.length === unpaidBills.length) {
      if (unpaidBills.length > 0) setSelectedBillIds([unpaidBills[0].id]);
    } else {
      setSelectedBillIds(unpaidBills.map((b) => b.id));
    }
  };

  const handleCopyNominal = () => {
    navigator.clipboard.writeText(totalWajibTransfer.toString());
    setCopiedNominal(true);
    setTimeout(() => setCopiedNominal(false), 2000);
  };

  const nomorRekeningTarget = pengaturan?.nomor_rekening || "1310019283741";
  const namaBankTarget = pengaturan?.nama_bank || "Bank Mandiri";
  const pemilikRekeningTarget = pengaturan?.nama_pemilik_rekening || "Kas RT 006 / RW 003";

  const handleCopyRekening = () => {
    navigator.clipboard.writeText(nomorRekeningTarget.replace(/\D/g, ""));
    setCopiedRekening(true);
    setTimeout(() => setCopiedRekening(false), 2000);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const validTypes = ["image/jpeg", "image/png", "image/webp"];
    if (!validTypes.includes(file.type)) {
      setErrorMessage("Format berkas harus berupa JPG, PNG, atau WEBP.");
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setErrorMessage("Ukuran berkas mentah maksimal 10MB.");
      return;
    }

    setErrorMessage(null);
    const compressedFile = await compressImage(file, { maxWidth: 1280, quality: 0.75 });
    setSelectedFile(compressedFile);
    if (previewUrl && previewUrl.startsWith("blob:")) {
      URL.revokeObjectURL(previewUrl);
    }
    setPreviewUrl(URL.createObjectURL(compressedFile));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedBillIds.length === 0) {
      setErrorMessage("Pilih minimal satu periode tagihan yang ingin dibayar.");
      return;
    }

    if (!selectedFile) {
      setErrorMessage("Silakan pilih atau unggah foto bukti transfer terlebih dahulu.");
      return;
    }

    if (!namaPengirim.trim()) {
      setErrorMessage("Nama pengirim / pemilik rekening wajib diisi.");
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      // 1. Upload proof to Supabase Storage bucket 'bukti-pembayaran' (randomized UUID filename)
      const { url, error: uploadErr } = await uploadBuktiPembayaran(userId, selectedFile);
      if (uploadErr || !url) {
        throw new Error(uploadErr || "Gagal mengunggah foto bukti pembayaran.");
      }

      // 2. Submit payment proof server action
      const res = await kirimBuktiPembayaranAction({
        nomor_kk: nomorKK,
        iuran_ids: selectedBillIds,
        nama_pengirim: namaPengirim.trim(),
        metode_bayar: metodeBayar,
        kode_unik: uniqueCode,
        total_transfer: totalWajibTransfer,
        bukti_bayar_url: url,
      });

      if (!res.success) {
        throw new Error(res.error || "Gagal mencatat konfirmasi pembayaran.");
      }

      setSubmittedInfo({
        periodeText: selectedBills.map((b) => b.periode).join(", "),
        total: totalWajibTransfer,
        uniqueCode: uniqueCode,
        namaPengirim: namaPengirim.trim(),
      });
      setIsSuccess(true);
      onSuccess({
        iuranIds: selectedBillIds,
        metodeBayar,
        totalTransfer: totalWajibTransfer,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Terjadi kesalahan saat memproses pembayaran.";
      setErrorMessage(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogFocus(isOpen, dialogRef, onClose);

  if (!isOpen) return null;

  return (
    <div ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-ink/50 overflow-y-auto">
      <div className="relative w-full max-w-xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col my-auto max-h-[92vh]">
        {/* Header */}
        <div className="p-4 sm:p-5 bg-brand-blue text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center text-white shrink-0">
              <Bank size={24} weight="duotone" />
            </span>
            <div>
              <h2 className="font-headline text-base sm:text-lg font-bold leading-tight">
                Pembayaran Iuran Lingkungan
              </h2>
              <p className="text-xs text-white/80 mt-0.5">
                KK: {nomorKK} - RT 006 / RW 003, Desa Munjul
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="w-11 h-11 rounded-control bg-white/20 hover:bg-white/30 text-white flex items-center justify-center transition-colors shrink-0"
          >
            <X size={18} weight="bold" />
          </button>
        </div>

        {/* Success Confirmation View (Item 9) */}
        {isSuccess && submittedInfo ? (
          <div className="p-5 sm:p-8 flex flex-col items-center text-center gap-4 overflow-y-auto">
            <div className="w-16 h-16 rounded-control bg-emerald-100 text-brand-green-dark flex items-center justify-center shadow-inner">
              <Check size={36} weight="bold" />
            </div>

            <div className="flex flex-col gap-1">
              <h3 className="font-headline text-lg sm:text-xl font-bold text-slate-900">
                Bukti Pembayaran Berhasil Dikirim!
              </h3>
              <p className="text-xs text-slate-600 max-w-md">
                Terima kasih. Konfirmasi pembayaran Anda telah dicatat ke antrean verifikasi Bendahara RT 006 / RW 003, Desa Munjul.
              </p>
            </div>

            <div className="w-full rounded-xl bg-slate-50 border border-slate-200 p-4 text-xs text-left flex flex-col gap-2">
              <div className="flex justify-between border-b border-slate-200 pb-1.5">
                <span className="text-slate-500">Nomor Kartu Keluarga:</span>
                <span className="font-semibold text-slate-800">{nomorKK}</span>
              </div>
              <div className="flex justify-between border-b border-slate-200 pb-1.5">
                <span className="text-slate-500">Nama Pengirim:</span>
                <span className="font-semibold text-slate-800">{submittedInfo.namaPengirim}</span>
              </div>
              <div className="flex justify-between border-b border-slate-200 pb-1.5">
                <span className="text-slate-500">Periode Dibayar:</span>
                <span className="font-semibold text-slate-800">{submittedInfo.periodeText}</span>
              </div>
              <div className="flex justify-between border-b border-slate-200 pb-1.5">
                <span className="text-slate-500">Kode Unik Transfer:</span>
                <span className="font-mono font-bold text-sky-700">{submittedInfo.uniqueCode}</span>
              </div>
              <div className="flex justify-between pt-1 font-bold">
                <span className="text-slate-700">Total Ditransfer:</span>
                <span className="text-brand-blue-press font-headline text-sm sm:text-base">
                  {formatRupiah(submittedInfo.total)}
                </span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 w-full mt-2">
              <a
                href={formatWhatsAppUrl(
                  pengaturan?.no_wa_bendahara || "6281234567890",
                  `Halo Bendahara RT 006 / RW 003 Desa Munjul, saya telah melakukan pembayaran iuran lingkungan LIMAN PINTAR.\n\nDetail Pembayaran:\n- No. KK: ${nomorKK}\n- Nama Pengirim: ${submittedInfo.namaPengirim}\n- Periode: ${submittedInfo.periodeText}\n- Total Transfer: ${formatRupiah(submittedInfo.total)}\n- Kode Unik: ${submittedInfo.uniqueCode}\n\nMohon dikonfirmasi dan diverifikasi melalui sistem LIMAN PINTAR. Terima kasih.`
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-brand-green-dark hover:bg-brand-green-dark text-white text-xs font-bold shadow-sm transition-all"
              >
                <WhatsappLogo size={18} weight="fill" />
                <span>Konfirmasi via WhatsApp Bendahara</span>
              </a>

              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-100 text-xs font-semibold transition-colors"
              >
                Selesai & Tutup
              </button>
            </div>
          </div>
        ) : (
          /* Form Input */
          <form onSubmit={handleSubmit} className="p-4 sm:p-6 overflow-y-auto flex flex-col gap-5 text-slate-800 text-xs sm:text-sm">
            {errorMessage && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 flex items-start gap-2.5">
                <WarningCircle size={20} weight="duotone" className="text-rose-600 shrink-0 mt-0.5" />
                <span className="text-xs leading-relaxed">{errorMessage}</span>
              </div>
            )}

            {/* 1. Rincian Tagihan & Tunggakan dengan Pilihan Multi-Bulan */}
            <div className="rounded-xl border border-slate-200 bg-page-bg p-4 flex flex-col gap-2.5">
              <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                <span className="font-bold text-slate-900 text-xs">
                  Pilih Periode Tagihan ({selectedBillIds.length} dari {unpaidBills.length} dipilih)
                </span>
                {unpaidBills.length > 1 && (
                  <button
                    type="button"
                    onClick={handleSelectAllBills}
                    className="text-xs font-semibold text-sky-700 hover:text-sky-800 underline"
                  >
                    {selectedBillIds.length === unpaidBills.length ? "Pilih 1 Saja" : "Pilih Semua"}
                  </button>
                )}
              </div>

              <div className="flex flex-col gap-1.5 max-h-40 overflow-y-auto pr-1">
                {unpaidBills.map((bill) => {
                  const isSelected = selectedBillIds.includes(bill.id);
                  const pokok = bill.nominal_pokok !== undefined ? bill.nominal_pokok : 25000;
                  const denda = bill.denda !== undefined ? bill.denda : 0;
                  const subtotal = pokok + denda;
                  const isOverdue = denda > 0 || (bill.status || "").toLowerCase() === "menunggak";

                  return (
                    <label
                      key={bill.id}
                      className={`flex items-center justify-between py-2 px-2.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                        isSelected
                          ? "bg-sky-50/70 border-sky-300"
                          : "bg-white border-slate-200 opacity-60 hover:opacity-100"
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => handleToggleBill(bill.id)}
                          className="w-4 h-4 rounded text-brand-blue-press focus:ring-brand-amber border-slate-300"
                        />
                        <div className="flex flex-col">
                          <span className="font-semibold text-slate-900">
                            {bill.periode}
                          </span>
                          <span className="text-xs text-slate-500">
                            Pokok: {formatRupiah(pokok)}
                            {denda > 0 && ` + Denda: ${formatRupiah(denda)}`}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {isOverdue && (
                          <span className="px-1.5 py-0.5 text-xs font-bold rounded bg-rose-100 text-rose-700 border border-rose-200">
                            Menunggak
                          </span>
                        )}
                        <span className="font-bold text-slate-900 tabular-nums">
                          {formatRupiah(subtotal)}
                        </span>
                      </div>
                    </label>
                  );
                })}
              </div>

              <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-xs font-semibold text-slate-600">
                <span>Subtotal Periode Terpilih ({selectedBills.length} bulan):</span>
                <span className="text-slate-900 font-bold">{formatRupiah(totalPokokDanDenda)}</span>
              </div>
            </div>

            {/* 2. Total Wajib Transfer + Kode Unik Otomatis */}
            <div className="rounded-xl border-2 border-sky-400 bg-brand-blue-tint p-4 sm:p-5 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold text-sky-900 block">
                    Total Wajib Transfer (+ Kode Unik)
                  </span>
                  <p className="text-xs text-sky-700">
                    Termasuk 3 digit verifikasi otomatis: <strong className="font-mono text-sky-900 font-bold">{uniqueCode}</strong>
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleCopyNominal}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-sky-300 text-sky-800 text-xs font-bold hover:bg-sky-100 shadow-sm transition-colors active:scale-95"
                >
                  {copiedNominal ? (
                    <>
                      <Check size={14} weight="bold" className="text-emerald-600" />
                      <span className="text-emerald-700">Tersalin!</span>
                    </>
                  ) : (
                    <>
                      <Copy size={14} weight="bold" />
                      <span>Salin Nominal</span>
                    </>
                  )}
                </button>
              </div>

              <div className="flex items-baseline justify-between pt-1 border-t border-sky-200/70">
                <span className="font-headline text-2xl sm:text-3xl font-extrabold text-brand-blue-press tabular-nums tracking-tight">
                  {formatRupiah(totalWajibTransfer)}
                </span>
                <span className="text-xs font-mono text-sky-800 bg-sky-200/70 px-2 py-0.5 rounded font-bold">
                  Kode: {uniqueCode}
                </span>
              </div>

              <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-300 text-amber-900 text-xs leading-relaxed flex items-start gap-2">
                <WarningCircle size={16} weight="duotone" className="text-amber-700 shrink-0 mt-0.5" />
                <span>
                  <strong>PENTING:</strong> Mohon transfer <strong>tepat hingga 3 digit terakhir</strong> ({formatRupiah(totalWajibTransfer)}) agar Bendahara RT dapat mengenali dan menyetujui transaksi Anda seketika.
                </span>
              </div>
            </div>

            {/* 3. Rekening Tujuan Kas RT & Opsi QRIS */}
            <div className="rounded-xl border border-slate-200 p-4 flex flex-col gap-3">
              <span className="font-bold text-slate-900 text-xs">
                Tujuan Pembayaran Resmi Kas RT
              </span>

              {/* Rekening Utama */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="w-10 h-10 rounded-lg bg-blue-100 text-brand-blue-press flex items-center justify-center shrink-0">
                    <CreditCard size={22} weight="duotone" />
                  </span>
                  <div>
                    <span className="text-xs text-slate-500 font-medium block">
                      {namaBankTarget} - Kas RT 006 / RW 003
                    </span>
                    <strong className="font-mono text-base font-bold text-slate-900">
                      {nomorRekeningTarget}
                    </strong>
                    <span className="text-xs text-slate-500 block">
                      a.n. {pemilikRekeningTarget}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleCopyRekening}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-100 transition-colors shrink-0"
                >
                  {copiedRekening ? (
                    <>
                      <Check size={14} weight="bold" className="text-emerald-600" />
                      <span>No. Rek Tersalin!</span>
                    </>
                  ) : (
                    <>
                      <Copy size={14} weight="bold" />
                      <span>Salin No. Rek</span>
                    </>
                  )}
                </button>
              </div>

              {/* Toggle QRIS RT */}
              <button
                type="button"
                onClick={() => setShowQris(!showQris)}
                className="inline-flex items-center justify-center gap-2 py-2 px-3 rounded-lg bg-sky-50 text-sky-800 hover:bg-sky-100 border border-sky-200 text-xs font-semibold transition-colors"
              >
                <QrCode size={16} weight="bold" />
                <span>{showQris ? "Sembunyikan QRIS RT" : "Tampilkan Kode QRIS Kas RT"}</span>
              </button>

              {showQris && (
                <div className="p-4 rounded-xl bg-white border border-sky-200 flex flex-col items-center gap-2 text-center">
                  <div className="p-3 bg-white border-2 border-slate-800 rounded-xl shadow-sm">
                    <img
                      src={`https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=LIMAN_PINTAR_KAS_RT_006_NOMINAL_${totalWajibTransfer}`}
                      alt="QRIS Kas RT 006 LIMAN PINTAR"
                      className="w-40 h-40 object-contain select-none"
                    />
                  </div>
                  <div className="flex flex-col">
                    <span className="font-bold text-slate-900 text-xs">QRIS Kas RT 006 LIMAN PINTAR</span>
                    <span className="text-xs text-slate-500">NMID: ID1029384756102</span>
                    <span className="text-xs text-emerald-700 font-semibold mt-0.5">
                      Mendukung BCA, Mandiri, BRI, BNI, GoPay, OVO, Dana, ShopeePay
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* 4. Form Bukti Transfer */}
            <div className="rounded-xl border border-slate-200 p-4 flex flex-col gap-3.5">
              <span className="font-bold text-slate-900 text-xs">
                Unggah Bukti Transfer
              </span>

              {/* Input Nama Pengirim */}
              <div className="flex flex-col gap-1">
                <label htmlFor="nama_pengirim" className="text-xs font-semibold text-slate-700">
                  Nama Pengirim / Pemilik Rekening <span className="text-rose-500">*</span>
                </label>
                <input
                  id="nama_pengirim"
                  type="text"
                  required
                  value={namaPengirim}
                  onChange={(e) => setNamaPengirim(e.target.value)}
                  placeholder="Contoh: Budi Santoso"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-slate-900 text-base sm:text-base focus:ring-[3px] focus:ring-brand-amber focus:border-brand-amber outline-none"
                />
              </div>

              {/* Pilihan Metode Bayar */}
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-slate-700">
                  Metode Pembayaran
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {["Transfer Bank", "QRIS"].map((method) => (
                    <button
                      key={method}
                      type="button"
                      onClick={() => setMetodeBayar(method)}
                      className={`py-2 px-3 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                        metodeBayar === method
                          ? "bg-sky-50 border-sky-500 text-sky-800"
                          : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                      }`}
                    >
                      {method === "Transfer Bank" ? (
                        <Bank size={14} weight="bold" />
                      ) : (
                        <QrCode size={14} weight="bold" />
                      )}
                      <span>{method}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Upload Foto Bukti */}
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-slate-700">
                  Foto / Screenshot Bukti Transfer (JPG, PNG, WEBP maks 5MB) <span className="text-rose-500">*</span>
                </label>

                <label className="border-2 border-dashed border-slate-300 hover:border-sky-400 rounded-xl p-4 flex flex-col items-center justify-center gap-2 cursor-pointer bg-slate-50/50 hover:bg-sky-50/30 transition-colors">
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  <UploadSimple size={28} weight="duotone" className="text-sky-600" />
                  <span className="text-xs font-semibold text-sky-800">
                    {selectedFile ? "Ganti foto bukti transfer" : "Klik untuk memilih foto struk / tangkapan layar"}
                  </span>
                  <span className="text-xs text-slate-400">
                    {selectedFile ? `${selectedFile.name} (${(selectedFile.size / 1024).toFixed(0)} KB)` : "Format JPG, PNG, WEBP (maks 5MB)"}
                  </span>
                </label>

                {/* Image Preview */}
                {previewUrl && (
                  <div className="relative mt-2 p-2 rounded-xl border border-slate-200 bg-white flex flex-col items-center">
                    <span className="text-xs font-semibold text-slate-500 self-start mb-1">
                      Pratinjau Bukti Transfer:
                    </span>
                    <img
                      src={previewUrl}
                      alt="Pratinjau Bukti Transfer"
                      className="max-h-56 w-auto object-contain rounded-lg border border-slate-200 shadow-sm"
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Modal Actions */}
            <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200 shrink-0">
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                className="px-4 py-2.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-100 text-xs font-semibold transition-colors"
              >
                Batal
              </button>

              <button
                type="submit"
                disabled={isSubmitting || !selectedFile || selectedBillIds.length === 0}
                className={`px-5 py-2.5 rounded-lg text-white text-xs font-bold flex items-center gap-2 shadow-sm transition-all ${
                  isSubmitting || !selectedFile || selectedBillIds.length === 0
                    ? "bg-slate-300 text-slate-500 cursor-not-allowed"
                    : "bg-brand-blue hover:bg-brand-blue active:scale-[0.99]"
                }`}
              >
                {isSubmitting ? (
                  <>
                    <ArrowsClockwise size={16} weight="bold" className="animate-spin" />
                    <span>Mengunggah & Mengirim...</span>
                  </>
                ) : (
                  <>
                    <Check size={16} weight="bold" />
                    <span>Kirim Bukti Pembayaran</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
