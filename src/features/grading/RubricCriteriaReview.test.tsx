import { fireEvent, renderWithProviders, screen, waitFor, within } from "@/src/test/renderWithProviders";
import { afterEach, describe, expect, it, vi } from "vitest";

/**
 * Rubrikli soruda öğretmen puanı ölçütlerden çıkar (2026-12-04): yüzde/puan alanı yok, her ölçüt işaretlenir,
 * kayıt ölçütleri gönderir. Kayıtlı puan ölçütlerle desteklenmiyorsa öğretmen uyarılır ve ölçütler boş başlar.
 */
const calls: { url: string; method: string; body?: unknown }[] = [];
const POOL = "pool";

const LEVELS = ["Not shown", "Limited", "Partial", "Good", "Strong"];
const criteria = [
  { id: "q1", kind: "CHECK", text: "Says when the picnic is", points: 25, weight: 1, levels: [] },
  { id: "q2", kind: "CHECK", text: "Says what to bring", points: 25, weight: 1, levels: [] },
  {
    id: "grammar",
    kind: "SCALE",
    text: "Grammar",
    weight: 1,
    levels: LEVELS.map((label, l) => ({ id: `grammar_${l}`, label, points: (50 * l) / 4 })),
  },
];
const row = (n: number, extra: Record<string, unknown>) => ({
  answer: { text: `cevap ${n}` },
  mediaIds: [],
  transcripts: [],
  answerId: `a${n}`,
  applicationId: `app${n}`,
  candidateName: `Aday ${n}`,
  interactionType: "OPEN_ENDED",
  examPoints: 10,
  ...extra,
});

vi.mock("@/src/api/mutator", () => ({
  customInstance: vi.fn(async (url: string, init?: RequestInit) => {
    calls.push({ url, method: init?.method ?? "GET", body: init?.body ? JSON.parse(String(init.body)) : undefined });
    if (url === "/grading/individual-pool") return { data: { companyId: POOL }, status: 200 };
    if (url.includes("/grading/human-queue")) {
      const items = [
        // İnsana düşmüş, henüz puansız
        row(1, { rubricPanel: { rubricVersionId: "r", criteria, choices: [], backed: false } }),
        // Öğretmen eskiden ölçütsüz 8,5 verdi; işaretler AI'nın (45%)
        row(2, {
          aiScore: 8.5,
          scoreSource: "HUMAN",
          rubricPanel: {
            rubricVersionId: "r",
            criteria,
            choices: [
              { criterionId: "q1", met: true },
              { criterionId: "q2", met: false },
              { criterionId: "grammar", levelId: "grammar_1" },
            ],
            choicesSource: "AI",
            backed: false,
          },
        }),
      ];
      return { data: { items, page: 0, size: 20, total: items.length }, status: 200 };
    }
    return { data: { answerId: "a1", source: "HUMAN" }, status: 200 };
  }),
}));

const { IndividualHumanQueue } = await import("./IndividualHumanQueue");

afterEach(() => {
  calls.length = 0;
});

function pick(card: HTMLElement, criterion: string, option: RegExp) {
  fireEvent.click(within(within(card).getByRole("radiogroup", { name: criterion })).getByRole("radio", { name: option }));
}

describe("Rubrik ölçütleriyle puanlama", () => {
  it("puan elle yazılmaz; ölçütler işaretlenince hesaplanır ve kayıt ölçütleri gönderir", async () => {
    renderWithProviders(<IndividualHumanQueue />);
    const card = await screen.findByTestId("answer-card-a1");
    expect(within(card).queryByLabelText(/Sınav soru puanı/)).toBeNull();
    expect(within(card).getByText("3 ölçüt işaretlenmedi")).toBeInTheDocument();

    // Eksik ölçütle kayıt gitmez
    pick(card, "Says when the picnic is", /^Karşılandı/);
    fireEvent.click(within(card).getByRole("button", { name: "Kaydet" }));
    expect(calls.some((c) => c.method === "PUT")).toBe(false);

    pick(card, "Says what to bring", /^Karşılanmadı/);
    pick(card, "Grammar", /^Good/);
    // 25 + 0 + 37,5 = 62,5 → %63 → 10 puanda 6,5
    expect(within(card).getByText("Ölçütlerden: %63 · 6.5 / 10 puan")).toBeInTheDocument();
    fireEvent.click(within(card).getByRole("button", { name: "Kaydet" }));
    await waitFor(() => expect(calls.some((c) => c.method === "PUT" && c.url.includes("/answers/a1/evaluation"))).toBe(true));
    const put = calls.find((c) => c.method === "PUT");
    expect(put?.body).toEqual({
      finalScore: 6.5,
      criteria: [
        { criterionId: "q1", met: true },
        { criterionId: "q2", met: false },
        { criterionId: "grammar", levelId: "grammar_3" },
      ],
      feedback: "",
      rationale: "",
    });
  });

  it("ölçütsüz verilmiş puanda uyarı çıkar, ölçütler boş başlar; AI önerisi yalnız istenirse dolar", async () => {
    renderWithProviders(<IndividualHumanQueue />);
    const card = await screen.findByTestId("answer-card-a2");
    expect(within(card).getByText(/Kayıtlı puan \(8.5 \/ 10\) ölçütlerle verilmemiş/)).toBeInTheDocument();
    expect(within(card).getByText("3 ölçüt işaretlenmedi")).toBeInTheDocument();
    expect(within(card).getAllByRole("radio").every((radio) => radio.getAttribute("aria-checked") === "false")).toBe(true);

    fireEvent.click(within(card).getByRole("button", { name: "AI işaretlerini doldur" }));
    // 25 + 0 + 12,5 = 37,5 → %38 → 10 puanda 4: öğretmene puanın ne olacağı açıkça yazılır
    expect(within(card).getByText("Ölçütlerden: %38 · 4 / 10 puan")).toBeInTheDocument();
    expect(within(card).getByText(/ve 4 \/ 10 olur/)).toBeInTheDocument();
  });
});
