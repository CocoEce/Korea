import { QuestBrowser } from "./quest-browser";
import { initialQuestView } from "./quest-view";
import { effectiveVisit, difficultyLocked } from "./experience-preview";
import { ImmersiveProfile } from "./immersive-profile";
import { createRoot } from "react-dom/client";
import { useState as state, useEffect, useLayoutEffect, useRef } from "react";
import {
  Plus,
  Soup,
  Landmark,
  Mountain,
  Store,
  Ticket,
  Check,
  Bookmark,
  Camera,
  Footprints,
  Trophy,
  Compass,
  ArrowLeft,
  ChevronRight,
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
  isTripStarted,
  type Data,
  type Q,
  type V,
} from "./model";
import { load, update, persist, image, resize } from "./store";
import "./style.css";
import "./profile.css";
import "./quests.css";
import "./memories.css";
import "./evolution.css";
import "./progression.css";
import { EvolutionReveal } from "./evolution-reveal";
import { newLiveUnlocks } from "./evolution-events";
import { selectAcquiredAvatar } from "./avatars";
import { ProgressionReport } from "./progression-report";
import { MutationQueue } from "./mutation-queue";
import type { DataMutation } from "./data-mutation";
import type { AvatarUnlock } from "./avatar-config";
import { cleanCovers } from "./media-refs";
import { QuestOrganization } from "./quest-organization";
import { GAME } from "./game-config";
import { MapView } from "./map-view";
import { GlobalSearch } from "./global-search";
import { CoverPicker } from "./metadata";
import { QuestMerge, MergeRecovery } from "./merge-ui";

import { ExperienceForm } from "./experience-form";
import { Navigation } from "./navigation";
import { trashQuest, moveToTrash, recordTransition } from "./lifecycle";
import { LevelReward } from "./profile";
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
  d: GAME.defaultDifficulty,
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
      onClick={async (e) => {
        e.currentTarget.focus();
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
  const [evolutions, Evolutions] = state<AvatarUnlock[]>([]);
  const [placeRequest, RequestPlace] = state("");
  const [geoDirty, GeoDirty] = state(false);
  const [readyUpdate, ReadyUpdate] = state<ServiceWorkerRegistration | null>(
    null,
  );
  const requestedUpdate = useRef(false);
  const [questView, SetQuestView] = state(initialQuestView);
  const c = questView.category;
  const C = (category: number) => SetQuestView((s) => ({ ...s, category }));
  const F = (mode: 0 | 1) => SetQuestView((s) => ({ ...s, mode }));
  const [memoriesVisited, SeenMemories] = state(false);
  const [celebration, Celebrate] = state<{ name: string; xp: number } | null>(
    null,
  );
  const [d, set] = state(start),
    [tab, T] = state("Profil"),
    [q, Qset] = state(empty(0)),
    [v, Vset] = state<V | null>(null),
    [busy, B] = state(false),
    [msg, M] = state(""),
    [later, L] = state(false),
    [offline, O] = state(false);
  const blobs = useRef(new Map<string, Blob>()),
    timer = useRef(0),
    queue = useRef(new MutationQueue()),
    busyCount = useRef(0);
  function tell(m: string) {
    M(m);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => M(""), 3000);
  }
  const dirty = useRef(false);
  const mediaProblems = useRef(0);
  const photoImporting = useRef(false);
  const photoRequests = useRef(0);
  const draftKey = useRef<string | null>(null);
  const dataRef = useRef(d);
  dataRef.current = d;
  const formRef = useRef({ q, v });
  formRef.current = { q, v };
  const tabRef = useRef(tab);
  tabRef.current = tab;
  const formSession = useRef(0),
    formRevision = useRef(0);
  const [draftStatus, DraftStatus] = state("");
  function changeQuest(next: Q) {
    formRef.current = { ...formRef.current, q: next };
    dirty.current = true;
    formRevision.current++;
    DraftStatus("Modifications à enregistrer…");
    Qset(next);
  }
  function changeVisit(next: V | null) {
    formRef.current = { ...formRef.current, v: next };
    dirty.current = true;
    formRevision.current++;
    DraftStatus("Modifications à enregistrer…");
    Vset(next);
  }
  const draftFlights = useRef(new Map<string, Promise<boolean>>());
  function flushDraft(): Promise<boolean> {
    if (!dirty.current || tabRef.current !== "Édition")
      return Promise.resolve(true);
    const form = formRef.current,
      session = formSession.current,
      revision = formRevision.current;
    const id = draftKey.current ?? form.v?.id ?? form.q.id,
      key = `${session}:${revision}`;
    const existing = draftFlights.current.get(key);
    if (existing) return existing;
    const added = new Map(blobs.current);
    DraftStatus("Enregistrement sur cet appareil…");
    const work = queue.current
      .enqueue(async () => {
        if (session !== formSession.current || tabRef.current !== "Édition")
          return true;
        const current = dataRef.current;
        await commit(
          {
            ...current,
            drafts: [
              ...current.drafts.filter((x) => x.id !== id),
              { id, quest: form.q, visit: form.v },
            ],
          },
          added,
        );
        if (
          session === formSession.current &&
          revision === formRevision.current
        ) {
          dirty.current = false;
          DraftStatus(
            photoImporting.current
              ? "Ajout de photos en cours…"
              : mediaProblems.current > 0
                ? "Éléments valides enregistrés. Vérifie les photos non ajoutées."
                : "Brouillon enregistré sur cet appareil",
          );
        }
        return true;
      })
      .catch(() => {
        DraftStatus("Brouillon non enregistré. Réessaie avant de quitter.");
        return false;
      })
      .finally(() => draftFlights.current.delete(key));
    draftFlights.current.set(key, work);
    return work;
  }
  const [pending, Pending] = state<Data | null>(null);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (
        dirty.current ||
        mediaProblems.current > 0 ||
        photoImporting.current ||
        queue.current.pending > 0
      ) {
        e.preventDefault();
        e.returnValue = true;
      }
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);
  useEffect(() => {
    if (tab !== "Édition" || !dirty.current) return;
    const timer = setTimeout(() => void flushDraft(), 200);
    return () => clearTimeout(timer);
  }, [q, v, tab]);
  useEffect(() => {
    const hidden = () => {
      if (document.hidden) void flushDraft();
    };
    const leaving = () => {
      void flushDraft();
    };
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("pagehide", leaving);
    return () => {
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("pagehide", leaving);
    };
  }, []);
  const mediaTask = useRef<Promise<void> | null>(null);
  const scrollPositions = useRef<Record<string, number>>({});
  async function go(t: string) {
    if (mediaTask.current) await mediaTask.current;
    if (tab === "Édition" && mediaProblems.current > 0) {
      tell("Vérifie les photos non ajoutées avant de quitter.");
      return false;
    }
    if (tab === "Édition" && dirty.current) {
      if (!(await flushDraft()) || dirty.current) return false;
    }
    if (tab === "Édition") {
      blobs.current.clear();
      dirty.current = false;
      formSession.current++;
    }

    if (t === tab) return true;
    scrollPositions.current[tab] = window.scrollY;
    if (t === "Souvenirs") SeenMemories(true);
    T(t);
    tabRef.current = t;
    return true;
  }
  useLayoutEffect(() => {
    window.scrollTo(0, scrollPositions.current[tab] ?? 0);
  }, [tab]);
  async function run(f: () => Promise<void>, quiet = false, key?: string) {
    if (!quiet) {
      busyCount.current++;
      B(true);
    }
    try {
      await queue.current.enqueue(f, key);
    } catch (e) {
      alert(
        "Opération interrompue. " +
          (e instanceof Error ? e.message : "Vérifie le stockage disponible."),
      );
    } finally {
      if (!quiet) {
        busyCount.current--;
        B(busyCount.current > 0);
      }
    }
  }
  async function importPhotos(work: () => Promise<void>) {
    photoRequests.current++;
    photoImporting.current = true;
    busyCount.current++;
    B(true);
    const previous = mediaTask.current;
    const task = (async () => {
      if (previous) await previous;
      // Protect the text before a potentially slow camera/HEIC decode.
      await flushDraft();
      await run(work, true);
    })();
    mediaTask.current = task;
    try {
      await task;
    } finally {
      photoRequests.current--;
      photoImporting.current = photoRequests.current > 0;
      busyCount.current--;
      B(busyCount.current > 0);
      if (mediaTask.current === task) mediaTask.current = null;
      if (!photoImporting.current && !dirty.current)
        DraftStatus(
          mediaProblems.current > 0
            ? "Vérifie les photos non ajoutées."
            : "Brouillon enregistré sur cet appareil",
        );
      if (document.hidden) void flushDraft();
    }
  }
  async function mutateMemories(change: (current: Data) => Data) {
    await run(() => commit(change(dataRef.current)));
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
    const unlocked = newLiveUnlocks(prev, next, replace);
    if (replace) Evolutions([]);
    else if (unlocked.length) Evolutions((queue) => [...queue, ...unlocked]);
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
  async function featureCommit(
    change: DataMutation,
    added = new Map<string, Blob>(),
  ) {
    busyCount.current++;
    B(true);
    const files = new Map(added);
    try {
      await queue.current.enqueue(() => commit(change(dataRef.current), files));
    } finally {
      busyCount.current--;
      B(busyCount.current > 0);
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
      queue.current.pending > 0 ||
      !["Profil", "Quêtes", "Réglages"].includes(tab)
    )
      return;
    Pending(null);
    if (pending.version <= d.version) return;
    run(async () => {
      const current = dataRef.current;
      const next = merge(current, {
        version: pending.version,
        items: pending.quests.filter((x) => !x.mine && !x.archived),
      });
      await persist(current, next);
      dataRef.current = next;
      set(next);
    });
  }, [pending, busy, tab, d]);
  const done = d.quests.filter((x) => d.visits.some((y) => y.q === x.id)),
    score = total(d),
    tripStarted = isTripStarted(d),
    lvl = level(score);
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
  function clear() {
    SetQuestView((s) => ({
      ...s,
      query: "",
      city: "",
      difficulty: "",
      tag: "",
    }));
  }
  async function open(x: Q) {
    if (mediaProblems.current > 0)
      return tell("Vérifie les photos non ajoutées avant de quitter.");
    if (await go("Fiche")) Qset(x);
  }
  async function edit(x: Q, w: V | null) {
    if (mediaProblems.current > 0)
      return tell("Vérifie les photos non ajoutées avant de quitter.");
    Reward(0);
    M("");
    clearTimeout(timer.current);
    if (tabRef.current === "Édition" && !(await go("Souvenirs"))) return;
    formSession.current++;
    formRevision.current = 0;
    dirty.current = false;
    DraftStatus("");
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
        aria-label="Favori"
        disabled={everDone(x)}
        aria-pressed={d.stars.includes(x.id)}
        onClick={() =>
          mutateMemories((d) => ({ ...d, stars: toggle(d.stars, x.id) }))
        }
      >
        <Bookmark size={18} />
      </button>
    );
  }
  async function saveForm() {
    if (mediaProblems.current > 0)
      return tell("Vérifie les photos non ajoutées avant de terminer.");
    if (mediaTask.current) await mediaTask.current;
    const form = formRef.current,
      session = formSession.current,
      revision = formRevision.current;
    await run(
      async () => {
        if (session !== formSession.current || tabRef.current !== "Édition")
          return;
        const d = dataRef.current,
          { q, v } = form;
        if (!q.name.trim()) return tell("Indique un nom");
        if (v && (!v.day || v.day > today())) return tell("Vérifie la date");
        const saved = v ? effectiveVisit(d, q, v, Date.now()) : null;
        const exists = d.quests.some((x) => x.id === q.id);
        const next = {
          ...d,
          bases: saved ? { ...d.bases, [q.id]: saved.base } : d.bases,
          counters: saved
            ? {
                ...d.counters,
                [q.id]: Math.max(d.counters[q.id] ?? 0, saved.ordinal ?? 0),
              }
            : d.counters,
          stars: saved ? d.stars.filter((id) => id !== q.id) : d.stars,
          drafts: d.drafts.filter(
            (x) => x.id !== (draftKey.current ?? saved?.id ?? q.id),
          ),
          quests: exists
            ? d.quests.map((x) =>
                x.id !== q.id
                  ? x
                  : !saved
                    ? { ...q, customized: !q.mine || q.customized }
                    : !difficultyLocked(d, q)
                      ? { ...x, d: q.d, customized: !x.mine || x.customized }
                      : x,
              )
            : [{ ...q, addedAt: q.addedAt ?? Date.now() }, ...d.quests],
          visits: !saved
            ? d.visits
            : [...d.visits.filter((x) => x.id !== saved.id), saved].sort(
                (a, b) => a.time - b.time,
              ),
        };
        await commit(next, blobs.current);
        if (revision !== formRevision.current) return;
        C(q.c);
        clear();
        F(0);
        dirty.current = false;
        draftKey.current = null;
        go(saved ? "Souvenirs" : "Quêtes");
        if (saved) Celebrate({ name: q.name, xp: total(next) - total(d) });
      },
      false,
      "finish:" + session,
    );
  }
  async function saveDraftForm() {
    if (mediaProblems.current > 0)
      return tell("Vérifie les photos non ajoutées avant d’enregistrer.");
    if (mediaTask.current) await mediaTask.current;
    dirty.current = true;
    if ((await flushDraft()) && !dirty.current) {
      tell("Brouillon enregistré");
      await go("Quêtes");
    }
  }
  const FormIcon = icons[q.c];
  const known = d.quests.some((x) => x.id === q.id);
  const categoryNames = cats.map((s, i) => (
    <option key={i} value={i}>
      {s}
    </option>
  ));
  const startTrip = async () => {
    if (
      !confirm(
        "Prêt à lancer ton voyage en Corée ? Cela débloquera ta barre d’XP et la réalisation des quêtes !",
      )
    )
      return;
    await mutateMemories((curr) => ({ ...curr, tripStarted: true }));
    tell("Bon voyage en Corée ! Tes quêtes et ta barre d’XP sont débloquées.");
  };
  const back = () => go(tab === "Édition" && known ? "Fiche" : "Quêtes");
  return (
    <main
      className={
        tab === "Profil"
          ? "profile-page"
          : tab === "Quêtes"
            ? "quest-page"
            : tab === "Souvenirs"
              ? "memories-page"
              : tab === "Édition"
                ? "experience-page"
                : undefined
      }
    >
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
              onClick={() =>
                run(async () => {
                  requestedUpdate.current = true;
                  readyUpdate.waiting?.postMessage({ type: "ACTIVATE_UPDATE" });
                })
              }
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
        {evolutions[0] && (
          <EvolutionReveal
            key={evolutions[0].avatarId}
            choice={evolutions[0]}
            onClose={() => Evolutions((queue) => queue.slice(1))}
          />
        )}
        {tab === "Profil" && (
          <>
            {d.progressionMigration && !d.progressionMigration.acknowledged && (
              <ProgressionReport
                d={d}
                acknowledge={() =>
                  mutateMemories((d) => ({
                    ...d,
                    progressionMigration: d.progressionMigration
                      ? { ...d.progressionMigration, acknowledged: true }
                      : undefined,
                  }))
                }
              />
            )}
            <ImmersiveProfile
              d={d}
              level={lvl}
              badges={badges}
              tripStarted={tripStarted}
              onStartTrip={startTrip}
              selectAvatar={(id) =>
                mutateMemories((d) => selectAcquiredAvatar(d, id))
              }
            />
            {!!d.pendingEvolutions.length && (
              <p className="pending-evolutions">
                Évolutions en attente · niveaux {d.pendingEvolutions.join(", ")}
                . Une réalisation permettra de choisir leur branche.
              </p>
            )}
          </>
        )}
        {tab === "Quêtes" && (
          <QuestBrowser
            d={d}
            view={questView}
            change={SetQuestView}
            open={open}
            tripStarted={tripStarted}
            onGoStart={() => go("Profil")}
            realize={(x) => {
              if (!tripStarted) {
                tell(
                  "Clique sur « Le voyage a commencé ! » sur l’accueil pour réaliser tes quêtes.",
                );
                return;
              }
              edit(x, moment(x, vs(x)));
            }}
            bookmark={(x) =>
              mutateMemories((d) => ({ ...d, stars: toggle(d.stars, x.id) }))
            }
            add={() => go("Ajouter")}
            commit={mutateMemories}
            resume={(x) => {
              formSession.current++;
              formRevision.current = 0;
              dirty.current = false;
              DraftStatus("Brouillon enregistré sur cet appareil");
              draftKey.current = x.id;
              Qset(x.quest);
              Vset(x.visit);
              go("Édition");
            }}
          />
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
                disabled={i === 1 && !tripStarted}
                onClick={() => {
                  if (i === 1 && !tripStarted) {
                    tell(
                      "Clique sur « Le voyage a commencé ! » sur l’accueil pour ajouter une expérience.",
                    );
                    return;
                  }
                  const x = empty(c);
                  edit(x, i ? moment(x, []) : null);
                }}
              >
                {i ? <Camera /> : <Plus />}
                <span>
                  <b>{s}</b>
                  <small>
                    {i
                      ? tripStarted
                        ? "Une découverte déjà vécue"
                        : "Débloqué dès le début du voyage"
                      : "Une idée ou une recommandation"}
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
            {tripStarted ? (
              <button className="cta" onClick={() => edit(q, moment(q, vs(q)))}>
                {vs(q).length ? "Ajouter un souvenir" : "Réaliser la quête"}
              </button>
            ) : (
              <button
                type="button"
                className="cta trip-locked-cta"
                onClick={() => go("Profil")}
              >
                Verrouillé · Démarrer le voyage sur l’accueil
              </button>
            )}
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
                        mutateMemories((d) => ({
                          ...d,
                          visits: d.visits.filter((y) => y.id !== w.id),
                        }))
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
                featureCommit((d) => ({
                  ...d,
                  quests: d.quests.map((x) =>
                    x.id === q.id
                      ? { ...x, tags: next.tags, friend: next.friend }
                      : x,
                  ),
                }))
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
                      const d = dataRef.current;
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
                mutateMemories((d) => ({
                  ...d,
                  quests: d.quests.map((x) =>
                    x.id === q.id ? { ...x, cover } : x,
                  ),
                }))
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
                      await commit(trashQuest(dataRef.current, q.id));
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
                      const d = dataRef.current;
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
            Qset={changeQuest}
            Vset={changeVisit}
            draftStatus={draftStatus}
            run={importPhotos}
            saveForm={saveForm}
            saveDraft={saveDraftForm}
            onMediaProblems={(n) => {
              mediaProblems.current = n;
            }}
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
        {memoriesVisited && (
          <div hidden={tab !== "Souvenirs"}>
            <Memories
              d={d}
              Photo={Photo}
              open={open}
              edit={(q, v) => edit(q, v)}
              repeat={(q) => edit(q, moment(q, vs(q)))}
              commit={mutateMemories}
            />
          </div>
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
            <p className="app-status">
              {offline
                ? "Mode hors ligne prêt"
                : "Cache hors ligne non confirmé"}
            </p>
            <BackupSettings
              d={d}
              getCurrent={() => dataRef.current}
              run={run}
              commit={(next) => commit(next)}
              onRestore={(next) => {
                Evolutions([]);
                Reward(0);
                dataRef.current = next;
                set(next);
                clear();
                go("Profil");
              }}
            />
            <MergeRecovery d={d} commit={featureCommit} />
            <StorageAndTrash
              d={d}
              commit={mutateMemories}
              advanced={
                <section>
                  <h2>Application</h2>
                  <p>Catalogue v{d.version}</p>
                  <ProgressionReport
                    d={d}
                    acknowledge={() =>
                      mutateMemories((d) => ({
                        ...d,
                        progressionMigration: d.progressionMigration
                          ? { ...d.progressionMigration, acknowledged: true }
                          : undefined,
                      }))
                    }
                  />
                  <button
                    className="back"
                    onClick={() =>
                      run(async () => {
                        const d = dataRef.current;
                        let next = await update(d);
                        if (next === d) return tell("Catalogue à jour");
                        await persist(d, next);
                        dataRef.current = next;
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
                      onClick={() =>
                        mutateMemories((d) => ({ ...d, hidden: [] }))
                      }
                    >
                      Réafficher les suggestions masquées ({d.hidden.length})
                    </button>
                  )}
                </section>
              }
            />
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
        Ouverture interrompue. Les données n’ont pas été réinitialisées. Ferme
        les autres fenêtres puis réessaie avec le stockage activé. N’efface pas
        les données du site.
      </p>,
    ),
  );
