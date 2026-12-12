import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { safeNext } from "@/lib/safe-next";

export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const next = safeNext(searchParams.get("next"));

  if (!code) return NextResponse.redirect(`${origin}/masuk?error=no_code`);

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) return NextResponse.redirect(`${origin}/masuk?error=auth`);

  // Link to the pre-registered pengguna row. Unknown campus emails become student accounts;
  // any other unknown email is not on the allowlist.
  const { data: pengguna } = await supabase.rpc("tautkan_akun");
  if (!pengguna?.id) return NextResponse.redirect(`${origin}/belum-terdaftar`);

  return NextResponse.redirect(`${origin}${next}`);
}
