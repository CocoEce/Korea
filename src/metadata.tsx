import { useId, useState, useEffect, type ComponentType } from "react";
import { allTags, normalizeTags } from "./search";
import type { Data } from "./model";
export function TagsInput({
  d,
  value,
  onChange,
  label = "Tags",
}: {
  d: Data;
  value?: string[];
  onChange: (tags: string[]) => void;
  label?: string;
}) {
  const id = useId(),
    [raw, R] = useState((value ?? []).join(", "));
  useEffect(() => {
    if (normalizeTags(raw.split(",")).join() !== (value ?? []).join())
      R((value ?? []).join(", "));
  }, [value?.join()]);
  return (
    <label>
      {label}
      <input
        aria-label={label}
        onBlur={() => R((value ?? []).join(", "))}
        list={id}
        placeholder="cafe, en famille…"
        value={raw}
        onChange={(e) => {
          R(e.target.value);
          onChange(normalizeTags(e.target.value.split(",")));
        }}
      />
      <datalist id={id}>
        {allTags(d).map((t) => (
          <option key={t} value={t} />
        ))}
      </datalist>
      <small>Sépare les tags par des virgules.</small>
    </label>
  );
}
export function CoverPicker({
  photos,
  value,
  onChange,
  Photo,
}: {
  photos: string[];
  value?: string;
  onChange: (id?: string) => void;
  Photo: ComponentType<{ id: string; onOpen?: () => void }>;
}) {
  return (
    <details className="extra-details">
      <summary>Photo de couverture</summary>
      <button
        type="button"
        className="soft-button"
        onClick={() => onChange(undefined)}
      >
        Utiliser l’illustration
      </button>
      <div className="photos">
        {[...new Set(photos)].map((id, index) => (
          <div className={value === id ? "chosen-cover" : ""} key={id}>
            <Photo id={id} />
            <button
              type="button"
              className="soft-button"
              aria-label={"Choisir la couverture " + (index + 1)}
              aria-pressed={value === id}
              onClick={() => onChange(id)}
            >
              {value === id ? "Couverture" : "Choisir"}
            </button>
          </div>
        ))}
      </div>
      {!photos.length && (
        <p>Ajoute d’abord une photo à un souvenir ou à ce lieu.</p>
      )}
    </details>
  );
}
