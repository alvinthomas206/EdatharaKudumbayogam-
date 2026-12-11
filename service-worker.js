const cacheName = 'edathara-shell-20261211-1';
const staticFiles = new Set([
    'offline.html', 'icons/edathara-192.png', 'icons/edathara-512.png', 'icons/edathara-maskable-512.png',
    'family-directory.css', 'family-tree-demo.css', 'family-chat.css', 'member-profile-card.css', 'manifest.json', 'logo.png',
    'js/pwa.js', 'js/site-theme.js', 'site-motion.css'
]);
const scope = new URL(self.registration.scope);
const offline = new URL('offline.html', scope).href;

self.addEventListener('install', (event) => {
    const required = [offline, ...[...staticFiles].filter((file) => file.startsWith('icons/')
        || file === 'js/site-theme.js' || file === 'site-motion.css').map((file) => new URL(file, scope).href)];
    event.waitUntil(caches.open(cacheName).then((cache) => cache.addAll(required)));
});

self.addEventListener('activate', (event) => {
    event.waitUntil(caches.keys().then((keys) => Promise.all(keys
        .filter((key) => key.startsWith('edathara-shell-') && key !== cacheName)
        .map((key) => caches.delete(key)))).then(() => self.clients.claim()));
});

async function getStatic(request) {
    const cache = await caches.open(cacheName);
    try {
        const result = await fetch(request);
        if (result.ok && !result.redirected) await cache.put(request, result.clone()).catch(() => {});
        return result;
    } catch (error) {
        return (await cache.match(request)) || Response.error();
    }
}

self.addEventListener('fetch', (event) => {
    const { request } = event;
    const url = new URL(request.url);
    if (request.method !== 'GET' || url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;
    if (request.mode === 'navigate') {
        event.respondWith(fetch(request).catch(async () => (await caches.match(offline)) || Response.error()));
    } else if (staticFiles.has(url.pathname.slice(scope.pathname.length))) {
        event.respondWith(getStatic(request));
    }
});
