import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          DEFAULT: '#5563D0',
          dark: '#434FB5',
        },
        allergy: '#DC2626',
        success: '#16A34A',
        warning: '#F59E0B',
      },
    },
  },
  plugins: [],
};

export default config;
