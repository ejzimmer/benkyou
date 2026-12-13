import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { CHARACTER_IMAGE_CACHE_NAME } from './src/features/wanikani/data/characterImageCacheName';

const buildLabel = Temporal.Now.instant().toString();

export default defineConfig({
  define: {
    __BUILD_LABEL__: JSON.stringify(buildLabel),
  },
  build: {
    outDir: 'build',
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg'],
      workbox: {
        runtimeCaching: [
          {
            urlPattern: ({ request, url }) =>
              request.destination === 'image' &&
              url.hostname.endsWith('.wanikani.com'),
            handler: 'CacheFirst',
            options: {
              cacheName: CHARACTER_IMAGE_CACHE_NAME,
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-stylesheets',
            },
          },
          {
            urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-webfonts',
              expiration: {
                maxEntries: 8,
                maxAgeSeconds: 60 * 60 * 24 * 365,
              },
            },
          },
        ],
      },
      manifest: {
        name: 'Benkyou',
        short_name: 'Benkyou',
        description: 'Japanese SRS study app',
        theme_color: '#1a1a2e',
        background_color: '#16213e',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'maskable-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
    }),
  ],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/test/setup.ts',
    projects: [
      {
        extends: true,
        test: {
          name: 'app',
          exclude: [
            'src/features/media/**',
            'src/features/wanikani/status/**',
            'src/journal/**',
            'firestore-rules/**',
            '**/node_modules/**',
          ],
        },
      },
      {
        extends: true,
        test: {
          name: 'journal',
          include: [
            'src/features/media/**/*.test.{ts,tsx}',
            'src/features/wanikani/status/**/*.test.{ts,tsx}',
            'src/journal/**/*.test.{ts,tsx}',
          ],
          setupFiles: ['./src/journal/test/setup.ts'],
          mockReset: true,
        },
      },
    ],
  },
});
