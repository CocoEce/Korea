export function csvRows(text: string): string[][];
export function placeFromURL(text: string): null | {
  url: string;
  canonicalURL: string;
  placeId: string | null;
  cid: string | null;
  lat: number | null;
  lng: number | null;
  viewport: { lat: number; lng: number } | null;
  aliases: string[];
  strong: boolean;
  short: boolean;
};
