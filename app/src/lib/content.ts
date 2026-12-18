import { useEffect, useState } from 'react';
import { supabase } from './supabase';

export interface Controller { name: string; address: string; contact: string }
export interface Pdpa { version: string; notice: string; controller: Controller; ready: boolean }

/** The notice exactly as the patient will sign it: the same substitution the server makes in fx_enrol(). */
export function fillNotice(text: string, c: Controller) {
  return text.replace(/\{name\}/g, c.name).replace(/\{address\}/g, c.address).replace(/\{contact\}/g, c.contact);
}
export async function getContent(keys: string[]): Promise<Record<string, unknown>> {
  const { data, error } = await supabase.from('fx_content').select('key,value').in('key', keys);
  if (error) throw error;
  return Object.fromEntries((data ?? []).map(r => [r.key as string, r.value as unknown]));
}
export function usePdpa(lang: 'en' | 'ms') {
  const [pdpa, setPdpa] = useState<Pdpa | null>(null); const [error, setError] = useState('');
  useEffect(() => {
    let alive = true;
    getContent(['pdpa.version', 'pdpa.controller', `pdpa.notice_${lang}`]).then(c => {
      if (!alive) return;
      const controller = { name: '', address: '', contact: '', ...((c['pdpa.controller'] as Partial<Controller>) ?? {}) };
      const raw = String(c[`pdpa.notice_${lang}`] ?? '');
      setPdpa({ version: String(c['pdpa.version'] ?? ''), controller, notice: fillNotice(raw, controller),
        ready: Boolean(raw && controller.name.trim() && controller.address.trim() && controller.contact.trim()) });
    }).catch(e => alive && setError(String(e?.message ?? e)));
    return () => { alive = false; };
  }, [lang]);
  return { pdpa, error };
}

/** The two optional consents (testimonial; photos and video for social media): each has its own wording and its
    own version, edited under Admin > Content. A consent with no wording or no version is not offered. */
export type ConsentKind = 'testimonial' | 'media';
export interface ConsentText { text: string; version: string; ready: boolean }
export const CONSENT_KINDS: ConsentKind[] = ['testimonial', 'media'];
export function useConsentTexts(lang: 'en' | 'ms'): Record<ConsentKind, ConsentText> | null {
  const [c, setC] = useState<Record<ConsentKind, ConsentText> | null>(null);
  useEffect(() => {
    let alive = true;
    const none = { text: '', version: '', ready: false };
    getContent(CONSENT_KINDS.flatMap(k => [`consent.${k}_version`, `consent.${k}_en`, `consent.${k}_ms`])).then(v => {
      if (!alive) return;
      const one = (k: ConsentKind): ConsentText => {
        const text = String(v[`consent.${k}_${lang}`] || v[`consent.${k}_en`] || '').trim(); const version = String(v[`consent.${k}_version`] ?? '').trim();
        return { text, version, ready: Boolean(text && version && String(v[`consent.${k}_en`] ?? '').trim()) };
      };
      setC({ testimonial: one('testimonial'), media: one('media') });
    }).catch(() => alive && setC({ testimonial: none, media: none }));
    return () => { alive = false; };
  }, [lang]);
  return c;
}
