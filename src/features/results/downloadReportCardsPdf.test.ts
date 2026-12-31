import { afterEach, describe, expect, it, vi } from "vitest";
import { downloadParentCardsPdf } from "./downloadReportCardsPdf";

const SCOPE = {
  instituteId: "i1",
  academicYearId: "y1",
  examVersionId: "e1",
  branchId: "b1",
  thresholdPercent: 60,
  minEvidence: 2,
};

describe("downloadParentCardsPdf", () => {
  afterEach(() => vi.unstubAllGlobals());

  function stubOk() {
    // jsdom'un Blob'unda `stream()` yok; indirme yalnız `ok` ve `blob()` okuduğundan asgari yanıt taklidi yeter.
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      statusText: "OK",
      blob: async () => new Blob(["%PDF-1.7"]),
    }));
    vi.stubGlobal("fetch", fetchMock);
    Object.assign(URL, { createObjectURL: vi.fn(() => "blob:x"), revokeObjectURL: vi.fn() });
    return fetchMock;
  }

  it("şube karnesini eşik ve en az kanıtla, Türkçe ister; basım aranmaz", async () => {
    const fetchMock = stubOk();
    await downloadParentCardsPdf("c1", SCOPE);
    const url = new URL(String((fetchMock.mock.calls[0] as unknown[])[0]), "http://x");
    expect(url.pathname).toBe("/api/backend/report/companies/c1/report-cards/pdf");
    expect(url.searchParams.get("locale")).toBe("tr");
    expect(url.searchParams.get("branchId")).toBe("b1");
    expect(url.searchParams.get("thresholdPercent")).toBe("60");
    expect(url.searchParams.get("minEvidence")).toBe("2");
    expect(url.searchParams.has("applicationId")).toBe(false);
  });

  it("tek öğrenci için applicationId gönderir", async () => {
    const fetchMock = stubOk();
    await downloadParentCardsPdf("c1", { ...SCOPE, applicationId: "a9" });
    const url = new URL(String((fetchMock.mock.calls[0] as unknown[])[0]), "http://x");
    expect(url.searchParams.get("applicationId")).toBe("a9");
  });

  it("409'da sunucunun söylediği nedeni gösterir", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({
      ok: false,
      status: 409,
      statusText: "Conflict",
      json: async () => ({ detail: "Karne alabilecek öğrenci yok" }),
    })));
    await expect(downloadParentCardsPdf("c1", SCOPE)).rejects.toThrow("Karne alabilecek öğrenci yok");
  });
});
