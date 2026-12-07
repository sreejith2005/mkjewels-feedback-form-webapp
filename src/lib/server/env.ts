import "server-only";

/**
 * Server environment — validated lazily on first use (never at import time, so
 * `next build` does not need production secrets). Misconfiguration throws a
 * ConfigError; route handlers turn that into a safe "unavailable" response and
 * NEVER fall back to pretending writes succeeded.
 */

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConfigError";
  }
}

export type DataSource = "apps-script" | "mock";

export interface ServerEnv {
  isProduction: boolean;
  /** Vercel's own environment: production | preview | development (undefined off-Vercel). */
  vercelEnv: string | undefined;
  dataSource: DataSource;
  appsScriptUrl: string;
  appsScriptSecret: string;
  appBaseUrl: string;
  formMirror: { enabled: boolean; actionUrl: string; entries: Record<string, string> };
  /** Optional staff list (EXECUTIVES, comma-separated). When set, unknown executive names from links are dropped. */
  executives: string[];
  auth: {
    sessionSecret: string;
    googleClientId: string;
    googleClientSecret: string;
    allowlist: Map<string, "manager" | "viewer">;
    devEmail: string | null;
  };
}

const bool = (v: string | undefined, dflt: boolean) => (v === undefined || v.trim() === "" ? dflt : /^(1|true|yes|on)$/i.test(v.trim()));

/** Original Google Form (from MK-Jewels-Feedback-FINAL.html). Public values, not secrets. */
const ORIGINAL_FORM_ACTION = "https://docs.google.com/forms/d/e/1FAIpQLSeht34HD8UCAji_qhVNC4QU5mw1NkBwCk2xgAarmzhRCVvaAQ/formResponse";
const ORIGINAL_FORM_ENTRIES: Record<string, string> = {
  name: "entry.1235795733",
  phone: "entry.1177461853",
  exec: "entry.1664337116",
  courtesy: "entry.81882318",
  recommend: "entry.1036686623",
  improve: "entry.1273843369",
};

export function parseAllowlist(raw: string | undefined): Map<string, "manager" | "viewer"> {
  const m = new Map<string, "manager" | "viewer">();
  for (const part of (raw ?? "").split(/[,;\s]+/)) {
    const [email, role] = part.trim().toLowerCase().split(":");
    if (email && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) m.set(email, role === "viewer" ? "viewer" : "manager");
  }
  return m;
}

let cached: ServerEnv | null = null;

export function getEnv(): ServerEnv {
  if (cached) return cached;
  const e = process.env;
  const isProduction = e.NODE_ENV === "production";
  const vercelEnv = e.VERCEL_ENV;
  const dataSource: DataSource = (e.DATA_SOURCE ?? (isProduction ? "apps-script" : "mock")) === "mock" ? "mock" : "apps-script";

  if (dataSource === "mock") {
    // Demo data must never reach a production deployment.
    const allowed = !isProduction || (bool(e.ALLOW_MOCK_DATA, false) && vercelEnv !== "production");
    if (!allowed) throw new ConfigError("DATA_SOURCE=mock is not allowed in production.");
  }

  const appsScriptUrl = (e.APPS_SCRIPT_URL ?? "").trim();
  const appsScriptSecret = (e.APPS_SCRIPT_SHARED_SECRET ?? "").trim();
  if (dataSource === "apps-script") {
    if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(appsScriptUrl))
      throw new ConfigError("APPS_SCRIPT_URL must be the Apps Script web-app /exec URL.");
    if (appsScriptSecret.length < 32) throw new ConfigError("APPS_SCRIPT_SHARED_SECRET must be at least 32 characters.");
  }

  const devEmail = (e.DEV_AUTH_EMAIL ?? "").trim().toLowerCase() || null;
  if (devEmail && isProduction) throw new ConfigError("DEV_AUTH_EMAIL must not be set in production.");

  const formEnabled = dataSource === "apps-script" && bool(e.GOOGLE_FORM_MIRROR, false);
  let entries = ORIGINAL_FORM_ENTRIES;
  if (e.GOOGLE_FORM_ENTRIES?.trim()) {
    try {
      entries = { ...ORIGINAL_FORM_ENTRIES, ...(JSON.parse(e.GOOGLE_FORM_ENTRIES) as Record<string, string>) };
    } catch {
      throw new ConfigError("GOOGLE_FORM_ENTRIES must be JSON.");
    }
  }

  cached = {
    isProduction,
    vercelEnv,
    dataSource,
    appsScriptUrl,
    appsScriptSecret,
    appBaseUrl: (e.APP_BASE_URL ?? "").replace(/\/$/, ""),
    formMirror: { enabled: formEnabled, actionUrl: (e.GOOGLE_FORM_ACTION_URL ?? "").trim() || ORIGINAL_FORM_ACTION, entries },
    executives: (e.EXECUTIVES ?? "").split(",").map((x) => x.trim()).filter(Boolean),
    auth: {
      sessionSecret: e.SESSION_SECRET ?? "",
      googleClientId: e.GOOGLE_OAUTH_CLIENT_ID ?? "",
      googleClientSecret: e.GOOGLE_OAUTH_CLIENT_SECRET ?? "",
      allowlist: parseAllowlist(e.MANAGEMENT_ALLOWLIST),
      devEmail,
    },
  };
  return cached;
}

/** For tests only. */
export function resetEnvCache() {
  cached = null;
}
