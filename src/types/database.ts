export type UserRole = "ketua_rt" | "ketua_rw" | "sekretaris" | "bendahara" | "warga" | "admin";

export type StatusVerifikasi = "menunggu_verifikasi" | "terverifikasi" | "ditolak";

export type StatusSurat = "menunggu_rt" | "disetujui_rt" | "ditolak_rt" | "selesai";

export type TipeKas = "masuk" | "keluar";

export type StatusIuran =
  | "lunas"
  | "belum_lunas"
  | "menunggak"
  | "menunggu_verifikasi"
  | "ditolak"
  | "Lunas"
  | "Belum Lunas"
  | "Menunggak"
  | "Menunggu Verifikasi"
  | "Ditolak"
  | string;

export type StatusAduan = "baru" | "diproses" | "selesai" | "ditolak";

export type PrioritasPengumuman = "rendah" | "sedang" | "tinggi";

export interface Profile {
  id: string;
  nik?: string | null;
  nomor_kk?: string | null;
  nama_lengkap: string;
  role: UserRole;
  rt: string;
  rw: string;
  alamat_blok?: string | null;
  no_wa?: string | null;
  status_verifikasi: StatusVerifikasi;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface KartuKeluarga {
  nomor_kk: string;
  kepala_keluarga: string;
  alamat: string;
  rt: string;
  rw: string;
  kode_pos?: string | null;
  status_hunian: string; // 'Tetap', 'Kontrak', 'Kos'
  status_keaktifan?: "aktif" | "pindah" | "nonaktif" | string;
  scan_kk_url?: string | null;
  created_at: string;
  updated_at: string;
  jumlah_anggota?: number;
  anggota?: Warga[];
}

export interface Warga {
  id: string;
  nomor_kk: string;
  nik: string;
  nama_lengkap: string;
  hubungan_keluarga: "Kepala Keluarga" | "Istri" | "Anak" | "Orang Tua" | "Famili Lain" | string;
  tempat_lahir?: string | null;
  tanggal_lahir?: string | null;
  jenis_kelamin: "Laki-laki" | "Perempuan" | string;
  agama?: string | null;
  pekerjaan?: string | null;
  status_kawin?: "Belum Kawin" | "Kawin" | "Cerai Hidup" | "Cerai Mati" | string | null;
  no_telepon?: string | null;
  foto_ktp_url?: string | null;
  created_at: string;
  updated_at: string;
  kartu_keluarga?: KartuKeluarga;
}

export interface SuratPengantar {
  id: string;
  nomor_surat?: string | null;
  user_id: string;
  warga_id?: string | null;
  nama_pemohon: string;
  nik_pemohon: string;
  nomor_kk: string;
  alamat_pemohon?: string | null;
  rt: string;
  rw: string;
  jenis_surat: string;
  keperluan: string;
  status: StatusSurat;
  dokumen_syarat_url?: string | null;
  qr_code_token?: string | null;
  kode_verifikasi?: string | null;
  catatan_penolakan?: string | null;
  approved_by?: string | null;
  approved_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface KasLingkungan {
  id: string;
  tanggal: string;
  kategori: string;
  tipe: TipeKas;
  nominal: number;
  keterangan: string;
  bukti_url?: string | null;
  created_by?: string | null;
  rt: string;
  rw: string;
  created_at: string;
}

export interface IuranWarga {
  id: string;
  nomor_kk: string;
  nama_kepala_keluarga: string;
  kepala_keluarga?: string | null;
  blok_rumah: string;
  periode: string;
  periode_bulan?: string | null;
  jenis_iuran?: string;
  nominal_pokok?: number;
  denda?: number;
  nominal: number;
  kode_unik?: number | null;
  total_transfer?: number | null;
  total_bayar?: number | null;
  nama_pengirim?: string | null;
  status: StatusIuran;
  tanggal_bayar?: string | null;
  metode_bayar?: string | null;
  bukti_bayar_url?: string | null;
  bukti_transfer_url?: string | null;
  catatan_penolakan?: string | null;
  petugas_id?: string | null;
  verified_by?: string | null;
  verified_at?: string | null;
  kode_verifikasi?: string | null;
  created_at: string;
  updated_at: string;
}

export interface AduanWarga {
  id: string;
  user_id?: string | null;
  nama_pelapor: string;
  blok_pelapor?: string | null;
  kategori: string;
  judul: string;
  lokasi: string;
  deskripsi: string;
  foto_url?: string | null;
  status: StatusAduan;
  tanggapan_pengurus?: string | null;
  ditanggapi_oleh?: string | null;
  created_at: string;
  updated_at: string;
}

export interface Pengumuman {
  id: string;
  judul: string;
  isi: string;
  kategori: string;
  prioritas: PrioritasPengumuman;
  tanggal_kegiatan?: string | null;
  lokasi_kegiatan?: string | null;
  penulis_id?: string | null;
  penulis_nama: string;
  banner_url?: string | null;
  rt: string;
  rw: string;
  is_published: boolean;
  created_at: string;
  updated_at: string;
}

export interface AuditLog {
  id: number;
  user_id?: string | null;
  role?: string | null;
  action: string;
  target_table: string;
  target_id?: string | null;
  details?: Record<string, unknown> | null;
  ip_address?: string | null;
  created_at: string;
}

export interface PengaturanLingkungan {
  id: string;
  nama_lingkungan: string;
  rt: string;
  rw: string;
  desa: string;
  kecamatan: string;
  iuran_pokok_nominal: number;
  denda_keterlambatan_nominal: number;
  tanggal_jatuh_tempo: number;
  nama_bank: string;
  nomor_rekening: string;
  nama_pemilik_rekening: string;
  nama_bank_sekunder: string;
  nomor_rekening_sekunder: string;
  nama_pemilik_rekening_sekunder: string;
  no_wa_bendahara: string;
  no_wa_ketua_rt: string;
  updated_at: string;
  updated_by?: string | null;
}

// Database schema definition for Supabase client typing
export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: Profile;
        Insert: Partial<Profile> & { id: string; nama_lengkap: string };
        Update: Partial<Profile>;
        Relationships: [];
      };
      kartu_keluarga: {
        Row: KartuKeluarga;
        Insert: Partial<KartuKeluarga> & { nomor_kk: string; kepala_keluarga: string; alamat: string };
        Update: Partial<KartuKeluarga>;
        Relationships: [];
      };
      warga: {
        Row: Warga;
        Insert: Partial<Warga> & { nomor_kk: string; nik: string; nama_lengkap: string; hubungan_keluarga: string; jenis_kelamin: string };
        Update: Partial<Warga>;
        Relationships: [];
      };
      surat_pengantar: {
        Row: SuratPengantar;
        Insert: Partial<SuratPengantar> & { user_id: string; nama_pemohon: string; nik_pemohon: string; nomor_kk: string; jenis_surat: string; keperluan: string };
        Update: Partial<SuratPengantar>;
        Relationships: [];
      };
      kas_lingkungan: {
        Row: KasLingkungan;
        Insert: Partial<KasLingkungan> & { tanggal: string; kategori: string; tipe: TipeKas; nominal: number; keterangan: string };
        Update: Partial<KasLingkungan>;
        Relationships: [];
      };
      iuran_warga: {
        Row: IuranWarga;
        Insert: Partial<IuranWarga> & { nomor_kk: string; nama_kepala_keluarga: string; blok_rumah: string; periode: string };
        Update: Partial<IuranWarga>;
        Relationships: [];
      };
      aduan_warga: {
        Row: AduanWarga;
        Insert: Partial<AduanWarga> & { nama_pelapor: string; kategori: string; judul: string; lokasi: string; deskripsi: string };
        Update: Partial<AduanWarga>;
        Relationships: [];
      };
      pengumuman: {
        Row: Pengumuman;
        Insert: Partial<Pengumuman> & { judul: string; isi: string; kategori: string };
        Update: Partial<Pengumuman>;
        Relationships: [];
      };
      audit_logs: {
        Row: AuditLog;
        Insert: Partial<AuditLog> & { action: string; target_table: string };
        Update: Partial<AuditLog>;
        Relationships: [];
      };
      login_lockouts: {
        Row: {
          identifier: string;
          user_id: string | null;
          failed_attempts: number;
          locked_until: string | null;
          last_attempt_at: string;
        };
        Insert: {
          identifier: string;
          user_id?: string | null;
          failed_attempts?: number;
          locked_until?: string | null;
          last_attempt_at?: string;
        };
        Update: {
          identifier?: string;
          user_id?: string | null;
          failed_attempts?: number;
          locked_until?: string | null;
          last_attempt_at?: string;
        };
        Relationships: [];
      };
      pengaturan_lingkungan: {
        Row: PengaturanLingkungan;
        Insert: Partial<PengaturanLingkungan> & { id: string };
        Update: Partial<PengaturanLingkungan>;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      verify_document_by_code: {
        Args: { p_kode: string };
        Returns: Record<string, unknown>;
      };
      get_auth_role: {
        Args: Record<string, never>;
        Returns: UserRole;
      };
      is_pengurus: {
        Args: Record<string, never>;
        Returns: boolean;
      };
      check_login_lockout: {
        Args: { p_identifier: string };
        Returns: {
          is_locked: boolean;
          locked_until: string | null;
          failed_attempts: number;
          attempts_remaining: number;
        }[];
      };
      record_failed_login: {
        Args: { p_identifier: string };
        Returns: {
          just_locked: boolean;
          attempts_remaining: number;
          locked_until: string | null;
          user_email?: string | null;
          user_name?: string | null;
        }[];
      };
      reset_login_lockout: {
        Args: { p_identifier: string };
        Returns: void;
      };
      admin_unlock_resident_account: {
        Args: { p_identifier: string };
        Returns: boolean;
      };
    };
    Enums: {
      user_role: UserRole;
      status_surat: StatusSurat;
      tipe_kas: TipeKas;
      status_iuran: StatusIuran;
      status_aduan: StatusAduan;
      prioritas_pengumuman: PrioritasPengumuman;
    };
  };
}
