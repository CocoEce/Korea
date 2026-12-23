import { Firestore } from "@google-cloud/firestore";
import { SecretManagerServiceClient } from "@google-cloud/secret-manager";
import { createHash } from "node:crypto";
export const hash = (value) => createHash("sha256").update(value).digest("hex");
export const initialState = () => ({ phase: "disconnected", generation: 0 });
export class MemoryStore {
  state = initialState();
  identities = new Map();
  tail = Promise.resolve();
  get() {
    return Promise.resolve(structuredClone(this.state));
  }
  atomic(fn) {
    const run = this.tail.then(() => {
      const draft = structuredClone(this.state),
        result = fn(draft);
      this.state = draft;
      return result;
    });
    this.tail = run.catch(() => {});
    return run;
  }
  async setIdentities(items, receipt) {
    const old = this.identities;
    this.identities = new Map(
      items.map((p) => [
        p.cid,
        {
          ...p,
          receipt,
          ...(old.get(p.cid)?.url === p.url && old.get(p.cid)?.placeId
            ? { placeId: old.get(p.cid).placeId }
            : {}),
        },
      ]),
    );
  }
  async identity(cid) {
    return this.identities.get(cid);
  }
  async identify(cid, placeId) {
    const p = this.identities.get(cid);
    if (p) this.identities.set(cid, { ...p, placeId });
  }
  async clearIdentities() {
    this.identities.clear();
  }
}
export class CloudStore {
  constructor(projectId) {
    this.db = new Firestore({ projectId, ignoreUndefinedProperties: true });
    this.ref = this.db.collection("gnoufMaps").doc("primary");
    this.ids = this.ref.collection("identities");
  }
  async get() {
    return (await this.ref.get()).data() ?? initialState();
  }
  atomic(fn) {
    return this.db.runTransaction(async (tx) => {
      const state = (await tx.get(this.ref)).data() ?? initialState();
      const result = fn(state);
      tx.set(this.ref, state);
      return result;
    });
  }
  async setIdentities(items, receipt) {
    const old = await this.ids.get(),
      byId = new Map(old.docs.map((d) => [d.id, d.data()])),
      desired = new Set(items.map((p) => hash(p.cid)));
    const writes = [];
    for (const p of items) {
      const key = hash(p.cid),
        prior = byId.get(key);
      writes.push({
        ref: this.ids.doc(key),
        data: {
          ...p,
          receipt,
          ...(prior?.url === p.url && prior.placeId
            ? { placeId: prior.placeId }
            : {}),
        },
      });
    }
    for (const doc of old.docs)
      if (!desired.has(doc.id)) writes.push({ ref: doc.ref });
    for (let i = 0; i < writes.length; i += 400) {
      const batch = this.db.batch();
      for (const w of writes.slice(i, i + 400)) {
        if (w.data) batch.set(w.ref, w.data);
        else batch.delete(w.ref);
      }
      await batch.commit();
    }
  }
  async identity(cid) {
    return (await this.ids.doc(hash(cid)).get()).data();
  }
  async identify(cid, placeId) {
    await this.ids.doc(hash(cid)).update({ placeId });
  }
  async clearIdentities() {
    const all = await this.ids.get();
    for (let i = 0; i < all.docs.length; i += 400) {
      const batch = this.db.batch();
      all.docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
  }
}
export class CloudSecrets {
  constructor(projectId) {
    this.project = projectId;
    this.client = new SecretManagerServiceClient();
    this.cache = new Map();
  }
  name(id) {
    return `projects/${this.project}/secrets/${id}`;
  }
  async read(id) {
    const cached = this.cache.get(id);
    if (cached && cached.until > Date.now()) return cached.value;
    const [v] = await this.client.accessSecretVersion({
      name: this.name(id) + "/versions/latest",
    });
    const value = Buffer.from(
      v.payload.data,
      typeof v.payload.data === "string" ? "base64" : undefined,
    ).toString();
    this.cache.set(id, { value, until: Date.now() + 3600000 });
    return value;
  }
  async writeRefresh(value) {
    const parent = this.name("gnouf-maps-refresh");
    const [next] = await this.client.addSecretVersion({
      parent,
      payload: { data: Buffer.from(value) },
    });
    const [versions] = await this.client.listSecretVersions({ parent });
    for (const v of versions)
      if (v.name !== next.name && v.state !== "DESTROYED")
        await this.client.destroySecretVersion({ name: v.name });
    this.cache.set("gnouf-maps-refresh", {
      value,
      until: Date.now() + 3600000,
    });
  }
  async clearRefresh() {
    const parent = this.name("gnouf-maps-refresh");
    const [versions] = await this.client.listSecretVersions({ parent });
    for (const v of versions)
      if (v.state !== "DESTROYED")
        await this.client.destroySecretVersion({ name: v.name });
    this.cache.delete("gnouf-maps-refresh");
  }
}
