"use client";

import { useDialogFocus } from "@/components/ui/Modal";
import React, { useState, useEffect, useRef } from "react";
import {
  X,
  Check,
  XCircle,
  MagnifyingGlassPlus,
  ArrowsClockwise,
  CreditCard,
  User,
  Calendar,
  WarningCircle,
  ArrowSquareOut,
  SpinnerGap,
} from "@/components/ui/icons";
import { formatRupiah } from "@/lib/utils";
import { getSignedPaymentProofUrl } from "@/lib/supabase/storage";

export interface VerificationSubmission {
  nomor_kk: string;
  nama_kepala_keluarga: string;
  blok_rumah: string;
  periods: string[];
  iuran_ids: string[];
  total_transfer: number;
  kode_unik?: number | null;
  nama_pengirim: string;
  metode_bayar: string;
  bukti_bayar_url: string;
  status: string;
  updated_at?: string;
  catatan_penolakan?: string | null;
}

interface LightboxBuktiTransferProps {
  isOpen: boolean;
  onClose: () => void;
  submission: VerificationSubmission | null;
  onApprove: (iuran_ids: string[]) => Promise<void>;
  onReject: (iuran_ids: string[], reason: string) => Promise<void>;
  isProcessing: boolean;
}

export function LightboxBuktiTransfer({
  isOpen,
  onClose,
  submission,
  onApprove,
  onReject,
  isProcessing,
}: LightboxBuktiTransferProps) {
  const [isRejectDialogOpen, setIsRejectDialogOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const [rejectError, setRejectError] = useState<string | null>(null);

  const [signedUrl, setSignedUrl] = useState<string | null>(null);
  const [isLoadingSignedUrl, setIsLoadingSignedUrl] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    if (isOpen && submission?.bukti_bayar_url) {
      setIsLoadingSignedUrl(true);
      getSignedPaymentProofUrl(submission.bukti_bayar_url, 300)
        .then((url) => {
          if (active) {
            setSignedUrl(url || submission.bukti_bayar_url);
            setIsLoadingSignedUrl(false);
          }
        })
        .catch(() => {
          if (active) {
            setSignedUrl(submission.bukti_bayar_url);
            setIsLoadingSignedUrl(false);
          }
        });
    } else {
      setSignedUrl(null);
    }
    return () => {
      active = false;
    };
  }, [isOpen, submission?.bukti_bayar_url]);

  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogFocus(isOpen && !!submission, dialogRef, onClose);

  if (!isOpen || !submission) return null;

  const handleConfirmReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectReason.trim()) {
      setRejectError("Tuliskan alasan penolakan secara jelas.");
      return;
    }
    setRejectError(null);
    await onReject(submission.iuran_ids, rejectReason.trim());
    setIsRejectDialogOpen(false);
    setRejectReason("");
  };

  return (
    <div ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-ink/80 overflow-y-auto">
      <div className="relative w-full max-w-4xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col my-auto max-h-[94vh]">
        {/* Top Header */}
        <div className="p-4 sm:p-5 bg-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center text-sky-400 shrink-0">
              <CreditCard size={24} weight="duotone" />
            </span>
            <div>
              <h2 className="font-headline text-base sm:text-lg font-bold text-white">
                Verifikasi Bukti Pembayaran Iuran Sampah
              </h2>
              <p className="text-xs text-slate-300">
                KK: {submission.nomor_kk} — {submission.nama_kepala_keluarga} ({submission.blok_rumah})
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isProcessing}
            aria-label="Tutup"
            className="w-11 h-11 rounded-control bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors shrink-0"
          >
            <X size={18} weight="bold" />
          </button>
        </div>

        {/* Content Body: Two-column Layout on large screens */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 bg-page-bg">
          {/* Left Column: Image Display (7 cols) */}
          <div className="lg:col-span-7 flex flex-col gap-3">
            <div className="flex items-center justify-between text-xs text-slate-600 font-semibold">
              <span>Foto Struk / Bukti Transfer:</span>
              {(signedUrl || submission.bukti_bayar_url) && (
                <a
                  href={signedUrl || submission.bukti_bayar_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-sky-700 hover:text-sky-900 text-xs font-bold transition-colors"
                >
                  <ArrowSquareOut size={14} weight="bold" />
                  <span>Buka Gambar Asli</span>
                </a>
              )}
            </div>

            <div className="relative w-full rounded-xl border border-slate-300 bg-slate-950/5 flex items-center justify-center min-h-[300px] max-h-[480px] p-2 overflow-hidden shadow-inner group">
              {isLoadingSignedUrl ? (
                <div className="flex flex-col items-center justify-center text-slate-500 gap-2 p-8">
                  <SpinnerGap size={32} className="animate-spin text-brand-blue-press" />
                  <span className="text-xs">Memuat berkas aman (Signed URL 5 Menit)...</span>
                </div>
              ) : signedUrl || submission.bukti_bayar_url ? (
                <img
                  src={signedUrl || submission.bukti_bayar_url}
                  alt="Bukti Transfer Iuran Sampah"
                  className="max-h-[460px] w-auto max-w-full object-contain rounded-lg shadow-sm transition-transform group-hover:scale-[1.01]"
                />
              ) : (
                <div className="flex flex-col items-center justify-center text-slate-400 gap-2 p-8">
                  <WarningCircle size={40} weight="duotone" />
                  <span className="text-xs">Foto bukti transfer tidak tersedia.</span>
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Transaction Details (5 cols) */}
          <div className="lg:col-span-5 flex flex-col justify-between gap-5 bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
            <div className="flex flex-col gap-4">
              <span className="font-bold text-slate-900 text-xs border-b border-slate-200 pb-2">
                Rincian Setoran Warga
              </span>

              {/* Total Transfer & Kode Unik Highlight */}
              <div className="p-4 rounded-xl bg-brand-blue-tint border border-sky-200 flex flex-col gap-1">
                <span className="text-xs font-bold text-sky-900">
                  Total Nominal Ditransfer
                </span>
                <p className="font-headline text-2xl sm:text-3xl font-extrabold text-brand-blue-press tabular-nums">
                  {formatRupiah(submission.total_transfer)}
                </p>
                <div className="flex items-center gap-2 mt-1">
                  <span className="inline-flex items-center px-2 py-0.5 rounded bg-sky-200/80 text-sky-900 font-mono text-xs font-bold">
                    Kode Unik: {submission.kode_unik || "—"}
                  </span>
                  <span className="text-xs text-sky-700 font-medium">
                    Metode: {submission.metode_bayar}
                  </span>
                </div>
              </div>

              {/* Sender & KK Metadata */}
              <div className="flex flex-col gap-2.5 text-xs text-slate-700">
                <div className="flex items-start justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-500">Nama Pengirim:</span>
                  <strong className="text-slate-900 font-semibold text-right">
                    {submission.nama_pengirim}
                  </strong>
                </div>

                <div className="flex items-start justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-500">Kepala Keluarga:</span>
                  <strong className="text-slate-900 font-semibold text-right">
                    {submission.nama_kepala_keluarga}
                  </strong>
                </div>

                <div className="flex items-start justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-500">Nomor KK:</span>
                  <span className="font-mono text-slate-800 font-medium text-right">
                    {submission.nomor_kk}
                  </span>
                </div>

                <div className="flex items-start justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-500">Alamat / Blok:</span>
                  <span className="text-slate-800 text-right">
                    {submission.blok_rumah}
                  </span>
                </div>

                <div className="flex items-start justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-500">Periode Dibayar:</span>
                  <span className="font-semibold text-slate-900 text-right max-w-[180px]">
                    {submission.periods.join(", ")}
                  </span>
                </div>

                <div className="flex items-start justify-between py-1.5">
                  <span className="text-slate-500">Status Saat Ini:</span>
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-badge text-xs font-bold bg-amber-100 text-amber-800 border border-amber-300">
                    Menunggu Verifikasi
                  </span>
                </div>
              </div>
            </div>

            {/* Rejection Dialog or Main Verification Buttons */}
            {isRejectDialogOpen ? (
              <form onSubmit={handleConfirmReject} className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 flex flex-col gap-2.5">
                <span className="font-bold text-rose-900 text-xs">
                  Alasan Penolakan Bukti Transfer:
                </span>
                {rejectError && (
                  <span className="text-xs text-rose-600 font-semibold">{rejectError}</span>
                )}
                <textarea
                  required
                  rows={2}
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="Contoh: Nominal transfer kurang Rp 1.000 / Struk buram tidak terbaca."
                  className="w-full p-2.5 rounded-lg border border-rose-300 text-slate-900 text-xs focus:ring-[3px] focus:ring-rose-500 outline-none resize-none"
                />
                <div className="flex items-center justify-end gap-2 mt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setIsRejectDialogOpen(false);
                      setRejectReason("");
                      setRejectError(null);
                    }}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 bg-white text-xs font-semibold hover:bg-slate-50"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={isProcessing}
                    className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm"
                  >
                    {isProcessing ? (
                      <ArrowsClockwise size={14} weight="bold" className="animate-spin" />
                    ) : (
                      <XCircle size={14} weight="bold" />
                    )}
                    <span>Konfirmasi Tolak</span>
                  </button>
                </div>
              </form>
            ) : (
              <div className="flex flex-col gap-2 pt-3 border-t border-slate-200">
                {/* Button 1: Setujui & Tandai Lunas */}
                <button
                  type="button"
                  disabled={isProcessing}
                  onClick={() => onApprove(submission.iuran_ids)}
                  className="w-full py-3 px-4 rounded-xl bg-brand-green-dark hover:bg-brand-green-dark text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-sm transition-all active:scale-[0.99]"
                >
                  {isProcessing ? (
                    <>
                      <ArrowsClockwise size={18} weight="bold" className="animate-spin" />
                      <span>Memproses Pembukuan...</span>
                    </>
                  ) : (
                    <>
                      <Check size={18} weight="bold" />
                      <span>Setujui & Tandai Lunas</span>
                    </>
                  )}
                </button>

                {/* Button 2: Tolak Bukti */}
                <button
                  type="button"
                  disabled={isProcessing}
                  onClick={() => setIsRejectDialogOpen(true)}
                  className="w-full py-2.5 px-4 rounded-xl bg-white hover:bg-rose-50 border border-rose-300 text-rose-700 font-semibold text-xs flex items-center justify-center gap-2 transition-colors"
                >
                  <XCircle size={16} weight="bold" />
                  <span>Tolak Bukti Transfer</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
