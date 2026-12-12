// Submitters, recipients and signers beyond organisations: tutor groups, individual students,
// BEM departments as recipients, SAK corrections and duplicate files. Cases follow the letters
// found in "Surat belum dinomor" on 12 Dec 2026.
import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { act, as, freshDb, one } from "./harness";

type Dok = { id: string; status: string; nomor: string | null; nama_file: string; jenis_kode: string; jenis_surat_kode: string; pengaju_nama: string; tujuan_jenis: string | null; tujuan_organisasi_id: string | null };
type Langkah = { id: string; urutan: number; peran: string; label: string; status: string; butuh_bukti: boolean };

const U = {
  mhs: "20000000-0000-0000-0000-000000000001",       // student, tutor group leader
  mhsB: "20000000-0000-0000-0000-000000000002",      // another student
  org: "20000000-0000-0000-0000-000000000003",       // UKMF account
  prestasi: "20000000-0000-0000-0000-000000000004",  // Departemen Prestasi BEM account
  sak: "20000000-0000-0000-0000-000000000005",
  sekjen: "20000000-0000-0000-0000-000000000006",
  sbk: "20000000-0000-0000-0000-000000000007",
  baru: "20000000-0000-0000-0000-000000000008",      // signs in for the first time
  luar: "20000000-0000-0000-0000-000000000009",      // non-campus, unregistered
};

let db: PGlite;
let ukmf: string;
let bem: string;
let prestasi: string;

const pid = async (k: keyof typeof U) => (await one<{ id: string }>(db, `select id from pengguna where auth_id = $1`, [U[k]]))!.id;
const simpan = (who: string, data: object, id: string | null = null) =>
  act<Dok>(db, who, `select * from simpan_dokumen($1, $2::jsonb)`, [id, JSON.stringify(data)]);
const ajukan = (who: string, id: string) => act(db, who, `select ajukan_dokumen($1)`, [id]);
const unggah = (who: string, id: string, tahap: string, sha: string | null = null) =>
  act(db, who,
    `select * from daftarkan_file($1, $2::tahap_file,
       (select 'dok/' || periode_id || '/' || coalesce(organisasi_id::text, 'u-' || dibuat_oleh) || '/' || id || '/' || gen_random_uuid() || '.pdf'
        from dokumen where id = $1),
       'f.pdf', 'application/pdf', 100, null, null, $3)`,
    [id, tahap, sha]);
const aktif = (id: string) => one<Langkah>(db, `select * from langkah_persetujuan where dokumen_id = $1 and status = 'aktif'`, [id]);
const aksi = (who: string, langkah: string, a: string, nomor: string | null = null, catatan: string | null = null) =>
  act<Dok>(db, who, `select * from aksi_langkah($1, $2, $3, $4)`, [langkah, a, catatan, nomor]);
const rantai = async (id: string) =>
  (await db.query<Langkah>(`select * from langkah_persetujuan where dokumen_id = $1 order by putaran, urutan`, [id])).rows.map((l) => `${l.peran}:${l.label}`);
const lihat = (who: string, id: string) =>
  as(db, who, async (tx) => (await tx.query(`select id from dokumen where id = $1`, [id])).rows.length === 1);
const notif = async (who: keyof typeof U, id: string) =>
  (await db.query<{ jenis: string }>(`select jenis from notifikasi where pengguna_id = $1 and dokumen_id = $2 order by dibuat_at`, [await pid(who), id])).rows.map((r) => r.jenis);

/** A submitted letter, ready for SAK. */
async function suratDiajukan(who: string, data: object) {
  const d = (await simpan(who, data))!;
  await unggah(who, d.id, "draf");
  await ajukan(who, d.id);
  return d;
}

/** SAK numbers the active step. */
async function nomori(id: string, nomor: string) {
  await unggah(U.sak, id, "dinomori");
  return aksi(U.sak, (await aktif(id))!.id, "setujui", nomor);
}

beforeAll(async () => {
  db = await freshDb();
  for (const [k, email, npm] of [
    ["mhs", "ketua.tutor@mail.unpad.ac.id", "130110230001"], ["mhsB", "lain@mail.unpad.ac.id", null],
    ["org", "ukmf@example.org", null], ["prestasi", "prestasi@example.org", null],
    ["sak", "sak@example.org", null], ["sekjen", "sekjen@example.org", null], ["sbk", "sbk@example.org", null],
  ] as const) {
    await db.query(`insert into pengguna (email, nama, npm) values ($1, $2, $3)`, [email, k === "mhs" ? "Ketua Tutor" : k, npm]);
    await db.query(`insert into auth.users (id, email) values ($1, $2)`, [U[k], email]);
  }
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, 'Mhs.Baru@mail.unpad.ac.id', '{"full_name": "Mahasiswa Baru"}')`, [U.baru]);
  await db.query(`insert into auth.users (id, email) values ($1, 'orang@gmail.com')`, [U.luar]);

  ukmf = (await one<{ id: string }>(db, `insert into organisasi (nama, singkatan, jenis) values ('UKMF Contoh', 'UKMF', 'ukmf') returning id`))!.id;
  bem = (await one<{ id: string }>(db, `select id from organisasi where adalah_bem`))!.id;   // created by migration
  prestasi = (await one<{ id: string }>(db, `insert into organisasi (nama, singkatan, jenis, induk_id) values ('Departemen Prestasi', 'PRESTASI', 'seksi', $1) returning id`, [bem]))!.id;
  for (const [k, peran, org] of [
    ["mhs", "mahasiswa", null], ["mhsB", "mahasiswa", null], ["org", "pengaju", ukmf], ["prestasi", "pengaju", prestasi],
    ["sak", "sak", null], ["sekjen", "sekjen", null], ["sbk", "sbk", null],
  ] as const) {
    await db.query(`insert into pengguna_peran (pengguna_id, peran, organisasi_id, aktif_dari) values ($1, $2, $3, '2020-01-01')`, [await pid(k), peran, org]);
  }
});

describe("masuk dengan email kampus", () => {
  it("creates a student account for an unregistered campus email", async () => {
    const p = await act<{ id: string; email: string; nama: string }>(db, U.baru, `select * from tautkan_akun()`);
    expect(p).toMatchObject({ email: "mhs.baru@mail.unpad.ac.id", nama: "Mahasiswa Baru" });
    const peran = await db.query<{ peran: string }>(`select peran from pengguna_peran where pengguna_id = $1`, [p!.id]);
    expect(peran.rows.map((r) => r.peran)).toEqual(["mahasiswa"]);
    // Signing in again links the same row.
    expect((await act<{ id: string }>(db, U.baru, `select * from tautkan_akun()`))!.id).toBe(p!.id);
  });

  it("keeps other unregistered emails out", async () => {
    expect((await act<{ id: string | null }>(db, U.luar, `select (tautkan_akun()).id`))!.id).toBeNull();
  });

  it("does not bring back a deactivated campus account", async () => {
    const id = "20000000-0000-0000-0000-0000000000aa";
    await db.query(`insert into pengguna (email, nama, aktif) values ('keluar@mail.unpad.ac.id', 'Keluar', false)`);
    await db.query(`insert into auth.users (id, email) values ($1, 'keluar@mail.unpad.ac.id')`, [id]);
    expect((await act<{ id: string | null }>(db, id, `select (tautkan_akun()).id`))!.id).toBeNull();
  });
});

describe("kelompok tutor: surat tugas ke Dekan (Tutor 8 Cardiovascular System)", () => {
  let id: string;

  it("saves under the student, named after the group, filed under u-<creator>", async () => {
    const d = (await simpan(U.mhs, {
      jenis_pengaju: "kelompok", jenis_kode: "SURAT-SBK", jenis_surat_kode: "SURAT-TUGAS",
      judul: "Surat tugas pembimbing Heart of Golf", tujuan: "Dekan FK Unpad", tujuan_jenis: "eksternal",
      kelompok_nama: "Tutor 8 Cardiovascular System", pembimbing_nama: "dr. Almira Zada",
    }))!;
    id = d.id;
    expect(d).toMatchObject({ nama_file: "[Tutor 8 Cardiovascular System] Surat_Surat tugas pembimbing Heart of Golf", tujuan_jenis: "fakultas" });
    const key = await one<{ ok: boolean }>(db, `select _prefix_dokumen($1) = 'dok/' || periode_id || '/u-' || $2 || '/' || id || '/' as ok from dokumen where id = $1`, [id, await pid("mhs")]);
    expect(key!.ok).toBe(true);
  });

  it("builds the chain: SAK, supervising doctor, Ketua BEM, SBK (no Pembina)", async () => {
    await unggah(U.mhs, id, "draf");
    await ajukan(U.mhs, id);
    expect(await rantai(id)).toEqual(["sak:Pemeriksaan dan penomoran SAK", "pengaju:TTD dokter pembimbing", "sekjen:TTD Ketua BEM", "sbk:Diterima SBK"]);
  });

  it("the doctor's step needs the signed file before it can be marked done", async () => {
    const d = await nomori(id, "010/SRT/2027");
    expect(d!.status).toBe("langkah_eksternal");
    expect(await notif("mhs", id)).toEqual(expect.arrayContaining(["dinomori", "antrean"]));
    const l = (await aktif(id))!;
    expect(l.butuh_bukti).toBe(true);
    await expect(act(db, U.mhsB, `select tandai_eksternal($1)`, [l.id])).rejects.toThrow(/bukan penanggung jawab/);
    await expect(act(db, U.mhs, `select tandai_eksternal($1)`, [l.id])).rejects.toThrow(/ditandatangani/);
    await unggah(U.mhs, id, "bukti_eksternal");
    expect((await act<{ status: string }>(db, U.mhs, `select * from tandai_eksternal($1)`, [l.id]))!.status).toBe("proses_ttd");
  });

  it("finishes after Ketua BEM and SBK", async () => {
    await unggah(U.sekjen, id, "ttd_bem");
    await aksi(U.sekjen, (await aktif(id))!.id, "setujui");
    await unggah(U.sbk, id, "bukti_eksternal");
    expect((await aksi(U.sbk, (await aktif(id))!.id, "setujui"))!.status).toBe("selesai");
    expect((await notif("mhs", id)).at(-1)).toBe("selesai");
  });

  it("is private to the student who made it", async () => {
    expect(await lihat(U.mhs, id)).toBe(true);
    expect(await lihat(U.mhsB, id)).toBe(false);
    expect(await lihat(U.org, id)).toBe(false);
    expect(await lihat(U.sak, id)).toBe(true);
  });
});

describe("kelompok tutor: undangan eksternal (Heart of Golf)", () => {
  it("adds TTD Dekan for a letter leaving the faculty", async () => {
    const d = await suratDiajukan(U.mhs, {
      jenis_pengaju: "kelompok", jenis_kode: "SURAT-NONSBK", jenis_surat_kode: "UNDANGAN-EKSTERNAL",
      judul: "Undangan pembicara Heart of Golf", tujuan: "dr. Omar Mokhtar Siregar, Sp.JP(K)", tujuan_jenis: "eksternal",
      kelompok_nama: "Tutor 8 Cardiovascular System", pembimbing_nama: "dr. Almira Zada",
    });
    expect(await rantai(d.id)).toEqual(["sak:Pemeriksaan dan penomoran SAK", "pengaju:TTD dokter pembimbing", "sekjen:TTD Ketua BEM", "sbk:TTD Dekan"]);
  });

  it("needs the group name and supervising doctor", async () => {
    const d = (await simpan(U.mhs, {
      jenis_pengaju: "kelompok", jenis_kode: "SURAT-NONSBK", jenis_surat_kode: "UNDANGAN-EKSTERNAL",
      judul: "Tanpa pembimbing", tujuan: "Pihak luar", tujuan_jenis: "eksternal", kelompok_nama: "Tutor 04",
    }))!;
    await unggah(U.mhs, d.id, "draf");
    await expect(ajukan(U.mhs, d.id)).rejects.toThrow(/dokter pembimbing/);
  });
});

describe("perorangan", () => {
  it("delegation letter to the Vice Dean: only SAK, Ketua BEM and SBK (ORI 2026)", async () => {
    const d = await suratDiajukan(U.mhsB, {
      jenis_pengaju: "perorangan", jenis_kode: "SURAT-SBK", jenis_surat_kode: "SURAT-TUGAS",
      judul: "Delegasi Olimpiade Reumatik Autoimun Indonesia", tujuan: "Wakil Dekan Bidang Kemahasiswaan",
    });
    expect(d.pengaju_nama).toBe("mhsB");
    expect(await rantai(d.id)).toEqual(["sak:Pemeriksaan dan penomoran SAK", "sekjen:TTD Ketua BEM", "sbk:Diterima SBK"]);
  });

  it("names the file with NPM and name", async () => {
    const d = (await simpan(U.mhs, { jenis_pengaju: "perorangan", jenis_kode: "SURAT-SBK", jenis_surat_kode: "SURAT-TUGAS", judul: "Lomba" }))!;
    expect(d.nama_file).toBe("[130110230001 Ketua Tutor] Surat_Lomba");
  });

  it("only students can submit as an individual or a group", async () => {
    await expect(simpan(U.org, { jenis_pengaju: "perorangan", jenis_kode: "SURAT-SBK", judul: "x" })).rejects.toThrow(/akun mahasiswa/);
    await expect(simpan(U.org, { jenis_pengaju: "kelompok", jenis_kode: "SURAT-SBK", judul: "x" })).rejects.toThrow(/akun mahasiswa/);
  });

  it("individuals and groups can only submit letters, without activities", async () => {
    await expect(simpan(U.mhs, { jenis_pengaju: "perorangan", jenis_kode: "TOR", judul: "x" })).rejects.toThrow(/hanya untuk surat/);
    const k = (await act<{ id: string }>(db, U.org, `insert into kegiatan (organisasi_id, nama, mulai, selesai) values ($1, 'K', '2030-01-01', '2030-01-01') returning id`, [ukmf]))!.id;
    await expect(simpan(U.mhs, { jenis_pengaju: "perorangan", jenis_kode: "SURAT-SBK", kegiatan_id: k, judul: "x" })).rejects.toThrow(/hanya untuk pengajuan organisasi/);
  });

  it("another student cannot edit, submit or cancel it", async () => {
    const d = (await simpan(U.mhs, { jenis_pengaju: "perorangan", jenis_kode: "SURAT-SBK", jenis_surat_kode: "SURAT-TUGAS", judul: "Milikku" }))!;
    await expect(simpan(U.mhsB, { judul: "Diubah" }, d.id)).rejects.toThrow(/tidak ditemukan/);
    await expect(ajukan(U.mhsB, d.id)).rejects.toThrow(/tidak ditemukan/);
    await expect(act(db, U.mhsB, `select batalkan_dokumen($1, 'x')`, [d.id])).rejects.toThrow(/tidak ditemukan/);
    await expect(unggah(U.mhsB, d.id, "draf")).rejects.toThrow();
  });
});

describe("surat internal BEM: pendanaan lomba ke Departemen Prestasi (DSC)", () => {
  let id: string;

  it("requires the department for an internal letter", async () => {
    const d = (await simpan(U.mhsB, {
      jenis_pengaju: "perorangan", jenis_kode: "SURAT-NONSBK", jenis_surat_kode: "PENDANAAN-LOMBA",
      judul: "Pendanaan Diponegoro Science Competition", tujuan: "Departemen Prestasi BEM", tujuan_jenis: "internal_bem",
    }))!;
    id = d.id;
    await unggah(U.mhsB, id, "draf");
    await expect(ajukan(U.mhsB, id)).rejects.toThrow(/departemen BEM/);
  });

  it("only BEM or its departments can be the internal recipient", async () => {
    await expect(simpan(U.mhsB, { tujuan_organisasi_id: ukmf }, id)).rejects.toThrow(/BEM atau salah satu departemennya/);
    // A committee under another organisation is a 'seksi' too, but not a BEM department.
    const komite = (await one<{ id: string }>(db, `insert into organisasi (nama, singkatan, jenis, induk_id) values ('Komite UKMF', 'KOMITE', 'seksi', $1) returning id`, [ukmf]))!.id;
    await expect(simpan(U.mhsB, { tujuan_organisasi_id: komite }, id)).rejects.toThrow(/BEM atau salah satu departemennya/);
    // Another faculty-wide body is 'kema' as well, but only the organisation marked as BEM counts.
    const dpm = (await one<{ id: string }>(db, `insert into organisasi (nama, singkatan, jenis) values ('Dewan Perwakilan Mahasiswa', 'DPM', 'kema') returning id`))!.id;
    await expect(simpan(U.mhsB, { tujuan_organisasi_id: dpm }, id)).rejects.toThrow(/BEM atau salah satu departemennya/);
    expect((await simpan(U.mhsB, { tujuan_organisasi_id: bem }, id))!.tujuan_organisasi_id).toBe(bem);
  });

  it("BEM exists from the start and cannot be duplicated, unmarked or deleted", async () => {
    expect(await one(db, `select nama, singkatan, jenis from organisasi where adalah_bem`))
      .toEqual({ nama: "Badan Eksekutif Mahasiswa Kema FK Unpad", singkatan: "BEM", jenis: "kema" });
    await expect(db.query(`insert into organisasi (nama, singkatan, jenis, adalah_bem) values ('BEM Kedua', 'BEM2', 'kema', true)`)).rejects.toThrow(/BEM sudah ada/);
    await expect(db.query(`update organisasi set adalah_bem = false where id = $1`, [bem])).rejects.toThrow(/tidak bisa diubah/);
    await expect(db.query(`delete from organisasi where id = $1`, [bem])).rejects.toThrow(/tidak bisa dihapus/);
    await db.query(`update organisasi set nama = 'BEM Kema FK Unpad (ubah)' where id = $1`, [bem]);   // renaming is fine
    await db.query(`update organisasi set nama = 'Badan Eksekutif Mahasiswa Kema FK Unpad' where id = $1`, [bem]);
  });

  it("has no BEM-HIMA type any more", async () => {
    await expect(db.query(`insert into organisasi (nama, singkatan, jenis) values ('HIMA X', 'HIMAX', 'bem_hima')`)).rejects.toThrow(/invalid input value for enum/);
  });

  it("ends with the department confirming receipt", async () => {
    await simpan(U.mhsB, { tujuan_organisasi_id: prestasi }, id);
    await ajukan(U.mhsB, id);
    expect(await rantai(id)).toEqual(["sak:Pemeriksaan dan penomoran SAK", "sekjen:TTD Ketua BEM", "penerima:Diterima departemen tujuan"]);
    expect(await lihat(U.prestasi, id)).toBe(true);
    expect(await lihat(U.org, id)).toBe(false);

    await nomori(id, "011/SRT/2027");
    await unggah(U.sekjen, id, "ttd_bem");
    await aksi(U.sekjen, (await aktif(id))!.id, "setujui");
    expect(await notif("prestasi", id)).toEqual(["antrean"]);

    const queue = (who: string) => as(db, who, async (tx) => (await tx.query<{ dokumen_id: string }>(`select dokumen_id from antrean_saya()`)).rows.map((r) => r.dokumen_id));
    expect(await queue(U.prestasi)).toEqual([id]);
    expect(await queue(U.org)).toEqual([]);

    const l = (await aktif(id))!;
    await expect(aksi(U.org, l.id, "setujui")).rejects.toThrow(/bukan penanggung jawab/);
    await expect(aksi(U.mhsB, l.id, "setujui")).rejects.toThrow(/bukan penanggung jawab/);
    expect((await aksi(U.prestasi, l.id, "setujui"))!.status).toBe("selesai");
  });

  it("a letter that is not internal drops the department", async () => {
    const d = (await simpan(U.mhsB, {
      jenis_pengaju: "perorangan", jenis_kode: "SURAT-NONSBK", jenis_surat_kode: "KETERANGAN", judul: "Keterangan",
      tujuan: "Unit X", tujuan_jenis: "fakultas", tujuan_organisasi_id: prestasi,
    }))!;
    expect(d.tujuan_organisasi_id).toBeNull();
  });
});

describe("organisasi tanpa pembina", () => {
  it("a BEM department's letter skips the Pembina step instead of getting stuck", async () => {
    const d = await suratDiajukan(U.prestasi, { jenis_kode: "SURAT-NONSBK", jenis_surat_kode: "UNDANGAN", judul: "Rapat", tujuan: "Ketua HIMA", tujuan_jenis: "fakultas" });
    expect(await rantai(d.id)).toEqual(["sak:Pemeriksaan dan penomoran SAK", "sekjen:TTD Ketua BEM"]);
  });

  it("a letter needs a recipient", async () => {
    const d = (await simpan(U.org, { jenis_kode: "SURAT-NONSBK", jenis_surat_kode: "UNDANGAN", judul: "Tanpa tujuan", tujuan_jenis: "fakultas" }))!;
    await unggah(U.org, d.id, "draf");
    await expect(ajukan(U.org, d.id)).rejects.toThrow(/Isi tujuan surat/);
  });
});

describe("koreksi klasifikasi oleh SAK", () => {
  let id: string;

  it("an 'undangan internal' that is really a surat tugas request becomes an SBK letter", async () => {
    const d = await suratDiajukan(U.mhs, {
      jenis_pengaju: "kelompok", jenis_kode: "SURAT-NONSBK", jenis_surat_kode: "UNDANGAN",
      judul: "Surat Undangan Internal Dok Almira", tujuan: "dr. Almira Zada", tujuan_jenis: "fakultas",
      kelompok_nama: "Tutor 8 Cardiovascular System", pembimbing_nama: "dr. Almira Zada",
    });
    id = d.id;
    const koreksi = (who: string, data: object, catatan = "Isinya permohonan surat tugas ke Dekan") =>
      act<Dok>(db, who, `select * from koreksi_klasifikasi($1, $2::jsonb, $3)`, [id, JSON.stringify(data), catatan]);

    await expect(koreksi(U.sekjen, { jenis_surat_kode: "SURAT-TUGAS" })).rejects.toThrow(/Hanya SAK/);
    await expect(koreksi(U.sak, { jenis_surat_kode: "SURAT-TUGAS" }, " ")).rejects.toThrow(/alasan/);

    const r = await koreksi(U.sak, { jenis_surat_kode: "SURAT-TUGAS", tujuan: "Dekan FK Unpad" });
    expect(r).toMatchObject({ jenis_kode: "SURAT-SBK", jenis_surat_kode: "SURAT-TUGAS", tujuan_jenis: "fakultas" });
    expect(await rantai(id)).toEqual(["sak:Pemeriksaan dan penomoran SAK", "pengaju:TTD dokter pembimbing", "sekjen:TTD Ketua BEM", "sbk:Diterima SBK"]);
    expect((await aktif(id))!.peran).toBe("sak");
    expect(await notif("mhs", id)).toEqual(["koreksi"]);
    const log = await one<{ detail: { lama: { jenis_surat_kode: string } } }>(db, `select detail from log_aktivitas where objek_id = $1 and aksi = 'koreksi'`, [id]);
    expect(log!.detail.lama.jenis_surat_kode).toBe("UNDANGAN");
  });

  it("is refused once SAK has approved the check", async () => {
    await nomori(id, "012/SRT/2027");
    await expect(act(db, U.sak, `select koreksi_klasifikasi($1, '{"jenis_surat_kode": "UNDANGAN"}', 'x')`, [id])).rejects.toThrow(/saat pemeriksaan SAK/);
  });
});

describe("file ganda", () => {
  const sha = "ab".repeat(32);

  it("flags the same file submitted with two documents, for those who may see both", async () => {
    const a = (await simpan(U.org, { jenis_kode: "SURAT-NONSBK", jenis_surat_kode: "KETERANGAN", judul: "Keterangan 1", tujuan: "X", tujuan_jenis: "fakultas" }))!;
    await unggah(U.org, a.id, "draf", sha);
    await ajukan(U.org, a.id);
    const b = (await simpan(U.org, { jenis_kode: "SURAT-NONSBK", jenis_surat_kode: "KETERANGAN", judul: "Keterangan 2", tujuan: "X", tujuan_jenis: "fakultas" }))!;
    await unggah(U.org, b.id, "draf", sha);
    await ajukan(U.org, b.id);

    const dup = (who: string, id: string) => as(db, who, async (tx) => (await tx.query<{ dokumen_id: string }>(`select dokumen_id from cek_duplikat($1)`, [id])).rows.map((r) => r.dokumen_id));
    expect(await dup(U.sak, b.id)).toEqual([a.id]);
    expect(await dup(U.org, a.id)).toEqual([b.id]);
    expect(await dup(U.mhs, a.id)).toEqual([]);   // cannot see either document

    const flagged = await as(db, U.sak, async (tx) => (await tx.query<{ dokumen_id: string; duplikat: boolean }>(`select dokumen_id, duplikat from antrean_saya()`)).rows);
    expect(flagged.find((r) => r.dokumen_id === b.id)?.duplikat).toBe(true);
  });

  it("rejects a malformed hash", async () => {
    const d = (await simpan(U.org, { jenis_kode: "SURAT-NONSBK", jenis_surat_kode: "KETERANGAN", judul: "Hash", tujuan: "X", tujuan_jenis: "fakultas" }))!;
    await expect(unggah(U.org, d.id, "draf", "XYZ")).rejects.toThrow(/sha256/);
  });
});
