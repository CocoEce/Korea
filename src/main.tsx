import { createRoot } from "react-dom/client";
import { useState as state, useEffect, useRef } from "react";
import {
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
function Photo({ id, file }: { id: string; file?: Blob }) {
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
  const [recent, Recent] = state<Q | null>(null);
  const [d, set] = state(start),
    [tab, T] = state("Quêtes"),
    [c, C] = state(0),
    [filter, F] = state(0),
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
  function go(t: string) {
    if (
      tab === "Édition" &&
      dirty.current &&
      !confirm("Quitter sans enregistrer cette saisie ?")
    )
      return;
    if (tab === "Édition") {
      blobs.current.clear();
      dirty.current = false;
    }

    Recent(null);
    T(t);
    window.scrollTo(0, 0);
  }
  async function run(f: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    B(true);
    try {
      await f();
    } catch (e) {
      alert(
        "Opération interrompue. " +
          (e instanceof Error ? e.message : "Vérifie le stockage disponible."),
      );
    } finally {
      B(false);
      lock.current = false;
    }
  }
  async function commit(
    next: Data,
    added = new Map<string, Blob>(),
    replace = false,
  ) {
    const now = Date.now();
    next = { ...next, changed: now, since: next.since || now };
    next = ledger(next, now);
    await persist(d, next, added, replace);
    set(next);
    const delta = total(next) - total(d);
    if (delta)
      tell(
        (delta > 0 ? "+" : "") +
          delta +
          " XP" +
          (level(total(next)) > level(total(d))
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
  const items = d.quests.filter((x) => x.c === c),
    cities = [...new Set(items.map((x) => x.city).filter(Boolean))];
  const matches = items.filter(
    (x) =>
      !d.hidden.includes(x.id) &&
      (filter === 2
        ? vs(x).length
        : !x.archived &&
          (filter === 1 ? d.stars.includes(x.id) : !vs(x).length)) &&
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
    Vset(w);
    go("Édition");
  }
  function star(x: Q) {
    return (
      <button
        aria-label="Favori"
        aria-pressed={d.stars.includes(x.id)}
        onClick={() =>
          run(() => commit({ ...d, stars: toggle(d.stars, x.id) }))
        }
      >
        <Star size={18} />
      </button>
    );
  }
  function saveForm() {
    run(async () => {
      if (!q.name.trim()) return tell("Indique un nom");
      if (v && (!v.day || v.day > today())) return tell("Vérifie la date");
      if (v && !d.visits.some((w) => w.id === v.id)) v.time = Date.now();
      const exists = d.quests.some((x) => x.id === q.id);
      const next = {
        ...d,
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
      F(v || vs(q).length ? 2 : 0);
      dirty.current = false;
      go("Quêtes");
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
          {["Profil", "Quêtes", "Réglages"].map((l, i) => {
            const Icon = [UserRound, ListChecks, Settings][i];
            return (
              <button
                key={i}
                aria-label={l}
                className={
                  (i === 2 ? "gear " : "") +
                  ((tab === "Profil" ? 0 : tab === "Réglages" ? 2 : 1) === i
                    ? "on"
                    : "")
                }
                onClick={() => go(l)}
              >
                <Icon />
                {i !== 2 && l}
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
              <h1>{cats[c]}</h1>
              <small>{count(c)} vécues</small>
            </div>
            <div className="filters">
              {["À découvrir", "Favoris", "Expériences"].map((s, i) => (
                <button
                  key={i}
                  className={filter === i ? "on" : ""}
                  onClick={() => F(i)}
                >
                  {s}
                </button>
              ))}
            </div>
            <div className="search">
              <input
                type="search"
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
                  Icon = icons[c];
                return (
                  <article key={x.id}>
                    <button className="entry" onClick={() => open(x)}>
                      {c === 3 ? (
                        <span className={"pack p" + ii}>
                          {["MILK", "TUNA", "HONEY", "SHIN", "", "MELON"][
                            ii - 30
                          ] || "SNACK"}
                        </span>
                      ) : (
                        <span className={"thumb c" + c}>
                          <Icon />
                        </span>
                      )}
                      <span>
                        <b>{x.name}</b>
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
                      aria-label={visits.length ? "Ouvrir" : "Valider"}
                      onClick={() =>
                        visits.length
                          ? open(x)
                          : run(async () => {
                              await commit({
                                ...d,
                                visits: [...d.visits, moment(x, [])],
                              });
                              Recent(x);
                            })
                      }
                    >
                      {visits.length ? <ChevronRight /> : <Check />}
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
          <>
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
            {q.link &&
              (/^https:\/\//.test(q.link) ? (
                <a href={q.link} target="_blank" rel="noreferrer">
                  Ouvrir le lien ↗
                </a>
              ) : (
                <p>{q.link}</p>
              ))}
            <button className="cta" onClick={() => edit(q, moment(q, vs(q)))}>
              {vs(q).length
                ? "Ajouter un souvenir"
                : "Enregistrer une expérience"}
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
          </>
        )}
        {tab === "Édition" && (
          <form
            onChange={() => (dirty.current = true)}
            onSubmit={(e) => {
              e.preventDefault();
              saveForm();
            }}
          >
            <h1>
              {v
                ? "Mon expérience"
                : known
                  ? "Modifier la quête"
                  : "Nouvelle quête"}
            </h1>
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
                    onChange={(e) => Qset({ ...q, d: +e.target.value })}
                  >
                    {names.map((n, j) => (
                      <option key={n} value={j}>
                        {n} · {costs[j]} XP
                      </option>
                    ))}
                  </select>
                </label>
                {input("friend", "Recommandé par")}
                <div className="grid grid-cols-2 gap-3">
                  {input("city", "Ville")}
                  {input("country", "Pays")}
                </div>
                {input("link", "Adresse ou lien Naver Map")}
                {input("hint", "Précision")}
              </>
            ) : (
              <p>{q.name}</p>
            )}
            {v && (
              <>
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
                <label className="panel">
                  <ImagePlus />
                  Photos · +30 %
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
                <small>
                  Chaque bonus compte une fois par quête, tous souvenirs
                  confondus.
                </small>
              </>
            )}
            <button className="cta" disabled={busy}>
              Enregistrer
              {v
                ? " · " +
                  xp([...vs(q).filter((x) => x.id !== v.id), v]) +
                  " XP au total"
                : ""}
            </button>
          </form>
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
      {(msg || busy) && <output>{busy ? "En cours…" : msg}</output>}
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
