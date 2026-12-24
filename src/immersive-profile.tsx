import { useState, type ComponentType } from "react";
import {
  Award,
  ChartNoAxesCombined,
  PlayCircle,
  PlaneTakeoff,
  Sparkles,
} from "lucide-react";
import type { Data } from "./model";
import { AVATARS, avatarAt } from "./avatar-config";
import { AvatarRoom } from "./avatar-room";
import { PersonalStats } from "./profile";
import { BottomSheet } from "./bottom-sheet";

export type Badge = [ComponentType, string, number, number, string];
export function ImmersiveProfile({
  d,
  level,
  badges,
  selectAvatar,
  tripStarted,
  onStartTrip,
}: {
  d: Data;
  level: number;
  badges: Badge[];
  selectAvatar: (id: string) => Promise<void>;
  tripStarted: boolean;
  onStartTrip: () => Promise<void>;
}) {
  const [panel, P] = useState<
    "stamps" | "stats" | "evolutions" | "teaser" | null
  >(null);
  const [stamp, S] = useState(-1);
  const acquired = [
    AVATARS[0],
    ...d.avatarChoices
      .slice()
      .sort((a, b) => a.level - b.level)
      .flatMap((c) => AVATARS.filter((a) => a.id === c.avatarId)),
  ];
  const obtained = badges.filter((x) => x[2] >= x[3]).length;
  const selected = avatarAt(d.avatarChoices, level, d.selectedAvatarId);

  return (
    <div className="immersive-profile">
      <header className="profile-heading">
        <span>GNOUF IN KOREA</span>
        <h1>{tripStarted ? "Mon compagnon" : "Joyeux Noël Mignouf !"}</h1>
      </header>

      {!tripStarted && (
        <section
          className="christmas-teaser-card"
          aria-label="Vidéo de présentation Gnouf in Korea"
        >
          <div className="teaser-card-head">
            <span>TEASER · TON CADEAU</span>
            <strong>Découvre ton compagnon de Corée</strong>
          </div>
          <div className="teaser-video-wrap">
            <video
              className="teaser-video"
              src="./teaser-mignouf.mp4?v=noel-music"
              poster="./teaser-poster.jpg"
              controls
              playsInline
              preload="metadata"
            />
          </div>
        </section>
      )}

      <AvatarRoom
        d={d}
        level={level}
        paused={panel !== null}
        locked={!tripStarted}
      />

      {!tripStarted && (
        <section className="trip-start-card" aria-label="Démarrer le voyage">
          <p>
            Tes quêtes et ta barre d’XP sont prêtes pour ton départ en Corée.
            Tu peux déjà explorer l’app et mettre tes quêtes préférées en
            favoris !
          </p>
          <button
            type="button"
            className="cta trip-start-cta"
            onClick={() => void onStartTrip()}
          >
            <PlaneTakeoff />
            <span>Le voyage a commencé !</span>
          </button>
        </section>
      )}

      <div className="profile-shortcuts">
        <button
          onClick={(e) => {
            e.currentTarget.focus();
            P("stamps");
          }}
          aria-haspopup="dialog"
        >
          <Award />
          <span>
            Tampons
            <small>
              {obtained} / {badges.length}
            </small>
          </span>
        </button>
        <button
          onClick={(e) => {
            e.currentTarget.focus();
            P("stats");
          }}
          aria-haspopup="dialog"
        >
          <ChartNoAxesCombined />
          <span>
            Statistiques<small>Mon voyage</small>
          </span>
        </button>
        <button
          onClick={(e) => {
            e.currentTarget.focus();
            P("evolutions");
          }}
          aria-haspopup="dialog"
        >
          <Sparkles />
          <span>
            Évolutions
            <small>
              {acquired.length} obtenue{acquired.length > 1 ? "s" : ""}
            </small>
          </span>
        </button>
      </div>

      {tripStarted && (
        <button
          type="button"
          className="teaser-replay-btn"
          onClick={() => P("teaser")}
          aria-haspopup="dialog"
        >
          <PlayCircle />
          <span>Revoir la vidéo de présentation</span>
        </button>
      )}

      {panel && (
        <BottomSheet
          title={
            panel === "stamps"
              ? "Album de tampons"
              : panel === "stats"
                ? "Mon voyage en chiffres"
                : panel === "teaser"
                  ? "Présentation de Gnouf in Korea"
                  : "Mes évolutions"
          }
          onClose={() => P(null)}
        >
          {panel === "teaser" && (
            <div className="teaser-video-wrap">
              <video
                className="teaser-video"
                src="./teaser-mignouf.mp4?v=noel-music"
                poster="./teaser-poster.jpg"
                controls
                playsInline
                preload="metadata"
              />
            </div>
          )}
          {panel === "stamps" && (
            <div className="album">
              {badges.map(([Icon, name, n, m, txt], j) => (
                <button
                  key={name}
                  className={n >= m ? "won" : ""}
                  aria-expanded={stamp === j}
                  onClick={() => S(stamp === j ? -1 : j)}
                >
                  <Icon />
                  <b>{name}</b>
                  <small>
                    {stamp === j
                      ? n + " / " + m + " " + txt
                      : n >= m
                        ? "Obtenu"
                        : n + " / " + m}
                  </small>
                </button>
              ))}
            </div>
          )}
          {panel === "stats" && <PersonalStats d={d} />}
          {panel === "evolutions" && (
            <div className="avatar-history">
              {acquired.map((a) => (
                <figure key={a.id}>
                  <img src={"./" + a.image} alt={a.name} loading="lazy" />
                  <figcaption>
                    {a.name}
                    <small>Niveau {a.levelMin}</small>
                    {selected.id === a.id ? (
                      <small>Avatar actif</small>
                    ) : (
                      <button
                        className="soft-button"
                        onClick={() => selectAvatar(a.id)}
                      >
                        Utiliser cet avatar
                      </button>
                    )}
                  </figcaption>
                </figure>
              ))}
              {!!d.pendingEvolutions.length && (
                <p className="pending-evolutions">
                  Évolutions en attente : niveaux{" "}
                  {d.pendingEvolutions.join(", ")}. Une réalisation apportant
                  une influence permettra de choisir leur branche.
                </p>
              )}
            </div>
          )}
        </BottomSheet>
      )}
    </div>
  );
}
