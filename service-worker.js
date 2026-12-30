const CACHE_NAME = "explora-maipo-v7-operational-review";
const APP_SHELL = [
  "./",
  "index.html",
  "explora.html",
  "planifica.html",
  "servicios.html",
  "operations-core.js",
  "operations-config.js",
  "operations.js",
  "operations.css",
  "services.js",
  "condiciones.html",
  "mapa.html",
  "naturaleza.html",
  "acerca.html",
  "guide.css",
  "guide.js",
  "editorial.css",
  "assets/fonts/alegreya.ttf",
  "assets/fonts/alegreya-italic.ttf",
  "assets/fonts/chivo.ttf",
  "styles.css",
  "app.js",
  "manifest.webmanifest",
  "assets/icon.svg",
  "data/places.json",
  "data/routes.json",
  "visitor-guide.css",
  "visitor-guide.js",
  "territory-map.css",
  "territory-map.js",
  "assets/vendor/maplibre-gl.js",
  "assets/vendor/maplibre-gl.css",
  "data/map/localities.geojson",
  "data/map/boundary.geojson",
  "data/map/protected.geojson",
  "data/map/zoit.geojson",
  "data/map/manifest.json"
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((key) => key.startsWith("explora-maipo-") && key !== CACHE_NAME).map((key) => caches.delete(key))))
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  // External map tiles use the browser's normal HTTP cache, never a PWA cache.
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  // Operational records are never served from the service worker cache.
  if (url.pathname.endsWith("/data/operations.json") || url.pathname.endsWith("/api/public")) return;
  const shellUrls = APP_SHELL.map((path) => new URL(path, self.registration.scope).href);
  if (!shellUrls.includes(url.href) && event.request.mode !== "navigate") return;
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response.ok) {
          const clone = response.clone();
          event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone)));
        }
        return response;
      })
      .catch(async () => (await caches.match(event.request)) ||
        (event.request.mode === "navigate" ? new Response('<!doctype html><html lang="es"><meta charset="utf-8"><title>Sin conexión</title><h1>Esta página no está disponible sin conexión</h1><p>Conéctate para cargar esta ficha. No uses contenido guardado para confirmar condiciones de acceso.</p></html>', {status:503,headers:{'Content-Type':'text/html; charset=utf-8'}}) : Response.error()))
  );
});
