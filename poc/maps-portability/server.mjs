import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { Runtime, dataRoot, safeCode } from "./runtime.mjs";
import { renderPage } from "./ui.mjs";
import { GeoPOC } from "./geo.mjs";

const args = process.argv.slice(2),
  option = (name) => {
    const i = args.indexOf(name);
    return i < 0 ? undefined : args[i + 1];
  };
const root = option("--data-dir") ?? dataRoot();
const origin = "http://localhost:8765",
  csrf = randomBytes(32).toString("base64url");
const localOnly = args.includes("--local-only");
const html = renderPage(csrf);

async function main() {
  if (args.includes("--sync-due")) {
    if (localOnly)
      throw Object.assign(new Error(), { safeCode: "LOCAL_ARCHIVE_ONLY" });
    let control;
    try {
      control = JSON.parse(
        await fs.readFile(path.join(root, "control.json"), "utf8"),
      );
    } catch {}
    if (control) {
      try {
        const r = await fetch(origin + "/api/sync-due", {
          method: "POST",
          headers: { "X-POC-CSRF": control.csrf, Origin: origin },
          signal: AbortSignal.timeout(10000),
        });
        if (r.ok) {
          console.log("SECOND_TEST_REQUEST_ACCEPTED");
          return;
        }
        if (r.status === 409) {
          console.log("SECOND_TEST_NOT_ELIGIBLE");
          return;
        }
      } catch {}
    }
    const runtime = await new Runtime(root).init();
    await runtime.startExport();
    console.log("SECOND_TEST_STARTED");
    return;
  }
  const runtime = await new Runtime(root).init({
    credentials: option("--credentials"),
    listName: option("--list-name"),
  });
  const geo = await new GeoPOC(runtime).init();
  const geoPurgeTimer = setInterval(
    () => geo.purgeExpired().catch(() => {}),
    60000,
  );
  geoPurgeTimer.unref();
  const lock = path.join(root, "server.lock");
  try {
    const old = JSON.parse(await fs.readFile(lock, "utf8"));
    try {
      process.kill(old.pid, 0);
      throw Object.assign(new Error(), {
        safeCode: "POC_SERVER_ALREADY_RUNNING",
      });
    } catch (e) {
      if (e.code !== "ESRCH") throw e;
    }
  } catch (e) {
    if (e.code !== "ENOENT" && e.code !== "ESRCH") throw e;
  }
  await fs.writeFile(lock, JSON.stringify({ pid: process.pid }), {
    mode: 0o600,
  });
  await runtime.write("control.json", { csrf, pid: process.pid });
  const headers = {
    "Cache-Control": "no-store",
    "Referrer-Policy": "same-origin",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Content-Security-Policy":
      "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://tile.openstreetmap.org; frame-ancestors 'none'; form-action 'self' https://accounts.google.com",
  };
  const handle = async (req, res) => {
    const send = (status, body, type = "application/json") => {
      res.writeHead(status, {
        ...headers,
        "Content-Type": type + "; charset=utf-8",
      });
      res.end(type === "application/json" ? JSON.stringify(body) : body);
    };
    try {
      if (
        !["localhost:8765", "127.0.0.1:8765", "[::1]:8765"].includes(
          req.headers.host,
        )
      )
        return send(403, { error: "HOST_REJECTED" });
      const url = new URL(req.url, origin);
      if (req.method === "GET" && url.pathname === "/")
        return send(200, html, "text/html");
      if (req.method === "GET" && url.pathname === "/app.js")
        return send(
          200,
          await fs.readFile(
            path.join(import.meta.dirname, "client.mjs"),
            "utf8",
          ),
          "text/javascript",
        );
      if (req.method === "GET" && url.pathname === "/api/status")
        return send(200, {
          ...runtime.status(),
          localOnly,
          csrf,
          geo: await geo.status(),
        });
      if (req.method === "GET" && url.pathname === "/api/geo/status")
        return send(200, await geo.status());
      if (
        req.method === "GET" &&
        /^\/api\/collections\/[a-f0-9]{64}$/.test(url.pathname)
      )
        return send(
          200,
          await geo.overlay(
            await runtime.collectionView(url.pathname.split("/").at(-1)),
          ),
        );
      if (
        req.method === "GET" &&
        ["/vendor/leaflet.js", "/vendor/leaflet.css"].includes(url.pathname)
      )
        return send(
          200,
          await fs.readFile(
            path.resolve(
              import.meta.dirname,
              "../../node_modules/leaflet/dist",
              path.basename(url.pathname),
            ),
            "utf8",
          ),
          url.pathname.endsWith(".css") ? "text/css" : "text/javascript",
        );
      if (
        localOnly &&
        ["/auth", "/callback", "/api/start", "/api/sync-due"].includes(
          url.pathname,
        )
      )
        return send(409, { error: "LOCAL_ARCHIVE_ONLY" });
      if (req.method === "GET" && url.pathname === "/callback") {
        try {
          await runtime.callback(url.searchParams);
          runtime.startExport().catch(() => {});
        } catch (e) {
          await runtime.phase("FAILED", safeCode(e));
        }
        res.writeHead(303, {
          ...headers,
          "Referrer-Policy": "no-referrer",
          Location: "/",
        });
        return res.end();
      }
      if (req.method !== "POST") return send(404, { error: "NOT_FOUND" });
      let raw = "";
      for await (const chunk of req) {
        raw += chunk;
        if (raw.length > 4096) return send(413, { error: "BODY_TOO_LARGE" });
      }
      const form = req.headers["content-type"]?.includes(
        "application/x-www-form-urlencoded",
      );
      const body = form
        ? Object.fromEntries(new URLSearchParams(raw))
        : raw
          ? JSON.parse(raw)
          : {};
      if (
        (req.headers["x-poc-csrf"] ?? body.csrf) !== csrf ||
        req.headers.origin !== origin
      )
        return send(403, { error: "LOCAL_REQUEST_REJECTED" });
      if (url.pathname === "/auth") {
        res.writeHead(303, {
          ...headers,
          "Referrer-Policy": "no-referrer",
          Location: runtime.authorizationURL(),
        });
        return res.end();
      }
      if (url.pathname === "/api/geo/key") {
        const mode = body.mode ?? "demo";
        await geo.saveKey(body.key, mode);
        geo.run(mode).catch(() => {});
        return send(202, { ok: true });
      }
      if (url.pathname === "/api/geo/run") {
        geo.run(body.mode ?? "demo").catch(() => {});
        return send(202, { ok: true });
      }
      if (url.pathname === "/api/geo/verify") {
        await geo.verify(body.index, body.verdict);
        return send(200, { ok: true });
      }
      if (url.pathname === "/api/validation/start") {
        await runtime.startValidationExport();
        return send(202, { ok: true });
      }
      if (url.pathname === "/api/select") {
        await runtime.select(body.id);
        return send(200, { ok: true });
      }
      if (["/api/start", "/api/sync-due"].includes(url.pathname)) {
        await runtime.startExport();
        return send(202, { ok: true });
      }
      return send(404, { error: "NOT_FOUND" });
    } catch (e) {
      if (!res.headersSent) send(409, { error: safeCode(e) });
    }
  };
  const servers = [];
  for (const host of ["127.0.0.1", "::1"]) {
    const server = http.createServer((req, res) => {
      handle(req, res).catch(() => {
        if (!res.headersSent) {
          res.writeHead(500);
          res.end("LOCAL_OPERATION_FAILED");
        }
      });
    });
    await new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(8765, host, resolve);
    });
    servers.push(server);
  }
  const stop = async () => {
    clearInterval(geoPurgeTimer);
    for (const server of servers) server.close();
    await fs.unlink(lock).catch(() => {});
    process.exit(0);
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
  if (!localOnly || runtime.state.runs.at(-1)?.validationOnly)
    await runtime.resume();
  console.log("POC_READY http://localhost:8765/");
}
main().catch((e) => {
  console.error(safeCode(e));
  process.exitCode = 1;
});
