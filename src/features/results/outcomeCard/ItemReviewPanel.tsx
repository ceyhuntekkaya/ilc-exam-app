"use client";

import { getItemReview, overrideItemResult } from "@/src/api/generated/outcome-card-controller/outcome-card-controller";
import type { OverrideRequest, ReviewAnswer, ReviewItem } from "@/src/api/generated/models";
import { Badge, Button, EmptyState, ErrorState, Input, Skeleton, errorMessage, notify } from "@/src/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { itemStatus } from "./outcomeCardModel";

/**
 * Öğretmenin yazma/konuşma madde kararlarını kontrol ekranı. Düzeltme yalnız kazanım karnesine yansır; puan değişmez.
 */
export function ItemReviewPanel({ companyId, applicationId, studentName }: { companyId: string; applicationId: string; studentName: string }) {
  const queryClient = useQueryClient();
  const key = ["item-review", companyId, applicationId];
  const reviewQ = useQuery({ queryKey: key, queryFn: ({ signal }) => getItemReview(companyId, applicationId, { signal }) });
  const saving = useMutation({
    mutationFn: (body: OverrideRequest) => overrideItemResult(companyId, applicationId, body),
    onSuccess: (response) => {
      queryClient.setQueryData(key, response);
      notify.success("Karar kaydedildi");
    },
    onError: (err) => notify.error(errorMessage(err, "Karar kaydedilemedi")),
  });

  if (reviewQ.isLoading) return <Skeleton className="h-64 rounded-xl" />;
  if (reviewQ.isError) return <ErrorState error={reviewQ.error} onRetry={() => void reviewQ.refetch()} />;
  const answers = (reviewQ.data?.data ?? []) as ReviewAnswer[];
  if (answers.length === 0) {
    return <EmptyState tone="neutral" title="Kontrol edilecek madde yok" description="Bu denemede yazma ya da konuşma maddesi bulunmuyor." />;
  }
  return (
    <div className="grid gap-4">
      <div>
        <h2 className="text-base font-semibold text-fg">Kazanım kontrolü · {studentName}</h2>
        <p className="text-xs text-fg-muted">Kararlar yapay zekâ destekli değerlendirmeden gelir. Düzeltmeniz yalnız kazanım karnesine yansır, puan değişmez.</p>
      </div>
      {answers.map((answer, index) => (
        <section key={answer.partId} className="grid gap-3 rounded-xl border border-border bg-surface p-4">
          <h3 className="text-sm font-semibold text-fg">Cevap {index + 1}</h3>
          {answer.mediaId ? (
            <audio controls preload="none" className="w-full" src={`/api/backend/companies/${companyId}/applications/${applicationId}/media/${answer.mediaId}/content`} />
          ) : null}
          <p className="whitespace-pre-wrap rounded-md bg-bg px-3 py-2 text-sm">
            {answer.answerText || answer.transcript || "Metin ya da konuşma dökümü yok."}
          </p>
          <ul className="grid gap-3">
            {(answer.items ?? []).map((item) => (
              <ItemRow key={item.itemKey} item={item} pending={saving.isPending} onSave={(body) => saving.mutate(body)} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function ItemRow({ item, pending, onSave }: { item: ReviewItem; pending: boolean; onSave: (body: OverrideRequest) => void }) {
  const [reason, setReason] = useState("");
  const original = itemStatus(item.original);
  const effective = itemStatus(item.effective);
  const save = (status?: "MET" | "NOT_MET") =>
    onSave({ partId: item.partId, itemKey: item.itemKey, status, reason: reason.trim() || undefined });
  return (
    <li className="grid gap-2 border-t border-border pt-3">
      <p className="text-sm text-fg">{item.criterion}</p>
      <div className="flex flex-wrap items-center gap-2 text-xs text-fg-muted">
        <Badge tone={effective.tone} dot>{effective.label}</Badge>
        {item.overridden ? <span>Öğretmen düzeltmesi · sistem kararı: {original.label}{item.reason ? ` · ${item.reason}` : ""}</span> : null}
        {!item.overridden && item.note ? <span>{item.note}</span> : null}
      </div>
      {item.evidence ? <p className="text-xs text-fg-subtle">Yapay zekânın dayandığı bölüm: “{item.evidence}”</p> : null}
      <div className="flex flex-wrap items-center gap-2">
        <Input aria-label={`Gerekçe: ${item.itemKey}`} placeholder="Gerekçe (isteğe bağlı)" maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} wrapperClassName="min-w-48 flex-1" />
        <Button type="button" size="sm" variant="secondary" disabled={pending || item.effective === "MET"} onClick={() => save("MET")}>Gösterdi</Button>
        <Button type="button" size="sm" variant="secondary" disabled={pending || item.effective === "NOT_MET"} onClick={() => save("NOT_MET")}>Göstermedi</Button>
        {item.overridden ? (
          <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={() => save(undefined)}>Düzeltmeyi geri al</Button>
        ) : null}
      </div>
    </li>
  );
}
