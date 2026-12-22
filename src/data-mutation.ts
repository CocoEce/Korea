import type { Data } from "./model.ts";
export type DataMutation = (current: Data) => Data;
export type MutateData = (
  change: DataMutation,
  added?: Map<string, Blob>,
) => Promise<void>;
