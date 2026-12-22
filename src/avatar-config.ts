import manifest from "./avatar-manifest.json" with { type: "json" };
import { z } from "zod";

export const AVATARS = manifest.avatars;
export const AVATAR_RULES = {
  version: "realizations-70-30-maps-v2",
  branches: ["gastronomie", "snack", "culture", "vie-locale"],
  categoryBranch: [0, 2, 2, 1, 3],
  levels: manifest.evolutionLevels.filter((n) => n > 1),
} as const;
const vector = z.array(z.number().finite().nonnegative()).length(4);
export const AvatarChoice = z
  .object({
    level: z.number().int(),
    avatarId: z.string(),
    at: z.number().nonnegative().nullable(),
    rules: z.string(),
    source: z.enum(["live", "replay", "reconstruction"]),
    score: vector,
    recent: vector,
    historical: vector,
  })
  .refine((choice) =>
    AVATARS.some(
      (a) => a.id === choice.avatarId && a.levelMin === choice.level,
    ),
  );
export type AvatarUnlock = z.infer<typeof AvatarChoice>;
export function avatarAt(
  choices: AvatarUnlock[],
  level: number,
  selected?: string,
) {
  if (selected === AVATARS[0].id) return AVATARS[0];
  const manual = choices.find(
    (c) => c.avatarId === selected && c.level <= level,
  );
  if (manual) return AVATARS.find((a) => a.id === manual.avatarId)!;
  const choice = choices
    .filter((c) => c.level <= level)
    .sort((a, b) => b.level - a.level)[0];
  return AVATARS.find((a) => a.id === choice?.avatarId) ?? AVATARS[0];
}
