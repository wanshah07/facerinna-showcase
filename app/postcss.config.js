/* Two builds share this: the portal, and the main page (FX_BUILD=home), which has a Tailwind config of
   its own. Autoprefixer only ever adds here; it does not take out a prefix the page already wrote. */
export default {
  plugins: {
    tailwindcss: { config: process.env.FX_BUILD === 'home' ? './tailwind.home.config.js' : './tailwind.config.js' },
    autoprefixer: { remove: false },
  },
};
