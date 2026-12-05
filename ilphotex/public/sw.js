const CACHE_NAME = "ils-pwa-v1";
const APP_SHELL = [
  "/",
  "/pwa-icon-192.png",
  "/pwa-icon-512.png",
  "/apple-icon.png",
  "/ils-rwanda-logo.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((cacheNames) =>
        Promise.all(
          cacheNames
            .filter((cacheName) => cacheName.startsWith("ils-pwa-") && cacheName !== CACHE_NAME)
            .map((cacheName) => caches.delete(cacheName)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const requestUrl = new URL(request.url);
  if (requestUrl.origin === self.location.origin && request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok && requestUrl.pathname === "/") {
            const responseCopy = response.clone();
            event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.put("/", responseCopy)));
          }
          return response;
        })
        .catch(async () => {
          const cachedPage = await caches.match(request);
          const appShell = cachedPage || (await caches.match("/"));
          return (
            appShell ||
            new Response("You are offline. Reconnect and try again.", {
              status: 503,
              headers: { "Content-Type": "text/plain; charset=utf-8" },
            })
          );
        }),
    );
    return;
  }

  if (requestUrl.hostname === "images.unsplash.com" && request.destination === "image") {
    event.respondWith(
      caches.match(request).then(async (cachedImage) => {
        try {
          const response = await fetch(request);
          if (response.ok || response.type === "opaque") {
            const responseCopy = response.clone();
            event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.put(request, responseCopy)));
          }
          return response;
        } catch (error) {
          if (cachedImage) return cachedImage;
          throw error;
        }
      }),
    );
    return;
  }

  if (requestUrl.origin === self.location.origin && request.destination) {
    event.respondWith(
      caches.match(request).then(async (cachedAsset) => {
        try {
          const response = await fetch(request);
          if (response.ok) {
            const responseCopy = response.clone();
            event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.put(request, responseCopy)));
          }
          return response;
        } catch (error) {
          if (cachedAsset) return cachedAsset;
          throw error;
        }
      }),
    );
  }
});
