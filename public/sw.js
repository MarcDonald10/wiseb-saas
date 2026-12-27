/*
 * Service worker de WISED : permet d'ouvrir l'application magasinier et le badgeage sans réseau.
 * - Pages : réseau d'abord, copie gardée en cache en repli.
 * - Fichiers de l'application (_next/static, polices, icônes) : cache d'abord, ils ne changent jamais de contenu.
 * Les données ne passent pas ici : elles restent sur le téléphone et partent avec la file d'envoi.
 */
const VERSION = "wised-v1";
const PAGES = ["/magasin", "/badgeage", "/login"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(VERSION).then((cache) => Promise.all(PAGES.map((p) => cache.add(p).catch(() => undefined)))).then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((cles) => Promise.all(cles.filter((c) => c !== VERSION).map((c) => caches.delete(c)))).then(() => self.clients.claim()),
  );
});

const statique = (url) => url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icones/") || /\.(woff2?|png|svg|ico|webmanifest)$/.test(url.pathname);

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (statique(url)) {
    event.respondWith(
      caches.match(req).then((trouve) => trouve || fetch(req).then((rep) => {
        if (rep.ok) caches.open(VERSION).then((c) => c.put(req, rep.clone()));
        return rep;
      })),
    );
    return;
  }

  if (req.mode === "navigate" || req.headers.get("accept")?.includes("text/html")) {
    event.respondWith(
      fetch(req)
        .then((rep) => {
          if (rep.ok) {
            const copie = rep.clone();
            caches.open(VERSION).then((c) => c.put(req, copie));
          }
          return rep;
        })
        .catch(() =>
          caches.match(req, { ignoreSearch: true }).then((trouve) => trouve || caches.match(url.pathname.startsWith("/badgeage") ? "/badgeage" : "/magasin")),
        ),
    );
    return;
  }

  // Données de rendu de Next.js (navigation côté client) : réseau, puis cache.
  event.respondWith(
    fetch(req)
      .then((rep) => {
        if (rep.ok) {
          const copie = rep.clone();
          caches.open(VERSION).then((c) => c.put(req, copie));
        }
        return rep;
      })
      .catch(() => caches.match(req).then((trouve) => trouve || new Response("", { status: 503, statusText: "Hors ligne" }))),
  );
});
