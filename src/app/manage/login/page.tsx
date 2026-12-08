import Image from "next/image";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth/session";
import { getEnv } from "@/lib/server/env";
import logoGold from "../../../../public/brand/mk-logo-full-gold.png";
import s from "@/components/manage/manage.module.css";

const ERRORS: Record<string, string> = {
  denied: "This Google account is not authorised for the MK Jewels dashboard. Ask the administrator to add it to the allowlist.",
  state: "The sign-in request expired. Please try again.",
  failed: "Google sign-in could not be completed. Please try again.",
  config: "Sign-in is not configured on this deployment (see docs/DEPLOYMENT.md §7).",
  rate: "Too many attempts. Please wait a minute and try again.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  if (await currentUser()) redirect("/manage");
  const sp = await searchParams;
  let devEmail: string | null = null;
  try {
    const env = getEnv();
    devEmail = !env.isProduction ? env.auth.devEmail : null;
  } catch {
    /* config error is shown when sign-in is attempted */
  }
  return (
    <main className={s.login} lang="en">
      <div className={s.loginCard}>
        <div className={s.loginLogo}>
          <Image src={logoGold} alt="MK Jewels" height={140} width={Math.round((logoGold.width / logoGold.height) * 140)} />
        </div>
        <h1>Customer Experience</h1>
        <p>Management dashboard. Sign in with an authorised Google account.</p>
        {sp.error && <p className={s.loginError} role="alert">{ERRORS[sp.error] ?? ERRORS.failed}</p>}
        {sp.signed_out && <p role="status">You have been signed out.</p>}
        <form action="/api/auth/google" method="get">
          <button className={s.loginButton} type="submit">
            Sign in with Google
          </button>
        </form>
        {devEmail && (
          <form action="/api/auth/dev" method="post">
            <button className={s.loginButton} type="submit">
              Development sign-in ({devEmail})
            </button>
            <p>Local development only — unavailable in production.</p>
          </form>
        )}
      </div>
    </main>
  );
}
