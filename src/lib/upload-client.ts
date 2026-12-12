import { MIME_BY_EXT, type Ext } from "@/lib/files";

/** Browser upload: ask for a presigned URL, PUT straight to R2, then register the file. */
export async function unggahFile(opts: {
  file: File;
  register: (key: string) => Promise<Response>;
  presign: (mime: string) => Promise<Response>;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const ext = opts.file.name.toLowerCase().split(".").pop() as Ext;
  const mime = opts.file.type || MIME_BY_EXT[ext] || "application/octet-stream";

  const pre = await opts.presign(mime);
  const preBody = await pre.json().catch(() => ({}));
  if (!pre.ok) return { ok: false, error: preBody.error ?? "Gagal menyiapkan unggahan." };

  const put = await fetch(preBody.url, { method: "PUT", headers: preBody.headers, body: opts.file }).catch(() => null);
  if (!put?.ok) return { ok: false, error: "Unggahan ke penyimpanan gagal. Periksa koneksi lalu coba lagi." };

  const reg = await opts.register(preBody.key);
  if (!reg.ok) return { ok: false, error: (await reg.json().catch(() => ({}))).error ?? "Gagal mencatat file." };
  return { ok: true };
}

const post = (url: string, body: unknown) =>
  fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

export function unggahDokumen(dokumenId: string, tahap: string, file: File, lampiranJenis?: string, catatan?: string) {
  return unggahFile({
    file,
    presign: (mime) => post("/api/files/upload-url", { dokumenId, tahap, nama: file.name, mime, ukuran: file.size }),
    register: (key) => post("/api/files/register", { dokumenId, tahap, key, nama: file.name, lampiranJenis, catatan }),
  });
}

/** Delete an uploaded document file (allowed only before anyone has acted on it). */
export async function hapusFile(versiId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const r = await fetch(`/api/files/${versiId}`, { method: "DELETE" }).catch(() => null);
  if (!r) return { ok: false, error: "Gagal menghapus file. Periksa koneksi lalu coba lagi." };
  if (!r.ok) return { ok: false, error: (await r.json().catch(() => ({}))).error ?? "Gagal menghapus file." };
  return { ok: true };
}

export function unggahTemplate(nama: string, file: File, opts: { jenisKode?: string | null; folder?: string | null; sha256?: string } = {}) {
  return unggahFile({
    file,
    presign: (mime) => post("/api/templates/upload-url", { nama: file.name, mime, ukuran: file.size }),
    register: (key) => post("/api/templates/register", { nama, key, namaFile: file.name, ...opts }),
  });
}

/** Hex SHA-256 of a file, used to skip unchanged templates on re-import. */
export async function sha256Hex(file: Blob): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
