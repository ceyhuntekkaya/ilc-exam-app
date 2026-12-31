import { fireEvent, renderWithProviders, screen, waitFor, within } from "@/src/test/renderWithProviders";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** R-30: puanlama ekranı kuyruğa geçti. Tarayıcı AI sonucunu KAYDETMEZ (ai-evaluation / PUT evaluation çağrılmaz). */
const calls: { url: string; method: string; body?: unknown }[] = [];
let queueItems: Record<string, unknown>[] = [];
let runStatuses: Record<string, unknown>[] = [];
let awaitingAuto = 0;

function reply(url: string, init?: RequestInit) {
  const method = init?.method ?? "GET";
  calls.push({ url, method, body: init?.body ? JSON.parse(String(init.body)) : undefined });
  const path = url.split("?")[0];
  if (path.endsWith("/grading") && path.includes("/assignments/")) return { data: queueItems };
  if (path.endsWith("/grading/summary"))
    return { data: { submitted: 3, grace: 0, awaitingAuto, awaitingManual: 1, ready: 1, published: 0, awaitingAudit: 2, unreviewedAi: 1 } };
  if (path.endsWith("/transcript") && method === "PUT")
    return { data: { mediaId: "m1", transcript: (JSON.parse(String(init?.body)) as { text: string }).text, status: "READY", edited: true } };
  if (path.endsWith("/grading/auto-rescore"))
    return { data: { rescored: 2, changed: 1, published: 0, inGrace: 0, erased: 0 } };
  if (path.endsWith("/ai-request-preview")) return { data: [] };
  if (path.endsWith("/questions/qv-1")) return { data: { body: { instruction: "<p>Reply to Alex</p>", stimulus: [] }, parts: [] } };
  if (path.endsWith("/grading-prerequisites")) return { data: { missingCount: 0 } };
  if (path.endsWith("/ai-prompts")) return { data: { items: [{ questionVersionId: "qv-1", questionCode: "W1", versionNo: 1, questionOrder: 4, currentExam: true }], editable: true } };
  if (path.endsWith("/grading/ai-runs") && method === "POST")
    return { data: { runIds: ["run-1"], queued: 2, skippedScored: 1, skippedGrace: 0, skippedPublished: 0, skippedActive: 0 }, status: 200 };
  if (path.includes("/grading/ai-runs/")) return { data: runStatuses.shift() ?? runStatuses[0], status: 200 };
  if (path.endsWith("/ai-jobs")) return { data: { runId: "run-s", jobId: "j1", queued: true }, status: 200 };
  if (path.endsWith("/grading/ai-approvals") && method === "POST") return { data: { approved: 1, skipped: 0, failed: 0 }, status: 200 };
  if (path.endsWith("/evaluation/approve")) return { data: { answerId: "a2", source: "HUMAN", finalScore: 6, versionNo: 3 }, status: 200 };
  return { data: {} };
}

vi.mock("@/src/api/mutator", () => ({
  customInstance: vi.fn(async (url: string, init?: RequestInit) => reply(url, init)),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn() }) }));
vi.mock("@/src/features/panel/PanelContext", () => ({
  useOpsHref: () => ({ assignments: "/staff/exams/assignments", grading: (id: string) => `/staff/grading/${id}`, gradingBoard: "/staff/grading" }),
}));
vi.mock("@/src/features/assignments/assignmentScope", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/src/features/assignments/assignmentScope")>();
  return {
    ...actual,
    AssignmentScopeFields: () => null,
    useAssignmentScope: () => ({
      query: "x",
      filters: { instituteId: "", yearId: "", examVersionId: "ev-1", gradeId: "", branchId: "" },
      writeFilters: vi.fn(),
      campusId: "",
      seasonId: "",
      examValue: "ev-1",
      gradeValue: "",
      branchValue: "",
      assignments: [],
      gradingId: "",
      listError: null,
      listLoading: false,
      listFailed: false,
      refetchLists: vi.fn(),
      ready: true,
    }),
  };
});

if (typeof HTMLDialogElement !== "undefined" && !HTMLDialogElement.prototype.showModal) {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.removeAttribute("open");
  };
}

const { GradingSection } = await import("./GradingSection");

const base = { applicationId: "app-1", attemptNo: 1, interactionType: "OPEN_ENDED", scored: false, published: false, mediaIds: [], transcripts: [], examPoints: 10 };

beforeEach(() => {
  // Node'un kendi localStorage'ı jsdom'unkini gölgeleyebiliyor; o ortamda temizlenecek bir şey yoktur.
  window.localStorage?.clear();
  calls.length = 0;
  awaitingAuto = 0;
  runStatuses = [{ status: "COMPLETED", total: 2, done: 1, failed: 0, awaitingReview: 1, pending: 0, running: 0 }];
  queueItems = [
    { ...base, answerId: "a1", studentName: "Ada", answer: { text: "cevap bir" }, questionVersionId: "qv-1", jobStatus: "AWAITING_REVIEW", escapeReason: "PROMPT_MISSING" },
    { ...base, answerId: "a2", studentName: "Bora", answer: { text: "cevap iki" }, scored: true, finalScore: 6, scoreSource: "AI_ACCEPTED", reviewedBy: null, rationale: "iyi", feedback: "güzel" },
    { ...base, answerId: "a3", studentName: "Cem", answer: { text: "cevap üç" }, jobStatus: "PENDING" },
  ];
});
afterEach(() => vi.clearAllMocks());

const urls = () => calls.map((c) => `${c.method} ${c.url.split("?")[0]}`);

describe("GradingSection (R-30)", () => {
  it("otomatik puanlama bittiyse yeniden değerlendirme onaydan sonra kapsamla tek istek atar", async () => {
    renderWithProviders(<GradingSection companyId="co-1" assignmentId="as-1" />);
    const button = await screen.findByRole("button", { name: "Otomatik Soruları Yeniden Değerlendir" });
    await waitFor(() => expect(button).not.toBeDisabled());
    fireEvent.click(button);
    expect(urls()).not.toContain("POST /companies/co-1/grading/auto-rescore");
    fireEvent.click(await screen.findByRole("button", { name: "Yeniden değerlendir" }));
    await waitFor(() => expect(urls()).toContain("POST /companies/co-1/grading/auto-rescore"));
    expect(calls.filter((c) => c.url.endsWith("/grading/auto-rescore"))).toHaveLength(1);
    expect(calls.find((c) => c.url.endsWith("/grading/auto-rescore"))?.body).toEqual({ assignmentIds: ["as-1"] });
  });

  it("otomatik bekleyen deneme varken yeniden değerlendirme düğmesi çıkmaz", async () => {
    awaitingAuto = 1;
    renderWithProviders(<GradingSection companyId="co-1" assignmentId="as-1" />);
    await screen.findAllByText(/2 deneme denetim bekliyor/);
    expect(screen.queryByRole("button", { name: "Otomatik Soruları Yeniden Değerlendir" })).not.toBeInTheDocument();
  });

  it("K9: 'Tüm AI puanlarını onayla' onaydan sonra kapsamla tek istek atar", async () => {
    renderWithProviders(<GradingSection companyId="co-1" assignmentId="as-1" />);
    const button = await screen.findByRole("button", { name: "Tüm AI puanlarını onayla" });
    await waitFor(() => expect(button).not.toBeDisabled());
    fireEvent.click(button);
    expect(urls()).not.toContain("POST /companies/co-1/grading/ai-approvals");
    fireEvent.click(await screen.findByRole("button", { name: "Hepsini onayla" }));
    await waitFor(() => expect(urls()).toContain("POST /companies/co-1/grading/ai-approvals"));
    const call = calls.find((c) => c.url.endsWith("/grading/ai-approvals"));
    expect(call?.body).toEqual({ assignmentIds: ["as-1"] });
  });

  it("Tümünü değerlendir ai-runs çağırır; ai-evaluation ve PUT evaluation çağırmaz", async () => {
    renderWithProviders(<GradingSection companyId="co-1" assignmentId="as-1" />);
    const button = await screen.findByRole("button", { name: "Tümünü değerlendir" });
    await waitFor(() => expect(button).not.toBeDisabled());
    fireEvent.click(button);
    await waitFor(() => expect(urls()).toContain("POST /companies/co-1/grading/ai-runs"));
    const run = calls.find((c) => c.url.endsWith("/grading/ai-runs"));
    expect(run?.body).toEqual({ assignmentIds: ["as-1"] });
    expect(urls().some((u) => u.includes("ai-evaluation"))).toBe(false);
    expect(urls().some((u) => u.startsWith("PUT") && u.includes("/evaluation"))).toBe(false);
  });

  it("koşum sorgulanır; bitince liste ve özet yeniden çekilir", async () => {
    renderWithProviders(<GradingSection companyId="co-1" assignmentId="as-1" />);
    const button = await screen.findByRole("button", { name: "Tümünü değerlendir" });
    await waitFor(() => expect(button).not.toBeDisabled());
    const listBefore = () => calls.filter((c) => c.url.includes("/assignments/as-1/grading")).length;
    const summaryBefore = () => calls.filter((c) => c.url.includes("/grading/summary")).length;
    const l0 = listBefore();
    const s0 = summaryBefore();
    fireEvent.click(button);
    await waitFor(() => expect(urls()).toContain("GET /companies/co-1/grading/ai-runs/run-1"));
    // run-1 bitmiş döndü: onFinished liste + özeti bir daha çeker.
    await waitFor(() => expect(listBefore()).toBeGreaterThan(l0 + 1));
    await waitFor(() => expect(summaryBefore()).toBeGreaterThan(s0 + 1));
  });

  it("rozetler ve özet sayaçları: eksik AI metni, sırada, gözden geçirilmedi, denetim bekliyor", async () => {
    renderWithProviders(<GradingSection companyId="co-1" assignmentId="as-1" />);
    expect(await screen.findAllByText("Bu sorunun AI metni yok")).not.toHaveLength(0);
    expect(screen.getByText("Sırada")).toBeInTheDocument();
    expect(within(screen.getByTestId("answer-card-a2")).getByText("AI puanı — gözden geçirilmedi")).toBeInTheDocument();
    // özet çubuğu
    await waitFor(() => expect(screen.getAllByText("Denetim bekliyor").length).toBeGreaterThan(0));
    expect(screen.getAllByText(/2 deneme denetim bekliyor/).length).toBeGreaterThan(0);
    // eksik AI metni listesi: soru tekil, "AI metni" sekmesine bağlantı
    const missing = screen.getByTestId("missing-prompts");
    expect(missing).toHaveTextContent("4. soru (W1)");
    expect(missing).toHaveTextContent("1 cevap insan kuyruğunda");
  });

  it("Onayla approve çağırır, puanı yeniden yazmaz (PUT yok)", async () => {
    renderWithProviders(<GradingSection companyId="co-1" assignmentId="as-1" />);
    const card = within(await screen.findByTestId("answer-card-a2"));
    expect(card.queryByRole("button", { name: "Kaydet" })).toBeNull();
    fireEvent.click(card.getByRole("button", { name: "Onayla" }));
    await waitFor(() => expect(urls()).toContain("POST /companies/co-1/answers/a2/evaluation/approve"));
    expect(urls().some((u) => u.startsWith("PUT"))).toBe(false);
  });

  it("AI puanı doğrudan elle değiştirilir: Onayla yerine Kaydet çıkar, Vazgeç AI puanına döner", async () => {
    renderWithProviders(<GradingSection companyId="co-1" assignmentId="as-1" />);
    const card = within(await screen.findByTestId("answer-card-a2"));
    const points = card.getByLabelText(/Sınav soru puanı/);
    expect(points).not.toBeDisabled();
    fireEvent.change(points, { target: { value: "8" } });
    expect(card.queryByRole("button", { name: "Onayla" })).toBeNull();
    fireEvent.click(card.getByRole("button", { name: "Vazgeç" }));
    expect(points).toHaveValue(6);
    expect(card.getByRole("button", { name: "Onayla" })).toBeTruthy();
    fireEvent.change(points, { target: { value: "7.5" } });
    fireEvent.click(card.getByRole("button", { name: "Kaydet" }));
    await waitFor(() => expect(calls.find((c) => c.method === "PUT")?.url).toContain("/answers/a2/evaluation"));
    expect(calls.find((c) => c.method === "PUT")?.body).toMatchObject({ finalScore: 7.5, rubric: { percent: 75 } });
  });

  it("rubrikli soru: toplu kayıt ölçütsüz verilmiş puanı AI işaretleriyle sessizce değiştirmez", async () => {
    const criteria = [
      { id: "q1", kind: "CHECK", text: "Task point", points: 50, weight: 1, levels: [] },
      { id: "grammar", kind: "SCALE", text: "Grammar", weight: 1, levels: [0, 1, 2].map((l) => ({ id: `g${l}`, label: `L${l}`, points: l * 25 })) },
    ];
    queueItems = [
      queueItems[1],
      {
        ...base, answerId: "a4", studentName: "Deniz", answer: { text: "cevap dört" }, scored: true, finalScore: 8.5,
        scoreSource: "AI_ACCEPTED", reviewedBy: null, rationale: "iyi", feedback: "güzel",
        rubricPanel: { rubricVersionId: "r", criteria, choicesSource: "AI", backed: false,
          choices: [{ criterionId: "q1", met: true }, { criterionId: "grammar", levelId: "g1" }] },
      },
    ];
    renderWithProviders(<GradingSection companyId="co-1" assignmentId="as-1" />);
    const card = within(await screen.findByTestId("answer-card-a4"));
    expect(card.getByText(/ölçütlerle verilmemiş/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Tümünü kaydet" }));
    await waitFor(() => expect(calls.filter((c) => c.method === "PUT")).toHaveLength(1));
    expect(calls.find((c) => c.method === "PUT")?.url).toContain("/answers/a2/evaluation");

    calls.length = 0;
    fireEvent.click(card.getByRole("button", { name: "AI işaretlerini doldur" }));
    fireEvent.click(card.getByRole("button", { name: "Kaydet" }));
    await waitFor(() => expect(calls.find((c) => c.method === "PUT")?.url).toContain("/answers/a4/evaluation"));
    // 50 + 25 = 75 → 10 puanda 7,5; puan ölçütlerden, ölçütler gönderilir
    expect(calls.find((c) => c.method === "PUT")?.body).toEqual({
      finalScore: 7.5,
      criteria: [{ criterionId: "q1", met: true }, { criterionId: "grammar", levelId: "g1" }],
      feedback: "güzel",
      rationale: "iyi",
    });
  });

  const order = () => screen.getAllByTestId(/^answer-card-/).map((card) => card.getAttribute("data-testid")?.replace("answer-card-", ""));

  it("sıralama: varsayılan soruya göre, öğrenciye ve puana göre değişir", async () => {
    queueItems = [
      { ...base, answerId: "x1", studentName: "Ada", answer: { text: "bir" }, questionVersionId: "qv-2", finalScore: 2, scored: false },
      { ...base, answerId: "x2", studentName: "Bora", applicationId: "app-2", answer: { text: "iki" }, questionVersionId: "qv-1", finalScore: 9, scored: false },
      { ...base, answerId: "x3", studentName: "Cem", applicationId: "app-3", answer: { text: "üç" }, questionVersionId: "qv-2" },
    ];
    renderWithProviders(<GradingSection companyId="co-1" assignmentId="as-1" />);
    await screen.findByTestId("answer-card-x1");
    expect(screen.getByRole("radio", { name: "Soruya göre" })).toHaveAttribute("aria-checked", "true");
    // qv-1 AI metni listesinde ilk soru; listede olmayan sona.
    await waitFor(() => expect(order()).toEqual(["x2", "x1", "x3"]));
    fireEvent.click(screen.getByRole("radio", { name: "Öğrenciye göre" }));
    expect(order()).toEqual(["x1", "x2", "x3"]);
    fireEvent.click(screen.getByRole("radio", { name: "Puana göre" }));
    expect(order()).toEqual(["x2", "x1", "x3"]);
  });

  it("Gerekçe ve Kontrol kapatılınca ilgili alanlar gizlenir", async () => {
    renderWithProviders(<GradingSection companyId="co-1" assignmentId="as-1" />);
    const card = within(await screen.findByTestId("answer-card-a2"));
    expect(card.getByLabelText("Gerekçe")).toBeTruthy();
    expect(card.getByText(/Geçici kontrol/)).toBeTruthy();
    fireEvent.click(screen.getByRole("checkbox", { name: "Gerekçe göster" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Kontrol göster" }));
    expect(card.queryByLabelText("Gerekçe")).toBeNull();
    expect(card.queryByLabelText("Geri bildirim")).toBeNull();
    expect(card.queryByText(/Geçici kontrol/)).toBeNull();
    expect(card.getByLabelText(/Sınav soru puanı/)).toBeTruthy();
  });

  it("Soru düğmesi üzerine gelince sınavdaki soruyu okur", async () => {
    renderWithProviders(<GradingSection companyId="co-1" assignmentId="as-1" />);
    const card = within(await screen.findByTestId("answer-card-a1"));
    const button = card.getByRole("button", { name: "Soru önizlemesi" });
    expect(urls().some((u) => u.includes("/questions/"))).toBe(false);
    fireEvent.mouseEnter(button.parentElement as HTMLElement);
    await waitFor(() => expect(urls()).toContain("GET /companies/co-1/exam-versions/ev-1/questions/qv-1"));
    expect(await screen.findByText("Öğrenci önizlemesi")).toBeTruthy();
  });

  it("tek cevap AI ile değerlendir ai-jobs çağırır", async () => {
    renderWithProviders(<GradingSection companyId="co-1" assignmentId="as-1" />);
    const card = await screen.findByTestId("answer-card-a1");
    fireEvent.click(within(card).getByRole("button", { name: "AI ile Değerlendir" }));
    await waitFor(() => expect(urls()).toContain("POST /companies/co-1/answers/a1/ai-jobs"));
    expect(urls().some((u) => u.includes("ai-evaluation"))).toBe(false);
  });

  const speaking = (transcriptEditable: boolean) => [
    {
      ...base,
      answerId: "s1",
      studentName: "Ece",
      interactionType: "AUDIO_RESPONSE",
      answer: {},
      mediaIds: ["m1"],
      transcripts: [{ mediaId: "m1", transcript: "yarım metin", status: "READY" }],
      transcriptEditable,
    },
  ];

  it("ses kartında metin, ses ve AI düğmeleri oynatıcının satırındadır", async () => {
    queueItems = speaking(true).map((row) => ({ ...row, questionVersionId: "qv-1" }));
    renderWithProviders(<GradingSection companyId="co-1" assignmentId="as-1" />);
    const card = await screen.findByTestId("answer-card-s1");
    const row = within(card.querySelector("audio")?.parentElement as HTMLElement);
    for (const name of ["Metni düzelt", "Sesi yeniden tanımla", "AI ile Değerlendir", "Soru önizlemesi"]) {
      expect(row.getByRole("button", { name })).toBeTruthy();
    }
  });

  it("döküm elle düzeltilip kaydedilir", async () => {
    queueItems = speaking(true);
    renderWithProviders(<GradingSection companyId="co-1" assignmentId="as-1" />);
    fireEvent.click(await screen.findByRole("button", { name: "Metni düzelt" }));
    fireEvent.change(screen.getByDisplayValue("yarım metin"), { target: { value: "tam metin" } });
    fireEvent.click(screen.getByRole("button", { name: "Metni kaydet" }));
    await screen.findByText("Elle düzeltildi");
    const call = calls.find((c) => c.method === "PUT");
    expect(call?.url).toBe("/companies/co-1/applications/app-1/media/m1/transcript");
    expect(call?.body).toEqual({ text: "tam metin" });
    expect(screen.getByText("tam metin")).toBeTruthy();
  });

  it("sertifika sınavında düzeltme düğmesi yoktur; yeniden tanımlama durur", async () => {
    queueItems = speaking(false);
    renderWithProviders(<GradingSection companyId="co-1" assignmentId="as-1" />);
    await screen.findByText("Sertifika sınavında konuşma metni elle düzeltilemez.");
    expect(screen.queryByRole("button", { name: "Metni düzelt" })).toBeNull();
    expect(screen.getByRole("button", { name: "Sesi yeniden tanımla" })).toBeTruthy();
  });
});
