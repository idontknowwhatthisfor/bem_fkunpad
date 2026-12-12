// Display labels and formatting shared by server and client components.

export type StatusDokumen =
  | "draf" | "diajukan" | "dikembalikan" | "dinomori" | "proses_ttd" | "langkah_eksternal" | "selesai" | "ditolak" | "dibatalkan";

export const STATUS_LABEL: Record<StatusDokumen, string> = {
  draf: "Draf",
  diajukan: "Diajukan",
  dikembalikan: "Dikembalikan",
  dinomori: "Dinomori",
  proses_ttd: "Proses TTD",
  langkah_eksternal: "Langkah eksternal",
  selesai: "Selesai",
  ditolak: "Ditolak",
  dibatalkan: "Dibatalkan",
};

export const STATUS_TONE: Record<StatusDokumen, "mint" | "green" | "red" | "grey" | "gold"> = {
  draf: "grey",
  diajukan: "mint",
  dikembalikan: "red",
  dinomori: "mint",
  proses_ttd: "mint",
  langkah_eksternal: "gold",
  selesai: "green",
  ditolak: "red",
  dibatalkan: "grey",
};

export const TAHAP_LABEL: Record<string, string> = {
  draf: "Draf pengaju",
  dinomori: "Dinomori SAK",
  ttd_bem: "TTD Ketua BEM",
  ttd_pembina: "TTD Pembina",
  final: "Final",
  lampiran: "Lampiran",
  bukti_eksternal: "Bukti penyerahan",
};

export const PERAN_LABEL: Record<string, string> = {
  pengaju: "Pengaju",
  mahasiswa: "Mahasiswa",
  penerima: "Departemen tujuan",
  sak: "SAK",
  sekjen: "Sekjen BEM",
  ketua_bem: "Ketua BEM",
  pembina: "Pembina",
  sbk: "SBK",
  sbrt: "SBRT",
  admin: "Admin",
  editor: "Editor",
  advokasi: "Advokasi",
};

export const AKSI_LABEL: Record<string, string> = {
  buat: "Draf dibuat",
  ubah: "Draf diubah",
  unggah_file: "File diunggah",
  hapus_file: "File dihapus",
  ajukan: "Diajukan",
  isi_nomor: "Nomor diberikan",
  setujui: "Langkah disetujui",
  kembalikan: "Dikembalikan untuk revisi",
  tolak: "Ditolak",
  batalkan: "Dibatalkan",
  koreksi: "Jenis atau tujuan dikoreksi SAK",
};

export const PENGAJU_LABEL: Record<string, string> = {
  organisasi: "Organisasi",
  kelompok: "Kelompok tutor / Academic Club",
  perorangan: "Perorangan",
};

export const TUJUAN_LABEL: Record<string, string> = {
  internal_bem: "Internal BEM",
  fakultas: "Fakultas",
  eksternal: "Eksternal",
};

const tz = "Asia/Jakarta";
export const tanggal = (v: string | null | undefined) =>
  v ? new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: tz }).format(new Date(v)) : "–";
export const waktu = (v: string | null | undefined) =>
  v
    ? new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: tz }).format(new Date(v)) + " WIB"
    : "–";

/** "Unggah {UNGGAH_LABEL}" — what a signer uploads at each stage. */
export const UNGGAH_LABEL: Record<string, string> = {
  draf: "file dokumen",
  dinomori: "file yang sudah dinomori",
  ttd_bem: "file bertanda tangan Ketua BEM",
  ttd_pembina: "file bertanda tangan Pembina",
  final: "file final",
  lampiran: "lampiran",
  bukti_eksternal: "bukti penyerahan",
};
