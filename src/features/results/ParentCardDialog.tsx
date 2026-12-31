"use client";

import { listOutcomeCardIssues } from "@/src/api/generated/outcome-card-controller/outcome-card-controller";
import type { IssueSummary } from "@/src/api/generated/models";
import { Field, FormDialog, Input } from "@/src/ui";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

export type ParentCardScope = {
  instituteId: string;
  academicYearId: string;
  examVersionId: string;
  branchId: string;
};

export type ParentCardSettings = { thresholdPercent: number; minEvidence: number };

const STORAGE_KEY = "ilc.parent-card.settings";

function remembered(): Partial<Record<keyof ParentCardSettings, string>> {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function remember(settings: ParentCardSettings) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // tarayıcı depolaması kapalıysa yalnız hatırlanmaz
  }
}

function whole(value: FormDataEntryValue | null) {
  const text = String(value ?? "").trim();
  return /^\d+$/.test(text) ? Number(text) : Number.NaN;
}

/**
 * Veli karnesi için "Gösterdi" eşiği ve en az kanıt. Karne basımı gerekmez; ama eşik karnede hedef çizgisi olarak
 * göründüğünden hazır değer UYDURULMAZ: önce bu tarayıcıda son girilen, yoksa şubenin son basımındaki değer önerilir.
 */
export function ParentCardDialog({
  open,
  companyId,
  scope,
  title,
  description,
  pending,
  onClose,
  onConfirm,
}: {
  open: boolean;
  companyId: string;
  scope: ParentCardScope;
  title: string;
  description: string;
  pending: boolean;
  onClose: () => void;
  onConfirm: (settings: ParentCardSettings) => void;
}) {
  const [problem, setProblem] = useState<string | null>(null);
  const issuesQ = useQuery({
    queryKey: ["outcome-card-issues", companyId, scope.branchId, scope.examVersionId],
    enabled: open,
    queryFn: ({ signal }) => listOutcomeCardIssues(companyId, scope, { signal }),
  });
  const latest = ((issuesQ.data?.data ?? []) as IssueSummary[]).find((issue) => issue.settings?.mode === "ACHIEVEMENT");
  const saved = open ? remembered() : {};
  const threshold = saved.thresholdPercent ?? String(latest?.settings?.thresholdPercent ?? "");
  const evidence = saved.minEvidence ?? String(latest?.settings?.minEvidence ?? "");

  return (
    <FormDialog
      open={open}
      title={title}
      description={description}
      submitLabel="Karneyi indir"
      pending={pending}
      error={problem}
      onClose={() => {
        setProblem(null);
        onClose();
      }}
      onSubmit={(data) => {
        const thresholdPercent = whole(data.get("thresholdPercent"));
        const minEvidence = whole(data.get("minEvidence"));
        if (!(thresholdPercent >= 1 && thresholdPercent <= 100)) return setProblem("“Gösterdi” eşiğini 1 ile 100 arasında girin.");
        if (!(minEvidence >= 1)) return setProblem("En az kanıt sayısını girin (1 ya da daha büyük).");
        setProblem(null);
        remember({ thresholdPercent, minEvidence });
        onConfirm({ thresholdPercent, minEvidence });
      }}
    >
      <Field label={'"Gösterdi" eşiği (%)'} hint="Kazanımı doğrudan ölçen maddelerde gereken en düşük başarı. Karnede hedef çizgisi olarak görünür.">
        <Input key={`t-${threshold}`} name="thresholdPercent" inputMode="numeric" defaultValue={threshold} />
      </Field>
      <Field label="En az kanıt (madde)" hint="Bundan az madde varsa karnede “Yeterli kanıt yok” yazar.">
        <Input key={`m-${evidence}`} name="minEvidence" inputMode="numeric" defaultValue={evidence} />
      </Field>
    </FormDialog>
  );
}
