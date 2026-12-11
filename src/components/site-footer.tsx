import Link from "next/link";

export function SiteFooter() {
  return (
    <footer id="kontak" style={{ background: "var(--ink)", color: "var(--mint)", marginTop: 96 }}>
      <div className="container row" style={{ paddingTop: 48, paddingBottom: 24, gap: 48, alignItems: "flex-start" }}>
        <div className="stack" style={{ flex: "2 1 320px", gap: 12 }}>
          <strong style={{ fontSize: 18, color: "var(--white)" }}>BEM FK Unpad</strong>
          <p style={{ fontSize: 14, lineHeight: "22px" }}>
            Badan Eksekutif Mahasiswa Fakultas Kedokteran Universitas Padjadjaran
            <br />
            Jatinangor, Sumedang
          </p>
        </div>
        <div className="stack" style={{ flex: "1 1 160px", gap: 8, fontSize: 14 }}>
          <strong style={{ color: "var(--white)", fontSize: 12, letterSpacing: "0.08em" }}>TAUTAN</strong>
          <Link href="/tentang" style={{ color: "var(--mint)" }}>Tentang &amp; Struktur</Link>
          <Link href="/berita" style={{ color: "var(--mint)" }}>Berita</Link>
          <Link href="/persuratan" style={{ color: "var(--mint)" }}>Persuratan</Link>
          <Link href="/aspirasi" style={{ color: "var(--mint)" }}>Aspirasi</Link>
          <Link href="/persuratan#panduan" style={{ color: "var(--mint)" }}>Panduan &amp; kontak</Link>
        </div>
      </div>
      <div className="container" style={{ paddingTop: 20, paddingBottom: 20, borderTop: "1px solid #2d3d35", fontSize: 13, color: "#b9c7bd" }}>
        © 2026 BEM FK Unpad
      </div>
    </footer>
  );
}
