import { z } from "zod";
import { db } from "./store";

const DAY = 86400000;

export const CachedCoordinates = z
  .object({
    placeId: z.string().min(1).max(512),
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
    acquiredAt: z.number().nonnegative(),
    expiresAt: z.number().nonnegative(),
    attribution: z
      .array(
        z.object({
          name: z.string().max(1000),
          url: z.string().url().optional(),
        }),
      )
      .default([]),
  })
  .refine(
    (c) => c.expiresAt <= c.acquiredAt + 30 * DAY && c.expiresAt > c.acquiredAt,
  );

export type Coordinates = z.infer<typeof CachedCoordinates>;

export async function saveCoordinates(values: unknown[], now = Date.now()) {
  const parsed = values.map((v) => CachedCoordinates.parse(v));
  if (parsed.some((c) => c.acquiredAt > now + 60000)) {
    throw Error("Date de coordonnées invalide");
  }
  await db.transaction("rw", db.table("coordinates"), async () => {
    await db.table("coordinates").where("expiresAt").belowOrEqual(now).delete();
    await db
      .table("coordinates")
      .bulkPut(parsed.filter((c) => c.expiresAt > now));
  });
}

export async function coordinates(now = Date.now()): Promise<Coordinates[]> {
  await db.table("coordinates").where("expiresAt").belowOrEqual(now).delete();
  return db.table("coordinates").where("expiresAt").above(now).toArray();
}
