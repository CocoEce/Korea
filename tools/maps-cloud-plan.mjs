// Read-only preparation: this tool never runs gcloud or activates an API.
import fs from "node:fs";
const plan = JSON.parse(
  fs.readFileSync(
    new URL("../server/maps/activation-plan.json", import.meta.url),
    "utf8",
  ),
);
console.log(
  JSON.stringify({ mode: "PLAN_ONLY_NO_CLOUD_CALLS", ...plan }, null, 2),
);
