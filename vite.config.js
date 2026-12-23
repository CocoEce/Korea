import tailwindcss from "@tailwindcss/vite";
import { loadEnv } from "vite";
import {
  MAX_BATCH_SIZE,
  resolveCoordinatesBatch,
} from "./server/maps-resolver/resolver.mjs";

function mapsResolverMiddleware(apiKey) {
  return async (req, res, next) => {
    const pathname = new URL(req.url ?? "/", "http://127.0.0.1").pathname;
    if (req.method === "GET" && pathname.endsWith("/api/maps/health")) {
      res.writeHead(200, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
      });
      res.end(
        JSON.stringify({
          ok: true,
          configured: Boolean(apiKey.trim()),
          maxBatchSize: MAX_BATCH_SIZE,
        }),
      );
      return;
    }
    if (
      req.method === "POST" &&
      pathname.endsWith("/api/maps/resolve-coordinates")
    ) {
      try {
        const chunks = [];
        let bytes = 0;
        for await (const chunk of req) {
          bytes += chunk.length;
          if (bytes > 64 * 1024) {
            res.writeHead(413, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ error: "BODY_TOO_LARGE" }));
            return;
          }
          chunks.push(chunk);
        }
        const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
        const result = await resolveCoordinatesBatch(body?.places, { apiKey });
        res.writeHead(200, {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "no-store",
        });
        res.end(JSON.stringify(result));
      } catch (err) {
        const status = Number(err?.status) || 500;
        const code = err?.code || err?.message || "RESOLVER_ERROR";
        res.writeHead(status, {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "no-store",
        });
        res.end(JSON.stringify({ error: code }));
      }
      return;
    }
    next();
  };
}

function mapsResolverPlugin(mode) {
  const env = loadEnv(mode, process.cwd(), "");
  const apiKey = process.env.MAPS_API_KEY ?? env.MAPS_API_KEY ?? "";
  return {
    name: "gnouf-maps-resolver",
    configureServer(server) {
      server.middlewares.use(mapsResolverMiddleware(apiKey));
    },
    configurePreviewServer(server) {
      server.middlewares.use(mapsResolverMiddleware(apiKey));
    },
  };
}

export default ({ mode }) => ({
  base: "./",
  appType: "mpa",
  plugins: [tailwindcss(), mapsResolverPlugin(mode)],
  build: {
    rollupOptions: {
      input: { app: "index.html" },
    },
  },
});
