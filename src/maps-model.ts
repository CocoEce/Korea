import { z } from "zod";
const localId = z.string().regex(/^[\w-]{1,128}$/);
export const MapsList = z.object({
  id: localId,
  name: z.string().trim().min(1).max(200),
  sourceName: z.string().min(1).max(200),
  color: z.string().regex(/^#[\da-f]{6}$/i),
  connected: z.boolean(),
  eligible: z.boolean(),
});
export const MapsRecord = z.object({
  place: localId,
  aliases: z.array(z.string().min(1).max(600)).min(1),
  lists: z.array(localId),
  firstSeen: z.number().nonnegative(),
  sourceName: z.string().default(""),
  sourceURL: z.string().default(""),
  sourceNote: z.string().default(""),
  lastSeen: z.number().nonnegative(),
  removedAt: z.number().nonnegative().optional(),
});
export const MapsState = z.object({
  connectionId: z.string().min(1).max(128).optional(),
  lists: z.array(MapsList).default([]),
  records: z.array(MapsRecord).default([]),
  receipts: z
    .array(
      z.object({
        id: z.string().min(1).max(200),
        fingerprint: z.string().max(128),
        at: z.number().nonnegative(),
        generation: z.int().positive(),
      }),
    )
    .default([]),
  generation: z.int().nonnegative().default(0),
  lastSuccessAt: z.number().nonnegative().optional(),
  nextAllowedAt: z.number().nonnegative().optional(),
  lastCounts: z
    .object({
      added: z.int().nonnegative(),
      removed: z.int().nonnegative(),
      unique: z.int().nonnegative(),
      duplicates: z.int().nonnegative(),
    })
    .optional(),
});
export const emptyMaps = () => MapsState.parse({});
export const gnoufList = () =>
  MapsList.parse({
    id: "maps-gnouf",
    name: "Gnouf",
    sourceName: "Gnouf",
    color: "#134a48",
    connected: true,
    eligible: true,
  });
export type MapsData = z.infer<typeof MapsState>;
export const MapsItem = z
  .object({
    cid: z.string().regex(/^\d+$/).optional(),
    placeId: z.string().min(1).max(512).optional(),
    name: z.string().trim().min(1).max(1000),
    url: z.string().url().max(4096),
    sourceNote: z.string().max(20000).default(""),
    coordinates: z
      .object({
        lat: z.number().min(-90).max(90),
        lng: z.number().min(-180).max(180),
        source: z.enum(["csv", "maps-url"]),
      })
      .optional(),
  })
  .refine((p) => !!(p.cid || p.placeId));
export const MapsSnapshot = z.object({
  connectionId: z.string().min(1).max(128).optional(),
  id: z.string().min(1).max(200),
  generation: z.int().positive(),
  at: z.number().nonnegative(),
  complete: z.boolean(),
  origin: z.enum(["google-export", "manual"]),
  lists: z
    .array(
      z.object({
        id: localId,
        sourceName: z.string().min(1),
        items: z.array(MapsItem).max(20000),
      }),
    )
    .min(1),
  nextAllowedAt: z.number().nonnegative().optional(),
});
export type MapsImport = z.infer<typeof MapsSnapshot>;
