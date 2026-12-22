import { supabase } from '../lib/supabase';
import { visitDate, type Scores } from '../lib/instruments';
import { allForms, loadForms } from '../lib/forms';
import { concernEn, skinEn } from '../lib/joinForm';
import type { Enrolment, Study } from '../lib/types';
import { photoUse } from '../lib/content';
import { changeCounts, changeKey } from '../lib/recordTrail';

/* One participant's record on paper, for the study file or the sponsor: the visits with every form's total, the
   list of photographs and results, and the participant's own feedback. Without their name and contact unless the
   person printing ticks that in; the ticket number is what ties it back to them. It opens in a new tab ready to
   print, where "Save as PDF" makes the file. The record is in English whatever the portal is read in. Everything is written as text, never as markup. */
export async function printPatient(e: Enrolment, study: Study | null, withName: boolean): Promise<void> {
  const win = window.open('', '_blank');
  if (!win) throw new Error('The browser blocked the new tab. Allow pop-ups for this site and try again.');
  await loadForms();
  const [a, f, u] = await Promise.all([
    supabase.from('fx_assessments').select('visit,instrument,rater,scores,total,note,done_on').eq('enrolment_id', e.id),
    supabase.from('fx_feedback').select('body,created_at').eq('enrolment_id', e.id).order('created_at'),
    supabase.from('fx_uploads').select('kind,caption,note,created_at,visit').eq('enrolment_id', e.id).order('created_at'),
  ]);
  const changed = await changeCounts([e.id]).catch(() => null);
  const err = a.error || f.error || u.error; if (err) { win.close(); throw err; }
  const marks = (a.data ?? []) as { visit: number; instrument: string; rater: string; scores: Scores; total: number | null; note: string; done_on: string }[];
  const notes = (f.data ?? []) as { body: string; created_at: string }[];
  const files = (u.data ?? []) as { kind: string; caption: string; note: string; created_at: string }[];
  const d = win.document; const day = (s: string | null | undefined) => s ? new Date(s.length === 10 ? s + 'T00:00:00' : s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, text?: string, parent: HTMLElement = d.body) => { const n = d.createElement(tag); if (text !== undefined) n.textContent = text; parent.appendChild(n); return n; };
  d.title = `${e.ticket} · ${study?.title ?? 'Case study'}`;
  const st = d.createElement('style');
  st.textContent = 'body{font:13px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#0B2A55;margin:28px}h1{font-size:22px;margin:0}h2{font-size:15px;margin:22px 0 6px;border-bottom:1px solid #D6E2EE;padding-bottom:4px}' +
    'table{border-collapse:collapse;width:100%}th,td{border:1px solid #D6E2EE;padding:5px 7px;text-align:left;vertical-align:top}th{background:#F4F8FC;font-size:12px}.m{color:#5A7391}.k{display:grid;grid-template-columns:150px 1fr;gap:2px 12px}' +
    '@media print{body{margin:12mm}button{display:none}}';
  d.head.appendChild(st);
  el('p', 'FACERINNA case study record · confidential').className = 'm';
  el('h1', e.ticket);
  el('p', `${study?.title ?? ''}${study?.code ? ` (${study.code})` : ''}`);
  const k = el('div'); k.className = 'k';
  const pair = (a1: string, b: string) => { el('span', a1, k).className = 'm'; el('span', b || '-', k); };
  if (withName) { pair('Name', e.full_name); pair('E-mail', e.email ?? ''); pair('Phone', e.phone ?? ''); }
  pair('Status', e.status); pair('Joined', day(e.consented_at)); pair('Day 0', day(e.started_on ?? e.consented_at.slice(0, 10)));
  pair('Born', String(e.birth_year ?? '')); pair('Gender', e.gender ?? ''); pair('Skin type', skinEn(e.skin_type)); pair('Concerns', (e.concerns ?? []).map(concernEn).join(', '));
  /* the optional permissions, each on its own line: the answer, the wording's version, and when */
  const use = photoUse(e);
  const said = (on: boolean | undefined, at: string | null | undefined, ver: string | null | undefined, extra = '') => !at ? 'not asked' : `${on ? 'YES' : 'no'}${on && extra ? ` (${extra})` : ''} · ${day(at)} · wording ${ver || '-'}`;
  pair('Testimonial use', said(e.consent_testimonial, e.consent_testimonial_at, e.consent_testimonial_version, e.consent_testimonial_named ? 'with their name' : 'without their name'));
  pair('Photos and results without name', e.consent_publish_at ? said(e.consent_publish, e.consent_publish_at, e.consent_publish_version, use.unnamedEarlier ? 'earlier wording of the join form: for education and marketing' : '') : e.consent_publish ? 'YES (at joining, earlier wording of the join form: for education and marketing)' : 'no yes on record');
  pair('Content shooting', said(e.consent_media, e.consent_media_at, e.consent_media_version, use.earlierMedia ? 'earlier wording: also covers the study photos, for social media and marketing' : ''));
  pair('Product tested (chosen by the participant)', (e.products ?? []).join(', ') + ((e.products ?? []).length && e.products_locked ? ' (confirmed by the team)' : ''));
  if (withName && e.clinic_name) pair('Clinic (not on the FACERINNA list)', `${e.clinic_name}, ${e.clinic_phone ?? ''}`);
  if (e.withdrawn_at) pair('Withdrew', day(e.withdrawn_at));
  if (study?.products) pair('Product named by the study', study.products);

  el('h2', 'Visits and forms');
  const visits = [...(study?.visits ?? [0])].sort((x, y) => x - y);
  const forms = allForms().filter(i => (study?.instruments ?? []).includes(i.key));
  const t = el('table'); const hr = el('tr', undefined, el('thead', undefined, t));
  el('th', 'Form', hr); visits.forEach(v => el('th', `Day ${v}${visitDate(e.started_on ?? e.consented_at.slice(0, 10), v) ? ` (${day(visitDate(e.started_on ?? e.consented_at.slice(0, 10), v))})` : ''}`, hr));
  const tb = el('tbody', undefined, t);
  forms.forEach(fm => { const r = el('tr', undefined, tb); el('td', `${fm.title[0]} (${fm.rater === 'patient' ? 'participant' : 'assessor'}${fm.own ? ', a scale of this study, not a validated instrument' : ''})`, r);
    visits.forEach(v => { const m = marks.find(x => x.instrument === fm.key && x.visit === v); const n = changed?.get(changeKey({ enrolment_id: e.id, visit: v, instrument: fm.key, rater: fm.rater })) ?? 0;
      el('td', `${m ? `${m.total ?? fm.says?.(m.scores)[1][0] ?? '-'}${m.note ? ` · ${m.note}` : ''}` : ''}${n ? ` (changed ${n === 1 ? 'once' : `${n} times`})` : ''}`.trim(), r); }); });
  if (changed?.size) el('p', '"Changed" counts how often a form was changed after it was first saved. The earlier values, who changed them and why are kept in the portal.').className = 'm';
  if (!forms.length) el('p', 'This study uses no graded forms.').className = 'm';

  if (e.answers?.length) {
    el('h2', 'Answers to the study\'s questions'); const g = el('div'); g.className = 'k';
    e.answers.forEach(x => { el('span', x.q, g).className = 'm'; el('span', String(x.a), g); });
  }

  el('h2', 'Photographs and results');
  if (!files.length) el('p', 'None added.').className = 'm';
  else { const ul = el('ul'); files.forEach(x => el('li', `${day(x.created_at)} · ${x.kind}${x.caption ? ` · ${x.caption}` : ''}${x.note ? ` · ${x.note}` : ''}`, ul)); }
  el('p', 'The photographs themselves are kept in the portal; this lists them.').className = 'm';
  el('p', use.any ? `Use of photographs: the participant has agreed${use.unnamed ? (use.unnamedEarlier ? ' to their photographs and results being shown without their name, for education and marketing (earlier wording of the join form)' : ' to their study photographs and results being shown without their name') : ''}${use.unnamed && use.earlierMedia ? ', and' : ''}${use.earlierMedia ? ' to social media and marketing use under the earlier social media wording' : ''}. Read the wording that was agreed and check the portal again before each use; the permission can be withdrawn.` : 'Use of photographs: STUDY RECORD ONLY. The participant has not agreed to their photographs being shown.').className = 'm';

  el('h2', 'Feedback from the participant');
  el('p', e.consent_testimonial ? `Use as a testimonial: the participant has agreed, ${e.consent_testimonial_named ? 'with' : 'without'} their name. Check the portal again before each use; the permission can be withdrawn.` : 'Use as a testimonial: NOT AGREED. These words are for the study record only.').className = 'm';
  if (!notes.length) el('p', 'None.').className = 'm';
  else notes.forEach(n => { const p = el('p'); el('strong', day(n.created_at) + ': ', p); p.appendChild(d.createTextNode(n.body)); });

  el('p', `Printed ${day(new Date().toISOString())} from the FACERINNA portal.`).className = 'm';
  const b = el('button', 'Print or save as PDF'); b.addEventListener('click', () => win.print());
  setTimeout(() => win.print(), 300);
}
