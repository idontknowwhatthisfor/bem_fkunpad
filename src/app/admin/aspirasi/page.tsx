import { io } from "next/cache";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { waktu } from "@/lib/label";
import { getMe } from "@/lib/persuratan";
import { createClient } from "@/lib/supabase/server";
import { Tangani } from "./tangani";

const FILTER = [["", "Belum selesai"], ["baru", "Baru"], ["ditinjau", "Ditinjau"], ["ditindaklanjuti", "Ditindaklanjuti"], ["selesai", "Selesai"], ["ditolak", "Ditolak"]];

export default function AspirasiAdminPage({ searchParams }: PageProps<"/admin/aspirasi">) {
  return (
    <>
      <div className="stack" style={{ gap: 12 }}>
        <span className="small muted"><Link href="/admin">Kelola situs</Link> / Aspirasi</span>
        <h1 className="h1">Aspirasi masuk</h1>
      </div>
      <Suspense fallback={<p className="muted">Memuat…</p>}><Daftar searchParams={searchParams} /></Suspense>
    </>
  );
}

type Row = { id: string; kode_lacak: string; kategori: string; isi: string; anonim: boolean; nama: string | null; npm: string | null; kontak: string | null; status: string; tindak_lanjut: string | null; created_at: string };

async function Daftar({ searchParams }: { searchParams: PageProps<"/admin/aspirasi">["searchParams"] }) {
  await io();
  const sp = await searchParams;
  const status = typeof sp.status === "string" ? sp.status : "";
  const supabase = await createClient();
  const me = await getMe(supabase);
  if (!me) redirect("/belum-terdaftar");
  if (!me.roles.has("advokasi") && !me.roles.has("admin")) return <p className="alert warn">Halaman ini untuk Departemen Advokasi.</p>;

  let q = supabase.from("aspirasi").select("*").order("created_at", { ascending: false }).limit(100);
  q = status ? q.eq("status", status) : q.not("status", "in", "(selesai,ditolak)");
  const { data } = await q;
  const rows = (data ?? []) as Row[];

  return (
    <>
      <nav aria-label="Saring status" className="chip-tabs">
        {FILTER.map(([v, l]) => <Link key={v} href={v ? `/admin/aspirasi?status=${v}` : "/admin/aspirasi"} className="chip" aria-current={status === v ? "true" : undefined}>{l}</Link>)}
      </nav>
      {rows.length === 0 && <p className="muted">Tidak ada aspirasi di sini.</p>}
      {rows.map((a) => (
        <article key={a.id} className="card stack" style={{ gap: 10 }}>
          <div className="row" style={{ gap: 12, justifyContent: "space-between" }}>
            <span className="row" style={{ gap: 10 }}><span className="eyebrow">{a.kategori}</span><span className="small muted">{a.kode_lacak}</span></span>
            <span className="small muted">{waktu(a.created_at)}</span>
          </div>
          <p style={{ whiteSpace: "pre-line" }}>{a.isi}</p>
          <p className="small muted">{a.anonim ? "Anonim" : [a.nama, a.npm, a.kontak].filter(Boolean).join(" · ")}</p>
          <Tangani id={a.id} status={a.status} tindakLanjut={a.tindak_lanjut} />
        </article>
      ))}
    </>
  );
}
