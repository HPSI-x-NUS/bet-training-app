import type { FlankerConfig, ResponseKey } from "../types";

export const FLANKER_BLOCK_SIZE = 8;

export interface FlankerTrial {
  trialIndex: number;
  targetDirection: ResponseKey;
  flankerDirection: ResponseKey;
  congruency: "congruent" | "incongruent";
  correctResponse: ResponseKey;
}

function validateFlankerConfig(config: FlankerConfig) {
  if (config.sessionMode !== "fixed-duration") {
    throw new Error("Flanker requires a fixed-duration session.");
  }

  if (
    !Number.isFinite(config.sessionDurationMs) ||
    config.sessionDurationMs <= 0 ||
    !Number.isFinite(config.responseWindowMs) ||
    config.responseWindowMs <= 0 ||
    !Number.isFinite(config.interTrialIntervalMs) ||
    config.interTrialIntervalMs < 0
  ) {
    throw new Error("Flanker timing values must be valid.");
  }

  if (
    !Number.isFinite(config.incongruentProportion) ||
    config.incongruentProportion !== 0.5
  ) {
    throw new Error(
      "The initial Flanker protocol requires a 50% incongruent proportion."
    );
  }

  if (!config.responseMapping.left || !config.responseMapping.right) {
    throw new Error("Flanker requires left and right response mappings.");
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
 * Generate one balanced block: two trials of every combination of target
 * direction and congruency. Shuffling changes order, not condition counts.
 */
export function generateFlankerTrialBlock(
  config: FlankerConfig,
  startTrialIndex: number,
  random: () => number = Math.random
): FlankerTrial[] {
  validateFlankerConfig(config);

  if (!Number.isInteger(startTrialIndex) || startTrialIndex < 0) {
    throw new Error("Flanker trial indices must start at a non-negative integer.");
  }

  const conditions: Omit<FlankerTrial, "trialIndex">[] = [
    { targetDirection: "left", flankerDirection: "left", congruency: "congruent", correctResponse: "left" },
    { targetDirection: "left", flankerDirection: "left", congruency: "congruent", correctResponse: "left" },
    { targetDirection: "right", flankerDirection: "right", congruency: "congruent", correctResponse: "right" },
    { targetDirection: "right", flankerDirection: "right", congruency: "congruent", correctResponse: "right" },
    { targetDirection: "left", flankerDirection: "right", congruency: "incongruent", correctResponse: "left" },
    { targetDirection: "left", flankerDirection: "right", congruency: "incongruent", correctResponse: "left" },
    { targetDirection: "right", flankerDirection: "left", congruency: "incongruent", correctResponse: "right" },
    { targetDirection: "right", flankerDirection: "left", congruency: "incongruent", correctResponse: "right" },
  ];

  return shuffle(conditions, random).map((condition, index) => ({
    ...condition,
    trialIndex: startTrialIndex + index,
  }));
}
