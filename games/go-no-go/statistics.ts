import type { GoNoGoTrialResult, SessionMetrics } from "../types";

function calculateMean(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function calculateRate(numerator: number, denominator: number): number | null {
  return denominator === 0 ? null : (numerator / denominator) * 100;
}

/** Calculate Go/No-Go cognitive measures without gamification values. */
export function calculateGoNoGoMetrics(results: GoNoGoTrialResult[]): SessionMetrics {
  const goTrials = results.filter((result) => result.trialType === "go");
  const noGoTrials = results.filter((result) => result.trialType === "no-go");
  const correctGoTrials = goTrials.filter((result) => result.isCorrect);
  const commissionErrors = noGoTrials.filter(
    (result) => result.errorType === "commission"
  );
  const omissionErrors = goTrials.filter(
    (result) => result.errorType === "omission"
  );
  const correctTrials = results.filter((result) => result.isCorrect);
  const correctGoReactionTimes = correctGoTrials
    .map((result) => result.reactionTimeMs)
    .filter(
      (reactionTime): reactionTime is number =>
        reactionTime !== null && Number.isFinite(reactionTime) && reactionTime >= 0
    );

  return {
    totalTrials: results.length,
    correctTrials: correctTrials.length,
    incorrectTrials: results.length - correctTrials.length,
    accuracy: calculateRate(correctTrials.length, results.length) ?? 0,
    meanReactionTimeMs: calculateMean(correctGoReactionTimes),
    additionalMetrics: {
      goTrials: goTrials.length,
      noGoTrials: noGoTrials.length,
      correctGoResponses: correctGoTrials.length,
      correctNoGoWithholds: noGoTrials.length - commissionErrors.length,
      commissionErrors: commissionErrors.length,
      omissionErrors: omissionErrors.length,
      commissionErrorRate: calculateRate(commissionErrors.length, noGoTrials.length),
      omissionErrorRate: calculateRate(omissionErrors.length, goTrials.length),
    },
  };
}
