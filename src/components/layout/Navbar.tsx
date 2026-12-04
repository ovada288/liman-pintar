"use client";

import React from "react";
import Link from "next/link";
import {
  MagnifyingGlass,
  Bell,
  List,
  ShieldCheck,
  SignOut,
} from "@phosphor-icons/react";
import { LimanLogo } from "@/components/ui/LimanLogo";
import { useCurrentUser } from "@/lib/hooks/useCurrentUser";

interface NavbarProps {
  onToggleSidebar?: () => void;
  onOpenMobileDrawer?: () => void;
}

export function Navbar({ onToggleSidebar, onOpenMobileDrawer }: NavbarProps) {
  const { profile, signOut, pendingLettersCount } = useCurrentUser();

  const getInitials = (name?: string) => {
    if (!name) return "LP";
    const parts = name.trim().split(" ");
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  };

  const getRoleDisplayName = (role?: string) => {
    switch (role) {
      case "ketua_rt":
        return "Ketua RT";
      case "ketua_rw":
        return "Ketua RW";
      case "sekretaris":
        return "Sekretaris";
      case "bendahara":
        return "Bendahara";
      case "admin":
        return "Administrator";
      case "warga":
        return "Warga Mandiri";
      default:
        return "Pengurus RT";
    }
  };

  return (
    <header className="sticky top-0 z-30 min-h-[64px] w-full max-w-full bg-white border-b border-[#E2E8F0] px-3 sm:px-6 lg:px-8 flex items-center justify-between gap-1.5 sm:gap-4">
      {/* Left: Mobile Drawer Trigger + Brand Logo */}
      <div className="flex items-center gap-1.5 sm:gap-3 min-w-0 shrink-0">
        <button
          id="sidebar-toggle-btn"
          type="button"
          onClick={onOpenMobileDrawer || onToggleSidebar}
          aria-label="Buka menu navigasi"
          className="lg:hidden inline-flex items-center justify-center w-9 h-9 sm:w-11 sm:h-11 rounded-md bg-white border border-[#E2E8F0] text-slate-700 hover:border-sky-300 hover:bg-[#F0F9FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0369A1] transition-colors shrink-0"
        >
          <List size={20} weight="bold" aria-hidden="true" />
        </button>

        <Link
          href="/"
          prefetch={true}
          className="flex items-center gap-1.5 sm:gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0369A1] rounded-sm min-w-0"
        >
          <LimanLogo size={36} className="w-7 h-7 sm:w-9 sm:h-9 shrink-0" />
          <div className="flex flex-col sm:flex-row sm:items-center sm:gap-2 min-w-0">
            <span className="font-headline text-sm sm:text-base lg:text-title-md font-bold tracking-tight text-slate-900 whitespace-nowrap">
              LIMAN PINTAR
            </span>
            <span className="hidden xl:inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#F0F9FF] text-[#0369A1] border border-sky-200 font-label text-xs font-semibold whitespace-nowrap">
              RT {profile?.rt || "006"} / RW {profile?.rw || "003"}
            </span>
          </div>
        </Link>
      </div>

      {/* Center: Search Bar */}
      <div className="hidden md:flex flex-1 max-w-md mx-4">
        <label htmlFor="global-search" className="sr-only">
          Cari surat, data warga, atau kas lingkungan
        </label>
        <div className="relative w-full">
          <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-slate-400">
            <MagnifyingGlass size={18} weight="regular" aria-hidden="true" />
          </span>
          <input
            id="global-search"
            type="search"
            placeholder="Cari surat, data warga, atau kas lingkungan..."
            className="w-full min-h-[44px] pl-10 pr-4 rounded-md bg-[#F8FAFC] border border-[#CBD5E1] font-body text-sm text-slate-800 placeholder:text-slate-400 focus:bg-white focus:border-[#0369A1] focus:outline-none focus:ring-2 focus:ring-[#0369A1]/20 transition-colors"
          />
        </div>
      </div>

      {/* Right: Verified Role Badge + Notification Bell + Profile Chip */}
      <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
        {/* Static Verified Role Pill (Database-driven strictly from public.profiles, zero prototype dropdown) */}
        <div className="inline-flex items-center gap-1 sm:gap-1.5 min-h-[32px] sm:min-h-[40px] px-2 py-0.5 sm:px-3.5 sm:py-1.5 rounded-full bg-[#F0F9FF] text-[#0369A1] border border-sky-200 font-label text-xs sm:text-sm font-semibold select-none whitespace-nowrap max-w-[92px] sm:max-w-none">
          <ShieldCheck size={16} weight="duotone" className="hidden sm:inline-block text-[#0369A1] shrink-0" />
          <span className="truncate">{getRoleDisplayName(profile?.role)}</span>
        </div>

        {/* Notification Bell */}
        <Link
          href="/aduan"
          prefetch={true}
          aria-label="Pemberitahuan & Laporan Baru"
          className="relative inline-flex items-center justify-center w-9 h-9 sm:w-11 sm:h-11 rounded-md bg-white border border-[#E2E8F0] text-slate-600 hover:text-[#0369A1] hover:border-sky-300 transition-colors shrink-0"
        >
          <Bell size={18} weight="regular" aria-hidden="true" />
          {pendingLettersCount > 0 && (
            <span className="absolute top-1.5 right-1.5 sm:top-2 sm:right-2 w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full bg-[#D97706] ring-2 ring-white"></span>
          )}
        </Link>

        {/* Profile Chip with Direct SignOut Action */}
        <div className="flex items-center gap-1 sm:gap-2 min-h-[36px] sm:min-h-[44px] pl-1 pr-1 py-0.5 sm:pl-1.5 sm:pr-2 sm:py-1 rounded-full bg-white border border-[#E2E8F0] shrink-0">
          <span className="inline-flex items-center justify-center w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-[#F0F9FF] text-[#0369A1] font-headline text-[11px] sm:text-xs font-bold shrink-0">
            {getInitials(profile?.nama_lengkap)}
          </span>
          <div className="hidden sm:block text-left text-xs leading-tight">
            <span className="font-semibold text-slate-900 block max-w-[120px] truncate">
              {profile?.nama_lengkap || "Pengurus RT"}
            </span>
            <span className="text-slate-500 block">
              RT {profile?.rt || "006"} / RW {profile?.rw || "003"}
            </span>
          </div>
          <button
            type="button"
            onClick={signOut}
            title="Keluar Akun"
            className="inline-flex items-center justify-center w-7 h-7 sm:w-8 sm:h-8 rounded-full text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors shrink-0"
          >
            <SignOut size={15} weight="bold" />
          </button>
        </div>
      </div>
    </header>
  );
}
