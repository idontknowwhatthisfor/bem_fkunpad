// Pure upload rules shared by the API routes (mirrored in daftarkan_file in SQL).

export const MAX_BYTES = 25 * 1024 * 1024;

export const MIME_BY_EXT = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
} as const;

export type Ext = keyof typeof MIME_BY_EXT;

export const TAHAP = ["draf", "dinomori", "ttd_bem", "ttd_pembina", "final", "lampiran", "bukti_eksternal"] as const;
export type Tahap = (typeof TAHAP)[number];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);
export const isTahap = (v: unknown): v is Tahap => typeof v === "string" && (TAHAP as readonly string[]).includes(v);

export type UploadCheck =
  | { ok: true; ext: Ext; mime: string }
  | { ok: false; error: string };

export function checkUpload(nama: unknown, mime: unknown, ukuran: unknown): UploadCheck {
  if (typeof nama !== "string" || nama.trim() === "" || nama.length > 255) return { ok: false, error: "Nama file tidak valid." };
  const ext = nama.toLowerCase().split(".").pop() as string;
  if (!(ext in MIME_BY_EXT)) return { ok: false, error: "Hanya .docx, .pdf, .png, .jpg yang diterima." };
  const expected = MIME_BY_EXT[ext as Ext];
  if (mime !== expected) return { ok: false, error: "Jenis file tidak sesuai ekstensinya." };
  if (typeof ukuran !== "number" || !Number.isInteger(ukuran) || ukuran <= 0) return { ok: false, error: "Ukuran file tidak valid." };
  if (ukuran > MAX_BYTES) return { ok: false, error: "File maksimal 25 MB." };
  return { ok: true, ext: ext as Ext, mime: expected };
}

/** Owner folder of a document: its organisation, or `u-<creator>` for group and individual letters (mirrors _prefix_dokumen in SQL). */
export const pemilikSegmen = (d: { organisasi_id: string | null; dibuat_oleh: string | null }) =>
  d.organisasi_id ?? `u-${d.dibuat_oleh}`;

/** dok/{periode}/{pemilik}/{dokumen}/{random}-{tahap}.{ext} — prefix is re-checked in SQL. */
export function dokumenKey(p: { periodeId: string; pemilik: string; dokumenId: string; tahap: Tahap; ext: Ext; random: string }): string {
  return `${dokumenPrefix(p)}${p.random}-${p.tahap}.${p.ext}`;
}

export function dokumenPrefix(p: { periodeId: string; pemilik: string; dokumenId: string }): string {
  return `dok/${p.periodeId}/${p.pemilik}/${p.dokumenId}/`;
}

/** Lowercase hex SHA-256, as sent by the browser for duplicate checks. */
export const isSha256 = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{64}$/.test(v);

/** RFC 6266 Content-Disposition with an ASCII fallback. */
export function contentDisposition(nama: string, inline: boolean): string {
  const ascii = nama.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  return `${inline ? "inline" : "attachment"}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(nama)}`;
}

export const viewInline = (mime: string) => mime === "application/pdf" || mime.startsWith("image/");

/** tpl/{random}.{ext} — template files are not tied to a document. */
export const templateKey = (random: string, ext: Ext) => `tpl/${random}.${ext}`;
