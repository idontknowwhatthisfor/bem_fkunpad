"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { unggahTemplate } from "@/lib/upload-client";

const NAMA = [
  "Format TOR", "Format Surat", "Format LPJ", "Format Notula Rapat",
  "Formulir Kesediaan Membuat LPJ", "Formulir Tanda Terima TOR", "Form Tanda Terima LPJ",
];

export function TemplateUpload() {
  const router = useRouter();
  const [nama, setNama] = useState(NAMA[0]);
  const [lain, setLain] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [pesan, setPesan] = useState<{ ok: boolean; text: string } | null>(null);

  async function kirim(e: React.FormEvent) {
    e.preventDefault();
    const n = nama === "lain" ? lain.trim() : nama;
    if (!n || !file) return setPesan({ ok: false, text: "Pilih nama template dan file." });
    setBusy(true);
    setPesan(null);
    const r = await unggahTemplate(n, file);
    setBusy(false);
    if (!r.ok) return setPesan({ ok: false, text: r.error });
    setPesan({ ok: true, text: `${n} versi baru tersimpan. Versi lama tetap ada.` });
    setFile(null);
    (e.target as HTMLFormElement).reset();
    router.refresh();
  }

  return (
    <form onSubmit={kirim} className="card stack" style={{ gap: 14 }}>
      <span className="eyebrow green">Unggah versi template (SAK)</span>
      <label className="field">
        Nama template
        <select value={nama} onChange={(e) => setNama(e.target.value)}>
          {NAMA.map((n) => <option key={n}>{n}</option>)}
          <option value="lain">Lainnya…</option>
        </select>
      </label>
      {nama === "lain" && (
        <label className="field">Nama template baru<input value={lain} onChange={(e) => setLain(e.target.value)} /></label>
      )}
      <label className="field">
        File
        <input type="file" accept=".docx,.pdf" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
      </label>
      {pesan && <p role="status" className={`alert ${pesan.ok ? "ok" : "error"}`}>{pesan.text}</p>}
      <button className="btn" disabled={busy}>{busy ? "Mengunggah…" : "Unggah"}</button>
    </form>
  );
}
