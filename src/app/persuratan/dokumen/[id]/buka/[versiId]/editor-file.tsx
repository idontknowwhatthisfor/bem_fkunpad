"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { MIME_BY_EXT, type Ext } from "@/lib/files";
import { unggahDokumen } from "@/lib/upload-client";

type Pesan =
  | { type: "officeeditor:ready" }
  | { type: "officeeditor:dirty"; dirty: boolean }
  | { type: "officeeditor:save"; name: string; bytes: Uint8Array };

/**
 * The PDF/Word viewer and editor (public/office) in a frame on this site. Its Save button sends
 * the edited file here; it is uploaded as a new version, exactly like a file picked by hand.
 */
export function EditorFile(props: { src: string; dokumenId: string; tahap: string | null; namaFile: string }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const router = useRouter();
  const [dirty, setDirty] = useState(false);
  const [tersimpan, setTersimpan] = useState(0);

  useEffect(() => {
    const balas = (ok: boolean, error?: string) =>
      frame.current?.contentWindow?.postMessage({ type: "officeeditor:saved", ok, error }, location.origin);

    async function onMessage(e: MessageEvent<Pesan>) {
      if (e.origin !== location.origin || e.source !== frame.current?.contentWindow) return;
      const m = e.data;
      if (m?.type === "officeeditor:dirty") setDirty(m.dirty);
      if (m?.type !== "officeeditor:save") return;
      if (!props.tahap) return balas(false, "Kamu tidak bisa menyimpan file pada tahap ini.");
      const ext = props.namaFile.toLowerCase().split(".").pop() as Ext;
      const file = new File([m.bytes as BlobPart], props.namaFile, { type: MIME_BY_EXT[ext] });
      const r = await unggahDokumen(props.dokumenId, props.tahap, file, undefined, "Diedit di browser");
      balas(r.ok, r.ok ? undefined : r.error);
      if (r.ok) {
        setTersimpan((n) => n + 1);
        router.refresh();
      }
    }
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [props.dokumenId, props.tahap, props.namaFile, router]);

  // Unsaved edits: warn before the tab is closed or reloaded.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  return (
    <>
      {tersimpan > 0 && (
        <p className="alert" role="status">
          Tersimpan sebagai versi baru. <Link href={`/persuratan/dokumen/${props.dokumenId}`}>Kembali ke dokumen</Link>
        </p>
      )}
      <iframe
        ref={frame}
        src={props.src}
        title={`Pratinjau ${props.namaFile}`}
        style={{ width: "100%", height: "calc(100vh - 160px)", minHeight: 520, border: "1px solid var(--line)", borderRadius: 12, background: "#f1f1f1" }}
      />
    </>
  );
}
