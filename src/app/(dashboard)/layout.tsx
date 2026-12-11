"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeft, SignOut } from "@/components/ui/icons";
import { Sidebar } from "@/components/layout/Sidebar";
import { Navbar } from "@/components/layout/Navbar";
import { MobileBottomNav } from "@/components/layout/MobileBottomNav";
import dynamic from "next/dynamic";
import { MobileDrawer } from "@/components/layout/MobileDrawer";
import { Footer } from "@/components/layout/Footer";
import { LimanLogo } from "@/components/ui/LimanLogo";

// Lazy-loaded heavy popup for code-splitting
const AnnouncementPopup = dynamic(
  () => import("@/components/announcement/AnnouncementPopup").then((m) => m.AnnouncementPopup),
  { ssr: false }
);

import { useCurrentUser } from "@/lib/hooks/useCurrentUser";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const { profile, signOut } = useCurrentUser();
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);

  const isPengurus =
    profile?.role &&
    ["ketua_rt", "ketua_rw", "sekretaris", "bendahara", "admin"].includes(profile.role);

  // Dedicated clean layout for Portal Warga Mandiri (Zero admin UI leakage)
  if (!isPengurus) {
    return (
      <div className="min-h-screen w-full max-w-full overflow-x-hidden flex flex-col text-ink">
        {/* Top Header for Portal Warga Mandiri */}
        <header className="sticky top-0 z-30 h-16 w-full max-w-full bg-white border-b border-border-primary px-3 sm:px-6 flex items-center justify-between gap-1.5 sm:gap-4">
          <div className="flex items-center gap-1.5 sm:gap-3 min-w-0">
            <Link href="/beranda-warga" prefetch={true} className="flex items-center gap-1.5 sm:gap-2.5 focus:outline-none min-w-0">
              <LimanLogo size={36} className="w-7 h-7 sm:w-9 sm:h-9 shrink-0" />
              <div className="flex flex-col sm:flex-row sm:items-center sm:gap-2 min-w-0">
                <span className="text-body-strong sm:text-section font-extrabold text-ink whitespace-nowrap">
                  LIMAN <span className="text-logo-teal">PINTAR</span>
                </span>
                <span className="inline-flex items-center px-2 py-0.5 rounded-badge bg-brand-green-tint text-brand-green-dark text-caption-sm font-bold border border-brand-green-dark whitespace-nowrap w-fit">
                  Portal Warga
                </span>
              </div>
            </Link>

            {pathname !== "/beranda-warga" && (
              <Link
                href="/beranda-warga"
                prefetch={true}
                className="hidden sm:inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-control bg-white hover:bg-page-bg text-ink text-label border-[1.5px] border-border-interactive transition-colors ml-2 whitespace-nowrap"
              >
                <ArrowLeft size={16} weight="bold" />
                <span>Kembali ke Beranda Warga</span>
              </Link>
            )}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
            {pathname !== "/beranda-warga" && (
              <Link
                href="/beranda-warga"
                prefetch={true}
                className="sm:hidden inline-flex items-center justify-center w-11 h-11 rounded-control bg-white text-ink border-[1.5px] border-border-interactive"
                aria-label="Kembali ke Beranda Warga"
              >
                <ArrowLeft size={16} weight="bold" />
              </Link>
            )}

            <div className="hidden sm:flex flex-col text-right leading-tight">
              <span className="text-label text-ink truncate max-w-[160px]">
                {profile?.nama_lengkap || "Warga Mandiri"}
              </span>
              <span className="text-caption-sm text-text-secondary">
                RT {profile?.rt || "006"} / RW {profile?.rw || "003"}
              </span>
            </div>

            <button
              type="button"
              onClick={signOut}
              className="inline-flex items-center justify-center gap-1.5 min-h-[44px] min-w-[44px] px-2.5 sm:px-3.5 rounded-control bg-white border-[1.5px] border-danger text-danger hover:bg-danger-tint text-label transition-colors"
              aria-label="Keluar Akun"
            >
              <SignOut size={16} weight="bold" />
              <span className="hidden sm:inline">Keluar Akun</span>
            </button>
          </div>
        </header>

        {/* Resident Sub-page Main Content */}
        <div className="flex-1 flex flex-col min-w-0">
          <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-portal w-full mx-auto">
            {children}
          </main>

          <Footer />
        </div>

        {/* Global Announcement Popup Banner */}
        <AnnouncementPopup />
      </div>
    );
  }

  // Full Pengurus RT/RW Workspace Layout
  return (
    <div className="min-h-screen w-full max-w-full overflow-x-hidden flex flex-col text-ink">
      {/* Top Sticky Header */}
      <Navbar onOpenMobileDrawer={() => setIsMobileDrawerOpen(true)} />

      {/* Body: Left Sidebar + Main Content */}
      <div className="flex-1 flex relative min-w-0">
        <Sidebar />

        {/* Ruang bawah seukuran navigasi bawah seluler, agar footer tidak tertutup. */}
        <div className="flex-1 flex flex-col min-w-0 pb-[76px] lg:pb-0">
          <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-portal w-full mx-auto lg:pb-12">
            {children}
          </main>

          <Footer />
        </div>
      </div>

      {/* Mobile Bottom Bar (Sticky 64px) */}
      <MobileBottomNav onOpenDrawer={() => setIsMobileDrawerOpen(true)} />

      {/* Mobile Slide-over Drawer */}
      <MobileDrawer
        isOpen={isMobileDrawerOpen}
        onClose={() => setIsMobileDrawerOpen(false)}
      />

      {/* Global Announcement Popup Banner */}
      <AnnouncementPopup />
    </div>
  );
}
