const prefix = "gnouf-" + self.registration.scope + "-",
  cache = prefix + "5bbbcd80d8e9a8",
  files = ["assets/drag-measure-Ct9LSgXC.js","assets/index-CyJI5JTz.css","assets/index-DflPduAG.js","assets/layout-fetched-CcvV_KnM.js","assets/measure-C6XxQ9am.js","assets/seoul-CJyIp-Z_.svg","assets/zip.js-DHI_SeVN.js","catalogue.json","figurine.webp","icon180.png","icon192.png","icon512.png","index.html","manifest.webmanifest"];
self.oninstall = (e) =>
  e.waitUntil(
    caches
      .open(cache)
      .then((c) =>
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
  const key = e.request.mode === "navigate" ? "index.html" : e.request;
  e.respondWith(
    (async () => {
      const c = await caches.open(cache),
        local = await c.match(key, { ignoreSearch: true });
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
