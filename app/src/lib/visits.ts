import { visitDate } from './instruments';

/** Today where the study runs. The clock of a server or a phone abroad would be a day out in the early morning. */
export const todayHere = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kuala_Lumpur' });
export interface NextUp { day: number; on: string; days: number }
/** The next visit whose day has not passed yet (today counts), with its date and how many days away it is. */
export function nextVisit(visits: number[] | null | undefined, startedOn: string | null | undefined, today = todayHere()): NextUp | null {
  for (const day of [...(visits?.length ? visits : [0])].sort((a, b) => a - b)) {
    const on = visitDate(startedOn, day);
    if (on && on >= today) return { day, on, days: Math.round((Date.parse(on + 'T00:00:00Z') - Date.parse(today + 'T00:00:00Z')) / 86400000) };
  }
  return null;
}
/** The visit days typed into the study form, as numbers. What is not a day is left out. */
export const typedDays = (s: string) => [...new Set(s.split(/[\s,;]+/).filter(Boolean).map(x => Number(x.replace(/^d(ay)?\s*-?/i, ''))).filter(d => Number.isInteger(d) && d >= 0 && d <= 730))].sort((a, b) => a - b);
/** The visit a photograph belongs to: its own column, or (for one kept in Drive, which carries no column) the "Day 14" its
    caption starts with. */
export const photoVisit = (r: { visit?: number | null; caption: string }): number | null => { if (typeof r.visit === 'number') return r.visit; const m = /^(?:Day|Hari) (\d{1,3})\b/.exec(r.caption); return m ? Number(m[1]) : null; };
