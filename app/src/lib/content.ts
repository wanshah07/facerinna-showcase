import { useEffect, useState } from 'react';
import { supabase } from './supabase';
import type { Lang } from './i18n';

export interface Controller { name: string; address: string; contact: string }
/** `shown` is the language of the wording actually on screen, which is what the record keeps. Chinese has a notice
    only once an approved one is pasted under Admin > Content (pdpa.notice_zh); until then a person reading the
    portal in Chinese is shown the English notice, told so, and signs the English one. */
export interface Pdpa { version: string; notice: string; controller: Controller; ready: boolean; shown: 'en' | 'ms' | 'zh'; fallback: boolean }
/** One line, in Chinese, above a legal text that is shown in English because no approved Chinese wording exists. */
export const ZH_LEGAL_NOTE = '此内容的正式版本为英文。目前尚无经核准的中文版本，因此以下显示英文原文，您的同意将以英文版本记录。';

/** The notice exactly as the patient will sign it: the same substitution the server makes in fx_enrol(). */
export function fillNotice(text: string, c: Controller) {
  return text.replace(/\{name\}/g, c.name).replace(/\{address\}/g, c.address).replace(/\{contact\}/g, c.contact);
}
export async function getContent(keys: string[]): Promise<Record<string, unknown>> {
  const { data, error } = await supabase.from('fx_content').select('key,value').in('key', keys);
  if (error) throw error;
  return Object.fromEntries((data ?? []).map(r => [r.key as string, r.value as unknown]));
}
export function usePdpa(lang: Lang) {
  const [pdpa, setPdpa] = useState<Pdpa | null>(null); const [error, setError] = useState('');
  useEffect(() => {
    let alive = true;
    getContent(['pdpa.version', 'pdpa.controller', `pdpa.notice_${lang}`, ...(lang === 'zh' ? ['pdpa.notice_en'] : [])]).then(c => {
      if (!alive) return;
      const controller = { name: '', address: '', contact: '', ...((c['pdpa.controller'] as Partial<Controller>) ?? {}) };
      const own = String(c[`pdpa.notice_${lang}`] ?? ''); const fallback = lang === 'zh' && !own.trim();
      const raw = fallback ? String(c['pdpa.notice_en'] ?? '') : own;
      setPdpa({ version: String(c['pdpa.version'] ?? ''), controller, notice: fillNotice(raw, controller), shown: fallback ? 'en' : lang, fallback,
        ready: Boolean(raw && controller.name.trim() && controller.address.trim() && controller.contact.trim()) });
    }).catch(e => alive && setError(String(e?.message ?? e)));
    return () => { alive = false; };
  }, [lang]);
  return { pdpa, error };
}

/** The two optional consents (testimonial; photos and video for social media): each has its own wording and its
    own version, edited under Admin > Content. A consent with no wording or no version is not offered. */
export type ConsentKind = 'testimonial' | 'media';
export interface ConsentText { text: string; version: string; ready: boolean; /** shown in English because there is no approved Chinese wording */ fallback: boolean }
export const CONSENT_KINDS: ConsentKind[] = ['testimonial', 'media'];
export function useConsentTexts(lang: Lang): Record<ConsentKind, ConsentText> | null {
  const [c, setC] = useState<Record<ConsentKind, ConsentText> | null>(null);
  useEffect(() => {
    let alive = true;
    const none = { text: '', version: '', ready: false, fallback: false };
    getContent(CONSENT_KINDS.flatMap(k => [`consent.${k}_version`, `consent.${k}_en`, `consent.${k}_ms`, `consent.${k}_zh`])).then(v => {
      if (!alive) return;
      const one = (k: ConsentKind): ConsentText => {
        const own = String(v[`consent.${k}_${lang}`] ?? '').trim();
        const text = own || String(v[`consent.${k}_en`] ?? '').trim(); const version = String(v[`consent.${k}_version`] ?? '').trim();
        return { text, version, ready: Boolean(text && version && String(v[`consent.${k}_en`] ?? '').trim()), fallback: lang === 'zh' && !own && !!text };
      };
      setC({ testimonial: one('testimonial'), media: one('media') });
    }).catch(() => alive && setC({ testimonial: none, media: none }));
    return () => { alive = false; };
  }, [lang]);
  return c;
}
