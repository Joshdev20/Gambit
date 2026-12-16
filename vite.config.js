import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    host: '0.0.0.0',
    port: 12000,
    strictPort: true,
    allowedHosts: [
      'work-1-petjlzufubxdqkfn.prod-runtime.all-hands.dev',
      'work-2-petjlzufubxdqkfn.prod-runtime.all-hands.dev',
    ],
  },
  preview: {
    host: '0.0.0.0',
    port: 12000,
    strictPort: true,
    allowedHosts: [
      'work-1-petjlzufubxdqkfn.prod-runtime.all-hands.dev',
      'work-2-petjlzufubxdqkfn.prod-runtime.all-hands.dev',
    ],
  },
  build: {
    target: 'es2022',
    sourcemap: true,
  },
});
