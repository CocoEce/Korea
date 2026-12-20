import { useState, useEffect, useRef, type ComponentType } from "react";
import { TierImageExport } from "./tier-image";
import { categoryTiers, isDefaultTier } from "./category-tiers";
import { cats, type Data } from "./model";
import {
  Soup,
  Landmark,
  Mountain,
  Store,
  Ticket,
  Plus,
  GripVertical,
  X,
  ArrowUp,
  ArrowDown,
} from "lucide-react";
const ranks = ["S", "A", "B", "C", "D", "Non classé"] as const;
type Rank = (typeof ranks)[number];
type Tier = Data["tiers"][number];
export function TierLists({
  d,
  cat,
  commit,
  Photo,
}: {
  d: Data;
  cat: number;
  commit: (d: Data) => void;
  Photo: ComponentType<{ id: string; onOpen?: () => void }>;
}) {
  const [active, A] = useState(""),
    [creating, Creating] = useState(false),
    [title, T] = useState(""),
    [category, C] = useState(cat < 0 ? 0 : cat),
    [editing, E] = useState(false),
    [adding, Adding] = useState(false),
    [selected, S] = useState(""),
    [picked, Pick] = useState<string[]>([]),
    [query, Q] = useState(""),
    [deleting, Delete] = useState(false),
    [hover, H] = useState("");
  useEffect(() => {
    A("");
    S("");
    Adding(false);
    E(false);
  }, [cat]);
  const heading = useRef<HTMLDivElement>(null);
  const defaults = categoryTiers(d);
  const personal = d.tiers.filter((t) => !isDefaultTier(t.id));
  const lists = [...defaults, ...personal].filter(
    (t) => cat < 0 || t.c === cat || t.id === active,
  );
  const storedTier = lists.find((t) => t.id === active) ?? lists[0];
  const automatic = !!storedTier && isDefaultTier(storedTier.id);
  const showBoard = () =>
    requestAnimationFrame(() =>
      heading.current?.scrollIntoView({ block: "start" }),
    );
  const realized = (id: string) => d.visits.some((v) => v.q === id);
  const tier = storedTier
    ? { ...storedTier, items: storedTier.items.filter((x) => realized(x.q)) }
    : undefined;
  const completed = d.quests.filter((q) => d.visits.some((v) => v.q === q.id));
  function save(t: Tier) {
    t = {
      ...t,
      items: [
        ...t.items,
        ...(storedTier?.items.filter((x) => !realized(x.q)) ?? []),
      ],
    };
    commit({
      ...d,
      tiers: d.tiers.some((x) => x.id === t.id)
        ? d.tiers.map((x) => (x.id === t.id ? t : x))
        : [...d.tiers, t],
    });
  }
  function rank(q: string, rank: Rank) {
    if (tier)
      save({
        ...tier,
        items: tier.items.map((x) => (x.q === q ? { ...x, rank } : x)),
      });
  }
  function reorder(direction: number) {
    if (!tier) return;
    const items = [...tier.items],
      i = items.findIndex((x) => x.q === selected);
    if (i < 0) return;
    let j = i + direction;
    while (j >= 0 && j < items.length && items[j].rank !== items[i].rank)
      j += direction;
    if (j < 0 || j >= items.length) return;
    [items[i], items[j]] = [items[j], items[i]];
    save({ ...tier, items });
  }
  const chosen = tier?.items.find((x) => x.q === selected),
    quest = d.quests.find((q) => q.id === selected);
  return (
    <div className="tier-lists">
      <div
        className="tier-category-tabs"
        role="group"
        aria-label="Classements par catégorie"
      >
        {defaults
          .filter((t) => cat < 0 || t.c === cat)
          .map((t) => {
            const Icon = [Soup, Landmark, Mountain, Store, Ticket][t.c];
            return (
              <button
                key={t.id}
                aria-pressed={tier?.id === t.id}
                className={tier?.id === t.id ? "on" : ""}
                onClick={() => {
                  A(t.id);
                  S("");
                  Adding(false);
                  E(false);
                  Creating(false);
                  Delete(false);
                }}
              >
                <Icon />
                <span>{t.title}</span>
              </button>
            );
          })}
      </div>
      {tier && (
        <>
          <div className="title tier-board-heading" ref={heading}>
            <div>
              <h2>{tier.title}</h2>
              <small>
                {tier.items.length} découvertes
                {automatic
                  ? " · ajoutées automatiquement"
                  : " · " + cats[tier.c]}
              </small>
            </div>
          </div>
          {!automatic && (
            <>
              <button
                className="cta"
                disabled={!completed.length}
                onClick={() => {
                  Adding(!adding);
                  Pick([]);
                  Q("");
                }}
              >
                <Plus />
                Ajouter des découvertes
              </button>
            </>
          )}
          {automatic && !tier.items.length && (
            <p className="tier-auto-empty">
              Tes découvertes de cette catégorie arriveront ici automatiquement.
            </p>
          )}
          {!automatic && adding && (
            <section className="quest-picker">
              <h3>Choisis tes découvertes</h3>
              <input
                type="search"
                aria-label="Rechercher une découverte"
                placeholder="Rechercher une quête vécue"
                value={query}
                onChange={(e) => Q(e.target.value)}
              />
              <div className="picker-options">
                {completed
                  .filter(
                    (q) =>
                      !tier.items.some((x) => x.q === q.id) &&
                      q.name.toLowerCase().includes(query.toLowerCase()),
                  )
                  .map((q) => (
                    <label key={q.id}>
                      <input
                        type="checkbox"
                        checked={picked.includes(q.id)}
                        onChange={() =>
                          Pick(
                            picked.includes(q.id)
                              ? picked.filter((x) => x !== q.id)
                              : [...picked, q.id],
                          )
                        }
                      />
                      <span>
                        {q.name}
                        <small>{cats[q.c]}</small>
                      </span>
                    </label>
                  ))}
              </div>
              {completed.every((q) => tier.items.some((x) => x.q === q.id)) && (
                <p>Toutes tes découvertes sont déjà dans ce classement.</p>
              )}
              <div className="actions">
                <button className="soft-button" onClick={() => Adding(false)}>
                  Annuler
                </button>
                <button
                  className="cta"
                  disabled={!picked.length}
                  onClick={() => {
                    save({
                      ...tier,
                      items: [
                        ...tier.items,
                        ...picked.map((q) => ({
                          q,
                          rank: "Non classé" as Rank,
                        })),
                      ],
                    });
                    Adding(false);
                  }}
                >
                  Ajouter ({picked.length})
                </button>
              </div>
            </section>
          )}
          <p className="tier-help">
            Touche une découverte, puis choisis son rang.
          </p>
          <div className="tier-board">
            {ranks.map((r) => (
              <div
                key={r}
                className={
                  "rank-row rank-" + r[0] + (hover === r ? " drop-target" : "")
                }
                data-tier={tier.id}
                data-rank={r}
                onDragOver={(e) => {
                  e.preventDefault();
                  H(r);
                }}
                onDragLeave={() => H("")}
                onDrop={(e) => {
                  e.preventDefault();
                  const q = e.dataTransfer.getData("text/plain");
                  if (tier.items.some((x) => x.q === q)) rank(q, r);
                  H("");
                }}
              >
                <b className="rank-label">
                  {r === "Non classé" ? "À classer" : r}
                </b>
                <div className="rank-content">
                  {tier.items
                    .filter((x) => x.rank === r)
                    .map((x) => {
                      const q = d.quests.find((q) => q.id === x.q);
                      if (!q) return null;
                      const Icon = [Soup, Landmark, Mountain, Store, Ticket][
                        q.c
                      ];
                      const pic = d.visits.find(
                        (v) => v.q === q.id && v.photos.length,
                      )?.photos[0];
                      return (
                        <div
                          className={
                            "rank-item" + (selected === q.id ? " selected" : "")
                          }
                          key={q.id}
                          draggable
                          onDragStart={(e) => {
                            e.dataTransfer.setData("text/plain", q.id);
                            S(q.id);
                          }}
                        >
                          {pic ? (
                            <Photo id={pic} onOpen={() => S(q.id)} />
                          ) : (
                            <button
                              className={"tier-art c" + q.c}
                              aria-label={"Classer " + q.name}
                              onClick={() => S(q.id)}
                            >
                              <Icon />
                            </button>
                          )}
                          <button className="rank-name" onClick={() => S(q.id)}>
                            {q.name}
                          </button>
                          <button
                            className="drag-handle"
                            aria-label={"Déplacer " + q.name}
                            onPointerDown={(e) => {
                              e.preventDefault();
                              e.currentTarget.setPointerCapture(e.pointerId);
                              S(q.id);
                            }}
                            onPointerMove={(e) => {
                              if (
                                !e.currentTarget.hasPointerCapture(e.pointerId)
                              )
                                return;
                              const target = document
                                .elementFromPoint(e.clientX, e.clientY)
                                ?.closest<HTMLElement>("[data-rank]");
                              H(
                                target?.dataset.tier === tier.id
                                  ? (target.dataset.rank ?? "")
                                  : "",
                              );
                            }}
                            onPointerUp={(e) => {
                              const target = document
                                .elementFromPoint(e.clientX, e.clientY)
                                ?.closest<HTMLElement>("[data-rank]");
                              if (target?.dataset.tier === tier.id)
                                rank(q.id, target.dataset.rank as Rank);
                              H("");
                            }}
                            onPointerCancel={() => H("")}
                          >
                            <GripVertical />
                          </button>
                        </div>
                      );
                    })}
                  {!tier.items.some((x) => x.rank === r) && (
                    <span className="rank-empty">
                      {r === "Non classé"
                        ? "Tes découvertes à placer"
                        : "Dépose ici"}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
          {chosen && quest && (
            <div
              className="rank-controls"
              role="region"
              aria-label={"Classer " + quest.name}
            >
              <div className="title">
                <b>{quest.name}</b>
                <button
                  aria-label="Fermer le choix du rang"
                  onClick={() => S("")}
                >
                  <X />
                </button>
              </div>
              <div className="rank-choices">
                {ranks.map((r) => (
                  <button
                    key={r}
                    className={chosen.rank === r ? "on" : ""}
                    aria-label={"Placer en " + r}
                    aria-pressed={chosen.rank === r}
                    onClick={() => rank(quest.id, r)}
                  >
                    {r === "Non classé" ? "À classer" : r}
                  </button>
                ))}
              </div>
              <div className="actions">
                <button className="soft-button" onClick={() => reorder(-1)}>
                  <ArrowUp />
                  Avant
                </button>
                <button className="soft-button" onClick={() => reorder(1)}>
                  <ArrowDown />
                  Après
                </button>
                {!automatic && (
                  <button
                    className="danger-button"
                    onClick={() => {
                      save({
                        ...tier,
                        items: tier.items.filter((x) => x.q !== quest.id),
                      });
                      S("");
                    }}
                  >
                    Retirer
                  </button>
                )}
              </div>
            </div>
          )}
        </>
      )}
      {tier && <TierImageExport d={d} tier={tier} />}
      <section className="tier-bonus">
        <div className="title">
          <div>
            <h3>Listes personnelles</h3>
            <small>Un bonus pour tes classements à thème.</small>
          </div>
          <button
            className="bonus-create"
            onClick={() => {
              Creating(true);
              E(false);
              T("");
              C(tier?.c ?? (cat < 0 ? 0 : cat));
            }}
          >
            <Plus />
            Créer une tier list
          </button>
        </div>
        {(creating || editing) && (
          <form
            className="tier-editor"
            onSubmit={(e) => {
              e.preventDefault();
              if (!title.trim()) return;
              if (creating) {
                const t: Tier = {
                  id: crypto.randomUUID(),
                  title: title.trim(),
                  c: category,
                  items: [],
                };
                commit({ ...d, tiers: [...d.tiers, t] });
                A(t.id);
                Creating(false);
                showBoard();
              } else if (tier) {
                save({ ...tier, title: title.trim(), c: category });
                E(false);
              }
            }}
          >
            <h3>
              {creating ? "Nouvelle tier list" : "Modifier le classement"}
            </h3>
            <label>
              Titre de la tier list
              <input
                autoFocus
                required
                maxLength={100}
                placeholder="Mes meilleurs ramens…"
                value={title}
                onChange={(e) => T(e.target.value)}
              />
            </label>
            <label>
              Catégorie de la tier list
              <select value={category} onChange={(e) => C(+e.target.value)}>
                {cats.map((c, i) => (
                  <option key={c} value={i}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <div className="actions">
              <button
                type="button"
                className="soft-button"
                onClick={() => {
                  Creating(false);
                  E(false);
                }}
              >
                Annuler
              </button>
              <button className="cta">
                {creating
                  ? "Créer mon classement"
                  : "Enregistrer le classement"}
              </button>
            </div>
          </form>
        )}
        {personal.length > 0 && (
          <div className="list-switcher" aria-label="Mes tier lists">
            {personal.map((t) => (
              <button
                key={t.id}
                className={tier?.id === t.id ? "on" : ""}
                onClick={() => {
                  A(t.id);
                  S("");
                  Adding(false);
                  E(false);
                  Delete(false);
                  showBoard();
                }}
              >
                {t.title}
                <small>
                  {t.items.filter((x) => realized(x.q)).length} découvertes
                </small>
              </button>
            ))}
          </div>
        )}

        {tier && !automatic && (
          <div className="custom-tier-management">
            {" "}
            <button
              className="soft-button"
              onClick={() => {
                T(tier.title);
                C(tier.c);
                E(!editing);
                Creating(false);
              }}
            >
              Modifier
            </button>
            <button
              className="danger-button delete-list"
              onClick={() => Delete(!deleting)}
            >
              Supprimer cette tier list
            </button>
            {deleting && (
              <section>
                <p>
                  Supprimer « {tier.title} » ? Tes souvenirs et tes notes sont
                  conservés.
                </p>
                <div className="actions">
                  <button onClick={() => Delete(false)}>Garder</button>
                  <button
                    className="danger-button"
                    onClick={() => {
                      commit({
                        ...d,
                        tiers: d.tiers.filter((t) => t.id !== tier.id),
                      });
                      A("");
                      S("");
                      Delete(false);
                    }}
                  >
                    Confirmer la suppression
                  </button>
                </div>
              </section>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
