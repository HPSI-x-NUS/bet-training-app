"use client";

import { useState } from "react";

import type { SavedProgressTask } from "@/cognitive-history/facade";
import type { CognitiveHistorySession } from "@/cognitive-history/types";
import { getTaskProgressDescriptor } from "@/lib/task-progress-descriptors";

import { TaskProgressFramework } from "./task-progress-framework";

/**
 * Shared task selector. Each task's descriptor supplies only its scientific
 * presentation rules, while the framework owns common explorer behaviour.
 */
export function MultiTaskProgress({
  tasks,
}: {
  tasks: SavedProgressTask[];
}) {
  const [selectedGameId, setSelectedGameId] = useState(tasks[0]?.gameId);
  const selectedTask =
    tasks.find((task) => task.gameId === selectedGameId) ?? tasks[0];
  const descriptor = selectedTask
    ? getTaskProgressDescriptor(selectedTask.gameId)
    : undefined;

  if (!selectedTask || !descriptor) {
    return null;
  }

  const sessions = selectedTask.sessions as CognitiveHistorySession[];

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
          Cognitive task
        </p>
        <div className="mt-2 flex gap-2">
          {tasks.map((task) => (
            <button
              key={task.gameId}
              type="button"
              aria-pressed={selectedTask.gameId === task.gameId}
              onClick={() => setSelectedGameId(task.gameId)}
              className={
                selectedTask.gameId === task.gameId
                  ? "rounded-full bg-blue-600 px-4 py-2 text-sm font-semibold text-white"
                  : "rounded-full border px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              }
            >
              {task.label}
            </button>
          ))}
        </div>
      </div>

      <TaskProgressFramework
        taskLabel={descriptor.label}
        trendProtocolLabel={descriptor.trendProtocolLabel}
        sessions={sessions}
        trendMetrics={descriptor.trendMetrics}
        cardMetrics={descriptor.cardMetrics}
        getSessionProtocolLabel={descriptor.getSessionProtocolLabel}
        isTrendEligible={descriptor.isTrendEligible}
        renderSessionContext={descriptor.renderSessionContext}
        footer={descriptor.footer}
      />
    </div>
  );
}
