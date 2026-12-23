import { useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, ChevronsUpDown } from 'lucide-react';
import { createPaginatedRowModel, createSortedRowModel, rowPaginationFeature, rowSortingFeature, sortFn_basic, sortFn_datetime, tableFeatures, useTable, type ColumnDef, type SortingState } from '@tanstack/react-table';
import { cn } from '@/lib/utils';
import { useLang, z } from '@/lib/i18n';
import { Table, TableBody, TableCell, TableHead, TableHeader } from '@/components/ui/animated-table-rows';

/* A table to sort and to page through, from the pasted "table-2" (TanStack Table), in the portal's own colours. It is told its columns
   and its rows and knows nothing of what they are. Its tick boxes and their "mark as paid" are left out: there is nothing here to do
   to several rows at once. A column that a phone has no room for is put away by `hide`; what it says then belongs in another cell, and
   the rows can still be sorted by it (`Sort by`). A heading sorts one way, then the other, then back to the order the list began with. */
const FEATURES = tableFeatures({ rowSortingFeature, rowPaginationFeature, sortedRowModel: createSortedRowModel(), paginatedRowModel: createPaginatedRowModel(), sortFns: { basic: sortFn_basic, datetime: sortFn_datetime } });
export interface Col<T> { id: string; head: string; cell: (row: T) => ReactNode; /** what it is sorted by; without it the column is not sorted */ by?: (row: T) => string | number; /** shown from this width on */ hide?: 'sm' | 'md' | 'lg' | 'xl'; /** the heading is for a screen reader only */ quiet?: boolean; className?: string }
const HIDE = { sm: 'hidden sm:table-cell', md: 'hidden md:table-cell', lg: 'hidden lg:table-cell', xl: 'hidden xl:table-cell' };

export function DataTable<T>({ rows, cols, rowId, start, size = 10, label, none, noun, onOpen, rowProps, testid }: { rows: T[]; cols: Col<T>[]; rowId: (row: T) => string; start?: { id: string; desc: boolean }; size?: number; label: string; none: string; /** "6 patients" */ noun: (n: number) => string; onOpen?: (row: T) => void; rowProps?: (row: T) => Record<string, string>; testid?: string }) {
  const { lang } = useLang(); const ms = lang === 'ms'; const tt = (en: string, my: string) => (ms ? my : z(en));
  const [sorting, setSorting] = useState<SortingState>(start ? [start] : []);
  const columns: ColumnDef<typeof FEATURES, T & object>[] = cols.map(c => ({ id: c.id, accessorFn: (r: T) => c.by?.(r) ?? '', enableSorting: Boolean(c.by), sortFn: 'basic' }));
  const table = useTable({ features: FEATURES, data: rows as (T & object)[], columns, getRowId: r => rowId(r), state: { sorting }, onSortingChange: setSorting, initialState: { pagination: { pageIndex: 0, pageSize: size } } });
  const pages = Math.max(1, table.getPageCount()), page = Math.min(table.state.pagination.pageIndex, pages - 1); const of = (id: string) => cols.find(c => c.id === id)!;
  const press = (id: string) => { const now = sorting[0]; setSorting(now?.id !== id ? [{ id, desc: false }] : !now.desc ? [{ id, desc: true }] : start && start.id !== id ? [start] : start ? [{ id, desc: false }] : []); };
  const sorts = cols.filter(c => c.by), narrow = sorts.some(c => c.hide);
  const arrow = 'grid h-9 w-9 place-items-center rounded-lg border border-line bg-white text-ink transition hover:border-brand disabled:opacity-40';
  return (
    <div className="overflow-hidden rounded-xl border border-line bg-white" data-testid={testid}>
      {narrow && <label className="flex items-center gap-2 border-b border-line bg-page/40 px-3 py-2 text-sm lg:hidden"><span className="shrink-0 text-ink-soft">{tt('Sort by', 'Susun mengikut')}</span>
        <select className="field min-w-0 !w-auto flex-1 !py-1.5 text-sm" value={sorting[0] ? `${sorting[0].id}:${sorting[0].desc ? 1 : 0}` : ''} onChange={e => { const [id, desc] = e.target.value.split(':'); setSorting(id ? [{ id, desc: desc === '1' }] : []); }} data-testid="table-sort">
          {!sorting[0] && <option value="">{tt('Choose', 'Pilih')}</option>}{sorts.flatMap(c => [<option key={c.id} value={`${c.id}:0`}>{c.head}</option>, <option key={c.id + '-'} value={`${c.id}:1`}>{`${c.head} (${tt('the other way round', 'terbalik')})`}</option>])}</select></label>}
      <Table aria-label={label}>
        <TableHeader>{table.getHeaderGroups().map(g => <tr key={g.id}>{g.headers.map(h => { const c = of(h.column.id), way = h.column.getIsSorted(); return (
          <TableHead key={h.id} scope="col" className={cn('h-10 py-1', c.hide && HIDE[c.hide], c.className)} aria-sort={way ? (way === 'asc' ? 'ascending' : 'descending') : undefined}>
            {c.quiet ? <span className="sr-only">{c.head}</span> : !c.by ? c.head : <button type="button" className="-mx-1 inline-flex min-h-[2rem] items-center gap-1 rounded-md px-1 font-semibold uppercase tracking-wide hover:text-ink" onClick={() => press(c.id)} data-sort={c.id}>{c.head}
              {way === 'asc' ? <ArrowUp className="h-3.5 w-3.5" aria-hidden /> : way === 'desc' ? <ArrowDown className="h-3.5 w-3.5" aria-hidden /> : <ChevronsUpDown className="h-3.5 w-3.5 opacity-60" aria-hidden />}</button>}
          </TableHead>); })}</tr>)}</TableHeader>
        <TableBody>
          {table.getRowModel().rows.map(r => (
            <tr key={r.id} {...rowProps?.(r.original)} className={cn('border-b border-line/70 transition-colors', onOpen && 'cursor-pointer hover:bg-brand-soft/40')} onClick={onOpen ? e => { if (!(e.target as Element).closest('a,button')) onOpen(r.original); } : undefined}>
              {r.getAllCells().map(x => { const c = of(x.column.id); return <TableCell key={x.id} className={cn('min-w-0 break-words', c.hide && HIDE[c.hide], c.className)}>{c.cell(r.original)}</TableCell>; })}
            </tr>))}
          {rows.length === 0 && <tr><TableCell colSpan={cols.length} className="h-24 text-center text-ink-soft">{none}</TableCell></tr>}
        </TableBody>
      </Table>
      <div className="flex min-h-[3.25rem] flex-wrap items-center justify-between gap-3 border-t border-line bg-page/40 px-3 py-2">
        <p className="text-sm text-ink-soft" role="status" data-testid="table-count">{noun(rows.length)}</p>
        {pages > 1 && <div className="flex items-center gap-1.5">
          <button type="button" className={arrow} onClick={() => table.previousPage()} disabled={!table.getCanPreviousPage()} aria-label={tt('Previous page', 'Halaman sebelumnya')}><ChevronLeft className="h-4 w-4" aria-hidden /></button>
          <span className="px-1 text-sm tabular-nums text-ink-soft" data-testid="table-page">{ms ? `Halaman ${page + 1} daripada ${pages}` : z(`Page ${page + 1} of ${pages}`)}</span>
          <button type="button" className={arrow} onClick={() => table.nextPage()} disabled={!table.getCanNextPage()} aria-label={tt('Next page', 'Halaman seterusnya')}><ChevronRight className="h-4 w-4" aria-hidden /></button>
        </div>}
      </div>
    </div>
  );
}
