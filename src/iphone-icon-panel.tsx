import { useEffect, useState } from "react";
import type { AvatarUnlock } from "./avatar-config";
import { unlockedIcons } from "./iphone-icons.ts";

type PreparedIcon = { avatarId: string; file: File; url: string };
function supportsFileShare(file: File) {
  try {
    return !!navigator.share && !!navigator.canShare?.({ files: [file] });
  } catch {
    return false;
  }
}

export function IPhoneIcons({
  choices,
  activeAvatarId,
}: {
  choices: readonly AvatarUnlock[];
  activeAvatarId: string;
}) {
  const available = unlockedIcons(choices);
  const active =
    available.find((icon) => icon.avatarId === activeAvatarId) ?? available[0];
  const [open, Open] = useState(false),
    [selection, Select] = useState(active.avatarId),
    [prepared, Prepare] = useState<PreparedIcon | null>(null),
    [error, ErrorSet] = useState(""),
    [notice, Notice] = useState(""),
    [sharing, Sharing] = useState(false),
    [attempt, Attempt] = useState(0);
  const selected =
    available.find((icon) => icon.avatarId === selection) ?? active;

  useEffect(() => Select(active.avatarId), [active.avatarId]);
  useEffect(() => {
    Prepare(null);
    ErrorSet("");
    Notice("");
    if (!open) return;
    const controller = new AbortController();
    let alive = true,
      url = "";
    (async () => {
      const response = await fetch("./" + selected.icon, {
        signal: controller.signal,
      });
      if (!response.ok) throw Error("Image indisponible");
      const blob = await response.blob();
      if (blob.type !== "image/png")
        throw Error("Image non disponible au format PNG");
      const file = new File([blob], "Gnouf-" + selected.avatarId + ".png", {
        type: "image/png",
      });
      if (!alive) return;
      url = URL.createObjectURL(file);
      Prepare({ avatarId: selected.avatarId, file, url });
    })().catch(() => {
      if (alive)
        ErrorSet(
          "Impossible de préparer l’icône. Réessaie une fois le mode hors ligne prêt.",
        );
    });
    return () => {
      alive = false;
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [open, selected.avatarId, attempt]);

  const ready = prepared?.avatarId === selected.avatarId ? prepared : null;
  const canShare = ready && supportsFileShare(ready.file);
  return (
    <details
      className="extra-details iphone-icons"
      onToggle={(e) => Open(e.currentTarget.open)}
    >
      <summary>Icône iPhone</summary>
      {open && (
        <>
          <p className="icon-name">
            {selected.name}
            {selected.avatarId === active.avatarId
              ? " · avatar actuel"
              : " · déjà obtenu"}
          </p>
          <img
            className="iphone-icon-preview"
            src={"./" + selected.icon}
            width="512"
            height="512"
            alt={"Icône iPhone de " + selected.name}
          />
          {ready ? (
            <div className="actions icon-actions">
              {canShare ? (
                <button
                  className="soft-button"
                  disabled={sharing}
                  onClick={async () => {
                    if (sharing) return;
                    Sharing(true);
                    ErrorSet("");
                    try {
                      // Le fichier est préparé avant ce geste : pas de fetch avant share.
                      await navigator.share({
                        files: [ready.file],
                        title: "Icône " + selected.name,
                      });
                      Notice(
                        "Vérifie que l’image est enregistrée dans Photos ou Fichiers.",
                      );
                    } catch (e) {
                      if (!(
                        e instanceof DOMException && e.name === "AbortError"
                      ))
                        ErrorSet(
                          "Partage indisponible. Utilise le téléchargement du PNG.",
                        );
                    } finally {
                      Sharing(false);
                    }
                  }}
                >
                  Enregistrer l’icône
                </button>
              ) : (
                <a
                  className="soft-button"
                  href={ready.url}
                  download={ready.file.name}
                  onClick={() =>
                    Notice(
                      "Téléchargement proposé. Vérifie le fichier dans tes téléchargements.",
                    )
                  }
                >
                  Enregistrer l’icône
                </a>
              )}
              <a
                className="soft-button"
                href={ready.url}
                target="_blank"
                rel="noopener noreferrer"
              >
                Ouvrir l’image
              </a>
              {canShare && error && (
                <a
                  className="soft-button"
                  href={ready.url}
                  download={ready.file.name}
                >
                  Télécharger le PNG
                </a>
              )}
            </div>
          ) : (
            !error && <p role="status">Préparation de l’icône…</p>
          )}
          {error && (
            <>
              <p role="alert">{error}</p>
              {!ready && (
                <button
                  className="soft-button"
                  onClick={() => Attempt((n) => n + 1)}
                >
                  Réessayer
                </button>
              )}
            </>
          )}
          {notice && <p role="status">{notice}</p>}
          {available.length > 1 && (
            <details className="obtained-icons">
              <summary>Mes icônes obtenues · {available.length}</summary>
              <div className="iphone-icon-collection">
                {available.map((icon) => (
                  <button
                    key={icon.avatarId}
                    aria-label={"Icône " + icon.name}
                    aria-pressed={icon.avatarId === selected.avatarId}
                    onClick={() => Select(icon.avatarId)}
                  >
                    <img
                      src={"./" + icon.icon}
                      width="512"
                      height="512"
                      alt=""
                      loading="lazy"
                    />
                    <span>{icon.name}</span>
                  </button>
                ))}
              </div>
            </details>
          )}
          <details className="icon-shortcuts-help">
            <summary>À propos de Raccourcis iOS</summary>
            <p>
              Cette image peut personnaliser l’icône d’un raccourci. L’ouverture
              de Gnouf via Raccourcis avec tes souvenirs n’est pas encore
              validée sur iPhone.
            </p>
            <p>
              Continue à ouvrir Gnouf avec son icône installée d’origine.
              Conserve-la : l’ouvrir dans Safari peut afficher un carnet séparé.
            </p>
            <p>
              Enregistrer une image ne remplace pas automatiquement l’icône de
              la PWA.
            </p>
          </details>
        </>
      )}
    </details>
  );
}
