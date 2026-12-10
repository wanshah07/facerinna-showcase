import { useState, type FormEvent } from 'react';
import { supabase, message } from '../lib/supabase';
import { useAuth } from '../auth/AuthProvider';
import { useLang } from '../lib/i18n';
import { AREAS } from '../lib/types';
import { Badge, Note, Page, STATUS_TONE } from '../components/ui';
import { ThemeToggle } from '@/components/ui/theme-toggle';

export default function Account() {
  const { profile, refresh } = useAuth(); const { t } = useLang();
  const [name, setName] = useState(profile?.full_name ?? ''); const [phone, setPhone] = useState(profile?.phone ?? '');
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  if (!profile) return null;
  async function save(e: FormEvent) {
    e.preventDefault(); setBusy(true); setMsg(null);
    const { error } = await supabase.from('fx_profiles').update({ full_name: name.trim(), phone: phone.trim() }).eq('id', profile!.id);
    setBusy(false);
    if (error) setMsg({ ok: false, text: message(error) }); else { setMsg({ ok: true, text: t('saved') }); refresh(); }
  }
  return (
    <Page title={t('account')}>
      <div className="card max-w-lg p-5">
        <div className="mb-4 flex flex-wrap items-center gap-2 text-sm text-ink-soft">
          <span className="font-semibold text-ink">{profile.email}</span><Badge tone={STATUS_TONE[profile.role]}>{profile.role}</Badge>
          {profile.role === 'staff' && profile.areas.map(a => <Badge key={a} tone="blue">{AREAS.find(x => x.key === a)?.label ?? a}</Badge>)}
        </div>
        <form onSubmit={save} className="space-y-4">
          <div><label className="label" htmlFor="ac-name">{t('fullName')}</label><input id="ac-name" className="field" required minLength={3} maxLength={120} value={name} onChange={e => setName(e.target.value)} /></div>
          <div><label className="label" htmlFor="ac-phone">{t('phone')}</label><input id="ac-phone" className="field" type="tel" maxLength={40} value={phone} onChange={e => setPhone(e.target.value)} /></div>
          {msg && <Note tone={msg.ok ? 'ok' : 'error'}>{msg.text}</Note>}
          <button className="btn" disabled={busy}>{t('save')}</button>
        </form>
      </div>
      <ThemeToggle className="mt-5 max-w-3xl" />
    </Page>
  );
}
