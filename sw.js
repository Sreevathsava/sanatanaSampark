// Sanatana Sampark service worker: makes the site installable as an app and
// shows the last loaded copy when the phone is offline. Always tries the
// network first, so a new deploy shows up straight away. Database calls,
// maps and other websites are never cached.
const CACHE = "ss-app-v1";
const CORE = ["/", "/manifest.webmanifest", "/icons/icon-192.png", "/icons/icon-512.png"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== "GET" || u.origin !== location.origin) return;
  e.respondWith(fetch(r).then(res => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(r.mode === "navigate" ? "/" : r, copy)); } return res; })
    .catch(() => caches.match(r.mode === "navigate" ? "/" : r).then(m => m || caches.match("/"))));
});
