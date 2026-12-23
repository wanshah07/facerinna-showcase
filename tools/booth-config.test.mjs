/* The booth page and the admin page against a stand-in for the Apps Script,
   served in-process so what each one posts can be checked and what each one
   is told can be chosen. The script itself is tested in booth-admin.test.mjs;
   this is the two pages doing what they are told. */
import pkg from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, PAGE, pageSource } from './paths.mjs';
const {chromium}=pkg;
const PORT=Number(process.env.TEST_PORT)||8127, BASE='http://127.0.0.1:'+PORT, API=BASE+'/api';
let bad=0; const chk=(l,ok,x)=>{ if(!ok) bad++;
  console.log((ok?'  PASS  ':'  FAIL  ')+l+(!ok&&x!==undefined?'  -> '+JSON.stringify(x):'')); };
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn, ms=4000, step=60){ const t=Date.now(); while(Date.now()-t<ms){ if(await fn()) return true; await sleep(step);} return fn(); }
const TYPES={'.html':'text/html; charset=utf-8','.js':'text/javascript','.webmanifest':'application/manifest+json','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp'};

/* ---- the stand-in script ---- */
const S={
  settings:{page_mode:'open', lock_message:'Ask the team for the passcode', hidden_message:'Back on Monday', welcome:'show'},
  passcode:'booth2026',
  segments:[], sections:[['range','The Range'],['qrcore','QR Code'],['talk',"Dr. Peter's Talk"],['game','Games'],['end','End of page']],
  sectionRows:[['range','The Range'],['qrcore','QR Code'],['talk',"Dr. Peter's Talk"],['game','Games']]
    .map(([id,label])=>({id,label,mode:'show',passcode:'',message:''})),
  admins:[{email:'wan@facerinna.test',active:true,name:'Wan'}],
  tokens:{'11111111-1111-4111-8111-111111111111':'wan@facerinna.test'},
  links:{'22222222-2222-4222-8222-222222222222':'wan@facerinna.test'},
  /* the portal: the sign-ins it would vouch for, and the PDPA details kept under Admin, Content */
  portal:{'sb.wan.x':'wan@facerinna.test'}, content:[],
  down:false, posted:[], mails:[]
};
const segMode = s => s.mode || (s.visible===false ? 'hidden' : 'show');
/* what the real script sends: hidden segments not at all, locked ones without
   the embed and the link */
const pubSegs = () => S.segments.filter(s=>segMode(s)!=='hidden').map(s=>{
  const o={id:s.id, after:s.after, eyebrow:s.eyebrow, title:s.title, description:s.description, thumbnail_url:s.thumbnail_url};
  if(segMode(s)==='locked'){ o.locked=true; return o; }
  return {...o, embed_url:s.embed_url, link_url:s.link_url, link_label:s.link_label};
});
const pub=()=>({ok:true, settings:{...S.settings}, segments:pubSegs(), sections:S.sections,
  section_states:S.sectionRows.filter(x=>x.mode!=='show').map(({id,label,mode,message})=>({id,label,mode,message})),
  at:Date.now()});
function handle(b){
  S.posted.push(b);
  const auth=()=>S.tokens[b.token];
  switch(b.action){
    case 'config': return pub();
    case 'unlock': {
      if(b.section){ const x=S.sectionRows.find(r=>r.id===b.section);
        if(!x) return {ok:false,error:'no such section'};
        if(x.mode!=='locked') return {ok:true,open:true};
        return b.passcode===(x.passcode||S.passcode) ? {ok:true} : {ok:false,error:'wrong passcode'}; }
      if(b.segment){ const x=S.segments.find(r=>r.id===b.segment);
        if(!x) return {ok:false,error:'no such segment'};
        if(segMode(x)!=='locked') return {ok:true,open:true};
        return b.passcode===S.passcode
          ? {ok:true, segment:{embed_url:x.embed_url, link_url:x.link_url, link_label:x.link_label}}
          : {ok:false,error:'wrong passcode'}; }
      return b.passcode===S.passcode ? {ok:true} : {ok:false,error:'wrong passcode'};
    }
    case 'login': if(S.admins.some(a=>a.email===String(b.email).toLowerCase())) S.mails.push(b.email); return {ok:true,sent:true};
    /* the portal sign-in, traded for a booth session; anything the portal does not know is refused */
    case 'portal': { const e=S.portal[b.sb]; if(!e) return {ok:false,reason:'noaccess',error:'Your portal account has no booth access. An admin gives it under Members in the portal.'};
      const t='33333333-3333-4333-8333-333333333333'; S.tokens[t]=e; return {ok:true,token:t,email:e,role:'admin',access:[]}; }
    case 'exchange': { const e=S.links[b.key]; if(!e) return {ok:false,error:'that link is not valid'}; delete S.links[b.key];
      const t='33333333-3333-4333-8333-333333333333'; S.tokens[t]=e; return {ok:true,token:t,email:e}; }
    case 'whoami': return auth() ? {ok:true,email:auth()} : {ok:false,error:'signed out'};
    case 'logout': delete S.tokens[b.token]; return {ok:true};
    case 'admin.get': return auth() ? {ok:true,email:auth(),settings:{...S.settings,passcode:S.passcode},segments:S.segments,
      admins:S.admins,sections:S.sections,section_rows:S.sectionRows,quota:97} : {ok:false,error:'signed out'};
    case 'admin.section.set': { if(!auth()) return {ok:false,error:'signed out'};
      const x=S.sectionRows.find(r=>r.id===b.id); if(!x) return {ok:false,error:'no such section'};
      x.mode=b.mode; x.passcode=b.passcode||''; x.message=b.message||'';
      return {ok:true, sections:S.sectionRows}; }
    case 'admin.settings': if(!auth()) return {ok:false,error:'signed out'};
      for(const k of ['page_mode','lock_message','hidden_message','welcome',
                      'privacy_entity','privacy_email','privacy_address','privacy_retention'])
        if(k in b.settings) S.settings[k]=b.settings[k];
      if('passcode' in b.settings) S.passcode=b.settings.passcode;
      return {ok:true,settings:{...S.settings,passcode:S.passcode},public:S.settings};
    default: return {ok:false,error:'unknown action'};
  }
}
const SEEN=[];
const srv=http.createServer((req,res)=>{
  const u=new URL(req.url,BASE);
  if(u.pathname==='/api'){
    if(S.down){ res.destroy(); return; }
    let body=''; req.on('data',c=>body+=c); req.on('end',()=>{ let b={}; try{ b=JSON.parse(body||'{}'); }catch(e){}
      SEEN.push(String(b.action||''));   /* what the page actually asked for */
      res.writeHead(200,{'Content-Type':'application/json'}); res.end(JSON.stringify(handle(b))); });
    return;
  }
  /* the portal's content table, as privacy.html reads it */
  if(u.pathname==='/rest/v1/fx_content'){ res.writeHead(200,{'Content-Type':'application/json'}); res.end(JSON.stringify(S.content)); return; }
  let f=decodeURIComponent(u.pathname); if(f.endsWith('/')) f+='index.html';
  /* no worker here: it would answer later loads itself, and a registration
     that fails is swallowed by the pages */
  if(f==='/sw.js'){ res.writeHead(404); res.end(); return; }
  const fp=path.join(ROOT,f);
  if(!fs.existsSync(fp)||!fs.statSync(fp).isFile()){ res.writeHead(404); res.end(); return; }
  res.writeHead(200,{'Content-Type':TYPES[path.extname(f)]||'application/octet-stream','Cache-Control':'no-store'}); res.end(fs.readFileSync(fp));
});
await new Promise(r=>srv.listen(PORT,'127.0.0.1',r));

const b=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
async function ctx(){ const c=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  await c.addInitScript(([api,db])=>{ window.__BOOTH_API=api; window.__PORTAL_DB=db; }, [API, BASE]);
  return c; }
/* A save is finished when the page says so. Waiting on the server alone lets
   the answer land later and re-render the form underneath whatever is typed
   next -- which is how the settings test went flaky once already. */
async function saved(p, click){
  await p.evaluate(()=>{ document.getElementById('toast').textContent=''; });
  await click();
  return until(()=>p.evaluate(()=>document.getElementById('toast').textContent.trim().length>0));
}
const veil = p => p.evaluate(()=>{ const v=document.getElementById('boothVeil'); if(!v) return null; const r=v.getBoundingClientRect();
  return {text:v.innerText, input:!!v.querySelector('#boothPass'), covers:r.width>=innerWidth-1 && r.height>=innerHeight-1, hiddenBody:getComputedStyle(document.querySelector('.hero')).visibility==='hidden'}; });

/* ------------------------------------------------------------- the page, open */
{
  const c=await ctx(); const p=await c.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  S.segments=[{id:'seg-0000000001',after:'qrcore',eyebrow:'Watch',title:'Skin IQ in 60 seconds',description:'A short clip.',
    thumbnail_url:BASE+'/docs/talk-poster-1.webp',embed_url:BASE+'/uv-card.html',link_url:'https://example.com/more',link_label:'More info',visible:true},
    {id:'seg-0000000002',after:'end',title:'Hidden one',visible:false},
    {id:'seg-0000000003',after:'game',title:'Members video',description:'For clinic partners.',embed_url:BASE+'/uv-card.html?members=only',mode:'locked'}];
  await p.goto(BASE+'/index.html',{waitUntil:'load'});
  await until(()=>p.evaluate(()=>{ try{ return !!JSON.parse(localStorage.getItem('fx.booth.config')).cfg.settings; }catch(e){ return false; } }));
  await sleep(400);
  chk('open: no veil', (await veil(p))===null);
  chk('open: the welcome strip shows', await p.evaluate(()=>getComputedStyle(document.querySelector('.hero-marquee')).display!=='none'));
  /* Extra segments are gone from the booth controls. A sheet from before may still send some: none is drawn. */
  chk('open: the page was sent the segments an old sheet still holds', await p.evaluate(()=>{ try{ return JSON.parse(localStorage.getItem('fx.booth.config')).cfg.segments.length; }catch(e){ return -1; } })===2);
  chk('open: ...and draws none of them, shown or locked', await p.evaluate(()=>!document.querySelector('.booth-seg') && !document.getElementById('segModal')
    && !document.documentElement.innerHTML.includes('Skin IQ in 60 seconds') && !document.documentElement.innerHTML.includes('Members video')));
  chk('open: the config is remembered for offline', await p.evaluate(()=>{ try{ return !!JSON.parse(localStorage.getItem('fx.booth.config')).cfg.settings; }catch(e){ return false; } }));
  /* the way into the admin is Log in now: the booth controls are inside the portal's admin */
  chk('open: Log in is the way into the admin, with no separate icon', await p.evaluate(()=>
    !!document.querySelector('header.nav a#portalLink[href="portal/#/login"]') && !document.querySelector('a[href="admin.html"]')));
  chk('open: no page errors'+(errs.length?': '+errs[0]:''), errs.length===0);

  /* the same visitor, the page now locked */
  S.settings.page_mode='locked'; S.settings.welcome='hide';
  await p.goto(BASE+'/index.html',{waitUntil:'load'});
  await until(async()=>!!(await veil(p)));
  let v=await veil(p);
  chk('locked: a veil covers the page with the message and a passcode box', v && v.covers && v.input && /Ask the team/.test(v.text), v);
  chk('locked: the page behind it is hidden', v && v.hiddenBody, v);
  chk('locked: the welcome strip is hidden too', await p.evaluate(()=>getComputedStyle(document.querySelector('.hero-marquee')).display==='none'));
  await p.fill('#boothPass','wrong'); await p.click('#boothVeil button'); await sleep(400);
  v=await veil(p);
  chk('locked: a wrong passcode stays locked and says so', v && /wrong passcode/i.test(v.text), v);
  await p.fill('#boothPass','booth2026'); await p.click('#boothVeil button');
  chk('locked: the right passcode opens it', await until(async()=>(await veil(p))===null));
  chk('locked: the passcode never travelled in the config', !S.posted.some(x=>x.action==='config' && JSON.stringify(x).includes('booth2026')) && !(await p.evaluate(()=>JSON.stringify(localStorage.getItem('fx.booth.config')).includes('booth2026'))));
  await p.goto(BASE+'/index.html',{waitUntil:'load'}); await sleep(1200);
  chk('locked: once opened, it stays open for the session', (await veil(p))===null);

  /* a new visitor while the script is unreachable: the veil comes from the cache */
  await p.evaluate(()=>sessionStorage.clear());
  S.down=true;
  await p.goto(BASE+'/index.html',{waitUntil:'load'}); await sleep(1500);
  v=await veil(p);
  chk('offline: with the script unreachable the last config still locks the page', v && v.input, v);
  chk('offline: ...from the first paint, not after a flash', await p.evaluate(()=>document.documentElement.classList.contains('booth-veiled')));
  S.down=false;

  /* hidden */
  S.settings.page_mode='hidden';
  await p.goto(BASE+'/index.html',{waitUntil:'load'});
  await until(async()=>{ const x=await veil(p); return x && /Back on Monday/.test(x.text); });
  v=await veil(p);
  chk('hidden: a notice covers the page, with no passcode box', v && v.covers && !v.input && /Back on Monday/.test(v.text), v);

  /* an admin sees through it */
  await p.evaluate(()=>{ sessionStorage.setItem('fx.admin.token','11111111-1111-4111-8111-111111111111'); localStorage.setItem('fx.portal.auth','{"access_token":"x","user":{"email":"wan@facerinna.test"}}'); });
  await p.goto(BASE+'/index.html',{waitUntil:'load'}); await sleep(1500);
  chk('hidden: a signed-in admin sees the page with a ribbon instead', (await veil(p))===null && await p.evaluate(()=>/Admin preview/.test((document.getElementById('boothRibbon')||{}).textContent||'')));
  S.settings.page_mode='open'; S.settings.welcome='show';
  await c.close();
}

/* -------------------------------------------------------------- the admin page */
{
  const c=await ctx(); const p=await c.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.goto(BASE+'/admin.html?part=page',{waitUntil:'load'}); await sleep(400);
  chk('admin: connected, so no warning; the sign-in card shows', await p.evaluate(()=>document.getElementById('notConfigured').hidden && !document.getElementById('viewLogin').hidden && document.getElementById('app').hidden));
  /* The only way in is the portal account: no address to type, no mailed code. */
  chk('admin: the card has one way on, to the portal log in, and nothing to type', await p.evaluate(()=>
    document.getElementById('portalIn').getAttribute('href')==='portal/#/login' && !document.querySelector('#viewLogin input') && !document.getElementById('loginForm')));
  chk('admin: with nobody logged in to the portal on this phone, the script is asked for no session', !S.posted.some(x=>['portal','code','login','redeem'].includes(x.action)), S.posted.map(x=>x.action));
  /* a portal sign-in the script turns away */
  await p.evaluate(exp=>localStorage.setItem('fx.portal.auth', JSON.stringify({access_token:'sb.stranger.x', refresh_token:'r', expires_at:exp})), Math.floor(Date.now()/1000)+3600);
  await p.reload({waitUntil:'load'});
  chk('admin: a portal account with no booth access stays out, and is told where access is given',
      await until(()=>p.evaluate(()=>!document.getElementById('portalSay').hidden && /Members in the portal/.test(document.getElementById('portalSay').textContent)))
      && await p.evaluate(()=>document.getElementById('app').hidden && !sessionStorage.getItem('fx.admin.token')));
  /* one it lets in */
  await p.evaluate(exp=>localStorage.setItem('fx.portal.auth', JSON.stringify({access_token:'sb.wan.x', refresh_token:'r', expires_at:exp})), Math.floor(Date.now()/1000)+3600);
  await p.reload({waitUntil:'load'});
  chk('admin: logged in to the portal on this phone, the page opens with no second sign-in', await until(()=>p.evaluate(()=>!document.getElementById('app').hidden)));
  chk('admin: ...by handing the portal sign-in to the script', S.posted.some(x=>x.action==='portal' && x.sb==='sb.wan.x'));
  chk('admin: ...and keeps the session', await p.evaluate(()=>sessionStorage.getItem('fx.admin.token')==='33333333-3333-4333-8333-333333333333'));
  await p.evaluate(()=>localStorage.removeItem('fx.portal.auth'));
  await p.click('#signOut'); await sleep(200);
  chk('admin: signing out goes back to the sign-in card', await p.evaluate(()=>!document.getElementById('viewLogin').hidden && document.getElementById('app').hidden && !sessionStorage.getItem('fx.admin.token')));
  S.tokens['33333333-3333-4333-8333-333333333333']=undefined;

  /* the link is opened -- from the mail, so a fresh load, not a hash change
     on the page already open (that would be a same-document navigation and
     nothing would run) */
  await p.goto('about:blank');
  await p.goto(BASE+'/admin.html?part=page#k=22222222-2222-4222-8222-222222222222',{waitUntil:'load'});
  chk('admin: the link signs in', await until(()=>p.evaluate(()=>!document.getElementById('app').hidden)));
  chk('admin: the key is taken off the address bar', await p.evaluate(()=>!location.hash));
  chk('admin: it says who is signed in', await p.evaluate(()=>document.getElementById('whoEmail').textContent==='wan@facerinna.test'));
  chk('admin: the session is kept', await p.evaluate(()=>sessionStorage.getItem('fx.admin.token')==='33333333-3333-4333-8333-333333333333'));
  const st=await p.evaluate(()=>({open:document.getElementById('modeOpen').checked, pass:document.getElementById('passcode').value, lock:document.getElementById('lockMessage').value, welcome:document.getElementById('welcome').checked}));
  chk('admin: the page lock tab shows what the sheet holds', st.open && st.pass==='booth2026' && /Ask the team/.test(st.lock) && st.welcome, st);

  await p.check('#modeLocked'); await p.fill('#lockMessage','Members only tonight'); await p.uncheck('#welcome'); await p.click('#saveSettings');
  chk('admin: saving posts the settings', await until(()=>Promise.resolve(S.settings.page_mode==='locked' && S.settings.lock_message==='Members only tonight' && S.settings.welcome==='hide')), S.settings);
  /* The server having the value is not the page having finished: the answer
     comes back and re-fills the form from it. Type into the form before that
     lands and the next thing typed is quietly overwritten -- which is what
     made this flaky once in four. #settingsState is set immediately after the
     re-fill, so it is the honest "done". */
  chk('admin: ...and the form settles before anything else is typed',
      await until(()=>p.evaluate(()=>/Saved/.test(document.getElementById('settingsState').textContent))));
  await p.check('#modeLocked'); await p.fill('#passcode',''); await p.click('#saveSettings'); await sleep(300);
  chk('admin: locking with an empty passcode is refused on the page', await p.evaluate(()=>/passcode/i.test(document.getElementById('toast').textContent)) && S.passcode==='booth2026');

  chk('admin: there is no Segments tab and no People tab any more', await p.evaluate(()=>
    ['tabSegments','viewSegments','segList','segForm','tabAdmins','viewAdmins','adminList','teamForm'].filter(i=>document.getElementById(i)).join())==='');
  await p.click('#signOut');
  chk('admin: sign out returns to the sign-in card and forgets the session', await until(()=>p.evaluate(()=>!document.getElementById('viewLogin').hidden && !sessionStorage.getItem('fx.admin.token'))) && S.posted.some(x=>x.action==='logout'));
  chk('admin: no page errors'+(errs.length?': '+errs[0]:''), errs.length===0);
  await c.close();
}

/* ------------------------------------- with the script address blanked out
   Both pages now carry the real deployed address, so "unwired" has to be
   asked for: the guard that keeps the page working with no script behind it
   is still worth holding on to. */
{
  const c=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  await c.addInitScript(()=>{ window.__BOOTH_API=''; });
  const p=await c.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  const n0=S.posted.length;
  await p.goto(BASE+'/index.html',{waitUntil:'load'}); await sleep(1200);
  chk('unwired: the page asks the script nothing and is exactly the file', S.posted.length===n0 && (await veil(p))===null && await p.evaluate(()=>!document.querySelector('.booth-seg')));
  await p.goto(BASE+'/admin.html',{waitUntil:'load'}); await sleep(200);
  chk('unwired: the admin page says it is not connected', await p.evaluate(()=>!document.getElementById('notConfigured').hidden));
  chk('unwired: no page errors'+(errs.length?': '+errs[0]:''), errs.length===0);
  await c.close();
}

/* ----------------------------------------------- one section at a time */
{
  const c=await ctx(); const p=await c.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  S.settings.page_mode='open'; S.settings.welcome='show'; S.segments=[];
  const sec = id => S.sectionRows.find(x=>x.id===id);
  const look = (p,id) => p.evaluate(i=>{
    const el=document.getElementById(i);
    const div=el && el.nextElementSibling;
    return { shown: !!el && getComputedStyle(el).display!=='none',
             divider: !!(div && div.querySelector && div.querySelector('.divider-line')) ? getComputedStyle(div).display!=='none' : null,
             navLinks: [...document.querySelectorAll('a[href="#'+i+'"]')].filter(a=>getComputedStyle(a).display!=='none').length,
             lock: !!(el && el.querySelector('.booth-lock')),
             lockText: el && el.querySelector('.booth-lock') ? el.querySelector('.booth-lock').innerText : '',
             contents: !!(el && [...el.children].some(ch=>!ch.classList.contains('booth-lock') && getComputedStyle(ch).display!=='none')) };
  }, id);

  sec('qrcore').mode='hidden';
  await p.goto(BASE+'/index.html',{waitUntil:'load'});
  await until(async()=>!(await look(p,'qrcore')).shown);
  let v=await look(p,'qrcore');
  chk('section: hiding the QR code takes the section off the page', !v.shown, v);
  chk('section: ...its divider with it', v.divider===false, v);
  chk('section: ...and every link in the menu and the footer that pointed at it', v.navLinks===0, v);
  chk('section: the ones left alone are untouched', (await look(p,'game')).shown && (await look(p,'talk')).shown);

  sec('qrcore').mode='show'; sec('game').mode='locked'; sec('game').message='Ask at the counter';
  await p.goto(BASE+'/index.html',{waitUntil:'load'});
  await until(async()=>(await look(p,'game')).lock);
  v=await look(p,'game');
  chk('section: a locked one shows a card in its place', v.lock && /Ask at the counter/.test(v.lockText), v);
  chk('section: ...with its own name on it', /Games/.test(v.lockText), v);
  chk('section: ...and its contents are not on the page', !v.contents, v);
  chk('section: ...while the QR code came back', (await look(p,'qrcore')).shown);
  await p.evaluate(()=>document.getElementById('game').scrollIntoView());
  await p.fill('#game .booth-lock input','nope'); await p.click('#game .booth-lock button'); await sleep(500);
  v=await look(p,'game');
  chk('section: a wrong passcode says so and stays shut', v.lock && /wrong passcode/i.test(v.lockText), v);
  await p.fill('#game .booth-lock input','booth2026'); await p.click('#game .booth-lock button');
  chk('section: the right one opens it', await until(async()=>{ const x=await look(p,'game'); return !x.lock && x.contents; }));
  await p.goto(BASE+'/index.html',{waitUntil:'load'}); await sleep(1400);
  chk('section: and it stays open for the rest of the visit', (await look(p,'game')).contents);

  /* a section with its own passcode does not open on the site one */
  sec('talk').mode='locked'; sec('talk').passcode='derma';
  await p.evaluate(()=>sessionStorage.clear());
  await p.goto(BASE+'/index.html',{waitUntil:'load'});
  await until(async()=>(await look(p,'talk')).lock);
  await p.evaluate(()=>document.getElementById('talk').scrollIntoView());
  await p.fill('#talk .booth-lock input','booth2026'); await p.click('#talk .booth-lock button'); await sleep(500);
  chk('section: its own passcode is the only one that opens it', (await look(p,'talk')).lock);
  await p.fill('#talk .booth-lock input','derma'); await p.click('#talk .booth-lock button');
  chk('section: ...and it does', await until(async()=>!(await look(p,'talk')).lock));
  chk('section: the other lock is its own affair', (await look(p,'game')).lock===true);

  /* an admin sees the page whole */
  await p.evaluate(()=>{ sessionStorage.setItem('fx.admin.token','11111111-1111-4111-8111-111111111111'); localStorage.setItem('fx.portal.auth','{"access_token":"x","user":{"email":"wan@facerinna.test"}}'); });
  await p.goto(BASE+'/index.html',{waitUntil:'load'}); await sleep(1600);
  chk('section: a signed-in admin sees what a visitor sees; the ribbon counts it and names it in its tooltip',
      (await look(p,'game')).lock && !(await look(p,'game')).contents && (await look(p,'qrcore')).shown
      && await p.evaluate(()=>{ const r=document.getElementById('boothRibbon')||{}; return /section/.test(r.textContent||'') && (r.textContent||'').length < 160 && /Games is locked/.test(r.title||''); }));
  await p.click('#boothPreviewBtn'); await sleep(400);
  chk('section: "Show the hidden parts" shows them all, the locked one opened',
      (await look(p,'game')).contents && !(await look(p,'game')).lock && (await look(p,'qrcore')).shown);
  await p.evaluate(()=>sessionStorage.removeItem('fx.booth.preview'));
  await p.evaluate(()=>sessionStorage.removeItem('fx.admin.token'));
  sec('game').mode='show'; sec('talk').mode='show'; sec('talk').passcode='';
  chk('section: no page errors'+(errs.length?': '+errs[0]:''), errs.length===0);
  await c.close();
}

/* ------------------------------------------- the admin's sections tab */
{
  const c=await ctx(); const p=await c.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await c.addInitScript(()=>{ sessionStorage.setItem('fx.admin.token','11111111-1111-4111-8111-111111111111'); localStorage.setItem('fx.portal.auth','{"access_token":"x","user":{"email":"wan@facerinna.test"}}'); });
  /* the page has two faces; the main page one (the page lock and Sections) is admin.html?part=page */
  const tabs = () => p.evaluate(()=>[...document.querySelectorAll('.tab')].filter(t=>!t.hidden).map(t=>t.dataset.view).join());
  const gone = sel => p.evaluate(x=>{ const e=document.querySelector(x); return !e || !!e.closest('[hidden]'); }, sel);
  await p.goto(BASE+'/admin.html',{waitUntil:'load'});
  await until(()=>p.evaluate(()=>!document.getElementById('app').hidden)); await sleep(300);
  chk('admin: on its own the page is the booth: no page lock card and no Sections tab',
      await gone('#cardPage') && await gone('#cardAbout') && await gone('#tabSections') && !/sections/.test(await tabs()), await tabs());
  chk('admin: ...with the gift and counter cards', !(await gone('#cardGift')) && !(await gone('#cardCounter')));
  await p.goto(BASE+'/admin.html?part=page',{waitUntil:'load'});
  await until(()=>p.evaluate(()=>!document.getElementById('app').hidden)); await sleep(300);
  chk('admin: ?part=page is the page lock and Sections, and nothing of the booth', (await tabs())==='settings,sections'
      && !(await gone('#cardPage')) && await gone('#cardGames') && await gone('#cardGift') && await gone('#cardCounter')
      && await gone('#tabGifts') && await gone('#tabMedia') && await gone('#tabDocs') && await gone('#tabVisitors'), await tabs());
  chk('admin: the View page button stays in this tab', await p.evaluate(()=>{
    const a=document.querySelector('.who a[href="index.html"]'); return !!a && !a.target; }));
  await p.click('#tabSections');
  chk('admin: every section of the page is listed, in the page order', await p.evaluate(()=>
    [...document.querySelectorAll('#secList .item')].map(x=>x.dataset.id).join()==='range,qrcore,talk,game'));
  chk('admin: the passcode and message only show once a section is locked', await p.evaluate(()=>
    getComputedStyle(document.querySelector('#secList .item .secpass')).display==='none'));
  await p.selectOption('#secList .item[data-id="qrcore"] .secmode','locked');
  chk('admin: choosing Locked reveals them', await p.evaluate(()=>
    getComputedStyle(document.querySelector('#secList .item[data-id="qrcore"] .secpass')).display!=='none'));
  await p.fill('#secList .item[data-id="qrcore"] .secmsg','Opens at 2pm');
  await saved(p, ()=>p.click('#secList .item[data-id="qrcore"] .secsave'));
  chk('admin: saving posts it', S.sectionRows.find(x=>x.id==='qrcore').mode==='locked'
    && S.sectionRows.find(x=>x.id==='qrcore').message==='Opens at 2pm', S.sectionRows[1]);
  await p.selectOption('#secList .item[data-id="qrcore"] .secmode','show');
  await saved(p, ()=>p.click('#secList .item[data-id="qrcore"] .secsave'));
  chk('admin: and back to Show', S.sectionRows.find(x=>x.id==='qrcore').mode==='show', S.sectionRows[1]);

  chk('admin: the privacy details are not edited here any more (the portal holds them)', await p.evaluate(()=>
    ['cardPrivacy','privEntity','privEmail','privAddress','privRetention'].filter(i=>document.getElementById(i)).join())==='');
  chk('admin: no page errors'+(errs.length?': '+errs[0]:''), errs.length===0);
  await c.close();
}

/* ------------------------------------------------------ the privacy page */
{
  const c=await ctx(); const p=await c.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  /* what the booth sheet still holds, from when these were typed into the admin page */
  Object.assign(S.settings, {privacy_entity:'FACERINNA Sdn. Bhd.', privacy_email:'privacy@facerinna.test', privacy_address:'12 Jalan Contoh', privacy_retention:'24 months'});
  await p.goto(BASE+'/privacy.html',{waitUntil:'load'}); await sleep(1200);
  let t=await p.evaluate(()=>document.body.innerText);
  chk('privacy: it names the entity, the address and the contact the booth sheet holds',
      /FACERINNA Sdn\. Bhd\./.test(t) && /12 Jalan Contoh/.test(t) && /privacy@facerinna\.test/.test(t), t.slice(0,200));
  chk('privacy: and the retention period', /24 months/.test(t));
  chk('privacy: it says what each form collects', /phone number/i.test(t) && /organisation/i.test(t) && /user-agent/i.test(t));
  chk('privacy: it names the rights and the Act', /Personal Data Protection Act 2010/.test(t) && /delete it/.test(t));
  chk('privacy: it is reachable while the page itself is locked', await p.evaluate(()=>!document.getElementById('boothVeil')));

  /* nothing filled in yet: it must say so rather than read as though nothing applied */
  S.settings.privacy_entity=''; S.settings.privacy_email=''; S.settings.privacy_address=''; S.settings.privacy_retention='';
  await p.evaluate(()=>localStorage.removeItem('fx.booth.config'));
  await p.goto(BASE+'/privacy.html',{waitUntil:'load'}); await sleep(1200);
  t=await p.evaluate(()=>document.body.innerText);
  chk('privacy: an unfilled detail says so in its own place', (t.match(/Not yet stated/g)||[]).length>=4, (t.match(/Not yet stated/g)||[]).length);

  /* The details are edited in the portal now (Admin, Content). What is filled in there wins; what is left
     empty there keeps what the booth sheet said. */
  Object.assign(S.settings, {privacy_entity:'Old name Sdn. Bhd.', privacy_email:'old@facerinna.test', privacy_address:'12 Jalan Contoh', privacy_retention:'24 months'});
  S.content=[{key:'pdpa.controller', value:{name:'FACERINNA Holdings Sdn. Bhd.', address:'', contact:'dpo@facerinna.test'}}, {key:'pdpa.retention', value:'12 months'}];
  await p.evaluate(()=>localStorage.removeItem('fx.booth.config'));
  await p.goto(BASE+'/privacy.html',{waitUntil:'load'}); await sleep(1200);
  t=await p.evaluate(()=>document.body.innerText);
  chk('privacy: the name, contact and retention filled in in the portal win',
      /FACERINNA Holdings Sdn\. Bhd\./.test(t) && /dpo@facerinna\.test/.test(t) && /12 months/.test(t)
      && !/Old name/.test(t) && !/old@facerinna\.test/.test(t) && !/24 months/.test(t), t.slice(0,300));
  chk('privacy: the address left empty in the portal keeps what the booth sheet said', /12 Jalan Contoh/.test(t));
  S.content=[{key:'pdpa.controller', value:{name:'', address:'', contact:'03-1234 5678'}}];
  S.settings.privacy_email='';
  await p.evaluate(()=>localStorage.removeItem('fx.booth.config'));
  await p.goto(BASE+'/privacy.html',{waitUntil:'load'}); await sleep(1200);
  t=await p.evaluate(()=>document.body.innerText);
  chk('privacy: a contact that is a phone number is shown as it is', /03-1234 5678/.test(t) && /Old name Sdn\. Bhd\./.test(t), t.slice(0,300));
  S.content=[]; S.settings.privacy_entity=''; S.settings.privacy_address=''; S.settings.privacy_retention='';
  chk('privacy: no page errors'+(errs.length?': '+errs[0]:''), errs.length===0);
  await c.close();
}

{
  const c=await ctx(); const p=await c.newPage();
  await p.goto(BASE+'/index.html',{waitUntil:'load'}); await sleep(600);
  chk('the footer links to the privacy notice', await p.evaluate(()=>!!document.querySelector('footer a[href="privacy.html"]')));
  await c.close();
}

/* ------------------------------ the way into the admin, and the board */
{
  const c=await ctx(); const p=await c.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  S.settings.page_mode='open'; S.segments=[]; S.sectionRows.forEach(x=>{ x.mode='show'; x.passcode=''; });
  /* The header has two icons, full screen and the language; the admin icon became Log in (the booth controls are
     in the portal). Log in must sit on top of nothing and stay on the screen. */
  const login = p => p.evaluate(()=>{
    const a=document.getElementById('portalLink'); if(!a) return null;
    const r=a.getBoundingClientRect(); const hits=[];
    document.querySelectorAll('header.nav a, header.nav button, header.nav img').forEach(function(el){
      if(el===a || a.contains(el) || el.contains(a)) return;
      const s=getComputedStyle(el); if(s.display==='none'||s.visibility==='hidden') return;
      const b=el.getBoundingClientRect(); if(!b.width||!b.height) return;
      if(r.left<b.right && b.left<r.right && r.top<b.bottom && b.top<r.bottom) hits.push((el.id||el.className||el.tagName)+'');
    });
    return { href:a.getAttribute('href'), shown:getComputedStyle(a).display!=='none' && r.width>0,
             onScreen:r.left>=-1 && r.right<=innerWidth+1, hits,
             symbols:!!document.querySelector('header #adminBtn, header .nav-admin'),
             headerTv:!!document.querySelector('header #tvBtn') && !document.querySelector('footer #tvBtn') };
  });
  let g;
  for(const w of [1460, 1560, 1800]){
    await p.setViewportSize({width:w,height:844});
    await p.goto(BASE+'/index.html',{waitUntil:'load'}); await sleep(900);
    g=await login(p);
    chk(`${w}: Log in in the header goes to the portal's log in`, g && g.href==='portal/#/login' && g.shown, g);
    chk(`${w}: it is on top of nothing else in the header`, g.hits.length===0, g.hits);
    chk(`${w}: and stays on the screen`, g.onScreen, g);
    chk(`${w}: no admin icon in the header; full screen is an icon there, not a line in the footer`, !g.symbols && g.headerTv, g);
  }
  for(const w of [390, 1280]){
    await p.setViewportSize({width:w,height:844});
    await p.goto(BASE+'/index.html',{waitUntil:'load'}); await sleep(900);
    await p.click('#burger'); await sleep(400);
    g=await login(p);
    chk(`${w}: opening the menu shows Log in`, g && g.shown && g.onScreen, g);
    chk(`${w}: it is on top of nothing else`, g.hits.length===0, g.hits);
  }
  for(const w of [1061, 1280, 1460, 1560]){
    await p.setViewportSize({width:w,height:844});
    await p.goto(BASE+'/index.html',{waitUntil:'load'}); await sleep(700);
    const clash=await p.evaluate(()=>{
      const bad=[]; const els=[...document.querySelectorAll('header.nav a, header.nav button, header.nav img')]
        .filter(e=>{ const s=getComputedStyle(e); const b=e.getBoundingClientRect();
          return s.display!=='none' && s.visibility!=='hidden' && b.width>0 && b.height>0; });
      for(let i=0;i<els.length;i++) for(let j=i+1;j<els.length;j++){
        const a=els[i], b=els[j]; if(a.contains(b)||b.contains(a)) continue;
        const x=a.getBoundingClientRect(), y=b.getBoundingClientRect();
        if(x.left<y.right && y.left<x.right && x.top<y.bottom && y.top<x.bottom)
          bad.push((a.id||a.className)+' / '+(b.id||b.className));
      }
      const lockup=document.querySelector('.nav-lockup').getBoundingClientRect();
      return { bad, lockupOnScreen: lockup.left>=-1 };
    });
    chk(`${w}: nothing in the header sits on anything else`, clash.bad.length===0, clash.bad);
    chk(`${w}: and the brand is not pushed off the left edge`, clash.lockupOnScreen, clash);
  }
  /* the header never folds away into the pill, however far the page is scrolled */
  await p.setViewportSize({width:1560,height:844});
  await p.goto(BASE+'/index.html',{waitUntil:'load'}); await sleep(600);
  await p.mouse.wheel(0, 2400); await sleep(900);
  chk('the header stays open after scrolling down', await p.evaluate(()=>!document.body.classList.contains('nav-collapsed') && getComputedStyle(document.getElementById('portalLink')).display!=='none'));
  chk('no page errors'+(errs.length?': '+errs[0]:''), errs.length===0);
  await c.close();
}

/* --------------------------- the ranking board goes with the games ----
   The board is a sibling of the games section, so nothing that hides the
   section hides it. The board opens only when its button is tapped (arriving at the games
   does not open it), so the control for "it shut" is the same tap. */
{
  const c=await ctx(); const p=await c.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  const board = p => p.evaluate(()=>document.getElementById('rankModal').classList.contains('open'));
  const arrive = async p => { await p.evaluate(()=>{ document.documentElement.style.scrollBehavior='auto';
    document.getElementById('game').scrollIntoView({block:'start'}); }); };

  S.sectionRows.find(x=>x.id==='game').mode='show';
  await p.goto(BASE+'/index.html',{waitUntil:'load'}); await sleep(1200);
  await arrive(p);
  await sleep(3500);
  chk('board: arriving at the games does NOT open the ranking by itself', (await board(p))===false);
  await p.evaluate(()=>document.getElementById('rankBtn').click());
  chk('board: the Booth ranking button opens it', await until(()=>board(p), 3000));

  S.sectionRows.find(x=>x.id==='game').mode='locked';
  await p.goto(BASE+'/index.html',{waitUntil:'load'}); await sleep(1400);
  await arrive(p); await sleep(3000);
  chk('board: with the games locked it stays shut', (await board(p))===false);
  chk('board: and the ranking button went with the section',
      await p.evaluate(()=>{ const b=document.getElementById('rankBtn');
        return !b || !b.getBoundingClientRect().width; }));

  /* it must also close one that was already open when the lock arrives */
  S.sectionRows.find(x=>x.id==='game').mode='show';
  await p.goto(BASE+'/index.html',{waitUntil:'load'}); await sleep(1200);
  await arrive(p);
  await p.evaluate(()=>document.getElementById('rankBtn').click());
  await until(()=>board(p), 3000);
  S.sectionRows.find(x=>x.id==='game').mode='locked';
  await p.evaluate(()=>{ window.__boothApply({settings:{page_mode:'open',welcome:'show'}, segments:[],
    section_states:[{id:'game',label:'Games',mode:'locked',message:''}]}, false); });
  chk('board: a lock arriving while it is open shuts it', await until(async()=>(await board(p))===false, 4000));

  S.sectionRows.find(x=>x.id==='game').mode='show';
  chk('board: no page errors'+(errs.length?': '+errs[0]:''), errs.length===0);
  await c.close();
}

/* ---------------- a change reaching a page that is already open ---------- */
/* The stand reported that hiding a section or locking the games "does not
   update until we clear the cache". The cache was never the problem: the
   config was asked for once, at load, and never again, so a screen open all
   day at the booth never heard about anything. Nothing static can catch that
   -- it needs a page left open while the sheet changes under it. */
{
  const c=await ctx(); const p=await c.newPage();
  const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  S.settings.page_mode='open';
  S.sectionRows.forEach(x=>{ x.mode='show'; x.passcode=''; });
  await p.goto(BASE+'/index.html',{waitUntil:'load'}); await sleep(1200);

  const shown = sel => p.evaluate(s2=>{ const e=document.querySelector(s2);
    return !!e && getComputedStyle(e).display!=='none'; }, sel);
  chk('open: the QR section is on the page to start with', await shown('#qrcore'));

  /* the sheet changes; nothing touches the page */
  S.sectionRows.find(x=>x.id==='qrcore').mode='hidden';
  const asked = await p.evaluate(()=>window.__boothRefresh(true));
  chk('a page that is already open picks the change up without a reload',
      await until(async()=>(await shown('#qrcore'))===false, 5000), asked);

  /* and back again, since a hide that cannot be undone is half a switch */
  S.sectionRows.find(x=>x.id==='qrcore').mode='show';
  await p.evaluate(()=>window.__boothRefresh(true));
  chk('...and puts it back the same way', await until(async()=>(await shown('#qrcore'))===true, 5000));

  /* locking is the other half of the complaint */
  S.sectionRows.find(x=>x.id==='game').mode='locked';
  S.settings.passcode='booth2026';
  await p.evaluate(()=>window.__boothRefresh(true));
  chk('a lock arriving while the page is open takes hold too',
      await until(async()=>await p.evaluate(()=>{
        const e=document.getElementById('game');
        return !!e && e.classList.contains('booth-sec-locked');
      }), 5000));
  S.sectionRows.find(x=>x.id==='game').mode='show';

  /* Nothing above proves the page asks BY ITSELF -- each of those drove the
     refresh by hand. This one does not touch it: the sheet changes, a glance
     back at the screen is all that happens, and the section has to go. The
     floor is shortened rather than waited out; the shipped values are pinned
     below where a shortened copy could not hide them. */
  await p.evaluate(()=>{ window.__boothAskFloorMs = 50; });
  await sleep(120);
  S.sectionRows.find(x=>x.id==='talk').mode='hidden';
  await p.evaluate(()=>dispatchEvent(new Event('visibilitychange')));
  chk('looking back at the screen is enough on its own',
      await until(async()=>(await shown('#talk'))===false, 5000));
  S.sectionRows.find(x=>x.id==='talk').mode='show';
  /* past the floor again: the ask above may have landed under 50ms ago, and
     a focus inside the floor is ignored by design -- which is what made this
     fail about one run in five */
  await sleep(120);
  await p.evaluate(()=>dispatchEvent(new Event('focus')));
  chk('...and so is coming back to the tab', await until(async()=>(await shown('#talk'))===true, 5000));
  await p.evaluate(()=>{ delete window.__boothAskFloorMs; });

  /* the shipped numbers, where a test's shortened copy cannot stand in */
  const SRC = pageSource();
  chk('the timer it ships with is three minutes',        /var POLL_MS = 180000;/.test(SRC));
  chk('the floor it ships with is fifteen seconds',       /window\.__boothAskFloorMs \|\| 15000/.test(SRC));
  chk('...and the four moments worth asking at are wired',
      /'visibilitychange','focus','pageshow','online'/.test(SRC));
  /* three events can fire for one glance; without the floor that is three
     requests every time somebody picks the tablet up */
  const before = SEEN.filter(x=>x==='config').length;
  await p.evaluate(()=>{ window.__boothRefresh(); window.__boothRefresh(); window.__boothRefresh(); });
  await sleep(600);
  chk('...but not three times over for one glance',
      SEEN.filter(x=>x==='config').length - before <= 1,
      SEEN.filter(x=>x==='config').length - before);

  chk('open-page refresh: no page errors'+(errs.length?': '+errs[0]:''), errs.length===0);
  await c.close();
}

/* The timer on its own, with nothing touching the page at all: no event, no
   call, just a screen sitting there while the sheet changes under it. That is
   the booth's actual case -- a tablet on a stand that nobody picks up. The
   wait is shortened BEFORE the page loads, because the first one is scheduled
   at boot and a value set afterwards cannot reach a timer already pending. */
{
  const c=await ctx();
  await c.addInitScript(()=>{ window.__boothPollMs = 300; window.__boothAskFloorMs = 50; });
  const p=await c.newPage();
  const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  S.settings.page_mode='open';
  S.sectionRows.forEach(x=>{ x.mode='show'; x.passcode=''; });
  await p.goto(BASE+'/index.html',{waitUntil:'load'}); await sleep(1200);
  const shown2 = sel => p.evaluate(s2=>{ const e=document.querySelector(s2);
    return !!e && getComputedStyle(e).display!=='none'; }, sel);
  chk('timer: the talk section starts on the page', await shown2('#talk'));
  S.sectionRows.find(x=>x.id==='talk').mode='hidden';
  chk('a screen nobody touches keeps up on its own',
      await until(async()=>(await shown2('#talk'))===false, 8000));
  S.sectionRows.find(x=>x.id==='talk').mode='show';
  chk('...and puts it back on its own too',
      await until(async()=>(await shown2('#talk'))===true, 8000));
  chk('timer: no page errors'+(errs.length?': '+errs[0]:''), errs.length===0);
  await c.close();
}

await b.close(); await new Promise(r=>srv.close(r));
console.log(bad? '\nSOMETHING IS WRONG' : '\nthe sheet runs the page, section by section, while it is open');
process.exit(bad?1:0);
