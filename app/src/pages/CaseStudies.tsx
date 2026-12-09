import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase, message } from '../lib/supabase';
import { useAuth } from '../auth/AuthProvider';
import { useLang } from '../lib/i18n';
import type { MyTicket, Study } from '../lib/types';
import { Badge, Empty, Note, Page, Spinner } from '../components/ui';

export default function CaseStudies() {
  const { session } = useAuth(); const { t } = useLang();
  const [rows, setRows] = useState<Study[] | null>(null); const [mine, setMine] = useState<MyTicket[]>([]); const [err, setErr] = useState('');
  useEffect(() => {
    let alive = true;
    (async () => {
      const s = await supabase.from('fx_studies').select('*').eq('status', 'open').order('created_at', { ascending: false });
      if (!alive) return;
      if (s.error) { setErr(message(s.error)); return; }
      setRows(s.data as Study[]);
      if (session) { const m = await supabase.rpc('fx_my_enrolments'); if (alive && !m.error) setMine(m.data as MyTicket[]); }
    })();
    return () => { alive = false; };
  }, [session]);
  return (
    <Page title={t('caseStudies')} eyebrow={t('openStudies')}>
      {err && <Note tone="error">{err}</Note>}
      {!rows && !err && <Spinner label={t('loading')} />}
      {rows && rows.length === 0 && <Empty>{t('noStudies')}</Empty>}
      <div className="grid gap-4">
        {rows?.map(s => {
          const ticket = mine.find(m => m.study_id === s.id);
          return (
            <article key={s.id} className="card p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <h2 className="font-display text-xl font-semibold">{s.title}</h2>
                <Badge tone="blue">{s.code}</Badge>
              </div>
              {s.summary && <p className="mt-2 text-ink-soft">{s.summary}</p>}
              {s.details && <p className="mt-3 whitespace-pre-line text-[15px]">{s.details}</p>}
              <div className="mt-4">
                {ticket
                  ? <Link to="/my" className="btn-ghost">{t('joined')}: <b>{ticket.ticket}</b></Link>
                  : session
                    ? <Link to={`/case-studies/${s.id}/join`} className="btn">{t('join')}</Link>
                    : <Link to={`/login?next=${encodeURIComponent(`/case-studies/${s.id}/join`)}`} className="btn">{t('loginToJoin')}</Link>}
              </div>
            </article>
          );
        })}
      </div>
    </Page>
  );
}
