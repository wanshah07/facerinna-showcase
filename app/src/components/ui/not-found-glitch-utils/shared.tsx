import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/* The pieces the glitch block shares with its sibling not-found blocks: the defaults, the frame and the two
   ways out. Written for this site (the original package ships them separately). */
export type NotFoundProps = {
  className?: string;
  code?: string;
  title?: string;
  description?: string;
  homeHref?: string;
  homeLabel?: string;
  browseHref?: string;
  browseLabel?: string;
};

export const NOT_FOUND_DEFAULTS = {
  code: "404",
  title: "This page is not here",
  description: "The address may be mistyped, or the page has moved.",
  homeHref: "/",
  homeLabel: "Back to FACERINNA",
  browseHref: "/portal/",
  browseLabel: "Open the portal",
};

export function NotFoundStage({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn("relative flex flex-col items-center gap-6 px-6 py-16 text-center", className)}>{children}</div>;
}

export function NotFoundActions({ homeHref = NOT_FOUND_DEFAULTS.homeHref, homeLabel = NOT_FOUND_DEFAULTS.homeLabel, browseHref = NOT_FOUND_DEFAULTS.browseHref, browseLabel = NOT_FOUND_DEFAULTS.browseLabel }: Pick<NotFoundProps, "homeHref" | "homeLabel" | "browseHref" | "browseLabel">) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-3">
      <a href={homeHref} className="inline-flex items-center rounded-full bg-[#fff] px-5 py-2.5 text-sm font-semibold text-[#0B2A55] transition hover:brightness-90">{homeLabel}</a>
      {browseHref && <a href={browseHref} className="inline-flex items-center rounded-full border border-white/40 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-white/10">{browseLabel}</a>}
    </div>
  );
}
