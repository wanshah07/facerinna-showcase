/* Extra resize events after the screen turns.
   Moved as it was from the inline script of index.html (lines 7732-7747 of the page before the move) into the
   Vite + TypeScript build. Behaviour is unchanged; types are added file by file from here. */
// @ts-nocheck
/* Run by index.ts, in the page's order, once the editable sections are read (see index.ts). */
export default function run() {
/* A rotation is not one event, and the first one lies. The browser fires
   resize while it is still moving its own furniture -- the address bar
   changes height a beat after the turn -- and some Android browsers fire
   orientationchange without a resize at all. Everything on this page that
   cares about its size already re-measures on resize, so the cheapest
   correct thing is to ask them again once the dust has settled. Running
   three times costs nothing when the first answer was right: each handler
   simply computes the same numbers again. */
addEventListener('orientationchange', function(){
  var again = function(){ dispatchEvent(new Event('resize')); };
  again();
  setTimeout(again, 120);
  setTimeout(again, 400);
});
}
