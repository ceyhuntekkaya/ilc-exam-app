import { describe, expect, it, vi } from "vitest";
import { fireEvent, screen } from "@testing-library/react";
import { renderWithProviders } from "@/src/test/renderWithProviders";
import { EmbeddableEditor } from "./ExamPages";

type Props = Parameters<typeof EmbeddableEditor>[0];

function setup(scoring: Record<string, unknown>) {
  const onSave = vi.fn().mockResolvedValue(undefined);
  const exam = { status: "DRAFT", editable: true, scoring } as unknown as Props["exam"];
  renderWithProviders(<EmbeddableEditor exam={exam} onSave={onSave} onSecurity={vi.fn()} />);
  return onSave;
}

describe("Kör değerlendirme anahtarı", () => {
  it("ayar yoksa açık görünür; kapatınca blindGrading=false kaydedilir", () => {
    const onSave = setup({ passingPercent: null });
    const toggle = screen.getByRole("checkbox", { name: /Kör değerlendirme/ });
    expect((toggle as HTMLInputElement).checked).toBe(true);
    fireEvent.click(toggle);
    expect(onSave).toHaveBeenCalledWith({ scoring: { passingPercent: null, blindGrading: false } });
  });

  it("kapalıysa işaretsizdir; açınca blindGrading=true kaydedilir", () => {
    const onSave = setup({ blindGrading: false });
    const toggle = screen.getByRole("checkbox", { name: /Kör değerlendirme/ });
    expect((toggle as HTMLInputElement).checked).toBe(false);
    fireEvent.click(toggle);
    expect(onSave).toHaveBeenCalledWith({ scoring: { blindGrading: true } });
  });
});
