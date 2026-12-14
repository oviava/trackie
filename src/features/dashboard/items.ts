import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import { itemSchema, receiptSchema, type mutation } from "@/model";

export type ListView = "all" | "archived" | "removed";
export type Change = z.input<typeof mutation>;
export type Save = (input: Change, onSuccess?: () => void) => void;
export const itemsKey = ["items"] as const;
// Older lists can contain non-UUID IDs. Mutations still require UUIDs.
const overviewItems = itemSchema.extend({ id: z.string().min(1) }).array();

export function itemsQuery(view: ListView) {
  return queryOptions({
    queryKey: [...itemsKey, view],
    queryFn: async ({ signal }) => {
      const response = await fetch("/api/items?view=" + view, { signal, cache: "no-store" });
      if (!response.ok) throw new Error("Could not refresh My work.");
      return overviewItems.parse(await response.json());
    },
    refetchInterval: 2500,
    refetchIntervalInBackground: true,
    gcTime: 0,
  });
}

export async function saveItem(input: Change) {
  const response = await fetch("/api/items", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Could not save this change.");
  return receiptSchema.parse(result);
}
