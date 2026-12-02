import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        obsidian: '#111110',
        'obsidian-elevated': '#1B1A18',
        ink: '#141413',
        'ink-muted': '#5C5852',
        muted: '#5C5852',
        parchment: '#F3F0EA',
        bone: '#F3F0EA',
        surface: '#FFFFFF',
        stone: '#E6E2D9',
        line: '#DDD8CE',
        'line-strong': '#C7C0B3',
        crimson: '#991B26',
        'crimson-hover': '#7F151E',
        'crimson-soft': '#FBF2F3',
        accent: '#991B26',
        'status-ok': '#15803d',
        'status-warn': '#b45309',
        'status-err': '#b91c1c',
      },
      fontFamily: {
        display: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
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
