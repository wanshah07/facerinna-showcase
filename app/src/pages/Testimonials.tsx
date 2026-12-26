import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { MessageSquareHeart, Pencil, Star, Trash2 } from 'lucide-react';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { InteractiveHoverButton } from '@/components/ui/interactive-hover-button';
import { RatingScale } from '@/components/ui/rating-dialog';
import { useAuth } from '../auth/AuthProvider';
import { useLang, z } from '../lib/i18n';
import { supabase, message } from '../lib/supabase';
import { Badge, Note, Page, Spinner, fmtDate, Failed } from '../components/ui';
import { BODY_MAX, BODY_MIN, COLUMNS, loadPublic, monthYear, useSiteProducts, type PublicSet, type ShowAs, type Testimonial, type TStatus } from '../lib/testimonials';

/** Five stars, read out as "4 out of 5". */
export function Stars({ value, ms, size = 16 }: { value: number; ms: boolean; size?: number }) {
  return (
    <span className="inline-flex items-center gap-0.5 align-middle" role="img" aria-label={ms ? `${value} daripada 5 bintang` : z(`${value} out of 5 stars`)} data-stars={value}>
      {[1, 2, 3, 4, 5].map(n => <Star key={n} width={size} height={size} aria-hidden className={n <= value ? 'fill-amber-400 text-amber-400' : 'text-slate-300'} />)}
    </span>
  );
}

/** The name as it will read, worked out the way the database does it. */
export function shownName(full: string, as: ShowAs): string {
  const n = full.replace(/\s+/g, ' ').trim(); const w = n.split(' ');
  if (as === 'anon' || !n) return '';
  return as === 'full' || w.length === 1 ? n : `${w[0]} ${w[w.length - 1].charAt(0).toUpperCase()}.`;
}

export const STATUS: Record<TStatus, { tone: 'amber' | 'green' | 'slate'; en: string; ms: string }> = {
  pending: { tone: 'amber', en: 'Waiting for review', ms: 'Menunggu semakan' },
  approved: { tone: 'green', en: 'On the website', ms: 'Di laman web' },
  hidden: { tone: 'slate', en: 'Not shown', ms: 'Tidak dipaparkan' },
};

/** What other people said: the approved testimonials, with the average of all approved ones. Nothing approved,
    nothing drawn but a line saying so. */
export function Approved({ reload = 0 }: { reload?: number }) {
  const { lang } = useLang(); const ms = lang === 'ms'; const tt = (en: string, my: string) => (ms ? my : z(en));
  const [set, setSet] = useState<PublicSet | null>(null); const [err, setErr] = useState('');
  const [n, setN] = useState(0); useEffect(() => { setErr(''); loadPublic(24).then(setSet, e => setErr(message(e))); }, [reload, n]);
  if (err) return <Failed what={tt('The testimonials could not be read.', 'Testimoni tidak dapat dibaca.')} why={err} again={() => setN(x => x + 1)} />;
  if (!set) return <Spinner label={tt('Loading', 'Memuatkan')} />;
  if (!set.count || !set.items.length) return <p className="text-sm text-ink-soft" data-testid="approved-none">{tt('No testimonial has been published yet.', 'Belum ada testimoni yang diterbitkan.')}</p>;
  return (
    <div className="grid gap-3" data-testid="approved">
      {set.average != null && (
        <p className="flex flex-wrap items-center gap-2 text-sm" data-testid="approved-average">
          <Stars value={Math.round(set.average)} ms={ms} size={18} />
          <span className="font-semibold">{set.average.toFixed(1)} {tt('out of 5', 'daripada 5')}</span>
          <span className="text-ink-soft">{tt(`from ${set.count} ${set.count === 1 ? 'testimonial' : 'testimonials'}`, `daripada ${set.count} testimoni`)}</span>
        </p>)}
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{set.items.map((t, i) => (
        <li key={i} className="card min-w-0 bg-white p-4" data-approved>
          <Stars value={t.rating} ms={ms} />
          <p className="mt-2 whitespace-pre-wrap break-words text-[0.9375rem]">{t.body}</p>
          <p className="mt-2 text-xs text-ink-mute"><span className="font-semibold text-ink-soft">{t.name || tt('Anonymous', 'Tanpa nama')}</span>{t.product ? ` · ${t.product}` : ''}{t.month ? ` · ${monthYear(t.month, ms)}` : ''}</p>
        </li>))}</ul>
    </div>
  );
}

const EMPTY = { rating: 0, product: '', body: '', show_as: 'initial' as ShowAs, agreed: false };

/** A member's testimonials: write one (stars, product, words, how the name shows, the publish agreement), see
    where each stands, change it while it waits for review, and withdraw it at any time. Below, what others said. */
export default function Testimonials() {
  const { session, profile } = useAuth(); const { lang } = useLang(); const ms = lang === 'ms'; const tt = (en: string, my: string) => (ms ? my : z(en));
  const uid = session?.user.id; const products = useSiteProducts();
  const [rows, setRows] = useState<Testimonial[] | null>(null); const [err, setErr] = useState(''); const [ok, setOk] = useState(''); const [busy, setBusy] = useState(false);
  const [form, setForm] = useState(EMPTY); const [editing, setEditing] = useState<string | null>(null); const [seen, setSeen] = useState(0); const [open, setOpen] = useState(false);
  const load = useCallback(async () => {
    if (!uid) return;
    const { data, error } = await supabase.from('fx_testimonials').select(COLUMNS).eq('user_id', uid).order('created_at', { ascending: false });
    if (error) setErr(message(error)); else setRows(data as Testimonial[]);
  }, [uid]);
  useEffect(() => { void load(); }, [load]);

  /* one per product: a product already written about is left out of the list (unless it is the one being changed) */
  const taken = useMemo(() => new Set((rows ?? []).filter(r => r.id !== editing).map(r => r.product)), [rows, editing]);
  const choices = useMemo(() => ['', ...products.filter(p => p), ...(form.product && !products.includes(form.product) ? [form.product] : [])].filter(p => !taken.has(p)), [products, taken, form.product]);
  useEffect(() => { if (!choices.includes(form.product) && choices.length) setForm(f => ({ ...f, product: choices[0] })); }, [choices, form.product]);
  const words = form.body.trim(); const full = choices.length === 0;
  const ready = form.rating >= 1 && words.length >= BODY_MIN && words.length <= BODY_MAX && form.agreed && !full;
  const name = shownName(profile?.full_name ?? '', form.show_as);

  async function submit(e: FormEvent) {
    e.preventDefault(); if (!ready) return; setBusy(true); setErr(''); setOk('');
    const send = { rating: form.rating, product: form.product, body: words, show_as: form.show_as };
    const { error } = editing
      ? await supabase.from('fx_testimonials').update(send).eq('id', editing)
      : await supabase.from('fx_testimonials').insert({ ...send, agreed: true });
    setBusy(false);
    if (error) { setErr((error as { code?: string }).code === '23505' ? tt('You already have a testimonial for this product. Withdraw it first, or choose another product.', 'Anda sudah ada testimoni untuk produk ini. Tarik balik dahulu, atau pilih produk lain.') : message(error)); return; }
    setOk(editing ? tt('Saved. It is still waiting for review.', 'Disimpan. Ia masih menunggu semakan.') : tt('Thank you. Your testimonial is waiting for review by the FACERINNA team. It is not public until they approve it.', 'Terima kasih. Testimoni anda sedang menunggu semakan pasukan FACERINNA. Ia tidak dipaparkan kepada umum sehingga diluluskan.'));
    setOpen(false); setForm(EMPTY); setEditing(null); void load();
  }
  function edit(r: Testimonial) { setEditing(r.id); setOk(''); setErr(''); setForm({ rating: r.rating, product: r.product, body: r.body, show_as: r.show_as, agreed: false }); setOpen(true); }
  async function withdraw(r: Testimonial) {
    if (!confirm(r.status === 'approved' ? tt('Withdraw this testimonial? It comes off the website and is removed.', 'Tarik balik testimoni ini? Ia akan dikeluarkan dari laman web dan dibuang.') : tt('Withdraw this testimonial? It is removed.', 'Tarik balik testimoni ini? Ia akan dibuang.'))) return;
    setErr(''); setOk('');
    const { error } = await supabase.from('fx_testimonials').delete().eq('id', r.id);
    if (error) { setErr(message(error)); return; }
    if (editing === r.id) { setEditing(null); setForm(EMPTY); }
    setOk(tt('Withdrawn. It is no longer shown anywhere.', 'Ditarik balik. Ia tidak lagi dipaparkan di mana-mana.')); setSeen(n => n + 1); void load();
  }

  return (
    <Page title={tt('Testimonials', 'Testimoni')} eyebrow="FACERINNA">
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2 [&>*]:min-w-0" data-testid="testimonials">
        <section className="card min-w-0 bg-white p-5 sm:p-6" aria-labelledby="testi-write" data-testid="testi-start">
          <div className="grid justify-items-start gap-3">
            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-brand-soft text-brand-deep" aria-hidden><MessageSquareHeart className="h-6 w-6" /></span>
            <h2 id="testi-write" className="font-display text-xl font-semibold">{tt('Share your experience', 'Kongsi pengalaman anda')}</h2>
            <p className="max-w-prose text-sm text-ink-soft">{tt('Rate FACERINNA from 1 to 5 and tell us in your own words how it has been for you. The FACERINNA team reads every testimonial before it is published.', 'Nilai FACERINNA dari 1 hingga 5 dan ceritakan dengan kata-kata anda sendiri pengalaman anda. Pasukan FACERINNA membaca setiap testimoni sebelum ia diterbitkan.')}</p>
            <InteractiveHoverButton data-testid="testi-open" disabled={full} onClick={() => { setEditing(null); setForm(EMPTY); setErr(''); setOk(''); setOpen(true); }}>{tt('Write a testimonial', 'Tulis testimoni')}</InteractiveHoverButton>
            {full && <Note>{tt('You have written about every product. Withdraw one to write it again.', 'Anda telah menulis tentang setiap produk. Tarik balik satu untuk menulisnya semula.')}</Note>}
            {!open && err && (rows ? <Note tone="error">{err}</Note> : <Failed what={tt('Your testimonials could not be read.', 'Testimoni anda tidak dapat dibaca.')} why={err} again={() => { setErr(''); void load(); }} />)}
            {ok && <Note tone="ok" onClose={() => setOk('')}>{ok}</Note>}
          </div>
        </section>
        <Dialog open={open} onOpenChange={o => { setOpen(o); if (!o) { setEditing(null); setForm(EMPTY); } }}>
          <DialogContent className="sm:max-w-xl">
            <form id="testi-form" onSubmit={submit} className="grid gap-4" data-testid="testi-form">
              <div className="pr-8">
                <DialogTitle className="font-display text-xl font-semibold">{editing ? tt('Change your testimonial', 'Ubah testimoni anda') : tt('Share your experience', 'Kongsi pengalaman anda')}</DialogTitle>
                <DialogDescription className="mt-1 text-sm text-ink-soft">{tt('Please describe your own experience only: we cannot publish a statement that a product treats, cures or prevents a disease.', 'Sila ceritakan pengalaman anda sendiri sahaja: kami tidak boleh menerbitkan kenyataan bahawa sesuatu produk merawat, menyembuhkan atau mencegah penyakit.')}</DialogDescription>
              </div>
              <RatingScale value={form.rating} onChange={n => setForm(f => ({ ...f, rating: n }))} label={tt('Your rating, 1 to 5 stars', 'Penilaian anda, 1 hingga 5 bintang')} low={tt('Not for me', 'Tidak sesuai')} high={tt('Love it', 'Sangat suka')}
                hint={form.rating ? tt(`${form.rating} out of 5`, `${form.rating} daripada 5`) : undefined} say={n => (ms ? `${n} bintang` : z(`${n} ${n === 1 ? 'star' : 'stars'}`))} />
              <div>
                <label className="label" htmlFor="testi-product">{tt('Which product is it about? (optional)', 'Tentang produk yang mana? (pilihan)')}</label>
                <select id="testi-product" className="field" value={form.product} onChange={e => setForm(f => ({ ...f, product: e.target.value }))} disabled={full}>
                  {choices.map(p => <option key={p} value={p}>{p || tt('FACERINNA in general', 'FACERINNA secara umum')}</option>)}
                </select>
                <p className="mt-1 text-xs text-ink-mute">{tt('One testimonial for each product, and one for FACERINNA in general.', 'Satu testimoni bagi setiap produk, dan satu untuk FACERINNA secara umum.')}</p>
              </div>
              <div>
                <label className="label" htmlFor="testi-body">{tt('Your feedback', 'Maklum balas anda')}</label>
                <textarea id="testi-body" className="field" rows={4} maxLength={BODY_MAX} value={form.body} onChange={e => setForm(f => ({ ...f, body: e.target.value }))}
                  placeholder={tt('For example: how it felt on your skin, how you use it, what you like about it.', 'Contohnya: rasanya pada kulit anda, cara anda menggunakannya, apa yang anda suka.')} />
                <p className="mt-1 text-xs text-ink-mute" data-testid="testi-count">{words.length} / {BODY_MAX}{words.length > 0 && words.length < BODY_MIN ? tt(` · at least ${BODY_MIN} characters`, ` · sekurang-kurangnya ${BODY_MIN} aksara`) : ''}</p>
              </div>
              <fieldset>
                <legend className="label">{tt('How your name is shown', 'Cara nama anda dipaparkan')}</legend>
                <div className="grid gap-0.5">
                  {([['full', tt('My full name', 'Nama penuh saya')], ['initial', tt('My first name and an initial', 'Nama pertama saya dan satu huruf awal')], ['anon', tt('Anonymous', 'Tanpa nama')]] as [ShowAs, string][]).map(([v, label]) => (
                    <label key={v} className="flex min-h-[2.75rem] items-center gap-2 text-[0.9375rem] sm:min-h-[2rem]"><input type="radio" name="testi-show" value={v} checked={form.show_as === v} onChange={() => setForm(f => ({ ...f, show_as: v }))} className="h-4 w-4 accent-brand-deep" />{label}</label>))}
                </div>
                <p className="mt-1.5 text-xs text-ink-mute" data-testid="testi-name">{tt('It will read: ', 'Ia akan dipaparkan sebagai: ')}<span className="font-semibold text-ink-soft">{name || tt('Anonymous', 'Tanpa nama')}</span></p>
              </fieldset>
              <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={form.agreed} onChange={e => setForm(f => ({ ...f, agreed: e.target.checked }))} className="mt-0.5 h-4 w-4 shrink-0 accent-brand-deep" data-testid="testi-agree" />
                <span>{tt('I agree that FACERINNA may publish this testimonial on its website, shown as I chose above, and I confirm it is my own honest experience. I can withdraw it at any time.', 'Saya bersetuju FACERINNA boleh menerbitkan testimoni ini di laman webnya, dipaparkan seperti yang saya pilih di atas, dan saya mengesahkan ia pengalaman saya sendiri yang jujur. Saya boleh menarik baliknya pada bila-bila masa.')}</span></label>
              {err && <Note tone="error">{err}</Note>}
              <div className="flex flex-wrap items-center justify-end gap-2">
                <DialogClose className="btn-ghost">{tt('Cancel', 'Batal')}</DialogClose>
                <InteractiveHoverButton type="submit" disabled={busy || !ready} data-testid="testi-send">{editing ? tt('Save changes', 'Simpan perubahan') : tt('Send for review', 'Hantar untuk semakan')}</InteractiveHoverButton>
              </div>
            </form>
          </DialogContent>
        </Dialog>

        <section aria-labelledby="testi-mine">
          <h2 id="testi-mine" className="mb-2 text-lg font-semibold">{tt('Your testimonials', 'Testimoni anda')}</h2>
          {!rows && !err && <Spinner label={tt('Loading', 'Memuatkan')} />}
          {rows && rows.length === 0 && <p className="text-sm text-ink-soft">{tt('You have not written one yet.', 'Anda belum menulis sebarang testimoni.')}</p>}
          {rows && rows.length > 0 && (
            <ul className="grid gap-2" data-testid="testi-mine">{rows.map(r => (
              <li key={r.id} className="card min-w-0 bg-white p-3 sm:p-4" data-mine={r.id} data-status={r.status}>
                <div className="flex flex-wrap items-center gap-2">
                  <Stars value={r.rating} ms={ms} /><Badge tone={STATUS[r.status].tone}>{ms ? STATUS[r.status].ms : z(STATUS[r.status].en)}</Badge>
                  <span className="min-w-0 break-words text-sm font-semibold">{r.product || tt('FACERINNA in general', 'FACERINNA secara umum')}</span>
                  <span className="ml-auto flex gap-1">
                    {r.status === 'pending' && <button type="button" onClick={() => edit(r)} className="rounded-lg p-2 text-ink-soft hover:bg-page" aria-label={tt('Change this testimonial', 'Ubah testimoni ini')}><Pencil className="h-4 w-4" /></button>}
                    <button type="button" onClick={() => withdraw(r)} className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-sm font-semibold text-ink-soft hover:bg-rose-50 hover:text-rose-700" data-testid="testi-withdraw"><Trash2 className="h-4 w-4" aria-hidden />{tt('Withdraw', 'Tarik balik')}</button>
                  </span>
                </div>
                <p className="mt-2 whitespace-pre-wrap break-words text-[0.9375rem]">{r.body}</p>
                <p className="mt-1.5 text-xs text-ink-mute">{tt('Shown as', 'Dipaparkan sebagai')} {r.display_name || tt('Anonymous', 'Tanpa nama')} · {fmtDate(r.created_at)}</p>
                {r.status === 'pending' && <p className="mt-1 text-xs text-ink-mute">{tt('Not public yet. The FACERINNA team reads it first.', 'Belum dipaparkan kepada umum. Pasukan FACERINNA membacanya dahulu.')}</p>}
                {r.status === 'hidden' && <p className="mt-1 text-xs text-ink-mute">{tt('The FACERINNA team has not published this one. You can withdraw it and write a new one.', 'Pasukan FACERINNA tidak menerbitkan testimoni ini. Anda boleh menarik baliknya dan menulis yang baharu.')}</p>}
                {r.mod_note && <p className="mt-1 text-sm" data-testid="testi-note"><span className="font-semibold">{tt('Note from FACERINNA: ', 'Nota daripada FACERINNA: ')}</span>{r.mod_note}</p>}
              </li>))}</ul>)}
        </section>

        <section aria-labelledby="testi-others">
          <h2 id="testi-others" className="mb-2 text-lg font-semibold">{tt('What people say', 'Apa kata orang ramai')}</h2>
          <Approved reload={seen} />
        </section>
      </div>
    </Page>
  );
}
