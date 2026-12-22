import { supabase } from './supabase';
import { curLang, dateLocale, two, z } from './i18n';
import { visitName } from './instruments';
import { allForms, loadForms } from './forms';
import { batches } from './clinicDay';
import { photoData, type PhotoRow } from './photos';
import { photoVisit } from './visits';
import { bestOf } from './photoSets';
import { OUTCOME, SEVERITY, STATUS, clinicReactions, staffReactions, whatText, word } from './reactions';

/* One participant on one or two pages, for the doctor to go through with them or to keep in the clinic's file: how every form
   moved from visit to visit, the photographs side by side, reactions and batches. In the language the reader has chosen. It
   opens in a new tab ready to print, where "Save as PDF" makes the file; nothing is stored or sent. Everything is written as
   text, never as markup. The full study record is lib patientSheet (admin/patientSheet.ts). */
export interface SummaryOf { id: string; ticket: string; study: string; name: string; visits: number[]; instruments: string[]; startedOn: string; products: string[]; team: boolean }
const NS = 'http://www.w3.org/2000/svg';

export async function printSummary(p: SummaryOf, withName: boolean): Promise<void> {
  const ms = curLang() === 'ms'; const tt = (en: string, my: string) => (ms ? my : z(en));
  const win = window.open('', '_blank'); if (!win) throw new Error('The browser blocked the new tab. Allow pop-ups for this site and try again.');
  const d = win.document; d.title = `${p.ticket} · ${tt('Summary', 'Ringkasan')}`; d.documentElement.lang = curLang() === 'zh' ? 'zh-Hans' : curLang();
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, text?: string, parent: HTMLElement = d.body, cls = '') => { const n = d.createElement(tag); if (text !== undefined) n.textContent = text; if (cls) n.className = cls; parent.appendChild(n); return n; };
  const st = d.createElement('style');
  st.textContent = 'body{font:13px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,"Noto Sans SC","Microsoft YaHei",sans-serif;color:#0B2A55;margin:24px;max-width:190mm}h1{font-size:22px;margin:2px 0}h2{font-size:15px;margin:18px 0 8px;border-bottom:1px solid #D6E2EE;padding-bottom:4px}p{margin:2px 0}.m{color:#5A7391}' +
    '.g{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}.c{border:1px solid #D6E2EE;border-radius:8px;padding:8px;break-inside:avoid}.c b{display:block;font-size:12px;line-height:1.3;min-height:2.6em}.c svg{width:100%;height:auto;display:block}' +
    '.f{margin:0;break-inside:avoid;text-align:center}.f img{width:100%;height:58mm;object-fit:contain;background:#F4F8FC;border-radius:8px}ul{margin:0;padding-left:18px}button{font:inherit;padding:8px 16px;margin-top:16px}@media print{body{margin:0}button{display:none}@page{margin:12mm}}@media (max-width:600px){.g{grid-template-columns:1fr 1fr}}';
  d.head.appendChild(st); const wait = el('p', tt('Preparing the summary', 'Menyediakan ringkasan'));
  try {
    await loadForms();
    const [a, u, rx, bt] = await Promise.all([
      supabase.from('fx_assessments').select('visit,instrument,rater,total').eq('enrolment_id', p.id),
      supabase.from('fx_uploads').select('*').eq('enrolment_id', p.id).order('created_at', { ascending: false }),
      p.team ? staffReactions(p.id) : clinicReactions(p.id), batches(p.id)]);
    if (a.error) throw a.error; if (u.error) throw u.error;
    const marks = (a.data ?? []) as { visit: number; instrument: string; rater: string; total: number | null }[]; const days = [...new Set(p.visits.length ? p.visits : [0])].sort((x, y) => x - y);
    const shots = ((u.data ?? []) as PhotoRow[]).filter(r => (r.kind === 'before' || r.kind === 'after') && (r.path || r.drive_id));
    /* of each visit the same view with the same equipment where there is one, else the newest; an old "before" with no visit counts as the first */
    const best = bestOf(shots, days, s => photoVisit(s) ?? (s.kind === 'before' ? days[0] : null)); const pics = (await Promise.all(days.map(async day => { const r = best.get(day); return r ? { day, src: await photoData(r) } : null; }))).filter((x): x is { day: number; src: string } => Boolean(x?.src));
    wait.remove(); const day = (s: string) => new Date(s.length === 10 ? s + 'T00:00:00' : s).toLocaleDateString(dateLocale(), { day: 'numeric', month: 'short', year: 'numeric' });

    el('p', `FACERINNA · ${tt('case study summary · confidential', 'ringkasan kajian kes · sulit')}`, d.body, 'm'); el('h1', withName ? `${p.name} · ${p.ticket}` : p.ticket); el('p', p.study);
    el('p', `${visitName(0, ms)}: ${day(p.startedOn)}${p.products.length ? ` · ${tt('Product', 'Produk')}: ${p.products.join(', ')}` : ''}`, d.body, 'm');
    if (bt?.length) el('p', `${tt('Batch', 'Kelompok')}: ${bt.map(b => `${b.batch}${b.expires_on ? ` (${tt('expires', 'tamat tempoh')} ${day(b.expires_on)})` : ''}`).join(', ')}`, d.body, 'm');

    el('h2', tt('Scores from visit to visit', 'Skor dari lawatan ke lawatan'));
    const forms = allForms().filter(f => p.instruments.includes(f.key)).map(f => ({ f, pts: days.flatMap(v => { const m = marks.find(x => x.instrument === f.key && x.visit === v && x.rater === f.rater); return m && typeof m.total === 'number' ? [{ day: v, n: m.total }] : []; }) })).filter(x => x.pts.length);
    if (!forms.length) el('p', tt('No form with a score has been filled in yet.', 'Belum ada borang berskor yang diisi.'), d.body, 'm');
    else { const g = el('div', undefined, d.body, 'g'); for (const { f, pts } of forms) { const c = el('div', undefined, g, 'c'); el('b', two(f.title), c); c.appendChild(chart(d, days, pts, f.max ?? null, ms)); el('span', f.rater === 'patient' ? tt('by the participant', 'oleh peserta') : tt('by the assessor', 'oleh penilai'), c, 'm'); } 
      el('p', tt('The line shows the score at each visit, from 0 to the highest the form allows. What a higher score means depends on the form.', 'Garis menunjukkan skor pada setiap lawatan, dari 0 hingga skor tertinggi borang itu. Maksud skor yang lebih tinggi bergantung pada borang.'), d.body, 'm'); }

    if (pics.length) { el('h2', tt('Photographs', 'Gambar')); const g = el('div', undefined, d.body, 'g'); for (const x of pics) { const f = el('figure', undefined, g, 'f'); const i = el('img', undefined, f); i.src = x.src; i.alt = visitName(x.day, ms); el('figcaption', visitName(x.day, ms), f); }
      el('p', tt('For the study record. Do not publish or share these photographs.', 'Untuk rekod kajian. Jangan terbitkan atau kongsi gambar ini.'), d.body, 'm'); }

    const seen = (rx ?? []).filter(r => !r.corrected_at); el('h2', tt('Reactions to the product', 'Tindak balas terhadap produk'));
    if (rx === null) el('p', tt('The list of reactions could not be loaded.', 'Senarai tindak balas tidak dapat dimuatkan.'), d.body, 'm');
    else if (!seen.length) el('p', tt('None reported.', 'Tiada dilaporkan.'));
    else { const l = el('ul'); for (const r of seen) el('li', [day(r.opened_at), whatText(r.what), word(SEVERITY, r.severity), word(OUTCOME, r.outcome) || word(STATUS, r.status)].filter(Boolean).join(' · '), l); }

    el('p', `${tt('Printed', 'Dicetak')} ${day(new Date().toISOString())} · ${tt('A summary for the clinic and the participant, not a diagnosis.', 'Ringkasan untuk klinik dan peserta, bukan diagnosis.')}`, d.body, 'm').style.marginTop = '18px';
    const b = el('button', tt('Print or save as PDF', 'Cetak atau simpan sebagai PDF')); b.addEventListener('click', () => win.print()); d.body.dataset.ready = '1';
    setTimeout(() => win.print(), 400);
  } catch (e) { win.close(); throw e; }
}

/* the score at each visit against the form's own scale, with the figure on every point */
function chart(d: Document, days: number[], pts: { day: number; n: number }[], max: number | null, ms: boolean): SVGSVGElement {
  const W = 200, H = 92, L = 14, R = 14, T = 16, B = 18; const top = Math.max(max ?? 0, ...pts.map(p => p.n), 1); const last = days[days.length - 1] || 1;
  const at = (p: { day: number; n: number }) => [L + (W - L - R) * (days.length > 1 ? p.day / last : 0.5), T + (H - T - B) * (1 - p.n / top)] as const;
  const n = (tag: string, a: Record<string, string | number>, text?: string) => { const e = d.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, String(a[k])); if (text !== undefined) e.textContent = text; return e; };
  const s = n('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': pts.map(p => `${visitName(p.day, ms)}: ${p.n}`).join(', ') }) as SVGSVGElement;
  s.append(n('line', { x1: L, x2: W - R, y1: H - B, y2: H - B, stroke: '#D6E2EE' })); const xy = pts.map(at);
  if (xy.length > 1) s.append(n('polyline', { points: xy.map(p => p.map(v => v.toFixed(1)).join(',')).join(' '), fill: 'none', stroke: '#276AA5', 'stroke-width': 2, 'stroke-linejoin': 'round' }));
  pts.forEach((p, i) => { s.append(n('circle', { cx: xy[i][0], cy: xy[i][1], r: 3, fill: '#276AA5' }), n('text', { x: xy[i][0], y: xy[i][1] - 6, 'text-anchor': 'middle', 'font-size': 10, 'font-weight': 700, fill: '#0B2A55' }, String(p.n))); });
  for (const v of days) s.append(n('text', { x: at({ day: v, n: 0 })[0], y: H - 5, 'text-anchor': 'middle', 'font-size': 9, fill: '#5A7391' }, visitName(v, ms)));
  return s;
}
