/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          50: '#F2F6FA',
          100: '#E2EBF3',
          200: '#C3D5E5',
          300: '#97B5CE',
          400: '#648EAF',
          500: '#416F94',
          600: '#2F587B',
          700: '#274764',
          800: '#1D3852',
          900: '#0F2942',
          950: '#071B30',
        },
        mint: {
          50: '#ECFDF7',
          100: '#D1FAE8',
          200: '#A7F3D3',
          300: '#6EE7B8',
          400: '#34D399',
          500: '#10B981',
          600: '#059669',
          700: '#047857',
          800: '#065F46',
          900: '#064E3B',
        },
      },
      fontFamily: {
        sans: ['Inter', 'Aptos', 'Segoe UI', 'system-ui', 'sans-serif'],
        display: ['Sora', 'Inter', 'Aptos', 'Segoe UI', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(15, 41, 66, 0.04), 0 10px 30px -18px rgba(15, 41, 66, 0.22)',
        elevated: '0 24px 60px -24px rgba(7, 27, 48, 0.35)',
        glow: '0 0 0 1px rgba(16,185,129,.12), 0 16px 40px -20px rgba(16,185,129,.45)',
      },
      keyframes: {
        fadeIn: {
          from: { opacity: '0' },
          to: { opacity: '1' },
        },
        slideUp: {
          from: { opacity: '0', transform: 'translateY(12px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        slideRight: {
          from: { opacity: '0', transform: 'translateX(-12px)' },
          to: { opacity: '1', transform: 'translateX(0)' },
        },
        pulseSoft: {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.55' },
        },
      },
      animation: {
        'fade-in': 'fadeIn .35s ease-out both',
        'slide-up': 'slideUp .45s ease-out both',
        'slide-right': 'slideRight .35s ease-out both',
        'pulse-soft': 'pulseSoft 2s ease-in-out infinite',
      },
    },
  },
  plugins: [],
}
