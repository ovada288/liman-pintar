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
} from "@/components/ui/icons";
import { cn } from "@/components/ui/cn";
import { Avatar } from "@/components/ui/Avatar";
import { useCurrentUser } from "@/lib/hooks/useCurrentUser";
import { canSeeDataWarga, isDataWargaPath } from "@/lib/auth/roles";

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
      className="hidden lg:flex w-sidebar shrink-0 bg-white border-r border-border-primary h-[calc(100vh-64px)] overflow-y-auto flex-col justify-between p-3 sticky top-16 select-none"
    >
      <div className="flex flex-col gap-3">
        <p className="px-3 pt-1 text-caption-sm text-text-secondary">Menu Pengurus RT/RW</p>

        <nav className="flex flex-col gap-1" aria-label="Menu utama RT/RW">
          {navItems.filter((item) => !isDataWargaPath(item.href) || canSeeDataWarga(profile?.role)).map((item) => {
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
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "flex items-center justify-between gap-2 min-h-[48px] px-3 py-3 rounded-card border-l-4 transition-colors group",
                  isActive
                    ? "bg-brand-blue-tint text-brand-blue-press border-brand-blue text-label"
                    : "border-transparent text-text-secondary text-body-sm font-medium hover:bg-brand-blue-tint hover:text-brand-blue-press"
                )}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon
                    size={20}
                    weight={isActive ? "bold" : "regular"}
                    className={isActive ? "text-brand-blue" : "text-text-secondary group-hover:text-brand-blue-press"}
                  />
                  <span>{item.title}</span>
                </span>

                {item.badge && (
                  <span
                    className={cn(
                      "shrink-0 px-2 py-0.5 text-caption-sm font-bold rounded-badge border",
                      item.badgeType === "sunshine" && "bg-brand-amber-tint text-brand-amber-dark border-brand-amber-dark",
                      item.badgeType === "mint" && "bg-brand-green-tint text-brand-green-dark border-brand-green-dark",
                      (!item.badgeType || item.badgeType === "primary") && "bg-brand-blue-tint text-brand-blue-press border-brand-blue-press"
                    )}
                  >
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="pt-3 border-t border-border-primary">
          <p className="px-3 pb-2 text-caption-sm text-text-secondary">Akses Mandiri</p>
          <Link
            href="/beranda-warga"
            prefetch={true}
            className="flex items-center justify-between min-h-[48px] px-3 py-3 rounded-card bg-brand-green-tint border border-brand-green-border text-brand-green-dark hover:border-brand-green-dark transition-colors"
          >
            <span className="flex items-center gap-3">
              <UserCircleCheck size={20} weight="bold" />
              <span className="text-label">Portal Warga Mandiri</span>
            </span>
            <CaretRight size={16} weight="bold" />
          </Link>
        </div>
      </div>

      {/* User Footer Card */}
      <div className="pt-3 mt-3 border-t border-border-primary">
        <div className="flex items-center gap-3 p-2.5 rounded-card border border-border-primary bg-page-bg">
          <Avatar name={profile?.nama_lengkap || "Pengguna"} size={36} />
          <div className="min-w-0 flex-1">
            <p className="text-label text-ink truncate">{profile?.nama_lengkap || "Pengguna"}</p>
            <p className="text-caption-sm text-text-secondary truncate capitalize">
              {profile?.role?.replace("_", " ") || "Pengurus"} • RT {profile?.rt || "006"}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={signOut}
          className="mt-2 w-full flex items-center gap-2 min-h-[44px] px-3 rounded-control text-label text-danger hover:bg-danger-tint transition-colors"
        >
          <SignOut size={20} weight="bold" />
          <span>Keluar Akun</span>
        </button>
      </div>
    </aside>
  );
}
