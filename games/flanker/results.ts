import type { FlankerTrialResult, ResponseKey } from "../types";
import type { FlankerTrial } from "./logic";

interface CreateFlankerTrialResultParams {
  trial: FlankerTrial;
  response: ResponseKey | null;
  stimulusOnsetMs: number;
  responseTimestampMs: number | null;
}

export function createFlankerTrialResult({
  trial,
  response,
  stimulusOnsetMs,
  responseTimestampMs,
}: CreateFlankerTrialResultParams): FlankerTrialResult {
  const hasResponse = response !== null && responseTimestampMs !== null;
  const reactionTimeMs = hasResponse
    ? Math.max(0, responseTimestampMs - stimulusOnsetMs)
    : null;
  const recordedResponse = hasResponse ? response : null;

  return {
    gameId: "flanker",
    trialIndex: trial.trialIndex,
    targetDirection: trial.targetDirection,
    flankerDirection: trial.flankerDirection,
    congruency: trial.congruency,
    response: recordedResponse,
    correctResponse: trial.correctResponse,
    isCorrect: recordedResponse === trial.correctResponse,
    reactionTimeMs,
    stimulusOnsetMs,
    responseTimestampMs: hasResponse ? responseTimestampMs : null,
  };
}

export function validateFlankerResults(
  results: FlankerTrialResult[]
): boolean {
  return results.every((result, expectedIndex) => {
    const expectedCongruency =
      result.targetDirection === result.flankerDirection
        ? "congruent"
        : "incongruent";
    const hasResponse = result.response !== null;

    return (
      result.gameId === "flanker" &&
      result.trialIndex === expectedIndex &&
      result.correctResponse === result.targetDirection &&
      result.congruency === expectedCongruency &&
      result.isCorrect === (result.response === result.correctResponse) &&
      (hasResponse
        ? result.reactionTimeMs !== null && result.responseTimestampMs !== null
        : result.reactionTimeMs === null && result.responseTimestampMs === null)
    );
  });
}
