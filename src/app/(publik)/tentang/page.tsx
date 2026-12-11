import Link from "next/link";
import { ambilTentang, mediaUrl } from "@/lib/konten";

export const metadata = { title: "Tentang & Struktur · BEM FK Unpad" };

export default async function TentangPage() {
  const { kabinet, pengurus, departemen } = await ambilTentang();
  return (
    <main>
      <section style={{ background: "var(--mint)" }}>
        <div className="container row" style={{ paddingTop: 56, paddingBottom: 56, gap: 40 }}>
          <div className="stack" style={{ flex: "999 1 480px", gap: 14 }}>
            <span className="small muted"><Link href="/">Beranda</Link> / Tentang &amp; Struktur</span>
            <h1 className="h1">Tentang BEM FK Unpad</h1>
            <p className="muted" style={{ fontSize: 18, lineHeight: "28px", maxWidth: 640 }}>
              {kabinet?.deskripsi ?? "Badan Eksekutif Mahasiswa Fakultas Kedokteran Universitas Padjadjaran adalah lembaga eksekutif mahasiswa di tingkat fakultas."}
            </p>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.svg" alt="" width={160} height={160} />
        </div>
      </section>

      <div className="container">
        {!kabinet && <p className="muted" style={{ paddingTop: 48 }}>Profil kabinet belum diisi.</p>}
        {kabinet && (
          <section className="section split" style={{ paddingTop: 72 }}>
            <div className="side" style={{ background: "var(--green)", color: "#fff", borderRadius: 16, padding: 36, gap: 14 }}>
              <span className="eyebrow" style={{ color: "var(--mint)" }}>Visi</span>
              <p style={{ fontSize: 24, lineHeight: "34px", fontWeight: 700 }}>“{kabinet.visi ?? "Visi kabinet belum diisi."}”</p>
              <span className="small" style={{ color: "var(--mint)" }}>{kabinet.nama}{kabinet.periode_nama ? ` · ${kabinet.periode_nama}` : ""}</span>
            </div>
            <div className="main card stack" style={{ gap: 18, padding: 36 }}>
              <span className="eyebrow green">Misi</span>
              {kabinet.misi.length === 0 && <p className="muted">Misi kabinet belum diisi.</p>}
              {kabinet.misi.map((m, i) => (
                <div key={i} className="row" style={{ gap: 16, alignItems: "flex-start", flexWrap: "nowrap" }}>
                  <span style={{ flex: "0 0 32px", height: 32, borderRadius: 16, background: "var(--mint)", color: "var(--green)", fontWeight: 800, fontSize: 14, display: "flex", alignItems: "center", justifyContent: "center" }}>{i + 1}</span>
                  <p style={{ fontSize: 16, lineHeight: "26px", paddingTop: 3 }}>{m}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {pengurus.length > 0 && (
          <section className="section" style={{ paddingTop: 88 }}>
            <div className="stack" style={{ gap: 8 }}><span className="eyebrow">Struktur organisasi</span><h2 className="h2">Pengurus inti</h2></div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 24 }}>
              {pengurus.map((p) => {
                const foto = mediaUrl(p.foto_key);
                return (
                  <div key={p.id} className="stack" style={{ gap: 10 }}>
                    <div style={{ width: "100%", aspectRatio: "4 / 5", background: "var(--mint)", borderRadius: 16, overflow: "hidden" }}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {foto && <img src={foto} alt={`Foto ${p.nama}`} style={{ width: "100%", height: "100%", objectFit: "cover" }} />}
                    </div>
                    <span className="eyebrow green">{p.jabatan}</span>
                    <strong style={{ fontSize: 18 }}>{p.nama}</strong>
                    {p.angkatan && <span className="small muted">Angkatan {p.angkatan}</span>}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {departemen.length > 0 && (
          <section className="section" style={{ paddingTop: 80 }}>
            <div className="section-head">
              <div className="stack" style={{ gap: 8 }}><span className="eyebrow">Departemen &amp; biro</span><h2 className="h2">Tim yang menjalankan program</h2></div>
              <span className="muted">{departemen.length} departemen</span>
            </div>
            <div className="grid-auto">
              {departemen.map((d) => (
                <article key={d.id} className="card stack" style={{ gap: 8 }}>
                  <h3 style={{ fontSize: 18, lineHeight: "26px" }}>{d.nama}</h3>
                  {d.deskripsi && <p className="muted" style={{ fontSize: 14, lineHeight: "21px" }}>{d.deskripsi}</p>}
                  {d.kepala && <span className="small muted" style={{ paddingTop: 8, borderTop: "1px solid var(--line)" }}>Kepala: {d.kepala}</span>}
                </article>
              ))}
            </div>
          </section>
        )}

        <section style={{ paddingTop: 88 }}>
          <div className="row" style={{ background: "var(--green-dark)", color: "#fff", borderRadius: 16, padding: "clamp(28px, 6vw, 56px)", gap: 32 }}>
            <div className="stack" style={{ flex: "999 1 420px", gap: 12 }}>
              <h2 className="h2">Ingin terlibat bersama BEM?</h2>
              <p style={{ color: "var(--mint)", fontSize: 17, lineHeight: "26px" }}>Ikuti info open recruitment dan kepanitiaan di media sosial BEM FK Unpad.</p>
            </div>
            <Link href="/aspirasi" className="btn gold">Hubungi Kami</Link>
          </div>
        </section>
      </div>
    </main>
  );
}
