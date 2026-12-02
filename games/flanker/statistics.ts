import type { FlankerTrialResult, SessionMetrics } from "../types";

function calculateMean(values: number[]): number | null {
  if (values.length === 0) {
    return null;
  }

  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function calculateAccuracy(results: FlankerTrialResult[]): number | null {
  if (results.length === 0) {
    return null;
  }

  return (results.filter((result) => result.isCorrect).length / results.length) * 100;
}

function getCorrectReactionTimes(results: FlankerTrialResult[]) {
  return results
    .filter((result) => result.isCorrect)
    .map((result) => result.reactionTimeMs)
    .filter(
      (reactionTime): reactionTime is number =>
        reactionTime !== null && Number.isFinite(reactionTime) && reactionTime >= 0
    );
}

/**
 * Calculate Flanker cognitive measures. Session Score and XP remain outside
 * this calculation.
 */
export function calculateFlankerMetrics(
  results: FlankerTrialResult[]
): SessionMetrics {
  const congruentTrials = results.filter(
    (result) => result.congruency === "congruent"
  );
  const incongruentTrials = results.filter(
    (result) => result.congruency === "incongruent"
  );
  const correctTrials = results.filter((result) => result.isCorrect);
  const meanCongruentRT = calculateMean(getCorrectReactionTimes(congruentTrials));
  const meanIncongruentRT = calculateMean(
    getCorrectReactionTimes(incongruentTrials)
  );

  return {
    totalTrials: results.length,
    correctTrials: correctTrials.length,
    incorrectTrials: results.length - correctTrials.length,
    accuracy: calculateAccuracy(results) ?? 0,
    meanReactionTimeMs: calculateMean(getCorrectReactionTimes(results)),
    additionalMetrics: {
      timeoutTrials: results.filter((result) => result.response === null).length,
      congruentTrials: congruentTrials.length,
      incongruentTrials: incongruentTrials.length,
      congruentAccuracy: calculateAccuracy(congruentTrials),
      incongruentAccuracy: calculateAccuracy(incongruentTrials),
      meanCongruentRT,
      meanIncongruentRT,
      flankerInterferenceMs:
        meanCongruentRT === null || meanIncongruentRT === null
          ? null
          : meanIncongruentRT - meanCongruentRT,
    },
  };
}
