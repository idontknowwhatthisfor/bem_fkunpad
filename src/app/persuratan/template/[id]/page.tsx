import { io } from "next/cache";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { alamatEditor, bisaDibuka } from "@/lib/editor";
import { getMe } from "@/lib/persuratan";
import { createClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f-]{36}$/i;

export default function TemplatePage({ params }: PageProps<"/persuratan/template/[id]">) {
  return (
    <main className="container stack" style={{ paddingTop: 24, paddingBottom: 24, gap: 16 }}>
      <Suspense fallback={<p className="muted">Memuat template…</p>}>
        <Lihat params={params} />
      </Suspense>
    </main>
  );
}

/** A template, view only, in the PDF/Word viewer (public/office). */
async function Lihat({ params }: { params: PageProps<"/persuratan/template/[id]">["params"] }) {
  await io(); // request-time render: the Supabase client reads the session
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const supabase = await createClient();
  const me = await getMe(supabase);
  if (!me) redirect("/belum-terdaftar");

  // RLS: active templates for everyone signed in, old versions for SAK/admin only.
  const { data: t } = await supabase.from("template").select("id, nama, versi, folder, r2_key").eq("id", id).maybeSingle();
  if (!t) notFound();
  const ext = String(t.r2_key).split(".").pop()?.toLowerCase() ?? "";
  const nama = `${t.nama}.${ext}`;
  if (!bisaDibuka(nama)) redirect(`/api/templates/${t.id}`);

  return (
    <>
      <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-end", gap: 16 }}>
        <div className="stack" style={{ gap: 6, minWidth: 0 }}>
          <span className="small muted">
            <Link href="/persuratan">Persuratan</Link> / <Link href="/persuratan#panduan">Template</Link>{t.folder ? ` / ${t.folder}` : ""}
          </span>
          <strong style={{ fontSize: 18, wordBreak: "break-word" }}>{t.nama}</strong>
          <span className="small muted">Versi {t.versi} · hanya bisa dilihat. Unduh untuk mengisinya.</span>
        </div>
        <a href={`/api/templates/${t.id}`} className="btn">Unduh</a>
      </div>
      <iframe
        src={alamatEditor({ src: `/api/templates/${t.id}`, nama, bolehEdit: false })}
        title={`Pratinjau ${t.nama}`}
        style={{ width: "100%", height: "calc(100vh - 160px)", minHeight: 520, border: "1px solid var(--line)", borderRadius: 12, background: "#f1f1f1" }}
      />
    </>
  );
}
