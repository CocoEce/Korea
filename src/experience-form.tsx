import type { ComponentType, RefObject } from "react";
import { cats, costs, visitXP, type Data, type Q, type V } from "./model";
import {
  Soup,
  Landmark,
  Mountain,
  Store,
  Ticket,
  ImagePlus,
  Trash2,
  Check,
} from "lucide-react";
import { TagsInput } from "./metadata";
import { similar } from "./search";
import { GAME } from "./game-config";
import { resize } from "./store";
const names = GAME.difficulties;
const uid = () => crypto.randomUUID();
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
  busy,
  dirty,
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
  busy: boolean;
  dirty: RefObject<boolean>;
  blobs: RefObject<Map<string, Blob>>;
  Photo: ComponentType<{ id: string; file?: Blob }>;
}) {
  const known = d.quests.some((x) => x.id === q.id),
    FormIcon = [Soup, Landmark, Mountain, Store, Ticket][q.c];
  const vs = (q: Q) => d.visits.filter((v) => v.q === q.id);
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
      {v && (
        <>
          <h2 className="form-subtitle">Mon expérience</h2>
          <p>Une photo, une note, une anecdote… à toi de choisir.</p>
        </>
      )}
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
              value={q.c}
              onChange={(e) => Qset({ ...q, c: +e.target.value })}
            >
              {categoryNames}
            </select>
          </label>
          <label>
            Difficulté
            <select
              disabled={!!vs(q).length}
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
        </>
      ) : null}
      {v && (
        <>
          <label className="panel photo-drop">
            <ImagePlus />
            Ajouter mes photos · +30 %
            <input
              type="file"
              hidden
              accept="image/*"
              multiple
              onChange={(e) => {
                let files = Array.from(e.target.files || []);
                e.target.value = "";
                run(async () => {
                  let photos = [...v.photos];
                  for (const f of files) {
                    let id = uid();
                    blobs.current.set(id, await resize(f));
                    photos.push(id);
                  }
                  dirty.current = true;
                  Vset({ ...v, photos });
                });
              }}
            />
          </label>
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

          <label>
            Note sur 20 · +20 %
            <input
              type="number"
              min="0"
              max="20"
              inputMode="numeric"
              value={v.rating ?? ""}
              onChange={(e) =>
                Vset({
                  ...v,
                  rating: e.target.value === "" ? null : +e.target.value,
                })
              }
            />
          </label>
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
        {v && (
          <div className="xp-preview">
            <strong>+{visitXP(v)} XP</strong>
            <small>
              {[
                v.photos.length > 0 && "Photo ✓",
                (v.loc.trim() || v.place) && "Lieu ✓",
                v.rating !== null && "Note ✓",
                v.note.trim() && "Récit ✓",
              ]
                .filter(Boolean)
                .join(" · ") || "Complète ton souvenir pour les bonus"}
            </small>
          </div>
        )}
        <button className="cta" disabled={busy}>
          {v
            ? d.visits.some((w) => w.id === v.id)
              ? "Enregistrer les modifications"
              : "Enregistrer et terminer la quête"
            : "Enregistrer"}
          <Check />
        </button>
        <small className="draft-status" role="status">
          {dirty.current
            ? "Sauvegarde du brouillon…"
            : d.drafts.some((x) => x.id === (v?.id ?? q.id))
              ? "Brouillon enregistré sur cet appareil"
              : "Les détails sont facultatifs"}
        </small>
      </div>
    </form>
  );
}
