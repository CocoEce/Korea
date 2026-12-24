export type MapPoint = {
  id: string;
  name: string;
  lat: number;
  lng: number;
  variant: "primary" | "secondary";
};

export function clusterPoints(
  points: MapPoint[],
  zoom: number,
  cell = 54,
): MapPoint[][] {
  if (zoom >= 17 || points.length <= 1) {
    return points.map((p) => [p]);
  }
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

const PIN_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-6-5.2-6-10a6 6 0 1 1 12 0c0 4.8-6 10-6 10Z"/><circle cx="12" cy="11" r="2.3" fill="currentColor" stroke="none"/></svg>`;

export function createPinElement(
  point: MapPoint,
  selected: boolean,
): HTMLButtonElement {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className =
    `gnouf-pin gnouf-pin--${point.variant}` + (selected ? " is-selected" : "");
  btn.setAttribute("aria-label", point.name);
  btn.dataset.placeId = point.id;

  const body = document.createElement("span");
  body.className = "gnouf-pin-body";

  const icon = document.createElement("span");
  icon.className = "gnouf-pin-icon";
  icon.innerHTML = PIN_SVG;

  body.append(icon);
  btn.append(body);
  return btn;
}

export function createClusterElement(
  group: MapPoint[],
  hasSelected: boolean,
): HTMLButtonElement {
  const variant = group[0]?.variant ?? "primary";
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className =
    `gnouf-cluster gnouf-cluster--${variant}` +
    (hasSelected ? " is-selected" : "");
  btn.setAttribute("aria-label", `${group.length} lieux regroupés`);

  const count = document.createElement("span");
  count.className = "gnouf-cluster-count";
  count.textContent = String(group.length);

  btn.append(count);
  return btn;
}
