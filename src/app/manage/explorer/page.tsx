import Link from "next/link";
import { exploreRecords, PAGE_SIZE } from "@/lib/manage/explorer";
import { manageContext } from "@/lib/manage/context";
import { one, withQuery, type SearchParams } from "@/lib/manage/filters";
import { istDateTime } from "@/lib/manage/format";
import { LoadError } from "@/components/manage/LoadError";
import { optionLabel } from "@/components/manage/figures";
import { FilterBar, PageHead, Shell } from "@/components/manage/Shell";
import { DICTIONARIES, LANGS } from "@/lib/i18n";
import { OPTIONS } from "@/lib/questionnaire/definition";
import s from "@/components/manage/manage.module.css";

export default async function Explorer({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const ctx = await manageContext(sp);
  if (!ctx.ok) return <LoadError reason={ctx.reason} />;
  const { rows } = exploreRecords(ctx.records, sp);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const page = Math.min(pages, Math.max(1, Number(one(sp.page)) || 1));
  const slice = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const sel = (name: string, label: string, options: [string, string][]) => (
    <label>
      <span>{label}</span>
      <select name={name} defaultValue={one(sp[name]) ?? ""}>
        <option value="">Any</option>
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    </label>
  );
  const answer = (r: (typeof rows)[number]) =>
    r.loved ? `Loved: ${optionLabel("loved", r.loved)}` : r.make10 ? `To make it 10: ${optionLabel("make10", r.make10)}` : r.issue ? `Issue: ${optionLabel("issue", r.issue)}` : "";

  return (
    <Shell user={ctx.user} active="explorer" sp={sp} source={ctx.source} fetchedAt={ctx.fetchedAt}>
      <PageHead
        title="Feedback explorer"
        intro={
          <>
            {rows.length} response{rows.length === 1 ? "" : "s"} match.{" "}
            {ctx.user.role === "manager" && (
              <a className={s.action} href={`/api/manage/export${withQuery(sp, {})}`}>
                Export CSV
              </a>
            )}
          </>
        }
      />
      <FilterBar
        q={ctx.q}
        stores={ctx.stores}
        execs={ctx.execs}
        action="/manage/explorer"
        extra={
          <>
            {sel("rating", "Rating", Array.from({ length: 11 }, (_, i) => [String(i), String(i)]))}
            {sel("segment", "Group", [["promoter", "Promoters 9–10"], ["passive", "Passives 7–8"], ["detractor", "Detractors 0–6"]])}
            {sel("completion", "Completion", [["completed", "Completed"], ["partial", "Score only (partial)"]])}
            {sel("callback", "Callback", [["requested", "Requested"], ["open", "Open"], ["Pending", "Pending"], ["In progress", "In progress"], ["Resolved", "Resolved"]])}
            {sel("occasion", "Occasion", OPTIONS.occasion.map((o) => [o.id, o.legacy]))}
            {sel("language", "Language", LANGS.map((l) => [l, DICTIONARIES[l].meta.name]))}
            <label>
              <span>Reference</span>
              <input type="search" name="ref" defaultValue={one(sp.ref) ?? ""} placeholder="e.g. MK1A2B3C4D" />
            </label>
          </>
        }
      />
      {slice.length === 0 ? (
        <p className={s.empty}>No responses match these filters.</p>
      ) : (
        <div className={s.tableWrap}>
          <table className={s.table}>
            <thead>
              <tr>
                <th scope="col">Rated</th>
                <th scope="col" className={s.num}>Score</th>
                <th scope="col">Customer</th>
                <th scope="col">Store · Executive</th>
                <th scope="col">Answer</th>
                <th scope="col">Courtesy</th>
                <th scope="col">Occasion</th>
                <th scope="col">Remark</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {slice.map((r) => (
                <tr key={r.ref}>
                  <td>
                    {istDateTime(r.ratedAt)}
                    <br />
                    <span className={s.muted}>{r.ref}</span>
                  </td>
                  <td className={s.num}>{r.score}</td>
                  <td>{r.name || <span className={s.muted}>Walk-in</span>}</td>
                  <td>
                    {r.store || "—"}
                    <br />
                    <span className={s.muted}>{r.exec || "—"}</span>
                  </td>
                  <td>{answer(r) || <span className={s.muted}>—</span>}</td>
                  <td>{optionLabel("courtesy", r.courtesy)}</td>
                  <td>
                    {r.occasion ? optionLabel("occasion", r.occasion) : "—"}
                    {r.timing && <span className={s.muted}> · {optionLabel("timing", r.timing)}</span>}
                  </td>
                  <td className={s.remark}>
                    {r.note || <span className={s.muted}>—</span>}
                    {r.consent && r.note && <span className={s.flag}>may share</span>}
                  </td>
                  <td>
                    {r.completed ? "Completed" : <span className={s.flag}>score only</span>}
                    {r.callbackRequested && (
                      <>
                        <br />
                        <span className={s.muted}>Callback: {r.callbackStatus}</span>
                      </>
                    )}
                    {r.language && r.language !== "en" && (
                      <>
                        <br />
                        <span className={s.muted}>{DICTIONARIES[r.language].meta.name}</span>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <nav className={s.pager} aria-label="Pages">
        <Link href={`/manage/explorer${withQuery(sp, { page: String(page - 1) })}`} aria-disabled={page <= 1}>
          Previous
        </Link>
        <span>
          Page {page} of {pages}
        </span>
        <Link href={`/manage/explorer${withQuery(sp, { page: String(page + 1) })}`} aria-disabled={page >= pages}>
          Next
        </Link>
      </nav>
    </Shell>
  );
}
