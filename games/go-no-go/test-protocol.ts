import assert from "node:assert/strict";

import { defaultGoNoGoConfig } from "./config";
import { GO_NO_GO_BLOCK_SIZE, generateGoNoGoTrialBlock } from "./logic";
import { createGoNoGoTrialResult, validateGoNoGoResults } from "./results";
import { calculateGoNoGoMetrics } from "./statistics";

let randomValue = 0;
const deterministicRandom = () => {
  randomValue = (randomValue + 0.31) % 1;
  return randomValue;
};

const block = generateGoNoGoTrialBlock(defaultGoNoGoConfig, 0, deterministicRandom);

assert.equal(defaultGoNoGoConfig.sessionMode, "fixed-duration");
assert.equal(defaultGoNoGoConfig.sessionDurationMs, 240_000);
assert.equal(block.length, GO_NO_GO_BLOCK_SIZE);
assert.deepEqual(
  block.map((trial) => trial.trialIndex).sort((left, right) => left - right),
  Array.from({ length: GO_NO_GO_BLOCK_SIZE }, (_, index) => index)
);
assert.equal(block.filter((trial) => trial.trialType === "go").length, 6);
assert.equal(block.filter((trial) => trial.trialType === "no-go").length, 2);
assert.equal(block[0].trialType, "go");
assert.equal(block.at(-1)?.trialType, "go");

const results = [
  createGoNoGoTrialResult({
    trial: { trialIndex: 0, trialType: "go", stimulus: "green-circle", correctResponse: "respond" },
    response: "respond", stimulusOnsetMs: 1_000, responseTimestampMs: 1_600,
  }),
  createGoNoGoTrialResult({
    trial: { trialIndex: 1, trialType: "go", stimulus: "green-circle", correctResponse: "respond" },
    response: null, stimulusOnsetMs: 2_000, responseTimestampMs: null,
  }),
  createGoNoGoTrialResult({
    trial: { trialIndex: 2, trialType: "no-go", stimulus: "red-circle", correctResponse: null },
    response: null, stimulusOnsetMs: 3_000, responseTimestampMs: null,
  }),
  createGoNoGoTrialResult({
    trial: { trialIndex: 3, trialType: "no-go", stimulus: "red-circle", correctResponse: null },
    response: "respond", stimulusOnsetMs: 4_000, responseTimestampMs: 4_700,
  }),
];

assert.equal(validateGoNoGoResults(results), true);
assert.equal(results[1].errorType, "omission");
assert.equal(results[2].isCorrect, true);
assert.equal(results[3].errorType, "commission");

const metrics = calculateGoNoGoMetrics(results);
assert.equal(metrics.totalTrials, 4);
assert.equal(metrics.correctTrials, 2);
assert.equal(metrics.incorrectTrials, 2);
assert.equal(metrics.accuracy, 50);
assert.equal(metrics.meanReactionTimeMs, 600);
assert.equal(metrics.additionalMetrics?.goTrials, 2);
assert.equal(metrics.additionalMetrics?.noGoTrials, 2);
assert.equal(metrics.additionalMetrics?.commissionErrors, 1);
assert.equal(metrics.additionalMetrics?.omissionErrors, 1);
assert.equal(metrics.additionalMetrics?.commissionErrorRate, 50);
assert.equal(metrics.additionalMetrics?.omissionErrorRate, 50);

console.info("Go/No-Go protocol tests passed.");
