import type { Config } from "tailwindcss";

/**
 * Buluşuruz tasarım dili (cesur): koyu mürekkep, kâğıt zemin, derin yeşil vurgu ve limon vurgusu.
 * Sınıf adları geriye dönük uyum için korunur: ink (metin), grape (ana vurgu = derin yeşil),
 * sun (uyarı), mint (başarı), blush (sıcak nötr), lime (vurgu işareti).
 */
export default {
  darkMode: 'class',
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--font-body)', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        display: ['var(--font-display)', 'var(--font-body)', 'system-ui', 'sans-serif'],
      },
      colors: {
        ink: {
          DEFAULT: '#0D1412',
          soft: '#36403D',
          muted: '#5F6A66',
        },
        grape: {
          50: '#EEFAF5',
          100: '#D5F3E7',
          200: '#A9E6D0',
          300: '#6FD2B2',
          400: '#34B892',
          500: '#139C78',
          600: '#0B7F61',
          700: '#0A654E',
          800: '#0B5141',
          900: '#0A4336',
          950: '#04251E',
        },
        sun: { 100: '#FBF1DC', 300: '#F2C873', 400: '#E7AC3E', 500: '#B97D10' },
        mint: { 100: '#E2F4E8', 400: '#2DAE5F', 600: '#1A7F43' },
        blush: { 100: '#ECE8DF', 300: '#D3CDBF', 400: '#8C8577' },
        lime: { 200: '#E6FBB0', 300: '#D4F580', 400: '#C3EE4E' },
        canvas: '#F4F1EA',
      },
      boxShadow: {
        soft: '0 4px 14px rgba(17,18,20,0.08), 0 1px 2px rgba(17,18,20,0.05)',
        card: '0 18px 40px -18px rgba(17,18,20,0.22), 0 2px 6px rgba(17,18,20,0.05)',
        pop: '0 24px 60px -20px rgba(10,89,247,0.28)',
      },
      borderRadius: {
        '4xl': '2rem',
      },
      spacing: {
        'safe-top': 'env(safe-area-inset-top)',
        'safe-bottom': 'env(safe-area-inset-bottom)',
      },
      minHeight: {
        touch: '44px',
      },
      minWidth: {
        touch: '44px',
      },
      keyframes: {
        'float-y': {
          '0%,100%': { transform: 'translateY(0) rotate(var(--r,0deg))' },
          '50%': { transform: 'translateY(-10px) rotate(var(--r,0deg))' },
        },
        'rise-in': {
          from: { opacity: '0', transform: 'translateY(16px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
      },
      animation: {
        'float-y': 'float-y 6s ease-in-out infinite',
        'rise-in': 'rise-in .7s cubic-bezier(.2,.7,.2,1) both',
      },
    },
  },
  plugins: [],
} satisfies Config;
