import { createRoot } from "react-dom/client";
import { useState as state, useEffect, useRef } from "react";
import {
  Search,
  X,
  Settings,
  UserRound,
  ListChecks,
  Plus,
  Soup,
  Landmark,
  Mountain,
  Store,
  Ticket,
  Check,
  Star,
  Camera,
  Footprints,
  Trophy,
  Compass,
  ArrowLeft,
  MapPin,
  ImagePlus,
  Trash2,
  ChevronRight,
  Heart,
  Gift,
  Utensils,
  Flag,
} from "lucide-react";
import { motion } from "motion/react";
import {
  visitXP,
  cats,
  ledger,
  merge,
  costs,
  due,
  xp,
  level,
  total,
  threshold,
  type Data,
  type Q,
  type V,
} from "./model";
import { load, update, persist, image, download, resize, read } from "./store";
import "./style.css";
import { Memories } from "./memories";
const today = () => {
  let t = new Date();
  return new Date(+t - t.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
};
const icons = [Soup, Landmark, Mountain, Store, Ticket],
  names = ["Facile", "Classique", "Rare", "Épique", "Légendaire"],
  uid = () => crypto.randomUUID();
const empty = (c: number): Q => ({
  id: "me-" + uid(),
  mine: true,
  c,
  d: 1,
  name: "",
  city: "",
  country: "Corée du Sud",
  hint: "",
  link: "",
  friend: "",
});
function moment(q: Q, vs: V[]): V {
  return {
    id: uid(),
    q: q.id,
    base: vs[0]?.base ?? costs[q.d],
    day: today(),
    time: Date.now(),
    photos: [],
    rating: null,
    loc: "",
    note: "",
  };
}
const toggle = (a: string[], i: string) =>
  a.includes(i) ? a.filter((x) => x !== i) : [...a, i];
function Photo({
  id,
  file,
  onOpen,
}: {
  id: string;
  file?: Blob;
  onOpen?: () => void;
}) {
  const [src, set] = state(""),
    [failed, fail] = state(false);
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    let alive = true,
      url = "";
    async function make() {
      const b = file || (await image(id));
      if (!b) throw Error();
      const small = await resize(b, 240);
      if (alive) {
        url = URL.createObjectURL(small);
        set(url);
      }
    }
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries.some((x) => x.isIntersecting)) {
          obs.disconnect();
          thumbQueue = thumbQueue
            .then(() => (alive ? make() : undefined))
            .catch(() => {
              if (alive) fail(true);
            });
        }
      },
      { rootMargin: "240px" },
    );
    obs.observe(ref.current!);
    return () => {
      alive = false;
      obs.disconnect();
      if (url) URL.revokeObjectURL(url);
    };
  }, [id, file]);
  return (
    <button
      type="button"
      ref={ref}
      className="thumbPhoto"
      aria-label="Agrandir la photo"
      onClick={async () => {
        if (onOpen) return onOpen();
        const blob = file || (await image(id));
        if (!blob) return;
        const u = URL.createObjectURL(blob);
        const dialog = document.createElement("dialog");
        const pic = new Image();
        pic.src = u;
        pic.alt = "Souvenir";
        dialog.append(pic);
        dialog.setAttribute(
          "aria-label",
          "Photo agrandie, toucher pour fermer",
        );
        dialog.onclick = () => dialog.close();
        dialog.onclose = () => {
          URL.revokeObjectURL(u);
          dialog.remove();
        };
        document.body.append(dialog);
        dialog.showModal();
      }}
    >
      {src ? (
        <img src={src} alt="Photo du souvenir" />
      ) : failed ? (
        "Indisponible"
      ) : (
        "…"
      )}
    </button>
  );
}
let thumbQueue: Promise<void> = Promise.resolve();
function App({ start }: { start: Data }) {
  const [questSearch, QS] = state(false);
  const [recent, Recent] = state<Q | null>(null);
  const [celebration, Celebrate] = state<{ name: string; xp: number } | null>(
    null,
  );
  const [d, set] = state(start),
    [tab, T] = state("Quêtes"),
    [c, C] = state(0),
    [filter, F] = state(0),
    [envyCat, EC] = state(-1),
    [query, S] = state(""),
    [city, Y] = state(""),
    [dif, D] = state(""),
    [q, Qset] = state(empty(0)),
    [v, Vset] = state<V | null>(null),
    [busy, B] = state(false),
    [msg, M] = state(""),
    [reaction, R] = state(0),
    [stamp, A] = state(-1),
    [later, L] = state(false),
    [offline, O] = state(false);
  const blobs = useRef(new Map<string, Blob>()),
    timer = useRef(0),
    lock = useRef(false);
  function tell(m: string) {
    M(m);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => M(""), 3000);
  }
  const dirty = useRef(false);
  const dataRef = useRef(d);
  dataRef.current = d;
  const formRef = useRef({ q, v });
  formRef.current = { q, v };
  const [pending, Pending] = state<Data | null>(null);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty.current) {
        e.preventDefault();
        e.returnValue = true;
      }
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);
  useEffect(() => {
    if (tab !== "Édition" || !dirty.current) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    const flush = () => {
      if (cancelled) return;
      if (lock.current) {
        timer = setTimeout(flush, 100);
        return;
      }
      run(async () => {
        const current = dataRef.current,
          id = v?.id ?? q.id;
        await commit(
          {
            ...current,
            drafts: [
              ...current.drafts.filter((x) => x.id !== id),
              { id, quest: q, visit: v },
            ],
          },
          blobs.current,
        );
        if (formRef.current.q === q && formRef.current.v === v)
          dirty.current = false;
      }, true);
    };
    timer = setTimeout(flush, 350);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [q, v, tab]);
  async function go(t: string) {
    if (tab === "Édition" && dirty.current) {
      while (lock.current)
        await new Promise((resolve) => setTimeout(resolve, 20));
      const d = dataRef.current;
      await run(async () => {
        const id = v?.id ?? q.id;
        await commit(
          {
            ...d,
            drafts: [
              ...d.drafts.filter((x) => x.id !== id),
              { id, quest: q, visit: v },
            ],
          },
          blobs.current,
        );
        dirty.current = false;
      });
      if (dirty.current) return;
    }
    if (tab === "Édition") {
      blobs.current.clear();
      dirty.current = false;
    }

    Recent(null);
    T(t);
    window.scrollTo(0, 0);
  }
  async function run(f: () => Promise<void>, quiet = false) {
    if (lock.current) return;
    lock.current = true;
    if (!quiet) B(true);
    try {
      await f();
    } catch (e) {
      alert(
        "Opération interrompue. " +
          (e instanceof Error ? e.message : "Vérifie le stockage disponible."),
      );
    } finally {
      if (!quiet) B(false);
      lock.current = false;
    }
  }
  async function commit(
    next: Data,
    added = new Map<string, Blob>(),
    replace = false,
  ) {
    const prev = dataRef.current;
    const now = Date.now();
    const realized = new Set(next.visits.map((v) => v.q));
    next = {
      ...next,
      stars: next.stars.filter((id) => !realized.has(id)),
      tiers: next.tiers.map((t) => ({
        ...t,
        items: t.items.filter((x) => realized.has(x.q)),
      })),
      changed: now,
      since: next.since || now,
    };
    next = ledger(next, now);
    await persist(prev, next, added, replace);
    dataRef.current = next;
    set(next);
    const delta = total(next) - total(prev);
    if (delta)
      tell(
        (delta > 0 ? "+" : "") +
          delta +
          " XP" +
          (level(total(next)) > level(total(prev))
            ? " · Niveau " + level(total(next))
            : ""),
      );
  }
  useEffect(() => {
    if ("serviceWorker" in navigator && import.meta.env.PROD)
      navigator.serviceWorker
        .register("./sw.js")
        .then(async () => {
          await navigator.serviceWorker.ready;
          const check = () => {
            if (navigator.serviceWorker.controller) O(true);
          };
          navigator.serviceWorker.addEventListener("controllerchange", check);
          check();
        })
        .catch(() => tell("Installation hors ligne indisponible"));
    update(start)
      .then((next) => {
        if (next !== start) Pending(next);
      })
      .catch(() => {});
  }, []);
  useEffect(() => {
    if (
      !pending ||
      busy ||
      lock.current ||
      !["Profil", "Quêtes", "Réglages"].includes(tab)
    )
      return;
    Pending(null);
    if (pending.version <= d.version) return;
    const next = merge(d, {
      version: pending.version,
      items: pending.quests.filter((x) => !x.mine && !x.archived),
    });
    run(async () => {
      await persist(d, next);
      set(next);
    });
  }, [pending, busy, tab, d]);
  const done = d.quests.filter((x) => d.visits.some((y) => y.q === x.id)),
    score = total(d),
    lvl = level(score),
    a = threshold(lvl),
    b = threshold(lvl + 1);
  const vs = (x: Q) => d.visits.filter((y) => y.q === x.id);
  const count = (i: number) => done.filter((x) => x.c === i).length;
  const badges: [typeof Flag, string, number, number, string][] = [
    [Flag, "Premier pas", done.length, 1, "quête réalisée"],
    [Utensils, "Fin gourmet", count(0), 3, "plats goûtés"],
    [
      Compass,
      "Curieux",
      cats.filter((_, i) => count(i) > 0).length,
      5,
      "catégories explorées",
    ],
    [
      Camera,
      "Photographe",
      d.visits.flatMap((x) => x.photos).length,
      5,
      "photos conservées",
    ],
    [Store, "Épicerie", count(3), 3, "produits goûtés"],
    [Footprints, "En chemin", count(2), 3, "aventures vécues"],
    [Landmark, "Patrimoine", count(1), 3, "lieux visités"],
    [Ticket, "Vie locale", count(4), 3, "sorties vécues"],
    [Trophy, "Sommet", lvl, 30, "niveaux atteints"],
  ];
  const items = d.quests.filter((x) => (filter === 1 ? true : x.c === c)),
    cities = [...new Set(items.map((x) => x.city).filter(Boolean))];
  const matches = items.filter(
    (x) =>
      !d.hidden.includes(x.id) &&
      !vs(x).length &&
      !x.archived &&
      (filter !== 1 ||
        (d.stars.includes(x.id) && (envyCat < 0 || x.c === envyCat))) &&
      (!city || x.city === city) &&
      (!dif || +dif === x.d) &&
      [x.name, x.hint, x.friend, x.ko, x.city, x.country]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  function clear() {
    S("");
    Y("");
    D("");
  }
  function open(x: Q) {
    Qset(x);
    go("Fiche");
  }
  function edit(x: Q, w: V | null) {
    blobs.current.clear();
    Qset(x);
    const draft =
      d.drafts.find((y) => y.id === (w?.id ?? x.id)) ??
      (w && !d.visits.some((v) => v.id === w.id)
        ? d.drafts.find(
            (y) => y.visit?.q === x.id && !d.visits.some((v) => v.id === y.id),
          )
        : undefined);
    Qset(draft?.quest ?? x);
    Vset(
      draft
        ? draft.visit
        : w && !d.visits.some((v) => v.id === w.id)
          ? { ...w, ordinal: (d.counters[x.id] ?? 0) + 1 }
          : w,
    );
    go("Édition");
  }
  function star(x: Q) {
    return (
      <button
        aria-label="Mes envies"
        disabled={vs(x).length > 0}
        aria-pressed={d.stars.includes(x.id)}
        onClick={() =>
          run(() => commit({ ...d, stars: toggle(d.stars, x.id) }))
        }
      >
        <Star size={18} />
      </button>
    );
  }
  async function saveForm() {
    while (lock.current)
      await new Promise((resolve) => setTimeout(resolve, 20));
    const d = dataRef.current;
    run(async () => {
      if (!q.name.trim()) return tell("Indique un nom");
      if (v && (!v.day || v.day > today())) return tell("Vérifie la date");
      if (v && !d.visits.some((w) => w.id === v.id)) v.time = Date.now();
      const exists = d.quests.some((x) => x.id === q.id);
      if (v && !d.visits.some((w) => w.id === v.id))
        v.ordinal = (d.counters[q.id] ?? 0) + 1;
      const next = {
        ...d,
        counters: v
          ? {
              ...d.counters,
              [q.id]: Math.max(d.counters[q.id] ?? 0, v.ordinal ?? 0),
            }
          : d.counters,
        stars: v ? d.stars.filter((id) => id !== q.id) : d.stars,
        drafts: d.drafts.filter((x) => x.id !== (v?.id ?? q.id)),
        quests: exists
          ? d.quests.map((x) => (x.id === q.id && q.mine && !v ? q : x))
          : [q, ...d.quests],
        visits: !v
          ? d.visits
          : [...d.visits.filter((x) => x.id !== v.id), v].sort(
              (a, b) => a.time - b.time,
            ),
      };
      await commit(next, blobs.current);
      C(q.c);
      clear();
      F(0);
      dirty.current = false;
      go(v ? "Souvenirs" : "Quêtes");
      if (v) Celebrate({ name: q.name, xp: total(next) - total(d) });
    });
  }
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
  const FormIcon = icons[q.c];
  const known = d.quests.some((x) => x.id === q.id);
  const categoryNames = cats.map((s, i) => (
    <option key={i} value={i}>
      {s}
    </option>
  ));
  const progress = (
    <div className="progress">
      <div className="flex items-center justify-between">
        <strong>
          Niveau {lvl} <small>/ 30</small>
        </strong>
        <b>{score} XP</b>
      </div>
      <progress max={b - a} value={lvl === 30 ? b - a : score - a} />
      <small>
        {lvl === 30
          ? "Seuil final atteint"
          : b - score + " XP avant le niveau " + (lvl + 1)}
      </small>
    </div>
  );
  const back = () => go(tab === "Édition" && known ? "Fiche" : "Quêtes");
  return (
    <main>
      <fieldset disabled={busy}>
        <nav>
          {["Profil", "Quêtes", "Souvenirs", "Réglages"].map((l, i) => {
            const Icon = [UserRound, ListChecks, Camera, Settings][i];
            return (
              <button
                key={i}
                aria-label={l}
                className={
                  (i === 3 ? "gear " : "") +
                  ((tab === "Profil"
                    ? 0
                    : tab === "Réglages"
                      ? 3
                      : tab === "Souvenirs"
                        ? 2
                        : 1) === i
                    ? "on"
                    : "")
                }
                onClick={() => go(l)}
              >
                <Icon />
                {i !== 3 && l}
              </button>
            );
          })}
        </nav>
        {due(d) && !later && (
          <aside>
            Copie de secours recommandée{" "}
            <button onClick={() => go("Réglages")}>Exporter</button>
            <button onClick={() => L(true)}>Plus tard</button>
          </aside>
        )}
        {tab === "Profil" && (
          <>
            <section>
              <button
                className="room"
                aria-label="Jouer avec la figurine"
                onClick={() => R((r) => r + 1 + Math.floor(Math.random() * 2))}
              >
                <motion.img
                  key={reaction}
                  src="./figurine.webp"
                  alt="Figurine dans sa chambre à Séoul"
                  animate={
                    reaction % 3 === 0
                      ? { y: [0, -19, 0] }
                      : reaction % 3 === 1
                        ? { rotate: [0, 9, -9, 0] }
                        : { scale: [1, 0.88, 1] }
                  }
                  transition={{ duration: 0.48 }}
                />
              </button>
              {progress}
            </section>
            <div className="title">
              <h2>Album de tampons</h2>
              <b>{badges.filter((x) => x[2] >= x[3]).length} / 9</b>
            </div>
            <div className="album">
              {badges.map(([Icon, name, n, m, txt], j) => (
                <button
                  key={j}
                  className={n >= m ? "won" : ""}
                  onClick={() => A(stamp === j ? -1 : j)}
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
          </>
        )}
        {tab === "Quêtes" && d.drafts.length > 0 && (
          <section>
            <h2>Brouillons</h2>
            {d.drafts.map((x) => (
              <div className="actions" key={x.id}>
                <button
                  onClick={() => {
                    Qset(x.quest);
                    Vset(x.visit);
                    go("Édition");
                  }}
                >
                  Brouillon · {x.quest.name || "Nouvelle quête"}
                </button>
                <button
                  onClick={() =>
                    confirm("Supprimer ce brouillon ?") &&
                    run(() =>
                      commit({
                        ...d,
                        drafts: d.drafts.filter((y) => y.id !== x.id),
                      }),
                    )
                  }
                >
                  Supprimer
                </button>
              </div>
            ))}
          </section>
        )}
        {tab === "Quêtes" && (
          <>
            <div className="tabs">
              {cats.map((s, i) => {
                const Icon = icons[i];
                return (
                  <button
                    key={i}
                    className={c === i ? "on" : ""}
                    onClick={() => {
                      Recent(null);
                      C(i);
                      if (filter === 1) EC(i);
                      clear();
                    }}
                  >
                    <Icon />
                    {s}
                  </button>
                );
              })}
              <button className="add" onClick={() => go("Ajouter")}>
                <Plus />
                Ajouter
              </button>
            </div>
            <div className="title">
              <h1>{filter === 1 ? "Mes envies" : cats[c]}</h1>
              <div className="compact-tools">
                <button
                  aria-label="Rechercher les quêtes"
                  aria-expanded={questSearch}
                  aria-controls="quest-search"
                  className={query || city || dif ? "active-tool" : ""}
                  onClick={() => QS(!questSearch)}
                >
                  <Search />
                  {(query || city || dif) && <i />}
                </button>
              </div>
            </div>
            <div className="filters">
              {["À découvrir", "Mes envies"].map((s, i) => (
                <button
                  key={i}
                  className={filter === i ? "on" : ""}
                  onClick={() => F(i)}
                >
                  {s}
                </button>
              ))}
            </div>
            {filter === 1 && (
              <label>
                Catégorie des envies
                <select value={envyCat} onChange={(e) => EC(+e.target.value)}>
                  <option value={-1}>Toutes les catégories</option>
                  {categoryNames}
                </select>
              </label>
            )}
            {questSearch && (
              <div className="search compact-panel" id="quest-search">
                <input
                  type="search"
                  autoFocus
                  onKeyDown={(e) => {
                    if (e.key === "Escape" || e.key === "Enter") {
                      QS(false);
                      e.currentTarget.blur();
                    }
                  }}
                  aria-label="Rechercher"
                  placeholder="Rechercher"
                  value={query}
                  onChange={(e) => S(e.target.value)}
                />
                <select
                  aria-label="Ville"
                  value={city}
                  onChange={(e) => Y(e.target.value)}
                >
                  <option value="">Ville</option>
                  {cities.map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
                <select
                  aria-label="Difficulté"
                  value={dif}
                  onChange={(e) => D(e.target.value)}
                >
                  <option value="">Difficulté</option>
                  {names.map((x, j) => (
                    <option value={j} key={x}>
                      {x}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {(query || city || dif) && (
              <div className="active-filters">
                <button
                  aria-label="Effacer les filtres des quêtes"
                  onClick={clear}
                >
                  {[query, city, dif ? names[+dif] : ""]
                    .filter(Boolean)
                    .join(" · ")}{" "}
                  <X />
                </button>
              </div>
            )}
            {recent && recent.c === c && vs(recent).length > 0 && (
              <div className="actions">
                <button onClick={() => edit(recent, vs(recent)[0])}>
                  Compléter le souvenir
                </button>
                <button
                  onClick={() =>
                    run(async () => {
                      await commit({
                        ...d,
                        visits: d.visits.filter((y) => y.q !== recent.id),
                      });
                      Recent(null);
                    })
                  }
                >
                  Annuler
                </button>
              </div>
            )}
            {!matches.length && <p>Aucun résultat dans cette sélection.</p>}
            <div className={c === 3 ? "shelf" : ""}>
              {matches.map((x) => {
                const visits = vs(x),
                  ii = parseInt(x.id.slice(3)),
                  Icon = icons[x.c];
                return (
                  <article key={x.id}>
                    <button className="entry" onClick={() => open(x)}>
                      {x.c === 3 ? (
                        <span className={"pack p" + ii}>
                          {["MILK", "TUNA", "HONEY", "SHIN", "", "MELON"][
                            ii - 30
                          ] || "SNACK"}
                        </span>
                      ) : (
                        <span className={"thumb c" + x.c}>
                          <Icon />
                        </span>
                      )}
                      <span>
                        <b>{x.name}</b>
                        {d.drafts.some((y) => y.quest.id === x.id) && (
                          <small>Brouillon</small>
                        )}
                        <small>
                          {[x.friend, x.hint || x.city]
                            .filter(Boolean)
                            .join(" · ")}
                        </small>
                        <em>
                          {visits.length
                            ? visits.length +
                              " souvenir(s) · " +
                              xp(visits) +
                              " XP"
                            : "+" + costs[x.d] + " XP"}
                        </em>
                      </span>
                    </button>
                    {star(x)}
                    <button
                      className="tick"
                      aria-label={"Réaliser " + x.name}
                      onClick={() => edit(x, moment(x, visits))}
                    >
                      <Plus />
                      <span>Réaliser</span>
                    </button>
                  </article>
                );
              })}
            </div>
          </>
        )}
        {["Fiche", "Édition", "Ajouter"].includes(tab) && (
          <button className="back" onClick={back}>
            <ArrowLeft /> Retour
          </button>
        )}
        {tab === "Ajouter" && (
          <>
            <h1>Ajouter</h1>
            {["Créer une quête", "Ajouter une expérience"].map((s, i) => (
              <button
                className="panel"
                key={i}
                onClick={() => {
                  const x = empty(c);
                  edit(x, i ? moment(x, []) : null);
                }}
              >
                {i ? <Camera /> : <Plus />}
                <span>
                  <b>{s}</b>
                  <small>
                    {i
                      ? "Une découverte déjà vécue"
                      : "Une envie ou une recommandation"}
                  </small>
                </span>
                <ChevronRight />
              </button>
            ))}
          </>
        )}
        {tab === "Fiche" && (
          <div className="quest-detail">
            <div className={"quest-art c" + q.c}>
              <FormIcon />
              <span>{cats[q.c]}</span>
            </div>
            <small>
              {cats[q.c]} · {names[q.d]}
            </small>
            <h1>{q.name}</h1>
            <p>
              {[
                q.ko,
                q.hint,
                q.city,
                q.country,
                q.price,
                q.friend && "Conseil de " + q.friend,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
            {star(q)}
            {q.link &&
              (/^https:\/\//.test(q.link) ? (
                <a href={q.link} target="_blank" rel="noreferrer">
                  Ouvrir le lien ↗
                </a>
              ) : (
                <p>{q.link}</p>
              ))}
            <button className="cta" onClick={() => edit(q, moment(q, vs(q)))}>
              {vs(q).length ? "Ajouter un souvenir" : "Réaliser la quête"}
            </button>
            {vs(q).length > 0 && <h2>{xp(vs(q))} XP obtenus</h2>}
            {vs(q)
              .slice()
              .reverse()
              .map((w) => (
                <section key={w.id}>
                  <b>
                    {w.day.split("-").reverse().join("/")}
                    {w.rating !== null ? " · " + w.rating + "/20" : ""}
                  </b>
                  <p>{w.loc}</p>
                  <p>{w.note}</p>
                  <div className="photos">
                    {w.photos.map((id) => (
                      <Photo key={id} id={id} />
                    ))}
                  </div>
                  <div className="actions">
                    <button onClick={() => edit(q, w)}>Modifier</button>
                    <button
                      onClick={() =>
                        confirm(
                          "Supprimer ce souvenir et recalculer les XP ?",
                        ) &&
                        run(() =>
                          commit({
                            ...d,
                            visits: d.visits.filter((y) => y.id !== w.id),
                          }),
                        )
                      }
                    >
                      Supprimer
                    </button>
                  </div>
                </section>
              ))}
            {q.mine ? (
              <div className="actions">
                <button onClick={() => edit(q, null)}>Modifier la quête</button>
                <button
                  onClick={() =>
                    confirm("Supprimer la quête et tous ses souvenirs ?") &&
                    run(async () => {
                      await commit({
                        ...d,
                        quests: d.quests.filter((x) => x.id !== q.id),
                        stars: d.stars.filter((i) => i !== q.id),
                        visits: d.visits.filter((w) => w.q !== q.id),
                        drafts: d.drafts.filter((x) => x.quest.id !== q.id),
                        tiers: d.tiers.map((t) => ({
                          ...t,
                          items: t.items.filter((x) => x.q !== q.id),
                        })),
                      });
                      go("Quêtes");
                    })
                  }
                >
                  Supprimer la quête
                </button>
              </div>
            ) : (
              !vs(q).length && (
                <button
                  className="back"
                  onClick={() =>
                    run(async () => {
                      await commit({ ...d, hidden: toggle(d.hidden, q.id) });
                      go("Quêtes");
                    })
                  }
                >
                  Masquer la suggestion
                </button>
              )
            )}
          </div>
        )}
        {tab === "Édition" && (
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
                <label>
                  Souvenir · +10 %
                  <textarea
                    value={v.note}
                    onChange={(e) => Vset({ ...v, note: e.target.value })}
                  />
                </label>
                <small>Chaque bonus compte une fois par expérience.</small>
              </>
            )}
            <div className="save-dock">
              {v && (
                <div className="xp-preview">
                  <strong>+{visitXP(v)} XP</strong>
                  <small>
                    {[
                      v.photos.length > 0 && "Photo ✓",
                      v.loc.trim() && "Lieu ✓",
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
        )}
        {tab === "Souvenirs" && celebration && (
          <motion.section
            className="completion-card"
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
          >
            <Check />
            <div>
              <b>Souvenir enregistré !</b>
              <p>
                {celebration.name}
                {celebration.xp > 0
                  ? ` · +${celebration.xp} XP`
                  : " · Ton carnet est à jour"}
              </p>
            </div>
            <button
              aria-label="Fermer la récompense"
              onClick={() => Celebrate(null)}
            >
              ×
            </button>
          </motion.section>
        )}
        {tab === "Souvenirs" && (
          <Memories
            d={d}
            Photo={Photo}
            open={open}
            edit={(q, v) => edit(q, v)}
            commit={(next) => run(() => commit(next))}
          />
        )}
        {tab === "Réglages" && (
          <>
            <h1>Réglages</h1>
            <section>
              <h2>Sauvegarde</h2>
              <p>
                {d.quests.length} quêtes · {d.visits.length} souvenirs ·{" "}
                {d.visits.flatMap((v) => v.photos).length} photos
              </p>
              <p>
                Les données restent sur ce navigateur. Enregistre le ZIP dans
                Fichiers et vérifie sa présence. Il contient tes photos et tes
                notes en clair. Limite du ZIP de sauvegarde · 512 Mio et 12 000
                photos.
              </p>
              <button
                className="cta"
                onClick={() =>
                  run(async () => {
                    await download(d);
                    const next = { ...d, backup: Date.now(), since: 0 };
                    await persist(d, next);
                    set(next);
                    tell("Export généré · vérifie le fichier");
                  })
                }
              >
                Exporter ma sauvegarde
              </button>
              <label className="panel">
                Restaurer un ZIP
                <input
                  type="file"
                  hidden
                  accept=".zip"
                  onChange={(e) => {
                    let file = e.target.files?.[0];
                    e.target.value = "";
                    if (file)
                      run(async () => {
                        let backup;
                        try {
                          backup = await read(file, d);
                        } catch {
                          throw Error("Sauvegarde invalide ou incomplète.");
                        }
                        if (
                          confirm(
                            "Remplacer les données par " +
                              backup.d.visits.length +
                              " souvenirs ?",
                          )
                        ) {
                          await commit(backup.d, backup.blobs, true);
                          clear();
                          F(0);
                          go("Profil");
                        }
                      });
                  }}
                />
              </label>
              <small>
                {d.backup
                  ? "Dernier export généré le " +
                    new Date(d.backup).toLocaleDateString("fr")
                  : "Aucun export généré"}{" "}
                · Rappel après 15 jours de modifications non exportées.
              </small>
            </section>
            <section>
              <h2>Application</h2>
              <p>
                Catalogue v{d.version} ·{" "}
                {offline
                  ? "Mode hors ligne prêt"
                  : "Cache hors ligne non confirmé"}
              </p>
              <button
                className="back"
                onClick={() =>
                  run(async () => {
                    let next = await update(d);
                    if (next === d) return tell("Catalogue à jour");
                    await persist(d, next);
                    set(next);
                    tell("Catalogue v" + next.version);
                  })
                }
              >
                Vérifier le catalogue
              </button>
              {d.hidden.length > 0 && (
                <button
                  className="back"
                  onClick={() => run(() => commit({ ...d, hidden: [] }))}
                >
                  Réafficher les suggestions masquées ({d.hidden.length})
                </button>
              )}
            </section>
          </>
        )}
      </fieldset>
      {(msg || busy) && (
        <motion.output
          initial={{ scale: 0.9 }}
          animate={{ scale: 1 }}
          key={msg}
        >
          {busy ? "En cours…" : msg}
        </motion.output>
      )}
    </main>
  );
}
const root = createRoot(document.getElementById("root")!);
load()
  .then((start) => root.render(<App start={start} />))
  .catch(() =>
    root.render(
      <p>
        Stockage local inaccessible. Rouvre dans Safari avec le stockage activé.
      </p>,
    ),
  );
