import type { RubricPanel } from "@/src/api/generated/models";
import {
  NO,
  YES,
  choicesOf,
  criteriaComplete,
  initialCriteria,
  hasSuggestion,
  missingCount,
  percentFromCriteria,
  sameCriteria,
  scoreFromCriteria,
  type CriteriaDraft,
} from "@/src/features/grading/rubricCriteria";
import { describe, expect, it } from "vitest";

const LABELS = ["Not shown", "Limited", "Partial", "Good", "Strong"];

/**
 * Sunucudaki 4. sınıf Form A rubriklerinin yapısı (backend `RubricFixtures` ile aynı): n soru maddesi (CHECK) ve dört
 * seviyeli dil ölçütleri (SCALE, seviye 0–4, seviye puanı en yükseğin 0, ¼, ½, ¾, 1 katı).
 */
function panel(checks: number[], scales: [string, number][], extra: Partial<RubricPanel> = {}): RubricPanel {
  return {
    rubricVersionId: "r1",
    backed: true,
    choicesSource: "AI",
    choices: [],
    criteria: [
      ...checks.map((points, i) => ({ id: `q${i + 1}`, kind: "CHECK", text: `Q${i + 1} task`, points, weight: 1, levels: [] })),
      ...scales.map(([name, max]) => ({
        id: name,
        kind: "SCALE",
        text: `${name}: description`,
        weight: 1,
        levels: LABELS.map((label, l) => ({ id: `${name}_${l}`, label, points: (max * l) / 4 })),
      })),
    ],
    ...extra,
  };
}

function marks(p: RubricPanel, met: string[], levels: Record<string, number>): CriteriaDraft {
  const out: CriteriaDraft = {};
  for (const c of p.criteria ?? []) {
    out[c.id as string] = c.kind === "SCALE" ? `${c.id}_${levels[c.id as string]}` : met.includes(c.id as string) ? YES : NO;
  }
  return out;
}

const picnic = panel([10, 10, 10, 10, 10], [["vocabulary", 25], ["grammar", 25]]);
const maya = panel([12.5, 12.5, 12.5, 12.5], [["vocabulary", 20], ["grammar", 30]]);
const alex = panel([10, 10, 10, 10, 10], [["communication", 10], ["vocabulary", 20], ["grammar", 20]]);
const picnicPlan = panel([10, 10, 10, 10, 10], [["organisation", 10], ["vocabulary", 20], ["grammar", 20]]);

describe("rubricCriteria", () => {
  it("reproduces the server's scores for the real ILC-549D48 answers", () => {
    // Backend RubricScoringTest ile aynı işaretler ve aynı sonuç (sınav ölçeği)
    expect(scoreFromCriteria(picnic, marks(picnic, ["q1", "q5"], { vocabulary: 2, grammar: 2 }), 10)).toEqual({
      percent: "45",
      score: "4.5",
    });
    expect(scoreFromCriteria(picnic, marks(picnic, ["q1", "q2", "q3", "q4"], { vocabulary: 2, grammar: 2 }), 8)).toEqual({
      percent: "65",
      score: "5",
    });
    // 37,5 + 15 + 10 = 62,5 → %63 (yarım yukarı) → 9 puanda 5,5
    expect(scoreFromCriteria(maya, marks(maya, ["q1", "q2", "q3"], { vocabulary: 2, grammar: 2 }), 9)).toEqual({
      percent: "63",
      score: "5.5",
    });
    expect(
      scoreFromCriteria(alex, marks(alex, ["q3", "q4", "q5"], { communication: 1, vocabulary: 2, grammar: 2 }), 10),
    ).toEqual({ percent: "53", score: "5.5" });
    expect(
      scoreFromCriteria(picnicPlan, marks(picnicPlan, ["q2", "q3"], { organisation: 1, vocabulary: 2, grammar: 2 }), 15),
    ).toEqual({ percent: "43", score: "6.5" });
  });

  it("matches the server's teacher-review example (77,5 → %78 → 8 of 10)", () => {
    expect(percentFromCriteria(picnic, marks(picnic, ["q1", "q2", "q3", "q5"], { vocabulary: 3, grammar: 3 }))).toBe(78);
    expect(percentFromCriteria(picnic, marks(picnic, ["q1", "q2", "q3", "q4", "q5"], { vocabulary: 4, grammar: 4 }))).toBe(100);
  });

  it("applies weights, subtracts penalties and clamps to the rubric range", () => {
    const p: RubricPanel = {
      backed: true,
      criteria: [
        { id: "a", kind: "CHECK", points: 40, weight: 1 },
        { id: "b", kind: "CHECK", points: 60, weight: 0.5 },
        { id: "late", kind: "PENALTY", points: 50, weight: 1 },
      ],
    };
    expect(percentFromCriteria(p, { a: YES, b: YES, late: NO })).toBe(70);
    expect(percentFromCriteria(p, { a: YES, b: NO, late: YES })).toBe(0); // 40 − 50 → 0'a sıkışır
  });

  it("gives no score until every criterion is marked", () => {
    const partial = marks(picnic, ["q1"], { vocabulary: 2, grammar: 2 });
    delete partial.grammar;
    expect(criteriaComplete(picnic, partial)).toBe(false);
    expect(missingCount(picnic, partial)).toBe(1);
    expect(scoreFromCriteria(picnic, partial, 10)).toEqual({ percent: "", score: "" });
    expect(criteriaComplete(picnic, { ...partial, grammar: "grammar_9" })).toBe(false); // rubrikte olmayan seviye
  });

  it("starts empty when the stored score is not backed by the marks, so the AI suggestion never saves silently", () => {
    const choices = [
      { criterionId: "q1", met: true },
      { criterionId: "vocabulary", levelId: "vocabulary_2" },
    ];
    expect(initialCriteria({ ...picnic, backed: true, choices })).toEqual({ q1: YES, vocabulary: "vocabulary_2" });
    const changed = { ...picnic, backed: false, choices };
    expect(initialCriteria(changed)).toEqual({});
    expect(hasSuggestion(changed)).toBe(true);
    expect(hasSuggestion({ ...picnic, backed: false, choices: [] })).toBe(false);
  });

  it("sends one choice per criterion in rubric order", () => {
    const m = marks(picnic, ["q2"], { vocabulary: 1, grammar: 3 });
    expect(choicesOf(picnic, m)).toEqual([
      { criterionId: "q1", met: false },
      { criterionId: "q2", met: true },
      { criterionId: "q3", met: false },
      { criterionId: "q4", met: false },
      { criterionId: "q5", met: false },
      { criterionId: "vocabulary", levelId: "vocabulary_1" },
      { criterionId: "grammar", levelId: "grammar_3" },
    ]);
    expect(sameCriteria(m, { ...m })).toBe(true);
    expect(sameCriteria(m, { ...m, q1: YES })).toBe(false);
    expect(sameCriteria({}, { q1: "" })).toBe(true);
  });
});
