/* Two parts of a page that need the same thing at the same moment ask the database once. Only for reading, and only while the first
   question is still on its way: nothing is kept afterwards, and anything that writes ends the sharing at once, so a list read after a
   save is always the list after the save. A question that can be cancelled is never shared. */
const READS = /\/rest\/v1\/rpc\/(fx_staff_directory|fx_doctor_patients|fx_doctor_cards|fx_doctor_sync|fx_my_enrolments|fx_study_cards)$/;
const HEADS = ['authorization', 'accept', 'prefer', 'range', 'accept-profile'];
const going = new Map<string, Promise<Response>>();
export function oneAsk(real: typeof fetch): typeof fetch {
  return (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url; const how = (init?.method ?? 'GET').toUpperCase();
    if (!url.includes('/rest/v1/') || typeof input === 'object' && !(input instanceof URL)) return real(input, init);
    const read = how === 'GET' || how === 'HEAD' || (how === 'POST' && READS.test(url.split('?')[0]) && (init?.body == null || typeof init.body === 'string'));
    if (!read) { going.clear(); return real(input, init).finally(() => going.clear()); }
    if (init?.signal) return real(input, init);
    const h = new Headers(init?.headers); const key = [how, url, init?.body ?? '', ...HEADS.map(n => h.get(n) ?? '')].join('\n');
    let p = going.get(key);
    if (!p) { p = real(input, init); going.set(key, p); const done = () => { if (going.get(key) === p) going.delete(key); }; p.then(done, done); }
    return p.then(r => r.clone());   // each reader gets a copy of its own: an answer can be read once
  };
}
