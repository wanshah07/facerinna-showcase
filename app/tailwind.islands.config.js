/* The React parts of the main page (the orbit hero, the series runway) live in a shadow root each, so the
   page's own prefixed, preflight-free Tailwind (tailwind.home.config.js) cannot reach them. They get this
   plain Tailwind instead, built into src/home/islands.css and put inside their shadow roots. */
/** @type {import('tailwindcss').Config} */
export default {
  content: ['./src/components/ui/orbit-slider.tsx', './src/home/islands.tsx'],
  theme: { extend: {} },
  plugins: [],
};
