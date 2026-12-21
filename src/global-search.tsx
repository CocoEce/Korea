import { useState } from "react";
import { Search } from "lucide-react";
import { BottomSheet } from "./bottom-sheet";
import type { Data } from "./model";
import { searchAll } from "./search";
export function GlobalSearch({
  d,
  onQuest,
  onVisit,
  onPlace,
}: {
  d: Data;
  onQuest: (id: string) => void;
  onVisit: (id: string) => void;
  onPlace: (id: string) => void;
}) {
  const [open, O] = useState(false),
    [query, Q] = useState(""),
    [kind, K] = useState("");
  const found = searchAll(d, query);
  const results = {
    quests: !kind || kind === "quests" ? found.quests : [],
    visits: !kind || kind === "visits" ? found.visits : [],
    places: !kind || kind === "places" ? found.places : [],
    tags: !kind || kind === "tags" ? found.tags : [],
  };
  function choose(run: () => void) {
    O(false);
    run();
  }
  return (
    <>
      <div className="global-search-trigger">
        <button
          aria-label="Recherche globale"
          className="soft-button"
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={(e) => {
            e.currentTarget.focus();
            O(!open);
          }}
        >
          <Search />
        </button>
      </div>
      {open && (
        <BottomSheet
          className="global-search"
          title="Dans ton carnet"
          closeLabel="Fermer la recherche globale"
          onClose={() => O(false)}
        >
          <input
            autoFocus
            data-sheet-focus
            type="search"
            aria-label="Chercher dans tout le carnet"
            placeholder="Souvenir, adresse, ville, tag…"
            value={query}
            onChange={(e) => Q(e.target.value)}
          />
          <select
            aria-label="Types de résultats"
            value={kind}
            onChange={(e) => K(e.target.value)}
          >
            <option value="">Tout le carnet</option>
            <option value="quests">Quêtes</option>
            <option value="visits">Expériences</option>
            <option value="places">Adresses, quartiers et villes</option>
            <option value="tags">Tags</option>
          </select>
          {query.trim() ? (
            <>
              {results.quests.length > 0 && (
                <>
                  <h3>Quêtes</h3>
                  {results.quests.map((q) => (
                    <button
                      className="panel"
                      key={q.id}
                      onClick={() => choose(() => onQuest(q.id))}
                    >
                      {q.name}
                    </button>
                  ))}
                </>
              )}
              {results.visits.length > 0 && (
                <>
                  <h3>Expériences</h3>
                  {results.visits.map((v) => (
                    <button
                      className="panel"
                      key={v.id}
                      onClick={() => choose(() => onVisit(v.id))}
                    >
                      {d.quests.find((q) => q.id === v.q)?.name} · {v.day}
                      <small>{v.note.slice(0, 100)}</small>
                    </button>
                  ))}
                </>
              )}
              {results.places.length > 0 && (
                <>
                  <h3>Adresses, quartiers et villes</h3>
                  {results.places.map((p) => (
                    <button
                      className="panel"
                      key={p.id}
                      onClick={() => choose(() => onPlace(p.id))}
                    >
                      {p.name}
                      <small>
                        {p.kind === "address"
                          ? "Adresse"
                          : p.kind === "city"
                            ? "Ville"
                            : "Quartier"}
                      </small>
                    </button>
                  ))}
                </>
              )}
              {results.tags.length > 0 && (
                <>
                  <h3>Tags</h3>
                  <div className="active-filters">
                    {results.tags.map((t) => (
                      <button key={t} onClick={() => Q(t)}>
                        #{t}
                      </button>
                    ))}
                  </div>
                </>
              )}
              {!Object.values(results).some((a) => a.length) && (
                <p>Aucun résultat. Essaie un autre nom ou un tag.</p>
              )}
            </>
          ) : (
            <p>La recherche reste sur cet appareil.</p>
          )}
        </BottomSheet>
      )}
    </>
  );
}
