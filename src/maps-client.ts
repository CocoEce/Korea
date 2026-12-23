import { z } from "zod";
import { db } from "./store";
export const MapsConfig = z.object({
  enabled: z.boolean(),
  backendUrl: z.string(),
  browserKey: z.string(),
  mapId: z.string(),
});
export type MapsConfiguration = z.infer<typeof MapsConfig>;
export async function mapsConfig(): Promise<MapsConfiguration> {
  const c = MapsConfig.parse(
    await (await fetch("./maps-config.json", { cache: "no-store" })).json(),
  );
  if (c.enabled) {
    const u = new URL(c.backendUrl);
    if (
      u.protocol !== "https:" &&
      !(import.meta.env.DEV && ["localhost", "127.0.0.1"].includes(u.hostname))
    )
      throw Error("Connexion sécurisée requise");
    if (u.username || u.password || u.search || u.hash)
      throw Error("Adresse de connexion invalide");
  }
  return c;
}
type Session = { token: string };
export async function mapsSession(): Promise<Session | undefined> {
  return db.table("integrations").get("maps-session");
}
export async function mapsAPI(
  c: MapsConfiguration,
  path: string,
  body?: unknown,
  token?: string,
) {
  if (!c.enabled) throw Error("La connexion Google n’est pas encore activée");
  const r = await fetch(c.backendUrl.replace(/\/$/, "") + path, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(30000),
    cache: "no-store",
    credentials: "omit",
  });
  const d = await r.json();
  if (!r.ok) {
    const messages: Record<string, string> = {
      GNOUF_LIST_MISSING_OR_AMBIGUOUS:
        "La liste Gnouf est absente ou ambiguë dans l’export. Aucun lieu n’a été retiré.",
      COORDINATES_QUOTA_REACHED:
        "La limite prévue pour les coordonnées est atteinte. Les lieux restent disponibles en liste.",
      MAPS_CALLS_NOT_APPROVED:
        "Le positionnement Google attend son activation.",
      CONNECTION_CODE_INVALID: "Code de connexion incorrect.",
      CONNECTION_REQUIRED: "La connexion Google doit être rétablie.",
      DISCONNECT_BEFORE_RECONNECT:
        "Déconnecte le compte actuel avant d’en connecter un autre.",
    };
    throw Error(
      messages[d.error] ??
        "Google est momentanément indisponible. Tes données restent conservées.",
    );
  }
  return d;
}
export async function connectMaps(c: MapsConfiguration, setupCode: string) {
  const result = await mapsAPI(c, "/connect", { setupCode });
  const url = new URL(result.authorizationUrl);
  if (url.protocol !== "https:" || url.hostname !== "accounts.google.com")
    throw Error("Autorisation Google invalide");
  await db
    .table("integrations")
    .put(
      { token: result.pairingToken, expiresAt: Date.now() + 10 * 60000 },
      "maps-pairing",
    );
  window.location.assign(url.href);
}
export async function finishPairing(c: MapsConfiguration) {
  const p = await db.table("integrations").get("maps-pairing");
  if (!p) return;
  if (p.expiresAt < Date.now()) {
    await db.table("integrations").delete("maps-pairing");
    return;
  }
  const result = await mapsAPI(c, "/pair", {}, p.token);
  if (result.token) {
    await db.table("integrations").put({ token: result.token }, "maps-session");
    await db.table("integrations").delete("maps-pairing");
  }
}
