/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}', '!./src/home/**'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: { sans: ['var(--font)'], display: ['Fraunces', 'Georgia', 'serif'] },
      colors: {
        /* every colour is a variable, so a person's theme (src/lib/prefs.tsx) recolours the whole portal */
        ink: { DEFAULT: 'rgb(var(--ink) / <alpha-value>)', soft: 'rgb(var(--ink-soft) / <alpha-value>)', mute: 'rgb(var(--ink-mute) / <alpha-value>)' },
        brand: { DEFAULT: 'rgb(var(--brand) / <alpha-value>)', deep: 'rgb(var(--brand-deep) / <alpha-value>)', soft: 'rgb(var(--brand-soft) / <alpha-value>)' },
        line: 'rgb(var(--line) / <alpha-value>)',
        page: 'rgb(var(--page) / <alpha-value>)',
      },
      boxShadow: { card: '0 1px 2px rgba(29,52,78,.04), 0 6px 20px rgba(29,52,78,.06)' },
    },
  },
  plugins: [],
};
