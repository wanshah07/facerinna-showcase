import { dateLocale } from './i18n';
import { useEffect, useState } from 'react';
import { DEFAULTS } from 'virtual:fx-site-defaults';
import { supabase } from './supabase';

/* Testimonials: a member's own star rating and words about FACERINNA or one of its products.
   A member reads and writes only their own (public.fx_testimonials, by row-level security); nothing is public
   until a moderator approves it; everyone else reads the approved ones through one function that hands out
   only what is safe to show (fx_testimonials_public). See supabase/migrations/0036_fx_testimonials.sql. */

export type ShowAs = 'full' | 'initial' | 'anon';
export type TStatus = 'pending' | 'approved' | 'hidden';
export interface Testimonial {
  id: string; user_id: string; rating: number; product: string; body: string; show_as: ShowAs; display_name: string;
  status: TStatus; mod_note: string; decided_at: string | null; created_at: string; updated_at: string;
}
/** What the public may see of an approved testimonial. `month` is YYYY-MM; an empty name is "Anonymous". */
export interface PublicTestimonial { rating: number; body: string; name: string; product: string; month: string }
export interface PublicSet { count: number; average: number | null; items: PublicTestimonial[] }

export const BODY_MIN = 10, BODY_MAX = 600;
export const COLUMNS = 'id,user_id,rating,product,body,show_as,display_name,status,mod_note,decided_at,created_at,updated_at';

const text = (v: unknown, max: number) => (typeof v === 'string' ? v : '').slice(0, max);
/** The answer of fx_testimonials_public, checked field by field before anything is drawn from it. */
export function readPublic(v: unknown): PublicSet {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const items = (Array.isArray(o.items) ? o.items : []).map(x => {
    const r = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
    return { rating: Math.min(5, Math.max(1, Math.round(Number(r.rating)) || 0)), body: text(r.body, BODY_MAX), name: text(r.name, 80), product: text(r.product, 120), month: /^\d{4}-\d{2}$/.test(String(r.month)) ? String(r.month) : '' };
  }).filter(r => r.body && r.rating >= 1);
  const count = Number.isFinite(Number(o.count)) ? Math.max(0, Math.round(Number(o.count))) : 0;
  const average = count > 0 && Number.isFinite(Number(o.average)) && o.average != null ? Number(o.average) : null;
  return { count, average, items };
}
export async function loadPublic(limit = 24): Promise<PublicSet> {
  const { data, error } = await supabase.rpc('fx_testimonials_public', { p_limit: limit });
  if (error) throw error;
  return readPublic(data);
}

/** "2026-12" as "December 2026" (or "Disember 2026"). */
export function monthYear(month: string, ms: boolean): string {
  const m = /^(\d{4})-(\d{2})$/.exec(month); if (!m) return '';
  return new Date(Number(m[1]), Number(m[2]) - 1, 1).toLocaleDateString(ms ? 'ms-MY' : dateLocale(), { month: 'long', year: 'numeric' });
}

type Named = { name?: unknown; off?: unknown };
const names = (rows: unknown): string[] => (Array.isArray(rows) ? (rows as Named[]) : []).filter(r => r && r.off !== true && typeof r.name === 'string' && r.name.trim()).map(r => String(r.name).trim().slice(0, 120));

/** The products of the main page (Main page, Full range series): the saved list when one is live, otherwise the
    page's own. A testimonial names one of these, or none for FACERINNA in general. */
export function useSiteProducts(): string[] {
  const [list, setList] = useState<string[]>(() => names((DEFAULTS.range ?? {}).products));
  useEffect(() => {
    let on = true;
    supabase.from('fx_site').select('key,data').eq('key', 'range').eq('live', true).then(({ data }) => {
      const row = ((data ?? []) as { key: string; data: Record<string, unknown> }[]).find(r => r.key === 'range');
      const saved = names(row?.data?.products);
      if (on && saved.length) setList(saved);
    });
    return () => { on = false; };
  }, []);
  return list;
}
