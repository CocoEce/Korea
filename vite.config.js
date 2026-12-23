import http from "node:http";
import tailwindcss from "@tailwindcss/vite";
import { loadEnv } from "vite";
import { FileStore } from "./server/maps/store.mjs";
import { GoogleMapsProvider } from "./server/maps/google.mjs";
import { MapsOAuthService } from "./server/maps/service.mjs";
import { createMapsRequestHandler } from "./server/maps/http.mjs";

function mapsBackendPlugin(mode) {
  const env = loadEnv(mode, process.cwd(), "");
  const get = (key) => process.env[key] ?? env[key] ?? "";

  const createBackend = (port, basePath = "/") => {
    const store = new FileStore(get("MAPS_STATE_DIR") || undefined);
    const origin = `http://127.0.0.1:${port}`;
    const prefix =
      basePath === "/" ? "/api/maps" : `${basePath.replace(/\/$/, "")}/api/maps`;
    const callbackUrl =
      get("GOOGLE_OAUTH_CALLBACK_URL") || `${origin}${prefix}/callback`;
    const google = new GoogleMapsProvider({
      clientId: get("GOOGLE_OAUTH_CLIENT_ID"),
      clientSecret: get("GOOGLE_OAUTH_CLIENT_SECRET"),
      mapsApiKey: get("MAPS_API_KEY"),
      callbackUrl,
      getRefreshToken: () => store.getRefreshToken(),
      setRefreshToken: (t) => store.setRefreshToken(t),
      clearRefreshToken: () => store.clearRefreshToken(),
    });
    const service = new MapsOAuthService({
      store,
      google,
      setupCode: get("MAPS_SETUP_CODE"),
      maxDailyPlaces: Number(get("MAPS_MAX_DAILY_PLACES") || 250),
      maxMonthlyPlaces: Number(get("MAPS_MAX_MONTHLY_PLACES") || 2000),
    });
    const allowedOrigins = [
      origin,
      `http://localhost:${port}`,
      "http://127.0.0.1:4173",
      "http://127.0.0.1:4174",
      "http://127.0.0.1:4175",
      "http://localhost:4175",
      "https://cocoece.github.io",
    ];
    const frontendURL = `${origin}${basePath}`;
    const apiHandler = createMapsRequestHandler({
      service,
      frontendURL,
      allowedOrigins,
      routePrefix: "/api/maps",
    });
    const directCallbackHandler = createMapsRequestHandler({
      service,
      frontendURL,
      allowedOrigins,
    });
    return {
      callbackUrl,
      middleware: async (req, res, next) => {
        const handled = await apiHandler(req, res);
        if (!handled) next();
      },
      directCallbackHandler,
    };
  };

  return {
    name: "gnouf-maps-oauth-backend",
    configureServer(server) {
      const { callbackUrl, middleware, directCallbackHandler } =
        createBackend(4175, "/");
      server.middlewares.use(middleware);

      try {
        const parsed = new URL(callbackUrl);
        const cbPort = Number(parsed.port || 80);
        if (
          ["localhost", "127.0.0.1"].includes(parsed.hostname) &&
          cbPort !== 4175 &&
          cbPort > 0
        ) {
          const cbServer = http.createServer(async (req, res) => {
            const handled = await directCallbackHandler(req, res);
            if (!handled) {
              res.writeHead(404);
              res.end();
            }
          });
          cbServer.on("error", () => {});
          cbServer.listen(cbPort, parsed.hostname);
          server.httpServer?.on("close", () => cbServer.close());
        }
      } catch {}
    },
    configurePreviewServer(server) {
      const port = server.config.preview?.port ?? 4173;
      const base =
        server.config.base && server.config.base !== "./"
          ? server.config.base
          : "/";
      const { middleware } = createBackend(port, base);
      server.middlewares.use(middleware);
    },
  };
}

export default ({ mode }) => ({
  base: "./",
  appType: "mpa",
  plugins: [tailwindcss(), mapsBackendPlugin(mode)],
  build: {
    rollupOptions: {
      input: { app: "index.html" },
    },
  },
});
