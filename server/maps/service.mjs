import { randomBytes, timingSafeEqual } from "node:crypto";
import { hash, initialState } from "./store.mjs";

const DAY = 86400000;
const STATUS_POLL_INTERVAL_MS = 15000;
const token = () => randomBytes(32).toString("base64url");

const same = (a, b) =>
  typeof a === "string" &&
  typeof b === "string" &&
  a.length === b.length &&
  timingSafeEqual(Buffer.from(a), Buffer.from(b));

export const safeError = (e) =>
  /^[A-Z][A-Z0-9_]{2,79}$/.test(e?.code ?? e?.message ?? "")
    ? (e.code ?? e.message)
    : "SERVICE_UNAVAILABLE";

export class MapsOAuthService {
  constructor({
    store,
    google,
    setupCode = "",
    maxDailyPlaces = 250,
    maxMonthlyPlaces = 2000,
    clock = Date.now,
  }) {
    this.store = store;
    this.google = google;
    this.setupCode = typeof setupCode === "function" ? setupCode : () => setupCode;
    this.maxDailyPlaces = maxDailyPlaces;
    this.maxMonthlyPlaces = maxMonthlyPlaces;
    this.clock = clock;
  }

  health() {
    return {
      ok: true,
      oauthConfigured: this.google.oauthConfigured(),
      placesConfigured: this.google.placesConfigured(),
      requiresSetupCode: Boolean(String(this.setupCode() ?? "").trim()),
    };
  }

  async authorize(bearer) {
    const s = await this.store.get();
    if (
      !bearer ||
      !s.sessionHash ||
      !same(s.sessionHash, hash(bearer)) ||
      (s.sessionExpiresAt ?? 0) < this.clock()
    ) {
      throw Error("CONNECTION_REQUIRED");
    }
    return s;
  }

  async connect(code = "") {
    if (!this.google.oauthConfigured()) {
      throw Error("OAUTH_NOT_CONFIGURED");
    }
    const expected = String((await this.setupCode()) ?? "").trim();
    if (expected) {
      if (
        typeof code !== "string" ||
        code.length > 200 ||
        !same(hash(code), hash(expected))
      ) {
        throw Error("CONNECTION_CODE_INVALID");
      }
    }

    const state = token();
    const pairingToken = token();
    const consent = this.google.consent(state);
    const now = this.clock();

    await this.store.atomic((s) => {
      if (s.sessionHash && (s.sessionExpiresAt ?? 0) >= now) {
        throw Error("DISCONNECT_BEFORE_RECONNECT");
      }
      s.pair = {
        state,
        hash: hash(pairingToken),
        verifier: consent.verifier,
        expiresAt: now + 10 * 60000,
      };
      s.phase = "authorizing";
      delete s.error;
    });

    return { authorizationUrl: consent.url, pairingToken };
  }

  async callback(state, code) {
    const now = this.clock();
    const verifier = await this.store.atomic((s) => {
      if (
        !s.pair ||
        s.pair.expiresAt < now ||
        !same(s.pair.state, state) ||
        s.pair.exchanging ||
        s.pair.ready
      ) {
        throw Error("OAUTH_STATE_INVALID");
      }
      s.pair.exchanging = true;
      return s.pair.verifier;
    });

    try {
      const grant = await this.google.exchange(code, verifier);
      await this.store.atomic((s) => {
        s.pair.ready = true;
        delete s.pair.verifier;
        s.grantExpiresAt = grant.expiresAt ?? null;
        s.phase = "connected";
        delete s.error;
      });
    } catch (e) {
      const errCode = safeError(e);
      await this.store.atomic((s) => {
        delete s.pair;
        s.phase = "failed";
        s.error = errCode;
      });
      throw e;
    }
  }

  async pair(bearer) {
    const fresh = token();
    const now = this.clock();
    return this.store.atomic((s) => {
      if (
        !bearer ||
        !s.pair ||
        s.pair.expiresAt < now ||
        !same(s.pair.hash, hash(bearer))
      ) {
        throw Error("PAIRING_EXPIRED");
      }
      if (!s.pair.ready) return { pending: true };
      s.sessionHash = hash(fresh);
      s.connectionId = token();
      s.sessionExpiresAt = now + 180 * DAY;
      delete s.pair;
      return { token: fresh };
    });
  }

  publicStatus(s) {
    const now = this.clock();
    return {
      phase: s.phase,
      receipt: s.job?.id ?? null,
      error: s.error ?? null,
      nextAllowedAt: s.nextAllowedAt ?? null,
      lastExportAt: s.lastExportAt ?? null,
      grantExpiresAt: s.grantExpiresAt ?? null,
      placesConfigured: this.google.placesConfigured(),
      canSync:
        Boolean(s.sessionHash) &&
        !s.revoking &&
        s.phase !== "working" &&
        s.phase !== "initiating" &&
        (!s.nextAllowedAt || s.nextAllowedAt <= now) &&
        s.accessType !== "ACCESS_TYPE_ONE_TIME",
    };
  }

  /**
   * Contrôle l'état courant ; si un export Google est en cours (`working`),
   * vérifie directement l'avancement auprès de Google à la demande (sans Cloud Scheduler).
   */
  async status(bearer) {
    let s = await this.authorize(bearer);
    const now = this.clock();

    if (
      s.phase === "working" &&
      s.job?.id &&
      (s.job.nextCheckAt ?? 0) <= now
    ) {
      const jobId = s.job.id;
      const acquired = await this.store.atomic((v) => {
        if (v.phase !== "working" || v.job?.id !== jobId || (v.job.nextCheckAt ?? 0) > now) {
          return false;
        }
        v.job.nextCheckAt = now + STATUS_POLL_INTERVAL_MS;
        return true;
      });
      if (acquired) {
        try {
          const result = await this.google.state(jobId);
          await this.store.atomic((v) => {
            if (v.job?.id !== jobId) return;
            if (result.state === "COMPLETE") {
              v.phase = "ready";
              v.lastExportAt = now;
              delete v.error;
            } else if (["FAILED", "CANCELLED"].includes(result.state)) {
              v.phase = "failed";
              v.error = "GOOGLE_EXPORT_FAILED";
            } else {
              v.job.nextCheckAt = now + STATUS_POLL_INTERVAL_MS;
            }
          });
        } catch (e) {
          const errCode = safeError(e);
          await this.store.atomic((v) => {
            if (errCode === "GOOGLE_CONSENT_EXPIRED") {
              v.phase = "expired";
            }
            v.error = errCode;
          });
        }
      }
      s = await this.store.get();
    }
    return this.publicStatus(s);
  }

  async sync(bearer) {
    await this.authorize(bearer);
    const now = this.clock();

    const shouldStart = await this.store.atomic((s) => {
      if (s.phase === "working" || s.phase === "initiating") return false;
      if (s.nextAllowedAt && s.nextAllowedAt > now) {
        throw Error("GOOGLE_COOLDOWN_ACTIVE");
      }
      if (s.accessType === "ACCESS_TYPE_ONE_TIME") {
        throw Error("GOOGLE_CONSENT_ONE_TIME_USED");
      }
      s.phase = "initiating";
      s.attemptedAt = now;
      delete s.error;
      return true;
    });

    if (shouldStart) {
      try {
        const response = await this.google.initiate();
        if (!response.archiveJobId) throw Error("ARCHIVE_JOB_ID_MISSING");
        await this.store.atomic((s) => {
          s.generation = (s.generation ?? 0) + 1;
          s.nextAllowedAt = now + DAY + 60000;
          s.job = {
            id: response.archiveJobId,
            startedAt: now,
            generation: s.generation,
            nextCheckAt: now,
          };
          s.accessType = response.accessType;
          s.phase = "working";
          delete s.error;
        });
      } catch (e) {
        const errCode = safeError(e);
        await this.store.atomic((s) => {
          s.phase = errCode === "GOOGLE_CONSENT_EXPIRED" ? "expired" : "failed";
          s.error = errCode;
        });
        throw e;
      }
    }

    return this.publicStatus(await this.store.get());
  }

  async snapshot(bearer) {
    const s = await this.authorize(bearer);
    if (s.phase !== "ready" || !s.job) {
      throw Error("EXPORT_NOT_COMPLETE");
    }
    const result = await this.google.snapshot(s.job);
    await this.store.atomic((v) => {
      if (v.job?.id === s.job.id) {
        v.lastDeliveredReceipt = result.id;
      }
    });
    return {
      snapshot: {
        ...result,
        connectionId: s.connectionId,
        nextAllowedAt: s.nextAllowedAt,
      },
    };
  }

  async coordinates(bearer, places) {
    await this.authorize(bearer);
    if (!this.google.placesConfigured()) {
      throw Error("RESOLVER_KEY_MISSING");
    }
    if (!Array.isArray(places) || !places.length || places.length > 20) {
      throw Error("COORDINATES_REQUEST_INVALID");
    }
    const day = new Date(this.clock()).toISOString().slice(0, 10);
    const month = day.slice(0, 7);
    await this.store.atomic((v) => {
      v.usage ??= {};
      if (v.usage.day !== day) {
        v.usage.day = day;
        v.usage.daily = 0;
      }
      if (v.usage.month !== month) {
        v.usage.month = month;
        v.usage.monthly = 0;
      }
      if (
        v.usage.daily + places.length > this.maxDailyPlaces ||
        v.usage.monthly + places.length > this.maxMonthlyPlaces
      ) {
        throw Error("COORDINATES_QUOTA_REACHED");
      }
      v.usage.daily += places.length;
      v.usage.monthly += places.length;
    });
    return this.google.coordinates(places);
  }

  async disconnect(bearer) {
    await this.authorize(bearer);
    await this.store.atomic((s) => {
      s.revoking = true;
    });
    try {
      await this.google.revoke();
      await this.store.atomic((s) => {
        Object.keys(s).forEach((k) => delete s[k]);
        Object.assign(s, initialState());
      });
    } catch (e) {
      await this.store.atomic((s) => {
        s.revoking = false;
        s.error = "REVOCATION_FAILED";
      });
      throw e;
    }
    return { ok: true };
  }
}
