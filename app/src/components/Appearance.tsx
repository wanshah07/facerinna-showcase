import { useEffect, useRef, useState } from 'react';
import { Check, ImagePlus, Monitor, Moon, SlidersHorizontal, Sun, X } from 'lucide-react';
import { message } from '../lib/supabase';
import { two } from '../lib/i18n';
import { BACKGROUNDS, FONTS, PRESETS, fileToDataUrl, usePrefs, type Glass, type Mode } from '../lib/prefs';

const MODES: { key: Mode; icon: typeof Sun; label: readonly [string, string] }[] = [{ key: 'light', icon: Sun, label: ['Light', 'Cerah'] }, { key: 'dark', icon: Moon, label: ['Dark', 'Gelap'] }, { key: 'system', icon: Monitor, label: ['System', 'Ikut peranti'] }];
const pill = 'inline-flex h-8 items-center gap-1.5 rounded-full border border-line bg-white px-2.5 text-xs font-semibold text-ink-soft transition hover:border-brand hover:text-ink';
const opt = (on: boolean) => `rounded-lg border px-2 py-1.5 text-xs font-semibold ${on ? 'border-brand bg-brand-soft text-ink' : 'border-line text-ink-soft hover:border-brand'}`;

/** Light, dark, or follow the device: one press moves to the next. */
export function ModeSwitch() {
  const { prefs, set } = usePrefs(); const M = MODES.find(m => m.key === prefs.mode)!;
  const next = prefs.mode === 'light' ? 'dark' : prefs.mode === 'dark' ? 'system' : 'light';
  return <button type="button" className={`${pill} w-8 justify-center !px-0`} onClick={() => set({ mode: next })} title={`${two(['Theme', 'Tema'])}: ${two(M.label)}`} aria-label={`${two(['Theme', 'Tema'])}: ${two(M.label)}. ${two(['Press to change.', 'Tekan untuk menukar.'])}`}><M.icon className="h-4 w-4" /></button>;
}
function Range({ label, value, min, max, unit, onChange }: { label: string; value: number; min: number; max: number; unit: string; onChange: (v: number) => void }) {
  return <label className="block"><span className="mb-1 flex justify-between text-xs"><span className="font-semibold">{label}</span><span className="tabular-nums text-ink-mute">{value} {unit}</span></span>
    <input type="range" min={min} max={max} value={value} onChange={e => onChange(Number(e.target.value))} className="h-1.5 w-full cursor-pointer" style={{ accentColor: 'rgb(var(--brand))' }} /></label>;
}

/** Colour theme, glass and background picture: the same controls as the MYRA dashboard. */
export function AppearancePanel() {
  const { prefs, set, reset, customBg, setCustomBg } = usePrefs();
  const [open, setOpen] = useState(false); const [err, setErr] = useState(''); const ref = useRef<HTMLDivElement>(null); const fileRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', down); addEventListener('keydown', key);
    return () => { document.removeEventListener('mousedown', down); removeEventListener('keydown', key); };
  }, [open]);
  const glass = (g: Glass) => set({ glass: g, glassOn: true, ...(g === 'clear' ? { opacity: 55, blur: 10 } : g === 'frosted' ? { opacity: 80, blur: 18 } : { opacity: 100, blur: 0 }) });
  const soften = { glassOn: true, glass: prefs.glass === 'solid' ? 'frosted' as Glass : prefs.glass };
  async function pick(f?: File) { if (!f) return; setErr(''); try { setCustomBg(await fileToDataUrl(f, 1600)); set({ bg: 'custom' }); } catch (e) { setErr(message(e)); } }
  return (
    <div className="relative" ref={ref}>
      <button type="button" className={pill} onClick={() => setOpen(v => !v)} aria-expanded={open} aria-haspopup="dialog"><SlidersHorizontal className="h-3.5 w-3.5" aria-hidden /><span className="hidden md:inline">{two(['Appearance', 'Penampilan'])}</span><span className="sr-only md:hidden">{two(['Appearance', 'Penampilan'])}</span></button>
      {open && (
        <div role="dialog" aria-label={two(['Appearance', 'Penampilan'])} className="scroll-thin fixed inset-x-2 top-14 z-50 max-h-[calc(100vh-4.5rem)] overflow-y-auto rounded-2xl border border-line bg-white p-4 shadow-2xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-10 sm:w-[19.375rem]">
          <div className="mb-1 flex items-center justify-between"><h3 className="text-sm font-bold">{two(['Appearance', 'Penampilan'])}</h3><button type="button" onClick={() => setOpen(false)} aria-label={two(['Close', 'Tutup'])} className="rounded p-1 text-ink-mute hover:text-ink"><X className="h-4 w-4" /></button></div>
          <p className="mb-3 text-xs text-ink-mute">{two(['Only you see this. Kept in this browser and on your account.', 'Hanya anda yang melihatnya. Disimpan dalam pelayar ini dan pada akaun anda.'])}</p>
          <p className="mb-1.5 text-xs font-semibold">{two(['Colour theme', 'Tema warna'])}</p>
          <div className="mb-3 grid grid-cols-2 gap-1.5" role="group" aria-label={two(['Colour theme', 'Tema warna'])}>
            {PRESETS.map(p => <button type="button" key={p.key} onClick={() => set({ preset: p.key })} aria-pressed={prefs.preset === p.key} data-preset={p.key} className={`flex items-center gap-1.5 ${opt(prefs.preset === p.key)}`}><span className="h-3 w-3 shrink-0 rounded-full" style={{ background: p.swatch }} />{two(p.label)}</button>)}
          </div>
          <div className="mb-4 grid grid-cols-3 gap-1.5" role="group" aria-label={two(['Light or dark', 'Cerah atau gelap'])}>
            {MODES.map(m => <button type="button" key={m.key} onClick={() => set({ mode: m.key })} aria-pressed={prefs.mode === m.key} data-mode={m.key} className={`flex items-center justify-center gap-1.5 ${opt(prefs.mode === m.key)}`}><m.icon className="h-3.5 w-3.5" aria-hidden />{two(m.label)}</button>)}
          </div>
          <p className="mb-1.5 text-xs font-semibold">{two(['Font', 'Fon'])}</p>
          <div className="mb-4 grid grid-cols-3 gap-1.5" role="group" aria-label={two(['Font', 'Fon'])}>{FONTS.map(f => <button type="button" key={f.key} onClick={() => set({ font: f.key })} aria-pressed={prefs.font === f.key} className={opt(prefs.font === f.key)}>{two(f.label)}</button>)}</div>
          <label className="mb-2 flex cursor-pointer items-center justify-between text-xs font-semibold">{two(['Glass effect on cards', 'Kesan kaca pada kad'])}<input type="checkbox" checked={prefs.glassOn} onChange={e => e.target.checked ? glass(prefs.glass === 'solid' ? 'frosted' : prefs.glass) : set({ glassOn: false })} className="h-4 w-4" style={{ accentColor: 'rgb(var(--brand))' }} /></label>
          <div className="mb-3 grid grid-cols-3 gap-1.5" role="group" aria-label={two(['Glass', 'Kaca'])}>{([['clear', ['Clear', 'Jernih']], ['frosted', ['Frosted', 'Kabur']], ['solid', ['Solid', 'Pejal']]] as const).map(([g, name]) => <button type="button" key={g} onClick={() => glass(g)} aria-pressed={prefs.glassOn && prefs.glass === g} data-glass={g} className={`capitalize ${opt(prefs.glassOn && prefs.glass === g)}`}>{two(name)}</button>)}</div>
          <div className="mb-4 space-y-3">
            <Range label={two(['Blur', 'Kekaburan'])} value={prefs.blur} min={0} max={40} unit="px" onChange={v => set({ blur: v, ...soften })} />
            <Range label={two(['Opacity', 'Kelegapan'])} value={prefs.opacity} min={30} max={100} unit="%" onChange={v => set({ opacity: v, ...soften })} />
          </div>
          <p className="mb-1.5 text-xs font-semibold">{two(['Background picture', 'Gambar latar belakang'])}</p>
          <div className="mb-2 grid grid-cols-4 gap-1.5">
            <button type="button" onClick={() => set({ bg: '' })} aria-pressed={prefs.bg === ''} className={`flex aspect-square items-center justify-center rounded-lg border text-[0.6875rem] font-semibold ${prefs.bg === '' ? 'border-brand ring-2 ring-brand/30' : 'border-line text-ink-soft'}`}>{two(['None', 'Tiada'])}</button>
            <button type="button" onClick={() => set({ bg: 'deep' })} title={two(['Deep blue, moving', 'Biru tua, bergerak'])} aria-label={two(['Deep blue, moving', 'Biru tua, bergerak'])} aria-pressed={prefs.bg === 'deep'} data-bg="deep" className={`relative aspect-square overflow-hidden rounded-lg border bg-[radial-gradient(circle_at_30%_30%,#4898D8,#0E3466_55%,#030B18)] ${prefs.bg === 'deep' ? 'border-brand ring-2 ring-brand/30' : 'border-line'}`}><span className="absolute inset-x-0 bottom-0 bg-black/30 py-0.5 text-[0.5625rem] font-semibold text-white">{two(['Deep blue', 'Biru tua'])}</span></button>
            {BACKGROUNDS.map(b => <button type="button" key={b.key} onClick={() => set({ bg: b.key })} title={two(b.label)} aria-label={two(b.label)} aria-pressed={prefs.bg === b.key} data-bg={b.key} className={`relative aspect-square overflow-hidden rounded-lg border ${prefs.bg === b.key ? 'border-brand ring-2 ring-brand/30' : 'border-line'}`}>
              <img src={b.url.replace('w=1600', 'w=160')} alt="" className="h-full w-full object-cover" loading="lazy" referrerPolicy="no-referrer" />{prefs.bg === b.key && <Check className="absolute right-0.5 top-0.5 h-3.5 w-3.5 rounded-full bg-brand p-0.5 text-white" aria-hidden />}</button>)}
            {customBg && <button type="button" onClick={() => set({ bg: 'custom' })} aria-label={two(['My picture', 'Gambar saya'])} aria-pressed={prefs.bg === 'custom'} className={`relative aspect-square overflow-hidden rounded-lg border ${prefs.bg === 'custom' ? 'border-brand ring-2 ring-brand/30' : 'border-line'}`}><img src={customBg} alt="" className="h-full w-full object-cover" /></button>}
          </div>
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={e => pick(e.target.files?.[0])} />
          <button type="button" className="btn-ghost mb-1 w-full !py-2 text-sm" onClick={() => fileRef.current?.click()}><ImagePlus className="h-4 w-4" aria-hidden />{two(['Use my picture', 'Guna gambar saya'])}</button>
          <p className="mb-3 text-[0.6875rem] text-ink-mute">{two(['Your picture stays in this browser; it is not uploaded.', 'Gambar anda kekal dalam pelayar ini; ia tidak dimuat naik.'])}</p>
          {err && <p className="mb-2 text-xs text-rose-700" role="alert">{err}</p>}
          <Range label={two(['Picture blur', 'Kekaburan gambar'])} value={prefs.bgBlur} min={0} max={30} unit="px" onChange={v => set({ bgBlur: v })} />
          <button type="button" className="mt-4 text-xs font-semibold text-brand-deep hover:underline" onClick={reset}>{two(['Back to the FACERINNA look', 'Kembali kepada rupa FACERINNA'])}</button>
        </div>
      )}
    </div>
  );
}
