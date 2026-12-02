import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { ConfigError, getEnv } from "@/lib/server/env";

/**
 * Google OpenID Connect, authorization-code flow with PKCE, state and nonce.
 * The ID token is verified locally against Google's published keys.
 */
const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const JWKS = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));

const b64url = (b: Buffer) => b.toString("base64url");

export function oauthConfig() {
  const env = getEnv();
  if (!env.auth.googleClientId || !env.auth.googleClientSecret) throw new ConfigError("Google OAuth is not configured.");
  if (!env.appBaseUrl) throw new ConfigError("APP_BASE_URL is required for sign-in.");
  return { clientId: env.auth.googleClientId, clientSecret: env.auth.googleClientSecret, redirectUri: `${env.appBaseUrl}/api/auth/callback`, hostedDomain: process.env.GOOGLE_WORKSPACE_DOMAIN?.trim() || undefined };
}

export function newAuthRequest() {
  const cfg = oauthConfig();
  const state = b64url(randomBytes(24));
  const nonce = b64url(randomBytes(24));
  const verifier = b64url(randomBytes(48));
  const challenge = b64url(createHash("sha256").update(verifier).digest());
  const url = new URL(AUTH_URL);
  url.search = new URLSearchParams({
    client_id: cfg.clientId,
    redirect_uri: cfg.redirectUri,
    response_type: "code",
    scope: "openid email profile",
    state,
    nonce,
    code_challenge: challenge,
    code_challenge_method: "S256",
    prompt: "select_account",
    ...(cfg.hostedDomain ? { hd: cfg.hostedDomain } : {}),
  }).toString();
  return { url: url.toString(), state, nonce, verifier };
}

export async function exchangeCode(code: string, verifier: string, expectedNonce: string): Promise<{ email: string; name: string }> {
  const cfg = oauthConfig();
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ code, client_id: cfg.clientId, client_secret: cfg.clientSecret, redirect_uri: cfg.redirectUri, grant_type: "authorization_code", code_verifier: verifier }),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`token exchange failed (${res.status})`);
  const { id_token } = (await res.json()) as { id_token?: string };
  if (!id_token) throw new Error("no id_token");
  const { payload } = await jwtVerify(id_token, JWKS, { issuer: ["https://accounts.google.com", "accounts.google.com"], audience: cfg.clientId });
  if (payload.nonce !== expectedNonce) throw new Error("nonce mismatch");
  if (payload.email_verified !== true || typeof payload.email !== "string") throw new Error("email not verified");
  if (cfg.hostedDomain && payload.hd !== cfg.hostedDomain) throw new Error("wrong workspace domain");
  return { email: payload.email.toLowerCase(), name: typeof payload.name === "string" ? payload.name : payload.email };
}
