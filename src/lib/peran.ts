// Role helpers shared by the admin screens (pure: unit-tested).

export const PERAN = ["pengaju", "mahasiswa", "sak", "sekjen", "ketua_bem", "pembina", "sbk", "sbrt", "admin", "editor", "advokasi"] as const;
export type Peran = (typeof PERAN)[number];

export const PERAN_INFO: Record<Peran, string> = {
  pengaju: "Akun organisasi: mengajukan dokumen",
  mahasiswa: "Mahasiswa: mengajukan surat perorangan atau kelompok tutor (otomatis untuk email kampus)",
  sak: "Memeriksa dan menomori dokumen",
  sekjen: "Memproses TTD Ketua BEM",
  ketua_bem: "Ketua BEM",
  pembina: "Menandatangani dokumen organisasi binaan",
  sbk: "Staf SBK fakultas",
  sbrt: "Staf sarana dan prasarana",
  admin: "Mengelola pengguna, peran dan organisasi",
  editor: "Mengelola isi situs publik",
  advokasi: "Menangani aspirasi",
};

export const JENIS_ORG = { kema: "Kema", ukmf: "UKMF", bem_hima: "BEM-HIMA", seksi: "Seksi / divisi" } as const;

/** WIB calendar date, YYYY-MM-DD. */
export const hariIniWib = (now = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(now);

export function kemarin(tgl: string) {
  const d = new Date(`${tgl}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

export const aktifPada = (r: { aktif_dari: string; aktif_sampai: string | null }, tgl: string) =>
  r.aktif_dari <= tgl && (!r.aktif_sampai || r.aktif_sampai >= tgl);

/**
 * A role counts as active through its aktif_sampai date, so ending it "now" means setting
 * aktif_sampai to yesterday. A role that only starts today (or later) has no history worth
 * keeping and can't end before it starts, so it is deleted instead.
 */
export function caraMengakhiri(r: { aktif_dari: string }, hariIni: string): { hapus: true } | { hapus: false; aktif_sampai: string } {
  return r.aktif_dari >= hariIni ? { hapus: true } : { hapus: false, aktif_sampai: kemarin(hariIni) };
}

/** Recipients of internal letters: the organisation marked as BEM and the 'seksi' under it. Mirrors _cek_tujuan_org. */
export function departemenBem<T extends { id: string; jenis: string; induk_id: string | null; adalah_bem: boolean }>(orgs: T[]): T[] {
  const bem = new Set(orgs.filter((o) => o.adalah_bem).map((o) => o.id));
  return orgs.filter((o) => o.adalah_bem || (o.jenis === "seksi" && !!o.induk_id && bem.has(o.induk_id)));
}

export const emailValid = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
