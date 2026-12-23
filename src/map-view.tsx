import { useState, useEffect, useRef, type ComponentType } from "react";
import { Place, type P, type Data } from "./model";
import { GAME } from "./game-config";
import type { MutateData, DataMutation } from "./data-mutation";
import { placeKinds, placeVisits, discoverPlace, mapsLink } from "./geography";
import { fold, similar } from "./search";
import { TagsInput, CoverPicker } from "./metadata";
import { resize } from "./store";
import { GeoCanvas } from "./geo-canvas";
import { GoogleCanvas } from "./google-canvas";
import { MapsConnection } from "./maps-connection";
import { coordinates, type Coordinates } from "./maps-cache";
import type { MapsConfiguration } from "./maps-client";
import "./maps.css";
export function MapView({
  d,
  commit,
  Photo,
  requestId,
  active = true,
  onDirty,
  onQuest,
}: {
  d: Data;
  commit: MutateData;
  Photo: ComponentType<{ id: string; file?: Blob; onOpen?: () => void }>;
  requestId?: string;
  active?: boolean;
  onDirty?: (dirty: boolean) => void;
  onQuest: (id: string) => void;
}) {
  const [mode, M] = useState<"list" | "map">(
      d.maps.records.length ? "map" : "list",
    ),
    [query, Q] = useState(""),
    [kind, K] = useState(""),
    [filter, F] = useState(""),
    [cat, C] = useState(-1),
    [country, Country] = useState(""),
    [town, Town] = useState(""),
    [district, District] = useState(""),
    [rating, Rating] = useState(""),
    [sort, Sort] = useState("name"),
    [selected, S] = useState(""),
    [edit, E] = useState<P | null>(null),
    [busy, B] = useState(false),
    [error, ErrorSet] = useState("");
  const blobs = useRef(new Map<string, Blob>()),
    dirty = useRef(false);
  const [cached, Cache] = useState<Coordinates[]>([]),
    [config, Config] = useState<MapsConfiguration | null>(null),
    [listFilter, ListFilter] = useState("");
  const importedBefore = useRef(!!d.maps.records.length);
  useEffect(() => {
    if (!importedBefore.current && d.maps.records.length) {
      importedBefore.current = true;
      M("map");
    }
  }, [d.maps.records.length]);
  const reloadCoordinates = () => {
    void coordinates()
      .then(Cache)
      .catch(() => Cache([]));
  };
  useEffect(() => {
    reloadCoordinates();
    const timer = setInterval(reloadCoordinates, 60000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (requestId) {
      if (
        edit &&
        dirty.current &&
        !confirm("Quitter la saisie non enregistrée de ce lieu ?")
      )
        return;
      dirty.current = false;
      onDirty?.(false);
      S(requestId);
      E(null);
    }
  }, [requestId]);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (edit && dirty.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [!!edit]);
  const update = (p: P) => {
    dirty.current = true;
    onDirty?.(true);
    E(p);
  };
  const items = d.places
    .filter(
      (p) =>
        p.deletedAt === undefined &&
        (!listFilter ||
          d.maps.records.some(
            (r) => r.place === p.id && r.lists.includes(listFilter),
          )) &&
        (!country || fold(p.country) === fold(country)) &&
        (!town ||
          fold(
            d.places.find((x) => x.id === p.cityId)?.name ?? p.city,
          ).includes(fold(town))) &&
        (!district ||
          fold(
            d.places.find((x) => x.id === p.districtId)?.name ?? p.district,
          ).includes(fold(district))) &&
        (!rating || (p.rating !== null && p.rating >= +rating)) &&
        (!kind || kind === "quests" || p.kind === kind) &&
        kind !== "quests" &&
        (!filter ||
          (filter === "visited" ? p.discoveredAt !== undefined : p.favorite)) &&
        fold(
          [p.name, p.city, p.district, p.tags, p.note].flat().join(" "),
        ).includes(fold(query)) &&
        (cat < 0 ||
          placeVisits(d, p.id).some(
            (v) => d.quests.find((q) => q.id === v.q)?.c === cat,
          )),
    )
    .sort((a, b) =>
      sort === "rating"
        ? (b.rating ?? -1) - (a.rating ?? -1) ||
          a.name.localeCompare(b.name, "fr")
        : a.name.localeCompare(b.name, "fr"),
    );
  const quests = d.quests.filter(
    (q) =>
      !q.mergedInto &&
      q.deletedAt === undefined &&
      (!country || fold(q.country) === fold(country)) &&
      (!town || fold(q.city).includes(fold(town))) &&
      !district &&
      !rating &&
      q.lat != null &&
      q.lng != null &&
      (kind === "" || kind === "quests") &&
      filter === "" &&
      (cat < 0 || q.c === cat) &&
      fold([q.name, q.tags].flat().join(" ")).includes(fold(query)),
  );
  const act = (next: DataMutation) =>
    commit(next).catch((e) =>
      ErrorSet(e instanceof Error ? e.message : "Écriture impossible"),
    );
  const p = d.places.find((p) => p.id === selected),
    visits = p ? placeVisits(d, p.id) : [],
    rated = visits.filter((v) => v.rating !== null);
  function start(p?: P) {
    if (
      edit &&
      dirty.current &&
      !confirm("Remplacer la saisie non enregistrée du lieu ?")
    )
      return;
    blobs.current.clear();
    dirty.current = false;
    onDirty?.(false);
    E(
      p ?? {
        ...Place.parse({
          id: crypto.randomUUID(),
          name: "Nouveau lieu",
          kind: "address",
        }),
        name: "",
      },
    );
    S("");
    ErrorSet("");
  }
  async function save() {
    if (!edit) return;
    B(true);
    ErrorSet("");
    try {
      const p = Place.parse(edit);
      if ((p.lat === null) !== (p.lng === null))
        throw Error("Renseigne latitude et longitude ensemble");
      await commit(
        (d) => ({
          ...d,
          places: d.places.some((x) => x.id === p.id)
            ? d.places.map((x) => (x.id === p.id ? p : x))
            : [...d.places, p],
        }),
        blobs.current,
      );
      dirty.current = false;
      onDirty?.(false);
      E(null);
      S(p.id);
    } catch (e) {
      ErrorSet(e instanceof Error ? e.message : "Enregistrement impossible");
    } finally {
      B(false);
    }
  }
  return (
    <>
      <div className="title">
        <h1>Carte</h1>
        {!d.maps.records.length && (
          <button className="soft-button" onClick={() => start()}>
            Ajouter un lieu
          </button>
        )}
      </div>
      {!edit && (
        <MapsConnection
          d={d}
          commit={commit}
          onCoordinates={reloadCoordinates}
          onConfig={Config}
        />
      )}
      {!!d.maps.records.length && !edit && (
        <small>
          {
            items.filter(
              (p) =>
                p.lat === null &&
                !cached.some(
                  (c) =>
                    c.expiresAt > Date.now() &&
                    d.maps.records
                      .find((r) => r.place === p.id)
                      ?.aliases.includes("place:" + c.placeId),
                ),
            ).length
          }{" "}
          lieu(x) sans coordonnées · aucune position inventée
        </small>
      )}
      {error && !edit && <p role="alert">{error}</p>}
      <div className="filters">
        <button
          className={mode === "list" ? "on" : ""}
          onClick={() => M("list")}
        >
          Liste
        </button>
        <button className={mode === "map" ? "on" : ""} onClick={() => M("map")}>
          Carte
        </button>
      </div>
      {!edit && (
        <details className="extra-details">
          <summary>Rechercher et filtrer</summary>
          {!!d.maps.lists.length && (
            <label>
              Liste Google Maps
              <select
                aria-label="Liste Google Maps"
                value={listFilter}
                onChange={(e) => ListFilter(e.target.value)}
              >
                <option value="">Tous les lieux</option>
                {d.maps.lists
                  .filter((l) => l.connected && l.id === "maps-gnouf")
                  .map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
              </select>
            </label>
          )}
          <input
            aria-label="Rechercher un lieu"
            type="search"
            placeholder="Adresse, quartier, ville ou tag"
            value={query}
            onChange={(e) => Q(e.target.value)}
          />
          <label>
            Types
            <select value={kind} onChange={(e) => K(e.target.value)}>
              <option value="">Tous les repères</option>
              {Object.entries(placeKinds).map(([v, n]) => (
                <option key={v} value={v}>
                  {n}
                </option>
              ))}
              <option value="quests">Quêtes géolocalisées</option>
            </select>
          </label>
          <label>
            Statut
            <select value={filter} onChange={(e) => F(e.target.value)}>
              <option value="">Tous les lieux</option>
              <option value="visited">Lieux découverts</option>
              <option value="favorites">Adresses préférées</option>
            </select>
          </label>
          <label>
            Catégorie
            <select value={cat} onChange={(e) => C(+e.target.value)}>
              <option value={-1}>Toutes les catégories</option>
              {[
                "Gastronomie",
                "Culture",
                "Aventure",
                "Snack",
                "Vie locale",
              ].map((c, i) => (
                <option key={c} value={i}>
                  {c}
                </option>
              ))}
            </select>
          </label>
          <label>
            Pays à afficher
            <input
              value={country}
              onChange={(e) => Country(e.target.value)}
              list="map-countries"
            />
          </label>
          <datalist id="map-countries">
            {[
              ...new Set(
                d.places
                  .filter((p) => p.deletedAt === undefined)
                  .map((p) => p.country),
              ),
            ].map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
          <label>
            Ville à afficher
            <input value={town} onChange={(e) => Town(e.target.value)} />
          </label>
          <label>
            Quartier à afficher
            <input
              value={district}
              onChange={(e) => District(e.target.value)}
            />
          </label>
          <label>
            Note personnelle minimum
            <input
              type="number"
              min="0"
              max="20"
              value={rating}
              onChange={(e) => Rating(e.target.value)}
            />
          </label>
          <label>
            Ordre des lieux
            <select value={sort} onChange={(e) => Sort(e.target.value)}>
              <option value="name">Par nom</option>
              <option value="rating">Les mieux notés</option>
            </select>
          </label>
          <button
            onClick={() => {
              Q("");
              K("");
              F("");
              C(-1);
              Country("");
              Town("");
              District("");
              Rating("");
              Sort("name");
            }}
          >
            Effacer les filtres
          </button>
        </details>
      )}
      {mode === "map" &&
      active &&
      config?.enabled &&
      config.browserKey &&
      !edit ? (
        <GoogleCanvas
          config={config}
          points={items.flatMap((p) => {
            if (p.lat !== null && p.lng !== null)
              return [{ id: p.id, name: p.name, lat: p.lat, lng: p.lng }];
            const record = d.maps.records.find((r) => r.place === p.id),
              c = cached.find(
                (c) =>
                  c.expiresAt > Date.now() &&
                  record?.aliases.includes("place:" + c.placeId),
              );
            return c
              ? [{ id: p.id, name: p.name, lat: c.lat, lng: c.lng }]
              : [];
          })}
          onSelect={S}
        />
      ) : (
        mode === "map" &&
        active && (
          <GeoCanvas
            points={[
              ...items
                .filter((p) => p.lat !== null && p.lng !== null)
                .map((p) => ({
                  id: p.id,
                  name: p.name,
                  lat: p.lat!,
                  lng: p.lng!,
                })),
              ...quests.map((q) => ({
                id: q.id,
                name: q.name,
                lat: q.lat!,
                lng: q.lng!,
              })),
              ...(edit?.lat != null && edit.lng != null
                ? [
                    {
                      id: "draft-pin",
                      name: edit.name || "Repère à enregistrer",
                      lat: edit.lat,
                      lng: edit.lng,
                    },
                  ]
                : []),
            ]}
            onSelect={(id) => {
              if (d.quests.some((q) => q.id === id)) onQuest(id);
              else if (id !== "draft-pin") S(id);
            }}
            onPick={
              edit
                ? (lat, lng) =>
                    update({
                      ...edit,
                      lat: +lat.toFixed(6),
                      lng: +lng.toFixed(6),
                    })
                : undefined
            }
          />
        )
      )}
      {edit ? (
        <form
          className="place-form"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <h2>
            {d.places.some((p) => p.id === edit.id)
              ? "Modifier le lieu"
              : "Nouveau lieu"}
          </h2>
          <label>
            Nom du lieu *
            <input
              required
              value={edit.name}
              onChange={(e) => update({ ...edit, name: e.target.value })}
            />
          </label>
          {similar(edit, d.places).length > 0 && (
            <aside>
              <p>
                Peut-être déjà dans ton carnet :{" "}
                {similar(edit, d.places)
                  .map((p) => p.name)
                  .join(" · ")}
                . Tu peux conserver une adresse différente.
              </p>
            </aside>
          )}
          <label>
            Type de lieu
            <select
              disabled={edit.discoveredAt !== undefined}
              value={edit.kind}
              onChange={(e) =>
                update({
                  ...edit,
                  kind: e.target.value as P["kind"],
                  districtId: undefined,
                  cityId: undefined,
                })
              }
            >
              {Object.entries(placeKinds).map(([v, n]) => (
                <option key={v} value={v}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <label>
            Pays
            <input
              value={edit.country}
              onChange={(e) => update({ ...edit, country: e.target.value })}
            />
          </label>
          <label>
            Ville (nom)
            <input
              value={edit.city}
              onChange={(e) => update({ ...edit, city: e.target.value })}
            />
          </label>
          {edit.kind !== "city" && (
            <label>
              Ville associée
              <select
                value={edit.cityId ?? ""}
                onChange={(e) =>
                  update({
                    ...edit,
                    cityId: e.target.value || undefined,
                    districtId: undefined,
                  })
                }
              >
                <option value="">Aucune</option>
                {d.places
                  .filter((p) => p.kind === "city" && p.id !== edit.id)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
              </select>
            </label>
          )}
          {edit.kind === "address" && (
            <label>
              Quartier associé
              <select
                value={edit.districtId ?? ""}
                onChange={(e) => {
                  const p = d.places.find((p) => p.id === e.target.value);
                  update({
                    ...edit,
                    districtId: p?.id,
                    cityId: p?.cityId ?? edit.cityId,
                  });
                }}
              >
                <option value="">Aucun</option>
                {d.places
                  .filter(
                    (p) =>
                      p.kind === "district" &&
                      (!edit.cityId || !p.cityId || p.cityId === edit.cityId),
                  )
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
              </select>
            </label>
          )}
          <label>
            Quartier (nom)
            <input
              value={edit.district}
              onChange={(e) => update({ ...edit, district: e.target.value })}
            />
          </label>
          <div className="compact-filter-grid">
            {(["lat", "lng"] as const).map((key) => (
              <label key={key}>
                {key === "lat" ? "Latitude" : "Longitude"}
                <input
                  type="number"
                  step="any"
                  min={key === "lat" ? -90 : -180}
                  max={key === "lat" ? 90 : 180}
                  value={edit[key] ?? ""}
                  onChange={(e) =>
                    update({
                      ...edit,
                      [key]: e.target.value === "" ? null : +e.target.value,
                    })
                  }
                />
              </label>
            ))}
          </div>
          <button
            type="button"
            className="soft-button"
            onClick={() => M("map")}
          >
            Placer manuellement sur la carte
          </button>
          <label>
            Lien Google Maps
            <input
              type="url"
              placeholder="https://maps.app.goo.gl/…"
              value={edit.google}
              onChange={(e) => update({ ...edit, google: e.target.value })}
            />
          </label>
          <label>
            Note personnelle du lieu sur 20
            <input
              type="number"
              min="0"
              max="20"
              value={edit.rating ?? ""}
              onChange={(e) =>
                update({
                  ...edit,
                  rating: e.target.value === "" ? null : +e.target.value,
                })
              }
            />
          </label>
          <label>
            Description du lieu
            <textarea
              value={edit.note}
              onChange={(e) => update({ ...edit, note: e.target.value })}
            />
          </label>
          <label>
            Recommandé par
            <input
              value={edit.friend}
              onChange={(e) => update({ ...edit, friend: e.target.value })}
            />
          </label>
          <TagsInput
            d={d}
            value={edit.tags}
            onChange={(tags) => update({ ...edit, tags })}
          />
          <label>
            Date de découverte
            <input
              type="date"
              value={edit.day ?? ""}
              onChange={(e) =>
                update({ ...edit, day: e.target.value || undefined })
              }
            />
          </label>
          <label className="panel photo-drop">
            Ajouter des photos au lieu
            <input
              type="file"
              hidden
              multiple
              accept="image/*"
              onChange={async (e) => {
                const files = Array.from(e.target.files ?? []);
                e.target.value = "";
                B(true);
                try {
                  const photos = [...edit.photos];
                  for (const file of files) {
                    const id = crypto.randomUUID();
                    blobs.current.set(id, await resize(file));
                    photos.push(id);
                  }
                  update({ ...edit, photos });
                } catch {
                  ErrorSet("Photo illisible");
                } finally {
                  B(false);
                }
              }}
            />
          </label>
          <div className="photos">
            {edit.photos.map((id) => (
              <div key={id}>
                <Photo id={id} file={blobs.current.get(id)} />
                <button
                  type="button"
                  onClick={() =>
                    update({
                      ...edit,
                      photos: edit.photos.filter((x) => x !== id),
                    })
                  }
                >
                  Retirer
                </button>
              </div>
            ))}
          </div>
          <CoverPicker
            photos={[
              ...edit.photos,
              ...placeVisits(d, edit.id).flatMap((v) => v.photos),
            ]}
            value={edit.cover}
            onChange={(cover) => update({ ...edit, cover })}
            Photo={Photo}
          />
          {error && <p role="alert">{error}</p>}
          <div className="actions">
            <button
              type="button"
              onClick={() => {
                if (
                  !dirty.current ||
                  confirm("Quitter la fiche du lieu sans enregistrer ?")
                ) {
                  E(null);
                  dirty.current = false;
                  onDirty?.(false);
                }
              }}
            >
              Annuler
            </button>
            <button className="cta" disabled={busy}>
              Enregistrer le lieu
            </button>
          </div>
        </form>
      ) : p ? (
        <section className="place-detail">
          <button className="back" onClick={() => S("")}>
            Retour aux lieux
          </button>
          <small>{placeKinds[p.kind]}</small>
          <h2>{p.name}</h2>
          {(p.cover ?? p.photos[0]) && <Photo id={(p.cover ?? p.photos[0])!} />}
          <p>
            {[
              d.places.find((x) => x.id === p.cityId)?.name ?? p.city,
              d.places.find((x) => x.id === p.districtId)?.name ?? p.district,
              p.country,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <p>{p.note}</p>
          {d.maps.records.find((r) => r.place === p.id)?.sourceNote && (
            <p>
              Note importée de Google Maps :{" "}
              {d.maps.records.find((r) => r.place === p.id)?.sourceNote}
            </p>
          )}
          <p>
            Note personnelle :{" "}
            {p.rating === null ? "non renseignée" : p.rating + "/20"}
          </p>
          {p.source === "google-maps" && (
            <label>
              Évaluer ce lieu sur 20
              <input
                type="number"
                min="0"
                max="20"
                value={p.rating ?? ""}
                onChange={(e) => {
                  const value =
                    e.target.value === "" ? null : Number(e.target.value);
                  if (
                    value === null ||
                    (Number.isInteger(value) && value >= 0 && value <= 20)
                  )
                    void act((current) => ({
                      ...current,
                      places: current.places.map((place) =>
                        place.id === p.id ? { ...place, rating: value } : place,
                      ),
                    }));
                }}
              />
            </label>
          )}
          {p.kind !== "address" && (
            <p>
              Moyenne des expériences associées :{" "}
              {rated.length
                ? (
                    rated.reduce((n, v) => n + v.rating!, 0) / rated.length
                  ).toFixed(1) + "/20"
                : "aucune note"}{" "}
              · {rated.length} notes
            </p>
          )}
          <p>
            {p.friend && "Recommandé par " + p.friend}{" "}
            {p.tags.map((t) => "#" + t).join(" ")}
          </p>
          <p>
            {p.lat !== null && p.lng !== null
              ? `${p.lat}, ${p.lng}`
              : "Repère non positionné"}
          </p>
          <div className="actions">
            <button className="soft-button" onClick={() => start(p)}>
              Modifier le lieu
            </button>
            <button
              className="soft-button"
              aria-pressed={p.favorite}
              onClick={() =>
                act((d) => ({
                  ...d,
                  places: d.places.map((x) =>
                    x.id === p.id ? { ...x, favorite: !x.favorite } : x,
                  ),
                }))
              }
            >
              {p.favorite ? "Retirer des préférés" : "Garder en préféré"}
            </button>
          </div>
          {p.discoveredAt === undefined ? (
            <button
              className="cta"
              onClick={() => act((d) => discoverPlace(d, p.id))}
            >
              Confirmer la découverte · +{GAME.geography[p.kind]} XP
            </button>
          ) : (
            <p>
              {p.source === "google-maps"
                ? "Collection Google Maps"
                : "Découvert manuellement"}{" "}
              · {p.geoXP ?? 0} XP ·{" "}
              {p.day ?? new Date(p.discoveredAt).toLocaleDateString("fr")}
            </p>
          )}
          <div className="map-links">
            <button
              className="soft-button"
              onClick={async () => {
                const address = [
                  p.name,
                  d.places.find((x) => x.id === p.districtId)?.name ??
                    p.district,
                  d.places.find((x) => x.id === p.cityId)?.name ?? p.city,
                  p.country,
                ]
                  .filter(Boolean)
                  .join(", ");
                try {
                  await navigator.clipboard.writeText(address);
                  ErrorSet("Adresse copiée");
                } catch {
                  prompt("Copie cette adresse", address);
                }
              }}
            >
              Copier l’adresse
            </button>
            <a
              href={mapsLink({
                ...p,
                city: d.places.find((x) => x.id === p.cityId)?.name ?? p.city,
              })}
              target="_blank"
              rel="noreferrer"
            >
              Ouvrir dans Google Maps
            </a>
            <a
              href={mapsLink(
                {
                  ...p,
                  city: d.places.find((x) => x.id === p.cityId)?.name ?? p.city,
                },
                true,
              )}
              target="_blank"
              rel="noreferrer"
            >
              Itinéraire Google Maps
            </a>
          </div>
          {p.source !== "google-maps" && (
            <small>
              Pour l’ajouter à une liste Google Maps, utilise « Enregistrer »
              dans Google Maps. Aucune synchronisation automatique.
            </small>
          )}
          <div className="photos">
            {p.photos.map((id) => (
              <Photo key={id} id={id} />
            ))}
          </div>
          <h3>Expériences associées · {visits.length}</h3>
          {visits.map((v) => (
            <button className="panel" key={v.id} onClick={() => onQuest(v.q)}>
              {d.quests.find((q) => q.id === v.q)?.name} · {v.day}
            </button>
          ))}
          {p.source !== "google-maps" && (
            <button
              className="danger-button"
              onClick={() => {
                if (
                  confirm(
                    "Déplacer ce lieu dans la corbeille ? Ses associations et photos seront conservées, ses XP géographiques retirés.",
                  )
                ) {
                  act((d) => ({
                    ...d,
                    places: d.places.map((x) =>
                      x.id === p.id ? { ...x, deletedAt: Date.now() } : x,
                    ),
                  }));
                  S("");
                }
              }}
            >
              Supprimer le lieu
            </button>
          )}
        </section>
      ) : (
        <div className="place-list">
          {mode === "list" && (
            <>
              {items.map((p) => (
                <button className="panel" key={p.id} onClick={() => S(p.id)}>
                  <span>
                    <b>{p.name}</b>
                    <small>
                      {placeKinds[p.kind]} · {p.city}{" "}
                      {p.discoveredAt !== undefined ? "· découvert" : ""}{" "}
                      {p.favorite ? "★" : ""}
                    </small>
                  </span>
                </button>
              ))}
              {quests.map((q) => (
                <button
                  className="panel"
                  key={q.id}
                  onClick={() => onQuest(q.id)}
                >
                  {q.name}
                  <small>Quête géolocalisée</small>
                </button>
              ))}
            </>
          )}
          {!items.length && !quests.length && (
            <p>
              Ton carnet d’adresses commence ici. Ajoute une adresse, un
              quartier ou une ville, même sans souvenir associé.
            </p>
          )}
        </div>
      )}
      <p className="privacy-note">
        Localisation manuelle uniquement. Aucun suivi GPS. Les fiches et le mode
        liste restent disponibles hors connexion.
      </p>
    </>
  );
}
