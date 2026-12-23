const prefix = "gnouf-" + self.registration.scope + "-",
  cache = prefix + "2ad647701bceab",
  files = ["assets/app-DYMyQqDn.css","assets/app-xhH2o23b.js","assets/drag-measure-B_LUrSPp.js","assets/layout-fetched-C-WMF_Eo.js","assets/measure-nf-yfWsv.js","assets/zip.js-CCvws2Uz.js","avatars.json","avatars/level-01/tourisgnouf.webp","avatars/level-06/culture.webp","avatars/level-06/gastronomie.webp","avatars/level-06/snack.webp","avatars/level-06/vie-locale.webp","avatars/level-11/culture.webp","avatars/level-11/gastronomie.webp","avatars/level-11/snack.webp","avatars/level-11/vie-locale.webp","avatars/level-16/culture.webp","avatars/level-16/gastronomie.webp","avatars/level-16/snack.webp","avatars/level-16/vie-locale.webp","avatars/level-21/culture.webp","avatars/level-21/gastronomie.webp","avatars/level-21/snack.webp","avatars/level-21/vie-locale.webp","avatars/level-26/culture.webp","avatars/level-26/gastronomie.webp","avatars/level-26/snack.webp","avatars/level-26/vie-locale.webp","catalogue.json","figurine.webp","icon180.png","icon192.png","icon512.png","index.html","manifest.webmanifest"];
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
    e.request.mode === "navigate" &&
    [
      self.registration.scope,
      new URL("index.html", self.registration.scope).href,
    ].includes(e.request.url.split(/[?#]/)[0])
      ? new URL("index.html", self.registration.scope).href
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
      return (
        local ||
        fetch(e.request).catch(
          () => new Response("Page indisponible", { status: 404 }),
        )
      );
    })(),
  );
};

self.onmessage = (event) => {
  if (
    event.data?.type === "ACTIVATE_UPDATE" &&
    event.source &&
    new URL(event.source.url).origin === self.location.origin
  )
    self.skipWaiting();
};
