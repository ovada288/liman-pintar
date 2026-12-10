// Matriks hak akses per peran (sumber yang sama dengan halaman /hak-akses dan migrasi 006).
// Aman dipakai di klien, server, dan middleware: hanya konstanta dan fungsi murni.
// Ini hanya mengatur TAMPILAN; penegak sesungguhnya adalah RLS di database dan requireRole di server.
import type { UserRole } from "@/types/database";

type Role = UserRole | string | null | undefined;

/** Data warga perorangan, daftar surat, dan halaman hak akses. */
export const ROLES_DATA_WARGA: readonly UserRole[] = ["ketua_rt", "ketua_rw", "sekretaris", "admin"];
/** Mengesahkan surat pengantar (TTD + QR resmi). */
export const ROLES_PENGESAH_SURAT: readonly UserRole[] = ["ketua_rt", "ketua_rw", "admin"];
/** Mencatat kas dan menagih iuran. */
export const ROLES_KAS: readonly UserRole[] = ["bendahara", "ketua_rt", "ketua_rw", "admin"];
/** Menerbitkan pengumuman. */
export const ROLES_PENGUMUMAN: readonly UserRole[] = ["ketua_rt", "ketua_rw", "sekretaris", "admin"];

const has = (list: readonly UserRole[], role: Role) => !!role && (list as readonly string[]).includes(role);

export const canSeeDataWarga = (role: Role) => has(ROLES_DATA_WARGA, role);
export const canApproveSurat = (role: Role) => has(ROLES_PENGESAH_SURAT, role);
export const canManageKas = (role: Role) => has(ROLES_KAS, role);
export const canPublishPengumuman = (role: Role) => has(ROLES_PENGUMUMAN, role);

/** Halaman pengurus yang hanya untuk peran data warga (Bendahara tidak termasuk). */
export function isDataWargaPath(pathname: string): boolean {
  return (
    pathname.startsWith("/hak-akses") ||
    (pathname.startsWith("/warga") && !pathname.startsWith("/beranda-warga")) ||
    (pathname.startsWith("/surat") && !pathname.includes("/cetak"))
  );
}
