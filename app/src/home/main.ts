/* The page itself: products, hero slides, series, gallery, reader, game ring, header, TV deck, clinical sheets, ranking, quiz, chat.
   Moved as it was from the inline script of index.html (lines 4267-7731 of the page before the move) into the
   Vite + TypeScript build. Behaviour is unchanged; types are added file by file from here. */
// @ts-nocheck
/* Sections an editor switched on in the portal (src/home/site.ts): the lists below are swapped for theirs. */
import { site, siteList, siteSheets } from './site';
import { placeOf } from './phone';
import { zoomImage } from './zoom';
import { openSpin, spinFrames } from './spin';
import { shadesOf, showShades } from './shades';
import { loadChunk } from './chunks';
/* Run by index.ts, in the page's order, once the editable sections are read (see index.ts). */
export default function run() {
/* Document pictures are ordinary files next to this page. A build that has
   to be self-contained — the Claude artifact, whose sandbox blocks every
   cross-origin request — drops a map of the same paths to data URIs in
   window.__DOCASSETS, and everything resolves through here. With no map,
   the path is used as it stands. */
const docAsset = u => (window.__DOCASSETS && window.__DOCASSETS[u]) || u;
/* Runs `f` once, when `el` is within a screen of being seen. A picture's own loading="lazy" starts up to three screens ahead on a phone. */
const whenNear = (el, f) => {
  if (!('IntersectionObserver' in window)) { f(); return; }
  const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); f(); } }, { rootMargin: '100% 0px' }); io.observe(el);
};

/* ============================================================
   DATA — real FACERINNA catalogue (from the Brand Intro deck)
   ============================================================ */
const PRODUCTS = [
  // Niacinamide Brightening
  {name:"2% Niacinamide Power Bright Cleanser", cat:"Niacinamide", active:"2% Niacinamide", img:"products/2-niacinamide-power-bright-cleanser.webp"},
  {name:"10% Niacinamide 3% TXA Bright Dark Spot Serum", cat:"Niacinamide", active:"10% Niacinamide · 3% TXA", img:"products/10-niacinamide-3-txa-bright-dark-spot-serum.webp", best:true},
  {name:"5% Niacinamide 1% TXA Bright Dark Spot Moisturizer", cat:"Niacinamide", active:"5% Niacinamide · 1% TXA", img:"products/5-niacinamide-1-txa-bright-dark-spot-moisturizer.webp"},
  {name:"Niacinamide Brightening Serum Sunscreen SPF50 PA++++", cat:"Niacinamide", active:"SPF50 PA++++ · 2% Niacinamide", img:"products/niacinamide-brightening-serum-sunscreen-spf50-pa.webp", best:true},
  // Salicylic Acid Acne
  {name:"Salicylic Acid Acne Gel Cleanser", cat:"Salicylic Acid", active:"0.5% Salicylic Acid · Centella", img:"products/salicylic-acid-acne-gel-cleanser.webp"},
  {name:"Salicylic Acid Acne Toner", cat:"Salicylic Acid", active:"0.5% Salicylic Acid", img:"products/salicylic-acid-acne-toner.webp"},
  {name:"2% Salicylic Acid Acne Serum", cat:"Salicylic Acid", active:"2% Salicylic Acid · Madecassoside", img:"products/2-salicylic-acid-acne-serum.webp"},
  {name:"Salicylic Acid Acne Moisturizer", cat:"Salicylic Acid", active:"0.5% Salicylic Acid · 2% Niacinamide", img:"products/salicylic-acid-acne-moisturizer.webp"},
  // Ceramide
  {name:"Low pH B5 Gel Cleanser", cat:"Ceramide", active:"pH 5.5 · B5 · Amino Acid", img:"products/low-ph-b5-gel-cleanser.webp", best:true},
  {name:"Ceramide B5 Balancing Toner", cat:"Ceramide", active:"Ceramide · B5 · Hyaluronic Acid", img:"products/ceramide-b5-balancing-toner.webp"},
  {name:"Ceramide B5 Balancing Moisturizer", cat:"Ceramide", active:"Ceramide · B5 · Squalane", best:true, img:"products/ceramide-b5-balancing-moisturizer.webp"},
  // Retinol
  {name:"Retinol Anti-Aging Serum", cat:"Retinol", active:"Retinol · MVE Technology", img:"products/retinol-anti-aging-serum.webp"},
  {name:"Retinol Anti-Aging Moisturizer", cat:"Retinol", active:"Retinol · Ceramide NP", img:"products/retinol-anti-aging-moisturizer.webp"},
  // B5 Barrier
  {name:"5% B5 Centella Calming Gel Cream", cat:"B5 Barrier", active:"5% B5 · CICA · Ectoin", img:"products/5-b5-centella-calming-gel-cream.webp"},
  {name:"5% B5 Niacinamide Bright Barrier Cream", cat:"B5 Barrier", active:"5% B5 · 2% Niacinamide · Squalane", img:"products/5-b5-niacinamide-bright-barrier-cream.webp"},
  {name:"5% B5 Intensive Barrier Cream", cat:"B5 Barrier", active:"5% B5 · Zinc PCA · Squalane", img:"products/5-b5-intensive-barrier-cream.webp"},
  // Gentle Cleanser
  {name:"Amino Acid pH-Balanced Cream Cleanser", cat:"Gentle Cleanse", active:"Amino Acid · B5 · Trehalose", img:"products/amino-acid-ph-balanced-cream-cleanser.webp"},
  // Sunscreen
  {name:"Acne Defense Matte Serum Sunscreen SPF50", cat:"Sunscreen", active:"SPF50 PA++++ · Centella · Bisabolol", img:"products/acne-defense-matte-serum-sunscreen-spf50.webp"},
  {name:"Physical Defense Barrier Serum Sunscreen SPF50", cat:"Sunscreen", active:"100% Mineral · AvoBrite™ · B5", img:"products/physical-defense-barrier-serum-sunscreen-spf50.webp"},
];
siteList(PRODUCTS, 'range', 'products', p => (p.name ? { ...p, best: p.best === true } : null));

const HEROES = [
  {rank:"01", name:"Niacinamide Brightening Serum Sunscreen SPF50 PA++++", tag:"Brightening Sunscreen · NPRA NOT250607035K", img:"products/niacinamide-brightening-serum-sunscreen-spf50-pa.webp",
   blurb:"Daily broad-spectrum UVA/UVB defence measured in-vivo at SPF 63.8 against a label claim of 50 (ISO 24444:2019) — with a documented 11.1% drop in melanin over 28 days on a sensitive-skin-screened panel. Five UV filters independently assayed; alcohol-free, fragrance-free, non-comedogenic.",
   chips:["SPF 63.8 in-vivo","2% Niacinamide + Bisabolol","5 UV filters · 13.71%"],
   benefits:["Melanin −11.1% @28d","Skin tone (ITA°) +12.5%","Sting tolerance +48.8%","33/33 zero reactions (SGS)"],
   kmsg:"Measured in vivo at 63.8 vs. a label claim of 50 — under ISO 24444:2019 — plus an 11% drop in melanin after 28 days."},
  {rank:"02", name:"2% Salicylic Acid Acne Serum", tag:"Targeted Acne Control · NPRA NOT260703065K", img:"products/2-salicylic-acid-acne-serum.webp",
   blurb:"Clinically proven, visibly transformative in 28 days: acne bump volume down 76.7%, with 70% of subjects graded cured or markedly effective (ISGA) — on a sensitive-skin-screened cohort. Zero reactions across two independent safety panels (SGS & EQUILAB).",
   chips:["2% Salicylic Acid","2% Niacinamide","Madecassoside"],
   benefits:["Bump volume −76.7% @28d","ISGA: 70% cured/markedly effective","Acne marks −24.9%","33/33 zero reactions ×2 panels"],
   kmsg:"76.7% fewer acne bumps and 70% graded cured or markedly effective by Day 28 — on a sensitive-skin-screened cohort."},
  {rank:"03", name:"Ceramide B5 Balancing Moisturizer", tag:"Barrier Repair · NPRA NOT251008925K", img:"products/ceramide-b5-balancing-moisturizer.webp",
   blurb:"Barrier repair and deep hydration with a non-animal safety package: hydration up 57.9% in 28 days (and +85.1% four hours after a single use), TEWL down 28.8%. Reviewed under dermatological control by Dr. H. Tian (SGS-CSTC), plus a zero-reaction 25-subject Equilab panel.",
   chips:["Panthenol (B5)","Ceramide","OECD 2-of-3 · EpiDerm/EpiOcular"],
   benefits:["Hydration +57.9% @28d","Single-use hydration +85.1% @4h","TEWL −28.8%","Sting tolerance +59.6%"],
   kmsg:"Reviewed under dermatological control by Dr. H. Tian (SGS-CSTC), plus zero positive reactions on an independent 25-subject panel — a 58% hydration jump after 28 days."},
  {rank:"04", name:"5% B5 Centella Calming Gel Cream", tag:"Soothing Care · NPRA NOT260105619K", img:"products/5-b5-centella-calming-gel-cream.webp",
   blurb:"Powered by SymCalmin® — a patented anti-redness active — with measurable calm within minutes: redness down 18.1% one hour after a single application, papule volume down 47.1% by day 7. Two independent safety panels (Bureau Veritas 31 + Equilab 25), both clean.",
   chips:["5% B5 + Cica","SymCalmin®","Allantoin"],
   benefits:["Redness −18.1% @1h","Papule volume −47.1% @7d","TEWL −24.4% @7d","0% irritation · 56 subjects"],
   kmsg:"SymCalmin-powered calm within minutes — redness down 18% in just 1 hour — backed by zero irritation across 56 subjects from two independent labs."},
];
siteList(HEROES, 'heroes', 'products', h => (h.name ? { chips: [], benefits: [], ...h } : null));

/* ============================================================
   HERO SLIDESHOW
   Vanilla port of the slideshow component: stacked slides that cross-fade,
   two lines of overlay type, an arrow either side, a zero-padded counter.

   Nothing here invents content. Slide 01 is the key visual that was already
   in the hero, left exactly as it was — same file, same contain-and-mask
   treatment, and no overlay type, because its headline is printed inside the
   artwork and a second copy on top would only fight it. Slides 02–07 are
   finished banners listed in SLIDE_OVERRIDES; an entry without a picture
   falls back to the hero product in the same place, its name split across
   the component's two lines with its category line underneath.

   Added for the booth: the deck advances on its own every 7 seconds, because
   nobody walks up to an unattended TV to press an arrow. Any interaction
   stops it for a while. Swipe works. Arrow keys are deliberately NOT bound —
   presentation mode already owns them page-wide.
   ============================================================ */
(function(){
  /* ══ REPLACE THE SLIDE 02–07 PICTURES HERE ═══════════════════════════
     One slot per slide, in order. Fill in only what you want to
     change and leave the rest as '' — an empty field keeps what is there
     now (the hero product's own render, name and category line).

       img   a file name sitting next to this page ("slide2.jpg"), or a
             full https:// address. '' keeps the product render.
       fit   'cover'   fills the whole slide, cropped — use for photos.
             'contain' (the default) shows the picture whole on the brand
                       gradient — use for packshots and artwork.
             'cover' also switches the caption to white on a dark scrim so
             it stays readable over a photograph.
       line1 the big first line.  line2  the big second line.
       sub   the small line underneath.

     Slide 01 is the key visual in the markup above; to change that one,
     replace hero-banner.webp (and the 1100px copy) or edit its <img src>.
     ═══════════════════════════════════════════════════════════════════ */
  const SLIDE_OVERRIDES = [
    {img:'docs/slide-2.webp', bare:true, alt:'360 Skin Hub clinic partnership'},      // slide 02
    {img:'docs/slide-3.webp', bare:true, alt:'Ceramide B5 Balancing Line'},           // slide 03
    {img:'docs/slide-4.webp', bare:true, alt:'Salicylic Acid Acne Line'},             // slide 04
    {img:'docs/slide-5.webp', bare:true, alt:'Niacinamide Bright Dark Spot Line'},    // slide 05
    {img:'docs/slide-6.webp', bare:true, alt:'5% B5 Barrier Cream Line'},             // slide 06
    {img:'docs/slide-7.webp', bare:true, alt:'SPF50 Serum Sunscreen Line'}            // slide 07
  ];

  const show=document.getElementById('heroShow');
  if(!show || typeof HEROES==='undefined') return;
  const counter=document.getElementById('heroCount');

  /* Slides saved in the portal: the first takes slide 01's place, the rest replace the banners above. */
  const HERO=site('hero'), saved=Array.isArray(HERO.slides)?HERO.slides.filter(s=>s.img&&s.off!==true):[];
  const kv=show.querySelector('.slide.active img.hero-kv-img');
  if(saved.length){
    if(kv){ kv.removeAttribute('srcset'); kv.src=saved[0].img; kv.alt=saved[0].alt||''; }
    SLIDE_OVERRIDES.splice(0, SLIDE_OVERRIDES.length, ...saved.slice(1).map(s=>({img:s.img, alt:s.alt||s.title||'',
      line1:s.title||'', line2:'', sub:s.caption||'', bare:!s.title, fit:HERO.fit==='cover'?'cover':undefined})));
  }
  /* The orbit hero (src/home/islands.tsx) shows the same slides; this slideshow then only keeps slide 01
     on screen until the orbit is up. */
  /* the page's own slides have a copy 1000 pixels wide for a phone; one chosen in the portal is used as it is */
  const small=matchMedia('(max-width: 640px)').matches, onPhone=u=>small?u.replace(/^(docs\/slide-[2-7])\.webp$/,'$1-1000.webp'):u;
  window.__FX_HERO_SLIDES=[
    {src:saved.length?saved[0].img:(kv?kv.currentSrc||(small?'hero-banner-1100.webp':kv.getAttribute('src')):''), alt:saved.length?(saved[0].alt||''):(kv?kv.alt:''), title:saved[0]&&saved[0].title||'', caption:saved[0]&&saved[0].caption||'', tags:saved[0]&&saved[0].tags||[]},
    ...SLIDE_OVERRIDES.map((o,i)=>{ const h=HEROES[i]||{}; const sv=saved[i+1]||{};
      return {src:docAsset(onPhone(o.img||h.img||'')), alt:o.alt||h.name||'', title:sv.title||'', caption:sv.caption||'', tags:sv.tags||[]}; }),
  ];
  if((HERO.style||'orbit')==='orbit') return;

  // Split a product name across the component's two lines at the word
  // boundary nearest the middle, so neither line is left with one orphan.
  function twoLines(name){
    const w=name.split(' ');
    if(w.length<2) return [name,''];
    let best=1, bestGap=Infinity;
    const mid=name.length/2;
    let run=0;
    for(let i=0;i<w.length-1;i++){
      run+=w[i].length+1;
      const gap=Math.abs(run-mid);
      if(gap<bestGap){ bestGap=gap; best=i+1; }
    }
    return [w.slice(0,best).join(' '), w.slice(best).join(' ')];
  }

  const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;')
    .replace(/>/g,'&gt;').replace(/"/g,'&quot;');

  /* one slide per entry above; an entry with no picture of its own falls
     back to the hero product in the same place */
  SLIDE_OVERRIDES.forEach(function(o,i){
    const h=HEROES[i]||{name:o.alt||'',tag:'',img:''};
    const auto=twoLines(h.name);
    const l1=o.line1||auto[0], l2=o.line2||auto[1], sub=o.sub||h.tag;
    const img=docAsset(o.img||h.img);
    const cover=(o.fit==='cover');
    const el=document.createElement('div');
    el.className='slide'+(cover?' cover':'');
    // 'cover' is the component's own treatment: the picture fills the slide
    // as a background and the caption sits on a scrim over it.
    /* bare:true is finished artwork — a key visual that already carries its
       own type — so it fills the stage like slide 01 and gets no caption
       laid over the top of it. */
    const bare = o.bare===true;
    el.innerHTML=(cover
        ? '<div class="slide-fill"></div>'+
          '<span class="slide-scrim"></span>'
        : bare
          ? '<div class="hero-frame"><img class="hero-kv-img" src="'+esc(img)+'" alt="'+esc(o.alt||h.name)+'" loading="lazy"></div>'
          : '<div class="slide-kv"><img src="'+esc(img)+'" alt="'+esc(l1+' '+l2)+'" loading="lazy"></div>')+
      (bare ? '' :
      '<div class="slide-text"><span>'+esc(l1)+'</span><span>'+esc(l2)+'</span>'+
      '<span class="slide-sub">'+esc(sub)+'</span></div>');
    /* set as a style property, never written into the markup: a picture address cannot become an attribute */
    if(cover){ const fillEl=el.querySelector('.slide-fill'); if(fillEl) fillEl.style.backgroundImage='url("'+String(img).replace(/["\\\n\r]/g,c=>encodeURIComponent(c))+'")'; }
    show.insertBefore(el, document.getElementById('heroPrev'));
  });

  const slides=[].slice.call(show.querySelectorAll('.slide'));
  const n=slides.length;
  let current=0, timer=null, resume=null;
  const pad=v=>(v<10?'0':'')+v;

  function render(){
    for(let i=0;i<n;i++) slides[i].classList.toggle('active', i===current);
    if(counter) counter.textContent=pad(current+1)+' / '+pad(n);
  }
  const next=()=>{ current=(current+1)%n; render(); };
  const prev=()=>{ current=(current-1+n)%n; render(); };
  render();

  const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
  function play(){ if(!reduce && n>1 && timer===null) timer=setInterval(next, (HERO.interval||7)*1000); }
  function pause(){ if(timer!==null){ clearInterval(timer); timer=null; } }
  // A visitor who touched the deck gets to keep it where they left it, but an
  // abandoned booth screen must not stay parked on one slide for the day.
  function hold(){ pause(); clearTimeout(resume);
    resume=setTimeout(function(){ resume=null; play(); }, 20000); }
  /* mouseleave used to call play() straight, which handed the deck back to
     the timer the instant the pointer left -- so a visitor who pressed the
     arrow, then moved the mouse away to read the slide, watched it advance
     seven seconds later anyway. The hold above promises them the slide for
     twenty seconds; this is what keeps that promise. An outstanding resume
     timer IS the hold, so its presence is the test. */
  function playUnlessHeld(){ if(resume===null) play(); }

  document.getElementById('heroNext').addEventListener('click', function(){ next(); hold(); });
  document.getElementById('heroPrev').addEventListener('click', function(){ prev(); hold(); });
  show.addEventListener('mouseenter', pause);
  show.addEventListener('mouseleave', playUnlessHeld);
  document.addEventListener('visibilitychange', function(){
    if(document.visibilityState==='visible') playUnlessHeld(); else pause();
  });

  let sx=null, sy=null;
  show.addEventListener('pointerdown', function(e){ sx=e.clientX; sy=e.clientY; });
  show.addEventListener('pointerup', function(e){
    if(sx===null) return;
    const dx=e.clientX-sx, dy=e.clientY-sy;
    sx=null;
    if(Math.abs(dx)>44 && Math.abs(dx)>Math.abs(dy)){ (dx<0?next:prev)(); hold(); }
  });
  show.addEventListener('pointercancel', function(){ sx=null; });
  /* -webkit-user-drag covers Blink and WebKit; this covers the rest */
  show.addEventListener('dragstart', function(e){ e.preventDefault(); });

  play();
})();

const QUESTIONS = [
  {q:"FACERINNA's Bright Dark Spot Serum pairs 10% niacinamide with which active, known for reducing melanin transfer to fade dark spots?",
   sub:"It's also used by dermatologists for melasma.",
   opts:["Tranexamic acid (TXA)","Glycolic acid","Benzoyl peroxide","Hyaluronic acid"], a:0,
   why:"Tranexamic acid (TXA) interrupts the plasmin pathway, reducing melanin transfer — pairing with niacinamide to target hyperpigmentation and post-acne marks."},
  {q:"The Low pH B5 Gel Cleanser sits at pH ~5.5. Why does that matter for the skin barrier?",
   sub:"Think about the acid mantle.",
   opts:["It exfoliates more aggressively","It respects the skin's acid mantle & barrier","It boosts fragrance","It adds SPF"], a:1,
   why:"Healthy skin sits around pH 4.7–5.5. Cleansing near that range helps preserve the acid mantle and barrier lipids — key for sensitive or compromised skin."},
  {q:"FACERINNA's Serum Sunscreen is SPF 50 PA++++. What does 'PA++++' primarily grade?",
   sub:"Two different parts of the spectrum.",
   opts:["Water resistance","Highest UVA protection grade","Vitamin content","Fragrance level"], a:1,
   why:"SPF grades UVB; the PA system (up to ++++) grades UVA protection — critical for pigmentation and photo-ageing in high-UV Southeast Asia."},
  {q:"Which FACERINNA series is built on a patented Pure Ceramide to restore the barrier?",
   sub:"Naturally occurring barrier lipids.",
   opts:["Retinol Series","Ceramide Series","Salicylic Acid Series","Vitamin-C Series"], a:1,
   why:"The Ceramide Series uses FACERINNA's patented Pure Ceramide with B5 and hyaluronic acid to strengthen and repair the skin's natural moisture barrier."},
  {q:"In FACERINNA's 14-day VISIA study, the Retinol Anti-Aging Serum visibly reduced which two signs?",
   sub:"Shown in the evidence section above.",
   opts:["Redness & under-eye wrinkles","Oiliness & pore count only","Sunburn & freckles","Nothing measurable"], a:0,
   why:"VISIA imaging at day 14 showed visibly reduced redness and reduced wrinkles under the eyes for the Retinol Anti-Aging Serum."},
];

/* ============================================================
   RENDER
   ============================================================ */
const SERIES = [
  {key:"Niacinamide",     desc:"Dark spots, dullness &amp; uneven tone",        accent:"#4898D8"},
  {key:"Salicylic Acid",  desc:"Breakouts, blemishes &amp; oil control",        accent:"#12A79B"},
  {key:"Ceramide",        desc:"Barrier repair &amp; everyday hydration",       accent:"#3FA7D6"},
  {key:"Retinol",         desc:"Fine lines, texture &amp; renewal",             accent:"#B4557C"},
  {key:"B5 Barrier",      desc:"Soothing comfort for sensitive skin",           accent:"#C9A24B"},
  {key:"Gentle Cleanse",  desc:"Daily pH-balanced cleansing",                   accent:"#7C9CC2"},
  {key:"Sunscreen",       desc:"Daily broad-spectrum UV defence",               accent:"#E8A13B"},
];
siteList(SERIES, 'range', 'series', x => (x.key ? { ...x, accent: x.accent || '#4898D8' } : null));
/* the line over the heading counts the series and the products there are, also in the words an editor wrote */
{
  const line=document.querySelector('[data-site="range.eyebrow"]');
  if(line) line.textContent=line.textContent.replace(/\d+(?=\s+(?:Series|Siri)\b)/i, SERIES.length).replace(/\d+(?=\s+(?:Products?|Produk)\b)/i, PRODUCTS.length);
}
function thumbHTML(p, accent){
  return `<div class="thumb" tabindex="0" role="button" aria-label="${p.name} — view clinical data" data-name="${p.name}" style="--accent:${accent}">
    ${p.best?'<span class="tag-best">BEST-SELLER</span>':''}${spinFrames(p.spin).length?'<span class="tag-spin" aria-hidden="true">360°</span>':''}
    ${shadesOf(p).length?`<span class="tag-spin tag-shades" aria-hidden="true">${shadesOf(p).length} shades</span>`:''}
    <div class="art"><img src="${p.img}" alt="${p.name}" loading="lazy"></div>
    <h3>${p.name}</h3>
    <div class="active">${p.active}</div>
  </div>`;
}
/* Each series is its own <section> sitting after #range, so presentation mode
   gets one slide per series instead of a single grid running many screens
   deep. In normal flow they stack with no section padding, which reads
   exactly as the one continuous list it was before. */
{
  const frag = document.createDocumentFragment();
  SERIES.forEach(s=>{
    const items = PRODUCTS.filter(p=>p.cat===s.key);
    const sec = document.createElement('section');
    sec.className = 'series-slide';
    /* the range taken off the page in the portal takes its series with it */
    if(site('range').hidden===true || site('range').hideGrid===true) sec.hidden=true;
    sec.dataset.series = s.key;
    sec.innerHTML = `<div class="wrap">
      <div class="series-group" data-series="${s.key}" style="--accent:${s.accent}">
        <div class="series-head">
          <span class="sdot"></span>
          <h3>${s.key}</h3>
          <span class="scount">${items.length} ${items.length===1?'product':'products'}</span>
        </div>
        <p class="series-desc">${s.desc}</p>
        <div class="thumb-grid" style="--cols:${items.length}">${items.map(p=>thumbHTML(p,s.accent)).join('')}</div>
      </div></div>`;
    frag.appendChild(sec);
  });
  document.getElementById('range').after(frag);
}

const rangeFilters = document.getElementById('rangeFilters');
const filterChips = [{key:'all',label:'All series',accent:'var(--brand)'}, ...SERIES.map(s=>({key:s.key,label:s.key,accent:s.accent}))];
rangeFilters.innerHTML = filterChips.map((c,i)=>{
  const count = c.key==='all' ? PRODUCTS.length : PRODUCTS.filter(p=>p.cat===c.key).length;
  return `<button class="rf-chip" role="tab" aria-pressed="${i===0}" data-filter="${c.key}" style="--accent:${c.accent}">
    <span class="rf-dot"></span>${c.label} <span class="rf-n">${count}</span>
  </button>`;
}).join('');
rangeFilters.addEventListener('click', e=>{
  const btn = e.target.closest('.rf-chip');
  if(!btn) return;
  rangeFilters.querySelectorAll('.rf-chip').forEach(b=>b.setAttribute('aria-pressed', b===btn));
  /* Each series has its own slide now, so the chips navigate the deck rather
     than hiding rows: pick a series and you are taken to that series' slide,
     in the deck or by scrolling the normal page. "All series" goes back to
     the shelf. The pressed chip is kept in step by the deck itself. */
  const key = btn.dataset.filter;
  const target = key==='all'
    ? document.getElementById('range')
    : document.querySelector('.series-slide[data-series="'+(window.CSS&&CSS.escape?CSS.escape(key):key)+'"]');
  if(target) dispatchEvent(new CustomEvent('facerinna:goto',{detail:{el:target}}));
  // and bring the coverflow to that series' first product
  if(key!=='all') dispatchEvent(new CustomEvent('facerinna:cfseries',{detail:key}));
});

document.addEventListener('click', e=>{
  const t = e.target.closest('.thumb');
  if(t) openClin(t.dataset.name);
});
document.addEventListener('keydown', e=>{
  const t = e.target.closest('.thumb');
  if(t && (e.key==='Enter'||e.key===' ')){ e.preventDefault(); openClin(t.dataset.name); }
});

document.getElementById('heroProducts').innerHTML = HEROES.map(h=>`
  <div class="hero-prod reveal" tabindex="0" role="group" aria-label="${h.name} — hover or tap for details">
    <div class="hp-visual">
      <span class="hp-rank">${h.rank}</span>
      <img src="${h.img}" alt="${h.name}">
    </div>
    <div class="hp-drawer">
      <div class="hp-drag"></div>
      <div class="hp-peek">
        <div class="sub">${h.tag}</div>
        <h3>${h.name}</h3>
      </div>
      <div class="hp-body">
        <p>${h.blurb}</p>
        <div class="chips">${h.chips.map(c=>`<span class="chip">${c}</span>`).join('')}</div>
        <div class="hp-benefits">
          ${h.benefits.map(b=>`<div><svg class="tick" width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M20 6L9 17l-5-5" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>${b}</div>`).join('')}
        </div>
        ${h.kmsg?`<blockquote class="kmsg">“${h.kmsg}”</blockquote>`:''}
      </div>
    </div>
  </div>`).join('');
document.querySelectorAll('.hero-prod').forEach(card=>{
  card.addEventListener('click', e=>{
    if(e.target.closest('a,button')) return;
    card.classList.toggle('open');
  });
  card.addEventListener('keydown', e=>{
    if(e.key==='Enter'||e.key===' '){ e.preventDefault(); card.classList.toggle('open'); }
  });
  /* Opening a card makes the slide taller and closing it makes it shorter
     again; in the deck both directions need the scale re-solved, and the
     drawer's own transition says when the height has settled. Hover opens the
     same drawer on a mouse, and fires the same event. */
  card.addEventListener('transitionend', e=>{
    if(e.propertyName==='max-height' && window.__deck) window.__deck.refit();
  });
});

/* The drawer peek was a fixed 82px, sized for a one-line product name. Under
   Fraunces the longest name wraps to two lines, and four-across it wraps to
   four, so the height is measured instead: every card reserves as many title
   lines as the longest name needs, and the peek is the tallest closed drawer.
   That keeps the four peeks level with each other and stops any of them being
   clipped, whatever the column count or the deck's scale.
   The peek is computed from the drawer's own parts rather than its height, so
   an open (or hovered) card does not read as a taller peek. It cannot feed
   back into the deck's scale: min-height on the card sets the slide's height,
   the drawer only rides inside it. */
function sizeHeroPeek(){
  const g=document.getElementById('heroProducts');
  const cards=g?[...g.querySelectorAll('.hero-prod')]:[];
  if(!cards.length) return;
  g.style.setProperty('--title-lines','1');
  g.style.setProperty('--sub-lines','1');
  const rows=(sel)=>{
    let n=1;
    cards.forEach(c=>{
      const e=c.querySelector(sel);
      const lh=parseFloat(getComputedStyle(e).lineHeight)||1;
      n=Math.max(n, Math.round(e.scrollHeight/lh));
    });
    return n;
  };
  g.style.setProperty('--title-lines', String(rows('.hp-peek h3')));
  g.style.setProperty('--sub-lines', String(rows('.hp-peek .sub')));
  let peek=0;
  cards.forEach(c=>{
    const d=c.querySelector('.hp-drawer'), dg=c.querySelector('.hp-drag'),
          pk=c.querySelector('.hp-peek'), ds=getComputedStyle(d);
    peek=Math.max(peek, parseFloat(ds.paddingTop)+parseFloat(ds.paddingBottom)
      +dg.offsetHeight+parseFloat(getComputedStyle(dg).marginBottom)+pk.offsetHeight);
  });
  if(peek>0) g.style.setProperty('--peek', Math.ceil(peek)+'px');
  /* scrollHeight ignores the collapsed max-height, so the open height can be
     read while every card is still shut */
  let body=0;
  cards.forEach(c=>{ body=Math.max(body, c.querySelector('.hp-body').scrollHeight); });
  if(body>0) g.style.setProperty('--body-max', Math.ceil(body)+'px');
}
window.__heroPeek=sizeHeroPeek;
sizeHeroPeek();
addEventListener('resize', sizeHeroPeek);

/* ============================================================
   BEFORE / AFTER SLIDER
   ============================================================ */
(function(){
  const ba=document.getElementById('ba'), top=document.getElementById('baTop'), handle=document.getElementById('baHandle');
  if(!ba) return;
  let dragging=false, demo=0, demoed=false;
  function setPct(p){p=Math.max(0,Math.min(100,p));top.style.width=p+'%';handle.style.left=p+'%';}
  function fromEvent(e){
    const r=ba.getBoundingClientRect();
    const x=(e.touches?e.touches[0].clientX:e.clientX)-r.left;
    setPct(x/r.width*100);
  }
  ba.addEventListener('pointerdown',e=>{demoed=true;clearInterval(demo);dragging=true;ba.setPointerCapture(e.pointerId);fromEvent(e);});
  ba.addEventListener('pointermove',e=>{if(dragging)fromEvent(e);});
  ba.addEventListener('pointerup',()=>dragging=false);
  ba.addEventListener('pointercancel',()=>dragging=false);
  // gentle auto-demo on first reveal: it stops for good the moment somebody takes the slider, and is not played for less motion
  if(matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const io=new IntersectionObserver(es=>es.forEach(e=>{
    if(e.isIntersecting && !demoed){demoed=true;
      let p=50,dir=-1,steps=0;
      demo=setInterval(()=>{p+=dir*2.2;if(p<=30||p>=68)dir*=-1;setPct(p);if(++steps>28){clearInterval(demo);setPct(50);}},28);
      io.disconnect();}
  }),{threshold:.5});
  io.observe(ba);
})();


/* ══ THE GALLERY'S DOCUMENTS ═════════════════════════════════════════
   One entry per card, in fan order. Each needs:
     name  the title printed on the card
     meta  the small line under it
     cover the first-page picture: a file name or a full https:// address.
           Left "" on a built-in document, whose picture is embedded in
           gallery-covers.ts under its url and put on the card once the
           page is up (see the fan below)
     url   the PDF the card opens
   Add an entry and the fan re-spaces itself; past seven cards it starts
   paging with the arrows and dots.
   ═══════════════════════════════════════════════════════════════════ */
const GALLERY_DOCS = [
  {name:"Medical Detailing Aid",
   meta:"HCP only · 8 pages",
   url:"medical-detailing-aid.pdf",
   pages:8, pagePath:"docs/detailing-", read:"book",
   cover:""},
  {name:"Dermatology Meets Skincare",
   meta:"Brand booklet · 41 pages",
   url:"facerinna-booklet.pdf",
   pages:41, pagePath:"docs/booklet-", read:"book",
   cover:""},
  {name:"Clinic Partnership Brochure",
   meta:"Three-fold · 3 panels",
   url:"clinic-partnership-brochure.pdf",
   /* A brochure has no spine, so it opens in the pager rather than the
      bound-book view: the whole folded sheet, or one panel at a time. The
      card shows the front panel; the reader opens the piece whole. These
      are the same assets the Clinic Activation section already ships, so
      putting it in the gallery too downloads nothing new. */
   read:"brochure",
   sheets:["docs/bro-sheet-out.webp"].map(docAsset),
   panels:["docs/bro-out-1.webp","docs/bro-out-2.webp","docs/bro-out-3.webp"].map(docAsset),
   cover:""},
  {name:"360 Skin Hub Product Leaflet",
   meta:"HCP only · three-fold · 6 panels",
   url:"skin-hub-product-leaflet.pdf",
   read:"brochure",
   sheets:["docs/lea-sheet-out.webp","docs/lea-sheet-in.webp"].map(docAsset),
   panels:["docs/lea-out-1.webp","docs/lea-out-2.webp","docs/lea-out-3.webp",
           "docs/lea-in-1.webp","docs/lea-in-2.webp","docs/lea-in-3.webp"].map(docAsset),
   cover:""},
  {name:"Journal Cover Letter",
   meta:"J. Cosmetic Dermatology · 2 pages",
   url:"cover-letter-jcd.pdf",
   pages:2, pagePath:"docs/coverletter-", read:"page",
   cover:""},
  {name:"Clinical Study Abstract",
   meta:"Randomised controlled trial · 1 page",
   url:"research-abstract.pdf",
   pages:1, pagePath:"docs/abstract-", read:"page",
   cover:""}
];
{ /* a saved document with the address of a built-in one keeps that one's page-turning view and cover */
  const own = GALLERY_DOCS.slice();
  siteList(GALLERY_DOCS, 'gallery', 'docs', d => {
    const o = own.find(x => x.url === d.url);
    if (o) return { ...o, name: d.name || o.name, meta: d.meta || o.meta, cover: d.cover || o.cover };
    return d.url ? { name: d.name || 'Document', meta: d.meta || '', url: d.url, cover: d.cover || 'hero-banner-1100.webp' } : null;
  });
}

/* ============================================================
   DOCUMENT GALLERY — card fan
   Vanilla port of the card-fan component. Its geometry table, its
   MAX_VISIBLE/HALF paging, its hover push-apart and its entry/exit
   directions are all kept; GSAP is replaced by CSS transitions, because
   this page is one self-contained file with no bundler and every property
   the fan animates is compositor-only anyway.

   Two fixes to the component's small-fan maths. It centres a short fan on
   `totalCards >> 1`, which is off-centre for any even count — two cards
   come out as one upright and one tilted left rather than a symmetric
   pair. And it spreads whatever it has across the full ±30rem meant for
   seven cards, so a short fan tears open with a hole in the middle.
   Both go away by placing n cards on the *middle* n slots of the same
   seven-slot table and reading fractional positions off it, which keeps
   the component's own spacing at every count.
   ============================================================ */
(function(){
  const layout=document.getElementById('fanLayout');
  if(!layout || typeof GALLERY_DOCS==='undefined' || !GALLERY_DOCS.length) return;

  /* A phone gets the cards as a grid instead of a fan -- see .fan-list.
     Everything below still runs: the cards, the flipbook, the paging state.
     Only the placing is skipped, so turning a tablet sideways across the
     breakpoint puts the fan back with nothing to rebuild. */
  const LISTQ=matchMedia('(max-width:640px)');
  const listing=()=>LISTQ.matches;

  const MAX_VISIBLE=7, HALF=3;
  const FAN_POSITIONS=[
    {rot:-21, scale:0.7756, x:-30, y:7.3, zIndex:1},
    {rot:-14, scale:0.8498, x:-22, y:4.0, zIndex:2},
    {rot:-7,  scale:0.9346, x:-11, y:1.3, zIndex:3},
    {rot:0,   scale:1.0,    x:0,   y:0.0, zIndex:10},
    {rot:7,   scale:0.9346, x:11,  y:1.3, zIndex:3},
    {rot:14,  scale:0.8498, x:22,  y:4.0, zIndex:2},
    {rot:21,  scale:0.7756, x:30,  y:7.3, zIndex:1}
  ];

  function responsiveMultiplier(w){
    if(w<480) return 0.28;
    if(w<640) return 0.38;
    if(w<768) return 0.5;
    if(w<1024) return 0.75;
    return 1.0;
  }
  function heightMultiplier(w){
    let ideal;
    if(w<480) ideal=22*16; else if(w<640) ideal=26*16;
    else if(w<768) ideal=28*16; else if(w<1024) ideal=34*16; else ideal=38*16;
    const available=innerHeight*0.7;
    return available>=ideal ? 1 : available/ideal;
  }

  const docs=GALLERY_DOCS;
  const total=docs.length;
  const needsPaging=total>MAX_VISIBLE;
  const slotCount=needsPaging?MAX_VISIBLE:total;

  /* A short fan is spread across the whole seven-slot table rather than
     crowded onto its middle slots, so three cards read as a fan and not as
     a stack. The cap stops two cards from flying out to the extreme slots,
     where neither would be upright. Fractional positions are read by
     interpolating between the two slots they fall between. */
  const SPACING = slotCount>1 ? Math.min(2.2, 6/(slotCount-1)) : 0;
  function config(slot){
    const pos = HALF + (slot - (slotCount-1)/2) * SPACING;
    const lo=Math.max(0,Math.min(6,Math.floor(pos)));
    const hi=Math.max(0,Math.min(6,Math.ceil(pos)));
    const t=pos-Math.floor(pos);
    const a=FAN_POSITIONS[lo], b=FAN_POSITIONS[hi];
    const mix=(k)=>a[k]+(b[k]-a[k])*t;
    return {rot:mix('rot'), scale:mix('scale'), x:mix('x'), y:mix('y'),
            zIndex:10-Math.round(Math.abs(pos-HALF))};
  }

  // ---- build the cards
  const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;')
    .replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const cards=docs.map(function(d,i){
    const el=document.createElement('a');
    el.className='fan-card';
    /* The href stays a real link to the PDF, so the card is still
       keyboard-reachable, still shows its destination on hover and still
       works if the reader fails to load — but a plain click opens the
       flipbook instead, and only a modified click falls through to the
       file. */
    el.href=d.url; el.target='_blank'; el.rel='noopener';
    el.setAttribute('aria-label', d.name+' — leaf through it');
    el.addEventListener('click', function(e){
      if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||e.button!==0) return;
      /* a document added from the portal has only its PDF: the link opens it */
      if(!window.__openBook || (!d.pages && !(d.sheets && d.sheets.length))) return;
      e.preventDefault();
      window.__openBook(d);
    });
    /* a built-in document's picture comes from gallery-covers.ts, below */
    el.innerHTML=(d.cover?'<img src="'+esc(d.cover)+'" alt="First page of '+esc(d.name)+'" loading="lazy">':'<img alt="" loading="lazy">')+
      '<span class="fan-open">PDF</span>'+
      '<div class="fan-cap"><b>'+esc(d.name)+'</b><i>'+esc(d.meta)+'</i></div>';
    layout.appendChild(el);
    return el;
  });

  /* The built-in documents' first pages are embedded pictures, most of the weight of the page's script,
     so they are a file of their own (gallery-covers.ts): asked for when the gallery comes near, and put on their cards when they arrive. Somebody who
     never scrolls that far does not pay for them; for a booth without a connection the service worker keeps them. */
  if(docs.some(d=>!d.cover)){
    let asked=false, near=null;
    const fill=function(){
      if(asked) return; asked=true;
      loadChunk('covers').then(function(M){
        const C=M.default;
        if(near) near.disconnect();
        cards.forEach(function(el,i){
          const d=docs[i]; if(d.cover || !C[d.url]) return;
          d.cover=C[d.url];
          const img=el.querySelector('img'); img.src=d.cover; img.alt='First page of '+d.name;
        });
      }).catch(function(e){ asked=false; console.warn('gallery covers not loaded', e); });
    };
    if('IntersectionObserver' in window){
      near=new IntersectionObserver(function(es){ if(es.some(e=>e.isIntersecting)) fill(); },{rootMargin:'100% 0px'});
      near.observe(layout);
    }
    else if(document.readyState==='complete') fill(); else addEventListener('load', fill, {once:true});
  }

  const ctl=document.getElementById('fanCtl');
  const dotsBox=document.getElementById('fanDots');
  let dots=[];
  if(needsPaging){
    ctl.hidden=false;
    dots=docs.map(function(){ const s=document.createElement('span');
      dotsBox.appendChild(s); return s; });
  }

  let centerIndex=needsPaging?HALF:(total>>1);
  let hovered=null, entered=false, prevVisible=new Set();

  function visibleMap(center){
    const map=new Map();
    if(!needsPaging){ cards.forEach((_,i)=>map.set(i,i)); return map; }
    for(let slot=0;slot<MAX_VISIBLE;slot++)
      map.set((((center+slot-HALF)%total)+total)%total, slot);
    return map;
  }

  function place(el,x,y,rot,scale,z,opacity){
    el.style.transform='translate3d('+x.toFixed(2)+'rem,calc('+y.toFixed(2)+'rem + var(--fan-shift,0px)),0) '+
      'rotate('+rot.toFixed(2)+'deg) scale('+scale.toFixed(4)+')';
    el.style.zIndex=String(z);
    el.style.opacity=String(opacity);
  }

  /* The multiplier stepped 0.75 -> 1.0 at exactly 1024px, so the narrowest
     desktop got the widest fan: at 1024 the outer cards ran past both edges of
     the window and sat under the two corner buttons. Working the reach out
     from the slot table under-reads it, because rotation and scale both change
     what a card actually covers, so the fan is dealt once and then measured.
     The one correction that follows is exact: a card's offset from the fan's
     centre is linear in the multiplier, so scaling it by the worst card's
     slack brings every card inside the same 92px gutter the deck keeps
     everywhere else. Both renders happen in the same task, so the wide pass is
     never painted. Past about 1100px nothing binds and the fan is untouched. */
  const GUTTER=92;
  let spreadFit=1;

  function probe(v){
    layout.style.setProperty('--fan-shift','0px');
    spreadFit=v; render(null);
    const box=layout.getBoundingClientRect();
    const out=cards.map(function(el){
      if(el.getAttribute('aria-hidden')==='true') return null;
      const r=el.getBoundingClientRect();
      if(!r.width) return null;
      return {off:(r.left+r.width/2)-(box.left+box.width/2), w:r.width};
    });
    out.mid=box.left+box.width/2;
    return out;
  }

  /* The cards pivot at 50% 118%, below themselves, so a card's centre is not
     where its offset alone would put it: the tilt and the shrink each shift it
     sideways by an amount that has nothing to do with the spread. Two probes
     separate the two — the part that moves with the multiplier and the part
     that does not — and the answer that follows is exact rather than close.
     Both probes and the final placing happen in one task with transitions off,
     so none of it reaches the screen. */
  /* A measurement taken while the fan is off the screen is meaningless: in the
     horizontal deck the slides sit side by side, so the gallery's box can be a
     whole screen to the right when the deck re-fits. Measured there, the room
     to the window's edge comes out tiny and the spread collapses — which is
     exactly what the fan did in horizontal full screen, 203px of card on card
     at 1920. Off the screen, the last answer stands. */
  /* Two different questions used to be one function. Measuring this fan needs
     only a box with a size. The rest -- is it horizontally centred, is 80% of
     it seen -- is the deck asking "is this the slide on screen", which matters
     when slides sit side by side and one is still sliding into place. Off the
     deck those same tests only mean "the visitor has not scrolled down here
     yet", and refusing to measure then is what let the fan deal itself
     un-fitted: leaving the deck runs render(), calibrate() bailed, and the
     outer card landed 98px past the right edge of a 320px phone. */
  function measurable(){
    const r=layout.getBoundingClientRect();
    return !!(r.width && r.height);
  }

  function onScreen(){
    const r=layout.getBoundingClientRect();
    if(!r.width || !r.height) return false;
    const mid=r.left+r.width/2;
    if(mid<0 || mid>innerWidth) return false;      // the slide is not the one on screen
    if(r.bottom<0 || r.top>innerHeight) return false;
    const seen=Math.min(r.right,innerWidth)-Math.max(r.left,0);
    return seen > r.width*0.8;                     // nor still sliding into place
  }

  function calibrate(){
    /* nothing to fit: the grid places itself */
    if(listing()){ render(null); return; }
    if(!cards.length || !measurable()) return;
    /* In the deck the stricter test still applies: a slide that is not the
       one on screen is scaled and mid-transition, and measuring it reads a
       geometry that is about to change. */
    if(document.body.classList.contains('slides') && !onScreen()) return;
    const held=hovered;
    hovered=null;
    layout.classList.add('measuring');
    const wide=probe(1), tight=probe(0.5);
    let f=1;
    cards.forEach(function(el,i){
      const a=wide[i], b=tight[i];
      if(!a || !b) return;
      const slope=(a.off-b.off)/0.5;       // px of offset per unit of spread
      const fixed=a.off-slope;             // what the tilt contributes on its own
      const half=a.w/2;
      if(slope>0.5){
        const room=(innerWidth-GUTTER)-wide.mid-half;
        f=Math.min(f,(room-fixed)/slope);
      } else if(slope<-0.5){
        const room=GUTTER-wide.mid+half;
        f=Math.min(f,(room-fixed)/slope);
      }
    });
    spreadFit=Math.max(0.2, Math.min(1, f));
    hovered=held;
    render(null);

    /* The cards pivot below themselves and every slot but the middle one is
       offset downwards, so the fan hangs low in its own box — 36px of unused
       room above it and 82px hanging out below, at 1920. In the deck, where the
       slide is scaled to fill the screen, that put the bottom row of captions on
       the edge of the screen with a gap over the top of the fan. The offset is
       measured and handed back as a shift, so the fan sits in the middle of the
       box wherever the box ends up. */
    const box=layout.getBoundingClientRect();
    const px=layout.offsetWidth ? box.width/layout.offsetWidth : 1;   // the deck's scale
    let top=Infinity, bot=-Infinity;
    cards.forEach(function(el){
      if(el.getAttribute('aria-hidden')==='true') return;
      const r=el.getBoundingClientRect();
      if(!r.height) return;
      top=Math.min(top,r.top); bot=Math.max(bot,r.bottom);
    });
    if(isFinite(top) && isFinite(bot) && px>0.01){
      const off=((box.top+box.bottom)/2 - (top+bot)/2)/px;
      layout.style.setProperty('--fan-shift', Math.round(off)+'px');
    }

    void layout.offsetWidth;              // commit the pose before transitions come back
    layout.classList.remove('measuring');
  }

  function render(direction){
    if(listing()){
      layout.classList.add('fan-list');
      layout.style.removeProperty('--fan-shift');
      cards.forEach(function(el){
        /* hand every card back to the stylesheet */
        el.style.transform=''; el.style.opacity=''; el.style.zIndex='';
        el.style.transition=''; el.style.transitionDelay='';
        el.removeAttribute('aria-hidden'); el.removeAttribute('tabindex');
      });
      if(ctl) ctl.hidden=true;                       /* all of them are on screen */
      if(dots.length) dots.forEach(d=>d.classList.remove('on'));
      prevVisible=new Set(cards.map((_,i)=>i));
      return;
    }
    layout.classList.remove('fan-list');
    if(ctl && needsPaging) ctl.hidden=false;
    const map=visibleMap(centerIndex);
    const mult=responsiveMultiplier(innerWidth)*spreadFit;
    const hMult=heightMultiplier(innerWidth);
    const centerSlot=(slotCount-1)/2;

    cards.forEach(function(el,i){
      const slot=map.get(i);
      if(slot===undefined){
        // leaving: slide out the way it came, as the component does
        if(prevVisible.has(i)){
          const exitX=direction==='right'?-40:40;
          place(el, exitX*mult, 0, direction==='right'?-30:30, 0.5, 0, 0);
        } else {
          place(el, 0, 0, 0, 0.3, 0, 0);
        }
        el.setAttribute('tabindex','-1');
        el.setAttribute('aria-hidden','true');
        return;
      }
      el.removeAttribute('tabindex');
      el.removeAttribute('aria-hidden');
      const base=config(slot);
      let x=base.x*mult, y=base.y*hMult, rot=base.rot, scale=base.scale;

      if(hovered!==null){
        const distance=Math.abs(slot-hovered);
        if(slot===hovered){ y-=2.5*hMult; scale*=1.08; }
        else {
          const normalized=centerSlot>0?(slot-centerSlot)/centerSlot:0;
          const push=8*(1-Math.abs(normalized))*(1+0.2*Math.max(0,3-distance));
          if(slot<hovered){ x-=push*mult; rot-=3/(distance+1); }
          else { x+=push*mult; rot+=3/(distance+1); }
        }
        el.style.transitionDelay=(distance*0.02)+'s';
      } else {
        el.style.transitionDelay=(Math.abs(slot-centerSlot)*0.02)+'s';
      }

      if(!entered || !prevVisible.has(i)){
        // arriving: set the start pose without a transition, then release it
        const fromX = entered ? (direction==='right'?40:-40)*mult : 0;
        const fromRot = entered ? (direction==='right'?30:-30) : 0;
        const fromY = entered ? y : 12*hMult;
        el.style.transition='none';
        place(el, fromX, fromY, fromRot, 0.5, base.zIndex, 0);
        void el.offsetWidth;                       // flush, so the next pose animates
        el.style.transition='';
      }
      place(el, x, y, rot, scale, base.zIndex, 1);
    });

    prevVisible=new Set(map.keys());
    if(dots.length) dots.forEach((d,i)=>d.classList.toggle('on', i===centerIndex));
  }

  function cycle(direction){
    if(!needsPaging) return;
    centerIndex = direction==='right'
      ? (centerIndex+1)%total
      : (centerIndex-1+total)%total;
    render(direction);
  }
  if(needsPaging){
    document.getElementById('fanNext').addEventListener('click',()=>cycle('right'));
    document.getElementById('fanPrev').addEventListener('click',()=>cycle('left'));
  }

  // hover push-apart, on pointing devices only
  if(matchMedia('(hover:hover)').matches){
    cards.forEach(function(el,i){
      el.addEventListener('mouseenter', function(){
        const slot=visibleMap(centerIndex).get(i);
        if(slot===undefined || hovered===slot) return;
        hovered=slot; render(null);
      });
    });
    let leaveTimer=null;
    layout.addEventListener('mouseleave', function(){
      clearTimeout(leaveTimer);
      leaveTimer=setTimeout(function(){ hovered=null; render(null); }, 50);
    });
  }

  let resizeTimer=null;
  addEventListener('resize', function(){
    clearTimeout(resizeTimer);
    resizeTimer=setTimeout(function(){ calibrate(); }, 120);
  });
  /* crossing the breakpoint is not always a resize the fan would otherwise
     act on, and going back to the fan needs a fit it never had */
  LISTQ.addEventListener('change', function(){ calibrate(); });

  /* Leaving the deck re-lays this fan out without changing the window, so no
     resize fires and nothing re-fits it. With calibrate() able to measure off
     screen the fix is simply to run it, once the deck has stopped moving --
     it re-fits at 180ms and again at 600ms after this event, and measuring
     between those two reads a geometry that is still settling. */
  addEventListener('facerinna:tvchange', function(){
    clearTimeout(resizeTimer);
    resizeTimer=setTimeout(function(){ calibrate(); }, 700);
  });

  // The fan deals itself in when it first comes into view, not on load —
  // an entrance nobody is looking at is an entrance wasted.
  function deal(){ if(entered) return; calibrate(); entered=false; render(null); entered=true; }
  if(typeof IntersectionObserver!=='undefined'){
    const io=new IntersectionObserver(function(entries){
      if(entries[0] && entries[0].isIntersecting){ deal(); io.disconnect(); }
    },{threshold:.15});
    io.observe(layout);
    // ...but never leave it invisible if the observer never fires
    setTimeout(deal, 4000);
  } else { deal(); }

  /* The deck scales the whole slide, so the fan's real footprint changes
     without the window ever resizing — the deck re-runs the fit after it
     settles on a scale. */
  window.__fanFit=function(){ if(entered) calibrate(); };

  /* ...and it has to be re-run when the fan actually arrives on screen, because
     the fit that set the scale may well have happened while it was still a
     slide away. Every arrival, not just the first: the scale can change while
     the fan is off to the side. */
  if(typeof IntersectionObserver!=='undefined'){
    let wasIn=false, settle=null;
    /* Twice, and late: the first arrives after the slide transition has run,
       the second catches a deck that is still settling on its scale. Both are
       cheap, and calibrate() itself returns without touching anything if the
       fan is not properly on screen when they fire. */
    const settleCalibrate=function(){
      clearTimeout(settle);
      settle=setTimeout(function(){
        calibrate(); render(null);
        settle=setTimeout(function(){ calibrate(); render(null); }, 900);
      }, 450);
    };
    new IntersectionObserver(function(es){
      const now=!!(es[0] && es[0].isIntersecting);
      if(now && !wasIn && entered) settleCalibrate();
      wasIn=now;
    },{threshold:.25}).observe(layout);
  }
})();



/* ============================================================
   GETTING OUT OF THE WAY OF THE WORDS

   The chat button and the halal mark are fixed to the bottom-right corner, and
   outside the deck the whole page scrolls past underneath them. Over fifteen
   sections there is no height that clears everything, so rather than move them
   they fade whenever there is text directly behind them. Three points across
   the pair are hit-tested on each scroll — the browser answers what is under a
   point far faster than any sweep of the page could — and a pointer over the
   button brings them straight back.
   ============================================================ */
(function(){
  const halal=document.querySelector('.halal-fab'), fab=document.querySelector('.chat-fab');
  if(!halal || !fab || typeof document.elementsFromPoint!=='function') return;
  const OURS='.halal-fab,.chat-fab,.pres-ctl,header,#rankModal,.cmodal,.bookmodal,.chat-panel';
  let queued=false, hover=false;

  /* Its own words, not a container's: a wrapper reports the text of everything
     inside it and would leave the pair faded over empty space. */
  function speaks(el){
    if(!el || el===document.body || el===document.documentElement) return false;
    /* A publication poster is read as much as any paragraph, but it is an
       image, so it has no words of its own for the test below to find. */
    if(el.classList && el.classList.contains('pubx-card')) return true;
    for(const n of el.childNodes) if(n.nodeType===3 && n.textContent.trim()) return true;
    return false;
  }
  function check(){
    queued=false;
    /* the product runway fills the screen (the styles act on it on a phone only) */
    const run=document.getElementById('seriesRun')?.getBoundingClientRect();
    document.body.classList.toggle('fab-away', !!run && run.top<innerHeight*.4 && run.bottom>innerHeight*.6);
    if(hover || document.body.classList.contains('slides')){
      document.body.classList.remove('fab-duck'); return;
    }
    const a=halal.getBoundingClientRect(), b=fab.getBoundingClientRect();
    const L=Math.min(a.left,b.left), R=Math.max(a.right,b.right);
    const T=Math.min(a.top,b.top),  B=Math.max(a.bottom,b.bottom);
    /* A grid rather than a handful of points: a line of type is a few pixels
       tall, and four samples fell between the lines often enough to leave the
       pair sitting on a product name. Four across by eight down is 32
       hit-tests, which the browser answers in well under a frame. */
    let over=false;
    for(let i=0;i<4 && !over;i++){
      for(let j=0;j<8 && !over;j++){
        const x=L+6+(R-L-12)*(i/3), y=T+4+(B-T-8)*(j/7);
        if(x<0||y<0||x>innerWidth||y>innerHeight) continue;
        /* A few deep, not just the topmost: type often sits under a card's own
           background layer, and stopping at the first thing behind the pair
           found the card and never the words on it. */
        let seen=0;
        for(const el of document.elementsFromPoint(x,y)){
          if(el.closest && el.closest(OURS)) continue;
          if(speaks(el)){ over=true; break; }
          if(++seen>=8) break;
        }
      }
    }
    document.body.classList.toggle('fab-duck', over);
  }
  const ping=()=>{ if(!queued){ queued=true; requestAnimationFrame(check); } };
  addEventListener('scroll', ping, {passive:true});
  addEventListener('resize', ping);
  ['pointerenter','focusin'].forEach(t=>fab.addEventListener(t,function(){
    hover=true; document.body.classList.remove('fab-duck'); }));
  ['pointerleave','focusout'].forEach(t=>fab.addEventListener(t,function(){ hover=false; ping(); }));
  setTimeout(ping, 900);
  ping();
})();


/* ============================================================
   THE WELCOME BAND AND THE TWO CORNER BUTTONS

   Slide one ends in a full-width navy band, and outside the deck the chat
   button, its pill and the presentation control all sit low enough to land on
   its lettering. Lifting them everywhere would leave them floating high on
   every other section, so the band's own position is watched and they step
   over it only while it is there. The step is measured off the band rather
   than guessed, because its height follows a clamped font size.
   ============================================================ */
/* The welcome band scrolls its track left by half its length and starts over,
   so half the track has to be at least as wide as the band, or its right-hand
   end runs out and leaves an empty stretch of navy on a wide screen. Four
   copies of the line covered a laptop and not a 1600px monitor. Copies are
   added until half the track covers the band, and the loop is lengthened to
   match so it scrolls at the same speed however many there are. */
(function(){
  const band=document.querySelector('#top .hero-marquee');
  const track=band && band.querySelector('.marquee-track');
  if(!track || !track.children.length) return;
  const line=track.children[0].cloneNode(true);
  const BASE=track.children.length;               /* 4 copies in 18s: the speed it was tuned at */
  let last=0;
  function fill(){
    const w=band.clientWidth; if(!w || w===last) return; last=w;
    const one=track.children[0].getBoundingClientRect().width; if(!one) return;
    let n=Math.max(BASE, 2*Math.ceil(w/one)+2); if(n%2) n++;
    while(track.children.length<n) track.appendChild(line.cloneNode(true));
    while(track.children.length>n) track.lastElementChild.remove();
    track.style.animationDuration=(18*n/BASE)+'s';
  }
  fill();
  if(document.fonts && document.fonts.ready) document.fonts.ready.then(function(){ last=0; fill(); });
  let t=0; addEventListener('resize', function(){ clearTimeout(t); t=setTimeout(fill, 150); });
})();

(function(){
  const band=document.querySelector('#top .hero-marquee');
  if(!band) return;
  const root=document.documentElement;
  let queued=false;
  function check(){
    queued=false;
    const r=band.getBoundingClientRect();
    // the buttons live in the bottom ~86px; does the band reach into that?
    const near = r.bottom > innerHeight-86 && r.top < innerHeight-16;
    if(near){
      const lift=Math.min(260, Math.max(22, Math.round(innerHeight - r.top + 14)));
      root.style.setProperty('--mq-lift', lift+'px');
    }
    document.body.classList.toggle('mq-near', near);
  }
  const ping=()=>{ if(!queued){ queued=true; requestAnimationFrame(check); } };
  addEventListener('scroll', ping, {passive:true});
  addEventListener('resize', ping);
  ping();
})();


/* ============================================================
   THE CROWD BEHIND THE WELCOME

   A vanilla port of Skiper UI's CrowdCanvas (after Zadvorsky's
   "Open Peeps" pen). The sheet is fifteen figures across, seven down;
   each walks the band at its own pace, bobbing as it goes, and the ones
   further back are drawn first. Where the original leaned on GSAP for two
   tweens, this does the same arithmetic itself, so nothing is fetched.

   For the booth: the band is short, so the figures are sized to it and
   only their heads and shoulders show; there are fewer of them on a narrow
   screen; nothing ticks while the band is off screen or the tab is hidden;
   and with reduced motion they stand still.
   ============================================================ */
(function(){
  const cv=document.querySelector('#top .hm-crowd');
  if(!cv || !cv.getContext) return;
  const band=cv.parentNode, ctx=cv.getContext('2d');
  if(!ctx) return;
  const ACROSS=15, DOWN=7;
  const still=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const img=new Image();
  let W=0, H=0, dpr=1, peeps=[], raf=0, last=0, seen=false, ready=false;

  /* where a figure stands and how it walks, the original's resetPeep and
     normalWalk in one */
  function send(p, anywhere){
    const ph=H*1.45, pw=ph*p.cw/p.ch;
    p.w=pw; p.h=ph;
    p.dir=Math.random()>.5?1:-1;
    const r=Math.random();
    /* the original's power2.in spread: most stand near the front */
    p.top=H-ph*0.88 - ph*0.42*(r*r);
    p.dur=10/(0.5+Math.random());            // the timeline's timeScale, 0.5 to 1.5
    p.from=p.dir===1 ? -pw : W+pw;
    p.to  =p.dir===1 ? W   : -pw;
    p.t=anywhere ? Math.random()*p.dur : 0;
  }
  function build(){
    const r=band.getBoundingClientRect();
    W=Math.max(1, Math.round(r.width)); H=Math.max(1, Math.round(r.height));
    dpr=Math.min(1.5, window.devicePixelRatio||1);
    cv.width=Math.round(W*dpr); cv.height=Math.round(H*dpr);
    if(!ready) return;
    const cw=img.naturalWidth/ACROSS, ch=img.naturalHeight/DOWN;
    const all=[];
    for(let i=0;i<ACROSS*DOWN;i++) all.push({sx:(i%ACROSS)*cw, sy:((i/ACROSS)|0)*ch, cw:cw, ch:ch});
    /* a crowd, not a wall: about one figure per 28px of band */
    const n=Math.max(12, Math.min(all.length, Math.round(W/28)));
    for(let i=all.length-1;i>0;i--){ const j=(Math.random()*(i+1))|0; const t=all[i]; all[i]=all[j]; all[j]=t; }
    peeps=all.slice(0,n);
    peeps.forEach(p=>send(p, true));
    peeps.sort((a,b)=>a.top-b.top);
    draw();
  }
  function draw(){
    ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.clearRect(0,0,W,H);
    for(const p of peeps){
      const k=p.t/p.dur;
      const x=p.from+(p.to-p.from)*k;
      /* the 0.25s yoyo bob, ten pixels on the original's 324px figure */
      const bob=still ? 0 : Math.abs(Math.sin(Math.PI*p.t/0.25))*10*p.h/324;
      ctx.save();
      ctx.translate(x, p.top-bob);
      if(p.dir===-1) ctx.scale(-1,1);
      ctx.drawImage(img, p.sx, p.sy, p.cw, p.ch, 0, 0, p.w, p.h);
      ctx.restore();
    }
  }
  function frame(now){
    raf=0;
    const dt=last ? Math.min(0.1,(now-last)/1000) : 0;
    last=now;
    let moved=false;
    for(const p of peeps){
      p.t+=dt;
      if(p.t>=p.dur){ send(p, false); moved=true; }
    }
    if(moved) peeps.sort((a,b)=>a.top-b.top);
    draw();
    if(seen && !document.hidden) raf=requestAnimationFrame(frame);
  }
  function go(){
    if(still || !ready || raf || !seen || document.hidden) return;
    last=0; raf=requestAnimationFrame(frame);
  }
  function stop(){ if(raf){ cancelAnimationFrame(raf); raf=0; } }

  img.onload=function(){ ready=true; build(); go(); };
  img.src=cv.dataset.src;

  if('IntersectionObserver' in window){
    new IntersectionObserver(function(es){
      seen=es[es.length-1].isIntersecting;
      seen ? go() : stop();
    }).observe(band);
  } else { seen=true; }
  document.addEventListener('visibilitychange', function(){ document.hidden ? stop() : go(); });
  if('ResizeObserver' in window) new ResizeObserver(function(){ build(); }).observe(band);
  else addEventListener('resize', build);
  window.__crowd=function(){ return {n:peeps.length, ready:ready, running:!!raf, W:W, H:H}; };   /* the tests */
})();


/* ============================================================
   FOOTNOTE STRIP
   The marks now live in the strip's own <template> — the header used to
   carry them and no longer does.

   The set is repeated until one half of the track is wider than the
   viewport, then that half is duplicated. The -50% loop only lands
   seamlessly when the two halves are identical and together overflow the
   mask, which three logos alone never would.
   ============================================================ */
(function(){
  const track=document.getElementById('brandTrack');
  const tpl=document.getElementById('brandMarks');
  if(!track || !tpl || !tpl.content.querySelector('img')){
    const strip=document.getElementById('brandStrip');
    if(strip) strip.remove();          // no marks to show, no empty strip
    return;
  }

  function fill(){
    track.textContent='';
    const half=document.createDocumentFragment();
    // one mark plus its gap runs about 220px; repeat until a half covers
    // the screen with room to spare, so the loop never shows a seam
    const marks=tpl.content.querySelectorAll('img');
    const reps=Math.max(2, Math.ceil((innerWidth||1200)/(marks.length*220))+1);
    for(let r=0;r<reps;r++){
      marks.forEach(function(m){
        const c=m.cloneNode(true);
        c.setAttribute('aria-hidden','true'); c.loading='lazy';
        half.appendChild(c);
      });
    }
    track.appendChild(half.cloneNode(true));
    track.appendChild(half);           // the second, identical half
  }
  fill();

  let t=null;
  addEventListener('resize', function(){
    clearTimeout(t); t=setTimeout(fill, 200);
  });
})();

/* ============================================================
   THE FLIPBOOK
   A gallery card opens its document as a book you can leaf through.
   Sheets are real leaves: sheet k carries page 2k+1 on its front and page
   2k+2 on its back, hinged at the spine, so turning one lands the even
   page on the left while the next odd page comes up on the right. The
   z-order inverts as a sheet turns, or the stack would show through.

   Pages are fetched the first time a book is opened and kept after that;
   the next and previous spreads are warmed in the background so a turn
   never waits on the network.
   ============================================================ */
(function(){
  const modal=document.getElementById('bookModal');
  if(!modal || typeof GALLERY_DOCS==='undefined') return;
  const book=document.getElementById('book');
  const titleEl=document.getElementById('bookTitle');
  const countEl=document.getElementById('bookCount');
  const pdfEl=document.getElementById('bookPdf');
  const prevBtn=document.getElementById('bookPrev');
  const nextBtn=document.getElementById('bookNext');

  const pager=document.getElementById('pager');
  const pagerImg=document.getElementById('pagerImg');
  const pagerModes=document.getElementById('pagerModes');
  let doc=null, sheets=[], turned=0, busy=false, lastFocus=null, mode='book';
  let pages=[], at=0;                       // the pager's own state

  const pageUrl=(d,n)=>docAsset(d.pagePath+n+'.webp');

  function warm(n){
    if(!doc || n<1 || n>doc.pages) return;
    const i=new Image(); i.src=pageUrl(doc,n);
  }

  /* ---- the whole-page pager -------------------------------------- */
  function setPages(list, label){
    pages=list; at=0;
    pager.dataset.label=label||'Page';
    /* Whether there is anywhere to turn to is a property of THIS page list,
       not of the document, and the brochure's two views disagree: one folded
       sheet, three panels. Deciding it once when the reader opened left the
       panel view reading "1 / 3" with no arrows -- panels 2 and 3 reachable
       by keyboard and by nothing else, which on a booth touchscreen is not
       reachable at all. It only became wrong when the brochure lost its
       second face and its sheet view dropped to one. */
    const single = pages.length<2;
    prevBtn.hidden=single; nextBtn.hidden=single;
    showPage(0);
  }
  function showPage(i){
    /* A document declared read:'brochure' with no sheets, or read:'page'
       with no pages, reached here with an empty list and threw on pages[0]
       -- before the modal was shown, so the card click did nothing at all
       and left no visible trace. Every entry in the library is well formed
       today; this is for the seventh one somebody adds in a hurry. */
    if(!pages || !pages[i]) return;
    at=i;
    pagerImg.src=pages[i].src;
    pagerImg.alt=pages[i].alt;
    countEl.textContent=(i+1)+' / '+pages.length;
    prevBtn.disabled=(i===0);
    nextBtn.disabled=(i===pages.length-1);
    // warm the neighbours so a turn never waits
    [i-1,i+1].forEach(function(n){
      if(pages[n]){ const w=new Image(); w.src=pages[n].src; }
    });
  }
  function turnPage(delta){
    const next=at+delta;
    if(busy || next<0 || next>=pages.length) return;
    busy=true;
    // the page being left behind flips away on its own layer
    const leaf=document.createElement('div');
    leaf.className='pager-leaf';
    const clone=document.createElement('img');
    clone.src=pagerImg.src; clone.alt='';
    leaf.appendChild(clone);
    pager.appendChild(leaf);
    showPage(next);
    requestAnimationFrame(function(){
      leaf.classList.add('go', delta>0?'fwd':'back');
    });
    setTimeout(function(){ leaf.remove(); busy=false; }, 660);
  }

  /* A gatefold has two lives: the folded sheet you turn over, and the six
     panels you actually read. The switch swaps what the pager is paging
     through and nothing else. */
  function brochureViews(d){
    const sheet=(d.sheets||[]).map(function(x,i){
      return {src:x, alt:d.name+' — '+(i===0?'outside':'inside')}; });
    const panel=(d.panels||[]).map(function(x,i){
      return {src:x, alt:d.name+' — panel '+(i+1)}; });
    return {sheet:sheet, panel:panel};
  }

  function build(d){
    doc=d;
    book.textContent='';
    const spine=document.createElement('span');
    spine.className='book-spine';
    book.appendChild(spine);
    sheets=[];
    turned=0;
    const leaves=Math.ceil(d.pages/2);
    for(let k=0;k<leaves;k++){
      const sheet=document.createElement('div');
      sheet.className='book-sheet';
      const front=2*k+1, back=2*k+2;
      sheet.innerHTML=
        '<div class="book-face f"><img alt="Page '+front+' of '+d.pages+'" src="'+pageUrl(d,front)+'" loading="lazy"></div>'+
        '<div class="book-face b'+(back>d.pages?' book-blank':'')+'">'+
          (back<=d.pages?'<img alt="Page '+back+' of '+d.pages+'" src="'+pageUrl(d,back)+'" loading="lazy">':'')+
        '</div>';
      book.appendChild(sheet);
      sheets.push(sheet);
    }
    layer();
    label();
  }

  /* An unturned sheet must sit above the ones behind it; a turned sheet
     must sit above the ones already turned on top of it. Same rule, read
     from opposite ends of the stack. */
  function layer(){
    for(let k=0;k<sheets.length;k++){
      const isTurned=k<turned;
      sheets[k].classList.toggle('turned', isTurned);
      // every leaf stays above the paper block underneath it, which is why
      // this starts at 1 rather than 0
      sheets[k].style.zIndex = String(1 + (isTurned ? k : sheets.length-k));
    }
  }
  function label(){
    const left=turned>0 ? turned*2 : 0;
    const right=turned<sheets.length ? turned*2+1 : 0;
    countEl.textContent = left && right ? (left+'–'+right+' / '+doc.pages)
      : right ? (right+' / '+doc.pages)
      : (left+' / '+doc.pages);
    prevBtn.disabled = turned===0;
    nextBtn.disabled = turned>=sheets.length;
  }
  function go(delta){
    if(busy || !doc || mode!=='book') return;
    const next=turned+delta;
    if(next<0 || next>sheets.length) return;
    busy=true;
    // the leaf that moves is the one being turned, or the last one turned
    const moving = sheets[delta>0 ? turned : next];
    if(moving){
      moving.classList.add('lifting');
      setTimeout(function(){ moving.classList.remove('lifting'); }, 420);
    }
    turned=next;
    layer(); label();
    warm(turned*2+3); warm(turned*2+4);
    setTimeout(function(){ busy=false; }, 320);   // the hinge, not the tween
  }

  function open(d){
    lastFocus=document.activeElement;
    mode = (d.read==='page'||d.read==='brochure') ? d.read : 'book';
    if(mode==='book'){
      build(d);
      pager.hidden=true; pagerModes.hidden=true; book.hidden=false;
      warm(1); warm(2); warm(3); warm(4);
    } else {
      book.hidden=true; pager.hidden=false;
      if(mode==='brochure'){
        const v=brochureViews(d);
        pagerModes.hidden=false;
        pagerModes.querySelectorAll('button').forEach(function(b){
          b.setAttribute('aria-pressed', String(b.dataset.view==='sheet')); });
        pager._views=v;
        setPages(v.sheet,'Sheet');
      } else {
        pagerModes.hidden=true;
        const list=[];
        for(let n=1;n<=d.pages;n++) list.push({src:pageUrl(d,n), alt:'Page '+n+' of '+d.pages});
        setPages(list,'Page');
      }
    }
    /* The pager decides this for itself in setPages, on every view it is
       given. A book always has somewhere to turn. */
    if(mode==='book'){ prevBtn.hidden=false; nextBtn.hidden=false; }
    titleEl.textContent=d.name;
    pdfEl.href=d.url;
    modal.hidden=false;
    modal.classList.add('open');
    document.body.style.overflow='hidden';
    if(window.__readerResetZoom) window.__readerResetZoom();
    document.getElementById('bookX').focus();
  }
  function close(){
    modal.classList.remove('open');
    modal.hidden=true;
    document.body.style.overflow='';
    if(lastFocus && lastFocus.focus) lastFocus.focus();
  }

  document.getElementById('bookX').addEventListener('click', close);
  document.getElementById('bookBg').addEventListener('click', close);
  const step = d => (mode==='book' ? go(d) : turnPage(d));
  prevBtn.addEventListener('click', ()=>step(-1));
  nextBtn.addEventListener('click', ()=>step(1));
  pagerModes.addEventListener('click', function(e){
    const b=e.target.closest('button[data-view]');
    if(!b || !pager._views) return;
    pagerModes.querySelectorAll('button').forEach(function(x){
      x.setAttribute('aria-pressed', String(x===b)); });
    setPages(pager._views[b.dataset.view], b.dataset.view==='sheet'?'Sheet':'Panel');
  });
  addEventListener('keydown', function(e){
    if(modal.hidden) return;
    if(e.key==='Escape'){ close(); return; }
    if(e.key==='ArrowRight'){ e.preventDefault(); step(1); }
    else if(e.key==='ArrowLeft'){ e.preventDefault(); step(-1); }
  });
  // tap the right half to turn forward, the left half to turn back
  book.addEventListener('click', function(e){
    const r=book.getBoundingClientRect();
    go(e.clientX > r.left + r.width/2 ? 1 : -1);
  });
  pager.addEventListener('click', function(e){
    const r=pager.getBoundingClientRect();
    turnPage(e.clientX > r.left + r.width/2 ? 1 : -1);
  });
  let px=null;
  pager.addEventListener('pointerdown', e=>{ px=e.clientX; });
  pager.addEventListener('pointerup', function(e){
    if(px===null) return;
    const dx=e.clientX-px; px=null;
    if(Math.abs(dx)>40){ e.stopPropagation(); turnPage(dx<0?1:-1); }
  });

  let sx=null;
  book.addEventListener('pointerdown', e=>{ sx=e.clientX; });
  book.addEventListener('pointerup', function(e){
    if(sx===null) return;
    const dx=e.clientX-sx; sx=null;
    if(Math.abs(dx)>40){ e.stopPropagation(); go(dx<0?1:-1); }
  });


  /* ---- zoom ---------------------------------------------------------
     One scale on the reader plus a translation, both on the same
     transform, so panning a zoomed page never touches layout. Zooming
     back to 1 recentres, and every open starts at 1. */
  const inner=modal.querySelector('.bookmodal-in');
  const viewport=document.getElementById('bookViewport');
  const zoomLvl=document.getElementById('zoomLvl');
  const zoomInBtn=document.getElementById('zoomIn');
  const zoomOutBtn=document.getElementById('zoomOut');
  const STEPS=[1,1.35,1.8,2.4,3.2];
  let zi=0, ox=0, oy=0;

  function applyZoom(){
    const z=STEPS[zi];
    const el = mode==='book' ? book : pager;
    const other = mode==='book' ? pager : book;
    el.style.transform='translate('+ox.toFixed(1)+'px,'+oy.toFixed(1)+'px) scale('+z+')';
    other.style.transform='';
    inner.classList.toggle('zoomed', zi>0);
    zoomLvl.textContent=Math.round(z*100)+'%';
    zoomOutBtn.disabled=(zi===0);
    zoomInBtn.disabled=(zi===STEPS.length-1);
  }
  function setZoom(next){
    next=Math.max(0,Math.min(STEPS.length-1,next));
    if(next===zi) return;
    if(next===0){ ox=0; oy=0; }
    zi=next;
    applyZoom();
  }
  function resetZoom(){ zi=0; ox=0; oy=0; applyZoom(); }
  zoomInBtn.addEventListener('click', function(e){ e.stopPropagation(); setZoom(zi+1); });
  zoomOutBtn.addEventListener('click', function(e){ e.stopPropagation(); setZoom(zi-1); });

  /* Dragging a zoomed reader pans it. While zoomed this takes the pointer
     over from the page-turn gestures — at 3x a drag means "show me the rest
     of this page", not "turn it". */
  let pan=null;
  // belt to the CSS braces: Firefox honours neither -webkit-user-drag nor the
  // draggable attribute on every build, and one dragstart is all it takes
  viewport.addEventListener('dragstart', function(e){ e.preventDefault(); });
  viewport.addEventListener('pointerdown', function(e){
    if(zi===0) return;
    e.preventDefault();          // the other way a native drag gets started
    pan={x:e.clientX, y:e.clientY, ox:ox, oy:oy};
    try{ viewport.setPointerCapture(e.pointerId); }catch(err){}
  }, true);
  viewport.addEventListener('pointermove', function(e){
    if(!pan) return;
    e.stopPropagation();
    const z=STEPS[zi];
    const el = mode==='book' ? book : pager;
    // keep the reader's own box from leaving the frame entirely
    const limX=Math.max(0,(el.offsetWidth*z - viewport.clientWidth)/2);
    const limY=Math.max(0,(el.offsetHeight*z - viewport.clientHeight)/2);
    ox=Math.max(-limX,Math.min(limX, pan.ox + (e.clientX-pan.x)));
    oy=Math.max(-limY,Math.min(limY, pan.oy + (e.clientY-pan.y)));
    applyZoom();
  }, true);
  ['pointerup','pointercancel'].forEach(function(ev){
    viewport.addEventListener(ev, function(e){
      if(!pan) return;
      pan=null;
      // a real pan must not also register as a page turn
      if(zi>0) e.stopPropagation();
    }, true);
  });
  addEventListener('keydown', function(e){
    if(modal.hidden) return;
    if(e.key==='+'||e.key==='='){ e.preventDefault(); setZoom(zi+1); }
    else if(e.key==='-'||e.key==='_'){ e.preventDefault(); setZoom(zi-1); }
    else if(e.key==='0'){ e.preventDefault(); resetZoom(); }
  });
  window.__readerResetZoom=resetZoom;

  window.__openBook=open;
})();

/* ============================================================
   GAME GALLERY — circular 3D gallery
   Vanilla port of the CircularGallery React component. Its geometry and
   fade are kept exactly: cards sit at rotateY(i·step) translateZ(radius)
   inside one preserve-3d ring, and each card's opacity falls off with its
   angle from the front as max(0.3, 1 − angle/180).

   Three deliberate departures, all for the booth:
   · rotation reads this section's travel through the viewport rather than
     whole-document scroll progress, so the wheel turns as the games come
     into view and doesn't spin while the visitor is reading another page —
     and it still behaves in presentation mode, where the document doesn't
     scroll at all;
   · drag-to-spin is kept from the ring it replaces, because a booth TV is
     touched far more often than it is scrolled;
   · the idle orbit runs at 0.10°/frame rather than the component's 0.02,
     which at 1.2°/s reads as a still image on an unattended screen.
   The posters are drawn once to a canvas each — no network images, which
   this single-file build has no way to fetch.
   ============================================================ */
(function(){
  const stage=document.getElementById('gameGallery'), ring=document.getElementById('gameRing');
  if(!stage||!ring) return;
  const every=[].slice.call(ring.querySelectorAll('.cg-item'));
  if(!every.length) return;
  /* The wheel is laid out from the games that are on. The admin page can
     switch any of them off, and that answer arrives after this has run, so
     the layout is a function the booth config calls again: the cards that
     are left close up round the ring and number themselves from 01. */
  let items=every, count=every.length, step=360/count;
  function layout(){
    items=every.filter(el=>!el.classList.contains('cg-off'));
    count=items.length;
    step=360/Math.max(1,count);
    ring.style.setProperty('--cg-step', step+'deg');
    items.forEach((el,i)=>{
      el.style.setProperty('--i', i);
      const num=el.querySelector('.cg-num'); if(num) num.textContent=String(i+1).padStart(2,'0');
    });
    if(count) fitRadius();
  }
  /* The stylesheet's radius was drawn for six cards. With more on the wheel
     the chord between neighbours shrinks below a card's width and they
     overlap, so the radius grows to whatever keeps a small gap; re-read on
     resize because the card width steps down with the breakpoints. */
  function fitRadius(){
    const cs=getComputedStyle(stage);
    const w=parseFloat(cs.getPropertyValue('--cg-w'))||320;
    stage.style.removeProperty('--cg-r');
    const r0=parseFloat(cs.getPropertyValue('--cg-r'))||365;
    /* one or two cards have no chord to keep apart: the stylesheet's radius */
    const need=count>2 ? (w/2+22)/Math.sin(Math.PI/count) : 0;
    if(need>r0) stage.style.setProperty('--cg-r', Math.ceil(need)+'px');
  }
  layout();
  addEventListener('resize', function(){ if(count) fitRadius(); });

  /* ---- posters ------------------------------------------------------
     One gradient plate per game in a colour drawn from the brand range,
     a faint lab grid, a soft lobe of light and the game's glyph. Drawn at
     2× the CSS box and never redrawn. */
  const ART=[
    {a:'#0E4B7E', b:'#3FA6EE', ic:'🎯'},
    {a:'#123C63', b:'#5AD2F4', ic:'📦'},
    {a:'#0B3550', b:'#2E7CBE', ic:'🛒'},
    {a:'#0C3F5C', b:'#49BEDC', ic:'🌊'},
    {a:'#14406E', b:'#6FB6F0', ic:'🏃'},
    {a:'#123256', b:'#8FD0F7', ic:'🧠'},
    {a:'#2A1B5E', b:'#8D6BF0', ic:'🔦'},
    {a:'#0E4B7E', b:'#7EC8F5', ic:'🏃‍♂️'},
    {a:'#5A2A0E', b:'#FFB15C', ic:'🎡'},
    {a:'#10305A', b:'#66D0FF', ic:'🧩'},
    {a:'#3A1230', b:'#FF8AD0', ic:'💥'},
    {a:'#0E3A46', b:'#8AE8D0', ic:'🃏'},
    {a:'#2A1046', b:'#B47CFF', ic:'🎼'},
    {a:'#40151A', b:'#FF7A3D', ic:'🔪'},
    {a:'#103050', b:'#5AB0C8', ic:'🏭'}
  ];
  /* Eight 600x800 canvases with a 230px emoji each cost a long job if drawn together at
     load, and the gallery is well below the fold. Paint them one per turn once the page
     has settled, so a touch never waits behind all eight. */
  const paintArt=function(cv){
    const spec=ART[+cv.parentNode.dataset.art]||ART[0];
    const g=cv.getContext('2d'); if(!g) return;
    const w=cv.width, h=cv.height;
    const grad=g.createLinearGradient(0,0,w*0.7,h);
    grad.addColorStop(0,spec.b); grad.addColorStop(.55,spec.a); grad.addColorStop(1,'#071B2E');
    g.fillStyle=grad; g.fillRect(0,0,w,h);
    const lobe=g.createRadialGradient(w*0.72,h*0.22,0,w*0.72,h*0.22,w*0.85);
    lobe.addColorStop(0,'rgba(255,255,255,.30)'); lobe.addColorStop(1,'rgba(255,255,255,0)');
    g.fillStyle=lobe; g.fillRect(0,0,w,h);
    g.strokeStyle='rgba(255,255,255,.10)'; g.lineWidth=1.5;
    for(let x=0;x<=w;x+=48){ g.beginPath(); g.moveTo(x,0); g.lineTo(x,h); g.stroke(); }
    for(let y=0;y<=h;y+=48){ g.beginPath(); g.moveTo(0,y); g.lineTo(w,y); g.stroke(); }
    g.save();
    g.globalAlpha=.92;
    g.font='230px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
    g.textAlign='center'; g.textBaseline='middle';
    g.fillText(spec.ic, w*0.5, h*0.40);
    g.restore();
  };
  (function(){
    const todo=Array.prototype.slice.call(ring.querySelectorAll('.cg-art'));
    const next=function(){ const cv=todo.shift(); if(!cv) return; paintArt(cv); setTimeout(next,0); };
    const go=function(){ setTimeout(next,0); };
    if(document.readyState==='complete') go(); else addEventListener('load',function(){ setTimeout(go,300); },{once:true});
  })();

  const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const AUTO=0.10;                       // degrees per frame while idle
  let manual=0, rot=0, raf=0, onScreen=false;
  let dragging=false, captured=false, startX=0, startManual=0, lastX=0, moved=0, pid=null;

  /* One rect read per frame answers both questions: how far the gallery has
     travelled through the viewport (0 as its top edge reaches the bottom of
     the screen, 1 as its bottom edge leaves the top — one full turn per
     pass), and whether it is worth drawing at all. Doing it from the rect
     rather than an IntersectionObserver keeps the two answers in the same
     frame and leaves nothing to go stale. */
  function measure(){
    const r=stage.getBoundingClientRect();
    const vh=innerHeight||1;
    const span=r.height+vh;
    onScreen = r.bottom>-120 && r.top<vh+120;
    return span<=0 ? 0 : Math.min(1, Math.max(0, (vh-r.top)/span));
  }

  function paint(){
    rot=manual+measure()*360;
    ring.style.setProperty('--cg-rot', rot.toFixed(2)+'deg');
    const total=((rot%360)+360)%360;
    for(let i=0;i<count;i++){
      const rel=(i*step+total+360)%360;
      const norm=Math.abs(rel>180?360-rel:rel);
      items[i].style.opacity=String(Math.max(0.3, 1-(norm/180)));
    }
  }
  // Nothing ticks while the games are off screen — the rest of the page has
  // its own animation budget to spend — but scroll, resize and touch all
  // re-arm the loop, so it can never be left parked while on screen.
  function frame(){
    raf=0;
    if(!dragging && !reduceMotion) manual+=AUTO;
    paint();                       // paint() refreshes onScreen via measure()
    if(onScreen) raf=requestAnimationFrame(frame);
  }
  function start(){ if(raf===0) raf=requestAnimationFrame(frame); }
  paint();
  start();
  window.__cgLayout=function(){ layout(); paint(); start(); };

  function pointX(e){ return e.touches ? e.touches[0].clientX : e.clientX; }
  stage.addEventListener('pointerdown', function(e){
    dragging=true; moved=0; captured=false;
    startX=pointX(e); lastX=startX; startManual=manual; pid=e.pointerId;
    start();
  });
  stage.addEventListener('pointermove', function(e){
    if(!dragging) return;
    const x=pointX(e), dx=x-startX;
    /* Displacement from where the drag started, not the gap between two
       consecutive events. A slow deliberate drag moves a couple of pixels per
       pointermove, so the old measure never passed the threshold below: the
       ring did not turn, and the pointerup landed as a click on the card
       underneath and opened a game the visitor never asked for. The coverflow
       and the floating grip both measure it this way already. */
    moved=Math.max(moved, Math.abs(dx));
    lastX=x;
    if(moved>6){
      // Only capture the pointer once a real drag is confirmed. A plain tap
      // never reaches this branch, so its native click on the <a> card fires
      // completely untouched — the most reliable way to trigger navigation
      // across browsers, including iOS Safari, which can silently block a
      // window.open() called from a pointerup handler it doesn't count as a
      // trusted click gesture.
      if(!captured){
        captured=true;
        stage.classList.add('dragging');
        try{ stage.setPointerCapture(pid); }catch(err){}
      }
      manual=startManual+dx*0.35;
      paint();
    }
  });
  function onUp(){
    if(!dragging) return;
    dragging=false;
    stage.classList.remove('dragging');
  }
  stage.addEventListener('pointerup', onUp);
  stage.addEventListener('pointercancel', onUp);
  // Suppress the click only when it follows a genuine drag past the
  // threshold — a plain tap's click is left completely alone.
  stage.addEventListener('click', function(e){ if(moved>6) e.preventDefault(); }, true);
  addEventListener('scroll', start, {passive:true});
  addEventListener('resize', start);
})();

/* ============================================================
   SCROLL / NAV / COUNTERS
   ============================================================ */
const nav=document.getElementById('nav');
addEventListener('scroll',()=>nav.classList.toggle('scrolled',scrollY>10),{passive:true});

/* ============================================================
   IN-PAGE NAVIGATION
   Clicking a header link used to land somewhere other than the section it
   named, and which links missed changed from one run to the next. Three
   things were fighting: the browser's own smooth scroll, scroll-snap
   pulling the landing to a nearby snap point, and — the real culprit —
   lazy images loading as the page flew past them, which grows the document
   and moves the target while the scroll is still in flight.

   So the jump is driven here instead: snapping is switched off for the
   duration, the target is scrolled to, and then its position is re-measured
   a few times and corrected until it settles. Presentation mode has its own
   navigation and is left alone.
   ============================================================ */
(function(){
  const OFFSET=72;                       // the header, plus a little air
  document.addEventListener('click', function(e){
    if(e.defaultPrevented) return;       // something else already owns it
    if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||e.button!==0) return;
    if(document.body.classList.contains('slides')) return;
    const a=e.target.closest('a[href^="#"]');
    if(!a) return;
    const id=a.getAttribute('href');
    if(!id || id==='#') return;
    let el=null;
    try{ el=document.querySelector(id); }catch(err){ return; }
    if(!el || el.hidden) return;
    e.preventDefault();
    window.__navTarget={ id:id, at:Date.now() };   /* the booth loader lands here again if the page re-flows */

    const html=document.documentElement;
    const snap=html.style.scrollSnapType;
    html.style.scrollSnapType='none';

    const target=()=>Math.max(0, el.getBoundingClientRect().top + scrollY - OFFSET);
    scrollTo({top:target(), behavior:'smooth'});

    let n=0;
    const settle=setInterval(function(){
      n++;
      const off=el.getBoundingClientRect().top - OFFSET;
      // 'auto' defers to the CSS scroll-behavior, which is smooth here — each
      // correction would restart an animation the next one interrupts, and
      // the scroll would never arrive. 'instant' is the one that lands.
      if(Math.abs(off)>2) scrollTo({top:Math.max(0, scrollY+off), behavior:'instant'});
      if(n>=8){
        clearInterval(settle);
        html.style.scrollSnapType=snap;
        try{ history.replaceState(null,'',id); }catch(err){}
      }
    }, 220);
  });
})();

/* ============================================================
   COLLAPSING NAV
   The animated-nav component's logic, verbatim: scrolling down past 150px
   collapses the bar and remembers where that happened; scrolling back up
   more than EXPAND_SCROLL_THRESHOLD from that point expands it again; and
   a click while collapsed expands it.

   It is applied to this page's own header rather than to the component's
   four-link demo bar, so nothing is lost — every link, both certification
   marks, Play & Win, the TV button and the burger are still there and come
   back with the same staggered motion.

   Cost: this listener reads window.scrollY and nothing else — no geometry,
   so it can never force a layout — and it only touches the DOM on the two
   frames where a threshold is actually crossed. Everything after that is
   CSS, contained to the header.
   ============================================================ */
(function(){
  /* The header stays open: the owner asked for it never to fold away. The fold code below is kept, switched
     off here, in case a booth ever wants it back. */
  const KEEP_OPEN=true;
  const navIn=document.getElementById('navIn');
  if(!navIn || KEEP_OPEN) return;
  const EXPAND_SCROLL_THRESHOLD=80;
  /* The component reacts to any change of direction, which assumes scrolling
     is monotonic. This page snaps (scroll-snap-type: y proximity), so the
     position jitters by a pixel or two as it settles, and a raw port flips
     state on that jitter — including re-collapsing the bar the instant you
     click the pill to open it. Movement under this many pixels is ignored
     and not counted, so jitter accumulates to nothing. */
  const DEADZONE=4;
  let expanded=true, lastY=scrollY, collapsedAt=0, holdUntil=0;

  const focusable=navIn.querySelectorAll('a,button');
  let animTimer=null;
  function setExpanded(on){
    if(on===expanded) return;
    expanded=on;
    // promote the row's layer for the length of the fold and no longer
    document.body.classList.add('nav-anim');
    clearTimeout(animTimer);
    animTimer=setTimeout(function(){ document.body.classList.remove('nav-anim'); }, 700);
    document.body.classList.toggle('nav-collapsed', !on);
    // keep the hidden links out of the tab order while they are not visible
    for(let i=0;i<focusable.length;i++){
      if(on) focusable[i].removeAttribute('tabindex');
      else focusable[i].setAttribute('tabindex','-1');
    }
  }

  addEventListener('scroll', function(){
    const y=scrollY, prev=lastY;
    if(Math.abs(y-prev)<DEADZONE) return;      // leaves lastY alone on purpose
    lastY=y;
    if(performance.now()<holdUntil) return;
    // an open mobile menu is the one thing that must not be folded away
    if(document.getElementById('navLinks').classList.contains('open')) return;
    if(expanded && y>prev && y>150){ setExpanded(false); collapsedAt=y; }
    else if(!expanded && y>prev){
      /* The component records the collapse point once and never moves it, so
         after a long scroll down the bar can only be recovered by clicking:
         "collapsedAt − y > 80" stays false everywhere below it. Following the
         deepest point instead makes the threshold mean what it reads like —
         scroll up 80px from wherever you are and the bar comes back. */
      if(y>collapsedAt) collapsedAt=y;
    }
    else if(!expanded && y<prev && (collapsedAt-y > EXPAND_SCROLL_THRESHOLD)){ setExpanded(true); }
  }, {passive:true});

  // clicking the pill brings the bar back; while expanded this is inert and
  // the click falls through to whatever link was actually pressed
  navIn.addEventListener('click', function(e){
    if(expanded) return;
    e.preventDefault(); e.stopPropagation();
    setExpanded(true);
    // a deliberate open must survive the snap settling underneath it
    lastY=scrollY; holdUntil=performance.now()+700;
  }, true);
})();
/* TV / KIOSK MODE — full-screens the whole showcase so a booth screen shows
   no browser chrome. The page itself is untouched: header, nav and chat all
   stay exactly as they are. The header button doubles as the way back out. */
(function(){
  const root=document.documentElement;
  const req=root.requestFullscreen||root.webkitRequestFullscreen||root.msRequestFullscreen;
  const exit=document.exitFullscreen||document.webkitExitFullscreen||document.msExitFullscreen;
  const btn=document.getElementById('tvBtn');
  function fsEl(){ return document.fullscreenElement||document.webkitFullscreenElement||document.msFullscreenElement; }
  const TV={
    supported:!!req,
    active(){ return !!fsEl(); },
    toggle(){
      if(!req) return;
      if(fsEl()){ exit.call(document); return; }
      const p=req.call(root);
      if(p&&p.catch) p.catch(()=>{});
    }
  };
  window.FACERINNA_TV=TV;
  if(!TV.supported) btn.hidden=true;
  /* Full screen used to only set a class that styled nothing, so the deck was
     never engaged: the page stayed one continuous scroll and a section ran
     straight into the next one. Going full screen turns the deck on; leaving
     turns it off again, but only if full screen is what turned it on. */
  let autoDeck=false;
  /* Leaving is normally the browser's job: Escape drops full screen, that
     fires fullscreenchange, and sync() takes the deck down with it. But if
     full screen was refused — a kiosk profile, an embedded webview, a policy —
     the button still turns the deck on and Escape then goes nowhere. This is
     the second way out for exactly that case. A dialog on top owns Escape
     first, and when we ARE in full screen the browser is already handling it. */
  /* Capture phase on purpose. The readers close themselves on Escape from
     ordinary listeners, and those are registered earlier in the file, so by
     the time a bubbling handler here ran the dialog would already be shut and
     the same keystroke would drop the deck as well. Capture sees the dialog
     while it is still open and stands down. */
  addEventListener('keydown', function(e){
    if(e.key!=='Escape') return;
    if(fsEl()) return;
    /* Every dialog that can be on top belongs in this list, not only the two
       that were here first. The chat panel and a segment's embed both sit
       over the deck; with them missing, Escape dropped the deck out of
       presentation and left the dialog open -- wrong in both directions. */
    if(document.querySelector('.bookmodal.open, .cmodal.open, .chat-panel.open, #segModal')) return;
    const d=window.__deck;
    if(d && d.mode()){ autoDeck=false; d.off(); }
  }, true);
  function syncDeck(on){
    const d=window.__deck; if(!d) return;
    if(on){ if(!d.mode()){ autoDeck=true; d.on('v'); } }
    else if(autoDeck){ autoDeck=false; d.off(); }
  }
  function sync(){
    const on=!!fsEl();
    document.body.classList.toggle('tv-mode', on);
    syncDeck(on);
    btn.classList.toggle('on', on);
    btn.setAttribute('aria-label', on?'Exit full screen':'Full screen TV mode');
    btn.title=on?'Exit full screen (Esc)':'Full screen (TV mode)';
    dispatchEvent(new Event('facerinna:tvchange'));
  }
  ['fullscreenchange','webkitfullscreenchange','MSFullscreenChange'].forEach(ev=>document.addEventListener(ev,sync));
  btn.addEventListener('click',()=>TV.toggle());
})();
/* PRESENTATION MODE — one section per screen, advancing vertically or
   horizontally. Switching direction changes which element does the
   scrolling (window vs body), so the deck is re-seated on whatever slide
   was showing rather than jumping back to the top. */
(function(){
  const ctl=document.getElementById('presCtl');
  if(!ctl) return;
  const bV=document.getElementById('presV'), bH=document.getElementById('presH'),
        bPrev=document.getElementById('presPrev'), bNext=document.getElementById('presNext'),
        countEl=document.getElementById('presCount');
  let mode=null;
  /* the events strip is three small cards: on a whole screen it is mostly empty, so the deck leaves it out */
  const slides=()=>Array.from(document.querySelectorAll('main > section, body > footer'))
                       /* nor anything taken off the page, in the portal or in the booth controls: it is not a slide */
                       .filter(el=>!el.hidden && el.id!=='eventsNow' && !el.classList.contains('no-deck') && !el.classList.contains('booth-sec-hidden'));

  /* Each slide's contents get a wrapper purely so the horizontal deck has a
     single element to scale. It is layout-neutral while --k is 1. */
  /* A slide can grow after fit() has already run — a lazy image arrives, the
     fan gallery finishes building — and the deck was relying on two timed
     retries to catch that. They were not late enough: the gallery still sat
     56px past its screen at 1366x768. Watching the wrappers is what actually
     covers it, whenever the content settles. */
  let fitting=false, roT=null;
  const ro = (typeof ResizeObserver==='function') ? new ResizeObserver(()=>{
    if(fitting||!mode) return;
    clearTimeout(roT);
    roT=setTimeout(()=>{
      // fit() resizes the wrappers itself, so only a slide that is actually
      // past its screen is worth reacting to — otherwise this feeds itself
      if(slides().some(sec=>sec.scrollHeight-sec.clientHeight>2)) fit();
    },120);
  }) : null;
  /* A ResizeObserver only reports an element's own box, and the fan gallery
     overflows through absolutely positioned cards — its wrapper never changes
     size, so nothing fires and the slide sat 56px past its screen. For that
     shape of content the only honest signal is the overflow itself, checked a
     few times while the slide settles and then left alone. */
  let settleT=null;
  function settleFits(){
    clearTimeout(settleT);
    let n=0;
    const step=()=>{
      if(!mode) return;
      if(slides().some(sec=>sec.scrollHeight-sec.clientHeight>2)) fit();
      if(++n<8) settleT=setTimeout(step,300);
    };
    settleT=setTimeout(step,300);
  }

  function ensureWrap(){
    slides().forEach(sec=>{
      if(sec.firstElementChild&&sec.firstElementChild.classList.contains('slide-fit')) return;
      const w=document.createElement('div');
      w.className='slide-fit';
      while(sec.firstChild) w.appendChild(sec.firstChild);
      sec.appendChild(w);
      if(ro) ro.observe(w);
    });
  }
  /* Scale-to-fit, two passes: widening the wrapper reflows the content
     shorter, so the first ratio is pessimistic and the second recovers it. */
  function fit(){
    // both decks scale now, not just the horizontal one
    const on = !!mode;
    fitting=true;
    slides().forEach(sec=>{
      const w=sec.firstElementChild;
      if(!w||!w.classList.contains('slide-fit')) return;
      w.style.marginBottom='';
      if(!on){ w.style.removeProperty('--k'); return; }
      const cs=getComputedStyle(sec);
      const avail=sec.clientHeight-parseFloat(cs.paddingTop)-parseFloat(cs.paddingBottom);
      if(avail<=0) return;
      /* Scale is solved against the SECTION's own overflow, not the wrapper's
         height. The wrapper can measure as fitting while the section still
         spills — a child's margin collapses out of the wrapper's box and is
         only ever charged to the section — and chasing that afterwards with
         the compensating margin made the two fight each other and oscillate.
         One quantity, measured where it actually shows.

         A transform changes what is DRAWN, not the layout box, so every trial
         also writes the margin that reserves the difference. Without it the
         section's overflow is not a truthful measure of what is on screen:
         negative for a shrunk slide (which would otherwise stay
         programmatically scrollable), positive for a grown one (which would
         otherwise spill off the bottom while reporting that it fits). */
      const set = k => {
        w.style.setProperty('--k',k);
        w.style.marginBottom=(w.offsetHeight*(k-1)).toFixed(1)+'px';
        return sec.scrollHeight-sec.clientHeight;
      };
      const FLOOR=0.30, CEIL=1.70;
      let k=1;
      if(set(1) > 1){
        // taller than its screen: shrink until it is not
        for(let pass=0;pass<6;pass++){
          const spill=sec.scrollHeight-sec.clientHeight;
          if(spill<=1) break;
          k=Math.max(FLOOR, k*avail/(avail+spill));
          if(set(k)<=1 || k<=FLOOR) break;
        }
      }else{
        /* Room to spare: grow into it so a short slide is not a band of
           content over half a blank screen. Widening happens by NARROWING the
           wrapper (width is 100%/k) and scaling it back up, so the content
           reflows at every trial and the largest k that still fits cannot be
           computed in one step — it is searched for. The ceiling is a
           judgement, not a measurement: past it the wrapper is narrow enough
           that a multi-column grid starts re-wrapping into a different layout
           rather than the same layout drawn larger. */
        /* Fitting is not only about height. Widening by 1/k narrows the
           wrapper, and past some point a grid stops being the same layout
           drawn larger and re-wraps into fewer columns — which the section's
           overflow cannot see, because a re-wrapped grid still fits. So the
           column count at k=1 is recorded and treated as part of "fits". */
        /* Count only the tracks that actually carry something. An auto-fit
           grid reports every potential track, collapsed ones as 0px, so a
           2-product series slide would otherwise be capped by the track count
           of the 5-product one and never grow past it. */
        const cols=e=>getComputedStyle(e).gridTemplateColumns
          .split(' ').filter(t=>parseFloat(t)>0).length;
        const grids=[...w.querySelectorAll('*')]
          .filter(e=>getComputedStyle(e).display==='grid')
          .map(e=>({el:e, cols:cols(e)}));
        const intact=()=>grids.every(g=>cols(g.el)===g.cols);
        // no slack on the way up: 1px of accepted spill is 1px of clipped content
        const ok=t=>set(t)<=0 && intact();
        let lo=1, hi=CEIL;
        if(ok(CEIL)) lo=CEIL;
        else for(let pass=0;pass<7;pass++){
          const mid=(lo+hi)/2;
          if(ok(mid)) lo=mid; else hi=mid;
        }
        k=lo; set(k);
      }
      if(k===1){ w.style.removeProperty('--k'); w.style.marginBottom=''; }
    });
    if(window.__heroPeek) window.__heroPeek();
    if(window.__fanFit) window.__fanFit();
    // let the observer settle on the sizes fit() just wrote before re-arming
    requestAnimationFrame(()=>{ fitting=false; });
  }

  function index(){
    const s=slides();
    if(!mode){
      const y=scrollY+90; let i=0;
      s.forEach((el,n)=>{ if(el.offsetTop<=y) i=n; });
      return i;
    }
    const horiz=mode==='h', size=horiz?innerWidth:innerHeight;
    return Math.round((horiz?document.body.scrollLeft:document.body.scrollTop)/size);
  }
  function show(i,smooth){
    const s=slides();
    i=Math.max(0,Math.min(s.length-1,i));
    const b=smooth?'smooth':'auto';
    if(!mode) scrollTo({top:Math.max(0,s[i].offsetTop-64), behavior:b});
    else if(mode==='h') document.body.scrollTo({left:i*innerWidth, behavior:b});
    else document.body.scrollTo({top:i*innerHeight, behavior:b});
    countEl.textContent=(i+1)+' / '+s.length;
    syncChips(i);
  }
  /* keep the series chips showing where the deck actually is */
  function syncChips(i){
    const chips=document.querySelectorAll('.rf-chip');
    if(!chips.length) return;
    const cur=slides()[i===undefined?index():i];
    /* the chat button is fixed, so it has to be told which slide is under it */
    document.body.classList.toggle('bleed-slide', !!mode && !!cur && cur.id==='top');
    const key=!cur ? null
      : cur.classList.contains('series-slide') ? cur.dataset.series
      : cur.id==='range' ? 'all' : null;
    chips.forEach(c=>c.setAttribute('aria-pressed', String(key!==null && c.dataset.filter===key)));
    // collapsing to "the active chip" is meaningless when none is active
    if(filterBar && key===null) filterBar.classList.remove('collapsed');
    /* key===null means the deck is somewhere the chips cannot act on, so the
       docked bar goes away entirely instead of hanging under the header on
       every slide. Only the docked copy: on the page the bar sits inside
       #range in the flow, and hiding it there would collapse the layout. */
    if(filterBar) filterBar.classList.toggle('filters-off', !!mode && key===null);
    document.body.classList.toggle('chips-off', !!mode && key===null);
  }
  /* The chip bar lives inside #range, which in the deck sits under a scaled
     wrapper — so it is moved out to <body> to dock, and put back on exit. */
  const filterBar=document.getElementById('rangeFilters');
  let filterHome=null;
  function dockFilters(on){
    if(!filterBar) return;
    if(on){
      if(!filterHome) filterHome={parent:filterBar.parentNode, next:filterBar.nextSibling};
      if(filterBar.parentNode!==document.body) document.body.appendChild(filterBar);
      filterBar.classList.add('filters-dock');
    }else{
      filterBar.classList.remove('filters-dock','collapsed','filters-off');
      if(filterHome && filterBar.parentNode!==filterHome.parent){
        filterHome.parent.insertBefore(filterBar, filterHome.next);
      }
    }
  }
  let barT=null;
  function barSettle(){
    clearTimeout(barT);
    if(!filterBar) return;
    barT=setTimeout(()=>{
      // only ever collapse to a chip that is actually showing something
      if(filterBar.querySelector('.rf-chip[aria-pressed="true"]')) filterBar.classList.add('collapsed');
    }, 4000);
  }
  function barWake(){ if(filterBar){ filterBar.classList.remove('collapsed'); barSettle(); } }
  if(filterBar){
    ['pointerenter','pointerdown','focusin'].forEach(ev=>filterBar.addEventListener(ev,barWake));
    filterBar.addEventListener('click',barSettle);
    barSettle();                       // collapses on the page as well as in the deck
  }
  addEventListener('facerinna:goto', e=>{
    const el=e.detail&&e.detail.el;
    if(!el) return;
    const i=slides().indexOf(el);
    if(i>=0) show(i,true);
    else el.scrollIntoView({behavior:'smooth',block:'start'});
  });
  function set(next){
    const at=index();
    mode=(mode===next)?null:next;
    document.documentElement.classList.toggle('slides-on', !!mode);
    document.body.classList.toggle('slides', !!mode);
    document.body.classList.toggle('slides-v', mode==='v');
    document.body.classList.toggle('slides-h', mode==='h');
    bV.setAttribute('aria-pressed', String(mode==='v'));
    bH.setAttribute('aria-pressed', String(mode==='h'));
    dockFilters(!!mode);
    if(mode) barSettle();
    requestAnimationFrame(()=>{
      if(mode) ensureWrap();
      fit();
      show(at,false);
      dispatchEvent(new Event('facerinna:tvchange'));
      // the shelf canvas and lazy images settle a beat later, so measure again
      setTimeout(fit,180); setTimeout(fit,600);
      if(mode) settleFits();
    });
  }
  bV.addEventListener('click',()=>set('v'));
  bH.addEventListener('click',()=>set('h'));
  /* set() is a toggle, so it cannot be told "be on" — full screen needs that */
  window.__deck={ on(m){ if(mode!==m) set(m); },
                  off(){ if(mode) set(mode); },
                  mode(){ return mode; },
                  /* The observer only reacts to a slide that is past its
                     screen, so content that shrinks back never wins its scale
                     back. Anything that knowingly changes a slide's height
                     both ways asks for the re-solve itself. */
                  refit(){ if(mode){ fit(); settleFits(); } } };
  bPrev.addEventListener('click',()=>show(index()-1,true));
  bNext.addEventListener('click',()=>show(index()+1,true));

  addEventListener('keydown',e=>{
    if(!mode) return;
    // the shelf and the quiz own their own arrow keys
    if(e.target&&e.target.closest&&e.target.closest('#shelfStage,input,textarea,select')) return;
    const fwd=e.key==='ArrowRight'||e.key==='ArrowDown'||e.key==='PageDown';
    const back=e.key==='ArrowLeft'||e.key==='ArrowUp'||e.key==='PageUp';
    if(!fwd&&!back) return;
    e.preventDefault();
    show(index()+(fwd?1:-1),true);
  });
  let lastKey=null;
  const tick=()=>{ if(mode) countEl.textContent=(index()+1)+' / '+slides().length; syncChips();
    /* The fan gallery lays itself out from the page's scroll position, so it
       only reaches its real height once the deck ARRIVES on it — after the
       settle window that follows entering the deck has already closed. Any
       arrival, by button or by snap, re-opens that window. */
    if(mode) settleFits();
    const k=filterBar&&filterBar.querySelector('.rf-chip[aria-pressed="true"]');
    const kk=k?k.dataset.filter:null;
    if(kk!==lastKey){ lastKey=kk; barSettle(); } };
  addEventListener('scroll',tick,{passive:true});
  document.body.addEventListener('scroll',tick,{passive:true});
  addEventListener('resize',()=>{ if(mode){ fit(); show(index(),false); } });
  // filtering the range changes how many slides there are
  addEventListener('facerinna:deckchange',()=>{
    if(!mode) return;
    ensureWrap(); fit(); show(index(),false); settleFits();
  });
  addEventListener('facerinna:tvchange',()=>{ if(mode) requestAnimationFrame(fit); });
  syncChips();

  /* ---- collapse when idle, drag by the grip ---------------------------- */
  const grip=document.getElementById('presGrip');
  let idleT=null;
  const settle=()=>{ clearTimeout(idleT); idleT=setTimeout(()=>ctl.classList.add('collapsed'), 3500); };
  const wake=()=>{ ctl.classList.remove('collapsed'); settle(); };
  ctl.addEventListener('pointerenter',wake);
  ctl.addEventListener('pointerdown',wake);
  ctl.addEventListener('click',settle);
  ctl.addEventListener('focusin',wake);
  settle();

  if(grip){
    let dragging=false, captured=false, moved=0, sx=0, sy=0, ox=0, oy=0, pid=null;
    grip.addEventListener('pointerdown', e=>{
      dragging=true; captured=false; moved=0; pid=e.pointerId;
      sx=e.clientX; sy=e.clientY;
      const r=ctl.getBoundingClientRect(); ox=r.left; oy=r.top;
      /* Capture straight away rather than after a few pixels: the grip is
         small, and a quick flick leaves it before a single move event lands
         on it, so a deferred capture never engages. Safe here because the
         grip navigates nothing — there is no click to swallow. */
      try{ grip.setPointerCapture(e.pointerId); captured=true; }catch(err){}
      e.preventDefault();
    });
    grip.addEventListener('pointermove', e=>{
      if(!dragging) return;
      const dx=e.clientX-sx, dy=e.clientY-sy;
      moved=Math.max(moved, Math.abs(dx)+Math.abs(dy));
      if(moved<=4) return;
      ctl.classList.add('dragging');
      const r=ctl.getBoundingClientRect();
      ctl.style.left=Math.max(6, Math.min(innerWidth-r.width-6, ox+dx))+'px';
      ctl.style.top =Math.max(6, Math.min(innerHeight-r.height-6, oy+dy))+'px';
      ctl.style.right='auto'; ctl.style.bottom='auto';
    });
    const endDrag=()=>{ if(!dragging) return; dragging=false; ctl.classList.remove('dragging'); settle(); };
    grip.addEventListener('pointerup', endDrag);
    grip.addEventListener('pointercancel', endDrag);
    /* No toggle-on-click here: pointerdown already expands the bar, so a tap
       would expand then immediately collapse it again. Idle handles closing. */
    addEventListener('resize',()=>{
      if(ctl.style.left==='') return;
      const r=ctl.getBoundingClientRect();
      ctl.style.left=Math.max(6, Math.min(innerWidth-r.width-6, r.left))+'px';
      ctl.style.top =Math.max(6, Math.min(innerHeight-r.height-6, r.top))+'px';
    });
  }
})();
document.getElementById('burger').addEventListener('click',()=>document.getElementById('navLinks').classList.toggle('open'));
document.querySelectorAll('.nav-links a').forEach(a=>a.addEventListener('click',()=>document.getElementById('navLinks').classList.remove('open')));
/* Someone already logged in to the portal on this browser is not asked to log in again: the header's link goes
   straight to the portal. (The portal itself still checks the sign-in; this only changes the word and the address.) */
(function(){
  var a=document.getElementById('portalLink'); if(!a) return;
  try{ var s=JSON.parse(localStorage.getItem('fx.portal.auth')||'null');
    if(s && s.access_token && s.refresh_token){ a.textContent='Portal'; a.href='portal/'; a.dataset.signedIn=''; } }catch(e){}
})();
/* the header's hover menus, for a tap and the keyboard as well: the button opens and closes its menu, Escape
   and a press anywhere else close it, and choosing a link closes it */
(function(){
  const groups=[...document.querySelectorAll('.nav-grp')];
  const shut=(but)=>groups.forEach(g=>{ if(g!==but){ g.classList.remove('open'); g.querySelector('.nav-grp-btn').setAttribute('aria-expanded','false'); } });
  groups.forEach(g=>{
    const b=g.querySelector('.nav-grp-btn');
    b.addEventListener('click',()=>{ const on=!g.classList.contains('open'); shut(g); g.classList.toggle('open',on); b.setAttribute('aria-expanded',String(on)); });
    g.addEventListener('mouseenter',()=>{ shut(g); b.setAttribute('aria-expanded','true'); });
    g.addEventListener('mouseleave',()=>{ if(!g.classList.contains('open')) b.setAttribute('aria-expanded','false'); });
    g.addEventListener('keydown',e=>{ if(e.key==='Escape'){ shut(null); b.focus(); b.blur(); } });
    g.querySelectorAll('a').forEach(a=>a.addEventListener('click',()=>{ shut(null); if(document.activeElement&&document.activeElement.blur) document.activeElement.blur(); }));
  });
  document.addEventListener('click',e=>{ if(!e.target.closest('.nav-grp')) shut(null); });
})();

const io=new IntersectionObserver((es)=>{es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target);}});},{threshold:.14});
/* A game's Booth button comes back to #game, not the top. The browser jumps
   there at load, but the page keeps growing above it for a moment as media
   and fonts settle, and the section drifts down the screen -- on the booth
   kiosk by half a screen. Once the load is done and things have stopped
   moving, land on it again. Same-page hash clicks never come through here. */
addEventListener('load',()=>{
  if(!location.hash) return;
  let el=null; try{ el=document.querySelector(location.hash); }catch(e){}
  if(!el) return;
  /* a visitor who has started to move the page is left where they are */
  let moved=false; ['wheel','touchmove','keydown'].forEach(t=>addEventListener(t,()=>{ moved=true; },{once:true,passive:true}));
  const again=()=>{ if(!moved) (placeOf(location.hash)||el).scrollIntoView({behavior:'instant',block:'start'}); };
  setTimeout(again,350); setTimeout(again,1200);
  /* on a first visit most of the page is held back until the booth's settings arrive (html.booth-wait, up to three seconds), and a part
     that is not drawn cannot be landed on: again once it is let go */
  const de=document.documentElement;
  if(de.classList.contains('booth-wait')){
    const let_go=new MutationObserver(()=>{ if(de.classList.contains('booth-wait')) return; let_go.disconnect(); again(); setTimeout(again,500); setTimeout(again,1500); });
    let_go.observe(de,{attributes:true,attributeFilter:['class']});
  }
});
document.querySelectorAll('.reveal').forEach(el=>io.observe(el));

function runCounter(el){
  const target=+el.dataset.count, suffix=el.dataset.suffix||'';const dur=1300,t0=performance.now();
  function step(now){const p=Math.min(1,(now-t0)/dur);const e=1-Math.pow(1-p,3);
    el.textContent=Math.round(target*e)+suffix;if(p<1)requestAnimationFrame(step);}
  requestAnimationFrame(step);
}
const cIO=new IntersectionObserver((es)=>{es.forEach(e=>{if(e.isIntersecting){runCounter(e.target);cIO.unobserve(e.target);}});},{threshold:.6});
document.querySelectorAll('[data-count]').forEach(el=>cIO.observe(el));

/* a part that is not drawn (hidden, or shown inside another one on a phone) is nowhere, not at the top */
const secs=['range','heroes','evidence','clinic','qrcore','talk','game','contact'].map(id=>document.getElementById(id));
addEventListener('scroll',()=>{
  let cur='';secs.forEach(s=>{if(s&&s.offsetHeight&&scrollY>=s.offsetTop-120)cur=s.id;});
  document.querySelectorAll('.nav-lk').forEach(a=>a.classList.toggle('active',a.getAttribute('href')==='#'+cur));
});


/* ============================================================
   CLINICAL DATA — from FACERINNA clinic booklets (Niacinamide
   & B5 Series) and the brand dossier reference list. Each study
   cites its lab + report number.
   ============================================================ */
const SGS='SGS-CSTC Standards Technical Services, Guangzhou';
const BAOHUA='Guangdong Baohua Testing Center Co., Ltd';
function patchSGS(report,date){return {kind:'patch',title:'Patch test — zero irritation',
  sub:'Single application, 24h occlusion · sensitive skin · dermatologically tested',
  stats:[['0%','Irritation observed (erythema, scaling, oedema)'],['33','Sensitive-skin subjects'],['3','Timepoints: 0.5h · 24h · 48h']],
  tps:['0.5h','24h','48h'], tpLabel:'No reaction',
  report:report, lab:SGS, date:date};}
function colipa(subjects,report,date,lab){return {kind:'patch',title:'COLIPA 48H patch test — Grade 0',
  sub:'Dermatologist-supervised patch test on sensitive-skin subjects',
  stats:[['0%','Irritation observed in all subjects'],[String(subjects),'Sensitive-skin subjects'],['Grade 0','At every evaluation timepoint']],
  tps:['0.5h','48h','72h'], tpLabel:'Grade 0 · No reaction',
  report:report, lab:lab||'Bureau Veritas', date:date};}
const SKINPROOF='Skinproof Clinical Testing Laboratory', EQUILAB='PT Equilab International', UKM='INBIOSIS, Universiti Kebangsaan Malaysia';
/* the 28-day comedogenicity study: the average number of lesions at the start and at the end, counted by a dermatologist */
function comedo(subjects,from,to,p,agree,report,date){return {kind:'efficacy',title:'28-day non-comedogenic study',
  sub:subjects+' · continuous use · lesions counted by a dermatologist',
  stats:[[from+' → '+to,'Average skin lesion count, start to day 28 ('+p+')'],['100%','Satisfied overall at day 28']],
  notes:['Assessed as non-comedogenic',agree,'No adverse events during the study'],
  report:report, lab:BAOHUA, date:date};}
const CLIN = {
 "2% Niacinamide Power Bright Cleanser":{studies:[
   {kind:'efficacy',title:'28-day clinical efficacy',sub:'31 subjects (24–50 y) · continuous use · Aug–Sep 2025',
    metrics:[['Skin hydration',30.95],['Skin glossiness (radiance)',26.64],['Sebum level (oil control)',-40.29],['Melanin — acne marks',-14.57],['Lactic-acid sting score',-43.16]],
    notes:['>85% of subjects positive on all efficacy areas','0 adverse events · non-comedogenic'],
    report:'E202501348',lab:BAOHUA},
   patchSGS('GZCPCH25005558-08_EN','Aug 2025')]},
 "10% Niacinamide 3% TXA Bright Dark Spot Serum":{studies:[
   {kind:'efficacy',title:'28-day clinical efficacy — all endpoints P < 0.01',sub:'30 subjects (21–49 y, avg 33.6) · dullness, spots, oiliness, enlarged pores',
    metrics:[['Skin hydration',49.41],['Sebum level (oil control)',-52.25],['Melanin (dark-spot fading)',-18.97],['Pore count',-9.31],['Pore area',-9.17],['Brightness (L* value)',3.42],['Skin lesions (non-comedogenic)',-46.15]],
    notes:['No adverse events reported during the study'],
    selfEval:['100% — long-lasting hydration','96.67% — skin looks brighter','96.67% — dark spots look faded','100% — smoother, more refined skin'],
    report:'E202501288',lab:BAOHUA},
   patchSGS('GZCPCH25005558-07_EN','Aug 2025')]},
 "5% Niacinamide 1% TXA Bright Dark Spot Moisturizer":{studies:[
   {kind:'efficacy',title:'28-day clinical efficacy — all endpoints P < 0.01',sub:'32 subjects (29–50 y, avg 40.4) · facial dullness, roughness, dryness, spots',
    metrics:[['Skin hydration',25.67],['Skin glossiness',69.24],['Melanin (dark-spot fading)',-10.30],['Texture roughness (Ra)',-12.02],['Pore count',-7.27],['Pore area',-5.85],['Skin lesions (non-comedogenic)',-76.92]],
    notes:['No increase in skin lesions — no acne or clogged pores observed'],
    selfEval:['100% — satisfied with moisture, brightness & smoothness','100% — does not cause acne or clog pores'],
    report:'E202501278',lab:BAOHUA},
   patchSGS('GZCPCH25004742-01_EN','Jul 2025')]},
 "Niacinamide Brightening Serum Sunscreen SPF50 PA++++":{studies:[
   {kind:'efficacy',title:'28-day brightening & comfort profile',sub:'32 subjects · sensitive-skin-screened · NPRA NOT250607035K',
    metrics:[['Sting tolerance',48.8],['Skin tone (ITA°)',12.5],['Melanin',-11.1],['Dullness (b*)',6.2],['Brightness (L*)',4.1]],
    notes:['5 UV filters independently assayed — 13.71% total organic filter load','Free from heavy metals & 1,4-dioxane · verified by two independent sensitive-skin panels (SGS & EQUILAB)','Consumer panel (n=32, D28): 100% agreement on non-sticky feel, brightening & non-comedogenic'],
    report:'G. Baohua, 2025',lab:BAOHUA},
   {kind:'spf',title:'In-vivo SPF evaluation — ISO 24444:2019',sub:'10 healthy subjects · double-blind · dermatologist-supervised (Dr. Indrawati Widjaja, Sp.KK)',
    target:50, achieved:63.8,
    stats:[['63.8','Mean in-vivo SPF value'],['+13.8','Above the SPF 50 target'],['CI < 17%','Meets ISO 24444 requirements']],
    notes:['Individual SPFi range: 50.0 – 72.7','Official conclusion: complies with ISO 24444'],
    report:'SPF.PDD.R.590',lab:'Skinproof Clinical Testing Laboratory',date:'Aug 2025'},
   {kind:'spf',title:'In-vivo UVA evaluation · ISO 24442',sub:'10 healthy subjects (women, 19–43 y)',
    stats:[['17.2','Mean in-vivo UVA protection factor (UVA-PF)'],['PA++++','The rating for a UVA-PF of 16 or more'],['CI < 17%','Meets ISO 24442 requirements']],
    report:'SPF.PDD.R.591',lab:SKINPROOF,date:'Oct 2025'},
   patchSGS('GZCPCH25005220-01_EN','Jul 2025')]},
 "5% B5 Centella Calming Gel Cream":{studies:[
   {kind:'efficacy',title:'Immediate relief — single application',sub:'30 subjects · post redness-challenge · NPRA NOT260105619K',
    metrics:[['Barrier (TEWL) @1h',-22.34],['Redness (hemoglobin) @1h',-18.05],['Redness @15min',-8.80],['Red area @1h',-21.52]],
    notes:['Powered by SymCalmin® — patented anti-redness active (INCI: Hydroxyphenyl Propamidobenzoic Acid), targets histamine release'],
    report:'E202600150',lab:BAOHUA,date:'Mar 2026'},
   {kind:'efficacy',title:'7-day sustained results',sub:'30 subjects · continuous use',
    metrics:[['Papule volume',-47.10],['Barrier (TEWL)',-24.37],['Redness (hemoglobin)',-17.02],['Pore count',-7.67],['Roughness',-12.42]],
    notes:['Consumer panel (n=30, D3 & D7): 100% agreement across all 20 self-assessment items','ISGA response: 60% of subjects at Day 7'],
    report:'E202600150',lab:BAOHUA,date:'Mar 2026'},
   comedo('33 subjects (4M/29F, 21–50 y)','1.1','0.6','P = 0.048','96.97–100% agreement on all 7 self-assessment items','E202600615','Jul 2026'),
   colipa('31 (6M/25F, 25–59 y)','(6626) 014-0790','Jan 2026'),
   colipa('25 (48h occlusive Finn-chamber, ICDRG)','CR.205E/EQL/2025','Apr 2026','PT Equilab International')]},
 "5% B5 Niacinamide Bright Barrier Cream":{studies:[
   {kind:'efficacy',title:'Immediate hydration — single application',sub:'31 subjects',
    metrics:[['Hydration @15sec',112.03],['Hydration @3min',56.35]],
    report:'E202600151',lab:BAOHUA,date:'Mar 2026'},
   {kind:'efficacy',title:'7-day clinical efficacy',sub:'31 subjects · continuous use',
    metrics:[['Redness (hemoglobin)',-57.38],['Sting tolerance',39.29],['Dark spots (melanin)',-17.30],['Barrier (TEWL)',-13.70],['Pore count',-6.32],['Pore area',-5.29],['Skin tone (ITA°) @3d',1.37]],
    notes:['Brightness (L*) +0.83% and dullness (b*) +2.20% measured at Day 3','Consumer panel (n=31, D7): 100% agreement across texture, hydration, brightening, redness, sensitivity, tolerance & comedogenicity'],
    report:'E202600151',lab:BAOHUA,date:'Mar 2026'},
   comedo('31 subjects (3M/28F, 20–49 y)','0.8','0.5','P = 0.013','96.77–100% agreement on all 7 self-assessment items','E202600614','Jul 2026'),
   colipa('31 (25–59 y, avg 42.1)','(6626) 014-0791','Jan 2026'),
   colipa('25 — no subject reached a positive ICDRG grade','CR.205E/EQL/2025','Apr 2026','PT Equilab International')]},
 "5% B5 Intensive Barrier Cream":{studies:[
   {kind:'efficacy',title:'Immediate relief & anti-itch — single application',sub:'30 subjects · post redness-modeling · anti-itch histamine-challenge sub-study (forearm)',
    metrics:[['Redness',-16.19],['Barrier (TEWL)',-13.71],['Hydration',37.46],['Redness (hemoglobin)',-10.29],['Itch (pruritus, forearm)',-85.56],['Barrier (TEWL, forearm)',-36.97]],
    notes:['Anti-itch sub-study measured on a tape-stripped, histamine-challenged forearm site, not the face'],
    report:'E202600409a',lab:BAOHUA,date:'May 2026'},
   {kind:'efficacy',title:'7-day sustained results',sub:'30 subjects · continuous use',
    metrics:[['Hydration',29.99],['Redness (hemoglobin)',-18.63]],
    notes:['Consumer panel (n=30, D7): 100% agreement on 16 of 19 self-assessment items'],
    report:'E202600409a',lab:BAOHUA,date:'May 2026'},
   comedo('32 subjects (4M/28F, 30–48 y)','0.9','0.4','P = 0.015','96.88–100% agreement on all 7 self-assessment items','E202600613','Jul 2026'),
   colipa('31 (4M/27F, 20–57 y)','(6626) 099-1225','Apr 2026'),
   colipa('25 — MCII 0.00, matches saline exactly','CR.205G/EQL/2025','Apr 2026','PT Equilab International')]},
 "FACERINNA B5 TRIPLE BARRIER REPAIR FACE & BODY LOTION":{studies:[
   {kind:'efficacy',title:'5 minutes after one use',sub:'31 subjects (5M/26F, 21–50 y) · sensitive skin · skin first warmed or challenged with histamine',
    metrics:[['Skin hydration',42.43],['Barrier (TEWL), arm',-32.07],['Redness (haemoglobin), arm',-17.79],['Red area',-15.96],['Redness (haemoglobin), face',-11.17]],
    notes:['Compared with the skin straight after the warming or the histamine, before the lotion went on','No adverse events during the study'],
    report:'E202600843c',lab:BAOHUA,date:'Nov 2026'},
   {kind:'efficacy',title:'7-day clinical efficacy',sub:'31 subjects · continuous use',
    metrics:[['Sting score (tolerance)',-25.59],['Redness (a* value)',-15.61],['Red area',-15.14],['Barrier (TEWL)',-13.42],['Skin hydration',11.60],['Skin glossiness',11.48],['Redness (haemoglobin)',-6.00]],
    selfEval:['100% · better hydration','100% · less redness','100% · light, not greasy','100% · suitable for sensitive skin'],
    report:'E202600843c',lab:BAOHUA,date:'Nov 2026'},
   comedo('31 subjects (5M/26F, 21–50 y)','2.7','0.8','P < 0.001','96.77–100% agreement on the self-assessment items about breakouts and clogged pores','E202600843c','Nov 2026'),
   {kind:'invitro',title:'In-vitro moisture retention',sub:'Weighing method · laboratory test, not on skin',
    stats:[['79.5%','Moisture held after 12 hours'],['64.2%','After 36 hours'],['59.0%','After 48 hours']],
    notes:['1% glycerin in the same test: 77.6%, 61.9% and 55.9%'],
    report:'E202600843a',lab:BAOHUA,date:'Oct 2026'},
   colipa('31 (4M/27F, 20–58 y)','66261831329','Jul 2026')]},
 "Retinol Anti-Aging Serum":{studies:[
   {kind:'efficacy',title:'28-day clinical study — all endpoints P < 0.001',sub:'30 subjects (27–50 y) · sensitive skin included · Antera 3D, VISIA, TEWL & elasticity probes',
    metrics:[['Wrinkle depression volume',-44.40],['Average wrinkle depth',-42.47],['Sting-test tolerance',48.72],['Skin barrier (TEWL)',41.32],['Skin firmness (F4)',29.13],['Roughness (Ra)',-15.39],['Skin elasticity (R2)',14.33],['Skin tone (ITA°)',7.85]],
    notes:['Dermatologist grading: significant improvement in crow\'s feet, under-eye wrinkles & nasolabial folds','Redness: haemoglobin −15.79%, a* value −12.86%','Non-comedogenic · 0 adverse events · satisfaction > 90%','See the interactive VISIA before/after in the Clinical Evidence section'],
    selfEval:['100% positive — anti-wrinkle','100% — firming & elasticity','100% — brightening & repairing','100% — sensitive-skin suitability'],
    report:'E202501286',lab:BAOHUA,date:'2025'},
   patchSGS('GZCPCH25005558-06_EN','Aug 2025')]},
 "Retinol Anti-Aging Moisturizer":{studies:[
   {kind:'efficacy',title:'28-day clinical efficacy',sub:'31 subjects · continuous use · Jul 17 – Aug 14 2025',
    metrics:[['Skin gloss',70.79],['Skin hydration',41.27],['Wrinkle depth',-39.19],['Skin firmness (F4)',29.77],['Skin elasticity (R2)',14.72],['Roughness (Ra)',-12.37],['Skin tone (ITA°)',7.20]],
    notes:['0 new acne — clinically non-comedogenic','No adverse events reported during the study'],
    report:'E202501279',lab:BAOHUA,date:'Aug 2025'},
   patchSGS('GZCPCH25004933-02_EN','Jul 2025')]},
 "Ceramide B5 Balancing Moisturizer":{studies:[
   {kind:'efficacy',title:'28-day barrier & hydration profile',sub:'31 subjects · sensitive-skin-screened · NPRA NOT251008925K',
    metrics:[['Hydration @4h (single use)',85.1],['Sting tolerance',59.6],['Hydration',57.9],['Excess oil',-53.4],['Barrier (TEWL)',-28.8],['Redness',-13.5]],
    notes:['Zero positive reactions on an independent 25-subject panel (Equilab, 2025)','48h patch test reviewed under dermatological control by Dr. H. Tian (SGS-CSTC)','Non-sensitizing — OECD 2-of-3 Defined Approach · no adverse events across the study','Consumer panel (n=31, D28): 100% agreement on hydration, oil balance, sensitivity & tolerance'],
    report:'E202501296',lab:BAOHUA},
   {kind:'efficacy',title:'4-week hydration study',sub:'16 women (25–55 y) · twice a day on the face',
    metrics:[['Skin hydration @4wk',36.15],['Skin hydration @2wk',23.13]],
    notes:['Highly significant increase (P < 0.0001)','Barrier water loss (TEWL) did not change significantly in this study','No adverse events during the study'],
    report:'INB/FITO/2026/07',lab:UKM,date:'Aug 2026'},
   {kind:'patch',title:'Patch test — 96.97% no reaction',
    sub:'Single application, 24h occlusion · 33 sensitive-skin subjects (25F/8M, 25–57 y)',
    stats:[['96.97%','No reaction (32/33 subjects)'],['3.03%','One subject: mild grade-1 erythema (0.5–48h)'],['0','Reactions in negative control']],
    report:'GZCPCH25004933-01_EN',lab:SGS,date:'Jul 16 2025'},
   {kind:'invitro',title:'Full-thickness skin model · EpiDermFT™',sub:'Reconstructed human skin · laboratory test, not on people',
    stats:[['103.1%','Tissue viability (not harmful to the tissue)'],['5.39×','Claudin-1, a barrier gene (P < 0.0001)'],['0.10×','IL-8, an inflammation signal (P < 0.0001)']],
    notes:['Compared with untreated tissue','Filaggrin did not change significantly (1.23×, P = 0.55); IL-1α, another inflammation signal, rose (2.01×, P = 0.005)'],
    report:'INB/FITO/2026/08',lab:UKM,date:'Aug 2026'},
   {kind:'invitro',title:'In-vitro skin sensitization — ARE-Nrf2 KeratinoSens™',sub:'OECD TG 442D · Defined Approach Key Event 2 (part 1 of 2)',
    notes:['No luciferase induction above 1.5-fold at any of 12 tested concentrations (Imax 1.09) — prediction NEGATIVE / non-sensitizer','Non-animal / cruelty-free test method'],
    report:'INB/FITO/2026/06',lab:'INBIOSIS, Universiti Kebangsaan Malaysia',date:'May 2026'},
   {kind:'invitro',title:'In-chemico skin sensitization — ADRA',sub:'OECD TG 442C Appendix 1 · Defined Approach Key Event 1 (part 2 of 2)',
    notes:['Mean peptide depletion 1.4% — well under the 4.9% cut-off — prediction NEGATIVE / non-sensitizer','Combined "2-out-of-3 Defined Approach" non-sensitizer conclusion together with the KeratinoSens™ result above','Non-animal / cruelty-free test method'],
    report:'INB/FITO/2026/05',lab:'INBIOSIS, Universiti Kebangsaan Malaysia',date:'May 2026'},
   {kind:'invitro',title:'In-vitro eye irritation — EpiOcular™ EIT',sub:'OECD TG 492 · reconstructed human cornea-like epithelium',
    stats:[['85.0%','Mean relative tissue viability — classified NON-IRRITANT'],['100%','Negative-control viability'],['23.2%','Positive-control viability (confirms assay validity)']],
    notes:['Non-animal eye-safety testing method'],
    report:'INB/FITO/2026/04',lab:'INBIOSIS, Universiti Kebangsaan Malaysia',date:'May 2026'},
   {kind:'invitro',title:'In-vitro skin irritation — EpiDerm™ SIT',sub:'OECD TG 439 · reconstructed human epidermis model',
    stats:[['102.4%','Mean relative tissue viability — classified NON-IRRITANT'],['100.0%','Negative-control viability'],['8.5%','Positive-control viability (confirms assay validity)']],
    notes:['Well above the 50% viability non-irritant threshold','Non-animal skin-safety testing method'],
    report:'INB/FITO/2026/03',lab:'INBIOSIS, Universiti Kebangsaan Malaysia',date:'May 2026'}]},
 "Ceramide B5 Balancing Toner":{studies:[
   {kind:'efficacy',title:'28-day clinical efficacy — statistically significant',sub:'30 subjects (4M/26F, 23–45 y, avg 36.5) · Jul 20 – Aug 17 2025',
    metrics:[['Skin hydration',47.01],['Oil control',-59.73],['Redness & sting',-32.19],['Skin barrier (TEWL)',-24.28]],
    notes:['>90% positive feedback on all key parameters','Non-comedogenic · no adverse events'],
    report:'E202501297',lab:BAOHUA},
   patchSGS('GZCPCH25005558-02_EN (33/33 no reaction)','Aug 2025')]},
 "Low pH B5 Gel Cleanser":{studies:[
   {kind:'efficacy',title:'28-day clinical efficacy — P < 0.001',sub:'30 subjects (25F/5M) · dermatological test',
    metrics:[['Skin hydration',25.79],['Sting score (6 → 3)',-46.58],['Redness — a* value',-19.52],['Redness — haemoglobin',-12.05]],
    notes:['Non-comedogenic — no increase in acne lesions','Zero adverse reactions · >90% subject approval'],
    report:'E202501350',lab:BAOHUA},
   patchSGS('GZCPCH25005558-01_EN (33/33 no reaction · sample at 1%)','Aug 2025')]},
 "Salicylic Acid Acne Gel Cleanser":{studies:[
   {kind:'efficacy',title:'28-day clinical efficacy — P < 0.01',sub:'31 subjects (9M/22F, 18–50 y, avg 34.6) · instrumental + dermatologist assessment',
    metrics:[['Acne bump volume',-80.59],['Acne bump height',-59.62],['Sting score (tolerance)',-40.01],['Oil content',-24.87],['Skin hydration',22.65],['Melanin — acne marks',-13.65]],
    notes:['Dermatologist assessment: 64.52% of subjects cured or significantly improved at day 28 (38.71% at day 14)'],
    selfEval:['100% — mild & non-irritating','100% — reduces acne symptoms','100% — hydration & smoothness','100% — suitable for sensitive skin'],
    report:'E202501349',lab:BAOHUA,date:'Aug 2025'},
   patchSGS('GZCPCH25005558-03_EN','Aug 2025')]},
 "Salicylic Acid Acne Toner":{studies:[
   {kind:'efficacy',title:'28-day clinical efficacy — P < 0.01',sub:'31 subjects (23F/8M, 18–45 y, avg 31.9) · acne-prone & sensitive skin',
    metrics:[['Acne bulge volume',-69.61],['Max acne height',-57.24],['Oil content',-49.15],['Sting score (sensitivity)',-45.28],['Blackhead count',-38.81],['Skin hydration',38.28],['Barrier (TEWL)',-20.10],['Texture roughness (Ra)',-14.90]],
    notes:['Acne clinic improvement: 61.29% at day 28 (29.03% at day 14)','Non-comedogenic — lesion count decreased throughout'],
    selfEval:['96.77% — overall satisfaction','>85% — oil control, acne & blackheads, pores, mildness'],
    report:'E202501298',lab:BAOHUA},
   patchSGS('GZCPCH25005558-04_EN','Aug 2025')]},
 "2% Salicylic Acid Acne Serum":{studies:[
   {kind:'efficacy',title:'28-day clinical efficacy — P < 0.001',sub:'30 subjects (25F/5M, 18–45 y, avg 34.2) · Antera 3D + VISIA imaging',
    metrics:[['Acne bump volume',-76.72],['Acne bump height',-59.58],['Skin glossiness',50.61],['Sting score (tolerance)',-44.92],['Barrier (TEWL)',-28.36],['Melanin — acne marks',-24.87],['Redness (chromaticity)',-17.43],['Redness (haemoglobin)',-14.06]],
    notes:['ISGA grading at Day 28: 70% of subjects cured or markedly effective','NPRA notification NOT260703065K · composition verified by CTI (pH 5.6, heavy metals & 1,4-dioxane not detected)','Zero reactions in two independent safety panels — 33/33 each (SGS & EQUILAB) · sting tolerance +44.9%','No adverse events reported during the study'],
    selfEval:['100% — roughness, acne & marks improved','100% — mild, non-irritating, sensitive-skin suitable','94–100% — improvements across all categories'],
    report:'E202501287',lab:BAOHUA},
   patchSGS('GZCPCH25005558-05_EN','Aug 2025')]},
 "Salicylic Acid Acne Moisturizer":{studies:[
   {kind:'efficacy',title:'28-day clinical efficacy — P < 0.001',sub:'30 subjects (8M/22F, 18–44 y) · Jul 19 – Aug 16 2025',
    metrics:[['Acne bump volume',-80.98],['Acne bump height',-61.98],['Sting tolerance',43.49],['Skin glossiness',41.82],['Barrier (TEWL)',-32.92],['Skin hydration',24.34],['Melanin — dark spots',-20.45],['Redness (haemoglobin)',-17.45],['Texture roughness (Ra)',-15.76]],
    notes:['Clinical skin-lesion improvement: 76.67% of subjects cured or significantly improved at day 28','Non-comedogenic · no adverse events'],
    selfEval:['100% — overall satisfaction','100% — moisturising, brighter & glowing, smoother','100% — mild, non-irritating, no clogged pores'],
    report:'E202501289',lab:BAOHUA},
   patchSGS('GZCPCH25004964-01_EN','Jul 2025')]},
 "2% Salicylic Acid Dual-Action Acne Spot Gel":{studies:[
   {kind:'efficacy',title:'14-day clinical efficacy',sub:'30 subjects (2M/28F, 26–47 y) · acne and sensitive skin · instrumental + dermatologist assessment',
    metrics:[['Acne bump volume',-63.89],['Acne bump height',-47.68],['Sting score (tolerance)',-38.61],['Barrier (TEWL)',-33.34],['Redness (haemoglobin)',-25.42],['Melanin (acne marks)',-24.33],['Redness (a* value)',-21.19],['Texture roughness (Ra)',-16.13]],
    notes:['Dermatologist assessment: 66.67% of subjects fully recovered or significantly improved at day 14 (30.00% at day 7)','No adverse events during the study'],
    selfEval:['100% · soothes acne','100% · less redness','100% · helps fade acne marks','100% · smoother skin'],
    report:'E202600153',lab:BAOHUA,date:'Mar 2026'},
   {kind:'efficacy',title:'12 hours after a single use',sub:'10 subjects (2M/8F, 21–42 y) · oily skin with acne',
    metrics:[['Acne bump volume',-15.60],['Redness (haemoglobin)',-15.56],['Acne bump height',-13.63],['Texture roughness (Ra)',-9.58],['Redness (a* value)',-7.97]],
    notes:['Oil after 12 hours: up 2 μg/cm² where the gel was applied, up 37 μg/cm² where it was not','No adverse events during the study'],
    report:'E202600579',lab:BAOHUA,date:'Jun 2026'},
   comedo('30 subjects (4M/26F, 19–43 y)','3.0','1.3','P < 0.001','93.33–100% agreement on all 7 self-assessment items','E202600816','Oct 2026'),
   {kind:'patch',title:'48h occlusive patch test · non-irritating',sub:'25 subjects with sensitive skin (10M/15F, 19–47 y)',
    stats:[['0.01','Mean irritation index (0.00–0.08 is non-irritating)'],['0','Adverse events']],
    notes:['Dermatologically and clinically tested · suitable for sensitive skin'],
    report:'CR.205G/EQL/2025',lab:EQUILAB,date:'Apr 2026'}]},
 "Tinted Serum Sunscreen SPF50":{studies:[
   {kind:'spf',title:'In-vivo SPF evaluation · ISO 24444',sub:'10 healthy subjects (women, 25–48 y)',
    target:50, achieved:59.2,
    stats:[['59.2','Mean in-vivo SPF value'],['+9.2','Above the SPF 50 target'],['CI 7.9%','Within the ISO 24444 limit of 17%']],
    report:'SPF.PDD.R.129',lab:SKINPROOF,date:'Feb 2026'},
   {kind:'invitro',title:'In-vitro SPF and UVA',sub:'Laboratory test, not on skin',
    stats:[['76.8','In-vitro SPF, the lower of two readings'],['PA++++','In-vitro UVA rating']],
    notes:['An in-vivo UVA result (ISO 24442) is not on file yet'],
    report:'SIG.LHP.I.2026.151013061',lab:'PT Saraswanti Indo Genetech',date:'Jan 2026'},
   colipa('31 (2M/29F, 28–57 y) · shade 02 Neutral','66263091524','Nov 2026')]},
 "Acne Defense Matte Serum Sunscreen SPF50":{studies:[
   {kind:'efficacy',title:'28-day clinical efficacy',sub:'31 women (20–46 y, avg 35.2) · oily skin with acne, sensitive skin · instrumental + dermatologist assessment',
    metrics:[['Acne bump volume @7d',-48.26],['Skin glossiness @28d',44.04],['Sting score @28d',-34.68],['Acne bump height @7d',-32.28],['Skin hydration @7d',28.25],['Texture roughness (Ra) @28d',-18.76],['Redness (a* value) @7d',-17.53],['Sebum level (oil control) @7d',-16.52],['Pore area @28d',-12.38],['Redness (haemoglobin) @7d',-11.43],['Pore count @28d',-10.10]],
    notes:['Oil level 11.65% lower one minute after application','Average skin lesion count 2.1 at the start, 1.0 at day 28 (P = 0.001): assessed as non-comedogenic','96.77% satisfied overall at day 28 · no adverse events during the study'],
    report:'E202600747',lab:BAOHUA,date:'Oct 2026'},
   {kind:'patch',title:'COLIPA 48h patch test — 0% reactions',
    sub:'31 sensitive-skin subjects (20–58 y), Bergman-screened',
    stats:[['0/31','Adverse reactions reported'],['100%','Reaction-free']],
    notes:['Dermatologically tested · suitable for sensitive skin','Formulated with next-gen filters (Tinosorb S/M, Uvinul A Plus)','SPF, water-resistance and UVA (PA) test results are not on file yet'],
    report:'66261741562',lab:'Bureau Veritas',date:'Jul 2026'}]},
 "Physical Defense Barrier Serum Sunscreen SPF50":{studies:[
   {kind:'efficacy',title:'28-day clinical efficacy',sub:'32 subjects (5M/27F, 19–45 y) · oily skin with acne, sensitive skin',
    metrics:[['Sting score @28d',-45.22],['Sebum level (oil control) @7d',-29.47],['Redness (haemoglobin) @28d',-25.84],['Redness (a* value) @28d',-20.20],['Barrier (TEWL) @7d',-18.20]],
    notes:['Average skin lesion count 3.7 at the start, 0.9 at day 28 (P < 0.001): assessed as non-comedogenic','No adverse events during the study'],
    selfEval:['100% · light, not greasy','100% · controls oil','100% · suitable for sensitive skin','100% · satisfied overall'],
    report:'E202600686',lab:BAOHUA,date:'Sep 2026'},
   {kind:'spf',title:'In-vivo SPF evaluation — ISO 24444',sub:'100% mineral · Zinc Oxide + Titanium Dioxide · AvoBrite™ photostable UV-boosting technology',
    target:50, achieved:56.3,
    stats:[['56.3','Mean in-vivo SPF value'],['+6.3','Above the SPF 50 target'],['55.5%','Water resistance retained after 40-min immersion (ISO 16217)']],
    notes:['SPF 31.7 measured after 40-minute water immersion','US-patented AvoBrite™ photostable UV-boosting technology','An in-vivo UVA result (ISO 24442) is not on file yet'],
    report:'GXYZ2606090009EN',lab:'Guangdong Youzhi Testing Technology Co., Ltd.',date:'Aug 2026'},
   {kind:'spf',title:'In-vivo SPF evaluation · second laboratory · ISO 24444',sub:'10 healthy subjects (women, 19–47 y)',
    target:50, achieved:55.0,
    stats:[['55.0','Mean in-vivo SPF value'],['+5.0','Above the SPF 50 target'],['CI < 17%','Meets ISO 24444 requirements']],
    report:'SPF.PDD.R.309',lab:SKINPROOF,date:'May 2026'},
   {kind:'patch',title:'COLIPA 48h patch test — 0% reactions',
    sub:'31 sensitive-skin subjects (20–58 y), Bergman-screened',
    stats:[['0/31','Adverse reactions reported'],['100%','Reaction-free']],
    notes:['Dermatologically tested · suitable for sensitive skin'],
    report:'66261741561',lab:'Bureau Veritas',date:'Jul 2026'}]},
 "Amino Acid pH-Balanced Cream Cleanser":{studies:[
   {kind:'efficacy',title:'28-day clinical efficacy',sub:'31 subjects (5M/26F, 30–49 y) · sensitive skin',
    metrics:[['Skin hydration',71.56],['Sting score (tolerance)',-40.74],['Redness (haemoglobin)',-24.55],['Redness (a* value)',-15.15]],
    notes:['Average skin lesion count 0.7 at the start, 0.1 at day 28 (P = 0.002): assessed as non-comedogenic','Cleansing performance and pH balance were not measured in this study','No adverse events during the study'],
    selfEval:['100% · moisturises','100% · clean, not tight','100% · mild and non-irritating','100% · suitable for sensitive skin'],
    report:'E202600532',lab:BAOHUA,date:'Jul 2026'},
   {kind:'patch',title:'COLIPA 48h patch test — 0% reactions',
    sub:'1% dilution · 31 sensitive-skin subjects (25–59 y)',
    stats:[['0/31','Adverse reactions reported'],['100%','Reaction-free']],
    notes:['Dermatologically tested · suitable for sensitive skin'],
    report:'(6626) 072-0816',lab:'Bureau Veritas',date:'Mar 2026'},
   {kind:'patch',title:'48h occlusive patch test — non-irritating',
    sub:'25 sensitive-skin subjects (20–47 y)',
    notes:['Categorised non-irritating / negligible — dermatologically and clinically tested'],
    report:'CR.205H/EQL/2025',lab:'PT Equilab International',date:'Apr 2026'}]},
};

/* ============================================================
   INGREDIENTS — as notified to NPRA
   One entry per catalogue product: the current notification number, the
   key actives with their levels, and the full INCI list in descending
   order, taken from the supplier formulation sheet behind that notification.
   ============================================================ */
const INCI = {
  "2% Niacinamide Power Bright Cleanser":{not:"NOT250505383K", actives:"Niacinamide 2%",
   inci:"AQUA, GLYCERIN, LAURIC ACID, SODIUM LAURETH SULFATE, MYRISTIC ACID, POTASSIUM HYDROXIDE, NIACINAMIDE, GLYCOL DISTEARATE, COCAMIDE METHYL MEA, LAURAMIDOPROPYL BETAINE, ACRYLATES/STEARETH-20 METHACRYLATE COPOLYMER, PALMITIC ACID, SODIUM CHLORIDE, POTASSIUM COCOYL GLYCINATE, STEARIC ACID, PHENOXYETHANOL, SODIUM LAUROYL SARCOSINATE, SODIUM COCOYL GLYCINATE, ACRYLATES COPOLYMER, POTASSIUM CHLORIDE, HYDROXYPROPYL METHYLCELLULOSE, DISODIUM EDTA, GLYCINE, POLYQUATERNIUM-7, POTASSIUM SULFATE, SODIUM LAUROYL GLUTAMATE, ARGININE, SODIUM BENZOATE, BUTYLENE GLYCOL, CITRUS RETICULATA (TANGERINE) FRUIT EXTRACT"},
  "10% Niacinamide 3% TXA Bright Dark Spot Serum":{not:"NOT250505380K", actives:"Niacinamide 10%; Tranexamic Acid 3%; Panthenol 1%",
   inci:"AQUA, NIACINAMIDE, PROPYLENE GLYCOL, BUTYLENE GLYCOL, GLYCERIN, PENTYLENE GLYCOL, TRANEXAMIC ACID, PANTHENOL, DIMETHICONE, 1,2-HEXANEDIOL, DIETHOXYETHYL SUCCINATE, TRISILOXANE, POLYGLYCERYL-10 MYRISTATE, DIGLYCERIN, POLYACRYLATE CROSSPOLYMER-6, ACRYLATES/C10-30 ALKYL ACRYLATE CROSSPOLYMER, LACTOBACILLUS/SOYMILK FERMENT FILTRATE, CARBOMER, DIPROPYLENE GLYCOL, DISODIUM EDTA, XANTHAN GUM, ARGININE, SODIUM STEAROYL GLUTAMATE, HYDROXYACETOPHENONE, PHENOXYETHANOL, CAPRYLYL GLYCOL, ETHYLHEXYLGLYCERIN, STEPHANIA TETRANDRA ROOT EXTRACT, GENTIANA SCABRA EXTRACT"},
  "5% Niacinamide 1% TXA Bright Dark Spot Moisturizer":{not:"NOT260205411K", actives:"Niacinamide 5%; Tranexamic Acid 1%",
   inci:"AQUA, NIACINAMIDE, BUTYLENE GLYCOL, DIMETHICONE, CAPRYLIC/CAPRIC TRIGLYCERIDE, TRANEXAMIC ACID, PORTULACA OLERACEA EXTRACT, ALLANTOIN, NONAPEPTIDE-1, GLYCERIN, CETEARYL ALCOHOL, 1,2-HEXANEDIOL, POLYACRYLATE CROSSPOLYMER-6, POLYISOBUTENE, SORBITAN ISOSTEARATE, HYDROXYACETOPHENONE, AMMONIUM ACRYLOYLDIMETHYLTAURATE/VP COPOLYMER, POLYACRYLATE-13, POLYSORBATE 20"},
  "Niacinamide Brightening Serum Sunscreen SPF50 PA++++":{not:"NOT250607035K", actives:"Niacinamide 2%; UV filters 14% total",
   inci:"AQUA, ETHYLHEXYL METHOXYCINNAMATE, DIMETHICONE, DIETHYLAMINO HYDROXYBENZOYL HEXYL BENZOATE, PHENYLBENZIMIDAZOLE SULFONIC ACID, NIACINAMIDE, ISOHEXADECANE, BIS-ETHYLHEXYLOXYPHENOL METHOXYPHENYL TRIAZINE, METHYLENE BIS-BENZOTRIAZOLYL TETRAMETHYLBUTYLPHENOL, GLYCERYL STEARATE, BEHENYL ALCOHOL, CETEARYL OLIVATE, TAPIOCA STARCH, POLYMETHYLSILSESQUIOXANE, SODIUM HYDROXIDE, HYDROXYACETOPHENONE, PEG-100 STEARATE, 1,2-HEXANEDIOL, SORBITAN OLIVATE, TRIACONTANYL PVP, CARBOMER, UREA, DECYL GLUCOSIDE, DIMETHICONE/VINYL DIMETHICONE CROSSPOLYMER, BISABOLOL, SQUALANE, PROPYLENE GLYCOL, XANTHAN GUM, BHT"},
  "Salicylic Acid Acne Gel Cleanser":{not:"NOT250505382K", actives:"Salicylic Acid 0.5%",
   inci:"AQUA, POTASSIUM COCOYL GLYCINATE, ACRYLATES/STEARETH-20 METHACRYLATE CROSSPOLYMER, LAURYL HYDROXYSULTAINE, PHENOXYETHANOL, POTASSIUM CHLORIDE, CAPRYLYL GLYCOL, SALICYLIC ACID, SODIUM LAUROYL SARCOSINATE, GLYCINE, SODIUM COCOYL GLYCINATE, POTASSIUM HYDROXIDE, DECYL GLUCOSIDE, SODIUM CHLORIDE, POTASSIUM SULFATE, SODIUM LAUROYL GLUTAMATE, DISODIUM EDTA, MADECASSOSIDE, CENTELLA ASIATICA EXTRACT, ASIATICOSIDE, GLYCERIN, HYDROGENATED LECITHIN, VACCINIUM MYRTILLUS SEED OIL, CERAMIDE NP, CERAMIDE NS, CERAMIDE AS, CERAMIDE EOP, CERAMIDE AP"},
  "Salicylic Acid Acne Toner":{not:"NOT251007318K", actives:"Salicylic Acid 0.5%; Niacinamide 1%",
   inci:"AQUA, DISODIUM EDTA, NIACINAMIDE, SALICYLIC ACID, PANTHENOL, SODIUM HYALURONATE, BIS-PEG-18 METHYL ETHER DIMETHYL SILANE, 1,2-HEXANEDIOL, GLYCERIN, DIETHOXYETHYL SUCCINATE, SACCHAROMYCES FERMENT FILTRATE, DEXTRIN, CHLORPHENESIN, ACACIA SENEGAL GUM, SODIUM CITRATE, CITRIC ACID, SODIUM HYDROXIDE, HYDROXYACETOPHENONE"},
  "2% Salicylic Acid Acne Serum":{not:"NOT260703065K", actives:"Salicylic Acid 2%; Niacinamide 2%",
   inci:"AQUA, BUTYLENE GLYCOL, SALICYLIC ACID, NIACINAMIDE, ACACIA SENEGAL GUM, CAPRYLIC/CAPRIC GLYCERIDES POLYGLYCERYL-10 ESTERS, GLYCERIN, MADECASSOSIDE, 1,2-HEXANEDIOL, PENTYLENE GLYCOL, DEHYDROXANTHAN GUM, SODIUM STYRENE/ACRYLATES COPOLYMER, O-CYMEN-5-OL, HYDROXYACETOPHENONE, HYDROXYPHENYL PROPAMIDOBENZOIC ACID, QUATERNIUM-73, SODIUM BENZOATE"},
  "Salicylic Acid Acne Moisturizer":{not:"NOT250508048K", actives:"Salicylic Acid 0.5%; Niacinamide 2%",
   inci:"AQUA, BUTYLENE GLYCOL, CYCLOPENTASILOXANE, NIACINAMIDE, AMMONIUM ACRYLOYLDIMETHYLTAURATE/VP COPOLYMER, CYCLOHEXASILOXANE, 1,2-HEXANEDIOL, CARBOMER, HYDROXYACETOPHENONE, SALICYLIC ACID, GLYCERIN, SODIUM HYDROXIDE, PENTYLENE GLYCOL, DIMETHICONE/VINYL DIMETHICONE CROSSPOLYMER, TREHALOSE, SUCCINIC ACID, MANDELIC ACID, OPHIOPOGON JAPONICUS ROOT EXTRACT, OPUNTIA FICUS-INDICA STEM EXTRACT, SOPHORA FLAVESCENS ROOT EXTRACT, PORTULACA OLERACEA EXTRACT, PPG-26-BUTETH-26, DISODIUM EDTA, PEG-40 HYDROGENATED CASTOR OIL, MENTHYL LACTATE"},
  "Low pH B5 Gel Cleanser":{not:"NOT250504320K", actives:"Panthenol 1.5%",
   inci:"AQUA, SODIUM LAUROYL GLUTAMATE, PANTHENOL, SODIUM LAUROYL SARCOSINATE, ACRYLATES/C10-30 ALKYL ACRYLATE CROSSPOLYMER, SODIUM COCOYL APPLE AMINO ACIDS, 1,2-HEXANEDIOL, HYDROXYACETOPHENONE, CITRIC ACID, HEXYLENE GLYCOL, ALLANTOIN, CENTELLA ASIATICA LEAF EXTRACT, TREMELLA FUCIFORMIS EXTRACT, SODIUM HYALURONATE, CETYL ALCOHOL, STYRENE/ACRYLATES COPOLYMER, TETRASODIUM GLUTAMATE DIACETATE"},
  "Ceramide B5 Balancing Toner":{not:"NOT250504321K", actives:"Panthenol 0.05%; Ceramide NP 0.02%; Niacinamide 0.1%",
   inci:"AQUA, BUTYLENE GLYCOL, GLYCERIN, 1,2-HEXANEDIOL, PEG/PPG/POLYBUTYLENE GLYCOL-8/5/3 GLYCERIN, SACCHAROMYCES FERMENT FILTRATE, XANTHAN GUM, DISODIUM EDTA, CHLORPHENESIN, POLYGLYCERIN-10, DIMETHICONE, NIACINAMIDE, SODIUM HYDROXIDE, SODIUM CITRATE, PANTHENOL, SODIUM HYALURONATE, CERAMIDE NP, CITRIC ACID, HYDROGENATED LECITHIN, HYDROXYACETOPHENONE, ETHYLHEXYLGLYCERIN"},
  "Ceramide B5 Balancing Moisturizer":{not:"NOT251008925K", actives:"Ceramide NS 0.1%; Panthenol 0.1%; Ectoin 0.06%",
   inci:"AQUA, METHYLPROPANEDIOL, SQUALANE, COCO-CAPRYLATE/CAPRATE, CETEARYL OLIVATE, DIMETHICONE, BISABOLOL, PANTHENOL, ECTOIN, SODIUM HYALURONATE, TOCOPHEROL, PORTULACA OLERACEA EXTRACT, SORBITAN OLIVATE, HYDROXYACETOPHENONE, 1,2-HEXANEDIOL, AMMONIUM ACRYLOYLDIMETHYLTAURATE/VP COPOLYMER, BIS-ETHOXYDIGLYCOL CYCLOHEXANE 1,4-DICARBOXYLATE, SODIUM ACRYLATES COPOLYMER, CETEARYL ALCOHOL, BUTYLENE GLYCOL, ACRYLATES/C10-30 ALKYL ACRYLATE CROSSPOLYMER, CERAMIDE NS, LECITHIN, AMINOMETHYL PROPANOL"},
  "Retinol Anti-Aging Serum":{not:"NOT250504319K", actives:"Retinol 0.05%; Niacinamide 1%",
   inci:"AQUA, BUTYLENE GLYCOL, PROPYLENE GLYCOL, CAPRYLIC/CAPRIC GLYCERIDES POLYGLYCERYL-10 ESTERS, BETAINE, SQUALANE, NIACINAMIDE, GLYCERIN, HYDROXYACETOPHENONE, 1,2-HEXANEDIOL, PENTYLENE GLYCOL, CETEARYL OLIVATE, ACRYLATES/C10-30 ALKYL ACRYLATE CROSSPOLYMER, ALLANTOIN, MADECASSOSIDE, SORBITAN OLIVATE, O-CYMEN-5-OL, XANTHAN GUM, AMINOMETHYL PROPANOL, HYDROXYPHENYL PROPAMIDOBENZOIC ACID, RETINOL, UNDECANE, TRIDECANE, PRUNUS PERSICA (PEACH) FRUIT EXTRACT, PHENOXYETHANOL, QUATERNIUM-73, TOCOPHEROL, ETHYLHEXYLGLYCERIN"},
  "Retinol Anti-Aging Moisturizer":{not:"NOT260302093K", actives:"Retinol 0.02%; Niacinamide 2%",
   inci:"AQUA, DIMETHICONE, GLYCERIN, ISODODECANE, HYDROXYETHYL UREA, NIACINAMIDE, TREHALOSE, SQUALANE, ALLANTOIN, RETINOL, LACTIC ACID, TOCOPHEROL, LITHOSPERMUM ERYTHRORHIZON ROOT EXTRACT, COPTIS CHINENSIS ROOT EXTRACT, CERAMIDE NP, POLYGLYCERIN-6, BUTYLENE GLYCOL, CETEARYL OLIVATE, SORBITAN OLIVATE, CAPRYLIC/CAPRIC TRIGLYCERIDE, HYDROGENATED LECITHIN, POLYACRYLATE CROSSPOLYMER-6, DIMETHICONOL, TITANIUM DIOXIDE, ETHYLHEXYLGLYCERIN, HEXYLDECANOL, POLYISOBUTENE, UNDECANE, TRIDECANE, CHOLESTEROL, SORBITAN ISOSTEARATE, PHENOXYETHANOL, CARBOMER, TROMETHAMINE, HYDROXYACETOPHENONE, AMMONIUM ACRYLOYLDIMETHYLTAURATE/VP COPOLYMER, POLYACRYLATE-13, POLYSORBATE 20"},
  "5% B5 Centella Calming Gel Cream":{not:"NOT260105619K", actives:"Panthenol 5%; Centella Asiatica Leaf Extract 5%; Niacinamide 2%",
   inci:"AQUA, PANTHENOL, CENTELLA ASIATICA LEAF EXTRACT, BUTYLENE GLYCOL, METHYL GLUCETH-10, NIACINAMIDE, CENTELLA ASIATICA EXTRACT, ASIATICOSIDE, ALLANTOIN, ECTOIN, HAMAMELIS VIRGINIANA EXTRACT, PANDANUS AMARYLLIFOLIUS LEAF EXTRACT, MADECASSOSIDE, 1,2-HEXANEDIOL, ACRYLATES/C10-30 ALKYL ACRYLATE CROSSPOLYMER, PENTYLENE GLYCOL, LACTOBACILLUS/SOYMILK FERMENT FILTRATE, DISODIUM EDTA, MENTHYL LACTATE, METHYL DIISOPROPYL PROPIONAMIDE, ETHYL MENTHANE CARBOXAMIDE, HYDROXYPHENYL PROPAMIDOBENZOIC ACID, SEA WATER, ASCORBYL PALMITATE, HYDROXYACETOPHENONE, GLYCERIN, AMINOMETHYL PROPANOL, PPG-26-BUTETH-26, PEG-40 HYDROGENATED CASTOR OIL, BIS-ETHOXYDIGLYCOL CYCLOHEXANE 1,4-DICARBOXYLATE"},
  "5% B5 Niacinamide Bright Barrier Cream":{not:"NOT260105620K", actives:"Panthenol 5%; Niacinamide 2%; Centella Asiatica Leaf Extract 1%",
   inci:"AQUA, PANTHENOL, DIMETHICONE, METHYLPROPANEDIOL, NIACINAMIDE, CETEARYL OLIVATE, COCO-CAPRYLATE/CAPRATE, SQUALANE, SORBITAN OLIVATE, CENTELLA ASIATICA LEAF EXTRACT, MADECASSOSIDE, CENTELLA ASIATICA EXTRACT, ASIATICOSIDE, ECTOIN, BISABOLOL, TOCOPHEROL, 1,2-HEXANEDIOL, DICAPRYLYL ETHER, SODIUM ACRYLATES COPOLYMER, CETEARYL ALCOHOL, DIMETHICONE/VINYL DIMETHICONE CROSSPOLYMER, ACRYLATES/C10-30 ALKYL ACRYLATE CROSSPOLYMER, LECITHIN, HYDROXYACETOPHENONE, AMINOMETHYL PROPANOL, AMMONIUM ACRYLOYLDIMETHYLTAURATE/VP COPOLYMER"},
  "5% B5 Intensive Barrier Cream":{not:"NOT260305385K", actives:"Panthenol 5%; Centella Asiatica Leaf Extract 2%; Zinc PCA 0.1%",
   inci:"AQUA, GLYCERIN, PANTHENOL, CAPRYLYL METHICONE, BUTYLENE GLYCOL, DIMETHICONE, SQUALANE, CAPRYLIC/CAPRIC/MYRISTIC/STEARIC TRIGLYCERIDE, CETYL PEG/PPG-10/1 DIMETHICONE, CENTELLA ASIATICA LEAF EXTRACT, ZINC PCA, MADECASSOSIDE, ASIATICOSIDE, ARGININE, SODIUM CHLORIDE, MAGNESIUM STEARATE, 1,2-HEXANEDIOL, CAPRYLIC/CAPRIC/SUCCINIC TRIGLYCERIDE, POLYGLYCERYL-3 DIISOSTEARATE, TOCOPHERYL ACETATE, TITANIUM DIOXIDE, MALTODEXTRIN, LACTOBACILLUS FERMENT, ALUMINUM HYDROXIDE, TRIETHOXYCAPRYLYLSILANE, HYDROXYACETOPHENONE, DISODIUM EDTA"},
  "Amino Acid pH-Balanced Cream Cleanser":{not:"NOT260302094K", actives:"Sodium Cocoyl Glycinate 12%; Potassium Cocoyl Glycinate 3%",
   inci:"AQUA, SODIUM COCOYL GLYCINATE, GLYCERIN, POTASSIUM COCOYL GLYCINATE, CORN STARCH MODIFIED, GLYCOL DISTEARATE, COCAMIDOPROPYL BETAINE, ACRYLATES COPOLYMER, ERYTHRITOL, TREHALOSE, PANTHENOL, SODIUM LAUROYL ASPARTATE, HYDROLYZED CORN STARCH, CITRIC ACID, SODIUM CHLORIDE, SODIUM COCOYL APPLE AMINO ACIDS, DICHLOROBENZYL ALCOHOL, ETHYLHEXYLGLYCERIN, HEXYLENE GLYCOL, PHENOXYETHANOL, SODIUM BENZOATE, TETRASODIUM GLUTAMATE DIACETATE"},
  "Acne Defense Matte Serum Sunscreen SPF50":{not:"NOT260403855K", actives:"UV filters 17% total",
   inci:"AQUA, ETHYLHEXYL METHOXYCINNAMATE, DICAPRYLYL ETHER, BIS-ETHYLHEXYLOXYPHENOL METHOXYPHENYL TRIAZINE, SILICA, PHENYLBENZIMIDAZOLE SULFONIC ACID, DIMETHICONE, METHYLENE BIS-BENZOTRIAZOLYL TETRAMETHYLBUTYLPHENOL, GLYCERYL STEARATE, PEG-100 STEARATE, DIETHYLAMINO HYDROXYBENZOYL HEXYL BENZOATE, POLYMETHYLSILSESQUIOXANE, TRIACONTANYL PVP, CETEARYL OLIVATE, CENTELLA ASIATICA LEAF EXTRACT, BISABOLOL, SPIRAEA ULMARIA FLOWER EXTRACT, SALIX ALBA (WILLOW) BARK EXTRACT, HOUTTUYNIA CORDATA EXTRACT, TOCOPHEROL, SORBITAN OLIVATE, CARBOMER, SODIUM HYDROXIDE, 1,2-HEXANEDIOL, DECYL GLUCOSIDE, CITRIC ACID, SODIUM STEAROYL GLUTAMATE, BEHENYL ALCOHOL, ACRYLATES/C10-30 ALKYL ACRYLATE CROSSPOLYMER, BUTYLENE GLYCOL, XANTHAN GUM, BHT, HYDROXYACETOPHENONE, PROPYLENE GLYCOL"},
  "Physical Defense Barrier Serum Sunscreen SPF50":{not:"NOT260600667K", actives:"UV filters 18% total (100% mineral)",
   inci:"AQUA, DIMETHICONE, ZINC OXIDE, BUTYLOCTYL SALICYLATE, TITANIUM DIOXIDE, BUTYLENE GLYCOL, ISODODECANE, PEG-10 DIMETHICONE, PROPYLENE GLYCOL, POLYMETHYLSILSESQUIOXANE, SILICA, TRIMETHYLSILOXYSILICATE, CETYL PEG/PPG-10/1 DIMETHICONE, ACRYLATES COPOLYMER, PANTHENOL, QUATERNIUM-18 BENTONITE, POLYGLYCERYL-2 ISOSTEARATE, POLYHYDROXYSTEARIC ACID, HYDROGEN DIMETHICONE, STYRENE/ACRYLATES COPOLYMER, DIMETHICONE/VINYL DIMETHICONE CROSSPOLYMER, DISTEARDIMONIUM HECTORITE, LACTOBACILLUS/SOYMILK FERMENT FILTRATE, PROPYLENE CARBONATE, XANTHAN GUM, DISODIUM EDTA, PENTYLENE GLYCOL, TRIETHOXYCAPRYLYLSILANE, HYDROXYACETOPHENONE, PEG-8 LAURATE, PHENOXYETHANOL"},
};
siteSheets(CLIN, INCI);

/* ============================================================
   CLINICAL DATA MODAL
   ============================================================ */
const ICONS={patch:'🧪',efficacy:'📈',spf:'☀️',visia:'📷',doc:'📄',invitro:'🔬'};
const ICON_BG={patch:'var(--teal)',efficacy:'var(--brand)',spf:'var(--gold)',visia:'var(--brand-deep)',doc:'var(--muted)',invitro:'var(--teal-deep)'};
function studyHTML(s){
  let body='';
  if(s.stats) body+=`<div class="stat-grid">${s.stats.map(x=>`<div class="stat-box"><div class="v">${x[0]}</div><div class="l">${x[1]}</div></div>`).join('')}</div>`;
  if(s.kind==='spf' && s.target>0 && s.achieved>0) body+=`<div class="spf-compare">
      <div class="spf-row"><span>SPF ${s.target} target</span><div class="strack"><div class="sfill" style="background:var(--surface-2);border:1px solid var(--line);width:${s.target/80*100}%"></div></div><b style="text-align:right">${s.target}</b></div>
      <div class="spf-row"><span><b>FACERINNA result</b></span><div class="strack"><div class="sfill mfill-anim" style="background:linear-gradient(90deg,var(--gold),#E8A13B);width:0" data-w="${s.achieved/80*100}"></div></div><b style="text-align:right;color:var(--brand-deep)">${s.achieved}</b></div>
    </div>`;
  if(s.metrics){
    const mx=Math.max(...s.metrics.map(m=>Math.abs(m[1])));
    body+=`<div class="mbars">${s.metrics.map(m=>`<div class="mbar"><span>${m[0]}</span>
      <div class="mtrack"><div class="mfill mfill-anim" data-w="${Math.abs(m[1])/mx*100}"></div></div>
      <span class="mval">${m[1]>0?'+':''}${m[1].toFixed(2)}%</span></div>`).join('')}</div>
      <div style="font-size:.7rem;color:var(--muted)">+ increase · − reduction vs Day 0 (reductions in wrinkles, oil, melanin, pores, roughness and lesions are improvements)</div>`;
  }
  if(s.tps) body+=`<div class="tp-row">${s.tps.map(t=>`<div class="tp"><b>${t}</b>${s.tpLabel}</div>`).join('')}</div>`;
  if(s.selfEval) body+=`<div class="se-row">${s.selfEval.map(x=>`<span class="se">${x}</span>`).join('')}</div>`;
  if(s.notes) body+=`<div style="font-size:.8rem;color:var(--ink-2);margin-top:10px">${s.notes.map(n=>'• '+n).join('<br>')}</div>`;
  const rep=[s.report?('Report: '+s.report):null,s.lab||null,s.date||null].filter(Boolean).join(' · ');
  if(rep) body+=`<div class="rep">${rep}</div>`;
  if(s.pdf) body+=`<a class="rep-pdf" href="${s.pdf}" target="_blank" rel="noopener">Open the report (PDF)</a>`;
  return `<div class="study">
    <div class="st-head"><div class="st-ic" style="background:${ICON_BG[s.kind]}">${ICONS[s.kind]}</div>
      <div><h4>${s.title}</h4><div class="st-sub">${s.sub||''}</div></div></div>
    ${body}</div>`;
}
/* whoever may edit the main page, and is logged in to the portal in this browser, gets a way there from the sheet. It is a
   shortcut only: the portal and its database decide what they may change. */
function mayEdit(){ try{ return localStorage.getItem('fx.can.content')==='1' && !!document.querySelector('[data-signed-in]'); }catch(e){ return false; } }
function openClin(name){
  const p=PRODUCTS.find(x=>x.name===name)||HEROES.find(x=>x.name===name);
  if(!p) return;
  const data=CLIN[name];
  const img=p.img;
  /* the turntable photographs, if this product has them: they belong to the product in the range list */
  const spin=spinFrames((PRODUCTS.find(x=>x.name===name)||p).spin);
  const cat=p.cat||p.tag||'';
  const active=p.active||(p.chips?p.chips.join(' · '):'');
  const ing=INCI[name];
  // Key actives as chips (the UV-filter group of a sunscreen splits into one
  // chip per filter), then the full INCI list and the notification it belongs to.
  const ingHTML=ing?`<div class="ingr">
      <div class="eyebrow" style="margin-bottom:8px">Ingredients</div>
      <div class="se-row" style="margin-top:0">${ing.actives.split(/;\s*/).filter(Boolean).map(a=>`<span class="se">${a.startsWith('UV filters')?'☀️ ':''}${a}</span>`).join('')}</div>
      <div class="ingr-lbl">Full ingredients (INCI)${ing.not?' · NPRA '+ing.not:''}</div>
      <p class="ingr-list">${ing.inci}</p>
    </div>`:'';
  /* on a phone the hero products are cards of the row: what their own card says is said here */
  const hero=document.documentElement.classList.contains('ph') ? HEROES.find(x=>x.name===name) : null;
  const heroHTML=hero?`<div class="chero">
      <div class="hp-benefits">${hero.benefits.map(b=>`<div><svg class="tick" width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M20 6L9 17l-5-5" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>${b}</div>`).join('')}</div>
      ${hero.blurb?`<p>${hero.blurb}</p>`:''}${hero.kmsg?`<blockquote class="kmsg">“${hero.kmsg}”</blockquote>`:''}
    </div>`:'';
  const studies=data?data.studies.map(studyHTML).join(''):
    `<div class="study"><div class="st-head"><div class="st-ic" style="background:var(--muted)">📄</div>
      <div><h4>Clinical dossier</h4><div class="st-sub">Available at the FACERINNA booth on request</div></div></div></div>`;
  document.getElementById('cpanel').innerHTML=`
    <button class="cclose" id="cmClose" aria-label="Close">✕</button>
    ${mayEdit()?`<a class="cedit" href="portal/#/admin/site?section=sheets&product=${encodeURIComponent(name)}">Edit</a>`:''}
    <div class="chead">
      <div class="cimg"><button type="button" class="cimg-zoom" aria-label="Look closer at ${name}"><img src="${img}" alt="${name}"></button>${spin.length?'<button type="button" class="cimg-spin" aria-label="Turn '+name+' round: 360 view">360° view</button>':''}</div>
      <div><div class="cat">${cat}</div><h3>${name}</h3><div class="active">${active}</div></div>
    </div>
    ${heroHTML}
    ${ingHTML}
    <div class="eyebrow" style="margin-bottom:10px">Clinical Data Sheet</div>
    ${studies}`;
  showShades(document.getElementById('cpanel'), PRODUCTS.find(x=>x.name===name)||p);   /* one card, and every shade of it here */
  const m=document.getElementById('cmodal');
  m.classList.add('open');document.body.style.overflow='hidden';
  if(typeof window.fxProductSeen==='function') window.fxProductSeen(name);   /* counted, not who: fx-visit.js */
  document.getElementById('cmClose').addEventListener('click',closeClin);
  /* the product picture opens full screen, to zoom into the pack */
  const zb=m.querySelector('.cimg-zoom');
  if(zb) zb.addEventListener('click',()=>{ const i=zb.querySelector('img'); zoomImage(i.currentSrc||i.src, name); });
  const sb=m.querySelector('.cimg-spin');
  if(sb) sb.addEventListener('click',()=>openSpin(spin, name));
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
    m.querySelectorAll('.mfill-anim').forEach(f=>f.style.width=f.dataset.w+'%');
  }));
}
function closeClin(){document.getElementById('cmodal').classList.remove('open');document.body.style.overflow='';}
document.getElementById('cmBackdrop').addEventListener('click',closeClin);
addEventListener('keydown',e=>{if(e.key==='Escape')closeClin();});


/* ============================================================
   BOOTH RANKING — the scored games, on one board

   Each game keeps its own board in localStorage under fx.rank.<id>, written by
   fx-rank.js when a run ends. The games are pages on this same site, so this
   page reads the same storage: no server, nothing to go down mid-show, and the
   board is whatever this device has played — which is exactly what a booth
   wants.

   The scores are on different scales — points, drops, streaks — so adding
   them would be meaningless. Places are added instead: a game's top five
   are worth 5, 4, 3, 2 and 1, the way a multi-event meet is scored, and the
   totals are comparable because every game contributes the same amount.
   ============================================================ */
(function(){
  const btn=document.getElementById('rankBtn');
  const modal=document.getElementById('rankModal');
  if(!btn || !modal) return;

  const ALL_GAMES=[
    {id:'match-lab',  name:'Match Lab',  unit:'pts'},
    {id:'pack-match', name:'Pack Match', unit:'pts'},
    {id:'shelf-shot', name:'Shelf Shot', unit:'pts'},
    {id:'deep-lab',   name:'Deep Lab',   unit:'pts'},
    {id:'lab-run',    name:'Lab Run',    unit:'pts'},
    {id:'facy-run',   name:'Facy Run',   unit:'pts'},
    {id:'pack-drop',  name:'Pack Drop',  unit:'pts'},
    {id:'pack-crush', name:'Pack Crush', unit:'pts'},
    {id:'pack-recall', name:'Pack Recall', unit:'pts'},
    {id:'magic-tiles', name:'Magic Tiles', unit:'pts'},
    {id:'pack-slicer', name:'Pack Slicer', unit:'pts'},
    {id:'match-factory', name:'Match Factory', unit:'pts'},
    {id:'skin-iq',    name:'Skin IQ',    unit:'of 5'}
  ];
  const TOP=5;
  const body=document.getElementById('rankBody');
  const intro=document.getElementById('rankIntro');

  /* How many games the board covers is counted, never typed. The button read
     "all five games" for a day after Facy Run joined, under a heading that
     said eight, because the number was spelled out in four places and the
     list was only one of them. */
  const WORDS=['no','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen','fourteen','fifteen'];
  const ORDS=['','first','second','third','fourth','fifth','sixth','seventh','eighth','ninth','tenth','eleventh','twelfth','thirteenth','fourteenth','fifteenth'];
  const many=n=>WORDS[n]||String(n);
  const nth=n=>ORDS[n]||(n+'th');
  /* Only the games that are on: a game the admin switched off has no card on
     the wheel, so a column for it on the board would be a game nobody can
     play. The booth config calls this again when that list arrives. */
  let GAMES=ALL_GAMES, HOWMANY='';
  const rhead=modal.querySelector('.rank-head h3');
  function setGames(off){
    off=off||[];
    GAMES=ALL_GAMES.filter(g=>off.indexOf(g.id)<0);
    HOWMANY=many(GAMES.length);
    const games=GAMES.length===1?' game':' games';
    btn.textContent='\u{1F3C6} Booth ranking \u2014 '+(GAMES.length===1?'':'all ')+HOWMANY+games;
    modal.setAttribute('aria-label','Booth ranking across the '+HOWMANY+games);
    if(rhead) rhead.textContent=HOWMANY.charAt(0).toUpperCase()+HOWMANY.slice(1)+games+', one board';
    btn.parentNode.hidden=!GAMES.length;
    if(modal.classList.contains('open')) fill();
  }
  setGames([]);
  window.__rankSetGames=setGames;

  /* Locked-down and private browsers throw on localStorage rather than
     returning null, and the board is a nicety — the page must not care. */
  function board(id){
    try{
      const raw=localStorage.getItem('fx.rank.'+id);
      const rows=raw?JSON.parse(raw):[];
      return Array.isArray(rows)?rows:[];
    }catch(e){ return []; }
  }

  /* The shared board, when the booth endpoint answers. The same rows the
     games' own popup shows, so a visitor who saw themselves third on the game
     screen is third here too. Null until it lands, and null for good if the
     wifi is out — in which case everything below runs on this device's scores
     exactly as it always did. */
  const BOOTH_SCORES = 'https://script.google.com/macros/s/AKfycbx4zwbrto2iEUu7T9BMZG7_7VNALN2eNrr_209P9Bll-R1FK6fT0_qg9lJnNyqInJZz/exec';
  /* One definition of it. The quiz below posts its score to the same place,
     and a second copy of an address is a second thing to change. */
  window.FX_SCORES_API = BOOTH_SCORES;
  let SHARED = null;

  /* top=50, not 5. Places are only awarded down to fifth, but "played 3 of 5"
     counts everyone, and asking for five rows would quietly undercount anybody
     who played and finished sixth. */
  let SHARED_AT=0, SHARED_BUSY=false;
  function fetchShared(){
    /* The board is fetched on load and again when it opens, and it opens
       itself as soon as the games section settles — which on a booth screen is
       a couple of seconds later. Without this that is two requests for the
       same rows, each able to pay its own Apps Script cold start. */
    if(SHARED_BUSY || (SHARED && Date.now()-SHARED_AT < 5000)) return;
    SHARED_BUSY=true;
    let gone=false;
    const stop=setTimeout(function(){ gone=true; SHARED_BUSY=false; }, 8000);
    fetch(BOOTH_SCORES+'?all=1&top=50')
      .then(r=>r.json())
      .then(function(res){
        clearTimeout(stop); SHARED_BUSY=false;
        if(gone || !res || res.ok!==true || !res.games) return;
        SHARED=res.games; SHARED_AT=Date.now();
        if(modal.classList.contains('open')) fill();
      })
      .catch(function(){ clearTimeout(stop); SHARED_BUSY=false; });
  }

  /* One row per person, their best run — the same rule the games' own popup
     uses, so the two boards never disagree. */
  function bests(id){
    if(SHARED && SHARED[id]) return SHARED[id];
    const seen=new Set(), out=[];
    /* Filter BEFORE the sort, not inside the loop after it. board() comes
       out of localStorage, so a single null or half-written row reached the
       comparator as b.s on null, threw, and took the whole ranking board
       with it -- the guard below could never run because the sort never
       returned. */
    board(id).filter(r=>r && typeof r.s==='number' && typeof r.t==='number')
      .sort((a,b)=>b.s-a.s||a.t-b.t).forEach(r=>{
      if(seen.has(r.n)) return;
      seen.add(r.n); out.push(r);
    });
    return out;
  }

  const esc=x=>String(x).replace(/[&<>"']/g,c=>
    ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

  function combined(){
    const people=new Map();
    const leaders=[];
    GAMES.forEach(function(g){
      const rows=bests(g.id);
      leaders.push({game:g, top:rows[0]||null});
      /* `at` is WHEN this person finished assembling their total: the latest
         of the runs that count for them. Two people level on points are
         separated by who got there first, which is the same rule each game's
         own board already uses on a tied score — a board that breaks ties one
         way in the top half and another way in the bottom is a board nobody
         can argue with at the counter.

         A row with no usable timestamp goes to Infinity rather than 0, so a
         missing value loses a tie instead of quietly winning every one. */
      const when=r=>(typeof r.t==='number' && isFinite(r.t) && r.t>0) ? r.t : Infinity;
      rows.slice(0,TOP).forEach(function(r,i){
        const p=people.get(r.n)||{n:r.n, pts:0, played:0, best:{}, at:0};
        p.pts+=TOP-i; p.played++; p.best[g.id]=r.s; p.at=Math.max(p.at, when(r));
        people.set(r.n,p);
      });
      /* played but outside the top five still counts as played */
      rows.slice(TOP).forEach(function(r){
        const p=people.get(r.n)||{n:r.n, pts:0, played:0, best:{}, at:0};
        p.played++; p.best[g.id]=r.s; p.at=Math.max(p.at, when(r));
        people.set(r.n,p);
      });
    });
    const list=[...people.values()].sort((a,b)=>b.pts-a.pts||b.played-a.played||a.at-b.at);
    return {list, leaders};
  }

  function fill(){
    const {list, leaders}=combined();
    const playedAny=leaders.some(l=>l.top);

    if(!playedAny){
      intro.textContent = SHARED
        ? 'Nobody has finished a run at the booth yet.'
        : 'Nobody has finished a run on this device yet.';
      body.innerHTML='<div class="rank-empty">The board fills itself as people play. '+
        (SHARED
          ? 'Every screen at the booth writes to the same board — start one of the '+
            HOWMANY+' and it will show up here.'
          : 'Scores are on the device they were played on for now, so this is the '+
            'ranking for this screen — start one of the '+HOWMANY+' and it will show up here.')+
        '</div>';
      return;
    }

    intro.textContent='Every game gives out the same '+many(TOP)+' places, so one board holds all '+
      HOWMANY+'. Top spot in a game is worth '+TOP+', '+nth(TOP)+' is worth 1.';

    let html='<div class="rank-sub">Overall</div>';
    const shown=list.slice(0,TOP);
    shown.forEach(function(p,i){
      html+='<div class="rank-row'+(i===0?' lead':(i%2?' alt':''))+'">'+
        '<span class="rp">'+(i+1)+'</span>'+
        '<span class="rn">'+esc(p.n)+'</span>'+
        '<span class="rg">'+p.played+' of '+GAMES.length+'</span>'+
        '<span class="rv">'+p.pts+' pts</span></div>';
    });
    /* Only when there IS one. A tie broken silently reads as arbitrary to
       somebody standing at the counter looking at two identical scores, and
       the answer to "why is that one above me" should be on the board rather
       than needing a person to explain it. */
    const tied=shown.some(function(p,i){
      const q=shown[i-1];
      return q && q.pts===p.pts && q.played===p.played;
    });
    if(tied) html+='<p class="rank-note">Level on points and games? Whoever '+
      'got there first is placed higher.</p>';

    html+='<div class="rank-sub">Holding each game</div>';
    leaders.forEach(function(l){
      html+='<div class="rank-game"><span class="gname">'+esc(l.game.name)+'</span>'+
        (l.top
          ? '<span class="gwho">'+esc(l.top.n)+'</span><span class="gsc">'+l.top.s+'</span>'
          : '<span class="gwho gnone">nobody yet</span><span class="gsc">&mdash;</span>')+
        '</div>';
    });

    html+='<p class="rank-note">'+(SHARED
      ? 'Everyone at the booth, on every screen.'
      : 'This screen only — the shared board could not be reached, so these are '+
        'the scores played here.')+'</p>';
    body.innerHTML=html;
  }

  const bar=document.getElementById('rankBar');
  let hideT=null, auto=false, lastAuto=0;

  /* Opened by hand it waits to be dismissed. Opened by itself it takes ten
     seconds and goes, and it does not take the scroll with it — a board that
     appears while somebody is scrolling must not trap them. */
  function open(self){
    fill();
    /* After the draw, never before it. What comes back re-fills in place; what
       does not leaves what is already on screen alone. */
    fetchShared();
    auto=!!self;
    modal.classList.add('open');
    document.body.style.overflow = auto ? '' : 'hidden';
    clearTimeout(hideT);
    bar.classList.remove('run','arm');
    if(auto){
      bar.classList.add('arm');              // full width, no transition
      void bar.offsetWidth;                  // commit it, then let it run down
      bar.classList.remove('arm');
      bar.classList.add('run');
      hideT=setTimeout(close, 10000);
      lastAuto=Date.now();
    }
  }
  function close(){
    clearTimeout(hideT);
    modal.classList.remove('open');
    bar.classList.remove('run','arm');
    document.body.style.overflow='';
    auto=false;
  }

  btn.addEventListener('click', ()=>open(false));
  modal.querySelectorAll('[data-rank-close]').forEach(el=>el.addEventListener('click', close));
  /* Capture, ahead of the deck's own Escape — it checks for an open dialog and
     this one has to be counted before it decides to leave the slideshow. */
  addEventListener('keydown', function(e){
    if(e.key==='Escape' && modal.classList.contains('open')){
      e.stopPropagation(); close();
    }
  }, true);

  /* The board opens ONLY when the visitor taps "Booth ranking". It used to show itself when
     the games came into view; arriving at the games now shows the games and nothing else. */
  const section=document.getElementById('game');
  /* Fetched once on load, so the first tap already has the shared board in it. */
  fetchShared();
  /* Locked or hidden, the games are not on offer, so neither is the board that ranks them (it is a
     sibling of the section, so nothing that hides the section hides it): one left open is shut. */
  if(section){
    const gone=function(){
      if(modal.classList.contains('open') && (section.classList.contains('booth-sec-locked') || getComputedStyle(section).display==='none')) close();
    };
    addEventListener('resize', gone);
    setInterval(gone, 1200);
  }
})();

/* ── SHELF STAGE ──────────────────────────────────────────────────────
   This used to drive a procedural Three.js forest behind the carousel.
   With Forest gone the page's own backdrop is the only ground there is, so
   the stage is a plain frame: it keeps the controls wired and tells the CSS
   whether the backdrop behind it is dark. Losing the canvas also means the
   coverflow no longer depends on three.js loading at all — it is DOM, and
   it used to vanish with the whole wrapper whenever the CDN blipped. */
(function(){
  const stage=document.getElementById('shelfStage');
  if(!stage) return;
  // the stage itself listens for pointerdown to drag the carousel
  const bgCtl=document.getElementById('shelfBg');
  if(bgCtl) bgCtl.addEventListener('pointerdown', e=>e.stopPropagation());
  window.__bgMode.onChange(function(mode,dark){
    stage.dataset.bg=mode;
    if(dark) stage.dataset.dark='1'; else delete stage.dataset.dark;
    /* the toolbar lives outside the stage now, so the flag has to reach the
       section the two of them share */
    const sec=document.getElementById('range');
    if(sec){ if(dark) sec.dataset.dark='1'; else delete sec.dataset.dark; }
  });
  const fsBtn=document.getElementById('shelfFS');
  if(fsBtn){
    if(!window.FACERINNA_TV||!window.FACERINNA_TV.supported) fsBtn.hidden=true;
    fsBtn.addEventListener('pointerdown', e=>e.stopPropagation());
    fsBtn.addEventListener('click', ()=>window.FACERINNA_TV.toggle());
  }
})();

/* ============================================================
   COVERFLOW CAROUSEL — vanilla port of the supplied React component.
   The maths is unchanged: a fractional card index is the single source of
   truth, cards are painted straight to the DOM from a rAF loop (sixty state
   updates a second would re-render every card for numbers nothing needs to
   see), and looping folds each card's offset into the shorter way round the
   ring rather than cloning nodes.
   ============================================================ */
(function(){
  const frame=document.getElementById('cf'), track=document.getElementById('cfTrack');
  if(!frame||!track) return;
  const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;

  const ROTATE=44, DEPTH=0.6, FALLOFF=0.56, FADE=0.10, GAP=0.05, LOOP=true;
  const slides=PRODUCTS;
  const count=slides.length;

  let pos=0;          // fractional index at the centre
  let target=0;       // where the settle is headed — stepping off `pos` would
                      // swallow a keypress that lands mid-flight
  let width=0, raf=null, drag=null, selected=0;

  const cards=slides.map((p,i)=>{
    const s=SERIES.find(s=>s.key===p.cat);
    const el=document.createElement('div');
    el.className='cf-card';
    el.setAttribute('role','group');
    el.setAttribute('aria-roledescription','slide');
    el.setAttribute('aria-label',(i+1)+' of '+count+' — '+p.name);
    el.style.setProperty('--accent', s?s.accent:'var(--brand)');
    const tones=shadesOf(p).length;
    el.innerHTML=(p.best?'<span class="cf-tag">Best-seller</span>':'')+(tones?'<span class="cf-tag cf-shades">'+tones+' shades</span>':'')+
      '<img src="'+p.img+'" alt="'+p.name.replace(/"/g,'&quot;')+'" draggable="false">';
    track.appendChild(el);
    return el;
  });

  const indexAt=v=>((Math.round(v)%count)+count)%count;
  const clamp=v=>LOOP?v:Math.max(0,Math.min(count-1,v));

  function paint(){
    if(!width) return;
    const pitch=width*(1+GAP);
    for(let i=0;i<cards.length;i++){
      let offset=i-pos;
      if(LOOP){
        offset=((offset%count)+count)%count;
        if(offset>count/2) offset-=count;
      }
      const distance=Math.abs(offset);
      // tilt and recession both ease off with distance: a linear ramp folds
      // the second card shut, this keeps it readable
      const ramp=Math.pow(distance,FALLOFF);
      const tilt=Math.min(ROTATE*ramp,82)*Math.sign(offset);
      cards[i].style.transform=
        'translateX(calc(-50% + '+(offset*pitch)+'px)) '+
        'translateZ('+(-DEPTH*width*ramp)+'px) rotateY('+(-tilt)+'deg)';
      // a card is teleported across the ring at half a turn out, so it has to
      // be gone by then or the jump shows
      const edge=LOOP?Math.min(1,Math.max(0,count/2-distance)):1;
      cards[i].style.opacity=String(Math.max(0,1-FADE*distance)*edge);
      /* zIndex changes only when a card crosses another; writing it on all
         twenty cards every frame dirties the stacking context for nothing. */
      const z=String(100-Math.round(distance));
      if(cards[i].style.zIndex!==z) cards[i].style.zIndex=z;
    }
  }

  const nameEl=document.getElementById('shelfName'),
        seriesEl=document.getElementById('shelfSeries');
  function setSelected(i){
    if(i===selected) return;
    selected=i;
    const p=slides[i];
    if(nameEl) nameEl.textContent=p.name;
    if(seriesEl) seriesEl.textContent=p.cat;
  }

  /* Time constant of the ease-out, in milliseconds: the slide closes about
     63% of what is left every TAU. 70ms puts it 95% of the way there in
     roughly 210ms and finished inside 500ms, which is where a carousel step
     wants to be.

     It used to close a flat 16% of the remaining distance PER FRAME, which
     had two faults. It was tied to the refresh rate -- the same step ran
     twice as fast on a 120Hz screen and lurched whenever a frame ran long,
     because a frame that took 50ms still moved exactly 16%. And it stopped
     at |remaining| < 0.0004 of a card, which at a 270px pitch is a tenth of
     a pixel: measured, one step took 1066ms to stop moving, reached 95% of
     its travel at 883ms, and spent 16 of its 62 frames moving less than a
     third of a pixel. That invisible tail is what reads as the shelf
     sticking -- and pressing the arrow again during it cancels a slide that
     looks finished but is not. */
  const SETTLE_TAU = 70;
  function settle(to){
    if(raf!==null) cancelAnimationFrame(raf);
    target=to;
    setSelected(indexAt(to));
    if(reduceMotion){ pos=to; paint(); raf=null; return; }
    let last=performance.now();
    (function step(now){
      now = now || performance.now();
      /* Clamped: coming back to a backgrounded tab hands over one enormous
         delta, and without this the shelf teleports instead of arriving. */
      const dt=Math.min(50, Math.max(1, now-last));
      last=now;
      const remaining=target-pos;
      /* Stop on what the eye can see, not on an abstract fraction: a third of
         a pixel of travel left, measured against the real card pitch. */
      const stopAt=0.35/Math.max(1,(width*(1+GAP)));
      if(Math.abs(remaining)<stopAt){ pos=target; paint(); raf=null; return; }
      pos+=remaining*(1-Math.exp(-dt/SETTLE_TAU));
      paint();
      raf=requestAnimationFrame(step);
    })();
  }
  function nudge(by){ settle(clamp(Math.round(target)+by)); }
  function goTo(i){
    // take the shorter way round rather than unwinding the whole ring
    settle(clamp(LOOP ? i+Math.round((target-i)/count)*count : i));
  }

  frame.addEventListener('pointerdown',e=>{
    if(e.target.closest('#shelfBg,#shelfFS')) return;
    if(raf!==null){ cancelAnimationFrame(raf); raf=null; }
    frame.setPointerCapture(e.pointerId);
    target=pos;
    drag={id:e.pointerId,x:e.clientX,pos:pos,v:0,t:performance.now(),moved:0,
          card:e.target.closest('.cf-card')};
  });
  frame.addEventListener('pointermove',e=>{
    if(!drag||drag.id!==e.pointerId) return;
    const pitch=width*(1+GAP);
    if(!pitch) return;
    const now=performance.now(), prev=pos;
    drag.moved=Math.max(drag.moved,Math.abs(e.clientX-drag.x));
    pos=clamp(drag.pos-(e.clientX-drag.x)/pitch);
    drag.v=((pos-prev)/Math.max(now-drag.t,1))*1000;   // cards per second
    drag.t=now;
    setSelected(indexAt(pos));
    paint();
  });
  function endDrag(e){
    if(!drag||drag.id!==e.pointerId) return;
    const moved=drag.moved, dv=drag.v, drag2card=drag.card;
    drag=null;
    if(moved<6){
      // a tap, not a throw: open whichever card was under the finger when it
      // went down — capture has since retargeted the event to the frame
      const i=drag2card?cards.indexOf(drag2card):-1;
      settle(clamp(Math.round(pos)));
      if(i>=0){ if(i===indexAt(pos)) openClin(slides[i].name); else goTo(i); }
      return;
    }
    // let a flick carry, but never more than two cards
    settle(clamp(Math.round(pos+Math.max(-2,Math.min(2,dv*0.18)))));
  }
  frame.addEventListener('pointerup',endDrag);
  frame.addEventListener('pointercancel',endDrag);
  frame.addEventListener('keydown',e=>{
    if(e.key==='ArrowLeft'){ e.preventDefault(); nudge(-1); }
    else if(e.key==='ArrowRight'){ e.preventDefault(); nudge(1); }
    else if(e.key==='Enter'||e.key===' '){ e.preventDefault(); openClin(slides[selected].name); }
  });
  frame.addEventListener('wheel',e=>{
    if(Math.abs(e.deltaX)>Math.abs(e.deltaY)||e.shiftKey){ e.preventDefault(); nudge(e.deltaX>0?1:-1); }
  },{passive:false});

  const prev=document.getElementById('shelfPrev'), next=document.getElementById('shelfNext');
  if(prev) prev.addEventListener('click',()=>nudge(-1));
  if(next) next.addEventListener('click',()=>nudge(1));

  // card width drives pitch, depth and perspective, so it is the only thing
  // worth measuring — and only when the box actually changes
  function measure(){
    if(!cards[0]) return;
    width=cards[0].offsetWidth;
    paint();
  }
  measure();
  if(window.ResizeObserver) new ResizeObserver(measure).observe(frame);
  else addEventListener('resize',measure);
  addEventListener('facerinna:tvchange',()=>requestAnimationFrame(measure));
  // jumping to a series from the chips lands on that series' first product
  addEventListener('facerinna:cfseries',e=>{
    const i=slides.findIndex(p=>p.cat===e.detail);
    if(i>=0) goTo(i);
  });
  setSelected(0);
  if(nameEl) nameEl.textContent=slides[0].name;
  if(seriesEl) seriesEl.textContent=slides[0].cat;
})();

/* ============================================================
   QUIZ GAME
   ============================================================ */
let qi=0, score=0, locked=false;
const el=id=>document.getElementById(id);
function startGame(){qi=0;score=0;el('gameStart').style.display='none';el('gameResult').classList.remove('show');
  el('gameResult').style.display='none';el('gamePlay').style.display='block';renderQ();}
function renderQ(){
  locked=false;const q=QUESTIONS[qi];
  el('qNum').textContent=qi+1;el('scoreNum').textContent=score;
  el('progBar').style.width=((qi)/QUESTIONS.length*100)+'%';
  el('qText').textContent=q.q;el('qSub').textContent=q.sub;
  el('feedback').className='feedback';el('feedback').innerHTML='';
  el('nextBtn').style.display='none';
  const keys=['A','B','C','D'];
  el('opts').innerHTML=q.opts.map((o,i)=>`<button class="opt" data-i="${i}"><span class="k">${keys[i]}</span><span>${o}</span></button>`).join('');
  el('opts').querySelectorAll('.opt').forEach(b=>b.addEventListener('click',()=>choose(+b.dataset.i)));
}
function choose(i){
  if(locked)return;locked=true;const q=QUESTIONS[qi];
  const opts=el('opts').querySelectorAll('.opt');
  opts.forEach(o=>o.classList.add('locked'));
  opts[q.a].classList.add('correct');
  if(i===q.a){score++;el('scoreNum').textContent=score;
    el('feedback').className='feedback show good';el('feedback').innerHTML='✅ <b>Correct!</b> '+q.why;
  }else{
    opts[i].classList.add('wrong');
    el('feedback').className='feedback show bad';el('feedback').innerHTML='❌ Not quite. '+q.why;
  }
  el('progBar').style.width=((qi+1)/QUESTIONS.length*100)+'%';
  el('nextBtn').style.display='inline-flex';
  el('nextBtn').textContent = qi<QUESTIONS.length-1 ? 'Next →' : 'See result →';
}
function next(){ if(qi<QUESTIONS.length-1){qi++;renderQ();} else showResult(); }
function showResult(){
  el('gamePlay').style.display='none';
  const r=el('gameResult');r.style.display='block';r.classList.add('show');
  el('finalScore').textContent=score+'/5';
  const pct=score/5*100;
  el('scoreRing').style.background=`conic-gradient(var(--brand) ${pct}%, var(--surface-2) 0)`;
  el('scoreRing').style.borderRadius='50%';
  const inner=el('scoreRing').querySelector('.num');
  inner.style.background='var(--surface)';inner.style.width='118px';inner.style.height='118px';
  inner.style.borderRadius='50%';inner.style.margin='16px';
  let title,msg,prize,code;
  if(score>=4){title='🏆 Skincare Scholar!';msg='Outstanding — you know your actives. Show this screen at the FACERINNA booth to claim your reward.';
    prize='Free deluxe sample + tote';code='CODE: FX-SCHOLAR';launchConfetti();}
  else if(score>=2){title='👏 Solid effort!';msg='A good grasp of the basics. Swing by the booth — our team will complete the picture (and hand you a sample).';
    prize='Free deluxe sample';code='CODE: FX-GLOW';}
  else{title='🌱 Room to glow!';msg='No worries — visit the booth for a quick actives masterclass and a complimentary sample.';
    prize='Complimentary sachet';code='CODE: FX-START';}
  el('resultTitle').textContent=title;el('resultMsg').textContent=msg;
  el('prizeText').textContent=prize;el('prizeCode').textContent=code;
  /* A plain number for whatever reads the score. #finalScore says "4/5",
     which anything stripping non-digits reads as forty-five. */
  el('iqScoreRaw').textContent=String(score);
  iqBoard(score);
}

/* ---- the quiz on the booth board ---------------------------------------
   The five arcade games and Facy Run are their own pages and hand their
   scores to fx-rank; the quiz lives on this one, and loading fx-rank here
   would put a game's floating ranking button over the whole booth page. So
   it writes the same two things itself -- the row in this device's board and
   the row on the booth's -- in the shape fx-rank uses, because the board
   reads both and they must agree about who is who.
   The name is the one already given to any other game; only a visitor whose
   first game is the quiz is asked for it. */
function iqStore(k,v){ try{ localStorage.setItem(k,v); }catch(e){} }
function iqRead(k){ try{ return localStorage.getItem(k)||''; }catch(e){ return ''; } }
function iqDevice(){
  var d=iqRead('fx.device');
  if(!d){ d=Math.random().toString(36).slice(2,10)+Date.now().toString(36).slice(-4); iqStore('fx.device',d); }
  return d;
}
function iqPost(name, sc){
  var rows=[];
  try{ rows=JSON.parse(iqRead('fx.rank.skin-iq')||'[]'); if(!Array.isArray(rows)) rows=[]; }catch(e){ rows=[]; }
  rows.push({n:name, s:sc, t:Date.now()});
  iqStore('fx.rank.skin-iq', JSON.stringify(rows.slice(-50)));
  var api=window.FX_SCORES_API;
  if(!api) return Promise.resolve();
  return fetch(api,{method:'POST',body:JSON.stringify({game:'skin-iq',name:name,score:sc,device:iqDevice()})})
    .then(function(r){ return r.json(); }).catch(function(){});
}
function iqBoard(sc){
  var box=el('iqBoard'); if(!box) return;
  box.textContent='';
  var said=function(t){ box.textContent=t; };
  var name=iqRead('fx.player').trim();
  if(name){ iqPost(name, sc); said(name+', your '+sc+'/5 is on the booth board.'); return; }
  said('Put your score on the booth board:');
  var f=document.createElement('form');
  var i=document.createElement('input');
  i.type='text'; i.maxLength=24; i.placeholder='Your name'; i.setAttribute('aria-label','Your name for the booth board');
  var b=document.createElement('button'); b.type='submit'; b.textContent='Add me';
  f.appendChild(i); f.appendChild(b); box.appendChild(f);
  f.addEventListener('submit',function(e){
    e.preventDefault();
    var n=i.value.trim().slice(0,24);
    if(!n) return i.focus();
    b.disabled=true;
    iqStore('fx.player', n);
    iqPost(n, sc);
    said(n+', your '+sc+'/5 is on the booth board.');
  });
}
el('startBtn').addEventListener('click',startGame);
el('nextBtn').addEventListener('click',next);
el('replayBtn').addEventListener('click',startGame);
el('iqCard').addEventListener('click',function(e){
  if(e.defaultPrevented) return;
  e.preventDefault();
  const shell=el('skinIQ');
  shell.hidden=false;
  shell.classList.add('in');
  startGame();
  shell.scrollIntoView({behavior:'smooth',block:'center'});
});

function launchConfetti(){
  const host=document.querySelector('#gameResult');const colors=['#4898D8','#0E9AA3','#C9A24B','#7C5AC2','#2E7CBE'];
  for(let i=0;i<70;i++){
    const c=document.createElement('div');c.className='confetti';
    c.style.left=Math.random()*100+'%';c.style.background=colors[i%colors.length];
    c.style.transform=`rotate(${Math.random()*360}deg)`;
    host.appendChild(c);
    const dur=1600+Math.random()*1400, dx=(Math.random()-.5)*180;
    c.animate([{transform:`translate(0,0) rotate(0)`,opacity:1},
      {transform:`translate(${dx}px,${340+Math.random()*160}px) rotate(${Math.random()*720}deg)`,opacity:.15}],
      {duration:dur,easing:'cubic-bezier(.2,.6,.3,1)'}).onfinish=()=>c.remove();
  }
}

/* ============================================================
   RINNA — on-page lab assistant (scripted, no server needed)
   ============================================================ */
(function(){
  var fab=document.getElementById('chatFab'), panel=document.getElementById('chatPanel'),
      msgs=document.getElementById('chatMsgs'), chips=document.getElementById('chatChips'),
      inp=document.getElementById('chatIn'), send=document.getElementById('chatSend'),
      closeBtn=document.getElementById('chatClose');
  var opened=false;

  function esc(s){return s.replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
  function push(html,who){
    var d=document.createElement('div');d.className='cmsg '+who;d.innerHTML=html;
    msgs.appendChild(d);msgs.scrollTop=msgs.scrollHeight;return d;
  }
  function typing(){
    var d=push('<span class="typing"><i></i><i></i><i></i></span>','bot');return d;
  }
  function bot(html,delay){
    var t=typing();
    setTimeout(function(){t.innerHTML=html;msgs.scrollTop=msgs.scrollHeight;},delay||650);
  }
  function prodCard(name){
    var p=PRODUCTS.find(function(x){return x.name===name;});
    if(!p)return '';
    return '<div class="cprod"><img src="'+p.img+'" alt=""><div><div class="n">'+esc(p.name)+'</div>'+
      '<button type="button" data-clin="'+esc(p.name)+'">📋 View clinical data</button></div></div>';
  }
  /* the name travels as data and is read back from it: a name from the site's saved words is never part of a script */
  msgs.addEventListener('click',function(e){ var b=e.target.closest&&e.target.closest('[data-clin]'); if(b) openClin(b.getAttribute('data-clin')); });
  function setChips(list){
    chips.innerHTML=list.map(function(c){return '<button class="cchip">'+esc(c)+'</button>';}).join('');
    chips.querySelectorAll('.cchip').forEach(function(b){
      b.addEventListener('click',function(){handle(b.textContent);});
    });
  }
  var HOME_CHIPS=['Hero products','Clinical proof','Find my routine','Play a game','Visit the booth'];

  function welcome(){
    bot('Hai! 👋 I\'m <b>Prof Facy</b>, the FACERINNA lab assistant. Ask me about any product, its <b>clinical data</b>, or let me match a routine to your skin concern.',500);
    setChips(HOME_CHIPS);
  }

  function matchProduct(m){
    var best=null,score=0;
    PRODUCTS.forEach(function(p){
      var words=p.name.toLowerCase().split(/[^a-z0-9%]+/).filter(function(w){return w.length>2;});
      var s=words.reduce(function(a,w){return a+(m.indexOf(w)>=0?1:0);},0);
      if(s>score){score=s;best=p;}
    });
    return score>=2?best:null;
  }

  function handle(raw){
    var text=raw.trim(); if(!text)return;
    push(esc(text),'user');
    var m=text.toLowerCase();

    var p=matchProduct(m);
    if(p){
      var has=CLIN[p.name];
      bot('Here\'s <b>'+esc(p.name)+'</b> ('+esc(p.cat)+' series) — '+esc(p.active)+'.'+
        prodCard(p.name)+(has?'<br>It has its own clinical data sheet — tap the button above. 🔬':'<br>Full dossier available at the booth.'));
      setChips(['Clinical proof','Find my routine','Hero products']);
      return;
    }
    if(/^(hi|hello|hey|hai|salam|helo)\b/.test(m)){welcome();return;}
    if(m.indexOf('hero')>=0||m.indexOf('best')>=0){
      bot('Our four heroes from the 2026 Medical Detailing Aid: 🏆'+prodCard('Niacinamide Brightening Serum Sunscreen SPF50 PA++++')+
        prodCard('2% Salicylic Acid Acne Serum')+prodCard('Ceramide B5 Balancing Moisturizer')+prodCard('5% B5 Centella Calming Gel Cream'));
      setChips(['Clinical proof','Find my routine','Play a game']);return;
    }
    if(m.indexOf('clinical')>=0||m.indexOf('proof')>=0||m.indexOf('study')>=0||m.indexOf('data')>=0||m.indexOf('bukti')>=0){
      bot('FACERINNA\'s evidence base: <b>330/330 zero irritation</b> in SGS patch tests, in-vivo <b>SPF 63.8</b> (ISO 24444), and 28-day efficacy studies with every endpoint at <b>P&lt;0.01</b> or better — plus EpiOcular/EpiDerm in-vitro safety with Universiti Kebangsaan Malaysia. 🧪<br><br>Click any product card on the page (or ask me about one) for its full data sheet with report numbers.');
      setChips(['Hero products','Find my routine','Visit the booth']);return;
    }
    if(m.indexOf('routine')>=0||m.indexOf('recommend')>=0||m.indexOf('which product')>=0||m.indexOf('skin type')>=0){
      bot('Tell me your main concern and I\'ll match the routine 👇');
      setChips(['Acne & oily skin','Dark spots & dullness','Sensitive / redness','Dry & dehydrated','Fine lines & ageing']);return;
    }
    if(m.indexOf('acne')>=0||m.indexOf('jerawat')>=0||m.indexOf('oily')>=0||m.indexOf('breakout')>=0){
      bot('For breakout-prone skin, the <b>Salicylic Acid series</b> — clinically, acne bump volume dropped up to <b>−80.98%</b> in 28 days. 💚'+
        prodCard('Salicylic Acid Acne Gel Cleanser')+prodCard('2% Salicylic Acid Acne Serum')+prodCard('Salicylic Acid Acne Moisturizer'));
      setChips(['Clinical proof','Dark spots & dullness','Visit the booth']);return;
    }
    if(m.indexOf('dark spot')>=0||m.indexOf('pigment')>=0||m.indexOf('dull')>=0||m.indexOf('jeragat')>=0||m.indexOf('kusam')>=0||m.indexOf('bright')>=0){
      bot('For dark spots and dull tone: the <b>10% Niacinamide + 3% TXA</b> pair — melanin <b>−18.97%</b> and hydration <b>+49.41%</b> in 28 days (P&lt;0.01). ✨'+
        prodCard('10% Niacinamide 3% TXA Bright Dark Spot Serum')+prodCard('5% Niacinamide 1% TXA Bright Dark Spot Moisturizer'));
      setChips(['Clinical proof','Sunscreen & SPF','Visit the booth']);return;
    }
    if(m.indexOf('sensitive')>=0||m.indexOf('redness')>=0||m.indexOf('merah')>=0||m.indexOf('barrier')>=0||m.indexOf('irritat')>=0){
      bot('For sensitive, reactive skin: the <b>B5 barrier range</b> — COLIPA 48H tested with <b>Grade 0 irritation</b> in all 31 subjects. 🛡️'+
        prodCard('5% B5 Centella Calming Gel Cream')+prodCard('5% B5 Intensive Barrier Cream')+prodCard('Low pH B5 Gel Cleanser'));
      setChips(['Clinical proof','Dry & dehydrated','Visit the booth']);return;
    }
    if(m.indexOf('dry')>=0||m.indexOf('kering')>=0||m.indexOf('dehydrat')>=0||m.indexOf('hydrat')>=0){
      bot('For dryness: the <b>Ceramide B5 series</b> — toner hydration <b>+47.01%</b> and barrier (TEWL) <b>−24.28%</b> in 28 days. 💧'+
        prodCard('Ceramide B5 Balancing Toner')+prodCard('Ceramide B5 Balancing Moisturizer'));
      setChips(['Clinical proof','Sensitive / redness','Visit the booth']);return;
    }
    if(m.indexOf('aging')>=0||m.indexOf('ageing')>=0||m.indexOf('wrinkle')>=0||m.indexOf('kedut')>=0||m.indexOf('fine line')>=0||m.indexOf('retinol')>=0){
      bot('For first signs of ageing: the <b>Retinol series</b> — wrinkle depth <b>−42.47%</b> in 28 days (P&lt;0.001), with significant dermatologist-graded improvement in crow\'s feet and under-eye lines. 🕰️'+
        prodCard('Retinol Anti-Aging Serum')+prodCard('Retinol Anti-Aging Moisturizer'));
      setChips(['Clinical proof','Sunscreen & SPF','Visit the booth']);return;
    }
    if(m.indexOf('spf')>=0||m.indexOf('sunscreen')>=0||m.indexOf('sun')>=0||m.indexOf('uv')>=0||m.indexOf('matahari')>=0){
      bot('Our Serum Sunscreen achieved a mean in-vivo <b>SPF 63.8</b> against the 50 target (ISO 24444:2019, double-blind, dermatologist-supervised). ☀️'+
        prodCard('Niacinamide Brightening Serum Sunscreen SPF50 PA++++')+prodCard('Acne Defense Matte Serum Sunscreen SPF50')+prodCard('Physical Defense Barrier Serum Sunscreen SPF50'));
      setChips(['Clinical proof','Find my routine','Visit the booth']);return;
    }
    if(m.indexOf('game')>=0||m.indexOf('play')>=0||m.indexOf('main')>=0||m.indexOf('quiz')>=0||m.indexOf('bubble')>=0){
      {
        /* only the games that are on: the admin page can switch any of them off */
        const off=window.__fxGamesOff||[], on=id=>off.indexOf(id)<0;
        const arcade=[['match-lab','🎯 Match Lab'],['pack-match','📦 Pack Match'],['shelf-shot','🛒 Shelf Shot'],['deep-lab','🌊 Deep Lab'],['lab-run','🏃 Lab Run']].filter(g=>on(g[0])).map(g=>g[1]);
        const lines=[];
        if(on('facy-run')) lines.push('🏃 <b>Facy Run</b> — run Prof Facy through skin types, concerns and ingredients; reach the gift target to earn a gift → <a href="facy-run.html">play here</a>');
        if(on('skin-iq')) lines.push('🧠 <b>Skin IQ Challenge</b> — 5 questions, score 4+ for a reward → <a href="#game">play here</a>');
        if(arcade.length) lines.push((arcade.length===1?arcade[0]:arcade.slice(0,-1).join(', ')+' &amp; '+arcade[arcade.length-1])+' — '+(arcade.length===1?'a 3D arcade challenge':['','','two','three','four','five'][arcade.length]+' 3D arcade challenges')+' on our spinning game wheel → <a href="#game">see '+(arcade.length===1?'it':'them all')+'</a>');
        if(on('pack-drop')) lines.push('🧩 <b>Pack Drop</b> — stack the FACERINNA packs and clear whole rows, smooth and in full HD → <a href="pack-drop-4k.html">play here</a>');
        if(on('magic-tiles')) lines.push('🎼 <b>Magic Tiles</b> — tap the lane as the colour crosses the line → <a href="magic-tiles-4k.html">play here</a>');
        if(on('pack-slicer')) lines.push('🔪 <b>Pack Slicer</b> — swipe the FACERINNA packs, dodge the bomb → <a href="pack-slicer-4k.html">play here</a>');
        if(on('match-factory')) lines.push('🏭 <b>Match Factory</b> — match three on the factory bench → <a href="match-factory-4k.html">play here</a>');
        if(on('pack-recall')) lines.push('🃏 <b>Pack Recall</b> — flip the packs, remember where they were, then match product to ingredient → <a href="pack-recall-4k.html">play here</a>');
        if(on('pack-crush')) lines.push('💥 <b>Pack Crush</b> — match three FACERINNA packs, with striped, flare and rainbow specials → <a href="pack-crush-4k.html">play here</a>');
        if(on('uv-card')) lines.push('🔦 <b>UV Card</b> — pick a brochure, slide the UV light, reveal your number → <a href="uv-card.html">play here</a>');
        if(on('lucky-wheel')) lines.push('🎡 <b>Lucky Wheel</b> — one spin per phone for a gift from today’s stock → <a href="lucky-wheel.html">spin here</a>');
        /* counted from the wheel itself, so a game added there is counted here too */
        const all=document.querySelectorAll('#gameRing .cg-item[data-game]').length||15;
        const n=all-off.length, W=['No','One','Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten','Eleven','Twelve','Thirteen','Fourteen','Fifteen'];
        bot(n ? W[n]+(n===1?' game':' games')+' at this booth 🎮<br><br>'+lines.join('<br>')
              : 'The games are resting right now 🎮 Ask the FACERINNA team at the booth.');
      }
      setChips(['Hero products','Visit the booth']);return;
    }
    if(m.indexOf('booth')>=0||m.indexOf('sample')>=0||m.indexOf('prize')>=0||m.indexOf('reward')>=0||m.indexOf('visit')>=0){
      bot('Come find the <b>FACERINNA booth</b> when we are at an event! 🎁 Play the Skin IQ Challenge (score 4+) and show your result screen to claim a deluxe sample. Our team can also walk you through any clinical dossier in person.');
      setChips(['Play a game','Hero products','Clinical proof']);return;
    }
    if(m.indexOf('price')>=0||m.indexOf('harga')>=0||m.indexOf('buy')>=0||m.indexOf('beli')>=0||m.indexOf('order')>=0){
      bot('Pricing and trade terms are handled by the team at the booth — drop by, or ask them for the distributor pack. 🛍️');
      setChips(['Visit the booth','Hero products']);return;
    }
    if(m.indexOf('ingredient')>=0||m.indexOf('free')>=0||m.indexOf('paraben')>=0||m.indexOf('halal')>=0||m.indexOf('kandungan')>=0){
      bot('Every FACERINNA formula is <b>paraben-free, alcohol-free, fragrance-free and colourant-free</b>, built on the patented Pure Ceramide platform. Full INCI lists are in each product dossier at the booth. 🌿');
      setChips(['Hero products','Clinical proof']);return;
    }
    if(m.indexOf('thank')>=0||m.indexOf('terima kasih')>=0||m.indexOf('tq')>=0){
      bot('Sama-sama! 💙 Anything else — products, data, or games — I\'m right here.');
      setChips(HOME_CHIPS);return;
    }
    bot('Hmm, I\'m not sure about that one 😅 — I\'m best at <b>products</b>, <b>clinical data</b>, <b>routines</b> and the <b>booth games</b>. Try one of these:');
    setChips(HOME_CHIPS);
  }

  // chip labels that aren't literal questions map through handle() keywords:
  // 'Acne & oily skin' hits 'acne', 'Sunscreen & SPF' hits 'spf', etc.

  function openChat(){
    panel.classList.add('open');
    if(!opened){opened=true;welcome();}
    setTimeout(function(){inp.focus();},200);
  }
  function closeChat(){panel.classList.remove('open');}
  /* role="dialog", so Escape closes it like every other dialog here. An
     ordinary bubbling listener on purpose: the deck's own Escape handler runs
     in capture and stands down while a dialog is still open, so closing from
     here means one keystroke closes the chat and leaves the deck alone. */
  addEventListener('keydown', function(e){
    if(e.key==='Escape' && panel.classList.contains('open')) closeChat();
  });
  fab.addEventListener('click',function(){panel.classList.contains('open')?closeChat():openChat();});
  closeBtn.addEventListener('click',closeChat);
  send.addEventListener('click',function(){handle(inp.value);inp.value='';});
  inp.addEventListener('keydown',function(e){if(e.key==='Enter'){handle(inp.value);inp.value='';}});
  /* the pill that used to nudge people toward the chat is gone; the robot
     speaks for itself and the corner is quieter for the halal mark. */
})();


/* ---- the clinic brochure -------------------------------------------
   Both faces of the printed gatefold, opened in the same reader the
   gallery uses: the folded sheet you turn over, or the six panels read one
   at a time. It is a brochure, not a book — there is no spine to hinge on
   — so it goes to the pager rather than to the bound-book view. */
(function(){
  var BASE='docs/';
  var BROCHURE={
    name:'Clinic Partnership Brochure',
    read:'brochure',
    url:'clinic-partnership-brochure.pdf',
    /* One sheet now, not two. The second face of the old print was a product
       catalogue carrying retail prices, and this is a public page. */
    sheets:[BASE+'bro-sheet-out.webp'].map(docAsset),
    panels:[BASE+'bro-out-1.webp', BASE+'bro-out-2.webp', BASE+'bro-out-3.webp'].map(docAsset)
  };
  var thumb=document.getElementById('flyerThumb');
  var view=document.getElementById('flyerView');
  if(thumb && thumb.dataset.src) whenNear(thumb, function(){ thumb.src=docAsset(thumb.dataset.src); });
  function open(){ if(window.__openBook) window.__openBook(BROCHURE); }
  if(thumb) thumb.addEventListener('click', open);
  if(view) view.addEventListener('click', open);
})();

/* ---- the session poster ---------------------------------------------
   One page, so it goes to the reader's page mode: no leaves to turn, no
   sheet-or-panel choice, just the poster at print size with the zoom. */
(function(){
  var POSTER={
    name:'Dr. Peter\u2019s session \u2014 poster',
    read:'page', pages:1, pagePath:'docs/talk-poster-',
    url:'dermocosmetic-talk-poster.pdf'
  };
  var thumb=document.getElementById('talkThumb');
  var view=document.getElementById('talkView');
  if(thumb && thumb.dataset.src) whenNear(thumb, function(){ thumb.src=docAsset(thumb.dataset.src); });
  function open(){ if(window.__openBook) window.__openBook(POSTER); }
  if(thumb) thumb.addEventListener('click', open);
  if(view) view.addEventListener('click', open);
})();

/* The games take the same tab. A second tab is a tab nobody closes at a
   booth, and in full screen it opens BEHIND the window, so the tap looks like
   it did nothing — indistinguishable from a dead link. Each game carries a
   Booth button that comes back here, to the slide it was left on.
   The exception is the artifact, which renders inside a sandboxed frame where
   a top-level navigation is blocked: there the game needs its own tab or it
   cannot open at all. */
if (window.top !== window.self) {
  document.querySelectorAll('.cg-card[href]').forEach(function(a){
    a.target = '_blank';
    a.rel = 'noopener';
  });
}

/* Taking the same tab costs the visitor their place: coming back is a fresh
   load, and a navigation drops full screen, so a presenter who was on the
   games slide in the deck landed at the top of an ordinary scrolling page.
   The position is put aside on the way out and restored on the way back.
   Full screen itself cannot be restored — the browser only grants it on a
   gesture — but the deck view and the slide can be, and the button is right
   there if they want the chrome gone again. */
(function(){
  const KEY='fx.return';
  document.addEventListener('click', function(e){
    const a = e.target.closest && e.target.closest('.cg-card[href]');
    if(!a || a.target === '_blank') return;
    const d = window.__deck;
    try{
      sessionStorage.setItem(KEY, JSON.stringify({
        deck: !!(d && d.mode()),
        slide: Math.round(document.body.scrollTop / innerHeight),
        y: scrollY
      }));
    }catch(err){}
  });
  let saved=null;
  try{ saved = JSON.parse(sessionStorage.getItem(KEY) || 'null'); sessionStorage.removeItem(KEY); }catch(err){}
  if(!saved) return;
  addEventListener('load', function(){
    setTimeout(function(){
      const d = window.__deck;
      if(saved.deck && d){
        d.on('v');
        setTimeout(function(){ document.body.scrollTo({top: saved.slide * innerHeight, behavior:'auto'}); }, 260);
      } else if(saved.y){
        scrollTo({top: saved.y, behavior:'auto'});
      }
    }, 120);
  });
})();

/* When this was an inline script, its top-level functions were properties of window and its data could be
   read by name from anywhere on the page. A module keeps its names to itself, so they are handed back
   here: the tests, and anything typed into the console at the booth, find them where they always were. */
Object.assign(window, { thumbHTML, sizeHeroPeek, runCounter, patchSGS, colipa, studyHTML, openClin, closeClin, startGame, renderQ, choose, next, showResult, iqStore, iqRead, iqDevice, iqPost, iqBoard, launchConfetti, PRODUCTS, HEROES, SERIES, QUESTIONS, GALLERY_DOCS, CLIN, INCI });
}
