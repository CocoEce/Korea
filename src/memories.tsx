import { useState, useEffect, type ComponentType } from "react";
import { cats, top, visitXP, type Data, type Q, type V } from "./model";
import { fold, allTags } from "./search";
import { LocalImage } from "./local-image";
import { image } from "./store";
import { Comparator } from "./comparator";
import { TierLists } from "./tiers";
import {
  Soup,
  Landmark,
  Mountain,
  Store,
  Ticket,
  Search,
  SlidersHorizontal,
  Columns2,
  Heart,
  X,
  Plus,
} from "lucide-react";
function Illustration({ c }: { c: number }) {
  const Icon = [Soup, Landmark, Mountain, Store, Ticket][c];
  return (
    <span className={"thumb c" + c}>
      <Icon />
    </span>
  );
}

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
  commit: (d: Data) => void;
}) {
  const [view, setView] = useState("Journal"),
    [cat, C] = useState(-1),
    [query, S] = useState(""),
    [city, Y] = useState(""),
    [date, D] = useState(""),
    [photo, P] = useState(-1),
    [source, U] = useState("");

  const [tag, Tag] = useState("");
  const [heartsOnly, HeartsOnly] = useState(false);
  const [tool, Tool] = useState<"search" | "filters" | null>(null);
  const searchable = view === "Journal" || view === "Galerie";
  const filtered =
    heartsOnly || !!tag || cat >= 0 || (searchable && !!(city || date));
  const visits = d.visits
    .filter((v) => {
      const q = d.quests.find((q) => q.id === v.q)!;
      return (
        (cat < 0 || q.c === cat) &&
        (!heartsOnly || d.hearts.includes(q.id)) &&
        (!date || v.day === date) &&
        (!city || fold(v.loc).includes(fold(city))) &&
        (!tag || [...(v.tags ?? []), ...(q.tags ?? [])].includes(tag)) &&
        fold(
          [
            q.name,
            v.note,
            v.loc,
            v.friend,
            ...(v.tags ?? []),
            ...(q.tags ?? []),
          ].join(" "),
        ).includes(fold(query))
      );
    })
    .sort((a, b) => b.day.localeCompare(a.day) || b.time - a.time);
  const photos = visits.flatMap((v) => v.photos.map((id) => ({ id, v })));
  const ranked = top(d, cat).filter(
    (x) =>
      (!heartsOnly || d.hearts.includes(x.q.id)) &&
      (!tag ||
        [
          ...(x.q.tags ?? []),
          ...x.visits.flatMap((v) => v.tags ?? []),
        ].includes(tag)),
  );
  useEffect(() => {
    let active = true,
      url = "";
    if (photo >= 0 && photos[photo])
      image(photos[photo].id).then((b) => {
        if (b && active) {
          url = URL.createObjectURL(b);
          U(url);
        }
      });
    return () => {
      active = false;
      URL.revokeObjectURL(url);
      U("");
    };
  }, [photo, photos[photo]?.id]);
  return (
    <>
      <div className="compact-heading">
        <h1>Souvenirs</h1>
        <div className="compact-tools">
          <button
            aria-label="Comparer"
            title="Comparer deux quêtes"
            className={view === "Comparer" ? "active-tool" : ""}
            onClick={() => setView("Comparer")}
          >
            <Columns2 />
          </button>
          {searchable && (
            <button
              className={query ? "active-tool" : ""}
              aria-label="Rechercher les souvenirs"
              aria-expanded={tool === "search"}
              aria-controls="memory-search"
              onClick={() => Tool(tool === "search" ? null : "search")}
            >
              <Search />
              {query && <i />}
            </button>
          )}
          <button
            className={filtered ? "active-tool" : ""}
            aria-label="Filtrer les souvenirs"
            aria-expanded={tool === "filters"}
            aria-controls="memory-options"
            onClick={() => Tool(tool === "filters" ? null : "filters")}
          >
            <SlidersHorizontal />
            {filtered && <i />}
          </button>
        </div>
      </div>
      <div className="filters">
        {["Journal", "Top", "Tier lists", "Galerie"].map((v) => (
          <button
            key={v}
            className={view === v ? "on" : ""}
            onClick={() => setView(v)}
          >
            {v}
          </button>
        ))}
      </div>
      {tool === "search" && searchable && (
        <div className="compact-panel" id="memory-search">
          <input
            autoFocus
            type="search"
            aria-label="Rechercher les souvenirs"
            placeholder="Un souvenir…"
            value={query}
            onChange={(e) => S(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape" || e.key === "Enter") {
                Tool(null);
                e.currentTarget.blur();
              }
            }}
          />
        </div>
      )}
      {tool === "filters" && (
        <div className="compact-panel" id="memory-options">
          <label>
            Catégorie
            <select value={cat} onChange={(e) => C(+e.target.value)}>
              <option value={-1}>Toutes les catégories</option>
              {cats.map((c, i) => (
                <option key={c} value={i}>
                  {c}
                </option>
              ))}
            </select>
          </label>
          {searchable && (
            <div className="compact-filter-grid">
              <label>
                Lieu
                <input
                  aria-label="Ville du souvenir"
                  placeholder="Ville ou lieu"
                  value={city}
                  onChange={(e) => Y(e.target.value)}
                />
              </label>
              <label>
                Date
                <input
                  type="date"
                  aria-label="Date du souvenir"
                  value={date}
                  onChange={(e) => D(e.target.value)}
                />
              </label>
            </div>
          )}
          <label>
            Tag des souvenirs
            <select value={tag} onChange={(e) => Tag(e.target.value)}>
              <option value="">Tous les tags</option>
              {allTags(d).map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={heartsOnly}
              onChange={(e) => HeartsOnly(e.target.checked)}
            />
            Mes coups de cœur
          </label>
          <button className="soft-button" onClick={() => Tool(null)}>
            Voir les résultats
          </button>
        </div>
      )}
      {(filtered || (searchable && query)) && (
        <div className="active-filters">
          {heartsOnly && (
            <button onClick={() => HeartsOnly(false)}>
              Coups de cœur <X />
            </button>
          )}
          {tag && (
            <button aria-label="Effacer le tag" onClick={() => Tag("")}>
              #{tag}
              <X />
            </button>
          )}
          {searchable && query && (
            <button onClick={() => S("")} aria-label="Effacer la recherche">
              « {query} » <X />
            </button>
          )}
          {cat >= 0 && (
            <button onClick={() => C(-1)} aria-label="Toutes les catégories">
              {cats[cat]} <X />
            </button>
          )}
          {searchable && (city || date) && (
            <button
              onClick={() => {
                Y("");
                D("");
              }}
              aria-label="Effacer le lieu et la date"
            >
              {[city, date].filter(Boolean).join(" · ")} <X />
            </button>
          )}
        </div>
      )}
      {view === "Journal" &&
        (visits.length ? (
          visits.map((v) => {
            const q = d.quests.find((q) => q.id === v.q)!;
            return (
              <section key={v.id} className="memory">
                <div className="memory-cover">
                  {v.photos[0] ? (
                    <Photo id={v.photos[0]} />
                  ) : (
                    <Illustration c={q.c} />
                  )}
                </div>
                <button className="back" onClick={() => edit(q, v)}>
                  <b>{q.name}</b>
                </button>
                <small>
                  {cats[q.c]} ·{" "}
                  {new Date(v.day + "T12:00:00").toLocaleDateString("fr", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  })}{" "}
                  · visite {v.ordinal ?? 1} · {visitXP(v)} XP
                </small>
                <p>
                  {v.loc} {v.rating !== null && ` · ${v.rating}/20`} ·{" "}
                  {v.photos.length} photo(s)
                </p>
                <p>{v.note}</p>
                <div className="actions">
                  <button
                    aria-label="Coup de cœur"
                    aria-pressed={d.hearts.includes(q.id)}
                    onClick={() =>
                      commit({
                        ...d,
                        hearts: d.hearts.includes(q.id)
                          ? d.hearts.filter((id) => id !== q.id)
                          : [...d.hearts, q.id],
                      })
                    }
                  >
                    <Heart />
                  </button>
                  <button onClick={() => edit(q, v)}>Modifier</button>
                  <button
                    className="repeat-experience"
                    aria-label={`Revivre ${q.name}`}
                    onClick={() => repeat(q)}
                  >
                    <Plus />
                    Revivre
                  </button>
                  <button onClick={() => open(q)}>Voir la quête</button>
                  <button
                    onClick={() =>
                      confirm("Supprimer ce souvenir et recalculer les XP ?") &&
                      commit({
                        ...d,
                        visits: d.visits.filter((x) => x.id !== v.id),
                      })
                    }
                  >
                    Supprimer
                  </button>
                </div>
              </section>
            );
          })
        ) : (
          <p>Tes prochaines expériences apparaîtront ici.</p>
        ))}
      {view === "Top" &&
        (ranked.length ? (
          ranked.map((x, i) => (
            <button className="panel" key={x.q.id} onClick={() => open(x.q)}>
              {(x.q.cover ??
                x.visits.find((v) => v.photos.length)?.photos[0]) && (
                <LocalImage
                  id={
                    (x.q.cover ??
                      x.visits.find((v) => v.photos.length)?.photos[0])!
                  }
                />
              )}
              <strong>
                {i + 1}. {x.q.name}
              </strong>
              <span>
                {x.average.toLocaleString("fr", { maximumFractionDigits: 2 })}
                /20
                <small>
                  {x.visits.length} réalisations · {x.count} notes
                </small>
              </span>
            </button>
          ))
        ) : (
          <p>Note une expérience pour commencer ton Top.</p>
        ))}
      {view === "Galerie" && (
        <>
          <div className="gallery">
            {photos.map((p, i) => (
              <div key={p.id}>
                <Photo id={p.id} onOpen={() => P(i)} />
                <button onClick={() => P(i)}>Ouvrir · {p.v.day}</button>
              </div>
            ))}
          </div>
          {!photos.length && (
            <p>Ajoute des photos à tes expériences pour remplir ta galerie.</p>
          )}
          {photo >= 0 && photos[photo] && (
            <dialog open className="lightbox">
              <button onClick={() => P(-1)}>Fermer</button>
              {source && <img src={source} alt="Souvenir" />}
              <div className="actions">
                <button disabled={photo === 0} onClick={() => P(photo - 1)}>
                  Précédente
                </button>
                <button
                  disabled={photo === photos.length - 1}
                  onClick={() => P(photo + 1)}
                >
                  Suivante
                </button>
                <button
                  onClick={() => {
                    const v = photos[photo].v;
                    P(-1);
                    edit(
                      d.quests.find((q) => q.id === v.q)!,
                      v,
                    );
                  }}
                >
                  Voir l’expérience
                </button>
              </div>
            </dialog>
          )}
        </>
      )}
      {view === "Comparer" && <Comparator d={d} Photo={Photo} />}
      {view === "Tier lists" && (
        <TierLists d={d} cat={cat} commit={commit} Photo={Photo} />
      )}
    </>
  );
}
