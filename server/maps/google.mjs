import { OAuth2Client } from "google-auth-library";
import { readGnoufArchives } from "./export-reader.mjs";
export const SCOPE =
  "https://www.googleapis.com/auth/dataportability.saved.collections";
export class GoogleProvider {
  constructor({
    secrets,
    baseURL,
    paidCallsApproved = false,
    fetcher = fetch,
  }) {
    Object.assign(this, { secrets, baseURL, paidCallsApproved, fetcher });
  }
  async client() {
    if (!this.oauth) {
      const config = JSON.parse(await this.secrets.read("gnouf-maps-oauth"));
      const web = config.web ?? config;
      if (
        !web.client_id ||
        !web.client_secret ||
        web.project_id !== "gnouf-in-korea"
      )
        throw Error("OAUTH_CONFIG_INVALID");
      this.oauth = new OAuth2Client({
        clientId: web.client_id,
        clientSecret: web.client_secret,
        redirectUri: this.baseURL + "/callback",
      });
    }
    return this.oauth;
  }
  async consent(state) {
    const client = await this.client(),
      verifier = await client.generateCodeVerifierAsync();
    return {
      verifier: verifier.codeVerifier,
      url: client.generateAuthUrl({
        scope: [SCOPE],
        access_type: "offline",
        include_granted_scopes: false,
        prompt: "consent",
        state,
        code_challenge: verifier.codeChallenge,
        code_challenge_method: "S256",
      }),
    };
  }
  async exchange(code, verifier) {
    const c = await this.client();
    const { tokens } = await c.getToken({
      code,
      codeVerifier: verifier,
      redirect_uri: this.baseURL + "/callback",
    });
    if (!tokens.refresh_token || !tokens.scope?.split(" ").includes(SCOPE))
      throw Error("GOOGLE_CONSENT_INCOMPLETE");
    await this.secrets.writeRefresh(tokens.refresh_token);
    c.setCredentials(tokens);
    return {
      expiresAt: tokens.refresh_token_expires_in
        ? Date.now() + tokens.refresh_token_expires_in * 1000
        : undefined,
    };
  }
  async api(route, body) {
    const c = await this.client();
    if (!c.credentials.refresh_token)
      c.setCredentials({
        refresh_token: await this.secrets.read("gnouf-maps-refresh"),
      });
    const previous = c.credentials.refresh_token,
      access = await c.getAccessToken();
    if (previous !== c.credentials.refresh_token)
      await this.secrets.writeRefresh(c.credentials.refresh_token);
    const r = await this.fetcher(
      "https://dataportability.googleapis.com/v1/" + route,
      {
        method: body ? "POST" : "GET",
        headers: {
          Authorization: "Bearer " + access.token,
          ...(body ? { "Content-Type": "application/json" } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
        signal: AbortSignal.timeout(20000),
        redirect: "error",
      },
    );
    if (!r.ok) throw Error("GOOGLE_API_" + r.status);
    return r.json();
  }
  initiate() {
    return this.api("portabilityArchive:initiate", {
      resources: ["saved.collections"],
    });
  }
  state(id) {
    return this.api(
      "archiveJobs/" + encodeURIComponent(id) + "/portabilityArchiveState",
    );
  }
  async snapshot(job) {
    const state = await this.state(job.id);
    if (state.state !== "COMPLETE") throw Error("EXPORT_NOT_COMPLETE");
    const items = await readGnoufArchives(state.urls, this.fetcher);
    return {
      id: job.id,
      generation: job.generation,
      at: Date.parse(state.exportTime ?? new Date(job.startedAt).toISOString()),
      complete: true,
      origin: "google-export",
      lists: [{ id: "maps-gnouf", sourceName: "Gnouf", items }],
    };
  }
  async revoke() {
    const c = await this.client();
    const token = await this.secrets.read("gnouf-maps-refresh");
    await c.revokeToken(token);
    c.setCredentials({});
    await this.secrets.clearRefresh();
  }
  async coordinates(items) {
    if (!this.paidCallsApproved) throw Error("MAPS_CALLS_NOT_APPROVED");
    const key = await this.secrets.read("gnouf-maps-key"),
      missing = items.filter((p) => !p.placeId),
      resolved = new Map(
        items.filter((p) => p.placeId).map((p) => [p.cid, p.placeId]),
      );
    if (missing.length) {
      const r = await this.fetcher(
        "https://mapstools.googleapis.com/v1:resolveMapsUrls",
        {
          method: "POST",
          headers: {
            "X-Goog-Api-Key": key,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ urls: missing.map((p) => p.url) }),
          signal: AbortSignal.timeout(20000),
          redirect: "error",
        },
      );
      if (!r.ok) throw Error("MAPS_RESOLUTION_FAILED");
      const body = await r.json();
      if (
        !Array.isArray(body.entities) ||
        body.entities.length !== missing.length
      )
        throw Error("MAPS_RESOLUTION_INVALID");
      missing.forEach((p, i) => {
        const value = body.entities[i]?.place;
        if (
          !body.failedRequests?.[i] &&
          typeof value === "string" &&
          value.startsWith("places/")
        )
          resolved.set(p.cid, value.slice(7));
      });
    }
    const coordinates = [],
      failures = [];
    for (const p of items) {
      const placeId = resolved.get(p.cid);
      if (!placeId) {
        failures.push({ cid: p.cid, error: "UNRESOLVED" });
        continue;
      }
      const r = await this.fetcher(
        "https://places.googleapis.com/v1/places/" +
          encodeURIComponent(placeId),
        {
          headers: {
            "X-Goog-Api-Key": key,
            "X-Goog-FieldMask": "id,location,attributions",
          },
          signal: AbortSignal.timeout(20000),
          redirect: "error",
        },
      );
      if (!r.ok) {
        failures.push({ cid: p.cid, error: "DETAILS_FAILED" });
        continue;
      }
      const body = await r.json(),
        lat = body.location?.latitude,
        lng = body.location?.longitude;
      if (
        body.id !== placeId ||
        !Number.isFinite(lat) ||
        !Number.isFinite(lng) ||
        Math.abs(lat) > 90 ||
        Math.abs(lng) > 180
      ) {
        failures.push({ cid: p.cid, error: "COORDINATES_MISSING" });
        continue;
      }
      const now = Date.now();
      coordinates.push({
        cid: p.cid,
        placeId,
        lat,
        lng,
        acquiredAt: now,
        expiresAt: now + 30 * 86400000,
        attribution: (body.attributions ?? []).map((a) => ({
          name: a.provider ?? "",
          ...(a.providerUri ? { url: a.providerUri } : {}),
        })),
      });
    }
    return { coordinates, failures };
  }
}
