import { io } from "next/cache";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { alamatEditor, bisaDibuka, calonTahap, pilihTahap } from "@/lib/editor";
import { TAHAP_LABEL } from "@/lib/label";
import { getMe } from "@/lib/persuratan";
import { createClient } from "@/lib/supabase/server";
import { EditorFile } from "./editor-file";

const UUID = /^[0-9a-f-]{36}$/i;

export default function BukaFilePage({ params }: PageProps<"/persuratan/dokumen/[id]/buka/[versiId]">) {
  return (
    <main className="container stack" style={{ paddingTop: 24, paddingBottom: 24, gap: 16 }}>
      <Suspense fallback={<p className="muted">Memuat file…</p>}>
        <Buka params={params} />
      </Suspense>
    </main>
  );
}

async function Buka({ params }: { params: PageProps<"/persuratan/dokumen/[id]/buka/[versiId]">["params"] }) {
  await io(); // request-time render: the Supabase client reads the session
  const { id, versiId } = await params;
  if (!UUID.test(id) || !UUID.test(versiId)) notFound();
  const supabase = await createClient();
  const me = await getMe(supabase);
  if (!me) redirect("/belum-terdaftar");

  // RLS: rows come back only if the caller may see this document.
  const [{ data: dok }, { data: file }] = await Promise.all([
    supabase.from("dokumen").select("id, judul, putaran").eq("id", id).maybeSingle(),
    supabase.from("versi_file").select("id, versi, tahap, nama_asli").eq("id", versiId).eq("dokumen_id", id).maybeSingle(),
  ]);
  if (!dok || !file) notFound();
  if (!bisaDibuka(file.nama_asli)) redirect(`/api/files/${file.id}`);

  // Editing follows the upload rules: the edit is saved as a new version under the first stage
  // this user may upload (the database checks the same rule again when the file is registered).
  let tahap = null;
  if (file.tahap !== "lampiran" && file.tahap !== "bukti_eksternal") {
    const { data: aktif } = await supabase
      .from("langkah_persetujuan")
      .select("tahap_unggah")
      .eq("dokumen_id", id)
      .eq("putaran", dok.putaran)
      .eq("status", "aktif")
      .maybeSingle();
    tahap = await pilihTahap(calonTahap(aktif?.tahap_unggah ?? null), async (t) => {
      const { data } = await supabase.rpc("boleh_unggah", { p_dokumen: id, p_tahap: t });
      return data === true;
    });
  }

  return (
    <>
      <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-end", gap: 16 }}>
        <div className="stack" style={{ gap: 6, minWidth: 0 }}>
          <span className="small muted">
            <Link href="/persuratan">Persuratan</Link> / <Link href={`/persuratan/dokumen/${id}`}>{dok.judul}</Link> / v{file.versi}
          </span>
          <strong style={{ fontSize: 18, wordBreak: "break-word" }}>{file.nama_asli}</strong>
          <span className="small muted">
            {tahap
              ? `Ketuk Edit untuk mengubah. Hasilnya disimpan sebagai versi baru (${TAHAP_LABEL[tahap]}); versi ini tetap ada.`
              : "Hanya bisa dilihat. Mengedit mengikuti aturan unggah pada tahap dokumen ini."}
          </span>
        </div>
        <a href={`/api/files/${file.id}?unduh=1`} className="btn">Unduh</a>
      </div>
      <EditorFile
        src={alamatEditor({ src: `/api/files/${file.id}`, nama: file.nama_asli, bolehEdit: !!tahap, penulis: me.nama })}
        dokumenId={id}
        tahap={tahap}
        namaFile={file.nama_asli}
      />
    </>
  );
}
