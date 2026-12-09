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
