import { describe, expect, it } from "vitest";
import { cocok, daftarFolder, pohon, rencanaImpor, type TemplateRow } from "@/lib/template-folder";

const row = (nama: string, folder: string | null, sha256: string | null = null): TemplateRow =>
  ({ id: nama, nama, versi: 1, folder, created_at: "2026-12-12", sha256 });

describe("cocok", () => {
  it("matches every word against folder and name, ignoring case and accents", () => {
    const t = row("Surat Permohonan Surat Tugas_Kegiatan tutor", "Format Surat / Kegiatan Akademik");
    expect(cocok(t, "kegiatan akademik")).toBe(true);
    expect(cocok(t, "TUGAS tutor")).toBe(true);
    expect(cocok(t, "tugas lpj")).toBe(false);
    expect(cocok(row("Résumé", null), "resume")).toBe(true);
    expect(cocok(t, "   ")).toBe(true);
  });
});

describe("pohon", () => {
  it("nests by folder path, sorts A–Z and counts files in subfolders", () => {
    const tree = pohon([
      row("Surat Undangan Internal", "Format Surat"),
      row("Format Notula Rapat", null),
      row("Surat Dispensasi Pribadi", "Format Surat"),
      row("Surat Permohonan Surat Tugas_Kegiatan tutor", "Format Surat / Kegiatan Akademik"),
      row("Format TOR Pembicara Kema FK Unpad", "Format TOR"),
    ]);
    expect(tree.jumlah).toBe(5);
    expect(tree.folders.map((f) => [f.nama, f.jumlah])).toEqual([["Format Surat", 3], ["Format TOR", 1]]);
    const surat = tree.folders[0];
    expect(surat.files.map((f) => f.nama)).toEqual(["Surat Dispensasi Pribadi", "Surat Undangan Internal"]);
    expect(surat.folders[0]).toMatchObject({ nama: "Kegiatan Akademik", path: "Format Surat / Kegiatan Akademik", jumlah: 1 });
    expect(tree.files.map((f) => f.nama)).toEqual(["Format Notula Rapat"]);
    expect(daftarFolder([row("a", "Format Surat / Kegiatan Akademik"), row("b", "Format TOR")]))
      .toEqual(["Format Surat", "Format Surat / Kegiatan Akademik", "Format TOR"]);
  });
});

describe("rencanaImpor", () => {
  const R = "drive-download-20261211T171335Z-1-001";
  const f = (p: string, sha = "1".repeat(64)) => ({ path: `${R}/${p}`, sha256: sha });

  it("maps the Drive download: folders, jenis, skips, duplicate names", () => {
    const plan = rencanaImpor([
      f("Format TOR/Form Tanda Terima TOR.docx"),
      f("Format LPJ/Format Laporan Pertanggungjawaban Kegiatan 2026.docx"),
      f("Format Notula Rapat.docx"),
      f("Format Surat/Kegiatan Akademik/Surat Permohonan Surat Pengantar Eksternal.docx"),
      f("Format Surat/Surat Permohonan Surat Pengantar Eksternal.docx"),
      f("Format Surat/Kegiatan Akademik/Form Pengajuan Izin Meninggalkan Kegiatan Akademik.doc"),
      f("SOP Alur Administrasi Kema FK Unpad/TOR (1).png"),
      f("SOP Alur Administrasi Kema FK Unpad/Tata Tertib Peminjaman C6.3 dan Bale Waringkas/Tata Tertib Penggunaan Bale Waringkas.pdf"),
      f(".DS_Store"),
      f("Format Surat/.DS_Store"),
    ], []);
    const by = (nama: string) => plan.find((p) => p.nama === nama);

    expect(by("Form Tanda Terima TOR")).toMatchObject({ folder: "Format TOR", jenisKode: "TOR", status: "baru" });
    expect(by("Format Laporan Pertanggungjawaban Kegiatan 2026")).toMatchObject({ folder: "Format LPJ", jenisKode: "LPJ" });
    expect(by("Format Notula Rapat")).toMatchObject({ folder: null, jenisKode: null, status: "baru" });
    expect(by("Surat Permohonan Surat Pengantar Eksternal")).toMatchObject({ folder: "Format Surat" });
    expect(by("Surat Permohonan Surat Pengantar Eksternal (Kegiatan Akademik)"))
      .toMatchObject({ folder: "Format Surat / Kegiatan Akademik", status: "baru" });
    expect(by("Form Pengajuan Izin Meninggalkan Kegiatan Akademik")).toMatchObject({ status: "lewati", alasan: expect.stringMatching(/\.doc/) });
    expect(plan.filter((p) => p.status === "lewati" && /SOP/.test(p.alasan ?? ""))).toHaveLength(2);
    expect(plan.some((p) => p.path.endsWith(".DS_Store"))).toBe(false);
    expect(plan.map((p) => p.status)).toEqual(["baru", "baru", "baru", "baru", "baru", "lewati", "lewati", "lewati"]);
  });

  it("compares with active templates by hash", () => {
    const plan = rencanaImpor(
      [f("Format TOR/A.docx", "a".repeat(64)), f("Format TOR/B.docx", "b".repeat(64)), f("Format TOR/C.docx")],
      [row("A", "Format TOR", "a".repeat(64)), row("B", "Format TOR", "0".repeat(64)), row("C", "Format TOR", null)],
    );
    expect(Object.fromEntries(plan.map((p) => [p.nama, p.status]))).toEqual({ A: "sama", B: "versi_baru", C: "versi_baru" });
  });

  it("does not turn a same-named file from another folder into a new version", () => {
    const plan = rencanaImpor([f("Format Surat/Kegiatan Akademik/X.docx")], [row("X", "Format Surat")]);
    expect(plan[0]).toMatchObject({ nama: "X (Kegiatan Akademik)", status: "baru" });
  });

  it("keeps the original index for each planned file", () => {
    const files = [f("Format TOR/B.docx"), f("Format TOR/A.docx")];
    const plan = rencanaImpor(files, []);
    for (const p of plan) expect(files[p.index].path).toBe(p.path);
  });
});
