"use client";

import React from "react";
import Link from "next/link";
import {
  MagnifyingGlass,
  Bell,
  List,
  ShieldCheck,
  SignOut,
} from "@/components/ui/icons";
import { LimanLogo } from "@/components/ui/LimanLogo";
import { Avatar } from "@/components/ui/Avatar";
import { useCurrentUser } from "@/lib/hooks/useCurrentUser";

interface NavbarProps {
  onToggleSidebar?: () => void;
  onOpenMobileDrawer?: () => void;
}

export function Navbar({ onToggleSidebar, onOpenMobileDrawer }: NavbarProps) {
  const { profile, signOut, pendingLettersCount } = useCurrentUser();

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
    <header className="sticky top-0 z-30 h-16 w-full max-w-full bg-white border-b border-border-primary px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-4">
      {/* Left: Mobile Drawer Trigger + Brand Logo */}
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        <button
          id="sidebar-toggle-btn"
          type="button"
          onClick={onOpenMobileDrawer || onToggleSidebar}
          aria-label="Buka menu navigasi"
          className="lg:hidden inline-flex items-center justify-center w-11 h-11 rounded-control border border-border-interactive text-ink hover:bg-brand-blue-tint transition-colors shrink-0"
        >
          <List size={20} weight="bold" />
        </button>

        <Link href="/" prefetch={true} className="flex items-center gap-2.5 min-h-[44px] rounded-control min-w-0">
          <LimanLogo size={36} className="w-8 h-8 sm:w-9 sm:h-9 shrink-0 max-[359px]:hidden" />
          <span className="min-w-0 leading-tight">
            <span className="block truncate text-body-strong sm:text-section font-extrabold text-ink">
              LIMAN <span className="text-logo-teal">PINTAR</span>
            </span>
            <span className="hidden sm:block text-caption-sm text-text-secondary whitespace-nowrap">
              RT {profile?.rt || "006"} / RW {profile?.rw || "003"}
            </span>
          </span>
        </Link>
      </div>

      {/* Center: Search Bar */}
      <div className="hidden md:flex flex-1 max-w-md">
        <label htmlFor="global-search" className="sr-only">
          Cari surat, data warga, atau kas lingkungan
        </label>
        <div className="relative w-full">
          <MagnifyingGlass size={20} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-text-secondary" />
          <input
            id="global-search"
            type="search"
            placeholder="Cari surat, data warga, atau kas lingkungan..."
            className="w-full h-11 pl-11 pr-4 rounded-control bg-white border-[1.5px] border-border-interactive text-base text-ink placeholder:text-text-secondary focus:border-brand-amber focus:outline-none focus:ring-[3px] focus:ring-brand-amber transition-colors"
          />
        </div>
      </div>

      {/* Right: Verified Role Badge + Notification Bell + Profile Chip */}
      <div className="flex items-center gap-2 shrink-0">
        {/* Static Verified Role Pill (Database-driven strictly from public.profiles, zero prototype dropdown) */}
        <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-badge bg-brand-blue-tint text-brand-blue-press border border-brand-blue-press text-caption-sm font-bold whitespace-nowrap">
          <ShieldCheck size={16} weight="bold" />
          {getRoleDisplayName(profile?.role)}
        </span>

        {/* Notification Bell */}
        <Link
          href="/aduan"
          prefetch={true}
          aria-label="Pemberitahuan & Laporan Baru"
          className="relative inline-flex items-center justify-center w-11 h-11 rounded-control border border-border-interactive text-ink hover:bg-brand-blue-tint hover:text-brand-blue-press transition-colors shrink-0"
        >
          <Bell size={20} />
          {pendingLettersCount > 0 && (
            <span className="absolute top-2 right-2 w-2.5 h-2.5 rounded-full bg-danger ring-2 ring-white"></span>
          )}
        </Link>

        {/* Profile Chip with Direct SignOut Action */}
        <div className="hidden sm:flex items-center gap-2 pl-1.5 pr-1 h-11 rounded-control border border-border-primary">
          <Avatar name={profile?.nama_lengkap || "Pengurus RT"} size={32} />
          <span className="hidden xl:block text-left leading-tight">
            <span className="block text-label text-ink max-w-[140px] truncate">{profile?.nama_lengkap || "Pengurus RT"}</span>
            <span className="block text-caption-sm text-text-secondary">{getRoleDisplayName(profile?.role)}</span>
          </span>
        </div>
        <button
          type="button"
          onClick={signOut}
          aria-label="Keluar Akun"
          className="inline-flex items-center justify-center w-11 h-11 rounded-control border border-border-interactive text-danger hover:bg-danger-tint transition-colors shrink-0"
        >
          <SignOut size={20} weight="bold" />
        </button>
      </div>
    </header>
  );
}
