import { useState } from "react";
import {
  Soup,
  Landmark,
  Mountain,
  Store,
  Ticket,
  Plus,
  SlidersHorizontal,
  X,
  Bookmark,
  FilePenLine,
  EyeOff,
  Trash2,
  Lock,
} from "lucide-react";
import { cats, costs, type Data, type Q } from "./model";
import { GAME } from "./game-config";
import type { MutateData } from "./data-mutation";
import { BottomSheet } from "./bottom-sheet";
import { LocalImage } from "./local-image";
import { allTags } from "./search";
import { initialQuestView, visibleQuests, type QuestView } from "./quest-view";
const icons = [Soup, Landmark, Mountain, Store, Ticket];
export function QuestBrowser({
  d,
  view,
  change,
  open,
  realize,
  bookmark,
  add,
  resume,
  commit,
  tripStarted = true,
  onGoStart,
}: {
  d: Data;
  view: QuestView;
  change: (view: QuestView) => void;
  open: (q: Q) => void;
  realize: (q: Q) => void;
  bookmark: (q: Q) => void;
  add: () => void;
  resume: (draft: Data["drafts"][number]) => void;
  commit: MutateData;
  tripStarted?: boolean;
  onGoStart?: () => void;
}) {
  const [panel, P] = useState<"filters" | "drafts" | "hidden" | null>(null);
  const [discard, D] = useState("");
  const patch = (next: Partial<QuestView>) => change({ ...view, ...next });
  const show = (name: typeof panel, target: HTMLButtonElement) => {
    target.focus();
    P(name);
  };
  const drafts = d.drafts.filter(
    (x) => !d.quests.find((q) => q.id === x.quest.id)?.deletedAt,
  );
  const hidden = d.quests.filter(
    (q) => d.hidden.includes(q.id) && !q.archived && q.deletedAt === undefined,
  );
  const matches = visibleQuests(d, view);
  const filtered = view.query || view.city || view.difficulty || view.tag;
  return (
    <div className="quest-browser">
      <header className="quest-heading">
        <h1>Quêtes</h1>
        <div className="compact-tools">
          {drafts.length > 0 && (
            <button
              className="draft-trigger"
              aria-label={`Brouillons (${drafts.length})`}
              aria-haspopup="dialog"
              onClick={(e) => show("drafts", e.currentTarget)}
            >
              <FilePenLine />
              <span>{drafts.length}</span>
            </button>
          )}
          <button
            aria-label="Ajouter"
            title="Ajouter"
            className="quest-add"
            onClick={add}
          >
            <Plus />
          </button>
        </div>
      </header>
      {!tripStarted && (
        <div className="trip-locked-banner" role="status">
          <span>
            <Lock /> Quêtes verrouillées avant le départ — tu peux déjà explorer
            et ajouter des favoris !
          </span>
          {onGoStart && (
            <button type="button" className="soft-button" onClick={onGoStart}>
              Démarrer le voyage
            </button>
          )}
        </div>
      )}
      <div className="quest-categories" aria-label="Catégories des quêtes">
        {view.mode === 1 && (
          <button
            aria-pressed={view.envyCategory === -1}
            onClick={() => patch({ envyCategory: -1 })}
          >
            Toutes
          </button>
        )}
        {cats.map((name, i) => {
          const Icon = icons[i];
          const active = d.quests.filter(
            (q) => q.c === i && !q.archived && q.deletedAt === undefined,
          );
          const n = active.filter((q) =>
            d.visits.some((v) => v.q === q.id),
          ).length;
          return (
            <button
              key={i}
              aria-label={name}
              aria-pressed={
                (view.mode === 1 ? view.envyCategory : view.category) === i
              }
              onClick={() =>
                patch({
                  category: i,
                  envyCategory: i,
                  query: "",
                  city: "",
                  difficulty: "",
                  tag: "",
                })
              }
            >
              <Icon />
              <span>
                {name}
                <small aria-hidden="true">
                  {n} / {active.length}
                </small>
              </span>
            </button>
          );
        })}
      </div>
      <div className="quest-toolbar">
        <div className="compact-tools">
          <button
            aria-label="Rechercher les quêtes"
            title="Trier et filtrer"
            className={filtered ? "active-tool" : ""}
            aria-haspopup="dialog"
            onClick={(e) => show("filters", e.currentTarget)}
          >
            <SlidersHorizontal />
          </button>
        </div>
      </div>
      {filtered && (
        <div className="active-filters">
          <button
            aria-label="Effacer les filtres des quêtes"
            onClick={() =>
              patch({ query: "", city: "", difficulty: "", tag: "" })
            }
          >
            {[
              view.query,
              view.city,
              view.tag,
              view.difficulty !== "" ? GAME.difficulties[+view.difficulty] : "",
            ]
              .filter(Boolean)
              .join(" · ")}
            <X />
          </button>
        </div>
      )}
      <small className="quest-result-count">{matches.length} à découvrir</small>
      {!matches.length && <p>Aucun résultat dans cette sélection.</p>}
      <div className="quest-list">
        {matches.map((q) => {
          const Icon = icons[q.c],
            ii = parseInt(q.id.slice(3));
          return (
            <article key={q.id} className="quest-row">
              <button className="entry" onClick={() => open(q)}>
                {q.cover ? (
                  <LocalImage id={q.cover} />
                ) : q.c === 3 ? (
                  <span className={"pack p" + ii}>
                    {["MILK", "TUNA", "HONEY", "SHIN", "", "MELON"][ii - 30] ||
                      "SNACK"}
                  </span>
                ) : (
                  <span className={"thumb c" + q.c}>
                    <Icon />
                  </span>
                )}
                <span>
                  <b>{q.name}</b>
                  <small>
                    {[q.city, q.friend && "Conseil de " + q.friend]
                      .filter(Boolean)
                      .join(" · ") || q.hint}
                  </small>
                  <em>
                    {GAME.difficulties[q.d]} · {costs[q.d]} XP
                    {drafts.some((x) => x.quest.id === q.id)
                      ? " · Brouillon"
                      : ""}
                  </em>
                </span>
              </button>
              <button
                className="quest-bookmark"
                aria-label={`Favori : ${q.name}`}
                aria-pressed={d.stars.includes(q.id)}
                onClick={() => bookmark(q)}
              >
                <Bookmark />
              </button>
              <button
                className={"tick" + (!tripStarted ? " is-locked" : "")}
                aria-label={
                  tripStarted
                    ? "Réaliser " + q.name
                    : "Quête verrouillée avant le départ : " + q.name
                }
                title={
                  tripStarted
                    ? "Réaliser"
                    : "Démarre le voyage sur l’accueil pour réaliser tes quêtes"
                }
                disabled={!tripStarted}
                onClick={() => tripStarted && realize(q)}
              >
                {tripStarted ? <Plus /> : <Lock />}
              </button>
            </article>
          );
        })}
      </div>
      {hidden.length > 0 && (
        <button
          className="hidden-trigger"
          onClick={(e) => show("hidden", e.currentTarget)}
          aria-haspopup="dialog"
        >
          <EyeOff />
          Quêtes masquées ({hidden.length})
        </button>
      )}
      {panel && (
        <BottomSheet
          title={
            panel === "filters"
              ? "Rechercher et trier"
              : panel === "drafts"
                ? `Brouillons (${drafts.length})`
                : "Quêtes masquées"
          }
          onClose={() => P(null)}
        >
          {panel === "filters" && (
            <div className="quest-filter-fields">
              <label>
                Recherche
                <input
                  data-sheet-focus
                  type="search"
                  aria-label="Rechercher"
                  placeholder="Nom, ville, tag…"
                  value={view.query}
                  onChange={(e) => patch({ query: e.target.value })}
                />
              </label>
              <label>
                Tri
                <select
                  aria-label="Trier les quêtes"
                  value={view.sort}
                  onChange={(e) =>
                    patch({ sort: e.target.value as QuestView["sort"] })
                  }
                >
                  <option value="added">Date d’ajout · récents</option>
                  <option value="name">Alphabétique</option>
                  <option value="difficulty">Difficulté · croissante</option>
                  <option value="xp">XP · décroissants</option>
                </select>
              </label>
              <div className="compact-filter-grid">
                <label>
                  Ville
                  <select
                    aria-label="Ville"
                    value={view.city}
                    onChange={(e) => patch({ city: e.target.value })}
                  >
                    <option value="">Toutes</option>
                    {[...new Set(d.quests.map((q) => q.city).filter(Boolean))]
                      .sort()
                      .map((city) => (
                        <option key={city}>{city}</option>
                      ))}
                  </select>
                </label>
                <label>
                  Difficulté
                  <select
                    aria-label="Difficulté"
                    value={view.difficulty}
                    onChange={(e) => patch({ difficulty: e.target.value })}
                  >
                    <option value="">Toutes</option>
                    {GAME.difficulties.map((name, i) => (
                      <option key={name} value={i}>
                        {name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <label>
                Tag des quêtes
                <select
                  aria-label="Tag des quêtes"
                  value={view.tag}
                  onChange={(e) => patch({ tag: e.target.value })}
                >
                  <option value="">Tous les tags</option>
                  {allTags(d).map((tag) => (
                    <option key={tag}>{tag}</option>
                  ))}
                </select>
              </label>
              {view.mode === 1 && (
                <label>
                  Catégorie
                  <select
                    aria-label="Catégorie"
                    value={view.envyCategory}
                    onChange={(e) => patch({ envyCategory: +e.target.value })}
                  >
                    <option value={-1}>Toutes les catégories</option>
                    {cats.map((name, i) => (
                      <option value={i} key={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <button
                className="soft-button"
                onClick={() =>
                  change({
                    ...initialQuestView,
                    category: view.category,
                    mode: view.mode,
                    envyCategory: view.envyCategory,
                    sort: view.sort,
                  })
                }
              >
                Réinitialiser les filtres
              </button>
              <button className="cta" onClick={() => P(null)}>
                Voir les résultats ({matches.length})
              </button>
            </div>
          )}
          {panel === "drafts" && (
            <div className="draft-list">
              {drafts.length ? (
                drafts.map((x) => (
                  <div key={x.id} className="draft-row">
                    <button
                      onClick={() => {
                        P(null);
                        resume(x);
                      }}
                    >
                      <span>
                        Brouillon · {x.quest.name || "Nouvelle quête"}
                      </span>
                      <small>
                        {cats[x.quest.c]} ·{" "}
                        {x.visit
                          ? `${x.visit.photos.length} photo(s)`
                          : "Quête à préparer"}
                      </small>
                    </button>
                    {discard === x.id ? (
                      <div className="inline-confirm">
                        <p>Supprimer ce brouillon ?</p>
                        <button
                          className="danger-button"
                          onClick={async () => {
                            await commit((d) => ({
                              ...d,
                              drafts: d.drafts.filter((y) => y.id !== x.id),
                            }));
                            D("");
                          }}
                        >
                          Supprimer le brouillon
                        </button>
                        <button onClick={() => D("")}>Garder</button>
                      </div>
                    ) : (
                      <button
                        className="icon-button"
                        aria-label={`Supprimer le brouillon ${x.quest.name || "sans nom"}`}
                        onClick={() => D(x.id)}
                      >
                        <Trash2 />
                      </button>
                    )}
                  </div>
                ))
              ) : (
                <p>Aucun brouillon.</p>
              )}
            </div>
          )}
          {panel === "hidden" && (
            <div>
              {hidden.map((q) => (
                <div className="hidden-quest" key={q.id}>
                  <span>
                    {q.name}
                    <small>{cats[q.c]}</small>
                  </span>
                  <button
                    className="soft-button"
                    onClick={() =>
                      commit((d) => ({
                        ...d,
                        hidden: d.hidden.filter((id) => id !== q.id),
                      }))
                    }
                    aria-label={`Réafficher ${q.name}`}
                  >
                    Réafficher
                  </button>
                </div>
              ))}
            </div>
          )}
        </BottomSheet>
      )}
    </div>
  );
}
