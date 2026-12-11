import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ambilBerita, mediaUrl, tanggalPanjang } from "@/lib/konten";

export default function BeritaDetailPage({ params }: PageProps<"/berita/[slug]">) {
  return (
    <main className="container" style={{ paddingTop: 40, maxWidth: 820 }}>
      <Suspense fallback={<p className="muted">Memuat…</p>}>
        <Isi params={params} />
      </Suspense>
    </main>
  );
}

async function Isi({ params }: { params: PageProps<"/berita/[slug]">["params"] }) {
  const { slug } = await params;
  const b = await ambilBerita(slug);
  if (!b) notFound();
  const cover = mediaUrl(b.cover_key);
  // Plain text, paragraphs separated by blank lines (no HTML from the editor).
  const paragraf = b.isi.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  return (
    <article className="stack" style={{ gap: 20 }}>
      <span className="small muted"><Link href="/">Beranda</Link> / <Link href="/berita">Berita</Link></span>
      <span className="small muted">{[b.kategori, tanggalPanjang(b.terbit_at)].filter(Boolean).join(" · ")}</span>
      <h1 className="h1">{b.judul}</h1>
      {b.ringkasan && <p className="muted" style={{ fontSize: 19, lineHeight: "30px" }}>{b.ringkasan}</p>}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {cover && <img src={cover} alt="" style={{ width: "100%", borderRadius: 16 }} />}
      <div className="stack" style={{ gap: 16, fontSize: 17, lineHeight: "28px" }}>
        {paragraf.map((p, i) => <p key={i} style={{ whiteSpace: "pre-line" }}>{p}</p>)}
      </div>
    </article>
  );
}
