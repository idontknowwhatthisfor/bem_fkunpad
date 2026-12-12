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

  // Read the file up front: a file changed, moved or still syncing (e.g. iCloud) after it was
  // picked can't be read, and the browser would otherwise report that as a failed request.
  const data = await opts.file.arrayBuffer().catch(() => null);
  if (!data) return { ok: false, error: "File tidak bisa dibaca. Mungkin file berubah atau dipindah setelah dipilih; tutup file itu, lalu pilih ulang." };
  if (data.byteLength !== opts.file.size) return { ok: false, error: "File berubah setelah dipilih. Pilih ulang file tersebut." };

  const put = await fetch(preBody.url, { method: "PUT", headers: preBody.headers, body: data }).catch((e: unknown) => {
    console.error("R2 PUT gagal", e);
    return null;
  });
  if (!put) return { ok: false, error: "Unggahan ke penyimpanan gagal. Periksa koneksi lalu coba lagi." };
  if (!put.ok) {
    console.error("R2 PUT ditolak", put.status, await put.text().catch(() => ""));
    return { ok: false, error: `Penyimpanan menolak unggahan (kode ${put.status}). Coba lagi; jika berulang, hubungi admin.` };
  }

  const reg = await opts.register(preBody.key);
  if (!reg.ok) return { ok: false, error: (await reg.json().catch(() => ({}))).error ?? "Gagal mencatat file." };
  return { ok: true };
}

const post = (url: string, body: unknown) =>
  fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

export async function unggahDokumen(dokumenId: string, tahap: string, file: File, lampiranJenis?: string, catatan?: string) {
  // The hash lets SAK see when the same file was already submitted with another document.
  const sha256 = await sha256Hex(file).catch(() => undefined);
  return unggahFile({
    file,
    presign: (mime) => post("/api/files/upload-url", { dokumenId, tahap, nama: file.name, mime, ukuran: file.size }),
    register: (key) => post("/api/files/register", { dokumenId, tahap, key, nama: file.name, lampiranJenis, catatan, sha256 }),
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

/** Hex SHA-256 of a file: skips unchanged templates on re-import and flags duplicate document files. */
export async function sha256Hex(file: Blob): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
