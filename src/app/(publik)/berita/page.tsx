import Link from "next/link";
import { KartuBerita } from "@/components/kartu-berita";
import { ambilDaftarBerita } from "@/lib/konten";

export const metadata = { title: "Berita · BEM FK Unpad" };

export default async function BeritaPage() {
  const berita = await ambilDaftarBerita();
  return (
    <main className="container stack" style={{ paddingTop: 40, gap: 28 }}>
      <div className="stack" style={{ gap: 12 }}>
        <span className="small muted"><Link href="/">Beranda</Link> / Berita</span>
        <h1 className="h1">Kabar dari BEM FK Unpad</h1>
      </div>
      {berita.length === 0 ? <p className="muted">Belum ada berita.</p> : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 32 }}>
          {berita.map((b) => <KartuBerita key={b.id} b={b} />)}
        </div>
      )}
    </main>
  );
}
