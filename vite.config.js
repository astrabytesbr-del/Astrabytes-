import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    chunkSizeWarningLimit: 2000,
    rollupOptions: {
      output: {
        // Bibliotecas em pedaços próprios: atualizar o app não rebaixa tudo.
        manualChunks: {
          react: ['react', 'react-dom'],
          capacitor: ['@capacitor/core', '@capacitor/app', '@capacitor/push-notifications', '@capacitor/status-bar', '@capacitor/splash-screen', '@capacitor/keyboard'],
        },
      },
    },
  },
});
