"use client";

import { useDialogFocus } from "@/components/ui/Modal";
import React, { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  UserPlus,
  Printer,
  ShieldCheck,
  UsersThree,
  WarningCircle,
  X,
  LockKeyOpen,
  Key,
  Check,
  Copy,
} from "@/components/ui/icons";
import { createClient } from "@/lib/supabase/client";
import { tambahAnggotaWargaAction, ubahStatusKeaktifanKKAction } from "@/app/actions/warga";
import { adminUnlockAccountAction, adminResetResidentPasswordAction } from "@/app/actions/auth";
import { validateNIK } from "@/lib/validation";
import type { KartuKeluarga, Warga } from "@/types/database";

export default function DetailKKPage() {
  const params = useParams();
  const nomorKK = params.id as string;

  const [kk, setKk] = useState<KartuKeluarga | null>(null);
  const [members, setMembers] = useState<Warga[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Add Member Modal State
  const [isAddMemberOpen, setIsAddMemberOpen] = useState(false);
  const isAddMemberOpenRef = useRef<HTMLDivElement>(null);
  useDialogFocus(isAddMemberOpen, isAddMemberOpenRef, () => setIsAddMemberOpen(false));
  const [memberForm, setMemberForm] = useState({
    nik: "",
    nama_lengkap: "",
    hubungan_keluarga: "Istri",
    jenis_kelamin: "Perempuan",
    tempat_lahir: "",
    tanggal_lahir: "",
    agama: "Islam",
    pekerjaan: "",
    status_kawin: "Kawin",
  });
  const [isSubmittingMember, setIsSubmittingMember] = useState(false);
  const [memberError, setMemberError] = useState<string | null>(null);

  // Admin Unlock Resident Account State
  const [unlockFeedback, setUnlockFeedback] = useState<string | null>(null);
  const [isUnlocking, setIsUnlocking] = useState(false);

  // Admin Reset Password State
  const [resetFeedback, setResetFeedback] = useState<{ name: string; password?: string; message: string; type: "success" | "error" } | null>(null);
  const [isResetting, setIsResetting] = useState<string | null>(null);
  const [copiedPassword, setCopiedPassword] = useState(false);

  // Status Keaktifan KK State
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);

  const handleStatusKeaktifanChange = async (newStatus: "aktif" | "pindah" | "nonaktif") => {
    if (!kk) return;
    setIsUpdatingStatus(true);
    try {
      const res = await ubahStatusKeaktifanKKAction({
        nomor_kk: kk.nomor_kk,
        status_keaktifan: newStatus,
      });
      if (res.success) {
        setKk({ ...kk, status_keaktifan: newStatus });
      } else {
        alert(res.error || "Gagal mengubah status keaktifan KK.");
      }
    } catch {
      alert("Kendala jaringan saat mengubah status keaktifan KK.");
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handleResetPassword = async (identifier: string, residentName: string) => {
    if (!confirm(`Yakin ingin mengatur ulang kata sandi akun ${residentName}? Sistem akan membuatkan kata sandi sementara.`)) {
      return;
    }
    setIsResetting(identifier);
    setResetFeedback(null);
    setCopiedPassword(false);
    try {
      const res = await adminResetResidentPasswordAction(identifier);
      if (res.success && res.temporaryPassword) {
        setResetFeedback({
          name: residentName,
          password: res.temporaryPassword,
          message: `Kata sandi akun ${residentName} berhasil diatur ulang. Berikan kata sandi sementara ini kepada warga.`,
          type: "success",
        });
      } else {
        setResetFeedback({
          name: residentName,
          message: res.message || "Gagal mengatur ulang kata sandi.",
          type: "error",
        });
      }
    } catch {
      setResetFeedback({
        name: residentName,
        message: "Kendala jaringan saat memproses reset kata sandi warga.",
        type: "error",
      });
    } finally {
      setIsResetting(null);
    }
  };

  const handleUnlockFamily = async () => {
    if (!kk) return;
    setIsUnlocking(true);
    setUnlockFeedback(null);
    try {
      const res = await adminUnlockAccountAction(kk.nomor_kk);
      setUnlockFeedback(res.message);
    } catch {
      setUnlockFeedback("Kendala jaringan saat membuka kunci akun warga.");
    } finally {
      setIsUnlocking(false);
    }
  };

  const fetchDetailKK = useCallback(async () => {
    setIsLoading(true);
    try {
      const supabase = createClient();

      // Parallel fetching of Kartu Keluarga and Anggota Keluarga
      const [kkRes, wargaRes] = await Promise.all([
        supabase
          .from("kartu_keluarga")
          .select("*")
          .eq("nomor_kk", nomorKK)
          .maybeSingle(),
        supabase
          .from("warga")
          .select("*")
          .eq("nomor_kk", nomorKK)
          .order("hubungan_keluarga", { ascending: true }),
      ]);

      if (kkRes.error) throw kkRes.error;
      if (wargaRes.error) throw wargaRes.error;

      setKk((kkRes.data as KartuKeluarga) || null);
      setMembers((wargaRes.data as Warga[]) || []);
    } catch (err) {
      console.warn("Gagal memuat detail KK:", err);
    } finally {
      setIsLoading(false);
    }
  }, [nomorKK]);

  useEffect(() => {
    fetchDetailKK();
  }, [fetchDetailKK]);

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmittingMember(true);
    setMemberError(null);

    // Validate 16-digit numeric NIK
    const valNIK = validateNIK(memberForm.nik);
    if (!valNIK.isValid) {
      setMemberError(valNIK.error || "NIK tidak valid.");
      setIsSubmittingMember(false);
      return;
    }

    try {
      const res = await tambahAnggotaWargaAction({
        nomor_kk: nomorKK,
        nik: memberForm.nik,
        nama_lengkap: memberForm.nama_lengkap,
        hubungan_keluarga: memberForm.hubungan_keluarga,
        jenis_kelamin: memberForm.jenis_kelamin,
        tempat_lahir: memberForm.tempat_lahir || undefined,
        tanggal_lahir: memberForm.tanggal_lahir || undefined,
        agama: memberForm.agama,
        pekerjaan: memberForm.pekerjaan || undefined,
        status_kawin: memberForm.status_kawin,
      });

      if (!res.success) {
        throw new Error(res.error || "Gagal menambah anggota keluarga.");
      }

      setIsAddMemberOpen(false);
      setMemberForm({
        nik: "",
        nama_lengkap: "",
        hubungan_keluarga: "Anak",
        jenis_kelamin: "Laki-laki",
        tempat_lahir: "",
        tanggal_lahir: "",
        agama: "Islam",
        pekerjaan: "",
        status_kawin: "Belum Kawin",
      });
      if (res.data) {
        setMembers((prev) => [...prev, res.data as Warga]);
      } else {
        fetchDetailKK();
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Gagal menambah anggota keluarga.";
      setMemberError(msg);
    } finally {
      setIsSubmittingMember(false);
    }
  };

  return (
    <div className="flex flex-col gap-6 lg:gap-8">
      {/* Top Navigation & Action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <Link
          href="/warga"
          prefetch={true}
          className="inline-flex items-center gap-2 min-h-[44px] text-label text-brand-blue-press hover:text-brand-blue-press w-max"
        >
          <ArrowLeft size={16} weight="bold" />
          <span>Kembali ke Data Warga & KK</span>
        </Link>

        <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2.5 w-full sm:w-auto">
          <button
            type="button"
            onClick={handleUnlockFamily}
            disabled={isUnlocking}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-md bg-page-bg hover:bg-brand-blue-tint border border-border-interactive hover:border-brand-blue text-xs font-semibold text-slate-700 hover:text-brand-blue-press transition-all disabled:opacity-50"
            title="Buka kunci akun jika warga terblokir akibat salah kata sandi"
          >
            <LockKeyOpen size={16} weight="bold" />
            <span>{isUnlocking ? "Membuka Kunci..." : "Buka Kunci Akun"}</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 rounded-md bg-white border border-border-primary text-on-surface hover:border-primary-highlight font-label text-sm font-semibold transition-colors"
          >
            <Printer size={16} weight="bold" className="text-on-surface-secondary" />
            <span>Cetak Salinan KK</span>
          </button>
          <button
            type="button"
            onClick={() => setIsAddMemberOpen(true)}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 rounded-md bg-primary text-on-primary hover:bg-logo-sky font-label text-sm font-semibold transition-colors"
          >
            <UserPlus size={16} weight="bold" />
            <span>Tambah Anggota</span>
          </button>
        </div>
      </div>

      {unlockFeedback && (
        <div className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-900 text-xs flex items-center justify-between gap-3 animate-in fade-in duration-200">
          <div className="flex items-center gap-2">
            <ShieldCheck size={18} weight="duotone" className="text-emerald-700 shrink-0" />
            <span className="font-medium">{unlockFeedback}</span>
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
        <div className={`p-4 rounded-xl border text-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 animate-in fade-in duration-200 ${
          resetFeedback.type === "success"
            ? "border-emerald-300 bg-emerald-50 text-emerald-950"
            : "border-rose-300 bg-rose-50 text-rose-950"
        }`}>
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

      {isLoading ? (
        <div className="p-12 text-center text-on-surface-secondary text-sm bg-white rounded-xl border border-border-primary">
          Memuat rincian Kartu Keluarga...
        </div>
      ) : !kk ? (
        <div className="p-12 text-center flex flex-col items-center justify-center gap-3 bg-white rounded-xl border border-border-primary">
          <WarningCircle size={48} weight="duotone" className="text-expense-text/60" />
          <h3 className="font-headline font-bold text-lg text-on-surface">
            Kartu Keluarga Tidak Ditemukan
          </h3>
          <p className="font-body text-xs sm:text-sm text-on-surface-secondary max-w-sm">
            Nomor KK {nomorKK} tidak terdaftar di database kependudukan.
          </p>
          <Link
            href="/warga"
            prefetch={true}
            className="mt-2 min-h-[44px] px-4 py-2 rounded bg-primary text-on-primary text-xs font-semibold"
          >
            Kembali ke Daftar
          </Link>
        </div>
      ) : (
        <>
          {/* KK Summary Card */}
          <section
            aria-labelledby="kk-summary-heading"
            className="bg-white border border-border-primary border-t-[3px] border-t-logo-sky rounded-xl p-6 flex flex-col gap-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-border-primary">
              <div>
                <span className="font-mono text-xs font-bold text-brand-blue-press px-2.5 py-1 rounded bg-primary-container">
                  NO. KK: {kk.nomor_kk}
                </span>
                <h1
                  id="kk-summary-heading"
                  className="font-headline text-xl sm:text-2xl font-bold text-on-surface mt-2"
                >
                  Keluarga: {kk.kepala_keluarga}
                </h1>
                <p className="font-body text-xs sm:text-sm text-on-surface-secondary mt-0.5">
                  {kk.alamat} • RT {kk.rt} / RW {kk.rw} • Status: {kk.status_hunian}
                </p>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                <div className="flex items-center gap-1.5 p-1 rounded-lg bg-slate-100 border border-slate-200">
                  <span className="text-xs font-semibold text-slate-600 px-1">Status KK:</span>
                  {(["aktif", "pindah", "nonaktif"] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      disabled={isUpdatingStatus}
                      onClick={() => handleStatusKeaktifanChange(st)}
                      className={`min-h-[44px] px-3 rounded-control text-label transition-all ${
                        (kk.status_keaktifan || "aktif") === st
                          ? st === "aktif"
                            ? "bg-emerald-600 text-white shadow-sm"
                            : st === "pindah"
                            ? "bg-amber-600 text-white shadow-sm"
                            : "bg-slate-700 text-white shadow-sm"
                          : "text-slate-600 hover:bg-white"
                      }`}
                      title={`Ubah status Kartu Keluarga menjadi ${st}`}
                    >
                      {st}
                    </button>
                  ))}
                </div>

                <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-badge bg-mint-container text-mint-text font-label text-xs font-semibold border border-logo-mint/20">
                  <ShieldCheck size={16} weight="duotone" className="text-logo-mint" />
                  Kependudukan Sah
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
              <div>
                <span className="text-on-surface-secondary block">Kepala Keluarga</span>
                <strong className="text-on-surface font-semibold text-sm">{kk.kepala_keluarga}</strong>
              </div>
              <div>
                <span className="text-on-surface-secondary block">Jumlah Anggota</span>
                <strong className="text-on-surface font-semibold text-sm">
                  {members.length} Jiwa
                </strong>
              </div>
              <div>
                <span className="text-on-surface-secondary block">Wilayah Lingkungan</span>
                <strong className="text-on-surface font-semibold text-sm">
                  RT {kk.rt} / RW {kk.rw}
                </strong>
              </div>
              <div>
                <span className="text-on-surface-secondary block">Terdaftar Sejak</span>
                <strong className="text-on-surface font-semibold text-sm">
                  {new Date(kk.created_at).toLocaleDateString("id-ID")}
                </strong>
              </div>
            </div>
          </section>

          {/* Members Table */}
          <section aria-labelledby="members-heading" className="flex flex-col gap-4">
            <h2
              id="members-heading"
              className="font-headline text-lg font-bold text-on-surface flex items-center gap-2"
            >
              <UsersThree size={24} weight="duotone" className="text-primary" />
              <span>Daftar Anggota Keluarga ({members.length})</span>
            </h2>

            {members.length === 0 ? (
              <div className="bg-white border border-border-primary rounded-xl p-8 text-center text-on-surface-secondary text-sm">
                Belum ada anggota keluarga yang didaftarkan.
              </div>
            ) : (
              <>
                {/* Mobile Card List */}
                <div className="block md:hidden space-y-3">
                  {members.map((m) => (
                    <div
                      key={m.id}
                      className="bg-white border border-border-primary rounded-xl p-4 flex flex-col gap-3 shadow-sm"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="font-headline font-bold text-sm text-on-surface break-words">
                            {m.nama_lengkap}
                          </h3>
                          <p className="font-mono text-xs text-on-surface-secondary mt-0.5">
                            NIK: {m.nik}
                          </p>
                        </div>
                        <span
                          className={`inline-flex px-2 py-0.5 rounded text-xs font-semibold shrink-0 ${
                            m.hubungan_keluarga === "Kepala Keluarga"
                              ? "bg-primary-container text-brand-blue-press"
                              : "bg-surface-snow text-on-surface-secondary border border-border-hairline"
                          }`}
                        >
                          {m.hubungan_keluarga}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-xs bg-surface-snow p-2.5 rounded-lg border border-border-primary">
                        <div>
                          <span className="text-xs text-on-surface-secondary block">Jenis Kelamin</span>
                          <span className="font-medium text-on-surface">{m.jenis_kelamin}</span>
                        </div>
                        <div>
                          <span className="text-xs text-on-surface-secondary block">Agama</span>
                          <span className="font-medium text-on-surface">{m.agama || "-"}</span>
                        </div>
                        <div>
                          <span className="text-xs text-on-surface-secondary block">Pekerjaan</span>
                          <span className="font-medium text-on-surface">{m.pekerjaan || "-"}</span>
                        </div>
                        <div>
                          <span className="text-xs text-on-surface-secondary block">Status Kawin</span>
                          <span className="font-medium text-on-surface">{m.status_kawin || "-"}</span>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={isResetting === m.nik}
                        onClick={() => handleResetPassword(m.nik, m.nama_lengkap)}
                        className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 text-xs font-semibold transition-colors disabled:opacity-50"
                      >
                        <Key size={14} weight="bold" />
                        <span>{isResetting === m.nik ? "Mereset..." : "Reset Sandi Akun"}</span>
                      </button>
                    </div>
                  ))}
                </div>

                {/* Desktop Table */}
                <div className="hidden md:block bg-white border border-border-primary rounded-xl overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="bg-surface-snow border-b border-border-primary font-label text-on-surface-secondary font-semibold">
                          <th scope="col" className="py-3 px-4">Nama Lengkap</th>
                          <th scope="col" className="py-3 px-4">NIK</th>
                          <th scope="col" className="py-3 px-4">Hubungan</th>
                          <th scope="col" className="py-3 px-4">Jenis Kelamin</th>
                          <th scope="col" className="py-3 px-4">Agama</th>
                          <th scope="col" className="py-3 px-4">Pekerjaan</th>
                          <th scope="col" className="py-3 px-4">Status Kawin</th>
                          <th scope="col" className="py-3 px-4 text-center">Aksi Akun</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border-hairline">
                        {members.map((m) => (
                          <tr key={m.id} className="hover:bg-surface-snow/60 transition-colors">
                            <td className="py-3 px-4 font-semibold text-on-surface">
                              {m.nama_lengkap}
                            </td>
                            <td className="py-3 px-4 font-mono text-on-surface-secondary">
                              {m.nik}
                            </td>
                            <td className="py-3 px-4">
                              <span
                                className={`inline-flex px-2 py-0.5 rounded text-xs font-semibold ${
                                  m.hubungan_keluarga === "Kepala Keluarga"
                                    ? "bg-primary-container text-brand-blue-press"
                                    : "bg-surface-snow text-on-surface-secondary border border-border-hairline"
                                }`}
                              >
                                {m.hubungan_keluarga}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-on-surface-secondary">
                              {m.jenis_kelamin}
                            </td>
                            <td className="py-3 px-4 text-on-surface-secondary">
                              {m.agama || "-"}
                            </td>
                            <td className="py-3 px-4 text-on-surface-secondary">
                              {m.pekerjaan || "-"}
                            </td>
                            <td className="py-3 px-4 text-on-surface-secondary">
                              {m.status_kawin || "-"}
                            </td>
                            <td className="py-3 px-4 text-center">
                              <button
                                type="button"
                                disabled={isResetting === m.nik}
                                onClick={() => handleResetPassword(m.nik, m.nama_lengkap)}
                                className="inline-flex items-center gap-1 min-h-[44px] px-3 rounded-control bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 text-xs font-semibold transition-colors disabled:opacity-50"
                                title="Reset kata sandi akun warga ini ke sandi sementara"
                              >
                                <Key size={13} weight="bold" />
                                <span>{isResetting === m.nik ? "Mereset..." : "Reset Sandi"}</span>
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}
          </section>
        </>
      )}

      {/* Modal Tambah Anggota Keluarga */}
      {isAddMemberOpen && (
        <div ref={isAddMemberOpenRef} tabIndex={-1} role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/50 animate-in fade-in duration-200">
          <div className="bg-white border border-border-input w-full max-w-lg rounded-lg shadow-xl overflow-hidden flex flex-col max-h-[90vh]">
            <header className="flex items-center justify-between p-4 border-b border-border-hairline bg-surface">
              <h3 className="font-headline text-base font-bold text-on-surface">
                Tambah Anggota Keluarga
              </h3>
              <button
                type="button"
                onClick={() => setIsAddMemberOpen(false)}
                aria-label="Tutup jendela"
                className="shrink-0 w-11 h-11 rounded flex items-center justify-center text-on-surface-secondary hover:text-primary"
              >
                <X size={20} weight="bold" />
              </button>
            </header>

            <form onSubmit={handleAddMember} className="p-4 flex flex-col gap-3 overflow-y-auto">
              {memberError && (
                <div className="p-3 rounded bg-rose-50 border border-rose-200 text-expense-text text-xs">
                  {memberError}
                </div>
              )}

              <div className="flex flex-col gap-1">
                <label htmlFor="f-nama-lengkap" className="text-xs font-semibold text-on-surface">Nama Lengkap</label>
                <input id="f-nama-lengkap"
                  type="text"
                  required
                  placeholder="Nama sesuai KTP/Akta"
                  value={memberForm.nama_lengkap}
                  onChange={(e) => setMemberForm({ ...memberForm, nama_lengkap: e.target.value })}
                  className="min-h-[52px] px-3 rounded border border-border-input text-base bg-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="flex flex-col gap-1">
                  <label htmlFor="f-nik-16-digit-numerik" className="text-xs font-semibold text-on-surface">NIK (16 Digit Numerik)</label>
                  <input id="f-nik-16-digit-numerik"
                    type="text"
                    required
                    maxLength={16}
                    pattern="[0-9]{16}"
                    placeholder="16 digit NIK warga"
                    value={memberForm.nik}
                    onChange={(e) => setMemberForm({ ...memberForm, nik: e.target.value.replace(/\D/g, "") })}
                    className="min-h-[52px] px-3 rounded border border-border-input text-base bg-white"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label htmlFor="f-hubungan-keluarga" className="text-xs font-semibold text-on-surface">Hubungan Keluarga</label>
                  <select id="f-hubungan-keluarga"
                    value={memberForm.hubungan_keluarga}
                    onChange={(e) =>
                      setMemberForm({ ...memberForm, hubungan_keluarga: e.target.value })
                    }
                    className="min-h-[52px] px-3 rounded border border-border-input text-base bg-white"
                  >
                    <option value="Istri">Istri</option>
                    <option value="Anak">Anak</option>
                    <option value="Orang Tua">Orang Tua</option>
                    <option value="Famili Lain">Famili Lain</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="flex flex-col gap-1">
                  <label htmlFor="f-jenis-kelamin" className="text-xs font-semibold text-on-surface">Jenis Kelamin</label>
                  <select id="f-jenis-kelamin"
                    value={memberForm.jenis_kelamin}
                    onChange={(e) =>
                      setMemberForm({ ...memberForm, jenis_kelamin: e.target.value })
                    }
                    className="min-h-[52px] px-3 rounded border border-border-input text-base bg-white"
                  >
                    <option value="Laki-laki">Laki-laki</option>
                    <option value="Perempuan">Perempuan</option>
                  </select>
                </div>

                <div className="flex flex-col gap-1">
                  <label htmlFor="f-agama" className="text-xs font-semibold text-on-surface">Agama</label>
                  <select id="f-agama"
                    value={memberForm.agama}
                    onChange={(e) => setMemberForm({ ...memberForm, agama: e.target.value })}
                    className="min-h-[52px] px-3 rounded border border-border-input text-base bg-white"
                  >
                    <option value="Islam">Islam</option>
                    <option value="Kristen">Kristen</option>
                    <option value="Katolik">Katolik</option>
                    <option value="Hindu">Hindu</option>
                    <option value="Buddha">Buddha</option>
                    <option value="Khonghucu">Khonghucu</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="flex flex-col gap-1">
                  <label htmlFor="f-pekerjaan" className="text-xs font-semibold text-on-surface">Pekerjaan</label>
                  <input id="f-pekerjaan"
                    type="text"
                    placeholder="Pekerjaan"
                    value={memberForm.pekerjaan}
                    onChange={(e) => setMemberForm({ ...memberForm, pekerjaan: e.target.value })}
                    className="min-h-[52px] px-3 rounded border border-border-input text-base bg-white"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label htmlFor="f-status-kawin" className="text-xs font-semibold text-on-surface">Status Kawin</label>
                  <select id="f-status-kawin"
                    value={memberForm.status_kawin}
                    onChange={(e) =>
                      setMemberForm({ ...memberForm, status_kawin: e.target.value })
                    }
                    className="min-h-[52px] px-3 rounded border border-border-input text-base bg-white"
                  >
                    <option value="Belum Kawin">Belum Kawin</option>
                    <option value="Kawin">Kawin</option>
                    <option value="Cerai Hidup">Cerai Hidup</option>
                    <option value="Cerai Mati">Cerai Mati</option>
                  </select>
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmittingMember}
                className="w-full min-h-[44px] px-4 rounded bg-primary text-on-primary font-semibold text-xs mt-2 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
              >
                {isSubmittingMember ? "Menyimpan..." : "Simpan Anggota Keluarga"}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
