"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  SquaresFour,
  UsersThree,
  FileText,
  Wallet,
  ChatCircleDots,
  Megaphone,
  ShieldCheck,
  UserCircleCheck,
  SignOut,
  CaretRight,
  type Icon as PhosphorIcon,
} from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import { useCurrentUser } from "@/lib/hooks/useCurrentUser";

interface NavItem {
  title: string;
  href: string;
  icon: PhosphorIcon;
  badge?: string;
  badgeType?: "mint" | "sunshine" | "primary";
}

export function Sidebar() {
  const pathname = usePathname();
  const { profile, pendingLettersCount, signOut } = useCurrentUser();

  const getInitials = (name?: string) => {
    if (!name) return "LP";
    const parts = name.trim().split(" ");
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  };

  const navItems: NavItem[] = [
    {
      title: "Beranda & Ringkasan",
      href: "/",
      icon: SquaresFour,
    },
    {
      title: "Data Warga & KK",
      href: "/warga",
      icon: UsersThree,
    },
    {
      title: "Layanan Surat Pengantar",
      href: "/surat",
      icon: FileText,
      badge: pendingLettersCount > 0 ? `${pendingLettersCount} Baru` : undefined,
      badgeType: "sunshine" as const,
    },
    {
      title: "Kas & Iuran Lingkungan",
      href: "/kas",
      icon: Wallet,
    },
    {
      title: "Laporan & Aduan Warga",
      href: "/aduan",
      icon: ChatCircleDots,
    },
    {
      title: "Pengumuman & Agenda",
      href: "/pengumuman",
      icon: Megaphone,
    },
    {
      title: "Pengaturan Hak Akses",
      href: "/hak-akses",
      icon: ShieldCheck,
    },
  ];

  return (
    <aside
      aria-label="Navigasi utama portal"
      className="hidden lg:flex w-[260px] shrink-0 bg-white border-r border-[#E2E8F0] min-h-[calc(100vh-64px)] flex-col justify-between p-4 sticky top-[64px] select-none"
    >
      <div className="flex flex-col gap-4">
        <div className="px-3 text-xs font-bold text-slate-400 uppercase tracking-wider">
          Menu Pengurus RT/RW
        </div>

        <nav className="flex flex-col gap-1" aria-label="Menu utama RT/RW">
          {navItems.map((item) => {
            const isActive =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            const Icon = item.icon;

            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch={true}
                className={cn(
                  "flex items-center justify-between min-h-[48px] px-3.5 py-2.5 rounded-md transition-all font-body text-sm select-none group",
                  isActive
                    ? "bg-[#F0F9FF] text-[#0369A1] font-semibold border-l-[3px] border-[#0284C7]"
                    : "text-slate-600 hover:bg-[#F0F9FF]/60 hover:text-[#0369A1]"
                )}
              >
                <div className="flex items-center gap-3">
                  <Icon
                    size={20}
                    weight={isActive ? "duotone" : "regular"}
                    className={cn(
                      "shrink-0 transition-colors",
                      isActive
                        ? "text-[#0369A1]"
                        : "text-slate-500 group-hover:text-[#0369A1]"
                    )}
                    aria-hidden
                  />
                  <span>{item.title}</span>
                </div>

                {item.badge && (
                  <span
                    className={cn(
                      "px-2 py-0.5 text-xs font-bold rounded-full",
                      item.badgeType === "sunshine" &&
                        "bg-amber-100 text-amber-800 border border-amber-300",
                      item.badgeType === "mint" &&
                        "bg-emerald-100 text-emerald-800 border border-emerald-300",
                      (!item.badgeType || item.badgeType === "primary") &&
                        "bg-[#F0F9FF] text-[#0369A1] border border-sky-200"
                    )}
                  >
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="pt-2 border-t border-[#E2E8F0]">
          <div className="px-3 pb-2 text-xs font-bold text-slate-400 uppercase tracking-wider">
            Akses Mandiri
          </div>

          <Link
            href="/beranda-warga"
            prefetch={true}
            className="flex items-center justify-between min-h-[48px] px-3.5 py-2.5 rounded-md bg-[#ECFDF5] border border-emerald-200 text-[#059669] hover:bg-emerald-100/70 transition-colors group"
          >
            <div className="flex items-center gap-3">
              <UserCircleCheck size={20} weight="duotone" className="text-[#059669] shrink-0" />
              <span className="font-semibold text-sm">Portal Warga Mandiri</span>
            </div>
            <CaretRight size={16} weight="bold" className="text-[#059669] opacity-70 group-hover:translate-x-0.5 transition-transform" />
          </Link>
        </div>
      </div>

      {/* User Footer Card */}
      <div className="pt-4 border-t border-[#E2E8F0]">
        <div className="flex items-center justify-between p-2.5 rounded-md bg-[#F8FAFC] border border-[#E2E8F0]">
          <div className="flex items-center gap-2.5 overflow-hidden">
            <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-[#F0F9FF] text-[#0369A1] font-headline text-xs font-bold shrink-0">
              {getInitials(profile?.nama_lengkap)}
            </span>
            <div className="truncate text-xs">
              <p className="font-semibold text-slate-900 truncate">
                {profile?.nama_lengkap || "Pengguna"}
              </p>
              <p className="text-slate-500 text-[11px] truncate capitalize">
                {profile?.role?.replace("_", " ") || "Pengurus"} • RT {profile?.rt || "006"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={signOut}
            title="Keluar Akun"
            className="p-1.5 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
          >
            <SignOut size={18} weight="bold" />
          </button>
        </div>
      </div>
    </aside>
  );
}
