import { NextResponse, type NextRequest } from "next/server";
import { presignGet } from "@/lib/r2";

// Public images (news covers, people photos) live under pub/ in the private bucket.
const KEY = /^pub\/[0-9a-f-]{36}\.(png|jpg|jpeg)$/;

export async function GET(_req: NextRequest, ctx: RouteContext<"/media/[...path]">) {
  const { path } = await ctx.params;
  const key = path.join("/");
  if (!KEY.test(key)) return new NextResponse("Not found", { status: 404 });
  const url = await presignGet(key, "inline", 3600);
  return NextResponse.redirect(url, { status: 302, headers: { "Cache-Control": "public, max-age=1800" } });
}
