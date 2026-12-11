import { supabase } from './supabase';

/* A profile photo chosen on the sign up form. Nobody is logged in yet at that point, so the picture cannot be
   stored: it is made small and kept in this browser, and put in place the first time that person logs in here. */
const SLOT = 'fx.pending.avatar';

/** A square JPEG, 256 pixels, from whatever picture was chosen. Small enough to wait in the browser. */
export async function shrinkPhoto(file: File): Promise<string> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error('type');
  const bmp = await createImageBitmap(file);
  const side = Math.min(bmp.width, bmp.height), c = document.createElement('canvas');
  c.width = c.height = 256;
  c.getContext('2d')!.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, 256, 256);
  bmp.close();
  return c.toDataURL('image/jpeg', 0.86);
}
export function stashPhoto(email: string, dataUrl: string) {
  try { localStorage.setItem(SLOT, JSON.stringify({ email: email.trim().toLowerCase(), dataUrl })); } catch { /* private window: the built-in avatar stays */ }
}
export function dropPhoto() { try { localStorage.removeItem(SLOT); } catch { /* nothing kept */ } }

/** Called once a profile is loaded. True when a waiting photo was put in place. */
export async function placeWaitingPhoto(userId: string, email: string | null | undefined): Promise<boolean> {
  let w: { email?: string; dataUrl?: string } | null = null;
  try { w = JSON.parse(localStorage.getItem(SLOT) || 'null'); } catch { w = null; }
  if (!w?.dataUrl || !email || w.email !== email.trim().toLowerCase() || !/^data:image\/jpeg;base64,/.test(w.dataUrl)) return false;
  dropPhoto();   // one try: a failure must not repeat on every page load
  try {
    const blob = await (await fetch(w.dataUrl)).blob();
    const path = `${userId}/${Date.now().toString(36)}.jpg`;
    const up = await supabase.storage.from('fx-avatars').upload(path, blob, { contentType: 'image/jpeg', upsert: false });
    if (up.error) return false;
    const { error } = await supabase.from('fx_profiles').update({ avatar: supabase.storage.from('fx-avatars').getPublicUrl(path).data.publicUrl }).eq('id', userId);
    return !error;
  } catch { return false; }
}
