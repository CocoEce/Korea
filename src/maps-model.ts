import { z } from "zod";

const localId = z.string().regex(/^[\w-]{1,128}$/);

export const MapsListId = z.enum(["maps-gnouf", "maps-gnouf-a-faire"]);
export type MapsListIdType = z.infer<typeof MapsListId>;

export const MAPS_LISTS: ReadonlyArray<{
  id: MapsListIdType;
  name: string;
  sourceName: string;
  color: string;
}> = [
  {
    id: "maps-gnouf",
    name: "Gnouf",
    sourceName: "Gnouf",
    color: "#134a48",
  },
  {
    id: "maps-gnouf-a-faire",
    name: "Gnouf à faire",
    sourceName: "Gnouf à faire",
    color: "#c26d2d",
  },
];

export const MapsPlaceRecord = z.object({
  id: localId,
  name: z.string().trim().min(1).max(1000),
  url: z.string().url().max(4096),
  aliases: z.array(z.string().min(1).max(600)).min(1),
  lists: z.array(MapsListId),
  // Uniquement issues d'un CSV/URL utilisateur, jamais du cache temporaire Places API
  lat: z.number().min(-90).max(90).nullable().default(null),
  lng: z.number().min(-180).max(180).nullable().default(null),
  firstSeen: z.number().nonnegative(),
  lastSeen: z.number().nonnegative(),
});
export type MapsPlace = z.infer<typeof MapsPlaceRecord>;

export const MapsState = z.object({
  connectionId: z.string().min(1).max(128).optional(),
  places: z.array(MapsPlaceRecord).default([]),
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
      updated: z.int().nonnegative(),
      unique: z.int().nonnegative(),
      duplicates: z.int().nonnegative(),
      byList: z.record(z.string(), z.int().nonnegative()).default({}),
    })
    .optional(),
});
export type MapsData = z.infer<typeof MapsState>;

export const emptyMaps = (): MapsData => MapsState.parse({});

export const MapsItem = z.object({
  cid: z.string().regex(/^\d+$/).optional(),
  placeId: z.string().min(1).max(512).optional(),
  canonicalUrl: z.string().url().max(4096).optional(),
  name: z.string().trim().min(1).max(1000),
  url: z.string().url().max(4096),
  coordinates: z
    .object({
      lat: z.number().min(-90).max(90),
      lng: z.number().min(-180).max(180),
      source: z.enum(["csv", "maps-url"]),
    })
    .optional(),
});
export type MapsImportItem = z.infer<typeof MapsItem>;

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
        id: MapsListId,
        sourceName: z.string().min(1),
        items: z.array(MapsItem).max(20000),
      }),
    )
    .min(1),
  nextAllowedAt: z.number().nonnegative().optional(),
});
export type MapsImport = z.infer<typeof MapsSnapshot>;
