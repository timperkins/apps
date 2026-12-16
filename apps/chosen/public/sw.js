// Replaces the old app's service worker on chosen.trom.dev: clears its caches,
// unregisters itself and sends any open window to choozie.trom.dev.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) await caches.delete(key)
      await self.registration.unregister()
      const windows = await self.clients.matchAll({ type: 'window' })
      for (const client of windows) client.navigate('https://choozie.trom.dev/')
    })(),
  )
})
