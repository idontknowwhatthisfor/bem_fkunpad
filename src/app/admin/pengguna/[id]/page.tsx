import { io } from "next/cache";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { PERAN_LABEL, tanggal } from "@/lib/label";
import { getMe } from "@/lib/persuratan";
import { aktifPada, hariIniWib } from "@/lib/peran";
import { createClient } from "@/lib/supabase/server";
import { AkhiriPeran, TambahPeran, UbahProfil } from "../forms";

export default function DetailPenggunaPage({ params, searchParams }: PageProps<"/admin/pengguna/[id]">) {
  return (
    <Suspense fallback={<p className="muted">Memuat…</p>}>
      <Detail params={params} searchParams={searchParams} />
    </Suspense>
  );
}

type Peran = { id: string; peran: string; aktif_dari: string; aktif_sampai: string | null; organisasi: { singkatan: string } | null };

async function Detail({ params, searchParams }: { params: PageProps<"/admin/pengguna/[id]">["params"]; searchParams: PageProps<"/admin/pengguna/[id]">["searchParams"] }) {
  await io();
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const me = await getMe(supabase);
  if (!me) redirect("/belum-terdaftar");
  if (!me.roles.has("admin")) return <p className="alert warn">Halaman ini untuk admin.</p>;

  const [{ data: p }, { data: peran }, { data: orgs }, { data: binaan }] = await Promise.all([
    supabase.from("pengguna").select("id, email, nama, npm, telepon, aktif, auth_id, created_at").eq("id", id).maybeSingle(),
    supabase.from("pengguna_peran").select("id, peran, aktif_dari, aktif_sampai, organisasi:organisasi_id(singkatan)").eq("pengguna_id", id).order("aktif_dari", { ascending: false }),
    supabase.from("organisasi").select("id, singkatan, nama").order("singkatan"),
    supabase.from("organisasi").select("singkatan").eq("pembina_id", id).order("singkatan"),
  ]);
  if (!p) notFound();
  const hariIni = hariIniWib();
  const rows = (peran ?? []) as unknown as Peran[];
  const status = (r: Peran) => (aktifPada(r, hariIni) ? "aktif" : r.aktif_dari > hariIni ? "mendatang" : "berakhir");
  const diriSendiri = p.id === me.id;

  return (
    <>
      <div className="stack" style={{ gap: 12 }}>
        <span className="small muted"><Link href="/admin">Kelola situs</Link> / <Link href="/admin/pengguna">Pengguna &amp; peran</Link> / {p.nama}</span>
        <h1 className="h1" style={{ fontSize: 36, lineHeight: "44px" }}>{p.nama}</h1>
        <span className="muted">{p.email} · {p.auth_id ? "sudah pernah masuk" : "belum pernah masuk"}{p.aktif ? "" : " · nonaktif"}</span>
      </div>
      {sp.baru === "1" && <p className="alert ok" role="status">Pengguna ditambahkan. Ia bisa masuk dengan akun Google {p.email}.</p>}

      <div className="split">
        <div className="main stack" style={{ gap: 24 }}>
          <section aria-labelledby="peran-h" className="card stack" style={{ gap: 14 }}>
            <h2 id="peran-h" className="h3">Peran</h2>
            {rows.length === 0 && <p className="muted">Belum punya peran, jadi belum bisa memakai Persuratan.</p>}
            {rows.map((r) => {
              const s = status(r);
              return (
                <div key={r.id} className="row" style={{ gap: 12, justifyContent: "space-between", paddingTop: 12, borderTop: "1px solid var(--line)" }}>
                  <span className="stack" style={{ gap: 2 }}>
                    <strong>{PERAN_LABEL[r.peran]}{r.organisasi ? ` · ${r.organisasi.singkatan}` : ""}</strong>
                    <span className="small muted">{tanggal(r.aktif_dari)} – {r.aktif_sampai ? tanggal(r.aktif_sampai) : "sekarang"}</span>
                  </span>
                  <span className="row" style={{ gap: 12 }}>
                    <span className={`badge ${s === "aktif" ? "green" : s === "mendatang" ? "mint" : "grey"}`}>{s === "aktif" ? "Aktif" : s === "mendatang" ? "Mendatang" : "Berakhir"}</span>
                    {s !== "berakhir" && <AkhiriPeran id={r.id} label={`${PERAN_LABEL[r.peran]}${r.organisasi ? ` ${r.organisasi.singkatan}` : ""}`} />}
                  </span>
                </div>
              );
            })}
            {(binaan ?? []).length > 0 && <p className="small muted">Pembina untuk: {(binaan ?? []).map((o) => o.singkatan).join(", ")} (atur di halaman <Link href="/admin/organisasi">Organisasi</Link>).</p>}
            <p className="small muted">Serah terima kepengurusan: akhiri peran pemegang lama, lalu tambahkan peran yang sama ke pemegang baru. Dokumen tetap milik organisasi.</p>
          </section>
          <TambahPeran penggunaId={p.id} orgs={orgs ?? []} hariIni={hariIni} />
        </div>
        <aside className="side">
          <UbahProfil id={p.id} awal={{ nama: p.nama, npm: p.npm, telepon: p.telepon, aktif: p.aktif }} />
          {diriSendiri && <p className="small muted">Ini akunmu sendiri. Admin aktif terakhir tidak bisa diakhiri.</p>}
        </aside>
      </div>
    </>
  );
}
