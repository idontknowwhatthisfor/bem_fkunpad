import { io } from "next/cache";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PERAN_LABEL } from "@/lib/label";
import { getMe } from "@/lib/persuratan";
import { PERAN, aktifPada, hariIniWib } from "@/lib/peran";
import { createClient } from "@/lib/supabase/server";
import { TambahPengguna } from "./forms";

export default function PenggunaPage({ searchParams }: PageProps<"/admin/pengguna">) {
  return (
    <>
      <div className="stack" style={{ gap: 12 }}>
        <span className="small muted"><Link href="/admin">Kelola situs</Link> / Pengguna &amp; peran</span>
        <h1 className="h1">Pengguna &amp; peran</h1>
        <p className="muted">Hanya email yang terdaftar di sini yang bisa masuk ke Persuratan. Peran menentukan apa yang bisa dilakukan.</p>
      </div>
      <Suspense fallback={<p className="muted">Memuat…</p>}><Daftar searchParams={searchParams} /></Suspense>
    </>
  );
}

type Row = {
  id: string; email: string; nama: string; npm: string | null; auth_id: string | null; aktif: boolean;
  pengguna_peran: { id: string; peran: string; aktif_dari: string; aktif_sampai: string | null; organisasi: { singkatan: string } | null }[];
};

async function Daftar({ searchParams }: { searchParams: PageProps<"/admin/pengguna">["searchParams"] }) {
  await io();
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const filter = typeof sp.peran === "string" ? sp.peran : "";
  const supabase = await createClient();
  const me = await getMe(supabase);
  if (!me) redirect("/belum-terdaftar");
  if (!me.roles.has("admin")) return <p className="alert warn">Halaman ini untuk admin.</p>;

  let query = supabase
    .from("pengguna")
    .select("id, email, nama, npm, auth_id, aktif, pengguna_peran(id, peran, aktif_dari, aktif_sampai, organisasi:organisasi_id(singkatan))")
    .order("nama")
    .limit(500);
  const safe = q.replace(/[,()%*\\]/g, " ").trim();
  if (safe) query = query.or(`nama.ilike.%${safe}%,email.ilike.%${safe}%,npm.ilike.%${safe}%`);
  const [{ data }, { data: orgs }] = await Promise.all([
    query,
    supabase.from("organisasi").select("id, singkatan, nama").order("singkatan"),
  ]);
  const hariIni = hariIniWib();
  let rows = (data ?? []) as unknown as Row[];
  if (filter) rows = rows.filter((r) => r.pengguna_peran.some((p) => p.peran === filter && aktifPada(p, hariIni)));

  return (
    <>
      <TambahPengguna orgs={orgs ?? []} />
      <form className="row" style={{ gap: 12, alignItems: "flex-end" }}>
        <label className="field" style={{ flex: "2 1 260px" }}>Cari<input type="search" name="q" defaultValue={q} placeholder="Nama, email atau NPM" /></label>
        <label className="field" style={{ flex: "1 1 180px" }}>Peran aktif
          <select name="peran" defaultValue={filter}>
            <option value="">Semua</option>
            {PERAN.map((p) => <option key={p} value={p}>{PERAN_LABEL[p]}</option>)}
          </select>
        </label>
        <button className="btn ghost">Terapkan</button>
      </form>
      <div className="table-wrap">
        <table className="doc-table">
          <thead><tr><th scope="col">PENGGUNA</th><th scope="col">PERAN AKTIF</th><th scope="col">STATUS</th><th scope="col"><span className="sr-only">Aksi</span></th></tr></thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={4} className="empty">Tidak ada pengguna yang cocok.</td></tr>}
            {rows.map((r) => {
              const aktif = r.pengguna_peran.filter((p) => aktifPada(p, hariIni));
              return (
                <tr key={r.id}>
                  <th scope="row"><div className="stack" style={{ gap: 2 }}><strong>{r.nama}</strong><span className="muted">{r.email}</span></div></th>
                  <td>
                    {aktif.length === 0 ? <span className="muted">Tanpa peran</span> : (
                      <span className="row" style={{ gap: 6 }}>
                        {aktif.map((p) => <span key={p.id} className="badge mint">{PERAN_LABEL[p.peran]}{p.organisasi ? ` ${p.organisasi.singkatan}` : ""}</span>)}
                      </span>
                    )}
                  </td>
                  <td>{!r.aktif ? <span className="badge grey">Nonaktif</span> : r.auth_id ? <span className="small">Sudah pernah masuk</span> : <span className="small muted">Belum pernah masuk</span>}</td>
                  <td className="right"><Link href={`/admin/pengguna/${r.id}`} style={{ fontWeight: 700 }}>Kelola</Link></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
