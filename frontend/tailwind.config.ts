import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: 'class',
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Google Sans"', '"Google Sans Flex"', 'sans-serif'],
        flex: ['"Google Sans Flex"', '"Google Sans"', 'sans-serif'],
        mono: ['"Google Sans Code"', 'monospace'],
      },
      colors: {
        gemini: {
          bg: 'var(--g-bg)',
          surface: 'var(--g-surface)',
          surfaceAlt: 'var(--g-surface-alt)',
          elevated: 'var(--g-elevated)',
          border: 'var(--g-border)',
          text: 'var(--g-text)',
          muted: 'var(--g-muted)',
          primary: 'var(--g-primary)',
          pill: 'var(--g-pill)',
          pillText: 'var(--g-pill-text)',
          hover: 'var(--g-hover)',
        },
        'g-bg': 'var(--g-bg)',
        'g-surface': 'var(--g-surface)',
        'g-surface-alt': 'var(--g-surface-alt)',
        'g-elevated': 'var(--g-elevated)',
        'g-border': 'var(--g-border)',
        'g-text': 'var(--g-text)',
        'g-muted': 'var(--g-muted)',
        'g-primary': 'var(--g-primary)',
        'g-pill': 'var(--g-pill)',
        'g-pill-text': 'var(--g-pill-text)',
        'g-hover': 'var(--g-hover)',
        allergy: '#DC2626',
        success: '#16A34A',
        warning: '#F59E0B',
      },
      borderRadius: {
        '3xl': '24px',
        '4xl': '28px',
      },
    },
  },
  plugins: [],
};

export default config;
