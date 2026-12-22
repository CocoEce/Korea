const prefix = "gnouf-" + self.registration.scope + "-",
  cache = prefix + "76e33df6af4ff8",
  files = ["assets/app-B2yTZMry.js","assets/app-CFySA1r6.css","assets/client-DNOk70Ry.js","assets/drag-measure-j_gkyaWX.js","assets/layout-fetched-xrRfyca0.js","assets/measure-Ckfbj18F.js","assets/progression-D78Qenlg.css","assets/progression-DBh0u7O-.js","assets/zip.js-D6WX6mEl.js","avatars.json","avatars/level-01/tourisgnouf.webp","avatars/level-06/culture.webp","avatars/level-06/gastronomie.webp","avatars/level-06/snack.webp","avatars/level-06/vie-locale.webp","avatars/level-11/culture.webp","avatars/level-11/gastronomie.webp","avatars/level-11/snack.webp","avatars/level-11/vie-locale.webp","avatars/level-16/culture.webp","avatars/level-16/gastronomie.webp","avatars/level-16/snack.webp","avatars/level-16/vie-locale.webp","avatars/level-21/culture.webp","avatars/level-21/gastronomie.webp","avatars/level-21/snack.webp","avatars/level-21/vie-locale.webp","avatars/level-26/culture.webp","avatars/level-26/gastronomie.webp","avatars/level-26/snack.webp","avatars/level-26/vie-locale.webp","catalogue.json","figurine.webp","icon180.png","icon192.png","icon512.png","index.html","manifest.webmanifest","progression.html"];
self.oninstall = (e) =>
  e.waitUntil(
    caches.open(cache).then((c) =>
      c.addAll(
        files.map(
          (f) =>
            new Request(new URL(f, self.registration.scope), {
              cache: "reload",
            }),
        ),
      ),
    ),
  );
self.onactivate = (e) =>
  e.waitUntil(
    (async () => {
      for (const k of await caches.keys())
        if (k.startsWith(prefix) && k !== cache) await caches.delete(k);
      await self.clients.claim();
    })(),
  );
self.onfetch = (e) => {
  if (
    !e.request.url.startsWith(self.registration.scope) ||
    e.request.method !== "GET"
  )
    return;
  const key =
    e.request.mode === "navigate"
      ? new URL(
          new URL(e.request.url).pathname ===
            new URL("progression.html", self.registration.scope).pathname
            ? "progression.html"
            : "index.html",
          self.registration.scope,
        ).href
      : e.request;
  e.respondWith(
    (async () => {
      const c = await caches.open(cache),
        local = await c.match(key, { ignoreSearch: true, ignoreVary: true });
      if (e.request.url.split("?")[0].endsWith("/catalogue.json")) {
        try {
          const r = await fetch(e.request, { cache: "no-store" });
          if (r.ok) return r;
        } catch {}
      }
      return local || fetch(e.request);
    })(),
  );
};

self.onmessage=(event)=>{if(event.data?.type==="ACTIVATE_UPDATE"&&event.source&&new URL(event.source.url).origin===self.location.origin)self.skipWaiting();};
