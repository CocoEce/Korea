import fs from "node:fs";
if (process.env.GNOUF_MAPS_ACTIVATION_APPROVED !== "yes")
  throw Error("Maps activation requires the owner's approval");
const backend = new URL(process.env.GNOUF_MAPS_BACKEND_URL),
  key = process.env.GNOUF_MAPS_BROWSER_KEY,
  mapId = process.env.GNOUF_MAPS_MAP_ID;
if (
  backend.protocol !== "https:" ||
  backend.username ||
  backend.password ||
  backend.search ||
  backend.hash ||
  backend.pathname !== "/" ||
  !key ||
  !mapId
)
  throw Error("Incomplete Maps configuration");
// Only the public, referrer-restricted browser key belongs in the static build.
fs.writeFileSync(
  new URL("../dist/maps-config.json", import.meta.url),
  JSON.stringify({
    enabled: true,
    backendUrl: backend.origin,
    browserKey: key,
    mapId,
  }),
);
console.log(
  "Public Maps configuration written to the local build; regenerate the precache before publication.",
);
