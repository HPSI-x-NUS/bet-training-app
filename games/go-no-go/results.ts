import type { GoNoGoTrialResult } from "../types";
import type { GoNoGoTrial } from "./logic";

interface CreateGoNoGoTrialResultParams {
  trial: GoNoGoTrial;
  response: "respond" | null;
  stimulusOnsetMs: number;
  responseTimestampMs: number | null;
}

export function createGoNoGoTrialResult({
  trial,
  response,
  stimulusOnsetMs,
  responseTimestampMs,
}: CreateGoNoGoTrialResultParams): GoNoGoTrialResult {
  const hasResponse = response === "respond" && responseTimestampMs !== null;
  const recordedResponse = hasResponse ? "respond" : null;
  const errorType =
    trial.trialType === "go"
      ? recordedResponse === null
        ? "omission"
        : null
      : recordedResponse === "respond"
        ? "commission"
        : null;

  return {
    gameId: "go-no-go",
    trialIndex: trial.trialIndex,
    trialType: trial.trialType,
    errorType,
    response: recordedResponse,
    correctResponse: trial.correctResponse,
    isCorrect: errorType === null,
    reactionTimeMs: hasResponse
      ? Math.max(0, responseTimestampMs - stimulusOnsetMs)
      : null,
    stimulusOnsetMs,
    responseTimestampMs: hasResponse ? responseTimestampMs : null,
  };
}

export function validateGoNoGoResults(results: GoNoGoTrialResult[]): boolean {
  return results.every((result, expectedIndex) => {
    const hasResponse = result.response !== null;
    const expectedErrorType =
      result.trialType === "go"
        ? hasResponse
          ? null
          : "omission"
        : hasResponse
          ? "commission"
          : null;

    return (
      result.gameId === "go-no-go" &&
      result.trialIndex === expectedIndex &&
      result.correctResponse ===
        (result.trialType === "go" ? "respond" : null) &&
      result.errorType === expectedErrorType &&
      result.isCorrect === (expectedErrorType === null) &&
      (hasResponse
        ? result.reactionTimeMs !== null && result.responseTimestampMs !== null
        : result.reactionTimeMs === null && result.responseTimestampMs === null)
    );
  });
}
