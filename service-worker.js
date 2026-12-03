const CACHE_NAME = "school-x-static-v1";
const STATIC_ASSETS = [
  "./offline.html",
  "./assets/css/app.css",
  "./assets/js/firebase-config.js",
  "./assets/icons/schoolx-192.png",
  "./assets/icons/schoolx-512.png",
  "./manifest.json"
];

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(STATIC_ASSETS)));
  self.skipWaiting();
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key))))
  );
  self.clients.claim();
});

self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (url.pathname.includes("/api/")) return;
  if (request.mode === "navigate") {
    event.respondWith(fetch(request).catch(async () => {
      const cached = await caches.match("./offline.html");
      return cached || new Response("Offline", {status:503,headers:{"Content-Type":"text/plain"}});
    }));
    return;
  }
  if (STATIC_ASSETS.some(path => new URL(path, self.registration.scope).pathname === url.pathname)) {
    event.respondWith(caches.match(request).then(cached => cached || fetch(request)));
  }
});
