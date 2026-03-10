const CACHE_NAME = 'odiyan-v2'; // Bumped version to break old cache
const ASSETS = [
    '/',
    '/index.html',
    '/manifest.json',
    '/icon.png'
];

self.addEventListener('install', (event) => {
    self.skipWaiting(); // Force the waiting service worker to become the active service worker.
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) => {
            return cache.addAll(ASSETS);
        })
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((keyList) => {
            return Promise.all(keyList.map((key) => {
                if (key !== CACHE_NAME) {
                    // Delete old caches (like the buggy v1)
                    return caches.delete(key);
                }
            }));
        }).then(() => self.clients.claim()) // Take control of all open pages
    );
});

self.addEventListener('fetch', (event) => {
    // Network-First Strategy: Always try fetching the freshest file from Vercel!
    // If offline, fallback to cache.
    event.respondWith(
        fetch(event.request).catch(() => {
            return caches.match(event.request);
        })
    );
});
