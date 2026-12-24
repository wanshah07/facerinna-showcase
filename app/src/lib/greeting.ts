import { useEffect, useState } from 'react';
import { curLang, dateLocale, pick, z } from './i18n';

/** The hour in Malaysia, 0 to 23. */
export const hourHere = (d = new Date()) => Number(d.toLocaleString('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Kuala_Lumpur' }));
/** Good morning from five, afternoon from noon, evening from six. Malay has a word of its own for noon until two, and for the night from seven. */
export function wish(h: number): string {
  if (h >= 5 && h < 12) return pick(z('Good morning'), 'Selamat pagi');
  if (h >= 12 && h < 18) return pick(z('Good afternoon'), h < 14 ? 'Selamat tengah hari' : 'Selamat petang');
  return pick(z('Good evening'), h === 18 ? 'Selamat petang' : 'Selamat malam');
}
/** The wish of the hour with today's date after it; it follows the clock while the page stays open. */
export function useWish(): string {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const tick = () => setNow(new Date()); const t = setInterval(tick, 60000); document.addEventListener('visibilitychange', tick); return () => { clearInterval(t); document.removeEventListener('visibilitychange', tick); }; }, []);
  const day = now.toLocaleDateString(curLang() === 'en' ? 'en-GB' : dateLocale(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kuala_Lumpur' });
  return curLang() === 'zh' ? `${wish(hourHere(now))}。今天是${day}。` : curLang() === 'ms' ? `${wish(hourHere(now))}. Hari ini ${day}.` : `${wish(hourHere(now))}. Today is ${day}.`;
}
