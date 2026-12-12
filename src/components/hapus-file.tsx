"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { hapusFile } from "@/lib/upload-client";

/** "Hapus" next to an uploaded file. The server re-checks that it may still be deleted. */
export function HapusFile({ versiId, nama }: { versiId: string; nama: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function hapus() {
    if (!confirm(`Hapus ${nama}? File ini tidak bisa dikembalikan.`)) return;
    setBusy(true);
    setError(null);
    const r = await hapusFile(versiId);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    router.refresh();
  }
  return (
    <>
      <button type="button" className="link-btn" style={{ color: "var(--red)", padding: "0 0 0 8px" }} aria-label={`Hapus ${nama}`} aria-busy={busy} disabled={busy} onClick={hapus}>
        {busy ? "Menghapus…" : "Hapus"}
      </button>
      {error && <span className="small" role="alert" style={{ color: "var(--red)", display: "block" }}>{error}</span>}
    </>
  );
}
