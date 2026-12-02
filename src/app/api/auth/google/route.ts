import { NextResponse } from "next/server";
import { newAuthRequest } from "@/lib/auth/google";
import { cookieOptions, signValue } from "@/lib/auth/session";
import { log } from "@/lib/server/log";

/** Starts Google sign-in. State, nonce and PKCE verifier travel in a short-lived signed cookie. */
export async function GET(req: Request) {
  try {
    const r = newAuthRequest();
    const res = NextResponse.redirect(r.url);
    res.cookies.set("mk_oauth", await signValue({ state: r.state, nonce: r.nonce, verifier: r.verifier }, 600, "oauth"), cookieOptions(600));
    return res;
  } catch (err) {
    log.error("auth.start_failed", (err as Error).message);
    return NextResponse.redirect(new URL("/manage/login?error=config", req.url));
  }
}
