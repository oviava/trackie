import { useState } from "react";
import { createStore, useStore, type StateCreator } from "zustand";

// A mounted feature owns its store. Changing its key also discards its drafts.
export function useLocalStore<T extends object>(initialize: StateCreator<T>) {
  const [store] = useState(() => createStore<T>()(initialize));
  return [useStore(store), store.setState] as const;
}
