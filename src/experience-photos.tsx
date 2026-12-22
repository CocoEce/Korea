import { useId, useRef, useState } from "react";
import { Camera, Images, ImagePlus } from "lucide-react";
import { resize } from "./store";
export function ExperiencePhotos({
  count,
  run,
  add,
  issuesChanged,
}: {
  count: number;
  run: (f: () => Promise<void>) => Promise<void>;
  add: (entries: [string, Blob][]) => void;
  issuesChanged: (n: number) => void;
}) {
  const camera = useRef<HTMLInputElement>(null),
    library = useRef<HTMLInputElement>(null);
  const id = useId();
  const [issues, I] = useState<File[]>([]);
  const update = (files: File[]) => {
    I(files);
    issuesChanged(files.length);
  };
  async function importFiles(files: File[], retry = false) {
    await run(async () => {
      const failed: File[] = retry ? [] : [...issues];
      const ready: [string, Blob][] = [];
      for (const file of files) {
        try {
          const blob = await resize(file);
          ready.push([crypto.randomUUID(), blob]);
        } catch {
          failed.push(file);
        }
      }
      // Valid files survive a failure elsewhere in the selection.
      if (ready.length) add(ready);
      update(failed);
    });
  }
  return (
    <section className="experience-photos" aria-label="Photos du souvenir">
      <div className="photo-section-title">
        <ImagePlus />
        <h2>Mes photos</h2>
        <small>{count ? `${count} photo(s)` : "Facultatives"} · +30 %</small>
      </div>
      <div className="photo-choices">
        <button type="button" onClick={() => camera.current?.click()}>
          <Camera />
          <span>Prendre une photo</span>
        </button>
        <button type="button" onClick={() => library.current?.click()}>
          <Images />
          <span>Photothèque</span>
        </button>
      </div>
      <input
        id={id + "-camera"}
        ref={camera}
        aria-label="Prendre une photo"
        type="file"
        accept="image/*,.heic,.heif"
        capture="environment"
        hidden
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (files.length) importFiles(files);
        }}
      />
      <input
        id={id + "-library"}
        ref={library}
        aria-label="Choisir des photos"
        type="file"
        accept="image/*,.heic,.heif"
        multiple
        hidden
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (files.length) importFiles(files);
        }}
      />
      {issues.length > 0 && (
        <div className="photo-errors" role="alert">
          <b>{issues.length} fichier(s) non ajouté(s)</b>
          <ul>
            {issues.map((f, i) => (
              <li key={i}>{f.name}</li>
            ))}
          </ul>
          <p>
            Le navigateur n’a pas pu décoder ces images. Pour un HEIC/HEIF,
            choisis une copie JPEG ou PNG depuis Photos. Les originaux ne sont
            pas modifiés ; les autres photos de la sélection sont conservées.
          </p>
          <div className="actions">
            <button type="button" onClick={() => importFiles(issues, true)}>
              Réessayer ces fichiers
            </button>
            <button type="button" onClick={() => update([])}>
              Continuer sans ces fichiers
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
