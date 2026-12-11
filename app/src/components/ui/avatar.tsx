import type { CSSProperties } from 'react';
import { Cloud, Droplet, Feather, Flower2, Gem, Heart, Leaf, Moon, Smile, Sparkles, Star, Sun, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

/* Avatars. Adapted from the pasted avatar component (Avatar, AvatarGroup), with FACERINNA's own built-in set in
   place of remote pictures: a member has a built-in avatar ("preset:3"), a picture they uploaded, or, with
   neither, their initial on a colour worked out from their name. A green dot marks someone online now. */

export const PRESETS: { icon: LucideIcon; from: string; to: string; label: string }[] = [
  { icon: Droplet, from: '#4898D8', to: '#0B2A55', label: 'Droplet' },
  { icon: Leaf, from: '#34D399', to: '#047857', label: 'Leaf' },
  { icon: Sun, from: '#FBBF24', to: '#D97706', label: 'Sun' },
  { icon: Moon, from: '#818CF8', to: '#3730A3', label: 'Moon' },
  { icon: Sparkles, from: '#F472B6', to: '#9D174D', label: 'Sparkles' },
  { icon: Flower2, from: '#FB7185', to: '#BE123C', label: 'Flower' },
  { icon: Heart, from: '#F87171', to: '#991B1B', label: 'Heart' },
  { icon: Star, from: '#FCD34D', to: '#B45309', label: 'Star' },
  { icon: Cloud, from: '#7DD3FC', to: '#0369A1', label: 'Cloud' },
  { icon: Gem, from: '#5EEAD4', to: '#0F766E', label: 'Gem' },
  { icon: Feather, from: '#C4B5FD', to: '#6D28D9', label: 'Feather' },
  { icon: Smile, from: '#FDBA74', to: '#C2410C', label: 'Smile' },
];
const TONES = ['#276AA5', '#0F766E', '#6D28D9', '#B45309', '#BE123C', '#3730A3', '#047857'];
const toneOf = (s: string) => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 9973; return TONES[h % TONES.length]; };
export const presetIndex = (avatar?: string | null) => { const m = /^preset:(\d{1,2})$/.exec(avatar ?? ''); return m && Number(m[1]) < PRESETS.length ? Number(m[1]) : -1; };

export function Avatar({ name = '', avatar, size = 32, online, className, title }: { name?: string; avatar?: string | null; size?: number; online?: boolean; className?: string; title?: string }) {
  const i = presetIndex(avatar);
  const style: CSSProperties = { width: size, height: size };
  const P = i >= 0 ? PRESETS[i] : null;
  return (
    <span className={cn('relative inline-block shrink-0', className)} style={style} title={title ?? name} data-avatar data-online={online ? '' : undefined}>
      <span className="grid h-full w-full place-items-center overflow-hidden rounded-full border border-black/10 text-white"
        style={{ background: P ? `linear-gradient(135deg, ${P.from}, ${P.to})` : avatar ? '#fff' : toneOf(name || '?'), fontSize: size * 0.42, fontWeight: 700 }}>
        {P ? <P.icon style={{ width: size * 0.52, height: size * 0.52 }} aria-hidden />
          : avatar ? <img src={avatar} alt="" className="h-full w-full object-cover" />
          : <span aria-hidden>{(name.trim()[0] || '?').toUpperCase()}</span>}
      </span>
      {online && <span className="absolute bottom-0 right-0 rounded-full border-2 border-white bg-emerald-500" style={{ width: Math.max(8, size * 0.3), height: Math.max(8, size * 0.3) }}><span className="sr-only">online now</span></span>}
    </span>
  );
}

export function AvatarGroup({ members, size = 28, limit = 4, className }: { members: { id: string; name: string; avatar?: string | null; online?: boolean }[]; size?: number; limit?: number; className?: string }) {
  const shown = members.length > limit ? members.slice(0, limit - 1) : members;
  const more = members.length - shown.length;
  return (
    <span className={cn('inline-flex items-center', className)} aria-label={members.map(m => m.name).join(', ')} data-avatar-group>
      {shown.map((m, i) => <Avatar key={m.id} {...m} size={size} className={cn('ring-2 ring-white', i !== 0 && '-ml-2')} />)}
      {more > 0 && <span className="-ml-2 grid place-items-center rounded-full bg-slate-200 text-[10px] font-bold text-slate-700 ring-2 ring-white" style={{ width: size, height: size }} title={members.slice(shown.length).map(m => m.name).join(', ')}>+{more}</span>}
    </span>
  );
}

/** The built-in avatars to choose from. */
export function AvatarPicker({ value, onChange, size = 40 }: { value: string | null; onChange: (v: string) => void; size?: number }) {
  return (
    <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Choose an avatar" data-testid="avatar-picker">
      {PRESETS.map((p, i) => { const v = `preset:${i}`; const on = value === v; return (
        <button key={v} type="button" role="radio" aria-checked={on} aria-label={p.label} onClick={() => onChange(v)}
          className={cn('rounded-full p-0.5 transition', on ? 'ring-2 ring-brand ring-offset-2' : 'opacity-80 hover:opacity-100')}>
          <Avatar avatar={v} size={size} title={p.label} />
        </button>); })}
    </div>
  );
}
