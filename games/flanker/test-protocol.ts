import assert from "node:assert/strict";

import { defaultFlankerConfig } from "./config";
import {
  FLANKER_BLOCK_SIZE,
  generateFlankerTrialBlock,
} from "./logic";
import {
  createFlankerTrialResult,
  validateFlankerResults,
} from "./results";
import { calculateFlankerMetrics } from "./statistics";

let randomValue = 0;
const deterministicRandom = () => {
  randomValue = (randomValue + 0.37) % 1;
  return randomValue;
};

const firstBlock = generateFlankerTrialBlock(
  defaultFlankerConfig,
  0,
  deterministicRandom
);
const secondBlock = generateFlankerTrialBlock(
  defaultFlankerConfig,
  FLANKER_BLOCK_SIZE,
  deterministicRandom
);

assert.equal(defaultFlankerConfig.sessionMode, "fixed-duration");
assert.equal(defaultFlankerConfig.sessionDurationMs, 180_000);
assert.equal(firstBlock.length, FLANKER_BLOCK_SIZE);
assert.deepEqual(
  firstBlock.map((trial) => trial.trialIndex).sort((left, right) => left - right),
  Array.from({ length: FLANKER_BLOCK_SIZE }, (_, index) => index)
);
assert.equal(
  firstBlock.filter((trial) => trial.congruency === "congruent").length,
  4
);
assert.equal(
  firstBlock.filter((trial) => trial.congruency === "incongruent").length,
  4
);
assert.equal(
  firstBlock.filter((trial) => trial.targetDirection === "left").length,
  4
);
assert.equal(
  firstBlock.filter((trial) => trial.targetDirection === "right").length,
  4
);
assert.equal(secondBlock[0].trialIndex >= FLANKER_BLOCK_SIZE, true);

const results = [
  createFlankerTrialResult({
    trial: {
      trialIndex: 0,
      targetDirection: "left",
      flankerDirection: "left",
      congruency: "congruent",
      correctResponse: "left",
    },
    response: "left",
    stimulusOnsetMs: 1_000,
    responseTimestampMs: 1_600,
  }),
  createFlankerTrialResult({
    trial: {
      trialIndex: 1,
      targetDirection: "right",
      flankerDirection: "right",
      congruency: "congruent",
      correctResponse: "right",
    },
    response: "right",
    stimulusOnsetMs: 2_000,
    responseTimestampMs: 2_800,
  }),
  createFlankerTrialResult({
    trial: {
      trialIndex: 2,
      targetDirection: "left",
      flankerDirection: "right",
      congruency: "incongruent",
      correctResponse: "left",
    },
    response: "left",
    stimulusOnsetMs: 3_000,
    responseTimestampMs: 3_900,
  }),
  createFlankerTrialResult({
    trial: {
      trialIndex: 3,
      targetDirection: "right",
      flankerDirection: "left",
      congruency: "incongruent",
      correctResponse: "right",
    },
    response: null,
    stimulusOnsetMs: 4_000,
    responseTimestampMs: null,
  }),
];

assert.equal(validateFlankerResults(results), true);
assert.equal(results[3].isCorrect, false);
assert.equal(results[3].reactionTimeMs, null);

const metrics = calculateFlankerMetrics(results);

assert.equal(metrics.totalTrials, 4);
assert.equal(metrics.correctTrials, 3);
assert.equal(metrics.incorrectTrials, 1);
assert.equal(metrics.accuracy, 75);
assert.equal(metrics.meanReactionTimeMs, (600 + 800 + 900) / 3);
assert.equal(metrics.additionalMetrics?.timeoutTrials, 1);
assert.equal(metrics.additionalMetrics?.congruentAccuracy, 100);
assert.equal(metrics.additionalMetrics?.incongruentAccuracy, 50);
assert.equal(metrics.additionalMetrics?.meanCongruentRT, 700);
assert.equal(metrics.additionalMetrics?.meanIncongruentRT, 900);
assert.equal(metrics.additionalMetrics?.flankerInterferenceMs, 200);

console.info("Flanker protocol tests passed.");
