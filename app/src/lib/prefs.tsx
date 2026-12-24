import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { supabase } from './supabase';
import { useAuth } from '../auth/AuthProvider';

export type Mode = 'light' | 'dark' | 'system';
export type Glass = 'clear' | 'frosted' | 'solid';
export type Font = 'inter' | 'aptos' | 'calibri';
export const FONTS: { key: Font; label: readonly [string, string] }[] = [{ key: 'inter', label: ['Current', 'Semasa'] }, { key: 'aptos', label: ['Aptos', 'Aptos'] }, { key: 'calibri', label: ['Calibri', 'Calibri'] }];
/** What is shown once and then put away: the tour, and the list of what is left to set up. */
const ONCE = ['tour', 'setup'];
export interface Prefs { mode: Mode; preset: string; glassOn: boolean; glass: Glass; blur: number; opacity: number; bg: string; bgBlur: number; font: Font; seen: string[] }

/** 'facerinna' is the brand's own blue and carries no class: it is what the stylesheet starts with. */
export const PRESETS: { key: string; label: readonly [string, string]; swatch: string }[] = [
  { key: 'facerinna', label: ['FACERINNA', 'FACERINNA'], swatch: '#4898D8' }, { key: 'hutan', label: ['Forest', 'Hutan'], swatch: '#1f7a55' }, { key: 'lautan', label: ['Ocean', 'Lautan'], swatch: '#0e7490' },
  { key: 'senja', label: ['Sunset', 'Senja'], swatch: '#c2410c' }, { key: 'lavender', label: ['Lavender', 'Lavender'], swatch: '#6d28d9' }, { key: 'mawar', label: ['Rose', 'Mawar'], swatch: '#be185d' }, { key: 'grafit', label: ['Graphite', 'Grafit'], swatch: '#334155' },
];
/* Pictures come from Unsplash, and only once the person opens the panel or picks one. */
const U = (id: string) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=1600&q=70`;
export const BACKGROUNDS: { key: string; label: readonly [string, string]; url: string }[] = [
  { key: 'serum', label: ['Serum', 'Serum'], url: U('photo-1741896136069-f3588d8993b5') }, { key: 'cosmetic', label: ['Cosmetic', 'Kosmetik'], url: U('photo-1583209814683-c023dd293cc6') },
  { key: 'oil', label: ['Facial oil', 'Minyak muka'], url: U('photo-1629732048532-d809cada61c6') }, { key: 'dropper', label: ['Dropper', 'Penitis'], url: U('photo-1579165466741-7f35e4755660') },
  { key: 'pipette', label: ['Pipette', 'Pipet'], url: U('photo-1532187863486-abf9dbad1b69') }, { key: 'microscope', label: ['Laboratory', 'Makmal'], url: U('photo-1582719471384-894fbb16e074') },
  { key: 'lab', label: ['Lab', 'Bilik makmal'], url: U('photo-1658387575528-88b316c42371') }, { key: 'coat', label: ['White coat', 'Kot putih'], url: U('photo-1576091160399-112ba8d25d1d') }, { key: 'office', label: ['Office', 'Pejabat'], url: U('photo-1606857521015-7f9fcf423740') },
];
export const DEFAULTS: Prefs = { mode: 'light', preset: 'facerinna', glassOn: false, glass: 'solid', blur: 0, opacity: 100, bg: '', bgBlur: 0, font: 'inter', seen: [] };
const KEY = 'fx.portal.prefs', BG_KEY = 'fx.portal.bg';
const num = (v: unknown, lo: number, hi: number, d: number) => typeof v === 'number' && isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d;
/** Whatever was stored (here or on the account) is read as data, never trusted: unknown values fall back. */
export function clean(x: unknown): Prefs {
  const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
  return {
    mode: (['light', 'dark', 'system'] as const).find(m => m === o.mode) ?? DEFAULTS.mode,
    preset: PRESETS.some(p => p.key === o.preset) ? String(o.preset) : DEFAULTS.preset,
    glassOn: o.glassOn === true, glass: (['clear', 'frosted', 'solid'] as const).find(g => g === o.glass) ?? DEFAULTS.glass,
    blur: num(o.blur, 0, 40, DEFAULTS.blur), opacity: num(o.opacity, 30, 100, DEFAULTS.opacity),
    bg: o.bg === 'custom' || o.bg === 'deep' || BACKGROUNDS.some(b => b.key === o.bg) ? String(o.bg) : '', bgBlur: num(o.bgBlur, 0, 30, 0),
    font: FONTS.find(f => f.key === o.font)?.key ?? 'inter', seen: Array.isArray(o.seen) ? ONCE.filter(k => (o.seen as unknown[]).includes(k)) : [],
  };
}
function readLocal(): { prefs: Prefs; had: boolean } {
  try { const raw = localStorage.getItem(KEY); if (raw) return { prefs: clean(JSON.parse(raw)), had: true }; } catch { /* private window */ }
  return { prefs: DEFAULTS, had: false };
}
function apply(p: Prefs, customBg: string) {
  const root = document.documentElement;
  const dark = p.mode === 'dark' || (p.mode === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  root.classList.toggle('dark', dark);
  PRESETS.forEach(x => root.classList.toggle(`theme-${x.key}`, x.key === p.preset && x.key !== 'facerinna'));
  FONTS.forEach(f => root.classList.toggle(`font-${f.key}`, f.key === p.font && f.key !== 'inter'));
  const solid = !p.glassOn || p.glass === 'solid';
  root.style.setProperty('--glass-alpha', String(solid ? 1 : p.opacity / 100));
  root.style.setProperty('--glass-blur', solid ? '0px' : `${p.blur}px`);
  /* a custom picture is only ever a data: URL made on this device; anything else is ignored */
  const url = p.bg === 'custom' ? (customBg.startsWith('data:image/') ? customBg : '') : BACKGROUNDS.find(b => b.key === p.bg)?.url ?? '';
  root.style.setProperty('--bg-photo', url ? `url("${url}")` : 'none');
  root.style.setProperty('--bg-photo-blur', `${p.bgBlur}px`);
  root.classList.toggle('has-photo', Boolean(url));
}

interface Ctx { prefs: Prefs; set: (patch: Partial<Prefs>) => void; reset: () => void; customBg: string; setCustomBg: (dataUrl: string) => void }
const PrefsContext = createContext<Ctx | null>(null);
/* applied before the first paint, so the page does not flash in the default look */
const boot = readLocal(); let bootBg = '';
try { bootBg = localStorage.getItem(BG_KEY) ?? ''; } catch { /* ignore */ }
apply(boot.prefs, bootBg);

export function PrefsProvider({ children }: { children: ReactNode }) {
  const { profile } = useAuth();
  const [prefs, setPrefs] = useState<Prefs>(boot.prefs); const [customBg, setCustomBgState] = useState(bootBg);
  const adopted = useRef(boot.had); const timer = useRef<number>();
  useEffect(() => { apply(prefs, customBg); }, [prefs, customBg]);
  useEffect(() => { const mq = matchMedia('(prefers-color-scheme: dark)'); const fn = () => apply(prefs, customBg); mq.addEventListener('change', fn); return () => mq.removeEventListener('change', fn); }, [prefs, customBg]);
  /* first time in this browser: take what is saved on the account (a custom picture lives only where it was chosen) */
  useEffect(() => {
    const saved = (profile as { prefs?: unknown } | null)?.prefs;
    /* what was put away on another device is put away here too */
    const away = clean(saved).seen; if (away.length) setPrefs(p => (away.every(k => p.seen.includes(k)) ? p : { ...p, seen: [...new Set([...p.seen, ...away])] }));
    if (!adopted.current && saved && typeof saved === 'object' && Object.keys(saved).length) { adopted.current = true; const c = clean(saved); setPrefs({ ...c, bg: c.bg === 'custom' ? '' : c.bg }); }
  }, [profile]);
  const store = useCallback((next: Prefs) => {
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* ignore */ }
    adopted.current = true; clearTimeout(timer.current);
    timer.current = window.setTimeout(async () => { const { data } = await supabase.auth.getUser(); if (data.user) await supabase.from('fx_profiles').update({ prefs: next }).eq('id', data.user.id); }, 900);
  }, []);
  const set = useCallback((patch: Partial<Prefs>) => setPrefs(prev => { const next = clean({ ...prev, ...patch }); store(next); return next; }), [store]);
  const reset = useCallback(() => setPrefs(p => { const next = { ...DEFAULTS, seen: p.seen }; store(next); return next; }), [store]);
  const setCustomBg = useCallback((dataUrl: string) => { try { localStorage.setItem(BG_KEY, dataUrl); } catch { /* too large: this visit only */ } setCustomBgState(dataUrl); }, []);
  const value = useMemo<Ctx>(() => ({ prefs, set, reset, customBg, setCustomBg }), [prefs, set, reset, customBg, setCustomBg]);
  return <PrefsContext.Provider value={value}>{children}</PrefsContext.Provider>;
}
export function usePrefs() { const c = useContext(PrefsContext); if (!c) throw new Error('usePrefs must be used inside PrefsProvider'); return c; }

/** A picture drawn down to a JPEG data URL on this device. It is never uploaded. */
export function fileToDataUrl(file: File, max: number, quality = 0.72): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image(); const url = URL.createObjectURL(file);
    img.onload = () => { const k = Math.min(1, max / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); resolve(c.toDataURL('image/jpeg', quality)); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('That picture could not be read.')); };
    img.src = url;
  });
}
