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
} from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import { useCurrentUser } from "@/lib/hooks/useCurrentUser";

interface MobileBottomNavProps {
  onOpenDrawer?: () => void;
}

export function MobileBottomNav({ onOpenDrawer }: MobileBottomNavProps) {
  const pathname = usePathname();
  const { pendingLettersCount } = useCurrentUser();

  const links = [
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

  return (
    <nav
      aria-label="Navigasi bawah seluler"
      className="lg:hidden fixed bottom-0 left-0 right-0 z-30 min-h-[64px] bg-white border-t border-[#E2E8F0] px-2 py-1 select-none"
    >
      <div className="grid grid-cols-5 gap-1 items-center max-w-md mx-auto">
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
              className={cn(
                "relative flex flex-col items-center justify-center min-h-[48px] py-1 rounded transition-colors group",
                isActive
                  ? "text-[#0369A1] font-bold"
                  : "text-slate-500 hover:text-[#0369A1]"
              )}
            >
              <div className="relative">
                <Icon
                  size={22}
                  weight={isActive ? "duotone" : "regular"}
                  aria-hidden
                />
                {link.badge && (
                  <span className="absolute -top-1.5 -right-2 min-w-[16px] h-4 px-1 rounded-full bg-amber-500 text-white font-mono text-[10px] font-bold flex items-center justify-center">
                    {link.badge}
                  </span>
                )}
              </div>
              <span className="font-label text-[11px] leading-tight mt-1">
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
          className="relative flex flex-col items-center justify-center min-h-[48px] py-1 rounded text-slate-500 hover:text-[#0369A1] transition-colors"
        >
          <List size={22} weight="regular" aria-hidden />
          <span className="font-label text-[11px] leading-tight mt-1">
            Lainnya
          </span>
        </button>
      </div>
    </nav>
  );
}
