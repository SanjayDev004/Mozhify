/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          '"Plus Jakarta Sans"',
          'Inter',
          'system-ui',
          '-apple-system',
          'sans-serif',
        ],
      },
      colors: {
        mint: {
          DEFAULT: '#4ADD82',
          ink: '#064E3B',
          hover: '#38CC70',
          soft: '#DCFCE7',
        },
        lavender: {
          DEFAULT: '#6C63FF',
          soft: '#EEF2FF',
          tint: '#EDE9FE',
          border: '#DDD6FE',
        },
        ink: {
          DEFAULT: '#0F172A',
          muted: '#64748B',
        },
        line: '#E5E7EB',
      },
      boxShadow: {
        card: '0 14px 36px rgba(39, 48, 90, 0.09)',
        pill: '0 5px 18px rgba(39, 48, 90, 0.07)',
      },
    },
  },
  plugins: [],
};
