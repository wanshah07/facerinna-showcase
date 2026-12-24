/* What of the booth's settings goes into the published page (booth-seed.mjs): only what hides a part, and only plain names. */
const id = v => (/^[A-Za-z0-9_-]{1,60}$/.test(String(v)) ? String(v) : null);
export function seedOf(j) {
  if (!j || j.ok !== true || !j.settings || !Array.isArray(j.section_states)) return null;
  return { settings: { page_mode: 'open', welcome: j.settings.welcome === 'hide' ? 'hide' : 'show', games_off: String(j.settings.games_off || '').split(',').map(x => id(x.trim())).filter(Boolean).join(',') },
    section_states: j.section_states.filter(x => x && x.mode === 'hidden' && id(x.id)).map(x => ({ id: id(x.id), label: '', mode: 'hidden', message: '' })), builtin_off: (Array.isArray(j.builtin_off) ? j.builtin_off : []).map(id).filter(Boolean),
    media: [], documents: [], segments: [], gift_needs: {} };
}
