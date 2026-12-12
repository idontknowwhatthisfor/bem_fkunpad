"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { rencanaImpor, type BarisImpor, type TemplateRow } from "@/lib/template-folder";
import { sha256Hex, unggahTemplate } from "@/lib/upload-client";
import { PilihFile } from "@/components/pilih-file";

const LABEL: Record<BarisImpor["status"], string> = { baru: "Baru", versi_baru: "Versi baru", sama: "Sama", lewati: "Dilewati" };
const BADGE: Record<BarisImpor["status"], string> = { baru: "green", versi_baru: "gold", sama: "grey", lewati: "grey" };
type Hasil = Record<number, { ok: boolean; error?: string }>;

/**
 * SAK picks the unzipped Drive download ("Download" on the Format Kesekretariatan folder, then extract).
 * Shows what will happen to every file, then uploads the new and changed ones one by one.
 */
export function TemplateImport({ templates }: { templates: TemplateRow[] }) {
  const router = useRouter();
  const [files, setFiles] = useState<File[]>([]);
  const [plan, setPlan] = useState<BarisImpor[] | null>(null);
  const [menyiapkan, setMenyiapkan] = useState(false);
  const [jalan, setJalan] = useState(false);
  const [hasil, setHasil] = useState<Hasil>({});

  async function pilih(list: FileList | null) {
    const picked = [...(list ?? [])];
    setPlan(null);
    setHasil({});
    setFiles(picked);
    if (!picked.length) return;
    setMenyiapkan(true);
    const withHash = await Promise.all(
      picked.map(async (f) => ({ path: f.webkitRelativePath || f.name, sha256: /\.(docx|pdf)$/i.test(f.name) ? await sha256Hex(f) : "" })),
    );
    setPlan(rencanaImpor(withHash, templates));
    setMenyiapkan(false);
  }

  const kirimkan = plan?.filter((p) => p.status === "baru" || p.status === "versi_baru") ?? [];
  const selesai = Object.keys(hasil).length;
  const gagal = Object.values(hasil).filter((h) => !h.ok).length;

  async function impor() {
    setJalan(true);
    for (const p of kirimkan) {
      if (hasil[p.index]?.ok) continue;
      const file = files[p.index];
      const r = await unggahTemplate(p.nama, file, { folder: p.folder, jenisKode: p.jenisKode, sha256: await sha256Hex(file) });
      setHasil((h) => ({ ...h, [p.index]: r.ok ? { ok: true } : { ok: false, error: r.error } }));
    }
    setJalan(false);
    router.refresh();
  }

  return (
    <div className="stack" style={{ gap: 14 }}>
      <p className="small muted" style={{ margin: 0 }}>
        Di Drive, unduh folder <strong>Format Kesekretariatan FK Unpad</strong>, ekstrak zip-nya, lalu pilih folder hasil ekstrak.
        Struktur folder dan nama file dipakai apa adanya. File yang isinya tidak berubah dilewati, jadi impor ulang aman.
      </p>
      <label className="field">
        Folder hasil ekstrak
        <PilihFile teks="Pilih folder" multiple disabled={jalan} onChange={(e) => pilih(e.target.files)} {...{ webkitdirectory: "", directory: "" }} />
      </label>
      {menyiapkan && <p role="status" className="small muted">Memeriksa {files.length} file…</p>}
      {plan && (
        <>
          <p role="status" className="small" style={{ margin: 0 }}>
            <strong>{plan.filter((p) => p.status === "baru").length}</strong> baru · <strong>{plan.filter((p) => p.status === "versi_baru").length}</strong> versi baru ·{" "}
            {plan.filter((p) => p.status === "sama").length} sama · {plan.filter((p) => p.status === "lewati").length} dilewati
          </p>
          <div className="table-wrap" style={{ maxHeight: 360, overflow: "auto" }}>
            <table className="tpl-impor">
              <thead><tr><th scope="col">Status</th><th scope="col">Folder</th><th scope="col">Nama template</th><th scope="col">Keterangan</th></tr></thead>
              <tbody>
                {plan.map((p) => {
                  const h = hasil[p.index];
                  return (
                    <tr key={p.index}>
                      <td><span className={`badge ${h ? (h.ok ? "mint" : "red") : BADGE[p.status]}`}>{h ? (h.ok ? "Terunggah" : "Gagal") : LABEL[p.status]}</span></td>
                      <td>{p.folder ?? <span className="muted">–</span>}</td>
                      <td>{p.nama}</td>
                      <td className="small muted">{h?.error ?? p.alasan ?? (p.jenisKode ? `Jenis ${p.jenisKode}` : "")}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {jalan && <p role="status" className="small">Mengunggah {selesai} dari {kirimkan.length}…</p>}
          {!jalan && selesai > 0 && (
            <p role="status" className={`alert ${gagal ? "error" : "ok"}`}>
              {gagal ? `${selesai - gagal} terunggah, ${gagal} gagal. Tekan Impor lagi untuk mencoba yang gagal.` : `${selesai} template terunggah.`}
            </p>
          )}
          <button className="btn" aria-busy={jalan} disabled={jalan || kirimkan.length === 0 || (selesai === kirimkan.length && gagal === 0)} onClick={impor}>
            {jalan ? "Mengimpor…" : `Impor ${kirimkan.length - (selesai - gagal)} file`}
          </button>
        </>
      )}
    </div>
  );
}
