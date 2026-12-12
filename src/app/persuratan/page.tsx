import { io } from "next/cache";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { StatusBadge } from "@/components/status-badge";
import { PERAN_LABEL, tanggal, type StatusDokumen } from "@/lib/label";
import { bisaMengajukan, getMe, isSigner, isStaff, type Me } from "@/lib/persuratan";
import { createClient } from "@/lib/supabase/server";
import type { TemplateRow } from "@/lib/template-folder";
import { TemplateBrowser } from "./_components/template-browser";
import { TemplateImport } from "./_components/template-import";
import { TemplateUpload } from "./_components/template-upload";

type SP = PageProps<"/persuratan">["searchParams"];
type Client = Awaited<ReturnType<typeof createClient>>;

export default function PersuratanPage({ searchParams }: PageProps<"/persuratan">) {
  return (
    <main>
      <Suspense fallback={<div className="container" style={{ paddingTop: 56, paddingBottom: 56 }}><p className="muted">Memuat…</p></div>}>
        <Dashboard searchParams={searchParams} />
      </Suspense>
      <div className="container"><AlurDanTenggat /></div>
    </main>
  );
}

const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");

async function Dashboard({ searchParams }: { searchParams: SP }) {
  await io(); // request-time render: the Supabase client and date labels read the clock
  const sp = await searchParams;
  const supabase = await createClient();
  const me = await getMe(supabase);
  if (!me) redirect("/belum-terdaftar");

  return (
    <>
      <Hero me={me} supabase={supabase} />
      <div className="container">
        {/* Organisation accounts can hold steps too: a BEM department receiving an internal letter. */}
        {(isSigner(me) || me.orgs.length > 0) && <Antrean supabase={supabase} sembunyikanKosong={!isSigner(me)} />}
        {bisaMengajukan(me) && <Layanan hanyaSurat={!me.orgs.length} />}
        {(bisaMengajukan(me) || isSigner(me) || isStaff(me)) && <DaftarDokumen me={me} supabase={supabase} tab={str(sp.tab)} />}
        <Arsip me={me} supabase={supabase} sp={sp} />
        <TemplateDanKontak me={me} supabase={supabase} />
      </div>
    </>
  );
}

async function Hero({ me, supabase }: { me: Me; supabase: Client }) {
  const { data: periode } = await supabase.from("periode").select("nama").eq("aktif", true).maybeSingle();
  const inisial = me.nama.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  const peran = [
    ...me.orgs.map((o) => `Akun ${o.singkatan}`),
    ...[...me.roles].filter((r) => r !== "pengaju").map((r) => PERAN_LABEL[r] ?? r),
  ].join(" · ");

  return (
    <section style={{ background: "var(--mint)" }}>
      <div className="container row" style={{ paddingTop: 48, paddingBottom: 48, gap: 40 }}>
        <div className="stack" style={{ flex: "999 1 480px", gap: 14 }}>
          <span className="small muted"><Link href="/">Beranda</Link> / Persuratan</span>
          <h1 className="h1">Persuratan Kema FK Unpad</h1>
          <p className="muted" style={{ fontSize: 18, lineHeight: "28px", maxWidth: 640 }}>
            Ajukan TOR, surat, nomor sertifikat dan LPJ, pantau posisi tanda tangannya, lalu temukan arsip organisasimu di satu tempat.
          </p>
        </div>
        <div className="card stack" style={{ flex: "1 1 320px", gap: 16 }}>
          <div className="row" style={{ gap: 12, flexWrap: "nowrap" }}>
            <span aria-hidden="true" style={{ flex: "0 0 44px", height: 44, borderRadius: 22, background: "var(--green)", color: "#fff", fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center" }}>{inisial}</span>
            <span className="stack" style={{ gap: 2, minWidth: 0 }}>
              <strong>{me.nama}</strong>
              <span className="small muted">{peran || "Belum punya peran"}{periode ? ` · Periode ${periode.nama}` : ""}</span>
            </span>
          </div>
          <div className="row" style={{ gap: 10 }}>
            {bisaMengajukan(me) && <Link href="/persuratan/ajukan" className="btn gold" style={{ flex: "1 1 160px" }}>Ajukan dokumen</Link>}
            <form action="/auth/keluar" method="post"><button className="btn ghost">Keluar</button></form>
          </div>
          <span className="small muted">SAK melayani pukul 08.00 sampai 20.00 WIB. Pengajuan tetap bisa dikirim 24 jam.</span>
        </div>
      </div>
    </section>
  );
}

type AntreanRow = { langkah_id: string; label: string; aktif_sejak: string; dokumen_id: string; judul: string; nomor: string | null; jenis: string; organisasi: string | null; terlambat: boolean; duplikat: boolean };

async function Antrean({ supabase, sembunyikanKosong }: { supabase: Client; sembunyikanKosong: boolean }) {
  const { data } = await supabase.rpc("antrean_saya");
  const rows = (data ?? []) as AntreanRow[];
  if (sembunyikanKosong && rows.length === 0) return null;
  return (
    <section className="section" aria-labelledby="antrean-h">
      <div className="stack" style={{ gap: 8 }}>
        <span className="eyebrow">Antrean saya</span>
        <h2 id="antrean-h" className="h2">Menunggu tindakanmu{rows.length ? ` (${rows.length})` : ""}</h2>
      </div>
      <div className="table-wrap">
        <table className="doc-table">
          <thead><tr><th scope="col">DOKUMEN</th><th scope="col">NOMOR</th><th scope="col">LANGKAH</th><th scope="col"><span className="sr-only">Aksi</span></th></tr></thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={4} className="empty">Tidak ada dokumen yang menunggu tindakanmu.</td></tr>}
            {rows.map((r) => (
              <tr key={r.langkah_id}>
                <th scope="row"><div className="stack" style={{ gap: 2 }}><strong style={{ fontSize: 15 }}>{r.judul}</strong><span className="muted">{r.jenis} · {r.organisasi}{r.terlambat ? " · terlambat" : ""}</span>{r.duplikat && <span className="badge gold" style={{ alignSelf: "flex-start", fontSize: 12 }}>File sama dengan dokumen lain</span>}</div></th>
                <td className={r.nomor ? "" : "muted"}>{r.nomor ?? "Belum dinomori"}</td>
                <td><div className="stack" style={{ gap: 2 }}><span>{r.label}</span><span className="muted">Sejak {tanggal(r.aktif_sejak)}</span></div></td>
                <td className="right"><Link href={`/persuratan/dokumen/${r.dokumen_id}`} style={{ fontWeight: 700 }}>Tindak</Link></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

const LAYANAN = [
  { jenis: "TOR", name: "TOR baru", tag: "H-30", tone: "gold", desc: "Nama kegiatan, tanggal dan tempat, file TOR, Formulir Kesediaan Membuat LPJ dan Formulir Tanda Terima TOR." },
  { jenis: "SURAT", name: "Surat", tag: "SBK / NON-SBK", tone: "mint", desc: "Pilih jenis surat, tujuan dan kegiatan terkait. Surat peminjaman sarpras paling lambat H-7." },
  { jenis: "SERT", name: "Nomor sertifikat", tag: "TANPA TOR BISA", tone: "mint", desc: "Kegiatan terkait, jumlah sertifikat dan file sertifikat. Nomor keluar begitu SAK menyetujui." },
  { jenis: "LPJ", name: "Pengumpulan LPJ", tag: "H+10", tone: "gold", desc: "Pilih TOR terkait, unggah file LPJ dan Form Tanda Terima LPJ." },
];

function Layanan({ hanyaSurat }: { hanyaSurat: boolean }) {
  return (
    <section className="section" aria-labelledby="layanan-h">
      <div className="section-head">
        <div className="stack" style={{ gap: 8 }}><span className="eyebrow">Ajukan dokumen</span><h2 id="layanan-h" className="h2">Pilih layanan</h2></div>
        <a href="#alur" style={{ fontWeight: 700, padding: "12px 0" }}>Panduan alur administrasi →</a>
      </div>
      <div className="grid-auto">
        {LAYANAN.filter((l) => !hanyaSurat || l.jenis === "SURAT").map((l) => (
          <Link key={l.jenis} href={`/persuratan/ajukan?jenis=${l.jenis}`} className="card stack" style={{ gap: 10, textDecoration: "none", color: "var(--ink)" }}>
            <div className="row" style={{ justifyContent: "space-between", gap: 8 }}>
              <svg aria-hidden="true" width="40" height="40" viewBox="0 0 40 40"><rect width="40" height="40" rx="8" fill="#e6f0e8" /><g transform="translate(9 9)" fill="none" stroke="#004d18" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6M9 13h6M9 17h4" /></g></svg>
              <span className={`badge ${l.tone}`} style={{ fontSize: 12, letterSpacing: "0.08em" }}>{l.tag}</span>
            </div>
            <strong style={{ fontSize: 18 }}>{l.name}</strong>
            <span className="muted" style={{ fontSize: 14, lineHeight: "20px" }}>{l.desc}</span>
          </Link>
        ))}
      </div>
      <p className="small muted">Revisi TOR, surat atau LPJ dilakukan dari halaman dokumen yang dikembalikan. Segera hadir: tag kalender, tag ruangan FK, Zoom Premium.</p>
    </section>
  );
}

const TABS = [
  { key: "", label: "Semua", status: null },
  { key: "tindakan", label: "Perlu tindakan", status: ["draf", "dikembalikan", "langkah_eksternal"] },
  { key: "berjalan", label: "Berjalan", status: ["diajukan", "dinomori", "proses_ttd"] },
  { key: "selesai", label: "Selesai", status: ["selesai", "ditolak", "dibatalkan"] },
] as const;

type DokRow = { id: string; judul: string; nomor: string | null; status: StatusDokumen; putaran: number; diajukan_at: string | null; updated_at: string; selesai_at: string | null; pengaju_nama: string | null; jenis: { nama: string } | null };

async function DaftarDokumen({ me, supabase, tab }: { me: Me; supabase: Client; tab: string }) {
  const aktif = TABS.find((t) => t.key === tab) ?? TABS[0];
  let q = supabase
    .from("dokumen")
    .select("id, judul, nomor, status, putaran, diajukan_at, updated_at, selesai_at, pengaju_nama, jenis:jenis_kode(nama)")
    .order("updated_at", { ascending: false })
    .limit(50);
  // Submitters see their own documents: their organisations', plus their own group and individual letters.
  const milik = [
    me.orgs.length ? `organisasi_id.in.(${me.orgs.map((o) => o.id).join(",")})` : null,
    me.mahasiswa ? `and(organisasi_id.is.null,dibuat_oleh.eq.${me.id})` : null,
  ].filter(Boolean);
  if (milik.length) q = q.or(milik.join(","));
  if (aktif.status) q = q.in("status", aktif.status as unknown as string[]);
  const { data } = await q;
  const rows = (data ?? []) as unknown as DokRow[];

  const { data: langkah } = rows.length
    ? await supabase.from("langkah_persetujuan").select("dokumen_id, label, aktif_sejak").eq("status", "aktif").in("dokumen_id", rows.map((r) => r.id))
    : { data: [] };
  const posisi = new Map((langkah ?? []).map((l) => [l.dokumen_id as string, l as { label: string; aktif_sejak: string }]));

  return (
    <section id="dokumen" className="section" aria-labelledby="dokumen-h">
      <div className="section-head">
        <div className="stack" style={{ gap: 8 }}>
          <span className="eyebrow">{me.orgs.length ? "Dokumen organisasimu" : me.mahasiswa ? "Dokumenmu" : "Semua dokumen"}</span>
          <h2 id="dokumen-h" className="h2">Lacak status dan tanda tangan</h2>
        </div>
        <nav aria-label="Saring dokumen" className="chip-tabs">
          {TABS.map((t) => (
            <Link key={t.key} href={t.key ? `/persuratan?tab=${t.key}#dokumen` : "/persuratan#dokumen"} className="chip" aria-current={t.key === aktif.key ? "true" : undefined} scroll={false}>{t.label}</Link>
          ))}
        </nav>
      </div>
      <div className="table-wrap">
        <table className="doc-table">
          <thead><tr><th scope="col" style={{ width: "32%" }}>DOKUMEN</th><th scope="col">NOMOR</th><th scope="col">STATUS</th><th scope="col">POSISI SEKARANG</th><th scope="col"><span className="sr-only">Aksi</span></th></tr></thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={5} className="empty">Belum ada dokumen di sini.</td></tr>}
            {rows.map((r) => {
              const p = posisi.get(r.id);
              const [pos, sub] =
                r.status === "draf" ? ["Belum dikirim", `Disimpan ${tanggal(r.updated_at)}`]
                : r.status === "dikembalikan" ? ["Revisi diminta", "Baca catatan, lalu unggah versi baru"]
                : r.status === "selesai" ? ["Masuk arsip", tanggal(r.selesai_at)]
                : r.status === "dibatalkan" || r.status === "ditolak" ? ["–", tanggal(r.updated_at)]
                : p ? [p.label, `Sejak ${tanggal(p.aktif_sejak)}`] : ["–", ""];
              const aksi = r.status === "draf" ? { href: `/persuratan/ajukan?id=${r.id}`, label: "Lanjutkan" }
                : { href: `/persuratan/dokumen/${r.id}`, label: r.status === "dikembalikan" ? "Revisi" : "Lihat" };
              return (
                <tr key={r.id}>
                  <th scope="row"><div className="stack" style={{ gap: 2 }}><strong style={{ fontSize: 15 }}>{r.judul}</strong><span className="muted">{r.jenis?.nama}{me.orgs.length + (me.mahasiswa ? 1 : 0) !== 1 ? ` · ${r.pengaju_nama ?? "–"}` : ""}{r.putaran > 1 ? ` · putaran ${r.putaran}` : ""}</span></div></th>
                  <td className={r.nomor ? "" : "muted"}>{r.nomor ?? "Belum dinomori"}</td>
                  <td><StatusBadge status={r.status} langkah={p?.label} /></td>
                  <td><div className="stack" style={{ gap: 2 }}><span>{pos}</span><span className="muted">{sub}</span></div></td>
                  <td className="right"><Link href={aksi.href} style={{ fontWeight: 700 }}>{aksi.label}</Link></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

const ALUR = [
  ["Draf", "Pengaju mengisi"], ["Diajukan", "SAK memeriksa"], ["Dinomori", "Sekjen ajukan ke Ketua BEM"],
  ["TTD Ketua BEM", "Pembina menandatangani"], ["TTD Pembina", "Siap diserahkan"], ["Langkah eksternal", "SIAT, e-office, SBK"], ["Selesai", "Masuk arsip"],
];
const TENGGAT = [
  ["H-30", "TOR", "Lewat dari itu tetap bisa dikirim, tetapi ditandai terlambat dan tidak masuk publikasi bulanan."],
  ["H-7", "Surat peminjaman sarpras", "Kurang dari H-7 ditolak. Sabtu, Minggu atau gedung C6 perlu konfirmasi SBRT."],
  ["H-1", "Tag Zoom Premium", "Kurang dari H-1 ditolak."],
  ["H+10", "LPJ", "Dihitung dari tanggal kegiatan di TOR. Yang terlambat diumumkan setiap bulan."],
];

function AlurDanTenggat() {
  return (
    <section id="alur" className="section split">
      <div className="main card stack" style={{ gap: 20, padding: 32 }}>
        <div className="stack" style={{ gap: 8 }}><span className="eyebrow green">Alur dokumen</span><h3 className="h3">Dari draf sampai arsip</h3></div>
        <ol style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 12 }}>
          {ALUR.map(([name, who], i) => {
            const last = i === ALUR.length - 1;
            return (
              <li key={name} className="stack" style={{ gap: 6, padding: 14, borderRadius: 8, background: last ? "var(--green)" : "var(--mint)", color: last ? "#fff" : "var(--ink)" }}>
                <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: "0.08em", color: last ? "var(--mint)" : "var(--green)" }}>{String(i + 1).padStart(2, "0")}</span>
                <strong style={{ fontSize: 15, lineHeight: "20px" }}>{name}</strong>
                <span className="small" style={{ color: last ? "var(--mint)" : "var(--muted)" }}>{who}</span>
              </li>
            );
          })}
        </ol>
        <p className="muted" style={{ fontSize: 14, lineHeight: "22px" }}>SAK, Ketua BEM dan Pembina bisa mengembalikan dokumen dengan catatan. Revisi diajukan ulang sebagai putaran baru dan diperiksa lagi dari SAK; nomor yang sudah keluar tetap dipakai. Sertifikat berhenti di Dinomori; surat ke Dekan atau Wakil Dekan menambah langkah SBK.</p>
      </div>
      <div className="side" style={{ background: "var(--green)", color: "#fff", borderRadius: 16, padding: 32, gap: 20 }}>
        <div className="stack" style={{ gap: 8 }}><span className="eyebrow" style={{ color: "var(--mint)" }}>Tenggat</span><h3 className="h3">Hitung mundur dari tanggal kegiatan</h3></div>
        {TENGGAT.map(([h, what, rule]) => (
          <div key={h} className="row" style={{ gap: 16, alignItems: "flex-start", flexWrap: "nowrap", paddingTop: 16, borderTop: "1px solid #2f6b40" }}>
            <strong style={{ flex: "0 0 64px", fontSize: 22, lineHeight: "28px" }}>{h}</strong>
            <span className="stack" style={{ gap: 2 }}><strong>{what}</strong><span className="small" style={{ color: "var(--mint)" }}>{rule}</span></span>
          </div>
        ))}
      </div>
    </section>
  );
}

type ArsipRow = { id: string; nama_file: string | null; judul: string; nomor: string | null; selesai_at: string | null; jenis: { nama: string } | null; pengaju_nama: string | null };

async function Arsip({ me, supabase, sp }: { me: Me; supabase: Client; sp: Awaited<SP> }) {
  const f = { q: str(sp.q).trim(), org: str(sp.org), periode: str(sp.periode), jenis: str(sp.jenis), bulan: str(sp.bulan) };
  const [{ data: orgs }, { data: periodes }, { data: jenis }] = await Promise.all([
    supabase.from("organisasi").select("id, singkatan").order("singkatan"),
    supabase.from("periode").select("id, nama, aktif").order("mulai", { ascending: false }),
    supabase.from("jenis_dokumen").select("kode, nama").eq("aktif", true).order("nama"),
  ]);

  let q = supabase
    .from("dokumen")
    .select("id, nama_file, judul, nomor, selesai_at, jenis:jenis_kode(nama), pengaju_nama")
    .eq("status", "selesai")
    .order("selesai_at", { ascending: false })
    .limit(30);
  const safe = f.q.replace(/[,()%*\\]/g, " ").trim();
  if (safe) q = q.or(`nomor.ilike.%${safe}%,judul.ilike.%${safe}%,nama_file.ilike.%${safe}%`);
  if (f.org) q = q.eq("organisasi_id", f.org);
  if (f.periode) q = q.eq("periode_id", f.periode);
  if (f.jenis) q = q.eq("jenis_kode", f.jenis);
  if (/^\d{4}-\d{2}$/.test(f.bulan)) {
    const [y, m] = f.bulan.split("-").map(Number);
    const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
    q = q.gte("selesai_at", `${f.bulan}-01T00:00:00+07:00`).lt("selesai_at", `${next}-01T00:00:00+07:00`);
  }
  const { data } = await q;
  const rows = (data ?? []) as unknown as ArsipRow[];

  // Latest main file (not an attachment) per archived document.
  const { data: files } = rows.length
    ? await supabase.from("versi_file").select("id, dokumen_id, versi").in("dokumen_id", rows.map((r) => r.id)).neq("tahap", "lampiran").order("versi", { ascending: false })
    : { data: [] };
  const latest = new Map<string, string>();
  for (const v of files ?? []) if (!latest.has(v.dokumen_id)) latest.set(v.dokumen_id, v.id);

  const bulanOpsi = Array.from({ length: 12 }, (_, i) => {
    const d = new Date();
    d.setUTCDate(1);
    d.setUTCMonth(d.getUTCMonth() - i);
    const v = d.toISOString().slice(0, 7);
    return { v, label: new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric" }).format(d) };
  });
  const lihatOrg = !me.orgs.length && !me.mahasiswa;

  return (
    <section id="arsip" className="section" aria-labelledby="arsip-h">
      <div className="stack" style={{ gap: 8 }}><span className="eyebrow">Arsip</span><h2 id="arsip-h" className="h2">Cari dokumen yang sudah selesai</h2></div>
      <form action="/persuratan#arsip" className="card" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 16, alignItems: "end" }}>
        <label className="field" style={{ gridColumn: "1 / -1" }}>Kata kunci<input type="search" name="q" defaultValue={f.q} placeholder="Nomor, nama kegiatan, atau nama file" /></label>
        {lihatOrg && (
          <label className="field">Organisasi<select name="org" defaultValue={f.org}><option value="">Semua organisasi</option>{(orgs ?? []).map((o) => <option key={o.id} value={o.id}>{o.singkatan}</option>)}</select></label>
        )}
        <label className="field">Periode<select name="periode" defaultValue={f.periode}><option value="">Semua periode</option>{(periodes ?? []).map((p) => <option key={p.id} value={p.id}>{p.nama}</option>)}</select></label>
        <label className="field">Jenis<select name="jenis" defaultValue={f.jenis}><option value="">Semua jenis</option>{(jenis ?? []).map((j) => <option key={j.kode} value={j.kode}>{j.nama}</option>)}</select></label>
        <label className="field">Bulan selesai<select name="bulan" defaultValue={f.bulan}><option value="">Semua bulan</option>{bulanOpsi.map((b) => <option key={b.v} value={b.v}>{b.label}</option>)}</select></label>
        <button className="btn">Cari</button>
      </form>
      <div className="table-wrap">
        <table className="doc-table">
          <thead><tr><th scope="col" style={{ width: "40%" }}>NAMA FILE</th><th scope="col">NOMOR</th><th scope="col">JENIS</th><th scope="col">SELESAI</th><th scope="col"><span className="sr-only">Unduh</span></th></tr></thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={5} className="empty">Tidak ada dokumen selesai yang cocok.</td></tr>}
            {rows.map((r) => (
              <tr key={r.id}>
                <th scope="row" style={{ fontWeight: 600 }}><Link href={`/persuratan/dokumen/${r.id}`} style={{ color: "var(--ink)" }}>{r.nama_file ?? r.judul}</Link></th>
                <td>{r.nomor ?? "–"}</td>
                <td>{r.jenis?.nama}</td>
                <td>{tanggal(r.selesai_at)}</td>
                <td className="right">{latest.has(r.id) ? <a href={`/api/files/${latest.get(r.id)}?unduh=1`} style={{ fontWeight: 700 }}>Unduh</a> : <span className="muted">–</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

async function TemplateDanKontak({ me, supabase }: { me: Me; supabase: Client }) {
  const [{ data: templates }, { data: kontakRow }] = await Promise.all([
    supabase.from("template").select("id, nama, versi, folder, sha256, created_at, r2_key").eq("aktif", true).order("nama"),
    supabase.from("pengaturan").select("nilai").eq("kunci", "kontak").maybeSingle(),
  ]);
  const kontak = (Array.isArray(kontakRow?.nilai) ? kontakRow.nilai : []) as { who: string; detail: string }[];
  // The storage key stays on the server; the list only needs the file type.
  const rows: TemplateRow[] = (templates ?? []).map(({ r2_key, ...t }) => ({ ...t, ext: String(r2_key).split(".").pop()?.toLowerCase() }));

  return (
    <section id="panduan" className="section split">
      <div className="main stack" style={{ gap: 20 }}>
        <div className="stack" style={{ gap: 8 }}><span className="eyebrow">Template</span><h2 className="h2">Unduh format terbaru</h2></div>
        <TemplateBrowser templates={rows} />
        {isStaff(me) && (
          <details className="card stack" style={{ gap: 18 }}>
            <summary style={{ cursor: "pointer" }}><span className="eyebrow green">Kelola template (SAK)</span></summary>
            <div className="stack" style={{ gap: 10 }}>
              <h3 style={{ margin: 0, fontSize: 18 }}>Impor folder dari Drive</h3>
              <TemplateImport templates={rows} />
            </div>
            <div className="stack" style={{ gap: 10, paddingTop: 18, borderTop: "1px solid var(--line)" }}>
              <h3 style={{ margin: 0, fontSize: 18 }}>Unggah satu file</h3>
              <TemplateUpload templates={rows} />
            </div>
          </details>
        )}
      </div>
      <div className="side card" style={{ gap: 14 }}>
        <span className="eyebrow green">Panduan dan kontak</span>
        <a href="#alur" style={{ fontWeight: 700 }}>Alur administrasi →</a>
        <div className="stack" style={{ gap: 2, paddingTop: 14, borderTop: "1px solid var(--line)" }}>
          <strong>SAK (Staf Ahli Kesekretariatan)</strong>
          <span className="small muted">Pukul 08.00 sampai 20.00 WIB</span>
        </div>
        {kontak.map((k) => (
          <div key={k.who} className="stack" style={{ gap: 2, paddingTop: 14, borderTop: "1px solid var(--line)" }}>
            <strong>{k.who}</strong><span className="small muted">{k.detail}</span>
          </div>
        ))}
        {kontak.length === 0 && isStaff(me) && <p className="small muted">Kontak SBK, SBRT dan penanggung jawab gedung diisi admin di pengaturan &quot;kontak&quot;.</p>}
      </div>
    </section>
  );
}
