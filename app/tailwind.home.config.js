/** Tailwind for the main page. The page has two thousand lines of its own CSS with its own class names,
    so Tailwind's utilities are prefixed ("tw-flex", "tw-mt-4") and its reset is switched off: adding
    Tailwind must not move a pixel of what is already there.
    @type {import('tailwindcss').Config} */
export default {
  prefix: 'tw-',
  corePlugins: { preflight: false },
  content: ['./home/page.html', './src/home/**/*.ts'],
  theme: {
    extend: {
      fontFamily: { sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'], display: ['Fraunces', 'Georgia', 'serif'] },
      colors: { ink: { DEFAULT: '#1D344E', soft: '#52697F' }, brand: { DEFAULT: '#4898D8', deep: '#276AA5', soft: '#D9EAF8' }, line: '#D9E5F1' },
    },
  },
  plugins: [],
};
