import fs from "node:fs/promises";
import { createWriteStream, openAsBlob } from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { Transform, Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { ZipReader, BlobReader, TextWriter } from "@zip.js/zip.js";
import { parseCollection, summarize, simulateSync } from "./analyze.mjs";
import { describeCollection } from "./inspect.mjs";
import { writeValidationReport } from "./validation-report.mjs";

export const SCOPE =
  "https://www.googleapis.com/auth/dataportability.saved.collections";
export const CALLBACK = "http://localhost:8765/callback";
export const DAY = 24 * 60 * 60 * 1000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const API = "https://dataportability.googleapis.com/v1/";
const privateRoot = path.resolve(
  process.env.LOCALAPPDATA ??
    path.join(process.env.HOME ?? ".", ".local", "share"),
  "Gnouf",
  "maps-portability-poc",
);
export function dataRoot() {
  return privateRoot;
}
const safeCode = (e) => e?.safeCode ?? "LOCAL_OPERATION_FAILED";
function failure(code) {
  return Object.assign(new Error(code), { safeCode: code });
}
export class Runtime {
  constructor(root = privateRoot) {
    this.root = path.resolve(root);
    this.busy = false;
    this.sessions = new Map();
    this.timer = null;
  }
  async write(name, value) {
    await fs.writeFile(
      path.join(this.root, name),
      JSON.stringify(value, null, 2),
      { mode: 0o600 },
    );
  }
  async read(name, fallback = null) {
    try {
      return JSON.parse(await fs.readFile(path.join(this.root, name), "utf8"));
    } catch (e) {
      if (e.code === "ENOENT") return fallback;
      throw failure("PRIVATE_STATE_UNREADABLE");
    }
  }
  async init(options = {}) {
    const workspace = path.resolve(import.meta.dirname, "../..");
    if (this.root === workspace || this.root.startsWith(workspace + path.sep))
      throw failure("PRIVATE_DIRECTORY_INSIDE_REPOSITORY");
    await fs.mkdir(this.root, { recursive: true, mode: 0o700 });
    this.config = await this.read("config.json", {});
    if (options.credentials)
      this.config.credentials = path.resolve(options.credentials);
    if (options.listName) this.config.listName = options.listName;
    if (!this.config.credentials) throw failure("OAUTH_FILE_REQUIRED");
    const input = JSON.parse(
      await fs.readFile(this.config.credentials, "utf8"),
    );
    this.credentials = input.web;
    if (
      !this.credentials?.client_id ||
      !this.credentials.client_secret ||
      this.credentials.project_id !== "gnouf-in-korea" ||
      !this.credentials.redirect_uris?.includes(CALLBACK)
    )
      throw failure("OAUTH_CONFIGURATION_INVALID");
    await this.write("config.json", this.config);
    this.state = await this.read("state.json", {
      phase: "CONSENT_REQUIRED",
      runs: [],
      selectedList: null,
      checks: [],
    });
    this.tokens = await this.loadTokens();
    return this;
  }
  protect(text, mode) {
    const script = `Add-Type -AssemblyName System.Security; $s=[Console]::In.ReadToEnd(); ${mode === "protect" ? "$b=[Text.Encoding]::UTF8.GetBytes($s); [Console]::Out.Write([Convert]::ToBase64String([Security.Cryptography.ProtectedData]::Protect($b,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser)))" : "$b=[Convert]::FromBase64String($s); [Console]::Out.Write([Text.Encoding]::UTF8.GetString([Security.Cryptography.ProtectedData]::Unprotect($b,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser)))"}`;
    const r = spawnSync(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-Command", script],
      { input: text, encoding: "utf8", windowsHide: true },
    );
    if (r.status !== 0) throw failure("TOKEN_PROTECTION_FAILED");
    return r.stdout;
  }
  async saveTokens() {
    if (process.platform === "win32")
      await fs.writeFile(
        path.join(this.root, "tokens.dpapi"),
        this.protect(JSON.stringify(this.tokens), "protect"),
        { mode: 0o600 },
      );
    else await this.write("tokens.json", this.tokens);
  }
  async loadTokens() {
    if (process.platform !== "win32") return this.read("tokens.json");
    try {
      return JSON.parse(
        this.protect(
          await fs.readFile(path.join(this.root, "tokens.dpapi"), "utf8"),
          "unprotect",
        ),
      );
    } catch (e) {
      if (e.code === "ENOENT") return null;
      throw failure("TOKEN_UNREADABLE");
    }
  }
  async save() {
    await this.write("state.json", this.state);
  }
  status() {
    return {
      phase: this.state.phase,
      error: this.state.error ?? null,
      busy: this.busy,
      authorized: !!this.tokens,
      accessType: this.state.accessType ?? null,
      nextEligibleAt: this.state.nextEligibleAt ?? null,
      runs: this.state.runs.map((r) => ({
        startedAt: r.startedAt,
        phase: r.phase,
        archives: r.archives?.length ?? 0,
        collections: r.summary ?? [],
        result: r.result ?? null,
      })),
      selectedList: this.state.selectedList,
      listRequested: !!this.config.listName,
      requestedListFound: this.state.runs.at(-1)?.summary
        ? this.state.runs
            .at(-1)
            .summary.some((c) => c.name === this.config.listName)
        : null,
    };
  }
  async phase(phase, error = null) {
    this.state.phase = phase;
    this.state.error = error;
    await this.save();
  }
  authorizationURL() {
    if (this.state.runs.length)
      throw failure("REAUTH_REQUIRES_ACCOUNT_BINDING_REVIEW");
    const state = randomBytes(32).toString("base64url");
    this.sessions.set(state, Date.now() + 10 * 60 * 1000);
    const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    url.search = new URLSearchParams({
      client_id: this.credentials.client_id,
      redirect_uri: CALLBACK,
      response_type: "code",
      scope: SCOPE,
      access_type: "offline",
      include_granted_scopes: "false",
      prompt: "consent",
      state,
    }).toString();
    return url.href;
  }
  async tokenRequest(fields) {
    const r = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        ...fields,
        client_id: this.credentials.client_id,
        client_secret: this.credentials.client_secret,
      }),
      signal: AbortSignal.timeout(30000),
    });
    const body = await r.json();
    if (!r.ok || !body.access_token)
      throw failure(
        "OAUTH_TOKEN_" +
          (typeof body.error === "string"
            ? body.error.replace(/[^A-Za-z0-9_]/g, "").toUpperCase()
            : r.status),
      );
    return body;
  }
  async callback(params) {
    const received = params.get("state") ?? "";
    const expected = [...this.sessions.keys()].find(
      (k) =>
        k.length === received.length &&
        timingSafeEqual(Buffer.from(k), Buffer.from(received)),
    );
    if (!expected || this.sessions.get(expected) < Date.now())
      throw failure("OAUTH_STATE_INVALID");
    this.sessions.delete(expected);
    if (params.has("error")) throw failure("OAUTH_CONSENT_DENIED");
    const code = params.get("code");
    if (!code) throw failure("OAUTH_CODE_MISSING");
    const body = await this.tokenRequest({
      code,
      redirect_uri: CALLBACK,
      grant_type: "authorization_code",
    });
    if (!(body.scope ?? "").split(" ").includes(SCOPE))
      throw failure("REQUIRED_SCOPE_NOT_GRANTED");
    this.tokens = { ...body, expiresAt: Date.now() + body.expires_in * 1000 };
    await this.saveTokens();
    await this.phase("AUTHORIZED");
  }
  async accessToken() {
    if (!this.tokens) throw failure("CONSENT_REQUIRED");
    if (this.tokens.expiresAt > Date.now() + 60000)
      return this.tokens.access_token;
    if (!this.tokens.refresh_token) throw failure("REAUTH_REQUIRED");
    const fresh = await this.tokenRequest({
      refresh_token: this.tokens.refresh_token,
      grant_type: "refresh_token",
    });
    this.tokens = {
      ...this.tokens,
      ...fresh,
      expiresAt: Date.now() + fresh.expires_in * 1000,
    };
    await this.saveTokens();
    return this.tokens.access_token;
  }
  async api(route, body) {
    const r = await fetch(API + route, {
      method: body ? "POST" : "GET",
      headers: {
        Authorization: "Bearer " + (await this.accessToken()),
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(45000),
    });
    const value = await r.json();
    if (!r.ok) {
      // Garder un diagnostic exploitable sans jetons, identifiants ni URL privée.
      let message = String(value.error?.message ?? "");
      for (const secret of [
        ...Object.values(this.credentials),
        this.credentials.client_id?.split("-")[0],
        this.tokens?.access_token,
        this.tokens?.refresh_token,
      ]) {
        if (typeof secret === "string" && secret.length > 3)
          message = message.split(secret).join("[redacted]");
      }
      message = message
        .replace(/https?:\/\/\S+/g, "[url]")
        .replace(/[\w.+-]+@[\w.-]+/g, "[email]")
        .replace(/\b\d{8,}\b/g, "[id]");
      await this.write("api-error.json", {
        at: Date.now(),
        status: r.status,
        code: value.error?.status,
        message: message.slice(0, 2000),
        reasons: (value.error?.details ?? []).map((detail) => ({
          reason: /^[A-Z_]+$/.test(detail.reason ?? "") ? detail.reason : null,
          domain: /^[a-z.]+$/.test(detail.domain ?? "") ? detail.domain : null,
          metadataKeys: Object.keys(detail.metadata ?? {}),
        })),
      });
      const reason = (value.error?.details ?? []).find((d) =>
        /^[A-Z_]+$/.test(d.reason ?? ""),
      )?.reason;
      const e = failure(
        "API_" +
          r.status +
          "_" +
          (value.error?.status ?? "ERROR").replace(/[^A-Z_]/g, "") +
          (reason ? "_" + reason : ""),
      );
      const after = r.headers.get("retry-after");
      e.retryAfter =
        Number(after) ||
        (after ? Math.max(0, (Date.parse(after) - Date.now()) / 1000) : null);
      throw e;
    }
    return value;
  }
  async startExport() {
    if (this.busy) throw failure("OPERATION_IN_PROGRESS");
    if (this.state.nextEligibleAt && Date.now() < this.state.nextEligibleAt)
      throw failure("COOLDOWN_24_HOURS");
    if (
      this.state.runs.length &&
      this.state.accessType !== "ACCESS_TYPE_TIME_BASED"
    )
      throw failure("NEW_CONSENT_REQUIRED_ONE_TIME_ACCESS");
    this.busy = true;
    try {
      await this.phase("INITIATING");
      // Persister la tentative AVANT le POST : ne pas répéter une création incertaine.
      const attemptedAt = Date.now();
      this.state.lastInitiationAttempt = attemptedAt;
      this.state.nextEligibleAt = attemptedAt + DAY + 60000;
      await this.save();
      const response = await this.api("portabilityArchive:initiate", {
        resources: ["saved.collections"],
      });
      if (!response.archiveJobId) throw failure("ARCHIVE_JOB_ID_MISSING");
      const run = {
        id: response.archiveJobId,
        startedAt: Date.now(),
        phase: "IN_PROGRESS",
        archives: [],
        validationOnly: this.validationOnly === true,
        ...(this.validationOnly
          ? { validationSelectionNames: this.validationSelectionNames }
          : {}),
      };
      this.state.runs.push(run);
      this.state.accessType = response.accessType;
      this.state.nextEligibleAt = attemptedAt + DAY + 60000;
      await this.phase("EXPORT_IN_PROGRESS");
      await this.write("second-test.json", {
        notBefore: this.state.nextEligibleAt,
        resource: "saved.collections",
        requires:
          this.state.accessType === "ACCESS_TYPE_TIME_BASED"
            ? "valid_refresh_token"
            : "new_user_consent",
        command: "node poc/maps-portability/server.mjs --sync-due",
        executed: false,
      });
      this.watch()
        .catch(async (e) => {
          await this.phase("FAILED", safeCode(e));
        })
        .finally(() => {
          this.busy = false;
        });
    } catch (e) {
      this.busy = false;
      if (/^API_(400|401|403)_/.test(e.safeCode ?? ""))
        this.state.nextEligibleAt = null;
      await this.phase("FAILED", safeCode(e));
      throw e;
    }
  }
  async startValidationExport() {
    const plan = await this.read("sync-validation-plan.json");
    if (
      !plan?.approved ||
      !Array.isArray(plan.selectedNames) ||
      !plan.selectedNames.length
    )
      throw failure("VALIDATION_PLAN_REQUIRED");
    if (Date.now() < plan.notBefore) throw failure("COOLDOWN_24_HOURS");
    if (this.state.runs.length !== plan.targetExportNumber - 1)
      throw failure("VALIDATION_EXPORT_ALREADY_STARTED_OR_BASELINE_CHANGED");
    this.validationOnly = true;
    this.validationSelectionNames = plan.selectedNames;
    await this.startExport();
  }
  async watch() {
    const run = this.state.runs.at(-1);
    if (!run) return;
    let delay = 5 * 60000;
    while (true) {
      let response;
      try {
        response = await this.api(
          "archiveJobs/" +
            encodeURIComponent(run.id) +
            "/portabilityArchiveState",
        );
      } catch (e) {
        if (/^API_(429|5\d\d)_/.test(e.safeCode ?? "")) {
          await sleep(Math.max(delay, (e.retryAfter ?? 0) * 1000));
          delay = Math.min(delay * 2, 60 * 60000);
          continue;
        }
        throw e;
      }
      run.phase = response.state;
      run.exportTime = response.exportTime;
      this.state.checks.push({ at: Date.now(), state: response.state });
      await this.save();
      if (response.state === "COMPLETE") {
        if (!Array.isArray(response.urls) || !response.urls.length)
          throw failure("ARCHIVE_URLS_MISSING");
        await this.phase("DOWNLOADING");
        if (response.urls.length > 20) throw failure("TOO_MANY_ARCHIVES");
        for (let i = 0; i < response.urls.length; i++) {
          const file = "export-" + run.startedAt + "-" + (i + 1) + ".zip";
          if (!run.archives.includes(file)) {
            await this.download(response.urls[i], file);
            run.archives.push(file);
            await this.save();
          }
        }
        await this.analyze(run);
        return;
      }
      if (["FAILED", "CANCELLED"].includes(response.state))
        throw failure("GOOGLE_EXPORT_" + response.state);
      await sleep(delay);
      delay = Math.min(Math.round(delay * 1.5), 60 * 60000);
    }
  }
  async download(raw, file) {
    let url = new URL(raw),
      response;
    for (let n = 0; n < 6; n++) {
      if (
        url.protocol !== "https:" ||
        !(
          url.hostname === "storage.googleapis.com" ||
          url.hostname.endsWith(".googleapis.com") ||
          url.hostname.endsWith(".googleusercontent.com") ||
          url.hostname.endsWith(".usercontent.google.com")
        )
      )
        throw failure("DOWNLOAD_HOST_REJECTED");
      response = await fetch(url, {
        redirect: "manual",
        signal: AbortSignal.timeout(60 * 60000),
      });
      if (response.status >= 300 && response.status < 400) {
        url = new URL(response.headers.get("location"), url);
        continue;
      }
      break;
    }
    if (!response?.ok || !response.body)
      throw failure("ARCHIVE_DOWNLOAD_FAILED");
    let bytes = 0;
    const limit = 1024 ** 3;
    if (Number(response.headers.get("content-length")) > limit)
      throw failure("ARCHIVE_SIZE_LIMIT");
    const bound = new Transform({
      transform(chunk, _, next) {
        bytes += chunk.length;
        if (bytes > limit) next(failure("ARCHIVE_SIZE_LIMIT"));
        else next(null, chunk);
      },
    });
    const destination = path.join(this.root, file);
    await pipeline(
      Readable.fromWeb(response.body),
      bound,
      createWriteStream(destination + ".part", { mode: 0o600 }),
    );
    await fs.rename(destination + ".part", destination);
  }
  async readArchiveCollections(run) {
    const collections = [];
    let decoded = 0;
    for (const file of run.archives) {
      const zip = new ZipReader(
        new BlobReader(await openAsBlob(path.join(this.root, file))),
        { useWebWorkers: false },
      );
      try {
        const entries = await zip.getEntries();
        if (entries.length > 100000) throw failure("ARCHIVE_ENTRY_LIMIT");
        for (const entry of entries) {
          if (entry.directory || !/\.csv$/i.test(entry.filename)) continue;
          if (
            entry.uncompressedSize > 12 * 1024 ** 2 ||
            (decoded += entry.uncompressedSize) > 100 * 1024 ** 2
          )
            throw failure("CSV_SIZE_LIMIT");
          if (entry.encrypted) throw failure("UNEXPECTED_ENCRYPTED_EXPORT");
          const text = await entry.getData(new TextWriter(), {
            checkSignature: true,
          });
          const list = parseCollection(entry.filename, text);
          if (list) collections.push(list);
        }
      } finally {
        await zip.close();
      }
    }
    const merged = new Map();
    for (const list of collections) {
      const prior = merged.get(list.id);
      if (prior) {
        prior.records.push(...list.records);
        prior.nonMap += list.nonMap;
        prior.empty += list.empty;
        prior.fields.forEach((field, i) => {
          field.total += list.fields[i].total;
          field.populated += list.fields[i].populated;
          field.examples = [
            ...new Set([...field.examples, ...list.fields[i].examples]),
          ].slice(0, 3);
        });
      } else merged.set(list.id, list);
    }
    return [...merged.values()];
  }
  async loadCollections(run) {
    const file = "collections-" + run.startedAt + ".json";
    let lists = await this.read(file);
    if (!lists || lists.some((list) => list.schemaVersion !== 2)) {
      lists = await this.readArchiveCollections(run);
      await this.write(file, lists);
    }
    return lists;
  }
  async collectionView(id) {
    const run = this.state.runs.at(-1);
    if (!run?.summary?.some((c) => c.id === id))
      throw failure("LIST_NOT_FOUND");
    const current = (await this.loadCollections(run)).find((c) => c.id === id);
    const previousRun = this.state.runs
      .slice(0, -1)
      .reverse()
      .find((r) => r.summary?.some((c) => c.id === id));
    const previous = previousRun
      ? (await this.loadCollections(previousRun)).find((c) => c.id === id)
      : null;
    return {
      ...describeCollection(
        current,
        previous,
        await this.read("simulation.json"),
      ),
      snapshot: {
        at: run.startedAt,
        exportTime: run.exportTime ?? null,
        previousAt: previousRun?.startedAt ?? null,
      },
    };
  }
  async analyze(run) {
    try {
      let collections = await this.readArchiveCollections(run);
      if (run.validationOnly) {
        const names = run.validationSelectionNames;
        if (
          !Array.isArray(names) ||
          names.some(
            (name) => collections.filter((c) => c.name === name).length !== 1,
          )
        )
          throw failure("VALIDATION_SELECTED_LIST_MISSING_OR_AMBIGUOUS");
        // Retain the user's current target as well as the approved comparison
        // lists. It may have been created since the baseline export.
        collections = collections.filter(
          (c) => names.includes(c.name) || c.name === this.config?.listName,
        );
      }
      await this.write("collections-" + run.startedAt + ".json", collections);
      run.summary = summarize(collections);
      run.phase = "ANALYZED";
      if (run.validationOnly) {
        run.validationIntegrity = {
          archiveState: "COMPLETE",
          allArchivesDownloaded: true,
          crcVerified: true,
          allCSVsParsed: true,
          selectionCovered: true,
          oauthOK: true,
          noNetworkError: true,
        };
        await writeValidationReport(this, run, collections);
        await this.phase("VALIDATION_EXPORT_READY");
        return;
      }
      await this.phase("AWAITING_LIST_SELECTION");
      const choices = this.state.selectedList
        ? run.summary.filter((c) => c.id === this.state.selectedList)
        : run.summary.filter((c) => c.name === this.config.listName);
      if (choices.length === 1) await this.select(choices[0].id);
    } catch (e) {
      if (run.validationOnly) {
        run.phase = "VALIDATION_FAILED";
        await this.save();
      }
      throw e;
    } finally {
      if (run.validationOnly) {
        // Seuls les nouveaux ZIP transitoires de ce job ; l'export initial reste intact.
        for (const file of run.archives) {
          if (
            path.basename(file) !== file ||
            !file.startsWith("export-" + run.startedAt + "-")
          )
            throw failure("VALIDATION_ARCHIVE_PATH_REJECTED");
          await fs.unlink(path.join(this.root, file)).catch((e) => {
            if (e.code !== "ENOENT") throw e;
          });
        }
        run.archivesPurgedAt = Date.now();
        await this.save();
      }
    }
  }
  async select(id) {
    const run = this.state.runs.at(-1);
    if (!run?.summary?.some((c) => c.id === id))
      throw failure("LIST_NOT_FOUND");
    const lists = await this.read("collections-" + run.startedAt + ".json");
    const list = lists.find((c) => c.id === id);
    const ledgerFile = "simulation.json";
    const previous = await this.read(ledgerFile);
    const synced = simulateSync(previous, list, Date.now());
    // Deux applications du même état doivent garder le même solde.
    const replay = simulateSync(synced.state, list, Date.now() + 1);
    if (replay.result.newSimulatedXP !== 0)
      throw failure("IDEMPOTENCE_CHECK_FAILED");
    await this.write(ledgerFile, synced.state);
    this.state.selectedList = id;
    run.result = {
      ...synced.result,
      replayNewXP: replay.result.newSimulatedXP,
      realExport: true,
      xpSimulationOnly: true,
    };
    await this.write("report-private.json", {
      generatedAt: new Date().toISOString(),
      resource: "saved.collections",
      accessType: this.state.accessType,
      selectedList: { id, name: list.name, sourcePath: list.sourcePath },
      columns: list.columns,
      result: run.result,
      examples: list.records.slice(0, 5),
      nextEligibleAt: this.state.nextEligibleAt,
    });
    await this.phase("READY");
  }
  async resume() {
    const last = this.state.runs.at(-1);
    if (
      last &&
      ["IN_PROGRESS", "COMPLETE"].includes(last.phase) &&
      !this.busy
    ) {
      this.busy = true;
      this.watch()
        .catch(async (e) => this.phase("FAILED", safeCode(e)))
        .finally(() => {
          this.busy = false;
        });
    }
  }
}
export { safeCode };
