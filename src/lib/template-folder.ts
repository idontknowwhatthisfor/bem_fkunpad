// Templates are shown the way they sit in the Sekretariat's Drive ("Format Surat / Kegiatan Akademik").
// Pure helpers for the folder view, search and the folder import; no React, no I/O.

/** `ext`: the file type ("docx", "pdf"…), from its storage key; decides whether it opens in the viewer. */
export type TemplateRow = { id: string; nama: string; versi: number; folder: string | null; created_at: string; sha256?: string | null; ext?: string };

export const SEP = " / ";

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Every word of the query must appear in the folder path or the name (case and accents ignored). */
export function cocok(t: Pick<TemplateRow, "nama" | "folder">, query: string): boolean {
  const words = norm(query).split(/\s+/).filter(Boolean);
  const hay = norm(`${t.folder ?? ""} ${t.nama}`);
  return words.every((w) => hay.includes(w));
}

export type Folder = { nama: string; path: string; folders: Folder[]; files: TemplateRow[]; jumlah: number };

const byName = (a: { nama: string }, b: { nama: string }) => a.nama.localeCompare(b.nama, "id", { sensitivity: "base", numeric: true });

/** Drive-like tree: folders first, then files, both A–Z; jumlah counts files in all subfolders. */
export function pohon(rows: TemplateRow[]): Folder {
  const root: Folder = { nama: "", path: "", folders: [], files: [], jumlah: 0 };
  for (const r of rows) {
    let node = root;
    node.jumlah++;
    for (const seg of r.folder ? r.folder.split(SEP) : []) {
      let next = node.folders.find((f) => f.nama === seg);
      if (!next) {
        next = { nama: seg, path: node.path ? node.path + SEP + seg : seg, folders: [], files: [], jumlah: 0 };
        node.folders.push(next);
      }
      next.jumlah++;
      node = next;
    }
    node.files.push(r);
  }
  const sort = (f: Folder) => {
    f.folders.sort(byName);
    f.files.sort(byName);
    f.folders.forEach(sort);
  };
  sort(root);
  return root;
}

/** All folder paths in use, parents included, A–Z. */
export function daftarFolder(rows: Pick<TemplateRow, "folder">[]): string[] {
  const set = new Set<string>();
  for (const r of rows) {
    const segs = r.folder ? r.folder.split(SEP) : [];
    segs.forEach((_, i) => set.add(segs.slice(0, i + 1).join(SEP)));
  }
  return [...set].sort((a, b) => a.localeCompare(b, "id", { sensitivity: "base" }));
}

// ---------------------------------------------------------------------------
// Folder import (SAK picks the unzipped Drive download)
// ---------------------------------------------------------------------------

export type StatusImpor = "baru" | "versi_baru" | "sama" | "lewati";
export type BarisImpor = {
  path: string;           // as picked, for the preview
  nama: string;
  folder: string | null;
  jenisKode: string | null;
  status: StatusImpor;
  alasan?: string;
  index: number;          // position in the picked file list
};

const JENIS_BY_FOLDER: Record<string, string> = { "format tor": "TOR", "format lpj": "LPJ" };
const IGNORE = /^(\.|__MACOSX$|desktop\.ini$|thumbs\.db$)/i;

/**
 * Plans an import from relative paths ("<picked folder>/Format Surat/x.docx"). The picked folder itself
 * is dropped, so the Drive layout starts below it. Existing active templates decide new vs. new version vs. unchanged.
 */
export function rencanaImpor(
  files: { path: string; sha256: string }[],
  existing: Pick<TemplateRow, "nama" | "folder" | "sha256">[],
): BarisImpor[] {
  const byNama = new Map(existing.map((t) => [t.nama, t]));
  const taken = new Map<string, string | null>(); // nama -> folder, within this import
  const out: BarisImpor[] = [];

  // Shallower files first, so the copy higher in the tree keeps the plain name on a clash.
  const depth = (p: string) => p.split("/").length;
  const order = files.map((f, index) => ({ f, index })).sort((a, b) => depth(a.f.path) - depth(b.f.path) || a.f.path.localeCompare(b.f.path));

  order.forEach(({ f, index }) => {
    const segs = f.path.split("/").filter(Boolean).slice(1);
    if (segs.length === 0 || segs.some((s) => IGNORE.test(s))) return;
    const file = segs.pop()!;
    const folder = segs.length ? segs.map((s) => s.trim()).join(SEP) : null;
    const dot = file.lastIndexOf(".");
    const ext = dot > 0 ? file.slice(dot + 1).toLowerCase() : "";
    let nama = (dot > 0 ? file.slice(0, dot) : file).trim();
    const base = { path: f.path, folder, jenisKode: segs[0] ? JENIS_BY_FOLDER[segs[0].trim().toLowerCase()] ?? null : null, index };

    if (segs.some((s) => /^sop\b/i.test(s.trim()))) {
      out.push({ ...base, nama, status: "lewati", alasan: "Folder SOP: panduan, bukan template" });
      return;
    }
    if (ext === "doc") {
      out.push({ ...base, nama, status: "lewati", alasan: "Format .doc lama: buka di Word, simpan sebagai .docx, lalu impor lagi" });
      return;
    }
    if (ext !== "docx" && ext !== "pdf") {
      out.push({ ...base, nama, status: "lewati", alasan: "Bukan .docx atau .pdf" });
      return;
    }

    // One name = one template. A clash with another folder gets the folder's last part appended.
    const clash = (n: string) => (taken.has(n) && taken.get(n) !== folder) || (byNama.has(n) && byNama.get(n)!.folder !== folder);
    if (clash(nama) && folder) nama = `${nama} (${segs[segs.length - 1].trim()})`;
    if (taken.has(nama)) {
      out.push({ ...base, nama, status: "lewati", alasan: "Nama sama dengan file lain di impor ini" });
      return;
    }
    taken.set(nama, folder);

    const ada = byNama.get(nama);
    const status: StatusImpor = !ada ? "baru" : ada.sha256 && ada.sha256 === f.sha256 ? "sama" : "versi_baru";
    out.push({ ...base, nama, status, ...(status === "sama" ? { alasan: "Isi sama dengan versi aktif" } : {}) });
  });

  const urut: Record<StatusImpor, number> = { baru: 0, versi_baru: 0, sama: 1, lewati: 2 };
  return out.sort((a, b) => urut[a.status] - urut[b.status] || (a.folder ?? "").localeCompare(b.folder ?? "") || a.nama.localeCompare(b.nama));
}
