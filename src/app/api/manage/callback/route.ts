import type { NextRequest } from "next/server";
import { z } from "zod";
import { currentUser } from "@/lib/auth/session";
import { CALLBACK_STATUSES } from "@/lib/feedback/types";
import { invalidateRecords } from "@/lib/server/dashboardData";
import { json, readGuardedJson } from "@/lib/server/http";
import { log } from "@/lib/server/log";
import { getRepository } from "@/lib/server/repository";

const body = z.object({ ref: z.string().min(1).max(64), status: z.enum(CALLBACK_STATUSES as [string, ...string[]]) }).strict();

/** Records a callback resolution step. Never contacts the customer; never auto-resolves. */
export async function POST(req: NextRequest) {
  const user = await currentUser();
  if (!user) return json({ status: "unauthorised" }, 401);
  if (user.role !== "manager") return json({ status: "forbidden" }, 403);
  const read = await readGuardedJson(req, "manage-callback", 60);
  if ("error" in read) return read.error;
  const parsed = body.safeParse(read.body);
  if (!parsed.success) return json({ status: "invalid" }, 400);
  try {
    const out = await getRepository().updateCallback({ ref: parsed.data.ref, status: parsed.data.status as (typeof CALLBACK_STATUSES)[number], user: user.email });
    invalidateRecords();
    log.info("manage.callback_updated", { ref: parsed.data.ref, status: parsed.data.status });
    return json({ status: out.ok ? "saved" : "not_found" }, out.ok ? 200 : 404);
  } catch (err) {
    log.error("manage.callback_failed", (err as Error).message);
    return json({ status: "unavailable" }, 503);
  }
}
