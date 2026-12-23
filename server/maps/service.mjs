import { randomBytes, timingSafeEqual } from "node:crypto";
import { hash, initialState } from "./store.mjs";
const DAY = 86400000,
  token = () => randomBytes(32).toString("base64url");
const same = (a, b) =>
  typeof a === "string" &&
  typeof b === "string" &&
  a.length === b.length &&
  timingSafeEqual(Buffer.from(a), Buffer.from(b));
export const safeError = (e) =>
  /^[A-Z][A-Z0-9_]{2,79}$/.test(e?.message ?? "")
    ? e.message
    : "SERVICE_UNAVAILABLE";
export class MapsService {
  constructor({ store, google, setupCode, clock = Date.now }) {
    Object.assign(this, { store, google, setupCode, clock });
  }
  async authorize(bearer) {
    const s = await this.store.get();
    if (
      !bearer ||
      !same(s.sessionHash, hash(bearer)) ||
      s.sessionExpiresAt < this.clock()
    )
      throw Error("CONNECTION_REQUIRED");
    return s;
  }
  async connect(code) {
    if (
      typeof code !== "string" ||
      code.length > 200 ||
      !same(hash(code), hash(await this.setupCode()))
    )
      throw Error("CONNECTION_CODE_INVALID");
    const state = token(),
      pairingToken = token(),
      consent = await this.google.consent(state),
      now = this.clock();
    await this.store.atomic((s) => {
      if (s.sessionHash) throw Error("DISCONNECT_BEFORE_RECONNECT");
      if (s.pair?.expiresAt > now) throw Error("AUTHORIZATION_ALREADY_PENDING");
      s.pair = {
        state,
        hash: hash(pairingToken),
        verifier: consent.verifier,
        expiresAt: now + 10 * 60000,
      };
      s.phase = "authorizing";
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
      )
        throw Error("OAUTH_STATE_INVALID");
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
      });
    } catch (e) {
      await this.store.atomic((s) => {
        delete s.pair;
        s.phase = "failed";
        s.error = safeError(e);
      });
      throw e;
    }
  }
  async pair(bearer) {
    const fresh = token(),
      now = this.clock();
    return this.store.atomic((s) => {
      if (
        !bearer ||
        !s.pair ||
        s.pair.expiresAt < now ||
        !same(s.pair.hash, hash(bearer))
      )
        throw Error("PAIRING_EXPIRED");
      if (!s.pair.ready) return { pending: true };
      s.sessionHash = hash(fresh);
      s.connectionId = token();
      s.sessionExpiresAt = now + 180 * DAY;
      delete s.pair;
      return { token: fresh };
    });
  }
  async status(bearer) {
    const s = await this.authorize(bearer);
    return this.publicStatus(s);
  }
  publicStatus(s) {
    return {
      phase: s.phase,
      receipt: s.job?.id ?? null,
      error: s.error ?? null,
      nextAllowedAt: s.nextAllowedAt ?? null,
      lastExportAt: s.lastExportAt ?? null,
      grantExpiresAt: s.grantExpiresAt ?? null,
      canSync:
        !!s.sessionHash &&
        !s.revoking &&
        s.phase !== "working" &&
        s.phase !== "initiating" &&
        s.phase !== "uncertain" &&
        (!s.nextAllowedAt || s.nextAllowedAt <= this.clock()) &&
        s.accessType !== "ACCESS_TYPE_ONE_TIME",
    };
  }
  async sync(bearer) {
    await this.authorize(bearer);
    await this.begin();
    return this.publicStatus(await this.store.get());
  }
  async begin() {
    const now = this.clock();
    const start = await this.store.atomic((s) => {
      if (!this.publicStatus(s).canSync) return false;
      s.phase = "initiating";
      s.nextAllowedAt = now + DAY + 60000;
      s.attemptedAt = now;
      delete s.error;
      return true;
    });
    if (!start) return;
    try {
      const response = await this.google.initiate();
      if (!response.archiveJobId) throw Error("ARCHIVE_JOB_ID_MISSING");
      await this.store.atomic((s) => {
        s.generation++;
        s.job = {
          id: response.archiveJobId,
          startedAt: now,
          generation: s.generation,
          nextCheckAt: now,
        };
        s.accessType = response.accessType;
        s.phase = "working";
      });
    } catch (e) {
      await this.store.atomic((s) => {
        s.phase = "uncertain";
        s.error = safeError(e);
      });
      throw e;
    }
  }
  async tick() {
    let s = await this.store.get();
    if (!s.sessionHash || s.revoking || s.sessionExpiresAt < this.clock())
      return;
    if (s.phase === "working" && s.job.nextCheckAt <= this.clock()) {
      const id = s.job.id,
        now = this.clock();
      const acquired = await this.store.atomic((v) => {
        if (v.phase !== "working" || v.job.id !== id || v.job.nextCheckAt > now)
          return false;
        v.job.nextCheckAt = now + 5 * 60000;
        return true;
      });
      if (acquired)
        try {
          const result = await this.google.state(id);
          await this.store.atomic((v) => {
            if (v.job?.id !== id) return;
            if (result.state === "COMPLETE") {
              v.phase = "ready";
              v.lastExportAt = now;
            } else if (["FAILED", "CANCELLED"].includes(result.state)) {
              v.phase = "failed";
              v.error = "GOOGLE_EXPORT_FAILED";
            } else v.job.nextCheckAt = now + 15 * 60000;
          });
        } catch (e) {
          await this.store.atomic((v) => {
            v.error = safeError(e);
          });
        }
    }
    s = await this.store.get();
    if (this.publicStatus(s).canSync) await this.begin();
  }
  async snapshot(bearer) {
    const s = await this.authorize(bearer);
    if (s.phase !== "ready" || !s.job) throw Error("EXPORT_NOT_COMPLETE");
    let result;
    try {
      result = await this.google.snapshot(s.job);
    } catch (e) {
      if (
        [
          "GNOUF_LIST_MISSING_OR_AMBIGUOUS",
          "PLACE_IDENTITY_REQUIRES_REVIEW",
          "CSV_HEADER_MISSING",
          "INVALID_EXPORTED_COORDINATES",
        ].includes(safeError(e))
      )
        await this.store.atomic((v) => {
          if (v.job?.id === s.job.id) {
            v.phase = "review";
            v.error = safeError(e);
          }
        });
      throw e;
    }
    await this.authorize(bearer);
    if (
      !result.complete ||
      result.lists?.length !== 1 ||
      result.lists[0].sourceName !== "Gnouf"
    )
      throw Error("GNOUF_LIST_MISSING_OR_AMBIGUOUS");
    const seen = new Map();
    for (const p of result.lists[0].items) {
      if (!/^\d+$/.test(p.cid)) throw Error("PLACE_IDENTITY_REQUIRES_REVIEW");
      seen.set(p.cid, {
        cid: p.cid,
        url: p.url,
        ...(p.placeId ? { placeId: p.placeId } : {}),
      });
    }
    if (seen.size > 20000) throw Error("COLLECTION_TOO_LARGE");
    await this.store.setIdentities([...seen.values()], result.id);
    await this.store.atomic((v) => {
      if (v.job?.id !== s.job.id) throw Error("EXPORT_CHANGED_DURING_DOWNLOAD");
      v.catalogReceipt = result.id;
    });
    return { snapshot: { ...result, connectionId:s.connectionId, nextAllowedAt: s.nextAllowedAt } };
  }
  async coordinates(bearer, cids) {
    const s = await this.authorize(bearer);
    if (this.google.paidCallsApproved === false)
      throw Error("MAPS_CALLS_NOT_APPROVED");
    if (
      !Array.isArray(cids) ||
      !cids.length ||
      cids.length > 20 ||
      new Set(cids).size !== cids.length ||
      cids.some((c) => typeof c !== "string" || !/^\d{1,40}$/.test(c))
    )
      throw Error("COORDINATES_REQUEST_INVALID");
    const items = await Promise.all(
      cids.map((cid) => this.store.identity(cid)),
    );
    if (items.some((p) => !p || p.receipt !== s.catalogReceipt))
      throw Error("PLACE_NOT_IN_SELECTED_COLLECTION");
    const day = new Date(this.clock()).toISOString().slice(0, 10),
      month = day.slice(0, 7);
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
        v.usage.daily + cids.length > 250 ||
        v.usage.monthly + cids.length > 2000
      )
        throw Error("COORDINATES_QUOTA_REACHED");
      v.usage.daily += cids.length;
      v.usage.monthly += cids.length;
    });
    const result = await this.google.coordinates(items);
    for (const c of result.coordinates)
      await this.store.identify(c.cid, c.placeId);
    return result;
  }
  async disconnect(bearer) {
    await this.authorize(bearer);
    await this.store.atomic((s) => {
      s.revoking = true;
    });
    try {
      await this.google.revoke();
      await this.store.clearIdentities();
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
