"use client";

import React from "react";
import { ShieldCheck } from "@/components/ui/icons";
import { LimanLogo } from "@/components/ui/LimanLogo";

export function Footer() {
  return (
    <footer className="w-full bg-white border-t border-border-primary mt-auto py-6 px-4 sm:px-6 lg:px-8 select-none">
      <div className="max-w-portal mx-auto flex flex-col md:flex-row items-center justify-between gap-4 text-center md:text-left">
        <div className="flex items-center gap-3">
          <LimanLogo size={32} />
          <div>
            <p className="font-headline text-sm font-bold text-ink">
              LIMAN <span className="text-logo-teal">PINTAR</span>
            </p>
            <p className="font-body text-xs text-slate-500">
              Sistem Informasi & Pelayanan Administrasi Lingkungan RT 006 / RW 003, Desa Munjul
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-center gap-2 sm:gap-6 text-xs text-slate-500">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-badge bg-brand-green-tint text-brand-green-dark font-label text-xs font-semibold border border-emerald-200">
            <ShieldCheck size={16} weight="duotone" className="text-brand-green-dark" />
            Perlindungan Data Warga Sesuai UU PDP No. 27/2022
          </span>
          <span className="font-medium text-slate-700">
            © 2026 Lingkungan LIMAN PINTAR — Dikembangkan & Dirancang oleh Programmer:{" "}
            <strong className="text-brand-blue-press font-bold">Ovada Dharma Yudha</strong>
          </span>
        </div>
      </div>
    </footer>
  );
}
