import { defineConfig } from 'vite';

// Rutas relativas para que el build funcione en GitHub Pages (subcarpeta) o abierto desde cualquier servidor estático.
export default defineConfig({
  base: './',
});
