"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { HapusFile } from "@/components/hapus-file";
import { tahapUtama } from "@/lib/editor";
import { unggahDokumen } from "@/lib/upload-client";
import { aksiLangkah, batalkanDokumen, tandaiEksternal } from "../../actions";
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

export function TandaiEksternal({ dokumenId, langkahId, bolehBukti, buktiSudah }: { dokumenId: string; langkahId: string; bolehBukti: boolean; buktiSudah: FileSudah[] }) {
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
      {bolehBukti && <UnggahTahap dokumenId={dokumenId} tahap="bukti_eksternal" label="Bukti (opsional)" onDone={() => router.refresh()} />}
      <label className="field">Catatan <span className="hint">Opsional, misalnya kepada siapa diserahkan.</span><input value={catatan} onChange={(e) => setCatatan(e.target.value)} /></label>
      {error && <p className="alert error" role="alert">{error}</p>}
      <button type="button" className="btn" aria-busy={busy} disabled={busy} onClick={tandai} style={{ alignSelf: "flex-start" }}>Tandai sudah dilakukan</button>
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
