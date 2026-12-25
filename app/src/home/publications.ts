/* The publications carousel and its reader.
   Moved as it was from the inline script of index.html (lines 2736-3065 of the page before the move) into the
   Vite + TypeScript build. Behaviour is unchanged; types are added file by file from here. */
// @ts-nocheck
/* Run by index.ts, in the page's order, once the editable sections are read (see index.ts). */
export default function run() {
/* PUBLICATION carousel. Plain script: the page ships no framework, and this
   holds two posters. The shape of it is HeroCarousel's; see the CSS block of
   the same name for what changed and why. */
(function(){
  var PUBS = [
    { title: 'Salicylic acid and\nniacinamide serum',
      full: 'Efficacy and Safety of a Combination Serum Containing 2% Salicylic Acid and 2% Niacinamide as Adjuvant Therapy for Mild and Moderate Acne Vulgaris in Ethnic Skin',
      credit: 'Kusumawardani et al.',
      meta: ['Randomised trial', '102 adults', '4 weeks'],
      card: 'publications/sn2-serum-poster-1600.webp', small: 'publications/sn2-serum-poster-800.webp',
      image: 'publications/sn2-serum-poster.webp',
      accent: '#12503c' },
    { title: 'Ceramide and\nD-panthenol moisturiser',
      full: 'Integrated In Vitro and Clinical Evaluation of a Ceramide- and D-Panthenol-Based Moisturiser',
      credit: 'INBIOSIS, UKM',
      meta: ['In vitro and clinical', '16 women', '4 weeks'],
      card: 'publications/ceramide-panthenol-poster-1600.webp', small: 'publications/ceramide-panthenol-poster-800.webp',
      image: 'publications/ceramide-panthenol-poster.webp',
      accent: '#173a5e' }
  ];

  var stage = document.getElementById('pubStage');
  if (!stage) return;
  var head = document.getElementById('pubHead'), strip = document.getElementById('pubStrip'),
      track = document.getElementById('pubTrack'), rail = document.getElementById('pubRail'),
      bar = document.getElementById('pubBar'), readBtn = document.getElementById('pubRead');
  var reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* Ratios of the stage, as in the original, but weighted the other way: the
     original gives a portrait a quarter of the stage's height and the headline
     the top half, and here that left a poster filling an eighth of the green.
     The poster takes two thirds of the height now and the headline a band
     above it, stacked -- title, then one line of facts -- so it fits there.
     CARD_AR is the posters' own 2000:1415. */
  var CARD_H = 0.66, CARD_AR = 2000 / 1415, GAP = 0.038, STRIP_TOP = 0.24,
      TITLE = 0.062, LABEL = 0.0145, PAD = 0.04, RAIL = 0.2;
  var WHEEL_THRESHOLD = 60, WHEEL_COOLDOWN = 420;
  var clamp = function(n, a, b){ return Math.min(b, Math.max(a, n)); };

  var index = 0, last = PUBS.length - 1, box = { w: 0, h: 0 }, g = {};
  var cards = PUBS.map(function(p, i){
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'pubx-card';
    b.setAttribute('aria-label', p.title.replace(/\n/g, ' ') + ' poster');
    var im = document.createElement('img');
    /* on the card a phone gets the smaller copy; the opened poster is the large one */
    if(p.small){ im.sizes = '(max-width: 640px) 60vw, 900px'; im.srcset = p.small+' 800w, '+p.card+' 1600w'; }
    im.src = p.card; im.alt = ''; im.draggable = false; im.loading = 'lazy'; im.decoding = 'async';
    b.appendChild(im);
    b.addEventListener('click', function(e){
      if (moved) { e.preventDefault(); return; }
      if (i === index) openReader(i); else go(i);
    });
    track.appendChild(b);
    return b;
  });
  document.getElementById('pubAll').textContent = String(PUBS.length).padStart(2, '0');

  function measure(){
    box.w = stage.clientWidth; box.h = stage.clientHeight;
    /* By width as well as height: on a phone the height ratio alone makes a
       card nearly the screen's width, and the neighbour -- the whole point
       of a filmstrip -- falls off the edge. */
    g.top = box.w < 600 ? 0.36 : STRIP_TOP;
    g.fullH = clamp(Math.min(box.h * CARD_H, box.w * 0.80 / CARD_AR), 140, 640);
    g.halfH = g.fullH / 2;
    g.cardW = g.fullH * CARD_AR;
    g.gap = Math.max(8, Math.round(g.cardW * GAP));
    g.step = g.cardW + g.gap;
    g.pad = Math.max(18, Math.round(box.w * PAD));
    g.label = Math.max(10, Math.round(box.h * LABEL));
    strip.style.top = (g.top * 100) + '%';
    strip.style.height = g.fullH + 'px';
    track.style.gap = g.gap + 'px';
    cards.forEach(function(c){ c.style.width = g.cardW + 'px'; });
    head.style.height = (g.top * 100) + '%';
    /* The right-hand 100px belong to the floating Contact us, halal and chat
       buttons, which pass over this stage as the page scrolls; the headline's
       meta and the read button both keep out of that column. */
    var narrow = box.w < 600;
    stage.classList.toggle('narrow', narrow);
    head.style.padding = '0 ' + Math.max(g.pad, narrow ? 80 : 100) + 'px ' + Math.round(box.h * 0.03) + 'px ' + g.pad + 'px';
    rail.style.left = g.pad + 'px';
    rail.style.bottom = Math.max(14, box.h * 0.024) + 'px';
    rail.style.width = Math.max(90, box.w * RAIL) + 'px';
    rail.style.fontSize = g.label + 'px';
    readBtn.style.left = (g.pad + Math.max(90, box.w * RAIL) + 24) + 'px';
    readBtn.style.bottom = Math.max(10, box.h * 0.024 - 4) + 'px';
    var t = head.querySelector('.pubx-title');
    if (t) t.style.fontSize = titleSize() + 'px';
    head.querySelectorAll('.pubx-credit,.pubx-meta span').forEach(function(el){ el.style.fontSize = g.label + 'px'; });
    place(false);
  }
  /* On a narrow phone the height ratio alone sets a headline wider than the
     screen, so the width gets a say too. */
  function titleSize(){ return Math.round(Math.max(24, Math.min(box.h * TITLE, box.w * 0.085))); }
  function xFor(i){ return box.w / 2 - (i * g.step + g.cardW / 2); }

  var x = 0;
  function setX(v, animate){
    x = v;
    track.classList.toggle('drag', !animate);
    track.style.transform = 'translate3d(' + v + 'px,0,0)';
  }
  function place(animate){
    setX(xFor(index), animate);
    cards.forEach(function(c, i){
      c.style.height = (i === index ? g.fullH : g.halfH) + 'px';
      c.setAttribute('aria-current', i === index ? 'true' : 'false');
    });
    bar.style.width = (100 / PUBS.length) + '%';
    bar.style.left = (index / PUBS.length * 100) + '%';
    document.getElementById('pubNow').textContent = String(index + 1).padStart(2, '0');
  }

  /* The backdrop: the focused poster blown up and re-hued to its accent. A
     new layer fades in over the old, which is then removed. */
  function backdrop(p){
    var layer = document.createElement('div');
    layer.className = 'pubx-bgl';
    layer.innerHTML = '<img alt="" aria-hidden="true" draggable="false"><div class="pubx-hue"></div><div class="pubx-mul"></div>';
    layer.querySelector('img').src = p.small || p.card;   /* blown up and blurred: the small copy looks the same */
    layer.querySelector('.pubx-hue').style.backgroundColor = p.accent;
    layer.querySelector('.pubx-mul').style.backgroundColor = p.accent;
    stage.insertBefore(layer, stage.querySelector('.pubx-wash'));
    var olds = Array.prototype.slice.call(stage.querySelectorAll('.pubx-bgl.on'));
    requestAnimationFrame(function(){ requestAnimationFrame(function(){ layer.classList.add('on'); }); });
    setTimeout(function(){ olds.forEach(function(o){ o.remove(); }); }, reduced ? 0 : 750);
  }

  function headline(p){
    var h = document.createElement('h3');
    h.className = 'pubx-title';
    h.style.fontSize = titleSize() + 'px';
    p.title.split('\n').forEach(function(line, i){
      var o = document.createElement('span'), inner = document.createElement('span');
      inner.textContent = line;
      inner.style.animationDelay = (i * 0.07) + 's';
      o.appendChild(inner); h.appendChild(o);
    });
    var row = document.createElement('div'); row.className = 'pubx-row';
    row.appendChild(h);
    var m = document.createElement('div'); m.className = 'pubx-meta';
    m.style.gap = '6px ' + Math.max(18, Math.round(box.w * 0.022)) + 'px';
    var c = document.createElement('span'); c.className = 'pubx-credit';
    c.style.fontSize = g.label + 'px'; c.style.animationDelay = '.1s';
    c.textContent = p.credit;
    m.appendChild(c);
    p.meta.forEach(function(f, i){
      var sp = document.createElement('span');
      sp.textContent = f; sp.style.fontSize = g.label + 'px';
      sp.style.animationDelay = (0.12 + i * 0.06) + 's';
      m.appendChild(sp);
    });
    row.appendChild(m);
    head.textContent = '';
    head.appendChild(row);
  }

  function show(){ var p = PUBS[index]; backdrop(p); headline(p); place(true); }
  function go(n){
    n = clamp(n, 0, last);
    if (n === index) { place(true); return; }
    index = n; show();
  }

  stage.addEventListener('keydown', function(e){
    var k = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: last };
    if (!(e.key in k)) return;
    e.preventDefault(); go(k[e.key]);
  });

  /* Sideways wheel and trackpad only; see the CSS note. Against an end it
     hands the gesture back rather than swallowing it. */
  var acc = 0, until = 0;
  stage.addEventListener('wheel', function(e){
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
    var d = e.deltaX;
    if ((d > 0 && index === last) || (d < 0 && index === 0)) { acc = 0; return; }
    e.preventDefault();
    if (e.timeStamp < until) return;
    acc += d;
    if (Math.abs(acc) < WHEEL_THRESHOLD) return;
    go(index + Math.sign(acc)); acc = 0; until = e.timeStamp + WHEEL_COOLDOWN;
  }, { passive: false });

  /* Drag. The track follows the finger with a little give past either end,
     and lands on whichever card the release sits nearest, nudged by the
     throw so a flick carries. A drag is not a tap. */
  var down = null, moved = false, samples = [];
  track.addEventListener('pointerdown', function(e){
    if (e.button !== 0) return;
    down = { x: e.clientX, y: e.clientY, from: x, id: e.pointerId };
    moved = false; samples = [{ t: e.timeStamp, x: e.clientX }];
  });
  window.addEventListener('pointermove', function(e){
    if (!down || e.pointerId !== down.id) return;
    var dx = e.clientX - down.x, dy = e.clientY - down.y;
    if (!moved) {
      if (Math.abs(dx) < 6 || Math.abs(dx) < Math.abs(dy)) return;
      moved = true;
      try { track.setPointerCapture(down.id); } catch (err) {}
    }
    var v = down.from + dx, lo = xFor(last), hi = xFor(0);
    if (v > hi) v = hi + (v - hi) * 0.08;
    if (v < lo) v = lo + (v - lo) * 0.08;
    setX(v, false);
    samples.push({ t: e.timeStamp, x: e.clientX });
    if (samples.length > 5) samples.shift();
  });
  function release(e){
    if (!down || (e && e.pointerId !== down.id)) return;
    down = null;
    if (!moved) return;
    var a = samples[0], b = samples[samples.length - 1];
    var vx = (b && a && b.t > a.t) ? (b.x - a.x) / ((b.t - a.t) / 1000) : 0;
    var thrown = x + vx * 0.12;
    var n = Math.round((box.w / 2 - thrown - g.cardW / 2) / g.step);
    /* Nearest-card alone asks for a drag of half a poster before it moves,
       and a poster is most of the stage wide now. A deliberate swipe of a
       fifth of one is enough to mean "the next one". */
    var dragged = x - xFor(index);
    if (clamp(n, 0, last) === index && Math.abs(dragged) > g.step * 0.2)
      n = index - Math.sign(dragged);
    if (clamp(n, 0, last) === index) place(true); else go(n);
    setTimeout(function(){ moved = false; }, 0);
  }
  window.addEventListener('pointerup', release);
  window.addEventListener('pointercancel', release);

  /* ---------------------------------------------------------- the reader */
  var reader = document.getElementById('pubReader'), rBody = document.getElementById('pubReaderBody'),
      rImg = document.getElementById('pubReaderImg'), rTitle = document.getElementById('pubReaderTitle'),
      rOpen = document.getElementById('pubReaderOpen'), rX = document.getElementById('pubReaderX'),
      rCount = document.getElementById('pubReaderCount'),
      rPrev = document.getElementById('pubReaderPrev'), rNext = document.getElementById('pubReaderNext');
  var back = null, rAt = 0;

  /* One poster in the reader at a time, and the strip behind it follows, so
     closing the reader leaves the page on whichever poster was read last. */
  function showInReader(i, dir){
    rAt = clamp(i, 0, last);
    var p = PUBS[rAt];
    rTitle.textContent = p.full;
    rImg.alt = 'Poster: ' + p.full;
    rImg.src = p.image;
    rOpen.href = p.image;
    rCount.textContent = (rAt + 1) + ' / ' + PUBS.length;
    rPrev.disabled = rAt === 0;
    rNext.disabled = rAt === last;
    rBody.classList.remove('big');
    rBody.scrollTop = 0; rBody.scrollLeft = 0;
    rImg.classList.remove('pubr-in', 'from-left');
    if (dir) {
      void rImg.offsetWidth;                 /* restart the slide-in */
      rImg.classList.add('pubr-in');
      if (dir < 0) rImg.classList.add('from-left');
    }
    if (rAt !== index) go(rAt);
    /* the neighbours' full-size files, so the next slide is already here */
    [rAt - 1, rAt + 1].forEach(function(n){ if (n >= 0 && n <= last) { var im = new Image(); im.src = PUBS[n].image; } });
  }
  function step(d){
    var n = clamp(rAt + d, 0, last);
    if (n !== rAt) showInReader(n, d);
  }
  function openReader(i){
    back = document.activeElement;
    showInReader(i, 0);
    reader.hidden = false;
    document.documentElement.style.overflow = 'hidden';
    rX.focus();
  }
  function closeReader(){
    if (reader.hidden) return;
    reader.hidden = true;
    document.documentElement.style.overflow = '';
    if (back && back.focus) back.focus();
  }
  readBtn.addEventListener('click', function(){ openReader(index); });
  rX.addEventListener('click', closeReader);
  rPrev.addEventListener('click', function(){ step(-1); });
  rNext.addEventListener('click', function(){ step(1); });
  rImg.addEventListener('click', function(){
    if (rSwiped) return;
    rBody.classList.toggle('big');
  });
  rBody.addEventListener('click', function(e){ if (e.target === rBody) closeReader(); });
  document.addEventListener('keydown', function(e){
    if (reader.hidden) return;
    if (e.key === 'Escape') { closeReader(); return; }
    /* Zoomed in, the arrows scroll the poster, as they would any page. At
       fit they move to the next or previous poster. */
    if (rBody.classList.contains('big')) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); step(1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); }
  });

  /* A sideways swipe across the poster at fit moves to the next one. Zoomed
     in, the same gesture pans the poster instead, so it is left alone. */
  var rDown = null, rSwiped = false;
  rBody.addEventListener('pointerdown', function(e){
    if (rBody.classList.contains('big') || (e.pointerType === 'mouse' && e.button !== 0)) { rDown = null; return; }
    rDown = { x: e.clientX, y: e.clientY, t: e.timeStamp, id: e.pointerId };
    rSwiped = false;
  });
  rBody.addEventListener('pointerup', function(e){
    if (!rDown || e.pointerId !== rDown.id) return;
    var dx = e.clientX - rDown.x, dy = e.clientY - rDown.y, dt = e.timeStamp - rDown.t;
    rDown = null;
    if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5 || dt > 800) return;
    rSwiped = true;
    setTimeout(function(){ rSwiped = false; }, 0);
    step(dx < 0 ? 1 : -1);
  });
  rBody.addEventListener('pointercancel', function(){ rDown = null; });
  /* An image's own drag-and-drop swallows the pointer events a swipe needs. */
  rImg.draggable = false;
  rImg.addEventListener('dragstart', function(e){ e.preventDefault(); });

  var ro = new ResizeObserver(function(){ measure(); });
  ro.observe(stage);
  measure();
  show();

  /* the tests, and nothing else */
  window.__pub = { index: function(){ return index; }, go: go, open: openReader, close: closeReader,
    readerAt: function(){ return rAt; },
    geometry: function(){ return { w: box.w, h: box.h, fullH: g.fullH, halfH: g.halfH, cardW: g.cardW }; } };
})();
}
