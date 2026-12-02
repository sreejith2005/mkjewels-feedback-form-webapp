import Link from "next/link";
import { applyFilters } from "@/lib/analytics/compute";
import { manageContext } from "@/lib/manage/context";
import { one, withQuery, type SearchParams } from "@/lib/manage/filters";
import { istDateTime, telHref } from "@/lib/manage/format";
import { CallbackControl } from "@/components/manage/CallbackControl";
import { LoadError } from "@/components/manage/LoadError";
import { optionLabel } from "@/components/manage/figures";
import { PageHead, Shell } from "@/components/manage/Shell";
import s from "@/components/manage/manage.module.css";

/** Service recovery: every customer who asked the store manager to call. */
export default async function Callbacks({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const ctx = await manageContext(sp);
  if (!ctx.ok) return <LoadError reason={ctx.reason} />;
  const show = one(sp.show) === "all" ? "all" : "open";
  const rows = applyFilters(ctx.records, ctx.q.filters)
    .filter((r) => r.callbackRequested && (show === "all" || r.callbackStatus !== "Resolved"))
    .sort((a, b) => (b.ratedAt?.getTime() ?? 0) - (a.ratedAt?.getTime() ?? 0));
  const canEdit = ctx.user.role === "manager";

  return (
    <Shell user={ctx.user} active="callbacks" sp={sp} source={ctx.source} fetchedAt={ctx.fetchedAt}>
      <PageHead
        title="Callback requests"
        intro="Customers who asked the store manager to call. Updating a status only records your progress — nothing is sent to the customer, and nothing is resolved automatically."
      />
      <p className={s.note} style={{ marginBottom: 16 }}>
        Showing {show === "open" ? "open requests (Pending and In progress)" : "all requests"} · {rows.length} ·{" "}
        <Link href={`/manage/callbacks${withQuery(sp, { show: show === "open" ? "all" : undefined })}`}>{show === "open" ? "Show resolved too" : "Show open only"}</Link>
        {ctx.q.filters.store || ctx.q.filters.exec ? ` · filtered to ${[ctx.q.filters.store, ctx.q.filters.exec].filter(Boolean).join(", ")}` : ""}
        {!canEdit && " · read-only (viewer role)"}
      </p>
      {rows.length === 0 ? (
        <p className={s.empty}>{show === "open" ? "No open callback requests." : "No callback requests yet."}</p>
      ) : (
        <div className={s.tableWrap}>
          <table className={s.table}>
            <thead>
              <tr>
                <th scope="col">Requested</th>
                <th scope="col">Customer</th>
                <th scope="col">Store · Executive</th>
                <th scope="col" className={s.num}>Score</th>
                <th scope="col">What went wrong</th>
                <th scope="col">Remarks</th>
                <th scope="col">Status</th>
                <th scope="col">Last update</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const tel = telHref(r.phone);
                return (
                  <tr key={r.ref}>
                    <td>
                      {istDateTime(r.ratedAt)}
                      <br />
                      <span className={s.muted}>{r.ref}</span>
                    </td>
                    <td>
                      {r.name || <span className={s.muted}>Walk-in (no contact recorded)</span>}
                      <br />
                      {tel ? <a href={tel}>{r.phone}</a> : <span className={s.muted}>{r.phone || "—"}</span>}
                    </td>
                    <td>
                      {r.store || "—"}
                      <br />
                      <span className={s.muted}>{r.exec || "—"}</span>
                    </td>
                    <td className={s.num}>{r.score}</td>
                    <td>{optionLabel("issue", r.issue)}</td>
                    <td className={s.remark}>{r.note || <span className={s.muted}>—</span>}</td>
                    <td>
                      {r.kind === "walkin" ? (
                        <span className={s.muted}>No contact on record — customer was asked to give their number in store</span>
                      ) : (
                        <CallbackControl refId={r.ref} status={r.callbackStatus ?? "Pending"} canEdit={canEdit} />
                      )}
                    </td>
                    <td className={s.muted}>
                      {r.callbackUpdatedAt ? (
                        <>
                          {istDateTime(r.callbackUpdatedAt)}
                          <br />
                          {r.callbackUpdatedBy}
                        </>
                      ) : (
                        "—"
                      )}
                    </td>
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
