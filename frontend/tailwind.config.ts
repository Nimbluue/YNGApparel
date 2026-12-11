import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        obsidian: '#111111',
        'obsidian-elevated': '#1C1B19',
        ink: '#111111',
        'ink-muted': '#5C5852',
        muted: '#5C5852',
        parchment: '#F6F4EF',
        bone: '#FAF9F6',
        surface: '#FFFFFF',
        stone: '#ECE8DF',
        line: '#E5E1D8',
        'line-strong': '#D4CFC4',
        crimson: '#991B1B',
        'crimson-hover': '#7F1D1D',
        'crimson-soft': '#FDF2F2',
        accent: '#991B1B',
        'status-ok': '#15803d',
        'status-warn': '#b45309',
        'status-err': '#b91c1c',
      },
      fontFamily: {
        display: ['"Geist"', '"Inter"', 'sans-serif'],
        sans: ['"Inter"', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
        mono: ['"Inter"', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
      },
      minHeight: {
        touch: '44px',
      },
      minWidth: {
        touch: '44px',
      },
      letterSpacing: {
        tightest: '-0.04em',
      },
      backdropBlur: {
        xs: '2px',
      },
    },
  },
  plugins: [],
};

export default config;
