// tailwind.config.js
/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Space Grotesk', 'Montserrat', 'sans-serif'],
        mono: ['DM Mono', 'monospace'],
      },
      colors: {
        // Brand palette
        navy: { DEFAULT: '#0B1F3A' },
        blue: {
          electric: '#1E88FF',
          DEFAULT: '#2563EB',
        },
        cyan: { digital: '#00C8FF' },
        gray: {
          dark: '#2D3748',
          medium: '#718096',
          light: '#EDF2F7',
        },
        // Legacy support
        ink: { DEFAULT: '#0B1F3A', 2: '#1C2333', 3: '#2A3548' },
        accent: { DEFAULT: '#1E88FF', 2: '#06B6D4', bg: '#EFF6FF' },
      },
      backgroundImage: {
        'gradient-premium': 'linear-gradient(135deg, #6D28D9 0%, #2563EB 50%, #06B6D4 100%)',
      },
      borderRadius: {
        'soft-lg': '12px',
        'soft-xl': '16px',
      },
      boxShadow: {
        'soft-sm': '0 1px 2px 0 rgba(15, 23, 42, 0.05)',
        'soft-md': '0 4px 6px -1px rgba(15, 23, 42, 0.08)',
        'soft-lg': '0 10px 15px -3px rgba(15, 23, 42, 0.1)',
      },
    },
  },
  plugins: [require('@tailwindcss/forms')],
};
