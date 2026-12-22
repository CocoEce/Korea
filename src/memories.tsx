import {
  useState,
  useEffect,
  useRef,
  useLayoutEffect,
  type ComponentType,
} from "react";
import { cats, visitXP, type Data, type Q, type V } from "./model";
import { allTags } from "./search";
import { LocalImage } from "./local-image";
import { image } from "./store";
import { Comparator } from "./comparator";
import { TierLists } from "./tiers";
import { BottomSheet } from "./bottom-sheet";
import { MemoryJournal } from "./memory-journal";
import {
  filterMemories,
  initialMemoryFilters,
  rankedMemories,
  sortMemories,
  type MemorySort,
} from "./memory-view";
import { useMemoryLayout } from "./memory-preferences";
import {
  SlidersHorizontal,
  Columns2,
  Heart,
  X,
  Rows3,
  LayoutGrid,
  Pencil,
  ListChecks,
  Trash2,
  Plus,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";

export function Memories({
  d,
  Photo,
  open,
  edit,
  repeat,
  commit,
}: {
  d: Data;
  Photo: ComponentType<{ id: string; onOpen?: () => void }>;
  open: (q: Q) => void;
  edit: (q: Q, v: V) => void;
  repeat: (q: Q) => void;
  commit: (change: (current: Data) => Data) => Promise<void>;
}) {
  const [view, View] = useState("Journal"),
    [filters, F] = useState(initialMemoryFilters),
    [sort, Sort] = useState<MemorySort>("date"),
    [layout, Layout] = useMemoryLayout();
  const [expanded, E] = useState<Record<string, boolean>>({});
  const positions = useRef<Record<string, number>>({});
  const switchView = (next: string) => {
    positions.current[view] = scrollY;
    View(next);
  };
  useLayoutEffect(() => {
    window.scrollTo(0, positions.current[view] ?? 0);
  }, [view]);
  const [tools, Tools] = useState(false),
    [target, T] = useState<{ id: string; mode: "menu" | "detail" } | null>(
      null,
    ),
    [deleting, Delete] = useState(false),
    [photoId, P] = useState("");
  const [source, U] = useState(""),
    [photoError, PE] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null),
    cancel = useRef<HTMLButtonElement>(null),
    editButton = useRef<HTMLButtonElement>(null);
  const visits = filterMemories(d, filters),
    sorted = sortMemories(d, visits, sort),
    ranked = rankedMemories(d, visits);
  const photos = sorted.flatMap((v) => v.photos.map((id) => ({ id, v }))),
    photoIndex = photos.findIndex((p) => p.id === photoId),
    photo = photos[photoIndex];
  const chosen = target ? d.visits.find((v) => v.id === target.id) : undefined,
    quest = chosen ? d.quests.find((q) => q.id === chosen.q) : undefined;
  const patch = (next: Partial<typeof filters>) => F({ ...filters, ...next });
  const filtered =
    filters.category >= 0 ||
    filters.query ||
    filters.city ||
    filters.date ||
    filters.tag ||
    filters.hearts;
  const close = () => {
    T(null);
    Delete(false);
  };
  const choose = (
    v: V,
    mode: "menu" | "detail",
    button?: HTMLButtonElement,
  ) => {
    button?.focus();
    Delete(false);
    T({ id: v.id, mode });
  };
  const heart = (q: Q) =>
    commit((current) => ({
      ...current,
      hearts: current.hearts.includes(q.id)
        ? current.hearts.filter((id) => id !== q.id)
        : [...current.hearts, q.id],
    }));
  useLayoutEffect(() => {
    if (target && !chosen) {
      T(null);
      Delete(false);
      heading.current?.focus({ preventScroll: true });
    }
  }, [target, chosen]);
  useLayoutEffect(() => {
    if (target) (deleting ? cancel : editButton).current?.focus();
  }, [deleting]);
  useEffect(() => {
    if (photoId && !photo) P("");
  }, [photoId, photo?.id]);
  useEffect(() => {
    let active = true,
      url = "";
    U("");
    PE(false);
    if (photo?.id)
      image(photo.id)
        .then((blob) => {
          if (!active) return;
          if (!blob) {
            PE(true);
            return;
          }
          url = URL.createObjectURL(blob);
          U(url);
        })
        .catch(() => {
          if (active) PE(true);
        });
    return () => {
      active = false;
      URL.revokeObjectURL(url);
    };
  }, [photo?.id]);
  return (
    <div className="memories-screen">
      <header className="compact-heading memories-heading">
        <h1 ref={heading} tabIndex={-1}>
          Souvenirs
        </h1>
        <div className="compact-tools">
          <button
            aria-label="Comparer"
            title="Comparer deux découvertes"
            className={view === "Comparer" ? "active-tool" : ""}
            onClick={() => switchView("Comparer")}
          >
            <Columns2 />
          </button>
          <button
            aria-label="Filtrer les souvenirs"
            title="Rechercher et filtrer"
            className={filtered ? "active-tool" : ""}
            aria-haspopup="dialog"
            onClick={(e) => {
              e.currentTarget.focus();
              Tools(true);
            }}
          >
            <SlidersHorizontal />
          </button>
        </div>
      </header>
      <div className="memory-tabs" aria-label="Vues des souvenirs">
        {["Journal", "Top", "Tier lists", "Galerie"].map((name) => (
          <button
            key={name}
            className={view === name ? "on" : ""}
            onClick={() => switchView(name)}
          >
            {name}
          </button>
        ))}
      </div>
      <div className="memory-toolbar">
        <div className="memory-display-tools">
          {view === "Journal" && (
            <>
              <button
                aria-label="Affichage compact"
                aria-pressed={layout === "compact"}
                onClick={() => Layout("compact")}
              >
                <Rows3 />
              </button>
              <button
                aria-label="Affichage photo"
                aria-pressed={layout === "photo"}
                onClick={() => Layout("photo")}
              >
                <LayoutGrid />
              </button>
            </>
          )}
          <button
            className="memory-heart-filter"
            aria-label="Coups de cœur de toutes les catégories"
            title="Coups de cœur de toutes les catégories"
            aria-pressed={filters.hearts}
            onClick={() =>
              patch({
                hearts: !filters.hearts,
                ...(!filters.hearts ? { category: -1 } : {}),
              })
            }
          >
            <Heart />
          </button>
        </div>
        {(view === "Journal" || view === "Galerie") && (
          <select
            aria-label="Trier les souvenirs"
            value={sort}
            onChange={(e) => Sort(e.target.value as MemorySort)}
          >
            <option value="date">Date · récentes</option>
            <option value="rating">Note · décroissante</option>
            <option value="category">Catégorie</option>
          </select>
        )}
        {view === "Top" && (
          <small>
            {filtered ? "Moyenne des expériences filtrées" : "Par note moyenne"}
          </small>
        )}
      </div>
      {filtered && (
        <div className="active-filters">
          {filters.hearts && (
            <button onClick={() => patch({ hearts: false })}>
              Coups de cœur
              <X />
            </button>
          )}
          {filters.category >= 0 && (
            <button
              aria-label="Toutes les catégories"
              onClick={() => patch({ category: -1 })}
            >
              {cats[filters.category]}
              <X />
            </button>
          )}
          {filters.tag && (
            <button
              aria-label="Effacer le tag"
              onClick={() => patch({ tag: "" })}
            >
              #{filters.tag}
              <X />
            </button>
          )}
          {filters.query && (
            <button
              aria-label="Effacer la recherche"
              onClick={() => patch({ query: "" })}
            >
              « {filters.query} »<X />
            </button>
          )}
          {(filters.city || filters.date) && (
            <button
              aria-label="Effacer le lieu et la date"
              onClick={() => patch({ city: "", date: "" })}
            >
              {[filters.city, filters.date].filter(Boolean).join(" · ")}
              <X />
            </button>
          )}
        </div>
      )}
      {view === "Journal" &&
        (visits.length ? (
          <MemoryJournal
            d={d}
            visits={visits}
            sort={sort}
            layout={layout}
            expanded={expanded}
            onExpand={(key, open) =>
              E((s) => (s[key] === open ? s : { ...s, [key]: open }))
            }
            Photo={Photo}
            detail={(v) => choose(v, "detail")}
            menu={(v, button) => choose(v, "menu", button)}
            heart={heart}
            repeat={repeat}
          />
        ) : (
          <p>Tes prochaines expériences apparaîtront ici.</p>
        ))}
      {view === "Top" &&
        (ranked.length ? (
          <div className="memory-top">
            {ranked.map((g, i) => {
              const pic =
                g.q.cover ?? g.visits.find((v) => v.photos.length)?.photos[0];
              return (
                <button
                  className="top-card"
                  key={g.q.id}
                  onClick={() => open(g.q)}
                >
                  <div className={"top-cover c" + g.q.c}>
                    {pic ? <LocalImage id={pic} /> : <span>{cats[g.q.c]}</span>}
                    <b className="top-position">{i + 1}</b>
                  </div>
                  <div className="top-caption">
                    <strong>
                      {i + 1}. {g.q.name}
                    </strong>
                    <span className="top-score">
                      {g.average!.toLocaleString("fr", {
                        maximumFractionDigits: 2,
                      })}
                      /20
                    </span>
                    <small>
                      {g.visits.length} expérience
                      {g.visits.length > 1 ? "s" : ""} ·{" "}
                      {g.visits.filter((v) => v.rating !== null).length} note
                      {g.visits.filter((v) => v.rating !== null).length > 1
                        ? "s"
                        : ""}
                    </small>
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <p>Note une expérience pour commencer ton Top.</p>
        ))}
      {view === "Galerie" && (
        <>
          <div className="gallery memory-gallery">
            {photos.map((p) => (
              <div key={p.id}>
                <Photo id={p.id} onOpen={() => P(p.id)} />
                <button className="gallery-caption" onClick={() => P(p.id)}>
                  <b>{d.quests.find((q) => q.id === p.v.q)?.name}</b>
                  <span>Ouvrir · {p.v.day}</span>
                </button>
              </div>
            ))}
          </div>
          {!photos.length && (
            <p>Ajoute des photos à tes expériences pour remplir ta galerie.</p>
          )}
        </>
      )}
      {view === "Comparer" && (
        <Comparator d={d} Photo={Photo} visits={visits} />
      )}
      {view === "Tier lists" && (
        <TierLists
          d={d}
          cat={filters.category}
          commit={(next) =>
            commit((current) => ({ ...current, tiers: next.tiers }))
          }
          Photo={Photo}
          visibleIds={new Set(visits.map((v) => v.q))}
          filtered={!!filtered}
        />
      )}
      {tools && (
        <BottomSheet
          title="Rechercher et filtrer"
          className="memory-options"
          onClose={() => Tools(false)}
        >
          <label>
            Recherche
            <input
              type="search"
              aria-label="Rechercher les souvenirs"
              placeholder="Souvenir, quête, ville, tag…"
              value={filters.query}
              onChange={(e) => patch({ query: e.target.value })}
            />
          </label>
          <div className="compact-filter-grid">
            <label>
              Catégorie
              <select
                aria-label="Catégorie des souvenirs"
                value={filters.category}
                onChange={(e) => patch({ category: +e.target.value })}
              >
                <option value={-1}>Toutes les catégories</option>
                {cats.map((name, i) => (
                  <option value={i} key={name}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Lieu
              <input
                aria-label="Ville du souvenir"
                placeholder="Ville de la quête ou lieu"
                value={filters.city}
                onChange={(e) => patch({ city: e.target.value })}
              />
            </label>
          </div>
          <label>
            Date
            <input
              type="date"
              aria-label="Date du souvenir"
              value={filters.date}
              onChange={(e) => patch({ date: e.target.value })}
            />
          </label>
          <label>
            Tag des souvenirs
            <select
              aria-label="Tag des souvenirs"
              value={filters.tag}
              onChange={(e) => patch({ tag: e.target.value })}
            >
              <option value="">Tous les tags</option>
              {allTags(d).map((tag) => (
                <option key={tag}>{tag}</option>
              ))}
            </select>
          </label>
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={filters.hearts}
              onChange={(e) => patch({ hearts: e.target.checked })}
            />
            Mes coups de cœur
          </label>
          <div className="actions">
            <button
              className="soft-button"
              onClick={() => F(initialMemoryFilters)}
            >
              Tout effacer
            </button>
            <button className="cta" onClick={() => Tools(false)}>
              Voir les résultats
            </button>
          </div>
        </BottomSheet>
      )}
      {chosen && quest && target && (
        <BottomSheet
          title={quest.name}
          onClose={close}
          className="memory-actions-sheet"
        >
          <small>
            {new Date(chosen.day + "T12:00:00").toLocaleDateString("fr")} ·{" "}
            {chosen.rating === null ? "Sans note" : chosen.rating + "/20"} ·{" "}
            {visitXP(chosen)} XP
          </small>
          {target.mode === "detail" && !deleting && (
            <div className="memory-detail">
              <p>{chosen.loc || quest.city}</p>
              <p className="memory-full-note">{chosen.note}</p>
              <div className="photos">
                {chosen.photos.map((id) => (
                  <Photo key={id} id={id} />
                ))}
              </div>
            </div>
          )}
          {deleting ? (
            <div className="memory-delete">
              <h3>Mettre ce souvenir à la corbeille ?</h3>
              <p>
                Ses {visitXP(chosen)} XP seront retirés. Tu pourras restaurer ce
                souvenir et ses photos depuis Réglages.
              </p>
              <div className="actions">
                <button
                  ref={cancel}
                  className="soft-button"
                  onClick={() => Delete(false)}
                >
                  Garder le souvenir
                </button>
                <button
                  className="danger-button"
                  onClick={() =>
                    commit((current) => ({
                      ...current,
                      visits: current.visits.filter((v) => v.id !== chosen.id),
                    }))
                  }
                >
                  Mettre à la corbeille
                </button>
              </div>
            </div>
          ) : (
            <div className="memory-menu">
              <button
                ref={editButton}
                onClick={() => {
                  close();
                  edit(quest, chosen);
                }}
              >
                <Pencil />
                Modifier
              </button>
              <button
                onClick={() => {
                  close();
                  open(quest);
                }}
              >
                <ListChecks />
                Voir la quête
              </button>
              <button
                onClick={() => {
                  close();
                  repeat(quest);
                }}
              >
                <Plus />
                Revivre
              </button>
              <button className="danger-button" onClick={() => Delete(true)}>
                <Trash2 />
                Supprimer
              </button>
            </div>
          )}
        </BottomSheet>
      )}
      {photo && (
        <BottomSheet
          title={
            d.quests.find((q) => q.id === photo.v.q)?.name ?? "Photo du voyage"
          }
          className="memory-lightbox"
          closeLabel="Fermer"
          onClose={() => P("")}
        >
          <div className="gallery-full-photo">
            {source ? (
              <img src={source} alt="Souvenir" />
            ) : (
              <p>
                {photoError
                  ? "Photo indisponible sur cet appareil"
                  : "Chargement…"}
              </p>
            )}
          </div>
          <small>
            {photo.v.day} · {photoIndex + 1} / {photos.length}
          </small>
          <div className="gallery-navigation">
            <button
              disabled={photoIndex <= 0}
              aria-label="Précédente"
              onClick={() => P(photos[photoIndex - 1].id)}
            >
              <ChevronLeft />
            </button>
            <button
              onClick={() => {
                P("");
                edit(
                  d.quests.find((q) => q.id === photo.v.q)!,
                  photo.v,
                );
              }}
            >
              Voir l’expérience
            </button>
            <button
              disabled={photoIndex >= photos.length - 1}
              aria-label="Suivante"
              onClick={() => P(photos[photoIndex + 1].id)}
            >
              <ChevronRight />
            </button>
          </div>
        </BottomSheet>
      )}
    </div>
  );
}
