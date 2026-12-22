import { useEffect, useRef } from 'react';
import { gsap } from 'gsap';
import { ShaderBackground } from '@/components/ui/tipo-1-verde';

/* The welcome shown once after log in, before the dashboard. Taken from the pasted cinematic hero: its film
   grain, masked grid, the first line rising out of a blur and the silver second line wiped in, here as one
   full-screen moment on the deep-blue background (the scroll-driven phone mock-up of the original is a whole
   landing page and is left out). It ends by itself, on "Enter", on Escape or on any key. */

export type WelcomeCopy = { line1: string; line2: string; body?: string };

const CSS = `
.cw{position:fixed;inset:0;z-index:200;display:grid;place-items:center;overflow:hidden;background:#061428;color:#fff;perspective:93.75rem}
.cw-bg{position:absolute;inset:0;overflow:hidden}.cw-bg>*{position:absolute!important;inset:0!important;width:100%!important;height:100%!important}
.cw-grain{position:absolute;inset:0;pointer-events:none;opacity:.07;mix-blend-mode:overlay;
  background:url('data:image/svg+xml;utf8,<svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="3" stitchTiles="stitch"/></filter><rect width="100%" height="100%" filter="url(%23n)"/></svg>')}
.cw-grid{position:absolute;inset:0;pointer-events:none;opacity:.5;background-size:3.75rem 3.75rem;
  background-image:linear-gradient(to right,rgba(255,255,255,.06) 1px,transparent 1px),linear-gradient(to bottom,rgba(255,255,255,.06) 1px,transparent 1px);
  -webkit-mask-image:radial-gradient(ellipse at center,#000 0%,transparent 70%);mask-image:radial-gradient(ellipse at center,#000 0%,transparent 70%)}
.cw-in{position:relative;z-index:2;display:flex;flex-direction:column;align-items:center;text-align:center;padding:1.5rem;max-width:68.75rem}
.cw-eyebrow{font:700 0.75rem/1 Inter,system-ui,sans-serif;letter-spacing:.34em;text-transform:uppercase;color:#BFD8F5;margin-bottom:1.375rem}
.cw-1{font-weight:700;letter-spacing:-.02em;font-size:clamp(2.2rem,7vw,5.6rem);line-height:1.02;text-shadow:0 0.625rem 1.875rem rgba(0,0,0,.35),0 2px 4px rgba(0,0,0,.25);padding:.1em .2em}
.cw-2{font-weight:800;letter-spacing:-.03em;font-size:clamp(1.7rem,5.2vw,4.2rem);line-height:1.05;padding:.15em .25em;
  background:linear-gradient(180deg,#fff 0%,#9FC3EA 100%);-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;
  filter:drop-shadow(0 0.625rem 1.25rem rgba(0,0,0,.3))}
.cw-body{margin-top:1.125rem;max-width:34rem;font-size:clamp(.95rem,1.4vw,1.15rem);line-height:1.6;color:rgba(234,244,255,.82)}
.cw-go{margin-top:1.875rem;border:0;border-radius:999px;padding:0.8125rem 1.875rem;font:700 0.9375rem/1 Inter,system-ui,sans-serif;color:#0B2A55;cursor:pointer;
  background:linear-gradient(180deg,#fff,#E6F0FB);box-shadow:0 0.75rem 1.5rem -4px rgba(0,0,0,.4),inset 0 1px 1px #fff;transition:transform .25s}
.cw-go:hover{transform:translateY(-2px)}.cw-go:focus-visible{outline:2px solid #fff;outline-offset:3px}
.cw-bar{position:absolute;left:0;bottom:0;height:3px;background:linear-gradient(90deg,#4898D8,#fff);transform-origin:left}
`;

export function CinematicWelcome({ copy, eyebrow = 'FACERINNA', enter = 'Enter', seconds = 5, onDone }: { copy: WelcomeCopy; eyebrow?: string; enter?: string; seconds?: number; onDone: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  const done = useRef(onDone); done.current = onDone;
  useEffect(() => {
    const el = root.current; if (!el) return;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let left = false;
    const leave = () => { if (left) return; left = true; gsap.to(el, { autoAlpha: 0, scale: 1.04, duration: reduce ? 0 : 0.5, ease: 'power2.in', onComplete: () => done.current() }); };
    const ctx = gsap.context(() => {
      if (reduce) { gsap.set('.cw-bar', { scaleX: 0 }); return; }
      gsap.set('.cw-1', { autoAlpha: 0, y: 60, scale: 0.85, filter: 'blur(20px)', rotationX: -20 });
      gsap.set('.cw-2', { clipPath: 'inset(-30% 100% -30% -10%)' });
      gsap.set(['.cw-eyebrow', '.cw-body', '.cw-go'], { autoAlpha: 0, y: 14 });
      gsap.timeline({ delay: 0.2 })
        .to('.cw-eyebrow', { autoAlpha: 1, y: 0, duration: 0.6, ease: 'power2.out' })
        .to('.cw-1', { autoAlpha: 1, y: 0, scale: 1, filter: 'blur(0px)', rotationX: 0, duration: 1.5, ease: 'expo.out' }, '-=0.2')
        .to('.cw-2', { clipPath: 'inset(-30% -10% -30% -10%)', duration: 1.2, ease: 'power4.inOut' }, '-=0.9')
        .to(['.cw-body', '.cw-go'], { autoAlpha: 1, y: 0, duration: 0.7, stagger: 0.12, ease: 'power2.out' }, '-=0.4');
      gsap.fromTo('.cw-bar', { scaleX: 0 }, { scaleX: 1, duration: seconds, ease: 'none' });
    }, el);
    const timer = setTimeout(leave, seconds * 1000);
    const key = (e: KeyboardEvent) => { if (e.key !== 'Tab' && e.key !== 'Shift') leave(); };
    addEventListener('keydown', key);
    const btn = el.querySelector<HTMLButtonElement>('.cw-go'); btn?.addEventListener('click', leave); btn?.focus();
    return () => { clearTimeout(timer); removeEventListener('keydown', key); ctx.revert(); };
  }, [seconds]);
  return (
    <div ref={root} className="cw" role="dialog" aria-modal="true" aria-label={copy.line1} data-testid="welcome">
      <style>{CSS}</style>
      <div className="cw-bg" aria-hidden><ShaderBackground /></div>
      <div className="cw-grid" aria-hidden /><div className="cw-grain" aria-hidden />
      <div className="cw-in">
        <div className="cw-eyebrow">{eyebrow}</div>
        <h1 className="cw-1">{copy.line1}</h1>
        <p className="cw-2">{copy.line2}</p>
        {copy.body && <p className="cw-body">{copy.body}</p>}
        <button type="button" className="cw-go">{enter}</button>
      </div>
      <div className="cw-bar" style={{ width: '100%' }} aria-hidden />
    </div>
  );
}
