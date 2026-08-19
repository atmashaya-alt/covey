// Kill switch. The previous version of this file cached every same-origin
// GET request under a cache name that never changed between deploys and
// served cache-first — so once a browser loaded the app once, it kept
// serving that exact stale HTML/JS forever, never rechecking the network,
// regardless of new deploys. This version deletes all caches, unregisters
// itself, and forces any open tabs to reload so every client — including
// ones that already installed the broken version — self-heals on next load.
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
      await self.registration.unregister();
      const clientsList = await self.clients.matchAll({ type: 'window' });
      clientsList.forEach((client) => client.navigate(client.url));
    })()
  );
});
