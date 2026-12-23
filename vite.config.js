import tailwindcss from "@tailwindcss/vite";
import { loadEnv } from "vite";
import { FileStore } from "./server/maps/store.mjs";
import { GoogleMapsProvider } from "./server/maps/google.mjs";
import { MapsOAuthService } from "./server/maps/service.mjs";
import { createMapsRequestHandler } from "./server/maps/http.mjs";

function mapsBackendPlugin(mode) {
  const env = loadEnv(mode, process.cwd(), "");
  const get = (key) => process.env[key] ?? env[key] ?? "";

  const createHandler = (port, basePath = "/") => {
    const store = new FileStore(get("MAPS_STATE_DIR") || undefined);
    const origin = `http://127.0.0.1:${port}`;
    const prefix = basePath === "/" ? "/api/maps" : `${basePath.replace(/\/$/, "")}/api/maps`;
    const google = new GoogleMapsProvider({
      clientId: get("GOOGLE_OAUTH_CLIENT_ID"),
      clientSecret: get("GOOGLE_OAUTH_CLIENT_SECRET"),
      mapsApiKey: get("MAPS_API_KEY"),
      callbackUrl: get("GOOGLE_OAUTH_CALLBACK_URL") || `${origin}${prefix}/callback`,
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
    const handler = createMapsRequestHandler({
      service,
      frontendURL: `${origin}${basePath}`,
      allowedOrigins: [
        origin,
        `http://localhost:${port}`,
        "http://127.0.0.1:4173",
        "http://127.0.0.1:4174",
        "http://127.0.0.1:4175",
        "http://localhost:4175",
        "https://cocoece.github.io",
      ],
      routePrefix: "/api/maps",
    });
    return async (req, res, next) => {
      const handled = await handler(req, res);
      if (!handled) next();
    };
  };

  return {
    name: "gnouf-maps-oauth-backend",
    configureServer(server) {
      server.middlewares.use(createHandler(4175, "/"));
    },
    configurePreviewServer(server) {
      const port = server.config.preview?.port ?? 4173;
      const base = server.config.base && server.config.base !== "./" ? server.config.base : "/";
      server.middlewares.use(createHandler(port, base));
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
