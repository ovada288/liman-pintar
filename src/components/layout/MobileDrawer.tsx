"use client";

import React, { useRef } from "react";
import Link from "next/link";
import {
  X,
  ChatCircleDots,
  Megaphone,
  ShieldCheck,
  UserCircleCheck,
  SignOut,
  CaretRight,
} from "@/components/ui/icons";
import { Avatar } from "@/components/ui/Avatar";
import { useDialogFocus } from "@/components/ui/Modal";
import { useCurrentUser } from "@/lib/hooks/useCurrentUser";
import { canSeeDataWarga, isDataWargaPath } from "@/lib/auth/roles";

interface MobileDrawerProps {
  isOpen: boolean;
  onClose: () => void;
}

const itemClass =
  "min-h-[56px] px-3 py-2 rounded-card border border-border-primary hover:border-brand-blue-border hover:bg-brand-blue-tint flex items-center justify-between gap-3 transition-colors";
const iconBox =
  "inline-flex items-center justify-center w-10 h-10 rounded-control bg-brand-blue-tint text-brand-blue-press shrink-0";

export function MobileDrawer({ isOpen, onClose }: MobileDrawerProps) {
  const { profile, signOut } = useCurrentUser();
  const panelRef = useRef<HTMLDivElement>(null);
  useDialogFocus(isOpen, panelRef, onClose);

  if (!isOpen) return null;

  const menu = [
    { href: "/aduan", title: "Laporan & Aduan Warga", icon: ChatCircleDots },
    { href: "/pengumuman", title: "Pengumuman & Agenda", icon: Megaphone },
    { href: "/hak-akses", title: "Pengaturan Hak Akses", icon: ShieldCheck },
  ];

  return (
    <div className="fixed inset-0 z-50 lg:hidden">
      <div className="fixed inset-0 bg-ink/50" onClick={onClose} aria-hidden="true" />

      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="drawer-title"
        tabIndex={-1}
        className="fixed inset-y-0 left-0 w-full max-w-xs bg-white border-r border-border-primary flex flex-col justify-between p-4 z-50 outline-none"
      >
        <div className="flex flex-col gap-4 overflow-y-auto">
          <div className="flex items-center justify-between pb-3 border-b border-border-primary">
            <h2 id="drawer-title" className="text-section text-ink">
              Menu Layanan Lainnya
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup menu navigasi"
              className="inline-flex items-center justify-center w-11 h-11 rounded-control border border-border-interactive text-ink hover:bg-page-bg"
            >
              <X size={20} weight="bold" />
            </button>
          </div>

          <section className="rounded-card border border-border-primary border-t-4 border-t-brand-blue p-3.5 flex flex-col gap-3">
            <div className="flex items-center gap-3">
              <Avatar name={profile?.nama_lengkap || "Pengguna"} size={48} />
              <div className="min-w-0">
                <p className="text-body-strong text-ink truncate">{profile?.nama_lengkap || "Pengguna"}</p>
                <p className="text-caption-sm text-text-secondary capitalize">
                  {profile?.role?.replace("_", " ") || "Pengurus"} • RT {profile?.rt || "006"} / RW {profile?.rw || "003"}
                </p>
              </div>
            </div>
            <span className="inline-flex w-fit items-center gap-1.5 px-2.5 py-1 rounded-badge bg-brand-blue-tint border border-brand-blue-press text-brand-blue-press text-caption-sm font-bold">
              <ShieldCheck size={16} weight="bold" />
              <span className="capitalize">{profile?.role?.replace("_", " ") || "Pengurus RT"}</span>
            </span>
          </section>

          <nav aria-label="Menu layanan tambahan" className="flex flex-col gap-2">
            {menu.filter(({ href }) => !isDataWargaPath(href) || canSeeDataWarga(profile?.role)).map(({ href, title, icon: I }) => (
              <Link key={href} href={href} prefetch={true} onClick={onClose} className={itemClass}>
                <span className="flex items-center gap-3">
                  <span className={iconBox}><I size={22} /></span>
                  <span className="text-label text-ink">{title}</span>
                </span>
                <CaretRight size={18} className="text-text-secondary" />
              </Link>
            ))}

            <Link
              href="/beranda-warga"
              prefetch={true}
              onClick={onClose}
              className="min-h-[56px] px-3 py-2 rounded-card bg-brand-green-tint border border-brand-green-border hover:border-brand-green-dark flex items-center justify-between gap-3 transition-colors"
            >
              <span className="flex items-center gap-3">
                <span className="inline-flex items-center justify-center w-10 h-10 rounded-control bg-white text-brand-green-dark shrink-0">
                  <UserCircleCheck size={22} />
                </span>
                <span className="text-label text-brand-green-dark">Portal Warga Mandiri</span>
              </span>
              <CaretRight size={18} className="text-brand-green-dark" />
            </Link>
          </nav>
        </div>

        <div className="pt-4 border-t border-border-primary">
          <button
            type="button"
            onClick={() => {
              onClose();
              signOut();
            }}
            className="flex items-center justify-center gap-2 min-h-[52px] px-4 rounded-control border-[1.5px] border-danger text-danger hover:bg-danger-tint text-label w-full transition-colors"
          >
            <SignOut size={20} weight="bold" />
            <span>Keluar Akun</span>
          </button>
        </div>
      </div>
    </div>
  );
}
