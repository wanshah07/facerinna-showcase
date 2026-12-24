/* What a piece of work (fx_items) counts as, for the Overview and for the few figures on Home: one place, so the two never disagree. */
export interface WorkRow { id: string; kind: string; title: string; status: string; category: string; starts_on?: string | null; ends_on: string | null; owner_name?: string | null; assignees: string[] | null }
/** kind, label, page, done, stopped. A product is not a piece of work: it has nobody on it and no due date, and is never done. */
export const KINDS: [string, string, string, string[], string[]][] = [
  ['project', 'Projects', '/work/projects/list', ['Done'], ['On hold', 'Cancelled']], ['event', 'Events', '/work/events', ['Done'], ['Cancelled']],
  ['training', 'Training', '/work/training', ['Final'], ['Archived']], ['activation', 'Brand activation', '/work/activation', ['Done'], ['On hold', 'Cancelled', 'Declined']]];
export const WORK_COLS = 'id,kind,title,status,category,starts_on,ends_on,owner_name,assignees';

/** an event of one day has a first day only */
export const dueOf = (x: WorkRow) => x.ends_on ?? x.starts_on ?? null;
export const stateOf = (x: WorkRow): 'open' | 'done' | 'stopped' => { const k = KINDS.find(q => q[0] === x.kind); return k?.[3].includes(x.status) ? 'done' : k?.[4].includes(x.status) ? 'stopped' : 'open'; };
export const isLate = (x: WorkRow, day: string) => { const d = dueOf(x); return stateOf(x) === 'open' && d !== null && d < day; };
export const isSoon = (x: WorkRow, day: string) => { const d = dueOf(x), end = new Date(Date.parse(day + 'T00:00:00Z') + 30 * 864e5).toISOString().slice(0, 10); return stateOf(x) === 'open' && d !== null && d >= day && d <= end; };
/** open, with nobody picked from the team and no name typed */
export const isNobodys = (x: WorkRow) => stateOf(x) === 'open' && !x.assignees?.length && !x.owner_name?.trim();
