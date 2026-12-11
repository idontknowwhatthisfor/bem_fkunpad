import { io } from "next/cache";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { SKEMA } from "@/lib/konten-skema";
import { getMe } from "@/lib/persuratan";
import { createClient } from "@/lib/supabase/server";

export default function AdminPage() {
  return (
    <>
      <div className="stack" style={{ gap: 12 }}>
        <span className="small muted"><Link href="/">Beranda</Link> / Kelola situs</span>
        <h1 className="h1">Kelola situs</h1>
      </div>
      <Suspense fallback={<p className="muted">Memuat…</p>}><Menu /></Suspense>
    </>
  );
}

async function Menu() {
  await io();
  const supabase = await createClient();
  const me = await getMe(supabase);
  if (!me) redirect("/belum-terdaftar");
  const editor = me.roles.has("editor") || me.roles.has("admin");
  const advokasi = me.roles.has("advokasi") || me.roles.has("admin");
  const admin = me.roles.has("admin");
  if (!editor && !advokasi) return <p className="alert warn">Halaman ini untuk admin, editor situs dan Departemen Advokasi. Minta admin menambahkan peranmu.</p>;

  let baru = 0;
  if (advokasi) {
    const { count } = await supabase.from("aspirasi").select("id", { count: "exact", head: true }).eq("status", "baru");
    baru = count ?? 0;
  }
  return (
    <div className="grid-auto">
      {admin && (
        <>
          <Link href="/admin/pengguna" className="card stack" style={{ gap: 6, textDecoration: "none", color: "var(--ink)" }}>
            <strong style={{ fontSize: 18 }}>Pengguna &amp; peran</strong>
            <span className="muted small">Siapa yang bisa masuk dan apa perannya, termasuk serah terima.</span>
          </Link>
          <Link href="/admin/organisasi" className="card stack" style={{ gap: 6, textDecoration: "none", color: "var(--ink)" }}>
            <strong style={{ fontSize: 18 }}>Organisasi</strong>
            <span className="muted small">Organisasi pengaju, pembina dan penahanan pengajuan.</span>
          </Link>
        </>
      )}
      {advokasi && (
        <Link href="/admin/aspirasi" className="card stack" style={{ gap: 6, textDecoration: "none", color: "var(--ink)" }}>
          <strong style={{ fontSize: 18 }}>Aspirasi masuk</strong>
          <span className="muted small">{baru ? `${baru} aspirasi baru menunggu ditinjau.` : "Tidak ada aspirasi baru."}</span>
        </Link>
      )}
      {editor && (Object.entries(SKEMA) as [string, { judul: string }][]).map(([k, s]) => (
        <Link key={k} href={`/admin/konten/${k}`} className="card stack" style={{ gap: 6, textDecoration: "none", color: "var(--ink)" }}>
          <strong style={{ fontSize: 18 }}>{s.judul}</strong>
          <span className="muted small">Ubah isi yang tampil di situs publik.</span>
        </Link>
      ))}
    </div>
  );
}
