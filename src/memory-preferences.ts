import { useState } from "react";
export type MemoryLayout = "compact" | "photo";
export function useMemoryLayout() {
  const key =
    "gnouf-memory-layout:" + location.pathname.replace(/index\.html$/, "");
  const [layout, L] = useState<MemoryLayout>(() => {
    try {
      return localStorage.getItem(key) === "compact" ? "compact" : "photo";
    } catch {
      return "photo";
    }
  });
  return [
    layout,
    (next: MemoryLayout) => {
      L(next);
      try {
        localStorage.setItem(key, next);
      } catch {
        /* Presentation remains usable when persistence is denied. */
      }
    },
  ] as const;
}
