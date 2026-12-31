import { cn } from "@/src/lib/utils/cn";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

const logoClass = "mx-auto h-20 w-auto max-w-full sm:h-24";

export function EntryFrame({
  children,
  wide = false,
  footer,
  lang,
  panel,
  logoHref,
}: {
  children: ReactNode;
  wide?: boolean;
  footer?: ReactNode;
  lang?: string;
  panel?: "student";
  logoHref?: string;
}) {
  const logo = (
    <Image
      src="/brand/ilc-center.svg"
      alt="ILC Center"
      width={829}
      height={354}
      priority
      className={logoClass}
    />
  );

  if (panel === "student") {
    return (
      <div lang={lang} data-panel={panel} className="student-canvas relative flex min-h-dvh flex-1 flex-col overflow-x-hidden bg-(--sb-bg) px-4 py-8 sm:px-8 md:py-14">
        <div className={cn("relative m-auto w-full", wide ? "max-w-2xl" : "max-w-lg")}>
          <div className="overflow-hidden rounded-3xl border border-indigo-100/90 bg-white/95 p-1 shadow-2xl shadow-indigo-950/10 backdrop-blur-md">
            <div aria-hidden className="h-2 rounded-t-[20px] bg-gradient-to-r from-indigo-600 via-purple-500 to-amber-400" />
            <div className="px-5 pt-7 pb-6 sm:px-8 sm:pt-8 sm:pb-8">
              {logoHref ? (
                <Link href={logoHref} aria-label="ILC Center, home page" className="mx-auto block w-fit rounded-xl transition-transform hover:scale-[1.02]">
                  {logo}
                </Link>
              ) : (
                logo
              )}
              {children}
            </div>
          </div>
          {footer ? <div className="mt-6 px-2 text-center text-sm font-medium text-slate-500 sm:text-base">{footer}</div> : null}
          <p className="mt-4 text-center text-xs text-slate-500">ILC Center is a GENIXO product</p>
        </div>
      </div>
    );
  }

  return (
    <div
      lang={lang}
      data-panel={panel}
      className="relative flex min-h-dvh flex-1 flex-col overflow-x-hidden bg-brand-midnight px-4 py-6 sm:px-8 md:py-10"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 [background-image:repeating-linear-gradient(-32deg,transparent_0_16px,rgba(226,149,0,0.08)_16px_18px)]"
      />
      <div className={cn("relative m-auto w-full", wide ? "max-w-2xl" : "max-w-lg")}>
        <div className="overflow-hidden rounded-2xl bg-white shadow-[0_24px_60px_rgba(8,6,28,0.38)]">
          <div aria-hidden className="h-2 bg-brand-accent" />
          <div className="px-5 pt-7 pb-6 sm:px-8 sm:pt-8 sm:pb-8">
            {logoHref ? (
              <Link href={logoHref} aria-label="ILC Center, home page" className="mx-auto block w-fit rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-navy">
                {logo}
              </Link>
            ) : (
              logo
            )}
            {children}
          </div>
        </div>
        {footer ? <div className="mt-5 px-2 text-center text-sm text-white/85">{footer}</div> : null}
        <p className="mt-4 text-center text-xs text-white/70">ILC Center is a GENIXO product</p>
      </div>
    </div>
  );
}

export function EntryDoor({
  href,
  title,
  detail,
  tone,
}: {
  href: string;
  title: string;
  detail: string;
  tone: "navy" | "accent";
}) {
  return (
    <Link
      href={href}
      className="group flex min-h-16 items-center gap-4 rounded-2xl border border-brand-navy/12 bg-brand-soft px-4 py-4 transition hover:border-brand-navy/28 hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-navy sm:min-h-[5.5rem] sm:px-5"
    >
      <span className="min-w-0 flex-1">
        <span className="block font-display text-lg leading-tight font-semibold tracking-tight text-brand-midnight">{title}</span>
        <span className="mt-1 block text-sm leading-snug text-brand-midnight/80">{detail}</span>
      </span>
      <span
        aria-hidden
        className={cn(
          "grid size-11 shrink-0 place-items-center rounded-full transition group-hover:translate-x-0.5",
          tone === "navy" ? "bg-brand-navy text-white group-hover:bg-brand-midnight" : "bg-brand-accent text-brand-midnight group-hover:bg-brand-accent/85",
        )}
      >
        <svg viewBox="0 0 20 20" className="size-5" fill="none">
          <path d="M4 10h12M11 5l5 5-5 5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
    </Link>
  );
}

export const entryFieldClass =
  "mt-1.5 min-h-12 w-full rounded-xl border border-[#d5dce5] bg-brand-soft px-3.5 text-base text-brand-midnight outline-none transition placeholder:text-[#667890] focus:border-brand-navy focus:bg-white focus:ring-4 focus:ring-brand-navy/15";

export const entryButtonClass =
  "inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand-navy px-4 text-base font-semibold text-white transition hover:bg-brand-midnight focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-navy disabled:opacity-60 [&>svg]:size-5 [&>svg]:shrink-0";
