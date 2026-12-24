/* The walk round the portal (components/PortalTour.tsx) is started from wherever it is offered. */
export const TOUR = 'fx-tour';
export const startTour = () => { window.dispatchEvent(new Event(TOUR)); };
