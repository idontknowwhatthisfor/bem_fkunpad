// The in-browser viewer/editor for PDF and Word files (public/office, built from office_editor/web).
// Pure rules, shared by the viewer page and its tests.

import { isTahap, type Tahap } from "@/lib/files";

/** Files the editor can open. Old .doc files and images are only downloaded. */
export const bisaDibuka = (nama: string) => /\.(pdf|docx)$/i.test(nama);

/** Attachments and proof of delivery are separate files, not versions of the letter itself. */
const BUKAN_UTAMA = new Set<string>(["lampiran", "bukti_eksternal"]);

/** Whether an edit made in the browser can be saved under this stage (a version of the letter). */
export const tahapUtama = (tahap: string) => !BUKAN_UTAMA.has(tahap);

/**
 * The stages an edited file could be saved under, best first: the stage the active step is
 * waiting for (a signer saving the signed letter), then a new draft (the submitter revising).
 * Which of them the user may actually use is decided by the upload rules (boleh_unggah).
 */
export function calonTahap(tahapAktif: string | null): Tahap[] {
  const calon: Tahap[] = [];
  if (tahapAktif && isTahap(tahapAktif) && !BUKAN_UTAMA.has(tahapAktif)) calon.push(tahapAktif);
  if (!calon.includes("draf")) calon.push("draf");
  return calon;
}

/** The first candidate the upload rules allow, or null: the user may only view. */
export async function pilihTahap(calon: Tahap[], boleh: (tahap: Tahap) => Promise<boolean>): Promise<Tahap | null> {
  for (const tahap of calon) if (await boleh(tahap)) return tahap;
  return null;
}

/**
 * The iframe address for public/office/index.html (see office_editor/web/src/web-host.ts).
 * `src`: a same-site route that returns the file (or redirects to it), e.g. /api/files/<versi>.
 */
export function alamatEditor(p: { src: string; nama: string; bolehEdit: boolean; penulis?: string }): string {
  const q = new URLSearchParams({ src: p.src, name: p.nama, lang: "id" });
  if (p.penulis) q.set("author", p.penulis); // author of comments added in the editor
  if (!p.bolehEdit) q.set("readonly", "");
  return `/office/index.html?${q}`;
}
