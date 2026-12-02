/**
 * Emoji used by the original MK Jewels feedback page (reference/MK-Jewels-Feedback-FINAL.html),
 * kept so the page looks and feels the same. They are decorative: every
 * option also has its text label, and the emoji are hidden from screen readers.
 */
import type { ChoiceQuestionId } from "@/lib/questionnaire/definition";

/** One face per score, 0–10 (ORIGINAL `npsEmo`). */
export const NPS_EMOJI = ["😡", "😠", "😠", "😞", "😞", "🙁", "😕", "😐", "🙂", "😊", "😍"] as const;

/** Badge colour group per score (ORIGINAL: r 0–6, a 7–8, g 9–10). */
export const npsTone = (n: number) => (n <= 6 ? "r" : n <= 8 ? "a" : "g");

/** Courtesy scale (ORIGINAL `COURTESY`). */
export const COURTESY_EMOJI: Record<string, string> = { poor: "😞", fair: "😐", good: "🙂", very_good: "😊", excellent: "🤩" };

export const OPTION_EMOJI: Partial<Record<ChoiceQuestionId, Record<string, string>>> = {
  loved: { designs: "💎", staff: "🤝", value: "🏷️", trust: "✅" },
  make10: { more_designs: "💍", pricing: "🏷️", faster: "⚡", attention: "🤝" },
  issue: { staff_behaviour: "🙋", design_not_found: "💍", pricing: "🏷️", waiting: "⏳", billing: "🧾", quality: "🔍" },
  occasion: { wedding: "💍", engagement: "💞", anniversary: "🥂", birthday: "🎂", festival: "🪔", none: "🙂" },
  timing: { within_1_month: "⏰", "1_3_months": "📅", "3_6_months": "🗓️" },
  source: { friends_family: "👨‍👩‍👧", instagram: "📸", google: "🔎", walked_past: "🏬", ads: "📰", existing_customer: "⭐" },
  callback: { yes: "📞", no: "🙏" },
};

/** Tile grid per question (ORIGINAL `cols` / `small`). */
export const TILE_LAYOUT: Partial<Record<ChoiceQuestionId, { cols: number; small?: boolean }>> = {
  loved: { cols: 2 },
  make10: { cols: 2 },
  issue: { cols: 2 },
  callback: { cols: 2 },
  occasion: { cols: 3, small: true },
  timing: { cols: 3 },
  source: { cols: 3, small: true },
};

/** Thank-you emoji by segment (ORIGINAL). */
export const THANKS_EMOJI = { promoter: "💖", passive: "💎", detractor: "🙏" } as const;
