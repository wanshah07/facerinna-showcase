/* The counter screen.

   The thing it exists to fix: redeem.html signs a browser in per scan, and a
   phone's camera does not reliably hand the scan back to the browser that was
   signed in -- so the counter was typing an address per visitor. This page is
   opened once and not left, so what is under test is that one sign-in carries
   across visitor after visitor, that the only way in is the portal account
   (no address, no mailed code), that what it reads is checked before anything
   is spent, and that the wheel still lands where the script says.

   Most of it is driven through the page's own reader. The last section does
   not: Chromium is given a video file of a real QR code as its camera, so the
   loop, the decoder and the handoff are all doing the work a counter would
   ask of them. That section exists because the loop was once armed nowhere on
   a first open -- the picture was live, nothing ever looked at it, and every
   check that called handle() by hand passed. */
import pkg from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import { ROOT, PAGE } from './paths.mjs';
const {chromium}=pkg;
const PORT=8163, BASE='http://127.0.0.1:'+PORT, API=BASE+'/api';
let bad=0; const chk=(l,ok,x)=>{ if(!ok) bad++;
  console.log((ok?'  PASS  ':'  FAIL  ')+l+(!ok&&x!==undefined?'  -> '+JSON.stringify(x):'')); };
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn, ms=9000, step=100){ const t=Date.now(); while(Date.now()-t<ms){ if(await fn()) return true; await sleep(step);} return fn(); }
const TYPES={'.html':'text/html; charset=utf-8','.js':'text/javascript','.webp':'image/webp'};

const PRODUCTS=['Niacinamide Brightening Serum Sunscreen SPF50 PA++++','2% Salicylic Acid Acne Serum',
  'Ceramide B5 Balancing Moisturizer','5% B5 Centella Calming Gel Cream','Low pH B5 Gel Cleanser',
  'Ceramide B5 Balancing Toner','10% Niacinamide 3% TXA Bright Dark Spot Serum','5% B5 Intensive Barrier Cream'];
const TOKEN='11111111-1111-4111-8111-111111111111', ADMIN='owner@facerinna.test';
/* Portal sign-ins, as the portal keeps them in the browser (fx.portal.auth): one that may use the counter, one
   without Counter ticked, one the portal has run out and renews, and one the portal no longer knows. */
const SB_OK='sb.counter.ok', SB_NOCOUNTER='sb.no.counter', SB_RENEWED='sb.renewed.ok', SB_DEAD='sb.dead';
const NOCOUNTER_TOKEN='22222222-2222-4222-8222-222222222222';
const soon=()=>Math.floor(Date.now()/1000)+3600;
const A='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', B='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', SPENT='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const S={ pick:{[A]:3,[B]:6}, seen:[], spent:{}, renewals:[] };
const srv=http.createServer((req,res)=>{
  const u=new URL(req.url,BASE);
  if(u.pathname==='/api'){
    let raw=''; req.on('data',c=>raw+=c); req.on('end',()=>{
      let b={}; try{ b=JSON.parse(raw||'{}'); }catch(e){}
      S.seen.push(b);
      let out={ok:false,error:'unknown action'};
      if(b.action==='portal') out = (b.sb===SB_OK || b.sb===SB_RENEWED)
        ? {ok:true, token:TOKEN, email:ADMIN, role:'staff', access:['counter','guide']}
        : b.sb===SB_NOCOUNTER ? {ok:true, token:NOCOUNTER_TOKEN, email:'media@facerinna.test', role:'staff', access:['media','documents','visitors']}
        : {ok:false, error:'signed out'};
      else if(b.action==='admin.gift.redeem'){
        if(b.token!==TOKEN) out={ok:false,error:'signed out'};
        else if(b.claim===SPENT) out={ok:true,already:true,product:PRODUCTS[2],index:2,products:PRODUCTS,at:'2026-09-18T15:30:00Z',score:7100,name:'Lena'};
        else if(S.pick[b.claim]!==undefined){
          const i=S.pick[b.claim];
          if(S.spent[b.claim]) out={ok:true,already:true,product:PRODUCTS[i],index:i,products:PRODUCTS,at:'2026-09-19T10:00:00Z',score:6400,name:'Ahmad'};
          else { S.spent[b.claim]=true; out={ok:true,already:false,product:PRODUCTS[i],index:i,products:PRODUCTS,score:6400,name:'Ahmad'}; }
        } else out={ok:false,error:'no such claim'};
      }
      res.writeHead(200,{'Content-Type':'application/json'}); res.end(JSON.stringify(out)); });
    return;
  }
  /* the portal, for the one thing the page asks of it directly: a new sign-in for one that has run out */
  if(u.pathname==='/auth/v1/token'){
    let raw=''; req.on('data',c=>raw+=c); req.on('end',()=>{
      let b={}; try{ b=JSON.parse(raw||'{}'); }catch(e){}
      S.renewals.push(b.refresh_token);
      const good=b.refresh_token==='refresh.good';
      res.writeHead(good?200:400,{'Content-Type':'application/json'});
      res.end(JSON.stringify(good?{access_token:SB_RENEWED, refresh_token:'refresh.next', expires_in:3600}:{error:'invalid_grant'})); });
    return;
  }
  let f=decodeURIComponent(u.pathname); if(f.endsWith('/')) f+='index.html';
  if(f==='/sw.js'){ res.writeHead(404); res.end(); return; }
  const fp=path.join(ROOT,f);
  if(!fs.existsSync(fp)||!fs.statSync(fp).isFile()){ res.writeHead(404); res.end(); return; }
  res.writeHead(200,{'Content-Type':TYPES[path.extname(f)]||'application/octet-stream','Cache-Control':'no-store'});
  res.end(fs.readFileSync(fp));
});
await new Promise(r=>srv.listen(PORT,'127.0.0.1',r));

const b=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader',
  '--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream']});
/* tok: a counter session already kept in this tab. portal: what the portal keeps in this browser, if anything. */
async function open_(tok, portal){
  const c=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,permissions:['camera']});
  await c.addInitScript(WAKE_STUB);
  await c.addInitScript(([a,t,db,pt])=>{ window.__BOOTH_API=a; window.__PORTAL_DB=db;
    try{ if(t) sessionStorage.setItem('fx.admin.token',t); }catch(e){}
    try{ if(pt && !sessionStorage.getItem('fx.test.seeded')){ localStorage.setItem('fx.portal.auth', JSON.stringify(pt)); sessionStorage.setItem('fx.test.seeded','1'); } }catch(e){}
  }, [API, tok||'', BASE, portal||null]);
  const p=await c.newPage();
  const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.goto(BASE+'/scan.html',{waitUntil:'domcontentloaded'});
  await until(()=>p.evaluate(()=>!!window.__scan).catch(()=>false));
  await p.waitForTimeout(300);
  return {c,p,errs};
}
const WAKE_STUB=()=>{
  window.__wake={asked:0, freed:0};
  try{
    Object.defineProperty(navigator, 'wakeLock', {configurable:true, value:{
      request:function(){
        window.__wake.asked++;
        return Promise.resolve({ release:function(){ window.__wake.freed++; return Promise.resolve(); },
                                 addEventListener:function(){} });
      }}});
  }catch(e){}
};
const vis=(p,id)=>p.evaluate(i=>{ const e=document.getElementById(i); return !!e && !e.classList.contains('hidden'); }, id);
const txt=(p,id)=>p.evaluate(i=>(document.getElementById(i)||{}).textContent.trim(), id);

console.log('what it will and will not act on');
{
  const {c,p,errs}=await open_(TOKEN);
  const r=await p.evaluate((args)=>{
    const f=window.__scan.claimFrom;
    return args.map(a=>f(a));
  }, ['https://my.facerinna.com/redeem.html?c='+A, A, 'https://my.facerinna.com/redeem.html?c=not-a-claim',
      '9557001234567', 'BOARDING PASS MH0123', '', 'HTTPS://MY.FACERINNA.COM/REDEEM.HTML?C='+A.toUpperCase()]);
  chk('a redeem link gives up its claim', r[0]===A);
  chk('a bare claim is one too', r[1]===A);
  chk('a link with something else in it is not', r[2]==='');
  chk('a product barcode is not a gift code', r[3]==='' && r[4]==='' && r[5]==='', r.slice(3,6));
  chk('a link a capitalising encoder wrote still gives the claim the script knows',
      r[6]===A, r[6]);
  chk('...and nothing was sent anywhere for any of them', S.seen.length===0, S.seen.length);
  chk('the decoder is aboard, so a phone without one still reads codes',
      await p.evaluate(()=>window.__scan.decoder())===true);
  chk('no page errors', errs.length===0, errs[0]);
  await c.close();
}

console.log('\none sign-in, then visitor after visitor');
{
  S.seen=[]; S.spent={};
  const {c,p,errs}=await open_(TOKEN);
  chk('a signed-in counter goes straight to the camera, with no form',
      !(await vis(p,'gate')) && await until(()=>vis(p,'camWrap')));

  /* first visitor */
  await p.evaluate(a=>window.__scan.handle('https://my.facerinna.com/redeem.html?c='+a), A);
  chk('the wheel comes up for the first', await until(()=>vis(p,'wheelWrap')));
  chk('...and lands where the script said',
      await until(()=>p.evaluate(()=>!window.__scan.spinning()), 9000)
      && await p.evaluate(()=>window.__scan.landed())===3);
  chk('...naming the product and who earned it',
      await until(()=>vis(p,'result')) && (await txt(p,'prize'))===PRODUCTS[3] && /Ahmad/.test(await txt(p,'resMeta')));

  /* the next one, with no sign-in in between -- the whole point */
  await p.click('#next');
  chk('tapping on goes back to the camera, not to a sign-in',
      await until(()=>vis(p,'camWrap')) && !(await vis(p,'gate')));
  await p.evaluate(a=>window.__scan.handle(a), B);
  /* p.evaluate returns a promise: comparing it to a number is comparing a
     promise to a number, which is false forever. Await it inside. */
  const spun = await until(()=>p.evaluate(()=>window.__scan.landed()).then(v=>v===6), 12000);
  const shown = await until(()=>vis(p,'result'), 4000);
  chk('the second visitor is served the same way',
      spun && shown && (await txt(p,'prize'))===PRODUCTS[6],
      {spun, shown, prize: await txt(p,'prize')});
  chk('...and the counter was never asked to sign in again',
      S.seen.filter(x=>x.action==='portal').length===0, S.seen.map(x=>x.action));
  chk('two visitors, two claims spent, no more', S.seen.filter(x=>x.action==='admin.gift.redeem').length===2);
  chk('no page errors', errs.length===0, errs[0]);
  await c.close();
}

console.log('\na code that was already spent');
{
  const {c,p,errs}=await open_(TOKEN);
  await p.evaluate(a=>window.__scan.handle(a), SPENT);
  chk('gets no spin, just the receipt',
      await until(()=>vis(p,'result')) && !(await vis(p,'wheelWrap'))
      && /Already redeemed/i.test(await txt(p,'resTitle')));
  chk('...naming what it already gave, so nobody hands out a second',
      (await txt(p,'prize'))===PRODUCTS[2] && /do not hand out a second/i.test(await txt(p,'resText')));
  chk('no page errors', errs.length===0, errs[0]);
  await c.close();
}

console.log('\na counter on a phone nobody has logged in to the portal on');
{
  S.seen=[]; S.spent={};
  const {c,p,errs}=await open_('');
  chk('is shown one button, and told it is once', await until(()=>vis(p,'gate'))
      && /stays open/i.test(await txt(p,'gate')) && (await txt(p,'gateGo'))==='Open the counter');
  chk('...with no address or code to type', await p.evaluate(()=>!document.querySelector('#gate input') && !document.getElementById('gateForm')));
  chk('...and a way to the portal log in', await p.evaluate(()=>document.getElementById('gatePortal').getAttribute('href')==='portal/#/login'));
  await sleep(400);
  chk('the quiet try on opening says nothing and asks the script nothing', (await txt(p,'gateSay'))==='' && S.seen.length===0, S.seen.map(x=>x.action));
  await p.click('#gateGo');
  chk('tapping says to log in to the portal first',
      await until(async()=>/Nobody is logged in to the FACERINNA portal/i.test(await txt(p,'gateSay'))), await txt(p,'gateSay'));
  chk('...still asking the script nothing, and keeping nothing', S.seen.length===0
      && await p.evaluate(()=>{ try{ return !sessionStorage.getItem('fx.admin.token'); }catch(e){ return true; } }));
  chk('...and the camera stays shut', !(await vis(p,'camWrap')));

  /* they log in to the portal (the portal writes its sign-in to this browser), come back and tap */
  await p.evaluate(([sb,exp])=>localStorage.setItem('fx.portal.auth', JSON.stringify({access_token:sb, refresh_token:'r', expires_at:exp})), [SB_OK, soon()]);
  await p.click('#gateGo');
  chk('after logging in to the portal, one tap opens the camera', await until(()=>vis(p,'camWrap')) && !(await vis(p,'gate')));
  chk('...by handing the portal sign-in to the script', S.seen.length===1 && S.seen[0].action==='portal' && S.seen[0].sb===SB_OK, S.seen);
  chk('...and the counter session is kept for the day',
      await p.evaluate(()=>{ try{ return sessionStorage.getItem('fx.admin.token'); }catch(e){ return null; } })===TOKEN);
  await p.evaluate(a=>window.__scan.handle(a), A);
  chk('...and it serves a visitor', await until(()=>vis(p,'wheelWrap')));
  chk('no page errors', errs.length===0, errs[0]);
  await c.close();
}

console.log('\na phone already logged in to the portal');
{
  S.seen=[]; S.renewals=[];
  const {c,p,errs}=await open_('', {access_token:SB_OK, refresh_token:'r', expires_at:soon()});
  chk('opens the camera by itself, with nobody tapping anything', await until(()=>vis(p,'camWrap')) && !(await vis(p,'gate')));
  chk('...on one ask to the script, with the portal sign-in', S.seen.filter(x=>x.action==='portal').length===1 && S.seen[0].sb===SB_OK, S.seen);
  chk('...without going back to the portal for a sign-in that is still good', S.renewals.length===0, S.renewals);
  chk('no page errors', errs.length===0, errs[0]);
  await c.close();
}

console.log('\na portal sign-in that has run out');
{
  S.seen=[]; S.renewals=[];
  const {c,p,errs}=await open_('', {access_token:'sb.old', refresh_token:'refresh.good', expires_at:Math.floor(Date.now()/1000)-60});
  chk('is renewed with the portal first, and the counter opens', await until(()=>vis(p,'camWrap')));
  chk('...the script is handed the new sign-in, never the old one',
      S.renewals.join()==='refresh.good' && S.seen.filter(x=>x.action==='portal').map(x=>x.sb).join()===SB_RENEWED, {renewals:S.renewals, seen:S.seen});
  chk('...and the browser keeps the new one for next time',
      await p.evaluate(()=>{ const s=JSON.parse(localStorage.getItem('fx.portal.auth')); return s.access_token+'|'+s.refresh_token+'|'+(s.expires_at*1000>Date.now()); })===SB_RENEWED+'|refresh.next|true');
  chk('no page errors', errs.length===0, errs[0]);
  await c.close();

  S.seen=[]; S.renewals=[];
  const o=await open_('', {access_token:'sb.old', refresh_token:'refresh.gone', expires_at:Math.floor(Date.now()/1000)-60});
  await until(()=>Promise.resolve(S.renewals.length===1)); await sleep(300);
  chk('one the portal will not renew leaves the gate up, and the script is not asked', await vis(o.p,'gate') && !(await vis(o.p,'camWrap')) && S.seen.length===0, S.seen);
  await o.p.click('#gateGo');
  chk('...and a tap says to log in to the portal', await until(async()=>/Nobody is logged in/i.test(await txt(o.p,'gateSay'))));
  chk('no page errors', o.errs.length===0, o.errs[0]);
  await o.c.close();
}

console.log('\na portal account the script turns away');
{
  S.seen=[];
  const {c,p,errs}=await open_('', {access_token:SB_NOCOUNTER, refresh_token:'r', expires_at:soon()});
  chk('without Counter ticked: told plainly, and where it is ticked',
      await until(async()=>/booth counter is not ticked/i.test(await txt(p,'gateSay')))
      && /Members in the FACERINNA portal/.test(await txt(p,'gateSay')), await txt(p,'gateSay'));
  chk('...the gate stays, the camera stays shut', await vis(p,'gate') && !(await vis(p,'camWrap')));
  chk('...and the session that may not use the counter is not kept',
      await p.evaluate(()=>{ try{ return !sessionStorage.getItem('fx.admin.token'); }catch(e){ return true; } }));
  /* an admin ticks Counter for them in the portal: the next tap is a fresh ask, and it opens */
  await p.evaluate(([sb,exp])=>localStorage.setItem('fx.portal.auth', JSON.stringify({access_token:sb, refresh_token:'r', expires_at:exp})), [SB_OK, soon()]);
  await p.click('#gateGo');
  chk('once it is ticked, a tap opens the counter', await until(()=>vis(p,'camWrap')));
  chk('no page errors', errs.length===0, errs[0]);
  await c.close();

  S.seen=[];
  const o=await open_('', {access_token:SB_DEAD, refresh_token:'r', expires_at:soon()});
  chk('a sign-in the portal no longer knows: the script says no, and the page says so',
      await until(async()=>/signed out/i.test(await txt(o.p,'gateSay'))) && await vis(o.p,'gate') && !(await vis(o.p,'camWrap')), await txt(o.p,'gateSay'));
  chk('no page errors', o.errs.length===0, o.errs[0]);
  await o.c.close();
}

console.log('\na sign-in the script has stopped honouring');
{
  const {c,p,errs}=await open_('stale-token');
  await p.evaluate(a=>window.__scan.handle(a), A);
  chk('asks for a new one rather than failing at the visitor',
      await until(()=>vis(p,'gate')) && /expired|run out/i.test(await txt(p,'lead')));
  chk('...and throws the dead one away',
      await p.evaluate(()=>{ try{ return !sessionStorage.getItem('fx.admin.token'); }catch(e){ return true; } }));
  chk('...and lets the phone sleep again, rather than holding it awake on a form',
      await until(()=>p.evaluate(()=>window.__scan.awake()===false && window.__wake.freed>=1)),
      await p.evaluate(()=>window.__wake));
  chk('no page errors', errs.length===0, errs[0]);
  await c.close();
}

console.log('\nthe wheel carries the products\' own pictures');
{
  const {c,p,errs}=await open_(TOKEN);
  await p.evaluate(a=>window.__scan.handle(a), B);
  await until(()=>p.evaluate(()=>!window.__scan.spinning()), 9000);
  const got=await p.evaluate(()=>{
    const names=window.__scan.products();
    return Promise.all(names.map(n=>{
      const slug=n.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
      return fetch('products/'+slug+'.webp').then(r=>r.ok).catch(()=>false);
    }));
  });
  chk('every product on the wheel has one', got.every(Boolean), got);
  chk('no page errors', errs.length===0, errs[0]);
  await c.close();
}

console.log('\na code held up to the camera, with nobody touching the page');
{
  /* A camera Chromium can be given: one QR, drawn by a second encoder and
     handed over as raw frames, so nothing in this file tells the page what it
     is looking at. */
  const y4m='/tmp/fx-scan-cam.y4m';
  const py=spawnSync('python3',['-c',`
import cv2, numpy as np, sys
q=cv2.QRCodeEncoder_create().encode(sys.argv[1])
q=cv2.copyMakeBorder(q,4,4,4,4,cv2.BORDER_CONSTANT,value=255)
W,H=640,480
k=min((H-80)//q.shape[0],(W-80)//q.shape[1])
big=cv2.resize(q,None,fx=k,fy=k,interpolation=cv2.INTER_NEAREST)
Y=np.full((H,W),255,np.uint8)
y0=(H-big.shape[0])//2; x0=(W-big.shape[1])//2
Y[y0:y0+big.shape[0],x0:x0+big.shape[1]]=big
U=np.full((H//2,W//2),128,np.uint8)
with open(sys.argv[2],'wb') as f:
  f.write(b'YUV4MPEG2 W%d H%d F15:1 Ip A1:1 C420mpeg2\\n'%(W,H))
  for _ in range(60):
    f.write(b'FRAME\\n'); f.write(Y.tobytes()); f.write(U.tobytes()); f.write(U.tobytes())
print('ok')`, 'https://my.facerinna.com/redeem.html?c='+A, y4m],{encoding:'utf8'});
  chk('a QR video stands in for the lens', (py.stdout||'').trim()==='ok' && fs.existsSync(y4m),
      (py.stderr||'').slice(0,200));

  if(fs.existsSync(y4m)){
    S.seen=[]; S.spent={};
    const bc=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader',
      '--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream',
      '--use-file-for-fake-video-capture='+y4m]});
    const c=await bc.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,permissions:['camera']});
    /* the vendored decoder, not the browser's: a counter phone without
       BarcodeDetector is the case this file ships jsQR for */
    await c.addInitScript(WAKE_STUB);
    await c.addInitScript(([a,t])=>{ window.__BOOTH_API=a; try{ delete window.BarcodeDetector; }catch(e){}
      try{ sessionStorage.setItem('fx.admin.token', t); }catch(e){} }, [API, TOKEN]);
    const p=await c.newPage();
    const errs=[]; p.on('pageerror',e=>errs.push(e.message));
    await p.goto(BASE+'/scan.html',{waitUntil:'domcontentloaded'});
    await until(()=>p.evaluate(()=>!!window.__scan).catch(()=>false));

    chk('the loop is armed the moment the camera opens',
        await until(()=>p.evaluate(()=>window.__scan.looking()===true), 5000));
    /* With the loop unarmed this stays at nought however long the code is
       held up: a live picture nothing ever reads. */
    chk('...and frames go through the decoder, not just onto the screen',
        await until(()=>p.evaluate(()=>window.__scan.looks()>=1), 6000),
        await p.evaluate(()=>window.__scan.looks()));
    /* Headless Chromium refuses a real screen lock, so the lock here is a
       stand-in: what is under test is that the counter asks for one the
       moment the camera opens. A phone that locks itself between visitors is
       a counter typing a passcode instead of scanning. */
    chk('the screen is held awake while the camera is the thing on it',
        await until(()=>p.evaluate(()=>window.__scan.awake()===true && window.__wake.asked===1), 5000),
        await p.evaluate(()=>window.__wake));

    chk('the first visitor of the day is read without a soul touching the page',
        await until(()=>vis(p,'wheelWrap'), 15000), S.seen.map(x=>x.action));
    chk('...and it is the claim that was on the code, spent once',
        S.seen.filter(x=>x.action==='admin.gift.redeem').length===1
        && S.seen.some(x=>x.claim===A), S.seen);
    chk('the wheel lands where the script said',
        await until(()=>p.evaluate(()=>!window.__scan.spinning()), 12000)
        && await p.evaluate(()=>window.__scan.landed())===3);

    /* The same code is still in front of the lens. Pressing on reads it
       again -- that is the counter's own doing -- and what matters is that
       the visitor does not walk away with a second gift. */
    await p.evaluate(()=>window.__scan.next());
    chk('a code already spent comes back as spent, not as another gift',
        await until(async()=>/already redeemed/i.test(await txt(p,'resTitle')), 12000),
        await txt(p,'resTitle'));
    chk('...and the script was never asked to hand out a second one',
        S.seen.filter(x=>x.action==='admin.gift.redeem' && x.claim===A).length>=1
        && Object.keys(S.spent).length===1, S.spent);

    chk('no page errors', errs.length===0, errs[0]);
    await c.close(); await bc.close();
  }
}

await b.close(); await new Promise(r=>srv.close(r));
console.log(bad? '\nSOMETHING IS WRONG' : '\none sign-in, then one visitor after another');
process.exit(bad?1:0);
