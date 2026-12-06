import type { Config } from "tailwindcss";

/**
 * Buluşuruz tasarım dili: yumuşak, tatlı, ferah.
 * Renkler: ink (metin), grape (ana vurgu), sun (sıcak vurgu), mint (başarı), blush (yumuşak pembe).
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
          DEFAULT: '#221C46',
          soft: '#4A4470',
          muted: '#7A7598',
        },
        grape: {
          50: '#F5F2FF',
          100: '#EFEBFF',
          200: '#DCD4FF',
          300: '#C2B6FF',
          400: '#A493FF',
          500: '#8670FF',
          600: '#6E56F8',
          700: '#5A41E0',
          800: '#4630B8',
          900: '#33228A',
          950: '#1F1458',
        },
        sun: { 100: '#FFF3D1', 300: '#FFD979', 400: '#FFC94D', 500: '#F5B12A' },
        mint: { 100: '#DDF8EE', 400: '#3FD3A0', 600: '#16A57A' },
        blush: { 100: '#FFE8EF', 300: '#FFB3C9', 400: '#FF8FB1' },
        canvas: '#F7F5FC',
      },
      boxShadow: {
        soft: '0 4px 14px rgba(34,28,70,0.08), 0 1px 2px rgba(34,28,70,0.05)',
        card: '0 18px 40px -18px rgba(34,28,70,0.22), 0 2px 6px rgba(34,28,70,0.05)',
        pop: '0 24px 60px -20px rgba(110,86,248,0.45)',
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
