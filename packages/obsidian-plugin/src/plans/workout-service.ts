import {
  createWorkoutNote,
  editSession,
  errorMessage,
  type SessionNote,
  updateWorkoutSteps,
  type WorkoutItem,
  linkSessionToWorkout,
  workoutWithSteps,
} from "@clearpace/core";
import type ClearPacePlugin from "@/main";
import type { LibraryWorkout } from "./WorkoutBuilder";
import { WorkoutBuilderModal } from "./workout-builder-modal";

/** Opens the workout builder for a session, a library workout or a new one, and saves it. */
export class WorkoutService {
  constructor(private readonly plugin: ClearPacePlugin) {}

  async editSession(path: string): Promise<void> {
    const { plugin } = this;
    const index = await plugin.readyIndex();
    const note = index.get(path);
    if (note?.kind !== "session" || note.type === "strength") return;
    new WorkoutBuilderModal(
      plugin.app,
      plugin,
      plugin.t("workout-builder.title", { title: note.title }),
      {
        initial: note.steps ?? [],
        library: await this.library(),
        sessionType: note.type,
        onSave: (steps) => this.saveSession(path, steps),
        onSaveToLibrary: (name, steps) => this.addToLibrary(path, name, note.type, steps),
      }
    ).open();
  }

  async editLibraryWorkout(path: string): Promise<void> {
    const { plugin } = this;
    const note = (await plugin.readyIndex()).get(path);
    if (note?.kind !== "workout") return;
    new WorkoutBuilderModal(
      plugin.app,
      plugin,
      plugin.t("workout-builder.title", { title: note.name }),
      {
        initial: note.steps,
        library: [],
        onSave: async (steps) => {
          try {
            await updateWorkoutSteps(plugin.store, path, steps);
            return undefined;
          } catch (error) {
            return this.failed(error);
          }
        },
      }
    ).open();
  }

  /** "New workout": builds one for the library and opens its note. */
  async create(): Promise<void> {
    const { plugin } = this;
    new WorkoutBuilderModal(plugin.app, plugin, plugin.t("workout-builder.new"), {
      initial: [],
      library: await this.library(),
      isNew: true,
      onSave: async (steps, { name, type }) => {
        try {
          const path = await createWorkoutNote(
            plugin.store,
            plugin.layout,
            { name, type, steps },
            plugin.t
          );
          await plugin.app.workspace.openLinkText(path, "", false);
          return undefined;
        } catch (error) {
          return this.failed(error);
        }
      },
    }).open();
  }

  private async library(): Promise<LibraryWorkout[]> {
    const index = await this.plugin.readyIndex();
    return index.workouts().map(([, w]) => ({ name: w.name, steps: w.steps }));
  }

  private async saveSession(path: string, steps: WorkoutItem[]): Promise<string | undefined> {
    const { plugin } = this;
    try {
      const workouts = (await plugin.readyIndex()).workouts();
      const workoutPath = workoutWithSteps(workouts, steps);
      await editSession(plugin.store, plugin.layout, path, { steps, workoutPath });
      plugin.notify(plugin.t("session-edit.saved"));
      return undefined;
    } catch (error) {
      return this.failed(error);
    }
  }

  private async addToLibrary(
    sessionPath: string,
    name: string,
    type: SessionNote["type"],
    steps: WorkoutItem[]
  ): Promise<void> {
    const { plugin } = this;
    try {
      const { store, layout, t } = plugin;
      const path = await createWorkoutNote(store, layout, { name, type, steps }, t);
      await linkSessionToWorkout(store, sessionPath, path, steps);
      plugin.notify(plugin.t("workout-builder.saved-to-library", { name }));
    } catch (error) {
      plugin.notify(this.failed(error), "long");
    }
  }

  private failed(error: unknown): string {
    const reason = errorMessage(error);
    return this.plugin.t("workout-builder.failed", { reason });
  }
}
