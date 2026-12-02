import "server-only";
import type { FeedbackRepository } from "@/lib/feedback/types";
import { getEnv } from "./env";
import { AppsScriptRepository } from "./appsScript";
import { MockRepository } from "./mockRepository";

let repo: FeedbackRepository | null = null;

/** Throws ConfigError when the backend is not configured — callers must not treat that as success. */
export function getRepository(): FeedbackRepository {
  if (repo) return repo;
  const env = getEnv();
  repo = env.dataSource === "mock" ? new MockRepository() : new AppsScriptRepository({ url: env.appsScriptUrl, secret: env.appsScriptSecret });
  return repo;
}
