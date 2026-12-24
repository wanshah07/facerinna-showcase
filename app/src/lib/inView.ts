/** A form that closes leaves a phone looking at whatever came after it. This brings its card, or what was said about it, back into
    view; what is in view already does not move. With `read` the keyboard and a screen reader go there too (the element carries tabIndex -1). */
export function bring(e: Element | null | undefined, read = false): void {
  if (!e) return; if (read) (e as HTMLElement).focus({ preventScroll: true }); e.scrollIntoView({ block: e.clientHeight > innerHeight * 0.6 ? 'start' : 'nearest' });   // a long one from its beginning
}
