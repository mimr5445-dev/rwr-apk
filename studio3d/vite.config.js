import { defineConfig } from 'vite';
// The app is served from Android assets, so the bundle lands next to the content pack it loads.
export default defineConfig({
  base: './',
  publicDir: '../app/src/main/assets/studio3d',
  server: { host: '0.0.0.0', port: 5173, allowedHosts: true, fs: { allow: ['..'] } },
  build: {
    outDir: '../app/src/main/assets/studio3d',
    emptyOutDir: false,
    copyPublicDir: false,
    assetsDir: 'app',
    target: 'es2022',
    chunkSizeWarningLimit: 6000,
    // Engines rarely change: in their own files they are not part of every update.
    rollupOptions: { output: { manualChunks: (id) => (/node_modules\/jolt-physics\//.test(id) ? 'physics' : /node_modules\/mediabunny\//.test(id) ? 'video' : /node_modules\/three\/(build|src)\//.test(id) ? 'three' : undefined), entryFileNames: 'app/[name].js', chunkFileNames: 'app/[name].js', assetFileNames: 'app/[name][extname]' } },
  },
});
