import Link from "next/link";
import { applyFilters, occasionWindow } from "@/lib/analytics/compute";
import { manageContext } from "@/lib/manage/context";
import { one, withQuery, type SearchParams } from "@/lib/manage/filters";
import { istDate, telHref } from "@/lib/manage/format";
import { LoadError } from "@/components/manage/LoadError";
import { optionLabel } from "@/components/manage/figures";
import { PageHead, Shell } from "@/components/manage/Shell";
import s from "@/components/manage/manage.module.css";

/** Upcoming occasions customers mentioned (promoter & passive journeys). */
export default async function Occasions({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const ctx = await manageContext(sp);
  if (!ctx.ok) return <LoadError reason={ctx.reason} />;
  const now = new Date();
  const showPast = one(sp.past) === "1";
  const type = one(sp.type);
  const rows = applyFilters(ctx.records, ctx.q.filters)
    .map((r) => ({ r, w: occasionWindow(r) }))
    .filter((x): x is { r: (typeof x)["r"]; w: NonNullable<(typeof x)["w"]> } => !!x.w && (showPast || x.w.to > now))
    .filter((x) => !type || x.r.occasion === type)
    .sort((a, b) => a.w.from.getTime() - b.w.from.getTime());

  return (
    <Shell user={ctx.user} active="occasions" sp={sp} source={ctx.source} fetchedAt={ctx.fetchedAt}>
      <PageHead title="Upcoming occasions" intro="Occasions customers told us about, ordered by the earliest date their answer allows." />
      <div className={s.notice} role="note">
        <strong>Feedback is not marketing consent.</strong> Customers shared an occasion while giving feedback; they did not agree to receive marketing messages.
        Follow MK Jewels&apos; existing customer-contact policy before reaching out.
      </div>
      <p className={s.note} style={{ marginBottom: 16 }}>
        {rows.length} occasion{rows.length === 1 ? "" : "s"} ·{" "}
        {["wedding", "engagement", "anniversary", "birthday", "festival"].map((id, i) => (
          <span key={id}>
            {i > 0 && " · "}
            <Link href={`/manage/occasions${withQuery(sp, { type: type === id ? undefined : id })}`} aria-current={type === id ? "true" : undefined} style={{ fontWeight: type === id ? 600 : 400 }}>
              {optionLabel("occasion", id)}
            </Link>
          </span>
        ))}{" "}
        · <Link href={`/manage/occasions${withQuery(sp, { past: showPast ? undefined : "1" })}`}>{showPast ? "Hide past windows" : "Include past windows"}</Link>
      </p>
      {rows.length === 0 ? (
        <p className={s.empty}>No upcoming occasions recorded.</p>
      ) : (
        <div className={s.tableWrap}>
          <table className={s.table}>
            <thead>
              <tr>
                <th scope="col">Expected window</th>
                <th scope="col">Occasion</th>
                <th scope="col">Lead priority</th>
                <th scope="col">Customer</th>
                <th scope="col">Store · Executive</th>
                <th scope="col" className={s.num}>Score</th>
                <th scope="col">Told us on</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ r, w }) => {
                const tel = telHref(r.phone);
                return (
                  <tr key={r.ref}>
                    <td>
                      {istDate(w.from)} – {istDate(w.to)}
                      {w.to <= now && <span className={s.flag}>passed</span>}
                    </td>
                    <td>
                      {optionLabel("occasion", r.occasion)}
                      <br />
                      <span className={s.muted}>{optionLabel("timing", r.timing)}</span>
                    </td>
                    <td>{r.lead || "—"}</td>
                    <td>
                      {r.name || <span className={s.muted}>Walk-in</span>}
                      <br />
                      {tel ? <a href={tel}>{r.phone}</a> : <span className={s.muted}>{r.phone || "—"}</span>}
                    </td>
                    <td>
                      {r.store || "—"}
                      <br />
                      <span className={s.muted}>{r.exec || "—"}</span>
                    </td>
                    <td className={s.num}>{r.score}</td>
                    <td>{istDate(r.completedAt ?? r.ratedAt)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Shell>
  );
}
