import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Lee el .env único del repositorio (raíz), no uno dentro de frontend/.
  envDir: '..',
  server: {
    port: 5173,
    // En desarrollo el frontend llama a /api y Vite lo reenvía al backend.
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
    },
  },
});
