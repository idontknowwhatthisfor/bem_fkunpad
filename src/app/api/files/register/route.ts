import { NextResponse, type NextRequest } from "next/server";
import { checkUpload, isSha256, isTahap, isUuid } from "@/lib/files";
import { deleteObject, headObject } from "@/lib/r2";
import { httpStatusFor } from "@/lib/supabase/errors";
import { createClient } from "@/lib/supabase/server";

// POST { dokumenId, tahap, key, nama, lampiranJenis?, catatan?, sha256? } after the browser PUT succeeded.
// sha256 comes from the browser and only feeds the "same file as another document" warning.
export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  if (!body || !isUuid(body.dokumenId) || !isTahap(body.tahap) || typeof body.key !== "string" || !body.key.startsWith("dok/")) {
    return NextResponse.json({ error: "Permintaan tidak valid." }, { status: 400 });
  }

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) return NextResponse.json({ error: "Belum masuk." }, { status: 401 });

  // Trust what R2 actually stored, not what the client says.
  const head = await headObject(body.key);
  if (!head) return NextResponse.json({ error: "File belum terunggah." }, { status: 400 });
  const check = checkUpload(body.nama, head.mime, head.size);
  if (!check.ok) {
    await deleteObject(body.key).catch(() => {});
    return NextResponse.json({ error: check.error }, { status: 400 });
  }

  const { data, error } = await supabase.rpc("daftarkan_file", {
    p_dokumen: body.dokumenId,
    p_tahap: body.tahap,
    p_r2_key: body.key,
    p_nama_asli: body.nama,
    p_mime: check.mime,
    p_ukuran: head.size,
    p_lampiran_jenis: typeof body.lampiranJenis === "string" ? body.lampiranJenis : null,
    p_catatan: typeof body.catatan === "string" ? body.catatan : null,
    p_sha256: isSha256(body.sha256) ? body.sha256 : null,
  });
  if (error) {
    const status = httpStatusFor(error.code);
    // Only remove the object for rejections; leave it for transient errors so a retry can register it.
    if (status !== 500) await deleteObject(body.key).catch(() => {});
    return NextResponse.json({ error: status === 500 ? "Gagal menyimpan file." : error.message }, { status });
  }
  return NextResponse.json(data, { status: 201 });
}
