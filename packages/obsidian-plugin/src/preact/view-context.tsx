import type { Translate } from "@clearpace/core";
import { createContext, useContext } from "preact/compat";

/** What every ClearPace view needs from the plugin: strings, and opening or editing a note. */
export interface ViewActions {
  readonly t: Translate;
  readonly open: (path: string) => void;
  readonly edit: (path: string) => void;
  /** Opens the workout builder for a session note. */
  readonly editWorkout: (path: string) => void;
}

const ViewContext = createContext<ViewActions | null>(null);

export const ViewProvider = ViewContext.Provider;

export function useView(): ViewActions {
  const actions = useContext(ViewContext);
  if (!actions) throw new Error("ClearPace: a view rendered outside its ViewProvider.");
  return actions;
}
