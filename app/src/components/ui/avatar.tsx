import type { CSSProperties } from 'react';
import { Upload } from 'lucide-react';
import { cn } from '@/lib/utils';
import { two } from '@/lib/i18n';

/* Avatars. A member has a built-in avatar ("preset:3": a small figure on a soft colour), a photo they uploaded,
   or, with neither, their initial on a colour worked out from their name. A green dot marks someone online now. */

export const PRESETS: { bg: string; fg: string; label: readonly [string, string] }[] = [
  { bg: '#99F6E4', fg: '#0F766E', label: ['Teal', 'Hijau kebiruan'] },
  { bg: '#BFDBFE', fg: '#1D4ED8', label: ['Blue', 'Biru'] },
  { bg: '#FBCFE8', fg: '#BE185D', label: ['Pink', 'Merah jambu'] },
  { bg: '#FDE68A', fg: '#92400E', label: ['Amber', 'Kuning jingga'] },
  { bg: '#DDD6FE', fg: '#6D28D9', label: ['Violet', 'Ungu'] },
  { bg: '#E2E8F0', fg: '#1E293B', label: ['Slate', 'Kelabu'] },
  { bg: '#BBF7D0', fg: '#15803D', label: ['Green', 'Hijau'] },
  { bg: '#FED7AA', fg: '#C2410C', label: ['Orange', 'Jingga'] },
  { bg: '#FECACA', fg: '#B91C1C', label: ['Red', 'Merah'] },
  { bg: '#BAE6FD', fg: '#0369A1', label: ['Sky', 'Biru langit'] },
  { bg: '#C7D2FE', fg: '#3730A3', label: ['Indigo', 'Nila'] },
  { bg: '#D9F99D', fg: '#4D7C0F', label: ['Lime', 'Hijau limau'] },
];
/** The figure: hair, a face, shoulders. One drawing, coloured by the preset. */
function Figure({ fg }: { fg: string }) {
  return (
    <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden>
      <path d="M6 40c0-8.3 6.3-13 14-13s14 4.7 14 13z" fill={fg} />
      <circle cx="20" cy="17" r="7.2" fill="#fff" />
      <path d="M12.4 16.5c0-5 3.300-8.300 7.600-8.300s7.600 3.300 7.600 8.300c-2.600-.4-5.400-1.900-7.600-4.400-2.200 2.500-5 4-7.600 4.400z" fill={fg} />
    </svg>
  );
}
const TONES = ['#276AA5', '#0F766E', '#6D28D9', '#B45309', '#BE123C', '#3730A3', '#047857'];
const toneOf = (s: string) => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 9973; return TONES[h % TONES.length]; };
export const presetIndex = (avatar?: string | null) => { const m = /^preset:(\d{1,2})$/.exec(avatar ?? ''); return m && Number(m[1]) < PRESETS.length ? Number(m[1]) : -1; };

export function Avatar({ name = '', avatar, size = 32, online, className, title }: { name?: string; avatar?: string | null; size?: number; online?: boolean; className?: string; title?: string }) {
  const i = presetIndex(avatar);
  const rem = (px: number) => `${px / 16}rem`;   // grows with the letters beside it on a TV
  const style: CSSProperties = { width: rem(size), height: rem(size) };
  const P = i >= 0 ? PRESETS[i] : null;
  return (
    <span className={cn('relative inline-block shrink-0', className)} style={style} title={title ?? name} data-avatar data-online={online ? '' : undefined}>
      <span className="grid h-full w-full place-items-center overflow-hidden rounded-full border border-black/10 text-white"
        style={{ background: P ? P.bg : avatar ? '#fff' : toneOf(name || '?'), fontSize: rem(size * 0.42), fontWeight: 700 }}>
        {P ? <Figure fg={P.fg} />
          : avatar ? <img src={avatar} alt="" className="h-full w-full object-cover" />
          : <span aria-hidden>{(name.trim()[0] || '?').toUpperCase()}</span>}
      </span>
      {online && <span className="absolute bottom-0 right-0 rounded-full border-2 border-white bg-emerald-500" style={{ width: rem(Math.max(8, size * 0.3)), height: rem(Math.max(8, size * 0.3)) }}><span className="sr-only">{two(['online now', 'dalam talian sekarang'])}</span></span>}
    </span>
  );
}

export function AvatarGroup({ members, size = 28, limit = 4, className }: { members: { id: string; name: string; avatar?: string | null; online?: boolean }[]; size?: number; limit?: number; className?: string }) {
  const shown = members.length > limit ? members.slice(0, limit - 1) : members;
  const more = members.length - shown.length;
  return (
    <span className={cn('inline-flex items-center', className)} aria-label={members.map(m => m.name).join(', ')} data-avatar-group>
      {shown.map((m, i) => <Avatar key={m.id} {...m} size={size} className={cn('ring-2 ring-white', i !== 0 && '-ml-2')} />)}
      {more > 0 && <span className="-ml-2 grid place-items-center rounded-full bg-slate-200 text-[0.625rem] font-bold text-slate-700 ring-2 ring-white" style={{ width: size, height: size }} title={members.slice(shown.length).map(m => m.name).join(', ')}>+{more}</span>}
    </span>
  );
}

/** The built-in avatars to choose from and, where onUpload is given, a last round button to use a photo instead.
    `photo` is the chosen photo (shown first, as the one in use). */
export function AvatarPicker({ value, onChange, size = 40, onUpload, photo, uploadLabel = two(['Upload your photo', 'Muat naik gambar anda']) }: { value: string | null; onChange: (v: string) => void; size?: number; onUpload?: (f: File) => void; photo?: string | null; uploadLabel?: string }) {
  return (
    <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={two(['Choose an avatar', 'Pilih avatar'])} data-testid="avatar-picker">
      {photo && <span className="rounded-full p-0.5 ring-2 ring-brand ring-offset-2" data-testid="avatar-photo"><Avatar avatar={photo} size={size} title={two(['Your photo', 'Gambar anda'])} /></span>}
      {PRESETS.map((p, i) => { const v = `preset:${i}`; const on = !photo && value === v; return (
        <button key={v} type="button" role="radio" aria-checked={on} aria-label={two(p.label)} onClick={() => onChange(v)}
          className={cn('rounded-full p-0.5 transition', on ? 'ring-2 ring-brand ring-offset-2' : 'opacity-80 hover:opacity-100')}>
          <Avatar avatar={v} size={size} title={two(p.label)} />
        </button>); })}
      {onUpload && <label className="grid cursor-pointer place-items-center rounded-full border border-dashed border-ink-mute/60 text-ink-soft transition hover:border-brand hover:text-brand-deep focus-within:ring-2 focus-within:ring-brand" style={{ width: size + 4, height: size + 4 }} title={uploadLabel} data-testid="avatar-upload">
        <Upload style={{ width: size * 0.45, height: size * 0.45 }} aria-hidden /><span className="sr-only">{uploadLabel}</span>
        <input type="file" className="sr-only" accept="image/jpeg,image/png,image/webp" onChange={e => { const x = e.target.files?.[0]; e.target.value = ''; if (x) onUpload(x); }} /></label>}
    </div>
  );
}
