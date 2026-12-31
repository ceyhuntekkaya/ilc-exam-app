"use client";

import {
  issueOutcomeCards,
  listOutcomeCardIssues,
  previewOutcomeCards,
} from "@/src/api/generated/outcome-card-controller/outcome-card-controller";
import type { CardRequest, IssueSummary, Preview } from "@/src/api/generated/models";
import {
  Button,
  Checkbox,
  ConfirmDialog,
  ErrorState,
  Field,
  IconFile,
  Input,
  SectionTable,
  SectionToolbar,
  errorMessage,
  notify,
} from "@/src/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { downloadParentReportsForIssue, fetchPdf, triggerDownload } from "../downloadReportCardsPdf";
import { EMPTY_FORM, buildSettings, frameworkLabel, settingsLabel, type CardForm } from "./outcomeCardModel";

export type CardScope = Required<Omit<CardRequest, "settings">>;

function when(value?: string) {
  return value ? new Date(value).toLocaleString("tr-TR", { dateStyle: "short", timeStyle: "short" }) : "";
}

/**
 * Kazanım karnesi basımı. Eşik ve en az kanıt basan kişiden o anda alınır. Basım, yalnız ekrandaki ayarlarla
 * alınmış bir önizlemeden sonra açılır: görülmemiş bir eşikle karne basılmaz.
 */
export function OutcomeCardPanel({ companyId, scope }: { companyId: string; scope: CardScope }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<CardForm>(EMPTY_FORM);
  const [seen, setSeen] = useState<{ key: string; preview: Preview } | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [downloading, setDownloading] = useState<string | null>(null);
  const built = buildSettings(form);
  const request: CardRequest | null = built.settings ? { ...scope, settings: built.settings } : null;
  const requestKey = request ? JSON.stringify(request) : "";
  const preview = seen && seen.key === requestKey ? seen.preview : null;
  const achievement = form.mode === "ACHIEVEMENT";

  const issuesKey = ["outcome-card-issues", companyId, scope.branchId, scope.examVersionId];
  const issuesQ = useQuery({
    queryKey: issuesKey,
    queryFn: ({ signal }) => listOutcomeCardIssues(companyId, scope, { signal }),
  });

  const previewing = useMutation({
    mutationFn: async (body: CardRequest) => ({
      key: JSON.stringify(body),
      preview: (await previewOutcomeCards(companyId, body)).data as Preview,
    }),
    onSuccess: setSeen,
    onError: (err) => notify.error(errorMessage(err, "Önizleme alınamadı")),
  });

  async function download(issue: IssueSummary) {
    setDownloading(issue.issueId!);
    try {
      const blob = await fetchPdf(`/api/backend/report/companies/${companyId}/outcome-cards/${issue.issueId}/pdf`);
      triggerDownload(blob, `kazanim-karneleri-${issue.issueNo}.pdf`);
    } catch (err) {
      notify.error(errorMessage(err, "PDF indirilemedi"));
    } finally {
      setDownloading(null);
    }
  }

  async function downloadParent(issue: IssueSummary) {
    setDownloading(`parent:${issue.issueId}`);
    try {
      await downloadParentReportsForIssue(companyId, issue.issueId!, issue.issueNo);
    } catch (err) {
      notify.error(errorMessage(err, "Veli karnesi indirilemedi"));
    } finally {
      setDownloading(null);
    }
  }

  const issuing = useMutation({
    mutationFn: async (body: CardRequest) => (await issueOutcomeCards(companyId, body)).data as IssueSummary,
    onSuccess: (issue) => {
      setConfirming(false);
      notify.success(`${issue.cards} karne basıldı (basım no ${issue.issueNo})`);
      void queryClient.invalidateQueries({ queryKey: issuesKey });
      void download(issue);
    },
    onError: (err) => {
      setConfirming(false);
      notify.error(errorMessage(err, "Karne basılamadı"));
    },
  });

  const set = (patch: Partial<CardForm>) => setForm((current) => ({ ...current, ...patch }));
  const issues = (issuesQ.data?.data ?? []) as IssueSummary[];

  return (
    <div className="grid gap-4">
      <form
        className="grid gap-4 rounded-xl border border-border bg-surface p-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (request) previewing.mutate(request);
        }}
      >
        <fieldset className="grid gap-2">
          <legend className="mb-1 text-sm font-semibold text-fg">Karnede ne görünsün?</legend>
          {(
            [
              ["ACHIEVEMENT", "Gösterdi / Henüz göstermedi"],
              ["POINTS", "Puan"],
            ] as const
          ).map(([value, label]) => (
            <label key={value} className="flex min-h-9 items-center gap-2 text-sm">
              <input type="radio" name="card-mode" value={value} checked={form.mode === value} onChange={() => set({ mode: value })} />
              {label}
            </label>
          ))}
        </fieldset>
        <fieldset className="flex flex-wrap gap-4">
          <legend className="mb-1 text-sm font-semibold text-fg">Kazanım grubu</legend>
          <Checkbox label="CEFR" checked={form.cefr} onChange={(e) => set({ cefr: e.target.checked })} />
          <Checkbox label="Ders kitabı" checked={form.textbook} onChange={(e) => set({ textbook: e.target.checked })} />
        </fieldset>
        {achievement ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={'"Gösterdi" eşiği (%)'} hint="Kazanımı doğrudan ölçen maddelerde gereken en düşük başarı. Veli karnesinde hedef çizgisi olarak görünür.">
              <Input inputMode="numeric" value={form.threshold} onChange={(e) => set({ threshold: e.target.value })} />
            </Field>
            <Field label="En az kanıt (madde)" hint="Bundan az madde varsa karnede “Yeterli kanıt yok” yazar.">
              <Input inputMode="numeric" value={form.minEvidence} onChange={(e) => set({ minEvidence: e.target.value })} />
            </Field>
          </div>
        ) : null}
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" variant="secondary" loading={previewing.isPending} disabled={!request}>
            Önizle
          </Button>
          <Button type="button" variant="primary" icon={<IconFile />} disabled={!preview || !preview.students} onClick={() => setConfirming(true)}>
            Karneleri bas
          </Button>
          <span className="text-xs text-fg-muted" role="status">
            {built.problem ?? (preview ? "" : "Basmadan önce bu ayarlarla önizleme alın.")}
          </span>
        </div>
      </form>

      {preview ? (
        <SectionTable
          columns={
            achievement
              ? ["Kazanım", { label: "Gösterdi", align: "right" }, { label: "Henüz göstermedi", align: "right" }, { label: "Yeterli kanıt yok", align: "right" }]
              : ["Kazanım", { label: "Ölçülemeyen öğrenci", align: "right" }]
          }
          empty="Seçilen grupta bu sınava bağlı kazanım yok"
          emptyTone="neutral"
          toolbar={
            <SectionToolbar count={preview.students ?? 0} noun="öğrenci">
              <span className="text-xs text-fg-muted">
                Yazma ve konuşmada {preview.aiDecisions ?? 0} madde kararı · {preview.teacherOverrides ?? 0} öğretmen düzeltmesi
              </span>
            </SectionToolbar>
          }
          rows={(preview.outcomes ?? []).map((row) => {
            const name = (
              <span key="n" className="grid gap-0.5">
                <span>{row.description}</span>
                <span className="text-xs text-fg-subtle">
                  {frameworkLabel(row.framework)} · {row.code}
                  {row.undeterminedItems ? ` · ${row.undeterminedItems} belirlenemeyen madde` : ""}
                </span>
              </span>
            );
            const count = (key: string, value?: number) => <span key={key} className="numeric">{value ?? 0}</span>;
            return achievement
              ? [name, count("s", row.shown), count("y", row.notYet), count("i", row.insufficient)]
              : [name, count("i", row.insufficient)];
          })}
        />
      ) : null}

      {issuesQ.isError ? (
        <ErrorState error={issuesQ.error} onRetry={() => void issuesQ.refetch()} compact />
      ) : (
        <SectionTable
          columns={["Basım", "Ayarlar", { label: "Karne", align: "right" }, ""]}
          empty="Bu şube için henüz kazanım karnesi basılmadı"
          emptyTone="neutral"
          rows={issues.map((issue) => [
            <span key="n" className="grid">
              <span className="font-semibold">No {issue.issueNo}</span>
              <span className="text-xs text-fg-subtle">{when(issue.createdAt)}</span>
            </span>,
            <span key="s">{settingsLabel(issue.settings)}</span>,
            <span key="c" className="numeric">{issue.cards}</span>,
            <span key="d" className="flex flex-wrap justify-end gap-2">
              <Button type="button" size="sm" variant="secondary" icon={<IconFile />} loading={downloading === issue.issueId} onClick={() => void download(issue)}>
                Kazanım karnesi
              </Button>
              {issue.settings?.mode === "ACHIEVEMENT" ? (
                <Button type="button" size="sm" variant="primary" icon={<IconFile />} loading={downloading === `parent:${issue.issueId}`} onClick={() => void downloadParent(issue)}>
                  Veli karnesi
                </Button>
              ) : null}
            </span>,
          ])}
        />
      )}

      <ConfirmDialog
        open={confirming}
        title="Karneler basılsın mı?"
        description={`${preview?.students ?? 0} öğrenci · ${settingsLabel(built.settings ?? undefined)}. Basılan karne değiştirilemez; ayar ya da kazanım düzeltmesi yeni bir basım oluşturur.`}
        confirmLabel="Bas"
        tone="primary"
        pending={issuing.isPending}
        onClose={() => setConfirming(false)}
        onConfirm={() => request && issuing.mutate(request)}
      />
    </div>
  );
}
