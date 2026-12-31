"use client";

import type { Criterion, RubricPanel } from "@/src/api/generated/models";
import { formatGradeScore } from "@/src/features/grading/answerCardModel";
import {
  NO,
  YES,
  criteriaFromChoices,
  hasSuggestion,
  missingCount,
  scoreFromCriteria,
  type CriteriaDraft,
} from "@/src/features/grading/rubricCriteria";
import { Badge, Button } from "@/src/ui";

const optionClass =
  "min-h-11 rounded-lg border px-3 py-2 text-left text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-60";
const onClass = "border-primary bg-primary-50 font-medium text-primary-700";
const offClass = "border-border bg-surface text-fg-muted hover:border-fg-subtle";

function points(value: number | null | undefined) {
  return value == null ? "" : formatGradeScore(value);
}

function Options({
  criterion,
  value,
  disabled,
  onPick,
}: {
  criterion: Criterion;
  value: string | undefined;
  disabled: boolean;
  onPick: (value: string) => void;
}) {
  const options =
    criterion.kind === "SCALE"
      ? (criterion.levels ?? []).map((level) => ({
          value: level.id ?? "",
          label: level.label?.trim() || level.id || "",
          detail: `${points(level.points)} p`,
        }))
      : criterion.kind === "PENALTY"
        ? [
            { value: NO, label: "Yok", detail: "" },
            { value: YES, label: "Var", detail: `−${points(criterion.points)} p` },
          ]
        : [
            { value: YES, label: "Karşılandı", detail: `${points(criterion.points)} p` },
            { value: NO, label: "Karşılanmadı", detail: "0 p" },
          ];
  return (
    <div role="radiogroup" aria-label={criterion.text || criterion.id} className="flex flex-wrap gap-2">
      {options.map((option) => {
        const on = value === option.value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={on}
            disabled={disabled}
            className={`${optionClass} ${on ? onClass : offClass}`}
            onClick={() => onPick(option.value)}
          >
            {option.label}
            {option.detail ? <span className="numeric ml-1.5 text-xs text-fg-subtle">{option.detail}</span> : null}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Rubrikli sorunun puanlama paneli: her ölçüt işaretlenir, yüzde ve soru puanı işaretlerden hesaplanır (elle
 * yazılmaz). Kayıtlı puan ölçütlerden çıkmıyorsa (eskiden ölçütsüz verilmiş) öğretmen uyarılır.
 */
export function RubricCriteriaEditor({
  panel,
  draft,
  storedScore,
  examPoints,
  disabled,
  onChange,
}: {
  panel: RubricPanel;
  draft: CriteriaDraft;
  /** Kayıtlı soru puanı (sınav ölçeği); yoksa null. */
  storedScore: number | null;
  examPoints: number | null | undefined;
  disabled: boolean;
  onChange: (next: CriteriaDraft) => void;
}) {
  const missing = missingCount(panel, draft);
  const computed = scoreFromCriteria(panel, draft, examPoints);
  const unbacked = !panel.backed && storedScore != null;
  const changes = unbacked && computed.score !== "" && Number(computed.score) !== storedScore;
  const examMax = examPoints != null ? ` / ${formatGradeScore(examPoints)}` : "";

  return (
    <section className="grid gap-3 rounded-lg border border-border p-3.5" aria-label="Rubrik ölçütleri">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-fg">
          Rubrik ölçütleri
          {panel.backed && panel.choicesSource === "AI" ? <Badge tone="info">AI işaretledi</Badge> : null}
          {panel.backed && panel.choicesSource === "HUMAN" ? <Badge tone="success">Öğretmen işaretledi</Badge> : null}
        </p>
        {hasSuggestion(panel) && !disabled ? (
          <Button type="button" variant="secondary" className="min-h-11" onClick={() => onChange(criteriaFromChoices(panel.choices))}>
            AI işaretlerini doldur
          </Button>
        ) : null}
      </div>
      {unbacked ? (
        <p role="status" className="rounded-lg border border-warning/30 bg-warning-bg px-3.5 py-2.5 text-sm break-words text-warning">
          Kayıtlı puan ({formatGradeScore(storedScore)}
          {examMax}) ölçütlerle verilmemiş; veli karnesinde ölçüt çubukları bu yüzden gösterilmiyor. Ölçütleri işaretleyip
          kaydedin: puan ölçütlerden hesaplanır
          {changes ? ` ve ${computed.score}${examMax} olur` : ""}.
        </p>
      ) : null}
      <ol className="grid gap-3">
        {(panel.criteria ?? []).map((criterion, position) => (
          <li key={criterion.id ?? position} className="grid gap-1.5">
            <p className="text-sm text-fg">
              <span className="numeric mr-1.5 text-fg-subtle">{position + 1}.</span>
              {criterion.text || criterion.id}
              {criterion.weight != null && criterion.weight !== 1 ? (
                <span className="numeric ml-1.5 text-xs text-fg-subtle">×{formatGradeScore(criterion.weight)}</span>
              ) : null}
            </p>
            <Options
              criterion={criterion}
              value={criterion.id ? draft[criterion.id] : undefined}
              disabled={disabled}
              onPick={(value) => criterion.id && onChange({ ...draft, [criterion.id]: value })}
            />
          </li>
        ))}
      </ol>
      <p className="numeric text-sm font-medium text-fg" aria-live="polite">
        {missing > 0
          ? `${missing} ölçüt işaretlenmedi`
          : `Ölçütlerden: %${computed.percent} · ${computed.score}${examMax} puan`}
      </p>
    </section>
  );
}
