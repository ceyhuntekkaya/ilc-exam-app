import { describe, expect, it } from "vitest";
import { awardFromPercent, percentFromAward } from "./answerCardModel";

describe("yüzde ↔ sınav puanı (sunucudaki ExamScoreScale ile aynı)", () => {
  it.each([
    [38, 10, "4"],
    [70, 5, "3.5"],
    [100, 1.25, "1.25"],
    [0, 12, "0"],
    [99, 1.25, "1"],
  ])("%i%% ve %d puanlık soru → %s", (percent, points, award) => {
    expect(awardFromPercent(percent, points)).toBe(award);
  });

  it("yarım puan yazılınca yüzde aynı puana geri döner", () => {
    for (let half = 0; half <= 24; half += 1) {
      const award = half / 2;
      expect(awardFromPercent(Number(percentFromAward(award, 12)), 12)).toBe(String(award));
    }
  });
});
