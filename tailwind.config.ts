import type { Config } from "tailwindcss";

/**
 * Buluşuruz tasarım dili: sade, sakin, profesyonel (ArjenHub ile aynı aile).
 * Nötr gri zemin, beyaz kartlar, tek mavi vurgu. Sınıf adları geriye dönük uyum için korunur:
 * ink (metin), grape (ana vurgu = mavi), sun (uyarı), mint (başarı), blush (nötr gri, pembe yok).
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
          DEFAULT: '#16181D',
          soft: '#3F444C',
          muted: '#6B7079',
        },
        grape: {
          50: '#F2F6FE',
          100: '#E7EEFE',
          200: '#C9DAFD',
          300: '#9DBCFB',
          400: '#5E92F9',
          500: '#2B6FF8',
          600: '#0A59F7',
          700: '#0848C7',
          800: '#073A9E',
          900: '#062C78',
          950: '#041B4A',
        },
        sun: { 100: '#FDF3E1', 300: '#F5C97A', 400: '#E9AE47', 500: '#C98A16' },
        mint: { 100: '#E3F5EA', 400: '#2FB463', 600: '#178A45' },
        blush: { 100: '#EEF0F3', 300: '#CDD1D6', 400: '#8A9099' },
        canvas: '#F1F3F5',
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
