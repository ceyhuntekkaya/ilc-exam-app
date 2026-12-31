import type { CardSettings } from "@/src/api/generated/models";

export type CardForm = {
  mode: "" | "POINTS" | "ACHIEVEMENT";
  cefr: boolean;
  textbook: boolean;
  /** Basan kişi girer; hazır değer yoktur. */
  threshold: string;
  minEvidence: string;
};

export const EMPTY_FORM: CardForm = { mode: "", cefr: true, textbook: true, threshold: "", minEvidence: "" };

function wholeNumber(value: string) {
  return /^\d+$/.test(value.trim()) ? Number(value.trim()) : Number.NaN;
}

export function buildSettings(form: CardForm): { settings: CardSettings; problem: null } | { settings: null; problem: string } {
  const fail = (problem: string) => ({ settings: null, problem });
  if (!form.mode) return fail("Gösterimi seçin: puan ya da gösterdi / henüz göstermedi.");
  const frameworks: NonNullable<CardSettings["frameworks"]> = [];
  if (form.cefr) frameworks.push("CEFR");
  if (form.textbook) frameworks.push("ILC");
  if (frameworks.length === 0) return fail("En az bir kazanım grubu seçin.");
  if (form.mode === "POINTS") return { settings: { mode: "POINTS", frameworks }, problem: null };
  const thresholdPercent = wholeNumber(form.threshold);
  if (!(thresholdPercent >= 1 && thresholdPercent <= 100)) return fail("\"Gösterdi\" eşiğini 1 ile 100 arasında girin.");
  const minEvidence = wholeNumber(form.minEvidence);
  if (!(minEvidence >= 1)) return fail("En az kanıt sayısını girin (1 ya da daha büyük).");
  return { settings: { mode: "ACHIEVEMENT", frameworks, thresholdPercent, minEvidence }, problem: null };
}

export function settingsLabel(settings?: CardSettings) {
  if (!settings) return "";
  const groups = (settings.frameworks ?? [])
    .map((f) => (f === "CEFR" ? "CEFR" : f === "ILC" ? "Ders kitabı" : "MEB"))
    .sort()
    .join(" + ");
  return settings.mode === "POINTS"
    ? `Puan · ${groups}`
    : `Gösterdi eşiği %${settings.thresholdPercent} · en az ${settings.minEvidence} kanıt · ${groups}`;
}

export function frameworkLabel(framework?: string) {
  return framework === "CEFR" ? "CEFR" : framework === "ILC" ? "Ders kitabı" : (framework ?? "");
}

const STATUS: Record<string, { label: string; tone: "success" | "danger" | "warning" | "neutral" }> = {
  MET: { label: "Gösterdi", tone: "success" },
  NOT_MET: { label: "Göstermedi", tone: "danger" },
  BLANK: { label: "Boş", tone: "neutral" },
  PENDING: { label: "Değerlendirme bekliyor", tone: "warning" },
  UNAVAILABLE: { label: "Belirlenemedi", tone: "warning" },
};

export function itemStatus(status?: string) {
  return STATUS[status ?? ""] ?? { label: status ?? "—", tone: "neutral" as const };
}
