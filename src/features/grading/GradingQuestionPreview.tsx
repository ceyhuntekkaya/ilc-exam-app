"use client";

import { customInstance } from "@/src/api/mutator";
import { QuestionPreviewShell } from "@/src/features/exam-player";
import { viewBodyOf, type ContentBlock, type QuestionViewModel } from "@/src/features/exam-player/types";
import { errorMessage } from "@/src/ui";
import { useQuery } from "@tanstack/react-query";

/** `GET …/exam-versions/{examVersionId}/questions/{questionVersionId}`: sınav içeriğindeki soru, cevap anahtarsız. */
type QuestionContent = {
  subInstructionsHtml?: string | null;
  subStimulusHtml?: string | null;
  subStimulusMediaId?: string | null;
  subStimulusMediaKind?: string | null;
  body?: Record<string, unknown> | null;
  parts?: {
    id: string;
    position: number;
    interactionType: string;
    content?: { stem?: ContentBlock[]; interaction?: Record<string, unknown> } | null;
    rubricVersionId?: string | null;
  }[];
};

function modelOf(question: QuestionContent): QuestionViewModel {
  const view = viewBodyOf(question.body);
  // Alt bölümün ortak yönergesi ve metni, öğrencideki gibi sorunun üstünde durur.
  const shared = [
    question.subInstructionsHtml ? { id: "sub-instructions", type: "TEXT", text: question.subInstructionsHtml } : null,
    question.subStimulusHtml ? { id: "sub-stimulus", type: "TEXT", text: question.subStimulusHtml } : null,
    question.subStimulusMediaId && question.subStimulusMediaKind
      ? { id: "sub-media", type: question.subStimulusMediaKind, mediaId: question.subStimulusMediaId }
      : null,
  ].filter(Boolean) as ContentBlock[];
  return {
    ...view,
    stimulus: [...shared, ...(view.stimulus ?? [])],
    parts: (question.parts ?? []).map((part) => ({
      id: part.id,
      position: part.position,
      interactionType: part.interactionType,
      stem: part.content?.stem ?? [],
      interaction: { ...(part.content?.interaction ?? {}), type: part.interactionType },
      answerKey: null,
      rubricVersionId: part.rubricVersionId ?? null,
    })),
  };
}

/** Değerlendiricinin soru önizlemesi. Yalnız önizleme açılınca yüklenir. */
export function GradingQuestionPreview({
  companyId,
  examVersionId,
  questionVersionId,
}: {
  companyId: string;
  examVersionId: string;
  questionVersionId: string;
}) {
  const query = useQuery({
    queryKey: ["grading-question", companyId, examVersionId, questionVersionId],
    staleTime: 60_000,
    queryFn: () =>
      customInstance<{ data: QuestionContent }>(
        `/companies/${companyId}/exam-versions/${examVersionId}/questions/${questionVersionId}`,
      ),
  });
  if (query.isError) return <span className="block text-sm text-danger">{errorMessage(query.error, "Önizleme yüklenemedi")}</span>;
  if (!query.data?.data) return <span className="block text-sm text-fg-muted">Önizleme yükleniyor…</span>;
  return <QuestionPreviewShell model={modelOf(query.data.data)} />;
}
