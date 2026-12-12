"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { PENGAJU_LABEL, UNGGAH_LABEL, tanggal } from "@/lib/label";
import type { JenisDokumen, JenisSurat } from "@/lib/persuratan";
import { HapusFile } from "@/components/hapus-file";
import { unggahDokumen } from "@/lib/upload-client";
import { ajukanDokumen, buatKegiatan, simpanDokumen } from "../actions";
import { PilihFile } from "@/components/pilih-file";

export type Kegiatan = { id: string; organisasi_id: string; nama: string; mulai: string; selesai: string; tempat: string | null; didanai_siat: boolean; eksternal: boolean };
export type TorOpsi = { id: string; judul: string; nomor: string | null; kegiatan_id: string | null; organisasi_id: string };
export type FileAda = { id: string; versi: number; tahap: string; lampiran_jenis: string | null; nama_asli: string; created_at: string; bisaHapus: boolean };
export type JenisPengaju = "organisasi" | "kelompok" | "perorangan";
export type JenisTujuan = "internal_bem" | "fakultas" | "eksternal";
export type Awal = {
  id: string; jenis_kode: string; jenis_surat_kode: string | null; kegiatan_id: string | null; induk_id: string | null; organisasi_id: string | null;
  jenis_pengaju: JenisPengaju; kelompok_nama: string | null; pembimbing_nama: string | null; tujuan_jenis: JenisTujuan | null; tujuan_organisasi_id: string | null;
  judul: string; tujuan: string | null; tanggal_pakai: string | null; gedung: string | null; jumlah: number | null; catatan_pengaju: string | null; status: string;
};

type Props = {
  orgs: { id: string; singkatan: string; nama: string; pembina_id: string | null }[];
  jenis: JenisDokumen[];
  jenisSurat: JenisSurat[];
  kegiatan: Kegiatan[];
  tor: TorOpsi[];
  layananAwal: string;
  pilihanPengaju: JenisPengaju[];
  tujuanOrgs: { id: string; nama: string; singkatan: string }[];
  saya: { nama: string; npm: string | null };
  awal: Awal | null;
  files: FileAda[];
};

const PENGAJU_DESC: Record<JenisPengaju, string> = {
  organisasi: "Atas nama organisasi yang kamu wakili.",
  kelompok: "Kelompok tutor atau Academic Club, ditandatangani ketua kelompok dan dokter pembimbing.",
  perorangan: "Atas namamu sendiri, misalnya delegasi lomba. Ditandatangani kamu dan Ketua BEM.",
};
const TUJUAN_OPSI: { kode: JenisTujuan; nama: string; desc: string }[] = [
  { kode: "internal_bem", nama: "Internal BEM", desc: "Bendahara Umum atau departemen BEM." },
  { kode: "fakultas", nama: "Fakultas", desc: "Unit di FK Unpad, misalnya SBRT." },
  { kode: "eksternal", nama: "Eksternal", desc: "Di luar fakultas. Menambah TTD Dekan." },
];

const LAYANAN = [
  { key: "TOR", label: "TOR baru" },
  { key: "SURAT", label: "Surat" },
  { key: "SERT", label: "Nomor sertifikat" },
  { key: "LPJ", label: "Pengumpulan LPJ" },
];
const LABEL_FILE: Record<string, string> = { TOR: "TOR", "SURAT-SBK": "Surat", "SURAT-NONSBK": "Surat", SERT: "Sertifikat", LPJ: "LPJ" };
const ACCEPT = ".docx,.pdf,.png,.jpg,.jpeg";

const hariIni = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
const selisihHari = (tgl: string) => Math.round((Date.parse(tgl) - Date.parse(hariIni())) / 86_400_000);

export function FormPengajuan({ orgs, jenis, jenisSurat, kegiatan, tor, layananAwal, pilihanPengaju, tujuanOrgs, saya, awal, files }: Props) {
  const router = useRouter();
  const [docId, setDocId] = useState<string | null>(awal?.id ?? null);
  const terkunci = !!docId;
  const revisi = awal?.status === "dikembalikan";

  const [layanan, setLayanan] = useState(layananAwal);
  const [jenisPengaju, setJenisPengaju] = useState<JenisPengaju>(awal?.jenis_pengaju ?? pilihanPengaju[0]);
  const isOrg = jenisPengaju === "organisasi";
  const [orgId, setOrgId] = useState(awal?.organisasi_id ?? orgs[0]?.id ?? "");
  const [kelompokNama, setKelompokNama] = useState(awal?.kelompok_nama ?? "");
  const [pembimbingNama, setPembimbingNama] = useState(awal?.pembimbing_nama ?? "");
  const [tujuanJenis, setTujuanJenis] = useState<JenisTujuan | "">(awal?.tujuan_jenis ?? "");
  const [tujuanOrgId, setTujuanOrgId] = useState(awal?.tujuan_organisasi_id ?? "");
  const [kelompok, setKelompok] = useState(awal?.jenis_kode === "SURAT-SBK" ? "SURAT-SBK" : "SURAT-NONSBK");
  const [jenisSuratKode, setJenisSuratKode] = useState(awal?.jenis_surat_kode ?? "");
  const [kegiatanId, setKegiatanId] = useState(awal?.kegiatan_id ?? "");
  const [baru, setBaru] = useState({ nama: "", mulai: "", selesai: "", tempat: "", didanai_siat: false, eksternal: false });
  const [indukId, setIndukId] = useState(awal?.induk_id ?? "");
  const [judul, setJudul] = useState(awal?.judul ?? "");
  const [tujuan, setTujuan] = useState(awal?.tujuan ?? "");
  const [tanggalPakai, setTanggalPakai] = useState(awal?.tanggal_pakai ?? "");
  const [gedung, setGedung] = useState(awal?.gedung ?? "");
  const [jumlah, setJumlah] = useState(awal?.jumlah ? String(awal.jumlah) : "");
  const [catatan, setCatatan] = useState(awal?.catatan_pengaju ?? "");
  const [fileUtama, setFileUtama] = useState<File | null>(null);
  const [lampiran, setLampiran] = useState<Record<string, File | null>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pesan, setPesan] = useState<string | null>(null);

  const jenisKode = layanan === "SURAT" ? kelompok : layanan;
  const j = jenis.find((x) => x.kode === jenisKode);
  const suratOpsi = jenisSurat.filter((s) => s.jenis_dokumen_kode === kelompok);
  const surat = jenisSurat.find((s) => s.kode === jenisSuratKode && s.jenis_dokumen_kode === kelompok);
  const kegiatanOrg = kegiatan.filter((k) => k.organisasi_id === orgId);
  const torOrg = tor.filter((t) => t.organisasi_id === orgId);
  const induk = torOrg.find((t) => t.id === indukId);
  const keg = kegiatan.find((k) => k.id === (layanan === "LPJ" ? induk?.kegiatan_id : kegiatanId));
  const org = orgs.find((o) => o.id === orgId);
  const namaKegiatan = isOrg ? (kegiatanId === "baru" ? baru.nama : keg?.nama) : undefined;
  const pemilik = isOrg ? org?.singkatan : jenisPengaju === "kelompok" ? kelompokNama.trim() || "Nama Kelompok" : [saya.npm, saya.nama].filter(Boolean).join(" ");
  const namaFile = `[${pemilik}] ${LABEL_FILE[jenisKode]}_${namaKegiatan || judul || (isOrg ? "Nama Kegiatan" : "Perihal")}`;
  // SBK letters always go to the Dean's office.
  const tujuanEfektif: JenisTujuan | "" = layanan !== "SURAT" ? "" : kelompok === "SURAT-SBK" ? "fakultas" : tujuanJenis;
  const fileAda = files.filter((f) => f.tahap === "draf");
  const lampiranAda = (n: string) => files.some((f) => f.tahap === "lampiran" && f.lampiran_jenis === n);

  // Client-side preview of the server's deadline rules (the server has the final say).
  const peringatan = useMemo(() => {
    const out: { level: "warn" | "error"; text: string }[] = [];
    const tgl = layanan === "SURAT" ? tanggalPakai || keg?.mulai : kegiatanId === "baru" ? baru.mulai : keg?.mulai;
    const rule = (surat && Object.keys(surat.tenggat).length ? surat.tenggat : j?.tenggat) as { min_hari_sebelum?: number; tolak?: boolean; konfirmasi_sbrt?: { hari: number[]; gedung: string[] } } | undefined;
    if (rule?.min_hari_sebelum && tgl && !revisi) {
      const sisa = selisihHari(tgl);
      if (sisa < rule.min_hari_sebelum) {
        out.push(rule.tolak
          ? { level: "error", text: `Paling lambat H-${rule.min_hari_sebelum}: tanggal ini tinggal ${sisa} hari lagi, jadi pengajuan akan ditolak.` }
          : { level: "warn", text: `Kurang dari H-${rule.min_hari_sebelum}: tetap bisa dikirim, tetapi ditandai terlambat dan tidak masuk publikasi bulanan.` });
      }
    }
    if (rule?.konfirmasi_sbrt && tgl) {
      const dow = new Date(`${tgl}T00:00:00Z`).getUTCDay();
      if (rule.konfirmasi_sbrt.hari.includes(dow)) out.push({ level: "warn", text: "Tanggal ini jatuh di akhir pekan, jadi SAK akan meminta konfirmasi ke SBRT sebelum surat dinomori." });
      if (gedung && rule.konfirmasi_sbrt.gedung.includes(gedung.trim().toUpperCase())) out.push({ level: "warn", text: `Gedung ${gedung.trim().toUpperCase()} perlu konfirmasi SBRT.` });
    }
    return out;
  }, [layanan, tanggalPakai, keg, kegiatanId, baru.mulai, surat, j, gedung, revisi]);

  async function simpan(kirim: boolean) {
    setError(null);
    setPesan(null);
    if (layanan === "SURAT" && !jenisSuratKode) return setError("Pilih jenis surat.");
    if (kirim && layanan === "SURAT" && !tujuan.trim()) return setError("Isi tujuan surat.");
    if (kirim && layanan === "SURAT" && !tujuanEfektif) return setError("Pilih kategori tujuan surat.");
    if (kirim && tujuanEfektif === "internal_bem" && !tujuanOrgId) return setError("Pilih departemen BEM yang dituju.");
    if (kirim && jenisPengaju === "kelompok" && (!kelompokNama.trim() || !pembimbingNama.trim())) return setError("Isi nama kelompok dan dokter pembimbing.");
    if (layanan === "LPJ" && !indukId) return setError("Pilih TOR terkait.");
    if (kegiatanId === "baru" && (!baru.nama.trim() || !baru.mulai || !baru.selesai)) return setError("Isi nama dan tanggal kegiatan baru.");

    try {
      setBusy("Menyimpan draf…");
      let kId: string | null = !isOrg ? null : layanan === "LPJ" ? induk?.kegiatan_id ?? null : kegiatanId || null;
      if (isOrg && kegiatanId === "baru") {
        const k = await buatKegiatan({ organisasi_id: orgId, ...baru, selesai: baru.selesai || baru.mulai });
        if (!k.ok) return setError(k.error);
        kId = k.data.id;
        setKegiatanId(kId);
      }

      const fallbackJudul = layanan === "LPJ" ? `LPJ ${induk?.judul ?? ""}` : layanan === "SERT" ? `Sertifikat ${namaKegiatan ?? ""}` : namaKegiatan ?? "";
      const data: Record<string, unknown> = {
        jenis_kode: jenisKode,
        jenis_surat_kode: layanan === "SURAT" ? jenisSuratKode : null,
        kegiatan_id: kId,
        induk_id: layanan === "LPJ" ? indukId : null,
        judul: judul.trim() || fallbackJudul.trim() || "Tanpa judul",
        tujuan: layanan === "SURAT" ? tujuan.trim() || null : null,
        tujuan_jenis: tujuanEfektif || null,
        tujuan_organisasi_id: tujuanEfektif === "internal_bem" ? tujuanOrgId || null : null,
        kelompok_nama: jenisPengaju === "kelompok" ? kelompokNama.trim() || null : null,
        pembimbing_nama: jenisPengaju === "kelompok" ? pembimbingNama.trim() || null : null,
        tanggal_pakai: layanan === "SURAT" && tanggalPakai ? tanggalPakai : null,
        gedung: layanan === "SURAT" && surat?.sarpras ? gedung : null,
        jumlah: layanan === "SERT" && jumlah ? Number(jumlah) : null,
        catatan_pengaju: catatan.trim() || null,
      };
      if (!docId) {
        data.jenis_pengaju = jenisPengaju;
        if (isOrg) data.organisasi_id = orgId;
      }
      const s = await simpanDokumen(docId, data);
      if (!s.ok) return setError(s.error);
      const id = s.data.id;
      if (!docId) {
        setDocId(id);
        // Keep the draft addressable; the form is not keyed, so it keeps its state.
        router.replace(`/persuratan/ajukan?id=${id}`, { scroll: false });
      }

      if (fileUtama) {
        setBusy(`Mengunggah ${fileUtama.name}…`);
        const u = await unggahDokumen(id, "draf", fileUtama);
        if (!u.ok) return setError(`Draf tersimpan, tetapi file gagal diunggah: ${u.error}`);
        setFileUtama(null);
      }
      for (const [nama, f] of Object.entries(lampiran)) {
        if (!f) continue;
        setBusy(`Mengunggah ${nama}…`);
        const u = await unggahDokumen(id, "lampiran", f, nama);
        if (!u.ok) return setError(`Draf tersimpan, tetapi ${nama} gagal diunggah: ${u.error}`);
      }
      setLampiran({});

      if (!kirim) {
        setPesan("Draf tersimpan.");
        router.refresh();
        return;
      }
      setBusy("Mengirim ke SAK…");
      const a = await ajukanDokumen(id);
      if (!a.ok) {
        router.refresh();
        return setError(a.error);
      }
      router.push(`/persuratan/dokumen/${id}`);
    } finally {
      setBusy(null);
    }
  }

  // Preview of _rantai_dokumen in SQL: every condition of a step must hold.
  const kegBaru = isOrg && kegiatanId === "baru";
  const kondisiOk = (k: string): boolean => {
    switch (k) {
      case "sarpras": return !!surat?.sarpras;
      case "kegiatan_eksternal": return !!(kegBaru ? baru.eksternal : isOrg && keg?.eksternal);
      case "didanai_siat": return !!(kegBaru ? baru.didanai_siat : isOrg && keg?.didanai_siat);
      case "pengaju_organisasi": return isOrg;
      case "pengaju_kelompok": return jenisPengaju === "kelompok";
      case "pengaju_perorangan": return jenisPengaju === "perorangan";
      case "punya_pembina": return isOrg && !!org?.pembina_id;
      case "tujuan_internal_bem": return tujuanEfektif === "internal_bem";
      case "tujuan_fakultas": return tujuanEfektif === "fakultas";
      case "tujuan_eksternal": return tujuanEfektif === "eksternal";
      default: return true;
    }
  };
  const langkah = (j?.rantai ?? []).filter((r) => (r.kondisi === undefined ? [] : Array.isArray(r.kondisi) ? r.kondisi : [r.kondisi]).every(kondisiOk));

  return (
    <div className="stack" style={{ gap: 28 }}>
      <div role="tablist" aria-label="Jenis layanan" className="chip-tabs" style={{ borderBottom: "1px solid var(--line)", paddingBottom: 16 }}>
        {LAYANAN.map((l) => (
          <button key={l.key} type="button" role="tab" className="chip" aria-selected={layanan === l.key} disabled={(terkunci || !isOrg) && layanan !== l.key}
            title={layanan === l.key ? undefined : terkunci ? "Layanan tidak bisa diganti setelah draf tersimpan." : !isOrg ? "Kelompok tutor dan perorangan hanya bisa mengajukan surat." : undefined}
            onClick={() => setLayanan(l.key)}>
            {l.label}
          </button>
        ))}
      </div>

      {revisi && <p className="alert warn">Dokumen ini dikembalikan untuk revisi. {j?.butuh_file !== false ? "Unggah file revisi, perbaiki isian bila perlu, lalu kirim ulang." : "Perbaiki isian, lalu kirim ulang."} Catatan pemeriksa ada di <a href={`/persuratan/dokumen/${awal!.id}`}>halaman dokumen</a>.</p>}

      <div className="split">
        <form className="main card stack" style={{ gap: 24, padding: 32 }} onSubmit={(e) => { e.preventDefault(); simpan(true); }}>
          <h2 className="h3">{LAYANAN.find((l) => l.key === layanan)?.label === "Surat" ? "Pengajuan surat" : LAYANAN.find((l) => l.key === layanan)?.label}</h2>

          {pilihanPengaju.length > 1 && (
            <fieldset style={{ margin: 0, padding: 0, border: "none" }} className="stack">
              <legend className="field" style={{ paddingBottom: 6 }}>Mengajukan sebagai</legend>
              <div className="form-grid" style={{ gap: 12 }}>
                {pilihanPengaju.map((p) => (
                  <label key={p} className="radio-card">
                    <input type="radio" name="jenis_pengaju" checked={jenisPengaju === p} disabled={(terkunci && jenisPengaju !== p) || (p !== "organisasi" && layanan !== "SURAT")}
                      onChange={() => { setJenisPengaju(p); if (p !== "organisasi") setLayanan("SURAT"); }} />
                    <span className="stack" style={{ gap: 2 }}><strong>{PENGAJU_LABEL[p]}</strong><span className="small muted">{PENGAJU_DESC[p]}</span></span>
                  </label>
                ))}
              </div>
              {layanan !== "SURAT" && <span className="small muted">Kelompok tutor dan perorangan hanya bisa mengajukan surat. Pilih layanan Surat untuk memakainya.</span>}
            </fieldset>
          )}

          {jenisPengaju === "kelompok" && (
            <div className="form-grid">
              <label className="field">Nama kelompok<input value={kelompokNama} onChange={(e) => setKelompokNama(e.target.value)} placeholder="Contoh: Tutor 8 Cardiovascular System" required /></label>
              <label className="field">Dokter pembimbing<input value={pembimbingNama} onChange={(e) => setPembimbingNama(e.target.value)} placeholder="Nama lengkap dan gelar" required />
                <span className="hint">Ikut menandatangani setelah surat dinomori.</span></label>
            </div>
          )}

          {isOrg && <div className="form-grid">
            <label className="field">
              Organisasi
              {orgs.length === 1 || terkunci ? <input readOnly value={org?.nama ?? ""} /> : (
                <select value={orgId} onChange={(e) => { setOrgId(e.target.value); setKegiatanId(""); setIndukId(""); }}>
                  {orgs.map((o) => <option key={o.id} value={o.id}>{o.nama}</option>)}
                </select>
              )}
            </label>
            {layanan === "LPJ" ? (
              <label className="field">
                TOR terkait
                <select value={indukId} onChange={(e) => setIndukId(e.target.value)} required>
                  <option value="">Pilih TOR</option>
                  {torOrg.map((t) => <option key={t.id} value={t.id}>{t.judul}{t.nomor ? ` · ${t.nomor}` : ""}</option>)}
                </select>
                {torOrg.length === 0 && <span className="hint">Belum ada TOR yang diajukan untuk organisasi ini.</span>}
              </label>
            ) : (
              <label className="field">
                Kegiatan terkait{layanan === "SURAT" && <span className="hint">Opsional untuk surat</span>}
                <select value={kegiatanId} onChange={(e) => setKegiatanId(e.target.value)}>
                  <option value="">{layanan === "SURAT" ? "Tanpa kegiatan" : "Pilih kegiatan"}</option>
                  {kegiatanOrg.map((k) => <option key={k.id} value={k.id}>{k.nama} · {tanggal(k.mulai)}</option>)}
                  <option value="baru">+ Kegiatan baru</option>
                </select>
              </label>
            )}
          </div>}

          {isOrg && kegiatanId === "baru" && layanan !== "LPJ" && (
            <fieldset className="card stack" style={{ gap: 16, margin: 0, background: "var(--paper)" }}>
              <legend className="eyebrow green" style={{ padding: "0 6px" }}>Kegiatan baru</legend>
              <label className="field">Nama kegiatan<input value={baru.nama} onChange={(e) => setBaru({ ...baru, nama: e.target.value })} required /></label>
              <div className="form-grid">
                <label className="field">Tanggal mulai<input type="date" value={baru.mulai} onChange={(e) => setBaru({ ...baru, mulai: e.target.value, selesai: baru.selesai || e.target.value })} required /></label>
                <label className="field">Tanggal selesai<input type="date" value={baru.selesai} min={baru.mulai} onChange={(e) => setBaru({ ...baru, selesai: e.target.value })} required /></label>
              </div>
              <label className="field">Tempat<input value={baru.tempat} onChange={(e) => setBaru({ ...baru, tempat: e.target.value })} /></label>
              <label className="check"><input type="checkbox" checked={baru.didanai_siat} onChange={(e) => setBaru({ ...baru, didanai_siat: e.target.checked })} />Didanai lewat SIAT Kemahasiswaan</label>
              <label className="check"><input type="checkbox" checked={baru.eksternal} onChange={(e) => setBaru({ ...baru, eksternal: e.target.checked })} />TOR diserahkan ke pihak eksternal (perlu TTD Dekan)</label>
            </fieldset>
          )}

          {layanan === "SURAT" && (
            <>
              <fieldset style={{ margin: 0, padding: 0, border: "none" }} className="stack">
                <legend className="field" style={{ paddingBottom: 6 }}>Kelompok surat</legend>
                <div className="form-grid" style={{ gap: 12 }}>
                  {[
                    { kode: "SURAT-SBK", nama: "Surat SBK", desc: "Untuk Dekan atau Wakil Dekan, lewat SBK." },
                    { kode: "SURAT-NONSBK", nama: "Surat Non-SBK", desc: "Peminjaman, undangan, permohonan dan lainnya." },
                  ].map((k) => (
                    <label key={k.kode} className="radio-card">
                      <input type="radio" name="kelompok" checked={kelompok === k.kode} disabled={terkunci && kelompok !== k.kode} onChange={() => { setKelompok(k.kode); setJenisSuratKode(""); }} />
                      <span className="stack" style={{ gap: 2 }}><strong>{k.nama}</strong><span className="small muted">{k.desc}</span></span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <div className="form-grid">
                <label className="field">
                  Jenis surat
                  <select value={jenisSuratKode} onChange={(e) => setJenisSuratKode(e.target.value)} required>
                    <option value="">Pilih jenis surat</option>
                    {suratOpsi.map((s) => <option key={s.kode} value={s.kode}>{s.nama}</option>)}
                  </select>
                  {suratOpsi.length === 0 && <span className="hint">SAK belum mengisi jenis surat untuk kelompok ini.</span>}
                </label>
                <label className="field">Tanggal dipakai / kegiatan<input type="date" value={tanggalPakai} onChange={(e) => setTanggalPakai(e.target.value)} required={!!surat?.sarpras} /></label>
              </div>
              {surat?.sarpras && <label className="field">Gedung<input value={gedung} onChange={(e) => setGedung(e.target.value)} placeholder="Contoh: C2" /></label>}
              {kelompok === "SURAT-NONSBK" ? (
                <fieldset style={{ margin: 0, padding: 0, border: "none" }} className="stack">
                  <legend className="field" style={{ paddingBottom: 6 }}>Surat ditujukan ke</legend>
                  <div className="form-grid" style={{ gap: 12 }}>
                    {TUJUAN_OPSI.map((t) => (
                      <label key={t.kode} className="radio-card">
                        <input type="radio" name="tujuan_jenis" checked={tujuanJenis === t.kode} onChange={() => setTujuanJenis(t.kode)} />
                        <span className="stack" style={{ gap: 2 }}><strong>{t.nama}</strong><span className="small muted">{t.desc}</span></span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              ) : <p className="small muted">Surat SBK ditujukan ke Dekan atau Wakil Dekan dan diserahkan lewat SBK.</p>}
              {tujuanEfektif === "internal_bem" && (
                <label className="field">
                  Departemen BEM yang dituju
                  <select value={tujuanOrgId} onChange={(e) => setTujuanOrgId(e.target.value)} required>
                    <option value="">Pilih departemen</option>
                    {tujuanOrgs.map((o) => <option key={o.id} value={o.id}>{o.nama}</option>)}
                  </select>
                  <span className="hint">Departemen ini menerima surat setelah ditandatangani Ketua BEM.</span>
                </label>
              )}
              <label className="field">Tujuan surat<input value={tujuan} onChange={(e) => setTujuan(e.target.value)} placeholder={tujuanEfektif === "internal_bem" ? "Contoh: Departemen Prestasi BEM Kema FK Unpad" : tujuanEfektif === "eksternal" ? "Contoh: dr. Nama, Sp.JP(K)" : "Contoh: Wakil Dekan Bidang Kemahasiswaan"} required />
                <span className="hint">Nama jabatan atau orang yang tertulis di surat.</span></label>
            </>
          )}

          {layanan === "SERT" && (
            <label className="field" style={{ maxWidth: 240 }}>Jumlah sertifikat<input type="number" min={1} inputMode="numeric" value={jumlah} onChange={(e) => setJumlah(e.target.value)} required /></label>
          )}

          <label className="field">
            Judul / perihal{isOrg && <span className="hint">Kosongkan untuk memakai nama kegiatan.</span>}
            <input value={judul} onChange={(e) => setJudul(e.target.value)} placeholder={namaKegiatan || "Contoh: Peminjaman Aula C2"} />
          </label>

          {peringatan.map((p) => (
            <p key={p.text} className={`alert ${p.level}`} role={p.level === "error" ? "alert" : undefined}>{p.text}</p>
          ))}

          {j?.butuh_file !== false && (
            <div className="stack" style={{ gap: 6 }}>
              <span className="field">File {LABEL_FILE[jenisKode]}{revisi ? " (revisi)" : ""}</span>
              {fileAda.length > 0 && (
                <div className="small muted">
                  Sudah diunggah:
                  <ul style={{ margin: "4px 0 0", paddingLeft: 18 }}>
                    {fileAda.map((f) => <li key={f.id}>{f.nama_asli} (v{f.versi}){f.bisaHapus && <HapusFile versiId={f.id} nama={f.nama_asli} />}</li>)}
                  </ul>
                  {revisi && "Unggah file revisi sebelum mengirim ulang."}
                </div>
              )}
              <label className="dropzone">
                <svg aria-hidden="true" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#004d18" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="M17 8l-5-5-5 5M12 3v12" /></svg>
                <strong>{fileUtama ? fileUtama.name : "Pilih file dari perangkat"}</strong>
                <span className="small muted">.docx, .pdf, .png, .jpg · maksimal 25 MB</span>
                <input type="file" accept={ACCEPT} onChange={(e) => setFileUtama(e.target.files?.[0] ?? null)} />
              </label>
              <a href="/persuratan#panduan" className="small" style={{ fontWeight: 700, padding: "6px 0" }}>Unduh format terbaru</a>
            </div>
          )}

          {(j?.lampiran_wajib ?? []).map((nama) => (
            <div key={nama} className="stack" style={{ gap: 4 }}>
              <label className="field">
                {nama}{lampiranAda(nama) && <span className="hint">Sudah diunggah. Pilih file lagi untuk mengganti.</span>}
                <PilihFile accept={ACCEPT} onChange={(e) => setLampiran({ ...lampiran, [nama]: e.target.files?.[0] ?? null })} />
              </label>
              {files.filter((f) => f.tahap === "lampiran" && f.lampiran_jenis === nama && f.bisaHapus).map((f) => (
                <span key={f.id} className="small muted">{f.nama_asli}<HapusFile versiId={f.id} nama={f.nama_asli} /></span>
              ))}
            </div>
          ))}

          <label className="field">
            Catatan untuk SAK <span className="hint">Opsional</span>
            <textarea rows={3} value={catatan} onChange={(e) => setCatatan(e.target.value)} />
          </label>

          {error && <p className="alert error" role="alert">{error}</p>}
          {pesan && <p className="alert ok" role="status">{pesan}</p>}

          <div className="row" style={{ gap: 12, justifyContent: "flex-end", paddingTop: 16, borderTop: "1px solid var(--line)" }}>
            {busy && <span className="small muted" role="status" style={{ marginRight: "auto" }}>{busy}</span>}
            <button type="button" className="btn ghost" aria-busy={!!busy} disabled={!!busy} onClick={() => simpan(false)}>Simpan draf</button>
            <button type="submit" className="btn" aria-busy={!!busy} disabled={!!busy || peringatan.some((p) => p.level === "error")}>{revisi ? "Kirim ulang ke SAK" : "Kirim ke SAK"}</button>
          </div>
        </form>

        <aside className="side">
          <div className="card stack" style={{ gap: 10 }}>
            <span className="eyebrow green">Nama file otomatis</span>
            <code style={{ fontFamily: "inherit", fontWeight: 600, padding: 12, borderRadius: 4, background: "var(--mint)", wordBreak: "break-word" }}>{namaFile}</code>
            <span className="small muted">Dibuat dari isian form. Nomor ditambahkan saat SAK menyetujui.</span>
          </div>
          <div className="card stack" style={{ gap: 14 }}>
            <span className="eyebrow green">Setelah dikirim</span>
            <ol style={{ margin: 0, padding: 0, listStyle: "none" }} className="stack">
              {langkah.map((l, i) => (
                <li key={`${l.label}-${i}`} className="row" style={{ gap: 12, alignItems: "flex-start", flexWrap: "nowrap", paddingBottom: 12 }}>
                  <span style={{ flex: "0 0 28px", height: 28, borderRadius: 14, background: "var(--mint)", color: "var(--green)", fontWeight: 800, fontSize: 13, display: "flex", alignItems: "center", justifyContent: "center" }}>{i + 1}</span>
                  <span className="stack" style={{ gap: 2, paddingTop: 3 }}><strong>{l.label}</strong><span className="small muted">{l.bukti ? "Minta tanda tangan pada file yang sudah dinomori, lalu unggah hasilnya di sini." : l.eksternal ? "Kamu kerjakan di luar website, lalu tandai di sini." : l.peran === "penerima" ? "Departemen tujuan menandai surat diterima." : l.tahap_unggah ? `Mengunggah ${UNGGAH_LABEL[l.tahap_unggah]}.` : "Memeriksa dan menyetujui."}</span></span>
                </li>
              ))}
            </ol>
            <span className="small muted">Kamu mendapat email setiap kali dokumen dinomori, dikembalikan, ditandatangani atau selesai.</span>
          </div>
        </aside>
      </div>
    </div>
  );
}
