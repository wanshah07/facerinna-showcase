/* The portal sign-in, for the booth pages (admin.html, scan.html). They are on the same site as the portal, so
   the sign-in the portal keeps in this browser is theirs to read. fxPortalSignin() answers with it, renewing it
   first when it has run out, or with null when nobody is logged in to the portal here. The booth script then
   checks it with the portal itself; this file decides nothing. */
(function () {
  "use strict";
  var DB = (typeof window.__PORTAL_DB === 'string') ? window.__PORTAL_DB : 'https://hjnqcunyjfnpnunkiacw.supabase.co';
  var KEY = 'sb_publishable_-54D0iRJs5X7LtEgDHM8sw_UARijlyf';   /* the public key the portal page itself carries */
  var SLOT = 'fx.portal.auth';
  /* Whose portal sign-in this browser holds ('' when nobody's). The booth pages use it to drop a booth session
     that was opened by somebody else in this tab. */
  window.fxPortalEmail = function () {
    try { var s = JSON.parse(localStorage.getItem(SLOT) || 'null'); return s && s.access_token && s.user && s.user.email ? String(s.user.email).trim().toLowerCase() : ''; }
    catch (e) { return ''; }
  };
  window.fxPortalSignin = function () {
    var s = null;
    try { s = JSON.parse(localStorage.getItem(SLOT) || 'null'); } catch (e) { s = null; }
    if (!s || !s.access_token) return Promise.resolve(null);
    if ((Number(s.expires_at) || 0) * 1000 > Date.now() + 60000) return Promise.resolve(String(s.access_token));
    if (!s.refresh_token) return Promise.resolve(null);
    return fetch(DB + '/auth/v1/token?grant_type=refresh_token', { method: 'POST',
        headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: s.refresh_token }) })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (n) {
        if (!n || !n.access_token) return null;
        if (!n.expires_at) n.expires_at = Math.floor(Date.now() / 1000) + (Number(n.expires_in) || 3600);
        try { localStorage.setItem(SLOT, JSON.stringify(n)); } catch (e) {}
        return String(n.access_token);
      }).catch(function () { return null; });
  };
})();
