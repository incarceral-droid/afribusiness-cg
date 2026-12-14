const CACHE_NAME = "afribusiness-ai-v2";
const SHELL = ["/", "/login", "/register", "/tarifs", "/manifest.webmanifest", "/icon.svg"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))),
    ),
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const requestUrl = new URL(event.request.url);
  if (requestUrl.origin !== self.location.origin || requestUrl.pathname.startsWith("/api/")) return;
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          void caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return response;
      })
      .catch(async () => {
        const cached = await caches.match(event.request) ||
          (requestUrl.searchParams.has("_rsc")
            ? await caches.match(event.request, { ignoreSearch: true })
            : undefined);
        if (cached) return cached;
        if (event.request.mode === "navigate") {
          return await caches.match("/login") || await caches.match("/") || Response.error();
        }
        return Response.error();
      }),
  );
});
