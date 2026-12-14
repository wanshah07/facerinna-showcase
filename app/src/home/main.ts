/* The page itself: products, hero slides, series, gallery, reader, game ring, header, TV deck, clinical sheets, ranking, quiz, chat.
   Moved as it was from the inline script of index.html (lines 4267-7731 of the page before the move) into the
   Vite + TypeScript build. Behaviour is unchanged; types are added file by file from here. */
// @ts-nocheck
/* Sections an editor switched on in the portal (src/home/site.ts): the lists below are swapped for theirs. */
import { site, siteList } from './site';
import { zoomImage } from './zoom';
import { openSpin, spinFrames } from './spin';
/* Run by index.ts, in the page's order, once the editable sections are read (see index.ts). */
export default function run() {
/* Document pictures are ordinary files next to this page. A build that has
   to be self-contained — the Claude artifact, whose sandbox blocks every
   cross-origin request — drops a map of the same paths to data URIs in
   window.__DOCASSETS, and everything resolves through here. With no map,
   the path is used as it stands. */
const docAsset = u => (window.__DOCASSETS && window.__DOCASSETS[u]) || u;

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
  window.__FX_HERO_SLIDES=[
    {src:saved.length?saved[0].img:(kv?kv.currentSrc||kv.getAttribute('src'):''), alt:saved.length?(saved[0].alt||''):(kv?kv.alt:''), title:saved[0]&&saved[0].title||'', caption:saved[0]&&saved[0].caption||'', tags:saved[0]&&saved[0].tags||[]},
    ...SLIDE_OVERRIDES.map((o,i)=>{ const h=HEROES[i]||{}; const sv=saved[i+1]||{};
      return {src:docAsset(o.img||h.img||''), alt:o.alt||h.name||'', title:sv.title||'', caption:sv.caption||'', tags:sv.tags||[]}; }),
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
function thumbHTML(p, accent){
  return `<div class="thumb" tabindex="0" role="button" aria-label="${p.name} — view clinical data" data-name="${p.name}" style="--accent:${accent}">
    ${p.best?'<span class="tag-best">BEST-SELLER</span>':''}${spinFrames(p.spin).length?'<span class="tag-spin" aria-hidden="true">360°</span>':''}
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
  let dragging=false;
  function setPct(p){p=Math.max(0,Math.min(100,p));top.style.width=p+'%';handle.style.left=p+'%';}
  function fromEvent(e){
    const r=ba.getBoundingClientRect();
    const x=(e.touches?e.touches[0].clientX:e.clientX)-r.left;
    setPct(x/r.width*100);
  }
  ba.addEventListener('pointerdown',e=>{dragging=true;ba.setPointerCapture(e.pointerId);fromEvent(e);});
  ba.addEventListener('pointermove',e=>{if(dragging)fromEvent(e);});
  ba.addEventListener('pointerup',()=>dragging=false);
  ba.addEventListener('pointercancel',()=>dragging=false);
  // gentle auto-demo on first reveal
  let demoed=false;
  const io=new IntersectionObserver(es=>es.forEach(e=>{
    if(e.isIntersecting && !demoed){demoed=true;
      let p=50,dir=-1,steps=0;
      const t=setInterval(()=>{p+=dir*2.2;if(p<=30||p>=68)dir*=-1;setPct(p);if(++steps>28){clearInterval(t);setPct(50);}},28);
      io.disconnect();}
  }),{threshold:.5});
  io.observe(ba);
})();


/* ══ THE GALLERY'S DOCUMENTS ═════════════════════════════════════════
   One entry per card, in fan order. Each needs:
     name  the title printed on the card
     meta  the small line under it
     cover the first-page picture (a data URI here, but a file name or a
           full https:// address works just as well)
     url   the PDF the card opens
   Add an entry and the fan re-spaces itself; past seven cards it starts
   paging with the arrows and dots.
   ═══════════════════════════════════════════════════════════════════ */
const GALLERY_DOCS = [
  {name:"Medical Detailing Aid",
   meta:"HCP only · 8 pages",
   url:"medical-detailing-aid.pdf",
   pages:8, pagePath:"docs/detailing-", read:"book",
   cover:"data:image/webp;base64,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"},
  {name:"Dermatology Meets Skincare",
   meta:"Brand booklet · 41 pages",
   url:"facerinna-booklet.pdf",
   pages:41, pagePath:"docs/booklet-", read:"book",
   cover:"data:image/webp;base64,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"},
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
   cover:"data:image/webp;base64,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"},
  {name:"360 Skin Hub Product Leaflet",
   meta:"HCP only · three-fold · 6 panels",
   url:"skin-hub-product-leaflet.pdf",
   read:"brochure",
   sheets:["docs/lea-sheet-out.webp","docs/lea-sheet-in.webp"].map(docAsset),
   panels:["docs/lea-out-1.webp","docs/lea-out-2.webp","docs/lea-out-3.webp",
           "docs/lea-in-1.webp","docs/lea-in-2.webp","docs/lea-in-3.webp"].map(docAsset),
   cover:"data:image/webp;base64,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"},
  {name:"Journal Cover Letter",
   meta:"J. Cosmetic Dermatology · 2 pages",
   url:"cover-letter-jcd.pdf",
   pages:2, pagePath:"docs/coverletter-", read:"page",
   cover:"data:image/webp;base64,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7u7ssZa8zMzMzMzMzMzMzMzMzMzMzMzMzGlesCevI+FUf401tmZmZmZmZmZmZmZmZmZmZmZmZmPm5302hRcIhlCK/oUybxVVVVVVVVVVVVVVVVVVVVVVPQ/lxfdXJC1c8YQKZN78gWkKMBiuLW9IQ9Cxu6pTC74q80PoJERERERERERERERERERERERDyvNf68y4ChMq4aTcLIawDQS0O7Y7zu7u7u7u7u7u7u7u7u7u7u7un7ebPgGYmdysCM5AoKKdzMZejJYQXMQQkidUeMm6wFZwC0HJVVVVVVVVVVVVVVVVVVVVQj6NHFTm0IIzqAF241qmX5Zf/xuT1QweTFjHZVAwXX2zoesPPw4MlizKR8vBlbBnbJ9X0skxmbqRAkAGDAGhjWf3jz9Ci3K7n9fcYKpm/////////////////fE393ASj1ythfTB7gXmtT9UHsOp+WjSFvFP3bu9eaHAzU3+DHq33kui66BWxNc6eR8bAnmwnFl5vZ4BkJDl5ac2YIfm37hdP89pzdqya13BGsRERERERERERERERERE8b2k+Nfwr+/RDBK1HgPVQxVEHztghOYt7fIs5ncs8EHVel249wgMtSImkcw0j6kxMmILt8ACP06ROxNksSGnxE2dsE2PE9IiIiIiIiIiIiIiIiIiIiIvGMVi6xERERERERERERERERERERERERERERERERERERERERERERERERERERERERERERERERERERERERERERERERERERERERERERERERERERERERERERALd21BJR/d3d3dmVAvJvd3d3d3d3d2m2rP64LQr52NnNWuPyDXSfRecwFCDQENPcDmLNtTkHnSaXY9jH5N7E9R1GU0AmuATvbTtaphElsVj3p8p0P0WNz3lE0ZyG1JRFhykeKu93vY+hgPBOjYbsOBq5eIfpveoKH+fmRNyysUqB9udrOiABVVMcL15fzRhm4YA7ARm8dHT38f1Sh1+0UsS+BIvn4BGghEqtra7i0BC6W+jNSNVVVVVU1uBvpTuCbRZUgT8s8GNUn5OBu8DC2GRSgKvIDo1jvPlXue18JPZsQ5TTOMLIXJONZ2/puksseJCIUsX10O3AdawDLBTWVTKRZF6nYwhY0bNf2eP7GCOEe57JEqIY2ZwqI8/5LzlSF6o4VLfDoFMXXKuGWMHWLgMHPgIvp+ojhSGolgVb+iraqDuv4XKhJG9YQ+Zt+e/O1XAqyy9cRZDu7u7uvRM41zya/Zoi71RXqBss/HaM0zOTix80kJ08mfm2b1FMKAj74wrt7+ra8dcA5MxGI/6D8CcS8S6xp0Qei9aHinfvTqHePmdZExM09MrGX30EmF6d6kAFqsIQZl9jJOYVg/hL9FOrn8Cr0q9GuyhC6mlNHfhU40i+WR5qQsY+py1dcaXyUroFFRntxGVVVVVVUWD2CERcru8lJe+GT9uMB8MrBkzbXlE5egv6bFNW6y0r0OY+qvvWknKTlBsTT9APdaNK6WfYv4kec8bJE0p8OEYwpUh9eL7rgYYX+HIh0KOC/FoCmLBPG/YoNPySlzN35WwTzkKybkf7yFlebu7u7u7u7u7u5+I1YjGvLolwxlJsjnBFs6LixeYkiLZP1S3kh8vr5paohJ6v5bsdhJc6i6rOPMenE0fkg6npd0aia8Rg5AHQq7zUM2X1hurHVyzDJd5UXcy3Z7RgpH0nOEUBu8yt/b//////////////jhtOF/y2g7TIPiKO9o70ADmHH/Ay+8szmZYi3l2sZhjgiGxe4nY1w4kIisWU0HYh6KgvbExuB3OCOYJqfoeVc/nbJ5BbpPiL3NnaC0+vd67UoOPspqQk0/9CmWPk5/HWATQouFO+8B6QpHJh1SvhkkJt3d3d3d3d3d3d3d8s4swOLRpBMP/UpypAOvlLQ1krbs07djtS0TpRy5OFaGetnUrL6YR5Jr5UONObgTX9B3jMzMzMzMzMzMzMzMzMzMzMybG0km9k81eUgpff/oe9D647dCt9i0fZ66qqY9OXLG+7vPZ1sN0wILBz69qqDrvOyowdW3R3d3d3d3d3d3d3d3d3d3d3dFooVyPYiGk5AJFHyBK3Yfm2wkMNL3riMFHQUuMqQs1N/eH4U5PXMC9EliqqqqqqqqqqqqqqqqqqqqrjJEREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREQ0AA/v/YPwACLvIsUZfSS+9bPDP3Xbu2DFGPpxdODlUy9VbvNAMx07NuFzbX4YAsXf83JFRzNxgX0DepdJ/EFPJc5+/Al4h2QoUQ00FxdT+unRqrRc9u12u52N/Z0L0+kQ5e8Gx02F1b5YPpX3MXdeR0Wf195LFAwACINRv7KABWCU9Z71DNugGwoIDkHCmLwPx7mpB2TOuBspOMeizoZ1jMKgR2lP5yJpo3F8+TEZvYcUFWCw4XJqRPD5Q60sf0y+910xx3/Cl5mkQVE45Tkr+5D38+L+n7DouLYAjIZVVo1LJ5ItvYgsY1knImURnGYjOZjvTKEaF8l5NsX3Vg/CFj2GSn+e3sRLsr78XUuL+dQZ9744BTjn7fdRkLru087nPKXI0/DQFYgiNKjS7O4SCZ9H6L3NHPCGppP+UGNFiejpGvc4AXbmwO/6/lsRHzoFkQFZ+sRvFCxKiHov77dlxkWC21UMgBf9fL8N+EKONwRSrFYMlL78H6f/es6lpKRHwqTb5wDQG/nq31j0+jL2bGnvUllBvzHJERfr70ykjgWjAB9C2+3yf3B9md9uyfoZI063qNaXME5xZeEcM8vq+PObBnT3bzwTFP4MY71Pi7U2ZB20h0fJsl7b1QkpBydfkaFworb7VnnWH9GM5yWiFvxNgG6cI4sRRKTlmLkZJlVI2ouM124HJtJ+RxbIly11WkmTue1s3HHnEUJweYNEUfvgdGY6i01lnsIJnG9rFRG9tTB1hLgpbmM7KcS7FMOyHCw/r0joA7G96z3EPvbmff2DBHXlWqwuK++zsTK3cqcJ2cUiFsI6S6j5hsotKR4h5nT95NCtjkHDIn0arJ2O7TNGn1S36xumQf0aZmgvo1Y6BaIPECVQwch2ywogC1c+O4TYOzSnC5VPIWMYi+ONNXL//bAzOXXd3Um51Gw8T9VTjFAzxGMS+BfclEwFeMAIriPuZLvmUy1jQZV14+empCcTMdrjNpB68UGlFU1j6TdRVDO7BVzxPHp9Hokq1znvEFvXFiZ8gf7Pc38dfLmSfvhj64JDvjpvisQ2aW42Jm26sQwNYLiC99evWrWg4hka5tmZc+rGLFXKHKvWvl2v3kguNm8ouhsiopKH+Opp5gMbjMBX4ARjeA8TVgrW85sK0yOW8aXCF8upm7a7njKcZoV+Z+xyzgdP+J543CYhVNHjZ96ok4KT0Vj9dmWq8qPEzg1IL2TCBC4TK8dvTe93QOJyWClXlFxklDnScJU8XfdPMIWnMbnBXae5CsfNrUayDsfZ9EuKFi2Mlrv6ukFyhLu7f9LpB53wfi2bJL+zpTjy56qigW/j12M+xf33+1tphzFnarB34RX0iGTgCKY46KSW0DT7778dJQAQTolvRskz7qDMJ17yqJ26gHU9+CHNr9WVh0dNydeWAnMS3jRTPoI8nZPuMjzN4CGSDQjhdnE3ucMe+6KLAd4NUQQ+ISGljgLJhpxSyYeOkGl24OpbTbPVD7DGCeu/7Bbwv8gMMsdzHVIKmHDC6YhjJwXcQ6yoaXi3AJwHumsidpCGstv/c+G6rhKp28Zuh9/CUEGX8gMuquHSXjAgkSK3sjvE8qfraN76QIRG41paga1hbIOhO//vs0TFq1QbysAOG8nPy8mYZL0MB0Iyd/qhc1pIFKuNcdfCym4BsfrOntks9PIC+ZqXeJechBN60iu2jQUdqaEhwQ3uxhqTjQ3KDZluVYju9yX1peW4GZ832uurLIQfJXvr1WBADP/rtMGhH/3PbaJtAzIH2zIABaTvuaFv6y4uGWLa9ELz9fgTtb1k7iezsajSWxnJyILJP1cRqVKnHBalndfFXBTpTbeLyeXxCvq/+DU0vioULw9d9QcJxHuoTL3dsPI22kq/1Xwm4bMW6cjnf/XDXsbL7veCcubcumBomINUCR5XgNbCg4UEFPWPSyAg3zywOmzma2XvysLl6y7i4totRjxGAFkIlOXtfQk/si007pzQQHsnfMXh2jd7idZzoZdfa2xDJ9vhZUAF5db+XGeUnGSJ4czcMY1ktTfWrNYL26WEHeqZTOO2GQI1IPGidaFao1daufaZykGE4bSxhRbX4UOumcMmRXyNVDJ4i3FMzIYSoeVZsyDe121IYxxSJo2XKLJefPf4kU0h0ojlgGLaWamH7xq0QOfK5f3m0/gkEs0c8gqmv3q4LvhrMrPaIO9VF2b0NaD8ZQObINVmzsmIH0Nv0NbM2sPPhT+wEVsx73Qd2pf4/wHPc2yq9xNoHXSA+yrsUgxWgNOjgvCDHDJud0lzjo3KaD3mQeKMALeXCwYjb7tX1zgytWW93bYM854OLxURQL6pyWPx4OEjomTPUEjn8gQVZudcKyS5IcXmgVJb4I93BuIHvRJO9inNYsazR/t1zZwNGDrnUiljgKDLANj7gEFsdC5V35b8YL8uq0a8/AVj28MC4e8Ck0NF/dHcVKFbdOC9iYgBplVxDTkLp4EvmcCro72oiSfjpMvGkLEc6ixM/cqf5yHgkC/2dUF5jbWGuEYf0/h9uC0jDkazMvCAbEGwD1e5jcdqGlaJbDpM08GElfwQTJK9RVdLSiUsvEDXnS5XwSdczBEVTzLQ+BwKhAFi25rMIaf+S+xRYAFymMK/U/W8dhArYgkpOo2f1J8RqkiCCeUwF6bTDlyVR52beMX9J8XXQuCq275eOL05P3gN95rhNFn6vh70AtdmwR02HLny73p4dipV2QpG2VMqCuUGCd4ntBDcqUKjXH+D9qnjBhARajJIprHHkIQiMSyUIX/hYwNeC9m0uqBMR2tTo8lYEpe3Qjw3XFNxW1KGZcOTXjUutydag3Xwo7SelhrUYIHkvnPeMuMNOhNfyHC8uFobJXAHWuGnfqXCxdw/HcoA2ZYNPlgIDW8/i4ltmhTJt2pdvI9T4YX/jGmKV1wPqn+pUvpFh7IJdDpSTF2lnIpThO6QIv0Cdax/MAveobhRaWNxt8PmuUso7hOWYxoO+sXEP9kx3KEZ5XbZ4dlrqI+2K+YU6UrgLA0b0nXpJ3o5L4ybV6xkhC0/p0aZi1/izcCB3KcXnk7WTzCyg/RbHzTz+KFiXqw8BPVqTCUusMVK8X8ZJTjx8ljFJnqg4hTEhBLydHi4mgscYgY01QGnOeTZX3Jyr1YLFsp9Q6Y1SWK1ey+pRX3LqHyLfl97x4YdsQrlwfafi5+1U+H0g+OVtR3P2j5teIjWznRiZbkX3TeR4nW9OSTVdoiMH3aNbpRGETUUSAAfW9m/z+YvZtzVjdrFmqW2c1gMgQgqRnHDYxtnJ1FL+2BNtJuiPjNEWPH4emAJ54fYR1BTO06bDfnelY4OXa7pnExsCPRM3i7MW4ZceT8j0sfcYBlA4x/OpfiK5QM8CGAwK5GI3hActkphGvQGPZQC/+d6tpCRz6D0jYChDjEYBxfphvAokct3YuJyeI2yuw7p3XTewORCs0Pwmw8vE8T4ggB/E8TxPE5SiRvfElPxsHQ3j1u8dhPNIsGD6BlKhD0kACToXKuOhBaCMOEieo07JB2t/2xHr/DQI2ZQwc8dZIX1AjJ/mRwMv0OEc4WjhHOFo4PThaOEc4Wjg3OFo4RzhaOD04Wjg0OFo4PT8DXdOOBYOVIBDlSPgRTRkOdbziFLixKiJNhgapOTX4bvUAaxV5rQNADcJKFrRTxgW1Ng3E7IiYQ1Mtj6eInUPfmW0/OYRcAIvAAXYdAGRq6jdvMTlcPjIKD524ssXbw6u27erk9/8kBm2R87T7WPKgge9eJkMhoPFPxo+n6B5st6RVAwl8BGm3QJQ3XjlFl7r2bEwQNXvViDK1psTIp4/yT+ZRRIq2yXqOjqsSuJs853pphP580vDMR60k28BnubG+9RdpQPuuMcUFXTNTvZlmy4cKiIwdSHn8Va2WVR6MxslXqck51VlMuAdV804ieHLSPZLlhuxmoujNQl3SYsAs9qexEwbGvzpAj8f7M3NiauW0OE2YEjYrFI3Axw+dIvbgIOV92fK5rxirCNV45Py7A2AJCCD2Q4Co1MH00RI1MsoZept1AILxKIymqqhEp/UG37nlSksNJjH0r53WEdQRlAbMyajOfsWrQ/VgA/Jz36tRmspZHfblUvMzC82dTxNTeud/WFvN8VcWrKM0uz/Yzb1Y7FoW9N/90wLXep9Ib68wOoevNjELODHaRq/kT98n0eL9LVNX9TC2mMSvJ0U6ZLzVOlkLF4+Vj+yC3vR1T63i7q24LRrN3QMSEJdcjFo5q4A3lv4RSTRWFHNXXFxVEYN2XMfkY+4BmALrgXZVFVM52AM+ngQU7imnkfdEyIp1IOeGx4m3xKu9crdiHQlzguxAtaUi6b3UzoXtXNWuV3KvnTc3HxgjQhXMiqYGh/JeMcOrJ50TEZru6nW2uH1qQCUKZhZGhR26esEamEk7UasGYI0kyy0EHvbj77k7NAu5+GND10zoOF9tWErBFtxo/Ak/9aupylOLUtZNsmqhZSXWMmNcJ95CsZtvOTb4JB9u5DrtqngHm2jvGcGpFZHY2W4LvGC7OlSCdZCv0/MeZHr8n85yZMG+8PgF5ReODmEbIzBV7RjNEOhVhyK0oxnQ6ESHkKFsVCn5KD11eZV9k1UEGZogibCZs9sZhNdCI73YU1uNuyWeQLPOBo9jD5ZKaBpqWN8R6QK/SulPIW+hk+3S0geoQj3gQ169j/sOXtu2PmfgHPogJEYA6S3ew6VYDBi403j8zoY2X5JgtfWStCxP2iyba8OTkMgZA7GBJQPOmjFRr1i2rdcdllNLcdRInSfbu0wwVErH63PF9OfETxt3h4wJ9JEbLbGlNS4vaJsHzfRSZ7pHl4jPOCiqnF8z345uziyLl8LNHwqM1uIVlouqyhXEJanPQOR0CSKDAr6xp99d8/SHsGPdNgKK4fW4fkCSmbAv3lJ+ikdxcOR9YGLDKIXlycfP+uOAxstJ+lxuA098gCBkq4gbveZm0pULrmmx27v3ecd/rMUKQwSM4LDTG6GwW4Zb77SJGyJdyYgyKOieFLjdf+5YKqIXIAv0xcN0QxXvXHqNs8BEUfdyGDEdinIFfqllY2yYElWeDUklWzH902BxvWgOI2No5u1WbwUwX0yoXGX8gFpFBDWBRAoyLezJcfgnoxy1QC+TsnGMWkWWbWyeOBbU5D2Hx45noqWkjr4YTETWxcr+2s3Yjxp6HjlGB81FKkpnpW+mjAK0Fjb3+h7WQVavAnJBwGQMZ5PEMMajDOS2G7nQIidGFJmHqI2LMvJwcNqNgInC8/MzJdPJpDfBwGtEHYoa7UFQwIBaG+B7DPyWr6n9FqxkLqU7kw9NB7kg1j+k8M/5LVsuDc5uxgRpUIODs8P09Bu4/p1LEIQHaT3DxMGTdQzgrJstLuGBDpez0ImT5kyRhKL015rN27MISJYaB9RtxvRQO6UcwwBZ4NJL6+uRG00HDmO8zNTcsFu78SyYKouT76UsCLIsCFGexc5Oyt1OK+oa2pUQveLlH7Uw6Duc3KSsnHhuLmZ7XrIoecdfh/DjMzFxu0k5hUnyeXyPLwGRRukk4BK/1q0VyAdkEvxVHaIMAt1iOR6buNzLJkJuiLteKoI2+ZKxtoV6D9x9xbMUcF60myTSYVryP6ceaC/lVRE8Ph7eAb0ZGX4W57Q2eZyDS9x1dFWG1JuxS/U+gOcuq0JrWZjr89Ab5Mqz694YKjUPgEFFsLlC1YEfgLC5UuPvWmut9L4Aw371OzN0bqHw8e/08WsVuNdQlvRxIchEDchCqtFjB6NPhd+d1yDrOZen4Z0k3D8JYgeoh7SWmVrz09qzC4KCfb+hGkZnuyaQR8HCULL22eDFIXVHfCJmByESXHf3/KhqnOhYRO9eXRsZMCTcBCx12Uwv5YaIGn+KvHEpndVSVHcJWHt7IoLllv99aEl7pUj0lbrHd4gCGLA/SzGddWCDStAN3GvHZqsynhjlEwgNZyrMXIuzzYh4hoVZp7zhZ1YIW8oFk88uct35k0C5QOYgBI0A1o4KQf6U89zYNnUYJO+Mr+JLgd+duGZ88YQzlPYP/xT6ZwkRPXRaqT0AROgzZwBuGhPh2j+qZGzrB/JcnF6RHYNCqnS4UFachdW/8fOb7TU9udqp48l9sZmtEKN5isbZga2GsIJpwPdlFfsstrbrJtn23/0THgFnb6gYcMaziI3irWJ3RJoX0mMhjUL15au3zu/OfljlNgWpyLAfz3FqtWqrk68pBsu7Wap6SudYfRm2kCCyyv9brALo6TcuJjAClLisoAO6xVsmSd1jiRDz9dBT2xLyLFpGsABENNqPHRKscxspfw+FuxRMWCR4wsG8vRI3S79v0gdgrtUM5Q3hgCVWzb7BQroZ54kypoZ5SPhphWGJNAtGOXZUMmCGfbjRnE4AsjmxwZEQHSY8/g4m1KDwYJqFU7h8Qv2ADrgTK67NWhLasyP0eRPdHCiGFQ+zxAqa/NCd4sb4cRO9H7Eq7/FKqYxsO310XN6PlA7vJ4CpMVRbnOSASIfTjxs3ld8vL1uNYWTy20igwvDCT5pS5phGm940a5prwWlB7u9mMz/0Jb0EQRiPwoU5PCVhAR5eL1IV7t8ESZlZ4sCI9E+VL9Ex+H4L7HX4uTQ7FCC0Sa7vnTG+jH7YhpRcaMZQuN8BbGnmlnsloMQvgi1nqSVAcg5PYDQxCjQYDyNa7nqvvGDJB+ESu6d+oSl7v0V6bEnbzU8Zkf+JUxhNYqxD4/iMvlyKTAzpAg3dHXUImWnxJWnrrVK/rX76WMD3UAilFjvMuPW7xsvpZtIF/iWYCIqjqfji4361srKN10bTYJ+2fG88+6n3m6QZqPqrJXglUYXKVO/hjFaIS+Xjmp4sC4fiV4Dkn7FN4f1l46gA9LE6FgoeHA8XBy60OmIxOsC1yFwcxw4CeRMbzE6+Vj7+MWAoOs3/ZEgeT8qn1nN6E2VTAe2Vasobqn4Zqb0s2b/ese3i6YjwQ+quAD5jtIsaTQX+X0KswmXpLvpMVgNxihswAlEzCYU6RZCERtNznJiDLC6fLXQO7PCg0kaen+d1Z/FzLkG5SOToZYduSQkm3UMAWjZN3e7pLwrK7fIUJLJtMDPTk2m1RhJnMFq7n2VPrDawOFyhvBaDTpdJQcyMX+WhJoEPa03r/eVRDSD2KQVlxq8s5BmlOb+aAPCSchSKY3L/C8ypf8qTZ80p4adG++Nz8Q8ur/Pp1MwAzC1c1KEtBwTwM4iOoV0Hw1yZExlDSLKuvNRwA4Ttoa8YS1jgSdjNxCIH8j5DtsAezBUMHFUTMgwO9K2Z8APNxETRGX3kEkYOKWGiLz0AcwVwMp0aMZl39poonQfXvkPZ7IBoANmSGVDQ0QDDpFUEpAEEBkwPCjy3Cags5zY3cPDy9F/z77eDrQ8OFVxlMNZUHzaNvvSlBgKPwmnDpFW41v4v4U7wCNwmhAOJNThF/M8gCGNMAaX7PE2AEs1IqAMGrz6b5sMjGQzT7tNtGrpNy2i1AI4F4bvxH5QKxohr4AAA0gzRYP80dO4XguXth1SWC7aWNkxLgv4vvFXgLTS3Dy7c2b2sd3jS8gb2/Mjrr8o8YAf8zzFMc8TzEuJQFF9aiD2gdOXUUxrrbwYX4JPc4HT7P6u0ytNKh7MMPkBnxW9G6cDUKgVFcE2V5dQo+7WTDU1sLbm+XrLx8qBwvJPW18bobCt3JudhQEiJnaaO7b99XEllvUteAx5rog4V7y1AND5FqW2tdbCmKLjXig7DU7HaB8oUPadDK/9sbUjIepgVZzn1u2IMGjh7Q+9QUClvqWKBrtTxLCPdnOS0M/J6xfTs7wuIHL+FOVcIRq3Oa5miKDUj7l83DeBrGGYq6SMbEVtALTS44KD5VlhoGEHpX/3QfIrWpGibhJVKD1JeWfnaeN2xe/hjXj3Y4TrXmGvu60jtNOAPOGFmFUVErwtyPPmSF+OS2k3I4mCd5B8VvYgMB2xIuXy0ZdbT5lKPEYp+oq/XsbUPhj5pEOHCP6BhVLW6N4RMKLv1rzgp4bYnYiM/Ouyv334/vw7z3XgYzPK460jE7E+xVnkoNSoHoIaLymG4Mqra95wlsO+nE4RdLBYhty43CrSc7DFFx8lr/3Gh/wrDWY0Ki1JkJgOW09quIIy57zfGSNM0c/mwXT54AEArECYI2OOtog0nwJBO014X7AGgx9MD/OGm3Tu3DJO28y249wnO/gD8ycY6N+Z7vlgqpezpzPrHfftbc7NXAfobqHcZ6Jc8nFliereE5GS9JZUGbCPRtfFG7CKFKdHrSKVKTNCxBI56GvRMEUFlSkt+YFpBu179oI6zC4frsFwk+EkJPbwJCf9i1PkUYG8tcrdFvuD8cX55JyYE9cnRuVU6GVSVYL29KGJBsPKKjqU/fczstNLMBzDW60s2t0n7P3EcsRV/w9Ct3Z2WGhWMO3bjkGNSYtYACukL1nTq9MraPnmeOCm1eFMVmbPuTyD0b/AV9VAx4mnQA+HeU4adjyzRbb1vQmLx5L0qUwxTmjdgDSSLUDFzhKNM8x4sYJ/LtPzFOyP3MAG1U5YHO6NzMAN27ATA4Bbca8MVa6JAsP5kYSIIWKbhoWtb54XhhdonoF6nvm/5q8GPp+/+mWJcGRyBKmvcVYOgXZmMnY1sy8bFLIK38BwKFoJ9Cw+qiAOpd88MCyKESJs17HVQmZyka3AYwbVnfRyQF2jgfMII7SYnlwzi9dOkKMBnPbNT1IzAnXcclU3PeJziLEmvSmrbh1X9gya8LlH9VSdC+GuTsv/6wW9OxYvuPOvNV777nPDWp2u4Rh/qe14+43buRqmYWAGn+o3KUV3rk8ZaAI++jUNPq+lybDMhFaym+pfmkT51Nt7u7WZ8aKNTlnGwHSL/1ffrkaSF6K2G1UwRMvD03P1hCLOwJnDKcKAEi4hkDANbTxgK/MYfp+BnntzO1kjqMDG+z7VrmYItG4eu1YBZAfpvX2W3ES8rCfCsQXuSDbK8QmZ7f5I9UzvSnVtG0Whq/KkHgKRj3HnoARRHp4ehacpRpX5V8of8op6piGHM/uzO15iJzcVL8fggv8nWwUE/slUArvWvATptGT5+vxVFgxqUaDXOCrGlL5NBn79BeDBx52+xK4/li4rB2Vtgyb7QMmmDfT+FL4RBSN6XQypyITRMw4nwRxJcQWCcQxqCtcZPMbf9MpGy5MKh0M1CM1fqhYpMUQBvinKFaRqMS1NdYoHOkcxcOLwiwwFT0OI0NRBqY7D7QBWTqJlpNTFTw/dUeK3OSJHeUZAwRduNPsVmp6KSQWKUfvSnN/80s3B2v78TVSFLjym56PU1kHKmhVJnhzn3UzBUQ51xUEGCppi1R8ZPFV7L3Kro2ygP7KRjcw8sZYybCxJqhYKRUjkK9ha3GJY8EcmFiOUNlNuS+e1ccSRwPrWHYA3gOqeJS5xnVjJ+PSNrrPBk3NN5UNrZXECCCa1GqBP5qBReiKwcK/f81PowAkby9ghO+gpuwjJFJKF7i7srK+oCi6872m7L0ZD4Bjv5+TJ0AqDy08qaDp/OP8v3h61uJI+vp1LtoIVlJYhVvuWMozgubdufSVuh/jJrHAm8VjZzz9h9cGiJVkWka4MhV8g6rvSPaEtw+kDGZHQ5O2BTs2NBKK/t4J9003/hDPoFhKu/6L7J7uaq3m/QQgKikc/l+/qUu8wau8VqKx2ieWpRpQOrvMcqvLB9trL6FqfmXskJ4H3/PCNVJS8MbTI3L8Hdfd1zGJY1dLqUiJs1Yh0BxrQ9fF5ruiBmwoB+DFylqrWWU+ztwS0UGKyrlcE2mVY2xMiPwPNpQPxwtiAUaVnWamadT+B0LJ+KcCFy17gDXTn4J+sWV2c77g0PHpdut8waUZSGNfdLvYv32NwYrvL++uGfl0RJioOAZ8GzUO6XH2z/W7iuvSX8gHfFxmEjdqEq9jg9ZRsr5rMT9kMAMv3ls69sB7fM0RSgytxZLlHabBL5vXOWqvyPuq+AyODDcBFS+ooOkfgheToLJnOAED7XX4fLtY8xTd4n+1A+cs+AhBb0GHpzC/57FQKath0S9QQUX2T8ujG5xW3Q4mfMa9MVTciG8nNwnTALGaS4dbMt9DYUFqcIBHebLA0c5NPriIR6NOapTAwm9hKX/iyp2W7ecmDe1p46DT/mZJ7wk+eDiVcbXfI3lkpjzkh4BUNf1adoULPqWn1AgiTGrIIlUw2KCtOFJE8p5Ec/Ont+n8bc9vUR8IGFjNQ5w4mfil9Fi+BehA5ilIKUnu3+YwnLK3fAyS5aFy0IOe0oPYfn+C8QcwoJjO6oKX7VfmL2U70dtuge4eFc+lcsBu+9N6UybILZCvZuu4AQpYv4SpJkWViQH1i3yXBCLKnNgIeIolzRRQPkNwxpqT+2lejVDQo3Zskb2DKifYvHvQP8fK4eQjFNJwpfYDuUuR8z+S5fNxUOI/agLbkV7DvK17ThrKnnzL8Woa+fs4tos+8/t3LhfyEGO0iJkDIpj7zsEEeA6x3Xv7kuwgvV1unYQ1uYOxoEwcKgc28WxxWCMgGBcNK0x57YMsPq2Qgg4aWWtc3uJQX71llXb5S+uKb1SH36FLkBMdqA2K6iPycv4YggskHvwuOZNExFwgy2AObzWlxZKB37Q10L8qZ670FtlWzY1EbHnE55eDfFGIN/fLEXHLgYGA1qW3ezwPrGy+7+mh3w5f0CLO6hPt6Hw+FTgiLYXiKiiY8EmBgw/cO3rBa6aYEhjMsflLNsDdygfoQiM13TpwILKfH7Iy4gyNPWRPT6+hOJ369Yjz+MuDmCuzTvURlIbJzJ6Fq46CvBp4JLU6xMxioj8eF0i5kU5T20EVNUIIpgUvy4mxX1v7mOTvqxJxbDPCGxEQHOvHNXpBMJ4AzS0Wo6XiW20VkttzfoCqAn1ECibr+np3XsWbdyJWJztPjX5C8FzmzP0DZvhe7gZLM+XDPTM8KY05b27j8cZ7E+bTXrjYD/A+5CI2m4KWZNWLvl13MdrR+4DfzdRVT7bQ7FIGl61QzQA794UExdu3M0EMYu3hQB0t3wAS0tyVRZMd6taGknHC16WVsKX6UUjk0/rYHXCaMdQe1/d0zirr04cFmUafhsi9/ct7OLlZQWFngEG2+6iZtbzKmigqhX3Os7OSehuexzAL7z95n7krgYFNJuOyyimynCH35SUdGIokDHXSvO2UvJ6CoX7gbbugoIYaVAPJCN++Wkvnwr5bHeOqoHepywrAtwRV4ZUBPQ1Vg8E/Xh6glfDhqVlMko553Tmil33GBbqiTZuI3CNTyTkIoOJO6lFPg0oTS5IMeMHIRsE3CUYDkao7MK8e8BX0pTCifD/Yumz1u4BqD8h+xa+OXrjfx2cy2kYp8KHEsJoIpeA3joYf+izoq17eYDzlaaGFKZfldgsfld0z8hhpHnMlb5spFVSTkIietIdONqFzIHL8Z6PHQQbplj5RxzK8CpoWedE8e68R7TXXvrxsA/6SLLVS0NvEIGdKFcAAA1NqLy7TDCmmorTawm/B1L7C036ukK6iBu1X3BN9apzBvA5gwzoHKw6HPkEmyzbZp2EcFGRnax5Y28y8uQ7eMfTBHyj84a3DnabwCFdezgxNnYG5Y/Om/NLipejYUXvVyo2C0foGBUSUMmaCLKNgOQc7Gc1OasHSPvhadRePIGOc9aYPHFTX4jkd8c7YYM3WC+NcefLM2vPiXacB3Q4X1ISkEphxtqvpIvntE14WWZe3931LZ54GttYcOngLpZgbw9i0TQxZ6iEK3/kmDgh6iaPH8wUp+RljM2/QLmHSAkAperxVkH391HMQ3rM+07e6hQhlh9YEtsY7LA25DRJoRJYH8CqzP3abYcBTuC4ieJXroTq1mhH0fdCEW8cdgeB/mzgFc92mR+5iL2LdwjLXhXfsYXc/Z6c5gw6+jIq2w3J/4+hu4GP7kcUF0lZwqibaaqE+XTndVdOBR4AyE5Q24wKgz2gKPTLTnSxaHq5ZT90a0vJSsWeivLojCn8q6Ty8uYopkad4o4Ryz9jjG5s+pebv+3G7IdIuhuDygB8/K5STM+0D/Rc4kPf26i3QUFy6uzBBtMkAQVVHMbKvHzA996qCMD7lmnnvFvagC1dFar2Dc9nhw/Nrl38YEjS6x6sg2UX3b2iMDPWoy51tNc5lFAm01Hak8kuuh38+1RaIF0dBVr/YKtZ23p+J2z1/XrqYAopfTmkzlO9vS/usmk1GEMCFB6KVtvIFPIsWUHCtkqDYEU66/WT6sCjqZ58mpA697T/EfZNTOZO1DqmG4q3+Iayja99hFuwsGtEeNqn24xZfTs7zgr74J1EdiYO9QqThpVOcd+djvPJRu9OKPYrjBEElJjc6OlvsipTFu/JhxBM0Kr+6eSwk5ONL2hqD7dhLtfgWswWLwHuhnbcUw4Cu3euXCNofMqsr1y0z70PvRKmaPuXcYznmtEIS5xNMUpFS1ewwlLMqVBUjJeeNz4bkzfGE1SHebd9Y6iHCA1bt2CtpkjN+OXzDOYTPsFcoplp/YkZIh47qNOIxv/CQ888Ori27VFmoIqqpWMkzf820cJ3t8VHGS7o4w6BpBW6ITjXIfRwC1vPytQzoNvGLvMp4WMoldqXKPn0NQyl1OZqlL1LnxRMiFjIFkIt2hQgi2JRU9awSAVtELdcbryLtWifM9edH4fpvEYWaSw5hxN7SAq2noJtEUrnlUzGQfzzmsImWyiPZastiyWGGhGj/zP72iCTmS77L+XefwViTlLYPfLKYVqfhe08N8fHe2D+RbmngCpGQuYhBhrzVe/7+Z9iyOvFntUJk6hj8omJZDmYWG7KpbHGImGrCcHKDlhj61l9+2JaDBMuhjGWICqvpDZhRiIw4H/FLd3fYuacpq0j8Y5heEJDGXcSst+OdQx5t5B86wNp3/1ea5yHsaXFiYygmBJ3Xvu0Po/01vSwUGlzuqgfKR5OryBookIwN2YSfKzH1RdJesLDAxbuHaIe2pTfWvgnt1srxyfIEmH+KX+qr/9yAHMfVObVAps5ZMp/FENtHnHedqmnOmb+Tv21rbVHFpZeyIET870e+9Yo6f4tOBbZo4MTRK0cGXezbd6H3mMwjzgu7wmzIeQbp9w0shf14FhBsr0Ikh6fmh0OYhmZAnh9v1Y4uRMugt+vXqUxgsIdosxJ2Pxq1Hx/4TPrrBaknlwso7qsDlnqRIYiKcFGg8Seu8ts5vxoYeuBP8lW7gIZKEjAvNjcM9P+2s63gs8jD73UkfFdqbeAUhtirvCxAAF0RduT5GjIYEtqqfQY4MLTcVvPwLptCp4+IgnFF6CqdYDMFSyTCVEbrQSgMYiT2VfrbmtiLvIFmSc35zu1fNsVIGzg2WFYtGdi9SB3RmyGw95FpIW0jbCygvhWcGUVMAqohEhImwX5M0TFHv7XBQMqIJIz2mT0yB4T38BuH7NWSapRjFvi/fTkdZ6hXWUOi5GR+k3bDD6dulUrEAiPY44zAqU1mJRPzUu7NBBYz8bP8zUXs+W0F0RNwH5Qnh+U0P03bU3oTzyE3TRvWgFL5PDkMzHsKatLaVXlsVT1M55WuXxdA2eFZ8s0Dbgw63R5Sl0Yy/j0xFyVU7jZ/8tPniALyl916IQrRwnLCrlDPNtEaFJNDZ9mHFcG1dffjq6ZQCvUU05VVfD2x00enG+Q02dc5gX++t9TWjhbWEeU37602ilPgB9SWLp/3+tC9ueHCx89zX88YpZz5hT1EamNUSiDXOOfOfYnO02R1c/yt8+6RFqiWFamSwMxoG8mA+PuQJfbygb+SW7v2UahL2tZCSAXW84x86OUZUv9GdSO+JltGSlIAHdzbx1fZAFqh+nJYgJVGNJdpjKdIqEgZKpYfMOFjBi2WLUQR3IpI4Y/wmLAdMeLwUinok7SfxDE+meMHnerfotcaiKshmYRh97U8xC8zBKeglK98yPbblFy4Vrcf9gd/PqaASOuNZn//MqAvURTovct+KB0QMkuAnoj7iGN4b8euxyMQJWmG1HN4JzHXhapypMhw73sySN6fTzna6lUr3amUGPNvfROid5YbHNTvkSKj/2erFwSl+6Pi3C03RKd+JJOrUc+37Bzuil8WTG88OFWxBJzJ9TR1i3JxFuDql+Quhe6AU+yit38FEMyH3yUpovruoQ7Vh4y6A6+aFJX80tqcUQ34gKgMKGx5Z9Y2ytpEiYsCc3lpDB13QS+9Xro0SJA/i2Im4Ujv7PG2vF/CZ42JJLXxdGgOID3b4CCRjxJha30IlYN2X4Il9tNSKcGXSVOgkvICD4UuSjjS59iF8Pwlfghf5p6dATTxUZv/5RCouK3uOM7qDyxY3/cAmeNiItcIueaoDswkVLGIQttJeIEKgn84mf1j0N75gX/u69xVLOyV4A2QCbt0oHLxfTU477Prgxt50pLSOTBLpScTaewoBVW8HsbFIC5Eg3f4uLXkM1QE8pNaBJN9r9pMake982H6Ej5Y1H1K4f5MIjNLVzBp+ncSw35kM0G64M0fZZE6vP/THr7k1eTXh+9UsVZiWmGWk3DmTa+AkaIEqj4BBPOxFhxZDyCWg7Tj7o6ZLWf/5K5hHFox3VYrGGAohEifKb6QUujdltRwo5pCmwk89wosBZbRgClkbhxbajY27h5+wrClMKDo1TjysvC8Wh97lsQlqL817eqH0acnvbS8xOi2eiAAQfYbuGPN+GD6CjfmIwhcojZJBlsEnsrmVYCWdjLCdR5G48hSV2Dx317nNlDjtV8HhZLAvlamcwgtCWt7iERywiPGB9voHioLH+Luu9/fPp7vguKnqOx4uNeTWCN1tsgc9WZ9GphBLdJqgLGyJ6vFbaLiojmlDJl5Fxqd/GTcaHpyS/5fMhfW7dJNgKKihZpwrvUJ8atbh0nGpLgbiQxcqrWmkIC6Rkv5a9EPTUt+4Cvt9YcbqDgq0pkjbeKj0iiEWv0EqCvm3tuOGS6h86GzLOMeNq/FaVrnjUgFivANFAK27pIfTv/wBtSXPy5Y6K7X1Sq40Q66Y/+HT5g5Fx7i6WSa3ZxFTKM/N4VRzzbrT2fHlMI6nKqbvj+MV7dDttlMsEDh1A7JQEnRQMMWuv+63ytGvB4GtgWPdVODwna8e9k2Lhhq//CMLUCvoxvtdtW/kAFzop8Sh+YhYN3mCvg/INhWIAWXQo0vygud9G4LYQInb3dX9M4JXCtH3YJvW/B4nIImUvABOMJaLPQR52NfYTQj0eIwO8MiGvO2UWo7tloPXDFALjDVAdEXHBfFLnivSWFdAGEtBFN0UpU94FU9uIVCEbot9a8zNZ+6y+gcBn/aHmHLVxzP9/wh+xsHHilynfVU/Zux4Qw8bKdHSTtZxv7CgZhDPcm2uwob2v0LO7ydfAYWzh4ygfhxT1CbVrmWLLC3mYNrMF6zM9sWfKOr7l0Q0WCGJ/ejZy0pzToIjcDJ97FEz/y6vqy4vgH/C5IzrKFvzd/7pqeNjot+c/qamX9WehqsCui2I0FUVRRfUDSFQsO5uB2szUTIj95/lxDldJCldHa457Mv4C7EySXGE3jU6mZj5sWGwczI1uhQ0t7erdYEyuLAJhosTbUrgsFEnS+TNrQ0Ejd8YipjfLoVIP8gAOW2MTKEz7vzZhyCk9iLw7EKuP4a3i2/jjcr8Br+OSyW9Q4tYao3RXKk/bPV6phovISUnXAJLe/8JhWGGWrEumYwxpx9fpBTNXlstY7gxyqXtR2axDxvZyn7CwfIbLeTghdjR5hpP0PwVaWBAuydT/e9+saqIFS/UG3AezH3gWmKP0/f3saDir7qwIfV9d6jR7hBDhW+ATqeNGl31Q+8lo1Esjuiaj0SuXxbYi0I3vYRf2LVP5eOw7aCMV4OeHnFQaLHUjNvhkzFh169sIti4WDU3qCPg7I1owqXziE9q0bSmdHOve3LbaZTe0Y8uiRIB+PTg85mO055QV1i7i1OdwbtWsDXVAuh1nhumunZmGFx3M+NXiViHm6Gs7BhXgqbP+xGL3kXr2IV5oZI5MXwv6je3ZRM9ySn14f0MSa1MhR3D9x/P/CYrEWpxyIltFBMNwWYaaCaBCXkSLwkani14nyhzyn6oXvZaMOZP0duCQA0pDVlRokDqDO3Ll5W6iL3DmRPIEaRw1wnvZTUInXrtEhGCEMAnOf6qzTVpPxRCrZNx4g1NyfvSX4g8kSKcVsiw1PqYlg8MwHR4jbIwNIMnt0C7CLkdxYgdE1RL/E8QpYhB9gVoBZ2BriqhWH+fDR52LQ6UVio5sFX3wncIqT4hzMowq6+2kXOeEr0CGiotCRquS6OboLOdQYhk0ACItFh5vWRLmNheZtRz6QRa4KW3wl4ihpvYLYBfWCIuFi+sKWl7yMa8H0uxEIFR4xi4Z6dJu4zh3Tx/SHNd8LVw9rx9F5NuN/xXtLVkJD5AYL9rGFhOP0La3uW3VDiyQM8x9N5/XKzQnrBbO0A4jZ0Oy921BioVzaJ+S4EiITplmWOZEjHP46bYDnhZ565UfgiaRjxwxaTj+Tk/cjZslerTBWP/+ZuaXNGfrW0CiYtcFdEDoEKKuc4kTfFWN4peNZTl2svntp9x8IMSWMEc+RUDZdnX75YztQSi4/nAFndf6BQ3RPvs3ym407KbgbpXOO5MQOluZM3Y8d9nSFLBXyjA2sBFcxuZkYsXQaT9RpRJzrReYBKAUBmDVsl4PSfgTJeSAcAn8cwhlwqfAEmXTPzH2/DLpHSmTNPhAUY8UQW76qM3IIe1ooU0sOBd/ypLryELP6SRczr1j7nbmFB5aonE+gbqceMUEPCOSAlOfi12tDAuc51bng458nZKz2E/WLFGlLuEf6fiBERX4E99wxgPFXPsU408PO7FeyDpTO1H1D6AyOmlEnvBNj5NCodFj1HjCXl879j/J5+e8X8cHIVpHi0XEKb18nmYI2gSspsDJvvjpA2F49LD8EczaBVo32bP8//APP61IVPk3QhLpO92TDRvnyKwJLiEafc52PBAPu6q7ORWU2X798arOlMONAr49Rmaco+sfB0FTSy74Q6bF5v/xHom2JLtZqMBba8bD0eqNEt6VsUgOiglt3K5w4e0+s0jul0AZ3peYVo4D0XMlox/3UEGqHQwpLsp8oxS3a7+kkcAMMTXoCc9vLhiTwmETb4LAv4mlCVRuRMcFf9UIm6pHKFb+k2YoT3emD/mUSOXt1DoHDS1Eo8NctHUWY5u/sv2XuxAGKeSougwXfQgM8dAe+T5CKNNYjSGuJWtHcFnCxhuU1wq88k+0HzlT1nx3kL0JEqwtT04BE4GWVi0HO0Le3QiYG1wIrcSMX1AwtBVRBrMJLFGKuBhOfkQ/h6tZ1EVGfa4EbuHd74xgnt224folLKA16WXdBzUzKcrO0lmsojV+SJH0O+SmpmPw0POCD5BiEJfAPwYrMv7CjHdkDptxWdpbGV+J/yXMr0hLtKtxem+nhYCF6Sf6BKHBNvivVurAqImRj9g16YyOQfrKDG+CQ1ebqFcztBJumZLDRgPsDTnGkmolJ98pEPz9RtjnkDKlXrvZ7JbhqIn3lSqvUpwfWkUu/gDghkyFOMu2zlbuJVymxmf1gOX6LTkIDMZxInXMVp4XZxMQrqXAoMS+1zcwn3A8sDfNGg283nJNspaV8wohZJpzeZXlPtf9VPbr4fJdVsvUA0kX1svzWgZvNp1R/FU2PE78YRqXQ0pgsmcwSv5Wc/yVwrm51MlCnhsesw+G/1ttJEpPobbFMXIiK4DIOkNenFL9v14Zug8DZJMo1nn8YB5NGIp/B2KrxmGcFtxfQx1aUyFUZ6lXvuiMI1bpmTz1qPl7asnAA/ibCTi01ocrrFl09cnzk8T8pofbHqF/bA9UO8l9pCm5WLMfkCl6gOaliq8+/59DdTPg7nzoKSfq/3iSlJEFFzR/kBgZY/NUpCgsHvQjsgIZFmkUmoCRy12l+I/ip1Es5kyQkFjfFKV5DkTybynJGWZ/7P9WqsnfDEMJWAwEsbyyut0AAZYTKK0+/nEmmzH1pfpX3ybRN0/x3fQqjYbmKmutsTH3riBsiQgtRSSe7VAlZhYa4A6oGAzav/a0kYvfB5zCO4RUjPxDoh/873E4VWqaz1GTjrwAQdYMKjgMI24WyltywCY2LnTfVdyNjD7TWQcMzIMDXnebVUgKpedWSHBvAi/zjscS84kIAjIZGgwWqCRnQt/6hZq8SHVfJ0BwD0zMDjERxx2zLZYphHKXcIgkDSrunPYt8hKXE4MXVoqkr41I+6H8RxSJKtZceUJs08KKR7uODw/s4feNpIV7zCCOuIII7UYmJ9H1EEdL9PkshqQFDLADSc3zJEAAGwvjb8KeLIxaoMfyoVddp3na5XWFE++pfB8h/t6lgyBtnwmZ1UP3FUyHbAPhe79vMFriUwQgvLXEwUMGonnSuQPdk2SFq5QHAYJ3iVjs/lO4CNooQgb0X19XFo3w+HGMAXIiZCavO8i+Z9Ej06sO1dHyHM1wYZk4Uhw6o+gzFFUaY9EdzX2KqmhIrBh/okUao4yKVSi8itPw/xwkrH8ywQsXhmwPVgF2jcP+yKk/b9RPvn6De5zdTckPFPpsqV8sWEhRolhUvrCDtRztP1qoZNqtywFIDw5LVPKBOx3fTraUxcsldHC8hGnW8Pi6S0by4+6KohDeqer2fh5J2VpGY/viV8Zlp0t+HRx08oMOCXGdTGqqZXxgzYBGv5Zm/jwuFyHo+IG1yaDEImwSFmlBNNRftVQTIbvNJArlLDsp3PItORIlpphhAFWc9wUfXiEFneQUdlGVJnTfjf1aRKjHmyxC1FwjHBDSA4oXOy443lMRanm4wN1eJ5i0jqh0na9woD6we7H3oaRd5QOppVlZEWHe2mWULVEjf5KynJy59nnjaYpglvBc+m1JOQaVnTHEPeWSYvUHowTeCbN/yjQ3fRg43UxJT7z1i2A/0NlFzvXGvxmrlHbG6Il57wGtO0UsiXWStgr4rGtrOFTBdR10Yf5J+b4PtJnM5rrTo/ef9GkF3rmcfoNf/biWA7X3IcnTBV2fm3kt0xif4wrXFBdlzGJR5perkQujlSQKib6A/UVFXgIVayWi8wLXGzUkPktb4Ha9Byfsvdlp/c6SrJ4jfV+aocdR6xkdPjOrNRSZi0U2OFZA7Kkexy9kBuUv6BwjPLHopNVN91Q92dZ1QBSugFCq/u2IWenUKsHi+CC2KLNh5xs1h2azFJ2tpmfrWz8hebl6V8mriCOr8m+DOFrwxAWnmUIEEAypCn/DOTlaivKAdchUilUbnja/HfEY3yMWNqWKyM7SH7XpzMdUqZI9qAliHQwvtfZfgII8sHyobcY4O5mdPQ+AYOTc6BkH4Jye6vV4kmSCp3b+fPiMlTJ8JQeShOxyHmi8pxF86xNCL4dU2WOKtxa0ZRl69loSzK1Be0tSm+CPA2GBErQbJdLqRgcgvskHIW0iCgy3Xlq+7lPQaOHp11KAKbkbCIPnP/bpNOENANdCFZ6C4qNPuLMP2qZ07BVzsIfrIA15dNdF/IxMBCaZbxYW0oBDcV1CKWSHclGIGBhjaxAPS6t+TWMt/6WWuSx1K6a+pXd3CCMALPUv7Kp3umNIpJPUHo1MZs0QX3wIll1zFXEGoggi9k2+OUlml7dVEDfdwdEJbAZvqVovTRa9jkCYSvqx/ho8WvyHAsxan1b/L4W7hvJs5h9WBMVZQlS8a+wmTFSJqaj9YvtHH6JlQGDEhgx+fOmhdczV8Ks+7UJyxBUbOZM6v06okTkKTbNZQAE6/TeMRojDw4/Yt5KzHGe5uI3hLjvoGpmiaSIZg2r4jFQYTaAdPIsTnqPrYEzlLfCmJ+YL/jTl2doOPjNdGts/da14fdxLZq7kBvVw5tysjsZIR4uxOwJXIuMzHyM8xu4difSl71DG9cGZM83d2WXF0K3UpnNHMRn1qWJwpH6T4GvW7oO7yRmX1OkGqNzFOIErle9pqxxB7nFOthjvE0QpFhXymA4pwpmig3HwwZHQFQyVVfUwEYa2AvQWUHuse46+Jeax/N2mOHlgSh4xbDEU4M8/mefrUZg7vgtr9JXKfnjuVunRKFOSTuXJ0lVOmN+xZlz9/8m3PXz0/4JDbKGm/eq3v5GFPcmYeDSh1/ae72Zwp9yCLLw6HvgeqoznIoRsXtc6nW0Gd3iDrY/ggJKS2lGowxGPS9aj4T7zkP25eAVC5OlL2moyvbWolMjaVTAutr2noXIPYaRCAWdWW+W9NyFTC+Jm66ginRUXA3/5+OaLcY/7psoRdcl876nuyXDL289C3EauMTBPUv/QqZEKCFhNRV12jS7H84I9Ypby4B6Uog08kiqdzdqDgNu4x1Le0GHt/nSKxHE5IM7CPXiElEvrCJk5iKjSorH0SSfb6cNmbrq4NwjYkKL67A2T5jBFtkRBpp1D5giIRfKYHcvSIPYCsrciAu5Kidl7VYYhaAFfc+Yt8sWotZ0RRmYdjsavwICRXv54EWlfQcDhLCHXMwNePgPxc1B+eGrj/qqif0EJmBgYcri7HdrYnzhIThsio7KbUc3HwKO+0iMB/SOvc4LWVbXdU1mbHfBJXTWXLf71JfYCNthxlH8i4V0YSOezFdSwwfHrngDITAMTZnV9nqrdFEH6HlAO5qXwHfrWV60137w6bMEEGRyzW1E82KGek2O1BpHY12NEuH8odHahcWyQC3m5Qim0zpCuvf3ldB8KtcVEmIuEGBJWO6gtib+GOzctkeX3Ux0k6JstEJAXDiUp9vWebZthIlGrds3TlUbdlw8j2W60HIuhz10bVzWgZvAXM0k+AnvUx8TYYzcLKtJBTzP1S1YVtdiSY2XHPTfcgfrrcHw0dj2fFskI7DJXx5Hwxoh00lPtQGWvGtFCf60kcBdZQ4q1bLpdqW+EO5kf3LY9AWEuAJi8gtyk4P+5jrj+B+hOziwXddt/MXB7JcJNliB0oz+zThwDM3KDYBOzp27qDfIKoEx6ghKKduuByT4t8zMZ+wf1Bhv5JI9/HOMlpPkfrb669t7W9YClr6mDVi/IkZrjx4RvebhQ6QC3Zaxu19KmYJGuyaSitZuVFSSo6KqULtwKSh2UUDM04Ggw+KDvSUEl+z5a19NPAh5R7MT64Sx9NC4ASfYFAXgBFefa3l2QPYTT9m4GWmY+z7c0o34NrPysO+pxFKIgmpCNyIXTs2HE20O7pm3ltjZ7nYCK33WWO70ISmqYNvRqrDpVQeFCfASS1F8fyVwxsMvCzuepWSg9GYHFS/NqUZV8q/YfpfQoIFlC33wVS77HYdovcmjtXVbxbyNKlda5GnYhrzLcSYwYcTSBUltC95f4tEBemxIG2T3toetNgwYrGHErwN6ITzTBQ2LpsOl8c5R9BidrTwMMoXq2JklU9gX+30l4m3TW1pXu1LYtHmadQXXc7ShOdGYgWDLC7RUK1J6R+8N1G4D8l9oBlBzKKibyGGb7YJX+QU0sAJ7G7GEvv7MJpjI1zBLImf4vDFAMdLFyYTVDL0fRpsAL7GP0bZ6PuVDx7g8xNzZl2UiXnWf2/Lr55AgaDQbnVJyCJKYOGKx6Dy0Yu6xygEorkLO/hQSMIRUCibSxP2bwRoj4lOpIHixS2uLioXoqvwQYutytWsmhLRz6wt4Ln35wJE+wmMJNH4DQhg+Fh0uXHxVcO5Eqvk4qIgPPgxWhIip1gTTUeNekNN0gIm4GHgDqcL1v2N45uGm1/kFEzMYT9In1E+UhWUV5CK0AWqB8JsI8uuQWCjFZ0hg+VMTx0mAC9HZdFUZ9kmB5EO1Mu2qf5YFZWqnSWiNs6RznBn2yu4sgyNaewLDOk5i5XyaPuL0RCLPQsJZS44vj3uL/Nyt5nK54S/VUE2Vg7uu7TCJ2FZDbx20tKOPF1fna4smXWzSFhd6kwd+kJVVkX5RZt1Ea9q8uI+lNJ+cvJ5lmOTOpm3Xg59X/PaejkDgawBdAZ7e/V9mEWSFapivHlCvt3JI/p17QdTiAmqU8zk3prN3f8+gTBYYTMbHCknmwcTgO7qlvlwuQ2elCSfd4oTUnkGT6VbroCZUMziAkaoAhdaXX7KuHHHZAO4Ei8+hD6CCHWbXQTEnQxOgdT7JqSDBhzL22PYYAq1Vz0VR2l4z6ENX8WbkTB6Lh2JgZ/w9tkr5oN4Svv666Zsj7rwG0CcV5AUAqd+WTInd3hPiWZK3gXHMEy17sigH2C3t+luo4PFpk89QUbyKMQm7hswX8xl/0CM+aWq4Mymp7ASPrYnavl2sHFCcw3dxBX2lzd2t6Nw2aUX5u2dsGLgB0S3THJ0nv36NBz1OCJaPhfFDWdDMTXT5drWemVlNojfQLtmPMpVC3TZIIuevaKOmR4Jsc6NiNe451l8G378Y29vGGBjF0hr7akVMRyz+HE7aNQAq5IHVcZy3bnF3oAG/K9/llwDKaYwcke8m+VDEnblbAaftVxGQGHndFdS+BLWFVctC/3EbDNVuJaQsNOXf/ENj3SF+toOOQWKQPue/br09n1WaJwgtzG59kf8Lj0SvGFuz2TnbmO8+Ykc1Q/bSat/7uwDdsIpGn3hhrtrSkmeD2CJjbQJn02dCPAfO3/QeWk/fBfuiji2UnaCiI57884jap4XIRsB3BBZYmRvnnPoh+PniGDkcJWCNwrBb0TqTmoGRUyoBwih8xtQ+ngmxUZou4X5KZm0bxcBaJWTU11NX+auG4r46YHd0tcfVg55+AflP1Rc6GMiPjfRg9yejGyB/2idCW/T8AYRvEEXF+zYHHW9u9+h1x+6FHVdD0Bppt4OfCaMcTGi9P/zjb/cYOdvpgkb1K7AjnClmwo5BKAZV1aklQsrIQFQsjmUrAuCuGFNaiRdT0YVlrPX5HGp8aKzyAGFxNSBqNAqvGKx6krFY5r+Op6De8BGFzDiOJYxJdmucG5jCYJqv9YQM42MTyYLS+2J/njO0eUwD3Z9s7lS5V3q3oJeA9Z1TGzTzyRUhi/ieuytZvJHtFE1VlygqlCqqd9bIdvsRlufXvQ4/DV/9KhUr9UETCnUgGhB5LyevuXQr+W0sc9nGHlNME356FxKCGt92qIWp/NKorgCJxzHPMEvygLhrE5xESqLWdt31J0GxIakrsQZ0Y7hEkWicRjdMQ/0O3czN1q4C/Uxo9KSL97qFV0wmKzZlBGx/OBLzUimVP0txOD4s7/s3cMBh20vabsHAld/YRXq771y1W7EXIY2gBnPLItFLW1XJFEtUMFxt3BRgwuz4NBEL2gSgqSh45jfY6ZeP7bIIGJI/ARViF7k7MX5eT/g98k9WY7J30zI6WQsiR9PGssE6AyMK+zJZVacO/n47YvHI3hqY1Bu1AjawlM78HdquY1RAbzPf+Lfb5J8IKI6hu9BFRSCfFZDK9dXRjd3bkZCTFiOD1qN7KEW2R4tNdmgy3hwzyVgiJlQao62pCUhNIwFsCnURXy8Yz667ZgA/L4wmzyHAcCA8y4rxTfWNmyLzi0aMWnJ0MLT3LwQ2CF1BvDpmtc1iN+9R8SFPbU8np+7Op9ajkB4TAnfhQUbfdsznMdBXk2fbUI29NIb+oJopkEfxZVzcHnLYL6+VoGOi6z5sm0lajUMv+hBqsmAXjGqRoEaozeJUsR3swEUUbsmU9d2aPCHxvbs4QCWGAmYbmf7u3oQvpy1JVgOHXTKoIbVPwXILvWkwowzLiNHJf3Dsv5vVClgTXI1S37xfwGif1/Sfdx43Hq6skcxrf6oyBWlKJyF3lgXAhvTnQHBGXy9sdFmVN4YVzq6Yo6mOOoXvGRlztpTvz33mBY22bNQfnwi5g1nh9vy4swmv3S1Ir90lQjwiDw/8dGMoSMziTXBCZNMfMptSlyn4fWjzdkOOjgCtsDo3IYqimi2N5VXYja5nF4WE3skRfwH2VpYrk7ccOAKazPsYGLz0hFVBKNFkYjFm332hjNse80yuQOEMInMoXw85ymUKwroZrSnlKb/L4BGYZ/pqfYHOClQCZwc8cWTJMffwPSWyDTDA5rjFwOcprFY0VXg85WEhwN02DaxSOl+D0uf+7cvJJ3CpctT2umd9SFVJ+UlSXy8Cw2RqcRDXOVwZ8oBzvUN6OoVzNds4gLj6cDuFvwvM1SBYzoi3pjtVjwMtiWy49XnggcFAUtrREfnAmxwvy63gPKoC2fncLxDQ+L7qDKQvLR0vpjFyGffTXyvmFSyubIMKasb+eNlF4nRUiwo7dC8tMYVzTXhv8Qi1IpIyuqwNeCLTz6b+vvwhEzRXM7s6ZE8Q0/zoZnDrEHaevROSFlXqI203bFxY0Us+0LxHqfDnVeK4Kl1uQ0E1lvQxKJ7DUUDUQtUCiMrpgsWi8SrJJdiDXcZVhzoLzUu6Txwygen76kdQuLr4Cc3LOBWW2dysSUhV3WLkHRcy9eWGxHah1GrVfKkrhdCWzF+K2fAoo/yABmXaIolgMAkBnvf+0MtPMGl0EStn7YOskS5FcFrkkjYkXEqU4myxZk1qVASSmCRR+K0GjI0/uZiVdkf2wluzUlYwtWTy/PJpOGg9IE3qrd2HdFpYD88D69cOKgKmnwJJwH9WXCxA3dWt/utqm1WzKkYslXawL28IkqMIlY77vTBSVdseNISRjJgS1tx90e+3CMe5QgsLGeBx34MJPUfWWatfoO+0cDvf8wUnSf4j5mrbh2IAbxiAA9WCTD8fbKZ77sKLnLFoaKj9DAJUbSkg5sA9gYDbilWCXLG2cJA/oMNZmuf6F3/+rXp2aaBTdgAA8UzrVS/6vuHQNpTFwCxvUNnAPQkcpOohYtDLMxQCs0i7YIEsEpQ2h21Yi7E/E4uX2VAXmWusz7fz5nAn/qTp08Yvx9p8o+roZc63MEBeAJkdyqtqRdGn038f/YyFzHLvnbVPgPtkxlzRn3niJAzgtMt837l9QEiarvWewSqnmFSL75aJ5IHA2NDvJtiTiVrKxD8qBNejGMog2FKbtfemKl88h0IpMNpUijy+iyJA+CIph398Od2b/6P3RyG3Gg7s33G8ZEw8mJ+3pTpa70I9Bl+l+THUL28TSifc9YNxYzYe6YsgL07q5asZUyX7P0jhbe5XLsq1GdwjwZemid28FS5vE+5SHD0bJnSjvP7VBthn/w5s4pRBudAwTgt8WdETvOUK6o/vgHRtWqdcO0XghCuiKwocBMOlT7iZ9iYCznKkFr8QJZsMcaMwAAaX6Dg6BbTm7kymmPgi6ebp6PQoXNmDovrh1PcCECSAU/W5hNOMw0UFuF1LgwY3k8ZZIbNuO52scbwypx9jw62CM0QhcVl1b/Wh5PURVFYMLpuWeUshy1+xw4kgxa9bZeGBQGzj94ypmlLEE1ON7AMGalL7QQ0ezbUuHn+IP88Eco3i9uLJLO/Mrk6YDe5nUsL+fNPBrIHoOQq4y3JOwlb+ZwYJ7l9fFS/RsvwrbmYVyec5R5wHl8KKcD1J8xkKmPlw6+r6NNGXU5F3w4U2lzvymJVZhgeUeC6D1Emh3QYCu9TUvLXWRVC1+/8lF4/k13dIL8aKqDhSWz+4stmB1nu6/Nqcn4Exl18uyb5A4lEqM8sQn8zixMOaQaVe/PI/NOBXJG0mRJEFTiSulDS79ydpOtQbq8P1BSUK7zaFvbL3MgzuCA/43gznYrb94M4lXeS4HFtqbWqXu+JVKK8nQJcYAUrXpS9OMeV6+9LAdYNXq9FvjtovY9Kd7Azv+9Yii0+uaOYBu8c3vYiC5zd7OQnuvlhboLuR91DOvzF8GioBSTWc2s9+cGbO/6APz4e5cQVdPYZOBZKyNhKhRisBQoHrHo9OrcSfRo4q3yslR6tuxTwjxk4J1UfUX59ViQERjiTDBeROn48Tu0FABcy3xAw53lAYkm2Rq+vVt9EpILim6dZ4s6itsmWYt4ouuGez5b4FsxjWERBhcnqbAJca71j7G5VlK+XmW6ix+Tk5Ca8ZlR/LNWk+NmUqzcgibpRbQPruB0PDBCLITKWj5bFz+6GvfLQKej8FFvjYhDuQm+J0v+QDgdLBTK2s1iCaglpHt6WmAtoKeh7z0SPjo7KZk85P2LRxmgeykybP+sRi2KsncAtZmWlqA0oMbaHRTcCOhaT08O5qoRvNkbmxS7l4UNi3guL7Gw3+sKdi5XnnDlr9jWR1V+GFfyhECpJxwvZVsgp4WF+I1+WdfwhB42X0H+v98oD3oPgtA51qiFOCoS5rCIW3xo0dB3033d5JPTTGVQiR2OYjZlXFrKzZ7ilWcFTzDsk/AEcg7wqG7b633ag9A/kL9IEJ+yYrEKFeTUFjdot8WuoQLpveeKpbjKaEdG2D6kbNd/BR1xRRF1wfHwvCBfboEud3q4gIpOJGjar8sn/+VnRkZtonFky3d3oWBF3Wh0qAKiXKXlmPxAQmFXjXty244QIUjOeCZrpU5ZbBgWUEbdXCipb6AytoJj61mbCq4I50h4k81PARTQ2U+Y+jfP8o0mo6YqBVTBcaHAV6pYle1nwq49iosjD+YSEmnJEqwOGlj2mZmSBb4Syr1k08+gCGV5nJ5d+z/JxnXYmF9x4qzHs4ovEaTA1pb38HCyOkkb72Blp2sjyt/Z2QR4kwaVx9xB9eyBipH2rnueG3xyKKS+lkmtknB+qni7hCfMfxge8pboEiKZfyVjmDAu9w8htz5Gy91qPhbFN5Ed7kHsR/N6oqw4o2gUdyCYTHZJd8tFwEjGfR20NBcomXkytewlfmm9+Fav59WTivFFnIRffoR4L6IbR6Ek+Jmf3n9rslgMoNMw6HK8OtyzQAxBHdGgaQVIvMq6jP4+pC/cYI3DvDWxdmWgh7/oO7ehLDoEaj6oIno8G7GakaePqdalDV4Pq+MNPyIrAYU8FfctxdHt8km1h4ukP0Mjw1Zda2lEPrquMWXfFzlxeyMS2+5I5/bEd2hhhGzrurHvqzdwa6eue4KqbyMk6bq3Q6DeoTDGWvJ8CTIPIMKIyxJ5T+kDmkwc2c2xh7jSEVAnqk2aLrdCGaaWoxnaQKu6iP8NwqH2nW+lhRYRjExwfDZ8a7oQJpKXOiBSJR0EnzXcR25hr/B/+PxuZp61cEVbgDU5f0h9SKwxwlnaCS5ec4l4jN8UkxobB+Q9TxUAYtNDwGS1fSXUj5MljYzXbJlHyg1q6tyY9m7rOyEK03Jn8VfzkooijVLdPcmNeDeNshEfvHU5X2CG6rMyauIO70dD9Ol6J45QeQXhWLOuY4OMfB2Yfe7zd26IOjK3l2RC13ATBPud0grNUWq52cgA69/pNQvVOl/Q6qg/osjWjK8lG9iDyX+ci+ByUAoFBwzB4rhpg3rRz5xg1OlVwFBueK/r0h+x3+eV8iCgdM1yl+Olb0k59yjLiscGYfl0AMbeKuSaHVJH5nrZCjT+D80pcDaOKqfUyQEQ2GBpZ/cCnygQI+xOx3g7D69JiTyi4EogLCsxpIolLSPvqQvtMEztnZ7HpmqTXcru6l8A7HIrnGvLwuXshwx7rd6RRJ0P7x0m2bdIjshcTrtMENRHpcoOoCgWrbXkNeoy/Q/zpnH/zbygHh/S5Gm3SBU1L30fLc9G1WSSGD318bjDyS6itVvih/430Qg1dhsNAnHAX2SyTuqrtEntbeBv7CLEE+ekIFRZkaR55K9nAZg8PS5KzqTZ9EYLg4uqD9CuZ/KHb0E/Ez/cBF7EpPZZBFyMnxpz8IsQXi/ZM8eohoEww+277P40mEJreMS2D/CyFxTEGLNPqU5yCQLr2rXbJdxzjeb5vLzXYnPPFiT1TfNWuEjD1122AjsqsLkxscXLmMztWwXjT6bbmIh0arTiqkUM+B2pY8dSfi/xX/X4y2WdYHCiVX3LlwDlFQY5tBYSHMXpP2ooDpJm8CyhqsxXd5hCM9iB6NIe44gPs6ek4l5rUZMBkuHjcHzz/liVaC/TF39DHu3fDt2hexzmJT5GzTNxrNIU/eVxeVel9r1ZcDNgD67y4JAoQrP9UWlmdeKcz3ighSVllds2lG96LKrCsPby0kS0J+UMtYrydlkPX5igff3A2WjXixEe0LIjpUpltC8Yf5KojKKVHRRroagzWZ17iPmQDQ2S12dYoBIqlUxKW0EM9p5OFEacZNn698Hl+LI9crNsvn+ay5ujsDl2jSvivznO1Hv4Yybu3Kj+heanVHWdodJtDIkvEs/YqwS1RASMM+vEyVcMdyKea3QWAa/g15BwyGH634F1eUhEKOJ3onCdrllaQKQ0NIJ0l8hU40KTyflSaXdhcq+ehEv1nQxifkVpCG7cipfQJo73nFsG3g9/azdSYEonniu1Nuf6O/k8CyJAK3p7yNGxVF4LqZAPcfspnmpfzYxsizGZZmWmkpMjNBZOqNnH/nKpuW3RBTZFxjrsljoFrIhC1Pqssty/6LkbV0MAW9MGYK7bYucQMN59c/6JfJJwXKQZ8Az0ids/EGaYoD4opTpob8ln3Tu4+DzZN+xkFB6w1HR1vnC3JB1Gq0/PYGK5uhs7JScMMBWYTF4aTe66ylcQJGXgZUTHfYsTLHwqWk/VSydLl3a9iP9cZfS5XWYum5KEMKfz2bvYVIQN4Sy+xBcgRsgVBnw/dz1LmXNRxVugwDUqzUcVNb7Y1rnB22dwi5MN50aeA1i6NqAvOOZf1ZRjJBRWvM9e5CskzZQekh0tqXbSdIrbwV3+PP9HAqHbpWFOSJ5lPYWzehoehNA3auiixs3I778l+0VIOCucyGKx5C93VOwDptBvKFQsIVDRPJdPCCILGQvcWNPV/t78KK1AQ4BMe5tiCwV/7rGCl0Fce6M4uNZKRELyjlZ+YvZL/EzZZrz++YLGq4MbIJ7XPZ8oJlHFyBGwGQAGYvnAsEUtyoyAYuPT+yQOVIcqvcjSUpZn+xjy3A7/N606DahDa2dfbvQVmxqqXSGLCrfy9RFKxfQAQ1plGmw9k5FtZTSNTDBjIHFzeT1T2hkAdVtlgz0SWBs7vAxiDibqEWrcrLN9CXUGLTeNcYAF9EURmDGWt6KKWI4is0cMM4ovms7YoCw1TCaK/XesSKijnv3v8CNnxRRR/S1sLQarePUVjgFGSxierYoHjOxwSQsUnVOIVqZHM/363XIx857Vtyif/E4hZiFUdz2UqtqA/LKetmiiyMH8MXnYyiI7C6wJjwzUj4ycsrrNymP0G9rkixGhE+3HPtfwpsXff62z72fA8vosZ5CJJ3mjFfpvKUPh+CJ91wGXSd+SeOC3296BwnamajtimMB+wiYE3wFxCOLT+i2rngYX2Gql30FEZQHSqdIHLwgXvL7F1szh9fdTUuEzvBBF2XQbYHkxb8noy6Vs5/l7VN181a1fBe2pZsovL4e6RZ+jKb3Xykq/ctdJejvfAf+GSxjU1F0jFtyDXq1Kossjinhia9kuBAJ1u7SAbzIY2E/cWHO+TJ9vncdLw6HZaL92QNSrqBL6Lnz/qNgdFZBoZWAB+U5M/9hBdjzhlyPYIBZhsQkyvgZMsKuYyjXn77e9jnJgtS2/Nwrs/lSdTXOV/nelVN25qq1wWfHV6wHrWwYp2H7+k5HjzNg2+/GDJ3dLqEnHiBz5pBbbJVzhAB06N9mT4O3hycPV0FkpfqcTn3yBrtO2DdodbyVxdB4/l49za+rS9DdP38e0ocsZF1Q+g2YCoVXvrvTgWCXXA+0T6P/EpOj/1VIL2tKgDkDJBcbdXLVsc1Xaov7prjdZ5K7f5pq+HS5AiXoasgH90qK2X3MJBNB5IKh9+T7hwxhqr9mOm9iavBiRfTpnbn+OP8IS9yDm6gTC3W5g9V/YA95a+xIWgmvITYkC+Vp+CJ6mh0PsNT8/0G+alX/KMjZLkXPQ646BhoLnSCPDo/9/RNoOIYhvi2E0PxyEZ6+Qs23LXBdVNeVyM6+rZ40cipBHJziPHh2GKN+e66zil+fVf//5ZipqeeyOKuvYEpa+5DntuyQLneuNfjzTmLKXhjTYG1zYDNIgPR2QngHg0ITd8b7pPbQFCkse6ZLZAw7NQT4Ywdt1FcG9nfKjPX2eVR6QxZI7Ld1lpxLcK94AwmagvKF/ZvPVesR/aO8a1PdTQMcc2PcxixM22T1rezLsn1Sn8NMyQU2xfyfFHpcyp4ZAcTklUaUcOwL8DdEnISIR/2AZwCUpFUtJb0Xr/18Ya2v4pndH0nS/bDy3haJw06nFq8DHevnSImlu6W0CkOrTEspqKKeCj4CpVgiIcXjYSbr1LD4y9bZaL29qQTHGLdkSrRYwYQRSW6XNhaWgBVIiuVYnUlkbS4Drt15GI5stGkg+qwvciHVUcLL7pk3dBHRJdopW2tpAI/PT71z/S4SlMSwKeadzyXVqPZWYqBVFaYX/1n+hUCCx11nBUh1oOVvWdgzvaImu+1Fv6xpxez6TA4aZn8r0/WyR/GTUHgyyrImsSHifuTG+MX7+LXlk1tzjOVFLfMUJ4XJzF1ee3cqTnpUqeX0h7o3985b2Rf8/cJF4q5R6YviSjfQF5dLovsFENRAgInZIMlCDArbI1zTPIpzDvWQg6I9zaKY6rZxNQys6qhZgDM8O2fYzCLVInpMsn1OMIyzs15KcOoB/VdCuDkVyi0q4oiHJrTSeCYg48roQTV43E4asFhaKallt4C1H+TK29MdFXH7NTZfaeHLqrU+q0t4KpZzNW7qfqWHYyNBNqB8xM8/LzDLXzBr+G6A90j8FH5F6rdh2Dvx1Va44XiYm3aul6ZnOAfhWJgc4dlqNV5BLB2WRDyXLcug36K2S2nn0ZwwwzNU0G6vw7hfGqGQySlr7vvhtPYmHQ/V6xiEip2VWoB4sNAc3CWe+XaWhWyC/nZPjlH0HVXIv8phixxPGw7oCN46L2oD/Lo+kURKEvRRweSuUiIimq84AE1Xor9AJvjvVZAqobUVikAsXamzJPLUkLw5+9usQfCQNP/WL2NtaC3y2LFIU1VmMB3iAaPs+Atl7klyf4u09anK68DBD4xm80ly9dQN1D3hFZmbFMZwITK+fkR8n1tYKiUvZUkzPtq2QP8laj4rP1gDv6OG2Bs6DCmSPMX/V7nTIF27Ih0flQDfysxT1Dz9jp+pk8SXYsGsHpvTb3PRNCmnvNv3a9n+aM3mvUzaDTXCKTyQsIdxBoglgDzcTvvYXX/Vdmkr383VOeHK9kCfs/Sp+jnAlLWhSIJylWCIiTLdseMWdB1SXl351C6530Oil262PWmn9cblamPP6c5qlctZ9JnyW8bbJjH5a/dR7pC10xTPsPWpzoNkLWLzAGQrV4RIXpUJE5tmPCl+nveW1p9rTsLWg4WciIXPrNXrWWSMukutSx5gyB5qHVvYYtFlgBVt8ir4ZNycPY0LmvYYGmaHefGi+LlaUv4skRKIWYL6uN3+qG3pYVfgHxp5k9mJhp5p1LQxW+bnl+H+hoA87tm+5XrZuQnyFMgLeeqWRrv2J8joHNXrnVX88mSOlKdubbwOhVASOFWQmbOYZ0hREZ+88HmmzKl4YPdu2Qz/OI5Uy/rA2puf8kPwF/AqMNcPq/ebn6ENlnp3NnRyd93fSv1E0Sd0giMA5mWf+AR6eprm42Shp1ODbB/HzTWxRWZXcIoFeemF8AjS27FaTRKtjk5cChxPhqPkHdIN/0Bb2/mJ0N4LurHOSzE+A1AW7rF5WnbyT0XtBWuKpoBKJs46/NxIihO4MWrCmaXlV0BGastYfCRJYV45VghQvk8S52C067tjtEp8dA1khXaRYaca6FFgFmDJ3oSDOYxDcxWgUtaim55yh744hXVrAZND+PjZU37JpcAkXGs+9Fpl58+DMDFnlaR7rU6QwLBB+puY0mBjGBdZBLp//2G2MFjbuOOySzeNz+IUPrYY95TTBMpkDiTLh5JoMqhtyrFwblAzlbaMr8uEykEWZHO/l3viPHI54V6QpfnrCt62PES0EZXeHuYEMdesDPNbr2wQyXnPp98RJajxjwhKRj5CBPIWzF/7H9RGHE9o+CkQP5Mk/fmT+pg/UQMi5AIxmApNkfBIiHF41RxxhcNyRKZ4EwC9fexDdX6NAysd3Aty9EGbhAGluCk4s2KoDSFW2m/eYgaNSLE59EjYfSAILCfMTKGabb/o+AmDNvOyyEXfnBzNgKhkRybAZvKu0GvsB0NHjNNEkhevg6Kn+vOOgind/omg5potcNzfFu62OS91QILzkEkyRIUqDkqhNuDVZa6/jspY/qvNnLztti157fzqrDctVgpsYf9lovx5ezt+/PCA47ZquRbFdUv+yXvea4xg8hr/Rf0kAvZAiJ9yPG5bMHKPEpYyaJ2Y5mySK6Zq9HKsyelphwuY4KvXUCkrzdSr2S3znzjlNKG5ylXFrjr4yJ+yr7tsytRFK54cXbpNUJsvqH1m0SwqpAf9bAB8hiaCJLOjD6CyjsUwdUpr/Q8qFwToNYTHMc7jWGrhjZZmRme7spau7duRPWZgG3rVMNcEBwQ01kiYCeAdRnHpe0FPagsAu/pz4UU6XpFqjohMcwaLYFkkC0W/0hMNmO/tOvwHA2RJAVpCTtYYgLsRKcu677Hu1kgm87TNo/tEhBxy6x4/iy4Z+pqlysOhAVrRY3eu8jQdBmydFl1Qz6Oam6fzrmAGezIhinRygqDy9vA6D/BJTUTEMAe7BabgqeT0spvnOlt2LwuZHrYJHbWh4BgQeLRpozWHX3tcRyvsDdDkgaMqgVLRHroHV+dQ70jyPefZFbPbIbBFADmfrwl281k4ZFABwe8Jnk91Rd2hxmTArwZ/gKhgWY+gw76KcI28vUeuBdiASBUa210HVZyYfrN0PuVu34Igrfjgy3pLcKf5dagq2eIjInOLUUTUagl4lVNB1KH6cP+j3+knldEdXWDZ0eu8lDkg5lnxK8Xz96izvulSBIVBJafx0L1yu4NjrcCYtmqh/b0f3EDSyx6d+k/JES+MxBUVqRNgptNu8wOplAFN9YQqwqUfwChdwg6/FOZn/3myhX7UnPeC1nEOyUHwTemtTpM2sj3bXSym3mj/fTfXWtkUJfFWwVAbWI1aC9Q6r32M5/gulet197xYzA0BJlXjGNHhrp3Ma615bqk20aILthoAw9zp9flaWuayZonaqGRCeSVGzvC3uDFYjcZj9/xHuvQ7A3NAK8XV/XIWWgVJdx89TXgNC/2yyGljMvHX45eqsNszwkFBExAFPjltvfhR8pPop2AwiM7MJDfDFvb+fEMydcTPMs0qiEz8LQ4hWUfIUAy/ZkVpP209+Djsp4N9dUee3Sn/OYK4qmtRWWvZ6P/OvJ7h8Dfp1VlGX3taIW93VCTeMZ3is8bYIk6ndKYiTwwbSPDsNR4bTI/YQZkzFUUOTYOsKdP7LV7dUqoEsWQ3KHpb6yuA7R0V0NUbdaU95obJDwfG6Q6b5meiYCrsf3qo0/fT4XWV4Bqt5eFASkZUBzVM43XoUkurWDuqOHReNFTpoBPNczZXDYFBM7UkTlb2OZqAxeK1Urmtg5GWLKkQe6/IjE3TcrRq5ajA5FrIFdbjhK8FjyWiROu2RoT8KeNWJsIMAD8kmEuB77W/FbLuIQ57FMLlkfLYJ1gZF+ZlQTxlKIHo4B9RCBq2GPFP404WbiWmZ/uEcT9KayIS0RihBlCpIdgqGh0KOk9K0bhrZinzMNh7W+mRS/fw6OcvsvBBw+YqudBAvzzKBaAkGIid0FASLjcySQWJj9720c7ar7cjg4jpF8TwJV34bTDeoJX2kSVlXpNysPjJTwbOEciCnPa1bshzk2Q5JRATdlfd0BfSOyM+CS1YAl7f0NMFNukfIdrz5XezHVbfNE0Qz8zjXgI4SxA9npzH+v6ZSwGoGblL59UtGo0hkUJr9QRxy9hACuSNym3Z8AMHnHjQs/KpRhKD6Ia6JYnPC9QU+28n8fWtAlrpQSOECDR5xb2p7pW437paTpCRkgcKiWRWLNn4jS9vPXnJDJB+EeRFgaVWfZJD2jZNDUG2oa1QrlU1eFQlwyw5+2il0JX8UHg2EJ/hWopjFYUYGRh/dLcNtFgSPLrjgJt2TG4uz6d96d8Yn0+oPKDs26dvkfK4MrZr81ZnpK3X13GmNFMUyg9gswLRfN7FlFFMUKR4u/oh61JZAsEveS7pLvln1cxM+Z9HD9JLQ+BjbGuIOAVPSQMFjw9q8+tnckCd3BKMgkktFkhobgeZApIb4MzMi4I4pX9Q5D8B9sid6B+i7tWcPKMnbo5vIW+pWd82BTyF4qBmLU3FU0K8m5KWqwVJbbWVJEkeHWAWq4YDl42tjQ0VqeYJkupY+GDWmjxlpuuCnjpeHWdAdD0i1RRmi/loiiiI+5XByWLxEMlDoDjRSG6uHL9/+93DTu9Pyf/IGWGRdrVKyPH3keUlbPSBm+6VZrbHMR607ZAJ5joPjK2ilg70iegcFOQg7dgJhq+0QP2bd2/Wyas5FwqkBeyOQkm78ABMWVEkkEYSj4/x1qG+Osds7HSVgfmNVaiDTJ3Q5KEkORA0cwUDUYe9vitJDbCL/ssaT/ofbhkudc4mwij/k0FRz+ebH7d8P0pTQLQD7mQf1g6Nr0oMkvyq45XZDHDpJXFFy+WPJWa5wUtaeJWQW6XFswVLJt5E9DD/SDKvImdsZHDn+shOZZriU/ncwuU+VKG1cuLAnADBXB9OxYHuU9nI8vk7PkZFODdS6G+BDSIreCojn9Hhp7pHkbQnS8ZszN0EvjNjemt5I9WByH06uwkarpnUAJNV1kYPqFYKP4yZPIYag1LQgn47Dt+b3T66uOTMMX3CoWVT3oF2lBx3FDDBUg6SRUdC3/XIXQa13meynmw21WU4BO8w0jIH4D6Ws+m96WhTRmXirmFEuKARB3+nvGPV/7wicdgt6ncSK687uPBUDijmrUOdn8vEY51l72XgEp/znHeMVDDBdNJyqwzi1hS4LDFUwvJgfo6f/8BNRICSYC0HvdA4D78wwsvFEf3S/CDk9/+GS4zzf0GZp+PdMyUuw2HkJ08KlsZSeilkxu5mMmv5gId/GPzsaDtHWl66BOCMS8y7s3E0jUgBpTDHYlBDH/cmlPNQYtpeP0hFw4c0SXfhTZA/QLiNLIGRR81r7EaAfgKVTTR+pzcM8E2XyKP2z56Kmi9EmB9H4kIbgJI01upvuVUplymTcexegjKti2KAeOBQMrsXNBlZ0V0tOvwEDKzUPfAyOmCYKBFvJN9sKlsjurRXP63ozztLzGc7rHdnfQFPcUQRG5YWo9V4e1gtPhlqM2xzG1FlC4P5Oj7oQAQdE9AfdslZa7rygpu++d8MRyQA7/YOJ+qO/tri7tYmsWC9rA2CxKIoU/mA9kxc1RrC/oT/rjX2W7jGJEk5gIFuHo7K1uLw7zFMDH+Rx13kllAzB3G5jTMTJloBzqhda6QQPF7rKExt8+xptwW42z+75FDkf5FMPOCC8LhRp+GNuEbjUvac/o1El5mN77hCgtfu2eLcNY3kEqkMdY1ItGdbNQo9uKlvNAMvDqZUfcMVL61p5nf1j/bgzlW4ukwCSokZPefeQ7mGWWMsjX4uSQj2RMEUeZkwhID0WIpAfwnFL2/6gnQ7hIJWf73hLf0+QRli+qVS2kMdBSMFez/wj7pcVoCdula2U/C+xDevlblLnAE2HhTPTBJPZUL+l9vCO7/JxnugfRkT0vFJcCENozNjnhG6iGHslA/1rqqDkbhMMbd2AvagEOV6SMRWzwajpJs04n2k2NdjDdzyx5kYwq0mv4Okt9hT0oPigj0k4PyzfA17z3sFCaC7POdOONe9afXxSrIWrCZFC2zi3cOFDjamPlwFZlC0Tsq+mZUM/uvabG522it+O3L4k43BdpUvPw1ulVrssREh8fo4ojQ0i9mCXfParGFsEbH+5ogXYAteKtLzPQjBl7Ml1QoG4+7DMxOjenM1X8mH03sjwpdOywfLNS8jzlZLSf4JQC3VJXJehc4uOFj7HHeV0pI7WGLIGkLpvQ3+e/RZJlaSIVzHXAAkH2oOI4vjX+ba/lrJN7Lvdw0r7G6a8BKQaDKJL70KFxC/GxT9ICwDwtdOYFVB/1gYlbBcXFRHUjE4b2P6tA9WCf6klDIFrBovbLgiaTdw9s2IM4aNbnoP7IUMiyVyhDi6GQnO9THuPRP0SJHXdxk4f6SKzcGoKrDBIQSrcHurHRd7CpCQOh4lpSyNeVS6Kc/nGKoFuWzq18YuXelIoXxFE24I8J/YGYCYPPHzCmTc7lL5cR6NzB7Ih5jxYJVxweafgdDeugx/CztnohT/bLIETfL9qr0YT3c1nHHCz9/CfdFHfAzJInKz+sBE7WmaXoRY27pZkXpLKij1nvTRlsbEJnsFxdUqytavzfBkkN9/PqQwV26pdyccEba5wMlrIEEsX5CcmzQrdACI+g8E/14GxSjNpX0im+I2tF4oXZXMLVHT9YmGzhH7wOJWG2iGkgYKAK3LRdq8fWobwdsf9XUCv2XjBYk7HWqu3QMqSo8+kEZPcCNwri4sc7zbUhH6uuxlU/Cg++pVrOmHy9o3YVLqNIDw0NHSyTjISd+fnk8H1i6gY+0XkbcjQwuADckVYGjWoPel8fC0+j35AxHS40vmREy7zCJX4Fq5MCbK9Spx1CRY+sYi3rvQojDUJFCF1Kbf0iuor5wllNzF3iV6Xfzb3ArrLMm4EBKP+Ryg8hVQch36FQTMRIBEWqEuk2nJctjuzSEoIb2H8FwdT3w4gTWSn1hLOfPyV0noEaN0ZpvibUEY8e4EczPpItH9vuW45IXsIz4Vv0oV+53Zwdobiti3gLIKOK0drUi66iPUNKXjwXsDJC29XvgiCnqNkuS/kjXN73BQ6tjdSScJMh7tkOTgnXzxVUzGFCDnBTqhWec4EbQna0w2BBUrpP1L7eA3WXMS3GVE5sG+gy9549W0EsIUfd73PleTb5bjnv8KkqZcYIY1dhNKJpDQLJzUJT9nw0YZ3LnC6RgPyE8rMrztlDFIc0GBjxYsePwLHcEm71ONSVx64xkV8I6uAj98JZBfIt05phllLil/lk+PgKuiBak8q+pO3hrPGPFKqHJlXqjgx5+jrWPlqr061NQuOcd4Zz7nVyJuZ0Mismtrj3M/TanAbPSE8O+D9RAG2fhHUGl0VR9hzZSOSDtunbvZHxGjjSKNHUKCfWdOYtqXKS2QmhmFTSFwJh33ngJGd1HQiGVSs3aWSPH73FzUb4Za5xJpUcXW0nSLYvTe3l9dJgpvmQihmrYYMYTbY3V/k4/S+M953zVd5/eaZGEcZ7zX40uJDDZo8F0HWC37VmzvOfYuOnlTiqoPo4zm+JlFTNxgeEZUlrp2w5g9qagUmBdFd0geZuY8wI54xdZxlVBbJk7K83fWj7wjGVmaiiDrdRujiCnF2jjq+c2JE4nHJVGQYEANSJp+NatPKm6HB63hQmqtrJCvZvHKd8Gwho4ou1c46aK91ftbjW8ZLQ8k0lur+5agTXzUYlL2OlEDMyYfUQalTBzvNcBfpTeH/BPXrpUHJTWAC3ASKttiO2Br/kaprudU/XFjpgfoZOTI2JBQFAZGpZdoINChJOfe4EgKAn2ROxauuAcRj1mcIowGs/roYueTacIlelmDYOuapY5itmhan05+qt4sysmN/SHT23oYvULOO6yNVsMIlfxBkPkMJdAb3W8dHddWZE0oGhSnu9+IQhi/XUbJo0/ij1aXMZRlCxLIkydKuouxyRfHX1Nrqt4Kyc08stxk5smucokdIrNeYMAVeMbx66fkZLJkKPovHI9GJcOg8bnhaf9wgJJ1JDqpilmvRgblCs2RjUDc4srjid9INNGMqtcHmWzv97RCZeAh2ustFxVM2cq+BqJG9z5y3VeLO2ZPKzzd/Rqa6vaSogLwpduT5ZF8HPS/f++CHsz7DfiVyh8wfm5sF3GH0+bk0iHpmPKEzwJ+kawBNqHPBCLzwAf4YgkKEgyrnmVhnuXMDOh/WrgFLXC6hH57T7oS4WIQlSoJ5op2yzfgB+X9CDKM9ZB8xru/LqZvkm/YkEy3AGVH58KWod4SAaYuuFefWKMiDTDyfCH86N8TKjZhT3cdDAmhVqWHdNMFIhm4vcxamy6h854QunyzOrjlJWkOMIwp6k+Ipac3vE0IzYCv43UhUttH78sKpEWiwxeFGPbPQLwPjJeZP3tuR9Gvz+lgWB7zTvOzhSOn67FnR63URdhYnu10krzQeMvTW7N+MqmOEsoI8V8or6abrmj9UaXqkWQaVD131pG4lrGykB75vYWrwUjSWvJ3ILvBezAmJ8jD53KXgB0gW1AwyAf1LpSxlrCc8xUnhXOtxuGAwRM6zT54jmPK8iFPk9RKOK8Bh0li6C9xfj16tafnv7Zc3VNG6uDojG3lUBNf/+3UvjhNi81JH3n7PKORXPZid3UvFurHt8dIRLDLkeBJsDAAAvxu3cnfACHZhw81QUnoCKatJGNbIkN3bVXDpzjplM+Pkz5h0tXa7Zvg5qr7Ip4SToRX8nCnLBN+tD6bTJSOuTRzoNshaQo5cAbFEg1qKa/fd9p1fqfqUXo6hpm3V4P5mRnsW08FcoK3ILRfc/cLNNh5MmjYg0xhYMt/wr7TIIStYmu7TxpHuXIxcDOX+GvWFw0EZOHo5SdFeOeG1yEJk0pl9c2g+W8PQLfO1WSY6s0DZ9EYLg32WWM7mKEEE3wBDtxVsNi8GT3NLV4XBF8O9khPkdszJ7V6WaFlsEu1aX4qImQaJ/kV96thHlecNXC+6mXlImiSrsxc2N+CFoy8uFb0UkG6neYdv6lQA/A5CjdOGOEYx/TTrNg2YiK/IKluMNF8oe5eXLt0bS0OQV941nW6FKOXitaqd8fG6o/LZt6BX24xL3IX7vGcAmIyjk6xzjFRSzdNVLTXNQVaDuoAN8/8WpRz7zCZ/MZDMixX0ZfQI6TI+2wuZIOIZ/jfXUhBuUZqVMYUjsEqxM+PCwtQCvtkIq6ciM4TjG1e8KxooXVTSsTVolX5lcxe8koqI6y4b0fQi0uE9/3LBvxr+QhXz2iHezQd/PhNkniY6aXo6qvcRzqAdrb2fbMT/84YWESCca1sn31FZsDH0mZyC/2B2i8BtIFvSgyR9dqpWlH2gEQk3ZiSM7plRF2s5lYQwfLDZhhm0FE1/uaE0F7RAEutsyY7NBNy5f2nDwIJrGATGLlagthaSQ83YCfVz2PjsfpdeQlAVRc0arOPF1hei5gPDoj3Ii9Coxihn9NoEnc0SSDcIaP22Vb/h0V+jv2oTx00vRhHjJlJjA8bLbiV9+opHqoX07b088AD+NKdPYcVZuA4xyy/+2TEVpxQPeUZT2mfmS3JF6SMqevC1DxxCBS0x9bph05Il6v+7yjdrkjt8xK5WCchuy+QTomSbhL9H4FixUXnAyxkpNydO1VMzp+46H/oSotaJ1w3rCvPujyAaSSPPQyWQDUUdrfTHT/7xu+bmJOZlmIeh4kYO6sM9lc0oxqlh/ZHMAkaRO8oyTMiWIYv3s+niBQgQkcaKL36Jcdn77N1ul0BX7Eo3FX9o90hKmqqKYmUOdcbkdwxnGFtUaYuY3VsFdRsby5BIhi2D5Z7Imdb3GOd8Fld7cQ7Qh3TOoBkFhIGSenruf1SLoJlkEZ13Wz8mZ4zr6ee5XvP764dP8TcWUo/blUSyw/JLSyFASogWuTud/nQGmVQnCv+YGlE67Ri/gD/68Wc6DNmfgY0q9VBlHEptOklip8YGjvYKZKOc8MQmkYpeTZOVrW1gBUVXq0AgmsYOgB4cZE37GmnLhsAgf8GRNLu8OZPDoS4H8I1CUT5nlZgxuasQpA+mBvpnZ3jAoz4chTgWS92rXrQgQfL0ZH2RSbWODnW1iUCxINI4iHuG3lTaiEzY0/ioGm7ncHFj90rpjBFeiHJcTNUT1sWxdF60PE7kM8NEOLEX4s589o7Q75Ocw2bs+Zps0KK6yNioJCz8E8m+AZy1LL6/vtORuDfO9G8+KQ2umzDS3XvkBxDjz4K3tBmXNWH2n4m9aZ7VKcE1jWNy695epzgU+jv57wogkKNtJravQzUlwJC0+kyKEPTzZju5NeIOH9fHW8dgtm+0o3hVCcvGXF8rybHwTqjDrUGijSleTRudgreYzNIvl3aCUrubqvHKbrcgJf0XeSCXh5AZG0Ygpc35xo+i7QigU/FoAeulLDJq5qHe0LV0uMI6NPnRUc8luAw8adRnNGPYVC/sRsiEu9kw7eAraJcUScYvsbZOk0VXU3SdLqq393MEq6o1f23Vau2nh0LV63vMRRCeMefvXGqwS52Cer7BKx8NE3RvQV7IJP2bOX71r5DJBRI2wWP/ECV77hmSKIRugqqJIq4MJgEHKEcWlsQ6paX5VcU876F+R1DdVOXFc6McQnLw5ucHxI+ccm2Asvj9htMxX8FSAgp4wFPhNQf/LO/ewv5N+ttpkdiln+GJnjn0BPguU4ZyWrWi3CdSVOV5Ac9B+TwOHBjbe2ZcZZeFzxts9EMaGs6ZxpLuM5HJYZAkqj85uNHhpAfEMYTjPGvJ0hhuhVJ4wrF4EWM4nhNivDdjVbdxcc903qTGt/bgGPNtavjPybu7fFCt/0opLGCT/Um4ztlrWunIkvmqMsxnHuk35ApuVQOhtUSmB21+PTWLjk1ayFxk5rYtG7fACjQUXx9wJljV3FhJZAREgK5MyuNaZVWnIBLQteLTnbcCEAXpGPRzqHZUqCoakSNZ918rGj12A8PzrHP4PORk87vTX7zVEzofT/4tOnIsVXyyq94/WNMQTKLxzkoFDQKUUOmcUIPNc+YvUCsv5NC+ZF90HgqHW1a41lnaq3PW770UJbkk5UZFgTA4/0rQ8d2CsRidflF8GXeLBss6l7/pwXGaY+u3Ep46mbGzOixn4x34WZWEjvKpibHIH3vbm3xSJaLVYozPqsIn+gAg0pAnRN4qHuAlKqRB0Px6UbdMKp9ZKWBvfPSCUDrZ+AklpDIa9qK/vLGQVm4r/q2HVenyYwE1NBDWjSMGFUGryB/REnHMHBVxkNofxQNxED/jJTky2GTMC4C/DOVmyXCmyspPdBCwoHsJEF1oaRbDI6DTgH0Jf6OFrpsDWqwA5O0AaDnlwlGBh8EdD2Mqy6p55/u6t8eI6qPxjayVFoKKh5QdG79kjTMdzHEff69bodWlyglGhvWaS0xQ1RBnLfYY/Hf7ncv6+Mt5E09l97RPlMKb+PFllI+9/7jx8AzC3uvlbklKnk/0W8f/9mssvROCtV+f0IDnzAw3861H39HdNYLAMprd/Vll+mtxndyp30jCq/nUrsVjHTYjJUmdyGjX3eVus8Z7pdfz7e/oYTNFBAP7CG7SPYdfKbg1YIjeK4V6pT/ZsZEGmVV6mKSB5TUcJzt2bmX/6Dsy8C7sDgJMFZOohaU3PIvrZQnTgVb/2t+FK3fs04Lab+H1abRBy7RulwNQwXVQZFB0NdbNlfRh78899j+Q+T6a3vk4wDJqf4aIGRn7gMl7hPQCAKGT1NxxO7/LlGAbcBUA48nzF+4zH9DnA+kRs6I6+NgNhsBema5Cfch0j5aT8FYi0+8bQVb/DGjVUmI41Cym9g2z+8GclNXwkXg4/MdyeYHb0n9ss9cY+1i7yJPf2TsrHWlQmkKruySQ7UFvYWXBRMb1sFLoLgOhau/95gCgArM0mCfiFBF8b4wSLfAw00pvMtxAeEp+GYN6f/fgQrGbO4eRjK4OkztTFk21ZSJG20IXYBHlrEfYgwvvjqyvVDqKmgJVZeYYSBnQrJr7JEY2aVd+1N2S0AX9L+tX/EZ2pBV97hz2xuTimudyed+1jyyZVyqQZxghsA8Ut69CXYSXvY6cA4Is/Pwt+rGmfSrqEjO6JtcKsj1s5+frlg6ye4lU6wPrZ4hAzqsuyw543LIQ19qgPOFTz6yeQeRNFRCFYcdEFwEG5m4nNfmRC506WTRsgHgygMTXXdzX220fAe05kWEUbOWWlDiqqLh8swmJxNqi/FxSl3qh1GhY1e8+yN0uSwPwONpo2ELny4AEsCbiZjZzvhZ9LNxXTr7w2jNzt+JU+gz4LzIX5p6dmRRvlNJ9mc0/wBtkUTCqN/71r+cyptcsPfg1k933KsfGN1KiFSjEf3soHHdbhstSmXLWkyz1EaLi6xhH9HCW/2v5hkvsuLvVDbj8ZDMGbLoz5YC4QMWWVawk6yeW20yK7gGdanUPF5jFJbdra2I0GhViuwHexYiSOrhL1hCPoVLk2uNKPo6v901B5QLKlbN50zjkvwUZLREtDgmoz+lypkH20OBq9HJbtYCnZKJW7337L0uu7mK714yIpnXzcXekl/BnFVFxWnUn4dse4L/f4mr/7+NkmO0ddiTSaa9/68wsZgCLKt1recJK74/A6PmtK4Lu/uKuAf/zGVYIb/lxV6tjBXBsngSw9iOmsOyGxnMTNTv8xSKgQDd1IR7tCSb5laGPZOjir+R760hfHSt9pRlgRqi4COpE8AmTRgMJ8LLvOVkI/TLokT5kAANDhGKdKW3wIH7vu7i/g5Aj/G88HEup8JC7UNVgPm4vaUkRQjzRluCTM/ntLRBy3KFZBK8sXzYh7BjnMdtlKYliGg4PC+vSgdfxaPt1zIAHb9esfcLep9z1598sVdxIV6pjRfUlhd92IXRiT0kapHuNwhKjsQt0uWlxHDk0ud7ufKs7QNRO/eS0tyo3xidmiWjfQEHbdv97hLHGY58jYonxja07m4s5J1V4AMt0EXMX5HJ4gYqEktxupN1d8gOXVq27aZ7kImUxcYnjOgmAdrht5hEllPl9P4TVn3Ye5mTaLuNhijTJEOzwtMpFNdwWcR8Mo8uyqBmdUS1dPjAurwTAxRhBDIsR5qR6HDqVfaYzyoZrfaYxpApKOcQ7/T4USC2RIyOkdt7oVEjAetrvPupRPq+yDywCAB0NVD/NVpA2Cj/IOLi3BUAuiYER+Lo90Wf3ZoHIKXLqS9facuUSnp4bG11000Ap3FkVCaGISiWLMoqf+J7tC1O9nE/ft88GM8WL/bkzGmVRHPhbCl+Q4M37Qa+mlSF25po2cSAUUoB0WN/k4tHmAH5Upw39vCV+RlDDfDMbrGjaGjEUMU4L3pcRsOOPXPI/TXKg1so7Ccs2/nFtU4yDuvtYg3UBts3SZJndyJeeIcBpvjqzIKxWIgt3f0GWphqm0dhCpAPmJ2tIDncEc/jelcT/ypPvfEvR2Kv9xs+V1WCG8wVjlmfqRqp41duBMH1/r99AS2kM+ExravsRj74Y/+v9URLDc7ZxAHiVz3sabkNZJIYq+1x9tCDmSENUMpKqe2BjVKMvs+HU9K1vu2WGphXOg5JdPhNzjnwBl3WyW2riLQE/GbiKiGc2bRTGQ8z55SaaVHU1wZ/mIQ6FADCiYBoLTqFIJomcP4L7i79ToVsIFqeurQFZpClF7pv/KgiBjcDMesUQlBxRpMYgLukw8MOgiF3aGk2XkA01WIdgk0iiGEb+HLFOkbB5D6D2lMS9em1yEj4JIofD6XYBjl9sHL52C4+6VrYLeFdnPoksMqW9nc/L8BTZyT/aRD605cTiKweIvK4SeQ+sU7ab7aFTgMDsQpUA5ZB/OULQ4btLJ29+JsypAud837lgR1GqBU6Dib+lG3ynBSYiiWQ/3SyGv3/IuPOs13FRorlJ7vl0OP57wfJg5u6qWNAIwjck0Ae6YFzn+EoXNtt95JkNedoj0izWNO/bKbI0U47waA5EQnmtBzCrs7sLdTs7iv3r26ADkoaO05/Ij2RaZkFRvqLfrOgrYnxoZds4HaT+Bhu+lHUu0mqtM+aWwWuDUsbBQIt5FtcRBbhil2URY2Wethy6uZcZfcbdh8qm5cOmtoDGNHcn84q4dkXBZZ9LUpI6O7lN2K1+8hyj4pIlNjzz9sBuMSCwwM0uBuuBmpdJT0kjqMv4kwa5Nf0ndZKeNOy9Nn5wFSUFNx3qeA+lekXowI4999nK4SEeJM84yKuWdEu/UJLPEWibYQS9kFlJcjGRTs4LevxtgdVExQO4AXPwviUrzysiInqyi3zoa34Qvikvcgx3AF69AfglqzeBX/xisgY2u+D9dg8DttQL83ZXf5XEiRC4Xk6Y7GfMuL/kGMf8ZJ0AetMYzVh7hZDzV8nVzProbwS1Bw3jZ9bgtZoXOEqXgyoUlT3O84ujq/ZkjaKJ2pHRLTHhzfm9RJ6qeMoO7JW2LXw94lKln9WPyom8TUvGE2UU3aP006lAnP7rXvKlkYjukpAiqOTvizSKCjH6LWJgk/WVOp8h3qG8yeeHEAUZeu3DdI1ZdvD0rGV1ygtv1ftaWsLglQNFdBGfvB3F8lW76perdnA0HgQfPn6PX4/nSP6ey8P/VkrOc7d8HHRjge6i2qYSKmBpRe06GYKQCDmMQ2jiTsYmi6l+WHZcU7pKRTiDhKi0KUFHsOyfLz1YphxJf1xmKpQqZj/hvq/EMvy5g3R2i/1vZqXRpRl0EW3cVeYK9aVr87xTEwTX0/K3bsjpyzAk6gE4lk2jIvaWridOb7vVmy7y8aRnrPfUjwvnnznTf7UiJEJrUOFvBa9l9pi0tJ/6doRJw5Z38bBbhU4K2/9a3kkvmIHLU2Q4pYMDMZt68HJPJJVsiWwnp1Q2gqAiYUSf7fvpmt0Z1tOdbQG5wRm1rCQlyTnpfzuew23VgNnZ45i6HdF1b4M7T0fYcehavSRhUVXInfbUhGgW8YEceSnz9lt6b30zfRjtjHtNzDBicNnQ/gOFdehqHuBcr7jypzw+VqcjlrQ8VqfMbweGGjpFp0vUpxwaV8DbS4YdRYdXcyhMSakNmhXrBuGapyCJ4Y6uSoWbm9JNX3hi1vYJ4LCpkKL/vWgoTT2pylhi9xxmW3CZeyyhJPq9X8aRir/G+jORnoTiYuHRh1dshJ3149qDlxz5x6bS42ifHB6f4/BYVIr1x4U1flNIhyvMwrMqqumI7Whaoh3MH9dFwUgiTEqlz3y6DJk8GFu2wf+WvPK7b8lKr/uhmFGW2P1/ePm6g57LkBs3Oz3Nb7vFzhBRBz0RREaMl/fA3yhzRyq6Bu70Kr+wPPsLI7fjh6S1AUUhZpssn4+dnLV52HqYsX0kCV8wBnZOT/W/FHXxt5u0gLn+X15gPuGub/wZ+l5GY1V+PuqNOF6mah538Wrq9Jl+dVo7J4NrDOTjqlgABgeXL/8pcwAFBL0YrFb9fOa6tp5swJf1j/dqb1NGilaZuNbZ2ySB4irakgd+xQQqJ+rRv4eLWuiA9hIIDlDy0ogQnzZ35OHzMzFZpMPrL58sDBzpOkRZpcQScQwPW2S2cN2TRtJHfoPlzxqkQdy9IJSiEaAvG2C6PlkgOlrM9dQ+PcdHwNHo4G5tsCdCgAKUGSgJTw/gUBWjnp8718q2RhV3r7jueTyJ3dOUtt4PkE7VC2m6pouTrwBGnXZrRB084om89D5RcRomsyL/r17JzybEZY+ixWBPBBmPV0oP+OATmWO67zE/8abzRCPhYxe0CBXaZnjpxjMZNYbicCWnHHkCVYkh+EX04eH3iUMoJ0KWYhzTswq3lWVlnhaLqYVyRn14mB177AMiboPlauqw7/tNhDkt4bmcr3v8jg9jwPKAJdtTAOw15ASOsgudqUTThKh7x1naaTeF+gncKT7a3xCKFSyFjmDIv7Bqk9AzmkxRd/hhqvy1JJFkwR+5lr6Je8GZvy7xwBxLW8WOR2CgFYZmXv+grefoLCMPKyc+FOBSy5W/u/xeKv7VrPlh9mI3BV5Hk1RGbC02/O9RHAl7Gi2wtmtDh2V8U4TqgOipaVf80UWy74R57ebJD34nU7PIDcNCv4nZWmR3zYOEF3xSVeKWqgbzhvcUDZFbs5k4VbmLOlHkM8DR79nvEJl0/cN0/s1i03fWZe2cWvnf6THUDZx13INge6HhPx6oIfExfIK3+Z0jf502bsvCgy0Qj3szhD7ZNc6HEHScu99JA9pp2jj/wXm7iWt8pVSn0bQ2c6eyWZVu/D4bCFuzh9UtZZF+Zg7bOVWr+dciY3Ez47HqA2yADzwHP1g6y7r5zz+vJw0yox4Lvz0pgYIu7feDZN2LcM/fa2x1RruHjtFbk3YnGHyeVy65P9YwpP9BE31VdXUJ2gtgcysM9ZAJP7WCKlTSUH9+AQrDqSCIqW2het/Nk9SluT67BoPV2eEBdhHlWAqgcP4IqQMmD5y2OeOE874ZzEXsUIoKJP9fEhduMbVaUWbd6H/uGM37RHkxveXIlZInMSonEYwrbpIbpdOef92aV+pJF1dJ8j8w+ZKdFIf+WcKbGh66kcL+yESyfo6wvx2RRUlm1BwzbfpF1toxJzQheevvbSV0oQP25NiHJd3+9G4OyjakF5egLEEOzGvW580blpNjZxhmyTYaCozdVkoSVHCfMXm4wokPuUJYwqF0+a3VnQtOaKza9IpY6ikT+BUFgWSYSktR4BzmjC+ARzFfT03014zDdPDOFCfd5HA6TeX4UU8F+wQzQR/5ak+AswyFD6xRIdtHrDZo83MMV2+WdIBuxUmm8obZAaDl45/phX/9/0haDjvye80mWdlbcuCZgoIeHDEZCqDHc48yDXMnAK2i0Jo2tHl8vlEZBEYz3SrxYYrB0v3HDj4o4Q5YrM+KLkHgLQ4LWsyEWJQkTT6SE5JXUmMxRc5X+4nYUb/3L23UJujQVTGC+UvuZBxF6YuVPA5rEyQdufOma1ENHES1vRbcSLKgZFuNN8e8VvwfHnu+VUSFiF5uNlHr+dJ5NpyMavie9UMavYsDDuqVJEkimgsUt9hal9aTM4MLCvzwUnpGReHVg88/6VEG49OSmDmX+RukMgh2nrYHUA2ML0Ix4/1pd/RVbH8JIlDo6jVKmMmJBi6BTZKCeAIf6okk5UVs9PcbdSUV3cYJHD0+po8MUHevluv1Vot6kDCQb+0n4YiCrTP0Ba+X00bGTB4zp5dKlBa+H1QURcXmBcDs0tp1iyL0CdlyRU+Gy8xi0BrO0wWR+H/dIZYju7RnVVA2QQp2SR7Wzerj7NR8JC+0s9o46iPh/8dClAYqXVZRw2NINtwekKyPMWLGbqefa58jwTfU0wnj/j0U3kNwH9A+zOTypGHZevY4/J5V2y+bOP6PIBYLo72e4xv8iGdbcQ3rQ6ANWTON9Qvzc5CJcwn1756nEggZjcwSd9ePag5DSNozy5c/aRpuXBrZejYAef6+1O2sAfQ7AwoAdG2guBIhbt62pEKNaFV4Ag42KNd6axi3NeJc9AgZi1ARJGknRmcOnbaLH9egLSRk75YyoHBno2xpcciJi0+B5d+9hXK6hQ82kwC2Wvou8s8jh1PRjpbOZIkjHE32DpZ2NBBua4AM+VsAVkyx4qoY6JaAN4HMSZKzrO/HLe1cZwrg2GemXgKpi+M6Wr+YHA8CUSnRJlVFF93XZw5+cQE2FaqrWx1FQVUf1zAVpzec+FegySzE8aDS/Lv7XXTEy3xhqFq3jwViMBfSG7UPO8h1KaiQMpFuZJVkuC+JID6cEIF/qReG+gPF2JJ4UP5tvkbTqq4nd94WxP8Z7ydw4bN/kZhpl4iDuL8AbwcTbARJdP0jPBLeRJ12EcQ8Javdzwm1j/ZWRn8BZoh0J9eLQcifNV/noH1A90zgqK8soCq2jYfeFbtFAnXE6/fIQXYy2dHfFpabD9RRom6UUAaK+z7XCdhEXWdKcrs2fvh0gf4GTZuLsEFU75hxZi1BeeW39f8cEvhiwfp7kckePHM+DfjVMLkq4jY64koYg1MFt0on/0Ox86+PmP7ULPjFnf22mt1e+8CCTN4kPeOLdr2zQtWu7G/EOwMoGAu0CclH7XXv1RIPR9SLLqMHbZ7JpiAn+Et/jclFV7y8dV0Qqtdx2pIarPshZhvYAYcg9vg09H9At/w+zDbzI7wabRiwn/LfiHoYhnUJ7X8iz7jKA09FxeY3FGuHWTJupcAeZOUvASLAfKk4UibIstPDi1mPWxeJb/sFmIcE7d8u/66KUqSZy9xvw8zWKJ8bmxo0U3wuoqpA6co+K8Em0eOfbphReEyCQdDPT+kojqTnJBJ0d0qh4iAp0b/1y8zRETLfWpqm2mA1XsytZRUTMO0tgXgqgtNfv4QQG3vW0L7Y7MUhXWjVEXzLAbDUbI5VxRXACXNIWgcDm9VHTaO7yX8I8hw3W+yVH2V338pTJLt9qBLRntqq3/KI+JtGhtuM1wu3bnULtb/0jIJhPHIC27mNG5PnO0dfmh7pK3uucRWyH2L/RiXYgJa7Trm/rsElyDFU7R2qnVDCA0hoSlncxdQLrViWAL/ST68C8gXNCfgLYgisSg+TratUklpsxdgjNWyq9Hgh8VohtiE+rPD7KDUY/0SwF+X1qrkr5OMlubFCGGpM3Bgo2QvW8pzn8af3cefX5exKkcvZelBOWxVgz3zN1KFgvph2sp5BtwcNjmSp292SDAGkXX9uwFNPeCQCnJAFSou7VwlweZvfjKyTDcDvnxmfIQPRK/scxXT6qoLgBFdp0UQgGLgoX/fhWGndtWljzWpQKke4AfTBOgj6MGxnRhOTVnYV/Yaw/lKZaUMGlW8xIn/sK4575LsVIYjkKjZ3DtmbDXSS/IFaSVs00tws2185qxDGetxuTHoxNSLw/lVRM+XOmMDQ6MIP0AgyFJVSU+2YJOdJ8kdNTLPcBrWXzD/CDjhDNWyhfgQwqs3wMtK3AXlIJrYaG9Akev+1Irp5d483nm9bf7hCqj9ZtveWZAbermFpYjaOqDbG5XtqK1QE+18ycLjEXHT80BYPLnvX63FxW4mgUfMNZurQ7ZUmNicfgJb+5MnX0dWQ3dxegeQUnAOzFU7uTFmcF53bxLYe+dJR8zEvE0AtH2fxIXmh/RCvxSUX+J45SjGSlfZS9EYUf8sRJTmcDPayMYxDDkA5Uq6S19+2wClbvTMs8rJlayuW240NrSSkt/fIe1/P9RlLBs7SWqADfW2bz4qjVqBFStnQgelinx4Pg481oBbmy8T5j1sOWWHbjtLTc2FqWSQARtz5UciW7PwYg+8l46QfX1+faM2Q7E0p9yumVsnloIDsEcMsYFhIEmE188so3aPLxJKkNJ9/GdRHbL1C0sI73mF0MgSn7H5Cd+dM6y1s9uBorBuDdRQU18hejBV4LiZeBuxcLJ+tSHyWcnfPxJvW+ReD1fXT1Ll318C6j5ehN1x5phA06/tSH4yBU1DbGHU+pJziTI3mIVUuGEcE2vqfwiwGCEbgsW8iwiXsEZN3yQ1GqHjCBGnM84429HNUWR9jA7sqTpmFFA4zTB+2JecqtNc9Te0qJcOP56NVxz2+8Bwj28aixnf9ZaeRXWWEScU2WLOnMNHVD5ZfYT12FxVRAkLU44AQppuJajBznL/dmYrejQrmDsd4SnMUPerhlKFHZTYkdUNpLNjfsdpXQukMBSfQhe5sL/HwxE7+Ru5Ne1yCggzjm058VQxeHhi9bAA4POxtCL4rPeN0AExf/FIdnf06+9qR+cVq6heUwmuLoVmKIu8acD3C7RrUMwWMfJ+ZuJR/PFGphBVsptja3oJ/yYrfbM5VCWSe5PEHrHfgH5fLN7VyjS5KvacwGPe9o/f8cDyERPGIFkZTEftNzMZ3QGoLZiOi2a2ZViaSW0W5dnPv6hfFvQLywxGP0VaOXtCavqc61ydPOJ0ISukKsMWmA241Y7UaPlMRkCy8gNMNmL13Ir5O57I8o4aVxxZax8Td68icVQNwAiXOxoiIDO9qi30liPeLPzzQXwKIUcUDv6PsVy6t+McWOYC4uZk+J2SqBpQqKuy42jrTOUtABZH6t99FhRxMVHLFgtiHh4Z94mDZTf7XNkY5Llk5nrHKf4keMZU/9kfV4ug8I1iCrfWEBqDiYkQBHOF6iSO2Hra0oJBb90LPxWPbo6UyVIWKTeCK3uYVZCfCC8bpdPTGTvh+lPK8fYsn1J4TInzqo3a7E/cuKAZF590F6nKhHj4qs0vmN4iRawr2audCRpc4KUC0mrEjqizCGCOzRAHZ6M8k1Puu449yGVz4eP2UMh3UMnrlqHmmISbExS7lF76k+Ruq0Xrsk8J335zEJ4PbzOXYgLscetoAvfgIsvGdMjiCWYlVaFUkuHegRQ8nR7TWc8FgXMTbBQhV6ycCoM66eXDfybQNvniXEGEOGYllfY+d26eoFYhAFRlRq/virZzFR+wRyxj+YDfB8Av/MYfuQBk3XEDuXFA+zHVp/MBiR57f+XTEI50+HwZx5jgCqlYptaFySrD4mIsEP5dypOTCuIEUvdG9vY8rzCSwJFtDuo9/EE50wIdXdAy8YWdEEQtK9mYP2yOYEl/UP+/bqb09AFVizzFmu72zH0PmB4sYGSEg5fmgfN3pKYn2LgBvI2tEtfBI4HVu/Zbe/w++5ji4kMqYxmKLSwGM7WHZnnqCvp0j78KiHlDpXQcKdqWkP9gHkfz+JBawcY7nA8lYXV6PgFGH/TUdfakvPdSnf3mOcqtIDlVxYT2In7/EXNI9dXJMTKnPYmjPUEZ0GXUtEaa8myyr4xFeEHnpDYIt7UWRY/RdjiNy8M53dPHjHAwdlJj1H6JPkG0KZkZbCsCyFWpcfGTa80GYUc9Rwu8BbIWOfehT3ACPQgtZNKy2uxfEfKYUMnunWY+2Xd08RloA7zonrtDhyB95cEXNkxeq0hG2MFbS+ehJ9cvDn6zNezs30uZkVYB/5gaip8A+rMv4euMU4jlo9PzkQLj2ByxIQA6Kyarpc3jYbQjWvJzVtXqbG64ZvJi9H/lg7Idv0KUZ0MQxJ+54xxi/y6Oz8PDyNr41hC7niTb400UR5PElNsd+YXW8UF2Li7CKjzF3aVw1nR93SHQ+5VWyM2Mlv18YtoDLo2DxeQ5CgJ182HWKPawofId7PJ48sQJPy6BxEawDg7dwxbUVTN7FyqaQUrKfaZ1eluh0dBAZZBMt2Fd0hZsErdvSLyuoj6ZBpixozohb5rLSvIiuxlb7dGC8weQ5gxFXaSscNSVHpnYoT6OSX1BLtGoqQg0POXHD0YteQ37jJW3nAjiWkv3IoizZ11KMkXvE0lHRPhFRB0/v+HzLUk7PLpqEYGF94KB7ioMp8dkAWpcfM0KKDNBiMTN8q9KOmmyIursBONqPFG7OwHWamZk3EMsjh8rXY0tUZo87mFOs83GmHWRuQU6vLFbjH03oqkzxdjr00YGYefU9v1u2jbbjItT7gA1pdhWb85zqEJ+0VmhJvypO5KQY+AYh4jmvEILoxBqiHjdAXi4FZgtXaOSAclhKVLN3bUFFUWMy+SkzVmrBPqUNEi4kWDl/KABqoP3cqCzyJ/ORQ7Z5pTERTyvEXS1xNEN0qPrUxAsXeeXn6g2n6BOQY4zQ3NrbIg3zheTSQXlTyc8PWtm93YJomNmMcqm6YPMfWLnhFYsUYR6lBi0CYni0UwaIJF0KsLbHcZIO7RD0hpQozwhyLYCr44D+638wKc40UMtNVu3S9W1r53+xFhj0xeL/OpznJtRbunjeFM6Z4cbQb0JmIaVidjV4Fy+c5gEruujQAizxhrjc9rcPUuDfD7tQ6pHbYvNDRn2E/tj4QGOFaVJppmZQXbEyU7atzYI9sZUFxEjw/mBol4ZMsai+eM/bVfTfvN8yfYqN/USspLV7fP4Pcv4Yi1C+v8HZBSf7WxMXp97l2cgy4vm95npX3WzN1BmNbFeXBRo+Tq1S9W+5O3yr5FwdDZJg78Y5SViRa7AOa6d8ymUCl7tiWORalm8EExxFsuxF4YywYJqsn/cAk4IdqYLKDfzUaWeH1+KSnWrkvjYF0vJo7aXEgONgaboYmWzd0GKh/1wvRw+4ecGo5peMDPF22C/YEpZ8X9URR1M+ltxLgybD0qVbNBitiTqLR63BEPkh5R7Z5GIBUuMIoiYHrD25ihHdCojPZQ9STUtR3c0fJ4l7BQBQX2x4xBNl5+PdL2J5tjWefgJFG4dILh+sIEcsGAfx9THqWMndvciBaRtkzk/0axf/R08N3+zQGBpbkVtwzEbl5h46PVCQmcToJFxQkcDIVal6lWhKMlEzfdelsXg2hOYm5spW3I4i0LN8IGHX5xDIuWEWbjRT5imrqG8jKLvmZu76iKs6UnBKwXNBpP43x1AaeQn3OMpS8tIRyzaqWLGfq6/cDMdlbbe3aFzMPztMBcoO7R/M/IhFEcGSH1nKCZywbBfuqgeWQiB4mWcdhZGfE8OVj/oJjAN9VE5yR173+HNuyftq7tiaOjoGSSW0gWNZ77Eg4Gv3ibOSxYGdCisyNStdZcKIh/diXIQs8O4YeLJ8sioOz7TQLPBS+X4iSsIuzf+ynyTUa5Bg5fdGIuikX/TLsGUnIF3id4VZS0IwcpkXW84JA9fZwAqCxjXyjkRJBCTNOlQCiqGJ25eCVfaasMH4J4UG9+E161mYm29Ovn8Lm2KlXFhnK4H7g/oyYhHCkfQyFkXbUXp8ryKlcjxRq5EcHrronHIS1EM0Lavzc4xQRYyqOSx7dfbkzHfB3lsxFgI6fZMKILT59EP7L/gVLv+nyHuqrVCzkUkNhOblp5FpaeKzI1r2d0CtSlo+Rn++fM4RVQM9hL6B1hiIAeZIjoHt+MphKrs3RpDUs3/m5LTdRzzfg7kZhEt8kq1fXsDzqNujutHiPUBacjClsJABjT/XqgAOdfrPxR2lVPPzg8mb8BO++HTaL6mjqdUwTZQmbzrw7L2sZzBz9E7n1iZIFEnbACmNj0Vl1b5PeUF0V8AqcZdT64a8DUR67pmwD6rmcsaisfEWy38VuctwFcSAISzB1inTENZP5byE7RUDFZ6f0+cesTATGIml63vIzh/CgsN6Zpmi7h/bxn0yz4onD2M8gbPZjuniPostrOhsHA11ikmhRFuo5BPBr8scrPSZtIrcJu6K8o/am02o6OFnBwsPicNaSXc7cNT11hakAdXCb9zzMsFfh05bDlHQk+FosQfYnfw51veTSIYpp5NPvtH107Udui8WWEwAQXL2cY/trw3O6I13EhEf4kz0k/AAAARRXM4inTgHLCDsHbCiXP6JEQ15LivAgAAFyDsiY3zlm0vtJ2njXuNnKPp60yrJgCUcCF+mFZZJvnxRE+Xt0232KbOadtrWUhodJ7lTliTPy+E9QfVH7gdz0mpqbvl1zYmnTOvFmRCkaXujB3rtE12FGMXIoWDzEGryGhihnMBdWWsbGpMysPk4rbGk4xm64NnDhMAVOjT8yd2JZZv1+UYOeOYZawSwiP3XCJpnaHfB3uD5dBHLVzd2SnmyxhyABV9EHbviQdzmtSap53b4farIIAo0wnkY4sgXX8zJdBwD9++4U2zbvQHVSr+kWHazb8sw2G+6jUmrK0tfLlBepFi9IJwIWYkyVz+Wd8qx+MgeCONgxIt7mZE74wT5ccg6vQzWZzkapOK2T3bLqjrk0QyIWv+/pQpXqIxW1E5G5BoNpFnnbADo5yhtUYtKbwp3M+vixKxzheN5QkX9/+yrKJm4qvmSHheOCjlqRO/ZxEyIDWWu/Q+crttWgxkSxy/DsgAmObzQ41cfm5vr4p4abfOd/eoKaWbAtlSQM3i07yNZOZrt8fnadwkxz/fToMXpfNxGtK7samMoFrDcfM7f30M3ziGYQv8f9D+6x3hpelLkUqks1zN6704GTKCQutIvXZL8ylVi0fCxkFobtxtJkidf7sn5xJPBEJeFEnnoFo1xCo3KhjSwAAAD6zO+CubV2VUK9WOkU2el/0XuB1udSWrtsF0l6O9thrp4HjbbMK727YVpM6S7Rlak5nxEIfYniNTIg9MVWoYi63tqvgkVsUXYF3VAz8G/QkUpANTgN0acHfCvSyq4ZFEWFAv+GpLo5fK9+WqYVL+tW1eTA0mfDWB9/q0m4XlOFv+zfblOPmVPzrD82V5Ey8/a0OCG9HqpaNLmbXrtbMnzYgQJY1WigjcknsfimFvcyLURf/QosX8MT2vdzn6LH3cwzaTmCGfAHQNHCQTwVQc0jB/mjSYtyBA7uC/QN5MMapxA5rJuVnVS6rAsZiTltDgyohseP5be18xBevBFOP3U+RDBI34ADKVihlgm/tWu9G2a7nohKG3Mlp63fw9Pwc/KQTJAOhLbO+6IDbLZU+SBgFAmUJrCoq7gzRKEuzL7AVhuloYtkMuxUZOIfLbTyNognug2wyDuyEngQe8O4il06hbbMIpcpS+K1OyaV0FxFLe9tWuIBF4mnwdiNutzpaFmwmOS+AAPWTNnjLwJVocMFR114CJpudVwRYYqFXJlPT7vUBoWg2JOt41vIEpnFVupLzbrzyeQ4IdNTONnE7NkQV9MmJk0USI5kMiaNAl+n+oH5ZO93AkM6LWQ63HkJk2yllBSE3gkP0DZOw13fLffHvMhnPD4eAxXQnFFuCy3ct0E6YUvszeWVrIh84yR8INnpDl/qvhOACyRaKqGbPiaUkdMiStjBXeVXPGZpBNC6UMbxHcBBOh+hV6vC4pFFSfawLFfCHPBG7tUaI0jVB93br2fF0lQtSCoT+3mNKOA00AZYgV6h4vj/kl90nlvqIR0JA14MKsdqGcNq1Yl5+740LqZSepONVz4gSaXYPVPKYww4tx9Qqrpc9gpPhIcdGbgZz7AQlSQUACYUiaX3VjWYy3Maj7vuSkUjWAuDriYyiKLoHdFkTKLwE/SDseOn2QmDXxwXi7SQ7a+IHYH8NkJmqR1TDS8N8s34UmDuIRF9dpQ2UXN5BN7CdLRCL6oPibtCtGXfDP5idSLs32UpB0e3BnbmliFe/YxJsksVoNusQO7zlHrCc4RbUxumxVNdVY3JE+hnUTgjksUgabGZpTk/q43R0pckPe1lYS2NIzn0EZzeBcqvuDBsZCd92qrFpXsSW7Z285LONLlqH08ww0I/WvyxFQ5gugxjV7LQLviRK+tKWz0yufpJ5Chhsbe9u6ckLVslDu9S8y/P/G0tzrADde391+7zjub2/HaW8liPEF0Jugo0lksqPVQbMLnEbFSkNGkH+Uq5G5wDLpiNTCN8HdWRjwwQt9h0BpwH5oS1xrDGLpjC/YqrdxmMcU8AjuMrihJiJw7S4EMJYjyfEzv6h+iiWniA8QK2ktujKYs+XzyndwKjo7oSzg2haYSIEdNWuB2BDvKUWTGMDG+hqvWADmqU5ilogdxsYUfHePH2rKDZYmNklUwp8FQifA+dq2qqQyQoaHrt9RPWh4Vys5cMo7IfCrFnF8Nu8igOt+zINLRJxAU4HqcPoGQvGGSPgYtDCv2asUzae0nqgONHuJa5xxL2CjP+E+KcoOjz/mV7LEDxNCGlJU2MY6sSXJWphcszLMUN0o3VO70GeIcn+pBAZPcACV+gep+2t5CgaOyjhkISnDBKGYVVzaUm5xUcmT83+GOjyUxdtGkG5x8iVNipyy8IT7ZtS9zrjsG9VmbRuMQzCqmdk/SUX37Sl0v9YGCGq0hWADhx0Gq9WW84sg71aG1RT6ZONFalgAI+9+ApFRIlRthpNOvHBEGkpsPBQEF5wpG1BIU07QUqjzJHUoxnecO8xhplPP5GCQUkSikfFRAnw71zUOAoOMQl9dKIKy8lf4BvTQMsiB53NhVvhYFzbPBfm+GvU9/RG6h1Qh7xMtlhwZmFy+OgDB1/n6JXDFGy9Fj2ls/UFrla9J1QAyDjreLb9y1Dr69xLXtIxD1P8Cy1bHgPgIslHlytnP4F8c2HcZwYAOpAGL+hXoOxiV6tpdbcXCM35o9rf98K6DWHUmvt64yGN88xouzh3KEQrH7Xiy8jJdcZM0TIwIdNXW2OW1AwS9OMcHSrAzTVNm3+01Rk1uV6zjyV5OkLEWeyFFsmWUyGfv8MEh0wl73TBrRkyDWl6ksPAgj+pZQP92WHzwkuu3C7TEjAWn+IqWDd85s6Av4bqkA5oPE7FrbdsgDKuEhVEg2O4zGz38JFQUml6cCv7LnPKgsDaUqChH5IbcpE0oa8/bKg5SQNvkM4bxJsm9bjs83K2oFQOCZXN5lHh6A93TYmDUTbYUec8h6BQVVjcbnQEPNxAneSYhFfS0avIy0XEMoK4oaWJQGnzD/WklJIX6a86WcZuFeM0yrRIn7tza1ghpNtspNVGFrC0YxbCc7AgNnDPo1cH72pavq+ACeKzMk34C5DH2Y9dp/izgKxHaVRwVK+xQYQjw8tZuP9Py+VFenaL5M4YskBNogZnW/fj8sYGvMVcbZuRaMHm9+NoDKuDjHXa0eBS7rG9n8J6PI7/HjEtRMC7rPHt19uQuZK6FFyxH+MBe6WL3RG82bVTIe2j/S+L+vj3uya0m3ExzcKLW6jGHXvv/vHtH6nzc+isP5Xt80ImGY44yNrTfcVaT11toUaO3HdGVJPGt3cT/GOgVm6p8hEFQT1W42o5h4RlGWzjbinyaJJFYICbzNPCNMir9reqsa8xynSAc77Kf2crefPFk+zpcoBHvZGCrcvh/+trPvJt0G7UoU/AS7pd8uuEKtuf4RwAnfPBxCJqoZdvgyooG2YdaMhmpUz67FvRRWU/c5NtqSE2rLh6/FN5B7R9bt5kJw94iQAtFV+/Btr4zHCxf9hxntrIkuWq8VeDcjfSP/nqaw1Kl/EHYxSH2jOIXs26MRfhIaz4LrK+4Fjohj32jeYDavP7ereFsuepyJJGA3WI0ztoFuoTY6xuEcJ0SguePB2+zuMaEgvhaGNtVyoaqc6FIevRTiojPmaz/kn2AUpPTEMQkJjb2zwBeuVn1Yeeq/4K0Zz4fmlTgH3LPmc32xoVio2t2dwn0JuvHcE0H529DZAbqJCy+M5QlseeAvA8YjVWmweIud7hA/DgdRxEHi9h9kTrzqolcZWzC2xngUtUPoWHeBIg7lQ6gl3C2EL5N0AQemv2cnCMY8xmj1bCLTSyE78MfMWdL2RPGf51bsdKzhA/koZaQL0LUJsFh3GcOhNBuLlwBz4GbgPYd0JCLXIR4O1FIraUagRUfDlzG4Zr6gvC5kvdcCklBxrXXBtwsZUaex4fAZrjWVYU59ks/4Bc6o1ecRfzxgJU4L0aTgYhtm1zEhL4N/ist9VCfo756sP7427kWSg5AjZzJAi+CXvO7vCyPzJGga/Mx9cRfitVapiRH6EIbwRoTF/iD0+E7L4QWBzAEjmkMCF0KuHqpuC/FQ/A29oDYWNtv9c80No8NAHBn/l+zSFS2Vdhs8K06GysKQ1oa/A4ngkbacX4xXfUlVxj5PqyOa4L1VdWUpvbV2DYlQElVzi0DruuVbpwm0f9D+wxtIt38/WuCF10tqibTyDt6CBL3cXA73VXGGl2zaoj3q1yMrIOiUF26Co0JkXmj5zQgntZQh7/MImQUCYn1CS1AbXsbVStzBqnASakGwk86zPeNZLgRW6Wuz8J6eb6nMJKps3FHLt3tKeQ9OPMwJyaNprbIQ+yBnIWT547kO+UrqSsY0wlHZuDxvt2gC+whbLGBJnm5FklC75BcopiVHx+DVL7h74cD6lMxIMN5+Z+F2bFg+EYktIGnHiTFuATazBhgPrghfXdSYrUJgeeoriniaXtT9ygn0AWYfP+8AnhQjiAE+PmeOuWGdByt+PkiT/D4mDiHKLKR5OPUiYXfSzY/vch7/Iosg3vfzeEk7ryiqJ8ZM0GnI8EG+M6YhVCWsk4essXuaZEnLTUc8y2VZoWV+jUdpfmrxg9xF5LhHzKXng8K9Vu5+I0QthXNlzEWH+kkWxCy3JEmjTJPn0ZR0bUC6Z/l1DkSy8hOl0wf2Ouq5haLScpyXKZMHX15wO51f7VNuiOtLd56KsSSWbtrgi1TmNJRMm7KbpTEIGJTtgoPLSceEgtQau1cTAzSMJawxS/DHQ2kpEePaMfgfzjOyorp/Mbh2RWgdJYoFy2ddhZx+hYfyl4FK0Yj/BIu2Y7QrwLIUkez2fAlNGO2EZVD62TT4wC6p91x3wgqQ40X3EZ6eKzZXfsN86cVmaLv0bCwqQXdqUDTq90/kXz/Yh2RJKcJKduWKkDbSAE8j2mCnh+6zTtT/2F2Ry+PHOs/aVQjmunpxkrj4V0GhoKwRaXPUbL4tPZWdyrPsvsYHxP04CzPIDKQ14ubyYACIZ+V1GvjJ42Uu6MT9UcI0V7Bk07W7dcp1twD6rrqEhOTR5LuK4YeCO4sysPk57ovRpxuBmI66kbL8mCijj4pfVt8ofaPXiQouWZnCqXqDDM+2Q/DXJLsY/AU57AH/Tjk/G3O8z+B+BV4vhgTs36wsOYlertkE0wLddJ23AHECQU2B6tlsj5AP7KpIiFvpsozKpl1/n2m1kovuTrtd6GCC2+P/J37l2MwoBLkvU7TK3wwlfGaNWhS0fVLSV6TxXvI806a38salZCb2hMwPjItgDb8JAIjAmPrk7BtTtCB5jahMjvEP7+RnQm1dH5UCWgQBPPuLs0PowtBjkALKnHPEY2jYjoQVT1dMq7TqnKsCpVVy4DaWmmHZuj6eOY9YCkWXnBJjsyNXhs2e/RSlPrbDTxrw8R2XooF6RzlRy8oqaWlew6UmhyyRbDrPjbBMEqnD18nT8B7HsepV8lKb0DMtHjwuYnUXKXek/1rBWCFFfO9JW90Thqqoep6f8C3z9VHL5AzLz3SCtxdLpto2quwdDBX15YFo2iv5SaCLQKiaOPsqCsaptk1Vq8rGT1bi28t1JTTJ2SEMqt5MLFxM9WGvhf1MTKmm0qf8ZxHi870/Kg19McYb2wb+e86p0mD278Euicb9JEXpASwkunu6desCSloRLp8hzlAGxiBa2+X4uATaZMuRaSal+q52S4YQQlIV8gv29/ae2imdcWGxJyNbIOhSdZgSlAMO6XW6ORiNuivKbHnxRPJqb1u4g8i6cYGqUA7ttjaDajco0Xl7Oq8aNKTzQh/yhVf/2EZ/tl0i+oGj28M8jzyh2b9hKtHHw2HknaiPOliil7SGAfpFjwjqZ74x4nWswFgPZ+JtBWcUlRXCQEUoCeTiEHyqeJHmRXiaFzg0hJcI4LGIllcIrDZo9uzb2iq4ESCCq9MhDE3UvC1hti0Bt/5rJAKDc37i+XYtuSQ33HRM8Kssz7f3avcN6Mzfiiy5bwLLKKlH1lKxSLMyrXTdFoWzJ9C2omv3XCUzbLo79rJ5yhLnIY4/jasMk8iarlCVPhEUzUXC9kCT4xGfDohiXXPZYPe7grmEiDWMJJMAGkmxlgowRfkrmpq9ELGskDkk2t6KBLmvbVIzLqSEwkorOJQ6dfInhA5a4XVNEKdADtMAa5Cb59vV7PF2HVM5LCb8Cvzwvpof6Oc29msln1N97Ym3wQvJ1N5qgiwHLT1RrlVCD/8ir9aB4uu5Ut1bGoJPomqIc0y+bWUcpwjIOJAryEo517iACYgLw6rGIg+enqIYCTdkMsYZg0FWTwIj/rPW1iuDQ1XdsZ1qJVweppS3WSJZsa8GRT6yEwUL4RMaX9HXfFLjYpgF4zamxLgSTeJzqJfQ+SfMPoea2PXhRRVsNzX+/l/nlQwZ6B394yoE/ZXJ2cTauC24hTKP7Lap2FkX1zWcs4W0PgyBuWuW9uXFCJwIxBPWPdvls+Sac75xMI3fXEFxBWZ6+gnool88tpswPQ1WiLUdVi9X1XlZIHxrsCfDWKSYL0mdBkDlq9BfKDMC5m1u6cMPw5OLfXxGrIx9uNphJ4MFQXnSLKWHu/dPGFhR8fkhfdVEMKSRzFLRalNrgYHVOIjgeIthkmHiuyv39w4Wr/NoqIPKQiaP2PUKEPIl8fJ2VooLXSMCfl4Ko0uBn6iBWHQNbYBasCyA2bBkLrv1DSQzZUyqswH1FWc5baXXnHaj0M2R+QLqfngx/RTimUG5O3Wu9tuy4GZBUuvTrf08Pf00k7eZTgwBnDuduVfmvbDZkV/1CpVnYJiAjSRmjvnZeYciEKYigtDIGKylMv+KvQA8KBYJrca5b5f3QaUu4zJUuFJJPvqH3GLp20xgumJ5zdutaWNHf9SWXO0ulkshaLJwLXCWiQrtZ2vQo8R6lbxEDFHJMNIB6MST1EKXdldJtyMWBVNrJCR/h1wOfjhc7Es1EkIUBFuygwu505UcxVXAGMEe6jJ4ex3NgAuuYHUWl3EGLZmEce4bevmLg6XCLzbWUv2jN4oGTXa5BIWCKlY6d8Jk+4aoSbmNFjajMPQK4aca8oZwbQzaPw+u8r8R2/0abLV27OKpoaeqwGLJkQ5yArUsK5GOsIB84aCijyg39LjDgf8AFixiRVIBN7AfETCl46adk4dzXdyT9kGdSDXwrzK8IIAtydBniipBKduk04BI50kBXtpm3AcXFOXd41IjfUVVYoZN9Dhk6knV3sPkZJ9Dya/fZBqs0/P7Bqd6UmEKDn347z5Kccaoe/aphelS2MVSVRSuKVyLcxKgtoBcqNA7r3YIsK2oAKHV1Vi8dbtfwOJVzAsJ8TmHT2yfDk/ABQq3oVS0jjdkv8hiPBz6CkLcPsbuxdakBAsQB1/j/OoWmI3gPJQIVRwwuOK6I/5L5JHuvBDb8zUbT+h+maYbPtDtBG6G0S/fz3uRKUA8LEgLNBvKx7sdQd2jgeZK9r2qEqQ2V/8hb3yDK8RH2ybYOyu5HgYTiVJEOp6qRtcXjEWbigPX3q9rmwefB18UnddktRzq3ZJCC3vfQ+DxHJJXXAySRu/j6P2UvQZI1FMrblZdJtd5/tOPDEgHG09B22toX/eC7uhZcWgPJcHJRAyyVotjpZrXybEkJJlvKocBNrb7uAhNsLebNJs/y5ybh9xd0IA2PuWLvPbpwh3lyScuHkvG4/zVxtOAsO/T+EwkgUiY3EY+oYmZTArxyjqrx5QmmqsYcvt3DNzXYlWhp+wXM9pRYFKATfh/Frs3NG1B63j9oeNzoOYZxef3h9kkvffJf4TSi2L0ZDX3odsNiTOM/6wVpRc9cFt+tarGeU+I7AC24WoVgcPcRTeaMlZlO/Xy/8N/AyqbgtOu99ghOa5xrGcTvNj1x0IgA4d7IieFcB5mOfi/ehIXYo88CVmp7MYwhbz2rnjJfu+2R3YZuqgPf+UJsF48SQ1Ii+8xUVi7sHJ6liuIGuc0oEKv78A/g4WYvca60BaZkCkIOleQpayJNf/Ojqx6RlRC8dwMROrFectFvJ/e/Yc61XviDh2/tsAAAAAAAAADgAPxOtpaQvUuh9okf/FRbgKWAYqrDsWt+nHNpRu+xpW0gaVt/fzzZbUkkzvcfMHgU8Vshd8ix70ry0X9CWvFRkNV4sFw9+gsb3Xpo49KqC27LCu30Tc+Fg+EjY3N1JAb+jS4jDg7vMQhoCJxhskDkDdX8sLMJGW3Dg6A7t90oUoBBdCGPed5UxaQEDDOq9AYlKwCUgEKqADAvBAyE2S3FwZ5W208bwUdgPAGmcvOGUtmvLFdk++u0YVEQ9v1C5H70zRe/G6nEgto7vc10UOur0srZ3/vZ3xQtAalbPVMDon3qtLYr4SkO//S8QQkLLwvzKPn5cCN8m6dh0H9PhoXjLsuNmtVqN5XBdswR5KjLQ63+n0lSfym5zjElbo71yGRfub3+zyeCtXSANXY9DqwL15Y9UrfcYTOXib+tNmHfCJMCOON3aF3xrT3cK74tKf/X+8fd6YwtdetohDqHgAvnzexf4mXhFAkawnfx2treEwGYKw4WHQ9ZVYuDR1cQ0FeXbezcxrrBVULjde4ftUFkLEQP87Tqv512g27kgqcf/B9+ze5Fbg/LGOyk51CCaQn1XRqfxrTsPYk/04bCpGn7295g04lD9+b8dM0aH32T0TLvl1MW2CMFxfzf+QLuOUWt5IfXSjsZCCvYyPVmSjsvJa7gV7o9XkeVJe5rNWefLRXPLkrBRVKcVnzWEIefubsG7WMrx46bYrlVzt3qWYVdcgB7NmFXJSxfGIKvmOAhkxYd/Ieecpjin8znNmBmoaIyeCjEyucXVRDJjJ6JlG6KWuDJEEUJsB9sZT/1lkKNilYUBusDylEilOb1P68AzwHB7Ffr3hG83HOZ0OFJDbPSHttnJQjqFEpp+Jid1u4e6DZagVTXZ95sm7cFkr0CFCr2yFH0sYjZEnm7wzXTugyrYW8Xanc0rvLAUQl4UKXIUdrF0xWIyn5gT7Ak1O9mBpsZqc9qafSy+BDd0zPrmSU9rWUr/7Ny99LXOwUr4KO6wRYrMOoSGq4ZrZeoovMv6/YXuKy5011f6wa//SpFvF2xtHPKCjgZBhORP4QqwINSxHc++7KRqPMvLObrJ9TM7v2cJB7CV1Hz1ubAhfqvhrP7wlbYhlU0hrmwOOvnk+NdaVy6pz1Q9GHDhtLYa4Z2vFMnbidUlemURC4JBBCAvXEVAmJbIQMMXDZH3x2ooPKiWbnIJRNv0lLeWfrLafXm+MDPAKFsv6iBxvZZfBVLzXnrdgkEr9zY83gXfs20CrrXskafVFzqO4nxwGW7J+cBdlbI+V+qWZ6yDGyUAXYvleXqvfKVfGizE4nvzl76QKdAzazm7M+N1bzpbq9wdzQYJbHBICgdZJkriDFHQoV5CnIsMT5uELUBK8Dc0SVFz/q2wXKnOmifCCXQ8dHY111YmH2tVmJTJhaTYTjRZprwCfGsQNo30XJ1kpm53MEUeGZx1W9kVpoXT7AaJCwpyIPvrstPDKbNttsNPboFiGunNBMLljUy5nzDWDISgVpv7dQ8Cgz4FVpOrbfnsl3MgfwwH7mwb9u2vzzTnhXnLzjF/CUl1AJo/jt2O7Vu/CITUCWCgaem4ioLHOWU1/SDY/Wf86nRlfWR1G6CvVWjE1aI3p57UAisxuj3eqvoAahSOjGGxWkdTGbJho4xtLEchNZG8gEx9roySIHRx1HmcBKd54+r97vMFs9im7Uzd/uupO8soqW4ILAmMmZIp7xPRUG0AmB43BvWdTKW4xOvZH+YTW3z8XO8fLKENMw952X3f6/00nWoqa60xRTEw+YMWkPoMGmD585SYo6nVBhT4WcGkeZXvUFFCAQIxR+eW6mnwlzm6Zjl9BultGe8DIphYQ/sod3uf6IBdnyAPzWAfg/CZUz4VbQDRKvEWtMj8bGYPDna383IizXF5NHxew7nEy3yYLCpPneVaCAcvTw9dERRFkDFsiukzeE6DMBi9r4szDVVsPnjYlhwJ/NRfUNvH+bizPYBwWmwaqsEWWhl0Pjwpg9RdkKpuAtO/oIa7wrBiMnf2uuChY75BK2dRuDPuNXJUNkq/nUzHIIyTf3uD7h+W3zCP5dmGaiwCXK+7wgdZgDO/WXOTiUd2zm3/UDc/sYlgueLeyuqpwKKxsGeTvAk+69+K7AP6DH/56FJuTTiuO5S7rH2snnwT4MovfJcRzJIEcippDNRi+CXj3g3hxDUUAikErmP8bff3545ilEdPE2wqHqtu9uUpwtid8z2irsafygz+gMpI0rDnze9Btr00RzrkJXPyyBbtvsw2unMG3/ogZ5mLFro6feCE4TDQQFvPkfpxMKDYA/mw+uFL2mUG5yxsjYeUmFDReZ9Fd9zq3bmpPKG08B6s/HccTzGInXQHz5YDD30uPWsQ1YWtTy3rXlGGyzMS19wYlVbPuRsKvvhRLQ4W+wm8Esm0xwysIa2iAUqqCNONdDs9DCvMVLMO5mcEAu80VXX5f7YPvuqigV9K6CQFlmacfuO0BDJt+sjQJscfkSwf8HxhkwwFs71UNUX1lr5Vh5fhD5DA+IA6RmaiyrFVk/5QoPDC58KMInFc7maU4qH79CRXAclcjECqrPovX5rU5qA+IFzHOANdy/2OCfYVIG2EBgHYFRq3VHRMl7Iedm0j2sTBASfsu5LGD97UuRuIUVPlTmLaoLGTm7CNP5ZDMyr/Buo5KvK6wNgyNRbFhT3w03eF7hnuVTXhCfr81IbERAUTzdHbYlUT7QAeD8Q1e0ZDHPuH1tXAT/kd7ko0VotI4TfOYuGwAAckvOMdFJcigfPTsbIiLW6O8cv5ieywuM7ceXjgLpvgpkypvyH2gZoS4tnPfuX2UJcsjmEF/lQmQDxKrZnefFXe+4N1uFB0k/z1u2zYY4wFdwbDVyDqKYiuEAu8/3aAPq7B/Pt2N8ZXQQkvfVN4zk0EJ2B0lllcNI4b7CucJh9IP+E6PKoHm+rX1JMy0jQenJAaHs15j6zsh2N+YtrDKKXajMM0nunXbn+mx09d7W7Azmd7olJm2FtpZMOYACSbffd8ZoVzTHXjees8txJuEOUnKyeTibipOzDsbLMGV11tkRJQn6WxY4xcKlGLIPdFLy9DV0C7jD02KogRvbLLHO2WHgFAPCrztQX8HLnIntTIFgmmghSBopKe/cXurlDJTjrBzOpVU6tP/brO0W4Buhsa9KEfRig3USPRSv+fEtjAznuoxqQ954vhZSyWUeXsdCD1LAT9D+flgkvgD+Ul9Fwv6E90uhNDGQJBc2QIbjGBTnkr6KGGNKd7GQZ3fAs5qAu1Vi9JSGNWgNOG2kjwaMyRMcAIH1IaEyVxibqsnlcpXYnUt/M3qFdmItfKHgf2iYMiN4uNuGsNL6XcKRUHPCfq37hp2OO+PvDnbuuFQeATuLkSZ0FTeIJ8yOYcK10gjnpjtIE4yOXWMIUvt6RzqVv5q6D2nATYEYj6IPb1AYnUK7u2pINO64vbuUOHQORfF1RcmED9PH7dK86+a8PjRMP70PDCMOkxKL24Mvq7YLQJmI/fYIgd7AGqh9B2ihIqEpIHvAkgycfREMQJy/XJvg2W1PGPKBhA4oQyI1uGkR6YtQrJgSHPVC7AlmC9hybtlad4OtedKZLAGHqcI1Co0bpgx4FllIq/+gGJxI88kEm9+wWcO/zMvndSoKLR8NvDUTyRVkygKLraJcxJoIkewHSByxo6CR04rb73pSh7+1GZp5cu9q1T2YRzgbQHsgVX3Kq/b6ss0lFqwhdHHbmSfqvQy+y1uD77Pe3+WkE9YKEGlOOcFf4oGiz8KCS3hDc1vnnU53XVyDQnAZ9MBem9RtMk1BkNPOx7Sz99YZG/ZO/eWPUV6HOoo2tPsbkOTgy2km3F9j4M5FK8/ffA7laJh7YlhU0OvOrsZUkyP3IF4iFOo9FZSuUTPWSbLZ6hN00ME9jOUXNjUf3wMKW8cB7ToSSlj2q0brwcxzSQZw2ZSJqMRMOW6tIwpYxFH1rAA3a3Qs78OnWB96lNf/6eyFgoIHDeEJxparirh3qDsHyzIPPtFPRTSzsPjJiIlJdnY5SxQAYOd26hO2sTCsFsKzvHq6phQe0X1uP5EY6qQ2ihiJhc46ew1GLHoV5OAaNcBXWBU0gBq0Cwet0K5Amc92yVNHEjqUpDN4LcFMsrxjLpjtC0WXDcWvWPKqT8MEeqTBoMgIGYS4C91lMEbe9GTxfkhe2Ww8+ocZvlbgVZR8HmJ3NOVDap8VB22C3d2JT/EayRD/YvoIDejYISfCLTzJg5TAjD16Hd4GswJysTDT53jiUizEoLHa/LCnlH9ruEcJEpLstuSt4Npq7kr1NSJUfMDv+lrgkVOHZk0z8lJrdfavlFcFwqfIjndfJU11TnfOK7qyAtryI6Eht7pwipD+h171nR8n5cZP0MqihUo3wrmaaR65fXSDrgh+Oe+Jt7pEZ6czyfU5VKxsTZDopERK8tO9CJDdIC3IVIfHdTIEwbBE6S2hkDRgK8GjSuPHvQRUa4xVtuz8QQOFnttPNpHboqoFeVl8sa/EwEuGoXY/p8Ph3QiMhtK5WkEcAuSs5g5Ch+Jx7M+stZArug2qphynAeGxA55wLqasYXj9KM8EJvDyNf7aAeKh+pH/QpGaD2X7jj8yg4BxNy33E2z8BP5CRfHnoiBgIAj7CKHv5ktlAIWAiVQvIUm+Her3f+UUBD32ggjRp0G25QjJoE9+AL8kdPk5UWQ6cMP9NWOALEgZxHYqJD05KWoSEHePAAtiZVqo8TLKC5d8JKW67SeU3ZGKLU58FfJV6TEkOY1kRVzLHt3VTsab82uZl7hGfMPa6ANJWjOfEcWcTJuj/y+d5kNIlvAl5gZ64Tcz93FSOEM9uBI/BPNeeiK1Mq9bXSs1DGrgw/zM5xMlM9w93VemKm8smB9okxPr2OGGgpHde/TlJC3fkFbmjWNAiJCLwb4E3FugM7NVn4w/UbfVIFaAkItIQUg/nWVKBJX8fEowC0DmZ+5aPGKq17EweC31hBxA+zRbaH86Ang5sD82wMCuD10bU29Kp4V2rVhmLodrZ8VBBKF9EvZiGF9qdSC5/erHztF9VI8xf0TjbJXuc1lRQil2TEx3kfh5JA4ZvLY51VwD3uNLr/lHU3UE7QQOhB2qnf0csESCsUaxOsaA7G4H+KrQ6taAqABo5aqNSE+VX1OVCyqEOFBF3wJnocSgOBAiMjH9EB77X+A9r4PTRYw7+LpIA+hgtKGyn3Zoj+CT9By9w0t+sfCwEtV4f3qLJsEWnzExtjwDs6yS6OxtQLz5mCnbnBHy9yVHIxWW76bzP0htsaNOUmYSnIQvDwAbJb/S1Kolix6FWKN3s9qWdbqB2WdyQznhqD+JGWpjFHOaNsgntAVAtoTJtHUXp3sAXjzKoA7ftSt3zSA5N0JkwNo5G4rwLMUPojmTGCWteVy9IMYgcTju4OuWpHiSnIII/og00DmLIQSFjmljllLJgGEKUPiEATeQ2+flcpMnGelyoC+bvNXO9/HEBIoumXdp4AFyL19a7MfLTTNgZGq/A7VgiJdMfqBLY1ThoxH8m6ivK/g+QVq8L+xQv3a4Ru67+TO7A3ARBrzDtC0IE1Ghgm0gqHWHR9nqmGUFdikmXuzeVltOoRFGzR0idqNeBPPcPXhuTOJUZ21y9QmiwOKe3brAXvjquVbO6QjpKkokTRs/JVXCNTp4BmcwzW/BTJpmJc6rU3A0OvR+XN3RqJJx60UyNwR/Aw15P4PO82MZTqoymnh9OLV/cyJAyagvD2PPo+OrUmCzBrzuj9L2ReBDFYpOw9wwiir92jjErEiwNxUVXb/sdnlR8LTRN6+un0VThF9yg4GbCm6wY5ZRd7quFU4DAJl8m7HHJxpkzcd72Iwqs7s3cN2TPjFAPD2DaIABdOY4LhvbfFm+mNfvBVC5WpwK8a+hNTIGZHz9uh7NYKdM5SYFrKj1kyvMVGZq03wz4lB48JJcDOdUNEyxyi3lLt2d7yKS8BvLZpx2fBmhCuvOpWxnAx/3lOQajh6Xjlsr0QxEL9oWkMNTn1NRoAqwNWOgwVbJaQyMqHhWIskrfYxYmSlE4Wbiphx9GSY3rYwmHduRcQjCt9Mg9iaDAQVzjSOavDn3Z5pajS3FBk6RQMEL3qG3DtPX3jqf5CJsNwk8LIQOce6iqVn8rbQZb/AK5h0ZYo1/moEeKAwIgYe1pVMaqQTVydqo9S0H586oOEOYX3OKKyUvUZZm1mogDRtA9ehzepsVjrysCoDUpKd1XFQ8cZ9KCzkBQVcdZ/4ULga2dgNwaW5G83ckkQbygLN/f8y1W/3nwdPi0DqYoJUtKy+4AaNO6A2ud5IXtKHL8zVDnEcVvYOSf/Cg1bMQu5YdXFm2CEWRHCICvw6BRpHmLL2NK25ZkOjuSTNh4qMB+R7ejwAClgRlv9puVCO5mJIAXNwVna8Hb02Ws9/r42K/OLncIDlSWtftOAc159KeTNR8Fa2jDFM9OkO0oaA1/tqT0hAeJH1IvpDR8SQjpedZxYX9mKXzxlYNo3KPfsRzuSu5OVpCJDhZwt6hL0QEV3F0kqc2jDGmdin4RPZfKNV0drT7WovubGTQJWit2tGE1exNT5HQdKOWacS6C4HPX7UOReeRLJTRN5WKDAAHaT0Qocl0/OhJ1tU1LyChx6CHuGZE6PhkN7qWpiDCdeNPm683qE2PeD4YvRZ8z2I4S0yFZXbHd0766D5tXyr7FFM3iobXscYb3Lg3DKBQ0xcb8mZVoaMzLPwv8XLzEdaFR6hUNQdcZZNFg1/XrWXMroKlGuMMrwvxA5B4WQSLHWOZWO5FDCHp/2cwMzi3WeUobTqY0s15JhiC404iEofzzI++Q77SNzRfl6dlsd1A0+diu9V+pYGhYZbEkv+cME+EbjrVPf1wNC4193xY6P3DS6wZW/yUucuo/Uypw3hkCaOWqpq9MNNpoVXKodWKHiNKbT0SwVDW3CjKbXU8acI85CMMbxeWLSDGK3ml6N0eysR7owx+ObdGYaXL5LRwbE00EL6bjh7R/4w1J56W7R+N8sV7HEPpSeAjsBn2+q+BAG7DP6tnM+Z8wQ5SOQXr2uSnOmNYPZNGlycK0tuA8g+S4kQbzW45TicZEwMlDWtYuchN/D3gS12cyFv/gRdcn9qj+D8xmEgpdUAPHH0Q4P49QbEAbEYhfJPoaKeCkAyq7esUBxmt9O2pq5+JmryZrS82YCoJ6QF+Rg8fFmD14+JLa1NocdyjIIEbQSk/ArfwirKVbzBkIEiHHyHeD/pDcNssZQ8ZWDLnUpkdzBZz+7aocQYtB26z3uHihvwk+VFFIVahjoCejJfYdnVvhOtvjKUQbh7Yh2pgseuOMjOToJdw7BLqkGHfjZ4AJGzyCeAg80d8cEVA6w2/o5AVRCWG5cpZGiVMC+q28sS/Aec22blvcVFN/Ermz3VZy4PdxjhlSa7+Bp6RKM4XgmNm8uG8Cgsecl6XInCNxDeAXp/kq69suNHGcmQQDiLew/imaYyNrMZzlpPK1Euw48+JMEkgOfF46tZgGe1oYQfVLrt1cw8WI1+x92G+UZpZcszlxo6xXaNFl50jNc9yskT0KPRX/ZSa8wOAwqTJ6v/H4ZWAemBkFg2rwtNhq4bY2mb0jYldYCOlJY01ye0UaaboY5STMyUpMFVQ7tY4tVotTzdJjqjK7WIKFxv8anfktBqbmd308FA432n9F/4Wa3RSU/YfXHoznCzoVwUCt4Carhq5G+5E7wK/PMvEHY6QPGoiTQMY98GvX+XSCIK5gK5ETXtYDHLXzdblgTLSd0J4lHwbPAEszs7X37lkIzteHGZvRNhyhrU3tvjOAJeLkGzHCn9PnpboWGlUeu56tlZ2jAk33aILMAKsl/toNb7ufKaVJCIdLypxnF2i6GFVf8TawyRCJd/o0vnaz6o5UOiltbSdoRrSCQbKKucosgtE8su+QUkfN1O6NjugHIzDXKWfoAOvrjd5wh7bgL3Ha1Z1ye8RWGW4YzvGQjubTM30RCKkZrNKeGpbb+m7l/LJu2kjM6SsUriVFFnm4HH8TbBuBu31AGCzZmlPnTSN7Jz8w9jHej4ZVWN1AbccRDvOXS2jhUq9KV5Ojrc8IItikLVKuMoxXBZfJvYoNik7MQZh0ivVaYrqrbE5Re42Arn0BWZkJRlSAloy5t/iihb34a9KQyvXTCA+jXsU1i6HcJeTnIqTui0pe26T9KE5V6395E8kZFFkvgjJZHWxTbnNEG+qkKiv8xuOsFdIv5+FiFAcsHq+gJTeswh57MR8p7j1mAsuU0FpKqsgFb0YMrx5dCDVnHu4qD+byvFNr0StuxLm2c/29iJUwuBApo81EmCie+kPywVTkftencf4kp6ZLIxp9aa94nVHAYBQ244535i7IMAh0pGLuYE6fB6MQe0ahq+ksYpkN+Xozq5+Yv+2HLTfTT5CQS4bujkVekQY9kukxVmCVURpibvZJ46wiK+bHbVFskeUOVsZy54kqLkZQZ2P1fNsTdAQpSsexmFmNrYgH8PYbgcQWTpzQBOnj4zpOUyAli0WdeWW52VXv710TFNayVQ2qO79M7WO7LgL3oyZ0J8bbvAVlYCaBlx1V8tcmR8G2UObOx/QPf8YryW5520TPk3M/qJ0LAV6dqDzn4marah7bY8TOxyH999p+ay1bCr4mOD/62+ZUWsuBEFD12V/KeZPX81rgR5AZp1uSmZKAqJhxFy3x4Qxa3rJ9MCMFsFzkajYNfnkweWHRe6WkxPccowtTkI/H4fxls2ybcYSqRy9hVYQg3fe6/ziTHSwidhJl32gx9l/syrxuCKIKKWVspZzas8ZN8f+a+eIjOug39qlYu8jLPVJLs6fbiiUQv+1HpfrjbO9jGsUJeAlqkqIQdjSVohySEJZNTC0IiVRf+mTsZTvPUH5NtqTTtgYcAmit51M67H96dgrfK+ZExGd646VoV9PkQxAcNt0LILWfPxZR2frtKhVjNi4dgYo82wblw+dMVc7W+zNVLhk76Ve883e4qvo4w8Wp5P8gt/p84iPfXnSjfrlW48jBffL7zlok/qDwukb5LPyw4/9brWSWaHAr13u8mXi/AzOXE7tJ0zQ3b43RJrfPxsVT/Z36W2rvVlTLD26+O+sdr0Dz2oO3CI+jSkFwU2+Xo6L4Z4uxrOEoXCt2ggQ6EMa5WKm771LqNqxe15WyABqBfyOf1mDOgJWZjykzpqIOt/pzHy7AdZRkCqztEZUJ+F9nE/1fzWEa9wIpzEE3tpr8+96mMkxs3oB7duz4Iieu5V1NV23Dbz0h7xK/icTGLRGWwOuJaXKesmlOBMM13TYWOi6tsehXASmlUpsCM9DaVDnkLZLibAhCYEM/vB6h8CQny1MR3IrYRWMQ+I8vM18NR1pv+Glp0vEuwdM5XerB5HwqMvgANxiWs17HvqoZcoBPy1Ac59SVllb+YH8W4d9UPLQp47CS6GZh1oACDZ/MOBLiDTt0VBeiop/lMTWvyI/HjN8piaqazRNUSqFcZWj2lxezcRNR80dv24PkUiHEOyHd0VgC3VQqrUeVJRbOBqWfVJlcp8jIM/wSJ8qYNpcVMrID34i5VcZKuPZHPrAPiAgKl2G/LQZfu7KFsJdbd0L+Kzw93BKHLD6bfGgXsh53HC1ekTthpsvN8LzxYH313jtSGvjpBV01oDPF+YKR+3fe3F9QwApVPj2rRe4cwyv2lis1Ddilk9c61IV0KOyONUDx/Bqqpb/YMflkwIuTUJjE5Ue80/1BvLf7eLhPZzwKOukKFn8sLbRaY8bbcltn+pPwYaNQNvN0qxWzpGKH/UAjFRoq+mFq5IidSXo814FR+3MFAWAqzCulsV4hOQ337zG3UCCrP81Dlh8Lnf4zbPrITXMNcZ42HxLzyuakagEh78rpImVjMK1ssb6Qzc7wvbTK/6ljAkU1H1V7xTMxyyLa0yolXGx+8NLD/AUwt4NGluDFZCy5gACkPbkQAWeK5RSB74viaaAsAM6eDDNnpa3W2qThWqekK36ixLWEkAq32wbmY5fifWNBcVuR5otoLF8+SF4UOsPouUqYG/cVg6b89S3pZkqr/pgkcvVakwMm3TtQw5x1U5ZX8dTb98GfrPEEjbMYJsV6iwAgXj5LZSsCkg4wx9axpqxuOFWyQQIH97d2tqZZsCF3eH1qgRMoZOjIPaYKIsX+F1f9mLZ3LL+L1Yl+ZXsBwMwazFerbEQGaLs3rQJGr8jrzzqW2h/QzMb4qK2n0/JIgGbCumQfSiw3QpIwNoHPGVcTlFlR4+vN7Bz8XMe2L8dFuXhY6KctnuRC/a1myNCvUc1wm9z6pM0z3w+2sHal9PreIY79JN/QmzFYzfSHAdyckYuoC3uIJeFhczWJnyhY3/NTad3o/AyMHpqXsZFIFIYnH0tHKbRml0X7UpKkeUAPF2onwKDnMQm9xvDyfLdBvjNMNbtuYZpYlNASf6EnBRWj+R+JnwyLMuV1wRnNHneVWrWEFoJoxNsY+wi9xdiY0WiDh38zkg2Sz+S1KhsUU5ur3eQYgk/o8zdCp1ymNxrmzfPH1ijSflbxl+qyLooaDP9fFYCdTX36V6szJuW0rEOqMJJh+qCqc2o6+iOmHmlSfMAJFHgSS8/hrBEhXtwAL5IxxJoiiLSNLibc3xZVm1IBDSk9RCVijLKuoFWP/q0nz5wQgSDl9VluJuYKLVv/mTQxiG6PGbHnamjwhSAWQqdq6e0eGZGq49hc/vjJyl04rEbeFXoAQkmf1nnJnJzZdiQHOaitUPI1KmkxqAkWkaJV1u+oYEQiiFg6Lr3gn2EjwPiEUipyetAatERcEr4d/+IPnqxlELoQo+isSVwkUvtm7qgNk7CTfqKBExJLVAMsvoVYrGo3ALV3fSHt8lhcVHnNdNrMefOtQrsLr4+DViPesSKPxCYQcODY2BF5fAI9kuj3NGkyUKuHtNHbAq+14z5txt802tSClUB88hz8vZIblPMBmQNqSER5MC+gKvhHYsQ/D9b8+jeJ52UQtjPMyuYQ8kPD975XMpI49v9txtWE07Kd1DEm6D79qGjW/m4Z9KAZu+WjNBhTVCI10Dul/DHgUK6YVtOMgd2bnI6XR0y6Pxuylo6ARiz3DS8iq9re2f3+S7kzwr4Q4sefx23IpWVTuwt5ng6rHzlC1X+lJEtZQL0F6OgAXxZKu9sZC/TbI4d7N1KOU7wcNFLWV9GEyLo94G2xhW/nKmfhuXiI4/q+TnKU/MSVMJ8rnw13tLtm+vLX60rd4qLAT2S/z7Zdx3pxFF+nTiDAGY2nqzsSZ9QPYjaXHtXmT1bfKbmhsE+n/4N4JkZPxWunZUSmrhFyb7mJBdzGeEH7moCgGo9BRXF3X5j0Ee01AwNj3VC3J+9v2cbBvNCnUI/N0dXdEO0DTT7qbOkKs6HbLRw76cmJvW5hvWr92o+dFDa0KuRjjj0losjyqtNLhSKaMe0LzMiG/XjcZywNwJTw5MDyVmybkCTENf1/7YU+C3q651YInxVaER7WMt+N5z/HfSH2RSub8UFnsZzgxkLGtVm+sz4kRnPygOCFVnVhQz+EsDtF4GjHsWBaQ9FHQjhNn/lDrKTENHP+FKKgKdXRveXQ1VqUyRWNb0oXJwSHPTEVNCAdHNnHvRXMdfrwpM4ygHxfyzZCN8MVl97lKiz0E2qtt3VulaCkeiVqHKe5emRKuyuXLRkCBjUs1rM+hImAJrivXkxwFFkwiJUQ9tg/Tc/5feSs6bImrGm0CvRDg4GZPSAayF5P+ZkYlTFIfyXLzO35padXQfKxYuuxAWFE9y8xsDI4DdHxu6TKiua+9VwN4cNZb6b4mGub0kenBiXbM0DoxOYSSn6BXI/GGMnK3qAoxVD/Ebi3tyuCwUirSYMXIAbLZ7n7hz85crhB4RZCxAnCUAMN9XCfEFGTefF4f9/vz+imackviiAzuAk4UHjAYw8wpMo5z+VdqOtq3ATe14szqpQ1GKTB8upkwbOKThLiK9KLc5CDyQgP+8/PS8RakhmlyiuJYWqcWrX2sKhnqQLxoLQigmrS/YGPhy7Mc0+NcL9c1mX3nfz50zO5NX30bKjMHJNw3BzjGRdn4FGvJ2vyayzdbfEV7U4FgH+v/D1A18sFmJ7cACetQYd6LU3Irfk2QuGtcbPrUHN5Z2LX22htFapcorolhXCtadUlS8TSHAkTF4BRMd3FBsKKYQbiRRM0qIghGfQLxZRvxbMTR0bCnLsgyPw/b8iim9zbN4Gd7O2AZlkK9HipykbIzXPn1J1n8JidykoFF4aMZOhM62zzFP7Ns0hzfgI5Wn83QmL8vWWBRI7nVwY2rlm8sUurIDh11g9zCDQHG2adDweEi7GVxCJq3Ybif58KJ4vAGwWizV2mulSJ9gSJDuLRSmlXX2RpiK+TrhVTd181FbWDrIFzAWEREuKdj//Mde4iJvPDwGVnuWrZuC//GpBFc80YmSykD8vVXLUUE7U0NmNhH5gBz6dUKhIlKRK3fNvCf4OLxRaj/jNFslaHAmXRrn9cu+j7wEgTMnQNHqACp3JV5ZtoQX6PhGvZk/utGXs0D25RQ1dRXavvZBIgx7xbZymMY1ShleYSReejjMHos+ym7jVXTj2hOiEJGbhZmLQNrxnGyvtYAgu+vv8VZ+OahqyGeEJeZYLPBOsZAEHqTSG1B1VVHJuDt6WwWPuJnhQEB2C8d2ipXlyh/hXWdFEActNpq9fSiD+Vj+eJ/8PB5eKVGBU3ZTe3qtHbyyE0IrVveDDHXoUTYW1TVj4loAVpXeYfoeSDDM1QC0AQHxLCWo19v3sipnvXWMrqHJcDFAt6VliUE1T2iG0MzjMIWZdXi/HkoOs58zaXixJ7TbWujgUpwW8Ff9voda/QX38tgvnzqQSGSOpARXII4E8xYdX+inofjPqpBZxLdrw840RMaeuddiBpECuonivxSI2C5ZJEZM/xNQlI97vH0Y/WTjHPyYKslFrGB43IifCpFpC0MT+FYDA72KNCWK/hVKti1Vp9JkFFgGK/mbPa82jCjafzBOjYR7awzXYr/mrViprTgc6sTiBVX4PudiEXy9ek6yPF4sxqN24SZhWvk3q0JdJQMXckIxO/rPo3jargacyHsSHQiY4wSaL9K0mpLgkIrMRW4rtxGPAFcISDMDMTknRYUKiYWl+cYf/nd1r4X9Seo7Ui8vUxhCZoyIkm9CxBedxJOYGf6co4X3syRSqYDeNGj4dXD4fIiNYSIp3yUMkQjc2fLW3HLd0SNpkvksmlRcmfKHGcEryxst2Zll1SuHd7XhzJ7WdpGZgoJy6hIOTXnB2TN1T8tqu7x6TA8L3q9arQos3HXornjfxtzh0C6hhH/B/IdAg/D2cUHHtJ3lj1GSEVE572d9gCYr/anMh90ZKO+WqaZYdP566OfZwqK0RsaNmpdkFtCXHpcnxTyG763hdtFjEoxTK2JlV77s3Yzxjls64V0lyjjSVJoaXifc98z8CaKeHmSBaScRtUvAfbHGNJTfMgQXrL3kL0+i1H7c2K1iYymjUOXfF1P3VndHtUAxO/HutYuz0tc7aWwC0PSAeSnayRAUG08LIuhrh8STuIMuUHV8Nf7pf0NS0TwU5XVO9ClH04fePkh3Aql3JIj4gO9s8IcHOzYBLFg5PMSWhT8Z/Wfz5jyACWP12pXRMGXglv2dnnYw+PYhYAYNafWQmVNTwkGpGXYFKh8ukwYEybNjjI7a9vDgrcPUPOugdEH1yYF+l2mL1IsHb4HMACQ0ua8uLywy0DWi6moiWXxczqqTZ4gU61+955ReXJZvBBHjoSjzJMXrxVAVGVBUWoZzvehqh/LsYWHhMJKiSvE45n+24bd/iZ0gJIXf6A9+5JrGrSLnCQBgROviMclDT1ksdVDww44ZSYeFjgTYmjvIem/8mo3F+ME31JwUvmlor4I+/4S0kQG+qk0yZL20riMVHxV+rQRyeryby4lhepzbSrpmBkxuowteshzhthJHHCKCiwYuAhW7dx6WhZIiaiF7VxjaMXW+RoJZX2+MVhTuIw0yOlXLZrg6L5frENKtvo4kusq2FGiAuwB3uYn8d4bBE34JbAI1fxqqs3F/jzxBrx8EsofqGP2UjbCXRlhhmgRDJGKZ/jw8K7FDlW3EEWzzUV4MVXM50ZnprvkSy0n1ZWJ1Hv/lMtuYi7FrObFNOYAUac5pNZKrXQ2WTgiQDqk46QfT8r8aWoy8GLrIdxR6BZPS4ChECebvlsVlYdZPkI2KR9/8spHPvSmXbKZoSk7k4c3/WQRig4UaKwYSUTXZDzsPDLssNlgbSIosb8Mtw01vUpu1KO1SYL2IXE2z4/kxwwQ/ZqThDD7Nv4FxA2IK9UT5S2KtYLA9Vb8+XWFe0hSuh+duuZMx0G9QTP/ZXd7g1xXUbwZlUsbBQ2QhqyuUZFzDaxV0cC/QY96BjZCF1mTIBW71wwxt+F5TDV3k66Oe05fjPZxBP2ZQ3yU8UnXKNNX9QXINyzmsCLoDCdzpUyPRQ5rfpJ+/qVMfp6IMxwN7hacXcWBygSBviNyHkqHkpG1x2/GbLZz+lBWM36/youwboLDKUFWcYYK+dzmHFd4lcoj/3eIwyV2/pCAJOLIpv2Gp1d2vZ6UqjCmRXpt6KTR5tsHl0UPUZ2hVdf+jpcE1AJzqyTBWs8sHCSoVmRDSpMYr3K7tAvNk6Gu881fRHweGxWAK4Pn6ogw25/wi/MFtN4/XhHpFdHnDZsiFLbknk/iUSNKFK9dEsCalJhzcnmvrBqWcuLbitVzcOuZbkjJoTgvzuHO+axwTU9TZyLhGjcMU7s88Fd4CeLbDxZtmt7oIKFkByejSMxs+OgmNEih4kwT5S/2GUCs3YmNjzy5F2i51SBIi76GFHLLKn3sqFwhbxnOJFxOp91/nlLwgyKXDU6P86hdZFcOd/8sssl/Yvtrl54t7hRUtEGlUClXs4A8l9PEUqo1N/bBh97hAzQe0zssfC+oZI4SOOGcqgoW2dLRriSc3WOvWWE0XUa2C9ct/AG3g9QfpD+55ForSzI6ZkQb+QBH1ilEnBdc2xOVRPYXPAuWA7/iOPmUkoHl0yV8J081Pw7MN5uCuv8pgQsLkBjKgaBOX5x7ZJTnfF7iXQ/tSGDSB82mHmjpKjeLJXn0jc7uPXTvuGGyK+wxknCsXfa2bRfC56l5MJwdLU/6MuVi4/OP5WLxazi7Ex5kW+oUideOANdJlFiUP6kM5HofAP/odkxL8TEXTnzN3jy9L85+pjuUdb0mXQQ3yVm2dKkAyCeDaiP3k10J1d+pOjeMF7GgCoffKojoA4BzZHAZSTmkvIGGfnvQvMGaJJbfVLnSXlM79drj/+J66olBXPgLAjJ/qGyyU+JofAkQPjDX7+IBYsYZjEWBG5Gnikllmkmi+Pc5XO7jLQZdAyNfPcmOcur6+geYHtOklUdIyYIvYM434K3kPceIEUKfPrJDiG1n9xVxbodc07oq2bbBOAifeMK3ibrvNtagb914OAvXQ7lwkjx9Pt5mWAw1U3RDxASyq+3tOyjm9YA9C5lK4IiMzgdJsuuhA0etftY5kKKg+BSaugEc9NsS7dp42ZaVuiB7LRqxm8q0MGERG7Gz8KdkwFdBl1dTEA/Ld7xxfhlNCCd3oU14HRNWv5iXtpGP6ce36oMCJrhwAZUiayd6/cOSOpNawF3LV4wZNTZH/gKVD8xXEeAJLENyy5Lq+vmhnhOk3VX9A5TJWLzuHIJlZwtFj3pGEZEHjG99GZxoyvVY0bW/nkYq/th1Sk9RbFuB5paqnHHOJm7XXMaK5kC5h4oZs06OlWtpuSSTFF0yCtXCySyQIq1nKu02xjXPcN+N2PZOfJZJHTonPfqXqW27Ew6bb3iDJv95efynDABX3e2CK+U3JGCWkewflFhy6hIaoTJi09JC31R2aMQgkB9JwgOfcw8H50N2rR1r7Q9GyBwt/zFcybQ/1swrbkM05E6xejwPuiCkRQA2h2amXVnCCOemFy1HKuYPdym7Blu7jhCJqo1yf42bHshJFYADKAlgAC6esPfu3LX7qpeEPJ7Z5JMb0kzErMU271fW+7hIZBe1xcwT9ZDB/7ERmYj4/kuviteuvIulKB1AGrXY9RQeyCLkqzMX3C8FOxSJwmgDMGs2B6VPIuUF9sNzE5FwcXkv8KfBSFkEHpuZoDzG1zUwSaAc+a0nst3wWkHltAbVRDZCB9Ev8ij07E68HCkl/sstk9ievu4g2xCpW6A5klOME9Q0QHlqs97UlIkJCFt3UBy7ABGh2M5N2cb617HlR/upVb0Xg2cjt1X8SzCuPlFDma8SmgNgPn3Sav0eEBa4w7UCRBr7BlBpAMIC1pbjLPoMS03H4Pcsj57miSMXfD+ifpbSNIzzwT7IYTPkTS8F9CgYOpF+lK6qZ+vmOtiOESZKqsY9n6pNS4KDsxWsca2DJUt6RMzvDaA5+WKaUCFdEzCTglX8tduGicHFiJYASFPrQ4cmSjzEmvAxbDNGVbKSYVeb3d822jfnB7iT9pazVfRY9GzkfEcCZecm5QT2HufvkJX+rEhAJL2a+gpJI0jH0GJSOuiL4zQL+D9/LgXwjok1KxzaLFWJDY/Kxl52Xd5oBS9cxGp2D/R22qHiYGm7auITrVmW3Z6+1VXiccECK4ixfYKUs1AYa+vfM/HVLNGeydg1gJmsKkZVYyzjBJmU3cMUW7/aAsVsACEALr5Tp0TdXfthItftPxzsZbN/r/nK8ZG2Prw1hTBlgAF5Yx51lcTQ6vwQVXEIjWzsE2FjQhRbuSxJVu5OE1ziTmU5NrJgARGUBVp55SPw2qZQf6dykGPUt0BLrO9ST1x9svVUw722Obw4MszvYVG2DPWqXkGfvdaSKXpOjQV1BE1ICNF9g+t+odYmNV6+tkxqDk8O8Nb7BlxyJ99frTJcjqS1QTLU4AE0YaHcDqZcwCkZPayZcIiKr3d0FxqfxxUL+2UV7z9zIYNoHsl4ZtNjke60YTtURyhE/F4ITre0rThszIIIByI6lOydupU33QyWFqpmJ1R5Zjnc9VCJ/qsWDMQc4OjQKS158+HcBn/iDSaQXYNQk/yjw/G5rgNAiMh0w3QQVDLEmkvNOQOlaDkMDIVDCadS3B2QHc/7cQEpxEgMA1KVMA2mV4YdF3xo6xQEVkHayMX/fCZWMQ+MtqIgvsaBkeTSSi10CD7AS/sUYDXmCNKQBWCvPaYAAdWcAAAAAAAA="},
  {name:"Clinical Study Abstract",
   meta:"Randomised controlled trial · 1 page",
   url:"research-abstract.pdf",
   pages:1, pagePath:"docs/abstract-", read:"page",
   cover:"data:image/webp;base64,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"}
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
    el.innerHTML='<img src="'+esc(d.cover)+'" alt="First page of '+esc(d.name)+'" loading="lazy">'+
      '<span class="fan-open">PDF</span>'+
      '<div class="fan-cap"><b>'+esc(d.name)+'</b><i>'+esc(d.meta)+'</i></div>';
    layout.appendChild(el);
    return el;
  });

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
    btn.textContent=on?'Exit full screen (Esc)':'Full screen (TV mode)';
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
  const slides=()=>Array.from(document.querySelectorAll('body > section, body > footer'))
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
  const again=()=>el.scrollIntoView({behavior:'instant',block:'start'});
  setTimeout(again,350); setTimeout(again,1200);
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

const secs=['range','heroes','evidence','clinic','qrcore','talk','game','contact'].map(id=>document.getElementById(id));
addEventListener('scroll',()=>{
  let cur='';secs.forEach(s=>{if(s&&scrollY>=s.offsetTop-120)cur=s.id;});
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
   colipa('31 (4M/27F, 20–57 y)','(6626) 099-1225','Apr 2026'),
   colipa('25 — MCII 0.00, matches saline exactly','CR.205G/EQL/2025','Apr 2026','PT Equilab International')]},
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
   {kind:'patch',title:'Patch test — 96.97% no reaction',
    sub:'Single application, 24h occlusion · 33 sensitive-skin subjects (25F/8M, 25–57 y)',
    stats:[['96.97%','No reaction (32/33 subjects)'],['3.03%','One subject: mild grade-1 erythema (0.5–48h)'],['0','Reactions in negative control']],
    report:'GZCPCH25004933-01_EN',lab:SGS,date:'Jul 16 2025'},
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
 "Acne Defense Matte Serum Sunscreen SPF50":{studies:[
   {kind:'patch',title:'COLIPA 48h patch test — 0% reactions',
    sub:'31 sensitive-skin subjects (20–58 y), Bergman-screened',
    stats:[['0/31','Adverse reactions reported'],['100%','Reaction-free']],
    notes:['Dermatologically tested · suitable for sensitive skin','Formulated with next-gen filters (Tinosorb S/M, Uvinul A Plus)','SPF50 / PA++++ label claim not yet substantiated — in-vivo SPF, water-resistance and UVA reports pending; full dossier available at the booth'],
    report:'66261741562',lab:'Bureau Veritas',date:'Jul 2026'}]},
 "Physical Defense Barrier Serum Sunscreen SPF50":{studies:[
   {kind:'spf',title:'In-vivo SPF evaluation — ISO 24444',sub:'100% mineral · Zinc Oxide + Titanium Dioxide · AvoBrite™ photostable UV-boosting technology',
    target:50, achieved:56.3,
    stats:[['56.3','Mean in-vivo SPF value'],['+6.3','Above the SPF 50 target'],['55.5%','Water resistance retained after 40-min immersion (ISO 16217)']],
    notes:['SPF 31.7 measured after 40-minute water immersion','US-patented AvoBrite™ photostable UV-boosting technology','PA++++ / UVA rating not yet tested — do not claim broad-spectrum until an ISO 24442 report is on file'],
    report:'GXYZ2606090009EN',lab:'Guangdong Youzhi Testing Technology Co., Ltd.',date:'Aug 2026'},
   {kind:'patch',title:'COLIPA 48h patch test — 0% reactions',
    sub:'31 sensitive-skin subjects (20–58 y), Bergman-screened',
    stats:[['0/31','Adverse reactions reported'],['100%','Reaction-free']],
    notes:['Dermatologically tested · suitable for sensitive skin'],
    report:'66261741561',lab:'Bureau Veritas',date:'Jul 2026'}]},
 "Amino Acid pH-Balanced Cream Cleanser":{studies:[
   {kind:'patch',title:'COLIPA 48h patch test — 0% reactions',
    sub:'1% dilution · 31 sensitive-skin subjects (25–59 y)',
    stats:[['0/31','Adverse reactions reported'],['100%','Reaction-free']],
    notes:['Dermatologically tested · suitable for sensitive skin','No efficacy report on file yet — cleansing-performance and pH-balancing claims pending substantiation'],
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

/* ============================================================
   CLINICAL DATA MODAL
   ============================================================ */
const ICONS={patch:'🧪',efficacy:'📈',spf:'☀️',visia:'📷',doc:'📄',invitro:'🔬'};
const ICON_BG={patch:'var(--teal)',efficacy:'var(--brand)',spf:'var(--gold)',visia:'var(--brand-deep)',doc:'var(--muted)',invitro:'var(--teal-deep)'};
function studyHTML(s){
  let body='';
  if(s.stats) body+=`<div class="stat-grid">${s.stats.map(x=>`<div class="stat-box"><div class="v">${x[0]}</div><div class="l">${x[1]}</div></div>`).join('')}</div>`;
  if(s.kind==='spf') body+=`<div class="spf-compare">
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
  return `<div class="study">
    <div class="st-head"><div class="st-ic" style="background:${ICON_BG[s.kind]}">${ICONS[s.kind]}</div>
      <div><h4>${s.title}</h4><div class="st-sub">${s.sub||''}</div></div></div>
    ${body}</div>`;
}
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
      <div class="se-row" style="margin-top:0">${ing.actives.split('; ').map(a=>`<span class="se">${a.startsWith('UV filters')?'☀️ ':''}${a}</span>`).join('')}</div>
      <div class="ingr-lbl">Full ingredients (INCI) · NPRA ${ing.not}</div>
      <p class="ingr-list">${ing.inci}</p>
    </div>`:'';
  const studies=data?data.studies.map(studyHTML).join(''):
    `<div class="study"><div class="st-head"><div class="st-ic" style="background:var(--muted)">📄</div>
      <div><h4>Clinical dossier</h4><div class="st-sub">Available at the FACERINNA booth on request</div></div></div></div>`;
  document.getElementById('cpanel').innerHTML=`
    <button class="cclose" id="cmClose" aria-label="Close">✕</button>
    <div class="chead">
      <div class="cimg"><button type="button" class="cimg-zoom" aria-label="Look closer at ${name}"><img src="${img}" alt="${name}"></button>${spin.length?'<button type="button" class="cimg-spin" aria-label="Turn '+name+' round: 360 view">360° view</button>':''}</div>
      <div><div class="cat">${cat}</div><h3>${name}</h3><div class="active">${active}</div></div>
    </div>
    ${ingHTML}
    <div class="eyebrow" style="margin-bottom:10px">Clinical Data Sheet</div>
    ${studies}`;
  const m=document.getElementById('cmodal');
  m.classList.add('open');document.body.style.overflow='hidden';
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
    el.innerHTML=(p.best?'<span class="cf-tag">Best-seller</span>':'')+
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
      '<button onclick="openClin(\''+name.replace(/'/g,"\\'")+'\')">📋 View clinical data</button></div></div>';
  }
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
  if(thumb && thumb.dataset.src) thumb.src=docAsset(thumb.dataset.src);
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
  if(thumb && thumb.dataset.src) thumb.src=docAsset(thumb.dataset.src);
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
