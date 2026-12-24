/* A participant's ticket keeps everything but the visits behind buttons. Something elsewhere on the page that leads to one of those
   parts (the photograph of a visit, "See your optional permissions") opens it by name. */
export type TicketPart = 'product' | 'clinic' | 'note' | 'photos' | 'gifts' | 'data' | 'stop';
const EVENT = 'fx-ticket-part';
export interface PartAsked { enrolment: string; part: TicketPart; /** what to bring into view inside it; else the part itself */ at?: string }
export const openPart = (enrolment: string, part: TicketPart, at?: string): void => { window.dispatchEvent(new CustomEvent<PartAsked>(EVENT, { detail: { enrolment, part, at } })); };
export function onPart(f: (a: PartAsked) => void): () => void { const g = (e: Event) => f((e as CustomEvent<PartAsked>).detail); window.addEventListener(EVENT, g); return () => window.removeEventListener(EVENT, g); }
