import type { GoNoGoConfig } from "../types";

export const GO_NO_GO_BLOCK_SIZE = 8;
const GO_TRIALS_PER_BLOCK = 6;
const NO_GO_TRIALS_PER_BLOCK = GO_NO_GO_BLOCK_SIZE - GO_TRIALS_PER_BLOCK;

export interface GoNoGoTrial {
  trialIndex: number;
  trialType: "go" | "no-go";
  stimulus: string;
  correctResponse: "respond" | null;
}

function validateGoNoGoConfig(config: GoNoGoConfig) {
  if (config.sessionMode !== "fixed-duration") {
    throw new Error("Go/No-Go requires a fixed-duration session.");
  }

  if (
    !Number.isFinite(config.sessionDurationMs) ||
    config.sessionDurationMs <= 0 ||
    !Number.isFinite(config.responseWindowMs) ||
    config.responseWindowMs <= 0 ||
    !Number.isFinite(config.interTrialIntervalMs) ||
    config.interTrialIntervalMs < 0
  ) {
    throw new Error("Go/No-Go timing values must be valid.");
  }

  if (config.goProportion !== GO_TRIALS_PER_BLOCK / GO_NO_GO_BLOCK_SIZE) {
    throw new Error("The initial Go/No-Go protocol requires 75% Go trials.");
  }

  if (!config.goStimulus || !config.noGoStimulus) {
    throw new Error("Go/No-Go requires both Go and No-Go stimuli.");
  }
}

function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const shuffled = [...items];

  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [
      shuffled[swapIndex],
      shuffled[index],
    ];
  }

  return shuffled;
}

/**
 * Generate one eight-trial block with six Go and two No-Go trials.
 *
 * The first and last positions are always Go. Choosing the two No-Go positions
 * from the six internal positions prevents a run spanning adjacent blocks from
 * exceeding two No-Go trials, while retaining a strong prepotent Go response.
 */
export function generateGoNoGoTrialBlock(
  config: GoNoGoConfig,
  startTrialIndex: number,
  random: () => number = Math.random
): GoNoGoTrial[] {
  validateGoNoGoConfig(config);

  if (!Number.isInteger(startTrialIndex) || startTrialIndex < 0) {
    throw new Error("Go/No-Go trial indices must start at a non-negative integer.");
  }

  const noGoPositions = new Set(
    shuffle([1, 2, 3, 4, 5, 6], random).slice(0, NO_GO_TRIALS_PER_BLOCK)
  );
  const trialTypes = Array.from({ length: GO_NO_GO_BLOCK_SIZE }, (_, index) =>
    noGoPositions.has(index) ? "no-go" : "go"
  );

  return trialTypes.map((trialType, index) => ({
    trialIndex: startTrialIndex + index,
    trialType,
    stimulus: trialType === "go" ? config.goStimulus : config.noGoStimulus,
    correctResponse: trialType === "go" ? "respond" : null,
  }));
}
