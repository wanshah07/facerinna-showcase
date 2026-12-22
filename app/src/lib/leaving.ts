/* The portal is logging out by itself (components/IdleGuard.tsx). The browser's "leave this page?" would hold the page, and what is
   on it, on the screen until somebody answers, so whatever asks about unsaved work before a page goes keeps quiet then. */
let going = false;
export const leaveNow = () => { going = true; location.reload(); };
export const leavingNow = () => going;
