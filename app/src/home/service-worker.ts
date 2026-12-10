/* Registers the service worker and reloads onto a new version once the page is idle.
   Moved as it was from the inline script of index.html (lines 7748-7812 of the page before the move) into the
   Vite + TypeScript build. Behaviour is unchanged; types are added file by file from here. */
// @ts-nocheck
/* Run by index.ts, in the page's order, once the editable sections are read (see index.ts). */
export default function run() {
/* Registered from every page rather than only the home page: a visitor can
   arrive on any of them straight from a QR code, and whichever they land on
   is the one that has to work when the hall wifi does not. Registering more
   than once is a no-op. Failure is swallowed -- an unsupported browser or a
   file:// preview should lose the offline copy, not the page. */
/* Registering is not enough on a screen that never navigates: the browser
   only looks for a new worker when a page loads, so a booth display left on
   since Monday would still be showing Monday's page. It asks every half hour
   instead, and when the worker says a new version has taken over it reloads
   -- but only once the screen is idle, or hidden, and nothing is open on top
   of it. A page that reloaded mid-scroll, mid-game or mid-passcode would look
   like a fault, and a visitor would be right to think so. */
if ('serviceWorker' in navigator) addEventListener('load', function(){
  /* updateViaCache:'none' so a check for a new worker is answered by the
     server and not by the browser's own stored copy of sw.js. Without it the
     page can ask, be told from cache that nothing has changed, and sit on an
     old edition for as long as that copy is considered fresh -- which is the
     "clear your cache" this whole block exists to make unnecessary. */
  navigator.serviceWorker.register('/sw.js', {updateViaCache:'none'}).then(function(reg){
    /* A check is one conditional request. On a timer alone a booth screen can
       be half an hour behind; the moment that matters is when somebody comes
       back to it -- unlocked the tablet, returned to the tab, the wifi came
       back -- so ask then too, at most once a minute however many of those
       arrive at once. */
    var last = 0, CHECK_MS = 60000;
    function look(){
      if(Date.now() - last < (window.__fxCheckMs || CHECK_MS)) return;
      last = Date.now();
      try{ reg.update(); }catch(e){}
    }
    window.__fxCheckNow = look;                /* the test drives this directly */
    setInterval(look, 30*60*1000);
    addEventListener('focus', look);
    addEventListener('online', look);
    addEventListener('pageshow', look);
    addEventListener('visibilitychange', function(){
      if(document.visibilityState === 'visible') look();
    });
  }).catch(function(){});

  var touched = Date.now(), going = false;
  ['pointerdown','keydown','scroll','touchstart','wheel'].forEach(function(ev){
    addEventListener(ev, function(){ touched = Date.now(); }, {passive:true});
  });
  /* How long the screen must go untouched before a reload is allowed. Named
     so a test can shorten it and exercise this exact code rather than a copy
     of it; the default is what ships, and a test asserts that too. */
  var IDLE_MS = 60000;
  function busy(){
    if(Date.now() - touched < (window.__fxIdleMs || IDLE_MS)) return true;   /* a hand on it */
    return !!document.querySelector('#segModal, #boothVeil, .booth-lock, .cmodal.open')
        || !!document.querySelector('.bookmodal:not([hidden])');
  }
  function whenIdle(){
    if(going) return;
    if(document.visibilityState === 'hidden' || !busy()){ going = true; location.reload(); return; }
    setTimeout(whenIdle, 15000);
  }
  window.__fxReloadWhenIdle = whenIdle;      /* the test drives this directly */
  navigator.serviceWorker.addEventListener('message', function(e){
    if(e.data && e.data.type === 'fx-updated') whenIdle();
  });
});
}
