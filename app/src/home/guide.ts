/* The staff guide behind the question mark.
   Moved as it was from the inline script of index.html (lines 7813-8011 of the page before the move) into the
   Vite + TypeScript build. Behaviour is unchanged; types are added file by file from here. */
// @ts-nocheck
/* Run by index.ts, in the page's order, once the editable sections are read (see index.ts). */
export default function run() {
/* ---- the guide behind the question mark -------------------------------
   Booth staff need the counter routine to hand; visitors have no business
   reading it. So the text is not in this file at all -- it lives in the
   booth script, which checks the admin session before it parts with a word.
   Everything below is plumbing: ask, and draw what comes back.

   Drawn with text nodes and createElement, never innerHTML. The blocks come
   from our own script, but a page that cannot be made to render markup from
   a network answer cannot be made to render markup from a network answer,
   whoever is answering. A *word in stars* comes out bold; that is the whole
   of the formatting.
   A test points this at its own server by setting window.__BOOTH_API first. */
(function(){
  var btn = document.getElementById('guideBtn');
  var modal = document.getElementById('guideModal');
  var body = document.getElementById('guideBody');
  if(!btn || !modal || !body) return;

  var API = (typeof window.__BOOTH_API === 'string') ? window.__BOOTH_API
    : 'https://script.google.com/macros/s/AKfycbyXD0qJ_aYCCowg8_U552PYiO5GXaq8hBGiLX1tQle0N7ELYUocBLGUPO-cwdEmy1C8/exec';
  var ADMIN = 'fx.admin.token';
  var el = function(tag, cls){ var n = document.createElement(tag); if(cls) n.className = cls; return n; };
  function token(){ try{ return sessionStorage.getItem(ADMIN) || ''; }catch(e){ return ''; } }

  /* One way out to the script, with a timeout, so a booth on a dead hall wifi
     says so rather than sitting on a spinner until somebody gives up. */
  function post(body){
    var ctl = ('AbortController' in window) ? new AbortController() : null;
    var timer = ctl && setTimeout(function(){ ctl.abort(); }, 20000);
    return fetch(API, { method:'POST', body:JSON.stringify(body),
                        signal: ctl ? ctl.signal : undefined })
      .then(function(r){ return r.json(); })
      .finally(function(){ if(timer) clearTimeout(timer); });
  }

  /* *stars* to <b>, without handing any string to the parser. The script is
     kept to plain ASCII so it pastes into the Apps Script editor whatever the
     clipboard does to it; the dash it writes as -- is drawn as one here. */
  function fill(node, s){
    String(s == null ? '' : s).replace(/ -- /g, ' \u2014 ').split('*').forEach(function(part, i){
      if(part === '') return;
      if(i % 2) node.appendChild(el('b')).appendChild(document.createTextNode(part));
      else node.appendChild(document.createTextNode(part));
    });
    return node;
  }
  function list(kind, items){
    var l = el(kind);
    (items || []).forEach(function(it){ fill(l.appendChild(el('li')), it); });
    return l;
  }
  function table(b){
    var wrap = el('div','g-tablewrap'), t = wrap.appendChild(el('table'));
    if(b.head && b.head.length){
      var tr = t.appendChild(el('thead')).appendChild(el('tr'));
      b.head.forEach(function(h){ fill(tr.appendChild(el('th')), h); });
    }
    var tb = t.appendChild(el('tbody'));
    (b.rows || []).forEach(function(row){
      var tr = tb.appendChild(el('tr'));
      (row || []).forEach(function(c){ fill(tr.appendChild(el('td')), c); });
    });
    return wrap;
  }
  function block(b){
    if(!b || typeof b !== 'object') return null;
    if(b.t === 'h')     return fill(el('h4'), b.s);
    if(b.t === 'p')     return fill(el('p'), b.s);
    if(b.t === 'note')  return fill(el('div','g-note'), b.s);
    if(b.t === 'ol')    return list('ol', b.items);
    if(b.t === 'ul')    return list('ul', b.items);
    if(b.t === 'table') return table(b);
    return null;
  }

  function clear(){ while(body.firstChild) body.removeChild(body.firstChild); }
  function note(text){ clear(); fill(body.appendChild(el('p')), text); }
  function gate(title, text, bad){
    clear();
    var box = body.appendChild(el('div','g-gate'));
    box.appendChild(el('h3')).appendChild(document.createTextNode(title));
    fill(box.appendChild(el('p', bad ? 'g-bad' : '')), text);
    var a = box.appendChild(el('a','btn btn-primary'));
    a.href = 'admin.html'; a.textContent = 'Open the admin';
  }

  /* The way in on a device that has never been signed in. The link route sends
     a sign-in to whichever browser opens the mail, which at a booth is rarely
     the browser the booth is running; a code is typed into the thing in front
     of you. It buys what the link buys, so this signs the device in to the
     booth admin generally, not to the guide alone. */
  function askForCode(){
    clear();
    var box = body.appendChild(el('div','g-gate'));
    box.appendChild(el('h3')).appendChild(document.createTextNode('Booth staff only'));
    fill(box.appendChild(el('p')),
      'This guide is for the people running the booth. Put in the address on the ' +
      'admin list and a six-digit code comes back \u2014 it works on *this* device, ' +
      'whichever device that is.');

    var f = box.appendChild(el('form','g-form'));
    var mail = f.appendChild(el('input','g-in')); mail.type='email'; mail.required=true;
    mail.placeholder='you@example.com'; mail.autocomplete='email';
    mail.setAttribute('aria-label','Your admin e-mail address');
    var digits = f.appendChild(el('input','g-in g-off')); digits.type='text';
    digits.inputMode='numeric'; digits.autocomplete='one-time-code'; digits.maxLength=6;
    digits.placeholder='000000'; digits.setAttribute('aria-label','The six-digit code');
    var go = f.appendChild(el('button','btn btn-primary')); go.type='submit';
    go.textContent='Send me a code';
    var say = box.appendChild(el('p','g-say'));

    var stage = 'email';
    function busy(on, label){ go.disabled = on; go.textContent = on ? 'One moment\u2026' : label; }
    function tell(msg, bad){ say.className = bad ? 'g-say g-bad' : 'g-say'; say.textContent = msg; }
    f.addEventListener('submit', function(e){
      e.preventDefault();
      var addr = mail.value.trim();
      if(stage === 'email'){
        busy(true);
        post({ action:'code', email:addr }).then(function(j){
          busy(false, 'Open the guide');
          if(!j || j.ok !== true) return tell((j && j.error) || 'That did not work. Try again.', true);
          stage = 'code';
          digits.classList.remove('g-off'); digits.focus();
          tell('If that address is on the admin list, a code is on its way. It lasts ten minutes.');
        }).catch(function(err){ busy(false, 'Send me a code');
          tell('Could not reach the booth script: ' + (err && err.message || err), true); });
        return;
      }
      busy(true);
      post({ action:'redeem', email:addr, code:digits.value }).then(function(j){
        busy(false, 'Open the guide');
        if(j && j.ok === true && j.token){
          try{ sessionStorage.setItem(ADMIN, j.token); }catch(e){}
          return ask();                      /* straight through to the guide */
        }
        var why = (j && j.reason) || '';
        tell(why === 'badcode'     ? 'That code is not right.' + (j && j.left ? ' ' + j.left + ' more ' + (j.left===1?'try':'tries') + '.' : '')
           : why === 'codeexpired' ? 'That code has run out. Ask for another.'
           : why === 'toomany'     ? 'Too many wrong tries. Ask for a new code.'
           : why === 'revoked'     ? 'That address is no longer on the admin list.'
           : why === 'nocode'      ? 'No code has been sent to that address yet.'
           : 'That did not work. Try again.', true);
        if(why === 'codeexpired' || why === 'toomany' || why === 'nocode'){
          stage='email'; digits.value=''; digits.classList.add('g-off'); go.textContent='Send me a code';
        }
      }).catch(function(err){ busy(false, 'Open the guide');
        tell('Could not reach the booth script: ' + (err && err.message || err), true); });
    });
    mail.focus();
  }
  function draw(j){
    clear();
    var top = body.appendChild(el('div','g-top'));
    top.appendChild(el('h3')).appendChild(document.createTextNode(j.title || 'Running the booth'));
    if(j.you) top.appendChild(el('p','g-who')).appendChild(document.createTextNode('Signed in as ' + j.you));
    (j.blocks || []).forEach(function(b){ var n = block(b); if(n) body.appendChild(n); });
  }

  var loaded = false, asking = false;
  function ask(){
    var t = token();
    if(!t) return askForCode();
    if(asking) return;
    asking = true;
    note('Checking this device…');
    post({ action:'admin.guide', token:t })
      .then(function(j){
        if(j && j.ok === true){ loaded = true; return draw(j); }
        var err = (j && j.error) || 'no answer';
        if(/signed out/i.test(err)){ try{ sessionStorage.removeItem(ADMIN); }catch(e){} return askForCode(); }
        gate('That did not work', err, true);
      })
      .catch(function(e){ gate('That did not work', 'Could not reach the booth script: ' + (e && e.message || e), true); })
      .finally(function(){ asking = false; });
  }

  function open_(){
    modal.classList.add('open');
    document.body.style.overflow = 'hidden';
    if(!loaded) ask();
    var x = modal.querySelector('.cclose'); if(x) x.focus();
  }
  function close(){
    modal.classList.remove('open');
    document.body.style.overflow = '';
    try{ btn.focus(); }catch(e){}
  }
  btn.addEventListener('click', open_);
  modal.querySelectorAll('[data-guide-close]').forEach(function(e){ e.addEventListener('click', close); });
  /* Capture, ahead of the deck's own Escape, the same way the ranking does. */
  addEventListener('keydown', function(e){
    if(e.key === 'Escape' && modal.classList.contains('open')){ e.stopPropagation(); close(); }
  }, true);

  window.__guide = { open: open_, close: close, ask: ask, loaded: function(){ return loaded; } };
})();
}
