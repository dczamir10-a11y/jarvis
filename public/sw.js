// J.A.R.V.I.S. service worker.
// It only makes the page installable as an app (Chrome and Edge ask for one).
// It does NOT cache anything: every request goes straight to the network, so
// updates and live data (weather, chat, music) are never stale.
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', () => {
  // No respondWith: the browser loads everything from the network as usual.
});
