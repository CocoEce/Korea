import http from "node:http";
import { safeError } from "./service.mjs";

const MAX_BODY_BYTES = 64 * 1024;

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

export function createMapsRequestHandler({
  service,
  frontendURL,
  allowedOrigins,
  routePrefix = "",
}) {
  const origins = new Set(
    allowedOrigins ?? [new URL(frontendURL).origin],
  );
  const attempts = new Map();

  return async function handleMapsRequest(req, res) {
    const reqUrl = new URL(req.url ?? "/", "http://local.invalid");
    let pathname = reqUrl.pathname;
    if (routePrefix) {
      const idx = pathname.indexOf(routePrefix);
      if (idx < 0) return false;
      pathname = pathname.slice(idx + routePrefix.length) || "/";
    }

    const origin = req.headers.origin;
    const corsOk = !origin || origins.has(origin);

    const send = (status, value, html = false) => {
      res.writeHead(status, {
        "Content-Type": html
          ? "text/html; charset=utf-8"
          : "application/json; charset=utf-8",
        "Cache-Control": "no-store",
        "Referrer-Policy": "no-referrer",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy":
          "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'",
        ...(origin && origins.has(origin)
          ? {
              "Access-Control-Allow-Origin": origin,
              Vary: "Origin",
              "Access-Control-Allow-Headers": "Authorization, Content-Type",
              "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
            }
          : {}),
      });
      res.end(html ? value : JSON.stringify(value));
    };

    try {
      if (req.method === "OPTIONS") {
        if (!corsOk) {
          send(403, { error: "ORIGIN_REJECTED" });
          return true;
        }
        send(204, "");
        return true;
      }

      if (pathname === "/health" && req.method === "GET") {
        send(200, service.health());
        return true;
      }

      if (pathname === "/callback" && req.method === "GET") {
        const errorParam = reqUrl.searchParams.get("error");
        const state = reqUrl.searchParams.get("state");
        const code = reqUrl.searchParams.get("code");
        if (errorParam || !state || !code || state.length > 200 || code.length > 4096) {
          const link = escapeHtml(frontendURL);
          send(
            400,
            `<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Connexion annulée</title><body style="font-family:system-ui;padding:24px;background:#faf9f4;color:#143b3c"><h1>Connexion Google non finalisée</h1><p>L’autorisation a été annulée ou refusée. Aucune donnée Gnouf n’a été modifiée.</p><p><a href="${link}" style="display:inline-block;padding:12px 18px;background:#134a48;color:#fff;border-radius:12px;text-decoration:none">Revenir à Gnouf</a></p></body></html>`,
            true,
          );
          return true;
        }
        await service.callback(state, code);
        const link = escapeHtml(frontendURL);
        send(
          200,
          `<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="refresh" content="1;url=${link}"><title>Google connecté</title><body style="font-family:system-ui;padding:24px;background:#faf9f4;color:#143b3c"><h1>Compte Google connecté</h1><p>Redirection vers Gnouf en cours… (sur iPhone, rouvre l’icône PWA si besoin).</p><p><a href="${link}" style="display:inline-block;padding:12px 18px;background:#134a48;color:#fff;border-radius:12px;text-decoration:none">Revenir à Gnouf</a></p></body></html>`,
          true,
        );
        return true;
      }

      if (!corsOk) {
        send(403, { error: "ORIGIN_REJECTED" });
        return true;
      }

      const bearer = req.headers.authorization?.match(
        /^Bearer ([A-Za-z0-9_-]{20,200})$/,
      )?.[1];

      let body = {};
      if (req.method === "POST") {
        let raw = "";
        for await (const chunk of req) {
          raw += chunk;
          if (Buffer.byteLength(raw) > MAX_BODY_BYTES) {
            send(413, { error: "BODY_TOO_LARGE" });
            return true;
          }
        }
        if (raw.trim()) {
          body = JSON.parse(raw);
          if (!body || Array.isArray(body) || typeof body !== "object") {
            throw Error("BODY_INVALID");
          }
        }
      }

      if (pathname === "/connect" && req.method === "POST") {
        const minute = Math.floor(Date.now() / 60000);
        const key = req.socket?.remoteAddress ?? "local";
        const prior = attempts.get(key);
        attempts.set(key, {
          minute,
          n: prior?.minute === minute ? prior.n + 1 : 1,
        });
        if (attempts.size > 1000) attempts.clear();
        if (attempts.get(key)?.n > 10) {
          send(429, { error: "TOO_MANY_ATTEMPTS" });
          return true;
        }
        send(200, await service.connect(body.setupCode ?? ""));
        return true;
      }

      if (pathname === "/pair" && req.method === "POST") {
        send(200, await service.pair(bearer));
        return true;
      }

      if (pathname === "/status" && req.method === "GET") {
        send(200, await service.status(bearer));
        return true;
      }

      if (pathname === "/sync" && req.method === "POST") {
        send(200, await service.sync(bearer));
        return true;
      }

      if (pathname === "/snapshot" && req.method === "GET") {
        send(200, await service.snapshot(bearer));
        return true;
      }

      if (pathname === "/coordinates" && req.method === "POST") {
        send(200, await service.coordinates(bearer, body.places));
        return true;
      }

      if (pathname === "/disconnect" && req.method === "POST") {
        send(200, await service.disconnect(bearer));
        return true;
      }

      send(404, { error: "NOT_FOUND" });
      return true;
    } catch (e) {
      const code = safeError(e);
      const status =
        code === "CONNECTION_REQUIRED" || code === "GOOGLE_CONSENT_EXPIRED"
          ? 401
          : code === "MAPS_API_KEY_INVALID" || code === "MAPS_API_NOT_ENABLED"
            ? 403
            : code === "OAUTH_NOT_CONFIGURED" || code === "RESOLVER_KEY_MISSING"
              ? 503
              : code === "COORDINATES_QUOTA_REACHED" ||
                  code === "GOOGLE_COOLDOWN_ACTIVE"
                ? 429
                : 409;
      send(status, { error: code });
      return true;
    }
  };
}

export function createMapsServer(options) {
  const handler = createMapsRequestHandler(options);
  return http.createServer(async (req, res) => {
    const handled = await handler(req, res);
    if (!handled) {
      res.writeHead(404, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "NOT_FOUND" }));
    }
  });
}
