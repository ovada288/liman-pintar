"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeft, SignOut } from "@phosphor-icons/react";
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
      <div className="min-h-screen w-full max-w-full overflow-x-hidden flex flex-col bg-[#F8FAFC] text-slate-800 font-body">
        {/* Top Header for Portal Warga Mandiri */}
        <header className="sticky top-0 z-30 min-h-[64px] w-full max-w-full bg-white border-b border-[#E2E8F0] px-3 sm:px-6 lg:px-8 flex items-center justify-between gap-1.5 sm:gap-4">
          <div className="flex items-center gap-1.5 sm:gap-3 min-w-0">
            <Link href="/beranda-warga" prefetch={true} className="flex items-center gap-1.5 sm:gap-2.5 focus:outline-none min-w-0">
              <LimanLogo size={36} className="w-7 h-7 sm:w-9 sm:h-9 shrink-0" />
              <div className="flex flex-col sm:flex-row sm:items-center sm:gap-2 min-w-0">
                <span className="font-headline text-sm sm:text-base lg:text-title-md font-bold text-slate-900 whitespace-nowrap">
                  LIMAN PINTAR
                </span>
                <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#ECFDF5] text-[#059669] font-label text-xs font-semibold border border-emerald-200 whitespace-nowrap w-fit">
                  Portal Warga
                </span>
              </div>
            </Link>

            {pathname !== "/beranda-warga" && (
              <Link
                href="/beranda-warga"
                prefetch={true}
                className="hidden sm:inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-md bg-[#F8FAFC] hover:bg-slate-100 text-slate-700 text-xs font-semibold border border-[#E2E8F0] transition-colors ml-2 whitespace-nowrap"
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
                className="sm:hidden inline-flex items-center justify-center w-9 h-9 rounded-md bg-[#F8FAFC] text-slate-700 border border-[#E2E8F0]"
                title="Kembali ke Beranda Warga"
              >
                <ArrowLeft size={16} weight="bold" />
              </Link>
            )}

            <div className="hidden sm:flex flex-col text-right leading-tight">
              <span className="text-xs font-semibold text-slate-900 truncate max-w-[160px]">
                {profile?.nama_lengkap || "Warga Mandiri"}
              </span>
              <span className="text-[11px] text-slate-500">
                RT {profile?.rt || "006"} / RW {profile?.rw || "003"}
              </span>
            </div>

            <button
              type="button"
              onClick={signOut}
              className="inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-[40px] px-2.5 sm:px-3.5 py-1.5 rounded-md bg-white border border-[#E2E8F0] text-slate-600 hover:text-rose-600 hover:border-rose-200 text-xs font-semibold transition-colors"
            >
              <SignOut size={16} weight="bold" />
              <span className="hidden sm:inline">Keluar Akun</span>
            </button>
          </div>
        </header>

        {/* Resident Sub-page Main Content */}
        <div className="flex-1 flex flex-col min-w-0">
          <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1280px] w-full mx-auto pb-28 md:pb-8">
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
    <div className="min-h-screen w-full max-w-full overflow-x-hidden flex flex-col bg-surface-snow text-on-surface">
      {/* Top Sticky Header */}
      <Navbar onOpenMobileDrawer={() => setIsMobileDrawerOpen(true)} />

      {/* Body: Left Sidebar + Main Content */}
      <div className="flex-1 flex relative min-w-0">
        <Sidebar />

        <div className="flex-1 flex flex-col min-w-0">
          <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1280px] w-full mx-auto pb-28 md:pb-8 lg:pb-12">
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
