"use client"

import * as React from "react"
import { motion } from "motion/react"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { cn } from "@/lib/utils"
import { DarkTheme, LightTheme, SystemTheme } from "@/components/ui/theme-previews"
import { usePrefs, type Mode } from "@/lib/prefs"
import { two } from "@/lib/i18n"

/* Light, dark or follow the device, as three pictures to choose from. The pasted component used next-themes;
   here it drives the portal's own appearance settings (lib/prefs), which also carry the colour theme, glass
   and background, and are kept on the person's account. */
const themes: { value: Mode; label: readonly [string, string]; icon: React.ComponentType }[] = [
  { value: "light", label: ["Light", "Cerah"], icon: LightTheme },
  { value: "dark", label: ["Dark", "Gelap"], icon: DarkTheme },
  { value: "system", label: ["System", "Ikut peranti"], icon: SystemTheme },
]

export function ThemeToggle({ className }: { className?: string }) {
  const { prefs, set } = usePrefs()
  return (
    <div className={cn("card relative flex w-full flex-col", className)} data-testid="theme-toggle">
      <div className="px-4 pt-4 text-base font-semibold">{two(['Theme', 'Tema'])}</div>
      <p className="mt-0.5 px-4 text-sm text-ink-soft">{two(['Choose how the portal looks: light, dark, or the same as your device.', 'Pilih rupa portal: cerah, gelap, atau sama seperti peranti anda.'])}</p>
      <div className="my-3 h-px w-full bg-line" />
      <div className="p-4 pt-1 sm:p-6 sm:pt-2">
        <RadioGroup value={prefs.mode} onValueChange={(v: string) => set({ mode: v as Mode })} className="grid gap-4 sm:grid-cols-3" aria-label={two(['Theme', 'Tema'])}>
          {themes.map(t => {
            const Icon = t.icon
            const on = prefs.mode === t.value
            return (
              <div key={t.value} data-spill-ok className={cn("flex items-end justify-center overflow-hidden rounded-xl border px-1.5 pt-3 transition", on ? "border-brand ring-2 ring-brand/40" : "border-line", t.value === "light" ? "bg-slate-50" : "bg-slate-800")}>
                <RadioGroupItem value={t.value} id={`theme-${t.value}`} className="sr-only" />
                <label htmlFor={`theme-${t.value}`} className="relative cursor-pointer">
                  <span className="block overflow-hidden rounded-t-sm border border-b-0 border-black/10 shadow-xl shadow-black/20"><Icon /></span>
                  <span className="absolute inset-x-0 bottom-2 flex justify-center">
                    <span className="relative">
                      <span className="inline-flex h-[1.875rem] items-center rounded-md bg-white px-3 text-[0.8125rem] font-semibold text-slate-900 shadow">{two(t.label)}</span>
                      {on && <motion.span className="absolute inset-x-1.5 -bottom-2 h-0.5 rounded-full bg-brand" layoutId="activeTheme" />}
                    </span>
                  </span>
                </label>
              </div>
            )
          })}
        </RadioGroup>
      </div>
    </div>
  )
}

export default ThemeToggle
