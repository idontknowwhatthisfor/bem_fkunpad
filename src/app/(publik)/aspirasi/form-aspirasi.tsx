"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useActionState, useState } from "react";
import { kirimAspirasi, type HasilAspirasi } from "./actions";

const KATEGORI = ["Akademik", "Fasilitas", "Kesejahteraan", "Organisasi", "Lainnya"];

export function FormAspirasi() {
  const awal = useSearchParams().get("kategori");
  const [state, action, pending] = useActionState<HasilAspirasi | null, FormData>(kirimAspirasi, null);
  const [anonim, setAnonim] = useState(true);

  if (state?.ok) {
    return (
      <div className="card stack" style={{ gap: 14 }} role="status">
        <span className="eyebrow green">Terkirim</span>
        <h2 className="h3">Terima kasih, aspirasimu sudah kami terima.</h2>
        <p>Simpan kode ini untuk melihat status dan tindak lanjutnya:</p>
        <code style={{ fontFamily: "inherit", fontSize: 22, fontWeight: 800, letterSpacing: "0.05em", padding: "12px 16px", background: "var(--mint)", borderRadius: 8, alignSelf: "flex-start" }}>{state.kode}</code>
        <div className="row" style={{ gap: 12 }}>
          <Link href={`/aspirasi/lacak?kode=${state.kode}`} className="btn">Lihat status</Link>
          <button type="button" className="btn ghost" onClick={() => navigator.clipboard?.writeText(state.kode)}>Salin kode</button>
        </div>
      </div>
    );
  }

  return (
    <form action={action} className="card stack" style={{ gap: 20, padding: 32 }}>
      <label className="field">
        Kategori
        <select name="kategori" defaultValue={awal && KATEGORI.includes(awal) ? awal : ""} required>
          <option value="" disabled>Pilih kategori</option>
          {KATEGORI.map((k) => <option key={k}>{k}</option>)}
        </select>
      </label>
      <label className="field">
        Aspirasi atau keluhan
        <span className="hint">Ceritakan apa yang terjadi, di mana dan sejak kapan.</span>
        <textarea name="isi" rows={7} minLength={10} maxLength={5000} required />
      </label>
      <label className="check">
        <input type="checkbox" name="anonim" checked={anonim} onChange={(e) => setAnonim(e.target.checked)} />
        Kirim secara anonim
      </label>
      {anonim ? (
        <p className="small muted">Nama dan kontakmu tidak disimpan. Pantau tindak lanjutnya dengan kode yang muncul setelah mengirim.</p>
      ) : (
        <div className="form-grid">
          <label className="field">Nama<input name="nama" autoComplete="name" /></label>
          <label className="field">NPM <span className="hint">Opsional</span><input name="npm" inputMode="numeric" /></label>
          <label className="field">Kontak (WA / email)<input name="kontak" required /></label>
        </div>
      )}
      <label aria-hidden="true" style={{ position: "absolute", left: -9999, width: 1, height: 1, overflow: "hidden" }}>
        Situs <input name="situs" tabIndex={-1} autoComplete="off" />
      </label>
      {state && !state.ok && <p className="alert error" role="alert">{state.error}</p>}
      <button className="btn" aria-busy={pending} disabled={pending} style={{ alignSelf: "flex-start" }}>{pending ? "Mengirim…" : "Kirim aspirasi"}</button>
    </form>
  );
}
