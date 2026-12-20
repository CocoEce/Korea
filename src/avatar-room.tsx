import { IPhoneIcons } from "./iphone-icon-panel";
import { useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { AVATARS, avatarAt } from "./avatar-config";
import type { Data } from "./model";
export function AvatarRoom({ d, level }: { d: Data; level: number }) {
  const [touch, T] = useState(0);
  const reduced = useReducedMotion();
  const current = avatarAt(d.avatarChoices, level);
  const acquired = [
    AVATARS[0],
    ...d.avatarChoices.map((c) => AVATARS.find((a) => a.id === c.avatarId)!),
  ];
  return (
    <>
      <button
        className="room"
        aria-label="Jouer avec la figurine"
        onClick={() => T(touch + 1)}
      >
        <div className="avatar-breathe" key={current.id}>
          <motion.img
            key={touch}
            src={"./" + current.image}
            alt={current.name}
            initial={false}
            animate={
              reduced || touch === 0
                ? {}
                : { y: [0, -15, 0], rotate: [0, touch % 2 ? 3 : -3, 0] }
            }
            transition={{ duration: 0.4 }}
          />
        </div>
      </button>
      <h2 className="avatar-name">{current.name}</h2>
      <IPhoneIcons choices={d.avatarChoices} activeAvatarId={current.id} />
      {acquired.length > 1 && (
        <details className="extra-details">
          <summary>Mes évolutions</summary>
          <div className="avatar-history">
            {acquired.map((a) => (
              <figure key={a.id}>
                <img src={"./" + a.image} alt={a.name} loading="lazy" />
                <figcaption>
                  {a.name}
                  <br />
                  <small>Niveau {a.levelMin}</small>
                </figcaption>
              </figure>
            ))}
          </div>
        </details>
      )}
    </>
  );
}
