/* The booth admin script, driven for real against in-memory tabs with the
   Google services stubbed. What is under test is the gate and what it guards:
   who can get a link, what a link buys and for how long, that the public
   config never leaks the passcode or the admin list, and that the sheet is
   the one place an admin can be revoked. */
import fs from 'fs';
import crypto from 'node:crypto';
import { ROOT, PAGE } from './paths.mjs';
/* The deployed script has the mailed link and code closed (CODE_SIGNIN = false: the portal is the only way in).
   Most of what follows still drives the script through them, so they are opened here, the way the harness
   does it; the last section loads the script as it ships and checks the door really is shut. */
const shipped = fs.readFileSync(ROOT+'tools/booth-admin.gs','utf8');
const src = shipped.replace('var CODE_SIGNIN = false;', 'var CODE_SIGNIN = true;');

/* The id the script reads from Script Properties. A placeholder in the repo:
   the real id is a secret and lives in the deployed script's properties. */
const BOOK_ID = 'ADMIN-WORKBOOK-ID-PLACEHOLDER';
const tabs = {};
const mkSheet = o => ({
  getLastRow: () => o.rows.length,
  appendRow: r => o.rows.push(r.slice()),
  setFrozenRows(){}, setColumnWidth(){}, hideColumns(){},
  getRange: (r,c,nr,nc) => {
    const put = (ri,ci,v) => { while(o.rows.length<=ri) o.rows.push([]);
                               while(o.rows[ri].length<=ci) o.rows[ri].push('');
                               o.rows[ri][ci]=v; };
    const range = {
      /* as Sheets does: a leading apostrophe marks the cell as text and is not part of its value */
      getValues: () => { const out=[]; for(let i=r-1;i<r-1+(nr||1);i++){ const row=o.rows[i]||[]; const line=[];
        for(let j=c-1;j<c-1+(nc||1);j++){ const v=row[j]===undefined?'':row[j]; line.push(typeof v==='string'&&v[0]==="'"?v.slice(1):v); } out.push(line);} return out; },
      setValue: v => { for(let i=r-1;i<r-1+(nr||1);i++) put(i,c-1,v); return range; },
      setValues: vals => { vals.forEach((row,i) => row.forEach((v,j) => put(r-1+i, c-1+j, v))); return range; },
      setFontWeight(){ return range; },
    };
    return range;
  },
});
const SpreadsheetApp = { openById: id => {
  if(id!==BOOK_ID) throw new Error('no book '+id);
  return { getSheetByName: n => tabs[n] ? mkSheet(tabs[n]) : null,
           insertSheet: n => { tabs[n]={rows:[]}; return mkSheet(tabs[n]); } };
}};
const OWNER='owner@facerinna.test';
const mails=[];
const MailApp = { sendEmail: o => mails.push(o), getRemainingDailyQuota: () => 100 };
let LOCK_FREE=true;
const LockService = { getScriptLock: () => ({ waitLock(){}, releaseLock(){ LOCK_FREE=true; },
  tryLock(){ if(!LOCK_FREE) return false; LOCK_FREE=false; return true; } }) };
const ContentService = { MimeType:{JSON:'j'}, createTextOutput: s => ({ setMimeType: () => s }) };
let uuid=0;
let slept=[];
const Utilities = { getUuid: () => '00000000-0000-4000-8000-' + String(++uuid).padStart(12,'0'),
                    sleep(ms){ slept.push(ms); },
                    /* A real SHA-256, not a stand-in: the point of hashing the
                       code is that what is stored cannot be turned back into a
                       working one, and a reversible stub would let that check
                       pass while proving nothing. */
                    DigestAlgorithm: { SHA_256: 'SHA-256' },
                    computeDigest: (alg, str) => Array.from(crypto.createHash('sha256').update(String(str)).digest()),
                    base64Encode: bytes => Buffer.from(bytes).toString('base64') };
const PROPS={};
const PropertiesService = { getScriptProperties: () => ({
  getProperty: k => (k in PROPS ? PROPS[k] : null),
  setProperty: (k,v) => { PROPS[k]=String(v); },
  deleteProperty: k => { delete PROPS[k]; } }) };
/* The script reads its workbook id from here now, not from source. */
PROPS['ADMIN_WORKBOOK_ID'] = BOOK_ID;
const Session = { getEffectiveUser: () => ({ getEmail: () => OWNER }) };
const Logger = { log(){} };
/* Apps Script's script cache: shared by every run, values forgotten after
   their TTL. */
const CACHE = new Map();
const CacheService = { getScriptCache: () => ({
  get: k => { const e = CACHE.get(k); if(!e) return null; if(e.exp <= Date.now()){ CACHE.delete(k); return null; } return e.v; },
  put: (k,v,secs) => { if(String(v).length > 100*1024) throw new Error('Argument too large: value'); CACHE.set(k,{v:String(v), exp:Date.now()+(secs||600)*1000}); },
  remove: k => { CACHE.delete(k); } }) };
/* a clock the tests can move */
let NOW = Date.parse('2026-09-16T12:00:00Z');
const RealDate = Date;
class FakeDate extends RealDate {
  constructor(...a){ if(a.length) super(...a); else super(NOW); }
  static now(){ return NOW; }
}
const Date_ = FakeDate;
/* The portal's database, for portal sign-in: who each sign-in is, and their portal role. */
const PORTAL = { 'tok.admin.x': { id:'11111111-1111-4111-8111-111111111111', email:'boss@fx-test.invalid', role:'admin', status:'active' },
                 'tok.staff.x': { id:'22222222-2222-4222-8222-222222222222', email:'helper@fx-test.invalid', role:'staff', status:'active', areas:['booth_counter','content'] },
                 'tok.bare.x': { id:'44444444-4444-4444-8444-444444444444', email:'bare@fx-test.invalid', role:'staff', status:'active', areas:[] },
                 'tok.crew.x': { id:'55555555-5555-4555-8555-555555555555', email:'crew@fx-test.invalid', role:'booth', status:'active', areas:['booth_games','content','nonsense'] },
                 'tok.off.x': { id:'66666666-6666-4666-8666-666666666666', email:'off@fx-test.invalid', role:'staff', status:'suspended', areas:['booth_counter'] },
                 'tok.public.x': { id:'33333333-3333-4333-8333-333333333333', email:'visitor@fx-test.invalid', role:'public', status:'active' } };
/* a sign-in as the portal's server writes one; `call` turns 'tok.admin.x' into that person's */
const ISS = 'https://hjnqcunyjfnpnunkiacw.supabase.co/auth/v1', b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = (who, o = {}, sig = 'c2ln') => b64({ alg:'ES256' }) + '.' + b64({ iss: ISS, sub: who, exp: Math.floor(NOW / 1000) + 3600, ...o }) + '.' + sig;
const nameIn = t => { try { return JSON.parse(Buffer.from(t.split('.')[1], 'base64url').toString()).sub; } catch { return ''; } };
const signed = o => (typeof o.sb === 'string' && /^tok\.\w+\.x$/.test(o.sb) ? { ...o, sb: jwt(o.sb) } : o); const ASKED = [];
const UrlFetchApp = { fetch(url, opt) { ASKED.push(url);
  const t = nameIn(String(opt.headers.Authorization).replace('Bearer ', '')); const u = PORTAL[t];
  const reply = (c, d) => ({ getResponseCode: () => c, getContentText: () => JSON.stringify(d) });
  if (!u) return reply(401, { msg: 'bad jwt' });
  if (/\/auth\/v1\/user$/.test(url)) return reply(200, { id: u.id, email: u.email, email_confirmed_at: '2026-01-01T00:00:00Z' });
  if (/rpc\/fx_news_due$/.test(url)) return u.news ? reply(200, u.news()) : reply(400, { message: 'Not found' });
  if (/rpc\/fx_news_mark$/.test(url)) { (u.newsMarked = u.newsMarked || []).push(JSON.parse(opt.payload)); return reply(200, true); }
  if (/rpc\/fx_due_reminders$/.test(url)) return u.due ? reply(200, u.due()) : reply(400, { message: 'Not found' });
  if (/rpc\/fx_mark_reminded$/.test(url)) { (u.marked = u.marked || []).push(JSON.parse(opt.payload)); return reply(200, true); }
  if (/rpc\/fx_my_enrolments$/.test(url)) return reply(200, typeof u.enrol === 'function' ? u.enrol() : []);
  if (/rpc\/fx_booth_pass$/.test(url)) return reply(200, u.status === 'active' && u.role !== 'public' && !u.halfway ? { role: u.role, areas: u.areas || [] } : null);
  return reply(404, {});
}, fetchAll(list) { return list.map(({ url, ...opt }) => UrlFetchApp.fetch(url, opt)); } };

const m = eval(`(() => { const Date = Date_; ${src}
  return { doPost, doGet, setUp, preview, SETTING_KEYS }; })()`);

const call = o => JSON.parse(m.doPost({ postData:{ contents: JSON.stringify(signed(o)), type:'text/plain' } }));
const get  = p => JSON.parse(m.doGet({ parameter: p||{} }));
let ok=true;
const check = (l,c,x) => { if(!c) ok=false; console.log((c?'  PASS  ':'  FAIL  ')+l+(!c&&x!==undefined?'  -> '+JSON.stringify(x):'')); };
const linkKey = mail => (mail.body.match(/#k=([0-9a-f-]{36})/)||[])[1];

console.log('set up');
m.setUp();
check('four tabs exist', ['Admins','Settings','Segments','Admin sessions'].every(t=>tabs[t]));
check('the owner is the first admin', tabs['Admins'].rows[1] && tabs['Admins'].rows[1][0]===OWNER && tabs['Admins'].rows[1][1]==='yes');
const NSET = Object.keys(m.SETTING_KEYS).length;     /* asked, not hard-coded, so it cannot go stale */
check('every setting has a row', tabs['Settings'].rows.length===NSET+1);
check('setUp twice adds nothing', (m.setUp(), tabs['Admins'].rows.length===2 && tabs['Settings'].rows.length===NSET+1));

console.log('\nthe public config');
let cfg=call({action:'config'});
check('config is public and open by default', cfg.ok && cfg.settings.page_mode==='open' && cfg.settings.welcome==='show');
check('it carries no passcode and no admins', !('passcode' in cfg.settings) && !('admins' in cfg));
check('GET ?config=1 says the same', JSON.stringify(get({config:'1'}).settings)===JSON.stringify(cfg.settings));
check('GET alone only says it is alive', get().service==='facerinna booth admin');

console.log('\nsigning in');
let r=call({action:'login',email:'stranger@example.com'});
check('a stranger gets the same answer as an admin', r.ok===true && r.sent===true);
check('...but no mail', mails.length===0);
check('a bad address is refused', call({action:'login',email:'nope'}).ok===false);
r=call({action:'login',email:'Owner@Facerinna.test'});
check('an admin gets a link, case-insensitively', r.ok && mails.length===1 && mails[0].to===OWNER);
const key=linkKey(mails[0]);
check('the link carries a key', !!key);
check('the mail is a sign-in link, not anything else', /admin.html#k=/.test(mails[0].body));
check('nothing admin works without a token', call({action:'admin.get'}).ok===false);
check('a made-up token is refused', call({action:'admin.get',token:'00000000-0000-4000-8000-999999999999'}).ok===false);
check('the link key itself is not a session', call({action:'admin.get',token:key}).ok===false);
r=call({action:'exchange',key});
check('the link becomes a session', r.ok && r.token && r.email===OWNER);
const token=r.token;
check('the link works once', call({action:'exchange',key}).ok===false);
check('whoami knows the admin', call({action:'whoami',token}).email===OWNER);
r=call({action:'admin.get',token});
check('admin.get shows the private settings and the admin list', r.ok && 'passcode' in r.settings && r.admins.length===1 && Array.isArray(r.sections));

console.log('\nlinks expire, sessions expire, admins can be revoked');
call({action:'login',email:OWNER}); const key2=linkKey(mails[1]);
NOW += 21*60*1000;
check('a link older than 20 minutes is dead', /expired/.test(call({action:'exchange',key:key2}).error||''));
call({action:'login',email:OWNER}); const key3=linkKey(mails[2]);
const t3=call({action:'exchange',key:key3}).token;
NOW += 31*24*3600*1000;
check('a session older than 30 days is dead', call({action:'whoami',token:t3}).ok===false);
check('...while a younger one lives', (NOW-=31*24*3600*1000, call({action:'whoami',token:t3}).ok===true));
tabs['Admins'].rows[1][1]='no';
check('active = no in the sheet ends the session at once', call({action:'whoami',token}).ok===false && call({action:'admin.get',token}).ok===false);
check('...and stops new links', (call({action:'login',email:OWNER}), mails.length===3));
tabs['Admins'].rows[1][1]='yes';
check('active = yes brings it back', call({action:'whoami',token}).ok===true);
tabs['Admins'].rows.push(['second@clinic.my','yes','Second','']);
call({action:'login',email:'second@clinic.my'});
check('a second admin typed into the sheet can sign in', mails.length===4 && mails[3].to==='second@clinic.my');
check('logout ends a session', (call({action:'logout',token:t3}), call({action:'whoami',token:t3}).ok===false));

console.log('\nsettings');
r=call({action:'admin.settings',token,settings:{page_mode:'locked'}});
check('locking without a passcode is refused', r.ok===false && /passcode/.test(r.error));
check('...and the page stays open', call({action:'config'}).settings.page_mode==='open');
/* the sheet, not only the public view: the public view coerces a locked page
   with no passcode back to open, which once hid a refusal that had already
   written 'locked' into the sheet */
check('...and nothing was written before the refusal', call({action:'admin.get',token}).settings.page_mode==='open');
r=call({action:'admin.settings',token,settings:{passcode:'booth2026',page_mode:'locked',lock_message:'Ask the team',welcome:'hide',bogus:'x'}});
check('with a passcode the page locks', r.ok && r.public.page_mode==='locked');
cfg=call({action:'config'});
check('the page sees locked + the message + welcome hidden', cfg.settings.page_mode==='locked' && cfg.settings.lock_message==='Ask the team' && cfg.settings.welcome==='hide');
check('the passcode still never goes out', !('passcode' in cfg.settings) && !JSON.stringify(cfg).includes('booth2026'));
check('an unknown key is dropped, not stored', !tabs['Settings'].rows.some(x=>x[0]==='bogus'));
check('unlock with the right passcode', call({action:'unlock',passcode:'booth2026'}).ok===true);
check('unlock with the wrong one', call({action:'unlock',passcode:'booth2025'}).ok===false);
check('unlock with nothing', call({action:'unlock'}).ok===false);
check('a stranger cannot change settings', call({action:'admin.settings',settings:{page_mode:'open'}}).ok===false && call({action:'config'}).settings.page_mode==='locked');
r=call({action:'admin.settings',token,settings:{page_mode:'hidden',hidden_message:'Back on Monday'}});
check('hidden mode', call({action:'config'}).settings.page_mode==='hidden' && call({action:'config'}).settings.hidden_message==='Back on Monday');
call({action:'admin.settings',token,settings:{page_mode:'open',welcome:'show'}});
check('open again', call({action:'config'}).settings.page_mode==='open' && call({action:'config'}).settings.welcome==='show');
LOCK_FREE=false;
check('a write while the lock is held says busy', /busy/.test(call({action:'admin.settings',token,settings:{page_mode:'open'}}).error||''));
LOCK_FREE=true;

console.log('\nsegments');
check('a segment needs a title', call({action:'admin.segment.save',token,segment:{}}).ok===false);
check('urls must be https', /https/.test(call({action:'admin.segment.save',token,segment:{title:'X',embed_url:'http://x.y'}}).error||''));
r=call({action:'admin.segment.save',token,segment:{title:'Skin IQ video',eyebrow:'Watch',description:'A short clip',after:'qrcore',
  thumbnail_url:'https://img.example/a.jpg',embed_url:'https://www.youtube.com/embed/abc',link_url:'https://example.com/more',link_label:'More'}});
check('a segment is saved with an id', r.ok && /^seg-[0-9a-f]{10}$/.test(r.id), r);
const id1=r.id;
r=call({action:'admin.segment.save',token,segment:{title:'Second',after:'nowhere',visible:'no'}});
check('an unknown place falls back to the end', r.ok && r.segments.find(s=>s.id===r.id).after==='end');
const id2=r.id;
cfg=call({action:'config'});
check('the page gets only the visible one', cfg.segments.length===1 && cfg.segments[0].id===id1 && cfg.segments[0].after==='qrcore' && cfg.segments[0].embed_url.includes('youtube'));
check('the admin sees both', call({action:'admin.get',token}).segments.length===2);
r=call({action:'admin.segment.save',token,segment:{id:id2,title:'Second, shown',visible:'yes',after:'game'}});
check('editing keeps the id and shows it', r.ok && call({action:'config'}).segments.length===2);
r=call({action:'admin.segment.order',token,ids:[id2,id1]});
check('reordering is honoured', r.segments[0].id===id2 && call({action:'config'}).segments[0].id===id2);
check('a stranger cannot save', call({action:'admin.segment.save',segment:{title:'Evil'}}).ok===false);
r=call({action:'admin.segment.delete',token,id:id1});
check('deleting removes it', r.ok && r.segments.length===1 && call({action:'config'}).segments.length===1);
check('deleting twice says so', call({action:'admin.segment.delete',token,id:id1}).ok===false);
check('titles are cut, not refused', call({action:'admin.segment.save',token,segment:{title:'x'.repeat(500)}}).ok===true && call({action:'admin.get',token}).segments.every(s=>s.title.length<=160));

console.log('\nsections of the page');
check('setUp gave every section a row, all showing',
  tabs['Sections'].rows.length===10 && call({action:'admin.get',token}).section_rows.every(x=>x.mode==='show'));
check('the section rows are in the order of the page, not the sheet',
  call({action:'admin.get',token}).section_rows.map(x=>x.id).join()==='eventsNow,range,heroes,evidence,gallery,clinic,qrcore,talk,game');
check('a page with nothing changed sends no section states', call({action:'config'}).section_states.length===0);
check('an unknown section is refused', call({action:'admin.section.set',token,id:'nope',mode:'hidden'}).ok===false);
check('a stranger cannot change one', call({action:'admin.section.set',id:'qrcore',mode:'hidden'}).ok===false);

r=call({action:'admin.section.set',token,id:'qrcore',mode:'hidden'});
cfg=call({action:'config'});
check('hiding the QR section reaches the page', r.ok && cfg.section_states.length===1
  && cfg.section_states[0].id==='qrcore' && cfg.section_states[0].mode==='hidden' && cfg.section_states[0].label==='QR Code');
check('...and the other eight are left alone', call({action:'admin.get',token}).section_rows.filter(x=>x.mode==='show').length===8);

r=call({action:'admin.section.set',token,id:'eventsNow',mode:'hidden'});
cfg=call({action:'config'});
check('the events strip is a section of its own: switching it off reaches the page',
  r.ok && cfg.section_states.some(x=>x.id==='eventsNow' && x.mode==='hidden' && x.label==='Events strip'));
r=call({action:'admin.section.set',token,id:'eventsNow',mode:'locked'});
check('...it has nothing to lock: a lock request becomes off', r.ok && call({action:'config'}).section_states.filter(x=>x.id==='eventsNow')[0].mode==='hidden');
r=call({action:'admin.section.set',token,id:'eventsNow',mode:'show'});
check('...and switching it on again sends nothing for it', r.ok && !call({action:'config'}).section_states.some(x=>x.id==='eventsNow'));

/* the site passcode is 'booth2026' by now, set earlier */
r=call({action:'admin.section.set',token,id:'game',mode:'locked',message:'Ask at the counter'});
check('a section locks on the site passcode when given none of its own', r.ok);
cfg=call({action:'config'});
const gameState=cfg.section_states.filter(x=>x.id==='game')[0];
check('the page is told it is locked, and the message, but never a passcode',
  gameState && gameState.mode==='locked' && gameState.message==='Ask at the counter'
  && !('passcode' in gameState) && !JSON.stringify(cfg).includes('booth2026'), gameState);
check('the site passcode opens it', call({action:'unlock',section:'game',passcode:'booth2026'}).ok===true);
check('a wrong one does not', call({action:'unlock',section:'game',passcode:'nope'}).ok===false);
check('a section that is not locked opens without asking', call({action:'unlock',section:'range'}).open===true);
check('an unknown section is not a way in', call({action:'unlock',section:'nope',passcode:'booth2026'}).ok===false);

r=call({action:'admin.section.set',token,id:'talk',mode:'locked',passcode:'derma'});
check('a section can carry its own passcode', r.ok && call({action:'unlock',section:'talk',passcode:'derma'}).ok===true);
check('...and then the site one does not open it', call({action:'unlock',section:'talk',passcode:'booth2026'}).ok===false);
check('...while the site passcode still opens the one that leans on it', call({action:'unlock',section:'game',passcode:'booth2026'}).ok===true);
check('its own passcode never goes out', !JSON.stringify(call({action:'config'})).includes('derma'));

r=call({action:'admin.settings',token,settings:{passcode:''}});
check('clearing the site passcode while a section leans on it is refused, by name',
  r.ok===false && /Games/.test(r.error||''), r);
check('...and the passcode is still in the sheet, not cleared before the refusal',
  call({action:'admin.get',token}).settings.passcode==='booth2026');
check('...so the lock still asks', call({action:'unlock',section:'game',passcode:'nope'}).ok===false
  && call({action:'unlock',section:'game',passcode:'booth2026'}).ok===true);
call({action:'admin.section.set',token,id:'game',mode:'show'});
call({action:'admin.section.set',token,id:'qrcore',mode:'show'});
call({action:'admin.section.set',token,id:'talk',mode:'show'});
check('putting them back clears the page states', call({action:'config'}).section_states.length===0);

console.log('\na locked segment withholds its content, not just covers it');
r=call({action:'admin.segment.save',token,segment:{title:'Members video',after:'game',mode:'locked',
  thumbnail_url:'https://img.example/a.jpg',embed_url:'https://embed.example/secret',link_url:'https://example.com/secret',link_label:'Watch'}});
const lockedSeg=r.id;
cfg=call({action:'config'});
const sent=cfg.segments.filter(x=>x.id===lockedSeg)[0];
check('the page gets its title and thumbnail', sent && sent.title==='Members video' && sent.thumbnail_url==='https://img.example/a.jpg');
check('...and is told it is locked', sent && sent.locked===true);
check('...but the embed and the link are not in the config at all',
  !('embed_url' in sent) && !('link_url' in sent) && !JSON.stringify(cfg).includes('embed.example/secret'), sent);
r=call({action:'unlock',segment:lockedSeg,passcode:'booth2026'});
check('the passcode is what fetches them', r.ok===true && r.segment.embed_url==='https://embed.example/secret' && r.segment.link_label==='Watch', r);
check('a wrong passcode fetches nothing', call({action:'unlock',segment:lockedSeg,passcode:'nope'}).ok===false);
check('an unknown segment is not a way in', call({action:'unlock',segment:'seg-nope',passcode:'booth2026'}).ok===false);
check('clearing the site passcode while a segment is locked is refused',
  call({action:'admin.settings',token,settings:{passcode:''}}).ok===false);
call({action:'admin.segment.save',token,segment:{id:lockedSeg,title:'Members video',mode:'hidden'}});
check('hidden again, the page is not even told it exists', !call({action:'config'}).segments.some(x=>x.id===lockedSeg));
check('the admin still sees it, with its mode', call({action:'admin.get',token}).segments.some(x=>x.id===lockedSeg && x.mode==='hidden'));

console.log('\nthe privacy notice details');
r=call({action:'admin.settings',token,settings:{privacy_entity:'FACERINNA Sdn. Bhd.',privacy_email:'privacy@facerinna.test',
  privacy_address:'12 Jalan Contoh, Penang',privacy_retention:'24 months'}});
cfg=call({action:'config'});
check('they are public, because a notice with no entity is not a notice',
  r.ok && cfg.settings.privacy_entity==='FACERINNA Sdn. Bhd.' && cfg.settings.privacy_email==='privacy@facerinna.test'
  && cfg.settings.privacy_retention==='24 months', cfg.settings);
check('the passcode is still not', !('passcode' in cfg.settings));
check('empty is the default, not an invented value',
  call({action:'admin.settings',token,settings:{privacy_entity:''}}).ok && call({action:'config'}).settings.privacy_entity==='');

console.log('\nguessing the passcode costs more each time');
call({action:'admin.settings',token,settings:{passcode:'booth2026',page_mode:'open'}});
/* from a clean slate, or the count left behind by an earlier check decides
   where the ramp starts */
call({action:'unlock',passcode:'booth2026'});
slept=[];
for(let i=0;i<4;i++) call({action:'unlock',passcode:'nope'});
check('each wrong guess waits longer than the last, up to the cap',
  JSON.stringify(slept)===JSON.stringify([600,1200,1800,2000]), slept);
/* The cap is low on purpose: a long wait holds a simultaneous-execution slot,
   so too generous a cap turns the throttle into the cheaper attack. Pinned to
   the exact number rather than a range -- a cap that quietly drifted upward is
   the failure this is here to catch. */
check('...and the wait is capped at two seconds, so a guesser cannot hold a script slot open',
  (slept=[], Array.from({length:12},()=>call({action:'unlock',passcode:'nope'})), Math.max(...slept)===2000), slept);
check('a right passcode costs nothing', (slept=[], call({action:'unlock',passcode:'booth2026'}).ok===true && slept.length===0));
check('...and clears the cost for the next wrong one',
  (slept=[], call({action:'unlock',passcode:'nope'}), slept[0]===600), slept);
check('it is not a lockout: the right passcode still works after many wrong ones',
  (Array.from({length:20},()=>call({action:'unlock',passcode:'nope'})),
   call({action:'unlock',passcode:'booth2026'}).ok===true));

console.log('\nan address that would be a formula in the sheet');
check('an admin address starting with = cannot be used to ask for a link',
  call({action:'login',email:'=cmd|calc!A1@evil.test'}).ok===false);
check('...nor with + or @', call({action:'login',email:'+x@y.test'}).ok===false
  && call({action:'login',email:'@x@y.test'}).ok===false);
check('an ordinary address still works', call({action:'login',email:'dr.lim99@clinic.com.my'}).ok===true);

console.log('\nbad input');
check('bad json is an answer, not a crash', JSON.parse(m.doPost({postData:{contents:'{nope'}})).ok===false);
check('an unknown action', call({action:'dance'}).ok===false);
check('no action at all', call({}).ok===false);

/* ------------------------------------------------------------- the gift
   Facy Run ends on a QR code. What is under test: the switch, the score
   bar, one claim per device, one spin per claim, and that the product is
   chosen HERE and written before it is answered -- the phone that scans is
   told where the wheel stops, it does not decide. */
console.log('\nthe gift at the end of a game');
call({action:'admin.settings',token,settings:{page_mode:'open',passcode:''}});
check('off until an admin turns it on', call({action:'config'}).settings.gift_active==='no');
check('...and ships with a bar for Facy Run and none for the rest',
  (()=>{ const c=call({action:'config'}); return c.gift_needs['facy-run']===6000
    && Object.keys(c.gift_needs).length===1; })(), call({action:'config'}).gift_needs);
check('a run cannot claim while it is off',
  call({action:'gift.claim',device:'dev1abcd',score:9000,game:'facy-run'}).reason==='inactive');
/* The wheel is the Gift stock tab since 30 Sept 2026, filled the first time
   from the old product list, every product "not counted". */
const stockRows = () => tabs['Gift stock'].rows.slice(1);
check('the stock tab starts from the old product list, not counted',
  stockRows().length>=8 && stockRows().every(r=>r[1]===''), stockRows());
check('the product list is no longer in the public config', !('gift_products' in call({action:'config'}).settings));
stockRows().forEach(r=>{ r[1]=0; });
check('it cannot be switched on with nothing in stock',
  call({action:'admin.settings',token,settings:{gift_active:'yes'}}).ok===false);
stockRows().forEach(r=>{ r[1]=''; });
check('nor with every product still not counted (a blank count is off the wheel)',
  call({action:'admin.settings',token,settings:{gift_active:'yes'}}).ok===false);
stockRows().forEach(r=>{ r[1]=1000; });
r=call({action:'admin.settings',token,settings:{gift_active:'yes'}});
check('an admin switches it on', r.ok===true && call({action:'config'}).settings.gift_active==='yes');
check('a stranger cannot', call({action:'admin.settings',settings:{gift_active:'no'}}).ok===false
  && call({action:'config'}).settings.gift_active==='yes');

console.log('\nclaiming');
check('a run under the bar is told how short it fell',
  (()=>{ const x=call({action:'gift.claim',device:'dev1abcd',score:5999,game:'facy-run'}); return x.reason==='short' && x.need===6000; })());
check('a score off the scale is refused', call({action:'gift.claim',device:'dev1abcd',score:999999,game:'facy-run'}).reason==='score');
check('a device id that is not one is refused', call({action:'gift.claim',device:'x',score:9000,game:'facy-run'}).reason==='device');
const c1=call({action:'gift.claim',device:'dev1abcd',score:6000,name:'Ahmad',game:'facy-run'});
check('exactly the bar is enough', c1.ok===true && /^[0-9a-f-]{36}$/.test(c1.claim), c1);
check('...and the row is in the Gifts tab', (tabs['Gifts']||{rows:[]}).rows.some(x=>x[0]===c1.claim && x[1]==='dev1abcd'));
const c2=call({action:'gift.claim',device:'dev1abcd',score:9500,name:'Ahmad',game:'facy-run'});
check('the same device asking again gets the same claim, not a second', c2.claim===c1.claim);
check('...and a better score does not buy another', (tabs['Gifts'].rows.filter(x=>x[1]==='dev1abcd').length)===1);
const c3=call({action:'gift.claim',device:'dev2efgh',score:7000,name:'=SUM(A1)',game:'facy-run'});
check('another device gets its own', c3.ok===true && c3.claim!==c1.claim);
check('a name that would be a formula is stored as text',
  String(tabs['Gifts'].rows.find(x=>x[0]===c3.claim)[4]).charAt(0)==="'");

console.log('\na bar per game, because the scales have nothing in common');
{
  call({action:'admin.settings',token,settings:{gift_points:'facy-run = 6000\nskin-iq = 4'}});
  const cfg = call({action:'config'});
  check('the script works the figures out, so no page has to parse them',
    cfg.gift_needs['facy-run']===6000 && cfg.gift_needs['skin-iq']===4, cfg.gift_needs);
  check('...and says which games can have one at all',
    Array.isArray(cfg.gift_games) && cfg.gift_games.indexOf('uv-card')<0, cfg.gift_games);
  check('four out of five wins the quiz its gift, where it would fail Facy Run',
    call({action:'gift.claim',device:'quizdev1',score:4,game:'skin-iq'}).ok===true
    && call({action:'gift.claim',device:'quizdev2',score:4,game:'facy-run'}).reason==='short');
  check('a game with no figure set offers nothing, rather than everything',
    call({action:'gift.claim',device:'labdev01',score:9000,game:'match-lab'}).reason==='nogame');
  check('a claim naming no game at all is refused',
    call({action:'gift.claim',device:'nogamedv',score:9000}).reason==='nogame');
  check('the single number the setting used to hold still means every game',
    (()=>{ call({action:'admin.settings',token,settings:{gift_points:'6000'}});
           const c=call({action:'config'});
           return c.gift_needs['match-lab']===6000 && c.gift_needs['facy-run']===6000; })());
  call({action:'admin.settings',token,settings:{gift_points:'facy-run = 6000'}});
}

console.log('\nspinning');
check('a stranger cannot redeem', call({action:'admin.gift.redeem',claim:c1.claim}).ok===false);
check('nonsense is not a claim', call({action:'admin.gift.redeem',token,claim:'abc'}).ok===false);
check('an unknown claim is refused',
  call({action:'admin.gift.redeem',token,claim:'00000000-0000-4000-8000-999999999999'}).ok===false);
const s1=call({action:'admin.gift.redeem',token,claim:c1.claim});
const wheel=stockRows().map(r=>r[0]);
check('an admin scan picks a product', s1.ok===true && s1.already===false && wheel.indexOf(s1.product)>=0, s1);
check('...and says where on the wheel it is', s1.index===wheel.indexOf(s1.product) && s1.products.length===wheel.length);
check('...written on the row before it was answered',
  (()=>{ const row=tabs['Gifts'].rows.find(x=>x[0]===c1.claim); return row[7]===s1.product && !!row[6] && row[8]===OWNER; })());
const s2=call({action:'admin.gift.redeem',token,claim:c1.claim});
check('a second scan is a receipt, not a second prize', s2.ok===true && s2.already===true && s2.product===s1.product);
check('...and the visitor side now says so too',
  (()=>{ const x=call({action:'gift.claim',device:'dev1abcd',score:9000,game:'facy-run'}); return x.redeemed===true && x.product===s1.product; })());
check('the pick is random across the wheel',
  (()=>{ const seen=new Set(); for(let i=0;i<60;i++){ const c=call({action:'gift.claim',device:'rnd'+String(i).padStart(6,'0'),score:8000,game:'facy-run'});
           seen.add(call({action:'admin.gift.redeem',token,claim:c.claim}).product); } return seen.size>=3; })());
check('switching it off stops new claims but not the one already earned',
  (()=>{ call({action:'admin.settings',token,settings:{gift_active:'no'}});
         return call({action:'gift.claim',device:'dev9zzzz',score:9000,game:'facy-run'}).reason==='inactive'
             && call({action:'admin.gift.redeem',token,claim:c3.claim}).ok===true; })());

console.log('\nsigning in with a code, from any device');
const dig = m => (m.body.match(/\b(\d{6})\b/)||[])[1];
{
  const before = mails.length;
  let r = call({action:'code', email:'stranger@example.com'});
  check('a stranger gets the same answer as an admin', r.ok===true && r.sent===true);
  check('...and no mail: the form cannot be used to ask who the admins are', mails.length===before);

  r = call({action:'code', email:'Owner@Facerinna.test'});
  check('an admin gets a code, case-insensitively', r.ok===true && mails.length===before+1 && mails[before].to===OWNER);
  const code = dig(mails[before]);
  check('the mail carries six digits', /^\d{6}$/.test(code||''), code);
  check('...and says what they buy', /booth admin/i.test(mails[before].htmlBody));
  check('the code is not stored where it could be read back',
    Object.keys(PROPS).every(k => !String(PROPS[k]).includes(code)), Object.keys(PROPS));

  check('asking again within the minute sends nothing new',
    (()=>{ const n=mails.length; const a=call({action:'code', email:OWNER}); return a.ok===true && mails.length===n; })());

  check('a wrong code does not get in, and says how many tries are left',
    (()=>{ const a=call({action:'redeem', email:OWNER, code:'000000'});
           return a.ok===false && a.reason==='badcode' && a.left===4; })());
  check('...and each wrong one waits a little longer', slept[slept.length-1]>=400);

  r = call({action:'redeem', email:OWNER, code});
  check('the right code buys a session', r.ok===true && !!r.token && r.email===OWNER, r.reason);
  const t2 = r.token;
  check('...a real one, good for the admin', call({action:'admin.get', token:t2}).ok===true);
  check('...and it opens the guide, which is what this was for', call({action:'admin.guide', token:t2}).ok===true);
  check('the same six digits cannot buy a second session',
    call({action:'redeem', email:OWNER, code}).ok===false);
  check('a device signed in by code is a device signed in: the link still works too',
    (()=>{ call({action:'login', email:OWNER}); const k=linkKey(mails[mails.length-1]);
           return call({action:'exchange', key:k}).ok===true; })());
}

console.log('\ncodes run out, and an address can be taken off the list');
{
  call({action:'code', email:OWNER});
  const c = dig(mails[mails.length-1]);
  NOW += 11*60*1000;
  check('a code older than ten minutes is dead',
    call({action:'redeem', email:OWNER, code:c}).reason==='codeexpired');

  call({action:'code', email:OWNER});
  const c2 = dig(mails[mails.length-1]);
  for(let i=0;i<5;i++) call({action:'redeem', email:OWNER, code:'111111'});
  check('five wrong guesses kill that code, right one or not',
    call({action:'redeem', email:OWNER, code:c2}).ok===false);

  call({action:'code', email:OWNER});
  const c3 = dig(mails[mails.length-1]);
  const row = tabs['Admins'].rows.findIndex(r=>String(r[0]).toLowerCase()===OWNER);
  tabs['Admins'].rows[row][1]='no';
  check('an address taken off the list cannot spend a code minted while it was on it',
    call({action:'redeem', email:OWNER, code:c3}).reason==='revoked');
  tabs['Admins'].rows[row][1]='yes';
}

console.log('\nthe guide behind the question mark');
check('no session, no guide', call({action:'admin.guide'}).ok===false);
check('a made-up token, no guide', call({action:'admin.guide',token:'00000000-0000-4000-8000-999999999999'}).ok===false);
const g=call({action:'admin.guide',token});
check('a signed-in admin gets it', g.ok===true && Array.isArray(g.blocks) && g.blocks.length>5, g.error);
check('...told who is reading it', g.you===OWNER);
check('...and it is the counter routine, not a placeholder',
  /at the counter/i.test(g.blocks.map(b=>b.s||'').join(' ')));
check('every block is a kind the page knows how to draw',
  g.blocks.every(b=>['h','p','ol','ul','table','note'].indexOf(b.t)>=0),
  g.blocks.map(b=>b.t).filter(t=>['h','p','ol','ul','table','note'].indexOf(t)<0));
check('...and carries what that kind needs',
  g.blocks.every(b => (b.t==='ol'||b.t==='ul') ? (Array.isArray(b.items) && b.items.length>0)
    : b.t==='table' ? (Array.isArray(b.rows) && b.rows.length>0)
    : (typeof b.s==='string' && b.s.length>0)));
check('the bold marks are paired, so nothing comes out half-bold',
  g.blocks.every(b => [].concat(b.s||[], b.items||[], b.head||[], ...(b.rows||[]))
    .every(s => (String(s).split('*').length-1) % 2 === 0)),
  g.blocks.filter(b => [].concat(b.s||[], b.items||[], b.head||[], ...(b.rows||[]))
    .some(s => (String(s).split('*').length-1) % 2 !== 0)).map(b=>b.s||b.t));
check('it is a read: it answers with the script lock held, and writes nothing',
  (()=>{ const before=JSON.stringify(tabs); LOCK_FREE=false;
         const r=call({action:'admin.guide',token}); LOCK_FREE=true;
         return r.ok===true && JSON.stringify(tabs)===before; })());
check('the public config still does not carry it',
  !JSON.stringify(call({action:'config'})).match(/at the counter/i));

console.log('\nsigning in from the portal');
{
  const a = call({action:'portal', sb:'tok.admin.x'});
  check('a portal admin gets a booth session with no code or link', a.ok===true && !!a.token && a.email==='boss@fx-test.invalid', a);
{ const w = call({ action:'portal', sb:'tok.admin.x', get:true }), g = call({ action:'admin.get', token:w.token }), st = call({ action:'portal', sb:'tok.staff.x', get:true });
  const same = o => JSON.stringify({ ...o, quota: 0 }); check('asked for, what the controls draw comes with the session, the same as admin.get gives', w.ok && same(w.data) === same(g), Object.keys(w.data || {}));
  check('...and staff get only their own areas in it', st.ok && st.data.me.role === 'staff' && !('admins' in st.data) && !('media' in st.data), Object.keys(st.data || {})); }
  const w = call({action:'whoami', token:a.token});
  check('...and is a booth admin with every area', w.ok===true && w.role==='admin' && w.access.length>3, w);
  check('...that can open the admin', call({action:'admin.get', token:a.token}).ok===true);
  check('...and the answer says so, for the counter screen to read', a.role==='admin' && a.access.indexOf('counter')>=0, a);
  const st = call({action:'portal', sb:'tok.staff.x'});
  const ws = call({action:'whoami', token:st.token});
  check('portal staff hold what the areas ticked for them in the portal open here, and nothing else',
    st.ok===true && st.role==='staff' && ws.role==='staff' && ws.access.slice().sort().join()==='counter,guide,page,sections', ws);
  check('...the answer carries the same list', st.access.slice().sort().join()==='counter,guide,page,sections', st.access);
  const sg = call({action:'admin.get', token:st.token});
  check('...so they are sent the page settings but not the gift ones', sg.ok===true && 'page_mode' in sg.settings && !('gift_products' in sg.settings), Object.keys(sg.settings||{}));
  check('...and an area not ticked is refused', call({action:'admin.stock.set', token:st.token, product:'x', quantity:1}).reason==='forbidden');
  const bare = call({action:'portal', sb:'tok.bare.x'});
  check('portal staff with no booth area ticked are refused, and told where it is ticked', bare.ok===false && bare.reason==='noaccess' && /Members/.test(bare.error||''), bare);
  const crew = call({action:'portal', sb:'tok.crew.x'});
  check('booth crew hold their booth areas only: a main page area ticked for them opens nothing here',
    crew.ok===true && crew.access.slice().sort().join()==='claims,games,gift,stock', crew);
  check('a portal account that is not active is refused', call({action:'portal', sb:'tok.off.x'}).reason==='noaccess');
  PORTAL['tok.admin.x'].halfway = true;
  check('an admin who has given the password and not yet the code is refused', call({action:'portal', sb:'tok.admin.x'}).reason==='noaccess');
  delete PORTAL['tok.admin.x'].halfway;
  check('a public portal user is refused', call({action:'portal', sb:'tok.public.x'}).reason==='noaccess');
  check('a made-up portal sign-in is refused', call({action:'portal', sb:'tok.nobody.x'}).ok===false);
  check('something that is not a sign-in at all is refused before anything is asked', call({action:'portal', sb:'<script>'}).ok===false);
  /* a participant says they may stop: the team is mailed the ticket, once, and nothing about the person */
  {
    const n0 = mails.length;
    PORTAL['tok.public.x'].enrol = () => [{ ticket:'FX-ZQXT-0007', study_title:'Barrier <b>study</b>', status:'accepted', stop_intent_at:new Date_(NOW).toISOString() },
                                           { ticket:'FX-ZQXT-0008', study_title:'Old', status:'accepted', stop_intent_at:new Date_(NOW-3600000).toISOString() },
                                           { ticket:'FX-ZQXT-0009', study_title:'None', status:'accepted', stop_intent_at:null }];
    const s1 = call({action:'study.stop', sb:'tok.public.x'});
    const got = mails.slice(n0);
    check('a notice of stopping mails the team once, for the ticket that just said so', s1.ok===true && got.length===1 && got[0].to===OWNER && /FX-ZQXT-0007/.test(got[0].subject), got.map(x=>x.subject));
    check('...with the ticket and study only: no e-mail address, no markup from the title', !/visitor@|<b>study/.test(got[0].htmlBody) && /Barrier bstudy/.test(got[0].htmlBody.replace(/\//g,'')), got[0].htmlBody);
    call({action:'study.stop', sb:'tok.public.x'});
    check('...asked again, nothing more is sent', mails.length===n0+1);
    check('...and someone not signed in to the portal sends nothing', call({action:'study.stop', sb:'tok.nobody.x'}).ok===false && mails.length===n0+1);
  }
  /* news to the subscribers */
  {
    const n0 = mails.length; const U = PORTAL['tok.admin.x'];
    U.news = () => [{ subscriber_id:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', email:'reader@fx-test.invalid', lang:'ms', unsub:'cccccccc-cccc-4ccc-8ccc-cccccccccccc', subject:'New serum\nlaunch', body:'Hello <b>all</b>\nSee you at the booth.' }];
    const r1 = call({action:'news.send', sb:'tok.admin.x', news:'dddddddd-dddd-4ddd-8ddd-dddddddddddd'});
    const got = mails.slice(n0);
    check('an admin sends the news: one mail per subscriber, the text kept as text, with their own unsubscribe link', r1.ok===true && r1.sent===1 && got.length===1 && got[0].to==='reader@fx-test.invalid' && got[0].subject==='New serum launch'
      && /Hello &lt;b&gt;all&lt;\/b&gt;<br>See you/.test(got[0].htmlBody) && /unsubscribe\/\?k=cccccccc-cccc-4ccc-8ccc-cccccccccccc/.test(got[0].htmlBody) && /Berhenti melanggan/.test(got[0].htmlBody), got[0] && got[0].htmlBody);
    check('...and the portal is told, so nobody gets it twice', (U.newsMarked||[]).length===1 && U.newsMarked[0].p_subscriber==='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
    check('someone who is not an admin sends nothing', call({action:'news.send', sb:'tok.public.x', news:'dddddddd-dddd-4ddd-8ddd-dddddddddddd'}).ok===false && mails.length===n0+1);
    check('a news id that is not one is refused before anything is asked', call({action:'news.send', sb:'tok.admin.x', news:'x'}).ok===false);
  }
  /* reminders of a visit that is due */
  {
    const n0 = mails.length; const U = PORTAL['tok.admin.x'];
    U.due = () => [{ enrolment_id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', ticket:'FX-ZQXT-0007', study_title:'Barrier study', visit:14, due_on:'2026-12-10', email:'patient@fx-test.invalid' },
                   { enrolment_id:'not-an-id', ticket:'x', study_title:'x', visit:0, email:'bad@fx-test.invalid' }];
    const r1 = call({action:'study.remind', sb:'tok.admin.x'});
    const got = mails.slice(n0);
    check('case study staff can send the reminders that are due: one mail to the participant, naming the visit and the study', r1.ok===true && r1.sent===1 && got.length===1 && got[0].to==='patient@fx-test.invalid' && /Day 14/.test(got[0].subject) && /Barrier study/.test(got[0].htmlBody), r1);
    check('...the portal is told, so it is not sent again', (U.marked||[]).length===1 && U.marked[0].p_visit===14 && U.marked[0].p_enrolment==='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', U.marked);
    check('...and a row that is not a real ticket is skipped', !got.some(x => x.to==='bad@fx-test.invalid'));
    check('someone the portal does not let ask (not case study staff) sends nothing', call({action:'study.remind', sb:'tok.public.x'}).ok===false && mails.length===n0+1);
  }
  NOW += 13*3600*1000;
  check('a booth session from the portal runs out after 12 hours (the portal renews it)', call({action:'whoami', token:a.token}).ok===false);
  NOW -= 13*3600*1000;
}

console.log('\nwhat a person types is text in the sheet, never a formula');
{
  const { token: t } = call({ action:'portal', sb:'tok.admin.x' }), F = "=IMPORTRANGE(1)", formulas = () => Object.entries(tabs).flatMap(([n, o]) => o.rows.flat().filter(v => typeof v === 'string' && /^[=+@]/.test(v)).map(v => n + ': ' + v));
  check('before: no cell holds a formula', formulas().length === 0, formulas());
  const back = call({ action:'admin.settings', token:t, settings:{ passcode:F, privacy_contact:F, gift_products:F } }); const all = back.settings || {};
  check('a setting that starts with = is kept as it was typed, as text', back.ok === true && all.passcode === F && formulas().length === 0, [formulas(), back]);
  const sec = call({ action:'admin.section.set', token:t, id:'range', mode:'locked', passcode:F, message:'+' + F }); check('...a section\'s passcode and message', sec.ok === true && sec.sections.find(x => x.id === 'range').passcode === F && formulas().length === 0, [formulas(), sec.error]);
  check('...and that passcode still opens it', call({ action:'unlock', section:'range', passcode:F }).ok === true && call({ action:'unlock', section:'range', passcode:'x' }).ok === false); call({ action:'admin.section.set', token:t, id:'range', mode:'show' });
  const seg = call({ action:'admin.segment.save', token:t, segment:{ title:F, eyebrow:F, description:'@SUM(1)', link_label:'-1+1' } }); check('...the words of a segment', seg.ok === true && seg.segments.some(x => x.title === F && x.link_label === '-1+1') && formulas().length === 0, formulas()); call({ action:'admin.segment.delete', token:t, id:seg.id });
  call({ action:'admin.settings', token:t, settings:{ passcode:'0123' } }); check('a passcode of digits keeps its first 0', tabs.Settings.rows.some(r => r[0] === 'passcode' && r[1] === "'0123") && call({ action:'admin.get', token:t }).settings.passcode === '0123');
  call({ action:'admin.settings', token:t, settings:{ passcode:'', gift_products:'' } });
}

console.log('\na session is not in the sheet');
{
  const { token: t } = call({ action:'portal', sb:'tok.admin.x' }); const rows = tabs['Admin sessions'].rows;
  check('the tab holds a mark, not the session', /^[0-9a-f-]{36}$/.test(t) && !JSON.stringify(rows).includes(t) && rows.slice(1).every(r => /^h:/.test(r[0])));
  check('what is in the tab opens nothing', call({ action:'whoami', token: rows.at(-1)[0] }).ok === false && call({ action:'whoami', token:t }).ok === true);
  rows.push(['99999999-9999-4999-8999-999999999999', 'portal-admin', 'boss@fx-test.invalid', new FakeDate(), new FakeDate(NOW + 3600e3), '', '']);
  check('nor does a session written there the old way', call({ action:'admin.get', token:'99999999-9999-4999-8999-999999999999' }).ok === false); rows.pop();
}

console.log('\na sign-in is looked at before the portal is asked');
{
  const n = o => { ASKED.length = 0; const r = call(o); return [r.ok, ASKED.length]; }, none = r => r[0] === false && r[1] === 0;
  check('text with dots in it, a sign-in that ran out, one from elsewhere: nothing is asked', ['portal', 'study.stop', 'study.remind', 'news.send'].every(action => none(n({ action, sb:'a.b.c', news:'dddddddd-dddd-4ddd-8ddd-dddddddddddd' }))) && none(n({ action:'portal', sb:jwt('tok.admin.x', { exp: 5 }) })) && none(n({ action:'portal', sb:jwt('tok.admin.x', { iss:'https://x.supabase.co/auth/v1' }) })));
  const known = jwt('tok.admin.x', {}, 'a25vd24'); call({ action:'portal', sb:known }); let asked = 0; for (let i = 0; i < 90; i++) asked += n({ action: i % 2 ? 'portal' : 'study.stop', sb: jwt('tok.nobody.x', {}, 'bm8' + i) })[1];
  check('ninety made-up ones cost at most forty rounds', asked > 0 && asked <= 80, asked); check('...and somebody the portal knows still gets in', call({ action:'portal', sb:known }).ok === true);
  for (const k of [...CACHE.keys()]) if (/^signin-/.test(k)) CACHE.delete(k);
}

console.log('\na spin nobody collects gives its unit back');
{
  const { token: t } = call({ action:'portal', sb:'tok.admin.x' }), set = (product, quantity) => call({ action:'admin.stock.set', token:t, product, quantity }), left = p => call({ action:'admin.get', token:t }).stock.find(x => x.product === p)?.quantity;
  for (const x of call({ action:'admin.get', token:t }).stock) set(x.product, 0);
  set('Test gift', 3); call({ action:'admin.settings', token:t, settings:{ gift_active:'yes', games_off:'' } }); CACHE.clear();
  const spin = d => call({ action:'gift.spin', device:d }), scan = claim => call({ action:'admin.gift.redeem', token:t, claim }), A = spin('phone-a1'), B = spin('phone-b1'), C = spin('phone-c1');
  check('three spins empty the wheel', A.ok && B.ok && C.ok && left('Test gift') === 0 && spin('phone-d1').reason === 'nostock');
  check('one collected at once stays collected', scan(A.claim).ok === true); NOW += 29 * 60e3; CACHE.clear(); check('after 29 minutes the others are still held', spin('phone-d1').reason === 'nostock');
  NOW += 2 * 60e3; CACHE.clear(); const wheel = call({ action:'gift.wheel' }); check('after 31 the two not collected are back on the wheel', wheel.products.length === 1 && left('Test gift') === 2, [wheel, left('Test gift')]);
  const claims = call({ action:'admin.get', token:t }).claims || []; check('the list says why', claims.filter(c => c.reset_by === 'not collected in time').length === 2, claims);
  const late = scan(B.claim); check('a visitor who comes late still gets the gift, and it is taken off the count again', late.ok === true && late.product === 'Test gift' && left('Test gift') === 1, late);
  check('...once', scan(B.claim).already === true && left('Test gift') === 1);
  const C2 = spin('phone-c1'); check('a phone whose spin ran out may spin again, and its older code is then refused', C2.ok === true && C2.claim !== C.claim && /newer code/.test(scan(C.claim).error) && scan(C2.claim).ok === true && left('Test gift') === 0);
  set('Test gift', 1); const E = spin('phone-e1'); NOW += 31 * 60e3; CACHE.clear(); const G = spin('phone-g1'); const gone = scan(E.claim); check('late, and the last one went to somebody else: said plainly', E.ok && G.ok && gone.ok === false && /has run out/.test(gone.error), [E, G, gone]);
  NOW -= 62 * 60e3; CACHE.clear();
  let given = 0, busy = 0; set('Test gift', 500); for (let i = 0; i < 430; i++) { const r = spin('robot-' + String(i).padStart(4, '0')); if (r.ok) given++; else if (r.reason === 'busy') busy++; } check('a loop gets four hundred a minute at most, more than a full hall', given === 400 && busy === 30, [given, busy]);
  NOW += 61e3; check('...and a visitor a minute later is served', spin('visitor-1').ok === true); call({ action:'admin.settings', token:t, settings:{ gift_active:'no' } });
}

console.log('\nwhat a failure tells a stranger');
{
  const keep = tabs.Settings; delete tabs.Settings; CACHE.clear(); const out = call({ action:'gift.spin', device:'phone-z9' }); const { token: t } = call({ action:'portal', sb:'tok.admin.x' }), adm = call({ action:'admin.settings', token:t, settings:{ welcome:'show' } }); tabs.Settings = keep;
  check('that something went wrong, and nothing Google said', out.ok === false && out.error === 'script error', out); check('...somebody signed in to the controls is told what', adm.ok === false && /no tab Settings/.test(adm.error), adm);
}

console.log('\nthe script as it ships: the portal is the only door');
{
  const tabs2 = {}; const mails2 = [];
  const M = (() => {
    const SpreadsheetApp = { flush(){}, openById: () => ({ getSheetByName: n => tabs2[n] ? mkSheet(tabs2[n]) : null,
      insertSheet: n => { tabs2[n]={rows:[]}; return mkSheet(tabs2[n]); } }) };
    const MailApp = { sendEmail: o => mails2.push(o), getRemainingDailyQuota: () => 100 };
    const Date = Date_;
    return eval(`(() => { ${shipped}
      return { doPost, setUp }; })()`);
  })();
  const call2 = o => JSON.parse(M.doPost({ postData:{ contents: JSON.stringify(signed(o)), type:'text/plain' } }));
  M.setUp();
  const l = call2({action:'login', email:OWNER});
  check('asking for a link as the owner answers as it always did, and mails nothing', l.ok===true && l.sent===true && mails2.length===0, mails2.length);
  const c2 = call2({action:'code', email:OWNER});
  check('asking for a code as the owner answers as it always did, and mails nothing', c2.ok===true && c2.sent===true && mails2.length===0, mails2.length);
  check('...so there is no code to type in', call2({action:'redeem', email:OWNER, code:'123456'}).ok===false);
  const pa = call2({action:'portal', sb:'tok.admin.x'});
  check('the portal sign-in still opens a session', pa.ok===true && call2({action:'admin.get', token:pa.token}).ok===true, pa);
}

console.log(ok? '\nadmin: sign in by link or code, settings, sections, segments, privacy, gifts, the guide' : '\nSOMETHING IS WRONG');
process.exit(ok?0:1);
