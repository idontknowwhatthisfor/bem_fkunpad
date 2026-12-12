import { io } from "next/cache";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { StatusBadge } from "@/components/status-badge";
import { bisaDibuka } from "@/lib/editor";
import { AKSI_LABEL, PENGAJU_LABEL, PERAN_LABEL, TAHAP_LABEL, TUJUAN_LABEL, UNGGAH_LABEL, tanggal, waktu, type StatusDokumen } from "@/lib/label";
import { departemenBem } from "@/lib/peran";
import { getMe } from "@/lib/persuratan";
import { createClient } from "@/lib/supabase/server";
import { AksiLangkah, Batalkan, KoreksiKlasifikasi, TandaiEksternal } from "./aksi";

type Dok = {
  id: string; judul: string; nomor: string | null; status: StatusDokumen; putaran: number; nama_file: string | null; tujuan: string | null;
  tanggal_pakai: string | null; gedung: string | null; jumlah: number | null; catatan_pengaju: string | null; diajukan_at: string | null;
  tenggat: string | null; terlambat: boolean; selesai_at: string | null; dibatalkan_alasan: string | null; organisasi_id: string | null;
  jenis_kode: string; jenis_surat_kode: string | null; dibuat_oleh: string | null; jenis_pengaju: string; pengaju_nama: string | null;
  kelompok_nama: string | null; pembimbing_nama: string | null; tujuan_jenis: string | null; tujuan_organisasi_id: string | null;
  tujuan_org: { nama: string } | null;
  organisasi: { singkatan: string; nama: string; pembina_id: string | null } | null;
  kegiatan: { nama: string; mulai: string; selesai: string; tempat: string | null } | null;
  jenis: { nama: string } | null; jenis_surat: { nama: string } | null; induk: { id: string; judul: string; nomor: string | null } | null;
};
type Langkah = { id: string; putaran: number; urutan: number; peran: string; label: string; eksternal: boolean; tahap_unggah: string | null; status: string; pelaku_id: string | null; catatan: string | null; aktif_sejak: string | null; selesai_at: string | null; butuh_nomor: boolean; butuh_bukti: boolean };
type Duplikat = { dokumen_id: string; judul: string; nomor: string | null; status: StatusDokumen; pengaju: string | null; nama_asli: string };
type Versi = { id: string; versi: number; tahap: string; lampiran_jenis: string | null; nama_asli: string; diunggah_oleh: string | null; created_at: string; catatan: string | null };
type Riwayat = { waktu: string; aksi: string; detail: Record<string, unknown>; pelaku: string | null };

export default function DokumenPage({ params }: PageProps<"/persuratan/dokumen/[id]">) {
  return (
    <main className="container stack" style={{ paddingTop: 40, gap: 28 }}>
      <Suspense fallback={<p className="muted">Memuat dokumen…</p>}>
        <Detail params={params} />
      </Suspense>
    </main>
  );
}

const STATE: Record<string, { tag: string; tone: string }> = {
  disetujui: { tag: "DISETUJUI", tone: "mint" },
  aktif: { tag: "MENUNGGU", tone: "gold" },
  menunggu: { tag: "BELUM", tone: "grey" },
  dikembalikan: { tag: "DIKEMBALIKAN", tone: "red" },
  ditolak: { tag: "DITOLAK", tone: "red" },
  dilewati: { tag: "DILEWATI", tone: "grey" },
};

async function Detail({ params }: { params: PageProps<"/persuratan/dokumen/[id]">["params"] }) {
  await io(); // request-time render: the Supabase client and date labels read the clock
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const me = await getMe(supabase);
  if (!me) redirect("/belum-terdaftar");

  const { data } = await supabase
    .from("dokumen")
    .select(`id, judul, nomor, status, putaran, nama_file, tujuan, tanggal_pakai, gedung, jumlah, catatan_pengaju, diajukan_at, tenggat, terlambat, selesai_at, dibatalkan_alasan, organisasi_id,
      jenis_kode, jenis_surat_kode, dibuat_oleh, jenis_pengaju, pengaju_nama, kelompok_nama, pembimbing_nama, tujuan_jenis, tujuan_organisasi_id,
      organisasi:organisasi_id(singkatan, nama, pembina_id), tujuan_org:tujuan_organisasi_id(nama), kegiatan:kegiatan_id(nama, mulai, selesai, tempat), jenis:jenis_kode(nama), jenis_surat:jenis_surat_kode(nama), induk:induk_id(id, judul, nomor)`)
    .eq("id", id)
    .maybeSingle();
  if (!data) notFound();
  const d = data as unknown as Dok;

  const [{ data: l }, { data: v }, { data: r }, { data: dup }] = await Promise.all([
    supabase.from("langkah_persetujuan").select("id, putaran, urutan, peran, label, eksternal, tahap_unggah, status, pelaku_id, catatan, aktif_sejak, selesai_at, butuh_nomor, butuh_bukti").eq("dokumen_id", id).order("putaran").order("urutan"),
    supabase.from("versi_file").select("id, versi, tahap, lampiran_jenis, nama_asli, diunggah_oleh, created_at, catatan").eq("dokumen_id", id).order("versi", { ascending: false }),
    supabase.rpc("riwayat_dokumen", { p_dokumen: id }),
    supabase.rpc("cek_duplikat", { p_dokumen: id }),
  ]);
  const duplikat = (dup ?? []) as Duplikat[];
  const langkah = (l ?? []) as Langkah[];
  const versi = (v ?? []) as Versi[];
  const riwayat = (r ?? []) as Riwayat[];

  const orangIds = [...new Set([...langkah.map((x) => x.pelaku_id), ...versi.map((x) => x.diunggah_oleh)].filter(Boolean))] as string[];
  const { data: orang } = orangIds.length ? await supabase.from("pengguna_publik").select("id, nama").in("id", orangIds) : { data: [] };
  const nama = new Map((orang ?? []).map((o) => [o.id as string, o.nama as string]));

  const isPengaju = d.organisasi_id ? me.orgs.some((o) => o.id === d.organisasi_id) : d.dibuat_oleh === me.id;
  const sekarang = langkah.filter((x) => x.putaran === d.putaran);
  const sebelumnya = langkah.filter((x) => x.putaran < d.putaran);
  const aktif = sekarang.find((x) => x.status === "aktif");
  // Mirrors _boleh_langkah: the receiving department acts through its organisation account.
  const pegang = (x: Langkah) =>
    x.peran === "penerima" ? me.orgs.some((o) => o.id === d.tujuan_organisasi_id)
    : x.peran === "pembina" ? me.roles.has("pembina") && d.organisasi?.pembina_id === me.id
    : me.roles.has(x.peran);
  const bisaAksi = !!aktif && !aktif.eksternal && aktif.peran !== "pengaju" && pegang(aktif);
  const bisaKoreksi = !!aktif && aktif.peran === "sak" && aktif.urutan === 1 && me.roles.has("sak") && d.jenis_kode.startsWith("SURAT-");
  const koreksiData = bisaKoreksi
    ? await Promise.all([
        supabase.from("jenis_surat").select("kode, jenis_dokumen_kode, nama").eq("aktif", true).in("jenis_dokumen_kode", ["SURAT-SBK", "SURAT-NONSBK"]).order("nama"),
        supabase.from("organisasi").select("id, nama, jenis, induk_id, adalah_bem").or("adalah_bem.eq.true,jenis.eq.seksi").order("nama"),
      ]).then(([s, o]) => ({ jenisSurat: s.data ?? [], tujuanOrgs: departemenBem(o.data ?? []) }))
    : null;
  const bisaTandai = !!aktif && aktif.eksternal && (aktif.peran === "pengaju" ? isPengaju : me.roles.has(aktif.peran));
  const fileTahap = aktif?.tahap_unggah && aktif.aktif_sejak
    ? versi.filter((x) => x.tahap === aktif.tahap_unggah && x.created_at >= aktif.aktif_sejak!)
        .map((x) => ({ id: x.id, nama: x.nama_asli, bisaHapus: x.diunggah_oleh === me.id, bisaBuka: bisaDibuka(x.nama_asli) }))
    : [];
  const buktiTahap = aktif?.eksternal && aktif.aktif_sejak
    ? versi.filter((x) => x.tahap === "bukti_eksternal" && x.created_at >= aktif.aktif_sejak!)
        .map((x) => ({ id: x.id, nama: x.nama_asli, bisaHapus: x.diunggah_oleh === me.id, bisaBuka: bisaDibuka(x.nama_asli) }))
    : [];
  const utama = versi.filter((x) => x.tahap !== "lampiran");
  const lampiran = versi.filter((x) => x.tahap === "lampiran");
  // Signers can open the newest version in the browser editor instead of uploading; the editor
  // saves the result under the stage the active step is waiting for.
  const terbaru = utama[0] && bisaDibuka(utama[0].nama_asli) ? { id: utama[0].id, versi: utama[0].versi } : null;
  const peringatan = (riwayat.find((x) => x.aksi === "ajukan")?.detail?.peringatan ?? []) as string[];
  const kembali = [...langkah].reverse().find((x) => x.status === "dikembalikan" || x.status === "ditolak");
  const final = ["selesai", "ditolak", "dibatalkan"].includes(d.status);

  const meta = [
    ["NOMOR", d.nomor ?? "Belum dinomori"],
    d.organisasi ? ["ORGANISASI", d.organisasi.nama] : ["PENGAJU", `${d.pengaju_nama ?? "–"} · ${PENGAJU_LABEL[d.jenis_pengaju] ?? d.jenis_pengaju}`],
    d.pembimbing_nama && ["DOKTER PEMBIMBING", d.pembimbing_nama],
    d.kegiatan && ["KEGIATAN", `${d.kegiatan.nama} · ${tanggal(d.kegiatan.mulai)}`],
    d.jenis_surat && ["JENIS SURAT", d.jenis_surat.nama],
    d.tanggal_pakai && ["TANGGAL DIPAKAI", `${tanggal(d.tanggal_pakai)}${d.gedung ? ` · Gedung ${d.gedung}` : ""}`],
    (d.tujuan || d.tujuan_jenis) && ["TUJUAN", [d.tujuan_jenis && TUJUAN_LABEL[d.tujuan_jenis], d.tujuan_org?.nama, d.tujuan].filter(Boolean).join(" · ")],
    d.jumlah && ["JUMLAH SERTIFIKAT", String(d.jumlah)],
    d.induk && ["TOR TERKAIT", `${d.induk.judul}${d.induk.nomor ? ` · ${d.induk.nomor}` : ""}`],
    ["DIAJUKAN", d.diajukan_at ? `${tanggal(d.diajukan_at)}${d.terlambat ? " · terlambat" : ""}` : "Belum"],
    d.tenggat && ["JATUH TEMPO", tanggal(d.tenggat)],
    d.selesai_at && ["SELESAI", tanggal(d.selesai_at)],
  ].filter(Boolean) as [string, string][];

  return (
    <>
      <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-end", gap: 24 }}>
        <div className="stack" style={{ flex: "999 1 480px", gap: 12 }}>
          <span className="small muted"><Link href="/">Beranda</Link> / <Link href="/persuratan">Persuratan</Link> / Detail dokumen</span>
          <div className="row" style={{ gap: 12 }}>
            <span className="eyebrow">{d.jenis?.nama}{d.putaran > 1 ? ` · putaran ${d.putaran}` : ""}</span>
            <StatusBadge status={d.status} langkah={aktif?.label} />
          </div>
          <h1 className="h1" style={{ fontSize: 40, lineHeight: "48px" }}>{d.judul}</h1>
          {d.nama_file && <span className="small muted">{d.nama_file}</span>}
        </div>
        <div className="row" style={{ gap: 12, alignItems: "flex-start" }}>
          {utama[0] && <a href={`/api/files/${utama[0].id}?unduh=1`} className="btn">Unduh versi terbaru</a>}
          {isPengaju && (d.status === "draf" || d.status === "dikembalikan") && <Link href={`/persuratan/ajukan?id=${d.id}`} className="btn gold">{d.status === "draf" ? "Lanjutkan draf" : "Revisi dan kirim ulang"}</Link>}
          {isPengaju && !final && <Batalkan dokumenId={d.id} />}
        </div>
      </div>

      {d.status === "dibatalkan" && <p className="alert warn">Dibatalkan pengaju: {d.dibatalkan_alasan}</p>}
      {kembali && (d.status === "dikembalikan" || d.status === "ditolak") && (
        <p className="alert error" role="alert"><span><strong>{d.status === "ditolak" ? "Ditolak" : "Dikembalikan"} pada langkah {kembali.label}</strong> oleh {nama.get(kembali.pelaku_id ?? "") ?? PERAN_LABEL[kembali.peran]}: {kembali.catatan}</span></p>
      )}
      {peringatan.length > 0 && !final && peringatan.map((p) => <p key={p} className="alert warn">{p}</p>)}
      {duplikat.length > 0 && (
        <div className="alert warn" role="status">
          <span><strong>File yang sama juga diajukan dengan dokumen lain.</strong> Periksa apakah ini pengajuan ganda atau surat yang sudah bernomor.</span>
          <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
            {duplikat.map((x) => (
              <li key={x.dokumen_id}><Link href={`/persuratan/dokumen/${x.dokumen_id}`}>{x.judul}</Link> · {x.pengaju ?? "–"} · {x.nomor ?? "belum dinomori"} · {x.status} ({x.nama_asli})</li>
            ))}
          </ul>
        </div>
      )}

      <dl className="card" style={{ margin: 0, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "18px 24px" }}>
        {meta.map(([k, val]) => (
          <div key={k} className="stack" style={{ gap: 4 }}>
            <dt className="eyebrow">{k}</dt>
            <dd style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>{val}</dd>
          </div>
        ))}
      </dl>

      <div className="split">
        <section aria-labelledby="rantai" className="main card stack" style={{ gap: 20, padding: 32 }}>
          <div className="stack" style={{ gap: 6 }}>
            <h2 id="rantai" className="h3">Rantai persetujuan</h2>
            <span className="small muted">{sekarang.length ? `Disusun otomatis dari aturan ${d.jenis?.nama}.` : "Rantai dibuat saat dokumen diajukan."}</span>
          </div>
          <ol style={{ margin: 0, padding: 0, listStyle: "none" }}>
            {sekarang.map((x, i) => {
              const s = STATE[x.status];
              const done = x.status === "disetujui";
              const last = i === sekarang.length - 1;
              return (
                <li key={x.id} className="row" style={{ gap: 16, alignItems: "stretch", flexWrap: "nowrap" }}>
                  <div className="stack" style={{ flex: "0 0 32px", alignItems: "center" }}>
                    <span style={{ width: 32, height: 32, borderRadius: 16, boxSizing: "border-box", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 800, fontSize: 13,
                      background: done ? "var(--green)" : "#fff", color: done ? "#fff" : "var(--ink)", border: `2px solid ${done ? "var(--green)" : x.status === "aktif" ? "var(--gold)" : "var(--line)"}` }}>{done ? "✓" : i + 1}</span>
                    {!last && <span aria-hidden="true" style={{ flex: 1, width: 2, minHeight: 20, background: done ? "var(--green)" : "var(--line)" }} />}
                  </div>
                  <div className="stack" style={{ flex: 1, minWidth: 0, padding: "4px 0 24px", gap: 4 }}>
                    <div className="row" style={{ gap: 10 }}>
                      <strong style={{ fontSize: 16 }}>{x.label}</strong>
                      <span className={`badge ${s.tone}`} style={{ fontSize: 12, letterSpacing: "0.06em" }}>{x.eksternal && x.status !== "disetujui" ? "LANGKAH EKSTERNAL" : s.tag}</span>
                    </div>
                    <span className="small muted">
                      {done ? `${nama.get(x.pelaku_id ?? "") ?? PERAN_LABEL[x.peran]} · ${waktu(x.selesai_at)}${x.catatan ? ` · ${x.catatan}` : ""}`
                        : x.status === "aktif" ? `${PERAN_LABEL[x.peran]} · menunggu sejak ${tanggal(x.aktif_sejak)}`
                        : x.catatan ?? PERAN_LABEL[x.peran]}
                    </span>
                    {x.id === aktif?.id && bisaAksi && (
                      <AksiLangkah dokumenId={d.id} langkahId={x.id} tahapUnggah={x.tahap_unggah} tahapLabel={x.tahap_unggah ? UNGGAH_LABEL[x.tahap_unggah] : null} butuhNomor={x.butuh_nomor && !d.nomor} fileSudah={fileTahap} terbaru={terbaru} />
                    )}
                    {x.id === aktif?.id && bisaKoreksi && koreksiData && (
                      <KoreksiKlasifikasi dokumenId={d.id} jenisSurat={koreksiData.jenisSurat} tujuanOrgs={koreksiData.tujuanOrgs}
                        awal={{ jenis_surat_kode: d.jenis_surat_kode ?? "", tujuan_jenis: d.tujuan_jenis ?? "", tujuan_organisasi_id: d.tujuan_organisasi_id ?? "", tujuan: d.tujuan ?? "" }} />
                    )}
                    {x.id === aktif?.id && bisaTandai && <TandaiEksternal dokumenId={d.id} langkahId={x.id} bolehBukti={x.peran === "pengaju"} wajibBukti={x.butuh_bukti} buktiSudah={buktiTahap} />}
                  </div>
                </li>
              );
            })}
          </ol>
          {sebelumnya.length > 0 && (
            <details>
              <summary style={{ cursor: "pointer", fontWeight: 700 }}>Putaran sebelumnya</summary>
              <ul className="small" style={{ marginTop: 12 }}>
                {sebelumnya.map((x) => (
                  <li key={x.id}>Putaran {x.putaran}: {x.label} — {STATE[x.status].tag.toLowerCase()}{x.catatan ? ` (${x.catatan})` : ""}</li>
                ))}
              </ul>
            </details>
          )}
          {d.catatan_pengaju && <p className="small muted">Catatan pengaju: {d.catatan_pengaju}</p>}
        </section>

        <aside className="side" style={{ gap: 24 }}>
          <section aria-labelledby="versi-h" className="card stack" style={{ gap: 14 }}>
            <h2 id="versi-h" style={{ fontSize: 18 }}>Versi file</h2>
            {utama.length === 0 && <p className="small muted">Belum ada file.</p>}
            {utama.map((x) => (
              <div key={x.id} className="row" style={{ gap: 12, alignItems: "flex-start", flexWrap: "nowrap", paddingTop: 14, borderTop: "1px solid var(--line)" }}>
                <strong style={{ flex: "0 0 32px", fontSize: 14, color: "var(--green)" }}>v{x.versi}</strong>
                <span className="stack" style={{ flex: 1, gap: 2, minWidth: 0 }}><strong>{TAHAP_LABEL[x.tahap]}</strong><span className="small muted" style={{ wordBreak: "break-word" }}>{nama.get(x.diunggah_oleh ?? "") ?? "–"} · {tanggal(x.created_at)} · {x.nama_asli}</span></span>
                <a href={bisaDibuka(x.nama_asli) ? `/persuratan/dokumen/${d.id}/buka/${x.id}` : `/api/files/${x.id}`} style={{ fontSize: 14, fontWeight: 700 }}>Buka</a>
              </div>
            ))}
          </section>
          {lampiran.length > 0 && (
            <section aria-labelledby="lampiran-h" className="card stack" style={{ gap: 12 }}>
              <h2 id="lampiran-h" style={{ fontSize: 18 }}>Lampiran</h2>
              {lampiran.map((x) => <a key={x.id} href={`/api/files/${x.id}`} style={{ fontWeight: 600 }}>{x.lampiran_jenis} <span className="small muted">({x.nama_asli})</span></a>)}
            </section>
          )}
          <section aria-labelledby="log-h" className="stack" style={{ gap: 12, background: "var(--mint)", borderRadius: 16, padding: 24 }}>
            <h2 id="log-h" style={{ fontSize: 18 }}>Log aktivitas</h2>
            {riwayat.slice(0, 20).map((g, i) => {
              const extra = g.aksi === "isi_nomor" ? ` ${g.detail.nomor}` : g.aksi === "setujui" || g.aksi === "kembalikan" || g.aksi === "tolak" ? `: ${g.detail.langkah}` : g.aksi === "unggah_file" || g.aksi === "hapus_file" ? `: ${TAHAP_LABEL[String(g.detail.tahap)] ?? ""}` : "";
              return (
                <div key={i} className="stack" style={{ gap: 2, fontSize: 14 }}>
                  <span>{AKSI_LABEL[g.aksi] ?? g.aksi}{extra}{g.pelaku ? ` · ${g.pelaku}` : ""}</span>
                  <span className="small muted">{waktu(g.waktu)}</span>
                </div>
              );
            })}
          </section>
        </aside>
      </div>
    </>
  );
}
