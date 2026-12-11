"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  ShieldCheck,
  Medal,
  FileText,
  Wallet,
  UsersThree,
  Check,
  X,
  ArrowsClockwise,
  LockKeyOpen,
  WarningCircle,
  Key,
  Copy,
} from "@/components/ui/icons";
import { createClient } from "@/lib/supabase/client";
import { useCurrentUser } from "@/lib/hooks/useCurrentUser";
import { adminUnlockAccountAction, adminResetResidentPasswordAction } from "@/app/actions/auth";
import type { Profile, UserRole } from "@/types/database";

export default function HakAksesPage() {
  const { profile: currentProfile } = useCurrentUser();
  const [profilesList, setProfilesList] = useState<Profile[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Admin Unlock State
  const [unlockFeedback, setUnlockFeedback] = useState<{
    id: string;
    message: string;
    type: "success" | "error";
  } | null>(null);
  const [isUnlocking, setIsUnlocking] = useState<string | null>(null);

  // Admin Reset Password State
  const [resetFeedback, setResetFeedback] = useState<{
    id: string;
    name: string;
    password?: string;
    message: string;
    type: "success" | "error";
  } | null>(null);
  const [isResetting, setIsResetting] = useState<string | null>(null);
  const [copiedPassword, setCopiedPassword] = useState(false);

  const handleResetPassword = async (identifier: string, residentName: string) => {
    if (!confirm(`Yakin ingin mengatur ulang kata sandi akun ${residentName}? Sistem akan membuatkan sandi sementara.`)) {
      return;
    }
    setIsResetting(identifier);
    setResetFeedback(null);
    setCopiedPassword(false);
    try {
      const res = await adminResetResidentPasswordAction(identifier);
      if (res.success && res.temporaryPassword) {
        setResetFeedback({
          id: identifier,
          name: residentName,
          password: res.temporaryPassword,
          message: `Kata sandi akun ${residentName} berhasil diatur ulang ke sandi sementara.`,
          type: "success",
        });
      } else {
        setResetFeedback({
          id: identifier,
          name: residentName,
          message: res.message || "Gagal mengatur ulang kata sandi.",
          type: "error",
        });
      }
    } catch {
      setResetFeedback({
        id: identifier,
        name: residentName,
        message: "Kendala jaringan saat memproses reset kata sandi.",
        type: "error",
      });
    } finally {
      setIsResetting(null);
    }
  };

  // Dynamic counts
  const [ketuaCount, setKetuaCount] = useState(0);
  const [sekretarisCount, setSekretarisCount] = useState(0);
  const [bendaharaCount, setBendaharaCount] = useState(0);
  const [wargaCount, setWargaCount] = useState(0);

  const fetchProfiles = useCallback(async () => {
    setIsLoading(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("profiles")
        .select("*")
        .order("created_at", { ascending: false });

      if (error) throw error;

      if (data) {
        const list = data as Profile[];
        setProfilesList(list);
        setKetuaCount(list.filter((p) => p.role === "ketua_rt" || p.role === "ketua_rw").length);
        setSekretarisCount(list.filter((p) => p.role === "sekretaris").length);
        setBendaharaCount(list.filter((p) => p.role === "bendahara").length);
        setWargaCount(list.filter((p) => p.role === "warga").length);
      }
    } catch (err) {
      console.warn("Gagal memuat profil hak akses:", err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const handleUnlock = async (identifier: string, residentName: string) => {
    setIsUnlocking(identifier);
    setUnlockFeedback(null);
    try {
      const res = await adminUnlockAccountAction(identifier);
      if (res.success) {
        setUnlockFeedback({
          id: identifier,
          message: `Kunci akun ${residentName} berhasil dibuka. Warga dapat mencoba masuk kembali.`,
          type: "success",
        });
      } else {
        setUnlockFeedback({
          id: identifier,
          message: res.message || "Gagal membuka kunci akun warga.",
          type: "error",
        });
      }
    } catch {
      setUnlockFeedback({
        id: identifier,
        message: "Kendala jaringan saat memproses pembukaan kunci.",
        type: "error",
      });
    } finally {
      setIsUnlocking(null);
    }
  };

  useEffect(() => {
    fetchProfiles();
  }, [fetchProfiles]);

  const roles = [
    {
      role: "Ketua RT / RW",
      icon: Medal,
      count: `${ketuaCount} Akun`,
      desc: "Akses Penuh & TTD Digital Resmi",
      authority: "Otoritas Penuh Lingkungan",
      badgeType: "primary",
    },
    {
      role: "Sekretaris",
      icon: FileText,
      count: `${sekretarisCount} Akun`,
      desc: "Kelola Surat Pengantar & Data KK",
      authority: "Verifikasi Berkas Kependudukan",
      badgeType: "mint",
    },
    {
      role: "Bendahara",
      icon: Wallet,
      count: `${bendaharaCount} Akun`,
      desc: "Buku Kas & Catat Iuran Warga",
      authority: "Kelola Mutasi & Laporan Kas",
      badgeType: "sunshine",
    },
    {
      role: "Warga Mandiri",
      icon: UsersThree,
      count: `${wargaCount} Akun`,
      desc: "Pengajuan Surat, Kas & Aduan",
      authority: "Akses Layanan Mandiri",
      badgeType: "surface",
    },
  ];

  const rbacMatrix = [
    {
      fitur: "Melihat Semua Data Warga & Detail KK",
      ketua: true,
      sekretaris: true,
      bendahara: false,
      warga: false,
      keterangan: "Warga hanya dapat melihat data anggota keluarganya sendiri",
    },
    {
      fitur: "Pengajuan Surat Pengantar Mandiri",
      ketua: true,
      sekretaris: true,
      bendahara: true,
      warga: true,
      keterangan: "Seluruh peran dapat mengajukan permohonan surat pengantar",
    },
    {
      fitur: "Verifikasi & Tanda Tangan QR Surat Resmi",
      ketua: true,
      sekretaris: false,
      bendahara: false,
      warga: false,
      keterangan: "Hak eksklusif Ketua RT atau pejabat mandat",
    },
    {
      fitur: "Input & Catat Mutasi Kas Lingkungan",
      ketua: true,
      sekretaris: false,
      bendahara: true,
      warga: false,
      keterangan: "Hanya Bendahara dan Ketua RT yang berwenang mencatat transaksi",
    },
    {
      fitur: "Melihat Laporan Kas & Transparansi Iuran",
      ketua: true,
      sekretaris: true,
      bendahara: true,
      warga: true,
      keterangan: "Terbuka untuk seluruh warga RT demi akuntabilitas lingkungan",
    },
    {
      fitur: "Menerbitkan Pengumuman & Agenda RT",
      ketua: true,
      sekretaris: true,
      bendahara: false,
      warga: false,
      keterangan: "Dikelola oleh Sekretaris dan Ketua RT",
    },
    {
      fitur: "Menyampaikan Laporan & Aduan Fasilitas",
      ketua: true,
      sekretaris: true,
      bendahara: true,
      warga: true,
      keterangan: "Dapat disampaikan secara terbuka atau anonim oleh seluruh warga",
    },
  ];

  return (
    <div className="flex flex-col gap-6 lg:gap-8">
      {/* 1. Page Header */}
      <section
        aria-labelledby="page-heading"
        className="bg-white border border-border-primary border-t-[3px] border-t-logo-sky rounded-xl p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4"
      >
        <div className="flex flex-col gap-1 max-w-2xl">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center px-3 py-1 rounded-badge bg-primary-container text-on-primary-container font-label text-xs font-semibold">
              Keamanan & Tata Kelola Lingkungan
            </span>
            <span className="font-label text-xs font-medium text-on-surface-secondary">
              Kontrol Peran Pengurus & Warga
            </span>
          </div>

          <h1
            id="page-heading"
            className="font-headline text-2xl sm:text-headline-lg font-bold text-on-surface"
          >
            Matriks Hak Akses & Manajemen Pengurus
          </h1>
          <p className="font-body text-body-md text-on-surface-secondary">
            Konfigurasi Role-Based Access Control (RBAC) dan perlindungan data sensitif kependudukan sesuai UU PDP No. 27/2022.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={fetchProfiles}
            title="Muat ulang data"
            className="inline-flex items-center justify-center w-11 h-11 rounded-md bg-white border border-border-primary text-on-surface-secondary hover:text-primary transition-colors"
          >
            <ArrowsClockwise size={18} weight="bold" className={isLoading ? "animate-spin" : ""} />
          </button>
        </div>
      </section>

      {/* 2. Role Summary Cards */}
      <section aria-labelledby="roles-heading" className="flex flex-col gap-4">
        <h2 id="roles-heading" className="font-headline text-lg sm:text-headline-md font-bold text-on-surface">
          Ringkasan Peran Pengguna
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {roles.map((r, idx) => {
            const Icon = r.icon;
            const iconColor =
              r.badgeType === "primary"
                ? "text-brand-blue-press"
                : r.badgeType === "mint"
                ? "text-brand-green-dark"
                : r.badgeType === "sunshine"
                ? "text-brand-amber-dark"
                : "text-slate-600";

            return (
              <article
                key={idx}
                className="bg-white border border-border-primary rounded-xl p-5 hover:border-primary-highlight transition-colors flex flex-col justify-between gap-4"
              >
                <div className="flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center justify-center bg-page-bg border border-border-primary rounded-xl p-2.5">
                      <Icon size={24} weight="duotone" className={iconColor} />
                    </span>
                    <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-badge bg-surface-snow text-on-surface-secondary">
                      {isLoading ? "..." : r.count}
                    </span>
                  </div>

                  <div>
                    <h3 className="font-headline text-base font-bold text-on-surface">
                      {r.role}
                    </h3>
                    <p className="font-body text-xs text-on-surface-secondary mt-0.5">
                      {r.desc}
                    </p>
                  </div>
                </div>

                <div className="pt-3 border-t border-border-primary text-xs font-semibold text-primary">
                  {r.authority}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* 3. Interactive RBAC Matrix Table */}
      <section aria-labelledby="matrix-heading" className="bg-white border border-border-primary rounded-xl overflow-hidden flex flex-col">
        <header className="p-5 border-b border-border-primary">
          <h2 id="matrix-heading" className="font-headline text-base font-bold text-on-surface">
            Matriks Izin Modul Sistem (RBAC Enforced)
          </h2>
          <p className="font-body text-xs text-on-surface-secondary mt-0.5">
            Setiap aksi dibatasi di tingkat database PostgreSQL melalui Row Level Security (RLS).
          </p>
        </header>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-surface-snow border-b border-border-primary font-label text-on-surface-secondary font-semibold">
                <th scope="col" className="py-3 px-4 min-w-[240px]">Modul Layanan</th>
                <th scope="col" className="py-3 px-4 text-center">Ketua RT / RW</th>
                <th scope="col" className="py-3 px-4 text-center">Sekretaris</th>
                <th scope="col" className="py-3 px-4 text-center">Bendahara</th>
                <th scope="col" className="py-3 px-4 text-center">Warga Mandiri</th>
                <th scope="col" className="py-3 px-4">Keterangan Privasi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-primary">
              {rbacMatrix.map((item, idx) => (
                <tr key={idx} className="hover:bg-surface-snow/50 transition-colors">
                  <td className="py-3.5 px-4 font-semibold text-on-surface">
                    {item.fitur}
                  </td>
                  <td className="py-3.5 px-4 text-center">
                    {item.ketua ? (
                      <Check size={16} weight="bold" className="text-brand-green-dark mx-auto" />
                    ) : (
                      <X size={16} weight="bold" className="text-on-surface-secondary/40 mx-auto" />
                    )}
                  </td>
                  <td className="py-3.5 px-4 text-center">
                    {item.sekretaris ? (
                      <Check size={16} weight="bold" className="text-brand-green-dark mx-auto" />
                    ) : (
                      <X size={16} weight="bold" className="text-on-surface-secondary/40 mx-auto" />
                    )}
                  </td>
                  <td className="py-3.5 px-4 text-center">
                    {item.bendahara ? (
                      <Check size={16} weight="bold" className="text-brand-green-dark mx-auto" />
                    ) : (
                      <X size={16} weight="bold" className="text-on-surface-secondary/40 mx-auto" />
                    )}
                  </td>
                  <td className="py-3.5 px-4 text-center">
                    {item.warga ? (
                      <Check size={16} weight="bold" className="text-brand-green-dark mx-auto" />
                    ) : (
                      <X size={16} weight="bold" className="text-on-surface-secondary/40 mx-auto" />
                    )}
                  </td>
                  <td className="py-3.5 px-4 text-on-surface-secondary">
                    {item.keterangan}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 4. Active Accounts List */}
      <section aria-labelledby="accounts-heading" className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 id="accounts-heading" className="font-headline text-lg font-bold text-on-surface">
              Daftar Akun Pengguna Terdaftar ({profilesList.length})
            </h2>
            <p className="font-body text-xs text-on-surface-secondary mt-0.5">
              Kelola status verifikasi kependudukan dan pemulihan kunci akun warga (perlindungan brute-force).
            </p>
          </div>
        </div>

        {unlockFeedback && (
          <div
            className={`p-3.5 rounded-xl border text-xs flex items-center justify-between gap-3 animate-in fade-in duration-200 ${
              unlockFeedback.type === "success"
                ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                : "bg-rose-50 border-rose-200 text-rose-900"
            }`}
          >
            <div className="flex items-center gap-2">
              {unlockFeedback.type === "success" ? (
                <ShieldCheck size={18} weight="duotone" className="text-emerald-700 shrink-0" />
              ) : (
                <WarningCircle size={18} weight="duotone" className="text-rose-700 shrink-0" />
              )}
              <span className="font-medium">{unlockFeedback.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setUnlockFeedback(null)}
              className="text-xs font-semibold hover:underline"
            >
              Tutup
            </button>
          </div>
        )}

        {resetFeedback && (
          <div
            className={`p-4 rounded-xl border text-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 animate-in fade-in duration-200 ${
              resetFeedback.type === "success"
                ? "bg-emerald-50 border-emerald-300 text-emerald-950"
                : "bg-rose-50 border-rose-300 text-rose-950"
            }`}
          >
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-2">
                <Key size={18} weight="duotone" className={resetFeedback.type === "success" ? "text-emerald-700" : "text-rose-700"} />
                <strong className="text-sm font-bold">Kata Sandi Akun {resetFeedback.name}</strong>
              </div>
              <p className="text-xs">{resetFeedback.message}</p>
              {resetFeedback.password && (
                <div className="flex items-center gap-2 mt-2">
                  <span className="text-xs font-semibold text-slate-600">Sandi Sementara:</span>
                  <code className="px-2.5 py-1 rounded bg-white border border-emerald-300 font-mono text-sm font-bold text-emerald-800 select-all">
                    {resetFeedback.password}
                  </code>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(resetFeedback.password || "");
                      setCopiedPassword(true);
                      setTimeout(() => setCopiedPassword(false), 2000);
                    }}
                    className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1"
                  >
                    {copiedPassword ? <Check size={14} weight="bold" /> : <Copy size={14} weight="bold" />}
                    <span>{copiedPassword ? "Tersalin!" : "Salin Sandi"}</span>
                  </button>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => setResetFeedback(null)}
              className="text-xs font-semibold hover:underline self-end sm:self-auto shrink-0"
            >
              Tutup
            </button>
          </div>
        )}

        <div className="bg-white border border-border-primary rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-surface-snow border-b border-border-hairline font-label text-on-surface-secondary font-semibold">
                  <th scope="col" className="py-3 px-4">Nama Lengkap</th>
                  <th scope="col" className="py-3 px-4">Peran (Role)</th>
                  <th scope="col" className="py-3 px-4">Wilayah</th>
                  <th scope="col" className="py-3 px-4">Status Akun</th>
                  <th scope="col" className="py-3 px-4">Terdaftar Sejak</th>
                  <th scope="col" className="py-3 px-4 text-center">Buka Kunci</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-hairline">
                {isLoading ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-on-surface-secondary">
                      Memuat daftar akun...
                    </td>
                  </tr>
                ) : profilesList.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-on-surface-secondary">
                      Belum ada profil pengguna terdaftar di database.
                    </td>
                  </tr>
                ) : (
                  profilesList.map((p) => {
                    const identifier = p.nik || p.id;
                    const isBusy = isUnlocking === identifier;

                    return (
                      <tr key={p.id} className="hover:bg-surface-snow/50 transition-colors">
                        <td className="py-3.5 px-4 font-semibold text-on-surface">
                          <div>
                            <span>{p.nama_lengkap}</span>
                            {p.nik && (
                              <span className="block font-mono text-xs text-on-surface-secondary font-normal">
                                NIK: {p.nik}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="inline-flex px-2 py-0.5 rounded-badge font-semibold text-xs bg-primary-container text-brand-blue-press">
                            {p.role.replace("_", " ")}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-on-surface-secondary">
                          RT {p.rt} / RW {p.rw}
                        </td>
                        <td className="py-3.5 px-4">
                          {p.status_verifikasi === "terverifikasi" ? (
                            <span className="inline-flex items-center gap-1 text-mint-text font-semibold">
                              <span className="w-1.5 h-1.5 rounded-full bg-logo-mint"></span>
                              Terverifikasi
                            </span>
                          ) : p.status_verifikasi === "ditolak" ? (
                            <span className="inline-flex items-center gap-1 text-expense-text font-semibold">
                              <span className="w-1.5 h-1.5 rounded-full bg-rose-500"></span>
                              Ditolak
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-amber-700 font-semibold">
                              <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
                              Menunggu Verifikasi
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-on-surface-secondary">
                          {new Date(p.created_at).toLocaleDateString("id-ID")}
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          <div className="flex items-center justify-center gap-1.5 flex-wrap">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleUnlock(identifier, p.nama_lengkap)}
                              className="inline-flex items-center gap-1 min-h-[44px] px-3 rounded-control bg-page-bg hover:bg-brand-blue-tint border border-border-interactive hover:border-brand-blue text-xs font-semibold text-slate-700 hover:text-brand-blue-press transition-all disabled:opacity-50"
                              title="Buka kunci akun jika warga terblokir akibat salah kata sandi"
                            >
                              <LockKeyOpen size={14} weight="bold" />
                              <span>{isBusy ? "Membuka..." : "Buka Kunci"}</span>
                            </button>
                            <button
                              type="button"
                              disabled={isResetting === identifier}
                              onClick={() => handleResetPassword(identifier, p.nama_lengkap)}
                              className="inline-flex items-center gap-1 min-h-[44px] px-3 rounded-control bg-amber-50 hover:bg-amber-100 border border-amber-300 text-xs font-semibold text-amber-900 transition-all disabled:opacity-50"
                              title="Reset kata sandi akun ini ke sandi sementara"
                            >
                              <Key size={14} weight="bold" />
                              <span>{isResetting === identifier ? "Mereset..." : "Reset Sandi"}</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}
