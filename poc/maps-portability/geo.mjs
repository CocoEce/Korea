import fs from "node:fs/promises";
import path from "node:path";
import { digest } from "./analyze.mjs";

export const GEO_MASK = "id,location,attributions";
export const GEO_CACHE_TTL = 7 * 86400000;
const fail = (code) => Object.assign(new Error(code), { safeCode: code });
const validId = (id) =>
  typeof id === "string" &&
  id.length > 0 &&
  id.length < 1024 &&
  /^[A-Za-z0-9_-]+$/.test(id);
export const validPoint = (p) =>
  typeof p?.latitude === "number" &&
  typeof p?.longitude === "number" &&
  Number.isFinite(p.latitude) &&
  Number.isFinite(p.longitude) &&
  Math.abs(p.latitude) <= 90 &&
  Math.abs(p.longitude) <= 180;
const safeURL = (raw) => {
  try {
    const u = new URL(raw);
    return u.protocol === "https:" && !u.username && !u.password
      ? u.href
      : null;
  } catch {
    return null;
  }
};

export class GeoPOC {
  constructor(runtime, { request = fetch, now = Date.now } = {}) {
    this.runtime = runtime;
    this.request = request;
    this.now = now;
    this.busy = false;
  }
  async init() {
    this.state = await this.runtime.read("geo-results.json", {
      phase: "KEY_REQUIRED",
      records: [],
      requests: [],
      billingMode: "demo",
      estimatedPaidUSD: 0,
    });
    await this.purgeExpired();
    return this;
  }
  async save() {
    await this.runtime.write("geo-results.json", this.state);
  }
  async purgeExpired() {
    const cache = await this.runtime.read("geo-cache.json", { points: {} });
    let changed = false;
    for (const [id, point] of Object.entries(cache.points)) {
      if (
        !validPoint(point) ||
        !Number.isFinite(point.fetchedAt) ||
        !Number.isFinite(point.expiresAt) ||
        point.expiresAt <= this.now() ||
        point.expiresAt > point.fetchedAt + 30 * 86400000
      ) {
        delete cache.points[id];
        changed = true;
      }
    }
    if (changed) await this.runtime.write("geo-cache.json", cache);
    return cache;
  }
  async hasKey(mode = "demo") {
    return fs
      .access(path.join(this.runtime.root, `maps-${mode}-key.dpapi`))
      .then(
        () => true,
        () => false,
      );
  }
  async saveKey(value, mode = "demo") {
    if (!["demo", "paid"].includes(mode)) throw fail("GEO_KEY_MODE_INVALID");
    if (
      typeof value !== "string" ||
      !/^[A-Za-z0-9_-]{16,200}$/.test(value.trim())
    )
      throw fail("GEO_KEY_INVALID");
    if (process.platform !== "win32")
      throw fail("GEO_WINDOWS_PROTECTION_REQUIRED");
    await fs.writeFile(
      path.join(this.runtime.root, `maps-${mode}-key.dpapi`),
      this.runtime.protect(value.trim(), "protect"),
      { mode: 0o600 },
    );
  }
  async loadKey(mode) {
    if (!(await this.hasKey(mode))) throw fail("GEO_KEY_REQUIRED");
    return this.runtime.protect(
      await fs.readFile(
        path.join(this.runtime.root, `maps-${mode}-key.dpapi`),
        "utf8",
      ),
      "unprotect",
    );
  }
  async target() {
    const run = this.runtime.state.runs.at(-1);
    if (!run?.summary) throw fail("GEO_LOCAL_EXPORT_REQUIRED");
    const lists = await this.runtime.loadCollections(run);
    const matches = lists.filter((c) => c.name === "Road trip");
    if (matches.length !== 1 || matches[0].records.length !== 8)
      throw fail("GEO_ROAD_TRIP_EXPECTED_EIGHT");
    const collection = matches[0];
    const inputHash = digest(
      JSON.stringify(collection.records.map((p) => [p.cid, p.url])),
    );
    return { collection, inputHash, snapshotAt: run.startedAt };
  }
  async call(endpoint, { body, key, mode, kind, index = null }) {
    const allowed =
      endpoint === "https://mapstools.googleapis.com/v1:resolveMapsUrls" ||
      /^https:\/\/places\.googleapis\.com\/v1\/places\/[A-Za-z0-9_%\-]+$/.test(
        endpoint,
      );
    if (!allowed) throw fail("GEO_ENDPOINT_REJECTED");
    const estimatedUSD = mode === "paid" && kind === "details" ? 0.005 : 0;
    if (this.state.estimatedPaidUSD + estimatedUSD > 0.1)
      throw fail("GEO_BUDGET_LIMIT");
    const entry = {
      at: this.now(),
      mode,
      kind,
      index,
      state: "ATTEMPTED",
      estimatedUSD,
    };
    this.state.requests.push(entry);
    this.state.estimatedPaidUSD =
      Math.round((this.state.estimatedPaidUSD + estimatedUSD) * 1000000) /
      1000000;
    await this.save(); // Persist before the request: never silently repeat an uncertain call.
    let response;
    try {
      response = await this.request(endpoint, {
        method: body ? "POST" : "GET",
        headers: {
          "X-Goog-Api-Key": key,
          ...(body
            ? { "Content-Type": "application/json" }
            : { "X-Goog-FieldMask": GEO_MASK }),
        },
        body: body ? JSON.stringify(body) : undefined,
        redirect: "error",
        signal: AbortSignal.timeout(45000),
      });
      entry.httpStatus = response.status;
      entry.state = response.ok ? "SUCCEEDED" : "REJECTED";
      await this.save();
    } catch {
      entry.state = "UNKNOWN_NETWORK_OUTCOME";
      await this.save();
      throw fail("GEO_NETWORK_OUTCOME_UNKNOWN");
    }
    if (!response.ok) {
      // No raw Google error body: it could echo keys or confidential identifiers.
      await response.body?.cancel();
      throw fail("GEO_HTTP_" + response.status);
    }
    try {
      return await response.json();
    } catch {
      throw fail("GEO_RESPONSE_INVALID");
    }
  }
  async run(mode = "demo") {
    if (this.busy) throw fail("GEO_OPERATION_IN_PROGRESS");
    if (!["demo", "paid"].includes(mode)) throw fail("GEO_KEY_MODE_INVALID");
    const approval = await this.runtime.read("geo-approval.json");
    if (
      !approval?.approved ||
      approval.usageRegion !== "EEA" ||
      !Number.isFinite(approval.maxUSD) ||
      approval.maxUSD <= 0 ||
      approval.maxUSD > 0.1
    )
      throw fail("GEO_APPROVAL_REQUIRED");
    const target = await this.target();
    if (this.state.inputHash && this.state.inputHash !== target.inputHash)
      throw fail("GEO_SOURCE_CHANGED_REVIEW_REQUIRED");
    const key = await this.loadKey(mode);
    const cache = await this.purgeExpired();
    if (
      this.state.records.length &&
      this.state.records.every((r) => cache.points[r.placeId])
    )
      return;
    this.busy = true;
    try {
      this.state.billingMode = mode;
      this.state.inputHash = target.inputHash;
      this.state.collectionId = target.collection.id;
      this.state.snapshotAt = target.snapshotAt;
      this.state.startedAt ??= this.now();
      this.state.records = this.state.records.length
        ? this.state.records
        : target.collection.records.map((p, index) => ({
            index,
            sourceCid: p.cid,
            sourceURL: p.url,
            phase: "PENDING",
            verification: "PENDING",
          }));
      this.state.phase = "RUNNING";
      this.state.error = null;
      await this.save();
      const needsResolution = this.state.records.some((r) => !r.placeId);
      if (needsResolution) {
        if (
          this.state.requests.some(
            (q) => q.kind === "resolution" && q.mode === mode,
          )
        )
          throw fail("GEO_RESOLUTION_ALREADY_ATTEMPTED");
        const result = await this.call(
          "https://mapstools.googleapis.com/v1:resolveMapsUrls",
          {
            body: { urls: target.collection.records.map((p) => p.url) },
            key,
            mode,
            kind: "resolution",
          },
        );
        if (!Array.isArray(result.entities) || result.entities.length !== 8)
          throw fail("GEO_BATCH_ALIGNMENT_INVALID");
        for (const record of this.state.records) {
          const item = result.entities[record.index];
          if (
            result.failedRequests?.[record.index] ||
            typeof item?.place !== "string" ||
            !item.place.startsWith("places/") ||
            !validId(item.place.slice(7))
          ) {
            record.phase = "RESOLUTION_FAILED";
            record.error = "URL_NOT_RESOLVED";
          } else {
            const id = item.place.slice(7);
            if (record.placeId && record.placeId !== id) {
              record.phase = "IDENTITY_CONFLICT";
              record.error = "PLACE_ID_CHANGED";
            } else {
              record.placeId = id;
              record.phase = "RESOLVED";
              record.error = null;
              record.resolvedAt = this.now();
              record.identityMethod = "SOURCE_URL_RESOLVED";
            }
          }
        }
        this.state.saveToMapsURL = safeURL(result.saveToMapsUrl);
        await this.save();
      }
      for (const record of this.state.records) {
        if (
          !record.placeId ||
          record.phase === "IDENTITY_CONFLICT" ||
          cache.points[record.placeId]
        )
          continue;
        if (
          this.state.requests.filter(
            (q) => q.mode === mode && q.kind === "details",
          ).length >= 8
        )
          throw fail("GEO_REQUEST_LIMIT");
        if (
          this.state.requests.some(
            (q) =>
              q.mode === mode &&
              q.kind === "details" &&
              q.index === record.index,
          )
        )
          continue;
        try {
          const details = await this.call(
            "https://places.googleapis.com/v1/places/" +
              encodeURIComponent(record.placeId),
            { key, mode, kind: "details", index: record.index },
          );
          if (details.id !== record.placeId) {
            record.phase = "IDENTITY_CONFLICT";
            record.error = "DETAILS_ID_MISMATCH";
          } else if (!validPoint(details.location)) {
            record.phase = "NO_COORDINATES";
            record.error = "LOCATION_ABSENT_OR_INVALID";
          } else {
            const fetchedAt = this.now();
            cache.points[record.placeId] = {
              latitude: details.location.latitude,
              longitude: details.location.longitude,
              fetchedAt,
              expiresAt: fetchedAt + GEO_CACHE_TTL,
              source: "GOOGLE_PLACES_DETAILS_ESSENTIALS",
              attributions: (Array.isArray(details.attributions)
                ? details.attributions
                : []
              ).map((a) => ({
                provider: String(a.provider ?? "").slice(0, 300),
                providerUri: safeURL(a.providerUri),
              })),
            };
            await this.runtime.write("geo-cache.json", cache);
            record.phase = "POSITIONED";
            record.error = null;
            record.fetchedAt = fetchedAt;
          }
          await this.save();
        } catch (e) {
          record.phase = "DETAILS_FAILED";
          record.error = e.safeCode ?? "GEO_OPERATION_FAILED";
          await this.save();
          throw e;
        }
      }
      this.state.phase = this.state.records.every(
        (r) => cache.points[r.placeId],
      )
        ? "COMPLETE"
        : "PARTIAL";
      this.state.completedAt = this.now();
      await this.save();
    } catch (e) {
      this.state.phase = "FAILED";
      this.state.error = e.safeCode ?? "GEO_OPERATION_FAILED";
      await this.save();
      throw e;
    } finally {
      this.busy = false;
    }
  }
  async verify(index, verdict) {
    const record = this.state.records.find((r) => r.index === index);
    if (!record?.placeId || !["CONFIRMED", "MISMATCH"].includes(verdict))
      throw fail("GEO_VERIFICATION_INVALID");
    record.verification = verdict;
    record.verifiedAt = this.now();
    await this.save();
  }
  async status() {
    const cache = await this.purgeExpired();
    const positioned = this.state.records.filter(
      (r) => cache.points[r.placeId] && r.verification !== "MISMATCH",
    ).length;
    return {
      phase: this.state.phase,
      error: this.state.error ?? null,
      busy: this.busy,
      collectionId: this.state.collectionId ?? null,
      keyPresent: await this.hasKey("demo"),
      paidKeyPresent: await this.hasKey("paid"),
      billingMode: this.state.billingMode,
      apiRequests: this.state.requests.length,
      resolutionRequests: this.state.requests.filter(
        (q) => q.kind === "resolution",
      ).length,
      detailsRequests: this.state.requests.filter((q) => q.kind === "details")
        .length,
      estimatedPaidUSD: this.state.estimatedPaidUSD,
      requested: this.state.records.length || 8,
      resolved: this.state.records.filter((r) => r.placeId).length,
      positioned,
      successRate: Math.round((positioned / 8) * 10000) / 100,
      visuallyConfirmed: this.state.records.filter(
        (r) => r.verification === "CONFIRMED",
      ).length,
      saveToMapsURL: this.state.saveToMapsURL ?? null,
      records: this.state.records.map((r) => ({
        index: r.index,
        phase: cache.points[r.placeId]
          ? r.phase
          : r.phase === "POSITIONED"
            ? "EXPIRED"
            : r.phase,
        error: r.error ?? null,
        placeId: r.placeId ?? null,
        sourceURL: r.sourceURL,
        verification: r.verification,
        expiresAt: cache.points[r.placeId]?.expiresAt ?? null,
      })),
    };
  }
  async overlay(view) {
    const cache = await this.purgeExpired();
    const report = await this.status();
    if (this.state.collectionId !== view.id)
      return { ...view, geo: { ...report, appliesToList: false } };
    const places = view.places.map((p) => {
      const row = this.state.records.find(
        (r) =>
          r.sourceURL === p.url &&
          p.ids.some(
            (id) => id.type === "CID Google" && id.value === r.sourceCid,
          ),
      );
      if (!row) return p;
      const point = cache.points[row.placeId];
      const fresh = point && row.verification !== "MISMATCH";
      const ids =
        row.placeId &&
        !p.ids.some(
          (id) => id.type === "Place ID Google" && id.value === row.placeId,
        )
          ? [...p.ids, { type: "Place ID Google", value: row.placeId }]
          : p.ids;
      return {
        ...p,
        ids,
        ...(fresh && p.lat === null
          ? {
              lat: point.latitude,
              lng: point.longitude,
              coordinateSource: "google-places",
              coordinateExpiresAt: point.expiresAt,
              attributions: point.attributions,
            }
          : {}),
        geo: {
          index: row.index,
          phase: fresh
            ? "POSITIONED"
            : report.records.find((r) => r.index === row.index)?.phase,
          verification: row.verification,
          error: row.error ?? null,
          placeId: row.placeId ?? null,
        },
      };
    });
    const positioned = places.filter(
      (p) => p.lat !== null && p.lng !== null,
    ).length;
    return {
      ...view,
      places,
      geo: { ...report, appliesToList: true },
      summary: {
        ...view.summary,
        positioned,
        unpositionable: places.length - positioned,
      },
    };
  }
}
