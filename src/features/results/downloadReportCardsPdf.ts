import { getClientAccessToken } from "@/src/api/mutator";

/**
 * F5-05: karne PDF'i artık sunucuda üretiliyor (jsPDF kaldırıldı) — bu, ikili (binary) bir
 * dosya indirdiği için `customInstance` (gövdeyi her zaman JSON/metin olarak okur) KULLANILMAZ,
 * `fetch` doğrudan `blob()` ile okunur. Kimlik doğrulama `mediaSrc`/`catalogSrc` ile AYNI yol:
 * `/api/backend` aynı-kökenli BFF proxy'si, tarayıcı çerezleri otomatik gider; bellek-içi
 * istemci token'ı (varsa) `customInstance`'ın yaptığı gibi ek olarak eklenir.
 */
export async function fetchPdf(url: string): Promise<Blob> {
  const token = getClientAccessToken();
  const response = await fetch(url, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) {
    let message = response.statusText || "PDF indirilemedi";
    try {
      // Spring hata gövdesi `detail` (ResponseStatusException) ya da `error` alanında gelir.
      const body = (await response.json()) as { error?: string; detail?: string };
      if (body?.detail) message = body.detail;
      else if (body?.error) message = body.error;
    } catch {
      // gövde JSON değilse durum metni yeterli
    }
    const error = new Error(message) as Error & { status?: number };
    error.status = response.status;
    throw error;
  }
  return response.blob();
}

export function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export type ParentCardParams = {
  instituteId: string;
  academicYearId: string;
  examVersionId: string;
  branchId: string;
  /** "Gösterdi" eşiği (%) ve karar için en az kanıt (madde) — karneyi alan kişi o anda verir. */
  thresholdPercent: number;
  minEvidence: number;
  /** Verilirse yalnız o öğrencinin karnesi; yoksa şubenin tamamı. */
  applicationId?: string;
};

/**
 * Veli karnesi, tek PDF — {@code ReportController.reportCardsPdf}. Basım ya da yayın GEREKMEZ: sunucu, sınavı teslim
 * etmiş ve değerlendirmesi tamamlanmış öğrenciler için karneyi anlık hesaplar. {@code applicationId} verilirse tek
 * öğrenci, verilmezse şubenin tamamı.
 */
export async function downloadParentCardsPdf(companyId: string, params: ParentCardParams): Promise<void> {
  const { applicationId, thresholdPercent, minEvidence, ...scope } = params;
  const query = new URLSearchParams({
    ...scope,
    thresholdPercent: String(thresholdPercent),
    minEvidence: String(minEvidence),
    locale: "tr",
  });
  if (applicationId) query.set("applicationId", applicationId);
  // Hata mesajını (ör. "Karne alabilecek öğrenci yok…") sunucu söyler; fetchPdf `detail`i taşır.
  const blob = await fetchPdf(`/api/backend/report/companies/${companyId}/report-cards/pdf?${query.toString()}`);
  triggerDownload(blob, applicationId ? "veli-karnesi.pdf" : "veli-karneleri.pdf");
}

/** Adayın kendi veli karnesi — {@code ReportController.myReportCardPdf} ({@code applicationId} ile). */
export async function downloadMyReportCardPdf(applicationId: string): Promise<void> {
  let blob: Blob;
  try {
    blob = await fetchPdf(`/api/backend/report/me/applications/${applicationId}/report-card/pdf`);
  } catch (error) {
    if ((error as { status?: number }).status === 404) {
      throw new Error("Karneniz henüz okulunuz tarafından basılmadı.");
    }
    throw error;
  }
  triggerDownload(blob, `karne-${applicationId}.pdf`);
}

/** Bir kazanım karnesi basımının veli karneleri — {@code OutcomeCardController.parentReportPdf}. */
export async function downloadParentReportsForIssue(companyId: string, issueId: string, issueNo?: number): Promise<void> {
  const blob = await fetchPdf(`/api/backend/report/companies/${companyId}/outcome-cards/${issueId}/parent-pdf`);
  triggerDownload(blob, `veli-karneleri-${issueNo ?? issueId}.pdf`);
}
