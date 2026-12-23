import { FileStore } from "./store.mjs";
import { GoogleMapsProvider } from "./google.mjs";
import { MapsOAuthService } from "./service.mjs";
import { createMapsServer } from "./http.mjs";

const env = process.env;
const PORT = Number(env.PORT ?? 8080);
const HOST = env.HOST ?? (env.K_SERVICE ? "0.0.0.0" : "127.0.0.1");
const SERVICE_URL = (env.SERVICE_URL ?? `http://127.0.0.1:${PORT}`).replace(
  /\/$/,
  "",
);
const FRONTEND_URL = env.FRONTEND_URL ?? "https://cocoece.github.io/Korea/";
const ALLOWED_ORIGINS = (
  env.ALLOWED_ORIGINS ??
  `${new URL(FRONTEND_URL).origin},http://127.0.0.1:4173,http://127.0.0.1:4174,http://127.0.0.1:4175,http://localhost:4175`
)
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

const store = new FileStore(env.MAPS_STATE_DIR);
const google = new GoogleMapsProvider({
  clientId: env.GOOGLE_OAUTH_CLIENT_ID ?? "",
  clientSecret: env.GOOGLE_OAUTH_CLIENT_SECRET ?? "",
  mapsApiKey: env.MAPS_API_KEY ?? "",
  callbackUrl: `${SERVICE_URL}/callback`,
  getRefreshToken: () => store.getRefreshToken(),
  setRefreshToken: (t) => store.setRefreshToken(t),
  clearRefreshToken: () => store.clearRefreshToken(),
});

const service = new MapsOAuthService({
  store,
  google,
  setupCode: env.MAPS_SETUP_CODE ?? "",
  maxDailyPlaces: Number(env.MAPS_MAX_DAILY_PLACES ?? 250),
  maxMonthlyPlaces: Number(env.MAPS_MAX_MONTHLY_PLACES ?? 2000),
});

createMapsServer({
  service,
  frontendURL: FRONTEND_URL,
  allowedOrigins: ALLOWED_ORIGINS,
}).listen(PORT, HOST, () => {
  console.log(`Gnouf Maps OAuth backend listening on http://${HOST}:${PORT}`);
});
