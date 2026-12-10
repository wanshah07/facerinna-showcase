import { useId } from "react"

/* Small drawings of the portal in each mode, for the theme picker. One drawing, two palettes; "system" is the
   two cut along the diagonal. (The light drawing was not part of the pasted component, so all three are
   drawn here from the dark one.) */
type Pal = { bg: string; side: string; dot: string; chip: string; strong: string; soft: string; card: string; fade: number }
const DARK: Pal = { bg: "#171717", side: "#262626", dot: "#525252", chip: "#404040", strong: "#A3A3A3", soft: "#525252", card: "#404040", fade: 0.32 }
const LIGHT: Pal = { bg: "#FFFFFF", side: "#FAFAFA", dot: "#D4D4D4", chip: "#E5E5E5", strong: "#A3A3A3", soft: "#E5E5E5", card: "#E5E5E5", fade: 0.04 }

function Drawing({ p }: { p: Pal }) {
  const lines: [number, number, number, number][] = [[81, 37, 13, 1], [96, 37, 19, 1], [81, 42, 8, 0], [91, 42, 15, 0], [108, 42, 6, 0], [116, 42, 12, 0], [130, 42, 9, 0],
    [69, 47, 8, 0], [83, 47, 9, 0], [94, 47, 16, 0], [112, 47, 7, 0], [126, 47, 9, 0], [143, 47, 6, 0]]
  return (
    <g>
      <rect width="177" height="162" rx="3" fill={p.bg} />
      <path d="M44 0H174C175.657 0 177 1.34315 177 3V151H44V0Z" fill={p.side} />
      <circle cx="35" cy="8" r="4" fill={p.dot} />
      <circle cx="73" cy="40" r="4" fill={p.dot} />
      <rect x="5" y="5" width="22" height="6" rx="1" fill={p.chip} />
      <rect x="5" y="16" width="34" height="6" rx="1" fill={p.bg} stroke={p.chip} />
      <rect x="5" y="26" width="34" height="6" rx="1" fill={p.chip} />
      {[36, 46, 56].map(y => <rect key={y} x="5" y={y} width="34" height="6" rx="1" fill={p.side} />)}
      {lines.map(([x, y, w, s], i) => <rect key={i} x={x} y={y} width={w} height="2" rx="1" fill={s ? p.strong : p.soft} />)}
      <rect x="69" y="53" width="84" height="47" rx="4" fill={p.card} />
    </g>
  )
}
function Frame({ children, fade }: { children: React.ReactNode; fade: number }) {
  const id = useId().replace(/:/g, "")
  return (
    <svg width="177" height="140" viewBox="0 0 177 140" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <defs>
        <clipPath id={`c${id}`}><rect width="177" height="140" /></clipPath>
        <linearGradient id={`g${id}`} x1="88.5" y1="0" x2="88.5" y2="140" gradientUnits="userSpaceOnUse"><stop offset="0.57" stopOpacity="0" /><stop offset="1" /></linearGradient>
      </defs>
      <g clipPath={`url(#c${id})`}>{children}<rect width="177" height="140" fill={`url(#g${id})`} fillOpacity={fade} /></g>
    </svg>
  )
}
export const LightTheme = () => <Frame fade={LIGHT.fade}><Drawing p={LIGHT} /></Frame>
export const DarkTheme = () => <Frame fade={DARK.fade}><Drawing p={DARK} /></Frame>
export function SystemTheme() {
  const id = useId().replace(/:/g, "")
  return (
    <Frame fade={0.1}>
      <defs><clipPath id={`d${id}`}><path d="M189 -12V140H-12L189 -12Z" /></clipPath><clipPath id={`l${id}`}><path d="M-12 -12H189L-12 140V-12Z" /></clipPath></defs>
      <g clipPath={`url(#d${id})`}><Drawing p={DARK} /></g>
      <g clipPath={`url(#l${id})`}><Drawing p={LIGHT} /></g>
    </Frame>
  )
}
