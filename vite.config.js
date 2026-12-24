import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Mi Oficina se compila a estáticos que sirve el servidor Node en 127.0.0.1.
export default defineConfig({
  plugins: [react()],
  build: {
    target: 'es2020',
    sourcemap: false,
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks: {
          three: ['three'],
        },
      },
    },
  },
});
