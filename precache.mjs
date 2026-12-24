import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
const files = readdirSync("dist", { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile() && f.name !== "sw.js" && !f.name.endsWith(".mp4"))
  .map((f) => (f.parentPath + "/" + f.name).replaceAll("\\","/").replace(/^dist\//, ""))
  .sort();
const code = readFileSync("worker.js", "utf8");
const hash = createHash("sha256").update(code);
files.forEach((f) => hash.update(readFileSync("dist/" + f)));
writeFileSync(
  "dist/sw.js",
  code
    .replace("FILES", JSON.stringify(files))
    .replace("HASH", hash.digest("hex").slice(0, 14)),
);
