import { NextResponse, type NextRequest } from "next/server";
import { contentDisposition, isUuid, viewInline } from "@/lib/files";
import { presignGet } from "@/lib/r2";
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
