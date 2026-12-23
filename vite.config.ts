import preact from '@preact/preset-vite';
import { defineConfig } from 'vitest/config';
import { viteSingleFile } from 'vite-plugin-singlefile';

// One self-contained index.html, so the app works from GitHub Pages and also
// when the file is simply saved and opened in Chrome or Edge.
export default defineConfig({
  base: './',
  plugins: [preact(), viteSingleFile()],
  test: { include: ['tests/**/*.test.ts'] },
});
