import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

export const hash = (value) =>
  createHash("sha256").update(String(value)).digest("hex");

export const initialState = () => ({
  phase: "disconnected",
  generation: 0,
});

export class MemoryStore {
  state = initialState();
  refreshToken = "";
  tail = Promise.resolve();

  get() {
    return Promise.resolve(structuredClone(this.state));
  }

  atomic(fn) {
    const run = this.tail.then(() => {
      const draft = structuredClone(this.state);
      const result = fn(draft);
      this.state = draft;
      return result;
    });
    this.tail = run.catch(() => {});
    return run;
  }

  async getRefreshToken() {
    return this.refreshToken;
  }

  async setRefreshToken(token) {
    this.refreshToken = token;
  }

  async clearRefreshToken() {
    this.refreshToken = "";
  }
}

/**
 * Stockage local atomique hors Git (.local-maps-state/state.json).
 * Permet d'exécuter l'intégralité du parcours OAuth + Data Portability sans Firestore.
 */
export class FileStore {
  constructor(dir = path.resolve(process.cwd(), ".local-maps-state")) {
    this.dir = dir;
    this.stateFile = path.join(dir, "state.json");
    this.tokenFile = path.join(dir, "refresh-token.secret");
    this.tail = Promise.resolve();
  }

  async ensureDir() {
    await fs.mkdir(this.dir, { recursive: true });
  }

  async readRaw() {
    try {
      const text = await fs.readFile(this.stateFile, "utf8");
      return { ...initialState(), ...JSON.parse(text) };
    } catch {
      return initialState();
    }
  }

  async writeRaw(state) {
    await this.ensureDir();
    const tmp = this.stateFile + ".tmp";
    await fs.writeFile(tmp, JSON.stringify(state, null, 2), {
      encoding: "utf8",
      mode: 0o600,
    });
    await fs.rename(tmp, this.stateFile);
  }

  get() {
    return this.tail.then(() => this.readRaw());
  }

  atomic(fn) {
    const run = this.tail.then(async () => {
      const draft = await this.readRaw();
      const result = fn(draft);
      await this.writeRaw(draft);
      return result;
    });
    this.tail = run.catch(() => {});
    return run;
  }

  async getRefreshToken() {
    try {
      return (await fs.readFile(this.tokenFile, "utf8")).trim();
    } catch {
      return "";
    }
  }

  async setRefreshToken(token) {
    await this.ensureDir();
    await fs.writeFile(this.tokenFile, token.trim(), {
      encoding: "utf8",
      mode: 0o600,
    });
  }

  async clearRefreshToken() {
    await fs.rm(this.tokenFile, { force: true }).catch(() => {});
  }
}
