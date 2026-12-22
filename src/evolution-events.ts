import type { Data } from "./model.ts";
export function newLiveUnlocks(previous: Data, next: Data, replacing = false) {
  return replacing
    ? []
    : next.avatarChoices.filter(
        (choice) =>
          choice.source === "live" &&
          !previous.avatarChoices.some((old) => old.level === choice.level),
      );
}
