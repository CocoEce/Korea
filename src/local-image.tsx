import { useEffect, useRef, useState } from "react";
import { image, resize } from "./store";
export function LocalImage({ id }: { id: string }) {
  const [src, S] = useState(""),
    host = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let alive = true,
      url = "";
    const obs = new IntersectionObserver(
      async (entries) => {
        if (!entries.some((x) => x.isIntersecting)) return;
        obs.disconnect();
        try {
          const blob = await image(id);
          if (blob && alive) {
            const thumb = await resize(blob, 280);
            if (alive) {
              url = URL.createObjectURL(thumb);
              S(url);
            }
          }
        } catch {}
      },
      { rootMargin: "150px" },
    );
    obs.observe(host.current!);
    return () => {
      alive = false;
      obs.disconnect();
      URL.revokeObjectURL(url);
    };
  }, [id]);
  return (
    <span ref={host} className="local-cover">
      {src ? (
        <img loading="lazy" src={src} alt="Couverture personnelle" />
      ) : (
        "✦"
      )}
    </span>
  );
}
