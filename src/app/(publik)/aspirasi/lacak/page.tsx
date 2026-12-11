import { createClient } from "@supabase/supabase-js";
import Link from "next/link";
import { Suspense } from "react";
import { supabasePublishableKey, supabaseUrl } from "@/lib/env";

export const metadata = { title: "Status aspirasi · BEM FK Unpad" };

const STATUS: Record<string, { label: string; tone: string }> = {
  baru: { label: "Baru", tone: "grey" },
  ditinjau: { label: "Ditinjau", tone: "mint" },
  ditindaklanjuti: { label: "Ditindaklanjuti", tone: "gold" },
  selesai: { label: "Selesai", tone: "green" },
  ditolak: { label: "Tidak dapat ditindaklanjuti", tone: "red" },
};

export default function LacakPage({ searchParams }: PageProps<"/aspirasi/lacak">) {
  return (
    <main className="container stack" style={{ paddingTop: 40, gap: 24, maxWidth: 720 }}>
      <span className="small muted"><Link href="/">Beranda</Link> / <Link href="/aspirasi">Aspirasi</Link> / Status</span>
      <h1 className="h1">Status aspirasi</h1>
      <Suspense fallback={<p className="muted">Memuat…</p>}>
        <Hasil searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Hasil({ searchParams }: { searchParams: PageProps<"/aspirasi/lacak">["searchParams"] }) {
  const sp = await searchParams;
  const kode = typeof sp.kode === "string" ? sp.kode.trim().slice(0, 40) : "";
  const formulir = (
    <form action="/aspirasi/lacak" className="row" style={{ gap: 10 }}>
      <label className="field" style={{ flex: "1 1 260px" }}>Kode aspirasi<input name="kode" defaultValue={kode} placeholder="ASP-XXXX-XXXX-XXXX" required /></label>
      <button className="btn ghost" style={{ alignSelf: "flex-end" }}>Lacak</button>
    </form>
  );
  if (!kode) return formulir;

  const sb = createClient(supabaseUrl, supabasePublishableKey, { auth: { persistSession: false } });
  const { data } = await sb.rpc("lacak_aspirasi", { p_kode: kode });
  const a = (data ?? [])[0] as { kategori: string; status: string; tindak_lanjut: string | null; dikirim: string; diperbarui: string } | undefined;
  const tgl = (v: string) => new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Jakarta" }).format(new Date(v));

  return (
    <>
      {formulir}
      {!a ? (
        <p className="alert warn">Kode tidak ditemukan. Periksa lagi penulisannya.</p>
      ) : (
        <div className="card stack" style={{ gap: 14 }}>
          <div className="row" style={{ gap: 12 }}>
            <span className="eyebrow">{a.kategori}</span>
            <span className={`badge ${STATUS[a.status]?.tone ?? "grey"}`}>{STATUS[a.status]?.label ?? a.status}</span>
          </div>
          <p className="small muted">Dikirim {tgl(a.dikirim)} · diperbarui {tgl(a.diperbarui)}</p>
          <div className="stack" style={{ gap: 6 }}>
            <strong>Tindak lanjut</strong>
            <p style={{ whiteSpace: "pre-line" }}>{a.tindak_lanjut ?? "Belum ada tindak lanjut. Kami akan memperbaruinya di sini."}</p>
          </div>
        </div>
      )}
    </>
  );
}
