"use client";

import React from "react";
import Link from "next/link";
import {
  X,
  ChatCircleDots,
  Megaphone,
  ShieldCheck,
  UserCircleCheck,
  SignOut,
  CaretRight,
} from "@phosphor-icons/react";
import { useCurrentUser } from "@/lib/hooks/useCurrentUser";

interface MobileDrawerProps {
  isOpen: boolean;
  onClose: () => void;
}

export function MobileDrawer({ isOpen, onClose }: MobileDrawerProps) {
  const { profile, signOut } = useCurrentUser();

  if (!isOpen) return null;

  const getInitials = (name?: string) => {
    if (!name) return "LP";
    const parts = name.trim().split(" ");
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  };

  return (
    <div className="fixed inset-0 z-50 lg:hidden">
      {/* Light Backdrop */}
      <div
        className="fixed inset-0 bg-slate-900/30 backdrop-blur-sm transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Slide-over Drawer Pane */}
      <div className="fixed inset-y-0 left-0 w-full max-w-xs bg-white border-r border-[#E2E8F0] shadow-xl flex flex-col justify-between p-4 z-50 animate-in slide-in-from-left duration-200">
        <div className="flex flex-col gap-4 overflow-y-auto">
          {/* Drawer Header */}
          <div className="flex items-center justify-between pb-3 border-b border-[#E2E8F0]">
            <span className="font-headline text-base font-semibold text-slate-900">
              Menu Layanan Lainnya
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup menu navigasi"
              className="inline-flex items-center justify-center w-11 h-11 rounded-md bg-white border border-[#E2E8F0] text-slate-500 hover:text-slate-900 min-h-[44px] min-w-[44px]"
            >
              <X size={20} weight="bold" aria-hidden="true" />
            </button>
          </div>

          {/* Active User Profile Card */}
          <section
            aria-labelledby="drawer-profile-heading"
            className="bg-white border border-[#E2E8F0] border-t-[3px] border-t-[#0284C7] rounded-lg p-3.5 flex flex-col gap-3"
          >
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-[#F0F9FF] text-[#0369A1] font-headline text-lg font-bold shrink-0">
                {getInitials(profile?.nama_lengkap)}
              </span>
              <div className="flex flex-col">
                <h3
                  id="drawer-profile-heading"
                  className="font-headline text-base font-bold text-slate-900"
                >
                  {profile?.nama_lengkap || "Pengguna"}
                </h3>
                <p className="font-label text-xs text-slate-500 capitalize">
                  {profile?.role?.replace("_", " ") || "Pengurus"} • RT {profile?.rt || "006"} / RW {profile?.rw || "003"}
                </p>
              </div>
            </div>

            {/* Verified Role Badge */}
            <div className="flex items-center gap-2 px-3 py-2 rounded-md bg-[#F0F9FF] border border-sky-200 text-[#0369A1] font-label text-xs font-semibold select-none">
              <ShieldCheck size={18} weight="duotone" className="shrink-0" />
              <span className="capitalize">{profile?.role?.replace("_", " ") || "Pengurus RT"}</span>
            </div>
          </section>

          {/* Menu Items (Clean Architectural Badges) */}
          <nav aria-label="Menu layanan tambahan" className="flex flex-col gap-2">
            <Link
              href="/aduan"
              prefetch={true}
              onClick={onClose}
              className="min-h-[56px] px-4 py-2.5 rounded-lg bg-white border border-[#E2E8F0] hover:border-sky-300 flex items-center justify-between gap-3 transition-colors"
            >
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-[#0369A1] shrink-0">
                  <ChatCircleDots size={22} weight="duotone" />
                </span>
                <span className="font-label text-sm font-semibold text-slate-900">
                  Laporan & Aduan Warga
                </span>
              </div>
              <CaretRight size={16} weight="bold" className="text-slate-400 shrink-0" />
            </Link>

            <Link
              href="/pengumuman"
              prefetch={true}
              onClick={onClose}
              className="min-h-[56px] px-4 py-2.5 rounded-lg bg-white border border-[#E2E8F0] hover:border-sky-300 flex items-center justify-between gap-3 transition-colors"
            >
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-[#0369A1] shrink-0">
                  <Megaphone size={22} weight="duotone" />
                </span>
                <span className="font-label text-sm font-semibold text-slate-900">
                  Pengumuman & Agenda
                </span>
              </div>
              <CaretRight size={16} weight="bold" className="text-slate-400 shrink-0" />
            </Link>

            <Link
              href="/hak-akses"
              prefetch={true}
              onClick={onClose}
              className="min-h-[56px] px-4 py-2.5 rounded-lg bg-white border border-[#E2E8F0] hover:border-sky-300 flex items-center justify-between gap-3 transition-colors"
            >
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-[#0369A1] shrink-0">
                  <ShieldCheck size={22} weight="duotone" />
                </span>
                <span className="font-label text-sm font-semibold text-slate-900">
                  Pengaturan Hak Akses
                </span>
              </div>
              <CaretRight size={16} weight="bold" className="text-slate-400 shrink-0" />
            </Link>

            <Link
              href="/beranda-warga"
              prefetch={true}
              onClick={onClose}
              className="min-h-[56px] px-4 py-2.5 rounded-lg bg-white border border-[#E2E8F0] hover:border-emerald-300 flex items-center justify-between gap-3 transition-colors"
            >
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-[#059669] shrink-0">
                  <UserCircleCheck size={22} weight="duotone" />
                </span>
                <span className="font-label text-sm font-semibold text-slate-900">
                  Portal Warga Mandiri
                </span>
              </div>
              <CaretRight size={16} weight="bold" className="text-slate-400 shrink-0" />
            </Link>
          </nav>
        </div>

        {/* Drawer Footer */}
        <div className="pt-4 border-t border-[#E2E8F0] flex flex-col gap-2">
          <button
            type="button"
            onClick={() => {
              onClose();
              signOut();
            }}
            className="flex items-center justify-center gap-2 min-h-[48px] px-4 rounded-md border border-[#E2E8F0] text-slate-600 hover:text-rose-600 hover:bg-rose-50 font-label text-sm font-semibold transition-colors w-full"
          >
            <SignOut size={18} weight="bold" />
            <span>Keluar Akun</span>
          </button>
        </div>
      </div>
    </div>
  );
}
