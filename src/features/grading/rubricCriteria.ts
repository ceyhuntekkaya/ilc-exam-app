/**
 * Rubrikli soruda öğretmen puanı ölçütlerden çıkar (2026-12-04). Öğretmen her ölçütü işaretler; yüzde ve soru puanı
 * buradan hesaplanır, elle yazılmaz. Sunucu (`RubricScoring` → `ExamScoreScale`) puanı aynı formülle yeniden hesaplar
 * ve yalnız kendi hesabını kaydeder; buradaki hesap ekranda önizlemedir, iki taraf aynı sonucu vermelidir.
 *
 * Neden: öğretmen bütüncül puan verip ölçütleri AI'da bıraktığında veli karnesindeki ölçüt çubukları puanla çelişiyordu.
 */
import type { Choice, Criterion, RubricPanel } from "@/src/api/generated/models";
import { awardFromPercent } from "@/src/features/grading/answerCardModel";

/** Ölçüt kimliği → işaret: SCALE için seviye kimliği, CHECK/PENALTY için "yes" / "no". */
export type CriteriaDraft = Record<string, string>;

export const YES = "yes";
export const NO = "no";

/** Rubrik paneli olan ve en az bir ölçüt taşıyan soru. */
export function hasRubric(panel: RubricPanel | null | undefined): panel is RubricPanel {
  return Boolean(panel && (panel.criteria?.length ?? 0) > 0);
}

/** Sunucudaki işaretler taslağa. */
export function criteriaFromChoices(choices: Choice[] | null | undefined): CriteriaDraft {
  const out: CriteriaDraft = {};
  for (const choice of choices ?? []) {
    if (!choice.criterionId) continue;
    if (choice.levelId) out[choice.criterionId] = choice.levelId;
    else if (choice.met != null) out[choice.criterionId] = choice.met ? YES : NO;
  }
  return out;
}

/**
 * Ekranın başladığı işaretler. Kayıtlı puan işaretlerden ÇIKMIYORSA (öğretmen eskiden ölçütsüz puan verdi; işaretler
 * AI'nın) ölçütler boş başlar: AI önerisi öğretmenin kararı gibi görünüp toplu kayıtla puanı sessizce değiştirmesin.
 */
export function initialCriteria(panel: RubricPanel): CriteriaDraft {
  return panel.backed ? criteriaFromChoices(panel.choices) : {};
}

/** Kayıtlı puan ölçütlerle desteklenmiyor ama elde AI'nın işaretleri var (öğretmen isterse öneri olarak doldurur). */
export function hasSuggestion(panel: RubricPanel): boolean {
  return !panel.backed && (panel.choices?.length ?? 0) > 0;
}

function valid(criterion: Criterion, value: string | undefined): boolean {
  if (value == null || value === "") return false;
  if (criterion.kind === "SCALE") return (criterion.levels ?? []).some((level) => level.id === value);
  return value === YES || value === NO;
}

/** Her ölçüt geçerli bir işaret taşıyor mu. */
export function criteriaComplete(panel: RubricPanel, draft: CriteriaDraft): boolean {
  return (panel.criteria ?? []).every((criterion) => criterion.id != null && valid(criterion, draft[criterion.id]));
}

/** İşaretlenmemiş ölçüt sayısı. */
export function missingCount(panel: RubricPanel, draft: CriteriaDraft): number {
  return (panel.criteria ?? []).filter((criterion) => criterion.id == null || !valid(criterion, draft[criterion.id]))
    .length;
}

/** Ölçütün bu işaretle kazandırdığı ham puan (ağırlık uygulanmamış). */
function pointsOf(criterion: Criterion, value: string): number {
  if (criterion.kind === "SCALE") return criterion.levels?.find((level) => level.id === value)?.points ?? 0;
  return value === YES ? (criterion.points ?? 0) : 0;
}

/** Rubriğin ulaşılabilir en yüksek ham puanı (sunucu `RubricDefinition.maxRawScore`; ceza ve ağırlık katılmaz). */
function maxRaw(criteria: Criterion[]): number {
  let total = 0;
  for (const criterion of criteria) {
    if (criterion.kind === "CHECK") total += criterion.points ?? 0;
    else if (criterion.kind === "SCALE") {
      total += Math.max(0, ...(criterion.levels ?? []).map((level) => level.points ?? 0));
    }
  }
  return total;
}

/** On binde birlik tam sayı: kayan noktalı toplam 77,5'i 77,4999 yapıp yuvarlamayı kaydırmasın. */
const SCALE = 10000;
const fixed = (value: number) => Math.round(value * SCALE);

/**
 * Yüzde (0–100, tam sayı). Sunucudaki `RubricScoring.raw` + `ExamScoreScale.percent`: CHECK/SCALE eklenir, PENALTY
 * düşülür, ağırlıkla çarpılır, [0, en yüksek] aralığına sıkıştırılıp 2 haneye ve sonra tam sayıya (yarım yukarı)
 * yuvarlanır. Ölçütler eksikse null.
 */
export function percentFromCriteria(panel: RubricPanel, draft: CriteriaDraft): number | null {
  const criteria = panel.criteria ?? [];
  if (!criteriaComplete(panel, draft)) return null;
  let total = 0;
  for (const criterion of criteria) {
    const weighted = fixed(pointsOf(criterion, draft[criterion.id as string]) * (criterion.weight ?? 1));
    total += criterion.kind === "PENALTY" ? -weighted : weighted;
  }
  const max = fixed(maxRaw(criteria));
  const clamped = Math.min(Math.max(total, 0), max);
  // 2 haneye yarım yukarı (sunucu PartScore.finalize), sonra tam sayıya yarım yukarı.
  const hundredths = Math.round(clamped / (SCALE / 100));
  return Math.min(100, Math.max(0, Math.round(hundredths / 100)));
}

/** Yüzde ve sınavdaki soru puanı (0,5 adım) metin olarak; ölçütler eksikse boş. */
export function scoreFromCriteria(
  panel: RubricPanel,
  draft: CriteriaDraft,
  examPoints: number | null | undefined,
): { percent: string; score: string } {
  const percent = percentFromCriteria(panel, draft);
  if (percent == null) return { percent: "", score: "" };
  return { percent: String(percent), score: awardFromPercent(percent, examPoints) };
}

/** Sunucuya giden işaretler (ölçüt sırasıyla). */
export function choicesOf(panel: RubricPanel, draft: CriteriaDraft): Choice[] {
  return (panel.criteria ?? []).flatMap((criterion): Choice[] => {
    const value = criterion.id ? draft[criterion.id] : undefined;
    if (!criterion.id || value == null) return [];
    return criterion.kind === "SCALE"
      ? [{ criterionId: criterion.id, levelId: value }]
      : [{ criterionId: criterion.id, met: value === YES }];
  });
}

export function sameCriteria(a: CriteriaDraft, b: CriteriaDraft): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const key of keys) if ((a[key] ?? "") !== (b[key] ?? "")) return false;
  return true;
}
