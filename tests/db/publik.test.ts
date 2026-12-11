import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { act, as, freshDb, one } from "./harness";

const U = {
  editor: "20000000-0000-0000-0000-000000000001",
  advokasi: "20000000-0000-0000-0000-000000000002",
  mahasiswa: "20000000-0000-0000-0000-000000000003",
};
let db: PGlite;
let kabinet: string;

beforeAll(async () => {
  db = await freshDb();
  for (const [k, peran] of [["editor", "editor"], ["advokasi", "advokasi"], ["mahasiswa", null]] as const) {
    const email = `${k}@example.org`;
    const p = (await one<{ id: string }>(db, `insert into pengguna (email, nama) values ($1, $2) returning id`, [email, k]))!.id;
    await db.query(`insert into auth.users (id, email) values ($1, $2)`, [U[k], email]);
    if (peran) await db.query(`insert into pengguna_peran (pengguna_id, peran, aktif_dari) values ($1, $2, '2020-01-01')`, [p, peran]);
  }
  kabinet = (await act<{ id: string }>(db, U.editor, `insert into kabinet (nama, aktif, misi) values ('Kabinet Uji', true, '{"Satu","Dua"}') returning id`))!.id;
  await act(db, U.editor, `insert into berita (slug, judul, isi, terbit_at) values ('terbit', 'Terbit', 'x', now() - interval '1 day'), ('draf', 'Draf', 'x', null), ('nanti', 'Nanti', 'x', now() + interval '1 day')`);
  await act(db, U.editor, `insert into agenda (judul, mulai, terbit) values ('Rapat', now() + interval '2 days', true), ('Rahasia', now() + interval '2 days', false)`);
  await act(db, U.editor, `insert into pengurus (kabinet_id, jabatan, nama) values ($1, 'Ketua BEM', 'Nama Ketua')`, [kabinet]);
});

describe("konten publik", () => {
  it("anyone reads published news and agenda; drafts and future posts stay hidden", async () => {
    const berita = await as(db, null, async (tx) => (await tx.query<{ slug: string }>(`select slug from berita order by slug`)).rows.map((r) => r.slug));
    expect(berita).toEqual(["terbit"]);
    const agenda = await as(db, null, async (tx) => (await tx.query<{ judul: string }>(`select judul from agenda`)).rows.map((r) => r.judul));
    expect(agenda).toEqual(["Rapat"]);
    const pengurus = await as(db, null, async (tx) => (await tx.query(`select nama from pengurus`)).rows);
    expect(pengurus).toHaveLength(1);
  });

  it("editors see drafts; other signed-in users do not", async () => {
    const n = (who: string) => as(db, who, async (tx) => (await one<{ n: number }>(tx, `select count(*)::int as n from berita`))!.n);
    expect(await n(U.editor)).toBe(3);
    expect(await n(U.mahasiswa)).toBe(1);
  });

  it("only editors write content", async () => {
    await expect(act(db, U.mahasiswa, `insert into berita (slug, judul) values ('x', 'x')`)).rejects.toThrow(/row-level security/);
    await expect(as(db, null, (tx) => tx.query(`insert into agenda (judul, mulai) values ('x', now())`))).rejects.toThrow(/permission denied/);
    await expect(act(db, U.editor, `insert into berita (slug, judul) values ('Bukan Slug!', 'x')`)).rejects.toThrow(/check constraint/);
  });

  it("only one cabinet is active", async () => {
    await expect(act(db, U.editor, `insert into kabinet (nama, aktif) values ('Kabinet Lain', true)`)).rejects.toThrow(/duplicate key/);
  });
});

describe("aspirasi", () => {
  const kirim = (who: string | null, args: unknown[]) =>
    as(db, who, async (tx) => (await one<{ kode: string }>(tx, `select kirim_aspirasi($1, $2, $3, $4, $5, $6) as kode`, args))!.kode);

  it("anyone can send; anonymous sends never store identity", async () => {
    const kode = await db.transaction(async (tx) => {
      await tx.exec(`set local role anon`);
      return (await one<{ kode: string }>(tx, `select kirim_aspirasi('Fasilitas', 'AC ruang kuliah C2 mati sejak minggu lalu', true, 'Nama', '123', 'wa') as kode`))!.kode;
    });
    expect(kode).toMatch(/^ASP-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$/);
    const row = await one<{ nama: string | null; kontak: string | null; status: string }>(db, `select nama, kontak, status from aspirasi where kode_lacak = $1`, [kode]);
    expect(row).toEqual({ nama: null, kontak: null, status: "baru" });

    const tracked = await as(db, null, (tx) => one<{ status: string; kategori: string }>(tx, `select * from lacak_aspirasi($1)`, [kode.toLowerCase()]));
    expect(tracked).toMatchObject({ status: "baru", kategori: "Fasilitas" });
  });

  it("validates input and requires a contact when not anonymous", async () => {
    await expect(kirim(null, ["Hantu", "isi cukup panjang sekali", true, null, null, null])).rejects.toThrow(/kategori/);
    await expect(kirim(null, ["Akademik", "pendek", true, null, null, null])).rejects.toThrow(/minimal 10/);
    await expect(kirim(null, ["Akademik", "Jadwal ujian bentrok dengan praktikum", false, "Nama", null, " "])).rejects.toThrow(/kontak/);
  });

  it("only advokasi/admin read and handle aspirasi; nobody inserts directly", async () => {
    const seen = (who: string) => as(db, who, async (tx) => (await one<{ n: number }>(tx, `select count(*)::int as n from aspirasi`))!.n);
    expect(await seen(U.advokasi)).toBeGreaterThan(0);
    expect(await seen(U.editor)).toBe(0);
    await expect(as(db, null, (tx) => tx.query(`select * from aspirasi`))).rejects.toThrow(/permission denied/);
    await expect(act(db, U.advokasi, `insert into aspirasi (kode_lacak, kategori, isi) values ('X', 'Akademik', 'langsung dimasukkan')`)).rejects.toThrow(/permission denied/);

    const id = (await one<{ id: string }>(db, `select id from aspirasi limit 1`))!.id;
    await act(db, U.advokasi, `update aspirasi set status = 'ditindaklanjuti', tindak_lanjut = 'Sudah disampaikan ke SBRT' where id = $1`, [id]);
    await expect(act(db, U.advokasi, `update aspirasi set isi = 'diubah' where id = $1`, [id])).rejects.toThrow(/permission denied/);
    const r = await one<{ status: string }>(db, `select status from aspirasi where id = $1`, [id]);
    expect(r!.status).toBe("ditindaklanjuti");
  });
});
