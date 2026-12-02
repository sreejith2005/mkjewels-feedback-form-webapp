import { describe, expect, it } from "vitest";
import { segmentOf, OPTIONS, type Answers } from "@/lib/questionnaire/definition";
import {
  applyAnswer,
  checkComplete,
  legacyFormFields,
  legacySheetFields,
  legacySummary,
  nextQuestion,
  progressFor,
  pruneAnswers,
  questionPath,
} from "@/lib/questionnaire/engine";

describe("NPS segmentation (original thresholds)", () => {
  it.each([0, 1, 2, 3, 4, 5, 6])("score %i is a detractor", (s) => expect(segmentOf(s)).toBe("detractor"));
  it.each([7, 8])("score %i is passive", (s) => expect(segmentOf(s)).toBe("passive"));
  it.each([9, 10])("score %i is a promoter", (s) => expect(segmentOf(s)).toBe("promoter"));
  it.each([-1, 11, 3.5, NaN, undefined, null])("rejects %s", (s) => expect(segmentOf(s as number)).toBeNull());
});

describe("question paths for every score 0–10", () => {
  for (let s = 0; s <= 10; s++) {
    it(`score ${s}`, () => {
      const seg = segmentOf(s);
      const base = questionPath({ nps: s });
      if (seg === "promoter") expect(base).toEqual(["nps", "loved", "occasion", "source", "note"]);
      if (seg === "passive") expect(base).toEqual(["nps", "make10", "courtesy", "occasion", "note"]);
      if (seg === "detractor") expect(base).toEqual(["nps", "issue", "courtesy", "callback", "note"]);
    });
  }

  it("before a score only the NPS question is known", () => expect(questionPath({})).toEqual(["nps"]));

  it("promoter with an occasion gets the timing question (6 questions)", () => {
    expect(questionPath({ nps: 10, occasion: "wedding" })).toEqual(["nps", "loved", "occasion", "timing", "source", "note"]);
  });
  it("passive with an occasion gets the timing question (6 questions)", () => {
    expect(questionPath({ nps: 7, occasion: "birthday" })).toEqual(["nps", "make10", "courtesy", "occasion", "timing", "note"]);
  });
  it("'Nothing planned' never shows timing", () => {
    expect(questionPath({ nps: 9, occasion: "none" })).not.toContain("timing");
    expect(questionPath({ nps: 8, occasion: "none" })).not.toContain("timing");
  });
  it("never shows a duplicate courtesy or occasion question", () => {
    for (let s = 0; s <= 10; s++) {
      for (const occ of ["wedding", "none", undefined] as const) {
        const path = questionPath({ nps: s, occasion: occ });
        expect(new Set(path).size).toBe(path.length);
      }
    }
  });
  it("detractors are never asked about occasions or marketing source", () => {
    const p = questionPath({ nps: 3 });
    expect(p).not.toContain("occasion");
    expect(p).not.toContain("source");
  });
});

describe("navigation", () => {
  it("walks the promoter path", () => {
    let a: Answers = { nps: 9 };
    expect(nextQuestion(a, "nps")).toBe("loved");
    a = { ...a, loved: "trust" };
    expect(nextQuestion(a, "loved")).toBe("occasion");
    a = { ...a, occasion: "anniversary" };
    expect(nextQuestion(a, "occasion")).toBe("timing");
    expect(nextQuestion(a, "timing")).toBe("source");
    expect(nextQuestion(a, "source")).toBe("note");
    expect(nextQuestion(a, "note")).toBeNull();
  });
  it("walks the detractor path", () => {
    const a: Answers = { nps: 2, issue: "waiting", courtesy: "fair", callback: "yes" };
    expect(nextQuestion(a, "nps")).toBe("issue");
    expect(nextQuestion(a, "issue")).toBe("courtesy");
    expect(nextQuestion(a, "courtesy")).toBe("callback");
    expect(nextQuestion(a, "callback")).toBe("note");
  });
});

describe("stale answer removal", () => {
  it("changing the score to another branch drops the old branch's answers", () => {
    let a: Answers = { nps: 10, loved: "designs", occasion: "wedding", timing: "within_1_month", source: "google" };
    a = applyAnswer(a, "nps", 4);
    expect(a).toEqual({ nps: 4 });
  });
  it("promoter → passive keeps the shared occasion answer but drops promoter-only ones", () => {
    let a: Answers = { nps: 9, loved: "staff", occasion: "festival", timing: "1_3_months", source: "instagram" };
    a = applyAnswer(a, "nps", 8);
    expect(a).toEqual({ nps: 8, occasion: "festival", timing: "1_3_months" });
  });
  it("switching occasion to 'Nothing planned' removes timing", () => {
    let a: Answers = { nps: 9, occasion: "wedding", timing: "within_1_month" };
    a = applyAnswer(a, "occasion", "none");
    expect(a.timing).toBeUndefined();
  });
  it("consent is dropped for non-promoters and without a remark", () => {
    expect(pruneAnswers({ nps: 9, consent: true })).toEqual({ nps: 9 });
    expect(pruneAnswers({ nps: 7, note: "nice", consent: true }).consent).toBeUndefined();
    expect(pruneAnswers({ nps: 10, note: "Lovely", consent: true }).consent).toBe(true);
  });
  it("rejects unknown option ids", () => {
    expect(pruneAnswers({ nps: 9, loved: "bribery" as never })).toEqual({ nps: 9 });
  });
  it("keeps a draft remark verbatim while typing", () => {
    const a = applyAnswer({ nps: 5 }, "note", "  ");
    expect(a.note).toBe("  ");
    expect(pruneAnswers(a).note).toBeUndefined();
  });
});

describe("progress never misstates the total", () => {
  it("before scoring shows a 5–6 range", () => {
    expect(progressFor({}, "nps")).toMatchObject({ position: 1, totalMin: 5, totalMax: 6 });
  });
  it("detractors have exactly 5", () => {
    expect(progressFor({ nps: 0 }, "issue")).toMatchObject({ position: 2, totalMin: 5, totalMax: 5 });
  });
  it("promoters are 5–6 until the occasion is answered, then exact", () => {
    expect(progressFor({ nps: 9 }, "loved")).toMatchObject({ totalMin: 5, totalMax: 6 });
    expect(progressFor({ nps: 9, occasion: "none" }, "source")).toMatchObject({ position: 4, totalMin: 5, totalMax: 5 });
    expect(progressFor({ nps: 9, occasion: "birthday" }, "source")).toMatchObject({ position: 5, totalMin: 6, totalMax: 6 });
  });
  it("fraction is monotonic along a path", () => {
    const a: Answers = { nps: 7, make10: "faster", courtesy: "good", occasion: "festival", timing: "3_6_months" };
    const f = questionPath(a).map((q) => progressFor(a, q).fraction);
    for (let i = 1; i < f.length; i++) expect(f[i]!).toBeGreaterThan(f[i - 1]!);
  });
});

describe("completeness", () => {
  it("remarks are optional", () => {
    expect(checkComplete({ nps: 2, issue: "billing", courtesy: "poor", callback: "no" }).ok).toBe(true);
  });
  it("lists missing required questions", () => {
    expect(checkComplete({ nps: 9, loved: "value", occasion: "engagement" }).missing).toEqual(["timing", "source"]);
  });
  it("no score is never complete", () => expect(checkComplete({}).ok).toBe(false));
});

describe("legacy payload compatibility", () => {
  it("builds the original summary string", () => {
    const a: Answers = { nps: 10, loved: "designs", occasion: "wedding", timing: "1_3_months", source: "friends_family", note: "Superb", consent: true };
    expect(legacySummary(a)).toBe("Loved: Designs & collection | Occasion: Wedding in family (1–3 months) | Heard via: Friends / family | Note: Superb [OK to share]");
  });
  it("detractor callback summary", () => {
    expect(legacySummary({ nps: 1, issue: "design_not_found", courtesy: "fair", callback: "yes" })).toBe("Issue: Didn't find the right design | Callback: YES");
  });
  it("sheet fields mirror the original doPost contract", () => {
    const f = legacySheetFields("MKAB12CD34", { nps: 8, make10: "pricing", courtesy: "good", occasion: "none", note: "ok" });
    expect(f).toEqual({ ref: "MKAB12CD34", score: "8", remarks: "To make it 10: Better pricing / offers | Note: ok", occasion: "", timing: "", review: "", callback: "" });
  });
  it("review is only populated with explicit consent", () => {
    expect(legacySheetFields("R", { nps: 9, note: "Lovely", loved: "trust" }).review).toBe("");
    expect(legacySheetFields("R", { nps: 9, note: "Lovely", loved: "trust", consent: true }).review).toBe("Lovely");
  });
  it("form fields use the original walk-in defaults and Yes/No recommend", () => {
    const f = legacyFormFields({ nps: 6, issue: "waiting", courtesy: "excellent", callback: "no" }, {});
    expect(f).toMatchObject({ name: "Walk-in customer", phone: "Not provided", recommend: "No", courtesy: "Excellent" });
    expect(f.improve).toBe("[Score 6/10] Issue: Long waiting time | Callback: No");
    expect(legacyFormFields({ nps: 7 }, { ref: "MK1" }).recommend).toBe("Yes");
  });
  it("every option keeps its original English value", () => {
    expect(OPTIONS.timing.map((o) => o.legacy)).toEqual(["Within 1 month", "1–3 months", "3–6 months"]);
    expect(OPTIONS.occasion.map((o) => o.legacy)).toEqual(["Wedding in family", "Engagement", "Anniversary", "Birthday", "Festival", "Nothing planned"]);
  });
});
