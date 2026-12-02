/**
 * BET Training — Shared Cognitive Game Types
 *
 * These types define a common contract for all cognitive tasks.
 * Scientific performance data remains separate from gamification.
 */

// ============================================================
// 1. Game identification
// ============================================================

export type GameId =
  | "stroop"
  | "n-back"
  | "flanker"
  | "go-no-go";

export type GameStatus =
  | "completed"
  | "aborted";

// ============================================================
// 2. Shared game configuration
// ============================================================

export interface BaseGameConfig {
  gameId: GameId;

  // Increment when the scientific task protocol changes.
  configVersion: string;

  // Timing values are expressed in milliseconds.
  stimulusDurationMs: number;
  interTrialIntervalMs: number;
  responseWindowMs: number;
}

export interface FixedTrialGameConfig extends BaseGameConfig {
  sessionMode: "fixed-trials";
  totalTrials: number;
}

export interface FixedDurationGameConfig extends BaseGameConfig {
  sessionMode: "fixed-duration";
  sessionDurationMs: number;
}

// ============================================================
// 3. Game-specific configurations
// ============================================================

export type ResponseKey = "left" | "right";

export type StroopColor =
  | "red"
  | "blue"
  | "green"
  | "yellow";

export type NBackPosition =
  | "top-left"
  | "top-centre"
  | "top-right"
  | "middle-left"
  | "centre"
  | "middle-right"
  | "bottom-left"
  | "bottom-centre"
  | "bottom-right";

export interface StroopConfig extends FixedDurationGameConfig {
  gameId: "stroop";
  colors: StroopColor[];
  incongruentProportion: number;
  responseMapping: Record<StroopColor, string>;
}

export interface NBackConfig extends FixedDurationGameConfig {
  gameId: "n-back";

  // Example: 2 means a 2-back task.
  nLevel: number;

  targetProportion: number;
  stimulusSet: NBackPosition[];

  feedbackCorrectMs: number;
  feedbackIncorrectMs: number;
}

export interface FlankerConfig extends FixedDurationGameConfig {
  gameId: "flanker";
  incongruentProportion: number;

  responseMapping: Record<ResponseKey, string>;
}

export interface GoNoGoConfig extends FixedDurationGameConfig {
  gameId: "go-no-go";

  // Typically approximately 0.75.
  goProportion: number;

  goStimulus: string;
  noGoStimulus: string;
}

// Discriminated union: gameId determines the config shape.
export type GameConfig =
  | StroopConfig
  | NBackConfig
  | FlankerConfig
  | GoNoGoConfig;

// ============================================================
// 4. Shared trial results
// ============================================================

export interface BaseTrialResult {
  trialIndex: number;

  // Measured from stimulus onset.
  reactionTimeMs: number | null;

  // Null indicates that no response was recorded.
  response: string | null;

  correctResponse: string | null;
  isCorrect: boolean;

  // Actual timestamps for the trial.
  stimulusOnsetMs: number;
  responseTimestampMs: number | null;
}

// ============================================================
// 5. Game-specific trial results
// ============================================================

export interface StroopTrialResult extends BaseTrialResult {
  gameId: "stroop";

  word: StroopColor;
  inkColor: StroopColor;

  congruency: "congruent" | "incongruent";
}

export interface NBackTrialResult extends BaseTrialResult {
  gameId: "n-back";

  stimulus: NBackPosition;
  comparisonStimulus: NBackPosition | null;
  isTarget: boolean;

  // Useful for distinguishing hits, misses,
  // false alarms and correct rejections.
  responseType:
    | "hit"
    | "miss"
    | "false-alarm"
    | "correct-rejection";
}

export interface FlankerTrialResult extends BaseTrialResult {
  gameId: "flanker";

  targetDirection: ResponseKey;
  flankerDirection: ResponseKey;

  congruency: "congruent" | "incongruent";
}

export interface GoNoGoTrialResult extends BaseTrialResult {
  gameId: "go-no-go";

  trialType: "go" | "no-go";

  errorType:
    | "commission"
    | "omission"
    | null;
}

// Each game returns its own trial data,
// while preserving a shared result structure.
export type TrialResult =
  | StroopTrialResult
  | NBackTrialResult
  | FlankerTrialResult
  | GoNoGoTrialResult;

// ============================================================
// 6. Session-level cognitive performance
// ============================================================

export interface SessionMetrics {
  totalTrials: number;
  correctTrials: number;
  incorrectTrials: number;

  // Percentage from 0 to 100.
  accuracy: number;

  // Calculated from valid responses.
  meanReactionTimeMs: number | null;

  // Optional task-specific computed measures.
  additionalMetrics?: Record<string, number | null>;
}

export type SessionQualityFlagCode =
  | "high_timeout_rate"
  | "low_correct_response_count"
  | "very_short_response"
  | "long_session_duration";

export interface SessionQualityFlag {
  code: SessionQualityFlagCode;
}

// ============================================================
// 7. Complete session result
// ============================================================

export interface SessionResult {
  sessionId: string;
  athleteId: string;

  gameId: GameId;
  config: GameConfig;

  status: GameStatus;

  startedAt: string;
  completedAt: string | null;

  metrics: SessionMetrics;
  trials: TrialResult[];
}
