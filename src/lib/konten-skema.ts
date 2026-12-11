// Field schema for the content editor. Shared by the client form and the server action,
// which only ever writes the fields listed here.

export type Field = {
  name: string;
  label: string;
  type: "text" | "textarea" | "datetime" | "number" | "checkbox" | "image" | "lines";
  required?: boolean;
  hint?: string;
  rows?: number;
};
export type Skema = { judul: string; tunggal?: boolean; perKabinet?: boolean; urut: { kolom: string; naik: boolean }; fields: Field[] };

export const SKEMA = {
  berita: {
    judul: "Berita",
    urut: { kolom: "created_at", naik: false },
    fields: [
      { name: "judul", label: "Judul", type: "text", required: true },
      { name: "slug", label: "Alamat (slug)", type: "text", hint: "Kosongkan untuk dibuat dari judul. Huruf kecil, angka dan tanda hubung." },
      { name: "kategori", label: "Kategori", type: "text", hint: "Misalnya Kegiatan, Advokasi, Pengumuman." },
      { name: "ringkasan", label: "Ringkasan", type: "textarea", rows: 2 },
      { name: "isi", label: "Isi berita", type: "textarea", rows: 12, hint: "Pisahkan paragraf dengan baris kosong." },
      { name: "cover_key", label: "Gambar sampul", type: "image" },
      { name: "terbit", label: "Terbitkan sekarang", type: "checkbox", hint: "Tidak dicentang = tersimpan sebagai draf." },
    ],
  },
  agenda: {
    judul: "Agenda",
    urut: { kolom: "mulai", naik: false },
    fields: [
      { name: "judul", label: "Nama kegiatan", type: "text", required: true },
      { name: "mulai", label: "Waktu (WIB)", type: "datetime", required: true },
      { name: "tempat", label: "Tempat", type: "text" },
      { name: "deskripsi", label: "Keterangan", type: "textarea", rows: 3 },
      { name: "terbit", label: "Tampilkan di situs", type: "checkbox" },
    ],
  },
  program: {
    judul: "Program unggulan",
    perKabinet: true,
    urut: { kolom: "urutan", naik: true },
    fields: [
      { name: "judul", label: "Nama program", type: "text", required: true },
      { name: "departemen", label: "Departemen", type: "text" },
      { name: "deskripsi", label: "Deskripsi", type: "textarea", rows: 3 },
      { name: "unggulan", label: "Tampilkan di Beranda", type: "checkbox" },
      { name: "urutan", label: "Urutan", type: "number" },
    ],
  },
  pengurus: {
    judul: "Pengurus inti",
    perKabinet: true,
    urut: { kolom: "urutan", naik: true },
    fields: [
      { name: "jabatan", label: "Jabatan", type: "text", required: true },
      { name: "nama", label: "Nama lengkap", type: "text", required: true },
      { name: "angkatan", label: "Angkatan", type: "text" },
      { name: "foto_key", label: "Foto", type: "image" },
      { name: "urutan", label: "Urutan", type: "number" },
    ],
  },
  departemen: {
    judul: "Departemen & biro",
    perKabinet: true,
    urut: { kolom: "urutan", naik: true },
    fields: [
      { name: "nama", label: "Nama departemen", type: "text", required: true },
      { name: "deskripsi", label: "Ruang lingkup", type: "textarea", rows: 2 },
      { name: "kepala", label: "Kepala departemen", type: "text" },
      { name: "urutan", label: "Urutan", type: "number" },
    ],
  },
  kabinet: {
    judul: "Profil kabinet",
    tunggal: true,
    urut: { kolom: "created_at", naik: false },
    fields: [
      { name: "nama", label: "Nama kabinet", type: "text", required: true, hint: "Misalnya Kabinet Harmoni." },
      { name: "periode_nama", label: "Periode", type: "text", hint: "Misalnya 2027/2028." },
      { name: "deskripsi", label: "Deskripsi singkat", type: "textarea", rows: 3 },
      { name: "visi", label: "Visi", type: "textarea", rows: 2 },
      { name: "misi", label: "Misi", type: "lines", rows: 5, hint: "Satu misi per baris." },
      { name: "foto_key", label: "Foto pengurus", type: "image" },
    ],
  },
} satisfies Record<string, Skema>;

export type Tabel = keyof typeof SKEMA;
export const isTabel = (v: string): v is Tabel => v in SKEMA;
