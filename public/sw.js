const CACHE = 'typeracer-offline-v1';
const CORE = ['/', '/index.html', '/offline.js', '/manifest.webmanifest',
  '/assets/type_racer_formula.glb', '/assets/type_racer_rally_hatch.glb', '/assets/type_racer_sport_coupe.glb',
  'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js',
  'https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/controls/OrbitControls.js',
  'https://cdn.tailwindcss.com',
  'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css',
  'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;600;700&family=Orbitron:wght@600;700;800;900&display=swap'];
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.all(CORE.map(async url => {
      try { const response = await fetch(url, { mode: url.startsWith('http') ? 'no-cors' : 'same-origin' }); if (response && (response.ok || response.type === 'opaque')) await cache.put(url, response); } catch {}
    }));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => event.waitUntil((async () => {
  const keys = await caches.keys();
  await Promise.all(keys.filter(key => key.startsWith('typeracer-') && key !== CACHE).map(key => caches.delete(key)));
  await self.clients.claim();
})()));
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).protocol === 'chrome-extension:') return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(request, { ignoreSearch: false });
    if (cached) return cached;
    try {
      const response = await fetch(request);
      if (response && (response.ok || response.type === 'opaque')) cache.put(request, response.clone()).catch(() => {});
      return response;
    } catch (error) {
      if (request.mode === 'navigate') return (await cache.match('/')) || new Response('You are offline. Reopen TypeRacer after connecting once to cache the game.', { status: 503, headers: { 'Content-Type': 'text/plain' } });
      return new Response('', { status: 504, statusText: 'Offline resource unavailable' });
    }
  })());
});