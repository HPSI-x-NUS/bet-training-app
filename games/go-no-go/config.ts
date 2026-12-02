import type { GoNoGoConfig } from "../types";

/** BET Training's initial timed Go/No-Go protocol. */
export const defaultGoNoGoConfig: GoNoGoConfig = {
  gameId: "go-no-go",
  configVersion: "1.0.0",
  sessionMode: "fixed-duration",
  sessionDurationMs: 240_000,
  stimulusDurationMs: 2_000,
  interTrialIntervalMs: 500,
  responseWindowMs: 2_000,
  goProportion: 0.75,
  goStimulus: "green-circle",
  noGoStimulus: "red-circle",
};
