/* The booth settings: what the admin has hidden, locked, switched off or added.
   Moved as it was from the inline script of index.html (lines 8012-8534 of the page before the move) into the
   Vite + TypeScript build. Behaviour is unchanged; types are added file by file from here. */
// @ts-nocheck
/* Run by index.ts, in the page's order, once the editable sections are read (see index.ts). */
export default function run() {
/* ---- what the admin sheet says ----------------------------------------
   Fetched on every load, network first with a short wait, and kept in
   localStorage so a phone with no signal shows what it last saw. Three
   things come out of it: the veil (locked or hidden), the welcome strip,
   and any extra segments, drawn after the section the admin chose. With no
   script address set, none of this runs and the page is exactly the file.
   A test points this at its own server by setting window.__BOOTH_API first
   -- including to '' to check the page with no script at all, which is why
   this is a typeof test and not `||`. */
(function(){
  var API = (typeof window.__BOOTH_API === 'string') ? window.__BOOTH_API
    : 'https://script.google.com/macros/s/AKfycbyXD0qJ_aYCCowg8_U552PYiO5GXaq8hBGiLX1tQle0N7ELYUocBLGUPO-cwdEmy1C8/exec';
  var CACHE='fx.booth.config', UNLOCKED='fx.booth.unlocked', ADMIN='fx.admin.token';
  var html=document.documentElement;
  if(!API){ html.classList.remove('booth-wait'); return; }

  function post(body, ms){
    var ctl = ('AbortController' in window) ? new AbortController() : null;
    var t = ctl && setTimeout(function(){ ctl.abort(); }, ms||2500);
    return fetch(API, { method:'POST', body:JSON.stringify(body), signal: ctl ? ctl.signal : undefined })
      .then(function(r){ return r.json(); }).finally(function(){ if(t) clearTimeout(t); });
  }
  var SECKEY='fx.booth.sec.';
  function secOpen(id){ try{ return sessionStorage.getItem(SECKEY+id)==='1'; }catch(e){ return false; } }
  function secOpened(id){ try{ sessionStorage.setItem(SECKEY+id,'1'); }catch(e){} }
  /* the last answer this browser had, or the one the page was published with */
  function cached(){ var seed=window.__BOOTH_SEED||null; try{ var raw=localStorage.getItem(CACHE); return raw ? JSON.parse(raw).cfg : seed; }catch(e){ return seed; } }
  function remember(cfg){ try{ localStorage.setItem(CACHE, JSON.stringify({ at:Date.now(), cfg:cfg })); }catch(e){} }
  function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }

  /* ---- the veil ---- */
  var veil=null;
  function unveil(){ if(veil && veil.parentNode) veil.parentNode.removeChild(veil); veil=null; html.classList.remove('booth-veiled'); document.body.style.overflow=''; }
  function drawVeil(st){
    unveil();
    var locked = st.page_mode==='locked';
    veil=document.createElement('div'); veil.id='boothVeil'; veil.setAttribute('role','dialog'); veil.setAttribute('aria-modal','true');
    veil.innerHTML='<div class="bv"><div class="bv-mark">Facerinna</div>'+
      '<h1>'+(locked ? 'This page is locked' : 'Not open right now')+'</h1>'+
      '<p>'+esc(locked ? st.lock_message : st.hidden_message)+'</p>'+
      (locked ? '<form id="boothUnlock"><input type="password" id="boothPass" autocomplete="off" placeholder="Passcode" aria-label="Passcode">'+
                '<button type="submit">Open the page</button><div class="bv-err" id="boothErr"></div></form>' : '')+
      '<div class="bv-admin"><a href="admin.html">Admin sign-in</a></div></div>';
    document.body.appendChild(veil);
    html.classList.add('booth-veiled'); document.body.style.overflow='hidden';
    if(locked){
      var form=veil.querySelector('#boothUnlock'), input=veil.querySelector('#boothPass'), err=veil.querySelector('#boothErr'), btn=form.querySelector('button');
      form.addEventListener('submit', function(e){
        e.preventDefault(); btn.disabled=true; err.textContent='';
        post({ action:'unlock', passcode:input.value }, 8000).then(function(j){
          if(j && j.ok){ try{ sessionStorage.setItem(UNLOCKED,'1'); }catch(x){} unveil(); }
          else { err.textContent = (j && j.error) || 'Wrong passcode'; input.select(); }
        }).catch(function(){ err.textContent='No connection. Try again.'; })
          .finally(function(){ btn.disabled=false; });
      });
      setTimeout(function(){ try{ input.focus(); }catch(e){} }, 50);
    }
  }
  function ribbon(text, btn, tip){
    var r=document.getElementById('boothRibbon');
    if(!text){ if(r) r.remove(); ribbonRoom(null); return; }
    if(!r){ r=document.createElement('div'); r.id='boothRibbon'; r.className='booth-ribbon'; document.body.appendChild(r); }
    r.textContent=text; r.title=tip||'';
    if(btn){
      var b=document.createElement('button'); b.type='button'; b.className='booth-ribbon-btn'; b.id='boothPreviewBtn';
      b.textContent=btn.label; b.addEventListener('click', btn.fn); r.appendChild(document.createTextNode(' ')); r.appendChild(b);
    }
    ribbonRoom(r);
  }
  /* An admin signed in on this browser sees the page as a VISITOR does -- what is
     off is off -- because a preview that showed everything read, to the person who
     had just switched things off, as the switch not working. The ribbon says what
     is hidden and offers the preview; the choice lasts while this tab is open. */
  var PREVIEW='fx.booth.preview', lastCfg=null, lastAdmin=false;
  function previewOn(){ try{ return sessionStorage.getItem(PREVIEW)==='1'; }catch(e){ return false; } }
  function setPreview(on){
    try{ if(on) sessionStorage.setItem(PREVIEW,'1'); else sessionStorage.removeItem(PREVIEW); }catch(e){}
    lastKey=null; if(lastCfg) apply(lastCfg, lastAdmin);
  }
  /* How tall the ribbon is decides how far down everything pinned to the top
     of the screen has to start, and it is not a constant: the same sentence is
     one line on a tablet and two on a phone, and it re-wraps when the screen
     turns. So it is measured, and watched. */
  var rbWatch=null;
  function ribbonRoom(el){
    if(!el){
      if(rbWatch){ try{ rbWatch.disconnect(); }catch(e){} rbWatch=null; }
      html.style.removeProperty('--rb');
      return;
    }
    var put=function(){ html.style.setProperty('--rb', Math.round(el.getBoundingClientRect().height)+'px'); };
    put();
    if(!rbWatch && 'ResizeObserver' in window){
      rbWatch=new ResizeObserver(put); rbWatch.observe(el);
    } else if(!rbWatch){
      addEventListener('resize', put);          /* older browsers: good enough */
      rbWatch={ disconnect:function(){ removeEventListener('resize', put); } };
    }
  }

  /* ---- one section of the page: shown, locked or hidden ----------------
     Nothing is removed from the document, only classed, so a config that
     changes while the page is open (or an unlock) puts it back without a
     reload. */
  function lockCard(st, onOpen){
    var box=document.createElement('div'); box.className='wrap booth-lock';
    box.innerHTML='<div class="bl"><div class="bl-i">&#128274;</div><h3>'+esc(st.label||'Locked')+'</h3>'+
      '<p>'+esc(st.message || 'Enter the passcode from the FACERINNA team to open this section.')+'</p>'+
      '<form><input type="password" autocomplete="off" placeholder="Passcode" aria-label="Passcode for '+esc(st.label||'this section')+'">'+
      '<button type="submit">Open</button></form><div class="bl-err"></div></div>';
    var form=box.querySelector('form'), input=box.querySelector('input'), err=box.querySelector('.bl-err'), btn=box.querySelector('button');
    form.addEventListener('submit', function(e){
      e.preventDefault(); btn.disabled=true; err.textContent='';
      onOpen(input.value).then(function(j){
        if(j && j.ok) return;                       /* the caller puts it back */
        err.textContent=(j && j.error) || 'Wrong passcode'; input.select();
      }).catch(function(){ err.textContent='No connection. Try again.'; })
        .finally(function(){ btn.disabled=false; });
    });
    return box;
  }
  function linksTo(id){ return [].slice.call(document.querySelectorAll('a[href="#'+id+'"]')); }
  function clearSections(){
    ['booth-sec-hidden','booth-sec-locked','booth-link-hidden'].forEach(function(c){
      Array.prototype.forEach.call(document.querySelectorAll('.'+c), function(el){ el.classList.remove(c); });
    });
    Array.prototype.forEach.call(document.querySelectorAll('.booth-lock'), function(el){ el.remove(); });
  }
  function openSection(el, st){
    secOpened(st.id);
    el.classList.remove('booth-sec-locked');
    Array.prototype.forEach.call(el.querySelectorAll('.booth-lock'), function(x){ x.remove(); });
    dispatchEvent(new Event('resize'));      /* whatever was hidden can measure itself now */
  }
  function applySections(list, isAdmin){
    clearSections();
    if(isAdmin) return;                      /* an admin sees the page whole; the ribbon says so */
    (list||[]).forEach(function(st){
      var el=document.getElementById(st.id); if(!el) return;
      if(st.id==='eventsNow' && st.mode==='locked') st={id:st.id, mode:'hidden'};   /* the strip has nothing to lock: on or off */
      if(st.mode==='hidden'){
        el.classList.add('booth-sec-hidden');
        setTimeout(function(){ dispatchEvent(new Event('resize')); }, 0);
        var nx=el.nextElementSibling;        /* the divider under it belongs to it */
        if(nx && nx.querySelector && nx.querySelector('.divider-line')) nx.classList.add('booth-sec-hidden');
        linksTo(st.id).forEach(function(a){ a.classList.add('booth-link-hidden'); });
        return;
      }
      if(st.mode==='locked' && !secOpen(st.id)){
        el.classList.add('booth-sec-locked');
        /* whatever watches the page for a section coming into view gets to
           look again now, while this one is on its way out of sight */
        setTimeout(function(){ dispatchEvent(new Event('resize')); }, 0);
        el.appendChild(lockCard(st, function(pass){
          return post({ action:'unlock', section:st.id, passcode:pass }, 8000).then(function(j){
            if(j && j.ok) openSection(el, st);
            return j;
          });
        }));
      }
    });
  }

  /* ---- the games: each one on or off ---------------------------------
     Like the sections, nothing is removed, only classed, so switching one
     back on reaches a screen that is already open. The wheel, the ranking
     board and the headline all count the games that are left. */
  var GAME_NAMES={'match-lab':'Match Lab','pack-match':'Pack Match','shelf-shot':'Shelf Shot',
    'deep-lab':'Deep Lab','lab-run':'Lab Run','uv-card':'UV Card','skin-iq':'Skin IQ Challenge','facy-run':'Facy Run',
    'pack-drop':'Pack Drop','pack-crush':'Pack Crush','pack-recall':'Pack Recall','magic-tiles':'Magic Tiles','pack-slicer':'Pack Slicer','match-factory':'Match Factory','lucky-wheel':'Lucky Wheel'};
  var NUM=['No','One','Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten','Eleven','Twelve','Thirteen','Fourteen','Fifteen'];
  var introAll=null;
  function gamesOff(st){
    return String(st && st.games_off || '').toLowerCase().split(/[\s,;]+/).filter(function(id){ return GAME_NAMES[id]; });
  }
  /* The tournament button: only while the admin has it on and it holds a game
     that is on. Its order lives in fx-tour.js; here it is only counted. */
  var TOUR_IDS=['magic-tiles','pack-match','match-factory','pack-slicer','match-lab','pack-crush',
    'shelf-shot','pack-recall','pack-drop','deep-lab','lab-run','facy-run'];
  function applyTour(st, off, isAdmin){
    var b=document.getElementById('tourBtn'); if(!b) return;
    var want=String(st.tour_games||'').toLowerCase().split(/[^a-z0-9-]+/);
    var n=TOUR_IDS.filter(function(id){ return want.indexOf(id)>=0 && off.indexOf(id)<0; }).length;
    var on=/^yes$/i.test(String(st.tour_active||''));
    b.hidden=!(n && (on || isAdmin));
    b.textContent='\u{1F3C1} Tournament \u2014 '+(NUM[n]||n).toLowerCase()+(n===1?' game':' games')+', easy to hard'+(on?'':' (off for visitors)');
  }
  function applyGames(off, isAdmin){
    var items=[].slice.call(document.querySelectorAll('#gameRing .cg-item[data-game]'));
    /* an admin sees every game, the off ones greyed with a label; the ribbon says the same */
    items.forEach(function(el){ el.classList.toggle('cg-adminoff', !!isAdmin && off.indexOf(el.dataset.game)>=0); });
    if(isAdmin) off=[];
    window.__fxGamesOff=off.slice();
    var on=[];
    items.forEach(function(el){
      var gone=off.indexOf(el.dataset.game)>=0;
      el.classList.toggle('cg-off', gone);
      if(!gone) on.push(GAME_NAMES[el.dataset.game]);
    });
    html.classList.toggle('games-off-skin-iq', off.indexOf('skin-iq')>=0);
    if(window.__cgLayout) window.__cgLayout();
    if(window.__rankSetGames) window.__rankSetGames(off);
    var head=document.getElementById('gameHeadline'), intro=document.getElementById('gameIntro');
    var n=on.length, word=NUM[n]||String(n);
    if(head) head.textContent = n===1 ? 'One game, one booth' : word+' games, one booth';
    if(intro){
      if(introAll===null) introAll=intro.textContent;
      /* The full sentence names all eight, so it only stands while all eight do. */
      intro.textContent = !off.length ? introAll
        : !n ? 'The games are resting right now. Ask the FACERINNA team at the booth.'
        : (n===1 ? on[0] : on.slice(0,-1).join(', ')+' and '+on[n-1]) +
          ' \u2014 built for the booth. Score well and claim your reward at the booth.';
    }
    var gal=document.getElementById('gameGallery');
    if(gal){
      gal.setAttribute('aria-label','Circular 3D gallery of the '+word.toLowerCase()+' booth game'+(n===1?'':'s'));
      var wrap=gal.closest('.cg-wrap'); if(wrap) wrap.hidden=!n;
    }
  }

  /* ---- the segments ---- */
  var modal=null;
  function closeModal(){ if(modal){ modal.remove(); modal=null; document.body.style.overflow=''; } }
  function openEmbed(seg){
    closeModal();
    modal=document.createElement('div'); modal.id='segModal'; modal.setAttribute('role','dialog'); modal.setAttribute('aria-modal','true');
    modal.innerHTML='<div class="sm-bar"><b>'+esc(seg.title)+'</b><button class="sm-x" type="button" aria-label="Close">&#10005;</button></div>'+
      '<iframe src="'+esc(seg.embed_url)+'" allow="autoplay; fullscreen" allowfullscreen loading="eager" referrerpolicy="no-referrer"></iframe>';
    modal.querySelector('.sm-x').addEventListener('click', closeModal);
    document.body.appendChild(modal); document.body.style.overflow='hidden';
  }
  addEventListener('keydown', function(e){ if(e.key==='Escape' && modal) closeModal(); });
  var segList=[];
  function drawSegments(list){
    segList = list || [];
    Array.prototype.forEach.call(document.querySelectorAll('.booth-seg, .booth-seg-divider'), function(el){ el.remove(); });
    segList.forEach(function(seg){
      if(!seg || !seg.title) return;
      var anchor = seg.after && seg.after!=='end' ? document.getElementById(seg.after) : null;
      var sec=document.createElement('section'); sec.className='sec-tight booth-seg'; sec.id='seg-'+String(seg.id).replace(/[^a-z0-9-]/gi,'');
      var thumb = seg.thumbnail_url ? '<div class="flyer-frame"><img class="flyer-thumb" src="'+esc(seg.thumbnail_url)+'" alt="'+esc(seg.title)+'" loading="lazy" draggable="false"></div>' : '';
      var actions = (seg.embed_url ? '<button class="btn btn-primary seg-open" type="button">&#9654; Open</button>' : '') +
                    (seg.link_url ? '<a class="btn '+(seg.embed_url?'btn-ghost':'btn-primary')+'" href="'+esc(seg.link_url)+'" target="_blank" rel="noopener">'+esc(seg.link_label||'Open link')+' &#8599;</a>' : '');
      sec.innerHTML='<div class="wrap"><div class="sec-head reveal in">'+
        (seg.eyebrow ? '<span class="eyebrow">'+esc(seg.eyebrow)+'</span>' : '')+
        '<h2>'+esc(seg.title)+'</h2>'+(seg.description ? '<p>'+esc(seg.description)+'</p>' : '')+'</div>'+
        (thumb || actions ? '<div class="flyer-strip reveal in">'+thumb+(actions ? '<div class="flyer-below"><div class="flyer-actions">'+actions+'</div></div>' : '')+'</div>' : '')+
        '</div>';
      var div=document.createElement('div'); div.className='wrap booth-seg-divider'; div.innerHTML='<div class="divider-line"></div>';
      var ref = anchor ? anchor.nextSibling : null;   /* the end of the page's own part, before the footer */
      var parent = anchor ? anchor.parentNode : document.querySelector('main');
      parent.insertBefore(div, ref); parent.insertBefore(sec, div.nextSibling);
      if(seg.locked){
        /* The script sent this one without its embed and its link, so there
           is nothing here to uncover by reading the page: the passcode is
           what fetches them. */
        sec.querySelector('.wrap').appendChild(lockCard(
          { id:seg.id, label:seg.title, message:'Enter the passcode from the FACERINNA team to open this.' },
          function(pass){
            return post({ action:'unlock', segment:seg.id, passcode:pass }, 8000).then(function(j){
              if(j && j.ok && j.segment){
                seg.embed_url=j.segment.embed_url; seg.link_url=j.segment.link_url;
                seg.link_label=j.segment.link_label; seg.locked=false;
                drawSegments(segList);
              }
              return j;
            });
          }));
      }
      if(seg.embed_url){
        var go=function(){ openEmbed(seg); };
        var b=sec.querySelector('.seg-open'); if(b) b.addEventListener('click', go);
        var im=sec.querySelector('.flyer-thumb'); if(im){ im.style.cursor='zoom-in'; im.addEventListener('click', go); }
      }
    });
  }


  /* ---- documents to sign --------------------------------------------------
     The script lists each document whose button is on, by title only; its
     text is fetched by sign.html, after the passcode when it is locked. Each
     is one button in the Clinic Partnership section, beside the brochure. */
  function drawDocs(list){
    [].slice.call(document.querySelectorAll('.doc-sign-btn')).forEach(function(n){ n.remove(); });
    list=(list||[]).filter(function(d){ return d && d.id && d.title; });
    var acts=document.querySelector('#clinic .flyer-actions');
    if(!acts) return;
    list.slice().reverse().forEach(function(d){
      var a=document.createElement('a'); a.className='btn btn-primary doc-sign-btn';
      a.href='sign.html?d='+encodeURIComponent(d.id); a.title=d.title;
      a.innerHTML='&#9997; '+(list.length===1 ? 'Sign the agreement' : 'Sign: '+esc(d.title));
      acts.insertBefore(a, acts.firstChild);
    });
  }

  /* ---- QR codes and posters from the admin ------------------------------
     The script lists only what is live for the event now running; anything
     locked or off is not in the config at all. They are drawn after the
     built-in codes, and apply() is idempotent, so a re-draw replaces them. */
  function mediaOk(m){ return m && /^https:\/\/lh3\.googleusercontent\.com\/d\/[\w-]+=[sw]\d+$/.test(String(m.url||'')); }
  /* applySections() has just cleared every hide class, so only the nodes made here need to go */
  function clearMedia(){
    [].slice.call(document.querySelectorAll('.booth-media')).forEach(function(n){ n.remove(); });
    [].slice.call(document.querySelectorAll('.booth-preview-off')).forEach(function(n){ n.classList.remove('booth-preview-off'); });
  }
  var BUILTIN_NAMES={'builtin-qr-registration':'the Registration code','builtin-qr-more-info':'the More Info code',
    'builtin-qr-whatsapp':'the WhatsApp code','builtin-poster-session-talk':'the session poster'};
  function drawMedia(cfg, isAdmin){
    clearMedia();
    var list=(cfg.media||[]).filter(mediaOk), st=cfg.settings||{};
    var qrs=list.filter(function(m){ return m.kind==='qr'; }), posters=list.filter(function(m){ return m.kind==='poster'; });
    /* the built-in codes an admin has turned off, or tied to another event.
       An admin previewing the page still sees them, as with every section. */
    var off=cfg.builtin_off||[];
    off.forEach(function(id){
      var el=document.querySelector('[data-media="'+String(id).replace(/[^\w-]/g,'')+'"]'); if(!el) return;
      if(isAdmin){ el.classList.add('booth-preview-off'); return; }
      el.classList.add('booth-sec-hidden');
      if(el.tagName==='SECTION'){
        var nx=el.nextElementSibling; if(nx && nx.querySelector && nx.querySelector('.divider-line')) nx.classList.add('booth-sec-hidden');
        linksTo(el.id).forEach(function(a){ a.classList.add('booth-link-hidden'); });
      }
    });
    var grid=document.querySelector('#qrcore .qr-grid');
    if(grid){
      qrs.forEach(function(m){
        var card=document.createElement('div'); card.className='qr-card booth-media';
        var img='<img src="'+esc(m.url)+'" alt="QR code: '+esc(m.label||'scan')+'" loading="lazy" decoding="async">';
        var slot=(m.link ? '<a class="qr-tap" href="'+esc(m.link)+'" target="_blank" rel="noopener" tabindex="-1" aria-hidden="true">'+img+'</a>' : img);
        card.innerHTML='<div class="qr-slot">'+slot+'</div><h4>'+esc((m.label||'Scan').replace(/^./, function(c){ return c.toUpperCase(); }))+'</h4>'+
          (m.link ? '<p><a class="qr-link" href="'+esc(m.link)+'" target="_blank" rel="noopener">Open the link &#8599;</a></p>' : '');
        grid.appendChild(card);
      });
      /* every code off and none uploaded: the whole section goes, not an empty heading */
      if(!isAdmin && ![].some.call(grid.children, function(c){ return !c.classList.contains('booth-sec-hidden'); })){
        var q=document.getElementById('qrcore'); q.classList.add('booth-sec-hidden');
        var d=q.nextElementSibling; if(d && d.querySelector && d.querySelector('.divider-line')) d.classList.add('booth-sec-hidden');
        linksTo('qrcore').forEach(function(a){ a.classList.add('booth-link-hidden'); });
      }
    }
    var talk=document.getElementById('talk');
    if(posters.length && talk){
      var ev=String(st.active_event||'').replace(/[<>]/g,'');
      window.__DOCASSETS=window.__DOCASSETS||{};
      var ref=talk.nextSibling, after=talk.nextElementSibling;   /* the divider under the talk belongs to it */
      if(after && after.querySelector && after.querySelector('.divider-line')) ref=after.nextSibling;
      posters.forEach(function(m, i){
        var cap=(m.label||'').replace(/\b\w/g, function(c){ return c.toUpperCase(); });
        var full=m.url.replace(/=w\d+$/, '=w2400'), key='uploaded/'+String(m.id).replace(/[^\w-]/g,'')+'-';
        window.__DOCASSETS[key+'1.webp']=full;               /* the reader finds the picture through docAsset */
        var sec=document.createElement('section'); sec.className='booth-media eventposter sec-tight';
        if(i===0) sec.id='eventposters';
        sec.innerHTML='<div class="wrap"><div class="sec-head"><span class="eyebrow">'+esc(ev ? ev+' · Poster' : 'Poster')+'</span>'+
          '<h2>'+esc(cap||'Poster')+'</h2></div>'+
          '<div class="flyer-strip">'+
            '<div class="flyer-head"><span class="eyebrow">Event Poster</span><h4>'+esc(ev ? 'On show at '+ev : 'On show at this booth')+'</h4></div>'+
            '<div class="flyer-frame"><img class="flyer-thumb" src="'+esc(m.url)+'" alt="Poster: '+esc(cap||'poster')+'" draggable="false" loading="lazy" decoding="async"></div>'+
            '<div class="flyer-below"><div class="flyer-actions">'+
              '<button class="btn btn-primary ep-view" type="button">&#128269; Open the poster</button>'+
              '<a class="btn btn-ghost" href="'+esc(full)+'" target="_blank" rel="noopener">&#11015; Download poster</a></div></div>'+
            '<p class="flyer-note">The poster at print size &mdash; open it to zoom, or take the picture.</p>'+
          '</div></div>';
        var div=document.createElement('div'); div.className='wrap booth-media'; div.innerHTML='<div class="divider-line"></div>';
        talk.parentNode.insertBefore(sec, ref); talk.parentNode.insertBefore(div, sec.nextSibling);
        var open=function(){ if(window.__openBook) window.__openBook({ name:cap||'Poster', read:'page', pages:1, pagePath:key, url:full }); };
        sec.querySelector('.ep-view').addEventListener('click', open);
        sec.querySelector('.flyer-thumb').addEventListener('click', open);
        ref=div.nextSibling;                                   /* the next poster goes after this one */
      });
    }
    /* a picture Drive will not hand over (deleted, or locked between two polls)
       takes its card with it, rather than leaving a broken image on the page */
    [].slice.call(document.querySelectorAll('.booth-media img')).forEach(function(im){
      im.addEventListener('error', function(){
        var c=im.closest('.qr-card,.eventposter'); if(!c) return;
        var d=c.classList.contains('eventposter') ? c.nextElementSibling : null;
        c.remove(); if(d && d.classList.contains('booth-media')) d.remove();
      });
    });
  }

  /* ---- apply ---- */
  var lastKey=null;
  /* A visitor who tapped a header link while the page was still settling, or before the hidden parts
     were known, has the page re-flowed under them: the segment they asked for is put back at the top. */
  function realign(){
    var t=window.__navTarget; if(!t || Date.now()-t.at>12000) return;
    var el=null; try{ el=document.querySelector(t.id); }catch(e){} if(!el || !el.offsetHeight) return;
    [60, 500].forEach(function(ms){ setTimeout(function(){
      var off=el.getBoundingClientRect().top-72;
      if(Math.abs(off)>2) scrollTo({ top:Math.max(0, scrollY+off), behavior:'instant' });
    }, ms); });
  }
  function releaseWait(){
    var pre=document.getElementById('boothPre'); if(pre) pre.remove();
    if(!html.classList.contains('booth-wait')) return;
    html.classList.remove('booth-wait');
    dispatchEvent(new Event('resize'));
    realign();
  }
  function apply(cfg, isAdmin, fromCache){
    if(!cfg || !cfg.settings) return;
    /* the copy kept on the phone paints what it hid; only the live answer lets the held parts go */
    if(fromCache && html.classList.contains('booth-wait')){ var pre=document.getElementById('boothPre'); if(pre) pre.remove(); }
    else releaseWait();
    var key=JSON.stringify(cfg)+'|'+(isAdmin?1:0)+'|'+(previewOn()?1:0); if(key===lastKey) return; lastKey=key;
    lastCfg=cfg; lastAdmin=!!isAdmin;
    var preview=!!isAdmin && previewOn();
    var st=cfg.settings;
    html.classList.toggle('booth-no-welcome', st.welcome==='hide');
    var unlocked=false; try{ unlocked = sessionStorage.getItem(UNLOCKED)==='1'; }catch(e){}
    var states = cfg.section_states || [];
    var off = gamesOff(st);
    var notes = states.map(function(x){ return x.label+' is '+x.mode; });
    if(off.length) notes.push(off.map(function(id){ return GAME_NAMES[id]; }).join(', ')+(off.length===1?' is':' are')+' off');
    var bo=(cfg.builtin_off||[]).filter(function(id){ return BUILTIN_NAMES[id]; });
    if(bo.length) notes.push(bo.map(function(id){ return BUILTIN_NAMES[id]; }).join(', ')+(bo.length===1?' is':' are')+' off');
    /* the strip says how many, not which: the full list made it run the width of a TV. The list is still there
       for whoever wants it, as the strip's tooltip. */
    var many=function(n, one, more){ return n+' '+(n===1?one:more); };
    var brief=[];
    if(states.length) brief.push(many(states.length,'section','sections')+' hidden or locked');
    if(off.length) brief.push(many(off.length,'game','games')+' off');
    if(bo.length) brief.push(many(bo.length,'QR code or poster','QR codes or posters')+' off');
    var full=notes.join(', ');
    if(st.page_mode==='hidden' || (st.page_mode==='locked' && !unlocked)){
      if(isAdmin){ unveil(); ribbon('Admin preview: the page is '+st.page_mode+' for visitors.'); }
      else { ribbon(''); drawVeil(st); }
    } else if(isAdmin && notes.length){
      unveil();
      if(preview) ribbon('Admin preview, everything shown: ' + brief.join(', ') + ' for visitors (marked on the page).',
                         { label:'Back to the visitor view', fn:function(){ setPreview(false); } }, full);
      else ribbon('Admin view, as visitors see it: ' + brief.join(', ') + '.',
                  { label:'Show the hidden parts', fn:function(){ setPreview(true); } }, full);
    } else { unveil(); ribbon(''); }
    applySections(states, preview);
    applyGames(off, preview);
    applyTour(st, off, preview);
    /* extra segments are gone from the booth controls, so none is drawn, whatever an old sheet still holds */
    drawDocs(cfg.documents);
    drawMedia(cfg, preview);
    realign();
  }
  window.__boothApply = apply;   /* the tests, and nothing else */

  function isAdminSession(){
    var t=null; try{ t=sessionStorage.getItem(ADMIN); }catch(e){}
    if(!t) return Promise.resolve(false);
    /* The booth session only counts while its owner is still logged in to the portal in this browser. Logged
       out there (in any tab), the page is a visitor's again and the leftover session is thrown away. */
    var who=''; try{ var s=JSON.parse(localStorage.getItem('fx.portal.auth')||'null'); who = s && s.access_token && s.user && s.user.email ? String(s.user.email).trim().toLowerCase() : ''; }catch(e){}
    if(!who){ try{ sessionStorage.removeItem(ADMIN); }catch(e){} return Promise.resolve(false); }
    /* preview is false for somebody whose areas do not include the page or
       its sections -- counter staff see the page as visitors do. A script
       from before roles does not send it, and everyone it knew was an admin. */
    return post({ action:'whoami', token:t }, 4000).then(function(j){ return !!(j && j.ok && j.preview !== false); }).catch(function(){ return false; });
  }

  /* ---- keeping up with the sheet while the page stays open --------------
     This used to be asked once, at load, and never again. A screen at the
     booth is open all day, so hiding a section or locking the games reached
     nobody already looking at it -- which is exactly the "it does not update
     until we clear the cache" the stand reported. The cache was never the
     problem; nothing was asking.

     apply() is already idempotent and already drops a config identical to the
     one it last saw, so asking again costs a request and changes nothing when
     nothing changed. */
  var POLL_MS = 180000;   /* 90s first; halved the script's load at Wan's ask */
  var adminFlag = false, lastAsk = 0;
  var gotLive = false, retries = 0, retryT = 0, RETRY_MS = [3000, 8000, 20000, 45000];
  function retrySoon(){
    if(gotLive || retries >= RETRY_MS.length) return;
    clearTimeout(retryT);
    /* spread by +-25%, so a crowd that all failed together does not all come back together */
    var wait = (window.__boothRetryMs || RETRY_MS)[retries++] || 45000;
    retryT = setTimeout(function(){ refresh(true); }, Math.round(wait * (0.75 + Math.random() * 0.5)));
  }

  function refresh(force){
    /* A hidden tab is a tab nobody is looking at: it gets the config when it
       comes back, not on a timer nobody can see the result of. */
    if(!force && document.visibilityState === 'hidden') return Promise.resolve();
    var now = Date.now();
    /* Coming back to a tab can fire visibilitychange, focus and pageshow
       together; without this they are three requests for one glance. force
       means somebody asked for this one by name -- the first load, or a test
       -- so it skips the floor as well as the visibility check. */
    if(!force && now - lastAsk < (window.__boothAskFloorMs || 15000)) return Promise.resolve();
    lastAsk = now;
    /* An Apps Script that has been idle takes a few seconds to wake. This used to
       give up at 2.5s, and a phone opening the page for the first time then had no
       settings at all -- every game and every poster showed -- until the next ask,
       three minutes on. Now it waits 10s, and until a first answer has arrived it
       asks again soon: 3s, 8s, 20s, 45s, then the ordinary rhythm. */
    return post({ action:'config' }, 10000).then(function(j){
      if(j && j.ok && j.settings){ gotLive=true; retries=0; remember(j); apply(j, adminFlag); }
      else retrySoon();
    }).catch(function(){ retrySoon(); /* offline: the cached copy stands meanwhile */
      /* A failed ask is not a reason to show what the admin hid: under a crowd the script answers with errors
         for a while, and the held parts stay held through the retries (the head script lets go after 8 s at the
         latest). Only a phone that is really offline has nothing to wait for. */
      if(!gotLive && !cached() && navigator.onLine === false) releaseWait();
    });
  }
  window.__boothRefresh = refresh;   /* the tests, and nothing else */

  function go(){
    var seen=cached();
    isAdminSession().then(function(admin){
      adminFlag = admin;
      if(seen) apply(seen, admin, true);
      return refresh(true);
    }).then(function(){
      /* setTimeout rather than setInterval, so the wait is read fresh each
         time round: a fixed interval is set once at boot and can then only be
         proved by reading the source, which is not the same as proving the
         page asks. */
      (function tick(){
        /* ...and the same for the steady rhythm: screens opened at the same moment drift apart */
        setTimeout(function(){ refresh(false); tick(); }, Math.round((window.__boothPollMs || POLL_MS) * (0.85 + Math.random() * 0.3)));
      })();
      /* the moments a change matters most: somebody has just looked back at
         the screen, or the network has just come back */
      ['visibilitychange','focus','pageshow','online'].forEach(function(ev){
        addEventListener(ev, function(){
          if(ev === 'visibilitychange' && document.visibilityState === 'hidden') return;
          refresh(false);
        });
      });
    });
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded', go); else go();
})();
}
