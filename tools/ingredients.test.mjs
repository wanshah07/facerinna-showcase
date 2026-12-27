/* Every catalogue product shows its ingredients on the clinical data sheet:
   the key actives as chips and the full INCI list with its NPRA number. */
import pkg from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, PAGE } from './paths.mjs';
const {chromium}=pkg;
const PORT=8244, BASE='http://127.0.0.1:'+PORT;
let bad=0; const chk=(l,ok,x)=>{ if(!ok) bad++;
  console.log((ok?'  PASS  ':'  FAIL  ')+l+(!ok&&x!==undefined?'  -> '+JSON.stringify(x):'')); };
const TYPES={'.html':'text/html; charset=utf-8','.js':'text/javascript','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.webmanifest':'application/manifest+json'};
const srv=http.createServer((req,res)=>{
  let f=decodeURIComponent(new URL(req.url,BASE).pathname); if(f.endsWith('/')) f+='index.html';
  const fp=path.join(ROOT,f);
  if(f==='/sw.js'||!fs.existsSync(fp)||!fs.statSync(fp).isFile()){ res.writeHead(404); res.end(); return; }
  res.writeHead(200,{'Content-Type':TYPES[path.extname(f)]||'application/octet-stream','Cache-Control':'no-store'}); res.end(fs.readFileSync(fp));
});
await new Promise(r=>srv.listen(PORT,'127.0.0.1',r));
const b=await chromium.launch();
for(const vp of [{width:1366,height:800},{width:360,height:740}]){
  const c=await b.newContext({viewport:vp,isMobile:vp.width<500,hasTouch:vp.width<500});
  await c.addInitScript(()=>{ window.__BOOTH_API=''; });
  const pg=await c.newPage(); await pg.goto(BASE+'/index.html',{waitUntil:'load'});
  const facts=await pg.evaluate(()=>{
    const names=PRODUCTS.map(p=>p.name);
    const missing=names.filter(n=>!INCI[n]);
    const extra=Object.keys(INCI).filter(n=>!names.includes(n));
    const nots=Object.values(INCI).map(x=>x.not);
    const heroes=HEROES.map(h=>h.name).filter(n=>!INCI[n]);
    const badNot=Object.entries(INCI).filter(([n,x])=>!/^NOT\d{9}K(, NOT\d{9}K)*$/.test(x.not)||!x.inci.startsWith('AQUA')||!x.actives).map(([n])=>n);
    // a hero's quoted NPRA number must be the one its ingredients come from
    const heroNot=HEROES.filter(h=>{const m=/NOT\d{9}K/.exec(h.tag); return m&&INCI[h.name]&&INCI[h.name].not!==m[0];}).map(h=>h.name);
    return {count:names.length,lists:Object.keys(INCI).length,missing,extra,dupNot:nots.length-new Set(nots).size,heroes,badNot,heroNot};
  });
  const tag=' @'+vp.width;
  chk('every catalogue product has an ingredients entry'+tag, facts.missing.length===0&&facts.count===22&&facts.lists===22, facts);
  chk('no stray entries, no shared notification numbers'+tag, facts.extra.length===0&&facts.dupNot===0, facts);
  chk('entries are well formed (NOT number, water first, actives)'+tag, facts.badNot.length===0, facts.badNot);
  chk('hero cards quote the same NPRA number as their ingredients'+tag, facts.heroNot.length===0&&facts.heroes.length===0, facts);
  /* and so is the rest of the page: the sections, the hero cards, the quiz and what the chat answers. A lab's own
     mark in the "Tested by" strip is a picture, not words. */
  const page=await pg.evaluate(()=>{ const d=document.body.cloneNode(true); d.querySelectorAll('script,style,noscript,template').forEach(e=>e.remove());
    const t=d.textContent.replace(/\s+/g,' ')+' '+JSON.stringify([HEROES,QUESTIONS]), q=['heroes','evidence'].map(i=>document.getElementById(i).textContent).join(' ')+JSON.stringify([HEROES,QUESTIONS]);
    const all=(x,re)=>[...x.matchAll(re)].map(m=>x.slice(Math.max(0,m.index-25),m.index+30));
    return {tech:all(t,/SGS|Baohua|Bureau Veritas|Equilab|Skinproof|INBIOSIS|Kebangsaan|VISIA|COLIPA|ISGA|TEWL|ITA°|in-vivo|ISO \d|\bP ?< ?0|n=\d|dossier|clinical data/gi),
      claims:all(q,/\bcure|\btreat|\bheal(s|ed|ing)?\b|papule|\bsafe\b|adverse|clinically proven|SPF (5[1-9]|[6-9]\d)/gi)}; });
  chk('the rest of the page is in plain words: no lab, method or statistics'+tag, page.tech.length===0, page.tech);
  chk('...and the hero cards, the results and the quiz claim no cure and no SPF above the label'+tag, page.claims.length===0, page.claims);
  /* the sheets are for a visitor: plain words, and nothing of the laboratory, the report number or what did not change */
  const sheets=await pg.evaluate(()=>{
    const all=Object.entries(CLIN).flatMap(([n,c])=>c.studies.map(s=>({n,s})));
    const drawn=Object.keys(CLIN).map(n=>{ const d=document.createElement('div'); d.innerHTML=CLIN[n].studies.map(studyHTML).join(' '); return [n,d.textContent.replace(/\s+/g,' ')]; });
    const bad=re=>drawn.filter(([,t])=>re.test(t)).map(([n,t])=>[n,(re.exec(t)||[''])[0]]);
    return {without:PRODUCTS.map(p=>p.name).filter(n=>!CLIN[n]||!CLIN[n].studies.length), more:Object.keys(CLIN).filter(n=>!PRODUCTS.some(p=>p.name===n)).sort(),
      labs:bad(/SGS|Baohua|Bureau Veritas|Equilab|Skinproof|INBIOSIS|Kebangsaan|Saraswanti|Youzhi|Laborator(y|ies) (Co|Standards)|Dr\./i),
people:all.filter(x=>/efficacy|patch|spf/.test(x.s.kind)&&x.s.report!=='none yet'&&!(/\d+ people/.test(x.s.sub)&&/dermatologist/.test(x.s.sub))).map(x=>[x.n,x.s.title]),
      split:bad(/subjects?\b|volunteers?|patients?|\bn ?=|\d+M\/\d+F|\d+\/\d+/i),
      dull:bad(/significan|\bP ?[<=]|not on file|TEWL|haemoglobin|hemoglobin|\bRa\b|\bITA\b|erythema|comedo(?!genic)|in-vivo|in-vitro|ISO \d|OECD/i),
      claims:bad(/\bcure|\btreat|\bheal(s|ed|ing)?\b|papule|\bsafe\b|itch|inflamm|SPF (5[1-9]|[6-9]\d)/i),
      codes:drawn.filter(([n,t])=>CLIN[n].studies.some(x=>x.report&&x.report!=='none yet'&&t.includes(x.report))).map(x=>x[0]),
      untraced:all.filter(x=>!x.s.report).map(x=>[x.n,x.s.title]), lab:all.filter(x=>x.s.lab||x.s.date).length,
      figures:all.filter(x=>(x.s.metrics||[]).some(m=>typeof m[1]!=='number'||!isFinite(m[1])||Math.abs(m[1])>100)).map(x=>x.s.report)};
  });
  chk('every product has a sheet, and no sheet is without its product'+tag, sheets.without.length===0&&sheets.more.length===0, sheets);
  chk('every test says how many people were in it and that a dermatologist had a part'+tag, !sheets.people.length, sheets);
  chk('a visitor reads no laboratory and no report number'+tag, !sheets.labs.length&&!sheets.split.length&&!sheets.codes.length&&sheets.lab===0, sheets);
  chk('...plain words, no statistics, and no word a cosmetic may not use'+tag, !sheets.dull.length&&!sheets.claims.length, sheets);
  chk('every card can be looked up, and its figures are numbers'+tag, !sheets.untraced.length&&!sheets.figures.length, sheets);
  const said=await pg.evaluate(()=>[...document.querySelectorAll('.thumb')].filter(t=>{ const w=[...t.childNodes].map(n=>n.textContent.replace(/\s+/g,' ').trim()).filter(Boolean).join(' '); return !t.getAttribute('aria-label').startsWith(w); }).map(t=>t.dataset.name));
  chk('the name a card is given for a screen reader holds every word on it'+tag, !said.length, said);
  let shown=0, fits=0, order=0; const names=await pg.evaluate(()=>PRODUCTS.map(p=>p.name));
  for(const n of names){
    const r=await pg.evaluate(n=>{ openClin(n);
      const ing=document.querySelector('#cpanel .ingr'); const chips=[...document.querySelectorAll('#cpanel .ingr .se')].map(e=>e.textContent);
      const list=document.querySelector('#cpanel .ingr-list'); const lbl=document.querySelector('#cpanel .ingr-lbl');
      const panel=document.getElementById('cpanel');
      const before=ing&&ing.compareDocumentPosition(document.querySelector('#cpanel .study'))&Node.DOCUMENT_POSITION_FOLLOWING;
      const out={ok:!!ing&&chips.length>0&&list.textContent===INCI[n].inci&&lbl.textContent.includes(INCI[n].not),
        fits:list.scrollWidth<=panel.clientWidth, before:!!before,
        chipsIn:chips.filter(c=>!c.startsWith('☀️')).every(c=>INCI[n].inci.toUpperCase().includes(c.replace(/ [\d.]+%.*$/,'').toUpperCase())),
        uvOne:chips.filter(c=>c.startsWith('☀️')).length<=1,
        // levels are round: whole numbers from 10 up, halves from 1 up, one significant figure below
        round:chips.every(c=>{ const m=c.match(/([\d.]+)%/); if(!m) return true; const v=+m[1];
          return v>=10?Number.isInteger(v):v>=1?Number.isInteger(v*2):+v.toPrecision(1)===v; })};
      closeClin(); return out; }, n);
    if(r.ok&&r.chipsIn&&r.uvOne&&r.round) shown++; if(r.fits) fits++; if(r.before) order++;
    if(!(r.ok&&r.chipsIn&&r.uvOne&&r.round&&r.fits&&r.before)) console.log('    ', n, JSON.stringify(r));
  }
  chk('the sheet shows rounded actives (UV filters as one total) and the full INCI for all 22'+tag, shown===22, shown);
  chk('ingredients sit above the clinical studies'+tag, order===22, order);
  chk('the INCI list wraps inside the panel'+tag, fits===22, fits);
  await c.close();
}
await b.close(); srv.close();
console.log(bad?`\n${bad} FAILED`:'\nALL PASS'); process.exit(bad?1:0);
