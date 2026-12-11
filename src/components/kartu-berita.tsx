import Link from "next/link";
import { mediaUrl, tanggalPanjang, type BeritaRingkas } from "@/lib/konten";

export function KartuBerita({ b }: { b: BeritaRingkas }) {
  const cover = mediaUrl(b.cover_key);
  return (
    <article className="stack" style={{ gap: 12 }}>
      <div style={{ width: "100%", aspectRatio: "16 / 10", background: "var(--mint)", borderRadius: 16, overflow: "hidden" }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {cover && <img src={cover} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />}
      </div>
      <span className="small muted">{[b.kategori, tanggalPanjang(b.terbit_at)].filter(Boolean).join(" · ")}</span>
      <h3 style={{ fontSize: 20, lineHeight: "28px", fontWeight: 700 }}>
        <Link href={`/berita/${b.slug}`} style={{ color: "var(--ink)", textDecoration: "none" }}>{b.judul}</Link>
      </h3>
      {b.ringkasan && <p className="muted" style={{ fontSize: 15, lineHeight: "23px" }}>{b.ringkasan}</p>}
    </article>
  );
}
