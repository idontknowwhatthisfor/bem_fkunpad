import { NextResponse, type NextRequest } from "next/server";
import { contentDisposition, isUuid, viewInline } from "@/lib/files";
import { deleteObject, presignGet } from "@/lib/r2";
import { httpStatusFor } from "@/lib/supabase/errors";
import { createClient } from "@/lib/supabase/server";

// GET -> 302 to a 5-minute R2 link, only if RLS lets the caller see the file's document.
export async function GET(request: NextRequest, ctx: RouteContext<"/api/files/[versiId]">) {
  const { versiId } = await ctx.params;
  if (!isUuid(versiId)) return NextResponse.json({ error: "Tidak ditemukan." }, { status: 404 });

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) return NextResponse.json({ error: "Belum masuk." }, { status: 401 });

  const { data: file } = await supabase
    .from("versi_file")
    .select("r2_key, nama_asli, mime")
    .eq("id", versiId)
    .maybeSingle();
  if (!file) return NextResponse.json({ error: "Tidak ditemukan." }, { status: 404 });

  const download = request.nextUrl.searchParams.get("unduh") === "1";
  const url = await presignGet(file.r2_key, contentDisposition(file.nama_asli, !download && viewInline(file.mime)));
  return NextResponse.redirect(url, { status: 302, headers: { "Cache-Control": "private, no-store" } });
}

// DELETE -> hapus_file decides whether the caller may still remove it; then drop the R2 object.
export async function DELETE(_request: NextRequest, ctx: RouteContext<"/api/files/[versiId]">) {
  const { versiId } = await ctx.params;
  if (!isUuid(versiId)) return NextResponse.json({ error: "Tidak ditemukan." }, { status: 404 });

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) return NextResponse.json({ error: "Belum masuk." }, { status: 401 });

  const { data, error } = await supabase.rpc("hapus_file", { p_versi: versiId });
  if (error) {
    const status = httpStatusFor(error.code);
    return NextResponse.json({ error: status === 500 ? "Gagal menghapus file." : error.message }, { status });
  }
  // The row is gone either way; a leftover object is harmless and unreachable.
  await deleteObject((data as { r2_key: string }).r2_key).catch(() => {});
  return new NextResponse(null, { status: 204 });
}
