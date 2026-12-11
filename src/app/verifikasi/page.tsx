"use client";

import React, { useState, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  MagnifyingGlass,
  ShieldCheck,
  QrCode,
  ArrowRight,
  House,
  ArrowLeft,
  CheckCircle,
} from "@/components/ui/icons";
import { LimanLogo } from "@/components/ui/LimanLogo";

function VerifikasiSearchContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [inputCode, setInputCode] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  // Auto-redirect if token or kwt query param is present
  useEffect(() => {
    const rawCode =
      searchParams.get("kode") ||
      searchParams.get("code") ||
      searchParams.get("token") ||
      searchParams.get("kwt");

    if (rawCode && rawCode.trim()) {
      router.replace(`/verifikasi/${encodeURIComponent(rawCode.trim())}`);
    }
  }, [searchParams, router]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = inputCode.trim();
    if (!clean) {
      setErrorMsg("Masukkan kode registrasi atau token verifikasi dokumen.");
      return;
    }
    setErrorMsg("");
    router.push(`/verifikasi/${encodeURIComponent(clean)}`);
  };

  return (
    <div className="min-h-screen text-slate-800 font-body flex flex-col justify-between items-center p-4 sm:p-6 lg:p-8">
      {/* Top Header */}
      <header className="w-full max-w-xl mx-auto flex items-center justify-between gap-3 pb-6 pt-2">
        <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
          <LimanLogo size={42} className="h-9 w-9 sm:h-[42px] sm:w-[42px]" />
          <div className="flex min-w-0 flex-col">
            <div className="flex flex-col items-start gap-1 sm:flex-row sm:items-center sm:gap-2">
              <span className="font-headline text-lg sm:text-xl font-bold text-ink tracking-tight whitespace-nowrap">
                LIMAN <span className="text-logo-teal">PINTAR</span>
              </span>
              <span className="text-xs font-bold px-2 py-0.5 rounded bg-sky-100 text-brand-blue-press whitespace-nowrap">
                Verifikasi Resmi
              </span>
            </div>
            <span className="text-xs text-slate-600 font-medium max-[359px]:hidden">
              RT 006 / RW 003, Desa Munjul
            </span>
          </div>
        </div>

        <Link
          href="/login"
          className="shrink-0 whitespace-nowrap min-w-[44px] justify-center text-label font-semibold text-brand-blue-press hover:underline flex items-center gap-1.5 px-3 min-h-[44px] rounded-control bg-white border border-border-primary hover:bg-slate-50 transition-colors"
        >
          <ArrowLeft size={14} weight="bold" />
          <span className="max-[359px]:sr-only">Masuk Portal</span>
        </Link>
      </header>

      {/* Main Search Card */}
      <main className="w-full max-w-xl mx-auto my-auto flex flex-col gap-5">
        <div className="w-full bg-white border border-border-primary rounded-2xl shadow-sm overflow-hidden flex flex-col">
          {/* Top Emerald Accent Strip */}
          <div className="h-1.5 w-full bg-brand-green" />

          <div className="p-6 sm:p-8 flex flex-col gap-6">
            <div className="flex flex-col items-center text-center gap-3">
              <div className="w-16 h-16 rounded-2xl bg-brand-blue-tint border-2 border-brand-blue-border text-brand-blue-press flex items-center justify-center shadow-sm">
                <QrCode size={38} weight="duotone" />
              </div>

              <div className="flex flex-col items-center gap-1.5">
                <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-badge bg-brand-green-tint text-brand-green-dark border border-brand-green-border text-xs font-bold">
                  <ShieldCheck size={15} weight="fill" className="text-brand-green-dark" />
                  <span>SISTEM VERIFIKASI DOKUMEN DIGITAL RESMI</span>
                </span>
                <h1 className="font-headline text-xl sm:text-2xl font-bold text-slate-900 mt-1">
                  Cek Keaslian Kuitansi & Surat
                </h1>
                <p className="text-xs sm:text-sm text-slate-500 max-w-md leading-relaxed">
                  Pindai QR Code menggunakan kamera HP atau masukkan nomor registrasi dokumen untuk memverifikasi keabsahan arsip di RT 006 / RW 003 Desa Munjul.
                </p>
              </div>
            </div>

            {/* Input Form */}
            <form onSubmit={handleSubmit} className="flex flex-col gap-3">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="input-verifikasi" className="text-xs font-semibold text-slate-700">
                  Kode Verifikasi / Token Dokumen / Nomor Kuitansi:
                </label>
                <div className="relative flex items-center">
                  <input
                    id="input-verifikasi"
                    type="text"
                    value={inputCode}
                    onChange={(e) => {
                      setInputCode(e.target.value);
                      if (errorMsg) setErrorMsg("");
                    }}
                    placeholder="Kode pada kuitansi atau surat"
                    className="w-full min-h-[52px] px-3.5 pl-10 rounded-lg border border-border-interactive text-base text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-brand-amber focus:ring-[3px] focus:ring-brand-amber font-mono transition-all bg-white"
                  />
                  <MagnifyingGlass size={18} weight="bold" className="absolute left-3 text-slate-400 pointer-events-none" />
                </div>
                {errorMsg && (
                  <span className="text-xs text-rose-600 font-medium">
                    {errorMsg}
                  </span>
                )}
              </div>

              <button
                type="submit"
                className="w-full min-h-[44px] px-4 py-2.5 rounded-lg bg-brand-blue hover:bg-brand-blue text-white font-label text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 shadow-sm transition-colors active:scale-[0.99] cursor-pointer mt-1"
              >
                <MagnifyingGlass size={16} weight="bold" />
                <span>Periksa Keabsahan Dokumen</span>
              </button>
            </form>

            {/* Panduan Pindai QR Code HP */}
            <div className="bg-page-bg border border-border-primary rounded-xl p-4 flex flex-col gap-2 text-xs text-slate-600">
              <span className="font-bold text-slate-800 text-xs flex items-center gap-1.5">
                <QrCode size={16} weight="bold" className="text-brand-blue-press" />
                <span>Cara Memindai via Kamera HP:</span>
              </span>
              <ul className="list-disc list-inside space-y-1 text-slate-600 leading-relaxed">
                <li>Buka aplikasi <strong>Kamera bawaan di iPhone (iOS)</strong> atau <strong>Google Lens / Kamera Android</strong>.</li>
                <li>Arahkan kamera ke QR Code yang tercetak pada kuitansi iuran sampah atau surat pengantar.</li>
                <li>Ketuk notifikasi tautan kuning/biru yang muncul di layar untuk melihat hasil verifikasi resmi secara otomatis.</li>
              </ul>
            </div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="w-full max-w-xl mx-auto pt-6 pb-2 text-center flex flex-col gap-1 text-xs text-slate-500 font-medium">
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

export default function VerifikasiPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-page-bg" />}>
      <VerifikasiSearchContent />
    </Suspense>
  );
}
