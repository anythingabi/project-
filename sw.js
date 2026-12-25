/* Temporary cleanup worker.
   Old visitors may still have the previous CV worker (cache-first) installed.
   When the browser checks for a worker update, this file replaces it, clears
   the old offline cache, reloads open pages onto the new lamp page, and then
   unregisters itself. The lamp page does not register a service worker. */

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    try {
      const names = await caches.keys();
      await Promise.all(
        names
          .filter((name) => name.indexOf('cv-builder-') === 0)
          .map((name) => caches.delete(name))
      );
    } catch (error) {
      // Cache cleanup is best effort.
    }

    try {
      const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      clients.forEach((client) => {
        // Start the reload now. Waiting for it here blocks the worker activation.
        client.navigate(client.url).catch(() => {});
      });
    } catch (error) {
      // An open page may not allow navigation; the next load still gets the lamp.
    }

    try {
      await self.registration.unregister();
    } catch (error) {
      // Ignore unregister failures.
    }
  })());
});
