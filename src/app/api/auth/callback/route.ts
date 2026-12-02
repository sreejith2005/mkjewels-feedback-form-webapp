import { NextResponse, type NextRequest } from "next/server";
import { exchangeCode } from "@/lib/auth/google";
import { createSessionCookie, verifyValue } from "@/lib/auth/session";
import { getEnv } from "@/lib/server/env";
import { log } from "@/lib/server/log";
import { clientIp, rateLimit } from "@/lib/server/rateLimit";

export async function GET(req: NextRequest) {
  const fail = (reason: string) => {
    const res = NextResponse.redirect(new URL(`/manage/login?error=${reason}`, req.url));
    res.cookies.delete("mk_oauth");
    return res;
  };
  if (!rateLimit(`auth:${clientIp(req.headers)}`, 20, 60_000).ok) return fail("rate");
  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");
  const saved = await verifyValue<{ state: string; nonce: string; verifier: string }>(req.cookies.get("mk_oauth")?.value, "oauth");
  if (!code || !state || !saved || saved.state !== state) return fail("state");
  try {
    const { email, name } = await exchangeCode(code, saved.verifier, saved.nonce);
    const role = getEnv().auth.allowlist.get(email);
    if (!role) {
      log.warn("auth.denied", { email });
      return fail("denied");
    }
    const c = await createSessionCookie({ email, name, role });
    const res = NextResponse.redirect(new URL("/manage", req.url));
    res.cookies.set(c.name, c.value, c.options);
    res.cookies.delete("mk_oauth");
    log.info("auth.signed_in", { email });
    return res;
  } catch (err) {
    log.error("auth.callback_failed", (err as Error).message);
    return fail("failed");
  }
}
