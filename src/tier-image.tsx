import { useState, useEffect } from "react";
import type { Data } from "./model";
import { image } from "./store";
const ranks = ["S", "A", "B", "C", "D", "Non classé"];
function wrap(ctx: CanvasRenderingContext2D, text: string, width: number) {
  const lines: string[] = [];
  let current = "";
  for (const word of text.split(/\s+/)) {
    const next = current ? current + " " + word : word;
    if (ctx.measureText(next).width > width && current) {
      lines.push(current);
      current = word;
    } else current = next;
  }
  if (current) lines.push(current);
  return lines;
}
export async function tierPNG(d: Data, tier: Data["tiers"][number]) {
  const groups = ranks.map((r) =>
    tier.items.filter((x) => x.rank === r && d.visits.some((v) => v.q === x.q)),
  );
  const heights = groups.map((g) =>
    Math.max(150, Math.ceil(g.length / 6) * 180),
  );
  const height = 150 + heights.reduce((n, h) => n + h, 0) + 50;
  if (height > 12000)
    throw Error(
      "Classement trop grand pour une image. Réduis le nombre d’éléments.",
    );
  const can = document.createElement("canvas");
  can.width = 1080;
  can.height = height;
  const c = can.getContext("2d")!;
  c.fillStyle = "#fdfcf8";
  c.fillRect(0, 0, 1080, height);
  c.fillStyle = "#143b3c";
  c.font = "bold 34px sans-serif";
  wrap(c, tier.title, 1000)
    .slice(0, 2)
    .forEach((line, i) => c.fillText(line, 32, 55 + i * 40));
  let y = 140;
  for (let i = 0; i < groups.length; i++) {
    c.fillStyle = [
      "#f5aaa0",
      "#f4c299",
      "#f5df9a",
      "#cae2ad",
      "#b3d9d4",
      "#dce4df",
    ][i];
    c.fillRect(24, y, 98, heights[i]);
    c.fillStyle = "#143b3c";
    c.font = "bold 25px sans-serif";
    c.fillText(i === 5 ? "À classer" : ranks[i], i === 5 ? 29 : 62, y + 65);
    for (let n = 0; n < groups[i].length; n++) {
      const q = d.quests.find((q) => q.id === groups[i][n].q)!;
      const x = 138 + (n % 6) * 150,
        top = y + 12 + Math.floor(n / 6) * 180;
      const id =
        q.cover ??
        d.visits.find((v) => v.q === q.id && v.photos.length)?.photos[0];
      c.fillStyle = "#e6eee5";
      c.fillRect(x, top, 135, 115);
      if (id) {
        const b = await image(id);
        if (b) {
          const img = new Image(),
            url = URL.createObjectURL(b);
          try {
            img.src = url;
            await img.decode();
            const s = Math.max(135 / img.width, 115 / img.height);
            c.save();
            c.beginPath();
            c.rect(x, top, 135, 115);
            c.clip();
            c.drawImage(
              img,
              x + (135 - img.width * s) / 2,
              top + (115 - img.height * s) / 2,
              img.width * s,
              img.height * s,
            );
            c.restore();
          } finally {
            URL.revokeObjectURL(url);
          }
        }
      } else {
        c.fillStyle = "#507467";
        c.font = "bold 38px sans-serif";
        c.fillText("✦", x + 45, top + 73);
      }
      c.fillStyle = "#143b3c";
      c.font = "17px sans-serif";
      wrap(c, q.name, 132)
        .slice(0, 3)
        .forEach((line, j) => c.fillText(line, x, top + 139 + j * 19));
    }
    y += heights[i] + 2;
  }
  return new Promise<Blob>((resolve, reject) =>
    can.toBlob(
      (b) => (b ? resolve(b) : reject(Error("Image non disponible"))),
      "image/png",
    ),
  );
}
export function TierImageExport({
  d,
  tier,
}: {
  d: Data;
  tier: Data["tiers"][number];
}) {
  const [blob, B] = useState<Blob | null>(null),
    [url, U] = useState(""),
    [busy, Busy] = useState(false),
    [error, E] = useState("");
  useEffect(() => {
    B(null);
  }, [tier.id, JSON.stringify(tier.items)]);
  useEffect(() => {
    if (!blob) {
      U("");
      return;
    }
    const url = URL.createObjectURL(blob);
    U(url);
    return () => URL.revokeObjectURL(url);
  }, [blob]);
  const file = blob
    ? new File([blob], "Gnouf-classement.png", { type: "image/png" })
    : null;
  return (
    <div className="tier-image-export">
      <button
        className="soft-button"
        disabled={busy}
        onClick={async () => {
          Busy(true);
          E("");
          try {
            B(await tierPNG(d, tier));
          } catch (e) {
            E(String(e));
          } finally {
            Busy(false);
          }
        }}
      >
        {busy ? "Création de l’image…" : "Image du classement"}
      </button>
      {blob && url && (
        <>
          <img
            className="tier-preview"
            src={url}
            alt={"Aperçu de " + tier.title}
          />
          <div className="actions">
            <a
              className="soft-button"
              href={url}
              download="Gnouf-classement.png"
            >
              Télécharger l’image
            </a>
            {file && navigator.canShare?.({ files: [file] }) && (
              <button
                className="soft-button"
                onClick={async () => {
                  try {
                    await navigator.share({ files: [file], title: tier.title });
                  } catch (e) {
                    if (!(e instanceof DOMException && e.name === "AbortError"))
                      E("Partage indisponible. Télécharge l’image.");
                  }
                }}
              >
                Partager l’image
              </button>
            )}
          </div>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
