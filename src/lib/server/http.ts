import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { clientIp, rateLimit } from "./rateLimit";

const MAX_BODY = 16 * 1024;

export function json(body: unknown, status = 200, extra: Record<string, string> = {}) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store", ...extra } });
}

/** Same-origin check for state-changing requests (CSRF defence alongside JSON-only bodies). */
export function isSameOrigin(req: NextRequest): boolean {
  const origin = req.headers.get("origin");
  const site = req.headers.get("sec-fetch-site");
  if (!origin || origin === "null") {
    // No usable Origin: trust the browser's Fetch Metadata when present. (JSON endpoints
    // additionally require application/json, which cross-site forms cannot send.)
    return !site || site === "same-origin";
  }
  try {
    return new URL(origin).host === (req.headers.get("x-forwarded-host") ?? req.headers.get("host"));
  } catch {
    return false;
  }
}

/**
 * Common guard for customer and management write endpoints. Returns a response to
 * send immediately, or the parsed JSON body.
 */
export async function readGuardedJson(
  req: NextRequest,
  bucket: string,
  limit: number,
): Promise<{ error: NextResponse } | { body: unknown }> {
  if (!isSameOrigin(req)) return { error: json({ status: "forbidden" }, 403) };
  if (!(req.headers.get("content-type") ?? "").includes("application/json")) return { error: json({ status: "invalid" }, 415) };
  const rl = rateLimit(`${bucket}:${clientIp(req.headers)}`, limit, 60_000);
  if (!rl.ok) return { error: json({ status: "rate_limited" }, 429, { "Retry-After": String(rl.retryAfter) }) };
  const text = await req.text();
  if (text.length > MAX_BODY) return { error: json({ status: "invalid" }, 413) };
  try {
    return { body: JSON.parse(text) };
  } catch {
    return { error: json({ status: "invalid" }, 400) };
  }
}
