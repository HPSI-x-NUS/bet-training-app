import assert from "node:assert/strict";

import { getTaskProgressDescriptor } from "./task-progress-descriptors";

const stroop = getTaskProgressDescriptor("stroop");
const nBack = getTaskProgressDescriptor("n-back");
const flanker = getTaskProgressDescriptor("flanker");
const goNoGo = getTaskProgressDescriptor("go-no-go");

assert.equal(stroop?.label, "Stroop");
assert.equal(stroop?.trendProtocolLabel, "3-minute timed Stroop");
assert.equal(stroop?.trendMetrics.length, 3);
assert.equal(stroop?.isTrendEligible?.({ configVersion: "2.0.0" } as never), true);
assert.equal(stroop?.isTrendEligible?.({ configVersion: "1.0.0" } as never), false);

assert.equal(nBack?.label, "N-Back");
assert.equal(nBack?.trendProtocolLabel, "3-minute timed 2-back");
assert.deepEqual(
  nBack?.trendMetrics.map((metric) => metric.id),
  ["accuracy", "dPrime", "falseAlarmRate"]
);

assert.equal(flanker?.label, "Flanker");
assert.equal(flanker?.trendProtocolLabel, "3-minute timed Flanker");
assert.deepEqual(
  flanker?.trendMetrics.map((metric) => metric.id),
  ["accuracy", "meanReactionTimeMs", "flankerInterferenceMs"]
);

assert.equal(goNoGo?.label, "Go/No-Go");
assert.equal(goNoGo?.trendProtocolLabel, "4-minute timed Go/No-Go");
assert.deepEqual(
  goNoGo?.trendMetrics.map((metric) => metric.id),
  ["accuracy", "meanReactionTimeMs", "commissionErrorRate"]
);

console.info("Task Progress descriptor tests passed.");
