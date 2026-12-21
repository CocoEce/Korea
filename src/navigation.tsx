import { useEffect } from "react";
import { UserRound, ListChecks, Camera, Settings, MapPin } from "lucide-react";
export function Navigation({
  tab,
  onNavigate,
}: {
  tab: string;
  onNavigate: (tab: string) => void;
}) {
  useEffect(() => {
    const viewport = window.visualViewport;
    const update = () => {
      const focused = /^(INPUT|TEXTAREA|SELECT)$/.test(
        document.activeElement?.tagName ?? "",
      );
      const inset = viewport
        ? Math.max(0, innerHeight - viewport.height - viewport.offsetTop)
        : 0;
      document.documentElement.dataset.keyboard =
        focused && inset > 120 ? "true" : "false";
      document.documentElement.style.setProperty(
        "--keyboard-inset",
        inset + "px",
      );
    };
    viewport?.addEventListener("resize", update);
    viewport?.addEventListener("scroll", update);
    document.addEventListener("focusin", update);
    document.addEventListener("focusout", update);
    return () => {
      viewport?.removeEventListener("resize", update);
      viewport?.removeEventListener("scroll", update);
      document.removeEventListener("focusin", update);
      document.removeEventListener("focusout", update);
      delete document.documentElement.dataset.keyboard;
    };
  }, []);
  return (
    <nav aria-label="Navigation principale">
      {["Profil", "Quêtes", "Souvenirs", "Carte", "Réglages"].map((name, i) => {
        const Icon = [UserRound, ListChecks, Camera, MapPin, Settings][i];
        const active =
          tab === name ||
          (name === "Quêtes" && ["Fiche", "Édition", "Ajouter"].includes(tab));
        return (
          <button
            key={name}
            aria-label={name}
            aria-current={active ? "page" : undefined}
            className={(i === 4 ? "gear " : "") + (active ? "on" : "")}
            onClick={() => onNavigate(name)}
          >
            <Icon />
            <span>{name}</span>
          </button>
        );
      })}
    </nav>
  );
}
