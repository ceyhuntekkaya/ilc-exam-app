import { fireEvent, renderWithProviders, screen, waitFor, within } from "@/src/test/renderWithProviders";
import { beforeEach, describe, expect, it, vi } from "vitest";

type Row = { mediaId: string; text: string };
let rows: Row[] = [];
const saved: { url: string; text: string }[] = [];

function reply(url: string, init?: RequestInit) {
  if (init?.method === "PUT") {
    const { text } = JSON.parse(String(init.body)) as { text: string };
    saved.push({ url, text });
    rows = rows.map((row) => (url.includes(`/media/${row.mediaId}/`) ? { ...row, text } : row));
    return { data: {} };
  }
  return {
    data: {
      contentReady: true,
      missingCount: rows.filter((row) => !row.text).length,
      items: rows.map((row, index) => ({
        key: row.mediaId,
        questionKey: `q-${index}`,
        mediaId: row.mediaId,
        kind: "IMAGE",
        location: "STEM",
        locationLabel: "Soru kökü",
        questionOrder: index + 1,
        text: row.text,
        textReady: Boolean(row.text),
        fileReady: true,
      })),
    },
  };
}

vi.mock("@/src/api/mutator", () => ({
  customInstance: vi.fn(async (url: string, init?: RequestInit) => reply(url, init)),
}));

const { GradingPrerequisites } = await import("./GradingPrerequisites");

function block(name: RegExp) {
  return screen.getByRole("region", { name });
}

describe("GradingPrerequisites", () => {
  beforeEach(() => {
    saved.length = 0;
  });

  it("hepsi tamamlanınca metinler Tamamlananlar altında kalır ve güncellenir", async () => {
    rows = [{ mediaId: "m1", text: "eski metin" }];
    renderWithProviders(<GradingPrerequisites companyId="c" examVersionId="e" />);

    await screen.findByRole("region", { name: /Tamamlananlar/ });
    expect(screen.queryByRole("region", { name: /Eksik olanlar/ })).toBeNull();
    const box = within(block(/Tamamlananlar/)).getByRole("textbox");
    expect(box).toHaveValue("eski metin");

    fireEvent.change(box, { target: { value: "yeni metin" } });
    fireEvent.click(screen.getByRole("button", { name: "Kaydet" }));

    await waitFor(() => expect(saved).toEqual([{ url: "/companies/c/exam-versions/e/media/m1/text", text: "yeni metin" }]));
    expect(within(block(/Tamamlananlar/)).getByRole("textbox")).toHaveValue("yeni metin");
  });

  it("eksik materyal yazılırken yerinde kalır, kaydedilince Tamamlananlar'a iner", async () => {
    rows = [
      { mediaId: "m1", text: "" },
      { mediaId: "m2", text: "hazır" },
    ];
    renderWithProviders(<GradingPrerequisites companyId="c" examVersionId="e" />);

    await screen.findByRole("region", { name: /Eksik olanlar/ });
    const box = within(block(/Eksik olanlar/)).getByRole("textbox");
    fireEvent.change(box, { target: { value: "bir kedi" } });
    expect(within(block(/Eksik olanlar/)).getByRole("textbox")).toHaveValue("bir kedi");

    fireEvent.click(within(block(/Eksik olanlar/)).getByRole("button", { name: "Kaydet" }));

    await waitFor(() => expect(screen.queryByRole("region", { name: /Eksik olanlar/ })).toBeNull());
    expect(within(block(/Tamamlananlar/)).getAllByRole("textbox")).toHaveLength(2);
  });
});
