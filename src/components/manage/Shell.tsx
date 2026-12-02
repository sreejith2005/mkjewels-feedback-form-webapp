import Link from "next/link";
import Image from "next/image";
import type { ManagementUser } from "@/lib/auth/session";
import { PRESETS } from "@/lib/analytics/dates";
import type { ManageQuery, SearchParams } from "@/lib/manage/filters";
import { withQuery } from "@/lib/manage/filters";
import logoGold from "../../../public/brand/mk-jewels-gold.png";
import s from "./manage.module.css";

const NAV = [
  { href: "/manage", label: "Overview", key: "overview" },
  { href: "/manage/callbacks", label: "Callbacks", key: "callbacks" },
  { href: "/manage/occasions", label: "Occasions", key: "occasions" },
  { href: "/manage/testimonials", label: "Testimonials", key: "testimonials" },
  { href: "/manage/explorer", label: "Explorer", key: "explorer" },
] as const;

export type NavKey = (typeof NAV)[number]["key"];

export function Shell({
  user,
  active,
  sp,
  source,
  fetchedAt,
  children,
}: {
  user: ManagementUser;
  active: NavKey;
  sp: SearchParams;
  source: "apps-script" | "mock";
  fetchedAt: string;
  children: React.ReactNode;
}) {
  const keep = withQuery(sp, {});
  const stamp = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(fetchedAt));
  return (
    <div className={s.app}>
      <header className={s.top}>
        <div className={s.topInner}>
          <Link href={`/manage${keep}`} className={s.brand} aria-label="MK Jewels — management overview">
            <Image src={logoGold} alt="" height={40} width={Math.round((logoGold.width / logoGold.height) * 40)} />
            <span className={s.brandText}>
              Customer Experience
              <span>Management</span>
            </span>
          </Link>
          <nav aria-label="Management" className={s.nav}>
            {NAV.map((n) => (
              <Link key={n.key} href={`${n.href}${keep}`} aria-current={n.key === active ? "page" : undefined}>
                {n.label}
              </Link>
            ))}
          </nav>
          <form action="/api/auth/logout" method="post" className={s.user}>
            <span title={user.email}>{user.email}</span>
            <span className={s.role}>{user.role}</span>
            <button type="submit">Sign out</button>
          </form>
        </div>
      </header>
      {source === "mock" && (
        <p className={s.demo} role="note">
          Demonstration data — synthetic records for local development. These are not real customers or results.
        </p>
      )}
      <main className={s.page}>
        {children}
        <p className={s.fresh}>
          Data as of {stamp} IST · refreshed at most once a minute ·{" "}
          <Link href={withQuery(sp, { fresh: "1" })} prefetch={false}>
            Refresh now
          </Link>
        </p>
      </main>
    </div>
  );
}

export function FilterBar({ q, stores, execs, action, extra }: { q: ManageQuery; stores: string[]; execs: string[]; action: string; extra?: React.ReactNode }) {
  return (
    <form className={s.filters} method="get" action={action}>
      <label>
        <span>Period</span>
        <select name="range" defaultValue={q.period.preset === "30d" && q.range !== "30d" ? "30d" : q.range}>
          {PRESETS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span>From</span>
        <input type="date" name="from" defaultValue={q.from} />
      </label>
      <label>
        <span>To</span>
        <input type="date" name="to" defaultValue={q.to} />
      </label>
      <label>
        <span>Store</span>
        <select name="store" defaultValue={q.filters.store ?? ""}>
          <option value="">All stores</option>
          {stores.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </label>
      <label>
        <span>Executive</span>
        <select name="exec" defaultValue={q.filters.exec ?? ""}>
          <option value="">All executives</option>
          {execs.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </label>
      {extra}
      <button type="submit">Apply</button>
      <p className={s.period}>
        {q.period.label}
        {q.range === "custom" && q.period.preset !== "custom" ? " (invalid custom dates — showing last 30 days)" : ""}
      </p>
    </form>
  );
}

export function PageHead({ title, intro }: { title: string; intro?: React.ReactNode }) {
  return (
    <div className={s.head}>
      <h1>{title}</h1>
      {intro && <p>{intro}</p>}
    </div>
  );
}

export function ErrorState({ title, body }: { title: string; body: string }) {
  return (
    <div className={s.errorState} role="alert">
      <h1>{title}</h1>
      <p>{body}</p>
    </div>
  );
}
