import { useEffect, useRef, useState } from "react";
import { X, Sparkles } from "lucide-react";
import { AVATARS, type AvatarUnlock } from "./avatar-config";
import { KoreanScene } from "./profile-scene";
import { seoulPeriod, type SceneKind } from "./profile-config";

export function EvolutionReveal({
  choice,
  onClose,
}: {
  choice: AvatarUnlock;
  onClose: () => void;
}) {
  const avatar = AVATARS.find((a) => a.id === choice.avatarId)!;
  const close = useRef(onClose);
  const [visible, V] = useState(!document.hidden);
  close.current = onClose;
  useEffect(() => {
    const changed = () => V(!document.hidden);
    document.addEventListener("visibilitychange", changed);
    return () => document.removeEventListener("visibilitychange", changed);
  }, []);
  useEffect(() => {
    if (!visible) return;
    const timer = setTimeout(() => close.current(), 10000);
    return () => clearTimeout(timer);
  }, [choice.avatarId, visible]);
  return (
    <section
      className="evolution-reveal"
      aria-label="Nouvelle évolution"
      data-avatar={avatar.id}
      data-visible={visible}
    >
      <div
        className="evolution-stage profile-scene"
        data-period={seoulPeriod()}
      >
        <KoreanScene
          kind={avatar.category as SceneKind}
          prestige={avatar.levelMin >= 21}
        />
        <img src={"./" + avatar.image} alt={avatar.name} />
      </div>
      <div className="evolution-caption" role="status" aria-live="polite">
        <span>
          <Sparkles /> Nouvelle évolution
        </span>
        <h2>{avatar.name}</h2>
        <p>Niveau {choice.level} · Une nouvelle facette de ton voyage.</p>
      </div>
      <button aria-label="Fermer la révélation" onClick={onClose}>
        <X />
      </button>
    </section>
  );
}
