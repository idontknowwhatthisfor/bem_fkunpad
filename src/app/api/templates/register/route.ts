import { NextResponse, type NextRequest } from "next/server";
import { checkUpload } from "@/lib/files";
import { deleteObject, headObject } from "@/lib/r2";
import { httpStatusFor } from "@/lib/supabase/errors";
import { createClient } from "@/lib/supabase/server";

// POST { nama, key, namaFile, jenisKode?, label?, folder?, sha256? } after the browser PUT succeeded.
export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  if (!body || typeof body.nama !== "string" || typeof body.key !== "string" || !/^tpl\/[0-9a-f-]{36}\.[a-z]+$/.test(body.key)) {
    return NextResponse.json({ error: "Permintaan tidak valid." }, { status: 400 });
  }

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) return NextResponse.json({ error: "Belum masuk." }, { status: 401 });

  const head = await headObject(body.key);
  if (!head) return NextResponse.json({ error: "File belum terunggah." }, { status: 400 });
  const check = checkUpload(body.namaFile, head.mime, head.size);
  if (!check.ok) {
    await deleteObject(body.key).catch(() => {});
    return NextResponse.json({ error: check.error }, { status: 400 });
  }

  const { data, error } = await supabase.rpc("tambah_template", {
    p_nama: body.nama,
    p_r2_key: body.key,
    p_jenis_kode: typeof body.jenisKode === "string" ? body.jenisKode : null,
    p_label: typeof body.label === "string" ? body.label : null,
    p_folder: typeof body.folder === "string" ? body.folder : null,
    p_sha256: typeof body.sha256 === "string" ? body.sha256 : null,
  });
  if (error) {
    const status = httpStatusFor(error.code);
    if (status !== 500) await deleteObject(body.key).catch(() => {});
    return NextResponse.json({ error: status === 500 ? "Gagal menyimpan template." : error.message }, { status });
  }
  return NextResponse.json(data, { status: 201 });
}
