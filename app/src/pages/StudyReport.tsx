import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, CircleAlert, Eye, FilePlus2, PenLine, Plus, Printer, Save, Share2, Trash2, Wand2 } from 'lucide-react';
import { message } from '../lib/supabase';
import { useAuth } from '../auth/AuthProvider';
import { kindOf, useDoctor } from '../lib/doctor';
import { getContent, type Controller } from '../lib/content';
import { useForms } from '../lib/forms';
import { two } from '../lib/i18n';
import { leavingNow } from '../lib/leaving';
import { noteView } from '../lib/recordTrail';
import { OUTCOME, SEVERITY, whatText, word } from '../lib/reactions';
import { day, figures, gaps, photoSets, shotsFor, suggest, vno, type Body, type Cover, type Gap, type Person, type Photo, type ReportData, type Shot as Picked } from '../lib/reportFigures';
import { drawReport, firstBody, RELATED, type ReportOf, type Signer } from '../lib/studyReport';
import { EXCLUDE_EN } from '../lib/reportForms';
import { EQUIPMENT } from '../lib/reportEquipment';
import { VIEWS } from '../lib/photoSets';
import { getReport, loadCopies, loadPhotos, removeReport, reportData, reportLines, saveReport, signReport, storeCopies, withCover, type ReportLine, type ReportRow } from '../lib/reports';
import { visitName } from '../lib/instruments';
import { useTt } from '../admin/words';
import { Badge, Note, Page, Spinner, fmtDate, fmtWhen } from '../components/ui';

/* The study report of one clinic: a draft its doctor, assessor or the study team writes beside the figures the portal has
   already worked out, then a final version a doctor or assessor of the clinic signs. The page on the right is the report itself, drawn by the same code
   as the printed one. What is typed is saved by itself a moment later; the figures are never typed. */
const EYES: Cover = [0.34, 0.11];
type Said = { tone: 'ok' | 'error'; text: string } | null;

/** One line or a few lines of the report. */
function Line({ id, label, hint, value, onChange, rows, max = 300, eg, list }: { id: string; /** the id of a list to choose from */ list?: string; label: string; hint?: string; value: string; onChange: (v: string) => void; rows?: number; max?: number; eg?: string }) {
  const p = { id: `rp-${id}`, className: 'field', maxLength: max, value, placeholder: eg, onChange: (e: { target: { value: string } }) => onChange(e.target.value), 'aria-describedby': hint ? `rp-${id}-h` : undefined };
  return <div className="min-w-0"><label className="label" htmlFor={`rp-${id}`}>{label}</label>{rows ? <textarea rows={rows} {...p} /> : <input list={list} {...p} />}{hint && <p id={`rp-${id}-h`} className="mt-1 text-xs text-ink-mute">{hint}</p>}</div>;
}
/** One visit of a volunteer: the photograph, whole, and the bar over the eyes. */
function Shot({ visit, first, photos, value, pics, onPick, onCover }: { visit: number; first: number; photos: Photo[]; value: Picked | undefined; pics: Map<string, string>; onPick: (id: string) => void; onCover: (c: Cover) => void }) {
  const { tt, ms } = useTt(); const src = value && pics.get(value.id), cover = value?.cover ?? null; const name = `${visit === first ? tt('Baseline', 'Garis dasar') : `D${visit}`}`;
  const slide = (label: string, v: number, min: number, max: number, to: (n: number) => void) => <label className="block text-xs text-ink-soft">{label}<input type="range" className="block h-11 w-full accent-[#276AA5]" min={min} max={max} step={1} value={Math.round(v * 100)} onChange={e => to(Number(e.target.value) / 100)} aria-label={`${name}: ${label}`} /></label>;
  return (
    <div className="grid min-w-0 content-start gap-2" data-shot={visit}><p className="text-sm font-semibold">{name}</p>
      <div className="grid h-56 place-items-center overflow-hidden rounded-xl bg-page">{src ? <span className="relative inline-block max-h-56"><img src={src} alt={name} className="block max-h-56 max-w-full" />{cover && <span className="absolute inset-x-0 bg-black" style={{ top: `${cover[0] * 100}%`, height: `${cover[1] * 100}%` }} data-bar />}</span> : <span className="px-3 text-center text-sm text-ink-mute">{value ? tt('Loading the photo', 'Memuatkan gambar') : tt('No photograph chosen', 'Tiada gambar dipilih')}</span>}</div>
      <select className="field !py-2" value={value?.id ?? ''} onChange={e => onPick(e.target.value)} aria-label={`${name}: ${tt('which photograph', 'gambar yang mana')}`}>{!value && <option value="">{tt('Choose', 'Pilih')}</option>}{photos.map(p => <option key={p.id} value={p.id}>{p.day === null ? tt('No visit', 'Tiada lawatan') : visitName(p.day, ms)} · {fmtDate(p.on)}{p.device ? ` · ${p.device}` : ''}{p.view ? ` · ${two(VIEWS[p.view])}` : ''}</option>)}</select>
      {value && <label className="flex min-h-[2.75rem] items-center gap-2 text-sm"><input type="checkbox" className="h-5 w-5 accent-[#276AA5]" checked={cover !== null} onChange={e => onCover(e.target.checked ? EYES : null)} data-testid={`cover-${visit}`} />{tt('Cover the eyes', 'Tutup bahagian mata')}</label>}
      {cover && <>{slide(tt('Up or down', 'Atas atau bawah'), cover[0], 0, 95, n => onCover([Math.min(n, 1 - cover[1]), cover[1]]))}{slide(tt('Height of the bar', 'Tinggi jalur'), cover[1], 3, 40, n => onCover([Math.min(cover[0], 1 - n), n]))}</>}
    </div>);
}

export default function StudyReport() {
  const { study = '', clinic = '' } = useParams(); const [q, setQ] = useSearchParams(); const tests = q.get('tests') === '1'; const asked = q.get('v');
  const { can } = useAuth(); const { doctor, isDoctor, ready } = useDoctor(); const { tt, lang } = useTt(); const { forms, asked: formsIn } = useForms(); const team = can('case_studies');
  const [data, setData] = useState<ReportData | null>(null); const [lines, setLines] = useState<ReportLine[]>([]); const [body, setBody] = useState<Body | null>(null); const [row, setRow] = useState<ReportRow | null>(null);
  const [err, setErr] = useState(''); const [said, setSaid] = useState<Said>(null); const [busy, setBusy] = useState(false); const [saving, setSaving] = useState<'' | 'wait' | 'busy' | 'stuck'>(''); const [pics, setPics] = useState(new Map<string, string>()); const [tool, setTool] = useState(''); const [company, setCompany] = useState({ name: 'My Virtue Rinna Sdn Bhd', address: '' });
  const frame = useRef<HTMLIFrameElement>(null); const rev = useRef(0); const kept = useRef(''); const now = useRef<Body | null>(null); const flight = useRef<Promise<boolean> | null>(null); const allowed = team || (isDoctor && doctor?.clinic_id === clinic);
  const final = row?.status === 'final'; now.current = final ? null : body;

  const mine = (l: ReportLine[] | null) => (l ?? []).filter(x => x.clinic_id === clinic && x.is_test === tests).sort((a, b) => b.version - a.version);
  const load = useCallback(async (open: string | null) => {
    setErr(''); setSaid(null); setRow(null); setBody(null); setSaving('');
    try {
      const [d, l] = await Promise.all([reportData(study, clinic, tests), reportLines(study)]); const own = mine(l); setLines(own); setData(d);
      const pick = own.find(x => x.id === open) ?? own.find(x => x.status === 'draft') ?? (own.length ? own[0] : null); const r = pick ? await getReport(pick.id) : null;
      const b = r ? r.body : firstBody(d); rev.current = r && r.status === 'draft' ? r.rev : 0; kept.current = JSON.stringify(b); setRow(r); setBody(b);
      void noteView(d.subjects.map(s => s.id).filter((x): x is string => Boolean(x)), 'opened');
    } catch (e) { setErr(message(e)); }
  }, [study, clinic, tests]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (allowed) void load(asked); }, [allowed, load, asked]);
  useEffect(() => { void getContent(['pdpa.controller']).then(c => { const v = c['pdpa.controller'] as Controller | undefined; if (v?.name) setCompany({ name: v.name, address: v.address ?? '' }); }).catch(() => undefined); }, []);

  /* the figures a final was signed with, or those of today */
  const shown = final && row?.snapshot ? row.snapshot : data;
  const photoKey = (shown?.photos ?? []).map(p => p.id).join(); const wanted = useMemo(() => shown?.photos ?? [], [photoKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const from = final ? row!.id : ''; const have = useRef({ from: '', ids: new Set<string>() });
  /* a draft shows the photographs of the tickets, a final the copies it keeps: the one is never taken for the other */
  useEffect(() => {
    let live = true; if (have.current.from !== from) { have.current = { from, ids: new Set() }; setPics(new Map()); } const { ids } = have.current; const got = (id: string, src: string) => { ids.add(id); setPics(m => new Map(m).set(id, src)); }; const todo = wanted.filter(p => !ids.has(p.id));
    void (from ? loadCopies(from, todo, got, () => live) : loadPhotos(todo, got, () => live)).catch(() => undefined); return () => { live = false; };
  }, [wanted, from]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = useCallback((): Promise<boolean> => {
    if (flight.current) return flight.current.then(() => (now.current && JSON.stringify(now.current) !== kept.current ? save() : true));
    const b = now.current; if (!b) return Promise.resolve(true); const text = JSON.stringify(b); if (text === kept.current && rev.current > 0) return Promise.resolve(true); setSaving('busy');
    const p = saveReport(study, clinic, tests, b, rev.current).then(r => { rev.current = r.rev; kept.current = text; setRow(r); setSaid(null); setSaving(''); return true; }, e => { setSaving('stuck'); setSaid({ tone: 'error', text: message(e) }); return false; }).finally(() => { flight.current = null; });
    flight.current = p; return p;
  }, [study, clinic, tests]);
  /* saved by itself, a moment after the last change; what could not be saved is said, and tried again only when asked */
  useEffect(() => { if (!body || final || saving === 'stuck' || JSON.stringify(body) === kept.current) return; setSaving('wait'); const t = setTimeout(() => void save(), 2500); return () => clearTimeout(t); }, [body, final, save]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const dirty = () => Boolean(now.current) && JSON.stringify(now.current) !== kept.current; const f = (e: BeforeUnloadEvent) => { if (dirty() && !leavingNow()) e.preventDefault(); };
    addEventListener('beforeunload', f); return () => { removeEventListener('beforeunload', f); if (dirty()) void save(); };
  }, [save]);

  const fig = useMemo(() => (shown && body && formsIn ? figures(shown, body, forms) : null), [shown, body, forms, formsIn]);
  const left = useMemo(() => (data && body && fig && !final ? gaps(data, body, fig, forms) : []), [data, body, fig, forms, final]);
  const signer: Signer | null = final ? row?.signer ?? null : isDoctor && doctor && doctor.clinic_id === clinic ? { name: doctor.display_name, kind: kindOf(doctor), qualifications: doctor.qualifications || doctor.training, specialty: doctor.specialty, mmc_no: doctor.mmc_no } : null;
  const may = useMemo(() => new Set(final ? row?.now ?? [] : (data?.photos ?? []).filter(p => p.show).map(p => p.id)), [final, row, data]);
  const make = useCallback(async (outside: boolean): Promise<ReportOf | null> => {
    if (!shown || !body) return null; const p = new Map<string, string>(); for (const x of body.people) for (const s of x.shots) { const src = pics.get(s.id); if (src) p.set(s.id, final ? src : await withCover(s.id, src, s.cover)); }
    return { data: shown, body, forms, number: row?.number ?? `${tests ? 'TEST-' : ''}${shown.study.code} (no number yet)`, version: row?.version ?? 1, final, finalAt: row?.final_at ?? null, signer, company, pics: p, outside, may };
  }, [shown, body, forms, row, final, pics, company, may, tests, signer?.name]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { let live = true; const t = setTimeout(() => void make(false).then(r => { const w = frame.current?.contentWindow, d = frame.current?.contentDocument; if (!live || !r || !w || !d) return; const y = w.scrollY; drawReport(d, r); w.scrollTo(0, y); }).catch(() => undefined), 350); return () => { live = false; clearTimeout(t); }; }, [make]);

  if (!ready && !team) return <Spinner label={tt('Loading', 'Memuatkan')} />; if (!allowed) return <Navigate to="/" replace />;
  const back = team ? '/admin/case-studies?tab=reports' : '/doctor/patients'; const title = tt('Study report', 'Laporan kajian');
  if (err) return <Page title={title}><Note tone="error">{err}</Note><Link to={back} className="btn-ghost mt-4"><ArrowLeft className="h-4 w-4" aria-hidden />{tt('Back', 'Kembali')}</Link></Page>;
  if (!shown || !body || !fig) return <Spinner label={tt('Loading the figures', 'Memuatkan angka')} />;

  const set = <K extends keyof Body>(k: K) => (v: Body[K]) => { setSaving(s => (s === 'stuck' ? '' : s)); setBody(b => (b ? { ...b, [k]: v } : b)); }; const put = (k: 'devices' | 'notes', key: string) => (v: string) => set(k)({ ...body[k], [key]: v });
  const must = left.filter(g => g.must); const canSign = isDoctor && doctor?.clinic_id === clinic; const asDoctor = canSign && kindOf(doctor!) === 'doctor'; const noName = canSign && (doctor!.display_name || '').trim().length < 3, noProof = canSign && (asDoctor ? !(doctor!.mmc_no || '').trim() : !(doctor!.qualifications || '').trim() && !(doctor!.training || '').trim()); const draftLine = lines.find(l => l.status === 'draft');
  const byNo = new Map(shown.subjects.map(s => [s.no, s])); const who = (n: number) => `${vno(n)}${byNo.get(n)?.ticket ? ` · ${byNo.get(n)!.ticket}` : ''}`;
  const taken = new Set(body.people.map(p => p.no)), sets = photoSets(shown, fig.visits).filter(x => !taken.has(x.no)), loose = (n: number) => shown.photos.filter(p => p.no === n && p.day === null).length; const whole = sets.filter(x => !x.missing.length), part2 = sets.filter(x => x.missing.length && loose(x.no) >= x.missing.length), short = sets.filter(x => x.missing.length && loose(x.no) < x.missing.length);
  const fresh = (no: number, used = new Set(body.people.flatMap(p => p.shots.map(s => s.id)))): Person => ({ no, shots: shotsFor(shown, no, fig.visits, used).map(s => ({ ...s, cover: EYES })) });
  /* what the photographs were taken with, where nothing is written yet */
  const addPeople = (list: Person[]) => { const by = new Map(shown.photos.map(p => [p.id, p.device ?? ''])); const with_ = [...new Set(list.flatMap(p => p.shots.map(s => by.get(s.id) ?? '')).filter(Boolean))]; setSaving(s => (s === 'stuck' ? '' : s)); setBody(b => (b ? { ...b, people: [...b.people, ...list], camera: b.camera.trim() ? b.camera : with_.join('; ') } : b)); };
  async function print(outside: boolean) {
    const win = window.open('', '_blank'); if (!win) { setSaid({ tone: 'error', text: message(new Error('The browser blocked the new tab. Allow pop-ups for this site and try again.')) }); return; }
    const r = await make(outside); if (!r) { win.close(); return; } drawReport(win.document, r); const d = win.document, bar = d.createElement('div'), b = d.createElement('button'); bar.className = 'bar'; b.textContent = 'Print or save as PDF'; b.addEventListener('click', () => win.print()); bar.append(b); d.body.prepend(bar); setTimeout(() => win.print(), 500);
    void noteView((data?.subjects ?? []).map(s => s.id).filter((x): x is string => Boolean(x)), 'printed');
  }
  async function sign() {
    if (!confirm(tt('Sign this report as final? Its words and figures can no longer be changed; a correction is a new version.', 'Tandatangani laporan ini sebagai muktamad? Perkataan dan angkanya tidak lagi boleh diubah; pembetulan dibuat sebagai versi baharu.'))) return;
    setBusy(true); setSaid(null); if (!await save() || !row) { setBusy(false); return; }
    try { await storeCopies(row.id, now.current?.people ?? [], pics); const r = await signReport(row.id, rev.current); kept.current = JSON.stringify(r.body); setRow(r); setBody(r.body); setLines(mine(await reportLines(study))); setSaid({ tone: 'ok', text: tt('Signed. This version is final.', 'Ditandatangani. Versi ini muktamad.') }); scrollTo({ top: 0 }); } catch (e) { setSaid({ tone: 'error', text: message(e) }); } setBusy(false);
  }
  async function newVersion() { if (draftLine) { setQ(tests ? { tests: '1' } : {}); void load(draftLine.id); return; } setBusy(true); try { const r = await saveReport(study, clinic, tests, body!, 0); rev.current = r.rev; kept.current = JSON.stringify(r.body); setRow(r); setBody(r.body); setLines(mine(await reportLines(study))); setQ(tests ? { tests: '1' } : {}, { replace: true }); setSaid(null); } catch (e) { setSaid({ tone: 'error', text: message(e) }); } setBusy(false); }
  async function remove() { if (!row || !confirm(final ? tt('Remove this test report?', 'Buang laporan ujian ini?') : tt('Remove this draft? What was written in it is gone.', 'Buang draf ini? Apa yang ditulis di dalamnya akan hilang.'))) return; setBusy(true); try { await flight.current; now.current = null; await removeReport(row.id); setQ(tests ? { tests: '1' } : {}, { replace: true }); await load(null); } catch (e) { setSaid({ tone: 'error', text: message(e) }); } setBusy(false); }
  const go = (part: Gap['part']) => { const e = document.getElementById(`rp-part-${part}`); e?.scrollIntoView({ behavior: 'smooth', block: 'start' }); e?.querySelector<HTMLElement>('input, textarea, select, button')?.focus({ preventScroll: true }); };
  const part = (id: Gap['part'], head: string, children: ReactNode) => <section className="seg scroll-mt-20" id={`rp-part-${id}`} data-testid={`part-${id}`}><h3>{head}</h3><div className="grid gap-3">{children}</div></section>;
  const state = final ? null : saving === 'busy' ? tt('Saving', 'Menyimpan') : saving === 'wait' ? tt('Not saved yet', 'Belum disimpan') : saving === 'stuck' ? tt('Could not be saved', 'Tidak dapat disimpan') : row ? `${tt('Saved', 'Disimpan')} ${fmtWhen(row.updated_at)}` : tt('Nothing written yet', 'Belum ada yang ditulis');
  const used = [...fig.compared.map(c => c.f), ...fig.agreed.map(a => a.f), ...fig.counted.map(c => c.f), ...fig.left];

  /* an instrument is written beside the measurements it is usually read for, where nothing is written yet */
  const addTool = (name: string, detail: string) => { const word = name.split(/[ ,]/)[0]; const devices = { ...body.devices }; for (const f of used) if (f.device?.startsWith(word) && !devices[f.key]?.trim()) devices[f.key] = name; setSaving(s => (s === 'stuck' ? '' : s)); setBody(b => (b ? { ...b, equipment: [...b.equipment, { name, detail }], devices, camera: b.camera.trim() || !/camera|VISIA/i.test(name) ? b.camera : name } : b)); };

  const actions = (
    <div className="flex flex-wrap items-center gap-2" data-testid="report-actions">
      {!final && <button type="button" className="btn-ghost" disabled={busy || saving === 'busy'} onClick={() => void save()} data-testid="report-save"><Save className="h-4 w-4" aria-hidden />{tt('Save the draft', 'Simpan draf')}</button>}
      <button type="button" className={final ? 'btn' : 'btn-ghost'} onClick={() => void print(false)} data-testid="report-print"><Printer className="h-4 w-4" aria-hidden />{final ? tt('Final report (PDF)', 'Laporan muktamad (PDF)') : tt('Draft report (PDF)', 'Draf laporan (PDF)')}</button>
      {body.people.length > 0 && <button type="button" className="btn-ghost" onClick={() => void print(true)} data-testid="report-outside"><Share2 className="h-4 w-4" aria-hidden />{tt('Copy for use outside the study', 'Salinan untuk kegunaan di luar kajian')}</button>}
      {!final && canSign && <button type="button" className="btn" disabled={busy || must.length > 0 || noName || noProof} onClick={() => void sign()} data-testid="report-sign"><PenLine className="h-4 w-4" aria-hidden />{tt('Sign as final', 'Tandatangan sebagai muktamad')}</button>}
      {final && <button type="button" className="btn-ghost" disabled={busy} onClick={() => void newVersion()} data-testid="report-new"><FilePlus2 className="h-4 w-4" aria-hidden />{draftLine ? tt('Open the draft of the next version', 'Buka draf versi seterusnya') : tt('Make a new version', 'Buat versi baharu')}</button>}
      {row && (!final || row.is_test) && <button type="button" className="btn-ghost text-rose-700" disabled={busy} onClick={() => void remove()} data-testid="report-remove"><Trash2 className="h-4 w-4" aria-hidden />{tt('Remove', 'Buang')}</button>}
    </div>);
  return (
    <Page title={title} eyebrow={shown.clinic.name} aside={<Link to={back} className="btn-ghost"><ArrowLeft className="h-4 w-4" aria-hidden />{tt('Back', 'Kembali')}</Link>}>
      <div className="grid gap-4" data-testid="study-report" data-state={final ? 'final' : 'draft'} data-lang={lang}>
        <section className="card grid gap-3 p-4">
          <div className="flex flex-wrap items-center gap-2"><Badge tone={final ? 'green' : 'amber'}>{final ? tt('final', 'muktamad') : tt('draft', 'draf')}</Badge>{tests && <Badge tone="red">{tt('test data', 'data ujian')}</Badge>}<span className="min-w-0 break-words font-semibold">{row ? `${row.number} v${row.version}` : tt('New report', 'Laporan baharu')} · {shown.study.title}</span>{state && <span className={`text-sm ${saving === 'stuck' ? 'font-semibold text-rose-700' : 'text-ink-soft'}`} aria-live="polite" data-testid="report-state">{state}</span>}</div>
          {final && row && <p className="text-sm text-ink-soft">{tt('Signed by', 'Ditandatangani oleh')} {row.signer?.name}, {fmtDate(row.final_at!)}</p>}
          {lines.length > 1 && <label className="block max-w-sm text-sm"><span className="label">{tt('Version', 'Versi')}</span><select className="field !py-2" value={row?.id ?? ''} onChange={e => { const v = e.target.value; void save().then(() => setQ({ ...(tests ? { tests: '1' } : {}), v })); }} data-testid="report-versions">{lines.map(l => <option key={l.id} value={l.id}>v{l.version} · {l.status === 'final' ? tt('final', 'muktamad') : tt('draft', 'draf')} · {fmtDate(l.final_at ?? l.updated_at)}</option>)}</select></label>}
          {tests && <Note tone="warn">{tt('Made from test tickets only, to try the report out. Every page is marked TEST, and it can be removed.', 'Dibuat daripada tiket ujian sahaja, untuk mencuba laporan. Setiap halaman ditandakan TEST, dan ia boleh dibuang.')}</Note>}
          {said && <Note tone={said.tone}>{said.text}</Note>}{actions}
          {!final && !canSign && <p className="text-sm text-ink-soft">{tt('A doctor or assessor of this clinic signs the report. You can prepare it.', 'Doktor atau penilai klinik ini menandatangani laporan. Anda boleh menyediakannya.')}</p>}
          {!final && (noName || noProof) && <Note tone="warn">{noName ? tt('Your name is printed on the report and is still missing.', 'Nama anda dicetak pada laporan dan masih belum diisi.') : asDoctor ? tt('Your MMC number is printed on the report and is still missing.', 'Nombor MMC anda dicetak pada laporan dan masih belum diisi.') : tt('Your qualification is printed on the report and is still missing.', 'Kelayakan anda dicetak pada laporan dan masih belum diisi.')} <Link to="/doctor/profile" className="font-semibold underline">{tt('My credentials', 'Kelayakan saya')}</Link></Note>}
        </section>
        {!final && (left.length > 0 ? <section className="card p-4" data-testid="report-gaps"><h2 className="font-semibold">{tt('Still to complete', 'Masih perlu dilengkapkan')}</h2><ul className="mt-2 flex flex-wrap gap-2">{left.map(g => <li key={g.part + g.text}><button type="button" onClick={() => go(g.part)} data-gap={g.part} data-must={g.must} className={`flex min-h-[2.75rem] items-center gap-2 rounded-xl border px-3 py-1.5 text-left text-sm ${g.must ? 'border-amber-300 bg-amber-50 font-semibold text-amber-900' : 'border-line bg-white'}`}><CircleAlert className="h-4 w-4 shrink-0" aria-hidden />{two([g.text, g.ms])}{g.must && <span className="sr-only"> ({tt('needed before signing', 'diperlukan sebelum menandatangani')})</span>}</button></li>)}</ul>{must.length > 0 && <p className="mt-2 text-xs text-ink-mute">{tt('The yellow ones are needed before the report can be signed.', 'Yang berwarna kuning diperlukan sebelum laporan boleh ditandatangani.')}</p>}</section>
          : <Note tone="ok"><span className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden />{tt('Everything the report needs is in.', 'Semua yang diperlukan oleh laporan telah ada.')}</span></Note>)}
        <div className={final ? 'grid gap-4' : 'grid items-start gap-4 xl:grid-cols-2 [&>*]:min-w-0'}>
          {!final && <div className="segs grid gap-4 [&>*]:min-w-0" data-testid="report-form">
            <p className="text-sm text-ink-soft">{tt('Write in English: the report is an English document. Use volunteer numbers (V01), never a name.', 'Tulis dalam bahasa Inggeris: laporan ini ialah dokumen berbahasa Inggeris. Gunakan nombor sukarelawan (V01), jangan sekali-kali nama.')}</p>
            {part('about', tt('Title, objective and product', 'Tajuk, objektif dan produk'), <>
              <Line id="title" label={tt('Title of the report', 'Tajuk laporan')} value={body.title} onChange={set('title')} eg={shown.study.title} />
              <Line id="objective" label={tt('Objective', 'Objektif')} value={body.objective} onChange={set('objective')} rows={3} max={3000} />
              <div className="grid gap-3 sm:grid-cols-2"><Line id="appearance" label={tt('Appearance of the product', 'Rupa produk')} value={body.appearance} onChange={set('appearance')} eg={tt('e.g. White cream', 'cth. White cream')} /><Line id="size" label={tt('Size', 'Saiz')} value={body.size} onChange={set('size')} eg={tt('e.g. 50 g', 'cth. 50 g')} /></div>
              {shown.batches.length > 0 ? <p className="text-sm"><b>{tt('Batch', 'Kelompok')}:</b> {shown.batches.map(b => b.batch).join(', ')} <span className="text-ink-mute">({tt('from the patients\' records', 'daripada rekod pesakit')})</span></p> : <Line id="batch" label={tt('Batch', 'Kelompok')} value={body.batch} onChange={set('batch')} hint={tt('No batch is written on a patient\'s record yet. Written there, it is taken from there.', 'Belum ada kelompok ditulis pada rekod pesakit. Jika ditulis di sana, ia diambil dari sana.')} />}</>)}
            {part('people', tt('Volunteers and ethics', 'Sukarelawan dan etika'), <>
              <p className="text-sm" data-testid="report-people"><b>{shown.subjects.length}</b> {tt('take part at this clinic', 'menyertai di klinik ini')}{shown.counts.withdrawn ? `, ${shown.counts.withdrawn} ${tt('withdrew', 'menarik diri')}` : ''}{shown.counts.waiting ? `, ${shown.counts.waiting} ${tt('not yet accepted', 'belum diterima')}` : ''}.</p>
              <Line id="inclusion" label={tt('Who could take part, one on each line', 'Siapa yang boleh menyertai, satu pada setiap baris')} value={body.inclusion} onChange={set('inclusion')} rows={4} max={3000} />
              <Line id="exclusion" label={tt('Who could not take part, one on each line', 'Siapa yang tidak boleh menyertai, satu pada setiap baris')} value={body.exclusion} onChange={set('exclusion')} rows={5} max={4000} />
              {!body.exclusion.trim() && <button type="button" className="btn-ghost justify-self-start" onClick={() => set('exclusion')(EXCLUDE_EN.join('\n'))}>{tt('Put in the usual list', 'Masukkan senarai biasa')}</button>}
              <Line id="withdrawal" label={tt('When a volunteer had to stop, one on each line', 'Bila sukarelawan perlu berhenti, satu pada setiap baris')} value={body.withdrawal} onChange={set('withdrawal')} rows={3} max={3000} />
              <Line id="rules" label={tt('What the volunteers had to keep to, one on each line', 'Apa yang perlu dipatuhi oleh sukarelawan, satu pada setiap baris')} value={body.rules} onChange={set('rules')} rows={3} max={3000} />
              <Line id="ethics" label={tt('Ethics approval', 'Kelulusan etika')} value={body.ethics} onChange={set('ethics')} rows={2} max={1000} hint={tt('The committee and its reference number, or why none was needed.', 'Jawatankuasa dan nombor rujukannya, atau sebab ia tidak diperlukan.')} /></>)}
            {part('tools', tt('Equipment', 'Peralatan'), <>
              <datalist id="rp-tools">{[...new Set([...body.equipment.map(x => x.name), ...EQUIPMENT.map(x => x.name)])].map(x => <option key={x} value={x} />)}</datalist>
              {body.equipment.length > 0 && <ul className="grid gap-2">{body.equipment.map((x, i) => <li key={x.name} className="grid items-end gap-2 rounded-xl border border-line p-3 sm:grid-cols-[minmax(0,1fr)_auto]" data-tool={x.name}><Line id={`tool-${i}`} label={x.name} value={x.detail} onChange={detail => set('equipment')(body.equipment.map((y, j) => (j === i ? { ...y, detail } : y)))} eg={tt('What it was used for, its serial number or settings', 'Kegunaannya, nombor siri atau tetapannya')} /><button type="button" className="btn-ghost text-rose-700" onClick={() => set('equipment')(body.equipment.filter((_, j) => j !== i))} aria-label={`${tt('Take out', 'Keluarkan')}: ${x.name}`}><Trash2 className="h-4 w-4" aria-hidden />{tt('Take out', 'Keluarkan')}</button></li>)}</ul>}
              <div><p className="label">{tt('Add equipment', 'Tambah peralatan')}</p><div className="picks picks-sm">{EQUIPMENT.filter(x => !body.equipment.some(y => y.name === x.name)).map(x => <button key={x.name} type="button" className="btn-ghost" data-add-tool={x.name} onClick={() => addTool(x.name, x.use)}><Plus className="h-4 w-4 shrink-0" aria-hidden />{x.name}</button>)}</div></div>
              <form className="grid items-end gap-2 sm:grid-cols-[minmax(0,1fr)_auto]" onSubmit={e => { e.preventDefault(); const t = tool.trim(); if (t && !body.equipment.some(y => y.name.toLowerCase() === t.toLowerCase())) addTool(t, ''); setTool(''); }}><Line id="tool-new" label={tt('Other equipment', 'Peralatan lain')} value={tool} onChange={setTool} max={120} eg={tt('Name, model and maker', 'Nama, model dan pembuat')} /><button className="btn-ghost" disabled={!tool.trim()} data-testid="tool-add"><Plus className="h-4 w-4" aria-hidden />{tt('Add', 'Tambah')}</button></form>
              <Line id="camera" label={tt('The photographs were taken with', 'Gambar diambil dengan')} value={body.camera} onChange={set('camera')} list="rp-tools" eg={tt('e.g. Mobile phone camera, on a stand at 40 cm', 'cth. Mobile phone camera, on a stand at 40 cm')} />
              {used.filter(f => f.device).map(f => <Line key={f.key} id={`dev-${f.key}`} label={`${tt('Instrument', 'Alat')}: ${two(f.title)}`} value={body.devices[f.key] ?? ''} onChange={put('devices', f.key)} list="rp-tools" eg={`${tt('Name, model and maker, e.g.', 'Nama, model dan pembuat, cth.')} ${f.device}`} />)}</>)}
            {part('method', tt('Method', 'Kaedah'), <>
              <div className="grid gap-3 sm:grid-cols-2"><Line id="area" label={tt('Test area', 'Kawasan ujian')} value={body.area} onChange={set('area')} eg={tt('e.g. Whole face', 'cth. Whole face')} /><Line id="use" label={tt('How the product was used', 'Cara produk digunakan')} value={body.use} onChange={set('use')} eg={tt('e.g. Twice a day after cleansing', 'cth. Twice a day after cleansing')} /></div>
              <Line id="others" label={tt('Other products allowed', 'Produk lain yang dibenarkan')} value={body.others} onChange={set('others')} eg={tt('e.g. A mild cleanser and a sunscreen', 'cth. A mild cleanser and a sunscreen')} />
              <Line id="steps" label={tt('The steps of the study, one on each line', 'Langkah kajian, satu pada setiap baris')} value={body.steps} onChange={set('steps')} rows={7} max={5000} />
              <Line id="deviations" label={tt('What did not go as planned (optional)', 'Apa yang tidak berjalan seperti dirancang (pilihan)')} value={body.deviations} onChange={set('deviations')} rows={2} max={3000} /></>)}
            {part('results', tt('Results', 'Keputusan'), <>
              <p className="text-sm text-ink-soft">{tt('The tables, charts, tests and sentences are made from the forms and cannot be typed. You can add a remark, or leave a measurement out: the report then says that it was left out.', 'Jadual, carta, ujian dan ayat dibuat daripada borang dan tidak boleh ditaip. Anda boleh menambah catatan, atau meninggalkan satu ukuran: laporan kemudian menyatakan bahawa ia ditinggalkan.')}</p>
              {!used.length && <Note tone="warn">{tt('No form with a score has been filled in yet. Fill in the forms on the patients\' records.', 'Belum ada borang berskor yang diisi. Isi borang pada rekod pesakit.')}</Note>}
              {used.map(f => { const off = body.left.includes(f.key); return <div key={f.key} className="grid gap-2 rounded-xl border border-line p-3" data-measure={f.key}><label className="flex min-h-[2.75rem] items-center gap-2 text-sm font-semibold"><input type="checkbox" className="h-5 w-5 accent-[#276AA5]" checked={!off} onChange={() => set('left')(off ? body.left.filter(k => k !== f.key) : [...body.left, f.key])} />{two(f.title)}</label>{!off && <Line id={`note-${f.key}`} label={tt('Remark (optional)', 'Catatan (pilihan)')} value={body.notes[f.key] ?? ''} onChange={put('notes', f.key)} rows={2} max={2000} />}</div>; })}</>)}
            {part('photos', tt('Photographs of every visit', 'Gambar setiap lawatan'), <>
              <p className="text-sm text-ink-soft">{tt('A volunteer in the report is shown at every visit, with the whole photograph.', 'Sukarelawan dalam laporan ditunjukkan pada setiap lawatan, dengan gambar penuh.')} ({fig.visits.map(v => day(v, fig.first)).join(', ')})</p>
              {!shown.photos.length && <Note tone="warn">{tt('Nobody has a photograph yet. A participant adds them on their ticket: one before, and one at each later visit.', 'Belum ada sesiapa mempunyai gambar. Peserta menambahnya pada tiket mereka: satu sebelum, dan satu pada setiap lawatan berikutnya.')}</Note>}
              {body.people.map((p, i) => { const own = shown.photos.filter(x => x.no === p.no); const change = (visit: number, n: Partial<Picked>) => set('people')(body.people.map((x, j) => (j !== i ? x : { ...x, shots: fig.visits.flatMap(v => { const s = x.shots.find(z => z.visit === v); return v === visit ? [{ cover: EYES as Cover, id: '', ...s, ...n, visit: v }] : s ? [s] : []; }) }))); const open = p.shots.length > 0 && p.shots.every(s => may.has(s.id));
                const more = fresh(p.no); return <div key={i} className="grid gap-3 rounded-xl border border-line p-3" data-person={p.no}><div className="flex flex-wrap items-center justify-between gap-2"><span className="font-semibold">{who(p.no)}</span><Badge tone={open ? 'green' : 'amber'}>{open ? tt('may be shown outside the study', 'boleh ditunjukkan di luar kajian') : tt('study record only', 'rekod kajian sahaja')}</Badge></div>
                  {own.length > 0 ? <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,9.5rem),1fr))] gap-3 [&>*]:min-w-0">{fig.visits.map(v => { const s = p.shots.find(x => x.visit === v && own.some(o => o.id === x.id)); return <Shot key={v} visit={v} first={fig.first} photos={own.filter(x => x.day === v || x.day === null)} value={s} pics={pics} onPick={id => change(v, { id })} onCover={cover => change(v, { cover })} />; })}</div> : <p className="text-sm text-ink-soft">{tt('Their photographs are no longer there.', 'Gambarnya sudah tiada.')}</p>}
                  <div className="flex flex-wrap gap-2"><button type="button" className="btn-ghost text-rose-700" onClick={() => set('people')(body.people.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" aria-hidden />{tt('Take this volunteer out', 'Keluarkan sukarelawan ini')}</button>{more.shots.length === fig.visits.length && body.people.findIndex(x => x.no === p.no) === i && <button type="button" className="btn-ghost" onClick={() => addPeople([more])} data-testid="another-set"><Plus className="h-4 w-4" aria-hidden />{tt('Another set of this volunteer', 'Satu lagi set sukarelawan ini')}</button>}</div></div>; })}
              {whole.length + part2.length > 0 && <div><p className="label">{tt('Add a volunteer', 'Tambah sukarelawan')}</p><div className="picks picks-sm">{[...whole, ...part2].map(x => <button key={x.no} type="button" className="btn-ghost" data-add-person={x.no} onClick={() => addPeople([fresh(x.no)])}><Plus className="h-4 w-4 shrink-0" aria-hidden />{who(x.no)}</button>)}</div>
                {whole.length > 1 && <button type="button" className="btn-ghost mt-2" onClick={() => addPeople(whole.map(x => fresh(x.no)))} data-testid="add-everyone">{tt('Add everyone who has a photograph at every visit', 'Tambah semua yang mempunyai gambar pada setiap lawatan')} ({whole.length})</button>}</div>}
              {short.length > 0 && <div className="text-sm" data-testid="photos-missing"><p className="font-semibold">{tt('Cannot be shown yet: a visit has no photograph', 'Belum boleh ditunjukkan: ada lawatan tanpa gambar')}</p><ul className="mt-1 list-disc pl-5 text-ink-soft">{short.map(x => <li key={x.no}>{who(x.no)}: {x.missing.map(v => day(v, fig.first)).join(', ')}</li>)}</ul></div>}
              <p className="text-xs text-ink-mute">{tt('Choose what represents the group, not only the best result. The copy for use outside the study leaves out every volunteer who has not allowed it.', 'Pilih yang mewakili kumpulan, bukan hasil terbaik sahaja. Salinan untuk kegunaan di luar kajian meninggalkan setiap sukarelawan yang tidak membenarkannya.')}</p></>)}
            {part('safety', tt('Reactions to the product', 'Tindak balas terhadap produk'), shown.reactions.length === 0 ? <p className="text-sm">{tt('None reported.', 'Tiada dilaporkan.')}</p> : <>{shown.reactions.map(x => <fieldset key={x.id} className="ask" data-related={x.id}><legend className="label">{who(x.no)} · {fmtDate(x.on)} · {whatText(x.what)}{x.severity ? ` · ${word(SEVERITY, x.severity)}` : ''}{x.outcome ? ` · ${word(OUTCOME, x.outcome)}` : ''}</legend><p className="mb-2 text-sm text-ink-soft">{tt('Could the product have caused it?', 'Mungkinkah produk menyebabkannya?')}</p><div className="picks picks-sm">{RELATED.map(([n, en, my]) => <label key={n} className="pick"><input type="radio" name={`rel-${x.id}`} className="sr-only" checked={body.related[x.id] === n} onChange={() => set('related')({ ...body.related, [x.id]: n })} />{two([en, my])}</label>)}</div></fieldset>)}</>)}
            {part('words', tt('Discussion and conclusion', 'Perbincangan dan kesimpulan'), <>
              <Line id="discussion" label={tt('Discussion (optional)', 'Perbincangan (pilihan)')} value={body.discussion} onChange={set('discussion')} rows={5} max={8000} />
              <Line id="limits" label={tt('Other limits of the study, one on each line (optional)', 'Batasan kajian yang lain, satu pada setiap baris (pilihan)')} value={body.limits} onChange={set('limits')} rows={2} max={2000} hint={tt('The usual ones, such as a small group and no comparison, are added by themselves.', 'Yang biasa, seperti kumpulan kecil dan tiada perbandingan, ditambah dengan sendirinya.')} />
              <Line id="conclusion" label={tt('Conclusion', 'Kesimpulan')} value={body.conclusion} onChange={set('conclusion')} rows={6} max={5000} hint={tt('Say what was measured. A cosmetic is not described as treating, curing or preventing a disease.', 'Nyatakan apa yang diukur. Kosmetik tidak digambarkan sebagai merawat, menyembuhkan atau mencegah penyakit.')} />
              <button type="button" className="btn-ghost justify-self-start" disabled={!fig.compared.length && !fig.agreed.length} onClick={() => { if (!body.conclusion.trim() || confirm(tt('Replace the conclusion with one made from the figures?', 'Gantikan kesimpulan dengan yang dibuat daripada angka?'))) set('conclusion')(suggest(shown, fig, body.use)); }} data-testid="report-suggest"><Wand2 className="h-4 w-4" aria-hidden />{tt('Start from the figures', 'Mulakan daripada angka')}</button>
              <Line id="refs" label={tt('References, one on each line', 'Rujukan, satu pada setiap baris')} value={body.refs} onChange={set('refs')} rows={2} max={4000} hint={tt('The sources of the forms are added by themselves.', 'Sumber borang ditambah dengan sendirinya.')} />
              <div className="grid gap-3 sm:grid-cols-2"><Line id="prepared" label={tt('Prepared by', 'Disediakan oleh')} value={body.prepared} onChange={set('prepared')} max={160} eg={tt('Name and role', 'Nama dan peranan')} /><Line id="checked" label={tt('Checked by', 'Disemak oleh')} value={body.checked} onChange={set('checked')} max={160} eg={tt('Name and role', 'Nama dan peranan')} /></div></>)}
          </div>}
          <section className={`card overflow-hidden ${final ? '' : 'xl:sticky xl:top-20'}`}><h2 className="flex items-center gap-2 border-b border-line bg-brand-soft px-4 py-2.5 font-semibold"><Eye className="h-4 w-4" aria-hidden />{tt('The report', 'Laporan')}</h2><iframe ref={frame} title={tt('The report as it will be printed', 'Laporan seperti yang akan dicetak')} className={`block w-full bg-white ${final ? 'h-[85dvh]' : 'h-[75dvh]'}`} data-testid="report-preview" /></section>
        </div>
      </div>
    </Page>
  );
}
