import { useEffect, useState } from 'react';
import { supabase } from './supabase';
import { useAuth } from '../auth/AuthProvider';
import { usePendingStaff } from './pending';
import type { FormRow } from './forms';
import { onReaction, readReactions, URGENT } from './reactions';
import { notThere } from './every';

/* Everything waiting for an admin's decision, in one place (Admin > Waiting for you).

   Nothing new is stored and no permission is widened: each list is read from the table its own page already
   reads, with the admin's own sign-in, so row-level security decides what comes back exactly as it does there.
     reactions          fx_reactions         followed up on Case studies (nobody has started on it yet, migration 0055)
     new participants   fx_enrolments        accepted here, or decided on the ticket (joined, and not yet accepted: until then no reminder goes)
     staff access       fx_profiles          decided on Members
     doctor requests    fx_doctors           decided on Members (Doctors, assessors and clinics)
     proposed clinics   fx_clinics           decided on Members (a clinic a doctor or assessor proposed, migration 0046)
     doctors' grades    fx_forms             decided here (a grade a doctor or assessor wrote, migration 0054)
     testimonials       fx_testimonials      decided on Review testimonials
     study access       fx_study_requests    decided on Case studies (who may open a study)
     report access      fx_vault_requests    decided on Members (Access requests)
     data requests      fx_data_requests     answered here: a copy of a person's data, or erasing it (migration 0048; PDPA)
   The last list is filled by the fx-vault-access function (app/supabase/functions), which took the requests over
   from the reports script's own request list. A request that reached the script instead is not in the database
   and cannot be listed: the page says so. Before migration 0044 the table does not exist, and that read is simply
   left out, so the inbox still works; likewise before 0046 for proposed clinics (fx_clinics has no review column).
   That is told from a read that failed by the code of the error (lib/every.ts): a list that could not be read is named in
   `lost`, and the page then never says that nothing is waiting. */

export type InboxKind = 'reaction' | 'ticket' | 'staff' | 'doctor' | 'clinic' | 'form' | 'testimonial' | 'study' | 'report' | 'data';
export interface InboxRow { kind: InboxKind; id: string; who: string; contact: string; what: string; when: string; assessor?: boolean; userId?: string; email?: string;
  /** a doctor request: the clinic an admin set or the person chose, and the MMC number they gave */
  clinic?: string; mmc?: string;
  /** a grade a doctor wrote: the grade itself, and the study they wrote it for */
  form?: FormRow; forStudy?: string;
  /** a reaction: what was reported, as keys the page words, and the day of the visit (null between visits) */
  signs?: string[]; visit?: number | null;
  /** a reaction that needs care at once (URGENT, lib/reactions.ts): marked, and before the others */
  urgent?: boolean }
export type Inbox = Record<InboxKind, InboxRow[]> & { /** the lists that could not be read just now */ lost: InboxKind[] };
/** the order the groups are shown in */
export const INBOX_KINDS: InboxKind[] = ['reaction', 'ticket', 'staff', 'doctor', 'clinic', 'form', 'testimonial', 'study', 'report', 'data'];

const text = (v: unknown, max = 300) => (typeof v === 'string' ? v : '').trim().slice(0, max);
const isDate = (v: unknown): v is string => typeof v === 'string' && !Number.isNaN(Date.parse(v));
const rows = (v: unknown) => (Array.isArray(v) ? v : []).filter(x => x && typeof x === 'object') as Record<string, unknown>[];
const oldest = (a: InboxRow, b: InboxRow) => Date.parse(a.when) - Date.parse(b.when);

/** The lists, oldest first, and an urgent reaction before the others. Each row is checked field by field: a row that is not waiting is left out. */
export async function loadInbox(): Promise<Inbox> {
  let rxLost = false;
  const [st, dr, te, rq, va, cl, dq, gr, rx, tk] = await Promise.all([
   
    supabase.from('fx_profiles').select('id,email,full_name,staff_note,role,status,wants_staff,created_at').eq('wants_staff', true).eq('role', 'public').eq('status', 'active').order('created_at').limit(500),
    /* every column: the kind (doctor or assessor) arrives with migration 0046, and a list of columns would fail before it */
    supabase.from('fx_doctors').select('*').eq('status', 'pending').order('requested_at').limit(500),
    supabase.from('fx_testimonials').select('id,status,rating,product,body,display_name,created_at').eq('status', 'pending').order('created_at').limit(500),
    supabase.from('fx_study_requests').select('study_id,user_id,email,full_name,created_at').order('created_at').limit(500),
    /* the table arrives with migration 0044: until then this read fails, and the list is simply empty */
    supabase.from('fx_vault_requests').select('id,status,name,email,organisation,asked_at').eq('status', 'pending').order('asked_at').limit(500),
    /* clinics proposed by a doctor or assessor: the column arrives with migration 0046; until then this read fails, and the list is empty */
    supabase.from('fx_clinics').select('id,name,state,review,proposed_by,created_at').eq('review', 'pending').order('created_at').limit(500),
    /* a person's request for a copy of their data, or to have it erased: the table arrives with migration 0048; until then this read fails, and the list is empty */
    supabase.from('fx_data_requests').select('id,user_id,kind,status,created_at').eq('status', 'open').order('created_at').limit(500),
    /* a grade a doctor or assessor wrote: the column arrives with migration 0054; until then this read fails, and the list is empty */
    supabase.from('fx_forms').select('*').eq('review', 'pending').order('updated_at').limit(200),
    /* reactions nobody has started on: null before migration 0055, and the list is empty */
    readReactions().catch(() => { rxLost = true; return null; }),
    /* who joined and was not accepted yet; a ticket made to try things out is nobody's to accept */
    supabase.from('fx_enrolments').select('id,ticket,study_id,full_name,consented_at,status').eq('status', 'submitted').eq('is_test', false).order('consented_at').limit(500),
  ]);
  const failed = st.error ?? dr.error ?? te.error ?? rq.error;
  if (failed) throw failed;
  const lost: InboxKind[] = [...(rxLost ? ['reaction' as const] : []), ...([['ticket', tk], ['report', va], ['clinic', cl], ['data', dq], ['form', gr]] as const).filter(([, r]) => r.error && !notThere(r.error)).map(([k]) => k)];
  const staff = rows(st.data).filter(r => r.wants_staff === true && r.role === 'public' && r.status === 'active' && isDate(r.created_at))
    .map(r => ({ kind: 'staff' as const, id: String(r.id), who: text(r.full_name, 120), contact: text(r.email, 200), what: text(r.staff_note), when: r.created_at as string }));
  const docs = rows(dr.data).filter(r => r.status === 'pending' && isDate(r.requested_at));
  const props = (cl.error ? [] : rows(cl.data)).filter(r => r.review === 'pending' && typeof r.name === 'string' && isDate(r.created_at));
  const asks = rows(rq.data).filter(r => typeof r.study_id === 'string' && typeof r.user_id === 'string' && isDate(r.created_at));
  const dreqs = (dq.error ? [] : rows(dq.data)).filter(r => r.status === 'open' && typeof r.id === 'string' && ['export', 'erase_study', 'erase_account'].includes(String(r.kind)) && isDate(r.created_at));
  const grades = (gr.error ? [] : rows(gr.data)).filter(r => r.review === 'pending' && typeof r.key === 'string' && Array.isArray(r.items) && isDate(r.updated_at ?? r.created_at));
  const fresh = (tk.error ? [] : rows(tk.data)).filter(r => r.status === 'submitted' && typeof r.id === 'string' && isDate(r.consented_at));
  /* the account behind a doctor request, and the title of a study somebody asked to open */
  const [who, studies] = await Promise.all([
    docs.length || props.length || dreqs.length || grades.length ? supabase.from('fx_profiles').select('id,email,full_name').in('id', [...new Set([...docs.map(d => String(d.id)), ...props.filter(c => typeof c.proposed_by === 'string').map(c => String(c.proposed_by)), ...dreqs.filter(c => typeof c.user_id === 'string').map(c => String(c.user_id)), ...grades.filter(c => typeof c.created_by === 'string').map(c => String(c.created_by))])]) : Promise.resolve({ data: [] as unknown[] }),
    asks.length || fresh.length || grades.some(g => g.wanted_for) ? supabase.from('fx_studies').select('id,code,title').in('id', [...new Set([...asks.map(a => String(a.study_id)), ...fresh.map(a => String(a.study_id)), ...grades.filter(g => typeof g.wanted_for === 'string').map(g => String(g.wanted_for))])]) : Promise.resolve({ data: [] as unknown[] }),
  ]);
  const account = new Map(rows(who.data).map(r => [String(r.id), r]));
  const study = new Map(rows(studies.data).map(r => [String(r.id), r]));
  return {
    lost,
    ticket: fresh.map(r => { const s = study.get(String(r.study_id)); return { kind: 'ticket' as const, id: String(r.id), who: text(r.full_name, 120), contact: text(r.ticket, 40), what: [text(s?.code, 40), text(s?.title, 200)].filter(Boolean).join(' · '), when: r.consented_at as string }; }).sort(oldest),
    reaction: (rx ?? []).filter(r => r.status === 'open').map(r => ({ kind: 'reaction' as const, id: r.id, who: text(r.ticket, 40), contact: [text(r.study_code, 40), text(r.clinic, 160)].filter(Boolean).join(' · '), what: '', when: r.opened_at, signs: r.what, visit: r.visit, urgent: r.what.some(w => URGENT.includes(w)) })).sort((a, b) => Number(b.urgent) - Number(a.urgent) || oldest(a, b)),
    staff: staff.sort(oldest),
    doctor: docs.map(r => { const a = account.get(String(r.id)); return { kind: 'doctor' as const, id: String(r.id), who: text(r.display_name, 120) || text(a?.full_name, 120), contact: text(a?.email, 200), what: text(r.clinic_note), when: r.requested_at as string, assessor: r.kind === 'assessor', clinic: text(r.clinic_id, 40) || text(r.clinic_wanted, 40) || undefined, mmc: text(r.mmc_no, 20) || undefined }; }).sort(oldest),
    clinic: props.map(r => { const a = typeof r.proposed_by === 'string' ? account.get(r.proposed_by) : undefined; return { kind: 'clinic' as const, id: String(r.id), who: [text(r.name, 160), text(r.state, 60)].filter(Boolean).join(', '), contact: [text(a?.full_name, 120), text(a?.email, 200)].filter(Boolean).join(' · '), what: '', when: r.created_at as string }; }).sort(oldest),
    form: grades.map(r => { const a = typeof r.created_by === 'string' ? account.get(r.created_by) : undefined; const s = typeof r.wanted_for === 'string' ? study.get(r.wanted_for) : undefined;
      return { kind: 'form' as const, id: String(r.key), who: text(r.title_en, 120), contact: [text(a?.full_name, 120), text(a?.email, 200)].filter(Boolean).join(' · '), what: '', when: (r.updated_at ?? r.created_at) as string,
        form: r as unknown as FormRow, forStudy: s ? [text(s.code, 40), text(s.title, 200)].filter(Boolean).join(' · ') : undefined }; }).sort(oldest),
    testimonial: rows(te.data).filter(r => r.status === 'pending' && isDate(r.created_at))
      .map(r => { const stars = Math.min(5, Math.max(0, Math.round(Number(r.rating)) || 0)); const body = text(r.body, 600);
        return { kind: 'testimonial' as const, id: String(r.id), who: text(r.display_name, 80), contact: text(r.product, 120), what: `${stars}/5 · ${body.length > 140 ? `${body.slice(0, 140).trimEnd()}…` : body}`, when: r.created_at as string }; }).sort(oldest),
    study: asks.map(r => { const s = study.get(String(r.study_id)); return { kind: 'study' as const, id: `${String(r.study_id)}:${String(r.user_id)}`, who: text(r.full_name, 120), contact: text(r.email, 200), what: [text(s?.code, 40), text(s?.title, 200)].filter(Boolean).join(' · '), when: r.created_at as string }; }).sort(oldest),
    report: (va.error ? [] : rows(va.data)).filter(r => r.status === 'pending' && isDate(r.asked_at))
      .map(r => ({ kind: 'report' as const, id: String(r.id), who: text(r.name, 120), contact: text(r.email, 200), what: text(r.organisation, 120), when: r.asked_at as string })).sort(oldest),
    /* `what` is the kind of request; the page words it. A person whose account is already gone has no name to show. */
    data: dreqs.map(r => { const a = typeof r.user_id === 'string' ? account.get(r.user_id) : undefined;
      return { kind: 'data' as const, id: String(r.id), who: text(a?.full_name, 120), contact: text(a?.email, 200), what: String(r.kind), when: r.created_at as string, userId: typeof r.user_id === 'string' ? r.user_id : undefined, email: text(a?.email, 200) || undefined }; }).sort(oldest),
  };
}
export const inboxTotal = (b: Inbox) => INBOX_KINDS.reduce((n, k) => n + b[k].length, 0);

const openReactions = () => supabase.from('fx_reactions').select('id, fx_enrolments!inner(id)', { count: 'exact', head: true }).eq('status', 'open').eq('fx_enrolments.is_test', false);

/* The number on the menu. People asking for staff access are already counted for Members (lib/pending.ts) and
   that count is used again here; the others are asked for as bare counts, once, and again whenever one of
   the pages that decide them saves (a table that is not there yet counts as nothing). Admins only: nobody else
   is asked. */
let known: number | null = null; let asking: Promise<void> | null = null;
const listeners = new Set<(n: number) => void>();
const tell = (n: number) => { known = n; listeners.forEach(f => f(n)); };
function ask(): Promise<void> {
  asking ??= Promise.all([
    supabase.from('fx_doctors').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
    supabase.from('fx_testimonials').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
    supabase.from('fx_study_requests').select('user_id', { count: 'exact', head: true }),
    supabase.from('fx_vault_requests').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
    supabase.from('fx_clinics').select('id', { count: 'exact', head: true }).eq('review', 'pending'),
    supabase.from('fx_data_requests').select('id', { count: 'exact', head: true }).eq('status', 'open'),
    supabase.from('fx_forms').select('key', { count: 'exact', head: true }).eq('review', 'pending'),
    openReactions(),
    supabase.from('fx_enrolments').select('id', { count: 'exact', head: true }).eq('status', 'submitted').eq('is_test', false),
  ]).then(all => tell(all.reduce((n, r) => n + (typeof r.count === 'number' ? r.count : 0), 0)))
    .catch(() => undefined).finally(() => { asking = null; });
  return asking;
}
/** Called after a doctor request, a proposed clinic, a testimonial, a study request, a report access request or a data request is decided, so the menu follows at once. */
export function refreshInbox() { if (listeners.size) void ask(); else known = null; }
/** The inbox page has just read the lists themselves: the menu takes its number from them. */
export function inboxSeen(b: Inbox) { tell(b.reaction.length + b.ticket.length + b.doctor.length + b.clinic.length + b.form.length + b.testimonial.length + b.study.length + b.report.length + b.data.length); }
export function useInboxCount(): number {
  const { isAdmin } = useAuth(); const staff = usePendingStaff();
  const [n, setN] = useState(isAdmin ? known ?? 0 : 0);
  useEffect(() => {
    if (!isAdmin) { setN(0); return; }
    listeners.add(setN); if (known === null) void ask(); else setN(known);
    return () => { listeners.delete(setN); };
  }, [isAdmin]);
  return isAdmin ? staff + n : 0;
}

/* Reactions nobody has started on, for whoever manages the case studies: the number on their menu, and the line at the top of Home and
   Overview. Asked once for the whole page, and again when one is saved. null: could not be read, and whoever shows it says so. */
let rx: number | null = 0, rxAt = 0, rxOff: (() => void) | null = null; const rxWait = new Set<(n: number | null) => void>();
const rxSay = (n: number | null) => { rx = n; rxWait.forEach(f => f(n)); };
const askRx = () => { rxAt = Date.now(); openReactions().then(({ count, error }) => rxSay(error && !notThere(error) ? null : count ?? 0), () => rxSay(null)); };
export function useOpenReactions(): { n: number | null; again: () => void } {
  const { can } = useAuth(); const mine = can('case_studies'); const [n, setN] = useState(rx);
  useEffect(() => {
    if (!mine) return; rxWait.add(setN); rxOff ??= onReaction(askRx); setN(rx);
    if (Date.now() - rxAt > 60000) askRx();   // a page opened later in the day looks again; two parts of one page do not
    return () => { rxWait.delete(setN); if (!rxWait.size) { rxOff?.(); rxOff = null; } };
  }, [mine]);
  return { n: mine ? n : 0, again: askRx };
}
