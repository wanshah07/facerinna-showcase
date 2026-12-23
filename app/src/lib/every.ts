import { supabase } from './supabase';

/** Is this the database saying that the table, the function or the column is not there (a migration that has not run yet)? Everything else
    is a read that failed, and a page says so: a list that could not be read must never look like an empty one. */
export const notThere = (e: unknown) => ['42P01', '42883', '42703', 'PGRST202', 'PGRST204', 'PGRST205'].includes(String((e as { code?: unknown } | null)?.code ?? ''));

const PAGE = 1000, IDS = 100;
/** Every row of a table, a thousand at a time: more than that is not sent in one answer. */
export async function every<T>(table: string, cols: string, order: string, only?: { col: string; ids: string[] }): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const q = supabase.from(table).select(cols); const { data, error } = await (only ? q.in(only.col, only.ids) : q).order(order).range(from, from + PAGE - 1);
    if (error) throw error; const got = (Array.isArray(data) ? data : []) as T[]; out.push(...got); if (got.length < PAGE) return out;
  }
}
/** The same for the rows of these tickets only, a hundred tickets at a time: an address can only be so long. */
export async function everyOf<T>(table: string, cols: string, order: string, col: string, ids: string[]): Promise<T[]> {
  const out: T[] = []; for (let i = 0; i < ids.length; i += IDS) out.push(...await every<T>(table, cols, order, { col, ids: ids.slice(i, i + IDS) })); return out;
}
