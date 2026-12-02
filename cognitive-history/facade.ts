import {
  getNBackSessionHistory,
  getStroopSessionHistory,
  type NBackSessionHistoryItem,
  type StroopSessionHistoryItem,
} from "@/lib/cognitive-session-history";

import type {
  CognitiveTaskAdapter,
  SavedCognitiveTask,
} from "./types";

export const cognitiveTaskAdapters = [
  {
    gameId: "stroop",
    label: "Stroop",
    loadSessions: getStroopSessionHistory,
  } satisfies CognitiveTaskAdapter<StroopSessionHistoryItem>,
  {
    gameId: "n-back",
    label: "N-Back",
    loadSessions: getNBackSessionHistory,
  } satisfies CognitiveTaskAdapter<NBackSessionHistoryItem>,
] as const;

export type SavedProgressTask =
  | SavedCognitiveTask<StroopSessionHistoryItem>
  | SavedCognitiveTask<NBackSessionHistoryItem>;

/**
 * The Progress page only exposes cognitive tasks with real saved sessions.
 * Add a future loader here; its scientific display stays in a task descriptor.
 */
export async function getTasksWithSavedSessions(): Promise<
  SavedProgressTask[]
> {
  const loaded = await Promise.all(
    cognitiveTaskAdapters.map(async (adapter) => ({
      gameId: adapter.gameId,
      label: adapter.label,
      sessions: await adapter.loadSessions(),
    }))
  );

  return loaded.filter(
    (task): task is SavedProgressTask => task.sessions.length > 0
  );
}
