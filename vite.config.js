import { defineConfig } from 'vite';

// GitHub Pages serves the site from /backhand-zone/.
export default defineConfig(({ command, isPreview }) => ({
  base: command === 'build' || isPreview ? '/backhand-zone/' : '/',
}));
