import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE } from "@/lib/auth/session";
import { isSameOrigin } from "@/lib/server/http";

export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) return new NextResponse(null, { status: 403 });
  const res = NextResponse.redirect(new URL("/manage/login?signed_out=1", req.url), 303);
  res.cookies.delete(SESSION_COOKIE);
  return res;
}
