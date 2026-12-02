import { applyFilters } from "@/lib/analytics/compute";
import { inPeriod } from "@/lib/analytics/dates";
import { manageContext } from "@/lib/manage/context";
import type { SearchParams } from "@/lib/manage/filters";
import { firstName, istDate } from "@/lib/manage/format";
import { LoadError } from "@/components/manage/LoadError";
import { FilterBar, PageHead, Shell } from "@/components/manage/Shell";
import s from "@/components/manage/manage.module.css";

/** Remarks customers explicitly agreed MK Jewels may share with their first name. */
export default async function Testimonials({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const ctx = await manageContext(sp);
  if (!ctx.ok) return <LoadError reason={ctx.reason} />;
  const rows = applyFilters(ctx.records, ctx.q.filters)
    .filter((r) => r.consent && r.note && inPeriod(r.completedAt ?? r.ratedAt, ctx.q.period))
    .sort((a, b) => (b.ratedAt?.getTime() ?? 0) - (a.ratedAt?.getTime() ?? 0));

  return (
    <Shell user={ctx.user} active="testimonials" sp={sp} source={ctx.source} fetchedAt={ctx.fetchedAt}>
      <PageHead title="Testimonials" intro="Only remarks whose authors ticked “MK Jewels may share my words with my first name”. Shown exactly as written, in the customer's own language." />
      <FilterBar q={ctx.q} stores={ctx.stores} execs={ctx.execs} action="/manage/testimonials" />
      <div className={s.notice} role="note">
        Nothing here is published automatically. Permitted use: the customer&apos;s words with their first name only — never their surname, phone number or photo.
        Remarks recorded before the upgrade were marked “[OK to share]” by a box that was ticked by default; confirm with the customer before using those.
      </div>
      {rows.length === 0 ? (
        <p className={s.empty}>No shareable remarks in this period.</p>
      ) : (
        <div className={s.quotes}>
          {rows.map((r) => (
            <figure key={r.ref} className={s.quote}>
              <blockquote lang={r.language ?? undefined}>{r.note}</blockquote>
              <figcaption>
                {firstName(r.name)} · {r.score}/10 · {istDate(r.completedAt ?? r.ratedAt)}
                {r.store ? ` · ${r.store}` : ""}
                {r.legacyParsed && <span className={s.flag}>pre-upgrade consent</span>}
              </figcaption>
            </figure>
          ))}
        </div>
      )}
    </Shell>
  );
}
