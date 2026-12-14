import { useCallback, useEffect, useMemo, useState } from 'react';
import { Settings2 } from 'lucide-react';
import { useAuth } from '../auth/AuthProvider';
import { useLang } from '../lib/i18n';
import { supabase, message } from '../lib/supabase';
import { getContent } from '../lib/content';
import { segment } from '../lib/segments';
import { Note, Page, Spinner } from '../components/ui';
import { Sheet, useBook, useSheet, type Tab } from './Activation';
import Work from './Work';
import PeopleSignups, { useSignupCounts } from './PeopleSignups';
import type { Kind } from '../lib/peopleImport';

/* People: the directory of who FACERINNA works with, by kind. It is the brand activation workbook's own listing
   tabs (name, contact, hospital or clinic, address, state), shown as they are and editable both ways, one kind at a
   time. Which tab lists which kind is chosen by an admin and kept under people.tabs; a tab whose name says the
   kind (for example "Consultant Dermatologist Listing") is placed there until an admin chooses otherwise. */
const SEG = segment('people')!;
const GROUPS = SEG.cats;
const MS: Record<string, string> = { 'Consultant Dermatologist': 'Pakar Dermatologi Perunding', GP: 'GP', Pharmacist: 'Ahli Farmasi', 'Other HCPs': 'HCP lain', Public: 'Awam' };
const GUESS: [string, RegExp][] = [['Consultant Dermatologist', /dermatolog/i], ['GP', /\bGPs?\b|general practi/i], ['Pharmacist', /pharmac|farmasi/i], ['Other HCPs', /\bHCPs?\b|nurse|aesthetic|therap/i], ['Public', /public|consumer|awam|influencer|KOL/i]];
type Map = Record<string, string[]>;

export function guessTabs(tabs: string[]): Map {
  const m: Map = Object.fromEntries(GROUPS.map(g => [g, []]));
  for (const t of tabs) { const hit = GUESS.find(([, re]) => re.test(t)); if (hit) m[hit[0]].push(t); }
  return m;
}

export default function People() {
  const { isAdmin } = useAuth(); const { lang } = useLang(); const ms = lang === 'ms'; const tt = (en: string, my: string) => (ms ? my : en);
  const [st] = useBook('activation');
  const [saved, setSaved] = useState<Map | null>(null); const [tabs, setTabs] = useState<Tab[] | null>(null);
  const [group, setGroup] = useState(() => { try { return sessionStorage.getItem('fx.people.group') || GROUPS[0]; } catch { return GROUPS[0]; } });
  /* two lists for each kind: the workbook's own listing, and the people who signed up at events */
  const [mode, setMode] = useState<'book' | 'signups'>(() => { try { return sessionStorage.getItem('fx.people.mode') === 'signups' ? 'signups' : 'book'; } catch { return 'book'; } });
  const [counts, recount] = useSignupCounts();
  const [edit, setEdit] = useState<Map | null>(null); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const call = useSheet(st?.url ?? '', 'activation');
  useEffect(() => { getContent(['people.tabs']).then(v => { const x = v['people.tabs']; setSaved(x && typeof x === 'object' && !Array.isArray(x) ? x as Map : {}); }).catch(() => setSaved({})); }, []);
  const loadTabs = useCallback(async () => {
    if (!st?.url) return;
    try { const r = await call<{ tabs: Tab[] }>({ action: 'tabs' }); if (r.ok) setTabs(r.tabs); else setErr(r.error); } catch (e) { setErr(message(e)); }
  }, [call, st?.url]);
  useEffect(() => { void loadTabs(); }, [loadTabs]);
  /* what an admin chose wins; a kind nobody has chosen for takes the tabs whose names say it */
  const map = useMemo<Map>(() => {
    const names = (tabs ?? []).map(t => t.name); const guess = guessTabs(names);
    return Object.fromEntries(GROUPS.map(g => [g, (saved && Array.isArray(saved[g]) ? saved[g] : guess[g]).filter(n => !tabs || names.includes(n))]));
  }, [saved, tabs]);
  const turn = (m: 'book' | 'signups') => { setMode(m); try { sessionStorage.setItem('fx.people.mode', m); } catch { /* not kept */ } };
  const pick = (g: string) => { setGroup(g); try { sessionStorage.setItem('fx.people.group', g); } catch { /* not kept */ } };
  async function save() {
    if (!edit) return; setBusy(true); setErr('');
    const { error } = await supabase.from('fx_content').update({ value: edit }).eq('key', 'people.tabs');
    setBusy(false); if (error) { setErr(message(error)); return; }
    setSaved(edit); setEdit(null);
  }
  const title = tt(SEG.label, SEG.ms);
  if (!st || saved === null) return <Page title={title} eyebrow={tt('Work', 'Kerja')} wide><Spinner label={tt('Loading', 'Memuatkan')} /></Page>;
  const only = map[group] ?? [];
  const bar = (
    <div className="mb-3 grid gap-3" data-testid="people">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap rounded-xl border border-line bg-white p-0.5" role="tablist" aria-label={tt('Kind of person', 'Jenis orang')}>{GROUPS.map(g => (
          <button key={g} type="button" role="tab" aria-selected={g === group} data-group={g} onClick={() => pick(g)}
            className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${g === group ? 'bg-brand-deep text-white' : 'text-ink-soft hover:bg-page'}`}>{ms ? MS[g] ?? g : g}</button>))}</div>
        <div className="flex rounded-xl border border-line bg-white p-0.5" role="tablist" aria-label={tt('Which list', 'Senarai mana')}>
          <button type="button" role="tab" aria-selected={mode === 'book'} data-mode="book" onClick={() => turn('book')} className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${mode === 'book' ? 'bg-brand-soft text-brand-deep' : 'text-ink-soft hover:bg-page'}`}>{tt('Workbook listing', 'Senarai buku kerja')}{tabs && ` (${(map[group] ?? []).length})`}</button>
          <button type="button" role="tab" aria-selected={mode === 'signups'} data-mode="signups" onClick={() => turn('signups')} className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${mode === 'signups' ? 'bg-brand-soft text-brand-deep' : 'text-ink-soft hover:bg-page'}`}>{tt('Event sign-ups', 'Pendaftaran acara')}{counts[group] != null && ` (${counts[group]})`}</button>
        </div>
        {isAdmin && tabs && mode === 'book' && <button type="button" className="btn-ghost !py-1.5 text-sm" onClick={() => setEdit(map)} data-testid="people-choose"><Settings2 className="h-4 w-4" aria-hidden />{tt('Choose the tabs', 'Pilih tab')}</button>}
      </div>
      {err && <Note tone="error">{err}</Note>}
      {edit && tabs && <div className="card grid gap-2 p-3 text-sm" data-testid="people-map">
        <p className="text-ink-soft">{tt('Which tab of the workbook lists which kind of person. A tab can be under one kind only; tabs left on "not people" stay on the Brand activation page.', 'Tab buku kerja yang menyenaraikan setiap jenis orang. Satu tab hanya di bawah satu jenis; tab yang dibiarkan "bukan orang" kekal di halaman Aktivasi jenama.')}</p>
        <ul className="grid gap-1 sm:grid-cols-2">{tabs.map(t => { const now = GROUPS.find(g => (edit[g] ?? []).includes(t.name)) ?? ''; return (
          <li key={t.name} className="flex items-center justify-between gap-2"><span className="min-w-0 truncate">{t.name}</span>
            <select className="field !w-auto !py-1 text-sm" aria-label={t.name} data-tab={t.name} value={now} onChange={e => { const v = e.target.value; setEdit(Object.fromEntries(GROUPS.map(g => [g, (edit[g] ?? []).filter(n => n !== t.name).concat(g === v ? [t.name] : [])]))); }}>
              <option value="">{tt('not people', 'bukan orang')}</option>{GROUPS.map(g => <option key={g} value={g}>{ms ? MS[g] ?? g : g}</option>)}</select></li>); })}</ul>
        <div className="flex gap-2"><button type="button" className="btn !py-1.5" disabled={busy} onClick={() => void save()} data-testid="people-save">{busy ? tt('Saving…', 'Menyimpan…') : tt('Save', 'Simpan')}</button><button type="button" className="btn-ghost !py-1.5" onClick={() => setEdit(null)}>{tt('Cancel', 'Batal')}</button></div>
      </div>}
      {mode === 'book' && tabs && only.length === 0 && <Note>{tt(`No tab of the workbook is set as a list of ${group}.${isAdmin ? ' Press "Choose the tabs" to set one.' : ' An admin can set one.'}`, `Tiada tab buku kerja ditetapkan sebagai senarai ${MS[group] ?? group}.${isAdmin ? ' Tekan "Pilih tab" untuk menetapkannya.' : ' Admin boleh menetapkannya.'}`)}</Note>}
    </div>
  );
  const intro = <p className="-mt-2 mb-3 text-sm text-ink-soft">{tt('Who FACERINNA works with, by kind. Contact details are for FACERINNA work only: do not share them.', 'Siapa yang FACERINNA bekerjasama, mengikut jenis. Butiran hubungan untuk kerja FACERINNA sahaja: jangan kongsi.')}</p>;
  /* no workbook connected: the portal's own records, as before, under the same bar */
  if (mode === 'book' && !st.url) return <><div className="px-4 pt-3 sm:px-6 2xl:px-10">{bar}</div><Work kind="activation" segment={SEG} /></>;
  if (mode === 'signups' || !st.url) return (
    <Page title={title} eyebrow={tt('Work', 'Kerja')} wide>{intro}{bar}{mode === 'signups' && <PeopleSignups key={group} kind={group as Kind} onChanged={recount} />}</Page>
  );
  return (
    <Sheet key={group + ':' + only.join('|')} url={st.url} book="activation" title={title} eyebrow={tt('Work', 'Kerja')} memo={'people:' + group} only={only}
      intro={<p className="-mt-2 mb-3 text-sm text-ink-soft">{tt('Who FACERINNA works with, by kind, straight from the brand activation workbook. Change a cell here and it is written to the sheet. Contact details are for FACERINNA work only: do not share them.', 'Siapa yang FACERINNA bekerjasama, mengikut jenis, terus daripada buku kerja aktivasi jenama. Ubah sel di sini dan ia ditulis ke helaian. Butiran hubungan untuk kerja FACERINNA sahaja: jangan kongsi.')}</p>}
      head={bar} />
  );
}
