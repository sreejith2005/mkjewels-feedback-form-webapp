import { cookies } from "next/headers";
import FeedbackApp from "@/components/customer/FeedbackApp";
import { publicConfig, reviewUrlFor } from "@/config/business";
import { cleanCustomer } from "@/lib/feedback/customer";
import { refSchema } from "@/lib/feedback/schema";
import { DEFAULT_LANG, LANG_COOKIE, isLang } from "@/lib/i18n";
import { getEnv } from "@/lib/server/env";

/**
 * Customer feedback page — same link format as the original page:
 *   /?name=<customer name>&phone=<mobile>&exec=<sales executive>&t=<reference>[&store=<branch>]
 * Every parameter is optional. Nothing is looked up; the details are cleaned and
 * sent with the response to the sheet.
 */
export default async function FeedbackPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const one = (k: string) => {
    const v = params[k];
    return typeof v === "string" ? v : Array.isArray(v) ? (v[0] ?? "") : "";
  };
  const cookieLang = (await cookies()).get(LANG_COOKIE)?.value;
  const lang = isLang(cookieLang) ? cookieLang : DEFAULT_LANG;

  let executives: string[] = [];
  try {
    executives = getEnv().executives;
  } catch {
    /* configuration problems surface when the customer submits */
  }
  const customer = cleanCustomer({ name: one("name"), phone: one("phone"), exec: one("exec"), store: one("store") }, executives);
  const rawRef = one("t").trim();
  const ref = refSchema.safeParse(rawRef).success ? rawRef : null;
  const config = { ...publicConfig(), reviewUrl: reviewUrlFor(customer.store) };

  return <FeedbackApp key={ref ?? "visit"} customer={customer} refId={ref} reset={one("reset") !== ""} config={config} initialLang={lang} />;
}
