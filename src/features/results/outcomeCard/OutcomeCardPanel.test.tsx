import { renderWithProviders } from "@/src/test/renderWithProviders";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const previewOutcomeCards = vi.fn();
vi.mock("@/src/api/generated/outcome-card-controller/outcome-card-controller", () => ({
  previewOutcomeCards: (...args: unknown[]) => previewOutcomeCards(...args),
  issueOutcomeCards: vi.fn(),
  listOutcomeCardIssues: vi.fn(async () => ({ data: [] })),
}));

const { OutcomeCardPanel } = await import("./OutcomeCardPanel");

const SCOPE = { instituteId: "i", academicYearId: "y", branchId: "b", examVersionId: "v" };

describe("OutcomeCardPanel", () => {
  afterEach(() => vi.clearAllMocks());

  it("basım yalnız ekrandaki ayarlarla önizlemeden sonra açılır", async () => {
    previewOutcomeCards.mockResolvedValue({
      data: { students: 3, aiDecisions: 0, teacherOverrides: 0, outcomes: [{ outcomeId: "o", description: "Kazanım A", framework: "CEFR", code: "K1", shown: 2, notYet: 1, insufficient: 0 }] },
    });
    renderWithProviders(<OutcomeCardPanel companyId="c" scope={SCOPE} />);
    const print = () => screen.getByRole("button", { name: /Karneleri bas/ }) as HTMLButtonElement;
    const preview = () => screen.getByRole("button", { name: "Önizle" }) as HTMLButtonElement;
    expect(preview().disabled).toBe(true);
    expect(print().disabled).toBe(true);

    fireEvent.click(screen.getByRole("radio", { name: /Henüz göstermedi/ }));
    expect(preview().disabled).toBe(true);
    fireEvent.change(screen.getByLabelText(/eşiği/), { target: { value: "70" } });
    fireEvent.change(screen.getByLabelText(/En az kanıt/), { target: { value: "1" } });
    fireEvent.click(preview());

    await waitFor(() => expect(print().disabled).toBe(false));
    expect(screen.getAllByText("Kazanım A").length).toBeGreaterThan(0);
    expect(previewOutcomeCards).toHaveBeenCalledWith("c", {
      ...SCOPE,
      settings: { mode: "ACHIEVEMENT", frameworks: ["CEFR", "ILC"], thresholdPercent: 70, minEvidence: 1 },
    });

    fireEvent.change(screen.getByLabelText(/eşiği/), { target: { value: "90" } });
    expect(print().disabled).toBe(true);
  });
});
