import "server-only";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ConfigError, getEnv } from "@/lib/server/env";

/**
 * Management sessions: an HS256-signed JWT in an HttpOnly, SameSite=Lax cookie.
 * The allowlist is re-checked on EVERY request, so removing an address from
 * MANAGEMENT_ALLOWLIST revokes access immediately.
 */

export const SESSION_COOKIE = "mk_session";
const SESSION_HOURS = 8;

export type Role = "manager" | "viewer";
export interface ManagementUser {
  email: string;
  name: string;
  role: Role;
}

function key(): Uint8Array {
  const secret = getEnv().auth.sessionSecret;
  if (secret.length < 32) throw new ConfigError("SESSION_SECRET must be at least 32 characters.");
  return new TextEncoder().encode(secret);
}

export async function signValue(payload: Record<string, unknown>, ttlSeconds: number, audience: string): Promise<string> {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setAudience(audience)
    .setIssuer("mk-cx")
    .setExpirationTime(Math.floor(Date.now() / 1000) + ttlSeconds)
    .sign(key());
}

export async function verifyValue<T>(token: string | undefined, audience: string): Promise<T | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key(), { audience, issuer: "mk-cx", algorithms: ["HS256"] });
    return payload as T;
  } catch {
    return null;
  }
}

export function cookieOptions(maxAgeSeconds: number) {
  return { httpOnly: true, secure: getEnv().isProduction, sameSite: "lax" as const, path: "/", maxAge: maxAgeSeconds };
}

export async function createSessionCookie(user: ManagementUser) {
  const jwt = await signValue({ email: user.email, name: user.name, role: user.role }, SESSION_HOURS * 3600, "session");
  return { name: SESSION_COOKIE, value: jwt, options: cookieOptions(SESSION_HOURS * 3600) };
}

/** Resolves the signed-in, still-authorised user, or null. */
export async function currentUser(): Promise<ManagementUser | null> {
  let env;
  try {
    env = getEnv();
    key();
  } catch {
    return null; // misconfigured auth never grants access
  }
  const jar = await cookies();
  const claims = await verifyValue<{ email?: string; name?: string }>(jar.get(SESSION_COOKIE)?.value, "session");
  const email = claims?.email?.toLowerCase();
  if (!email) return null;
  const role = env.auth.allowlist.get(email) ?? (env.auth.devEmail === email && !env.isProduction ? "manager" : undefined);
  if (!role) return null;
  return { email, name: claims?.name || email, role };
}

/** For pages: redirects to the sign-in page when there is no authorised session. */
export async function requireUser(): Promise<ManagementUser> {
  const user = await currentUser();
  if (!user) redirect("/manage/login");
  return user;
}
