import { io } from "next/cache";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { SKEMA, isTabel } from "@/lib/konten-skema";
import { getMe } from "@/lib/persuratan";
import { createClient } from "@/lib/supabase/server";
import { KelolaDaftar } from "../../_components/kelola-daftar";

export default function KontenPage({ params }: PageProps<"/admin/konten/[tabel]">) {
  return (
    <Suspense fallback={<p className="muted">Memuat…</p>}>
      <Isi params={params} />
    </Suspense>
  );
}

const tgl = (v: unknown) => (typeof v === "string" ? new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta" }).format(new Date(v)) : "");

async function Isi({ params }: { params: PageProps<"/admin/konten/[tabel]">["params"] }) {
  await io();
  const { tabel } = await params;
  if (!isTabel(tabel)) notFound();
  const skema = SKEMA[tabel];
  const supabase = await createClient();
  const me = await getMe(supabase);
  if (!me) redirect("/belum-terdaftar");
  if (!me.roles.has("editor") && !me.roles.has("admin")) return <p className="alert warn">Halaman ini untuk editor situs.</p>;

  let q = supabase.from(tabel).select("*").order(skema.urut.kolom, { ascending: skema.urut.naik }).limit(200);
  if ("perKabinet" in skema) {
    const { data: k } = await supabase.from("kabinet").select("id").eq("aktif", true).maybeSingle();
    if (!k) {
      return (
        <>
          <h1 className="h1">{skema.judul}</h1>
          <p className="alert warn">Isi <Link href="/admin/konten/kabinet">profil kabinet</Link> dulu.</p>
        </>
      );
    }
    q = q.eq("kabinet_id", k.id);
  }
  if (tabel === "kabinet") q = q.eq("aktif", true);
  const { data } = await q;
  const rows = (data ?? []) as (Record<string, unknown> & { id: string })[];

  const ringkas = Object.fromEntries(rows.map((r) => {
    const t =
      tabel === "berita" ? `${r.judul} · ${r.terbit_at ? `terbit ${tgl(r.terbit_at)}` : "draf"}`
      : tabel === "agenda" ? `${r.judul} · ${tgl(r.mulai)}${r.terbit ? "" : " · disembunyikan"}`
      : tabel === "pengurus" ? `${r.jabatan}: ${r.nama}`
      : tabel === "program" ? `${r.judul}${r.unggulan ? " · di Beranda" : ""}`
      : String(r.nama ?? r.judul ?? r.id);
    return [r.id, t];
  }));

  return (
    <>
      <div className="stack" style={{ gap: 12 }}>
        <span className="small muted"><Link href="/admin">Kelola situs</Link> / {skema.judul}</span>
        <h1 className="h1">{skema.judul}</h1>
      </div>
      <KelolaDaftar tabel={tabel} skema={skema} rows={rows} ringkas={ringkas} />
    </>
  );
}
