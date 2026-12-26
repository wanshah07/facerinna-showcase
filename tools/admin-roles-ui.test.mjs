/* Roles, stock and resets as a person meets them: the real admin page and
   counter screen, talking to the real booth-admin script (Google services
   stubbed, see booth-admin-harness.mjs) through a local server.

   What it has to do: show each person the tabs and cards of the areas they
   hold and nothing else, keep the two faces of the page apart (the booth, and
   the main page lock under ?part=page), let nobody in except through the
   portal account, manage the stock on the wheel and let a device play again,
   and tell counter staff without Counter why the camera will not open.

   People are no longer added on this page: that is done in the portal, under
   Members. The script's own list is still what the script-level tests drive
   (admin-roles.test.mjs); here it is only a quick way to make a person with
   a given set of areas. */
import pkg from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { load, OWNER } from './booth-admin-harness.mjs';
import { ROOT, PAGE } from './paths.mjs';
const {chromium}=pkg;
const PORT=8199, BASE='http://127.0.0.1:'+PORT, API=BASE+'/api';
let bad=0; const chk=(l,ok,x)=>{ if(!ok) bad++;
  console.log((ok?'  PASS  ':'  FAIL  ')+l+(!ok&&x!==undefined?'  -> '+JSON.stringify(x):'')); };
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn, ms=6000, step=80){ const t=Date.now(); while(Date.now()-t<ms){ if(await fn()) return true; await sleep(step);} return fn(); }

const H = load();
const posted=[];
const TYPES={'.html':'text/html; charset=utf-8','.js':'text/javascript','.png':'image/png','.webmanifest':'application/manifest+json'};
const srv=http.createServer((req,res)=>{
  const u=new URL(req.url,BASE);
  if(u.pathname==='/api'){
    let body=''; req.on('data',c=>body+=c); req.on('end',()=>{
      let out; try{ const b=JSON.parse(body||'{}'); posted.push(b); out=H.call(b); }catch(e){ out={ok:false,error:String(e.message)}; }
      res.writeHead(200,{'Content-Type':'application/json','Access-Control-Allow-Origin':'*'}); res.end(JSON.stringify(out));
    }); return;
  }
  let f=decodeURIComponent(u.pathname); if(f.endsWith('/')) f+='index.html';
  if(f==='/sw.js'){ res.writeHead(404); res.end(); return; }
  const fp=path.join(ROOT,f);
  if(!fs.existsSync(fp)||!fs.statSync(fp).isFile()){ res.writeHead(404); res.end(); return; }
  res.writeHead(200,{'Content-Type':TYPES[path.extname(f)]||'application/octet-stream','Cache-Control':'no-store'});
  res.end(fs.readFileSync(fp));
});
await new Promise(r=>srv.listen(PORT,'127.0.0.1',r));
const b=await chromium.launch();

/* The portal, as the script reaches it: who each portal sign-in is, and what Members says about them. */
const PORTAL = {
  'sb.boss.x':   { id:'11111111-1111-4111-8111-111111111111', email:'boss@fx-test.invalid',   role:'admin', status:'active', areas:[] },
  'sb.media.x':  { id:'22222222-2222-4222-8222-222222222222', email:'media@fx-test.invalid',  role:'staff', status:'active', areas:['booth_media'] },
  'sb.editor.x': { id:'33333333-3333-4333-8333-333333333333', email:'editor@fx-test.invalid', role:'staff', status:'active', areas:['content'] },
  'sb.bare.x':   { id:'44444444-4444-4444-8444-444444444444', email:'bare@fx-test.invalid',   role:'staff', status:'active', areas:[] },
  'sb.late.x':   { id:'55555555-5555-4555-8555-555555555555', email:'late@fx-test.invalid',   role:'booth', status:'active', areas:['booth_games'] } };
H.FETCH.answer = (url, opt) => {
  if(!/\/auth\/v1\/|\/rest\/v1\//.test(url)) return { code:200, text:'{"ok":true}' };   /* anything else the script fetches */
  const u = PORTAL[nameIn(String(((opt||{}).headers||{}).Authorization||'').replace('Bearer ',''))];
  if(!u) return { code:401, text:'{"msg":"bad jwt"}' };
  if(/\/auth\/v1\/user$/.test(url)) return { code:200, text:JSON.stringify({ id:u.id, email:u.email, email_confirmed_at:'2026-01-01T00:00:00Z' }) };
  if(/rpc\/fx_booth_pass$/.test(url)) return { code:200, text:JSON.stringify(u.status==='active' && u.role!=='public' ? { role:u.role, areas:u.areas||[] } : null) };
  return { code:404, text:'{}' };
};
/* 'sb.boss.x' stands for that person's sign-in, written as the portal's server writes one: the script looks at it before it asks */
const b64=o=>Buffer.from(JSON.stringify(o)).toString('base64url'), EXP=Math.floor(Date.now()/1000)+3600;
const SB=who=>b64({alg:'ES256'})+'.'+b64({iss:'https://hjnqcunyjfnpnunkiacw.supabase.co/auth/v1',sub:who,exp:EXP})+'.c2ln';
function nameIn(t){ try{ return JSON.parse(Buffer.from(t.split('.')[1],'base64url').toString()).sub; }catch(e){ return ''; } }
const portalAuth = sb => ({ access_token:SB(sb), refresh_token:'r', expires_at:Math.floor(Date.now()/1000)+3600 });

/* part: 'page' opens the main page face (admin.html?part=page), anything else the booth */
async function asPerson(token, w=1280, h=900, part){
  const c=await b.newContext({viewport:{width:w,height:h}});
  await c.addInitScript(([a,t])=>{ window.__BOOTH_API=a; window.__PORTAL_DB=''; try{ sessionStorage.setItem('fx.admin.token',t); }catch(e){} }, [API, token]);
  const p=await c.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  p.on('dialog', d=>d.accept());
  await p.goto(BASE+'/admin.html'+(part==='page'?'?part=page':''),{waitUntil:'load'});
  await until(()=>p.evaluate(()=>!document.getElementById('app').hidden));
  await sleep(300);
  return {c,p,errs};
}
const tabsShown = p => p.evaluate(()=>[...document.querySelectorAll('.tab')].filter(t=>!t.hidden).map(t=>t.dataset.view).join());
/* Nobody signed in to the booth in this tab; `sb` is what the portal keeps in this browser, if anything. */
async function fromPortal(page, sb, w=1280, h=900){
  const c=await b.newContext({viewport:{width:w,height:h}});
  await c.addInitScript(([a,auth])=>{ window.__BOOTH_API=a; window.__PORTAL_DB='';
    try{ if(auth && !sessionStorage.getItem('fx.test.seeded')){ localStorage.setItem('fx.portal.auth', JSON.stringify(auth)); sessionStorage.setItem('fx.test.seeded','1'); } }catch(e){} }, [API, sb ? portalAuth(sb) : null]);
  const p=await c.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  p.on('dialog', d=>d.accept());
  await p.goto(BASE+page,{waitUntil:'load'});
  return {c,p,errs};
}
const hidden = (p,sel) => p.evaluate(s=>{ const e=document.querySelector(s); return !e || !!e.closest('[hidden]'); }, sel);

const own = H.signIn(OWNER);

console.log('\n── the owner, on the booth face');
{
  const {c,p,errs}=await asPerson(own.token);
  chk('the booth tabs: settings, QR & posters, documents, gifts, visitors', await tabsShown(p)==='settings,media,docs,gifts,visitors', await tabsShown(p));
  chk('...no Sections tab and no page lock card: those are the main page face', await hidden(p,'#tabSections') && await hidden(p,'#cardPage') && await hidden(p,'#cardAbout'));
  chk('...the games, gift and counter cards are there, with a Save button', !(await hidden(p,'#cardGames')) && !(await hidden(p,'#cardGift')) && !(await hidden(p,'#cardCounter')) && !(await hidden(p,'#saveRow')));
  chk('People, Segments and the privacy card are gone from the page altogether', await p.evaluate(()=>
    ['tabAdmins','viewAdmins','teamForm','adminList','tabSegments','viewSegments','segForm','segList','cardPrivacy','privEntity'].filter(i=>document.getElementById(i)).join())==='');
  chk('there is no sign-in form left behind the page either', await p.evaluate(()=>
    ['loginForm','loginEmail','loginCode','sendAgain'].filter(i=>document.getElementById(i)).join())==='');
  /* saving the booth face must not send the page lock along with it: the form for it is not on this face */
  const n = posted.length;
  await p.click('#saveSettings');
  await until(()=>p.evaluate(()=>/Saved/.test(document.getElementById('settingsState').textContent)));
  const sent = posted.slice(n).find(x=>x.action==='admin.settings');
  chk('saving here sends the games, tournament and gift settings and none of the page lock', sent
    && ['page_mode','passcode','lock_message','hidden_message','welcome'].every(k=>!(k in sent.settings))
    && ['games_off','tour_active','gift_active','gift_points'].every(k=>k in sent.settings), sent && Object.keys(sent.settings));

  console.log('\n── gifts: stock and claims, as the owner');
  await p.click('#tabGifts');
  chk('the stock starts as the old products, not counted', await p.evaluate(()=>
    document.querySelectorAll('#stockList .stock').length===8 && /Not counted/.test(document.querySelector('#stockList').textContent)));
  /* one step that does not happen must not take the rest of this file with it: it is counted, and the run goes on */
  p.setDefaultTimeout(8000);
  try{
    const first = await p.evaluate(()=>document.querySelector('#stockList .stock').dataset.product);
    const S = `#stockList .stock[data-product="${first.replace(/"/g,'\\"')}"]`;
    await p.fill(S+' .stockn','3'); await p.click(S+' .stockset');
    await until(()=>p.evaluate(s=>/3 left/.test(document.querySelector(s)?.textContent||''), S));
    chk('Set count 3: "3 left", and the sheet has 3', await p.evaluate(s=>/3 left/.test(document.querySelector(s).textContent), S)
      && H.tabs['Gift stock'].rows.find(r=>r[0]===first)[1]===3);
    await p.fill(S+' .stockn','2'); await p.click(S+' .stockadd');
    await until(()=>p.evaluate(s=>/5 left/.test(document.querySelector(s)?.textContent||''), S));
    chk('Add 2: 5 left', H.tabs['Gift stock'].rows.find(r=>r[0]===first)[1]===5);
    await p.fill(S+' .stockn','0'); await p.click(S+' .stockset');
    await until(()=>p.evaluate(s=>/Out of stock/.test(document.querySelector(s)?.textContent||''), S));
    chk('Set 0: out of stock, off the wheel', await p.evaluate(s=>document.querySelector(s).classList.contains('out'), S));
    await p.fill('#stockName','Travel kit'); await p.fill('#stockQty','4'); await p.click('#stockAdd');
    await until(()=>p.evaluate(()=>!!document.querySelector('#stockList .stock[data-product="Travel kit"]')));
    chk('Add a product: on the list with 4', H.tabs['Gift stock'].rows.some(r=>r[0]==='Travel kit' && r[1]===4));
    await p.click('#stockList .stock[data-product="Travel kit"] .stockrm');
    await until(()=>p.evaluate(()=>!document.querySelector('#stockList .stock[data-product="Travel kit"]')));
    chk('Remove it: gone from the sheet', !H.tabs['Gift stock'].rows.some(r=>r[0]==='Travel kit'));
  }catch(e){ chk('the stock steps ran to the end', false, String(e.message).split('\n')[0]); }
  p.setDefaultTimeout(30000);
  chk('no page errors', errs.length===0, errs);
  await c.close();
}

console.log('\n── claims: letting a device play again');
{
  /* a product with no count is off the wheel, so one needs a number before the gift can be on */
  H.call({ action:'admin.stock.set', token:own.token, product:H.tabs['Gift stock'].rows[1][0], quantity:50 });
  H.call({ action:'admin.settings', token:own.token, settings:{ gift_active:'yes' } });
  const k1 = H.call({ action:'gift.claim', device:'phoneAAA1', score:9000, game:'facy-run', name:'Siti' });
  H.call({ action:'admin.gift.redeem', token:own.token, claim:k1.claim });
  H.call({ action:'gift.claim', device:'phoneBBB1', score:7000, game:'facy-run', name:'Raj' });
  const {c,p,errs}=await asPerson(own.token);
  await p.click('#tabGifts');
  chk('claims list: Raj waiting, Siti given a product', await p.evaluate(()=>{
    const t=document.getElementById('claimList').textContent; return /Raj/.test(t) && /Waiting at the counter/.test(t) && /Siti/.test(t) && /Gave /.test(t); }));
  await p.fill('#claimSearch','siti');
  chk('search narrows it to Siti', await p.evaluate(()=>document.querySelectorAll('#claimList .claim').length===1 && /Siti/.test(document.getElementById('claimList').textContent)));
  await p.click('#claimList .claim[data-device="phoneAAA1"] .claimreset');
  await until(()=>Promise.resolve(!!H.tabs['Gifts'].rows.find(r=>r[1]==='phoneAAA1')[9]));
  chk('Let play again: the row is stamped reset by the owner', H.tabs['Gifts'].rows.find(r=>r[1]==='phoneAAA1')[10]===OWNER);
  chk('...the card says Reset and the button is gone', await until(()=>p.evaluate(()=>{
    const c=document.querySelector('#claimList .claim[data-device="phoneAAA1"]'); return !!c && /Reset/.test(c.textContent) && !c.querySelector('.claimreset'); })));
  const k2 = H.call({ action:'gift.claim', device:'phoneAAA1', score:9000, game:'facy-run', name:'Siti' });
  chk('...and Siti’s phone earns a new code', k2.ok && k2.claim!==k1.claim && !k2.redeemed, k2);
  chk('no page errors', errs.length===0, errs);
  await c.close();
}

console.log('\n── staff see only their areas');
const staff = async (email, access) => {
  H.call({ action:'admin.team.save', token:own.token, person:{ email, role:'staff', access } });
  return H.signIn(email).token;
};
{
  const ctok = await staff('counter@clinic.test',['counter','guide']);
  const {c,p,errs}=await asPerson(ctok);
  chk('Counter only: one tab, Settings', await tabsShown(p)==='settings', await tabsShown(p));
  chk('...showing the counter card and nothing else', !(await hidden(p,'#cardCounter')) && await hidden(p,'#cardPage')
    && await hidden(p,'#cardGift') && await hidden(p,'#cardGames') && await hidden(p,'#saveRow'));
  H.call({ action:'admin.settings', token:own.token, settings:{ passcode:'booth2026' } });
  const seen = H.call({ action:'admin.get', token:ctok });
  chk('...and the script does not send this person the passcode', await p.evaluate(()=>document.getElementById('passcode').value==='')
    && !('passcode' in seen.settings) && !JSON.stringify(seen).includes('booth2026'), Object.keys(seen.settings));
  chk('no page errors', errs.length===0, errs);
  await c.close();
}
{
  const {c,p,errs}=await asPerson(await staff('store@clinic.test',['stock']));
  chk('Stock only: one tab, Gifts, with stock and without claims', await tabsShown(p)==='gifts'
    && !(await hidden(p,'#stockList')) && await hidden(p,'#claimList'));
  chk('no page errors', errs.length===0, errs);
  await c.close();
}
{
  const {c,p,errs}=await asPerson(await staff('nobody@clinic.test',[]));
  chk('Nothing ticked: no tabs, and a note saying to ask an admin', await tabsShown(p)==='' && !(await hidden(p,'#noAccess')));
  chk('no page errors', errs.length===0, errs);
  await c.close();
}

console.log('\n── the main page face: admin.html?part=page');
{
  H.call({ action:'admin.settings', token:own.token, settings:{ passcode:'booth2026', lock_message:'Ask the team' } });
  const {c,p,errs}=await asPerson(own.token, 1280, 900, 'page');
  chk('the owner gets two tabs: the page lock and Sections', await tabsShown(p)==='settings,sections', await tabsShown(p));
  chk('...the first one is called Page lock here', (await p.evaluate(()=>document.getElementById('tabSettings').textContent.trim()))==='Page lock');
  chk('...showing the page lock card and what it does', !(await hidden(p,'#cardPage')) && !(await hidden(p,'#cardAbout')) && !(await hidden(p,'#saveRow')));
  chk('...and none of the booth: no games, gift or counter card, no gifts, posters, documents or visitors tab',
    await hidden(p,'#cardGames') && await hidden(p,'#cardGift') && await hidden(p,'#cardCounter')
    && await hidden(p,'#tabGifts') && await hidden(p,'#tabMedia') && await hidden(p,'#tabDocs') && await hidden(p,'#tabVisitors'));
  chk('the form shows what the sheet holds', await p.evaluate(()=>document.getElementById('modeOpen').checked
    && document.getElementById('passcode').value==='booth2026' && document.getElementById('lockMessage').value==='Ask the team'));
  await p.check('#modeLocked'); await p.fill('#lockMessage','Members only tonight');
  const n = posted.length;
  await p.click('#saveSettings');
  await until(()=>p.evaluate(()=>/Saved/.test(document.getElementById('settingsState').textContent)));
  const sent = posted.slice(n).find(x=>x.action==='admin.settings');
  chk('saving sends the five page settings and nothing else', sent && Object.keys(sent.settings).sort().join()==='hidden_message,lock_message,page_mode,passcode,welcome', sent && Object.keys(sent.settings));
  const now = H.call({ action:'admin.get', token:own.token }).settings;
  chk('...and the page is locked with the new message', now.page_mode==='locked' && now.lock_message==='Members only tonight', now);
  await p.click('#tabSections');
  chk('Sections lists the parts of the main page', await until(()=>p.evaluate(()=>document.querySelectorAll('#secList .item').length>=3 && !document.getElementById('viewSections').hidden)));
  const firstId = await p.evaluate(()=>document.querySelector('#secList .item').dataset.id);
  await p.selectOption(`#secList .item[data-id="${firstId}"] .secmode`,'hidden');
  await p.click(`#secList .item[data-id="${firstId}"] .secsave`);
  chk('hiding a part reaches the page config', await until(()=>Promise.resolve((H.call({ action:'config' }).section_states||[]).some(x=>x.id===firstId && x.mode==='hidden'))),
    H.call({ action:'config' }).section_states);
  H.call({ action:'admin.section.set', token:own.token, id:firstId, mode:'show' });
  H.call({ action:'admin.settings', token:own.token, settings:{ page_mode:'open' } });
  chk('no page errors', errs.length===0, errs);
  await c.close();
}
{
  /* the areas still decide inside each face */
  const ptok = await staff('pagelock@clinic.test',['page']);
  let o=await asPerson(ptok, 1280, 900, 'page');
  chk('Page only, on the main page face: the page lock and no Sections', await tabsShown(o.p)==='settings' && !(await hidden(o.p,'#cardPage')), await tabsShown(o.p));
  chk('no page errors', o.errs.length===0, o.errs); await o.c.close();
  o=await asPerson(ptok);
  chk('...and on the booth face there is nothing for them', await tabsShown(o.p)==='' && !(await hidden(o.p,'#noAccess')), await tabsShown(o.p));
  chk('no page errors', o.errs.length===0, o.errs); await o.c.close();
  o=await asPerson(await staff('counter2@clinic.test',['counter','stock']), 1280, 900, 'page');
  chk('Booth areas only, on the main page face: nothing, and the note says where it is ticked',
    await tabsShown(o.p)==='' && !(await hidden(o.p,'#noAccess')) && /Members/.test(await o.p.evaluate(()=>document.getElementById('noAccess').textContent)), await tabsShown(o.p));
  chk('no page errors', o.errs.length===0, o.errs); await o.c.close();
}

console.log('\n── the only way in: the portal account');
{
  const n = posted.length;
  const {c,p,errs}=await fromPortal('/admin.html', null);
  await sleep(500);
  chk('nobody logged in to the portal here: the sign-in card, with one way on, to the portal log in', await p.evaluate(()=>
    !document.getElementById('viewLogin').hidden && document.getElementById('app').hidden
    && document.getElementById('portalIn').getAttribute('href')==='portal/#/login' && !document.getElementById('portalIn').closest('[hidden]')));
  chk('...with nothing to type: no address, no code', await p.evaluate(()=>document.querySelectorAll('#viewLogin input, #viewLogin form').length===0));
  chk('...and it says where access is given', /Members/.test(await p.evaluate(()=>document.getElementById('loginLead').textContent)));
  chk('...and the script was asked nothing', posted.length===n, posted.slice(n).map(x=>x.action));
  chk('no page errors', errs.length===0, errs);
  await c.close();
}
{
  const n = posted.length;
  const {c,p,errs}=await fromPortal('/admin.html', 'sb.boss.x');
  chk('a portal admin logged in on this browser: the booth controls open with no second sign-in', await until(()=>p.evaluate(()=>!document.getElementById('app').hidden)));
  await sleep(300);
  const ask = posted.slice(n).find(x=>x.action==='portal');
  chk('...by handing the portal sign-in to the script', !!ask && ask.sb===SB('sb.boss.x'), posted.slice(n).map(x=>x.action));
  chk('...it says who is signed in, and keeps the booth session for this tab', await p.evaluate(()=>
    document.getElementById('whoEmail').textContent==='boss@fx-test.invalid' && !!sessionStorage.getItem('fx.admin.token')));
  chk('...with every booth tab', await tabsShown(p)==='settings,media,docs,gifts,visitors', await tabsShown(p));
  await p.reload({waitUntil:'load'});
  await until(()=>p.evaluate(()=>!document.getElementById('app').hidden)); await sleep(300);
  chk('a reload stays in on the session it kept, without asking the portal again', posted.slice(n).filter(x=>x.action==='portal').length===1
    && posted.slice(n).some(x=>x.action==='admin.get'), posted.slice(n).map(x=>x.action));
  await p.click('#signOut');
  chk('Sign out goes back to the sign-in card and forgets the session', await until(()=>p.evaluate(()=>!document.getElementById('viewLogin').hidden && !sessionStorage.getItem('fx.admin.token'))));
  chk('no page errors', errs.length===0, errs);
  await c.close();
}
{
  let o=await fromPortal('/admin.html', 'sb.media.x');
  await until(()=>o.p.evaluate(()=>!document.getElementById('app').hidden)); await sleep(300);
  chk('portal staff with only "booth media" ticked in Members: posters, documents and visitors, nothing else',
    await tabsShown(o.p)==='media,docs,visitors', await tabsShown(o.p));
  chk('no page errors', o.errs.length===0, o.errs); await o.c.close();

  o=await fromPortal('/admin.html?part=page', 'sb.editor.x');
  await until(()=>o.p.evaluate(()=>!document.getElementById('app').hidden)); await sleep(300);
  chk('portal staff who edit the main page: the page lock and Sections on the main page face', await tabsShown(o.p)==='settings,sections' && !(await hidden(o.p,'#cardPage')), await tabsShown(o.p));
  chk('no page errors', o.errs.length===0, o.errs); await o.c.close();

  o=await fromPortal('/admin.html', 'sb.bare.x');
  chk('a portal account with no booth area ticked stays out, and is told where it is ticked', await until(()=>o.p.evaluate(()=>
    /Members in the portal/.test(document.getElementById('portalSay').textContent) && !document.getElementById('portalSay').hidden))
    && await o.p.evaluate(()=>!document.getElementById('viewLogin').hidden && document.getElementById('app').hidden && !sessionStorage.getItem('fx.admin.token')),
    await o.p.evaluate(()=>document.getElementById('portalSay').textContent));
  chk('no page errors', o.errs.length===0, o.errs); await o.c.close();

  o=await fromPortal('/admin.html', 'sb.nobody.x');
  chk('a sign-in the portal does not know stays out', await until(()=>o.p.evaluate(()=>!document.getElementById('portalSay').hidden && document.getElementById('app').hidden))
    && await o.p.evaluate(()=>!sessionStorage.getItem('fx.admin.token')), await o.p.evaluate(()=>document.getElementById('portalSay').textContent));
  chk('no page errors', o.errs.length===0, o.errs); await o.c.close();
}

console.log('\n── the counter screen, for a portal account without Counter');
{
  const {c,p,errs}=await fromPortal('/scan.html', 'sb.late.x', 390, 844);
  await until(()=>p.evaluate(()=>/not ticked/.test(document.getElementById('gateSay').textContent)));
  chk('logged in, and told plainly that the booth counter is not ticked', await p.evaluate(()=>/booth counter is not ticked/.test(document.getElementById('gateSay').textContent)
    && !document.getElementById('gate').classList.contains('hidden') && document.getElementById('camWrap').classList.contains('hidden')), await p.evaluate(()=>document.getElementById('gateSay').textContent));
  chk('...and no counter session is kept for an account that may not use it', await p.evaluate(()=>!sessionStorage.getItem('fx.admin.token')));
  await p.click('#gateGo'); await sleep(400);
  chk('tapping again before the tick: still refused', await p.evaluate(()=>/booth counter is not ticked/.test(document.getElementById('gateSay').textContent)));
  PORTAL['sb.late.x'].areas = ['booth_games','booth_counter'];
  await p.click('#gateGo');
  chk('after the tick in Members: one tap opens the gate', await until(()=>p.evaluate(()=>document.getElementById('gate').classList.contains('hidden'))));
  chk('...and the session it keeps is one the script lets redeem', await p.evaluate(()=>sessionStorage.getItem('fx.admin.token')).then(t=>{
    const w=H.call({ action:'whoami', token:t }); return w.ok===true && w.access.indexOf('counter')>=0; }));
  chk('no page errors', errs.length===0, errs);
  await c.close();
}

console.log('\n── on a narrow phone: the tournament list stays inside its card');
for (const w of [320, 360]) {
  const {c,p,errs}=await asPerson(own.token, w, 800);
  await p.click('#tabSettings'); await sleep(300);
  const r=await p.evaluate(()=>{ const l=document.getElementById('tourList'); if(!l) return {none:true}; const card=l.closest('.card').getBoundingClientRect();
    const over=[...l.querySelectorAll('li')].filter(li=>{ const b=li.getBoundingClientRect(); return b.right>card.right+1 || b.left<card.left-1 || [...li.querySelectorAll('input,label,em')].some(e=>e.getBoundingClientRect().right>card.right+1); }).length;
    return { rows:l.querySelectorAll('li').length, over, sideways:document.documentElement.scrollWidth>innerWidth }; });
  chk(`${w}px: all twelve tournament rows are inside the card, the page does not scroll sideways`, r.rows===12 && r.over===0 && !r.sideways, r);
  chk(`${w}px: no page errors`, errs.length===0, errs); await c.close();
}

console.log('\n── on a phone');
{
  const {c,p,errs}=await asPerson(own.token, 390, 844);
  for(const t of ['tabMedia','tabGifts','tabSettings']){
    await p.click('#'+t); await sleep(200);
    chk(t+': no sideways scroll at 390px', await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth), await p.evaluate(()=>document.documentElement.scrollWidth));
  }
  chk('no page errors', errs.length===0, errs);
  await c.close();
}
{
  const {c,p,errs}=await asPerson(own.token, 390, 844, 'page');
  for(const t of ['tabSections','tabSettings']){
    await p.click('#'+t); await sleep(200);
    chk('main page face, '+t+': no sideways scroll at 390px', await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth), await p.evaluate(()=>document.documentElement.scrollWidth));
  }
  chk('no page errors', errs.length===0, errs);
  await c.close();
}

await b.close(); srv.close();
console.log(bad?`\n${bad} FAILED`:'\nthe admin page shows each person their areas, and the counter says why it will not open');
process.exit(bad?1:0);
