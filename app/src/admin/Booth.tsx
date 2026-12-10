import { ExternalLink } from 'lucide-react';

/** The booth controls (games and gifts, sections of the main page, QR codes and posters, tournament,
    visitors, documents) inside the admin. They are the same screens as before, shown here in place; they
    still ask for their own sign-in until the booth script is taught to accept this one. */
export default function Booth() {
  return (
    <div className="grid grid-cols-1 gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-ink-soft">
        <span>Games, gifts, sections, QR codes, posters, tournament and visitors.</span>
        <a href="/admin.html" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 font-semibold text-brand-deep hover:underline">Open in its own tab<ExternalLink className="h-4 w-4" aria-hidden /></a>
      </div>
      <iframe title="Booth controls" src="/admin.html" className="h-[calc(100vh-190px)] min-h-[560px] w-full rounded-2xl border border-line bg-white shadow-card" />
    </div>
  );
}
