import { defineConfig } from 'vite';

// Relative asset paths, so the built game works from any folder
// (e.g. GitHub Pages serves it at /pondHopper/).
export default defineConfig({
  base: './',
});
