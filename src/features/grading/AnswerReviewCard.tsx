"use client";

import {
  LANE_COPY,
  answerText,
  awardFromPercent,
  formatGradeScore,
  interactionLabel,
  laneOf,
  mediaIdsOf,
  mediaSrc,
  overLimitNote,
  percentFromAward,
  whole,
  type Lane,
  type MediaTranscript,
  type ReviewCardItem,
} from "@/src/features/grading/answerCardModel";
import { answerBadges, isUnreviewedAi } from "@/src/features/grading/aiGradingModel";
import { RubricCriteriaEditor } from "@/src/features/grading/RubricCriteriaEditor";
import { hasRubric, scoreFromCriteria, type CriteriaDraft } from "@/src/features/grading/rubricCriteria";
import { Badge, Button, Field, Input, Textarea } from "@/src/ui";
import { useState, type ReactNode } from "react";

/**
 * `criteria`: rubrikli soruda ölçüt işaretleri. Verilirse yüzde ve puan alanları yerine ölçüt paneli çıkar; yüzde ve
 * puan işaretlerden hesaplanıp `percent`/`score` olarak taslağa yazılır.
 */
export type CardDraft = { percent: string; score: string; rationale: string; feedback: string; criteria?: CriteriaDraft };

const actionClass = "min-h-11 w-full whitespace-nowrap md:w-auto";

/** Kartın cevap araçları (metin, ses, AI, soru) tek satırda; dar ekranda alta sarar. */
function Toolbar({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center justify-end gap-2">{children}</div>;
}

/** Tek ses kaydı: oynatıcı, sağında araçlar; altında konuşma metni. */
function AudioRow({
  src,
  transcript,
  listening,
  busy,
  overLimitBadge,
  onTranscribe,
  onSave,
  actions,
}: {
  src: string;
  transcript?: MediaTranscript;
  listening: boolean;
  busy: boolean;
  overLimitBadge: ReactNode;
  onTranscribe?: () => void;
  onSave?: (text: string) => Promise<boolean>;
  actions: ReactNode;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const ready = transcript?.status === "READY";
  const settled = !listening && (ready || transcript?.status === "FAILED");
  const editSave = settled ? onSave : undefined;

  async function submit() {
    if (!onSave || draft == null) return;
    setSaving(true);
    try {
      if (await onSave(draft)) setDraft(null);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <audio controls preload="none" src={src} className="min-w-60 flex-1" />
        {editSave && draft == null ? (
          <Button
            type="button"
            variant="secondary"
            className={actionClass}
            disabled={busy}
            onClick={() => setDraft(transcript?.transcript ?? "")}
          >
            {ready ? "Metni düzelt" : "Metni elle yaz"}
          </Button>
        ) : null}
        {onTranscribe ? (
          <Button
            type="button"
            variant="secondary"
            className={actionClass}
            loading={listening}
            disabled={busy && !listening}
            onClick={onTranscribe}
          >
            {ready || transcript?.status === "FAILED" ? "Sesi yeniden tanımla" : "Sesi tanımla"}
          </Button>
        ) : null}
        {actions}
      </div>
      {overLimitBadge}
      {listening ? <p className="text-sm text-fg-muted">Dinleniyor…</p> : null}
      {draft != null ? (
        <div className="grid gap-2">
          <Field label="Konuşma metni" hint="Kaydı dinleyip yalnız öğrencinin söylediğini yazın.">
            <Textarea rows={5} value={draft} disabled={saving} onChange={(e) => setDraft(e.target.value)} />
          </Field>
          <Toolbar>
            <Button type="button" variant="secondary" className="min-h-11" disabled={saving} onClick={() => setDraft(null)}>
              Vazgeç
            </Button>
            <Button
              type="button"
              className="min-h-11"
              loading={saving}
              disabled={draft.trim() === "" || (busy && !saving)}
              onClick={() => void submit()}
            >
              Metni kaydet
            </Button>
          </Toolbar>
        </div>
      ) : !listening && ready ? (
        <div className="rounded-lg bg-bg px-3.5 py-3">
          <p className="mb-1 flex flex-wrap items-center gap-2 text-xs font-medium text-fg-subtle">
            Metin
            {transcript?.edited ? <Badge tone="info">Elle düzeltildi</Badge> : null}
          </p>
          <p className="text-sm whitespace-pre-wrap text-fg">
            {transcript?.transcript?.trim() ? transcript.transcript : "Sesten metin çıkmadı."}
          </p>
        </div>
      ) : null}
      {!listening && (transcript?.status === "FAILED" || transcript?.error) ? (
        <p role="alert" className="text-sm text-danger">
          {transcript.error || "Metne çevrilemedi"}
        </p>
      ) : null}
    </div>
  );
}

function AnswerBody({
  item,
  companyId,
  lane,
  transcripts,
  activeMediaId,
  busy,
  onTranscribe,
  onSaveTranscript,
  actions,
}: {
  item: ReviewCardItem;
  companyId: string;
  lane: Lane;
  transcripts: Record<string, MediaTranscript>;
  activeMediaId: string | null;
  busy: boolean;
  onTranscribe?: (mediaId: string) => void;
  onSaveTranscript?: (mediaId: string, text: string) => Promise<boolean>;
  actions: ReactNode;
}) {
  const ids = mediaIdsOf(item);
  if (lane === "text") {
    const { text, raw } = answerText(item.answer ?? {});
    return (
      <div className="rounded-lg bg-bg px-3.5 py-3">
        <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-medium text-fg-subtle">Öğrenci cevabı</p>
          {actions ? <Toolbar>{actions}</Toolbar> : null}
        </div>
        <p className={raw ? "font-mono text-xs whitespace-pre-wrap text-fg-muted" : "text-sm whitespace-pre-wrap text-fg"}>{text}</p>
      </div>
    );
  }
  if (ids.length === 0) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-fg-muted">{LANE_COPY[lane].empty}.</p>
        {actions ? <Toolbar>{actions}</Toolbar> : null}
      </div>
    );
  }
  return (
    <div className="grid gap-3">
      {lane !== "audio" && actions ? <Toolbar>{actions}</Toolbar> : null}
      {ids.map((mediaId, position) => {
        const src = mediaSrc(companyId, item.applicationId, mediaId);
        const overLimit = overLimitNote(item, mediaId);
        const overLimitBadge = overLimit ? (
          <span className="justify-self-start">
            <Badge tone="warning">{overLimit}</Badge>
          </span>
        ) : null;
        if (lane === "audio") {
          return (
            <AudioRow
              key={mediaId}
              src={src}
              transcript={transcripts[mediaId]}
              listening={activeMediaId === mediaId}
              busy={busy}
              overLimitBadge={overLimitBadge}
              onTranscribe={onTranscribe ? () => onTranscribe(mediaId) : undefined}
              onSave={onSaveTranscript && item.transcriptEditable ? (text) => onSaveTranscript(mediaId, text) : undefined}
              // AI ve soru düğmesi cevap başınadır: birden çok kayıtta yalnız ilk satırda.
              actions={position === 0 ? actions : null}
            />
          );
        }
        if (lane === "video") {
          return (
            <div key={mediaId} className="grid gap-2">
              <video
                controls
                preload="metadata"
                src={src}
                className="aspect-video max-h-72 w-full rounded-lg bg-black object-contain"
              />
              {overLimitBadge}
            </div>
          );
        }
        return (
          // Öğrenci yüklemesi; boyut cevap dosyasına göre değişir.
          // eslint-disable-next-line @next/next/no-img-element
          <img key={mediaId} src={src} alt="Öğrenci görseli" className="max-h-72 w-full rounded-lg bg-bg object-contain" />
        );
      })}
    </div>
  );
}

/**
 * R-30: ORTAK cevap kartı. Kurumsal puanlama ekranı (`GradingSection`), bireysel havuz insan kuyruğu
 * (`IndividualHumanQueue`) ve R-32 (inceleme talebi) aynı kartı kullanır: yazılı cevap, ses + transkript,
 * AI puanı / gerekçesi / geri bildirimi, durum rozetleri, Onayla / Değiştir.
 *
 * Kontrollü bileşen: puan alanlarının değerleri (`draft`) ve eylemler çağıran tarafta durur.
 * - `draft` + `onDraftChange` + `onSave` yoksa kart salt özet gösterir (puan alanı yok).
 * - Yayınlanmamış cevapta alanlar her zaman elle değiştirilebilir.
 * - `onApprove` verilirse ve cevap "AI puanı — gözden geçirilmedi" ise: alanlara dokunulmadıysa "Onayla" AI puanını
 *   olduğu gibi onaylar; `dirty` ise "Onayla" yerine "Vazgeç" / "Kaydet" çıkar (kayıt `PUT …/evaluation`), böylece
 *   elle yazılan değer onayla birlikte sessizce atılmaz.
 * - `item.answer` yoksa içerik yerine `contentNote` yazılır.
 */
export function AnswerReviewCard({
  item,
  index,
  companyId,
  transcripts = {},
  activeMediaId = null,
  onTranscribe,
  onSaveTranscript,
  draft,
  onDraftChange,
  done,
  busy = false,
  saving = false,
  onSave,
  approving = false,
  onApprove,
  evaluating = false,
  onEvaluate,
  evaluateDisabled = false,
  notice,
  extra,
  contentNote,
  dirty = false,
  onReset,
  showRationale = true,
  questionLabel,
  questionPreview,
}: {
  item: ReviewCardItem;
  index?: number;
  companyId: string;
  transcripts?: Record<string, MediaTranscript>;
  activeMediaId?: string | null;
  /** Verilirse her ses kaydının altında tek kaydı (yeniden) metne çeviren düğme çıkar; yayınlanmış cevapta çıkmaz. */
  onTranscribe?: (mediaId: string) => void;
  /** Verilirse ve sunucu izin veriyorsa ({@code transcriptEditable}) döküm elle düzeltilip kaydedilebilir. */
  onSaveTranscript?: (mediaId: string, text: string) => Promise<boolean>;
  draft?: CardDraft;
  onDraftChange?: (patch: Partial<CardDraft>) => void;
  done?: boolean;
  /** Başka bir eylem sürüyor: bu kartın düğmeleri kapanır. */
  busy?: boolean;
  saving?: boolean;
  onSave?: () => void;
  approving?: boolean;
  onApprove?: () => void;
  evaluating?: boolean;
  onEvaluate?: () => void;
  evaluateDisabled?: boolean;
  notice?: ReactNode;
  extra?: ReactNode;
  contentNote?: string;
  /** Alanlarda kaydedilmemiş elle değişiklik var. */
  dirty?: boolean;
  /** Elle değişikliği atar, kayıtlı değerlere döner. */
  onReset?: () => void;
  /** Kapalıyken "Gerekçe" ve "Geri bildirim" alanları gizlenir; değerleri korunur. */
  showRationale?: boolean;
  questionLabel?: string;
  /** Araç satırının sonundaki soru önizleme düğmesi. */
  questionPreview?: ReactNode;
}) {
  const lane = laneOf(item.interactionType);
  const locked = Boolean(item.published);
  const isDone = done ?? item.scored;
  const unreviewed = isUnreviewedAi(item) && Boolean(onApprove) && !locked;
  const fieldsDisabled = locked;
  const editable = Boolean(draft && onDraftChange);
  const rubricPanel = hasRubric(item.rubricPanel) ? item.rubricPanel : null;

  const shownScore = item.finalScore ?? (draft && draft.score.trim() !== "" ? Number(draft.score) : null);
  const shownPercent = draft && draft.percent.trim() !== "" ? Number(draft.percent) : (item.percent ?? null);
  const examMax = item.examPoints;
  const badges = answerBadges({ ...item, scored: isDone });
  const jobActive = item.jobStatus === "PENDING" || item.jobStatus === "RUNNING";
  const evaluateButton =
    !locked && editable && onEvaluate && (lane === "audio" || lane === "text") ? (
      <Button
        type="button"
        variant="secondary"
        className={actionClass}
        loading={evaluating || jobActive}
        disabled={evaluateDisabled || jobActive || (busy && !evaluating)}
        onClick={onEvaluate}
      >
        AI ile Değerlendir
      </Button>
    ) : null;
  const actions =
    evaluateButton || questionPreview ? (
      <>
        {evaluateButton}
        {questionPreview}
      </>
    ) : null;

  return (
    <article className="grid min-w-0 gap-3 rounded-xl border border-border p-4" data-testid={`answer-card-${item.answerId}`}>
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-fg">{item.studentName?.trim() || "Öğrenci"}</p>
          <p className="text-xs text-fg-muted">
            {index != null ? <span className="numeric mr-1.5 text-fg-subtle">#{index + 1}</span> : null}
            {item.attemptNo && item.attemptNo > 0 ? `${item.attemptNo}. deneme · ` : ""}
            {item.examTitle ? `${item.examTitle} · ` : ""}
            {questionLabel ? `${questionLabel} · ` : ""}
            {interactionLabel(item.interactionType)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {shownScore != null && !Number.isNaN(shownScore) ? (
            <span className="numeric text-sm font-semibold text-fg">
              {shownPercent != null && !Number.isNaN(shownPercent) ? `${whole(shownPercent)}% · ` : ""}
              {formatGradeScore(shownScore)}
              {examMax != null ? ` / ${formatGradeScore(examMax)}` : ""} puan
            </span>
          ) : null}
          <Badge tone={locked ? "info" : isDone ? "success" : "warning"} dot>
            {locked ? "Yayınlandı" : isDone ? "Puanlandı" : "Bekliyor"}
          </Badge>
        </div>
      </header>
      {badges.length > 0 ? (
        <ul className="flex flex-wrap gap-1.5" aria-label="Değerlendirme durumu">
          {badges.map((badge) => (
            <li key={badge.key}>
              <Badge tone={badge.tone}>{badge.label}</Badge>
            </li>
          ))}
        </ul>
      ) : null}
      {item.answer ? (
        <AnswerBody
          item={item}
          companyId={companyId}
          lane={lane}
          transcripts={transcripts}
          activeMediaId={activeMediaId}
          busy={busy}
          onTranscribe={locked ? undefined : onTranscribe}
          onSaveTranscript={locked ? undefined : onSaveTranscript}
          actions={actions}
        />
      ) : (
        <>
          {contentNote ? <p className="rounded-lg bg-bg px-3.5 py-3 text-sm text-fg-muted">{contentNote}</p> : null}
          {actions ? <Toolbar>{actions}</Toolbar> : null}
        </>
      )}
      {lane === "audio" && !locked && onSaveTranscript && item.transcriptEditable === false ? (
        <p className="text-xs text-fg-muted">Sertifika sınavında konuşma metni elle düzeltilemez.</p>
      ) : null}
      {notice}
      {editable && draft && onDraftChange ? (
        <>
          {rubricPanel && draft.criteria ? (
            <RubricCriteriaEditor
              panel={rubricPanel}
              draft={draft.criteria}
              storedScore={item.finalScore ?? null}
              examPoints={examMax}
              disabled={fieldsDisabled}
              onChange={(criteria) => onDraftChange({ criteria, ...scoreFromCriteria(rubricPanel, criteria, examMax) })}
            />
          ) : (
            <div className="grid min-w-0 gap-3 md:grid-cols-2">
              <Field label="Soru puan yüzdesi" required>
                <Input
                  type="number"
                  min={0}
                  max={100}
                  step={1}
                  suffix="%"
                  value={draft.percent}
                  disabled={fieldsDisabled}
                  onChange={(e) => {
                    const next = e.target.value;
                    if (next.trim() === "") {
                      onDraftChange({ percent: next, score: "" });
                      return;
                    }
                    const parsed = Number(next);
                    if (!Number.isNaN(parsed) && examMax != null && examMax > 0) {
                      onDraftChange({ percent: next, score: awardFromPercent(parsed, examMax) });
                    } else onDraftChange({ percent: next });
                  }}
                />
              </Field>
              <Field
                label="Sınav soru puanı"
                required
                hint={examMax != null ? `Bu sınavda soru ${formatGradeScore(examMax)} puan.` : undefined}
              >
                <Input
                  type="number"
                  min={0}
                  max={examMax ?? undefined}
                  step={0.5}
                  suffix="puan"
                  value={draft.score}
                  disabled={fieldsDisabled}
                  onChange={(e) => {
                    const next = e.target.value;
                    if (next.trim() === "") {
                      onDraftChange({ score: next, percent: "" });
                      return;
                    }
                    const parsed = Number(next);
                    if (!Number.isNaN(parsed) && examMax != null && examMax > 0) {
                      onDraftChange({ score: next, percent: percentFromAward(parsed, examMax) });
                    } else onDraftChange({ score: next });
                  }}
                />
              </Field>
            </div>
          )}
          {showRationale ? (
            <>
              {lane === "audio" || lane === "text" ? (
                <Field label="Gerekçe" hint="Rubriğe dayalı. Öğrenci bunu görmez.">
                  <Textarea
                    rows={3}
                    value={draft.rationale}
                    disabled={fieldsDisabled}
                    onChange={(e) => onDraftChange({ rationale: e.target.value })}
                  />
                </Field>
              ) : null}
              <Field label="Geri bildirim" hint="Öğrenci sonuç ekranında görür.">
                <Textarea
                  rows={2}
                  value={draft.feedback}
                  disabled={fieldsDisabled}
                  onChange={(e) => onDraftChange({ feedback: e.target.value })}
                />
              </Field>
            </>
          ) : null}
        </>
      ) : null}
      {locked ? null : (
        <div className="flex flex-wrap items-center justify-end gap-2">
          {unreviewed && editable ? (
            <p className="mr-auto text-xs text-fg-muted">
              {dirty
                ? "Kaydet, puanı sizin kararınız olarak yazar."
                : "AI puanını kabul ediyorsanız Onayla; değiştirecekseniz puanı düzenleyip kaydedin."}
            </p>
          ) : null}
          {unreviewed && !dirty ? (
            <Button type="button" className="min-h-11" loading={approving} disabled={busy && !approving} onClick={onApprove}>
              Onayla
            </Button>
          ) : editable && onSave ? (
            <>
              {dirty && onReset ? (
                <Button type="button" variant="secondary" className="min-h-11" disabled={busy || saving} onClick={onReset}>
                  Vazgeç
                </Button>
              ) : null}
              <Button type="button" className="min-h-11" loading={saving} disabled={busy && !saving} onClick={onSave}>
                {isDone && !unreviewed ? "Güncelle" : "Kaydet"}
              </Button>
            </>
          ) : null}
        </div>
      )}
      {extra}
    </article>
  );
}
