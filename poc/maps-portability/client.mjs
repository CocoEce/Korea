const $ = (selector) => document.querySelector(selector);
const labels = { new: "Nouveau", known: "Déjà connu", removed: "Supprimé" };
const colors = { new: "#16815e", known: "#387dba", removed: "#87908e" };
let state,
  view,
  map,
  markers,
  bounds,
  requestVersion = 0,
  geoVersion = "",
  googleAttributionActive = false;
const markerByKey = new Map();
const node = (tag, text, className) => {
  const el = document.createElement(tag);
  if (text !== undefined) el.textContent = text;
  if (className) el.className = className;
  return el;
};
const date = (timestamp) => new Date(timestamp).toLocaleString("fr-FR");
function showError(message) {
  $("#error").textContent = message;
  $("#error").hidden = !message;
}
function mapsLink(url, label = "Ouvrir Google Maps ↗") {
  const a = node("a", label);
  // Ne jamais rendre cliquable une valeur CSV qui n'est pas une URL Maps validée.
  try {
    const parsed = new URL(url);
    if (!["http:", "https:"].includes(parsed.protocol))
      return node("span", "Lien indisponible");
    a.href = parsed.href;
  } catch {
    return node("span", "Lien indisponible");
  }
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  return a;
}
function rawTable(columns, values) {
  const table = node("table"),
    head = node("tr"),
    body = node("tbody");
  columns.forEach((column) => head.append(node("th", column)));
  const thead = node("thead");
  thead.append(head);
  table.append(thead);
  values.forEach((row) => {
    const tr = node("tr");
    columns.forEach((_, i) => tr.append(node("td", row[i] || "(vide)")));
    body.append(tr);
  });
  table.append(body);
  const wrap = node("div", undefined, "table-scroll");
  wrap.append(table);
  return wrap;
}
function placeCard(place) {
  const card = node("article", undefined, "place " + place.status);
  const heading = node("div", undefined, "place-head");
  heading.append(
    node("h3", place.name),
    node("span", labels[place.status], "badge " + place.status),
  );
  card.append(heading);
  const dl = node("dl");
  const field = (label, value) =>
    dl.append(node("dt", label), node("dd", value));
  if (place.ids.length) place.ids.forEach((id) => field(id.type, id.value));
  else field("Identifiant Google", "Non disponible dans l’export");
  field(
    "Coordonnées GPS",
    place.lat !== null
      ? `${place.lat}, ${place.lng} (${place.coordinateSource === "google-places" ? "Google Maps · Places Essentials" : place.coordinateSource === "csv" ? "colonnes CSV" : "URL exportée"})`
      : "Non disponibles",
  );
  if (place.coordinateExpiresAt)
    field("Cache GPS jusqu’au", date(place.coordinateExpiresAt));
  if (place.geo)
    field(
      "Vérification",
      place.geo.verification === "CONFIRMED"
        ? "Correspondance visuelle confirmée"
        : place.geo.verification === "MISMATCH"
          ? "Erreur signalée : marqueur masqué"
          : place.geo.phase === "EXPIRED"
            ? "Coordonnées expirées et supprimées"
            : place.geo.phase === "POSITIONED"
              ? "URL résolue officiellement · contrôle visuel à faire"
              : (place.geo.error ?? "Résolution en attente"),
    );
  if (place.hasViewportOnly)
    field(
      "Vue de carte",
      "Centre de vue ignoré : ce n’est pas la position du lieu.",
    );
  card.append(dl);
  const note = (label, values, fieldExists) => {
    const wrap = node("p", undefined, "note");
    wrap.append(
      node("span", label, "note-label"),
      node(
        "span",
        values.length
          ? values.join("\n\n")
          : fieldExists
            ? "Vide dans le CSV"
            : "Champ absent du CSV",
      ),
    );
    card.append(wrap);
  };
  note(
    "Note personnelle",
    place.notes,
    place.rawColumns.some((c) => /^notes?$/i.test(c.trim())),
  );
  if (place.comments.length) note("Commentaire exporté", place.comments, true);
  let xp = place.xp.credited
    ? `${place.xp.credited} XP simulés déjà comptabilisés · aucun nouveau crédit`
    : place.xp.potential
      ? `${place.xp.potential} XP simulés potentiels · non crédités`
      : "0 nouvel XP simulé";
  if (!place.xp.eligible) xp += " · identité insuffisante";
  if (place.status === "removed")
    xp += " · retrait de la liste, crédits antérieurs conservés";
  card.append(node("p", xp, "xp"));
  if (place.xp.identityConflict)
    card.append(
      node(
        "p",
        "Plusieurs crédits historiques correspondent à cette identité : rapprochement à vérifier.",
        "notice",
      ),
    );
  const actions = node("div", undefined, "place-actions");
  actions.append(
    mapsLink(
      place.url,
      place.geo ? "Original Google Maps ↗" : "Ouvrir Google Maps ↗",
    ),
  );
  if (place.geo?.placeId) {
    const resolved = new URL("https://www.google.com/maps/search/");
    resolved.search = new URLSearchParams({
      api: "1",
      query: place.name,
      query_place_id: place.geo.placeId,
    });
    actions.append(mapsLink(resolved.href, "Lieu résolu Google Maps ↗"));
  }
  if (place.lat !== null) {
    const locate = node("button", "Voir sur la carte", "text-button");
    locate.onclick = () => {
      const marker = markerByKey.get(place.key);
      if (marker) {
        map.setView(marker.getLatLng(), 15);
        marker.openPopup();
        $("#map").scrollIntoView({ block: "center", behavior: "smooth" });
      }
    };
    actions.append(locate);
  }
  card.append(actions);
  if (place.geo?.placeId) {
    const checks = node("div", undefined, "toolbar");
    for (const [label, verdict] of [
      ["Correspondance correcte", "CONFIRMED"],
      ["Signaler une erreur", "MISMATCH"],
    ]) {
      const button = node("button", label, "text-button");
      button.onclick = async () => {
        button.disabled = true;
        try {
          const response = await fetch("/api/geo/verify", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "X-POC-CSRF": state.csrf,
            },
            body: JSON.stringify({ index: place.geo.index, verdict }),
          });
          if (!response.ok)
            throw new Error("Impossible d’enregistrer la vérification.");
          await loadDetails(view.id);
          await refresh();
        } catch (e) {
          showError(e.message);
        } finally {
          button.disabled = false;
        }
      };
      checks.append(button);
    }
    card.append(checks);
  }
  const details = node("details"),
    summary = node(
      "summary",
      `Valeurs CSV brutes · ${place.occurrences} ligne${place.occurrences > 1 ? "s" : ""}`,
    );
  details.append(summary, rawTable(place.rawColumns, place.rawRows));
  card.append(details);
  return card;
}
function fitMap() {
  if (bounds?.length) map.fitBounds(bounds, { padding: [30, 30], maxZoom: 15 });
  else map.fitWorld();
}
function renderMap(places) {
  if (!window.L) {
    $("#map-message").textContent =
      "Le composant de carte est indisponible. Les coordonnées restent affichées dans les fiches.";
    return;
  }
  if (!map) {
    map = L.map("map", { scrollWheelZoom: false });
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      referrerPolicy: "strict-origin-when-cross-origin",
      attribution:
        '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors',
    })
      .on("tileerror", () => {
        $("#tile-error").hidden = false;
      })
      .addTo(map);
    markers = L.layerGroup().addTo(map);
  }
  const hasGoogleCoordinates = places.some(
    (p) => p.coordinateSource === "google-places",
  );
  if (hasGoogleCoordinates && !googleAttributionActive)
    map.attributionControl.addAttribution(
      '<span translate="no">Google Maps</span> · coordonnées',
    );
  else if (!hasGoogleCoordinates && googleAttributionActive)
    map.attributionControl.removeAttribution(
      '<span translate="no">Google Maps</span> · coordonnées',
    );
  googleAttributionActive = hasGoogleCoordinates;
  markers.clearLayers();
  markerByKey.clear();
  bounds = [];
  places
    .filter((p) => p.lat !== null && p.lng !== null)
    .forEach((place) => {
      const popup = node("div");
      popup.append(
        node("strong", place.name),
        node("p", `${labels[place.status]} · ${place.lat}, ${place.lng}`),
        mapsLink(place.url),
      );
      if (place.coordinateSource === "google-places") {
        popup.append(
          node("p", "Titre : CSV personnel · coordonnées : Google Maps"),
        );
        for (const attribution of place.attributions ?? []) {
          if (attribution.providerUri) {
            const a = mapsLink(
              attribution.providerUri,
              attribution.provider || "Source Google Maps",
            );
            popup.append(a);
          } else if (attribution.provider)
            popup.append(node("p", attribution.provider));
        }
      }
      const marker = L.circleMarker([place.lat, place.lng], {
        radius: 8,
        color: colors[place.status],
        weight: 2,
        fillOpacity: 0.8,
      });
      marker.bindPopup(popup).addTo(markers);
      markerByKey.set(place.key, marker);
      bounds.push([place.lat, place.lng]);
    });
  $("#map-count").textContent =
    `${bounds.length} lieu${bounds.length > 1 ? "x" : ""} positionnable${bounds.length > 1 ? "s" : ""} · ${places.length - bounds.length} sans coordonnées`;
  $("#map-message").textContent = bounds.length
    ? "Les marqueurs gris correspondent aux lieux supprimés depuis l’export précédent."
    : "Aucun marqueur : aucune coordonnée de lieu disponible pour cette sélection. Le fond de carte est une vue générale.";
  map.invalidateSize();
  fitMap();
}
function renderPlaces() {
  if (!view) return;
  const term = $("#filter").value.trim().toLocaleLowerCase("fr"),
    status = $("#status-filter").value;
  const places = view.places.filter(
    (p) =>
      (status === "all" || p.status === status) &&
      [p.name, ...p.notes, ...p.comments, ...p.ids.map((id) => id.value)]
        .join(" ")
        .toLocaleLowerCase("fr")
        .includes(term),
  );
  $("#visible-count").textContent =
    `${places.length} lieu(x) affiché(s) sur ${view.places.length}, suppressions comprises.`;
  $("#places").replaceChildren(...places.map(placeCard));
  if (!places.length)
    $("#places").append(node("p", "Aucun lieu pour ces filtres.", "empty"));
  renderMap(places);
}
function renderView() {
  $("#detail").hidden = false;
  $("#list-name").textContent = view.name;
  $("#description").textContent = view.description.flat().join("\n");
  $("#description").hidden = !view.description.length;
  $("#comparison").textContent = view.hasPreviousSnapshot
    ? `Comparaison de l’export du ${date(view.snapshot.at)} avec celui du ${date(view.snapshot.previousAt)}. Consulter une liste ne change pas cette comparaison.`
    : `Premier export disponible (${date(view.snapshot.at)}) : les lieux sont « nouveaux » faute de synchronisation précédente. Aucune suppression ne peut encore être constatée.`;
  $("#stats").replaceChildren(
    ...[
      [view.summary.current, "lieux dans la liste"],
      [view.summary.new, "nouveaux"],
      [view.summary.known, "déjà connus"],
      [view.summary.removed, "supprimés"],
    ].map(([value, label]) => {
      const div = node("div", undefined, "stat");
      div.append(node("strong", String(value)), node("span", label));
      return div;
    }),
  );
  $("#csv-info").textContent =
    `${view.summary.rows} lignes Maps · ${view.summary.duplicates} doublon(s) dans cette liste · ${view.summary.excludedNonMaps} lien(s) hors Maps exclu(s) · ${view.summary.emptyURL} ligne(s) sans URL. ${view.columns.length} colonnes réellement présentes.`;
  $("#fields").replaceChildren(
    ...view.fields.map((field) => {
      const tr = node("tr");
      tr.append(
        node("td", field.name),
        node("td", `${field.populated} / ${field.total}`),
        node(
          "td",
          field.examples.length
            ? field.examples.join("\n\n")
            : "Toutes les valeurs sont vides",
        ),
      );
      return tr;
    }),
  );
  renderPlaces();
}
async function loadDetails(id) {
  if (!id) return;
  const version = ++requestVersion;
  $("#lists").setAttribute("aria-busy", "true");
  showError("");
  try {
    const response = await fetch("/api/collections/" + encodeURIComponent(id));
    if (!response.ok)
      throw new Error("Impossible de lire cette collection locale.");
    const result = await response.json();
    if (version !== requestVersion) return;
    view = result;
    sessionStorage.setItem("maps-poc-view", id);
    $("#filter").value = "";
    $("#status-filter").value = "all";
    renderView();
  } catch (e) {
    if (version === requestVersion) showError(e.message);
  } finally {
    if (version === requestVersion) $("#lists").removeAttribute("aria-busy");
  }
}
async function refresh() {
  try {
    const r = await fetch("/api/status");
    if (!r.ok) throw new Error();
    state = await r.json();
    const nextGeoVersion = state.geo
      ? JSON.stringify([
          state.geo.phase,
          state.geo.apiRequests,
          state.geo.positioned,
          state.geo.visuallyConfirmed,
        ])
      : "";
    const geoChanged = nextGeoVersion !== geoVersion;
    geoVersion = nextGeoVersion;
    renderGeo(state.geo);
    $("[name=csrf]").value = state.csrf;
    const run = state.runs.at(-1),
      collections = run?.collections ?? [];
    $("#status").textContent = state.error?.endsWith("_SERVICE_DISABLED")
      ? "API Google indisponible : vérifier son activation."
      : collections.length
        ? "Export reçu · consultation locale"
        : state.phase + (state.error ? " · " + state.error : "");
    $("#auth").hidden = state.localOnly || state.authorized;
    $("#retry").hidden =
      state.localOnly ||
      !state.authorized ||
      state.busy ||
      state.runs.length > 0;
    $("#choose").hidden = !collections.length;
    $("#empty-export").hidden = !!collections.length;
    $("#next").textContent = state.nextEligibleAt
      ? `Second export : pas avant le ${date(state.nextEligibleAt)}. ${state.localOnly ? "La consultation et le test GPS ne relancent aucun export Data Portability." : "Succès restant à vérifier."}`
      : "";
    if (!collections.length) return;
    const previous = $("#lists").value;
    const id = [
      previous,
      sessionStorage.getItem("maps-poc-view"),
      state.selectedList,
      collections[0].id,
    ].find((id) => collections.some((c) => c.id === id));
    $("#lists").replaceChildren(
      ...collections.map((c) => {
        const option = node("option", `${c.name} · ${c.rows} lignes Maps`);
        option.value = c.id;
        return option;
      }),
    );
    $("#lists").value = id;
    $("#export-info").textContent =
      `${run.archives} archives téléchargées · ${collections.length} collections disponibles.` +
      (state.listRequested && !state.requestedListFound
        ? " La liste initialement demandée est absente de cet export."
        : "");
    if (
      !view ||
      view.id !== id ||
      view.snapshot.at !== run.startedAt ||
      geoChanged
    )
      await loadDetails(id);
  } catch {
    showError(
      "Serveur local indisponible. Recharge la page lorsque le POC est redémarré.",
    );
  }
}
function renderGeo(geo) {
  if (!geo) {
    $("#geo-panel").hidden = true;
    return;
  }
  $("#geo-panel").hidden = false;
  $("#geo-summary").textContent = geo.apiRequests
    ? `${geo.positioned} / 8 lieux positionnés (${geo.successRate} %) · ${geo.resolved} URL résolues · ${geo.apiRequests} requêtes API (${geo.resolutionRequests} lot(s), ${geo.detailsRequests} Details) · ${geo.visuallyConfirmed} vérification(s) visuelle(s).`
    : "La Maps Demo Key est nécessaire pour lancer le test réel des huit URL déjà importées.";
  if (geo.busy) $("#geo-summary").textContent += " Test en cours…";
  $("#geo-error").textContent = geo.error
    ? `Test arrêté : ${geo.error}. Aucun point n’est inventé et aucune requête n’est relancée automatiquement.`
    : "";
  $("#geo-error").hidden = !geo.error;
  $("#geo-key-form").hidden = geo.busy || geo.phase === "COMPLETE";
  $("#geo-cost").textContent =
    geo.billingMode === "demo"
      ? "Mode déclaré : Demo Key gratuite, sans ajout de facturation. Quota Google : 100 requêtes/jour par API ; pause à la limite."
      : `Mode secours : estimation conservatrice ${geo.estimatedPaidUSD.toFixed(3)} USD HT, hors franchise. Plafond autorisé : 0,10 USD HT. Ce compteur n’est pas une facture Google.`;
}
$("#geo-key-form").onsubmit = async (event) => {
  event.preventDefault();
  const input = $("#geo-key"),
    button = $("#geo-submit");
  button.disabled = true;
  showError("");
  try {
    const response = await fetch("/api/geo/key", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-POC-CSRF": state.csrf },
      body: JSON.stringify({
        key: input.value.trim(),
        mode: $("#geo-key-mode").value,
      }),
    });
    input.value = "";
    if (!response.ok)
      throw new Error(
        "Clé non enregistrée. Vérifie sa saisie ; aucun secret n’est affiché dans les erreurs.",
      );
    await refresh();
  } catch (e) {
    showError(e.message);
  } finally {
    button.disabled = false;
  }
};
$("#lists").onchange = () => loadDetails($("#lists").value);
$("#filter").oninput = renderPlaces;
$("#status-filter").onchange = renderPlaces;
$("#fit-map").onclick = () => {
  if (map) fitMap();
};
$("#retry").onclick = async () => {
  const response = await fetch("/api/start", {
    method: "POST",
    headers: { "X-POC-CSRF": state.csrf },
  });
  if (!response.ok)
    showError(
      "La création d’export n’a pas abouti. Consulte le statut du POC.",
    );
  await refresh();
};
refresh();
setInterval(refresh, 10000);
