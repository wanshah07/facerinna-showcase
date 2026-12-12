/* The booth script's address, the same one the main page and the booth pages use. The portal asks it for one
   thing only: to mail the team when a participant says they may stop (it can send mail; the database cannot). */
export const BOOTH_API: string = (typeof (window as { __BOOTH_API?: unknown }).__BOOTH_API === 'string')
  ? (window as { __BOOTH_API?: string }).__BOOTH_API as string
  : 'https://script.google.com/macros/s/AKfycbyXD0qJ_aYCCowg8_U552PYiO5GXaq8hBGiLX1tQle0N7ELYUocBLGUPO-cwdEmy1C8/exec';
