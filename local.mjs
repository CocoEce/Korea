// Serveur statique de test, limité à la boucle locale et aux fichiers compilés.
import { createServer } from "node:http";
import { readFile, readdir } from "node:fs/promises";
import { extname } from "node:path";
const root = new URL("./dist/", import.meta.url);
const files = new Set(
  (await readdir(root, { recursive: true })).map((x) =>
    x.replaceAll("\\", "/"),
  ),
);
const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css",
  ".js": "text/javascript",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
  ".png": "image/png",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
};
const url = "http://127.0.0.1:4173";
createServer(async (req, res) => {
  try {
    const path = new URL(req.url, url).pathname.slice(1) || "index.html";
    if (!files.has(path) || req.headers.host !== "127.0.0.1:4173")
      throw Error();
    const content = await readFile(new URL(path, root));
    res.writeHead(200, {
      "Content-Type": types[extname(path)] || "application/octet-stream",
      "Cache-Control": "no-cache",
    });
    res.end(content);
  } catch {
    res.writeHead(404);
    res.end();
  }
})
  .on("error", (e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .listen(4173, "127.0.0.1", () =>
    console.log("Gnouf in Korea  " + url + "   (Ctrl+C pour arrêter)"),
  );
