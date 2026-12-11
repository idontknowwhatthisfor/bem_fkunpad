import Link from "next/link";
import { KartuBerita } from "@/components/kartu-berita";
import { ambilBeranda, mediaUrl } from "@/lib/konten";

const tz = "Asia/Jakarta";
const fmt = (v: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("id-ID", { ...o, timeZone: tz }).format(new Date(v));

const AKSES = [
  { href: "/aspirasi", title: "Aspirasi", desc: "Sampaikan keluhan dan masukan untuk fakultas.", icon: <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /> },
  { href: "/aspirasi?kategori=Akademik", title: "Advokasi Akademik", desc: "Bantuan soal UKT, beasiswa dan administrasi.", icon: <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /> },
  { href: "#agenda", title: "Kalender Kegiatan", desc: "Agenda BEM dan kegiatan mahasiswa FK.", icon: <><rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></> },
  { href: "/persuratan", title: "Persuratan", desc: "Ajukan TOR, surat dan LPJ, lalu lacak nomornya.", icon: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6M12 18v-6M9 15l3 3 3-3" /></> },
];

export default async function Beranda() {
  const { kabinet, program, berita, agenda } = await ambilBeranda();
  const foto = mediaUrl(kabinet?.foto_key ?? null);

  return (
    <main>
      <section style={{ background: "linear-gradient(90deg, #002a10 0%, #004d18 100%)", color: "#fff", overflow: "hidden" }}>
        <div className="container row" style={{ paddingTop: 88, paddingBottom: 104, gap: 56 }}>
          <div className="stack" style={{ flex: "999 1 480px", minWidth: 0, gap: 22 }}>
            <span className="eyebrow" style={{ color: "var(--mint)" }}>Badan Eksekutif Mahasiswa · Fakultas Kedokteran Universitas Padjadjaran</span>
            <h1 style={{ fontSize: "clamp(38px, 6vw, 60px)", lineHeight: 1.05, fontWeight: 800, letterSpacing: "-0.02em" }}>Bersama melayani mahasiswa FK Unpad.</h1>
            <p style={{ fontSize: 18, lineHeight: "28px", color: "var(--mint)", maxWidth: 560 }}>Wadah aspirasi, advokasi dan pengembangan diri bagi seluruh mahasiswa Fakultas Kedokteran Universitas Padjadjaran.</p>
            <div className="row" style={{ gap: 12, paddingTop: 8 }}>
              <Link href="/aspirasi" className="btn gold">Sampaikan Aspirasi</Link>
              <Link href="/tentang" className="btn" style={{ background: "transparent", border: "1px solid var(--mint)" }}>Kenali Kami</Link>
            </div>
          </div>
          <div aria-hidden="true" style={{ flex: "1 1 320px", display: "flex", justifyContent: "center" }}>
            <div style={{ position: "relative", width: 360, height: 360, maxWidth: "100%" }}>
              <div style={{ position: "absolute", right: 0, top: 0, width: "60%", height: "60%", background: "#002a10", borderRadius: 16 }} />
              <div style={{ position: "absolute", left: 0, bottom: 0, width: "35%", height: "35%", background: "var(--gold)", borderRadius: "50%" }} />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/logo.svg" alt="" style={{ position: "absolute", inset: "12%", width: "76%", height: "76%" }} />
            </div>
          </div>
        </div>
      </section>

      <section aria-label="Akses cepat" className="container" style={{ marginTop: -40, position: "relative" }}>
        <div className="grid-auto">
          {AKSES.map((a) => (
            <Link key={a.title} href={a.href} className="card stack" style={{ gap: 8, textDecoration: "none", color: "var(--ink)" }}>
              <svg aria-hidden="true" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#004d18" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{a.icon}</svg>
              <strong style={{ fontSize: 18 }}>{a.title}</strong>
              <span className="muted" style={{ fontSize: 14, lineHeight: "20px" }}>{a.desc}</span>
            </Link>
          ))}
        </div>
      </section>

      <div className="container">
        <section className="row" style={{ gap: 56, paddingTop: 88 }}>
          <div style={{ flex: "1 1 380px", aspectRatio: "4 / 3", background: "var(--mint)", borderRadius: 16, overflow: "hidden", display: "flex", alignItems: "center", justifyContent: "center" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {foto ? <img src={foto} alt={`Pengurus ${kabinet?.nama ?? "BEM"}`} style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : <span className="small muted">Foto pengurus BEM</span>}
          </div>
          <div className="stack" style={{ flex: "999 1 420px", minWidth: 0, gap: 16 }}>
            <span className="eyebrow">Tentang kami</span>
            <h2 className="h2">{kabinet ? `${kabinet.nama}${kabinet.periode_nama ? ` ${kabinet.periode_nama}` : ""}` : "BEM FK Unpad"}</h2>
            <p className="muted" style={{ fontSize: 16, lineHeight: "26px" }}>{kabinet?.deskripsi ?? "Badan Eksekutif Mahasiswa Fakultas Kedokteran Universitas Padjadjaran adalah lembaga eksekutif mahasiswa di tingkat fakultas."}</p>
            {kabinet?.visi && (
              <div className="card stack" style={{ gap: 8 }}>
                <span className="eyebrow green">Visi</span>
                <p style={{ fontSize: 18, lineHeight: "28px", fontWeight: 600 }}>“{kabinet.visi}”</p>
              </div>
            )}
            <Link href="/tentang" style={{ fontWeight: 700, padding: "10px 0" }}>Lihat visi, misi &amp; struktur →</Link>
          </div>
        </section>

        {program.length > 0 && (
          <section id="program" className="section" style={{ paddingTop: 88 }}>
            <div className="stack" style={{ gap: 8 }}><span className="eyebrow">Program unggulan</span><h2 className="h2">Yang kami kerjakan tahun ini</h2></div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 24 }}>
              {program.map((p, i) => (
                <article key={p.id} className="card stack" style={{ gap: 12, padding: 32 }}>
                  <span aria-hidden="true" style={{ width: 48, height: 48, borderRadius: 24, background: "var(--mint)", color: "var(--green)", fontWeight: 800, fontSize: 18, display: "flex", alignItems: "center", justifyContent: "center" }}>{String(i + 1).padStart(2, "0")}</span>
                  {p.departemen && <span className="eyebrow">{p.departemen}</span>}
                  <h3 style={{ fontSize: 20, lineHeight: "28px", fontWeight: 700 }}>{p.judul}</h3>
                  {p.deskripsi && <p className="muted" style={{ fontSize: 15, lineHeight: "24px" }}>{p.deskripsi}</p>}
                </article>
              ))}
            </div>
          </section>
        )}

        <section id="berita" className="section" style={{ paddingTop: 88 }}>
          <div className="section-head">
            <div className="stack" style={{ gap: 8 }}><span className="eyebrow">Berita terbaru</span><h2 className="h2">Kabar dari BEM FK Unpad</h2></div>
            <Link href="/berita" style={{ fontWeight: 700, padding: "12px 0" }}>Semua berita →</Link>
          </div>
          {berita.length === 0 ? <p className="muted">Belum ada berita.</p> : (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 24 }}>
              {berita.map((b) => <KartuBerita key={b.id} b={b} />)}
            </div>
          )}
        </section>

        <section id="agenda" className="section" style={{ paddingTop: 88 }}>
          <div className="stack" style={{ gap: 8 }}><span className="eyebrow">Agenda</span><h2 className="h2">Kegiatan mendatang</h2></div>
          <div className="card" style={{ padding: 0 }}>
            {agenda.length === 0 && <p className="empty">Belum ada agenda terdekat.</p>}
            {agenda.map((e, i) => (
              <div key={e.id} className="row" style={{ gap: 24, padding: "22px 28px", borderTop: i ? "1px solid var(--line)" : "none" }}>
                <div className="stack" style={{ width: 72, textAlign: "center" }}>
                  <strong style={{ fontSize: 28, lineHeight: "32px", color: "var(--green)" }}>{fmt(e.mulai, { day: "2-digit" })}</strong>
                  <span className="eyebrow">{fmt(e.mulai, { month: "short" })}</span>
                </div>
                <div className="stack" style={{ flex: "1 1 260px", gap: 4 }}>
                  <strong style={{ fontSize: 18 }}>{e.judul}</strong>
                  <span className="small muted">{fmt(e.mulai, { weekday: "long", hour: "2-digit", minute: "2-digit" })} WIB{e.tempat ? ` · ${e.tempat}` : ""}</span>
                  {e.deskripsi && <span className="small muted">{e.deskripsi}</span>}
                </div>
              </div>
            ))}
          </div>
        </section>

        <section id="aspirasi" style={{ paddingTop: 88 }}>
          <div className="row" style={{ background: "var(--green-dark)", color: "#fff", borderRadius: 16, padding: "clamp(28px, 6vw, 64px)", gap: 32 }}>
            <div className="stack" style={{ flex: "999 1 420px", gap: 12 }}>
              <h2 className="h2">Punya keluhan atau usulan?</h2>
              <p style={{ fontSize: 17, lineHeight: "26px", color: "var(--mint)" }}>Aspirasimu kami tampung, kami kawal dan kami laporkan tindak lanjutnya. Kamu bisa mengirim secara anonim.</p>
            </div>
            <Link href="/aspirasi" className="btn gold">Isi Formulir Aspirasi</Link>
          </div>
        </section>
      </div>
    </main>
  );
}
