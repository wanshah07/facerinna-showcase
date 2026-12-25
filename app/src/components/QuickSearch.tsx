import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { BadgeCheck, Building2, CalendarPlus, ClipboardPlus, CornerDownRight, FolderKanban, FolderPlus, GraduationCap, Languages, LogOut, Moon, Search, Sun, Ticket, UserPlus, UserRound } from 'lucide-react';
import { useAuth } from '../auth/AuthProvider';
import { LANGS, useLang, z } from '../lib/i18n';
import { Wait, later } from '../lib/later';
import { notThere } from '../lib/every';
import { useDoctor } from '../lib/doctor';
import { usePrefs } from '../lib/prefs';
import { SEGMENTS, catName } from '../lib/segments';
import { store, stored } from '../lib/addressTab';
import { supabase } from '../lib/supabase';
import type { Command } from './ui/command-palette';
import { CATEGORY_WORDS, type Category } from '../lib/doctor';
import { useItems } from './menu';

/* Quick search (Ctrl+K): every page of the menu and the parts of the long ones, what this person can start from here, and for the team
   every piece of work by its title. For an admin it also finds a member or a participant by name, which is asked of the database as it is typed
   and never kept on this device. It is made of what the menu already allows, so it offers nothing the person may not open; the
   database refuses it anyway. Nobody but an admin finds a person here. The palette is fetched when it is first opened. */
const CommandPalette = later(() => import('./ui/command-palette').then(m => ({ default: m.CommandPalette })));
const LAST = 'fx.search.last', PAGE: Record<string, string> = { project: '/work/projects/list', event: '/work/events', training: '/work/training', product: '/products' };
interface Work { id: string; kind: string; title: string; category: string; status: string }
const mac = /Mac|iPhone|iPad/.test(navigator.platform), KEYS = mac ? '⌘K' : 'Ctrl+K';

export function SearchButton({ full, className = '', onClick }: { /** drawn as a box, with its words */ full?: boolean; className?: string; onClick: () => void }) {
  const { lang } = useLang(); const ms = lang === 'ms', label = ms ? 'Cari dalam portal' : z('Search the portal');
  return full
    ? <button type="button" onClick={onClick} aria-haspopup="dialog" aria-label={label} aria-keyshortcuts="Control+K Meta+K" className={`flex min-h-[2.5rem] items-center gap-2 rounded-full border border-line bg-white px-3 text-left text-sm text-ink-mute transition hover:border-brand hover:text-ink ${className}`} data-testid="search-open"><Search className="h-4 w-4 shrink-0" aria-hidden /><span className="min-w-0 flex-1 truncate">{ms ? 'Cari halaman atau kerja' : z('Search pages or work')}</span><kbd className="shrink-0 rounded border border-line px-1.5 font-sans text-[0.6875rem] font-semibold max-lg:hidden" aria-hidden>{KEYS}</kbd></button>
    : <button type="button" onClick={onClick} aria-haspopup="dialog" aria-label={label} title={`${label}, ${KEYS}`} aria-keyshortcuts="Control+K Meta+K" className={`grid h-9 w-9 shrink-0 place-items-center rounded-full border border-line bg-white text-ink-soft transition hover:border-brand hover:text-brand-deep ${className}`} data-testid="search-open"><Search className="h-4 w-4" aria-hidden /></button>;
}

/** What can be searched: pages, their parts, things to start. */
function useCommands(work: Work[]): Command[] {
  const items = useItems(); const { isAdmin, isStaff, can, signOut } = useAuth(); const { lang, setLang } = useLang(); const { prefs, set } = usePrefs(); const { isDoctor } = useDoctor();
  return useMemo(() => {
    const ms = lang === 'ms', tt = (en: string, my: string) => (ms ? my : z(en)); const page = tt('Pages', 'Halaman'), start = tt('Start something', 'Mulakan sesuatu'), look = tt('Settings', 'Tetapan'), c = 'h-4 w-4'; const out: Command[] = [];
    const act = (id: string, en: string, my: string, path: string, icon: ReactNode, note: [string, string], words = '') => out.push({ id: `do:${id}`, group: start, label: tt(en, my), note: tt(note[0], note[1]), icon, to: path, words: `${en} ${my} ${words}` });
    if (isStaff) { act('project', 'Add a project', 'Tambah projek', '/work/projects/list?do=add', <FolderPlus className={c} />, ['Projects', 'Projek'], 'new create baharu 新建'); act('event', 'Add an event', 'Tambah acara', '/work/events?do=add', <CalendarPlus className={c} />, ['Events', 'Acara'], 'new create baharu 新建'); act('training', 'Add training or slides', 'Tambah latihan atau slaid', '/work/training?do=add', <GraduationCap className={c} />, ['Training and slides', 'Latihan dan slaid'], 'new create baharu 新建'); }
    if (can('case_studies')) act('study', 'New case study', 'Kajian kes baharu', '/admin/case-studies?tab=studies&do=new', <ClipboardPlus className={c} />, ['Case studies', 'Kajian kes'], 'add create tambah 新建');
    if (isAdmin) { act('invite', 'Invite somebody to the portal', 'Jemput seseorang ke portal', '/admin/members?tab=people&do=invite', <UserPlus className={c} />, ['Members', 'Ahli'], 'staff add tambah 邀请'); act('doctor', 'Invite a doctor or assessor', 'Jemput doktor atau penilai', '/admin/members?tab=clinics', <BadgeCheck className={c} />, ['Members', 'Ahli'], 'add tambah 邀请'); act('clinic', 'Add a clinic', 'Tambah klinik', '/admin/members?tab=clinics', <Building2 className={c} />, ['Members', 'Ahli'], 'new 新建'); }
    for (const i of items) out.push({ id: `page:${i.to}`, group: page, label: i.label, icon: <i.icon className={c} />, to: i.to, words: i.to.replace(/[/-]/g, ' ') });
    const part = (id: string, en: string, my: string, path: string, under: [string, string], words = '') => out.push({ id: `part:${id}`, group: page, label: tt(en, my), note: tt(under[0], under[1]), icon: <CornerDownRight className={c} />, to: path, words: `${en} ${my} ${words}`, typed: true });
    if (can('case_studies')) { const u: [string, string] = ['Case studies', 'Kajian kes'], t = '/admin/case-studies?tab='; part('dashboard', 'Dashboard', 'Papan pemuka', t + 'dashboard', u); part('reactions', 'Reactions', 'Tindak balas', t + 'reactions', u, 'side effect safety'); part('studies', 'Studies', 'Kajian', t + 'studies', u); part('patients', 'Patients', 'Pesakit', t + 'patients', u, 'participants tickets peserta tiket'); part('gifts', 'Gifts', 'Hadiah', t + 'gifts', u); part('results', 'Results', 'Keputusan', t + 'results', u); part('reports', 'Reports', 'Laporan', t + 'reports', u); part('grades', 'My grades', 'Gred saya', t + 'grades', u); }
    if (isAdmin) { const u: [string, string] = ['Members', 'Ahli'], t = '/admin/members?tab='; part('clinics', 'Doctors and clinics', 'Doktor dan klinik', t + 'clinics', u); part('access', 'Access and login', 'Akses dan log masuk', t + 'access', u, 'pdpa data two-step idle'); }
    if (isStaff) part('projects', 'Project list', 'Senarai projek', '/work/projects/list', ['Projects', 'Projek']);
    if (isDoctor) { const u: [string, string] = ['My patients', 'Pesakit saya'], t = '/doctor/patients?'; part('d-today', 'Who comes today', 'Siapa datang hari ini', t + 'show=today', u); part('d-forms', 'Forms to fill in', 'Borang untuk diisi', t + 'show=forms', u); part('d-study', 'Case study', 'Kajian kes', t + 'part=study', u); part('d-reports', 'Study reports', 'Laporan kajian', t + 'part=reports', u); }
    const dark = document.documentElement.classList.contains('dark');
    out.push({ id: 'set:mode', group: look, label: dark ? tt('Light screen', 'Skrin cerah') : tt('Dark screen', 'Skrin gelap'), icon: dark ? <Sun className={c} /> : <Moon className={c} />, words: 'dark light theme mode gelap cerah tema 深色 浅色', run: () => set({ mode: dark ? 'light' : 'dark' }) });
    for (const l of LANGS) if (l.key !== lang) out.push({ id: `set:${l.key}`, group: look, label: l.name, icon: <Languages className={c} />, words: 'language bahasa 语言', run: () => setLang(l.key) });
    out.push({ id: 'set:out', group: look, label: tt('Log out', 'Log keluar'), icon: <LogOut className={c} />, words: 'sign out exit keluar 退出', run: () => void signOut() });
    const name = (w: Work) => (w.kind === 'activation' ? `/work/seg/${SEGMENTS.find(g => g.cats.includes(w.category))?.key ?? ''}` : PAGE[w.kind] ?? '/work/projects/list');
    for (const w of work) { const at = name(w).endsWith('/seg/') ? '/work/activation' : name(w); out.push({ id: `item:${w.id}`, group: w.kind === 'product' ? tt('Products', 'Produk') : tt('Work', 'Kerja'), label: w.title, note: [w.category && catName(w.category), ms ? w.status : z(w.status)].filter(Boolean).join(' · '), icon: <FolderKanban className={c} />, to: w.kind === 'product' ? at : `${at}?open=${w.id}`, typed: true }); }
    return out;
  }, [items, isAdmin, isStaff, can, lang, setLang, prefs.mode, set, isDoctor, work, signOut]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** Members and participants whose name (or e-mail, or ticket) has what is typed: from two letters on, a moment after the last key. */
function useFolk(q: string, on: boolean): { folk: Command[]; lost: boolean } {
  const { lang } = useLang(); const [got, setGot] = useState<{ folk: Command[]; lost: boolean }>({ folk: [], lost: false });
  /* the signs that mean something in the address of a filter are left out of it */
  const typed = on ? q.replace(/[^\p{L}\p{N}\p{M}@.'\- ]/gu, ' ').replace(/\s+/g, ' ').trim() : '';
  useEffect(() => { if (typed.length < 2) { setGot(o => (o.folk.length || o.lost ? { folk: [], lost: false } : o)); return; }
    let live = true; const ms = lang === 'ms', tt = (en: string, my: string) => (ms ? my : z(en)), like = `"%${typed}%"`;
    const t = setTimeout(() => { void Promise.all([
      supabase.from('fx_profiles').select('id,full_name,email,role').or(`full_name.ilike.${like},email.ilike.${like}`).order('full_name').limit(8),
      supabase.from('fx_enrolments').select('id,ticket,full_name').or(`full_name.ilike.${like},ticket.ilike.${like}`).order('consented_at', { ascending: false }).limit(8),
    ]).then(([m, p]) => { if (!live) return; const c = 'h-4 w-4';
      setGot({ lost: Boolean((m.error && !notThere(m.error)) || (p.error && !notThere(p.error))), folk: [
        ...((m.data ?? []) as { id: string; full_name: string | null; email: string | null; role: Category }[]).map((x): Command => ({ id: `who:${x.id}`, group: tt('Members', 'Ahli'), label: x.full_name || x.email || '', note: [x.email, CATEGORY_WORDS[x.role] && tt(...CATEGORY_WORDS[x.role])].filter(Boolean).join(' · '), icon: <UserRound className={c} />, to: `/admin/members?tab=people&who=${x.id}`, typed: true })),
        ...((p.data ?? []) as { id: string; full_name: string | null; ticket: string }[]).map((x): Command => ({ id: `who:${x.id}`, group: tt('Patients', 'Pesakit'), label: x.full_name || x.ticket, note: x.ticket, icon: <Ticket className={c} />, to: `/admin/case-studies?ticket=${encodeURIComponent(x.ticket)}`, typed: true }))].filter(x => x.label) }); }, () => { if (live) setGot({ folk: [], lost: true }); }); }, 250);
    return () => { live = false; clearTimeout(t); }; }, [typed, lang]);
  return got;
}

function Palette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { isStaff, isAdmin } = useAuth(); const { lang } = useLang(); const ms = lang === 'ms', tt = (en: string, my: string) => (ms ? my : z(en)); const [q, setQ] = useState(''); useEffect(() => { if (open) setQ(''); }, [open]); const { folk, lost: folkLost } = useFolk(q, open && isAdmin); const [work, setWork] = useState<Work[]>([]); const [lost, setLost] = useState(false);
  useEffect(() => { if (!open || !isStaff) return; let live = true;
    void supabase.from('fx_items').select('id,kind,title,category,status').order('updated_at', { ascending: false }).limit(1000).then(({ data, error }) => { if (!live) return; setLost(Boolean(error && !notThere(error))); if (!error && Array.isArray(data)) setWork((data as Work[]).filter(w => w.title)); }, () => { if (live) setLost(true); });
    return () => { live = false; }; }, [open, isStaff]);
  const all = useCommands(work);
  /* the last few places this person went to from here come first, on this device only: what they are called is looked up again each time */
  const commands = useMemo(() => { if (!open) return all; const last = stored(LAST).split('|').map(id => all.find(c => c.id === id)).filter((c): c is Command => c !== undefined && !c.run); return [...last.map(c => ({ ...c, id: `last:${c.id}`, group: tt('Last used', 'Terakhir digunakan'), typed: false })), ...all, ...folk]; }, [open, all, folk]); // eslint-disable-line react-hooks/exhaustive-deps
  return <CommandPalette open={open} onClose={onClose} commands={commands} onType={setQ} lost={lost ? tt('The titles of the work could not be read just now.', 'Tajuk kerja tidak dapat dibaca buat masa ini.') : folkLost ? tt('The names could not be looked up just now.', 'Nama tidak dapat dicari buat masa ini.') : undefined}
    onPicked={c => { if (c.run || c.id.startsWith('who:')) return; const id = c.id.replace(/^last:/, ''); store(LAST, [id, ...stored(LAST).split('|').filter(x => x && x !== id)].slice(0, 4).join('|')); }}
    words={{ title: tt('Search the portal', 'Cari dalam portal'), placeholder: isAdmin ? tt('Page, work, or the name of a person', 'Halaman, kerja, atau nama orang') : isStaff ? tt('Page, action or title of work', 'Halaman, tindakan atau tajuk kerja') : tt('Page or setting', 'Halaman atau tetapan'), close: tt('Close', 'Tutup'),
      none: q => (ms ? `Tiada yang sepadan dengan "${q}". Cuba satu perkataan sahaja.` : `${z('Nothing matches')} "${q}". ${z('Try a single word.')}`), count: n => (ms ? `${n} hasil` : z(`${n} ${n === 1 ? 'result' : 'results'}`)), move: tt('Move', 'Gerak'), open: tt('Open it', 'Buka') }} />;
}

/** The search of the whole portal: `show` opens it, Ctrl+K opens and closes it, `dialog` is drawn once by the page's frame. `offered`:
    the button is worth its place in a narrow bar, for the team and for clinicians; a participant's few pages are all in the menu. */
export function useQuickSearch(): { show: () => void; offered: boolean; dialog: ReactNode } {
  const { isStaff } = useAuth(); const { isDoctor } = useDoctor(); const [open, setOpen] = useState(false); const [used, setUsed] = useState(false); const show = useCallback(() => { setUsed(true); setOpen(true); }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== 'k') return; e.preventDefault();
      if (open) setOpen(false); else if (!document.querySelector('[role="dialog"], [role="alertdialog"]')) show(); };   // never over a window: what is in it could be lost
    addEventListener('keydown', key); return () => removeEventListener('keydown', key);
  }, [open, show]);
  return { show, offered: isStaff || isDoctor, dialog: used && <Wait quiet><Palette open={open} onClose={() => setOpen(false)} /></Wait> };
}
