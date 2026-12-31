import { renderWithProviders } from "@/src/test/renderWithProviders";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const overrideItemResult = vi.fn(async () => ({ data: [] }));
vi.mock("@/src/api/generated/outcome-card-controller/outcome-card-controller", () => ({
  getItemReview: vi.fn(async () => ({
    data: [
      {
        partId: "p1",
        transcript: "we can play football",
        items: [{ partId: "p1", itemKey: "q5", criterion: "Q5 What can you do together?", original: "NOT_MET", effective: "NOT_MET", overridden: false, evidence: "we can play" }],
      },
    ],
  })),
  overrideItemResult: (...args: unknown[]) => overrideItemResult(...(args as [])),
}));

const { ItemReviewPanel } = await import("./ItemReviewPanel");

describe("ItemReviewPanel", () => {
  it("dökümü ve sistem kararını gösterir, düzeltmeyi gerekçesiyle gönderir", async () => {
    renderWithProviders(<ItemReviewPanel companyId="c" applicationId="a" studentName="Ada Bal" />);
    await screen.findByText("we can play football");
    expect((screen.getByRole("button", { name: "Göstermedi" }) as HTMLButtonElement).disabled).toBe(true);

    fireEvent.change(screen.getByLabelText("Gerekçe: q5"), { target: { value: " öneri var " } });
    fireEvent.click(screen.getByRole("button", { name: "Gösterdi" }));

    await waitFor(() =>
      expect(overrideItemResult).toHaveBeenCalledWith("c", "a", { partId: "p1", itemKey: "q5", status: "MET", reason: "öneri var" }),
    );
  });
});
