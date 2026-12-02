import assert from "node:assert/strict";

import {
  getCognitiveSessionHistoryContext,
  toFlankerSessionHistoryItem,
  toGoNoGoSessionHistoryItem,
  toStroopSessionHistoryItem,
  type CognitiveSessionHistoryRow,
} from "./cognitive-session-history";

const validStroopRow: CognitiveSessionHistoryRow = {
  id: "session-1",
  game_id: "stroop",
  completed_at: "2026-11-25T06:00:00.000Z",
  config_version: "2.0.0",
  config: {
    sessionMode: "fixed-duration",
    sessionDurationMs: 180000,
  },
  metrics: {
    totalTrials: 55,
    correctTrials: 43,
    accuracy: 78.2,
    meanReactionTimeMs: 612.4,
    additionalMetrics: {
      timeoutTrials: 3,
      stroopInterferenceMs: 87.1,
    },
  },
  game_points: 430,
  quality_flags: [{ code: "high_timeout_rate" }],
};

const context = getCognitiveSessionHistoryContext(validStroopRow);

assert.deepEqual(context, {
  id: "session-1",
  gameId: "stroop",
  completedAt: "2026-11-25T06:00:00.000Z",
  configVersion: "2.0.0",
  config: validStroopRow.config,
  gamePoints: 430,
  qualityFlags: [{ code: "high_timeout_rate" }],
});

const stroopSession = toStroopSessionHistoryItem(validStroopRow);

assert.equal(stroopSession?.gameId, "stroop");
assert.equal(stroopSession?.accuracy, 78.2);
assert.equal(stroopSession?.timeoutTrials, 3);
assert.equal(stroopSession?.stroopInterferenceMs, 87.1);

const flankerSession = toFlankerSessionHistoryItem({
  ...validStroopRow,
  game_id: "flanker",
  metrics: {
    totalTrials: 72,
    accuracy: 88.9,
    meanReactionTimeMs: 541.2,
    additionalMetrics: {
      congruentAccuracy: 94.4,
      incongruentAccuracy: 83.3,
      flankerInterferenceMs: 71.5,
    },
  },
});

assert.equal(flankerSession?.gameId, "flanker");
assert.equal(flankerSession?.congruentAccuracy, 94.4);
assert.equal(flankerSession?.flankerInterferenceMs, 71.5);

const goNoGoSession = toGoNoGoSessionHistoryItem({
  ...validStroopRow,
  game_id: "go-no-go",
  metrics: {
    totalTrials: 96,
    accuracy: 84.4,
    meanReactionTimeMs: 513.1,
    additionalMetrics: {
      commissionErrors: 4,
      omissionErrors: 5,
      commissionErrorRate: 16.7,
      omissionErrorRate: 6.9,
    },
  },
});

assert.equal(goNoGoSession?.gameId, "go-no-go");
assert.equal(goNoGoSession?.commissionErrors, 4);
assert.equal(goNoGoSession?.commissionErrorRate, 16.7);

assert.equal(
  toStroopSessionHistoryItem({
    ...validStroopRow,
    game_id: "n-back",
  }),
  null
);

assert.equal(
  getCognitiveSessionHistoryContext({
    ...validStroopRow,
    completed_at: null,
  }),
  null
);

const missingMetrics = toStroopSessionHistoryItem({
  ...validStroopRow,
  config_version: null,
  metrics: "invalid",
  game_points: "invalid",
  quality_flags: [{ code: "not-a-known-flag" }],
});

assert.equal(missingMetrics?.configVersion, null);
assert.equal(missingMetrics?.gamePoints, 0);
assert.equal(missingMetrics?.accuracy, null);
assert.deepEqual(missingMetrics?.qualityFlags, []);

console.info("Cognitive session-history adapter tests passed.");
