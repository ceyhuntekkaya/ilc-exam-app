/** Değerlendirme listesinin sıralaması ve gruplaması (saf fonksiyonlar). */
import type { ReviewCardItem } from "@/src/features/grading/answerCardModel";

export type SortKey = "question" | "student" | "score";

export const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: "question", label: "Soruya göre" },
  { value: "student", label: "Öğrenciye göre" },
  { value: "score", label: "Puana göre" },
];

/** Sorunun sınavdaki sırası; bilinmiyorsa sona. */
export type QuestionRank = (questionVersionId: string | null | undefined) => number;

function byStudent(a: ReviewCardItem, b: ReviewCardItem) {
  return (
    (a.studentName ?? "").localeCompare(b.studentName ?? "", "tr") ||
    (a.attemptNo ?? 0) - (b.attemptNo ?? 0) ||
    // Kör değerlendirmede ad yoktur: aynı denemenin cevapları yine yan yana kalır.
    a.applicationId.localeCompare(b.applicationId)
  );
}

/** Soruların puanı farklı olduğu için karşılaştırma orandır; puansız cevap null. */
function ratio(item: ReviewCardItem): number | null {
  if (item.finalScore == null) return null;
  return item.examPoints != null && item.examPoints > 0 ? item.finalScore / item.examPoints : item.finalScore;
}

/** "Puana göre": yüksekten düşüğe, puansızlar sonda. */
export function sortAnswers<T extends ReviewCardItem>(items: T[], sort: SortKey, rank: QuestionRank): T[] {
  const byQuestion = (a: T, b: T) =>
    rank(a.questionVersionId) - rank(b.questionVersionId) ||
    (a.questionVersionId ?? "").localeCompare(b.questionVersionId ?? "");
  return [...items].sort((a, b) => {
    if (sort === "student") return byStudent(a, b) || byQuestion(a, b);
    if (sort === "score") {
      const left = ratio(a);
      const right = ratio(b);
      if (left !== right) {
        if (left == null) return 1;
        if (right == null) return -1;
        return right - left;
      }
    }
    return byQuestion(a, b) || byStudent(a, b);
  });
}

export type AnswerGroup<T> = { key: string; title: string | null; items: T[] };

/** Sıralanmış listeyi soru ya da deneme başlıklarına böler; puana göre tek düz listedir. */
export function groupAnswers<T extends ReviewCardItem>(
  sorted: T[],
  sort: SortKey,
  questionLabel: (item: T) => string,
): AnswerGroup<T>[] {
  if (sort === "score") return sorted.length > 0 ? [{ key: "all", title: null, items: sorted }] : [];
  const groups: AnswerGroup<T>[] = [];
  for (const item of sorted) {
    const key = sort === "question" ? (item.questionVersionId ?? "") : item.applicationId;
    const last = groups[groups.length - 1];
    if (last && last.key === key) {
      last.items.push(item);
      continue;
    }
    const attempt = item.attemptNo && item.attemptNo > 1 ? ` · ${item.attemptNo}. deneme` : "";
    const title = sort === "question" ? questionLabel(item) : `${item.studentName?.trim() || "Öğrenci"}${attempt}`;
    groups.push({ key, title, items: [item] });
  }
  return groups;
}
