"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Field, Skema } from "@/lib/konten-skema";
import { unggahFile } from "@/lib/upload-client";
import { hapusBaris, simpanBaris } from "../actions";
import { PilihFile } from "@/components/pilih-file";

type Row = Record<string, unknown> & { id: string };

// datetime-local value in WIB from an ISO timestamp.
const keWib = (iso: unknown) => {
  if (typeof iso !== "string") return "";
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
};

function nilaiAwal(fields: Field[], row: Row | null): Record<string, string | boolean> {
  const out: Record<string, string | boolean> = {};
  for (const f of fields) {
    const v = row?.[f.name];
    if (f.type === "checkbox") out[f.name] = f.name === "terbit" && row && "terbit_at" in row ? !!row.terbit_at : row ? !!v : true;
    else if (f.type === "datetime") out[f.name] = keWib(v);
    else if (f.type === "lines") out[f.name] = Array.isArray(v) ? v.join("\n") : "";
    else out[f.name] = v == null ? "" : String(v);
  }
  return out;
}

function Gambar({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function pilih(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError(null);
    let key = "";
    const r = await unggahFile({
      file,
      presign: async (mime) => {
        const res = await fetch("/api/media/upload-url", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ nama: file.name, mime, ukuran: file.size }) });
        key = (await res.clone().json().catch(() => ({}))).key ?? "";
        return res;
      },
      register: async () => new Response("{}", { status: 200 }),
    });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    onChange(key);
  }
  return (
    <div className="stack" style={{ gap: 8 }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {value && <img src={`/media/${value}`} alt="" style={{ width: 160, height: 110, objectFit: "cover", borderRadius: 8, background: "var(--mint)" }} />}
      <div className="row" style={{ gap: 10 }}>
        <PilihFile teks="Pilih gambar" accept=".jpg,.jpeg,.png" onChange={(e) => pilih(e.target.files?.[0])} disabled={busy} />
        {value && <button type="button" className="link-btn" onClick={() => onChange("")}>Hapus gambar</button>}
      </div>
      {busy && <span className="small muted">Mengunggah…</span>}
      {error && <span className="small" style={{ color: "var(--red)" }}>{error}</span>}
    </div>
  );
}

export function KelolaDaftar({ tabel, skema, rows, ringkas }: { tabel: string; skema: Skema; rows: Row[]; ringkas: Record<string, string> }) {
  const router = useRouter();
  const tunggal = !!skema.tunggal;
  const [editId, setEditId] = useState<string | null | "baru">(tunggal ? rows[0]?.id ?? "baru" : null);
  const [nilai, setNilai] = useState(() => nilaiAwal(skema.fields, tunggal ? rows[0] ?? null : null));
  const [busy, setBusy] = useState(false);
  const [pesan, setPesan] = useState<{ ok: boolean; text: string } | null>(null);

  function buka(row: Row | null) {
    setEditId(row?.id ?? "baru");
    setNilai(nilaiAwal(skema.fields, row));
    setPesan(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function simpan(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const r = await simpanBaris(tabel, editId === "baru" ? null : editId, nilai);
    setBusy(false);
    if (!r.ok) return setPesan({ ok: false, text: r.error });
    setPesan({ ok: true, text: "Tersimpan. Situs publik sudah diperbarui." });
    if (!tunggal) setEditId(null);
    else setEditId(r.id);
    router.refresh();
  }

  async function hapus(row: Row) {
    if (!confirm(`Hapus "${ringkas[row.id]}"?`)) return;
    const r = await hapusBaris(tabel, row.id);
    if (!r.ok) return setPesan({ ok: false, text: r.error });
    if (editId === row.id) setEditId(null);
    router.refresh();
  }

  return (
    <div className="stack" style={{ gap: 24 }}>
      {pesan && <p className={`alert ${pesan.ok ? "ok" : "error"}`} role="status">{pesan.text}</p>}
      {editId ? (
        <form onSubmit={simpan} className="card stack" style={{ gap: 18, padding: 28 }}>
          <h2 className="h3">{tunggal ? skema.judul : editId === "baru" ? `Tambah ${skema.judul.toLowerCase()}` : `Ubah ${skema.judul.toLowerCase()}`}</h2>
          {skema.fields.map((f) => (
            <div key={f.name} className="field">
              {f.type === "checkbox" ? (
                <label className="check"><input type="checkbox" checked={!!nilai[f.name]} onChange={(e) => setNilai({ ...nilai, [f.name]: e.target.checked })} />{f.label}</label>
              ) : (
                <label className="field">
                  {f.label}{f.required && " *"}
                  {f.hint && <span className="hint">{f.hint}</span>}
                  {f.type === "textarea" || f.type === "lines" ? (
                    <textarea rows={f.rows ?? 3} value={String(nilai[f.name] ?? "")} onChange={(e) => setNilai({ ...nilai, [f.name]: e.target.value })} required={f.required} />
                  ) : f.type === "image" ? null : (
                    <input
                      type={f.type === "datetime" ? "datetime-local" : f.type === "number" ? "number" : "text"}
                      value={String(nilai[f.name] ?? "")}
                      onChange={(e) => setNilai({ ...nilai, [f.name]: e.target.value })}
                      required={f.required}
                    />
                  )}
                </label>
              )}
              {f.type === "image" && <Gambar value={String(nilai[f.name] ?? "")} onChange={(v) => setNilai({ ...nilai, [f.name]: v })} />}
              {f.type === "checkbox" && f.hint && <span className="hint">{f.hint}</span>}
            </div>
          ))}
          <div className="row" style={{ gap: 10 }}>
            <button className="btn" aria-busy={busy} disabled={busy}>{busy ? "Menyimpan…" : "Simpan"}</button>
            {!tunggal && <button type="button" className="btn ghost" onClick={() => setEditId(null)}>Batal</button>}
          </div>
        </form>
      ) : (
        <button type="button" className="btn" style={{ alignSelf: "flex-start" }} onClick={() => buka(null)}>+ Tambah {skema.judul.toLowerCase()}</button>
      )}

      {!tunggal && (
        <div className="card" style={{ padding: 0 }}>
          {rows.length === 0 && <p className="empty">Belum ada data.</p>}
          {rows.map((r, i) => (
            <div key={r.id} className="row" style={{ gap: 16, padding: "16px 22px", borderTop: i ? "1px solid var(--line)" : "none", justifyContent: "space-between" }}>
              <span style={{ minWidth: 0, flex: "1 1 300px" }}>{ringkas[r.id]}</span>
              <span className="row" style={{ gap: 16 }}>
                <button type="button" className="link-btn" onClick={() => buka(r)}>Ubah</button>
                <button type="button" className="link-btn" style={{ color: "var(--red)" }} onClick={() => hapus(r)}>Hapus</button>
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
