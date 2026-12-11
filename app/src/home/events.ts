/* The events strip above The Range.
   Moved as it was from the inline script of index.html (lines 8665-8801 of the page before the move) into the
   Vite + TypeScript build. Behaviour is unchanged; types are added file by file from here. */
// @ts-nocheck
/* Run by index.ts, in the page's order, once the editable sections are read (see index.ts). */
export default function run() {
/* The events strip. The rows come from the same public sheet the Events page reads (the owner edits that sheet; a row
   with show = FALSE stays off here too). Only what is on now or still to come is shown, the first three, as short
   cards. The last good answer is kept on the device, so a screen with no signal still shows it. All text goes in
   with textContent: a cell is never read as HTML. */
(function(){
  var sec=document.getElementById('eventsNow'), grid=document.getElementById('evsGrid'), eyebrow=document.getElementById('evsEyebrow');
  if(!sec || !grid) return;
  var SHEET='1fZ5fj_1q1ABjXSEkGjnj8A8_55nnTq_nq4rgO7LZ5K8', GID='321239974', KEY='fx.events.strip', MAX=3, DAY=86400000, WEEK=7*DAY;
  var MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  function parseCSV(text){
    var rows=[], row=[], cur='', q=false, i=0;
    text=text.replace(/\r\n/g,'\n').replace(/\r/g,'\n');
    for(; i<text.length; i++){
      var c=text[i];
      if(q){ if(c==='"'){ if(text[i+1]==='"'){ cur+='"'; i++; } else q=false; } else cur+=c; }
      else if(c==='"') q=true;
      else if(c===','){ row.push(cur); cur=''; }
      else if(c==='\n'){ row.push(cur); rows.push(row); row=[]; cur=''; }
      else cur+=c;
    }
    if(cur.length || row.length){ row.push(cur); rows.push(row); }
    return rows.filter(function(r){ return r.some(function(c){ return String(c).trim()!==''; }); });
  }
  function objects(rows){
    if(!rows.length) return [];
    var head=rows[0].map(function(h){ return String(h).trim().toLowerCase().replace(/\s+/g,'_'); });
    return rows.slice(1).map(function(r){ var o={}; head.forEach(function(h,i){ o[h]=(r[i]==null?'':String(r[i]).trim()); }); return o; });
  }
  function parseDate(s){
    s=String(s||'').trim(); if(!s) return null;
    var mk=function(y,mo,da){ var d=new Date(y,mo-1,da); return (isNaN(d.getTime()) || d.getMonth()!==mo-1) ? null : d; };
    var m=/^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s); if(m) return mk(+m[1],+m[2],+m[3]);
    var g=/^Date\((\d{4}),(\d{1,2}),(\d{1,2})/.exec(s); if(g) return mk(+g[1],+g[2]+1,+g[3]);
    var q=/^(\d{1,2})[\/.](\d{1,2})[\/.](\d{4})$/.exec(s);
    if(q){ var a=+q[1], b=+q[2], y=+q[3]; if(a>12 && b<=12) return mk(y,b,a); if(b>12 && a<=12) return mk(y,a,b); }
    return null;
  }
  function midnight(d){ return new Date(d.getFullYear(),d.getMonth(),d.getDate()); }
  function jsonp(ms){
    return new Promise(function(resolve,reject){
      var cb='__evs_cb_'+Date.now(), el=document.createElement('script'), done=false;
      function clean(){ clearTimeout(t); try{ delete window[cb]; }catch(e){ window[cb]=undefined; } if(el.parentNode) el.parentNode.removeChild(el); }
      var t=setTimeout(function(){ if(!done){ done=true; clean(); reject(new Error('timeout')); } }, ms||12000);
      window[cb]=function(p){
        if(done) return; done=true; clean();
        try{
          if(!p || !p.table) throw new Error('malformed');
          var cell=function(c){
            if(c==null || c.v==null) return '';
            if(typeof c.v==='string'){ var d=/^Date\((\d{4}),(\d{1,2}),(\d{1,2})/.exec(c.v); if(d){ var pad=function(n){ return (n<10?'0':'')+n; }; return d[1]+'-'+pad(+d[2]+1)+'-'+pad(+d[3]); } return c.v; }
            return c.f!=null ? String(c.f) : String(c.v);
          };
          var out=[(p.table.cols||[]).map(function(c){ return (c.label||'').trim(); })];
          (p.table.rows||[]).forEach(function(r){ out.push((r.c||[]).map(cell)); });
          resolve(out);
        }catch(e){ reject(e); }
      };
      el.onerror=function(){ if(!done){ done=true; clean(); reject(new Error('blocked')); } };
      el.src='https://docs.google.com/spreadsheets/d/'+SHEET+'/gviz/tq?tqx=out:json;responseHandler:'+cb+'&gid='+GID+'&cacheBust='+Date.now();
      document.head.appendChild(el);
    });
  }
  function csv(){
    return fetch('https://docs.google.com/spreadsheets/d/'+SHEET+'/export?format=csv&gid='+GID+'&cacheBust='+Date.now(), {cache:'no-store'})
      .then(function(r){ if(!r.ok) throw new Error('HTTP '+r.status); return r.text(); }).then(parseCSV);
  }
  /* what to show: on now first, then the soonest to come; finished and hidden rows are left out */
  function pick(list){
    var today=midnight(new Date()), out=[];
    list.forEach(function(e){
      if(!e || !e.event || /^false$/i.test(String(e.show||'TRUE'))) return;
      var a=parseDate(e.start_date), b=parseDate(e.end_date)||a;
      if(!a) return; if(b<a) b=a;
      if(today>b) return;
      out.push({ e:e, a:a, b:b, live:today>=a, days:Math.round((a-today)/DAY) });
    });
    out.sort(function(x,y){ return x.live!==y.live ? (x.live?-1:1) : x.a-y.a; });
    return out.slice(0,MAX);
  }
  function span(a,b){
    if(!b || a.getTime()===b.getTime()) return a.getDate()+' '+MON[a.getMonth()];
    return a.getMonth()===b.getMonth() ? a.getDate()+' – '+b.getDate()+' '+MON[b.getMonth()]
                                       : a.getDate()+' '+MON[a.getMonth()]+' – '+b.getDate()+' '+MON[b.getMonth()];
  }
  function el(tag, cls, text){ var n=document.createElement(tag); if(cls) n.className=cls; if(text!=null) n.textContent=text; return n; }
  function draw(list){
    var shown=pick(list); grid.textContent='';
    shown.forEach(function(x){
      var card=el('a','evs-card'); card.href='events/';
      var date=el('div','evs-date'); date.appendChild(el('b',null,String(x.a.getDate()))); date.appendChild(el('span',null,MON[x.a.getMonth()]));
      var body=el('div','evs-body');
      body.appendChild(el('div','evs-title',x.e.event));
      var where=[span(x.a,x.b), x.e.location].filter(Boolean).join(' · ');
      body.appendChild(el('div','evs-where',where));
      var label=x.live ? 'Happening now' : x.days===0 ? 'Today' : x.days===1 ? 'Tomorrow' : x.days<=14 ? 'In '+x.days+' days' : 'Upcoming';
      body.appendChild(el('span','evs-chip'+(x.live?' live':''),label));
      card.appendChild(date); card.appendChild(body); card.appendChild(el('span','evs-go','›'));
      grid.appendChild(card);
    });
    var live=shown.filter(function(x){ return x.live; }).length;
    eyebrow.textContent = !shown.length ? 'Coming up' : live===shown.length ? 'Happening now' : live ? 'Events' : 'Coming up';
    var was=sec.hidden; sec.hidden=!shown.length;
    /* the page below has just moved: a header link tapped a moment ago is landed on again */
    if(was && !sec.hidden){
      var t=window.__navTarget; if(t && Date.now()-t.at<12000){ var te=null; try{ te=document.querySelector(t.id); }catch(e){}
        if(te && te.offsetHeight) setTimeout(function(){ var off=te.getBoundingClientRect().top-72; if(Math.abs(off)>2) scrollTo({top:Math.max(0,scrollY+off),behavior:'instant'}); },60); }
    }
  }
  function saved(){ try{ var c=JSON.parse(localStorage.getItem(KEY)||'null'); return c && c.rows && Date.now()-c.at<WEEK ? c.rows : null; }catch(e){ return null; } }
  function load(){
    csv().catch(function(){ return jsonp(12000); }).then(function(rows){
      var list=objects(rows);
      if(!list.length) return;
      try{ localStorage.setItem(KEY, JSON.stringify({at:Date.now(), rows:list})); }catch(e){}
      draw(list);
    }).catch(function(){ /* unreachable: whatever was last seen stays */ });
  }
  var have=saved(); if(have) draw(have);
  /* the spotlight glow: one listener for the page, at most one update a frame, three cards to place it on */
  if(window.matchMedia && !matchMedia('(prefers-reduced-motion: reduce)').matches){
    var px=0, py=0, raf=0;
    var paint=function(){ raf=0;
      if(sec.hidden || !grid.firstChild) return;
      var g=grid.getBoundingClientRect(); if(g.bottom<-200 || g.top>innerHeight+200) return;
      grid.classList.add('glow');
      [].forEach.call(grid.children, function(c){ var r=c.getBoundingClientRect();
        c.style.setProperty('--mx',(px-r.left).toFixed(1)+'px'); c.style.setProperty('--my',(py-r.top).toFixed(1)+'px');
        c.style.setProperty('--hue',(198+Math.max(0,Math.min(1,px/innerWidth))*44).toFixed(0)); });
    };
    var move=function(e){ px=e.clientX; py=e.clientY; if(!raf) raf=requestAnimationFrame(paint); };
    document.addEventListener('pointermove', move, {passive:true});
    document.addEventListener('pointerdown', move, {passive:true});
  }
  if(document.readyState==='complete') load(); else addEventListener('load', load);
})();
}
