export type MapPoint = {
  id: string;
  name: string;
  lat: number;
  lng: number;
  color?: string;
};

export function clusterPoints(points: MapPoint[], zoom: number, cell = 64) {
  const scale = 256 * 2 ** Math.max(0, Math.min(22, zoom));
  const groups = new Map<string, MapPoint[]>();
  for (const p of points) {
    const lat = (Math.max(-85, Math.min(85, p.lat)) * Math.PI) / 180;
    const x = ((p.lng + 180) / 360) * scale;
    const y =
      (0.5 - Math.log(Math.tan(Math.PI / 4 + lat / 2)) / (2 * Math.PI)) * scale;
    const key = Math.floor(x / cell) + ":" + Math.floor(y / cell);
    const g = groups.get(key) ?? [];
    g.push(p);
    groups.set(key, g);
  }
  return [...groups.values()];
}
