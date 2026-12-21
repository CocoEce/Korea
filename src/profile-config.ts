export const PROFILE = {
  timeZone: "Asia/Seoul",
  dayStart: 7,
  nightStart: 19,
  clockInterval: 60_000,
  behaviorInterval: 27_000,
  prestigiousFrom: 21,
} as const;

export function seoulPeriod(now = new Date()): "day" | "night" {
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: PROFILE.timeZone,
      hour: "2-digit",
      hourCycle: "h23",
    }).format(now),
  );
  return hour >= PROFILE.dayStart && hour < PROFILE.nightStart
    ? "day"
    : "night";
}

export type SceneKind =
  "arrival" | "gastronomie" | "snack" | "culture" | "vie-locale";
export const SCENES: Record<
  SceneKind,
  { label: string; prestigeLabel: string }
> = {
  arrival: {
    label: "Premiers pas à Séoul",
    prestigeLabel: "Séoul à tes pieds",
  },
  gastronomie: {
    label: "Au marché de Gwangjang",
    prestigeLabel: "Les lanternes du marché",
  },
  snack: {
    label: "Une pause à la supérette",
    prestigeLabel: "Les lumières de Myeongdong",
  },
  culture: {
    label: "Dans la cour du palais",
    prestigeLabel: "Les jardins du palais",
  },
  "vie-locale": {
    label: "Au détour d’une rue de Séoul",
    prestigeLabel: "Au bord du Han",
  },
};
