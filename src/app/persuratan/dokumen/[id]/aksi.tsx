"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { HapusFile } from "@/components/hapus-file";
import { tahapUtama } from "@/lib/editor";
import { unggahDokumen } from "@/lib/upload-client";
import { aksiLangkah, batalkanDokumen, koreksiKlasifikasi, tandaiEksternal } from "../../actions";
import { PilihFile } from "@/components/pilih-file";

const ACCEPT = ".docx,.pdf,.png,.jpg,.jpeg";

/** Upload for a step. `samping`: another way to provide the file, shown beside the picker; `catatan`: a line under them. */
function UnggahTahap({ dokumenId, tahap, label, onDone, samping, catatan }: {
  dokumenId: string; tahap: string; label: string; onDone: () => void; samping?: ReactNode; catatan?: ReactNode;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [pilihan, setPilihan] = useState(0); // remounts the input so the same file can be picked again
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function unggah() {
    if (!file) return;
    setBusy(true);
    setError(null);
    const r = await unggahDokumen(dokumenId, tahap, file);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setFile(null);
    setPilihan((n) => n + 1);
    onDone();
  }
  return (
    <div className="stack" style={{ gap: 8 }}>
      <div className="stack" style={{ gap: 6 }}>
        <span style={{ fontSize: 14, fontWeight: 600 }}>{label}</span>
        <div className="row" style={{ gap: 10 }}>
          <PilihFile key={pilihan} accept={ACCEPT} aria-label={label} tampilkanNama={false} onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          {samping}
        </div>
        {catatan}
      </div>
      {file && <button type="button" className="btn ghost" aria-busy={busy} disabled={busy} onClick={unggah} style={{ alignSelf: "flex-start" }}>{busy ? "Mengunggah…" : `Unggah ${file.name}`}</button>}
      {error && <p className="alert error" role="alert">{error}</p>}
    </div>
  );
}

type FileSudah = { id: string; nama: string; bisaHapus: boolean; bisaBuka: boolean };

function DaftarFile({ dokumenId, files }: { dokumenId: string; files: FileSudah[] }) {
  return (
    <div className="small">
      Sudah diunggah:
      <ul style={{ margin: "4px 0 0", paddingLeft: 18 }}>
        {files.map((f) => (
          <li key={f.id}>
            {f.nama}
            {f.bisaBuka && <a href={`/persuratan/dokumen/${dokumenId}/buka/${f.id}`} style={{ fontWeight: 700, paddingLeft: 8 }}>Buka</a>}
            {f.bisaHapus && <HapusFile versiId={f.id} nama={f.nama} />}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function AksiLangkah(props: {
  dokumenId: string;
  langkahId: string;
  tahapUnggah: string | null;
  tahapLabel: string | null;
  butuhNomor: boolean;
  fileSudah: FileSudah[];
  terbaru: { id: string; versi: number } | null;
}) {
  const router = useRouter();
  const [catatan, setCatatan] = useState("");
  const [nomor, setNomor] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function jalankan(aksi: "setujui" | "kembalikan" | "tolak") {
    if (aksi === "tolak" && !confirm("Tolak dokumen ini? Dokumen yang ditolak tidak bisa diajukan ulang.")) return;
    setBusy(true);
    setError(null);
    const r = await aksiLangkah(props.langkahId, aksi, catatan, nomor);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    router.refresh();
  }

  const fileKurang = !!props.tahapUnggah && props.fileSudah.length === 0;
  const bisaEdit = !!props.terbaru && !!props.tahapUnggah && tahapUtama(props.tahapUnggah);
  return (
    <div className="card stack" style={{ gap: 14, marginTop: 8, background: "var(--paper)" }}>
      <span className="eyebrow green">Tindakanmu</span>
      {props.tahapUnggah && (
        <>
          {props.fileSudah.length > 0
            ? <DaftarFile dokumenId={props.dokumenId} files={props.fileSudah} />
            : <p className="small muted">Unggah {props.tahapLabel} sebelum menyetujui.</p>}
          <UnggahTahap
            dokumenId={props.dokumenId}
            tahap={props.tahapUnggah}
            label={`Unggah ${props.tahapLabel}`}
            onDone={() => router.refresh()}
            samping={bisaEdit && (
              <a href={`/persuratan/dokumen/${props.dokumenId}/buka/${props.terbaru!.id}`} className="btn ghost">
                <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" /></svg>
                Edit versi terbaru (v{props.terbaru!.versi}) di browser
              </a>
            )}
            catatan={bisaEdit && <span className="small muted">Hasil edit tersimpan sebagai {props.tahapLabel}.</span>}
          />
        </>
      )}
      {props.butuhNomor && (
        <label className="field">Nomor dokumen<input value={nomor} onChange={(e) => setNomor(e.target.value)} placeholder="Nomor sesuai pola SAK" /></label>
      )}
      <label className="field">
        Catatan<span className="hint">Wajib jika mengembalikan atau menolak.</span>
        <textarea rows={3} value={catatan} onChange={(e) => setCatatan(e.target.value)} />
      </label>
      {error && <p className="alert error" role="alert">{error}</p>}
      <div className="row" style={{ gap: 10 }}>
        <button type="button" className="btn" aria-busy={busy} disabled={busy || fileKurang || (props.butuhNomor && !nomor.trim())} onClick={() => jalankan("setujui")}>Setujui</button>
        <button type="button" className="btn ghost" aria-busy={busy} disabled={busy || !catatan.trim()} onClick={() => jalankan("kembalikan")}>Kembalikan untuk revisi</button>
        <button type="button" className="btn danger" aria-busy={busy} disabled={busy || !catatan.trim()} onClick={() => jalankan("tolak")}>Tolak</button>
      </div>
    </div>
  );
}

export function TandaiEksternal({ dokumenId, langkahId, bolehBukti, wajibBukti, buktiSudah }: { dokumenId: string; langkahId: string; bolehBukti: boolean; wajibBukti: boolean; buktiSudah: FileSudah[] }) {
  const router = useRouter();
  const [catatan, setCatatan] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function tandai() {
    setBusy(true);
    setError(null);
    const r = await tandaiEksternal(langkahId, catatan);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    router.refresh();
  }
  return (
    <div className="card stack" style={{ gap: 12, marginTop: 8, background: "var(--paper)" }}>
      {buktiSudah.length > 0 && <DaftarFile dokumenId={dokumenId} files={buktiSudah} />}
      {wajibBukti && buktiSudah.length === 0 && <p className="small muted">Unduh file yang sudah dinomori, minta tanda tangan, lalu unggah hasilnya di sini.</p>}
      {bolehBukti && <UnggahTahap dokumenId={dokumenId} tahap="bukti_eksternal" label={wajibBukti ? "File yang sudah ditandatangani (wajib)" : "Bukti (opsional)"} onDone={() => router.refresh()} />}
      <label className="field">Catatan <span className="hint">Opsional, misalnya kepada siapa diserahkan.</span><input value={catatan} onChange={(e) => setCatatan(e.target.value)} /></label>
      {error && <p className="alert error" role="alert">{error}</p>}
      <button type="button" className="btn" aria-busy={busy} disabled={busy || (wajibBukti && buktiSudah.length === 0)} onClick={tandai} style={{ alignSelf: "flex-start" }}>Tandai sudah dilakukan</button>
    </div>
  );
}

const TUJUAN = [
  { kode: "internal_bem", nama: "Internal BEM" },
  { kode: "fakultas", nama: "Fakultas" },
  { kode: "eksternal", nama: "Eksternal" },
];

/** SAK: fix a letter's type or recipient while checking it; the steps still waiting are rebuilt. */
export function KoreksiKlasifikasi({ dokumenId, jenisSurat, tujuanOrgs, awal }: {
  dokumenId: string;
  jenisSurat: { kode: string; jenis_dokumen_kode: string; nama: string }[];
  tujuanOrgs: { id: string; nama: string }[];
  awal: { jenis_surat_kode: string; tujuan_jenis: string; tujuan_organisasi_id: string; tujuan: string };
}) {
  const router = useRouter();
  const [buka, setBuka] = useState(false);
  const [f, setF] = useState(awal);
  const [catatan, setCatatan] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!buka) return <button type="button" className="btn ghost" style={{ alignSelf: "flex-start", marginTop: 8 }} onClick={() => setBuka(true)}>Koreksi jenis atau tujuan surat</button>;

  const sbk = jenisSurat.find((s) => s.kode === f.jenis_surat_kode)?.jenis_dokumen_kode === "SURAT-SBK";
  const tujuanJenis = sbk ? "fakultas" : f.tujuan_jenis;
  async function simpan() {
    setBusy(true);
    setError(null);
    const r = await koreksiKlasifikasi(dokumenId, {
      jenis_surat_kode: f.jenis_surat_kode, tujuan_jenis: tujuanJenis,
      tujuan_organisasi_id: tujuanJenis === "internal_bem" ? f.tujuan_organisasi_id || null : null, tujuan: f.tujuan,
    }, catatan);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setBuka(false);
    setCatatan("");
    router.refresh();
  }
  return (
    <div className="card stack" style={{ gap: 12, marginTop: 8, background: "var(--paper)" }}>
      <span className="eyebrow green">Koreksi klasifikasi</span>
      <p className="small muted">Pakai ini jika isi surat tidak sesuai jenis atau tujuan yang dipilih pengaju. Langkah berikutnya disusun ulang dan pengaju diberi tahu.</p>
      <label className="field">Jenis surat
        <select value={f.jenis_surat_kode} onChange={(e) => setF({ ...f, jenis_surat_kode: e.target.value })}>
          {["SURAT-SBK", "SURAT-NONSBK"].map((k) => (
            <optgroup key={k} label={k === "SURAT-SBK" ? "Surat SBK" : "Surat Non-SBK"}>
              {jenisSurat.filter((s) => s.jenis_dokumen_kode === k).map((s) => <option key={s.kode} value={s.kode}>{s.nama}</option>)}
            </optgroup>
          ))}
        </select>
      </label>
      <label className="field">Kategori tujuan
        <select value={tujuanJenis} disabled={sbk} onChange={(e) => setF({ ...f, tujuan_jenis: e.target.value })}>
          <option value="">Pilih kategori</option>
          {TUJUAN.map((t) => <option key={t.kode} value={t.kode}>{t.nama}</option>)}
        </select>
        {sbk && <span className="hint">Surat SBK selalu ke fakultas.</span>}
      </label>
      {tujuanJenis === "internal_bem" && (
        <label className="field">Departemen BEM
          <select value={f.tujuan_organisasi_id} onChange={(e) => setF({ ...f, tujuan_organisasi_id: e.target.value })}>
            <option value="">Pilih departemen</option>
            {tujuanOrgs.map((o) => <option key={o.id} value={o.id}>{o.nama}</option>)}
          </select>
        </label>
      )}
      <label className="field">Tujuan surat<input value={f.tujuan} onChange={(e) => setF({ ...f, tujuan: e.target.value })} /></label>
      <label className="field">Alasan koreksi<span className="hint">Dikirim ke pengaju.</span><input value={catatan} onChange={(e) => setCatatan(e.target.value)} /></label>
      {error && <p className="alert error" role="alert">{error}</p>}
      <div className="row" style={{ gap: 8 }}>
        <button type="button" className="btn" aria-busy={busy} disabled={busy || !catatan.trim() || !tujuanJenis} onClick={simpan}>Simpan koreksi</button>
        <button type="button" className="btn ghost" onClick={() => { setBuka(false); setF(awal); }}>Batal</button>
      </div>
    </div>
  );
}

export function Batalkan({ dokumenId }: { dokumenId: string }) {
  const router = useRouter();
  const [buka, setBuka] = useState(false);
  const [alasan, setAlasan] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!buka) return <button type="button" className="btn danger" onClick={() => setBuka(true)}>Batalkan pengajuan</button>;
  async function batal() {
    setBusy(true);
    setError(null);
    const r = await batalkanDokumen(dokumenId, alasan);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    router.refresh();
  }
  return (
    <div className="card stack" style={{ gap: 10, minWidth: 280 }}>
      <label className="field">Alasan pembatalan<input value={alasan} onChange={(e) => setAlasan(e.target.value)} autoFocus /></label>
      <p className="small muted">Nomor yang sudah keluar tetap tercatat dan tidak dipakai lagi.</p>
      {error && <p className="alert error" role="alert">{error}</p>}
      <div className="row" style={{ gap: 8 }}>
        <button type="button" className="btn danger" aria-busy={busy} disabled={busy || !alasan.trim()} onClick={batal}>Batalkan dokumen</button>
        <button type="button" className="btn ghost" onClick={() => setBuka(false)}>Tidak jadi</button>
      </div>
    </div>
  );
}
