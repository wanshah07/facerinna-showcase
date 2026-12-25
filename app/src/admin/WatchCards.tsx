import { useCallback, useEffect, useState } from 'react';
import { Badge, Note } from '../components/ui';
import { curLang, dateLocale, useLang, z } from '../lib/i18n';
import { message, supabase } from '../lib/supabase';
import { clearFaults, faults, type Fault } from '../lib/faults';

const useTt = () => { const { lang } = useLang(); return (en: string, my: string) => (lang === 'ms' ? my : z(en)); };
const when = (iso: string) => new Date(iso).toLocaleString(curLang() === 'en' ? 'en-GB' : dateLocale(), { dateStyle: 'medium', timeStyle: 'short' });

/* Visit reminders by the daily timer (fx-mail, on the same call as the daily mail): the switch `remind.daily`, OFF until an admin turns it on,
   and how many went lately, whichever way they were sent. */
export function RemindCard() {
  const tt = useTt(); const [on, setOn] = useState<boolean | null | undefined>(); const [week, setWeek] = useState<number | null>(null);
  const [saving, setSaving] = useState(false); const [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null);
  const load = useCallback(async () => {
    const [sw, n] = await Promise.all([supabase.from('fx_content').select('value').eq('key', 'remind.daily').maybeSingle(),
      supabase.from('fx_reminders').select('id', { count: 'exact', head: true }).gte('sent_at', new Date(Date.now() - 7 * 86400000).toISOString())]);
    setOn(!sw.error && typeof sw.data?.value === 'boolean' ? sw.data.value : null); setWeek(n.error ? null : n.count ?? null);
  }, []);
  useEffect(() => { void load(); }, [load]);
  async function flip(want: boolean) {
    setSaving(true); setSaid(null); setOn(want);
    try {
      const { data, error } = await supabase.from('fx_content').update({ value: want }).eq('key', 'remind.daily').select('key'); if (error) throw error;
      if (!data || data.length !== 1) throw new Error('The setting could not be saved. Are you an admin?');
      setSaid({ ok: true, text: want ? tt('Reminders by timer are on. The first go out with the next daily call, about 8 in the morning.', 'Peringatan mengikut pemasa dihidupkan. Yang pertama dihantar bersama panggilan harian berikutnya, kira-kira pukul 8 pagi.') : tt('Reminders by timer are off.', 'Peringatan mengikut pemasa dimatikan.') });
    } catch (e) { setSaid({ ok: false, text: message(e) }); await load(); }
    setSaving(false);
  }
  return (
    <section className="card mt-4 p-4 text-sm" data-testid="remind" data-state={on === undefined ? 'checking' : on === null ? 'unset' : on ? 'on' : 'off'}>
      <h2 className="flex flex-wrap items-center gap-2 font-semibold">{tt('Visit reminders', 'Peringatan lawatan')}
        {on === undefined ? null : on === null ? <Badge tone="amber">{tt('not set up', 'belum disediakan')}</Badge> : on ? <Badge tone="green">{tt('on', 'hidup')}</Badge> : <Badge tone="slate">{tt('off', 'mati')}</Badge>}</h2>
      <p className="text-ink-soft">{tt('A participant whose visit day has come and whose forms are not filled in gets an e-mail: at most two for one visit, three days apart. Until now they went only when somebody who manages case studies opened the portal. With this on, they also go every morning by the daily timer, so weekends and holidays are covered. Nobody gets the same reminder twice.',
        'Peserta yang hari lawatannya sudah tiba dan borangnya belum diisi menerima e-mel: paling banyak dua bagi satu lawatan, selang tiga hari. Sebelum ini ia dihantar hanya apabila seseorang yang mengurus kajian kes membuka portal. Dengan ini dihidupkan, ia juga dihantar setiap pagi mengikut pemasa harian, jadi hujung minggu dan cuti turut diliputi. Tiada sesiapa menerima peringatan yang sama dua kali.')}</p>
      {on === null ? <p className="mt-2 text-amber-800">{tt('The setting is not there yet: run migration 0068, then check again.', 'Tetapan belum ada: jalankan migrasi 0068, kemudian semak semula.')}</p>
        : on !== undefined && <label className="mt-3 flex min-h-[2.75rem] items-center gap-2 font-semibold"><input type="checkbox" checked={on} disabled={saving} onChange={e => void flip(e.target.checked)} data-testid="remind-switch" />{tt('Send reminders every morning', 'Hantar peringatan setiap pagi')}</label>}
      {week !== null && <p className="mt-1 text-ink-soft" data-testid="remind-week">{tt(`Sent in the last 7 days: ${week}`, `Dihantar dalam 7 hari lepas: ${week}`)}</p>}
      {said && <div className="mt-2" data-testid="remind-said"><Note tone={said.ok ? 'ok' : 'error'}>{said.text}</Note></div>}
    </section>
  );
}

/* Pages that stopped working for somebody (fx_faults, migration 0068). What is listed is about the program only: never who it happened to. */
export function FaultsCard() {
  const tt = useTt(); const [list, setList] = useState<Fault[] | null | undefined>(); const [all, setAll] = useState(false); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const load = useCallback(async () => setList(await faults()), []); useEffect(() => { void load(); }, [load]);
  const kind = (f: Fault) => (f.kind === 'crash' ? tt('The page stopped', 'Halaman terhenti') : f.kind === 'missing' ? tt('A part of the page could not be loaded', 'Sebahagian halaman tidak dapat dimuatkan') : tt('Something on the page failed', 'Sesuatu pada halaman gagal'));
  async function clear() { if (!list?.length) return; setBusy(true); setErr(''); try { await clearFaults(list); } catch (e) { setErr(message(e)); } await load(); setBusy(false); }
  const shown = all ? list : list?.slice(0, 5);
  return (
    <section id="faults" className="card mt-4 scroll-mt-24 p-4 text-sm" data-testid="faults" data-state={list === undefined ? 'checking' : list === null ? 'unset' : list.length ? 'some' : 'none'}>
      <div className="flex flex-wrap items-start justify-between gap-2"><h2 className="flex flex-wrap items-center gap-2 font-semibold">{tt('Pages that failed', 'Halaman yang gagal')}{list && (list.length ? <Badge tone="red">{list.length}</Badge> : <Badge tone="green">{tt('none', 'tiada')}</Badge>)}</h2>
        {!!list?.length && <button type="button" className="btn-ghost !py-1.5" disabled={busy} onClick={() => void clear()} data-testid="faults-clear">{tt('Seen, clear the list', 'Sudah dilihat, kosongkan senarai')}</button>}</div>
      <p className="max-w-prose text-ink-soft">{tt('When a page of the portal or the main page stops working in somebody’s browser, it is counted here and in the daily mail. Only the page and the place in the program are kept: never who it was or what they typed.', 'Apabila halaman portal atau laman utama berhenti berfungsi dalam pelayar seseorang, ia dikira di sini dan dalam e-mel harian. Hanya halaman dan tempatnya dalam program disimpan: tidak sekali-kali siapa orangnya atau apa yang ditaip.')}</p>
      {list === null && <p className="mt-2 text-amber-800">{tt('The list is not there yet: run migration 0068, then check again.', 'Senarai belum ada: jalankan migrasi 0068, kemudian semak semula.')}</p>}
      {!!shown?.length && <ul className="mt-3 divide-y divide-line/60 border-t border-line/60">{shown.map(f => (
        <li key={f.id} className="grid gap-x-4 gap-y-0.5 py-2 sm:grid-cols-[minmax(0,1fr)_auto]" data-testid="fault">
          <span className="min-w-0"><span className="block break-words font-semibold">{f.page === '/' ? tt('Main page', 'Laman utama') : f.page}</span><span className="block text-ink-soft">{kind(f)}</span>
            {(f.what || f.place) && <span className="mt-0.5 block break-words font-mono text-xs text-ink-mute" dir="ltr">{[f.what, f.place].filter(Boolean).join(' · ')}</span>}</span>
          <span className="text-ink-soft sm:text-right"><span className="block font-semibold tabular-nums">{f.times === 1 ? tt('once', 'sekali') : tt(`${f.times} times`, `${f.times} kali`)}</span><span className="block">{when(f.last_at)}</span></span>
        </li>))}</ul>}
      {!all && (list?.length ?? 0) > 5 && <button type="button" className="btn-ghost mt-2 !py-1.5" onClick={() => setAll(true)}>{tt(`Show all ${list!.length}`, `Tunjuk semua ${list!.length}`)}</button>}
      {err && <div className="mt-2"><Note tone="error">{err}</Note></div>}
    </section>
  );
}
