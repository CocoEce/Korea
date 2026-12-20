import manifest from "./icon-manifest.json" with { type: "json" };
import type { AvatarUnlock } from "./avatar-config.ts";

export const IPHONE_ICONS = manifest.icons;
export type IPhoneIcon = (typeof IPHONE_ICONS)[number];
const byAvatar = new Map(IPHONE_ICONS.map((icon) => [icon.avatarId, icon]));

// Les choix persistés font foi, y compris après une rétrogradation.
// Aucune déduction depuis les XP, la catégorie ou la position dans le manifeste.
export function unlockedIcons(choices: readonly AvatarUnlock[]): IPhoneIcon[] {
  const ids = new Set(["tourisgnouf"]);
  for (const choice of choices) {
    const icon = byAvatar.get(choice.avatarId);
    if (icon?.levelMin === choice.level) ids.add(choice.avatarId);
  }
  return [...ids].flatMap((id) => {
    const icon = byAvatar.get(id);
    return icon ? [icon] : [];
  });
}
