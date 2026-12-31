"use client";

import { useState, type ReactNode } from "react";
import { cn } from "@/src/lib/utils/cn";

/**
 * Masaüstünde etiket üzerine gelince açılan önizleme.
 * Tablette hover olmadığı için ayrıca dokunulabilir bir düğme önizlemeyi sabitler.
 */
export function HoverPreview({
  label,
  preview,
  children,
  buttonText,
  align = "start",
}: {
  label: string;
  preview: ReactNode;
  children?: ReactNode;
  /** Verilirse göz simgesinin yanında yazan çerçeveli düğme olur. */
  buttonText?: string;
  /** Panelin hizalandığı kenar; satırın sağ ucundaki düğmede "end". */
  align?: "start" | "end";
}) {
  const [hover, setHover] = useState(false);
  const [pinned, setPinned] = useState(false);
  const open = hover || pinned;

  return (
    <span
      className="relative inline-flex min-w-0 items-center gap-1"
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
    >
      {children}
      <button
        type="button"
        className={cn(
          "inline-flex shrink-0 items-center justify-center rounded-md text-fg-muted hover:bg-bg hover:text-fg",
          buttonText ? "min-h-11 gap-1.5 border border-border-strong bg-surface px-3 text-sm font-medium text-fg" : "size-11",
        )}
        aria-expanded={open}
        aria-label={`${label} önizlemesi`}
        onClick={() => setPinned((value) => !value)}
      >
        <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
          <path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12z" />
          <circle cx="12" cy="12" r="3" />
        </svg>
        {buttonText}
      </button>
      {open ? (
        // Boşluk dış sarmalayıcının dolgusu: imleç düğmeden panele geçerken önizleme kapanmaz.
        <span className={cn("absolute top-full z-30 block w-[min(36rem,calc(100vw-2rem))] pt-1", align === "end" ? "right-0" : "left-0")}>
          <span className="block max-h-[70vh] overflow-y-auto rounded-xl border border-border bg-surface p-3 text-left shadow-lg">
            {pinned ? (
              <span className="mb-2 flex justify-end">
                <button type="button" className="min-h-11 px-2 text-xs font-medium text-fg-muted" onClick={() => setPinned(false)}>
                  Kapat
                </button>
              </span>
            ) : null}
            {preview}
          </span>
        </span>
      ) : null}
    </span>
  );
}
