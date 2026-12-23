import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ClipboardPenLine } from 'lucide-react';
import { reportClinics, reportLines, type ReportClinic, type ReportLine } from '../lib/reports';
import { useTt } from '../admin/words';
import { Badge, Empty, fmtDate } from './ui';

/** The reports of one or more studies, a line for each clinic: for a doctor their own clinic, for the study team all of them.
    Nothing is drawn before the database has them (migration 0059). `quiet`: nothing at all while there is nobody to report on. */
export default function StudyReports({ studies, quiet = false, none = null }: { /** shown in the place of an empty quiet list */ none?: ReactNode; studies: { id: string; title: string }[]; quiet?: boolean }) {
  const { tt } = useTt(); const [rows, setRows] = useState<{ s: { id: string; title: string }; c: ReportClinic }[] | null>(null); const [lines, setLines] = useState<ReportLine[]>([]); const key = studies.map(s => s.id).join();
  useEffect(() => { let live = true; setRows(null); if (!key) { setRows([]); return; } void Promise.all([reportLines(studies.length === 1 ? studies[0].id : undefined), ...studies.map(s => reportClinics(s.id))]).then(([l, ...c]) => { if (!live || !l) return; setLines(l as ReportLine[]); setRows(studies.flatMap((s, i) => ((c[i] as ReportClinic[] | null) ?? []).map(x => ({ s, c: x })))); }); return () => { live = false; }; }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!rows) return null; if (quiet && !rows.length) return <>{none}</>;
  return (
    <section className="sect mb-5" data-testid="study-reports"><h2 className="sect-head flex items-center gap-2"><ClipboardPenLine className="h-5 w-5 text-brand-deep" aria-hidden />{tt('Study reports', 'Laporan kajian')}</h2>
      <p className="mb-3 text-sm text-ink-soft">{tt('A draft with the tables and charts already in it. A doctor or assessor of the clinic completes it with photographs of every visit, and signs it.', 'Draf dengan jadual dan carta yang sudah tersedia. Doktor atau penilai klinik melengkapkannya dengan gambar setiap lawatan, dan menandatanganinya.')}</p>
      {rows.length === 0 ? <Empty>{tt('No participant of this study has chosen a clinic yet.', 'Belum ada peserta kajian ini yang memilih klinik.')}</Empty> :
        <ul className="fill [--least:20rem]">{rows.map(({ s, c }) => { const own = lines.filter(l => l.study_id === s.id && l.clinic_id === c.id && !l.is_test), draft = own.find(l => l.status === 'draft'), final = own.filter(l => l.status === 'final').sort((a, b) => b.version - a.version)[0]; const to = `/study-report/${s.id}/${c.id}`;
          return <li key={s.id + c.id} className="grid min-w-0 content-between gap-3 rounded-xl border border-line bg-white p-3" data-report={`${s.id}:${c.id}`}>
            <div className="min-w-0"><p className="break-words font-semibold">{studies.length > 1 || quiet ? s.title : c.name}</p><p className="text-sm text-ink-soft">{c.people} {tt('take part', 'menyertai')}{c.tests ? ` · ${c.tests} ${tt('test', 'ujian')}` : ''}</p>
              <p className="mt-1 flex flex-wrap items-center gap-1.5 text-sm">{final && <><Badge tone="green">{tt('final', 'muktamad')}</Badge>v{final.version} · {fmtDate(final.final_at!)}</>}{draft && <><Badge tone="amber">{tt('draft', 'draf')}</Badge>v{draft.version} · {fmtDate(draft.updated_at)}</>}</p></div>
            <div className="flex flex-wrap gap-2">{(c.people > 0 || own.length > 0) && <Link to={to} className="btn">{draft ? tt('Open the draft', 'Buka draf') : final ? tt('Open the report', 'Buka laporan') : tt('Write the report', 'Tulis laporan')}</Link>}{c.tests > 0 && <Link to={`${to}?tests=1`} className="btn-ghost">{tt('Try it with the test tickets', 'Cuba dengan tiket ujian')}</Link>}</div></li>; })}</ul>}
    </section>
  );
}
