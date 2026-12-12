import { describe, expect, it } from "vitest";
import { aktifPada, caraMengakhiri, departemenBem, emailValid, hariIniWib, kemarin } from "@/lib/peran";

describe("peran", () => {
  it("ends an older role yesterday, deletes one that starts today or later", () => {
    expect(caraMengakhiri({ aktif_dari: "2026-01-01" }, "2026-12-11")).toEqual({ hapus: false, aktif_sampai: "2026-12-10" });
    expect(caraMengakhiri({ aktif_dari: "2026-12-11" }, "2026-12-11")).toEqual({ hapus: true });
    expect(caraMengakhiri({ aktif_dari: "2027-01-01" }, "2026-12-11")).toEqual({ hapus: true });
  });

  it("handles month and year edges", () => {
    expect(kemarin("2027-01-01")).toBe("2026-12-31");
    expect(kemarin("2028-03-01")).toBe("2028-02-29");
  });

  it("treats the end date as still active", () => {
    const r = { aktif_dari: "2026-01-01", aktif_sampai: "2026-12-10" };
    expect(aktifPada(r, "2026-12-10")).toBe(true);
    expect(aktifPada(r, "2026-12-11")).toBe(false);
    expect(aktifPada({ aktif_dari: "2027-01-01", aktif_sampai: null }, "2026-12-11")).toBe(false);
  });

  it("uses the WIB date", () => {
    expect(hariIniWib(new Date("2026-12-10T18:30:00Z"))).toBe("2026-12-11");
  });

  it("checks email shape", () => {
    expect(emailValid("a@mail.unpad.ac.id")).toBe(true);
    expect(emailValid("bukan email")).toBe(false);
  });
});

describe("departemenBem", () => {
  it("keeps the organisation marked as BEM and its seksi, nothing else", () => {
    const orgs = [
      { id: "bem", jenis: "kema", induk_id: null, adalah_bem: true },
      { id: "dpm", jenis: "kema", induk_id: null, adalah_bem: false },
      { id: "prestasi", jenis: "seksi", induk_id: "bem", adalah_bem: false },
      { id: "komisi", jenis: "seksi", induk_id: "dpm", adalah_bem: false },
      { id: "scorp", jenis: "seksi", induk_id: "cimsa", adalah_bem: false },
    ];
    expect(departemenBem(orgs).map((o) => o.id)).toEqual(["bem", "prestasi"]);
  });
});
