import http from "node:http";
import { safeError } from "./service.mjs";
export function createMapsServer({ service, frontendURL, verifyTick }) {
  const allowed = new URL(frontendURL).origin,
    attempts = new Map();
  return http.createServer(async (req, res) => {
    const send = (status, value, html = false) => {
      res.writeHead(status, {
        "Content-Type": html ? "text/html; charset=utf-8" : "application/json",
        "Cache-Control": "no-store",
        "Referrer-Policy": "no-referrer",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy":
          "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'",
        ...(req.headers.origin === allowed
          ? {
              "Access-Control-Allow-Origin": allowed,
              Vary: "Origin",
              "Access-Control-Allow-Headers": "Authorization, Content-Type",
              "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
            }
          : {}),
      });
      res.end(html ? value : JSON.stringify(value));
    };
    try {
      const u = new URL(req.url, "http://local.invalid"),
        bearer = req.headers.authorization?.match(
          /^Bearer ([A-Za-z0-9_-]{20,200})$/,
        )?.[1];
      if (u.pathname === "/health" && req.method === "GET")
        return send(200, { ok: true });
      if (u.pathname === "/callback" && req.method === "GET") {
        const state = u.searchParams.get("state"),
          code = u.searchParams.get("code");
        if (!state || !code || state.length > 200 || code.length > 4096)
          throw Error("GOOGLE_CONSENT_CANCELLED");
        await service.callback(state, code);
        const link = frontendURL
          .replaceAll("&", "&amp;")
          .replaceAll('"', "&quot;")
          .replaceAll("<", "&lt;");
        return send(
          200,
          `<!doctype html><html lang="fr"><meta name="viewport" content="width=device-width"><title>Gnouf connecté</title><body><h1>Google est connecté</h1><p>Retourne dans Gnouf depuis son icône sur ton iPhone pour retrouver tes données.</p><a href="${link}">Revenir à Gnouf</a></body></html>`,
          true,
        );
      }
      if (u.pathname === "/internal/tick" && req.method === "POST") {
        await verifyTick(req.headers.authorization);
        await service.tick();
        return send(200, { ok: true });
      }
      if (req.headers.origin !== allowed)
        return send(403, { error: "ORIGIN_REJECTED" });
      if (req.method === "OPTIONS") return send(204, {});
      let body = {};
      if (req.method === "POST") {
        if (!req.headers["content-type"]?.startsWith("application/json"))
          throw Error("JSON_REQUIRED");
        let text = "";
        for await (const chunk of req) {
          text += chunk;
          if (Buffer.byteLength(text) > 8192) throw Error("BODY_TOO_LARGE");
        }
        body = JSON.parse(text || "{}");
        if (!body || Array.isArray(body) || typeof body !== "object")
          throw Error("BODY_INVALID");
      }
      const allowedKeys =
        u.pathname === "/connect"
          ? ["setupCode"]
          : u.pathname === "/coordinates"
            ? ["cids"]
            : [];
      if (Object.keys(body).some((k) => !allowedKeys.includes(k)))
        throw Error("BODY_FIELDS_REJECTED");
      if (u.pathname === "/connect" && req.method === "POST") {
        const minute = Math.floor(Date.now() / 60000),
          key = req.socket.remoteAddress,
          prior = attempts.get(key);
        attempts.set(key, {
          minute,
          n: prior?.minute === minute ? prior.n + 1 : 1,
        });
        if (attempts.size > 1000) attempts.clear();
        if (attempts.get(key)?.n > 5)
          return send(429, { error: "TOO_MANY_ATTEMPTS" });
        return send(200, await service.connect(body.setupCode));
      }
      if (u.pathname === "/pair" && req.method === "POST")
        return send(200, await service.pair(bearer));
      if (u.pathname === "/status" && req.method === "GET")
        return send(200, await service.status(bearer));
      if (u.pathname === "/snapshot" && req.method === "GET")
        return send(200, await service.snapshot(bearer));
      if (u.pathname === "/sync" && req.method === "POST")
        return send(200, await service.sync(bearer));
      if (u.pathname === "/coordinates" && req.method === "POST")
        return send(200, await service.coordinates(bearer, body.cids));
      if (u.pathname === "/disconnect" && req.method === "POST")
        return send(200, await service.disconnect(bearer));
      return send(404, { error: "NOT_FOUND" });
    } catch (e) {
      return send(409, { error: safeError(e) });
    }
  });
}
