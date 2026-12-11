import { NextResponse, type NextRequest } from "next/server";
import { contentDisposition, isUuid } from "@/lib/files";
import { presignGet } from "@/lib/r2";
import { createClient } from "@/lib/supabase/server";

// GET -> 302 to a 5-minute download link (signed-in users; old versions only for SAK/admin via RLS).
export async function GET(_request: NextRequest, ctx: RouteContext<"/api/templates/[id]">) {
  const { id } = await ctx.params;
  if (!isUuid(id)) return NextResponse.json({ error: "Tidak ditemukan." }, { status: 404 });

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) return NextResponse.json({ error: "Belum masuk." }, { status: 401 });

  const { data: t } = await supabase.from("template").select("nama, versi, r2_key").eq("id", id).maybeSingle();
  if (!t) return NextResponse.json({ error: "Tidak ditemukan." }, { status: 404 });

  const ext = t.r2_key.split(".").pop();
  const url = await presignGet(t.r2_key, contentDisposition(`${t.nama} v${t.versi}.${ext}`, false));
  return NextResponse.redirect(url, { status: 302, headers: { "Cache-Control": "private, no-store" } });
}
