import { describe, expect, it } from "vitest";
import { alamatEditor, bisaDibuka, calonTahap, pilihTahap } from "@/lib/editor";

describe("bisaDibuka", () => {
  it("opens PDF and Word files only", () => {
    expect(bisaDibuka("Surat.PDF")).toBe(true);
    expect(bisaDibuka("tor.docx")).toBe(true);
    expect(bisaDibuka("lama.doc")).toBe(false);
    expect(bisaDibuka("foto.jpg")).toBe(false);
  });
});

describe("calonTahap", () => {
  it("puts the active step's stage first, then a new draft", () => {
    expect(calonTahap("ttd_bem")).toEqual(["ttd_bem", "draf"]);
    expect(calonTahap("draf")).toEqual(["draf"]);
    expect(calonTahap(null)).toEqual(["draf"]);
  });
  it("never saves an edit as an attachment or proof, or under an unknown stage", () => {
    expect(calonTahap("lampiran")).toEqual(["draf"]);
    expect(calonTahap("bukti_eksternal")).toEqual(["draf"]);
    expect(calonTahap("apa")).toEqual(["draf"]);
  });
});

describe("pilihTahap", () => {
  it("returns the first stage the upload rules allow", async () => {
    expect(await pilihTahap(["ttd_bem", "draf"], async (t) => t === "draf")).toBe("draf");
    expect(await pilihTahap(["ttd_bem", "draf"], async () => true)).toBe("ttd_bem");
  });
  it("returns null when none is allowed (view only)", async () => {
    expect(await pilihTahap(["ttd_bem", "draf"], async () => false)).toBeNull();
  });
});

describe("alamatEditor", () => {
  it("points the editor at the file route and marks view-only", () => {
    const id = "00000000-0000-0000-0000-000000000001";
    const edit = new URL(alamatEditor({ src: `/api/files/${id}`, nama: "Surat & TOR.docx", bolehEdit: true }), "http://x");
    expect(edit.pathname).toBe("/office/index.html");
    expect(edit.searchParams.get("src")).toBe(`/api/files/${id}`);
    expect(edit.searchParams.get("name")).toBe("Surat & TOR.docx");
    expect(edit.searchParams.has("readonly")).toBe(false);
    const view = new URL(alamatEditor({ src: `/api/templates/${id}`, nama: "a.pdf", bolehEdit: false }), "http://x");
    expect(view.searchParams.get("src")).toBe(`/api/templates/${id}`);
    expect(view.searchParams.has("readonly")).toBe(true);
    expect(view.searchParams.has("author")).toBe(false);
  });
  it("passes the user's name as the author of new comments", () => {
    const u = new URL(alamatEditor({ src: "/api/files/x", nama: "a.docx", bolehEdit: true, penulis: "Siti Aminah" }), "http://x");
    expect(u.searchParams.get("author")).toBe("Siti Aminah");
  });
});
