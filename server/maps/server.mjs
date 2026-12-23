import { OAuth2Client } from "google-auth-library";
import { CloudStore, CloudSecrets } from "./store.mjs";
import { GoogleProvider } from "./google.mjs";
import { MapsService } from "./service.mjs";
import { createMapsServer } from "./http.mjs";
import http from "node:http";
const env = process.env;
if (env.MAPS_DEPLOYMENT_APPROVED !== "yes") {
  http
    .createServer((req, res) => {
      res.writeHead(req.url === "/health" ? 200 : 503, {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      });
      res.end(
        JSON.stringify({
          enabled: false,
          error: "DEPLOYMENT_DISABLED_PENDING_USER_APPROVAL",
        }),
      );
    })
    .listen(Number(env.PORT ?? 8080), env.K_SERVICE ? "0.0.0.0" : "127.0.0.1");
} else {
  if (env.GOOGLE_CLOUD_PROJECT !== "gnouf-in-korea")
    throw Error("PROJECT_NOT_APPROVED");
  const baseURL = new URL(env.SERVICE_URL),
    frontendURL = new URL(env.FRONTEND_URL);
  if (
    baseURL.protocol !== "https:" ||
    baseURL.pathname !== "/" ||
    baseURL.search ||
    baseURL.hash ||
    baseURL.username ||
    frontendURL.href !== "https://cocoece.github.io/Korea/"
  )
    throw Error("SERVICE_URL_INVALID");
  const secrets = new CloudSecrets(env.GOOGLE_CLOUD_PROJECT),
    store = new CloudStore(env.GOOGLE_CLOUD_PROJECT),
    url = baseURL.origin;
  const google = new GoogleProvider({
    secrets,
    baseURL: url,
    paidCallsApproved: env.MAPS_PAID_CALLS_APPROVED === "yes",
  });
  const service = new MapsService({
    store,
    google,
    setupCode: () => secrets.read("gnouf-maps-invite"),
  });
  const verifier = new OAuth2Client();
  const server = createMapsServer({
    service,
    frontendURL: frontendURL.href,
    verifyTick: async (authorization) => {
      if (
        !authorization?.startsWith("Bearer ") ||
        !env.SCHEDULER_SERVICE_ACCOUNT
      )
        throw Error("SCHEDULER_AUTH_REQUIRED");
      const ticket = await verifier.verifyIdToken({
        idToken: authorization.slice(7),
        audience: url,
      });
      const p = ticket.getPayload();
      if (p.email !== env.SCHEDULER_SERVICE_ACCOUNT || !p.email_verified)
        throw Error("SCHEDULER_AUTH_REQUIRED");
    },
  });
  server.listen(Number(env.PORT ?? 8080), "0.0.0.0");
}
