"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { bisaDibuka } from "@/lib/editor";
import { cocok, pohon, type Folder, type TemplateRow } from "@/lib/template-folder";

const fmt = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta" });

function Ikon({ folder }: { folder?: boolean }) {
  return folder ? (
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#004d18" strokeWidth="2" strokeLinejoin="round"><path d="M3 6a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /></svg>
  ) : (
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#004d18" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6M12 18v-6M9 15l3 3 3-3" /></svg>
  );
}

/** A template: its name opens it (view only) when the viewer can show it; Unduh downloads it. */
function Berkas({ t, path }: { t: TemplateRow; path?: boolean }) {
  const isi = (
    <>
      <Ikon />
      <span className="stack" style={{ gap: 2, minWidth: 0 }}>
        <strong className="tpl-nama">{t.nama}</strong>
        <span className="small muted">
          {path && t.folder ? `${t.folder} · ` : ""}Versi {t.versi} · {fmt.format(new Date(t.created_at))}
        </span>
      </span>
    </>
  );
  const unduh = `/api/templates/${t.id}`;
  return (
    <li className="tpl-row">
      {bisaDibuka(`x.${t.ext ?? ""}`)
        ? <Link href={`/persuratan/template/${t.id}`} className="tpl-buka" title="Lihat template">{isi}</Link>
        : <a href={unduh} className="tpl-buka">{isi}</a>}
      <a href={unduh} className="small tpl-unduh" aria-label={`Unduh ${t.nama}`}>Unduh</a>
    </li>
  );
}

function SubFolder({ f }: { f: Folder }) {
  return (
    <li>
      <details className="tpl-folder">
        <summary><Ikon folder /><strong>{f.nama}</strong><span className="small muted">{f.jumlah}</span></summary>
        <Isi f={f} />
      </details>
    </li>
  );
}

function Isi({ f }: { f: Folder }) {
  return (
    <ul className="tpl-list">
      {f.folders.map((sub) => <SubFolder key={sub.path} f={sub} />)}
      {f.files.map((t) => <Berkas key={t.id} t={t} />)}
    </ul>
  );
}

/** The Sekretariat Drive layout, with one search box across every folder. */
export function TemplateBrowser({ templates }: { templates: TemplateRow[] }) {
  const [q, setQ] = useState("");
  const tree = useMemo(() => pohon(templates), [templates]);
  const hasil = useMemo(
    () => (q.trim() ? templates.filter((t) => cocok(t, q)).sort((a, b) => (a.folder ?? "").localeCompare(b.folder ?? "") || a.nama.localeCompare(b.nama)) : null),
    [q, templates],
  );

  if (templates.length === 0) return <p className="muted">Belum ada template. SAK bisa mengunggah atau mengimpor folder Drive di bawah.</p>;

  return (
    <div className="stack" style={{ gap: 14 }}>
      <label className="field">
        <span className="sr-only">Cari template</span>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Cari di ${templates.length} template, mis. "dispensasi" atau "kegiatan akademik"`} />
      </label>
      {hasil ? (
        <div className="stack" style={{ gap: 8 }}>
          <span role="status" className="small muted">{hasil.length ? `${hasil.length} template cocok` : "Tidak ada template yang cocok."}</span>
          <ul className="tpl-list card tight">{hasil.map((t) => <Berkas key={t.id} t={t} path />)}</ul>
        </div>
      ) : (
        <div className="card tight"><Isi f={tree} /></div>
      )}
    </div>
  );
}
