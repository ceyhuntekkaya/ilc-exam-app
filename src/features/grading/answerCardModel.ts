/**
 * R-30: cevap kartının saf yardımcıları. Önceden `GradingSection.tsx` içindeydi; bireysel havuz insan kuyruğu sayfası
 * (`/admin/grading/individual`) ve R-32 (inceleme talebi) aynı kartı kullandığı için buraya taşındı.
 */
import type { RubricPanel } from "@/src/api/generated/models";
import { getTemplate } from "@/src/features/authoring/templates/registry";

export type Lane = "audio" | "text" | "video" | "image";

export type MediaTranscript = {
  mediaId: string;
  transcript?: string | null;
  status?: string | null;
  error?: string | null;
  /** Kaydın süresi (sunucu ölçüsü; okunamadıysa öğrencinin cihazının bildirdiği). */
  durationMs?: number | null;
  /** Kayıt sorunun konuşma süresini aştı. Kayıt kabul edildi; değerlendirici not olarak görür. */
  overLimit?: boolean | null;
  /** Metni bir değerlendirici elle düzeltti. Toplu "Sesi Tanımla" bu kaydı atlar. */
  edited?: boolean | null;
};

/**
 * "Süre aşıldı · 42 sn" notu. Kuyruk satırının sunucudan gelen kayıt bilgisinden okunur (Tanımla ile gelen
 * transkript yanıtı bu bilgiyi taşımaz); not yoksa null.
 */
export function overLimitNote(item: ReviewCardItem, mediaId: string): string | null {
  const row = item.transcripts?.find((entry) => entry.mediaId === mediaId);
  if (!row?.overLimit) return null;
  const seconds = row.durationMs != null && row.durationMs > 0 ? Math.round(row.durationMs / 1000) : null;
  return seconds != null ? `Süre aşıldı · ${seconds} sn` : "Süre aşıldı";
}

/** Kartın okuduğu cevap görünümü (QueueItem'ın ekrandaki alt kümesi; insan kuyruğu satırı da buna çevrilir). */
export type ReviewCardItem = {
  answerId: string;
  applicationId: string;
  attemptNo?: number;
  studentName?: string | null;
  gradeId?: string | null;
  branchId?: string | null;
  interactionType: string;
  /** Yoksa (insan kuyruğu listesi cevap içeriğini taşımıyor) kart içerik yerine açıklama gösterir. */
  answer?: Record<string, unknown> | null;
  mediaIds?: string[] | null;
  transcripts?: MediaTranscript[] | null;
  feedback?: string | null;
  rationale?: string | null;
  finalScore?: number | null;
  examPoints?: number | null;
  percent?: number | null;
  scored: boolean;
  published?: boolean;
  /** Sunucu kuralı: sertifika sınavında ve yayınlanmış sonuçta döküm elle düzeltilemez. */
  transcriptEditable?: boolean | null;
  questionVersionId?: string | null;
  jobStatus?: string | null;
  escapeReason?: string | null;
  scoreSource?: string | null;
  reviewedBy?: string | null;
  auditPending?: boolean | null;
  /** Kuyruk satırında sınav adı (kurumsal ekranda atama bağlamı zaten seçili). */
  examTitle?: string | null;
  /** Rubrikli soru: puan ölçütlerden hesaplanır (elle yüzde/puan yazılmaz). Rubriksiz soruda yok. */
  rubricPanel?: RubricPanel | null;
};

/** İçeriği olmayan cevap kartında yazan metin. */
export const LANE_COPY: Record<Lane, { empty: string }> = {
  audio: { empty: "Ses kaydı yok" },
  text: { empty: "Metin cevap yok" },
  video: { empty: "Video yok" },
  image: { empty: "Görsel yok" },
};

export function laneOf(type: string): Lane {
  switch (type) {
    case "AUDIO_RESPONSE":
      return "audio";
    case "VIDEO_RESPONSE":
      return "video";
    case "IMAGE_RESPONSE":
      return "image";
    default:
      return "text";
  }
}

export function modeOf(lane: Lane): "ai" | "manual" {
  return lane === "audio" || lane === "text" ? "ai" : "manual";
}

export function interactionLabel(type: string) {
  return getTemplate(type)?.label ?? type;
}

export function answerText(answer: Record<string, unknown>): { text: string; raw: boolean } {
  const direct = answer?.text;
  if (typeof direct === "string" && direct.trim()) return { text: direct, raw: false };
  const texts = Object.values(answer ?? {}).filter((value): value is string => typeof value === "string" && value.trim() !== "");
  if (texts.length > 0) return { text: texts.join("\n\n"), raw: false };
  return { text: JSON.stringify(answer ?? {}, null, 2), raw: true };
}

export function mediaIdsOf(item: Pick<ReviewCardItem, "mediaIds" | "answer">): string[] {
  const ids = new Set<string>();
  for (const id of item.mediaIds ?? []) {
    if (id) ids.add(id);
  }
  const one = item.answer?.mediaId;
  if (typeof one === "string" && one) ids.add(one);
  const many = item.answer?.mediaIds;
  if (Array.isArray(many)) {
    for (const id of many) {
      if (typeof id === "string" && id) ids.add(id);
    }
  }
  return [...ids];
}

export function formatGradeScore(value: number) {
  if (!Number.isFinite(value)) return "";
  return String(Math.round(value * 100) / 100);
}

export function whole(value: number) {
  if (!Number.isFinite(value)) return "";
  return String(Math.round(value));
}

/** Sunucudaki `ExamScoreScale.award` ile aynı: kısmi puan en yakın 0,5 (38 ve 10 → 4; 70 ve 5 → 3,5). */
export function awardFromPercent(percent: number, examPoints: number | null | undefined) {
  if (!Number.isFinite(percent)) return "";
  const bounded = Math.min(100, Math.max(0, Math.round(percent)));
  if (examPoints == null || !Number.isFinite(examPoints) || examPoints <= 0) return String(bounded);
  if (bounded === 100) return String(examPoints);
  if (bounded === 0) return "0";
  const halves = Math.min(Math.round((bounded * examPoints * 2) / 100), Math.floor(examPoints * 2));
  return String(halves / 2);
}

export function percentFromAward(award: number, examPoints: number | null | undefined) {
  if (!Number.isFinite(award)) return "";
  if (examPoints == null || !Number.isFinite(examPoints) || examPoints <= 0) return whole(award);
  return String(Math.min(100, Math.max(0, Math.round((award / examPoints) * 100))));
}

export function mediaSrc(companyId: string, applicationId: string, mediaId: string) {
  return `/api/backend/companies/${companyId}/applications/${applicationId}/media/${mediaId}/content`;
}
