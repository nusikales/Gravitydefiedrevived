// Offline cache so the game works without a connection once loaded.
const CACHE = 'springride-v3';
const FILES = ['./', 'index.html', 'css/style.css', 'js/main.js', 'js/physics.js', 'js/levels.js', 'js/render.js', 'js/input.js', 'js/audio.js', 'icon.svg', 'manifest.webmanifest'];

self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES))));
self.addEventListener('activate', (e) =>
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))))
);
// network first, cache as fallback, so updates show up right away
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    fetch(e.request)
      .then((r) => {
        const copy = r.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
        return r;
      })
      .catch(() => caches.match(e.request))
  );
});
