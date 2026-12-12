"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { daftarFolder, type TemplateRow } from "@/lib/template-folder";
import { sha256Hex, unggahTemplate } from "@/lib/upload-client";
import { PilihFile } from "@/components/pilih-file";

const BARU = "__baru__";

/** One file: a new version of an existing template, or a new template in a folder. */
export function TemplateUpload({ templates }: { templates: TemplateRow[] }) {
  const router = useRouter();
  const folders = useMemo(() => daftarFolder(templates), [templates]);
  const [folder, setFolder] = useState(folders[0] ?? "");
  const [folderBaru, setFolderBaru] = useState("");
  const [nama, setNama] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [pesan, setPesan] = useState<{ ok: boolean; text: string } | null>(null);

  const f = folder === BARU ? folderBaru.trim() : folder;
  const namaDiFolder = templates.filter((t) => (t.folder ?? "") === f).map((t) => t.nama);
  const n = nama.trim();
  const ada = templates.find((t) => t.nama === n);

  async function kirim(e: React.FormEvent) {
    e.preventDefault();
    if (!n || !file) return setPesan({ ok: false, text: "Isi nama template dan pilih file." });
    setBusy(true);
    setPesan(null);
    const r = await unggahTemplate(n, file, { folder: f || null, sha256: await sha256Hex(file) });
    setBusy(false);
    if (!r.ok) return setPesan({ ok: false, text: r.error });
    setPesan({ ok: true, text: ada ? `${n} versi ${ada.versi + 1} tersimpan. Versi lama tetap ada.` : `${n} tersimpan.` });
    setFile(null);
    setNama("");
    (e.target as HTMLFormElement).reset();
    router.refresh();
  }

  return (
    <form onSubmit={kirim} className="stack" style={{ gap: 14 }}>
      <label className="field">
        Folder
        <select value={folder} onChange={(e) => setFolder(e.target.value)}>
          <option value="">(Tanpa folder)</option>
          {folders.map((p) => <option key={p} value={p}>{p}</option>)}
          <option value={BARU}>Folder baru…</option>
        </select>
      </label>
      {folder === BARU && (
        <label className="field">
          Nama folder baru
          <input value={folderBaru} onChange={(e) => setFolderBaru(e.target.value)} placeholder="Format Surat / Kegiatan Akademik" />
          <span className="hint">Pakai &quot; / &quot; untuk subfolder, sama seperti di Drive.</span>
        </label>
      )}
      <label className="field">
        Nama template
        <input list="tpl-nama" value={nama} onChange={(e) => setNama(e.target.value)} placeholder="Sama persis dengan nama file di Drive" />
        <datalist id="tpl-nama">{namaDiFolder.map((x) => <option key={x} value={x} />)}</datalist>
        <span className="hint">
          {ada ? `Sudah ada (versi ${ada.versi}${ada.folder ? `, ${ada.folder}` : ""}): file ini jadi versi baru.` : "Nama baru: template baru dibuat."}
        </span>
      </label>
      <label className="field">
        File
        <PilihFile accept=".docx,.pdf" onChange={(e) => {
          const x = e.target.files?.[0] ?? null;
          setFile(x);
          if (x && !nama) setNama(x.name.replace(/\.[^.]+$/, ""));
        }} />
      </label>
      {pesan && <p role="status" className={`alert ${pesan.ok ? "ok" : "error"}`}>{pesan.text}</p>}
      <button className="btn" aria-busy={busy} disabled={busy}>{busy ? "Mengunggah…" : "Unggah"}</button>
    </form>
  );
}
