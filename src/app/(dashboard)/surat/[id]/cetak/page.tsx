"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Printer, ShieldCheck, WarningCircle, CheckCircle } from "@/components/ui/icons";
import { QRCodeSVG } from "qrcode.react";
import { LimanLogo } from "@/components/ui/LimanLogo";
import { createClient } from "@/lib/supabase/client";
import { getVerificationUrl } from "@/lib/utils";
import { getPengaturanLingkunganAction } from "@/app/actions/iuran";
import type { SuratPengantar, PengaturanLingkungan } from "@/types/database";

export default function CetakSuratPage() {
  const params = useParams();
  const suratId = params.id as string;

  const [surat, setSurat] = useState<SuratPengantar | null>(null);
  const [pengaturan, setPengaturan] = useState<PengaturanLingkungan | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const fetchSuratDetail = useCallback(async () => {
    setIsLoading(true);
    try {
      const supabase = createClient();
      const [suratRes, pengaturanRes] = await Promise.all([
        supabase
          .from("surat_pengantar")
          .select("*")
          .eq("id", suratId)
          .maybeSingle(),
        getPengaturanLingkunganAction(),
      ]);

      if (suratRes.error) throw suratRes.error;
      setSurat((suratRes.data as SuratPengantar) || null);
      if (pengaturanRes.success && pengaturanRes.data) {
        setPengaturan(pengaturanRes.data);
      }
    } catch (err) {
      console.warn("Gagal mengambil detail surat cetak:", err);
    } finally {
      setIsLoading(false);
    }
  }, [suratId]);

  useEffect(() => {
    fetchSuratDetail();
  }, [fetchSuratDetail]);

  const suratVerificationCode = surat?.qr_code_token || surat?.kode_verifikasi || suratId;
  const qrVerificationUrl = getVerificationUrl(suratVerificationCode);

  const normalizeWilayah = (val?: string | null, fallback?: string) => {
    if (!val) return fallback || "";
    const trimmed = val.trim();
    if (["02", "002", "05", "005"].includes(trimmed)) return fallback || "";
    return trimmed;
  };

  const rtDisplay = normalizeWilayah(surat?.rt, pengaturan?.rt || "006") || "006";
  const rwDisplay = normalizeWilayah(surat?.rw, pengaturan?.rw || "003") || "003";
  const desaDisplay = pengaturan?.desa || "Desa Munjul";
  const kecamatanDisplay = pengaturan?.kecamatan || "Kecamatan Munjul";

  return (
    <div className="flex flex-col gap-6 w-full max-w-full">
      {/* Action Bar (Hidden during print) */}
      <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 bg-white rounded-xl border border-border-primary">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href="/surat"
            prefetch={true}
            className="inline-flex items-center justify-center w-11 h-11 rounded-md bg-white border border-border-primary text-on-surface-secondary hover:text-primary min-h-[44px] min-w-[44px] shrink-0"
            aria-label="Kembali ke layanan surat"
          >
            <ArrowLeft size={18} weight="bold" />
          </Link>
          <div className="min-w-0">
            <h1 className="font-headline text-base sm:text-lg font-bold text-on-surface break-words">
              Pratinjau Surat Pengantar Resmi
            </h1>
            <p className="font-body text-xs text-on-surface-secondary break-words">
              Format standar A4 resmi {desaDisplay}, {kecamatanDisplay} siap cetak atau disimpan sebagai PDF
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => window.print()}
            disabled={!surat}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded bg-primary text-on-primary hover:bg-logo-sky font-label text-sm font-semibold transition-colors disabled:opacity-50"
          >
            <Printer size={16} weight="bold" />
            <span>Cetak / Unduh PDF</span>
          </button>
        </div>
      </div>

      {isLoading ? (
        <div className="p-12 text-center text-on-surface-secondary text-sm bg-white rounded-xl border border-border-primary">
          Menyiapkan lembar pratinjau surat...
        </div>
      ) : !surat ? (
        <div className="p-8 sm:p-12 text-center flex flex-col items-center justify-center gap-3 bg-white rounded-xl border border-border-primary">
          <WarningCircle size={48} weight="duotone" className="text-expense-text/60" />
          <h2 className="font-headline font-bold text-lg text-on-surface">
            Surat Pengantar Tidak Ditemukan
          </h2>
          <p className="font-body text-xs sm:text-sm text-on-surface-secondary max-w-sm">
            Berkas surat permohonan dengan identifikasi tersebut tidak terdaftar di arsip RT.
          </p>
          <Link
            href="/surat"
            prefetch={true}
            className="mt-2 min-h-[44px] px-4 py-2 rounded bg-primary text-on-primary text-xs font-semibold"
          >
            Kembali ke Daftar Surat
          </Link>
        </div>
      ) : (
        /* Official Letterhead Sheet: Responsive on mobile screen, full A4 dimensions in @media print */
        <div className="w-full max-w-[794px] mx-auto px-4 py-6 sm:px-12 sm:py-10 print:max-w-[210mm] print:p-0 bg-white border border-border-hairline shadow-md rounded-lg text-slate-900 print-card overflow-hidden">
          {/* Kop Surat Resmi */}
          <div className="flex flex-col sm:flex-row print:flex-row items-center gap-3 sm:gap-5 border-b-[3px] border-slate-900 pb-3 mb-1">
            <LimanLogo size={68} className="w-14 h-14 sm:w-[68px] sm:h-[68px] shrink-0" />
            <div className="text-center flex-1 min-w-0">
              <h2 className="font-headline text-sm sm:text-lg font-bold uppercase tracking-wider text-slate-900 break-words">
                RUKUN TETANGGA {rtDisplay} / RUKUN WARGA {rwDisplay}
              </h2>
              <h3 className="font-headline text-xs sm:text-base font-bold uppercase text-slate-800 break-words">
                {desaDisplay.toUpperCase()}, {kecamatanDisplay.toUpperCase()}
              </h3>
              <p className="font-body text-xs sm:text-sm font-semibold text-slate-700 mt-0.5 break-words">
                KABUPATEN PANDEGLANG, PROVINSI BANTEN
              </p>
              <p className="font-body text-xs sm:text-xs text-slate-500 break-words mt-0.5">
                Portal Digital LIMAN PINTAR • Layanan Administrasi & Transparansi Lingkungan Warga
              </p>
            </div>
          </div>
          <div className="border-b border-slate-900 mb-4 sm:mb-6"></div>

          {/* Judul & Nomor Surat */}
          <div className="text-center my-4 sm:my-5">
            <h4 className="font-headline text-sm sm:text-lg font-bold uppercase underline tracking-wide text-slate-900 break-words">
              SURAT PENGANTAR KETUA RT
            </h4>
            <p className="font-body text-xs sm:text-sm text-slate-700 mt-1 break-words">
              Nomor: {surat.nomor_surat || "DRAFT / MENUNGGU TTD RT"}
            </p>
          </div>

          {/* Isi Pembuka */}
          <p className="font-body text-xs sm:text-sm leading-relaxed text-slate-800 sm:indent-8 print:indent-8 mb-3 break-words">
            Yang bertanda tangan di bawah ini Ketua Rukun Tetangga {rtDisplay} / Rukun Warga {rwDisplay} {desaDisplay}, {kecamatanDisplay}, Kabupaten Pandeglang, Provinsi Banten, dengan ini menerangkan bahwa:
          </p>

          {/* Biodata Pemohon */}
          <div className="pl-0 sm:pl-8 print:pl-8 my-3 space-y-2 sm:space-y-1.5 font-body text-xs sm:text-sm text-slate-800">
            <div className="grid grid-cols-12 gap-1.5 sm:gap-2">
              <span className="col-span-5 sm:col-span-4 text-slate-600 break-words">Nama Lengkap</span>
              <span className="col-span-7 sm:col-span-8 font-semibold text-slate-900 min-w-0 break-words">
                : {surat.nama_pemohon}
              </span>
            </div>
            <div className="grid grid-cols-12 gap-1.5 sm:gap-2">
              <span className="col-span-5 sm:col-span-4 text-slate-600 break-words">Nomor Induk (NIK)</span>
              <span className="col-span-7 sm:col-span-8 font-mono font-semibold text-slate-900 min-w-0 break-all sm:break-words">
                : {surat.nik_pemohon}
              </span>
            </div>
            <div className="grid grid-cols-12 gap-1.5 sm:gap-2">
              <span className="col-span-5 sm:col-span-4 text-slate-600 break-words">Nomor Kartu Keluarga</span>
              <span className="col-span-7 sm:col-span-8 font-mono font-semibold text-slate-900 min-w-0 break-all sm:break-words">
                : {surat.nomor_kk}
              </span>
            </div>
            <div className="grid grid-cols-12 gap-1.5 sm:gap-2">
              <span className="col-span-5 sm:col-span-4 text-slate-600 break-words">Alamat Tinggal</span>
              <span className="col-span-7 sm:col-span-8 text-slate-900 min-w-0 break-words">
                : {surat.alamat_pemohon || `RT ${rtDisplay} / RW ${rwDisplay}, ${desaDisplay}, ${kecamatanDisplay}, Kabupaten Pandeglang`}
              </span>
            </div>
            <div className="grid grid-cols-12 gap-1.5 sm:gap-2">
              <span className="col-span-5 sm:col-span-4 text-slate-600 break-words">Keperluan</span>
              <span className="col-span-7 sm:col-span-8 font-medium text-slate-900 min-w-0 break-words">
                : {surat.keperluan}
              </span>
            </div>
          </div>

          {/* Isi Penutup */}
          <p className="font-body text-xs sm:text-sm leading-relaxed text-slate-800 sm:indent-8 print:indent-8 my-4 break-words">
            Orang tersebut di atas adalah benar-benar warga yang bertempat tinggal di lingkungan RT {rtDisplay} / RW {rwDisplay}, {desaDisplay}, {kecamatanDisplay} dan sepanjang sepengetahuan kami berkelakuan baik. Surat pengantar ini dibuat dengan sebenarnya untuk dapat dipergunakan sebagaimana mestinya.
          </p>

          {/* Tanda Tangan & QR Code Verifikasi */}
          <div className="mt-6 sm:mt-10 print:mt-6 pt-3 flex flex-col sm:flex-row print:flex-row items-center justify-between gap-4 border-t border-slate-200">
            {/* Validasi Digital QR Code */}
            <div className="w-full sm:w-auto flex items-center gap-3 p-2.5 rounded-lg border border-slate-200 bg-slate-50 print:bg-white">
              <div className="bg-white p-1.5 rounded border border-slate-300 shrink-0">
                <QRCodeSVG value={qrVerificationUrl} size={76} level="M" />
              </div>
              <div className="text-left text-xs text-slate-600 min-w-0 sm:max-w-[190px]">
                <span className="font-semibold text-slate-900 flex items-center gap-1.5 text-xs">
                  <ShieldCheck size={16} weight="duotone" className="text-emerald-600 shrink-0" />
                  Keaslian Terverifikasi
                </span>
                <span className="text-xs leading-tight block mt-1 text-slate-500 break-words">
                  Pindai QR Code untuk memeriksa validitas dan rekam jejak surat ini secara online di portal LIMAN PINTAR.
                </span>
              </div>
            </div>

            {/* Kolom Tanda Tangan RT */}
            <div className="text-center sm:text-right print:text-right flex flex-col items-center sm:items-end print:items-end w-full sm:w-auto">
              <p className="text-xs text-slate-600">
                Munjul, {new Date(surat.approved_at || surat.created_at).toLocaleDateString("id-ID", {
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                })}
              </p>
              <p className="text-xs font-semibold text-slate-800 mt-0.5">
                Ketua RT {rtDisplay} / RW {rwDisplay}
              </p>

              <div className="my-2.5 py-1.5 px-3 rounded border border-dashed border-emerald-400 bg-emerald-50 text-emerald-800 text-xs font-bold text-center inline-flex flex-col items-center">
                <span className="flex items-center gap-1">
                  <CheckCircle size={14} weight="bold" className="text-emerald-700" />
                  DITANDATANGANI SECARA DIGITAL
                </span>
                <span className="block text-xs font-normal text-emerald-700">
                  Token: {surat.qr_code_token ? surat.qr_code_token.slice(0, 12) + "..." : "TERCATAT SAH"}
                </span>
              </div>

              <p className="text-xs font-bold underline uppercase text-slate-900 mt-0.5">
                PENGURUS RT {rtDisplay} / RW {rwDisplay}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
