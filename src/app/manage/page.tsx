import Link from "next/link";
import { computeOverview, MIN_SAMPLE, type GroupRow } from "@/lib/analytics/compute";
import { manageContext } from "@/lib/manage/context";
import { withQuery, type SearchParams } from "@/lib/manage/filters";
import { BreakdownBars, Distribution, Kpi, SegmentBar, npsText, optionLabel, pct } from "@/components/manage/figures";
import { FilterBar, PageHead, Shell } from "@/components/manage/Shell";
import { LoadError } from "@/components/manage/LoadError";
import { TrendChart } from "@/components/manage/TrendChart";
import s from "@/components/manage/manage.module.css";

export default async function Overview({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const ctx = await manageContext(sp);
  if (!ctx.ok) return <LoadError reason={ctx.reason} />;
  const o = computeOverview(ctx.records, ctx.q.period, ctx.q.filters);
  const st = o.stats;

  return (
    <Shell user={ctx.user} active="overview" sp={sp} source={ctx.source} fetchedAt={ctx.fetchedAt}>
      <PageHead title="Overview" intro="Real responses from the visit sheet. Scores are recorded on the first tap, so NPS includes customers who stopped before the end." />
      <FilterBar q={ctx.q} stores={ctx.stores} execs={ctx.execs} action="/manage" />

      <section aria-label="Key figures" className={s.kpis}>
        <Kpi label="Net Promoter Score" value={npsText(st.nps)} sub={st.n ? `n = ${st.n} scores` : "No scores"} />
        <Kpi label="Average rating" value={st.avg === null ? "—" : st.avg.toFixed(1)} sub="out of 10" />
        <Kpi label="Responses" value={String(o.responses)} sub={`${o.completed} completed · ${o.partial} partial${o.walkIns ? ` · ${o.walkIns} walk-in` : ""}`} />
        <Kpi label="Response rate" value={pct(o.responseRate)} sub={o.requests ? `${o.responsesFromRequests} of ${o.requests} links sent` : "No links sent in period"} />
        <Kpi label="Completion rate" value={pct(o.completionRate)} sub="of those who rated" />
        <Kpi label="Open callbacks" value={String(o.callbacksOpen)} sub="all dates · not yet resolved" tone={o.callbacksOpen ? "warn" : undefined} />
        <Kpi label="Upcoming occasions" value={String(o.upcomingOccasions)} sub="within their stated window" />
      </section>

      {(o.mirrorFailures > 0 || o.legacyRows > 0) && (
        <div className={s.notice} role="note">
          {o.mirrorFailures > 0 && (
            <p>
              {o.mirrorFailures} completed response{o.mirrorFailures === 1 ? "" : "s"} could not be copied to the original Google Form. The Visits sheet holds the full record; see DEPLOYMENT.md §6 to reconcile.
            </p>
          )}
          {o.legacyRows > 0 && <p>{o.legacyRows} response(s) in this period pre-date the upgrade: their answers were recovered from the original remarks summary, and courtesy ratings were not recorded for them.</p>}
        </div>
      )}

      <div className={s.grid2}>
        <section className={s.section}>
          <div className={s.sectionHead}>
            <h2>Customer groups</h2>
            <p>Share of {st.n} valid scores</p>
          </div>
          <SegmentBar stats={st} />
        </section>
        <section className={s.section}>
          <div className={s.sectionHead}>
            <h2>Rating distribution</h2>
            <p>Count of each score, 0–10</p>
          </div>
          <Distribution counts={o.distribution} />
        </section>
      </div>

      <div className={s.grid2}>
        <section className={s.section}>
          <div className={s.sectionHead}>
            <h2>NPS over time</h2>
            <p>By {o.grain} · hollow points have fewer than 5 scores</p>
          </div>
          <TrendChart kind="nps" title="Net Promoter Score over time" data={o.trend.map((t) => ({ label: t.label, value: t.stats.nps, n: t.stats.n }))} />
        </section>
        <section className={s.section}>
          <div className={s.sectionHead}>
            <h2>Responses over time</h2>
            <p>Scores recorded per {o.grain}</p>
          </div>
          <TrendChart kind="count" minN={0} title="Responses over time" data={o.trend.map((t) => ({ label: t.label, value: t.stats.n, n: t.stats.n }))} />
        </section>
      </div>

      <section className={s.section}>
        <div className={s.sectionHead}>
          <h2>What drives each group</h2>
          <p>Each group is asked a different question — percentages use that group&apos;s completed answers only.</p>
        </div>
        <div className={s.grid3}>
          <div>
            <h3>Promoters · what they loved</h3>
            <BreakdownBars data={o.drivers.promoter} />
          </div>
          <div>
            <h3>Passives · what would make it a 10</h3>
            <BreakdownBars data={o.drivers.passive} />
          </div>
          <div>
            <h3>Detractors · what went wrong</h3>
            <BreakdownBars data={o.drivers.detractor} />
          </div>
        </div>
      </section>

      <div className={s.grid2}>
        <section className={s.section}>
          <div className={s.sectionHead}>
            <h2>Team courtesy</h2>
            <p>Asked of passives and detractors only</p>
          </div>
          <BreakdownBars data={o.courtesy} />
        </section>
        <section className={s.section}>
          <div className={s.sectionHead}>
            <h2>How promoters first heard of us</h2>
            <p>Promoter journey only — not brand-wide attribution</p>
          </div>
          <BreakdownBars data={o.source} caption={`Base: ${o.source.denominator} promoters who completed the questionnaire. Passives and detractors are not asked this question.`} />
        </section>
      </div>

      <section className={s.section}>
        <div className={s.sectionHead}>
          <h2>Branches</h2>
          <p>{o.hasStoreData ? `Branch comes from the sheet's "Store" column. Rows marked “small sample” have fewer than ${MIN_SAMPLE} scores.` : `No branch is recorded in the visit sheet, so branch analysis is unavailable. Add a "Store" column (DEPLOYMENT.md §3).`}</p>
        </div>
        {o.hasStoreData && <GroupTable rows={o.byStore} kind="Branch" sp={sp} param="store" showRate />}
      </section>

      <section className={s.section}>
        <div className={s.sectionHead}>
          <h2>Sales executives</h2>
          <p>Attribution as recorded by staff in the visit sheet. Small samples are indicative only — not a performance verdict.</p>
        </div>
        <GroupTable rows={o.byExec} kind="Executive" sp={sp} param="exec" />
      </section>
    </Shell>
  );
}

function GroupTable({ rows, kind, sp, param, showRate }: { rows: GroupRow[]; kind: string; sp: SearchParams; param: string; showRate?: boolean }) {
  if (!rows.length) return <p className={s.empty}>No responses in this period.</p>;
  return (
    <div className={s.tableWrap}>
      <table className={s.table}>
        <thead>
          <tr>
            <th scope="col">{kind}</th>
            <th scope="col" className={s.num}>Scores</th>
            <th scope="col" className={s.num}>NPS</th>
            <th scope="col" className={s.num}>Avg</th>
            <th scope="col" className={s.num}>Promoters</th>
            <th scope="col" className={s.num}>Detractors</th>
            {showRate && <th scope="col" className={s.num}>Response rate</th>}
            <th scope="col">Top praise</th>
            <th scope="col">Top issue</th>
            <th scope="col" className={s.num}>Callbacks</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key}>
              <th scope="row" style={{ fontWeight: 400, textAlign: "left" }}>
                <Link href={`/manage${withQuery(sp, { [param]: r.key })}`}>{r.key}</Link>
                {r.lowSample && <span className={s.flag}>small sample</span>}
              </th>
              <td className={s.num}>{r.stats.n}</td>
              <td className={s.num}>{npsText(r.stats.nps)}</td>
              <td className={s.num}>{r.stats.avg?.toFixed(1) ?? "—"}</td>
              <td className={s.num}>{r.stats.n ? pct(r.stats.promoters / r.stats.n) : "—"}</td>
              <td className={s.num}>{r.stats.n ? pct(r.stats.detractors / r.stats.n) : "—"}</td>
              {showRate && <td className={s.num}>{pct(r.responseRate)}</td>}
              <td>{optionLabel("loved", r.topLoved)}</td>
              <td>{optionLabel("issue", r.topIssue)}</td>
              <td className={s.num}>{r.callbacks}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
