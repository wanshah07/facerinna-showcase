/* The shades of one product: one card on the page, and every shade in the sheet that opens from it. A shade is a name and a pack picture, kept
   with its product in the portal (Main page > Full range series > the product > Shades). A product of one colour has none, and its sheet is as
   it always was. */
export interface Shade { name: string; img: string }
interface HasShades { img?: string; shades?: unknown }

/** The shades worth showing: named, with a picture, not switched off. Fewer than two is no choice, so it is none. */
export function shadesOf(p: HasShades | null | undefined): Shade[] {
  const rows = Array.isArray(p?.shades) ? (p.shades as Record<string, unknown>[]) : [];
  const ok = rows.filter(r => r && r.off !== true && typeof r.name === 'string' && r.name.trim() && typeof r.img === 'string' && /^(https:\/\/|[\w-]+[\w./-]*$)/.test(r.img)).map(r => ({ name: String(r.name).trim(), img: String(r.img) }));
  return ok.length > 1 ? ok : [];
}

/** Puts the shades under the head of an open product sheet. Pressing one shows its pack in the picture above, which still opens to be looked
    at closely. Words are set as text, never as markup. */
export function showShades(sheet: HTMLElement, product: HasShades & { name: string }): void {
  const list = shadesOf(product), head = sheet.querySelector('.chead'), big = head?.querySelector<HTMLImageElement>('.cimg-zoom img'); if (!list.length || !head || !big) return;
  const box = document.createElement('div'); box.className = 'shades'; box.setAttribute('role', 'group'); box.setAttribute('aria-label', 'Shades');
  const title = document.createElement('div'); title.className = 'eyebrow'; title.textContent = 'Shades';
  const row = document.createElement('div'); row.className = 'shade-row'; box.append(title, row);
  const buttons = list.map(s => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'shade';
    const pic = document.createElement('img'); pic.src = s.img; pic.alt = ''; pic.decoding = 'async';
    const word = document.createElement('span'); word.textContent = s.name; b.append(pic, word); b.addEventListener('click', () => pick(s)); row.append(b); return b;
  });
  const pick = (s: Shade) => { big.src = s.img; big.alt = `${product.name}, ${s.name}`; buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(list[i] === s))); };
  head.after(box); pick(list.find(s => s.img === product.img) ?? list[0]);
}
