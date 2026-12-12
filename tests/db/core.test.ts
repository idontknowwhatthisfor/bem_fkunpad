import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { as, freshDb, one } from "./harness";

// Fixed ids so tests read clearly.
const U = {
  pengajuA: "00000000-0000-0000-0000-0000000000a1",
  pengajuB: "00000000-0000-0000-0000-0000000000b1",
  sak: "00000000-0000-0000-0000-00000000005a",
  pembinaA: "00000000-0000-0000-0000-0000000000c1",
  sbk: "00000000-0000-0000-0000-00000000005b",
  mantan: "00000000-0000-0000-0000-0000000000d1",
  asing: "00000000-0000-0000-0000-0000000000e1",
};

let db: PGlite;
let periode: string;
let orgA: string;
let orgB: string;
let drafA: string;
let ajuA: string;
let ajuB: string;

async function addUser(authId: string, email: string) {
  await db.query(`insert into auth.users (id, email) values ($1, $2)`, [authId, email]);
  return (await one<{ id: string }>(db, `select id from pengguna where auth_id = $1`, [authId]))?.id;
}

beforeAll(async () => {
  db = await freshDb();
  periode = (await one<{ id: string }>(db, `select id from periode where aktif`))!.id;

  // Allowlist first, then sign-in (trigger links them).
  for (const [k, email, nama] of [
    ["pengajuA", "sekretaris.a@example.org", "Sekretaris A"],
    ["pengajuB", "sekretaris.b@example.org", "Sekretaris B"],
    ["sak", "sak@example.org", "SAK"],
    ["pembinaA", "pembina.a@example.org", "Pembina A"],
    ["sbk", "sbk@example.org", "SBK"],
    ["mantan", "mantan@example.org", "Mantan sekretaris"],
  ] as const) {
    await db.query(`insert into pengguna (email, nama) values ($1, $2)`, [email, nama]);
    await addUser(U[k], email);
  }
  const pid = async (k: keyof typeof U) => (await one<{ id: string }>(db, `select id from pengguna where auth_id = $1`, [U[k]]))!.id;

  orgA = (await one<{ id: string }>(db, `insert into organisasi (nama, singkatan, jenis, pembina_id) values ('Organisasi A', 'ORGA', 'ukmf', $1) returning id`, [await pid("pembinaA")]))!.id;
  orgB = (await one<{ id: string }>(db, `insert into organisasi (nama, singkatan, jenis) values ('Organisasi B', 'ORGB', 'ukmf') returning id`))!.id;

  await db.query(
    `insert into pengguna_peran (pengguna_id, peran, organisasi_id, aktif_dari, aktif_sampai) values
      ($1, 'pengaju', $5, '2020-01-01', null),
      ($2, 'pengaju', $6, '2020-01-01', null),
      ($3, 'sak', null, '2020-01-01', null),
      ($4, 'pembina', null, '2020-01-01', null),
      ($7, 'sbk', null, '2020-01-01', null),
      ($8, 'pengaju', $5, '2020-01-01', '2021-01-01')`,
    [await pid("pengajuA"), await pid("pengajuB"), await pid("sak"), await pid("pembinaA"), orgA, orgB, await pid("sbk"), await pid("mantan")],
  );

  const keg = (await one<{ id: string }>(db, `insert into kegiatan (organisasi_id, nama, mulai, selesai) values ($1, 'Kegiatan A', '2027-03-01', '2027-03-02') returning id`, [orgA]))!.id;
  const dok = async (org: string, status: string) =>
    (await one<{ id: string }>(db, `insert into dokumen (jenis_kode, kegiatan_id, organisasi_id, periode_id, judul, status) values ('TOR', $1, $2, $3, 'TOR uji', $4) returning id`, [org === orgA ? keg : null, org, periode, status]))!.id;
  drafA = await dok(orgA, "draf");
  ajuA = await dok(orgA, "diajukan");
  ajuB = await dok(orgB, "diajukan");

  await db.query(
    `insert into langkah_persetujuan (dokumen_id, urutan, peran, label, tahap_unggah, status) values
      ($1, 1, 'sak', 'Pemeriksaan SAK', 'dinomori', 'aktif'),
      ($1, 2, 'pembina', 'TTD Pembina', 'ttd_pembina', 'menunggu'),
      ($1, 3, 'sbk', 'Penyerahan ke SBK', 'bukti_eksternal', 'menunggu'),
      ($2, 1, 'sak', 'Pemeriksaan SAK', 'dinomori', 'aktif')`,
    [ajuA, ajuB],
  );
});

const visibleIds = (authId: string) =>
  as(db, authId, async (tx) => (await tx.query<{ id: string }>(`select id from dokumen`)).rows.map((r) => r.id).sort());

describe("akun dan allowlist", () => {
  it("links a Google sign-in to its pre-registered row", async () => {
    const r = await as(db, U.pengajuA, (tx) => one<{ email: string }>(tx, `select (tautkan_akun()).email`));
    expect(r!.email).toBe("sekretaris.a@example.org");
  });

  it("returns no pengguna for an email not on the allowlist", async () => {
    await db.query(`insert into auth.users (id, email) values ($1, 'orang.asing@example.org')`, [U.asing]);
    const r = await as(db, U.asing, (tx) => one<{ id: string | null }>(tx, `select (tautkan_akun()).id`));
    expect(r!.id).toBeNull();
    expect(await visibleIds(U.asing)).toEqual([]);
  });

  it("links an account added to the allowlist after its first sign-in", async () => {
    await db.query(`insert into pengguna (email, nama) values ('orang.asing@example.org', 'Baru')`);
    const r = await as(db, U.asing, (tx) => one<{ nama: string }>(tx, `select (tautkan_akun()).nama`));
    expect(r!.nama).toBe("Baru");
  });
});

describe("visibilitas dokumen (RLS)", () => {
  it("submitter sees own org's drafts and submissions only", async () => {
    expect(await visibleIds(U.pengajuA)).toEqual([drafA, ajuA].sort());
    expect(await visibleIds(U.pengajuB)).toEqual([ajuB]);
  });

  it("SAK sees every submitted document but not drafts", async () => {
    expect(await visibleIds(U.sak)).toEqual([ajuA, ajuB].sort());
  });

  it("pembina sees only binaan organisations", async () => {
    expect(await visibleIds(U.pembinaA)).toEqual([ajuA]);
  });

  it("SBK sees only documents whose chain includes SBK", async () => {
    expect(await visibleIds(U.sbk)).toEqual([ajuA]);
  });

  it("an ended role gives no access", async () => {
    expect(await visibleIds(U.mantan)).toEqual([]);
  });

  it("anon cannot read documents at all", async () => {
    await expect(as(db, null, (tx) => tx.query(`select id from dokumen`))).rejects.toThrow(/permission denied/);
  });

  it("files and steps follow the document's visibility", async () => {
    const steps = await as(db, U.pengajuB, (tx) => tx.query(`select id from langkah_persetujuan where dokumen_id = $1`, [ajuA]));
    expect(steps.rows).toHaveLength(0);
  });

  it("nobody writes documents directly", async () => {
    await expect(as(db, U.pengajuA, (tx) => tx.query(`update dokumen set judul = 'x' where id = $1`, [drafA]))).rejects.toThrow(/permission denied/);
    await expect(as(db, U.sak, (tx) => tx.query(`update dokumen set nomor = '1' where id = $1`, [ajuA]))).rejects.toThrow(/permission denied/);
  });
});

describe("unggah file", () => {
  const boleh = (authId: string, dok: string, tahap: string) =>
    as(db, authId, async (tx) => (await one<{ b: boolean }>(tx, `select boleh_unggah($1, $2::tahap_file) as b`, [dok, tahap]))!.b);

  it("submitter may upload drafts and attachments only while editable", async () => {
    expect(await boleh(U.pengajuA, drafA, "draf")).toBe(true);
    expect(await boleh(U.pengajuA, drafA, "lampiran")).toBe(true);
    expect(await boleh(U.pengajuA, ajuA, "draf")).toBe(false);
    expect(await boleh(U.pengajuB, drafA, "draf")).toBe(false);
  });

  it("only the active step's role may upload its stage", async () => {
    expect(await boleh(U.sak, ajuA, "dinomori")).toBe(true);
    expect(await boleh(U.pembinaA, ajuA, "ttd_pembina")).toBe(false); // not active yet
    expect(await boleh(U.sbk, ajuA, "bukti_eksternal")).toBe(false);
  });

  const daftar = (authId: string, dok: string, org: string, key = "f", mime = "application/pdf") =>
    as(db, authId, (tx) =>
      one<{ versi: number }>(
        tx,
        `select (daftarkan_file($1, 'draf', $2, 'tor.pdf', $3, 1000)).versi`,
        [dok, `dok/${periode}/${org}/${dok}/${key}-draf.pdf`, mime],
      ),
    );

  it("records versions in order", async () => {
    await db.transaction(async (tx) => {
      await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [U.pengajuA]);
      await tx.exec(`set local role authenticated`);
      const v1 = await one<{ versi: number }>(tx, `select (daftarkan_file($1, 'draf', $2, 'a.pdf', 'application/pdf', 10)).versi`, [drafA, `dok/${periode}/${orgA}/${drafA}/1-draf.pdf`]);
      const v2 = await one<{ versi: number }>(tx, `select (daftarkan_file($1, 'draf', $2, 'b.pdf', 'application/pdf', 10)).versi`, [drafA, `dok/${periode}/${orgA}/${drafA}/2-draf.pdf`]);
      expect([v1!.versi, v2!.versi]).toEqual([1, 2]);
      const log = await tx.query(`select 1 from log_aktivitas where objek_id = $1 and aksi = 'unggah_file'`, [drafA]);
      expect(log.rows).toHaveLength(0); // log is not readable by pengaju
      await tx.rollback();
    });
  });

  it("numbers attachments separately from main files", async () => {
    await db.transaction(async (tx) => {
      await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [U.pengajuA]);
      await tx.exec(`set local role authenticated`);
      const key = (n: string) => `dok/${periode}/${orgA}/${drafA}/${n}.pdf`;
      const up = async (tahap: string, n: string, jenis: string | null = null) =>
        (await one<{ versi: number }>(tx, `select (daftarkan_file($1, $2::tahap_file, $3, 'x.pdf', 'application/pdf', 10, $4)).versi`, [drafA, tahap, key(n), jenis]))!.versi;
      expect(await up("draf", "m1")).toBe(1);
      expect(await up("lampiran", "l1", "RAB")).toBe(1);
      expect(await up("lampiran", "l2", "Proposal")).toBe(2);
      expect(await up("draf", "m2")).toBe(2);
      await tx.rollback();
    });
  });

  it("rejects a key outside the document's folder", async () => {
    await expect(daftar(U.pengajuA, drafA, orgB)).rejects.toThrow(/r2_key/);
  });

  it("rejects file types outside the allow-list", async () => {
    await expect(daftar(U.pengajuA, drafA, orgA, "x", "application/zip")).rejects.toThrow(/jenis file/);
  });

  it("rejects uploads from another organisation", async () => {
    await expect(daftar(U.pengajuB, drafA, orgA)).rejects.toThrow(/tidak berhak|tidak ditemukan/);
  });
});

describe("nomor manual", () => {
  const isi = (authId: string, dok: string, nomor: string) =>
    as(db, authId, (tx) => one<{ nomor: string }>(tx, `select (isi_nomor($1, $2)).nomor`, [dok, nomor]));

  it("SAK sets a number on a submitted document", async () => {
    expect((await isi(U.sak, ajuA, " 001/TOR/BEM-FK/I/2027 "))!.nomor).toBe("001/TOR/BEM-FK/I/2027");
  });

  it("refuses a number already used for the same type and period", async () => {
    await db.query(`update dokumen set nomor = '002/TOR/BEM-FK/I/2027' where id = $1`, [ajuB]);
    await expect(isi(U.sak, ajuA, "002/tor/bem-fk/i/2027")).rejects.toThrow(/sudah dipakai/);
    await db.query(`update dokumen set nomor = null where id = $1`, [ajuB]);
  });

  it("only SAK may number, and never a draft", async () => {
    await expect(isi(U.pengajuA, ajuA, "003")).rejects.toThrow(/hanya SAK/);
    await expect(isi(U.sak, drafA, "003")).rejects.toThrow(/draf/);
  });
});

describe("log aktivitas", () => {
  it("records master-data changes and cannot be edited or deleted", async () => {
    const n = await one<{ n: number }>(db, `select count(*)::int as n from log_aktivitas where objek = 'organisasi'`);
    expect(n!.n).toBeGreaterThanOrEqual(2);
    await expect(db.query(`update log_aktivitas set aksi = 'x'`)).rejects.toThrow(/append-only/);
    await expect(db.query(`delete from log_aktivitas`)).rejects.toThrow(/append-only/);
  });
});
