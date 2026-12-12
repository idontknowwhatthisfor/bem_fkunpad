import { io } from "next/cache";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getMe } from "@/lib/persuratan";
import { aktifPada, hariIniWib } from "@/lib/peran";
import { createClient } from "@/lib/supabase/server";
import { DaftarOrganisasi } from "../pengguna/forms";

export default function OrganisasiPage() {
  return (
    <>
      <div className="stack" style={{ gap: 12 }}>
        <span className="small muted"><Link href="/admin">Kelola situs</Link> / Organisasi</span>
        <h1 className="h1">Organisasi</h1>
        <p className="muted">Organisasi pengaju, pembinanya, dan penahanan pengajuan.</p>
      </div>
      <Suspense fallback={<p className="muted">Memuat…</p>}><Isi /></Suspense>
    </>
  );
}

type Org = { id: string; nama: string; singkatan: string; jenis: string; induk_id: string | null; pembina_id: string | null; ditahan: boolean; ditahan_alasan: string | null; adalah_bem: boolean };

async function Isi() {
  await io();
  const supabase = await createClient();
  const me = await getMe(supabase);
  if (!me) redirect("/belum-terdaftar");
  if (!me.roles.has("admin")) return <p className="alert warn">Halaman ini untuk admin.</p>;

  const [{ data: orgs }, { data: peran }] = await Promise.all([
    supabase.from("organisasi").select("id, nama, singkatan, jenis, induk_id, pembina_id, ditahan, ditahan_alasan, adalah_bem").order("singkatan"),
    supabase.from("pengguna_peran").select("peran, organisasi_id, aktif_dari, aktif_sampai, pengguna:pengguna_id(id, nama, email, aktif)").in("peran", ["pengaju", "pembina"]),
  ]);
  const hariIni = hariIniWib();
  type P = { peran: string; organisasi_id: string | null; aktif_dari: string; aktif_sampai: string | null; pengguna: { id: string; nama: string; email: string; aktif: boolean } | null };
  const aktif = ((peran ?? []) as unknown as P[]).filter((p) => p.pengguna?.aktif && aktifPada(p, hariIni));
  const pembina = [...new Map(aktif.filter((p) => p.peran === "pembina").map((p) => [p.pengguna!.id, { id: p.pengguna!.id, nama: p.pengguna!.nama }])).values()];
  const nama = new Map(aktif.map((p) => [p.pengguna!.id, p.pengguna!.nama]));
  const list = (orgs ?? []) as Org[];
  const singkatan = new Map(list.map((o) => [o.id, o.singkatan]));

  const rows = list.map((o) => ({
    id: o.id, nama: o.nama, singkatan: o.singkatan, jenis: o.jenis, induk_id: o.induk_id ?? "", pembina_id: o.pembina_id ?? "",
    ditahan: o.ditahan, ditahan_alasan: o.ditahan_alasan ?? "", adalah_bem: o.adalah_bem,
    pembina_nama: o.pembina_id ? nama.get(o.pembina_id) ?? "(bukan pembina aktif)" : null,
    induk_singkatan: o.induk_id ? singkatan.get(o.induk_id) ?? null : null,
    akun: aktif.filter((p) => p.peran === "pengaju" && p.organisasi_id === o.id).map((p) => p.pengguna!.email),
  }));

  return <DaftarOrganisasi rows={rows} orgs={list.map((o) => ({ id: o.id, singkatan: o.singkatan, nama: o.nama }))} pembina={pembina} />;
}
