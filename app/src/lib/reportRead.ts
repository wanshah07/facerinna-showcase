/* Turns an uploaded test report into what the AI reader is sent: the report's own text, and, for a scanned
   report with no text in it, pictures of its first pages. All of it happens in this browser; the file itself
   is never stored anywhere. The PDF reader is only fetched when a PDF is actually chosen. */
const MAX_PAGES_TEXT = 40, MAX_PAGES_PICS = 6, MAX_TEXT = 80000, MAX_FILE = 25 * 1024 * 1024;
export type Readable = { name: string; text: string; images: string[]; pages: number };

const b64 = (dataUrl: string) => dataUrl.slice(dataUrl.indexOf(',') + 1);
async function shrink(src: CanvasImageSource, w: number, h: number): Promise<string> {
  const k = Math.min(1, 1500 / Math.max(w, h)); const c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
  const g = c.getContext('2d'); if (!g) throw new Error('This browser cannot prepare the picture.');
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(src, 0, 0, c.width, c.height);
  return b64(c.toDataURL('image/jpeg', 0.72));
}

export async function readReport(file: File): Promise<Readable> {
  if (file.size > MAX_FILE) throw new Error('The file is over 25 MB.');
  if (/^image\/(jpeg|png|webp)$/.test(file.type)) {
    const bmp = await createImageBitmap(file);
    return { name: file.name, text: '', images: [await shrink(bmp, bmp.width, bmp.height)], pages: 1 };
  }
  if (file.type !== 'application/pdf') throw new Error('A PDF, or a JPEG or PNG picture of the report, please.');
  const pdfjs = await import('pdfjs-dist');
  /* the reader's worker, bundled as an ordinary script so any host serves it with the right type */
  if (!pdfjs.GlobalWorkerOptions.workerPort) pdfjs.GlobalWorkerOptions.workerPort = new (await import('pdfjs-dist/build/pdf.worker.min.mjs?worker')).default();
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  let text = '';
  for (let i = 1; i <= Math.min(doc.numPages, MAX_PAGES_TEXT) && text.length < MAX_TEXT; i++) {
    const page = await doc.getPage(i); const tc = await page.getTextContent();
    text += `\n[page ${i}]\n` + tc.items.map(it => ('str' in it ? it.str + (it.hasEOL ? '\n' : ' ') : '')).join('');
  }
  const images: string[] = [];
  /* hardly any text: a scan. Its first pages go as pictures instead. */
  if (text.replace(/\[page \d+\]|\s/g, '').length < 200) {
    for (let i = 1; i <= Math.min(doc.numPages, MAX_PAGES_PICS); i++) {
      const page = await doc.getPage(i); const vp = page.getViewport({ scale: 1.6 });
      const c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height;
      const g = c.getContext('2d'); if (!g) break;
      await page.render({ canvasContext: g, viewport: vp }).promise;
      images.push(await shrink(c, c.width, c.height));
    }
    text = '';
  }
  return { name: file.name, text: text.slice(0, MAX_TEXT), images, pages: doc.numPages };
}
