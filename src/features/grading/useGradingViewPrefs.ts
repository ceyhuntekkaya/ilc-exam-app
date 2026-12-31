"use client";

import { SORT_OPTIONS, type SortKey } from "@/src/features/grading/gradingListModel";
import { useState } from "react";

export type GradingViewPrefs = { sort: SortKey; showRationale: boolean; showControl: boolean };

const STORAGE_KEY = "ilc.grading.view";
const DEFAULTS: GradingViewPrefs = { sort: "question", showRationale: true, showControl: true };

function read(): GradingViewPrefs {
  try {
    const stored = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "{}") as Partial<GradingViewPrefs>;
    return {
      sort: SORT_OPTIONS.some((option) => option.value === stored.sort) ? (stored.sort as SortKey) : DEFAULTS.sort,
      showRationale: stored.showRationale ?? DEFAULTS.showRationale,
      showControl: stored.showControl ?? DEFAULTS.showControl,
    };
  } catch {
    return DEFAULTS;
  }
}

/** Sıralama ve göster/gizle seçimi bu tarayıcıda hatırlanır. Denetimler veri yüklendikten sonra çizilir. */
export function useGradingViewPrefs() {
  const [prefs, setPrefs] = useState<GradingViewPrefs>(() => (typeof window === "undefined" ? DEFAULTS : read()));
  function update(patch: Partial<GradingViewPrefs>) {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Gizli pencerede depolama kapalı olabilir; seçim yalnız bu oturumda kalır.
    }
  }
  return [prefs, update] as const;
}
