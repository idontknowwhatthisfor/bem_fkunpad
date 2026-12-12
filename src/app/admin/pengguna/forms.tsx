"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { PERAN, PERAN_INFO, JENIS_ORG } from "@/lib/peran";
import { PERAN_LABEL } from "@/lib/label";
import { akhiriPeran, simpanOrganisasi, tambahPengguna, tambahPeran, ubahPengguna, type OrgInput } from "./actions";

type Org = { id: string; singkatan: string; nama: string };

function Pesan({ p }: { p: { ok: boolean; text: string } | null }) {
  if (!p) return null;
  return <p className={`alert ${p.ok ? "ok" : "error"}`} role={p.ok ? "status" : "alert"}>{p.text}</p>;
}

function PilihPeran({ peran, setPeran, orgId, setOrgId, orgs, kosong }: {
  peran: string; setPeran: (v: string) => void; orgId: string; setOrgId: (v: string) => void; orgs: Org[]; kosong?: string;
}) {
  return (
    <>
      <label className="field">
        Peran
        <select value={peran} onChange={(e) => setPeran(e.target.value)}>
          {kosong && <option value="">{kosong}</option>}
          {PERAN.map((p) => <option key={p} value={p}>{PERAN_LABEL[p]} — {PERAN_INFO[p]}</option>)}
        </select>
      </label>
      {peran === "pengaju" && (
        <label className="field">
          Organisasi
          <select value={orgId} onChange={(e) => setOrgId(e.target.value)} required>
            <option value="">Pilih organisasi</option>
            {orgs.map((o) => <option key={o.id} value={o.id}>{o.singkatan} · {o.nama}</option>)}
          </select>
          {orgs.length === 0 && <span className="hint">Belum ada organisasi. Tambahkan di halaman Organisasi.</span>}
        </label>
      )}
    </>
  );
}

export function TambahPengguna({ orgs }: { orgs: Org[] }) {
  const router = useRouter();
  const [buka, setBuka] = useState(false);
  const [f, setF] = useState({ email: "", nama: "", npm: "", telepon: "" });
  const [peran, setPeran] = useState("");
  const [orgId, setOrgId] = useState("");
  const [busy, setBusy] = useState(false);
  const [pesan, setPesan] = useState<{ ok: boolean; text: string } | null>(null);

  if (!buka) return <button type="button" className="btn" style={{ alignSelf: "flex-start" }} onClick={() => setBuka(true)}>+ Tambah pengguna</button>;

  async function simpan(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const r = await tambahPengguna({ ...f, peran: peran || undefined, organisasi_id: orgId || undefined });
    setBusy(false);
    if (!r.ok) return setPesan({ ok: false, text: r.error });
    router.push(`/admin/pengguna/${r.data.id}?baru=1`);
  }

  return (
    <form onSubmit={simpan} className="card stack" style={{ gap: 16, padding: 28 }}>
      <h2 className="h3">Tambah pengguna</h2>
      <p className="small muted">Pengguna masuk dengan akun Google yang emailnya sama persis. Untuk akun jabatan (misalnya sekretaris organisasi), pakai Gmail milik jabatan itu.</p>
      <div className="form-grid">
        <label className="field">Email Google *<input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required autoComplete="off" /></label>
        <label className="field">Nama *<input value={f.nama} onChange={(e) => setF({ ...f, nama: e.target.value })} required /></label>
        <label className="field">NPM<input value={f.npm} onChange={(e) => setF({ ...f, npm: e.target.value })} inputMode="numeric" /></label>
        <label className="field">Telepon<input value={f.telepon} onChange={(e) => setF({ ...f, telepon: e.target.value })} inputMode="tel" /></label>
      </div>
      <PilihPeran peran={peran} setPeran={setPeran} orgId={orgId} setOrgId={setOrgId} orgs={orgs} kosong="Tanpa peran dulu" />
      <Pesan p={pesan} />
      <div className="row" style={{ gap: 10 }}>
        <button className="btn" aria-busy={busy} disabled={busy}>{busy ? "Menyimpan…" : "Tambah"}</button>
        <button type="button" className="btn ghost" onClick={() => setBuka(false)}>Batal</button>
      </div>
    </form>
  );
}

export function UbahProfil({ id, awal }: { id: string; awal: { nama: string; npm: string | null; telepon: string | null; aktif: boolean } }) {
  const [f, setF] = useState({ nama: awal.nama, npm: awal.npm ?? "", telepon: awal.telepon ?? "", aktif: awal.aktif });
  const [busy, setBusy] = useState(false);
  const [pesan, setPesan] = useState<{ ok: boolean; text: string } | null>(null);
  async function simpan(e: React.FormEvent) {
    e.preventDefault();
    if (!f.aktif && awal.aktif && !confirm("Nonaktifkan akun ini? Ia tidak bisa masuk sampai diaktifkan lagi.")) return;
    setBusy(true);
    const r = await ubahPengguna(id, f);
    setBusy(false);
    setPesan(r.ok ? { ok: true, text: "Tersimpan." } : { ok: false, text: r.error });
  }
  return (
    <form onSubmit={simpan} className="card stack" style={{ gap: 16 }}>
      <h2 className="h3">Profil</h2>
      <div className="form-grid">
        <label className="field">Nama *<input value={f.nama} onChange={(e) => setF({ ...f, nama: e.target.value })} required /></label>
        <label className="field">NPM<input value={f.npm} onChange={(e) => setF({ ...f, npm: e.target.value })} /></label>
        <label className="field">Telepon<input value={f.telepon} onChange={(e) => setF({ ...f, telepon: e.target.value })} /></label>
      </div>
      <label className="check"><input type="checkbox" checked={f.aktif} onChange={(e) => setF({ ...f, aktif: e.target.checked })} />Akun aktif</label>
      <Pesan p={pesan} />
      <button className="btn" aria-busy={busy} disabled={busy} style={{ alignSelf: "flex-start" }}>{busy ? "Menyimpan…" : "Simpan profil"}</button>
    </form>
  );
}

export function TambahPeran({ penggunaId, orgs, hariIni }: { penggunaId: string; orgs: Org[]; hariIni: string }) {
  const [peran, setPeran] = useState("pengaju");
  const [orgId, setOrgId] = useState("");
  const [dari, setDari] = useState(hariIni);
  const [sampai, setSampai] = useState("");
  const [busy, setBusy] = useState(false);
  const [pesan, setPesan] = useState<{ ok: boolean; text: string } | null>(null);
  async function simpan(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const r = await tambahPeran({ pengguna_id: penggunaId, peran, organisasi_id: orgId || undefined, aktif_dari: dari, aktif_sampai: sampai || undefined });
    setBusy(false);
    setPesan(r.ok ? { ok: true, text: "Peran ditambahkan." } : { ok: false, text: r.error });
    if (r.ok) { setOrgId(""); setSampai(""); }
  }
  return (
    <form onSubmit={simpan} className="card stack" style={{ gap: 16 }}>
      <h2 className="h3">Tambah peran</h2>
      <PilihPeran peran={peran} setPeran={setPeran} orgId={orgId} setOrgId={setOrgId} orgs={orgs} />
      <div className="form-grid">
        <label className="field">Berlaku mulai<input type="date" value={dari} onChange={(e) => setDari(e.target.value)} required /></label>
        <label className="field">Berakhir <span className="hint">Kosongkan bila belum ditentukan, misalnya akhir periode kepengurusan.</span><input type="date" value={sampai} min={dari} onChange={(e) => setSampai(e.target.value)} /></label>
      </div>
      <Pesan p={pesan} />
      <button className="btn" aria-busy={busy} disabled={busy} style={{ alignSelf: "flex-start" }}>{busy ? "Menyimpan…" : "Tambah peran"}</button>
    </form>
  );
}

export function AkhiriPeran({ id, label }: { id: string; label: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function akhiri() {
    if (!confirm(`Akhiri peran ${label} mulai hari ini?`)) return;
    setBusy(true);
    const r = await akhiriPeran(id);
    setBusy(false);
    if (!r.ok) setError(r.error);
  }
  return (
    <span className="stack" style={{ gap: 4, alignItems: "flex-end" }}>
      <button type="button" className="link-btn" style={{ color: "var(--red)" }} disabled={busy} onClick={akhiri}>{busy ? "…" : "Akhiri"}</button>
      {error && <span className="small" role="alert" style={{ color: "var(--red)", maxWidth: 260, textAlign: "right" }}>{error}</span>}
    </span>
  );
}

type OrgRow = OrgInput & { id: string };

export function FormOrganisasi({ org, orgs, pembina, onSelesai }: {
  org: OrgRow | null; orgs: Org[]; pembina: { id: string; nama: string }[]; onSelesai: () => void;
}) {
  const router = useRouter();
  const [f, setF] = useState<OrgInput>(org ?? { nama: "", singkatan: "", jenis: "ukmf", induk_id: "", pembina_id: "", ditahan: false, ditahan_alasan: "", adalah_bem: false });
  const [busy, setBusy] = useState(false);
  const [pesan, setPesan] = useState<{ ok: boolean; text: string } | null>(null);
  async function simpan(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const r = await simpanOrganisasi(org?.id ?? null, f);
    setBusy(false);
    if (!r.ok) return setPesan({ ok: false, text: r.error });
    router.refresh();
    onSelesai();
  }
  return (
    <form onSubmit={simpan} className="card stack" style={{ gap: 16, padding: 28 }}>
      <h2 className="h3">{org ? `Ubah ${org.singkatan}` : "Tambah organisasi"}</h2>
      <div className="form-grid">
        <label className="field">Nama lengkap * <span className="hint">Tidak disingkat.</span><input value={f.nama} onChange={(e) => setF({ ...f, nama: e.target.value })} required /></label>
        <label className="field">Singkatan *<input value={f.singkatan} onChange={(e) => setF({ ...f, singkatan: e.target.value })} required /></label>
        <label className="field">Jenis
          <select value={f.jenis} onChange={(e) => setF({ ...f, jenis: e.target.value })}>
            {Object.entries(JENIS_ORG).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        <label className="field">Induk <span className="hint">Untuk seksi atau divisi.</span>
          <select value={f.induk_id ?? ""} onChange={(e) => setF({ ...f, induk_id: e.target.value })}>
            <option value="">Tanpa induk</option>
            {orgs.filter((o) => o.id !== org?.id).map((o) => <option key={o.id} value={o.id}>{o.singkatan}</option>)}
          </select>
        </label>
        <label className="field">Pembina
          <select value={f.pembina_id ?? ""} onChange={(e) => setF({ ...f, pembina_id: e.target.value })}>
            <option value="">Belum ditentukan</option>
            {pembina.map((p) => <option key={p.id} value={p.id}>{p.nama}</option>)}
          </select>
          {pembina.length === 0 && <span className="hint">Beri seseorang peran Pembina dulu di halaman Pengguna.</span>}
        </label>
      </div>
      <label className="check"><input type="checkbox" checked={f.adalah_bem} onChange={(e) => setF({ ...f, adalah_bem: e.target.checked })} />Ini BEM: menerima surat internal, bersama seksi atau divisi di bawahnya</label>
      <label className="check"><input type="checkbox" checked={f.ditahan} onChange={(e) => setF({ ...f, ditahan: e.target.checked })} />Tahan pengajuan baru (misalnya LPJ terlambat)</label>
      {f.ditahan && <label className="field">Alasan penahanan * <span className="hint">Ditampilkan ke pengaju saat mencoba mengajukan.</span><input value={f.ditahan_alasan ?? ""} onChange={(e) => setF({ ...f, ditahan_alasan: e.target.value })} required /></label>}
      <Pesan p={pesan} />
      <div className="row" style={{ gap: 10 }}>
        <button className="btn" aria-busy={busy} disabled={busy}>{busy ? "Menyimpan…" : "Simpan"}</button>
        <button type="button" className="btn ghost" onClick={onSelesai}>Batal</button>
      </div>
    </form>
  );
}

export function DaftarOrganisasi({ rows, orgs, pembina }: {
  rows: (OrgRow & { pembina_nama: string | null; induk_singkatan: string | null; akun: string[] })[];
  orgs: Org[];
  pembina: { id: string; nama: string }[];
}) {
  const [edit, setEdit] = useState<OrgRow | "baru" | null>(null);
  return (
    <div className="stack" style={{ gap: 20 }}>
      {edit ? (
        <FormOrganisasi key={edit === "baru" ? "baru" : edit.id} org={edit === "baru" ? null : edit} orgs={orgs} pembina={pembina} onSelesai={() => setEdit(null)} />
      ) : (
        <button type="button" className="btn" style={{ alignSelf: "flex-start" }} onClick={() => setEdit("baru")}>+ Tambah organisasi</button>
      )}
      <div className="table-wrap">
        <table className="doc-table">
          <thead><tr><th scope="col">ORGANISASI</th><th scope="col">JENIS</th><th scope="col">PEMBINA</th><th scope="col">AKUN PENGAJU</th><th scope="col"><span className="sr-only">Aksi</span></th></tr></thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={5} className="empty">Belum ada organisasi.</td></tr>}
            {rows.map((o) => (
              <tr key={o.id}>
                <th scope="row">
                  <div className="stack" style={{ gap: 2 }}>
                    <strong>{o.singkatan}{o.adalah_bem && <span className="badge green" style={{ marginLeft: 8 }}>BEM</span>}{o.ditahan && <span className="badge red" style={{ marginLeft: 8 }}>Ditahan</span>}</strong>
                    <span className="muted">{o.nama}{o.induk_singkatan ? ` · bagian dari ${o.induk_singkatan}` : ""}</span>
                    {o.ditahan && <span className="small" style={{ color: "var(--red)" }}>{o.ditahan_alasan}</span>}
                  </div>
                </th>
                <td>{JENIS_ORG[o.jenis as keyof typeof JENIS_ORG]}</td>
                <td className={o.pembina_nama ? "" : "muted"}>{o.pembina_nama ?? "Belum ada"}</td>
                <td className={o.akun.length ? "" : "muted"}>{o.akun.length ? o.akun.join(", ") : "Belum ada"}</td>
                <td className="right"><button type="button" className="link-btn" onClick={() => { setEdit(o); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Ubah</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
