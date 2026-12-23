import { createHash, randomBytes } from "node:crypto";
import { readTargetArchives } from "./export-reader.mjs";
import { resolveCoordinatesBatch } from "./resolver.mjs";

export const DATA_PORTABILITY_SCOPE =
  "https://www.googleapis.com/auth/dataportability.saved.collections";

const OAUTH_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const OAUTH_TOKEN_URL = "https://oauth2.googleapis.com/token";
const OAUTH_REVOKE_URL = "https://oauth2.googleapis.com/revoke";
const PORTABILITY_API_BASE = "https://dataportability.googleapis.com/v1/";

function pkcePair() {
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  return { verifier, challenge };
}

export class GoogleMapsProvider {
  constructor({
    clientId = "",
    clientSecret = "",
    mapsApiKey = "",
    callbackUrl = "",
    fetcher = fetch,
    now = Date.now,
    getRefreshToken,
    setRefreshToken,
    clearRefreshToken,
  }) {
    this.clientId = clientId.trim();
    this.clientSecret = clientSecret.trim();
    this.mapsApiKey = mapsApiKey.trim();
    this.callbackUrl = callbackUrl.trim();
    this.fetcher = fetcher;
    this.now = now;
    this.getRefreshToken = getRefreshToken;
    this.setRefreshToken = setRefreshToken;
    this.clearRefreshToken = clearRefreshToken;
    this.accessToken = null;
    this.accessExpiresAt = 0;
  }

  oauthConfigured() {
    return Boolean(this.clientId && this.clientSecret && this.callbackUrl);
  }

  placesConfigured() {
    return Boolean(this.mapsApiKey);
  }

  consent(state) {
    if (!this.oauthConfigured()) {
      throw Error("OAUTH_NOT_CONFIGURED");
    }
    const { verifier, challenge } = pkcePair();
    const params = new URLSearchParams({
      client_id: this.clientId,
      redirect_uri: this.callbackUrl,
      response_type: "code",
      scope: DATA_PORTABILITY_SCOPE,
      access_type: "offline",
      prompt: "consent",
      include_granted_scopes: "false",
      code_challenge: challenge,
      code_challenge_method: "S256",
      state,
    });
    return {
      url: `${OAUTH_AUTH_URL}?${params.toString()}`,
      verifier,
    };
  }

  async exchange(code, verifier) {
    if (!this.oauthConfigured()) throw Error("OAUTH_NOT_CONFIGURED");
    const response = await this.fetcher(OAUTH_TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: this.clientId,
        client_secret: this.clientSecret,
        redirect_uri: this.callbackUrl,
        grant_type: "authorization_code",
        code_verifier: verifier,
      }),
      redirect: "error",
      signal: AbortSignal.timeout(20000),
    });
    const tokens = await response.json().catch(() => ({}));
    if (!response.ok || !tokens.access_token) {
      throw Error(
        tokens.error === "invalid_grant"
          ? "GOOGLE_CONSENT_EXPIRED"
          : "GOOGLE_TOKEN_EXCHANGE_FAILED",
      );
    }
    const scopes = String(tokens.scope ?? "")
      .split(/\s+/)
      .filter(Boolean);
    if (!scopes.includes(DATA_PORTABILITY_SCOPE)) {
      throw Error("GOOGLE_SCOPE_MISSING");
    }
    if (!tokens.refresh_token) {
      throw Error("GOOGLE_REFRESH_TOKEN_MISSING");
    }
    await this.setRefreshToken(tokens.refresh_token);
    this.accessToken = tokens.access_token;
    this.accessExpiresAt =
      this.now() + Math.max(60, Number(tokens.expires_in ?? 3600) - 60) * 1000;
    return {
      expiresAt: tokens.refresh_token_expires_in
        ? this.now() + Number(tokens.refresh_token_expires_in) * 1000
        : undefined,
    };
  }

  async ensureAccessToken() {
    if (this.accessToken && this.accessExpiresAt > this.now()) {
      return this.accessToken;
    }
    if (!this.oauthConfigured()) throw Error("OAUTH_NOT_CONFIGURED");
    const refreshToken = await this.getRefreshToken();
    if (!refreshToken) throw Error("CONNECTION_REQUIRED");

    const response = await this.fetcher(OAUTH_TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: this.clientId,
        client_secret: this.clientSecret,
        refresh_token: refreshToken,
        grant_type: "refresh_token",
      }),
      redirect: "error",
      signal: AbortSignal.timeout(20000),
    });
    const tokens = await response.json().catch(() => ({}));
    if (!response.ok || !tokens.access_token) {
      if (tokens.error === "invalid_grant") {
        throw Error("GOOGLE_CONSENT_EXPIRED");
      }
      throw Error("GOOGLE_TOKEN_REFRESH_FAILED");
    }
    if (tokens.refresh_token && tokens.refresh_token !== refreshToken) {
      await this.setRefreshToken(tokens.refresh_token);
    }
    this.accessToken = tokens.access_token;
    this.accessExpiresAt =
      this.now() + Math.max(60, Number(tokens.expires_in ?? 3600) - 60) * 1000;
    return this.accessToken;
  }

  async portabilityApi(route, body) {
    const token = await this.ensureAccessToken();
    const response = await this.fetcher(PORTABILITY_API_BASE + route, {
      method: body ? "POST" : "GET",
      headers: {
        Authorization: "Bearer " + token,
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      redirect: "error",
      signal: AbortSignal.timeout(25000),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      if (response.status === 401) throw Error("GOOGLE_CONSENT_EXPIRED");
      if (response.status === 403) throw Error("GOOGLE_REGION_OR_ACCESS_DENIED");
      if (response.status === 429) throw Error("GOOGLE_COOLDOWN_ACTIVE");
      throw Error("GOOGLE_API_" + response.status);
    }
    return data;
  }

  initiate() {
    return this.portabilityApi("portabilityArchive:initiate", {
      resources: ["saved.collections"],
    });
  }

  state(jobId) {
    return this.portabilityApi(
      "archiveJobs/" + encodeURIComponent(jobId) + "/portabilityArchiveState",
    );
  }

  async snapshot(job) {
    const state = await this.state(job.id);
    if (state.state !== "COMPLETE") throw Error("EXPORT_NOT_COMPLETE");
    const lists = await readTargetArchives(state.urls, this.fetcher);
    return {
      id: job.id,
      generation: job.generation,
      at: Date.parse(state.exportTime ?? new Date(job.startedAt).toISOString()),
      complete: true,
      origin: "google-export",
      lists,
    };
  }

  async revoke() {
    const refreshToken = await this.getRefreshToken();
    if (refreshToken) {
      await this.fetcher(OAUTH_REVOKE_URL, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ token: refreshToken }),
        redirect: "error",
        signal: AbortSignal.timeout(15000),
      }).catch(() => {});
    }
    this.accessToken = null;
    this.accessExpiresAt = 0;
    await this.clearRefreshToken();
  }

  async coordinates(places) {
    return resolveCoordinatesBatch(places, {
      apiKey: this.mapsApiKey,
      fetcher: this.fetcher,
      now: this.now,
    });
  }
}
