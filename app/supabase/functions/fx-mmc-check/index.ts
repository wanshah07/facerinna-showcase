/* fx-mmc-check: a doctor's registration number against the Malaysian Medical Council's public register
   (MeRITS, "Search for Registered Doctor"), looked up server-side because a browser cannot ask the register
   itself. The same job as `mmc.check` in tools/vault-access.gs, with the same answer shape, so the portal's
   Doctors page needs no change beyond where it sends the question.

   Body: {action:'mmc.check', mmc_no}
   Back: {ok:true, result:'found', kind:'full'|'provisional', reg_no, name, qualification, graduated, apc_year, place, source}
         {ok:true, result:'not_found', reg_no, source}
         {ok:false, reason:'noaccess'|'badnumber'|'wait'|'unreachable'|'unreadable'}

   A portal ADMIN only; one number per press; at most two searches and three practitioner pages, with a pause
   of MMC_GAP_MS between presses and a deadline on each fetch. The register's robots.txt disallows nothing.
   Nothing is kept here and nothing is decided here: the portal files the answer beside the request and the
   admin still approves or declines. A page that does not read the way it did when this was written is
   "unreadable", never a guess. */
import { serveJson, json, refuse, fetchTimed } from '../_shared/http.ts';
import { tokenOf, isAdmin } from '../_shared/auth.ts';
import { VERSION } from '../_shared/version.ts';

const MMC_REGISTER = 'https://merits.mmc.gov.my';
const MMC_GAP_MS = 4000;
const MMC_TIMEOUT_MS = 12000;
const KINDS: [string, string, string][] = [['full', '4', 'full-registration-number'], ['provisional', '5', 'provisional-registration-number']];
let lastAsked = 0;

function text(h: unknown): string {
  return String(h ?? '').replace(/<br\s*\/?>/gi, ', ').replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&#0*39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
    .replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').replace(/(^[ ,]+|[ ,]+$)/g, '').replace(/( ?, ?)+/g, ', ').slice(0, 300);
}
function field(html: string, id: string): string {
  const m = html.match(new RegExp('id="div-' + id + '"[\\s\\S]{0,400}?<div class="col-sm-6">([\\s\\S]{0,600}?)</div>'));
  return m ? text(m[1]) : '';
}
async function get(url: string): Promise<string | null> {
  try {
    const r = await fetchTimed(url, { headers: { 'User-Agent': 'FACERINNA portal (register check)', Accept: 'text/html' }, redirect: 'follow' }, MMC_TIMEOUT_MS);
    return r.status === 200 ? await r.text() : null;
  } catch { return null; }
}

async function check(mmcNo: unknown): Promise<Record<string, unknown>> {
  const no = String(mmcNo ?? '').replace(/\D/g, '').replace(/^0+/, '');
  if (!no || no.length > 8) return { ok: false, reason: 'badnumber' };
  if (Date.now() - lastAsked < MMC_GAP_MS) return { ok: false, reason: 'wait' };
  lastAsked = Date.now();

  let source = `${MMC_REGISTER}/search/registeredDoctor?tindakanSiasatan=4&full=${no}`;
  for (const [kind, code, idField] of KINDS) {
    const page = await get(`${MMC_REGISTER}/search/registeredDoctor?tindakanSiasatan=${code}&${kind}=${no}`);
    if (page === null) return { ok: false, reason: 'unreachable' };
    if (!page.includes('searchRegisteredDoctor') && !page.includes('id="viewDoktor"')) return { ok: false, reason: 'unreadable' };
    const ids: string[] = [];
    for (const hit of page.matchAll(/viewDoctor\/(\d{1,9})\/search/g)) if (!ids.includes(hit[1])) ids.push(hit[1]);
    if (!ids.length) {
      if (!/No records found/i.test(page)) return { ok: false, reason: 'unreadable' };
      continue;
    }
    if (ids.length > 3) return { ok: false, reason: 'unreadable' };
    for (const id of ids) {
      const d = await get(`${MMC_REGISTER}/viewDoctor/${id}/search`);
      if (d === null) return { ok: false, reason: 'unreachable' };
      const name = field(d, 'full-name'), held = field(d, idField).replace(/\D/g, '').replace(/^0+/, '');
      if (!name || !held) return { ok: false, reason: 'unreadable' };
      if (held !== no) continue;
      /* the practising certificates, newest first as the register lists them: the year and the place of the latest */
      let apc = '', place = '';
      const body = d.match(/<tbody>([\s\S]*?)<\/tbody>/);
      for (const tr of body ? body[1].split(/<tr[^>]*>/).slice(1) : []) {
        const td = tr.split(/<td[^>]*>/).slice(1).map(x => x.split('</td>')[0]);
        const y = td.length >= 4 ? text(td[1]) : '';
        if (/^(19|20)\d\d$/.test(y) && (!apc || Number(y) > Number(apc))) { apc = y; place = text(td[3]); }
      }
      if (kind === 'provisional') source = `${MMC_REGISTER}/search/registeredDoctor?tindakanSiasatan=5&provisional=${no}`;
      return { ok: true, result: 'found', kind, reg_no: no, name: name.slice(0, 160),
        qualification: field(d, 'qualification').slice(0, 160), graduated: field(d, 'graduated-of').slice(0, 160),
        apc_year: apc ? Number(apc) : null, place: place.slice(0, 300), source };
    }
    /* rows came back but none carries this very number: not an answer either way */
    return { ok: false, reason: 'unreadable' };
  }
  return { ok: true, result: 'not_found', reg_no: no, source };
}

serveJson('fx-mmc-check', VERSION, async (req, body) => {
  const action = String(body.action ?? '');
  if (action !== 'mmc.check') return refuse(req, 'unknown', 400, { error: 'unknown action' });
  const token = tokenOf(req, body);
  if (!token || !(await isAdmin(token))) return refuse(req, 'noaccess', 403);
  const out = await check(body.mmc_no);
  return json(req, out, out.ok === true ? 200 : out.reason === 'badnumber' ? 400 : out.reason === 'wait' ? 429 : 502);
});
