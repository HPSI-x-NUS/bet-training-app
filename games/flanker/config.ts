import type { FlankerConfig } from "../types";

/**
 * BET Training's initial timed visual-arrow Flanker protocol.
 *
 * The task presents balanced blocks while the fixed three-minute session
 * determines the actual completed-trial count.
 */
export const defaultFlankerConfig: FlankerConfig = {
  gameId: "flanker",
  configVersion: "1.0.0",
  sessionMode: "fixed-duration",
  sessionDurationMs: 180_000,
  stimulusDurationMs: 2_000,
  interTrialIntervalMs: 500,
  responseWindowMs: 2_000,
  incongruentProportion: 0.5,
  responseMapping: {
    left: "ArrowLeft",
    right: "ArrowRight",
  },
};
