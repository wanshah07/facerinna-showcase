"use client";

import type { ReactNode } from "react";

/* The sliding sign in / sign up frame. The forms themselves are passed in (signIn, signUp), so the frame owns
   only the motion: a deep-blue disc sweeps across and the two panels trade places. On a narrow screen the
   motion is dropped and the forms simply swap under a banner, so nothing is ever cut off.
   Class names carry an "asw-" prefix so they cannot collide with the portal's own .btn, .card or .title. */
export type AuthSwitchProps = {
  mode: "in" | "up";
  onModeChange: (mode: "in" | "up") => void;
  signIn: ReactNode;
  signUp: ReactNode;
  copy: { newHere: string; newHereBody: string; signUp: string; oneOfUs: string; oneOfUsBody: string; signIn: string };
};

/* measured in rem, like the rest of the portal: on a TV, or with the browser zoomed out, the letters grow and the frame must
   grow with them. Only the width at which it folds is in px. */
const CSS = `
.asw, .asw * { box-sizing: border-box; }
/* the frame's insides are all positioned, so it takes its width from here, not from its contents */
.asw { width: 100%; max-width: 60rem; }
.asw-box { position: relative; width: 100%; max-width: 60rem; min-height: 41.25rem; margin: 0 auto; background: rgb(var(--surface)); color: rgb(var(--ink));
  border-radius: 1.375rem; box-shadow: 0 1.875rem 5rem rgba(3, 11, 24, .45); overflow: hidden; }
/* the forms are in the flow, so the frame grows with the longer form: nothing is ever cut off at the bottom */
.asw-forms { position: relative; min-height: 41.25rem; display: flex; align-items: center; }
.asw-pair { position: relative; width: 50%; margin-left: 50%; padding: 1.75rem 0; transition: margin-left 1s .7s ease-in-out;
  display: grid; grid-template-columns: 1fr; align-items: center; z-index: 5; }
.asw-form { grid-column: 1 / 2; grid-row: 1 / 2; display: flex; flex-direction: column; justify-content: center; padding: 0 3.25rem;
  transition: all .2s .7s; overflow: hidden; }
.asw-form.asw-up { opacity: 0; z-index: 1; pointer-events: none; }
.asw-form.asw-in { z-index: 2; }
.asw-box.asw-mode-up .asw-pair { margin-left: 0; }
.asw-box.asw-mode-up .asw-form.asw-up { opacity: 1; z-index: 2; pointer-events: auto; }
.asw-box.asw-mode-up .asw-form.asw-in { opacity: 0; z-index: 1; pointer-events: none; }
.asw-panels { position: absolute; inset: 0; display: grid; grid-template-columns: repeat(2, 1fr); pointer-events: none; }
.asw-panel { display: flex; flex-direction: column; align-items: flex-end; justify-content: space-around; text-align: center; z-index: 6; }
.asw-left { pointer-events: all; padding: 3rem 17% 2rem 12%; }
.asw-right { pointer-events: none; padding: 3rem 12% 2rem 17%; }
.asw-content { color: #fff; transition: transform .9s ease-in-out .6s; }
.asw-content h3 { font-weight: 600; line-height: 1.1; font-size: 1.6rem; margin: 0 0 .6rem; }
.asw-content p { font-size: .95rem; padding: .4rem 0 1rem; margin: 0; color: rgba(255,255,255,.85); }
.asw-ghost { background: none; border: 2px solid #fff; color: #fff; border-radius: 999px; height: 2.625rem; min-width: 8.25rem; padding: 0 1.2rem;
  font-weight: 600; font-size: .85rem; letter-spacing: .04em; text-transform: uppercase; cursor: pointer; transition: .3s; }
.asw-ghost:hover { background: rgba(255,255,255,.12); transform: translateY(-2px); }
.asw-ghost:focus-visible { outline: 2px solid #fff; outline-offset: 3px; }
.asw-right .asw-content { transform: translateX(56.25rem); }
.asw-box::before { content: ""; position: absolute; height: 162.5rem; width: 162.5rem; top: -10%; right: 48%; transform: translateY(-50%);
  background: linear-gradient(-45deg, #4898D8 0%, #276AA5 45%, #0B2A55 100%); transition: 1.8s ease-in-out; border-radius: 50%; z-index: 6; }
.asw-box.asw-mode-up::before { transform: translate(100%, -50%); right: 52%; }
.asw-box.asw-mode-up .asw-left .asw-content { transform: translateX(-56.25rem); }
.asw-box.asw-mode-up .asw-right .asw-content { transform: translateX(0); }
.asw-box.asw-mode-up .asw-left { pointer-events: none; }
.asw-box.asw-mode-up .asw-right { pointer-events: all; }
.asw-banner { display: none; }
@keyframes asw-from-left { from { opacity: 0; transform: translateX(-2.25rem); } to { opacity: 1; transform: none; } }
@keyframes asw-from-right { from { opacity: 0; transform: translateX(2.25rem); } to { opacity: 1; transform: none; } }
@keyframes asw-roll { from { opacity: 0; transform: translateY(0.625rem); } to { opacity: 1; transform: none; } }
@media (prefers-reduced-motion: reduce) { .asw-box::before, .asw-pair, .asw-form, .asw-content, .asw-banner { transition: none !important; } .asw-form, .asw-banner > * { animation: none !important; } }
@media (max-width: 870px) {
  .asw-box { min-height: 0; }
  .asw-box::before, .asw-panels { display: none; }
  .asw-forms { position: static; display: block; min-height: 0; }
  .asw-pair { position: static; margin-left: 0 !important; padding: 0; width: 100%; display: block; transition: none; }
  .asw-form { padding: 1.5rem 1.25rem 1.75rem; transition: none; }
  .asw-form.asw-up, .asw-box.asw-mode-up .asw-form.asw-in { display: none; }
  .asw-box.asw-mode-up .asw-form.asw-up { display: flex; }
  /* on a phone the disc does not fit, so the forms themselves move: the one coming in slides across from the
     side the banner's button points to, and the banner's line rolls over */
  .asw-form.asw-in { animation: asw-from-left .55s cubic-bezier(.22,1,.36,1) both; }
  .asw-box.asw-mode-up .asw-form.asw-up { animation: asw-from-right .55s cubic-bezier(.22,1,.36,1) both; }
  .asw-banner { background-size: 220% 100%; background-position: 0% 0; transition: background-position .8s ease-in-out; }
  .asw-box.asw-mode-up .asw-banner { background-position: 100% 0; }
  .asw-banner > * { animation: asw-roll .5s cubic-bezier(.22,1,.36,1) both; }
  .asw-banner { display: flex; align-items: center; justify-content: space-between; gap: 1rem; padding: 1.1rem 1.25rem; color: #fff;
    background: linear-gradient(120deg, #0B2A55, #276AA5 70%, #4898D8); }
  .asw-banner p { margin: 0; font-size: .9rem; font-weight: 600; }
}
`;

/* React 18 does not know the inert attribute yet; set as a plain attribute it still works. */
const inert = (on: boolean) => (on ? ({ inert: "" } as Record<string, string>) : {});

export default function AuthSwitch({ mode, onModeChange, signIn, signUp, copy }: AuthSwitchProps) {
  const up = mode === "up";
  return (
    <div className="asw">
      <style>{CSS}</style>
      <div className={up ? "asw-box asw-mode-up" : "asw-box"}>
        <div className="asw-banner">
          <p key={mode + "-p"}>{up ? copy.oneOfUs : copy.newHere}</p>
          <button key={mode + "-b"} type="button" className="asw-ghost" onClick={() => onModeChange(up ? "in" : "up")}>{up ? copy.signIn : copy.signUp}</button>
        </div>
        <div className="asw-forms">
          <div className="asw-pair">
            <div className="asw-form asw-in" aria-hidden={up} {...inert(up)}>{signIn}</div>
            <div className="asw-form asw-up" aria-hidden={!up} {...inert(!up)}>{signUp}</div>
          </div>
        </div>
        <div className="asw-panels">
          <div className="asw-panel asw-left">
            <div className="asw-content">
              <h3>{copy.newHere}</h3>
              <p>{copy.newHereBody}</p>
              <button type="button" className="asw-ghost" tabIndex={up ? -1 : 0} onClick={() => onModeChange("up")}>{copy.signUp}</button>
            </div>
          </div>
          <div className="asw-panel asw-right">
            <div className="asw-content">
              <h3>{copy.oneOfUs}</h3>
              <p>{copy.oneOfUsBody}</p>
              <button type="button" className="asw-ghost" tabIndex={up ? 0 : -1} onClick={() => onModeChange("in")}>{copy.signIn}</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
