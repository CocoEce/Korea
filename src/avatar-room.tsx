import { useEffect, useState } from "react";
import { useReducedMotion } from "motion/react";
import { Lock, Moon, Sun } from "lucide-react";
import { avatarAt } from "./avatar-config";
import { total, threshold, type Data } from "./model";
import { PROFILE, SCENES, seoulPeriod, type SceneKind } from "./profile-config";
import { KoreanScene } from "./profile-scene";

export function AvatarRoom({
  d,
  level,
  paused = false,
  locked = false,
}: {
  d: Data;
  level: number;
  paused?: boolean;
  locked?: boolean;
}) {
  const reduced = useReducedMotion();
  const [visible, V] = useState(!document.hidden);
  const [period, P] = useState(seoulPeriod);
  const [reaction, R] = useState(0);
  const current = avatarAt(d.avatarChoices, level, d.selectedAvatarId);
  const kind = (current.category ?? "arrival") as SceneKind;
  const prestige = current.levelMin >= PROFILE.prestigiousFrom;
  const running = visible && !paused && !reduced;
  const score = total(d),
    a = threshold(level),
    b = threshold(level + 1);
  useEffect(() => {
    const changed = () => {
      V(!document.hidden);
      P(seoulPeriod());
    };
    document.addEventListener("visibilitychange", changed);
    return () => document.removeEventListener("visibilitychange", changed);
  }, []);
  useEffect(() => {
    if (!visible) return;
    const clock = window.setInterval(
      () => P(seoulPeriod()),
      PROFILE.clockInterval,
    );
    return () => clearInterval(clock);
  }, [visible]);
  useEffect(() => {
    if (!running) return;
    const idle = window.setInterval(
      () => R((n) => n + 1),
      PROFILE.behaviorInterval,
    );
    return () => clearInterval(idle);
  }, [running]);
  return (
    <div
      className="profile-scene"
      data-period={period}
      data-scene={kind}
      data-prestige={prestige}
      data-animating={running}
    >
      <KoreanScene key={kind + prestige} kind={kind} prestige={prestige} />
      <div className="scene-caption">
        <span>
          {period === "day" ? <Sun /> : <Moon />} Séoul ·{" "}
          {period === "day" ? "Jour" : "Nuit"}
        </span>
        <small>
          {prestige ? SCENES[kind].prestigeLabel : SCENES[kind].label}
        </small>
      </div>
      <h2 className="avatar-name">{current.name}</h2>
      <div className="avatar-shadow" aria-hidden="true" />
      <button
        className="room"
        aria-label="Jouer avec la figurine"
        onClick={() => R((n) => n + 1)}
      >
        <div className="avatar-breathe" key={current.id}>
          <img
            key={reaction}
            className={
              reaction ? "avatar-reaction reaction-" + (reaction % 3) : ""
            }
            src={"./" + current.image}
            alt={current.name}
            draggable={false}
          />
        </div>
      </button>
      <div className={"scene-progress" + (locked ? " is-locked" : "")}>
        {locked ? (
          <>
            <div>
              <strong className="xp-locked-title">
                <Lock /> Progression verrouillée
              </strong>
              <b>0 XP</b>
            </div>
            <progress
              aria-label="Progression du niveau verrouillée"
              max={1}
              value={0}
            />
            <small>
              Débloque ta barre d’XP et tes quêtes dès le début du voyage
            </small>
          </>
        ) : (
          <>
            <div>
              <strong>
                Niveau {level}
                <small> / 30</small>
              </strong>
              <b>{score.toLocaleString("fr")} XP</b>
            </div>
            <progress
              aria-label="Progression du niveau"
              max={Math.max(1, b - a)}
              value={level === 30 ? Math.max(1, b - a) : score - a}
            />
            <small>
              {level === 30
                ? "Seuil final atteint"
                : `${b - score} XP avant le niveau ${level + 1}`}
            </small>
          </>
        )}
      </div>
    </div>
  );
}
