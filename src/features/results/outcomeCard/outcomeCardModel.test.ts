import { describe, expect, it } from "vitest";
import { EMPTY_FORM, buildSettings, settingsLabel } from "./outcomeCardModel";

describe("buildSettings", () => {
  it("eşik ve en az kanıt için hazır değer yoktur", () => {
    expect(EMPTY_FORM.mode).toBe("");
    expect(EMPTY_FORM.threshold).toBe("");
    expect(EMPTY_FORM.minEvidence).toBe("");
    expect(buildSettings({ ...EMPTY_FORM, mode: "ACHIEVEMENT" }).problem).toContain("eşiğini");
    expect(buildSettings({ ...EMPTY_FORM, mode: "ACHIEVEMENT", threshold: "70" }).problem).toContain("kanıt");
  });

  it("sınır dışı ve sayı olmayan değeri kabul etmez", () => {
    for (const threshold of ["0", "101", "7,5", "abc"]) {
      expect(buildSettings({ ...EMPTY_FORM, mode: "ACHIEVEMENT", threshold, minEvidence: "1" }).settings).toBeNull();
    }
  });

  it("puan gösteriminde eşik gönderilmez", () => {
    expect(buildSettings({ ...EMPTY_FORM, mode: "POINTS", textbook: false, threshold: "70" }).settings).toEqual({
      mode: "POINTS",
      frameworks: ["CEFR"],
    });
  });

  it("basım ayarlarını okunur yazar", () => {
    const { settings } = buildSettings({ ...EMPTY_FORM, mode: "ACHIEVEMENT", threshold: "60", minEvidence: "2" });
    expect(settingsLabel(settings!)).toBe("Gösterdi eşiği %60 · en az 2 kanıt · CEFR + Ders kitabı");
  });
});
