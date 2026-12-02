import type { NextRequest } from "next/server";
import { processScore } from "@/lib/server/feedbackService";
import { json, readGuardedJson } from "@/lib/server/http";

/** Immediate NPS capture — called the moment the customer taps a rating. */
export async function POST(req: NextRequest) {
  const read = await readGuardedJson(req, "score", 40);
  if ("error" in read) return read.error;
  const out = await processScore(read.body);
  return json(out.body, out.http);
}
