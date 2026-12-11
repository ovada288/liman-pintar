"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  SquaresFour,
  UsersThree,
  FileText,
  Wallet,
  List,
} from "@/components/ui/icons";
import { cn } from "@/components/ui/cn";
import { useCurrentUser } from "@/lib/hooks/useCurrentUser";
import { canSeeDataWarga, isDataWargaPath } from "@/lib/auth/roles";

interface MobileBottomNavProps {
  onOpenDrawer?: () => void;
}

export function MobileBottomNav({ onOpenDrawer }: MobileBottomNavProps) {
  const pathname = usePathname();
  const { pendingLettersCount, profile } = useCurrentUser();

  const allLinks = [
    {
      title: "Beranda",
      href: "/",
      icon: SquaresFour,
    },
    {
      title: "Warga",
      href: "/warga",
      icon: UsersThree,
    },
    {
      title: "Surat",
      href: "/surat",
      icon: FileText,
      badge: pendingLettersCount > 0 ? String(pendingLettersCount) : undefined,
    },
    {
      title: "Kas RT",
      href: "/kas",
      icon: Wallet,
    },
  ];
  // Bendahara tidak melihat Warga & Surat (matriks hak akses).
  const links = allLinks.filter((l) => !isDataWargaPath(l.href) || canSeeDataWarga(profile?.role));
  const gridCols = links.length + 1 >= 5 ? "grid-cols-5" : links.length + 1 === 4 ? "grid-cols-4" : "grid-cols-3";

  return (
    <nav
      aria-label="Navigasi bawah seluler"
      className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white border-t border-border-primary px-2 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] select-none"
    >
      <div className={`grid ${gridCols} gap-1 items-center max-w-md mx-auto`}>
        {links.map((link) => {
          const isActive =
            link.href === "/"
              ? pathname === "/"
              : pathname.startsWith(link.href);
          const Icon = link.icon;

          return (
            <Link
              key={link.href}
              href={link.href}
              prefetch={true}
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "relative flex flex-col items-center justify-center min-h-[56px] py-1 rounded-control transition-colors",
                isActive
                  ? "text-brand-blue-press bg-brand-blue-tint font-bold"
                  : "text-text-secondary font-medium hover:text-brand-blue-press"
              )}
            >
              <div className="relative">
                <Icon
                  size={22}
                  weight={isActive ? "bold" : "regular"}
                  aria-hidden
                />
                {link.badge && (
                  <span className="absolute -top-1.5 -right-2 min-w-[18px] h-[18px] px-1 rounded-badge bg-brand-amber text-ink text-caption-sm font-bold tabular-nums flex items-center justify-center">
                    {link.badge}
                  </span>
                )}
              </div>
              <span className="text-caption-sm leading-tight mt-1">
                {link.title}
              </span>
            </Link>
          );
        })}

        {/* 5th Menu: Open Drawer Button */}
        <button
          type="button"
          onClick={onOpenDrawer}
          aria-label="Buka menu lainnya"
          className="relative flex flex-col items-center justify-center min-h-[56px] py-1 rounded-control text-text-secondary font-medium hover:text-brand-blue-press transition-colors"
        >
          <List size={22} weight="regular" aria-hidden />
          <span className="text-caption-sm leading-tight mt-1">
            Lainnya
          </span>
        </button>
      </div>
    </nav>
  );
}
