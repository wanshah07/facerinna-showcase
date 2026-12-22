import type { L } from './instruments';
import type { View } from './photos';

/* Photographs that may be set side by side: taken by the same side (the participant, or the clinic), with the same equipment,
   of the same view. Everything here is worked out from the entries themselves. */
export const VIEWS: Record<Exclude<View, ''>, L> = { front: ['Front', 'Hadapan'], left: ['Left side', 'Sisi kiri'], right: ['Right side', 'Sisi kanan'], close: ['Close view', 'Jarak dekat'] };
export interface Taken { source?: 'participant' | 'clinic'; device?: string; view?: View }
export const setKey = (p: Taken) => `${p.source ?? 'participant'}|${(p.device ?? '').trim().toLowerCase()}|${p.view ?? ''}`;
export interface PhotoSet<T> { key: string; of: T; at: Map<number, T[]> }
/** The sets in a list that has the newest first: the one with a photograph at the most visits leads, the clinic's before the
    participant's where they are equal. A photograph of no visit is in none. */
export function photoSetsOf<T extends Taken>(photos: readonly T[], visits: readonly number[], dayOf: (p: T) => number | null): PhotoSet<T>[] {
  const out = new Map<string, PhotoSet<T>>();
  for (const p of photos) { const d = dayOf(p); if (d === null || !visits.includes(d)) continue; const k = setKey(p); let s = out.get(k); if (!s) { s = { key: k, of: p, at: new Map() }; out.set(k, s); } s.at.set(d, [...(s.at.get(d) ?? []), p]); }
  return [...out.values()].sort((a, b) => b.at.size - a.at.size || Number(b.of.source === 'clinic') - Number(a.of.source === 'clinic'));
}
/** For each visit the photograph to show: all of one set where a set has every visit, else the newest of each. */
export function bestOf<T extends Taken>(photos: readonly T[], visits: readonly number[], dayOf: (p: T) => number | null): Map<number, T> {
  const whole = photoSetsOf(photos, visits, dayOf).find(s => s.at.size === new Set(visits).size); const out = new Map<number, T>();
  for (const v of visits) { const p = whole ? whole.at.get(v)![0] : photos.find(x => dayOf(x) === v); if (p) out.set(v, p); } return out;
}
