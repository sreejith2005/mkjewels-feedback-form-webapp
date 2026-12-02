/**
 * Bespoke line icons for answer options — one 24px grid, 1.25 stroke, round
 * joins, drawn in currentColor. Decorative: every option already has a text
 * label, so icons are aria-hidden.
 */
import type { ReactNode } from "react";

const P = (d: string) => <path d={d} />;

const ICONS: Record<string, ReactNode> = {
  ring: (
    <>
      <circle cx="12" cy="15.5" r="5.5" />
      {P("M9.8 7.2 12 4.5l2.2 2.7L12 10z")}
    </>
  ),
  rings: (
    <>
      <circle cx="9.5" cy="13" r="5" />
      <circle cx="14.5" cy="13" r="5" />
    </>
  ),
  people: (
    <>
      <circle cx="9" cy="8.5" r="2.75" />
      {P("M4 19c0-3 2.2-5.2 5-5.2s5 2.2 5 5.2")}
      <circle cx="16.2" cy="9.6" r="2.2" />
      {P("M14.8 14.2c.4-.1.9-.2 1.4-.2 2.3 0 3.8 1.9 3.8 4.6")}
    </>
  ),
  person: (
    <>
      <circle cx="12" cy="8" r="3.2" />
      {P("M5.5 19.5c0-3.6 2.9-6.2 6.5-6.2s6.5 2.6 6.5 6.2")}
    </>
  ),
  tag: (
    <>
      {P("M3.5 12.2V4.5a1 1 0 0 1 1-1h7.7l8.3 8.3a1 1 0 0 1 0 1.4l-7.3 7.3a1 1 0 0 1-1.4 0z")}
      <circle cx="8" cy="8" r="1.3" />
    </>
  ),
  hallmark: (
    <>
      {P("M12 3.5l7 2.6v5.4c0 4.3-2.9 7.7-7 9-4.1-1.3-7-4.7-7-9V6.1z")}
      {P("M8.8 12.2l2.2 2.2 4.2-4.4")}
    </>
  ),
  necklace: (
    <>
      {P("M4 4.5c0 5.5 3.6 9.5 8 9.5s8-4 8-9.5")}
      {P("M10.3 17.3 12 15.2l1.7 2.1L12 19.6z")}
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="8" />
      {P("M12 7.5V12l3 2")}
    </>
  ),
  speech: P("M4.5 6.5a2 2 0 0 1 2-2h11a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H11l-4 3.5v-3.5h-.5a2 2 0 0 1-2-2z"),
  search: (
    <>
      <circle cx="10.5" cy="10.5" r="5.5" />
      {P("M14.6 14.6 20 20")}
    </>
  ),
  hourglass: P("M7 3.5h10M7 20.5h10M8 3.5c0 4 4 5.5 4 8.5s-4 4.5-4 8.5M16 3.5c0 4-4 5.5-4 8.5s4 4.5 4 8.5"),
  receipt: (
    <>
      {P("M6 3.5h12v17l-2-1.3-2 1.3-2-1.3-2 1.3-2-1.3-2 1.3z")}
      {P("M9 8h6M9 11.5h6M9 15h3.5")}
    </>
  ),
  gem: (
    <>
      {P("M6.5 4.5h11l3 4.5L12 20 3.5 9z")}
      {P("M3.5 9h17M9.5 4.5 8 9l4 11 4-11-1.5-4.5")}
    </>
  ),
  heart: P("M12 19.5S4.5 15 4.5 9.6c0-2.3 1.7-4.1 3.9-4.1 1.6 0 2.9.9 3.6 2.2.7-1.3 2-2.2 3.6-2.2 2.2 0 3.9 1.8 3.9 4.1 0 5.4-7.5 9.9-7.5 9.9z"),
  gift: (
    <>
      {P("M4.5 9.5h15v10h-15zM3.5 6.5h17v3h-17zM12 6.5v13")}
      {P("M12 6.5c-1.5-3-5-3-4.5-.8.3 1 2.5.8 4.5.8s4.2.2 4.5-.8c.5-2.2-3-2.2-4.5.8")}
    </>
  ),
  diya: (
    <>
      {P("M3.5 13.5h17c-.8 3.5-4.2 6-8.5 6s-7.7-2.5-8.5-6z")}
      {P("M12 11c-1.6-1.2-1.8-3.3 0-6.5 1.8 3.2 1.6 5.3 0 6.5z")}
    </>
  ),
  none: (
    <>
      <circle cx="12" cy="12" r="7.5" />
      {P("M8.5 12h7")}
    </>
  ),
};

/** Which icon illustrates which canonical answer. Questions not listed are text-only. */
export const OPTION_ICON: Partial<Record<string, Record<string, keyof typeof ICONS>>> = {
  loved: { designs: "ring", staff: "people", value: "tag", trust: "hallmark" },
  make10: { more_designs: "necklace", pricing: "tag", faster: "clock", attention: "person" },
  issue: { staff_behaviour: "speech", design_not_found: "search", pricing: "tag", waiting: "hourglass", billing: "receipt", quality: "gem" },
  occasion: { wedding: "rings", engagement: "ring", anniversary: "heart", birthday: "gift", festival: "diya", none: "none" },
};

export function Icon({ name, size = 24 }: { name: keyof typeof ICONS; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.25}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {ICONS[name]}
    </svg>
  );
}

/**
 * NPS expression: one drawing for all eleven points; only the mouth's curvature
 * changes, evenly from 0 to 10. Same stroke, size and colour everywhere so no
 * end of the scale looks more inviting than the other.
 */
export function NpsFace({ score, size = 26 }: { score: number; size?: number }) {
  const c = -3.0 + 6.0 * (score / 10); // curvature: frown → smile
  const y = 18 - Math.max(c, 0) * 0.35;
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth={1.2} strokeLinecap="round" aria-hidden="true" focusable="false">
      <circle cx="14" cy="14" r="11.4" />
      <circle cx="10.2" cy="11.6" r="0.95" fill="currentColor" stroke="none" />
      <circle cx="17.8" cy="11.6" r="0.95" fill="currentColor" stroke="none" />
      <path d={`M9.6 ${y.toFixed(2)} Q14 ${(y + c).toFixed(2)} 18.4 ${y.toFixed(2)}`} />
    </svg>
  );
}

export function BackArrow() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.25} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d="M13 8H3.5M7.5 4 3.5 8l4 4" />
    </svg>
  );
}

export function ExternalArrow() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth={1.2} strokeLinecap="round" aria-hidden="true" focusable="false">
      <path d="M4 2.5h5.5V8M9.5 2.5 3 9" />
    </svg>
  );
}
