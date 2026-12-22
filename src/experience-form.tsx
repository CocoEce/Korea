import { useState, useRef, type ComponentType, type RefObject } from "react";
import { cats, costs, type Data, type Q, type V } from "./model";
import {
  Soup,
  Landmark,
  Mountain,
  Store,
  Ticket,
  Trash2,
  Check,
} from "lucide-react";
import { TagsInput } from "./metadata";
import { similar } from "./search";
import { GAME } from "./game-config";
import { experiencePreview, difficultyLocked } from "./experience-preview";
import { ExperiencePhotos } from "./experience-photos";
const names = GAME.difficulties;
const today = () => {
  const t = new Date();
  return new Date(+t - t.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
};
export function ExperienceForm({
  d,
  q,
  v,
  Qset,
  Vset,
  run,
  saveForm,
  saveDraft,
  onMediaProblems,
  busy,
  dirty,
  draftStatus,
  blobs,
  Photo,
}: {
  d: Data;
  q: Q;
  v: V | null;
  Qset: (q: Q) => void;
  Vset: (v: V | null) => void;
  run: (f: () => Promise<void>) => Promise<void>;
  saveForm: () => void;
  saveDraft: () => Promise<void>;
  onMediaProblems: (n: number) => void;
  busy: boolean;
  dirty: RefObject<boolean>;
  draftStatus: string;
  blobs: RefObject<Map<string, Blob>>;
  Photo: ComponentType<{ id: string; file?: Blob }>;
}) {
  const [photoProblems, Problems] = useState(0);
  const currentVisit = useRef(v);
  currentVisit.current = v;
  const preview = v ? experiencePreview(d, q, v) : null;
  const known = d.quests.some((x) => x.id === q.id),
    FormIcon = [Soup, Landmark, Mountain, Store, Ticket][q.c];
  const input = (
    key: "name" | "hint" | "friend" | "city" | "country" | "link",
    label: string,
  ) => (
    <label>
      {label}
      <input
        required={key === "name"}
        value={q[key]}
        onChange={(e) => Qset({ ...q, [key]: e.target.value })}
      />
    </label>
  );
  const categoryNames = cats.map((s, i) => (
    <option key={i} value={i}>
      {s}
    </option>
  ));
  return (
    <form
      className="experience-form"
      onChange={() => (dirty.current = true)}
      onSubmit={(e) => {
        e.preventDefault();
        saveForm();
      }}
    >
      <header className="experience-heading">
        <span className={"thumb c" + q.c}>
          <FormIcon />
        </span>
        <div>
          <small>
            {v
              ? d.visits.some((w) => w.id === v.id)
                ? "Compléter mon souvenir"
                : "Une nouvelle découverte"
              : "Mon carnet de voyage"}
          </small>
          <h1>{q.name || (v ? "Mon expérience" : "Nouvelle quête")}</h1>
        </div>
      </header>
      {!known || !v ? (
        <>
          {input("name", "Nom *")}
          {similar(
            q,
            d.quests.filter((x) => !x.mergedInto),
          ).length > 0 && (
            <aside>
              <p>
                Une découverte proche existe déjà :{" "}
                {similar(
                  q,
                  d.quests.filter((x) => !x.mergedInto),
                )
                  .map((x) => x.name)
                  .join(" · ")}
                . Tu peux garder cette création si elle est différente.
              </p>
            </aside>
          )}
          <label>
            Catégorie
            <select
              aria-label="Catégorie"
              value={q.c}
              onChange={(e) => Qset({ ...q, c: +e.target.value })}
            >
              {categoryNames}
            </select>
          </label>
          <details
            className="extra-details quest-form-details"
            open={v ? true : undefined}
          >
            <summary>
              {v ? "Difficulté et détails de la quête" : "Ajout détaillé"}
            </summary>
            <label>
              Difficulté
              <select
                aria-label="Difficulté"
                disabled={difficultyLocked(d, q)}
                value={q.d}
                onChange={(e) => {
                  Qset({ ...q, d: +e.target.value });
                  if (v && !d.visits.some((w) => w.id === v.id))
                    Vset({ ...v, base: costs[+e.target.value] });
                }}
              >
                {names.map((n, j) => (
                  <option key={n} value={j}>
                    {n} · {costs[j]} XP
                  </option>
                ))}
              </select>
            </label>
            <details className="extra-details">
              <summary>Recommandation et autres détails</summary>
              {input("friend", "Recommandé par")}
              <div className="grid grid-cols-2 gap-3">
                {input("city", "Ville")}
                {input("country", "Pays")}
              </div>
              {input("link", "Adresse ou lien Naver Map")}
              {input("hint", "Précision")}
              <TagsInput
                d={d}
                value={q.tags}
                label="Tags de la quête"
                onChange={(tags) => Qset({ ...q, tags })}
              />
              <div className="compact-filter-grid">
                {(["lat", "lng"] as const).map((key) => (
                  <label key={key}>
                    {key === "lat"
                      ? "Latitude de la quête"
                      : "Longitude de la quête"}
                    <input
                      type="number"
                      step="any"
                      min={key === "lat" ? -90 : -180}
                      max={key === "lat" ? 90 : 180}
                      value={q[key] ?? ""}
                      onChange={(e) =>
                        Qset({
                          ...q,
                          [key]: e.target.value === "" ? null : +e.target.value,
                        })
                      }
                    />
                  </label>
                ))}
              </div>
            </details>
          </details>
        </>
      ) : null}
      {known && v && !difficultyLocked(d, q) && (
        <label>
          Difficulté
          <select
            aria-label="Difficulté"
            value={q.d}
            onChange={(e) => {
              Qset({ ...q, d: +e.target.value });
              Vset({ ...v, base: costs[+e.target.value] });
            }}
          >
            {names.map((name, i) => (
              <option key={name} value={i}>
                {name} · {costs[i]} XP
              </option>
            ))}
          </select>
        </label>
      )}
      {v && (
        <>
          <ExperiencePhotos
            count={v.photos.length}
            run={run}
            issuesChanged={(n) => {
              Problems(n);
              onMediaProblems(n);
            }}
            add={(entries) => {
              const latest = currentVisit.current!;
              entries.forEach(([id, blob]) => blobs.current.set(id, blob));
              dirty.current = true;
              Vset({
                ...latest,
                photos: [...latest.photos, ...entries.map(([id]) => id)],
              });
            }}
          />
          <div className="photos">
            {v.photos.map((id) => (
              <div key={id}>
                <Photo id={id} file={blobs.current.get(id)} />
                <button
                  type="button"
                  aria-label="Retirer la photo"
                  onClick={() => {
                    dirty.current = true;
                    return Vset({
                      ...v,
                      photos: v.photos.filter((x) => x !== id),
                    });
                  }}
                >
                  <Trash2 />
                </button>
              </div>
            ))}
          </div>

          <div className="rating-control">
            <label htmlFor="experience-rating">Note sur 20 · +20 %</label>
            <strong>
              {v.rating === null ? "Sans note" : v.rating + "/20"}
            </strong>
            <input
              id="experience-rating"
              type="range"
              min="0"
              max="20"
              step="1"
              aria-valuetext={
                v.rating === null
                  ? "Sans note. Déplace le curseur pour noter."
                  : v.rating + " sur 20"
              }
              value={v.rating ?? 10}
              onChange={(e) => Vset({ ...v, rating: +e.target.value })}
              onClick={(e) => {
                if (v.rating === null) {
                  dirty.current = true;
                  Vset({ ...v, rating: +e.currentTarget.value });
                }
              }}
            />
            <div className="rating-scale">
              <span>0</span>
              <button
                type="button"
                aria-pressed={v.rating === null}
                onClick={() => {
                  dirty.current = true;
                  Vset({ ...v, rating: null });
                }}
              >
                Sans note
              </button>
              <span>20</span>
            </div>
          </div>
          <details
            className="extra-details"
            open={!!(v.loc || v.note || v.friend || v.place || v.tags?.length)}
          >
            <summary>Détails du souvenir</summary>
            <label>
              Date de réalisation
              <input
                type="date"
                required
                max={today()}
                value={v.day}
                onChange={(e) => Vset({ ...v, day: e.target.value })}
              />
            </label>
            <label>
              Lieu · +20 %
              <input
                value={v.loc}
                onChange={(e) => Vset({ ...v, loc: e.target.value })}
              />
            </label>
            <label>
              Souvenir · +10 %
              <textarea
                value={v.note}
                onChange={(e) => Vset({ ...v, note: e.target.value })}
              />
            </label>
            <label>
              Adresse associée
              <select
                value={v.place ?? ""}
                onChange={(e) =>
                  Vset({ ...v, place: e.target.value || undefined })
                }
              >
                <option value="">Aucun lieu associé</option>
                {d.places.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <small>Associer un lieu ne valide pas sa découverte.</small>
            <label>
              Recommandé par pour ce souvenir
              <input
                value={v.friend ?? ""}
                onChange={(e) => Vset({ ...v, friend: e.target.value })}
              />
            </label>
            <TagsInput
              d={d}
              value={v.tags}
              label="Tags du souvenir"
              onChange={(tags) => Vset({ ...v, tags })}
            />
            <small>Chaque bonus compte une fois par expérience.</small>
          </details>
        </>
      )}
      <div className="save-dock">
        {v && preview && (
          <details className="experience-xp">
            <summary>
              <strong>
                {preview.editing
                  ? (preview.delta > 0 ? "+" : "") + preview.delta + " XP"
                  : "+" + preview.total + " XP"}
              </strong>
              <span>
                {preview.editing ? "Variation réelle" : "Cette expérience"}
              </span>
              <small>Total : {preview.total} XP</small>
            </summary>
            <div className="xp-breakdown">
              <p>
                {v.rulesVersion === 1 || v.legacyXP !== undefined || v.xpLock
                  ? `Base historique : ${preview.baseXP} XP avant bonus`
                  : `Base : ${preview.base} XP · réalisation à ${Math.round(preview.coefficient * 100)} % · ${preview.baseXP} XP avant bonus`}
              </p>
              <p>
                {[
                  v.photos.length > 0 && "Photo +30 %",
                  (v.loc.trim() || v.place) && "Lieu +20 %",
                  v.rating !== null && "Note +20 %",
                  v.note.trim() && "Description +10 %",
                ]
                  .filter(Boolean)
                  .join(" · ") || "Aucun bonus"}
              </p>
              {(v.rulesVersion === 1 ||
                v.legacyXP !== undefined ||
                v.xpLock) && <small>Crédit historique conservé.</small>}
            </div>
          </details>
        )}
        <div className="form-save-actions">
          <button
            type="button"
            className="draft-save"
            disabled={busy || photoProblems > 0}
            onClick={saveDraft}
          >
            Enregistrer en brouillon
          </button>
          <button className="cta" disabled={busy || photoProblems > 0}>
            {v
              ? preview?.editing
                ? "Enregistrer les modifications"
                : "Terminer l’expérience"
              : known
                ? "Enregistrer"
                : "Créer la quête"}
            <Check />
          </button>
        </div>
        <small className="draft-status" role="status">
          {draftStatus ||
            (dirty.current
              ? "Sauvegarde du brouillon…"
              : d.drafts.some((x) => x.id === (v?.id ?? q.id))
                ? "Brouillon enregistré sur cet appareil"
                : "Les détails sont facultatifs")}
        </small>
      </div>
    </form>
  );
}
