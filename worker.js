const prefix = "gnouf-" + self.registration.scope + "-",
  cache = prefix + "HASH",
  files = FILES;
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
    e.request.method !== "GET" ||
    e.request.headers.has("range") ||
    e.request.url.split("?")[0].endsWith(".mp4")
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
