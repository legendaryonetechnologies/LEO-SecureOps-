/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        midnight: {
          50: '#eef2f7',
          100: '#d6e0ec',
          200: '#adc1d9',
          300: '#7f9dc1',
          400: '#5075a1',
          500: '#335782',
          600: '#244166',
          700: '#1a304d',
          800: '#112238',
          900: '#0b1728',
          950: '#070f1b',
        },
        steel: {
          50: '#f5f7fa',
          100: '#e9eef4',
          200: '#d1dbe6',
          300: '#aabbd0',
          400: '#7d95b2',
          500: '#5b7696',
          600: '#475e7a',
          700: '#394c63',
          800: '#304053',
          900: '#283545',
        },
        accent: {
          50: '#fff7ed',
          100: '#ffedd5',
          200: '#fed7aa',
          300: '#fdba74',
          400: '#fb923c',
          500: '#f97316',
          600: '#ea580c',
          700: '#c2410c',
          800: '#9a3412',
          900: '#7c2d12',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
    },
  },
  plugins: [],
};
