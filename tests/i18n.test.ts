import { describe, expect, it } from "vitest";
import { DICTIONARIES, LANGS, format } from "@/lib/i18n";
import { OPTIONS, type ChoiceQuestionId } from "@/lib/questionnaire/definition";

function flatten(o: unknown, prefix = ""): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(o as Record<string, unknown>)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (typeof v === "string") out[key] = v;
    else Object.assign(out, flatten(v, key));
  }
  return out;
}

const en = flatten(DICTIONARIES.en);

describe("translations", () => {
  for (const lang of LANGS) {
    const d = flatten(DICTIONARIES[lang]);
    it(`${lang}: has exactly the English keys`, () => expect(Object.keys(d).sort()).toEqual(Object.keys(en).sort()));
    it(`${lang}: no empty strings`, () => {
      for (const [k, v] of Object.entries(d)) expect(v.trim(), k).not.toBe("");
    });
    it(`${lang}: keeps every placeholder`, () => {
      for (const [k, v] of Object.entries(en)) {
        const ph = (v.match(/\{\w+\}/g) ?? []).sort();
        expect((d[k]!.match(/\{\w+\}/g) ?? []).sort(), `${lang} ${k}`).toEqual(ph);
      }
    });
    it(`${lang}: labels every canonical answer option`, () => {
      for (const q of Object.keys(OPTIONS) as ChoiceQuestionId[]) {
        const labels = DICTIONARIES[lang].options[q] as Record<string, string>;
        expect(Object.keys(labels).sort(), `${lang} ${q}`).toEqual(OPTIONS[q].map((o) => o.id).sort());
      }
    });
  }
  it("English option labels equal the original canonical values", () => {
    for (const q of Object.keys(OPTIONS) as ChoiceQuestionId[]) {
      for (const o of OPTIONS[q]) expect((DICTIONARIES.en.options[q] as Record<string, string>)[o.id]).toBe(o.legacy);
    }
  });
  it("format() fills placeholders and leaves unknown ones", () => {
    expect(format("Dear {name},", { name: "Priya" })).toBe("Dear Priya,");
    expect(format("{a} {b}", { a: 1 })).toBe("1 {b}");
  });
});
