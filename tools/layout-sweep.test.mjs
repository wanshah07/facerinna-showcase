/* What a phone, a TABLET and a DESK actually get, on every page.

   mobile-test.mjs measures one page at five phone widths; rotation.test.mjs
   turns seven pages on their side at one size. Between them sat the gap this
   fills: a tablet, portrait and landscape, on every page the booth publishes
   -- including the two (admin, privacy) that no responsive test had ever
   opened. (The two benchmark pages are no longer published: they are for
   staff only and are shown inside the portal. Their old addresses hold a
   small notice, which tools/reports-moved.test.mjs opens.)

   It also measures the two things on the front page that are not "does it
   fit": the hero slideshow, which a visitor drives with their thumb, and the
   admin ribbon, which is fixed to the top of the screen directly over a
   header that is also fixed to the top of the screen.

   Excluded from "sticks out", for the same reasons mobile-test.mjs excludes
   them: a child an ancestor clips on purpose, and a position:fixed layer,
   which cannot scroll the page whatever its box says. */
import pkg from 'playwright';
import { ROOT, PAGE } from './paths.mjs';
const {chromium}=pkg;
const DIR=PAGE('');
const PAGES=['index.html','admin.html','privacy.html','terms.html','cookies.html','uv-card.html','facy-run.html','redeem.html','lab-run.html','deep-lab.html',
  'match-lab.html','pack-match.html','pack-drop-4k.html','pack-crush-4k.html','pack-recall-4k.html','magic-tiles-4k.html','pack-slicer-4k.html','match-factory-4k.html','shelf-shot.html','scan.html','events/index.html'];
/* one phone, then a tablet held both ways, at the two sizes that between them
   cover an iPad, an iPad Pro and the common Android tablets */
const VIEWS=[['phone 390',390,844],['tablet 768',768,1024],
             ['tablet 1024 landscape',1024,768],['tablet 1180 landscape',1180,820]];
/* and a desk: a laptop, the width where the bar stops handing its links to
   the burger, a common monitor, and one wide enough that nothing binds */
const DESKS=[['laptop 1280',1280,800],['bar-full 1460',1460,900],
             ['monitor 1920',1920,1080],['wide 2560',2560,1440]];
let bad=0; const chk=(l,ok,x)=>{ if(!ok) bad++;
  console.log((ok?'  PASS  ':'  FAIL  ')+l+(!ok&&x!==undefined?'  -> '+JSON.stringify(x):'')); };

const b=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const open_ = async (page, w, h, init) => {
  const c=await b.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,deviceScaleFactor:2});
  if(init) await c.addInitScript(init);
  const p=await c.newPage();
  const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.route('**/*', r=>{const u=r.request().url();
    return (u.startsWith('file://')||u.startsWith('data:')||u.startsWith('blob:'))?r.continue():r.abort();});
  await p.goto(DIR+page,{waitUntil:'load',timeout:25000});
  return {c,p,errs};
};

/* ---------------------------------------------------------------- 1. fit */
console.log('every page, on a phone and on a tablet');
for(const page of PAGES){
  for(const [tag,w,h] of VIEWS){
    const {c,p,errs}=await open_(page,w,h);
    /* scroll the whole page: a lazy image or a chart that only lays out when
       it is reached can be the thing that sticks out */
    await p.evaluate(async()=>{ for(let y=0;y<document.body.scrollHeight;y+=700){
      window.scrollTo(0,y); await new Promise(r=>setTimeout(r,20)); } window.scrollTo(0,0); });
    await p.waitForTimeout(800);
    const r=await p.evaluate(()=>{
      const W=innerWidth, out=[];
      const clipped=el=>{ for(let a=el.parentElement;a;a=a.parentElement){ const o=getComputedStyle(a).overflowX;
        if(o==='hidden'||o==='clip'||o==='auto'||o==='scroll') return true; } return false; };
      for(const el of document.querySelectorAll('body *')){
        const s=getComputedStyle(el);
        if(s.display==='none'||s.visibility==='hidden'||s.position==='fixed') continue;
        const b=el.getBoundingClientRect();
        if(b.width===0&&b.height===0) continue;
        if((b.right>W+1||b.left<-1)&&!clipped(el))
          out.push(el.tagName.toLowerCase()+(el.id?'#'+el.id:'')+'.'+String(el.className||'').trim().split(/\s+/)[0]
                   +` [${Math.round(b.left)}..${Math.round(b.right)}]`);
      }
      return {sw:document.documentElement.scrollWidth, W, out:out.slice(0,4)};
    });
    chk(`${page} @ ${tag}: no sideways scroll`, r.sw<=r.W+1, {scrollWidth:r.sw,width:r.W});
    chk(`${page} @ ${tag}: nothing sticking out`, r.out.length===0, r.out);
    chk(`${page} @ ${tag}: no page errors`, errs.length===0, errs[0]);
    await c.close();
  }
}

/* ------------------------------------------------- 1b. the same, on a desk */
console.log('\nevery page, on a desk');
for(const page of PAGES){
  for(const [tag,w,h] of DESKS){
    const c=await b.newContext({viewport:{width:w,height:h}});
    const p=await c.newPage();
    const errs=[]; p.on('pageerror',e=>errs.push(e.message));
    await p.route('**/*', r=>{const u=r.request().url();
      return (u.startsWith('file://')||u.startsWith('data:')||u.startsWith('blob:'))?r.continue():r.abort();});
    await p.goto(DIR+page,{waitUntil:'load',timeout:25000});
    await p.evaluate(async()=>{ for(let y=0;y<document.body.scrollHeight;y+=800){
      window.scrollTo(0,y); await new Promise(r=>setTimeout(r,20)); } window.scrollTo(0,0); });
    await p.waitForTimeout(800);
    const r=await p.evaluate(()=>{
      const W=innerWidth, out=[];
      const clipped=el=>{ for(let a=el.parentElement;a;a=a.parentElement){ const o=getComputedStyle(a).overflowX;
        if(o==='hidden'||o==='clip'||o==='auto'||o==='scroll') return true; } return false; };
      for(const el of document.querySelectorAll('body *')){
        const s=getComputedStyle(el);
        if(s.display==='none'||s.visibility==='hidden'||s.position==='fixed') continue;
        const b=el.getBoundingClientRect(); if(!b.width&&!b.height) continue;
        if((b.right>W+1||b.left<-1)&&!clipped(el))
          out.push(el.tagName.toLowerCase()+(el.id?'#'+el.id:'')+'.'+String(el.className||'').trim().split(/\s+/)[0]);
      }
      /* an <img> that finished loading with no pixels is a path that is wrong,
         and on a desk it is the first thing a visitor sees */
      const broken=[...document.querySelectorAll('img')]
        .filter(i=>i.complete && i.naturalWidth===0 && i.getAttribute('src'))
        .map(i=>i.getAttribute('src').slice(0,44));
      return {sw:document.documentElement.scrollWidth, W,
              out:[...new Set(out)].slice(0,4), broken:[...new Set(broken)].slice(0,3)};
    });
    chk(`${page} @ ${tag}: no sideways scroll`, r.sw<=r.W+1, {scrollWidth:r.sw,width:r.W});
    chk(`${page} @ ${tag}: nothing sticking out`, r.out.length===0, r.out);
    chk(`${page} @ ${tag}: no broken image`, r.broken.length===0, r.broken);
    chk(`${page} @ ${tag}: no page errors`, errs.length===0, errs[0]);
    await c.close();
  }
}

/* ------------------------------------------- 1c. the header on a desk */
/* The bar centres brand and links over its whole width while the full-screen
   button is pinned to the corner, so the row can run under it -- it has done
   twice, once when the gear was added and again when the gear was made big
   enough to read. Ask the real question at every desk width: is anything up
   there on top of anything else. */
console.log('\nthe header, item by item');
for(const [tag,w,h] of DESKS){
  const c=await b.newContext({viewport:{width:w,height:h}});
  const p=await c.newPage();
  await p.route('**/*', r=>{const u=r.request().url();
    return (u.startsWith('file://')||u.startsWith('data:')||u.startsWith('blob:'))?r.continue():r.abort();});
  await p.goto(DIR+'index.html',{waitUntil:'load'});
  await p.waitForTimeout(900);
  const r=await p.evaluate(()=>{
    const vis=e=>{const s=getComputedStyle(e);return s.display!=='none'&&s.visibility!=='hidden'
      && e.getBoundingClientRect().width>0;};
    const items=[...document.querySelectorAll('header.nav a,header.nav button,header.nav img')].filter(vis);
    const pairs=[];
    for(let i=0;i<items.length;i++) for(let j=i+1;j<items.length;j++){
      if(items[i].contains(items[j])||items[j].contains(items[i])) continue;
      const a=items[i].getBoundingClientRect(), b=items[j].getBoundingClientRect();
      if(a.left<b.right && b.left<a.right && a.top<b.bottom && b.top<a.bottom)
        pairs.push((items[i].id||items[i].className).slice(0,18)+' / '+(items[j].id||items[j].className).slice(0,18));
    }
    const gear=document.getElementById('adminBtn');
    const word=[...document.querySelectorAll('.nav-links a')].find(a=>vis(a)&&!a.id);
    const G=gear?gear.getBoundingClientRect():null, Wd=word?word.getBoundingClientRect():null;
    const icon=gear?gear.querySelector('.nav-admin-i'):null;
    const I=icon?icon.getBoundingClientRect():null;
    return {pairs:[...new Set(pairs)], inBar:!!(gear&&gear.closest('.nav-links')&&vis(gear)),
      icon:I?{w:Math.round(I.width),h:Math.round(I.height)}:null,
      iconTag:icon?icon.tagName.toLowerCase():null,
      label:gear?(gear.getAttribute('aria-label')||''):null,
      gearW:G?Math.round(G.width):null,
      gearH:G?Math.round(G.height):null, wordH:Wd?Math.round(Wd.height):null,
      gearOn:G?(G.left>=-1&&G.right<=innerWidth+1):null};
  });
  chk(`${tag}: nothing in the header sits on anything else`, r.pairs.length===0, r.pairs);
  if(r.inBar){
    /* a drawn silhouette, not a font glyph: its size is a number in the
       stylesheet rather than whatever the typeface decides, so it is the
       number that gets pinned */
    chk(`${tag}: the admin mark is drawn, not a glyph`, r.iconTag==='svg', r.iconTag);
    chk(`${tag}: it is the size that sits level with the words`,
        r.icon && r.icon.w>=18 && r.icon.h>=18, r.icon);
    chk(`${tag}: ...in the same row, not taller than it`,
        Math.abs(r.gearH-r.wordH)<=2, {admin:r.gearH, word:r.wordH});
    /* the width is the thing that put it on the corner button once already */
    chk(`${tag}: and no wider than the corner has room for`, r.gearW<=42, r.gearW);
    chk(`${tag}: it says what it is, since it carries no word here`,
        /admin/i.test(r.label||''), r.label);
    chk(`${tag}: and stays on the screen`, r.gearOn===true, r);
  }
  await c.close();
}

/* ------------------------------------------------------- 2. the slideshow */
/* The orbit hero (2c) is the default now; the cross-fading slideshow is still there for an editor who
   picks the 'classic' style in the portal, so it is opened that way here (the portal's preview). */
const CLASSIC = ()=>{ try{ localStorage.setItem('fx.site.preview', JSON.stringify({hero:{style:'classic'}})); }catch(e){} };
console.log('\nthe hero slideshow, under a thumb');
for(const [tag,w,h] of VIEWS){
  const {c,p,errs}=await open_('index.html?site-preview',w,h,CLASSIC);
  await p.waitForTimeout(1500);
  const g=await p.evaluate(()=>{
    const q=s=>document.querySelector(s), R=e=>e.getBoundingClientRect();
    const rr=e=>{const b=R(e);return{x:Math.round(b.x),y:Math.round(b.y),w:Math.round(b.width),h:Math.round(b.height)};};
    const slides=[...document.querySelectorAll('#heroShow .slide')];
    const vis=slides.filter(s=>{const cs=getComputedStyle(s); return cs.visibility!=='hidden'&&+cs.opacity>0.02;});
    const act=slides.find(s=>s.classList.contains('active'));
    return {n:slides.length, visible:vis.length, active:slides.filter(s=>s.classList.contains('active')).length,
      stage:rr(q('.hero-stage')), show:rr(q('#heroShow')), slide:rr(act),
      prev:rr(q('#heroPrev')), next:rr(q('#heroNext')),
      counter:rr(q('#heroCount')), text:q('#heroCount').textContent.trim(), W:innerWidth, H:innerHeight};
  });
  const on = b => b.x>=-1 && b.y>=-1 && b.x+b.w<=g.W+1 && b.y+b.h<=g.H+1;
  const hits = (a,b) => a.x<b.x+b.w && a.x+a.w>b.x && a.y<b.y+b.h && a.y+a.h>b.y;
  chk(`${tag}: one slide on screen at a time, out of ${g.n}`, g.visible===1&&g.active===1, g);
  /* the slideshow, not the stage: the stage keeps a small padding-bottom of
     its own on a wide screen, and the slide filling the box INSIDE that is
     the correct outcome, not a short slide */
  chk(`${tag}: the slide fills the slideshow`,
      Math.abs(g.slide.w-g.show.w)<=2 && Math.abs(g.slide.h-g.show.h)<=2, {slide:g.slide,show:g.show});
  chk(`${tag}: both arrows are on the screen`, on(g.prev)&&on(g.next), {prev:g.prev,next:g.next,W:g.W,H:g.H});
  /* 34px is what the phone rule sets them to. Below the 44px both platforms
     ask for -- reported rather than changed, since the size is a design
     decision -- but pinned here so it cannot quietly get smaller. */
  chk(`${tag}: the arrows are big enough to press`,
      Math.min(g.prev.w,g.prev.h,g.next.w,g.next.h)>=34, {prev:g.prev,next:g.next});
  chk(`${tag}: no arrow sits on the counter`, !hits(g.prev,g.counter)&&!hits(g.next,g.counter),
      {prev:g.prev,next:g.next,counter:g.counter});
  /* the arrow and the swipe are the two ways through the deck, and a slide
     that will not advance is the same bug either way */
  const first=g.text;
  await p.click('#heroNext'); await p.waitForTimeout(250);
  const afterTap=await p.evaluate(()=>document.querySelector('#heroCount').textContent.trim());
  chk(`${tag}: the arrow moves it on`, afterTap!==first, {from:first,to:afterTap});
  /* A REAL touch, through the browser's own input pipeline -- not a mouse
     drag, and not a synthetic PointerEvent. It has to be: what was broken
     here was that the browser CLAIMED the gesture and cancelled the pointer
     stream, and only a genuine touch reproduces that. A dispatched event
     skips the very stage that failed. */
  const sh=g.show, cy=Math.round(sh.y+sh.h/2), cx=Math.round(sh.x+sh.w/2);
  const cdp=await c.newCDPSession(p);
  const touch=(type,x)=>cdp.send('Input.dispatchTouchEvent',
    {type, touchPoints: type==='touchEnd'?[]:[{x, y:cy, id:1}]});
  await touch('touchStart', cx+120);
  for(const x of [cx+100,cx+60,cx+10,cx-40,cx-90,cx-120]){ await touch('touchMove', x); await new Promise(r=>setTimeout(r,35)); }
  await touch('touchEnd', cx-120);
  await p.waitForTimeout(350);
  const afterSwipe=await p.evaluate(()=>document.querySelector('#heroCount').textContent.trim());
  chk(`${tag}: a finger swipe moves it on`, afterSwipe!==afterTap, {from:afterTap,to:afterSwipe});
  /* the same drag with a mouse, for the laptop in the office: it used to
     start a native image drag, which ends in pointercancel just the same */
  await p.mouse.move(cx+120,cy); await p.mouse.down();
  await p.mouse.move(cx-120,cy,{steps:8}); await p.mouse.up();
  await p.waitForTimeout(300);
  const afterDrag=await p.evaluate(()=>document.querySelector('#heroCount').textContent.trim());
  chk(`${tag}: a mouse drag moves it on too`, afterDrag!==afterSwipe, {from:afterSwipe,to:afterDrag});
  chk(`${tag}: no page errors`, errs.length===0, errs[0]);
  await c.close();
}

/* ------------------------------------------- 2b. the artwork is not cropped */
/* A narrow screen gives the stage the key visual's 5:4 and the images
   object-fit. When that was written slide 01 was the only slide there and it
   IS 5:4, so cover cropped nothing. Slides 02-05 came later at 1600x683 and
   cover cut 47% of their width off: on a phone their type read "FAC... CE...
   BA... SE...". Cropping is not overflow and no overflow test could see it,
   so it is stated here directly: whatever the fit, the whole picture is on
   screen. */
console.log('\nthe banner artwork, whole');
for(const [tag,w,h] of VIEWS){
  const {c,p,errs}=await open_('index.html?site-preview',w,h,CLASSIC);
  await p.waitForTimeout(1500);
  const n=await p.evaluate(()=>document.querySelectorAll('#heroShow .slide').length);
  for(let i=0;i<n;i++){
    if(i){ await p.click('#heroNext'); await p.waitForTimeout(900); }
    const r=await p.evaluate(()=>{
      const a=document.querySelector('#heroShow .slide.active');
      const img=a.querySelector('img');
      if(!img) return {skip:true, why:a.className};
      const b=img.getBoundingClientRect();
      return {fit:getComputedStyle(img).objectFit, src:img.getAttribute('src').split('/').pop(),
        natAR:img.naturalWidth/img.naturalHeight, boxAR:b.width/b.height,
        loaded:img.naturalWidth>0};
    });
    if(r.skip) continue;
    /* a cover fit only crops when the two ratios differ; equal ratios are the
       same picture either way, which is exactly slide 01's case */
    const whole = r.fit==='contain' || r.fit==='scale-down' || Math.abs(r.natAR-r.boxAR)<0.02;
    chk(`${tag}: slide ${i+1} (${r.src}) shows the whole artwork, not a crop`, r.loaded && whole,
        {fit:r.fit, artwork:+r.natAR.toFixed(2), frame:+r.boxAR.toFixed(2)});
  }
  chk(`${tag}: no page errors`, errs.length===0, errs[0]);
  await c.close();
}

/* ------------------------------------------------ 2d. the orbit hero */
/* The default hero: a React slider in a shadow root of its own (src/home/islands.tsx). It must fill the
   stage the slideshow had, keep its arrows on the screen and big enough to press, move on for the arrow
   and for a finger, and show the finished banners whole. */
console.log('\nthe orbit hero');
for(const [tag,w,h] of VIEWS){
  const {c,p,errs}=await open_('index.html',w,h);
  await p.waitForTimeout(1800);
  const g=await p.evaluate(()=>{
    const R=e=>{const b=e.getBoundingClientRect();return{x:Math.round(b.x),y:Math.round(b.y),w:Math.round(b.width),h:Math.round(b.height)};};
    const host=document.getElementById('heroOrbit'), root=host&&host.shadowRoot;
    if(!root) return {none:true, show:!document.getElementById('heroShow').hidden};
    const sec=root.querySelector('section');
    const prev=root.querySelector('[aria-label="Previous slide"]'), next=root.querySelector('[aria-label="Next slide"]');
    const img=sec.querySelector('img:not([aria-hidden])');
    return {stage:R(document.querySelector('.hero-stage')), host:R(host), sec:R(sec),
      prev:prev&&R(prev), next:next&&R(next), live:(root.querySelector('[aria-live]')||{}).textContent||'',
      fit:img?getComputedStyle(img).objectFit:'', showHidden:document.getElementById('heroShow').hidden, W:innerWidth, H:innerHeight};
  });
  chk(`${tag}: the orbit hero is up, in place of the slideshow`, !g.none && g.showHidden===true, g);
  if(g.none){ await c.close(); continue; }
  const on = b => b && b.x>=-1 && b.y>=-1 && b.x+b.w<=g.W+1 && b.y+b.h<=g.H+1;
  chk(`${tag}: it fills the hero's stage`, Math.abs(g.sec.w-g.host.w)<=2 && Math.abs(g.sec.h-g.host.h)<=2 && g.sec.h>200, g);
  chk(`${tag}: both arrows are on the screen`, on(g.prev)&&on(g.next), {prev:g.prev,next:g.next});
  chk(`${tag}: the arrows are big enough to press`, g.prev && Math.min(g.prev.w,g.prev.h,g.next.w,g.next.h)>=34, {prev:g.prev,next:g.next});
  chk(`${tag}: finished banners are shown whole`, g.fit==='contain', g.fit);
  const say=()=>p.evaluate(()=>(document.getElementById('heroOrbit').shadowRoot.querySelector('[aria-live]')||{}).textContent||'');
  const first=await say();
  await p.evaluate(()=>document.getElementById('heroOrbit').shadowRoot.querySelector('[aria-label="Next slide"]').click());
  await p.waitForTimeout(1600);
  const afterTap=await say();
  chk(`${tag}: the arrow moves it on`, afterTap!==first, {from:first,to:afterTap});
  const cy=Math.round(g.sec.y+g.sec.h/2), cx=Math.round(g.sec.x+g.sec.w/2);
  const cdp=await c.newCDPSession(p);
  const touch=(type,x)=>cdp.send('Input.dispatchTouchEvent',{type, touchPoints: type==='touchEnd'?[]:[{x, y:cy, id:1}]});
  await touch('touchStart', cx+120);
  for(const x of [cx+100,cx+60,cx+10,cx-40,cx-90,cx-120]){ await touch('touchMove', x); await new Promise(r=>setTimeout(r,35)); }
  await touch('touchEnd', cx-120);
  await p.waitForTimeout(1600);
  const afterSwipe=await say();
  chk(`${tag}: a finger swipe moves it on`, afterSwipe!==afterTap, {from:afterTap,to:afterSwipe});
  chk(`${tag}: no page errors`, errs.length===0, errs[0]);
  await c.close();
}

/* --------------------------------------------- 2c. the document gallery */
/* The fan spreads by a multiplier of 0.28 under 480px, so on a phone six A4
   cards land nearly on one spot: every caption but the middle one covered,
   the outer cards under the corner buttons. It never overflowed -- the fan
   has its own fit pass -- it was just unreadable, which is a thing only a
   check like this one can say. Under 640px the cards are dealt as a grid. */
console.log('\nthe document gallery, on a phone and on a tablet');
for(const [tag,w,h] of VIEWS){
  const {c,p,errs}=await open_('index.html',w,h);
  await p.evaluate(()=>document.getElementById('fanLayout').scrollIntoView({block:'center'}));
  await p.waitForTimeout(1600);
  const r=await p.evaluate(()=>{
    const L=document.getElementById('fanLayout');
    const R=e=>{const b=e.getBoundingClientRect();
      return {x:Math.round(b.x),y:Math.round(b.y),w:Math.round(b.width),h:Math.round(b.height),
              r:Math.round(b.right),b:Math.round(b.bottom)};};
    const cards=[...L.querySelectorAll('.fan-card')].filter(e=>e.getAttribute('aria-hidden')!=='true');
    return {list:L.classList.contains('fan-list'), display:getComputedStyle(L).display,
      cols:getComputedStyle(L).gridTemplateColumns, W:innerWidth,
      cards:cards.map(e=>({box:R(e),
        img:e.querySelector('img')?R(e.querySelector('img')):null,
        cap:e.querySelector('.fan-cap b')?R(e.querySelector('.fan-cap b')):null}))};
  });
  const phone = w<=640;
  chk(`${tag}: ${phone?'the cards are dealt as a list, not a fan':'the fan is still a fan'}`,
      r.list===phone, {list:r.list, display:r.display, cols:r.cols});
  if(phone){
    chk(`${tag}: one row of them, side by side`, r.display==='flex' && r.cards.every(c=>c.box.y===r.cards[0].box.y), [r.display, r.cards.map(c=>c.box.y)]);
    /* what put six covers on top of each other the first time this was
       written: the card was made position:static, and every absolutely
       positioned thing inside it -- the cover, the caption, the PDF badge --
       re-anchored to the layout box and filled the whole grid */
    const strays=r.cards.filter(c=>c.img && (c.img.x<c.box.x-1||c.img.r>c.box.r+1||c.img.y<c.box.y-1||c.img.b>c.box.b+1));
    chk(`${tag}: every cover stays inside its own card`, strays.length===0, strays.slice(0,2));
    const capOut=r.cards.filter(c=>c.cap && (c.cap.x<c.box.x-1||c.cap.r>c.box.r+1));
    chk(`${tag}: every caption stays on its own card`, capOut.length===0, capOut.slice(0,2));
    let over=[];
    for(let i=0;i<r.cards.length;i++) for(let j=i+1;j<r.cards.length;j++){
      const a=r.cards[i].box, b2=r.cards[j].box;
      const ox=Math.min(a.r,b2.r)-Math.max(a.x,b2.x), oy=Math.min(a.b,b2.b)-Math.max(a.y,b2.y);
      if(ox>1&&oy>1) over.push([i,j,Math.round(ox),Math.round(oy)]);
    }
    chk(`${tag}: no card covers another`, over.length===0, over.slice(0,3));
    /* the row runs past the side on purpose; swiped to its end, its last card has to be all on the screen */
    const end=await p.evaluate(()=>{const L=document.getElementById('fanLayout');L.scrollTo({left:L.scrollWidth,behavior:'instant'});const b=[...L.querySelectorAll('.fan-card')].pop().getBoundingClientRect();return [Math.round(b.left),Math.round(b.right),innerWidth,L.scrollLeft];});
    chk(`${tag}: swiping the row brings its last card onto the screen`, end[0]>=0 && end[1]<=end[2] && end[3]>0, end);
    chk(`${tag}: all of them are showing at once`, r.cards.length>=6, r.cards.length);
  }
  chk(`${tag}: no page errors`, errs.length===0, errs[0]);
  await c.close();
}

/* ---------------------------------------------------- 3. the admin ribbon */
/* Fixed to the top of the screen, at z-index 99999, directly over a header
   that is sticky at the same top:0 -- so until --rb it painted over the
   header instead of making room: 30px of 65 on a tablet, and on a phone,
   where the sentence wraps to two lines, 48px, which is the logo and the
   burger both. Only an admin sees it, which is why it lasted. */
console.log('\nthe admin ribbon and the header underneath it');
const asAdmin = states => ({settings:{page_mode:'open',welcome:'show'}, segments:[], section_states:states});
for(const [tag,w,h] of VIEWS){
  /* a URL that is never reachable: the loader only defines its test hook when
     it has an address to call, and every request is aborted by the route */
  const {c,p,errs}=await open_('index.html',w,h,()=>{ window.__BOOTH_API='https://stub.invalid/exec'; });
  await p.waitForTimeout(900);

  const clean=await p.evaluate(()=>({rb:getComputedStyle(document.documentElement).getPropertyValue('--rb').trim(),
    pad:getComputedStyle(document.body).paddingTop, ribbon:!!document.querySelector('.booth-ribbon')}));
  chk(`${tag}: a visitor gets no ribbon and not one pixel of room for one`,
      !clean.ribbon && clean.pad==='0px' && (clean.rb===''||clean.rb==='0px'), clean);

  await p.evaluate(a=>window.__boothApply(a,true), asAdmin(
    [{id:'qrcore',label:'QR Code',mode:'hidden'},{id:'game',label:'Games',mode:'locked'}]));
  await p.waitForTimeout(400);
  const r=await p.evaluate(()=>{
    const rb=document.querySelector('.booth-ribbon'), hd=document.querySelector('header.nav');
    const R=e=>{const b=e.getBoundingClientRect();return{t:Math.round(b.top),b:Math.round(b.bottom),h:Math.round(b.height)};};
    const brand=document.querySelector('header.nav .brand')||document.querySelector('header.nav a');
    const bb=brand.getBoundingClientRect();
    const at=(x,y)=>{const e=document.elementFromPoint(Math.round(x),Math.round(y));
      return e?e.tagName.toLowerCase()+'.'+String(e.className||'').split(' ')[0]:null;};
    return {ribbon:R(rb), header:R(hd), rbVar:getComputedStyle(document.documentElement).getPropertyValue('--rb').trim(),
      atBrandTop:at(bb.left+bb.width/2, bb.top+2), atBrandMid:at(bb.left+bb.width/2, bb.top+bb.height/2)};
  });
  chk(`${tag}: the ribbon does not cover the header`, r.ribbon.b<=r.header.t, {ribbon:r.ribbon,header:r.header});
  chk(`${tag}: --rb is the ribbon's measured height, not a guess`,
      r.rbVar===r.ribbon.h+'px', {rb:r.rbVar,measured:r.ribbon.h});
  chk(`${tag}: the top of the brand is the brand, not the ribbon`,
      r.atBrandTop!==null && !String(r.atBrandTop).includes('booth-ribbon'), r);
  /* sticky, not static: the header has to still clear the ribbon once the
     page is scrolled, which is the state the admin is actually looking at */
  await p.evaluate(()=>window.scrollTo(0,900)); await p.waitForTimeout(300);
  const sc=await p.evaluate(()=>{
    const R=e=>{const b=e.getBoundingClientRect();return{t:Math.round(b.top),b:Math.round(b.bottom)};};
    return {ribbon:R(document.querySelector('.booth-ribbon')), header:R(document.querySelector('header.nav'))};
  });
  chk(`${tag}: and still does not cover it once the page is scrolled`,
      sc.ribbon.b<=sc.header.t, sc);
  chk(`${tag}: no page errors`, errs.length===0, errs[0]);
  await c.close();
}

/* the deck turns every section into one whole screen, so it cannot take the
   body padding the scrolling page takes -- it puts the ribbon into --slide-top
   instead, and that is a different rule that can rot on its own */
console.log('\nthe ribbon in presentation mode');
for(const [tag,w,h] of [VIEWS[1],VIEWS[2]]){
  const {c,p,errs}=await open_('index.html',w,h,()=>{ window.__BOOTH_API='https://stub.invalid/exec'; });
  await p.waitForTimeout(1200);
  await p.evaluate(a=>window.__boothApply(a,true), asAdmin([{id:'game',label:'Games',mode:'locked'}]));
  await p.evaluate(()=>window.__deck&&window.__deck.on('v'));
  await p.waitForTimeout(900);
  const r=await p.evaluate(()=>{
    const R=e=>{const b=e.getBoundingClientRect();return{t:Math.round(b.top),b:Math.round(b.bottom)};};
    const first=document.querySelector('body.slides > main > section');
    const cs=first?getComputedStyle(first):null;
    return {deck:document.body.classList.contains('slides'),
      ribbon:R(document.querySelector('.booth-ribbon')), header:R(document.querySelector('header.nav')),
      slideTop:cs?cs.paddingTop:null,
      rb:getComputedStyle(document.documentElement).getPropertyValue('--rb').trim()};
  });
  chk(`${tag}: the deck is on`, r.deck===true, r);
  chk(`${tag}: the ribbon does not cover the header in the deck either`,
      r.ribbon.b<=r.header.t, {ribbon:r.ribbon,header:r.header});
  chk(`${tag}: the first slide starts below the header`,
      parseFloat(r.slideTop) >= r.header.b - 1, {slideTop:r.slideTop, headerBottom:r.header.b});
  chk(`${tag}: no page errors`, errs.length===0, errs[0]);
  await c.close();
}

/* ------------------------------------------------ 4. Escape, and who owns it */
/* The deck's Escape handler runs in capture and stands down while a dialog is
   open -- but its list held only .bookmodal and .cmodal. The chat panel and a
   segment's embed both sit over the deck and were missing from it, so Escape
   dropped the deck out of presentation AND left the dialog open: wrong in
   both directions at once. Nothing static could see this; it needs the deck
   on, a dialog open, and a key pressed. */
console.log('\nEscape, with a dialog over the deck');
for(const [tag,w,h] of [VIEWS[1], DESKS[2]]){
  const c=await b.newContext({viewport:{width:w,height:h}});
  const p=await c.newPage();
  const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.route('**/*', r=>{const u=r.request().url();
    return (u.startsWith('file://')||u.startsWith('data:')||u.startsWith('blob:'))?r.continue():r.abort();});
  await p.goto(DIR+'index.html',{waitUntil:'load'});
  await p.waitForTimeout(1500);

  /* the flipbook: opens, holds the page still, gives it back on Escape */
  const card=await p.$('#fanLayout .fan-card');
  await card.scrollIntoViewIfNeeded(); await p.waitForTimeout(600);
  await card.click({force:true}); await p.waitForTimeout(900);
  const book=await p.evaluate(()=>({open:!!document.querySelector('.bookmodal:not([hidden])'),
    lock:document.body.style.overflow}));
  chk(`${tag}: a gallery card opens the reader`, book.open===true, book);
  chk(`${tag}: ...and the page behind it stops scrolling`, book.lock==='hidden', book.lock);
  await p.keyboard.press('Escape'); await p.waitForTimeout(700);
  const shut=await p.evaluate(()=>({open:!!document.querySelector('.bookmodal:not([hidden])'),
    lock:document.body.style.overflow}));
  chk(`${tag}: Escape closes the reader`, shut.open===false, shut);
  chk(`${tag}: ...and gives the page its scrolling back`, shut.lock!=='hidden', shut.lock);

  /* the chat panel, with the deck on underneath it */
  await p.evaluate(()=>window.__deck && window.__deck.on('v'));
  await p.waitForTimeout(800);
  chk(`${tag}: the deck is on`, await p.evaluate(()=>!!(window.__deck&&window.__deck.mode())));
  await p.click('.chat-fab',{force:true}); await p.waitForTimeout(700);
  chk(`${tag}: the chat opens`,
      await p.evaluate(()=>document.querySelector('.chat-panel').classList.contains('open')));
  await p.keyboard.press('Escape'); await p.waitForTimeout(700);
  const after=await p.evaluate(()=>({deck:!!(window.__deck&&window.__deck.mode()),
    chat:document.querySelector('.chat-panel').classList.contains('open')}));
  chk(`${tag}: Escape closes the chat`, after.chat===false, after);
  chk(`${tag}: ...and leaves the deck where it was`, after.deck===true, after);
  chk(`${tag}: no page errors`, errs.length===0, errs[0]);
  await c.close();
}

await b.close();
console.log(bad? '\nSOMETHING IS WRONG'
  : '\nphone, tablet and desk: every page fits, the header keeps off itself, the slideshow drives, the ribbon keeps off the header');
process.exit(bad?1:0);
