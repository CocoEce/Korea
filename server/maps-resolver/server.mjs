import { createServer } from "node:http";
import { MAX_BATCH_SIZE, resolveCoordinatesBatch } from "./resolver.mjs";

const PORT = Number(process.env.PORT ?? 8080);
const HOST = process.env.HOST ?? "0.0.0.0";
const MAX_BODY_BYTES = 64 * 1024;
const MAX_DAILY_PLACES = Number(process.env.MAPS_MAX_DAILY_PLACES ?? 250);
const ALLOWED_ORIGINS = new Set(
  (
    process.env.ALLOWED_ORIGINS ??
    "https://cocoece.github.io,http://127.0.0.1:4173,http://127.0.0.1:4174,http://127.0.0.1:4175,http://localhost:4173,http://localhost:4175,http://localhost:5173"
  )
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean),
);

let quotaDay = new Date().toISOString().slice(0, 10);
let dailyCount = 0;

function consumeQuota(count) {
  const today = new Date().toISOString().slice(0, 10);
  if (today !== quotaDay) {
    quotaDay = today;
    dailyCount = 0;
  }
  if (dailyCount + count > MAX_DAILY_PLACES) return false;
  dailyCount += count;
  return true;
}

function corsHeaders(origin) {
  const headers = {
    "Cache-Control": "no-store",
    "Referrer-Policy": "no-referrer",
    Vary: "Origin",
  };
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS";
    headers["Access-Control-Allow-Headers"] = "Content-Type";
  }
  return headers;
}

function sendJson(res, status, payload, origin) {
  res.writeHead(status, {
    ...corsHeaders(origin),
    "Content-Type": "application/json; charset=utf-8",
  });
  res.end(JSON.stringify(payload));
}

async function readJsonBody(req) {
  const chunks = [];
  let bytes = 0;
  for await (const chunk of req) {
    bytes += chunk.length;
    if (bytes > MAX_BODY_BYTES) {
      throw Object.assign(new Error("BODY_TOO_LARGE"), { status: 413 });
    }
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw Object.assign(new Error("INVALID_JSON"), { status: 400 });
  }
}

export function createResolverServer({
  apiKey = process.env.MAPS_API_KEY ?? "",
  fetcher = fetch,
} = {}) {
  return createServer(async (req, res) => {
    const origin = req.headers.origin;
    if (origin && !ALLOWED_ORIGINS.has(origin)) {
      sendJson(res, 403, { error: "ORIGIN_NOT_ALLOWED" }, "");
      return;
    }
    if (req.method === "OPTIONS") {
      res.writeHead(204, corsHeaders(origin));
      res.end();
      return;
    }

    const pathname = new URL(req.url ?? "/", "http://127.0.0.1").pathname;
    if (req.method === "GET" && pathname === "/health") {
      sendJson(
        res,
        200,
        {
          ok: true,
          configured: Boolean(apiKey.trim()),
          maxBatchSize: MAX_BATCH_SIZE,
        },
        origin,
      );
      return;
    }

    if (req.method === "POST" && pathname === "/resolve-coordinates") {
      try {
        const body = await readJsonBody(req);
        const places = body?.places;
        if (!Array.isArray(places) || !places.length || places.length > MAX_BATCH_SIZE) {
          sendJson(res, 400, { error: "INVALID_BATCH" }, origin);
          return;
        }
        if (!apiKey.trim()) {
          sendJson(res, 503, { error: "RESOLVER_KEY_MISSING" }, origin);
          return;
        }
        if (!consumeQuota(places.length)) {
          sendJson(res, 429, { error: "COORDINATES_QUOTA_REACHED" }, origin);
          return;
        }
        const result = await resolveCoordinatesBatch(places, { apiKey, fetcher });
        sendJson(res, 200, result, origin);
      } catch (err) {
        const status = Number(err?.status) || 500;
        const code = err?.code || err?.message || "RESOLVER_ERROR";
        sendJson(res, status, { error: code }, origin);
      }
      return;
    }

    sendJson(res, 404, { error: "NOT_FOUND" }, origin);
  });
}

if (import.meta.url === `file://${process.argv[1]?.replaceAll("\\", "/")}`) {
  createResolverServer().listen(PORT, HOST, () => {
    console.log(`Gnouf Maps Resolver listening on http://${HOST}:${PORT}`);
  });
}
