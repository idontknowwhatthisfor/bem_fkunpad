import { describe, expect, it } from "vitest";
import { MAX_BYTES, checkUpload, contentDisposition, dokumenKey, dokumenPrefix, isSha256, isTahap, isUuid, pemilikSegmen } from "@/lib/files";
import { safeNext } from "@/lib/safe-next";

const PDF = "application/pdf";
const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

describe("checkUpload", () => {
  it("accepts the four allowed types", () => {
    expect(checkUpload("TOR.pdf", PDF, 1)).toMatchObject({ ok: true, ext: "pdf" });
    expect(checkUpload("Surat.DOCX", DOCX, 1)).toMatchObject({ ok: true, ext: "docx" });
    expect(checkUpload("a.jpeg", "image/jpeg", 1)).toMatchObject({ ok: true });
    expect(checkUpload("a.png", "image/png", 1)).toMatchObject({ ok: true });
  });

  it("rejects other extensions, mismatched types and bad sizes", () => {
    expect(checkUpload("a.exe", "application/octet-stream", 1).ok).toBe(false);
    expect(checkUpload("a.pdf", DOCX, 1).ok).toBe(false);
    expect(checkUpload("a.pdf", PDF, 0).ok).toBe(false);
    expect(checkUpload("a.pdf", PDF, 1.5).ok).toBe(false);
    expect(checkUpload("a.pdf", PDF, MAX_BYTES).ok).toBe(true);
    expect(checkUpload("a.pdf", PDF, MAX_BYTES + 1).ok).toBe(false);
    expect(checkUpload("", PDF, 1).ok).toBe(false);
  });
});

describe("keys and names", () => {
  const ids = { periodeId: "p", pemilik: "o", dokumenId: "d" };
  it("builds keys under the document prefix", () => {
    const key = dokumenKey({ ...ids, tahap: "draf", ext: "pdf", random: "r" });
    expect(key).toBe("dok/p/o/d/r-draf.pdf");
    expect(key.startsWith(dokumenPrefix(ids))).toBe(true);
  });

  it("files group and individual letters under their creator", () => {
    expect(pemilikSegmen({ organisasi_id: "o", dibuat_oleh: "u" })).toBe("o");
    expect(pemilikSegmen({ organisasi_id: null, dibuat_oleh: "u" })).toBe("u-u");
  });

  it("accepts only lowercase hex SHA-256", () => {
    expect(isSha256("a".repeat(64))).toBe(true);
    expect(isSha256("A".repeat(64))).toBe(false);
    expect(isSha256("a".repeat(63))).toBe(false);
    expect(isSha256(undefined)).toBe(false);
  });

  it("encodes non-ASCII file names safely", () => {
    expect(contentDisposition('[CIMSA] TOR_Bakti "Sosial".pdf', true)).toBe(
      `inline; filename="[CIMSA] TOR_Bakti _Sosial_.pdf"; filename*=UTF-8''%5BCIMSA%5D%20TOR_Bakti%20%22Sosial%22.pdf`,
    );
    expect(contentDisposition("Surat é.pdf", false)).toMatch(/^attachment; filename="Surat _.pdf"/);
  });

  it("validates ids and stages", () => {
    expect(isUuid("00000000-0000-0000-0000-0000000000a1")).toBe(true);
    expect(isUuid("../../etc")).toBe(false);
    expect(isTahap("ttd_pembina")).toBe(true);
    expect(isTahap("selesai")).toBe(false);
  });
});

describe("safeNext", () => {
  it("only allows same-site paths", () => {
    expect(safeNext("/persuratan/123")).toBe("/persuratan/123");
    expect(safeNext("//evil.example")).toBe("/persuratan");
    expect(safeNext("https://evil.example")).toBe("/persuratan");
    expect(safeNext("/\\evil.example")).toBe("/persuratan");
    expect(safeNext(null)).toBe("/persuratan");
  });
});
