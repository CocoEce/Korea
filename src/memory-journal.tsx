import { type ComponentType } from "react";
import {
  Heart,
  Ellipsis,
  Plus,
  ChevronDown,
  Soup,
  Landmark,
  Mountain,
  Store,
  Ticket,
} from "lucide-react";
import { cats, visitXP, type Data, type Q, type V } from "./model";
import { LocalImage } from "./local-image";
import { memorySections, type MemorySort } from "./memory-view";
import type { MemoryLayout } from "./memory-preferences";
export function MemoryJournal({
  d,
  visits,
  sort,
  layout,
  Photo,
  detail,
  menu,
  heart,
  repeat,
  expanded,
  onExpand,
}: {
  d: Data;
  visits: V[];
  sort: MemorySort;
  layout: MemoryLayout;
  Photo: ComponentType<{ id: string; onOpen?: () => void }>;
  detail: (v: V) => void;
  menu: (v: V, target: HTMLButtonElement) => void;
  heart: (q: Q) => void;
  repeat: (q: Q) => void;
  expanded: Record<string, boolean>;
  onExpand: (key: string, open: boolean) => void;
}) {
  function card(q: Q, v: V) {
    const Icon = [Soup, Landmark, Mountain, Store, Ticket][q.c];
    return (
      <article
        className={"memory memory-" + layout}
        key={v.id}
        data-visit={v.id}
      >
        <div className="memory-cover">
          {v.photos[0] ? (
            <Photo id={v.photos[0]} onOpen={() => detail(v)} />
          ) : (
            <span className={"thumb c" + q.c}>
              <Icon />
            </span>
          )}
        </div>
        <div className="memory-body">
          <button
            className="memory-date"
            onClick={(e) => {
              e.currentTarget.focus();
              detail(v);
            }}
            aria-label={`Ouvrir l’expérience du ${v.day} · ${q.name}`}
          >
            <time dateTime={v.day}>
              {new Date(v.day + "T12:00:00").toLocaleDateString("fr", {
                day: "numeric",
                month: "short",
              })}
            </time>
            <span>{v.rating === null ? "Sans note" : v.rating + "/20"}</span>
          </button>
          <small>
            {v.loc || q.city}
            {v.loc || q.city ? " · " : ""}visite {v.ordinal ?? 1} · {visitXP(v)}{" "}
            XP
          </small>
          {v.note && <p className="memory-excerpt">{v.note}</p>}
          <div className="memory-actions">
            <small>{v.photos.length} photo(s)</small>
            <button
              aria-label="Coup de cœur"
              aria-pressed={d.hearts.includes(q.id)}
              onClick={() => heart(q)}
            >
              <Heart />
            </button>
            <button
              aria-label={`Revivre ${q.name}`}
              title="Revivre"
              onClick={() => repeat(q)}
            >
              <Plus />
            </button>
            <button
              aria-label={`Actions du souvenir ${q.name} · ${v.day}`}
              title="Actions du souvenir"
              aria-haspopup="dialog"
              onClick={(e) => menu(v, e.currentTarget)}
            >
              <Ellipsis />
            </button>
          </div>
        </div>
      </article>
    );
  }
  return (
    <div className={"memory-journal layout-" + layout}>
      {memorySections(d, visits, sort).map((section) => (
        <section className="memory-section" key={section.key}>
          <h2 className="memory-section-title">{section.label}</h2>
          {section.groups.map((group) => {
            const { q, visits, average } = group,
              key = section.key + ":" + q.id;
            const title = (
              <>
                <span>
                  <b>{q.name}</b>
                  <small>
                    {cats[q.c]} · {visits.length} expérience
                    {visits.length > 1 ? "s" : ""}
                  </small>
                </span>
                {average !== null && (
                  <em title="Moyenne des expériences de ce groupe">
                    {average.toLocaleString("fr", { maximumFractionDigits: 1 })}
                    /20
                  </em>
                )}
              </>
            );
            return visits.length > 1 ? (
              <details
                className="memory-group repeated"
                key={q.id}
                open={expanded[key] ?? false}
                onToggle={(e) => onExpand(key, e.currentTarget.open)}
              >
                <summary>
                  {(q.cover ??
                    visits.find((v) => v.photos.length)?.photos[0]) && (
                    <LocalImage
                      id={
                        (q.cover ??
                          visits.find((v) => v.photos.length)?.photos[0])!
                      }
                    />
                  )}
                  {title}
                  <ChevronDown />
                </summary>
                <div className="group-visits">
                  {visits.map((v) => card(q, v))}
                </div>
              </details>
            ) : (
              <div className="memory-group" key={q.id}>
                <header>{title}</header>
                {card(q, visits[0])}
              </div>
            );
          })}
        </section>
      ))}
    </div>
  );
}
