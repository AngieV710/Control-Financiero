// tailwind.config.js
/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      fontFamily: { sans: ['DM Sans', 'sans-serif'], mono: ['DM Mono', 'monospace'] },
      colors: {
        ink: { DEFAULT: '#0D1117', 2: '#1C2333', 3: '#2A3548' },
        accent: { DEFAULT: '#2563EB', 2: '#1D4ED8', bg: '#EFF6FF' },
      },
    },
  },
  plugins: [require('@tailwindcss/forms')],
};
