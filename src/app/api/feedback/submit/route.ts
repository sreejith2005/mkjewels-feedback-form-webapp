import type { NextRequest } from "next/server";
import { processSubmit } from "@/lib/server/feedbackService";
import { json, readGuardedJson } from "@/lib/server/http";

/** Final submission. Success is returned only after the Sheets write is acknowledged. */
export async function POST(req: NextRequest) {
  const read = await readGuardedJson(req, "submit", 20);
  if ("error" in read) return read.error;
  const out = await processSubmit(read.body);
  return json(out.body, out.http);
}
