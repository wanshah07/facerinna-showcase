import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useLang } from '../lib/i18n';
import { SEGMENTS } from '../lib/segments';
import Work from './Work';

/* Projects, as the flow of the work itself. Every segment that has steps of its own (events, clinic activation,
   studies) is shown here as its flow: pick the segment, see where each record stands, press a step to list
   what stands there. The earlier project list (cards from the workbook, and the portal's own list) is one
   link away. */
const WITH_FLOW = SEGMENTS.filter(s => s.flow);

export default function ProjectFlows() {
  const { lang } = useLang(); const ms = lang === 'ms';
  const [key, setKey] = useState(() => { try { const k = sessionStorage.getItem('fx.projects.seg'); return WITH_FLOW.some(s => s.key === k) ? k as string : WITH_FLOW[0].key; } catch { return WITH_FLOW[0].key; } });
  const pick = (k: string) => { setKey(k); try { sessionStorage.setItem('fx.projects.seg', k); } catch { /* not kept */ } };
  const sg = WITH_FLOW.find(s => s.key === key) ?? WITH_FLOW[0];
  return (
    <>
      <div className="flex flex-wrap items-center gap-2 border-b border-line bg-white/70 px-4 py-2 2xl:px-10" data-testid="project-flows">
        <span className="mr-1 text-sm font-semibold">{ms ? 'Projek mengikut aliran' : 'Projects by flow'}</span>
        <div className="flex flex-wrap rounded-xl border border-line bg-white p-0.5" role="tablist">{WITH_FLOW.map(s => (
          <button key={s.key} type="button" role="tab" aria-selected={s.key === sg.key} data-seg-tab={s.key} onClick={() => pick(s.key)}
            className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${s.key === sg.key ? 'bg-brand-deep text-white' : 'text-ink-soft hover:bg-page'}`}>{ms ? s.ms : s.label}</button>))}</div>
        <Link to="/work/projects/list" className="ml-auto text-sm font-semibold text-brand-deep hover:underline">{ms ? 'Senarai projek' : 'Project list'}</Link>
      </div>
      <Work key={sg.key} kind="activation" segment={sg} startView="flow" />
    </>
  );
}
