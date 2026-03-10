import { defineConfig } from 'vite';

export default defineConfig({
    // CRITICAL for Electron: use relative paths so dist/index.html works
    // when loaded via file:// protocol instead of a web server.
    base: './',

    build: {
        outDir: 'dist',
        // Inline small assets to reduce file:// loading issues
        assetsInlineLimit: 4096,
        rollupOptions: {
            output: {
                // Predictable chunk names for easier debugging
                chunkFileNames: 'assets/[name]-[hash].js',
                assetFileNames: 'assets/[name]-[hash][extname]',
            }
        }
    },

    server: {
        // Dev server settings (unchanged from before)
        port: 5173,
        strictPort: false,
    }
});
