import { cookies, headers } from "next/headers";
import FeedbackApp, { type EntryMode } from "@/components/customer/FeedbackApp";
import { publicConfig, reviewUrlFor } from "@/config/business";
import { tokenSchema } from "@/lib/feedback/schema";
import type { VisitSession } from "@/lib/feedback/types";
import { DEFAULT_LANG, LANG_COOKIE, isLang } from "@/lib/i18n";
import { getEnv } from "@/lib/server/env";
import { log } from "@/lib/server/log";
import { clientIp, rateLimit } from "@/lib/server/rateLimit";
import { getRepository } from "@/lib/server/repository";

/**
 * Customer feedback entry.
 *   /?t=<token>   personalised link (opaque token, or a legacy "MK…" Feedback ID)
 *   /             walk-in feedback (non-personalised), when WALKIN_ENABLED
 * Legacy name/phone/exec parameters are ignored — the visit is resolved server-side
 * and the client strips them from the address bar.
 */
export default async function FeedbackPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const jar = await cookies();
  const h = await headers();
  const cookieLang = jar.get(LANG_COOKIE)?.value;
  const lang = isLang(cookieLang) ? cookieLang : DEFAULT_LANG;
  const playIntro = jar.get("mk_seen")?.value !== "1";

  const rawToken = typeof params.t === "string" ? params.t.trim() : "";
  let mode: EntryMode;
  let token: string | null = null;
  let visit: VisitSession | null = null;

  try {
    const env = getEnv();
    if (!rawToken) {
      mode = env.walkInEnabled ? "walkin" : "invalid";
    } else if (!tokenSchema.safeParse(rawToken).success) {
      mode = "invalid";
    } else if (!rateLimit(`lookup:${clientIp(h)}`, 30, 60_000).ok) {
      mode = "unavailable";
    } else {
      const found = await getRepository().lookup(rawToken);
      if (found.status === "found") {
        mode = "token";
        token = rawToken;
        visit = found.visit;
      } else {
        mode = found.status === "expired" ? "expired" : "invalid";
      }
    }
  } catch (err) {
    log.error("page.lookup_failed", (err as Error).message);
    mode = "unavailable";
  }

  const config = { ...publicConfig(), reviewUrl: reviewUrlFor(visit?.store) };

  return <FeedbackApp key={token ?? mode} mode={mode} token={token} visit={visit} config={config} initialLang={lang} playIntro={playIntro} />;
}
