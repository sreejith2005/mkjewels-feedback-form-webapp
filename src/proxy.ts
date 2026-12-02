import { NextResponse, type NextRequest } from "next/server";

/**
 * 1. Content-Security-Policy with a fresh nonce per request (Next applies it to its own scripts).
 * 2. Optimistic gate for management routes: no session cookie → sign-in page / 401.
 *    This is only a fast path; every management page and API handler verifies the
 *    signed session and the allowlist itself (src/lib/auth/session.ts).
 */
export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const hasSession = req.cookies.has("mk_session");

  if (pathname.startsWith("/api/manage") && !hasSession) {
    return NextResponse.json({ status: "unauthorised" }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }
  if (pathname.startsWith("/manage") && pathname !== "/manage/login" && !hasSession) {
    return NextResponse.redirect(new URL("/manage/login", req.url));
  }
  if (pathname.startsWith("/api/")) return NextResponse.next();

  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const dev = process.env.NODE_ENV === "development";
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self' https://accounts.google.com",
    "frame-ancestors 'none'",
    ...(dev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");

  const requestHeaders = new Headers(req.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);
  const res = NextResponse.next({ request: { headers: requestHeaders } });
  res.headers.set("Content-Security-Policy", csp);
  if (pathname.startsWith("/manage")) res.headers.set("Cache-Control", "private, no-store");
  return res;
}

export const config = {
  matcher: [
    {
      source: "/((?!_next/static|_next/image|favicon.ico|icon.png|apple-icon.png|brand/|robots.txt).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
