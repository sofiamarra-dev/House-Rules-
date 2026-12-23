import { defineConfig } from 'vite';

// a fita de exemplo mora em poker/contract, fora desta pasta
export default defineConfig({ base: './', server: { fs: { allow: ['..'] } }, build: { chunkSizeWarningLimit: 1200 } });
