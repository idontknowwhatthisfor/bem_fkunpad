import { NextResponse, type NextRequest } from "next/server";
import { checkUpload, dokumenKey, isTahap, isUuid, pemilikSegmen } from "@/lib/files";
import { presignPut } from "@/lib/r2";
import { createClient } from "@/lib/supabase/server";

// POST { dokumenId, tahap, nama, mime, ukuran } -> { url, key, headers }
export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  if (!body || !isUuid(body.dokumenId) || !isTahap(body.tahap)) {
    return NextResponse.json({ error: "Permintaan tidak valid." }, { status: 400 });
  }
  const check = checkUpload(body.nama, body.mime, body.ukuran);
  if (!check.ok) return NextResponse.json({ error: check.error }, { status: 400 });

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) return NextResponse.json({ error: "Belum masuk." }, { status: 401 });

  // RLS: a row comes back only if the caller may see this document.
  const { data: dok } = await supabase
    .from("dokumen")
    .select("id, periode_id, organisasi_id, dibuat_oleh")
    .eq("id", body.dokumenId)
    .maybeSingle();
  if (!dok) return NextResponse.json({ error: "Dokumen tidak ditemukan." }, { status: 404 });

  const { data: boleh, error } = await supabase.rpc("boleh_unggah", { p_dokumen: dok.id, p_tahap: body.tahap });
  if (error) return NextResponse.json({ error: "Gagal memeriksa izin." }, { status: 500 });
  if (!boleh) return NextResponse.json({ error: "Kamu tidak bisa mengunggah file pada tahap ini." }, { status: 403 });

  const key = dokumenKey({
    periodeId: dok.periode_id,
    pemilik: pemilikSegmen(dok),
    dokumenId: dok.id,
    tahap: body.tahap,
    ext: check.ext,
    random: crypto.randomUUID(),
  });
  const url = await presignPut(key, check.mime, body.ukuran);
  return NextResponse.json({ url, key, headers: { "Content-Type": check.mime } });
}
