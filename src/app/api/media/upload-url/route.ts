import { NextResponse, type NextRequest } from "next/server";
import { checkUpload } from "@/lib/files";
import { presignPut } from "@/lib/r2";
import { hasAnyRole } from "@/lib/supabase/require-role";
import { createClient } from "@/lib/supabase/server";

// POST { nama, mime, ukuran } -> { url, key, headers }   (editors; images only)
export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const check = checkUpload(body?.nama, body?.mime, body?.ukuran);
  if (!check.ok) return NextResponse.json({ error: check.error }, { status: 400 });
  if (check.ext !== "png" && check.ext !== "jpg" && check.ext !== "jpeg") {
    return NextResponse.json({ error: "Gambar harus .jpg atau .png." }, { status: 400 });
  }
  if (body.ukuran > 5 * 1024 * 1024) return NextResponse.json({ error: "Gambar maksimal 5 MB." }, { status: 400 });

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) return NextResponse.json({ error: "Belum masuk." }, { status: 401 });
  if (!(await hasAnyRole(supabase, ["editor", "admin"]))) return NextResponse.json({ error: "Hanya editor." }, { status: 403 });

  const key = `pub/${crypto.randomUUID()}.${check.ext}`;
  const url = await presignPut(key, check.mime, body.ukuran);
  return NextResponse.json({ url, key, headers: { "Content-Type": check.mime } });
}
