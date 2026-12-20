import { useCallback, useEffect, useState } from 'react';
import { Send } from 'lucide-react';
import { supabase, message } from '../lib/supabase';
import { BOOTH_API } from '../lib/booth';
import { Note, fmtDate } from '../components/ui';
import { useLang, z } from '../lib/i18n';

interface News { id: string; subject: string; body: string; created_at: string }

/* Write a piece of news and send it to everyone on the list. The booth script sends it, a day's mail allowance at
   a time: Send again carries on with whoever has not had it yet, never anyone twice. Each mail carries its
   reader's own unsubscribe link. */
export default function NewsBox({ total }: { total: number }) {
  const [list, setList] = useState<(News & { sent: number })[]>([]); const [subject, setSubject] = useState(''); const [body, setBody] = useState('');
  const [busy, setBusy] = useState(''); const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const { lang } = useLang(); const ms = lang === 'ms'; const tt = (en: string, my: string) => (ms ? my : z(en));
  const load = useCallback(async () => {
    const [n, s] = await Promise.all([supabase.from('fx_news').select('id,subject,body,created_at').order('created_at', { ascending: false }).limit(10),
      supabase.from('fx_news_sent').select('news_id')]);
    const sent = ((s.data ?? []) as { news_id: string }[]).reduce<Record<string, number>>((a, r) => { a[r.news_id] = (a[r.news_id] ?? 0) + 1; return a; }, {});
    setList(((n.data ?? []) as News[]).map(x => ({ ...x, sent: sent[x.id] ?? 0 })));
  }, []);
  useEffect(() => { void load(); }, [load]);
  async function send(id: string) {
    setBusy(id); setMsg(null);
    try {
      const sb = (await supabase.auth.getSession()).data.session?.access_token;
      if (!sb) throw new Error(tt('Not signed in.', 'Belum log masuk.'));
      const r = await fetch(BOOTH_API, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ action: 'news.send', sb, news: id }) });
      const j = await r.json() as { ok?: boolean; sent?: number; left?: boolean; error?: string };
      if (j.ok !== true) throw new Error(j.error === 'unknown action' ? tt('The booth script does not know news yet. Paste tools/booth-admin.gs over it and deploy a new version.', 'Skrip booth belum mengenali berita. Tampal tools/booth-admin.gs ke atasnya dan deploy versi baharu.') : (j.error || tt('The news could not be sent.', 'Berita tidak dapat dihantar.')));
      setMsg({ ok: true, text: ms ? `${j.sent ?? 0} dihantar.${j.left ? ' Ada yang masih menunggu: had e-mel hari ini telah habis. Tekan Hantar lagi esok untuk meneruskan.' : ''}` : z(`${j.sent ?? 0} sent.${j.left ? ' Some are still waiting: the day\'s mail allowance ran out. Press Send again tomorrow to carry on.' : ''}`) });
    } catch (e) { setMsg({ ok: false, text: message(e) }); }
    setBusy(''); void load();
  }
  async function write() {
    if (!confirm(ms ? `Hantar ini kepada semua ${total} pelanggan berita? Ia tidak boleh ditarik balik selepas dihantar.` : z(`Send this to all ${total} subscribers? It cannot be taken back once sent.`))) return;
    setBusy('new'); setMsg(null);
    const { data, error } = await supabase.from('fx_news').insert({ subject: subject.trim(), body: body.trim() }).select('id').single();
    if (error) { setBusy(''); setMsg({ ok: false, text: message(error) }); return; }
    setSubject(''); setBody(''); await send((data as { id: string }).id);
  }
  const ready = subject.trim().length >= 3 && body.trim().length >= 10 && total > 0;
  return (
    <section className="card grid gap-3 p-4" data-testid="news">
      <div><h2 className="font-semibold">{tt('Send news', 'Hantar berita')}</h2>
        <p className="text-sm text-ink-soft">{tt('Written here as plain text and sent by e-mail to everyone on the list, each with their own unsubscribe link. Up to about 80 a day; Send again carries on the next day with whoever is left.', 'Ditulis di sini sebagai teks biasa dan dihantar melalui e-mel kepada semua dalam senarai, masing-masing dengan pautan berhenti langgan sendiri. Sehingga kira-kira 80 sehari; Hantar lagi meneruskan pada hari berikutnya dengan baki penerima.')}</p></div>
      <input className="field" placeholder={tt('Subject, e.g. Our new SPF50 serum is here', 'Subjek, cth. Serum SPF50 baharu kami sudah tiba')} maxLength={150} aria-label={tt('Subject', 'Subjek')} value={subject} onChange={e => setSubject(e.target.value)} />
      <textarea className="field" rows={6} maxLength={8000} placeholder={tt('Hello,\n\nWrite the news as you would in an e-mail.\n\nFACERINNA Malaysia', 'Hai,\n\nTulis berita seperti anda menulis e-mel.\n\nFACERINNA Malaysia')} aria-label={tt('Message', 'Mesej')} value={body} onChange={e => setBody(e.target.value)} />
      <div className="flex flex-wrap items-center gap-2"><button type="button" className="btn !py-2" disabled={!ready || !!busy} onClick={write}><Send className="h-4 w-4" aria-hidden />{busy === 'new' ? tt('Sending…', 'Menghantar…') : tt(`Send to ${total}`, `Hantar kepada ${total}`)}</button>
        <span className="text-xs text-ink-mute">{tt('Check the claims against the approved wording before sending.', 'Semak tuntutan berbanding teks yang diluluskan sebelum menghantar.')}</span></div>
      {msg && <Note tone={msg.ok ? 'info' : 'error'}>{msg.text}</Note>}
      {list.length > 0 && <ul className="divide-y divide-line/70 text-sm" data-testid="news-sent">{list.map(n => (
        <li key={n.id} className="flex flex-wrap items-center gap-2 py-2"><span className="min-w-0 flex-1"><b className="break-words">{n.subject}</b><span className="block text-xs text-ink-mute">{fmtDate(n.created_at)} · {tt('sent to', 'dihantar kepada')} {n.sent} {tt('of', 'daripada')} {total}</span></span>
          {n.sent < total && <button type="button" className="btn-ghost !py-1.5 text-sm" disabled={!!busy} onClick={() => send(n.id)}>{busy === n.id ? tt('Sending…', 'Menghantar…') : tt('Send again', 'Hantar lagi')}</button>}</li>))}</ul>}
    </section>
  );
}
