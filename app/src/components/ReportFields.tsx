import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Check, ChevronDown, Eraser, Minus, PenLine, Plus, X } from 'lucide-react';
import { drawReport, fitReport, TEMPLATES, type ReportOf, type Template } from '../lib/studyReport';
import { two } from '../lib/i18n';
import { useTt } from '../admin/words';
import Window from './ui/window';

/* The parts of the report page (pages/StudyReport.tsx): a field with answers to choose from, the signature, the large view. */
const linesOf = (v: string) => v.split('\n').map(x => x.trim()).filter(Boolean);

/** One line or a few lines of the report. `offers`: answers to choose from, under the field. An empty field shows the first one, and
    the Tab key takes it (`tab={false}` where an answer is a statement of fact that has to be chosen on purpose); Escape leaves it,
    and Tab then goes on as usual. `each`: a list, one answer on a line, where the answers are ticked on and off. */
export function Line({ id, label, hint, value, onChange, rows, max = 300, eg, offers, each, tab = true }: { id: string; label: string; hint?: string; value: string; onChange: (v: string) => void; rows?: number; max?: number; eg?: string; offers?: readonly string[]; each?: boolean; tab?: boolean }) {
  const { tt } = useTt(); const [open, setOpen] = useState(false); const [skip, setSkip] = useState(false); const [on, setOn] = useState(false); const list = [...new Set((offers ?? []).filter(Boolean))], first = list[0]; const ready = Boolean(first) && tab && !value.trim() && !skip; const box = useRef<HTMLDivElement>(null); const has = each ? new Set(linesOf(value)) : null;
  const take = (x: string) => { if (has) { onChange((has.has(x) ? linesOf(value).filter(y => y !== x) : [...linesOf(value), x]).join('\n').slice(0, max)); return; } onChange(rows && value.trim() && !value.includes(x) ? `${value.trim()} ${x}`.slice(0, max) : x.slice(0, max)); setOpen(false); document.getElementById(`rp-${id}`)?.focus(); };
  const key = (e: KeyboardEvent) => { if (e.key === 'Tab' && !e.shiftKey && !e.ctrlKey && !e.altKey && ready) { e.preventDefault(); onChange(first.slice(0, max)); setSkip(true); } else if (e.key === 'Escape' && (open || ready)) { e.preventDefault(); e.stopPropagation(); setOpen(false); setSkip(true); } else if (e.key === 'ArrowDown' && e.altKey && list.length) { e.preventDefault(); setOpen(true); } };
  const p = { id: `rp-${id}`, className: `field ${list.length ? '!pr-12' : ''}`, maxLength: max, value, placeholder: first && tab ? `${tt('e.g.', 'cth.')} ${first}` : eg, onKeyDown: key, onFocus: () => { setOn(true); }, onBlur: () => { setOn(false); setSkip(false); }, onChange: (e: { target: { value: string } }) => onChange(e.target.value), 'aria-describedby': `${hint ? `rp-${id}-h ` : ''}${list.length ? `rp-${id}-t` : ''}`.trim() || undefined };
  return (
    <div className="min-w-0" ref={box}><label className="label" htmlFor={`rp-${id}`}>{label}</label>
      <div className="relative">{rows ? <textarea rows={rows} {...p} /> : <input {...p} />}
        {list.length > 0 && <button type="button" className="absolute right-1 top-1 grid h-10 w-10 place-items-center rounded-lg text-brand-deep hover:bg-brand-soft" aria-expanded={open} aria-controls={`rp-${id}-l`} aria-label={`${tt('Suggested answers', 'Cadangan jawapan')}: ${label}`} onClick={() => setOpen(o => !o)} data-offers={id}><ChevronDown className={`h-5 w-5 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden /></button>}</div>
      {list.length > 0 && <span id={`rp-${id}-t`} className={ready && on ? 'mt-1 flex flex-wrap items-center gap-1.5 text-xs text-ink-soft' : 'sr-only'}><kbd className="rounded border border-line bg-page px-1.5 py-0.5 font-semibold">Tab</kbd>{ready ? tt('takes the suggested answer, Esc leaves it.', 'mengambil cadangan jawapan, Esc membiarkannya.') : tt('Suggested answers are under the arrow.', 'Cadangan jawapan ada di bawah anak panah.')}</span>}
      {open && <ul id={`rp-${id}-l`} className="mt-1 max-h-64 overflow-y-auto overscroll-contain rounded-xl border border-line bg-white p-1 shadow-card" data-testid={`offers-${id}`}>{list.map(x => <li key={x}><button type="button" lang="en" className={`flex min-h-[2.75rem] w-full items-start gap-2 rounded-lg px-2.5 py-2 text-left text-sm hover:bg-brand-soft ${has?.has(x) ? 'font-semibold' : ''}`} aria-pressed={has ? has.has(x) : undefined} onClick={() => take(x)}>{has ? <span className={`mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded border ${has.has(x) ? 'border-brand-deep bg-brand-deep text-white' : 'border-ink-mute'}`}>{has.has(x) && <Check className="h-3 w-3" aria-hidden />}</span> : <Plus className="mt-0.5 h-4 w-4 shrink-0 text-brand-deep" aria-hidden />}<span className="min-w-0 break-words">{x}</span></button></li>)}</ul>}
      {hint && <p id={`rp-${id}-h`} className="mt-1 text-xs text-ink-mute">{hint}</p>}
    </div>);
}

/** Who prepared or checked the report: somebody else, by name, or the person who signs. */
export function Who({ id, label, value, same, signer, offers, onValue, onSame }: { id: string; label: string; value: string; same: boolean; signer: string; offers: string[]; onValue: (v: string) => void; onSame: (v: boolean) => void }) {
  const { tt } = useTt();
  return <div className="grid min-w-0 content-start gap-2 rounded-xl border border-line p-3">{same ? <div><p className="label">{label}</p><p className="field bg-page" data-testid={`${id}-same`}>{signer || tt('The person who signs', 'Orang yang menandatangani')}</p></div> : <Line id={id} label={label} value={value} onChange={onValue} max={160} offers={offers} tab={false} eg={tt('Name, role', 'Nama, peranan')} />}
    <label className="flex min-h-[2.75rem] items-center gap-2 text-sm"><input type="checkbox" className="h-5 w-5 accent-[#276AA5]" checked={same} onChange={e => onSame(e.target.checked)} data-same={id} />{tt('Same person who signs', 'Orang yang sama yang menandatangani')}</label></div>;
}

/** A place to sign with a finger, a pen or the mouse. The drawing lives in this tab until the report is signed. */
export function SignPad({ value, onChange }: { value: string | null; onChange: (v: string | null) => void }) {
  const { tt } = useTt(); const c = useRef<HTMLCanvasElement>(null); const last = useRef<[number, number] | null>(null); const drawn = useRef(false); const own = useRef<string | null>(null);
  const at = (e: React.PointerEvent): [number, number] => { const b = c.current!.getBoundingClientRect(); return [(e.clientX - b.left) / b.width * 900, (e.clientY - b.top) / b.height * 300]; };
  const down = (e: React.PointerEvent) => { if (e.button) return; c.current!.setPointerCapture(e.pointerId); last.current = at(e); move(e); };
  const move = (e: React.PointerEvent) => { if (!last.current) return; const g = c.current!.getContext('2d')!, p = at(e); g.strokeStyle = '#17263B'; g.lineWidth = 6; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); g.moveTo(...last.current); g.lineTo(p[0] + 0.01, p[1]); g.stroke(); last.current = p; drawn.current = true; };
  const up = () => { if (!last.current) return; last.current = null; if (drawn.current) { own.current = c.current!.toDataURL('image/png'); onChange(own.current); } };
  const clear = () => { c.current!.getContext('2d')!.clearRect(0, 0, 900, 300); drawn.current = false; onChange(null); };
  useEffect(() => { if (value === null && drawn.current) { c.current?.getContext('2d')?.clearRect(0, 0, 900, 300); drawn.current = false; } }, [value]);
  /* the same signature is on the page and in the window it is signed in: each shows what was drawn in the other */
  useEffect(() => { if (!value || value === own.current) return; own.current = value; const i = new Image(); i.onload = () => { const g = c.current?.getContext('2d'); if (g) { g.clearRect(0, 0, 900, 300); g.drawImage(i, 0, 0, 900, 300); drawn.current = true; } }; i.src = value; }, [value]);
  return (
    <div className="grid gap-2" data-testid="sign-pad"><div className="flex items-center justify-between gap-2"><p className="label !mb-0">{tt('Your signature', 'Tandatangan anda')}</p><button type="button" className="btn-ghost !py-1.5 text-sm" disabled={!value} onClick={clear}><Eraser className="h-4 w-4" aria-hidden />{tt('Clear', 'Padam')}</button></div>
      <div className="relative rounded-xl border-2 border-dashed border-line bg-white"><canvas ref={c} width={900} height={300} className="block aspect-[3/1] w-full touch-none cursor-crosshair" role="img" aria-label={value ? tt('Your signature', 'Tandatangan anda') : tt('An empty place to sign', 'Ruang tandatangan yang kosong')} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />{!value && <span className="pointer-events-none absolute inset-x-0 bottom-[22%] mx-[8%] border-b border-ink-mute pb-1 text-center text-sm text-ink-mute">{tt('Sign here', 'Tandatangan di sini')}</span>}</div>
      <p className="text-xs text-ink-mute">{tt('It shows on the report at once, and is kept when you sign as final.', 'Ia dipaparkan pada laporan serta-merta, dan disimpan apabila anda menandatangani sebagai muktamad.')}</p></div>);
}

/** The last step: the signature, and what it means. The report cannot be signed here without one or the other choice. */
export function SignNow({ name, value, busy, onChange, onSign, onClose }: { name: string; value: string | null; busy: boolean; onChange: (v: string | null) => void; onSign: () => void; onClose: () => void }) {
  const { tt } = useTt(); const [none, setNone] = useState(false);
  return <Window label={tt('Sign as final', 'Tandatangan sebagai muktamad')} onClose={onClose} testid="sign-now">{close => <div className="mx-auto grid w-full max-w-xl gap-3" data-nosave>
    <h2 className="text-lg font-semibold">{tt('Sign as final', 'Tandatangan sebagai muktamad')}</h2><p className="text-sm text-ink-soft">{tt('The words and figures can no longer be changed after this. A correction is a new version.', 'Perkataan dan angka tidak lagi boleh diubah selepas ini. Pembetulan dibuat sebagai versi baharu.')}</p>
    <SignPad value={value} onChange={onChange} /><p className="text-sm"><b>{name}</b></p>
    {!value && <label className="flex min-h-[2.75rem] items-center gap-2 text-sm"><input type="checkbox" className="h-5 w-5 accent-[#276AA5]" checked={none} onChange={e => setNone(e.target.checked)} data-testid="sign-without" />{tt('Sign without a drawing: the report says "Electronically signed"', 'Tandatangan tanpa lukisan: laporan menyatakan "Electronically signed"')}</label>}
    <div className="flex flex-wrap justify-end gap-2"><button type="button" className="btn-ghost" onClick={close}>{tt('Cancel', 'Batal')}</button><button type="button" className="btn" disabled={busy || (!value && !none)} onClick={onSign} data-testid="sign-confirm"><PenLine className="h-4 w-4" aria-hidden />{tt('Sign as final', 'Tandatangan sebagai muktamad')}</button></div></div>}</Window>;
}

/** Which of the two templates the report is drawn in. */
export function PickTemplate({ value, onChange }: { value: Template; onChange: (v: Template) => void }) {
  const { tt } = useTt();
  return <fieldset className="ask min-w-0" data-testid="report-template"><legend className="label">{tt('Template', 'Templat')}</legend><div className="picks picks-sm">{TEMPLATES.map(([k, t, about]) => <label key={k} className="pick" title={two(about)}><input type="radio" name="rp-template" className="sr-only" checked={value === k} onChange={() => onChange(k)} data-template={k} />{two(t)}</label>)}</div><p className="mt-1 text-xs text-ink-mute">{two(TEMPLATES.find(t => t[0] === value)![2])}</p></fieldset>;
}

/** The report over the whole screen, made larger or smaller. */
const STEPS = [50, 75, 100, 125, 150, 200, 250, 300];
export function Large({ of, onClose }: { of: ReportOf; onClose: () => void }) {
  const { tt } = useTt(); const f = useRef<HTMLIFrameElement>(null); const [at, setAt] = useState(100); const go = useRef<(k: number) => void>(() => undefined); const shut = useRef<() => void>(onClose);
  go.current = k => setAt(a => (k === 0 ? 100 : STEPS[Math.min(STEPS.length - 1, Math.max(0, STEPS.indexOf(a) + k))]));
  useEffect(() => { const d = f.current?.contentDocument, w = f.current?.contentWindow; if (!d || !w) return; drawReport(d, of); const key = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape') shut.current(); else if (e.key === '+' || e.key === '=') go.current(1); else if (e.key === '-') go.current(-1); else if (e.key === '0') go.current(0); else return; e.preventDefault(); }; w.addEventListener('keydown', key); return () => w.removeEventListener('keydown', key); }, [of]);
  useEffect(() => { const d = f.current?.contentDocument, w = f.current?.contentWindow; if (!d?.body || !w) return; const s = d.scrollingElement, part = s && s.scrollHeight ? (s.scrollTop + s.clientHeight / 2) / s.scrollHeight : 0; fitReport(d, at / 100); if (s) s.scrollTop = part * s.scrollHeight - s.clientHeight / 2; }, [at, of]);
  useEffect(() => { const w = f.current?.contentWindow; if (!w) return; const g = () => { const d = f.current?.contentDocument; if (d) fitReport(d, at / 100); }; w.addEventListener('resize', g); return () => w.removeEventListener('resize', g); }, [at]);
  return <Window full label={tt('The report, large', 'Laporan, besar')} onClose={onClose} testid="report-large">{close => { shut.current = close; return <div className="flex h-full flex-col" onKeyDown={e => { if (e.key === '+' || e.key === '=') go.current(1); else if (e.key === '-') go.current(-1); }}>
    <div className="flex flex-wrap items-center gap-2 border-b border-line bg-brand-soft px-3 py-2"><b className="mr-auto min-w-0 break-words">{tt('The report', 'Laporan')}</b>
      <button type="button" className="btn-ghost !px-3" disabled={at === STEPS[0]} onClick={() => go.current(-1)} aria-label={tt('Smaller', 'Kecilkan')}><Minus className="h-4 w-4" aria-hidden /></button><button type="button" className="btn-ghost min-w-[4.5rem] !px-3 tabular-nums" onClick={() => go.current(0)} aria-label={`${at}%. ${tt('Back to normal size', 'Kembali ke saiz biasa')}`} data-testid="zoom-now">{at}%</button><button type="button" className="btn-ghost !px-3" disabled={at === STEPS[STEPS.length - 1]} onClick={() => go.current(1)} aria-label={tt('Larger', 'Besarkan')} data-testid="zoom-in"><Plus className="h-4 w-4" aria-hidden /></button>
      <button type="button" className="btn !px-3" onClick={close} data-testid="large-close"><X className="h-4 w-4" aria-hidden />{tt('Close', 'Tutup')}</button></div>
    <iframe ref={f} title={tt('The report, large', 'Laporan, besar')} className="block w-full flex-1 bg-white" data-testid="large-page" /></div>; }}</Window>;
}
