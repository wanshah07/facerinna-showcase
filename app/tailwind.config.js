/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}', '!./src/home/**'],
  theme: {
    extend: {
      fontFamily: { sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'], display: ['Fraunces', 'Georgia', 'serif'] },
      colors: {
        ink: { DEFAULT: '#1D344E', soft: '#52697F', mute: '#7B8DA1' },
        brand: { DEFAULT: '#4898D8', deep: '#276AA5', soft: '#D9EAF8' },
        line: '#D9E5F1',
        page: '#EFF5FA',
      },
      boxShadow: { card: '0 1px 2px rgba(29,52,78,.04), 0 6px 20px rgba(29,52,78,.06)' },
    },
  },
  plugins: [],
};
