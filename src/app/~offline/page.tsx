"use client";

import React from "react";
import Link from "next/link";
import { WifiSlash, ArrowsClockwise, House } from "@/components/ui/icons";
import { LimanLogo } from "@/components/ui/LimanLogo";

export default function OfflineFallbackPage() {
  const handleReload = () => {
    if (typeof window !== "undefined") {
      window.location.reload();
    }
  };

  return (
    <div className="min-h-screen text-slate-800 flex flex-col justify-between items-center p-4 sm:p-6">
      {/* Top Header Logo */}
      <header className="w-full max-w-md flex items-center justify-center gap-3 pt-4 sm:pt-8">
        <LimanLogo size={42} />
        <div className="flex flex-col">
          <span className="font-headline text-lg sm:text-xl font-bold text-ink tracking-tight">
            LIMAN <span className="text-logo-teal">PINTAR</span>
          </span>
          <span className="text-xs text-slate-500 font-medium">
            Sistem Informasi & Pelayanan Lingkungan
          </span>
        </div>
      </header>

      {/* Main Offline Card (DESIGN.md Style: White Card #FFFFFF, Border #E2E8F0, Radius 16px) */}
      <main className="w-full max-w-md bg-white border border-border-primary rounded-2xl shadow-sm p-6 sm:p-8 flex flex-col items-center text-center gap-5 my-auto">
        <div className="w-16 h-16 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center">
          <WifiSlash size={36} weight="duotone" />
        </div>

        <div className="flex flex-col gap-2">
          <h1 className="font-headline text-xl sm:text-2xl font-bold text-slate-900">
            Perangkat Sedang Offline
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            Tidak ada koneksi internet terdeteksi. Aplikasi LIMAN PINTAR memerlukan akses internet aktif untuk memuat data pengajuan surat, kas RT, dan status iuran secara real-time.
          </p>
        </div>

        {/* Offline Notice Box */}
        <div className="w-full p-3.5 rounded-xl bg-page-bg border border-border-primary text-left flex flex-col gap-1">
          <span className="text-xs font-bold text-slate-700">
            Tips Pemecahan Masalah:
          </span>
          <ul className="text-xs text-slate-600 list-disc list-inside space-y-0.5">
            <li>Pastikan data seluler atau koneksi Wi-Fi aktif.</li>
            <li>Nonaktifkan mode pesawat jika menyala.</li>
            <li>Klik tombol di bawah setelah sinyal kembali normal.</li>
          </ul>
        </div>

        {/* Action Buttons */}
        <div className="w-full flex flex-col gap-2.5 pt-2">
          <button
            type="button"
            onClick={handleReload}
            className="w-full min-h-[44px] px-4 py-2.5 rounded-lg bg-brand-blue hover:bg-brand-blue text-white font-label text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 shadow-sm transition-colors active:scale-[0.99] cursor-pointer"
          >
            <ArrowsClockwise size={18} weight="bold" />
            <span>Coba Muat Ulang</span>
          </button>

          <Link
            href="/"
            className="w-full min-h-[44px] px-4 py-2.5 rounded-lg bg-white border border-border-primary hover:bg-slate-50 text-slate-700 font-label text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
          >
            <House size={18} weight="bold" />
            <span>Kembali ke Halaman Utama</span>
          </Link>
        </div>
      </main>

      {/* Footer Legal & Programmer Credit */}
      <footer className="pt-4 pb-2 text-center text-xs text-slate-500 font-medium">
        LIMAN PINTAR — Programmer: <strong className="text-slate-800">Ovada Dharma Yudha</strong>
      </footer>
    </div>
  );
}
