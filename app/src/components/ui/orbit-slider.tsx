"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";

export type OrbitSlide = { src: string; alt: string; title: string; tags?: [string, string, string] | string[]; caption?: string };

type Props = {
  slides: OrbitSlide[];
  /** Seconds each slide stays before the next; the ring fills as it counts. 0 turns autoplay off. */
  interval?: number;
  /** How long the reveal takes, in seconds. */
  duration?: number;
  className?: string;
  /** How the picture fills the frame: "cover" crops to fill, "contain" shows it whole (finished banners). */
  fit?: "cover" | "contain";
  ariaLabel?: string;
  /** Fill the parent instead of the whole screen. */
  fill?: boolean;
  /** Colour behind pictures shown whole. */
  background?: string;
  /** Show the "01 / 07" count. Off for finished banners, where it would sit on their artwork. */
  showCount?: boolean;
  /** Room kept clear on the right of the controls (for buttons the page floats there). */
  controlsInset?: string;
};

const EASE = "cubic-bezier(0.76, 0, 0.24, 1)";
// Where the dot sits on the ring, and how far apart the three labels are, in degrees (0 is three o'clock).
const DOT = -32;
const STEP = 17;
// The labels ride just outside the ring; on a phone, just inside it, so they stay on screen.
const labelR = (g: { r: number; w: number }) => (g.w < 640 ? g.r - 14 : g.r + 18);

/**
 * A full-screen slider with an orbit: a thin ring over the photo carries three labels and a dot. Each new
 * slide opens out of the dot as a growing circle while the labels travel on round the ring and the next three
 * follow them in. The ring fills as the slide's time runs down. Arrows, swipes, the keyboard and the little
 * stack of next slides all move it.
 */
export function OrbitSlider({ slides, interval = 6, duration = 1.2, className = "", fit = "cover", ariaLabel = "Featured", fill = false, background = "#061428", showCount = true, controlsInset }: Props) {
  const host = useRef<HTMLElement>(null);
  const layers = useRef<(HTMLDivElement | null)[]>([null, null]);
  const ring = useRef<SVGCircleElement>(null);
  const pulse = useRef<SVGCircleElement>(null);
  const labels = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  // The slide before, and which way we went, for the labels' hand-over.
  const [prev, setPrev] = useState<{ index: number; dir: number } | null>(null);
  const goRef = useRef<(to: number) => void>(() => {});
  const [geo, setGeo] = useState({ cx: 0, cy: 0, r: 0, w: 0, h: 0 });
  const state = useRef({ index: 0, front: 0, busy: false, timer: null as Animation | null, paused: false });
  const reduced = useRef(false);

  // Every slide loaded up front, so each reveal is instant.
  useEffect(() => {
    slides.forEach((sl) => {
      const img = new Image();
      img.src = sl.src;
    });
  }, [slides]);

  // The ring: right of centre on wide screens, high and centred on phones.
  useEffect(() => {
    reduced.current = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const el = host.current!;
    const fit = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      const phone = w < 640;
      setGeo(phone ? { cx: w * 0.5, cy: h * 0.4, r: w * 0.4, w, h } : { cx: w * 0.64, cy: h * 0.5, r: Math.min(w, h) * 0.34, w, h });
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const n = slides.length;
  const dotAt = () => {
    const a = (DOT * Math.PI) / 180;
    return { x: geo.cx + Math.cos(a) * geo.r, y: geo.cy + Math.sin(a) * geo.r };
  };

  // The ring's countdown: its stroke draws round once per slide, then the next one comes. On a change the old
  // fill fades away first, and the new one starts drawing once the reveal is under way.
  const countdown = useCallback(
    (wait = 0) => {
      const s = state.current;
      const c = ring.current;
      const old = s.timer;
      s.timer = null;
      if (!c || !interval || reduced.current || n < 2) {
        old?.cancel();
        return;
      }
      const len = 2 * Math.PI * Number(c.getAttribute("r"));
      c.style.strokeDasharray = `${len}`;
      const begin = () => {
        old?.cancel();
        const t = c.animate({ strokeDashoffset: [len, 0] }, { duration: interval * 1000, delay: Math.max(0, wait - 320), easing: "linear", fill: "forwards" });
        if (s.paused) t.pause();
        t.onfinish = () => goRef.current(s.index + 1);
        s.timer = t;
      };
      if (!old) return begin();
      old.pause();
      const fade = c.animate({ opacity: [1, 0] }, { duration: 320, easing: "ease-out", fill: "forwards" });
      fade.onfinish = () => {
        begin();
        fade.cancel();
      };
    },
    [interval, n],
  );

  // The reveal itself: the new slide opens out of the dot while the old one sinks back beneath it.
  const reveal = (next: number, forward: boolean, front: HTMLElement, back: HTMLElement) => {
    const s = state.current;
    const { x, y } = dotAt();
    // Far enough to cover the furthest corner.
    const reach = Math.hypot(Math.max(x, geo.w - x), Math.max(y, geo.h - y)) + 4;
    const ms = duration * 1000;
    front.style.zIndex = "2";
    back.style.zIndex = "1";
    const done = () => {
      s.front = 1 - s.front;
      s.busy = false;
      back.getAnimations().forEach((a) => a.cancel());
      // The reveal's circle is in pixels: kept, it would cut the slide short once the screen is resized or
      // turned. Its end state is the whole frame anyway.
      front.getAnimations().forEach((a) => a.cancel());
    };
    if (reduced.current) {
      front.animate({ opacity: [0, 1] }, { duration: 400, fill: "forwards" }).onfinish = done;
    } else {
      // A ring breathes out from the dot as the new slide opens from it.
      pulse.current?.animate({ r: ["5px", "34px"], opacity: [0.7, 0] }, { duration: 900, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
      front.getAnimations().forEach((a) => a.cancel());
      front.animate({ clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${reach}px at ${x}px ${y}px)`], transform: ["scale(1.18)", "scale(1)"] }, { duration: ms, easing: EASE, fill: "forwards" }).onfinish = done;
      back.animate({ transform: ["scale(1)", "scale(1.06)"], filter: ["brightness(1)", "brightness(0.55)"] }, { duration: ms, easing: EASE, fill: "forwards" });
    }
    setPrev({ index: s.index, dir: forward ? 1 : -1 });
    s.index = next;
    setIndex(next);
    countdown(ms * 0.6);
  };

  const go = useCallback(
    (to: number) => {
      const s = state.current;
      if (s.busy || n < 2) return;
      const next = ((to % n) + n) % n;
      if (next === s.index) return;
      const forward = to > s.index || (s.index === n - 1 && next === 0 && to !== n - 2);
      s.busy = true;
      const back = layers.current[s.front]!;
      const front = layers.current[1 - s.front]!;
      // A layer is the picture plus, when it is shown whole, a soft blurred copy filling the space around it.
      const pics = [...front.querySelectorAll("img")];
      pics.forEach((im) => { im.src = slides[next].src; });
      const main = pics[pics.length - 1];
      main.alt = slides[next].alt;
      // Only once the picture is ready, so the reveal never opens on an empty frame.
      main
        .decode()
        .catch(() => {})
        .then(() => reveal(next, forward, front, back));
    },
    // reveal reads the same props and geometry.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [n, slides, duration, geo, countdown],
  );

  useEffect(() => {
    goRef.current = go;
  });

  // The labels: once the new slide's three are in place, the old three travel on round the ring and fade,
  // and the new three come in behind them.
  useLayoutEffect(() => {
    const box = labels.current;
    if (!box || !prev || reduced.current) return;
    const ms = duration * 1000;
    [...box.children].forEach((el) => {
      const node = el as HTMLElement;
      const outgoing = Number(node.dataset.set) === prev.index;
      const base = DOT + Number(node.dataset.slot) * STEP;
      const keys = outgoing ? [base, base + prev.dir * 70] : [base - prev.dir * 70, base];
      node.animate(
        { transform: keys.map((a) => `rotate(${a}deg) translateX(${labelR(geo)}px) rotate(${-a}deg)`), opacity: outgoing ? [1, 0] : [0, 1] },
        { duration: ms * 0.9, easing: EASE, fill: "both", delay: outgoing ? 0 : ms * 0.12 + Number(node.dataset.slot) * 60 },
      );
    });
  }, [index, prev, duration, geo]);

  // Start the clock, and keep it paused while the slider is off screen. The ring is only drawn once the slider
  // has a size, so the clock waits for it: started before, it found no ring and never ran.
  const sized = geo.r > 0;
  useEffect(() => {
    if (!sized) return;
    countdown();
    const el = host.current!;
    const s = state.current;
    const io = new IntersectionObserver(([e]) => {
      s.paused = !e.isIntersecting;
      if (e.isIntersecting) s.timer?.play();
      else s.timer?.pause();
    });
    io.observe(el);
    return () => {
      io.disconnect();
      s.timer?.cancel();
    };
  }, [countdown, sized]);

  // Keys and swipes. The keys only while focus is inside the slider, so the page's own arrow keys keep working.
  useEffect(() => {
    const el = host.current!;
    const onKey = (e: KeyboardEvent) => {
      if (!el.contains(document.activeElement) && !(el.getRootNode() as ShadowRoot | Document).activeElement) return;
      if (e.key === "ArrowRight") go(state.current.index + 1);
      if (e.key === "ArrowLeft") go(state.current.index - 1);
    };
    let start: { x: number; y: number } | null = null;
    const down = (e: PointerEvent) => (start = { x: e.clientX, y: e.clientY });
    const up = (e: PointerEvent) => {
      if (!start) return;
      const dx = e.clientX - start.x;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(e.clientY - start.y)) go(state.current.index + (dx < 0 ? 1 : -1));
      start = null;
    };
    el.addEventListener("keydown", onKey);
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointerup", up);
    return () => {
      el.removeEventListener("keydown", onKey);
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointerup", up);
    };
  }, [go]);

  if (!n) return null;
  const slide = slides[index];
  const len = 2 * Math.PI * geo.r;
  const dot = dotAt();
  const tagsFor = (i: number) => (slides[i].tags ?? []).slice(0, 3);
  const sets = prev && prev.index !== index ? [prev.index, index] : [index];
  const imgFit = fit === "contain" ? "object-contain" : "object-cover";
  return (
    <section ref={host} tabIndex={-1} aria-roledescription="carousel" aria-label={ariaLabel} style={{ background }} className={`relative ${fill ? "h-full" : "h-svh min-h-[34rem]"} touch-pan-y overflow-hidden text-white select-none outline-none ${className}`}>
      {[0, 1].map((k) => (
        <div
          key={k}
          ref={(el) => {
            layers.current[k] = el;
          }}
          className="absolute inset-0 overflow-hidden will-change-transform"
          style={{ zIndex: k === 0 ? 2 : 1, background }}
        >
          {/* Shown whole, a picture of another shape leaves room around it: a blurred copy of itself fills that
              room, so the frame is always full and the slide beneath never shows through. */}
          {fit === "contain" && (
            <img
              src={k === 0 ? slides[0].src : slides[1 % n].src}
              alt=""
              aria-hidden="true"
              draggable={false}
              className="absolute inset-0 size-full scale-110 object-cover opacity-80 blur-2xl"
            />
          )}
          <img
            src={k === 0 ? slides[0].src : slides[1 % n].src}
            alt={k === 0 ? slides[0].alt : ""}
            draggable={false}
            className={`absolute inset-0 size-full ${imgFit}`}
          />
        </div>
      ))}
      {/* Shade under the words at the bottom left. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-[3] bg-[radial-gradient(90%_70%_at_0%_100%,rgba(0,0,0,0.55),transparent_60%)]" />

      {/* The orbit: the ring, its countdown, the dot, and the labels riding it. */}
      {geo.r > 0 && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-[4]">
          <svg className="absolute inset-0 size-full overflow-visible" width={geo.w} height={geo.h}>
            <circle cx={geo.cx} cy={geo.cy} r={geo.r} fill="none" stroke="rgba(255,255,255,0.32)" strokeWidth="1" />
            <circle
              ref={ring}
              cx={geo.cx}
              cy={geo.cy}
              r={geo.r}
              fill="none"
              stroke="white"
              strokeWidth="1.5"
              strokeDasharray={len}
              strokeDashoffset={len}
              transform={`rotate(${DOT} ${geo.cx} ${geo.cy})`}
            />
            <circle ref={pulse} cx={dot.x} cy={dot.y} r="5" fill="none" stroke="white" strokeWidth="1" opacity="0" />
            <circle cx={dot.x} cy={dot.y} r="5" fill="white" />
            <line x1={dot.x} y1={dot.y} x2={dot.x + 60} y2={dot.y - 60} stroke="rgba(255,255,255,0.5)" strokeWidth="1" />
          </svg>
          <div ref={labels} className="absolute" style={{ left: geo.cx, top: geo.cy }}>
            {sets.flatMap((set) =>
              tagsFor(set).map((tag, i) => (
                <div
                  key={`${set}-${i}-${index}`}
                  data-set={set}
                  data-slot={i}
                  className="absolute top-0 left-0 -translate-y-1/2 text-[clamp(13px,1.2vw,17px)] leading-none font-medium whitespace-nowrap"
                  style={{
                    transform: `rotate(${DOT + i * STEP}deg) translateX(${labelR(geo)}px) rotate(${-(DOT + i * STEP)}deg)`,
                    opacity: set === index ? 1 : 0,
                  }}
                >
                  <span className={`block ${geo.w < 640 ? "-translate-x-full" : ""}`}>{tag}</span>
                </div>
              )),
            )}
          </div>
        </div>
      )}

      {/* The title, the count and the way round. */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[5] flex flex-wrap items-end justify-between gap-6 p-[5vw] pb-[6vh]" style={controlsInset ? { paddingRight: controlsInset } : undefined}>
        <div className="max-w-[40rem]">
          {showCount && <Swap index={index} prev={prev} className="mb-4 text-[0.875rem] font-medium tabular-nums">
            {(i) => (
              <span className="opacity-80">
                {String(i + 1).padStart(2, "0")} / {String(n).padStart(2, "0")}
              </span>
            )}
          </Swap>}
          <Swap index={index} prev={prev} words className="text-[clamp(2.4rem,6vw,6rem)] leading-[0.95] font-semibold tracking-[-0.045em]">
            {(i) => slides[i].title}
          </Swap>
          <Swap index={index} prev={prev} delay={90} className="mt-3 text-[1rem] leading-[1.375rem]">
            {(i) => <span className="opacity-80">{slides[i].caption ?? ""}</span>}
          </Swap>
        </div>
        {n > 1 && (
          <div className="pointer-events-auto flex items-center gap-3">
            {/* The next three, small: click one to go straight there. */}
            <div className="relative mr-2 hidden h-14 w-[9.5rem] sm:block">
              {[0, 1, 2, 3].map((k) => {
                const i = (index + k) % n;
                return (
                  <button
                    key={`${i}-${k}`}
                    type="button"
                    tabIndex={k === 0 ? -1 : 0}
                    onClick={() => go(index + k)}
                    aria-label={`Go to ${slides[i].title || slides[i].alt}`}
                    className="absolute top-0 left-0 h-14 w-11 animate-[orbit-join_0.9s_cubic-bezier(0.22,1,0.36,1)_both] overflow-hidden rounded-[4px] ring-1 ring-white/30 transition-[translate,opacity,scale] duration-[900ms] ease-[cubic-bezier(0.76,0,0.24,1)] hover:scale-[1.06] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                    style={{ translate: `${(k - 1) * 54}px 0`, opacity: k === 0 ? 0 : 0.85, pointerEvents: k === 0 ? "none" : undefined }}
                  >
                    <img src={slides[i].src} alt="" className="size-full object-cover" />
                  </button>
                );
              })}
            </div>
            {[-1, 1].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => go(index + d)}
                aria-label={d < 0 ? "Previous slide" : "Next slide"}
                className="grid size-12 place-items-center rounded-full bg-white/15 backdrop-blur-md transition-[background-color,scale] duration-500 ease-[cubic-bezier(0.19,1,0.22,1)] hover:bg-white/30 active:scale-[0.94] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
                  <path d={d < 0 ? "M11 4 6 9l5 5" : "m7 4 5 5-5 5"} stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            ))}
          </div>
        )}
      </div>
      <p className="sr-only" aria-live="polite">
        Slide {index + 1} of {n}: {slide.title || slide.alt}
      </p>
      <style>{`
        @keyframes orbit-in { from { transform: translateY(calc(var(--dir) * 135%)); } to { transform: none; } }
        @keyframes orbit-out { from { transform: none; } to { transform: translateY(calc(var(--dir) * -135%)); } }
        @keyframes orbit-join { from { opacity: 0; } }
        @media (prefers-reduced-motion: reduce) { .orbit-move, [class*="animate-[orbit"] { animation: none !important; } }
      `}</style>
    </section>
  );
}

/** Old and new text in one cell: the old leaves and the new arrives in the direction of travel. */
function Swap({ index, prev, words = false, delay = 0, className = "", children }: { index: number; prev: { index: number; dir: number } | null; words?: boolean; delay?: number; className?: string; children: (i: number) => ReactNode }) {
  const dir = prev?.dir ?? 1;
  const parts = (i: number, leaving: boolean) => {
    const content = children(i);
    const pieces = words && typeof content === "string" ? content.split(" ") : [content];
    return pieces.map((piece, w) => (
      <span key={w} className="inline-block py-[0.1em] [clip-path:inset(0_-0.3em)]">
        <span
          className="orbit-move inline-block"
          style={{
            ["--dir" as string]: dir,
            animation: prev ? `${leaving ? "orbit-out" : "orbit-in"} 1s cubic-bezier(0.76, 0, 0.24, 1) ${delay + w * 55 + (leaving ? 0 : 120)}ms both` : undefined,
          }}
        >
          {piece}
          {words && w < pieces.length - 1 ? " " : null}
        </span>
      </span>
    ));
  };
  return (
    <div className={`grid ${className}`}>
      {prev && prev.index !== index && (
        <div key={`out-${prev.index}-${index}`} aria-hidden="true" className="[grid-area:1/1]">
          {parts(prev.index, true)}
        </div>
      )}
      <div key={`in-${index}`} className="[grid-area:1/1]">
        {parts(index, false)}
      </div>
    </div>
  );
}

export default OrbitSlider;
