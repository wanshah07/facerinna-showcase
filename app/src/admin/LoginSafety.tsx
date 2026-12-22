import { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { supabase, message } from '../lib/supabase';
import { getContent } from '../lib/content';
import { IDLE_KEY } from '../lib/idle';
import { IDLE_CHANGED } from '../components/IdleGuard';
import { useLang, z } from '../lib/i18n';
import { Badge, Note } from '../components/ui';

/** Who has two-step login on: their ids, or null where the database cannot say yet (before migration 0056). */
export function useTwoStepOn(): Set<string> | null {
  const [on, setOn] = useState<Set<string> | null>(null);
  useEffect(() => { let live = true; supabase.rpc('fx_two_step_on').then(({ data, error }) => { if (live && !error && Array.isArray(data)) setOn(new Set(data as string[])); }); return () => { live = false; }; }, []);
  return on;
}
/** On a member's row, for the people who can open records: whether they have it. Yes or no, nothing else. */
export function TwoStepBadge({ on }: { on: boolean }) {
  const { lang } = useLang(); const ms = lang === 'ms';
  return <Badge tone={on ? 'green' : 'slate'}><span data-testid="member-two-step" data-on={on}>{on ? (ms ? 'dua langkah: ya' : z('two-step: yes')) : (ms ? 'dua langkah: tidak' : z('two-step: no'))}</span></Badge>;
}

/** Admin > Members: how the people who open records are protected. Minutes until an idle person is logged out, how many of
    them have two-step login, and what to do when someone loses the phone. */
export default function LoginSafety({ people, on }: { people: string[]; on: Set<string> | null }) {
  const { lang } = useLang(); const ms = lang === 'ms'; const tt = (en: string, my: string) => (ms ? my : z(en));
  const [min, setMin] = useState<number | null | undefined>(undefined); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => { let live = true; getContent([IDLE_KEY]).then(c => { if (live) setMin(IDLE_KEY in c ? Number(c[IDLE_KEY]) || 0 : null); }, () => { if (live) setMin(null); }); return () => { live = false; }; }, []);
  async function save(n: number) {
    setBusy(true); setMsg(null);
    const { data, error } = await supabase.from('fx_content').update({ value: n }).eq('key', IDLE_KEY).select('key');
    setBusy(false);
    if (error || !data?.length) { setMsg({ ok: false, text: error ? message(error) : tt('The setting could not be saved.', 'Tetapan tidak dapat disimpan.') }); return; }
    setMin(n); dispatchEvent(new Event(IDLE_CHANGED));
    setMsg({ ok: true, text: n ? tt(`Saved. After ${n} minutes without activity they are logged out. A page that is already open follows within ten minutes.`, `Disimpan. Selepas ${n} minit tanpa aktiviti mereka dilog keluar. Halaman yang sudah dibuka akan mengikutinya dalam sepuluh minit.`) : tt('Saved. Nobody is logged out for being idle.', 'Disimpan. Tiada sesiapa dilog keluar kerana tidak aktif.') });
  }
  const have = on ? people.filter(id => on.has(id)).length : 0;
  return (
    <section className="card grid gap-3 p-4" data-testid="login-safety">
      <h2 className="flex items-center gap-2 font-semibold"><ShieldCheck className="h-5 w-5" aria-hidden />{tt('Login protection', 'Perlindungan log masuk')}</h2>
      <div><label className="label" htmlFor="idle-min">{tt('Log out when idle', 'Log keluar apabila tidak aktif')}</label>
        <select id="idle-min" className="field max-w-xs !py-2" disabled={busy || min == null} value={min ?? 0} onChange={e => void save(Number(e.target.value))}>
          <option value={0}>{tt('Off', 'Dimatikan')}</option>{[15, 30, 60].map(n => <option key={n} value={n}>{tt(`After ${n} minutes`, `Selepas ${n} minit`)}</option>)}</select>
        <p className="mt-1 text-xs text-ink-mute">{min === null ? tt('The setting is not there yet: run migration 0056.', 'Tetapan belum ada: jalankan migrasi 0056.') : tt('For admins, staff, doctors and assessors, never for participants. A warning comes one minute before.', 'Untuk admin, kakitangan, doktor dan penilai, bukan untuk peserta. Amaran dipaparkan satu minit sebelumnya.')}</p></div>
      {msg && <Note tone={msg.ok ? 'ok' : 'error'}>{msg.text}</Note>}
      {on && <p className="text-sm" data-testid="two-step-count"><b>{tt('Two-step login', 'Log masuk dua langkah')}:</b> {tt(`${have} of ${people.length} admins, staff, doctors and assessors have it on.`, `${have} daripada ${people.length} admin, kakitangan, doktor dan penilai telah menghidupkannya.`)}</p>}
      <details className="text-sm"><summary className="cursor-pointer font-semibold text-brand-deep">{tt('Someone lost the phone with their codes', 'Seseorang kehilangan telefon yang mempunyai kod mereka')}</summary>
        <p className="mt-1 text-ink-soft">{tt('First make sure it is really them: call the number you already have. Then, in Supabase, open Authentication, Users, choose the person, and press "Remove MFA factors". They log in with their password and set two-step login up again on their Account page.', 'Pastikan dahulu bahawa itu benar-benar mereka: hubungi nombor yang sudah anda ada. Kemudian, di Supabase, buka Authentication, Users, pilih orang itu, dan tekan "Remove MFA factors". Mereka log masuk dengan kata laluan dan menyediakan semula log masuk dua langkah di halaman Akaun.')}</p></details>
    </section>
  );
}
