import { AvatarRoom } from "./avatar-room";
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
  validationBase,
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
import { load, update, persist, image, resize } from "./store";
import "./style.css";
import { cleanCovers } from "./media-refs";
import { QuestOrganization } from "./quest-organization";
import { GAME } from "./game-config";
import { MapView } from "./map-view";
import { LocalImage } from "./local-image";
import { GlobalSearch } from "./global-search";
import { CoverPicker } from "./metadata";
import { QuestMerge, MergeRecovery } from "./merge-ui";
import { fold, allTags } from "./search";
import { ExperienceForm } from "./experience-form";
import { Navigation } from "./navigation";
import { trashQuest, moveToTrash, recordTransition } from "./lifecycle";
import { PersonalStats, LevelReward } from "./profile";
import { StorageAndTrash } from "./settings";
import { BackupSettings } from "./backup-settings";
import { Memories } from "./memories";
const today = () => {
  let t = new Date();
  return new Date(+t - t.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
};
const icons = [Soup, Landmark, Mountain, Store, Ticket],
  names = GAME.difficulties,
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
  const [reward, Reward] = state(0);
  const [placeRequest, RequestPlace] = state("");
  const [geoDirty, GeoDirty] = state(false);
  const [readyUpdate, ReadyUpdate] = state<ServiceWorkerRegistration | null>(
    null,
  );
  const requestedUpdate = useRef(false);
  const [questTag, QT] = state("");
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
  const draftKey = useRef<string | null>(null);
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
          id = draftKey.current ?? v?.id ?? q.id;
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
        const id = draftKey.current ?? v?.id ?? q.id;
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
    if (!replace) next = moveToTrash(prev, next, now);
    next = cleanCovers(next);
    const realized = new Set([
      ...Object.keys(next.counters).filter((id) => next.counters[id] > 0),
      ...next.visits.map((v) => v.q),
      ...next.trash.map((x) => x.visit.q),
    ]);
    next = {
      ...next,
      stars: next.stars.filter((id) => !realized.has(id)),
      tiers: next.tiers.map((t) => ({
        ...t,
        items: t.items.filter(
          (x) => realized.has(x.q) || next.trash.some((t) => t.visit.q === x.q),
        ),
      })),
      changed: now,
      since:
        next.exports[0]?.id !== prev.exports[0]?.id ? 0 : next.since || now,
    };
    next = replace ? ledger(next, now) : recordTransition(prev, next, now);
    await persist(prev, next, added, replace);
    dataRef.current = next;
    set(next);
    const selected = next.quests.find((x) => x.id === q.id);
    if (selected && tab === "Fiche") Qset(selected);
    const delta = total(next) - total(prev);
    if (
      !replace &&
      delta > 0 &&
      (next.events
        .slice(prev.events.length)
        .some((e) => e.action === "realization" || e.action === "bonus") ||
        next.geoEvents
          .slice(prev.geoEvents.length)
          .some((e) => e.action === "discovery")) &&
      level(total(next)) > level(total(prev))
    )
      Reward(level(total(next)));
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
  async function featureCommit(next: Data, added = new Map<string, Blob>()) {
    if (lock.current) throw Error("Une sauvegarde est déjà en cours");
    lock.current = true;
    B(true);
    try {
      await commit(next, added);
    } finally {
      B(false);
      lock.current = false;
    }
  }
  useEffect(() => {
    if ("serviceWorker" in navigator && import.meta.env.PROD)
      navigator.serviceWorker
        .register("./sw.js")
        .then(async (registration) => {
          const detect = () => {
            if (registration.waiting) ReadyUpdate(registration);
          };
          detect();
          const watch = (worker: ServiceWorker | null) =>
            worker?.addEventListener("statechange", () => {
              if (
                worker.state === "installed" &&
                navigator.serviceWorker.controller
              )
                setTimeout(detect, 0);
            });
          registration.addEventListener("updatefound", () =>
            watch(registration.installing),
          );
          watch(registration.installing);
          await navigator.serviceWorker.ready;
          const check = () => {
            if (navigator.serviceWorker.controller) {
              O(true);
              if (requestedUpdate.current) location.reload();
            }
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
  const everDone = (x: Q) =>
    (d.counters[x.id] ?? 0) > 0 ||
    d.visits.some((v) => v.q === x.id) ||
    d.trash.some((t) => t.visit.q === x.id);
  const vs = (x: Q) => d.visits.filter((y) => y.q === x.id);
  const count = (i: number) => done.filter((x) => x.c === i).length;
  const badges: [typeof Flag, string, number, number, string][] = [
    [Flag, "Premier pas", done.length, GAME.trophies.first, "quête réalisée"],
    [Utensils, "Fin gourmet", count(0), GAME.trophies.category, "plats goûtés"],
    [
      Compass,
      "Curieux",
      cats.filter((_, i) => count(i) > 0).length,
      GAME.trophies.categories,
      "catégories explorées",
    ],
    [
      Camera,
      "Photographe",
      d.visits.flatMap((x) => x.photos).length,
      GAME.trophies.photos,
      "photos conservées",
    ],
    [Store, "Épicerie", count(3), GAME.trophies.category, "produits goûtés"],
    [
      Footprints,
      "En chemin",
      count(2),
      GAME.trophies.category,
      "aventures vécues",
    ],
    [Landmark, "Patrimoine", count(1), GAME.trophies.category, "lieux visités"],
    [Ticket, "Vie locale", count(4), GAME.trophies.category, "sorties vécues"],
    [Trophy, "Sommet", lvl, GAME.trophies.level, "niveaux atteints"],
  ];
  const items = d.quests.filter((x) => (filter === 1 ? true : x.c === c)),
    cities = [...new Set(items.map((x) => x.city).filter(Boolean))];
  const matches = items.filter(
    (x) =>
      !d.hidden.includes(x.id) &&
      !everDone(x) &&
      !x.archived &&
      x.deletedAt === undefined &&
      (filter !== 1 ||
        (d.stars.includes(x.id) && (envyCat < 0 || x.c === envyCat))) &&
      (!city || x.city === city) &&
      (!dif || +dif === x.d) &&
      (!questTag || (x.tags ?? []).includes(questTag)) &&
      fold(
        [
          x.name,
          x.hint,
          x.friend,
          x.ko,
          x.city,
          x.country,
          ...(x.tags ?? []),
        ].join(" "),
      ).includes(fold(query)),
  );
  function clear() {
    S("");
    Y("");
    D("");
    QT("");
  }
  function open(x: Q) {
    Qset(x);
    go("Fiche");
  }
  async function edit(x: Q, w: V | null) {
    if (tab === "Édition" && dirty.current) await go("Souvenirs");
    blobs.current.clear();
    Qset(x);
    const draft =
      d.drafts.find((y) => y.id === (w?.id ?? x.id)) ??
      (w && !d.visits.some((v) => v.id === w.id)
        ? d.drafts.find(
            (y) => y.visit?.q === x.id && !d.visits.some((v) => v.id === y.id),
          )
        : undefined);
    draftKey.current = draft?.id ?? w?.id ?? x.id;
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
        disabled={everDone(x)}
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
      if (v && !d.visits.some((w) => w.id === v.id)) {
        v.time = Date.now();
        v.base = validationBase(d, q);
      }
      const exists = d.quests.some((x) => x.id === q.id);
      if (v && !d.visits.some((w) => w.id === v.id))
        v.ordinal = (d.counters[q.id] ?? 0) + 1;
      const next = {
        ...d,
        bases: v ? { ...d.bases, [q.id]: v.base } : d.bases,
        counters: v
          ? {
              ...d.counters,
              [q.id]: Math.max(d.counters[q.id] ?? 0, v.ordinal ?? 0),
            }
          : d.counters,
        stars: v ? d.stars.filter((id) => id !== q.id) : d.stars,
        drafts: d.drafts.filter(
          (x) => x.id !== (draftKey.current ?? v?.id ?? q.id),
        ),
        quests: exists
          ? d.quests.map((x) =>
              x.id === q.id && !v
                ? { ...q, customized: !q.mine || q.customized }
                : x,
            )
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
      draftKey.current = null;
      go(v ? "Souvenirs" : "Quêtes");
      if (v) Celebrate({ name: q.name, xp: total(next) - total(d) });
    });
  }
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
        <Navigation tab={tab} onNavigate={go} />
        <GlobalSearch
          d={d}
          onQuest={(id) => {
            const x = d.quests.find((q) => q.id === id);
            if (x) open(x);
          }}
          onVisit={(id) => {
            const w = d.visits.find((v) => v.id === id);
            if (w)
              edit(
                d.quests.find((q) => q.id === w.q)!,
                w,
              );
          }}
          onPlace={(id) => {
            RequestPlace(id);
            go("Carte");
          }}
        />

        {readyUpdate && !geoDirty && tab !== "Édition" && tab !== "Carte" && (
          <aside>
            Nouvelle version prête
            <button
              onClick={() => {
                requestedUpdate.current = true;
                readyUpdate.waiting?.postMessage({ type: "ACTIVATE_UPDATE" });
              }}
            >
              Mettre à jour
            </button>
          </aside>
        )}
        {due(d) && !later && (
          <aside>
            Copie de secours recommandée{" "}
            <button onClick={() => go("Réglages")}>Exporter</button>
            <button onClick={() => L(true)}>Plus tard</button>
          </aside>
        )}
        {reward > 0 && <LevelReward level={reward} onClose={() => Reward(0)} />}
        {tab === "Profil" && (
          <>
            <section>
              <AvatarRoom d={d} level={lvl} />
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
        {tab === "Profil" && <PersonalStats d={d} />}
        {tab === "Quêtes" && d.drafts.length > 0 && (
          <section>
            <h2>Brouillons</h2>
            {d.drafts
              .filter(
                (x) => !d.quests.find((q) => q.id === x.quest.id)?.deletedAt,
              )
              .map((x) => (
                <div className="actions" key={x.id}>
                  <button
                    onClick={() => {
                      draftKey.current = x.id;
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
                  className={
                    query || city || dif || questTag ? "active-tool" : ""
                  }
                  onClick={() => QS(!questSearch)}
                >
                  <Search />
                  {(query || city || dif || questTag) && <i />}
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
                <label>
                  Tag des quêtes
                  <select value={questTag} onChange={(e) => QT(e.target.value)}>
                    <option value="">Tous les tags</option>
                    {allTags(d).map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                </label>
              </div>
            )}
            {(query || city || dif) && (
              <div className="active-filters">
                <button
                  aria-label="Effacer les filtres des quêtes"
                  onClick={clear}
                >
                  {[query, city, questTag, dif ? names[+dif] : ""]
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
                      {x.cover ? (
                        <LocalImage id={x.cover} />
                      ) : x.c === 3 ? (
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
              {q.cover ? <Photo id={q.cover} /> : <FormIcon />}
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
            <QuestOrganization
              key={q.id}
              d={d}
              q={q}
              onSave={(next) =>
                featureCommit({
                  ...d,
                  quests: d.quests.map((x) => (x.id === q.id ? next : x)),
                })
              }
            />
            <label className="panel photo-drop">
              Ajouter une couverture personnelle
              <input
                hidden
                type="file"
                accept="image/*"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file)
                    run(async () => {
                      const id = uid(),
                        blob = await resize(file);
                      await commit(
                        {
                          ...d,
                          quests: d.quests.map((x) =>
                            x.id === q.id
                              ? {
                                  ...x,
                                  cover: id,
                                  photos: [...(x.photos ?? []), id],
                                }
                              : x,
                          ),
                        },
                        new Map([[id, blob]]),
                      );
                    });
                }}
              />
            </label>
            <CoverPicker
              photos={[...(q.photos ?? []), ...vs(q).flatMap((v) => v.photos)]}
              value={q.cover}
              Photo={Photo}
              onChange={(cover) =>
                run(() =>
                  commit({
                    ...d,
                    quests: d.quests.map((x) =>
                      x.id === q.id ? { ...x, cover } : x,
                    ),
                  }),
                )
              }
            />
            {!q.mergedInto && q.deletedAt === undefined && (
              <QuestMerge
                d={d}
                q={q}
                commit={featureCommit}
                onDone={() => go("Souvenirs")}
              />
            )}
            {q.mine ? (
              <div className="actions">
                <button onClick={() => edit(q, null)}>Modifier la quête</button>
                <button
                  onClick={() =>
                    confirm(
                      "Déplacer la quête et ses souvenirs dans la corbeille ? Les photos et brouillons seront conservés.",
                    ) &&
                    run(async () => {
                      await commit(trashQuest(d, q.id));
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
          <ExperienceForm
            d={d}
            q={q}
            v={v}
            Qset={Qset}
            Vset={Vset}
            run={run}
            saveForm={saveForm}
            busy={busy}
            dirty={dirty}
            blobs={blobs}
            Photo={Photo}
          />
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
        <div hidden={tab !== "Carte"}>
          <MapView
            d={d}
            Photo={Photo}
            commit={featureCommit}
            active={tab === "Carte"}
            onDirty={GeoDirty}
            requestId={placeRequest}
            onQuest={(id) => {
              const x = d.quests.find((q) => q.id === id);
              if (x) open(x);
            }}
          />
        </div>
        {tab === "Réglages" && (
          <>
            <h1>Réglages</h1>
            <BackupSettings
              d={d}
              getCurrent={() => dataRef.current}
              run={run}
              commit={(next) => commit(next)}
              onRestore={(next) => {
                dataRef.current = next;
                set(next);
                clear();
                go("Profil");
              }}
            />
            <MergeRecovery d={d} commit={featureCommit} />
            <StorageAndTrash d={d} commit={(next) => run(() => commit(next))} />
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
