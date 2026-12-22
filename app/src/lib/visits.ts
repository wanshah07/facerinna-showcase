import { visitDate } from './instruments';
import { apptDay, type Appointment } from './clinicDay';

/** Today where the study runs. The clock of a server or a phone abroad would be a day out in the early morning. */
export const todayHere = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kuala_Lumpur' });
export interface NextUp { day: number; on: string; days: number; at?: string; note?: string }
type Timed = Pick<Appointment, 'visit' | 'starts_at' | 'note'>;
/** The day a visit falls on: that of its appointment, or the one counted from Day 0. */
export const visitOn = (startedOn: string | null | undefined, day: number, times: readonly Timed[] = []): string | null => { const a = times.find(t => t.visit === day); return a ? apptDay(a.starts_at) : visitDate(startedOn, day); };
/** The next visit whose day has not passed yet (today counts), with its date and how many days away it is. */
export function nextVisit(visits: number[] | null | undefined, startedOn: string | null | undefined, today = todayHere(), times: readonly Timed[] = []): NextUp | null {
  const next = [...new Set(visits?.length ? visits : [0])].map(day => ({ day, on: visitOn(startedOn, day, times) })).filter((v): v is { day: number; on: string } => v.on !== null && v.on >= today).sort((a, b) => a.on.localeCompare(b.on) || a.day - b.day)[0];
  if (!next) return null; const a = times.find(t => t.visit === next.day);
  return { ...next, days: Math.round((Date.parse(next.on + 'T00:00:00Z') - Date.parse(today + 'T00:00:00Z')) / 86400000), ...(a ? { at: a.starts_at, note: a.note } : {}) };
}
/** The visit days typed into the study form, as numbers. What is not a day is left out. */
export const typedDays = (s: string) => [...new Set(s.split(/[\s,;]+/).filter(Boolean).map(x => Number(x.replace(/^d(ay)?\s*-?/i, ''))).filter(d => Number.isInteger(d) && d >= 0 && d <= 730))].sort((a, b) => a - b);
/** The visit a photograph belongs to: its own column, or (for one kept in Drive, which carries no column) the "Day 14" its
    caption starts with. */
export const photoVisit = (r: { visit?: number | null; caption: string }): number | null => { if (typeof r.visit === 'number') return r.visit; const m = /^(?:Day|Hari) (\d{1,3})\b/.exec(r.caption); return m ? Number(m[1]) : null; };
