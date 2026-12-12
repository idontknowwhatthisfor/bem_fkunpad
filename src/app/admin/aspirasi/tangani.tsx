"use client";

import { useState } from "react";
import { tanganiAspirasi } from "../actions";

const STATUS = [
  ["baru", "Baru"], ["ditinjau", "Ditinjau"], ["ditindaklanjuti", "Ditindaklanjuti"], ["selesai", "Selesai"], ["ditolak", "Tidak dapat ditindaklanjuti"],
];

export function Tangani({ id, status, tindakLanjut }: { id: string; status: string; tindakLanjut: string | null }) {
  const [s, setS] = useState(status);
  const [t, setT] = useState(tindakLanjut ?? "");
  const [busy, setBusy] = useState(false);
  const [pesan, setPesan] = useState<{ ok: boolean; text: string } | null>(null);
  async function simpan() {
    setBusy(true);
    const r = await tanganiAspirasi(id, s, t);
    setBusy(false);
    setPesan(r.ok ? { ok: true, text: "Tersimpan." } : { ok: false, text: r.error });
  }
  return (
    <div className="stack" style={{ gap: 10, paddingTop: 12, borderTop: "1px solid var(--line)" }}>
      <div className="form-grid">
        <label className="field">Status<select value={s} onChange={(e) => setS(e.target.value)}>{STATUS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
      </div>
      <label className="field">Tindak lanjut <span className="hint">Tampil di halaman status yang dilihat pengirim.</span><textarea rows={3} value={t} onChange={(e) => setT(e.target.value)} /></label>
      <div className="row" style={{ gap: 12 }}>
        <button type="button" className="btn" aria-busy={busy} disabled={busy} onClick={simpan}>{busy ? "Menyimpan…" : "Simpan"}</button>
        {pesan && <span className="small" role="status" style={{ color: pesan.ok ? "var(--green)" : "var(--red)" }}>{pesan.text}</span>}
      </div>
    </div>
  );
}
