import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // AI on TikTok event palette
        brand: {
          DEFAULT: '#2DCCD3', // TikTok cyan (the event's accent pill)
          dark: '#1AA7AE',
        },
        tiktok: {
          cyan: '#25F4EE',
          red: '#F1204A',
          ink: '#111111',
        },
        ink: '#1A1A1A',
      },
      fontFamily: {
        sans: ['Lato', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};

export default config;
