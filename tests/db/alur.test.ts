import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { act, freshDb, one } from "./harness";

type Dok = { id: string; status: string; nomor: string | null; nama_file: string; putaran: number; terlambat: boolean; gedung: string | null };
type Langkah = { id: string; urutan: number; peran: string; label: string; status: string; butuh_nomor: boolean; putaran: number };

const U = {
  pengaju: "10000000-0000-0000-0000-000000000001",
  pengajuB: "10000000-0000-0000-0000-000000000002",
  sak: "10000000-0000-0000-0000-000000000003",
  sekjen: "10000000-0000-0000-0000-000000000004",
  pembina: "10000000-0000-0000-0000-000000000005",
  sbk: "10000000-0000-0000-0000-000000000006",
  sbrt: "10000000-0000-0000-0000-000000000007",
};

let db: PGlite;
let orgA: string;
let orgB: string;
let kegiatan: string;
let kegiatanB: string;

/** YYYY-MM-DD n days from today (UTC; tests keep a margin of several days). */
function hari(n: number, dow?: number) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + n);
  while (dow !== undefined && d.getUTCDay() !== dow) d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

const pid = async (k: keyof typeof U) => (await one<{ id: string }>(db, `select id from pengguna where auth_id = $1`, [U[k]]))!.id;
const simpan = (who: string, data: object, id: string | null = null) =>
  act<Dok>(db, who, `select * from simpan_dokumen($1, $2::jsonb)`, [id, JSON.stringify(data)]);
const ajukan = async (who: string, id: string) =>
  (await act<{ r: { status: string; terlambat: boolean; peringatan: string[]; putaran: number } }>(db, who, `select ajukan_dokumen($1) as r`, [id])).r;
const unggah = (who: string, id: string, tahap: string, lampiran: string | null = null) =>
  act(db, who,
    `select * from daftarkan_file($1, $2::tahap_file,
       (select 'dok/' || periode_id || '/' || organisasi_id || '/' || id || '/' || gen_random_uuid() || '.pdf' from dokumen where id = $1),
       'f.pdf', 'application/pdf', 100, $3)`,
    [id, tahap, lampiran]);
const aktif = (id: string) => one<Langkah>(db, `select * from langkah_persetujuan where dokumen_id = $1 and status = 'aktif'`, [id]);
const aksi = (who: string, langkah: string, a: string, catatan: string | null = null, nomor: string | null = null) =>
  act<Dok>(db, who, `select * from aksi_langkah($1, $2, $3, $4)`, [langkah, a, catatan, nomor]);
const dok = (id: string) => one<Dok>(db, `select * from dokumen where id = $1`, [id]);
const langkah = async (id: string, putaran?: number) =>
  (await db.query<Langkah>(`select * from langkah_persetujuan where dokumen_id = $1 and ($2::int is null or putaran = $2) order by putaran, urutan`, [id, putaran ?? null])).rows;
const notif = async (who: keyof typeof U, id: string) =>
  (await db.query<{ jenis: string }>(`select jenis from notifikasi where pengguna_id = $1 and dokumen_id = $2 order by dibuat_at`, [await pid(who), id])).rows.map((r) => r.jenis);

beforeAll(async () => {
  db = await freshDb();
  for (const [k, email] of Object.entries({
    pengaju: "a@example.org", pengajuB: "b@example.org", sak: "sak@example.org", sekjen: "sekjen@example.org",
    pembina: "pembina@example.org", sbk: "sbk@example.org", sbrt: "sbrt@example.org",
  })) {
    await db.query(`insert into pengguna (email, nama) values ($1, $2)`, [email, k]);
    await db.query(`insert into auth.users (id, email) values ($1, $2)`, [U[k as keyof typeof U], email]);
  }
  orgA = (await one<{ id: string }>(db, `insert into organisasi (nama, singkatan, jenis, pembina_id) values ('Organisasi A', 'ORGA', 'ukmf', $1) returning id`, [await pid("pembina")]))!.id;
  orgB = (await one<{ id: string }>(db, `insert into organisasi (nama, singkatan, jenis) values ('Organisasi B', 'ORGB', 'ukmf') returning id`))!.id;
  for (const [k, peran, org] of [
    ["pengaju", "pengaju", orgA], ["pengajuB", "pengaju", orgB], ["sak", "sak", null], ["sekjen", "sekjen", null],
    ["pembina", "pembina", null], ["sbk", "sbk", null], ["sbrt", "sbrt", null],
  ] as const) {
    await db.query(`insert into pengguna_peran (pengguna_id, peran, organisasi_id, aktif_dari) values ($1, $2, $3, '2020-01-01')`, [await pid(k), peran, org]);
  }
  // Submitters create their own activities through RLS.
  kegiatan = (await act<{ id: string }>(db, U.pengaju,
    `insert into kegiatan (organisasi_id, nama, mulai, selesai, didanai_siat) values ($1, 'Bakti Sosial', $2, $2, true) returning id`, [orgA, hari(40)]))!.id;
  kegiatanB = (await act<{ id: string }>(db, U.pengajuB,
    `insert into kegiatan (organisasi_id, nama, mulai, selesai) values ($1, 'Kegiatan B', $2, $2) returning id`, [orgB, hari(40)]))!.id;
});

describe("surat peminjaman sarpras: alur lengkap", () => {
  let id: string;

  it("saves a draft with a generated file name", async () => {
    const d = await simpan(U.pengaju, {
      jenis_kode: "SURAT-NONSBK", jenis_surat_kode: "SARPRAS", kegiatan_id: kegiatan,
      judul: "Peminjaman aula", tujuan: "Kepala SBRT", tujuan_jenis: "fakultas", tanggal_pakai: hari(10, 6), gedung: " c6 ",
    });
    id = d!.id;
    expect(d).toMatchObject({ status: "draf", nama_file: "[ORGA] Surat_Bakti Sosial", gedung: "C6", putaran: 0 });
  });

  it("refuses to submit without a file", async () => {
    await expect(ajukan(U.pengaju, id)).rejects.toThrow(/Unggah file dokumen/);
  });

  it("submits, warns about weekend and C6, and builds the sarpras chain", async () => {
    await unggah(U.pengaju, id, "draf");
    const r = await ajukan(U.pengaju, id);
    expect(r.status).toBe("diajukan");
    expect(r.peringatan.join(" ")).toMatch(/akhir pekan/);
    expect(r.peringatan.join(" ")).toMatch(/Gedung C6/);
    expect((await langkah(id)).map((l) => `${l.peran}:${l.status}`)).toEqual([
      "sak:aktif", "sekjen:menunggu", "pembina:menunggu", "pengaju:menunggu", "sbrt:menunggu",
    ]);
    expect(await notif("sak", id)).toEqual(["antrean"]);
  });

  it("SAK must upload the numbered file and type a number", async () => {
    const l = (await aktif(id))!;
    await expect(aksi(U.sak, l.id, "setujui", null, "001/SRT/2027")).rejects.toThrow(/Unggah file tahap dinomori/);
    await unggah(U.sak, id, "dinomori");
    await expect(aksi(U.sak, l.id, "setujui")).rejects.toThrow(/Isi nomor/);
    const d = await aksi(U.sak, l.id, "setujui", null, "001/SRT/2027");
    expect(d).toMatchObject({ status: "dinomori", nomor: "001/SRT/2027" });
    expect(await notif("pengaju", id)).toEqual(["dinomori"]);
    expect(await notif("sekjen", id)).toEqual(["antrean"]);
  });

  it("only the active step's role can act", async () => {
    const l = (await aktif(id))!;
    await expect(aksi(U.pembina, l.id, "setujui")).rejects.toThrow(/bukan penanggung jawab/);
    await expect(aksi(U.pengaju, l.id, "setujui")).rejects.toThrow(/bukan penanggung jawab/);
  });

  it("goes through Ketua BEM and Pembina signatures", async () => {
    await unggah(U.sekjen, id, "ttd_bem");
    expect((await aksi(U.sekjen, (await aktif(id))!.id, "setujui"))!.status).toBe("proses_ttd");
    await unggah(U.pembina, id, "ttd_pembina");
    expect((await aksi(U.pembina, (await aktif(id))!.id, "setujui"))!.status).toBe("langkah_eksternal");
    // The last two are written in one transaction, so their order is not defined.
    expect((await notif("pengaju", id)).sort()).toEqual(["antrean", "dinomori", "ditandatangani", "ditandatangani"]);
  });

  it("the submitter marks the hand-over to SBRT; SBRT confirms and it is done", async () => {
    const l = (await aktif(id))!;
    await expect(aksi(U.pengaju, l.id, "setujui")).rejects.toThrow(/tandai_eksternal/);
    await expect(act(db, U.pengajuB, `select tandai_eksternal($1)`, [l.id])).rejects.toThrow(/bukan penanggung jawab/);
    await act(db, U.pengaju, `select tandai_eksternal($1, 'Diserahkan ke Pak Wandi')`, [l.id]);
    const d = await aksi(U.sbrt, (await aktif(id))!.id, "setujui");
    expect(d!.status).toBe("selesai");
    expect((await notif("pengaju", id)).at(-1)).toBe("selesai");
    expect((await langkah(id)).every((x) => x.status === "disetujui")).toBe(true);
  });
});

describe("tenggat dan rantai bersyarat", () => {
  it("rejects a sarpras letter later than H-7 and leaves the draft untouched", async () => {
    const d = (await simpan(U.pengaju, { jenis_kode: "SURAT-NONSBK", tujuan: "Kepala SBRT", tujuan_jenis: "fakultas", jenis_surat_kode: "SARPRAS", kegiatan_id: kegiatan, judul: "Mendadak", tanggal_pakai: hari(3) }))!;
    await unggah(U.pengaju, d.id, "draf");
    await expect(ajukan(U.pengaju, d.id)).rejects.toThrow(/Paling lambat H-7/);
    expect((await dok(d.id))!.status).toBe("draf");
    expect(await langkah(d.id)).toHaveLength(0);
  });

  it("a non-sarpras letter skips the SBRT steps", async () => {
    const d = (await simpan(U.pengaju, { jenis_kode: "SURAT-NONSBK", tujuan: "Kepala SBRT", tujuan_jenis: "fakultas", jenis_surat_kode: "UNDANGAN", judul: "Undangan" }))!;
    await unggah(U.pengaju, d.id, "draf");
    await ajukan(U.pengaju, d.id);
    expect((await langkah(d.id)).map((l) => l.peran)).toEqual(["sak", "sekjen", "pembina"]);
  });

  it("a letter needs a letter type that matches its group", async () => {
    await expect(simpan(U.pengaju, { jenis_kode: "SURAT-SBK", jenis_surat_kode: "UNDANGAN", judul: "x" })).rejects.toThrow(/tidak sesuai/);
  });

  it("a late TOR is accepted but flagged; required attachments are enforced; SIAT step follows funding", async () => {
    const k = (await act<{ id: string }>(db, U.pengaju,
      `insert into kegiatan (organisasi_id, nama, mulai, selesai, didanai_siat) values ($1, 'Seminar', $2, $2, true) returning id`, [orgA, hari(10)]))!.id;
    const d = (await simpan(U.pengaju, { jenis_kode: "TOR", kegiatan_id: k, judul: "TOR Seminar" }))!;
    await unggah(U.pengaju, d.id, "draf");
    await expect(ajukan(U.pengaju, d.id)).rejects.toThrow(/Lampiran wajib belum diunggah: Formulir Kesediaan Membuat LPJ/);
    await unggah(U.pengaju, d.id, "lampiran", "Formulir Kesediaan Membuat LPJ");
    await unggah(U.pengaju, d.id, "lampiran", "Formulir Tanda Terima TOR");
    const r = await ajukan(U.pengaju, d.id);
    expect(r.terlambat).toBe(true);
    expect(r.peringatan[0]).toMatch(/H-30/);
    expect((await langkah(d.id)).map((l) => l.label)).toEqual([
      "Pemeriksaan dan penomoran SAK", "TTD Ketua BEM", "TTD Pembina", "Input SIAT Kemahasiswaan", "Penyerahan ke SBK (e-office)",
    ]);
  });

  it("an activity from another organisation cannot be attached", async () => {
    await expect(simpan(U.pengaju, { jenis_kode: "SERT", kegiatan_id: kegiatanB, judul: "x" })).rejects.toThrow(/bukan milik/);
  });

  it("a held organisation cannot submit", async () => {
    const d = (await simpan(U.pengaju, { jenis_kode: "SERT", kegiatan_id: kegiatan, judul: "Sertifikat", jumlah: 5 }))!;
    await db.query(`update organisasi set ditahan = true, ditahan_alasan = 'LPJ Bakti Sosial terlambat' where id = $1`, [orgA]);
    await expect(ajukan(U.pengaju, d.id)).rejects.toThrow(/ditahan: LPJ Bakti Sosial terlambat/);
    await db.query(`update organisasi set ditahan = false, ditahan_alasan = null where id = $1`, [orgA]);
  });
});

describe("dikembalikan, ditolak, dibatalkan", () => {
  it("a returned document comes back as a new round, keeps its number and restarts the chain", async () => {
    const d = (await simpan(U.pengaju, { jenis_kode: "SURAT-NONSBK", tujuan: "Kepala SBRT", tujuan_jenis: "fakultas", jenis_surat_kode: "PERMOHONAN", judul: "Permohonan dana" }))!;
    await unggah(U.pengaju, d.id, "draf");
    await ajukan(U.pengaju, d.id);
    await unggah(U.sak, d.id, "dinomori");
    await aksi(U.sak, (await aktif(d.id))!.id, "setujui", null, "010/SRT/2027");

    const l = (await aktif(d.id))!;
    await expect(aksi(U.sekjen, l.id, "kembalikan", " ")).rejects.toThrow(/catatan/);
    expect((await aksi(U.sekjen, l.id, "kembalikan", "Perbaiki tanggal"))!.status).toBe("dikembalikan");
    expect((await notif("pengaju", d.id)).at(-1)).toBe("kembalikan");
    expect((await langkah(d.id, 1)).map((x) => x.status)).toEqual(["disetujui", "dikembalikan", "dilewati"]);

    await expect(ajukan(U.pengaju, d.id)).rejects.toThrow(/Unggah file revisi/);
    await unggah(U.pengaju, d.id, "draf");
    const r = await ajukan(U.pengaju, d.id);
    expect(r.putaran).toBe(2);
    const round2 = await langkah(d.id, 2);
    expect(round2.map((x) => `${x.peran}:${x.status}`)).toEqual(["sak:aktif", "sekjen:menunggu", "pembina:menunggu"]);
    expect(round2[0].butuh_nomor).toBe(false);

    await unggah(U.sak, d.id, "dinomori");
    const after = await aksi(U.sak, round2[0].id, "setujui");
    expect(after).toMatchObject({ nomor: "010/SRT/2027", status: "proses_ttd" });
  });

  it("a rejected document is final", async () => {
    const d = (await simpan(U.pengaju, { jenis_kode: "SURAT-NONSBK", tujuan: "Kepala SBRT", tujuan_jenis: "fakultas", jenis_surat_kode: "UNDANGAN", judul: "Ditolak" }))!;
    await unggah(U.pengaju, d.id, "draf");
    await ajukan(U.pengaju, d.id);
    expect((await aksi(U.sak, (await aktif(d.id))!.id, "tolak", "Bukan kewenangan BEM"))!.status).toBe("ditolak");
    await expect(act(db, U.pengaju, `select batalkan_dokumen($1, 'x')`, [d.id])).rejects.toThrow(/tidak bisa dibatalkan/);
    await expect(simpan(U.pengaju, { judul: "ubah" }, d.id)).rejects.toThrow(/tidak bisa diubah/);
  });

  it("a cancelled document keeps its number, which cannot be reused", async () => {
    const d = (await simpan(U.pengaju, { jenis_kode: "SERT", kegiatan_id: kegiatan, judul: "Sertifikat A", jumlah: 20 }))!;
    await unggah(U.pengaju, d.id, "draf");
    await ajukan(U.pengaju, d.id);
    await aksi(U.sak, (await aktif(d.id))!.id, "setujui", null, "SERT/001");
    // Certificates stop at the number.
    expect((await dok(d.id))!.status).toBe("selesai");

    const e = (await simpan(U.pengaju, { jenis_kode: "SERT", kegiatan_id: kegiatan, judul: "Sertifikat B", jumlah: 3 }))!;
    await unggah(U.pengaju, e.id, "draf");
    await ajukan(U.pengaju, e.id);
    await expect(act(db, U.pengaju, `select batalkan_dokumen($1, ' ')`, [e.id])).rejects.toThrow(/alasan/);
    await act(db, U.pengaju, `select batalkan_dokumen($1, 'Kegiatan diundur')`, [e.id]);
    expect((await dok(e.id))!.status).toBe("dibatalkan");
    expect((await langkah(e.id)).map((x) => x.status)).toEqual(["dilewati"]);

    const f = (await simpan(U.pengaju, { jenis_kode: "SERT", kegiatan_id: kegiatan, judul: "Sertifikat C", jumlah: 3 }))!;
    await unggah(U.pengaju, f.id, "draf");
    await ajukan(U.pengaju, f.id);
    await expect(aksi(U.sak, (await aktif(f.id))!.id, "setujui", null, "sert/001")).rejects.toThrow(/sudah dipakai/);
  });

  it("a certificate needs an activity and a count", async () => {
    const d = (await simpan(U.pengaju, { jenis_kode: "SERT", judul: "Tanpa kegiatan" }))!;
    await expect(ajukan(U.pengaju, d.id)).rejects.toThrow(/jumlah sertifikat/);
  });

  it("a certificate number needs the certificate file", async () => {
    const d = (await simpan(U.pengaju, { jenis_kode: "SERT", kegiatan_id: kegiatan, judul: "Tanpa file", jumlah: 2 }))!;
    await expect(ajukan(U.pengaju, d.id)).rejects.toThrow(/Unggah file dokumen/);
    await unggah(U.pengaju, d.id, "draf");
    expect((await ajukan(U.pengaju, d.id)).status).toBe("diajukan");
  });

  it("another organisation cannot edit or submit someone else's draft", async () => {
    const d = (await simpan(U.pengaju, { jenis_kode: "SERT", judul: "Milik A" }))!;
    await expect(simpan(U.pengajuB, { judul: "diubah B" }, d.id)).rejects.toThrow(/tidak ditemukan/);
    await expect(ajukan(U.pengajuB, d.id)).rejects.toThrow(/tidak ditemukan/);
  });
});

describe("hak akses fungsi dan outbox", () => {
  it("internal helpers and the outbox are not callable by users", async () => {
    const d = (await simpan(U.pengaju, { jenis_kode: "SERT", judul: "x" }))!;
    await expect(act(db, U.sak, `select _set_nomor($1, 'X')`, [d.id])).rejects.toThrow(/permission denied/);
    await expect(act(db, U.sak, `select _lanjutkan($1, null)`, [d.id])).rejects.toThrow(/permission denied/);
    await expect(act(db, U.sak, `select * from ambil_outbox(10)`)).rejects.toThrow(/permission denied/);
  });

  it("an admin can still edit master data (audit trigger fires under revoked EXECUTE)", async () => {
    await db.query(`insert into pengguna_peran (pengguna_id, peran, aktif_dari) values ($1, 'admin', '2020-01-01')`, [await pid("sbk")]);
    const p = await act<{ id: string }>(db, U.sbk, `insert into pengguna (email, nama) values ('baru@example.org', 'Baru') returning id`);
    const log = await one<{ n: number }>(db, `select count(*)::int as n from log_aktivitas where objek = 'pengguna' and objek_id = $1`, [p!.id]);
    expect(log!.n).toBe(1);
    await expect(act(db, U.pengaju, `insert into pengguna (email, nama) values ('x@example.org', 'X')`)).rejects.toThrow(/row-level security/);
  });

  it("the service role claims pending mail once and marks it sent", async () => {
    const claimed = await db.transaction(async (tx) => {
      await tx.exec(`set local role service_role`);
      const rows = (await tx.query<{ id: string; email: string; tautan: string }>(`select * from ambil_outbox(500)`)).rows;
      await tx.query(`select tandai_terkirim($1)`, [rows.map((r) => r.id)]);
      return rows;
    });
    expect(claimed.length).toBeGreaterThan(5);
    expect(claimed[0].email).toMatch(/@example.org$/);
    expect(claimed[0].tautan).toMatch(/^\/persuratan\/dokumen\//);
    const pending = await one<{ n: number }>(db, `select count(*)::int as n from notifikasi where terkirim_at is null`);
    expect(pending!.n).toBe(0);
  });
});

describe("template", () => {
  it("a new version deactivates the old one but keeps it", async () => {
    const v1 = await act<{ versi: number }>(db, U.sak, `select * from tambah_template('Format Surat', 'tpl/a.docx')`);
    const v2 = await act<{ versi: number }>(db, U.sak, `select * from tambah_template('Format Surat', 'tpl/b.docx')`);
    expect([v1!.versi, v2!.versi]).toEqual([1, 2]);
    const seen = await act<{ v: number[] }>(db, U.pengaju, `select array_agg(versi order by versi) as v from template where nama = 'Format Surat'`);
    expect(seen!.v).toEqual([2]);
    const all = await act<{ v: number[] }>(db, U.sak, `select array_agg(versi order by versi) as v from template where nama = 'Format Surat'`);
    expect(all!.v).toEqual([1, 2]);
  });

  it("keeps the folder and hash; a new version without a folder inherits it", async () => {
    const h = "a".repeat(64);
    const v1 = await act<{ folder: string; sha256: string }>(db, U.sak,
      `select * from tambah_template('Surat Undangan Internal', 'tpl/d.docx', null, null, ' Format Surat/Kegiatan Akademik ', $1)`, [h]);
    expect(v1).toMatchObject({ folder: "Format Surat / Kegiatan Akademik", sha256: h });
    const v2 = await act<{ folder: string; versi: number }>(db, U.sak, `select * from tambah_template('Surat Undangan Internal', 'tpl/e.docx')`);
    expect(v2).toMatchObject({ folder: "Format Surat / Kegiatan Akademik", versi: 2 });
    await expect(act(db, U.sak, `select * from tambah_template('X', 'tpl/f.docx', null, null, null, 'nothex')`)).rejects.toThrow(/sha256/);
  });

  it("only SAK uploads templates", async () => {
    await expect(act(db, U.pengaju, `select * from tambah_template('Format TOR', 'tpl/c.docx')`)).rejects.toThrow(/Hanya SAK/);
  });
});

describe("antrean dan riwayat", () => {
  it("each signer sees only steps waiting on them; history follows visibility", async () => {
    const d = (await simpan(U.pengaju, { jenis_kode: "SURAT-NONSBK", tujuan: "Kepala SBRT", tujuan_jenis: "fakultas", jenis_surat_kode: "UNDANGAN", judul: "Antrean" }))!;
    await unggah(U.pengaju, d.id, "draf");
    await ajukan(U.pengaju, d.id);
    const ids = async (who: string) =>
      (await db.transaction(async (tx) => {
        await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [who]);
        await tx.exec(`set local role authenticated`);
        return (await tx.query<{ dokumen_id: string }>(`select dokumen_id from antrean_saya()`)).rows.map((r) => r.dokumen_id);
      }));
    expect(await ids(U.sak)).toContain(d.id);
    expect(await ids(U.sekjen)).not.toContain(d.id);
    expect(await ids(U.pengaju)).toEqual([]);

    const r1 = await act<{ n: number }>(db, U.pengaju, `select count(*)::int as n from riwayat_dokumen($1)`, [d.id]);
    expect(r1!.n).toBeGreaterThanOrEqual(3); // buat, unggah_file, ajukan
    const r2 = await act<{ n: number }>(db, U.pengajuB, `select count(*)::int as n from riwayat_dokumen($1)`, [d.id]);
    expect(r2!.n).toBe(0);
  });

  it("records when a document finished", async () => {
    const d = (await simpan(U.pengaju, { jenis_kode: "SERT", kegiatan_id: kegiatan, judul: "Selesai kapan", jumlah: 1 }))!;
    await unggah(U.pengaju, d.id, "draf");
    await ajukan(U.pengaju, d.id);
    await aksi(U.sak, (await aktif(d.id))!.id, "setujui", null, "SERT/099");
    const r = await one<{ selesai_at: string | null }>(db, `select selesai_at from dokumen where id = $1`, [d.id]);
    expect(r!.selesai_at).not.toBeNull();
  });
});

describe("hapus file", () => {
  type F = { id: string; versi: number };
  const up = async (who: string, id: string, tahap: string, lampiran: string | null = null) => (await unggah(who, id, tahap, lampiran)) as F;
  const hapus = (who: string, versi: string) => act<F>(db, who, `select * from hapus_file($1)`, [versi]);
  const ada = async (versi: string) => (await db.query(`select 1 from versi_file where id = $1`, [versi])).rows.length > 0;

  it("the submitter deletes draft files and attachments only before review", async () => {
    const d = (await simpan(U.pengaju, { jenis_kode: "SURAT-NONSBK", tujuan: "Kepala SBRT", tujuan_jenis: "fakultas", jenis_surat_kode: "PERMOHONAN", judul: "Hapus draf" }))!;
    const salah = await up(U.pengaju, d.id, "draf");
    const lamp = await up(U.pengaju, d.id, "lampiran", "RAB");
    await expect(hapus(U.pengajuB, salah.id)).rejects.toThrow(/tidak ditemukan/);
    await hapus(U.pengaju, salah.id);
    await hapus(U.pengaju, lamp.id);
    expect(await ada(salah.id)).toBe(false);
    expect(await ada(lamp.id)).toBe(false);
    const log = await db.query<{ detail: { nama: string } }>(`select detail from log_aktivitas where objek_id = $1 and aksi = 'hapus_file'`, [d.id]);
    expect(log.rows).toHaveLength(2);

    const benar = await up(U.pengaju, d.id, "draf");
    await ajukan(U.pengaju, d.id);
    await expect(hapus(U.pengaju, benar.id)).rejects.toThrow(/tidak bisa dihapus/); // under review

    await up(U.sak, d.id, "dinomori");
    await aksi(U.sak, (await aktif(d.id))!.id, "setujui", null, "020/SRT/2027");
    await aksi(U.sekjen, (await aktif(d.id))!.id, "kembalikan", "Perbaiki");
    await expect(hapus(U.pengaju, benar.id)).rejects.toThrow(/sudah diperiksa/); // what the reviewer saw stays
    const revisi = await up(U.pengaju, d.id, "draf");
    await hapus(U.pengaju, revisi.id);
    expect(await ada(revisi.id)).toBe(false);
    expect(await ada(benar.id)).toBe(true);
  });

  it("a signer deletes their own upload only while their step is active", async () => {
    const d = (await simpan(U.pengaju, { jenis_kode: "SURAT-NONSBK", tujuan: "Kepala SBRT", tujuan_jenis: "fakultas", jenis_surat_kode: "UNDANGAN", judul: "Hapus ttd" }))!;
    await up(U.pengaju, d.id, "draf");
    await ajukan(U.pengaju, d.id);
    const salah = await up(U.sak, d.id, "dinomori");
    await expect(hapus(U.sekjen, salah.id)).rejects.toThrow(/Hanya pengunggah/);
    await hapus(U.sak, salah.id);
    const l = (await aktif(d.id))!;
    await expect(aksi(U.sak, l.id, "setujui", null, "021/SRT/2027")).rejects.toThrow(/Unggah file tahap dinomori/);

    const benar = await up(U.sak, d.id, "dinomori");
    await aksi(U.sak, l.id, "setujui", null, "021/SRT/2027");
    await expect(hapus(U.sak, benar.id)).rejects.toThrow(/tidak bisa dihapus/); // step closed
    expect(await ada(benar.id)).toBe(true);
  });
});

describe("hapus bukti langkah eksternal", () => {
  it("the submitter deletes proof on their active external step, not after marking it done", async () => {
    const d = (await simpan(U.pengaju, { jenis_kode: "SURAT-NONSBK", tujuan: "Kepala SBRT", tujuan_jenis: "fakultas", jenis_surat_kode: "SARPRAS", kegiatan_id: kegiatan, judul: "Bukti", tanggal_pakai: hari(20, 3), gedung: "A" }))!;
    await unggah(U.pengaju, d.id, "draf");
    await ajukan(U.pengaju, d.id);
    await unggah(U.sak, d.id, "dinomori");
    await aksi(U.sak, (await aktif(d.id))!.id, "setujui", null, "030/SRT/2027");
    await unggah(U.sekjen, d.id, "ttd_bem");
    await aksi(U.sekjen, (await aktif(d.id))!.id, "setujui");
    await unggah(U.pembina, d.id, "ttd_pembina");
    await aksi(U.pembina, (await aktif(d.id))!.id, "setujui");
    const l = (await aktif(d.id))!;
    expect(l.peran).toBe("pengaju");

    const salah = (await unggah(U.pengaju, d.id, "bukti_eksternal")) as { id: string };
    await act(db, U.pengaju, `select * from hapus_file($1)`, [salah.id]);
    const benar = (await unggah(U.pengaju, d.id, "bukti_eksternal")) as { id: string };
    await act(db, U.pengaju, `select tandai_eksternal($1)`, [l.id]);
    await expect(act(db, U.pengaju, `select * from hapus_file($1)`, [benar.id])).rejects.toThrow(/tidak bisa dihapus/);
  });
});
