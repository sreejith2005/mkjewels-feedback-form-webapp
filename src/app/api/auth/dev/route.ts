import { NextResponse, type NextRequest } from "next/server";
import { createSessionCookie } from "@/lib/auth/session";
import { getEnv } from "@/lib/server/env";
import { isSameOrigin } from "@/lib/server/http";

/**
 * LOCAL DEVELOPMENT sign-in for DEV_AUTH_EMAIL. Hard-disabled when
 * NODE_ENV=production (getEnv() also refuses to start with DEV_AUTH_EMAIL set there).
 */
export async function POST(req: NextRequest) {
  let env;
  try {
    env = getEnv();
  } catch {
    return new NextResponse(null, { status: 404 });
  }
  if (env.isProduction || !env.auth.devEmail || !isSameOrigin(req)) return new NextResponse(null, { status: 404 });
  const c = await createSessionCookie({ email: env.auth.devEmail, name: "Development user", role: "manager" });
  const res = NextResponse.redirect(new URL("/manage", req.url), 303);
  res.cookies.set(c.name, c.value, c.options);
  return res;
}
