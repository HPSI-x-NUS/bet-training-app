"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { defaultFlankerConfig } from "./config";
import { generateFlankerTrialBlock, type FlankerTrial } from "./logic";
import {
  createFlankerTrialResult,
  validateFlankerResults,
} from "./results";
import { calculateFlankerMetrics } from "./statistics";
import FlankerResults from "./FlankerResults";
import type {
  FlankerTrialResult,
  ResponseKey,
  SessionMetrics,
  SessionQualityFlag,
} from "../types";
import { submitFlankerSession } from "@/lib/flanker-sessions";

type Phase = "instructions" | "playing" | "results";
type Feedback = "correct" | "incorrect" | null;
type SaveStatus = "idle" | "saving" | "saved" | "error";

function formatCountdown(value: number) {
  const seconds = Math.ceil(value / 1_000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function getArrow(direction: ResponseKey) {
  return direction === "left" ? "←" : "→";
}

function getStimulus(trial: FlankerTrial) {
  return [
    trial.flankerDirection,
    trial.flankerDirection,
    trial.targetDirection,
    trial.flankerDirection,
    trial.flankerDirection,
  ];
}

export default function FlankerGame() {
  const [phase, setPhase] = useState<Phase>("instructions");
  const [trials, setTrials] = useState<FlankerTrial[]>([]);
  const [currentTrialIndex, setCurrentTrialIndex] = useState(0);
  const [metrics, setMetrics] = useState<SessionMetrics | null>(null);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [stimulusVisible, setStimulusVisible] = useState(false);
  const [responseEnabled, setResponseEnabled] = useState(false);
  const [timeRemainingMs, setTimeRemainingMs] = useState(
    defaultFlankerConfig.sessionDurationMs
  );
  const [score, setScore] = useState(0);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [qualityFlags, setQualityFlags] = useState<SessionQualityFlag[]>([]);

  const completedResults = useRef<FlankerTrialResult[]>([]);
  const trialStartMs = useRef(0);
  const sessionDeadlineMs = useRef<number | null>(null);
  const responseLocked = useRef(true);
  const timeoutTimer = useRef<number | null>(null);
  const advanceTimer = useRef<number | null>(null);
  const feedbackTimer = useRef<number | null>(null);
  const countdownTimer = useRef<number | null>(null);
  const sessionStartedAt = useRef<string | null>(null);
  const sessionCompletedAt = useRef<string | null>(null);
  const submissionKey = useRef<string | null>(null);
  const saving = useRef(false);
  const currentTrial = trials[currentTrialIndex];

  const clearTimers = useCallback(() => {
    [timeoutTimer, advanceTimer, feedbackTimer, countdownTimer].forEach(
      (timer) => {
        if (timer.current !== null) {
          window.clearTimeout(timer.current);
        }
        timer.current = null;
      }
    );
  }, []);

  const finishSession = useCallback((results: FlankerTrialResult[]) => {
    if (results.length === 0 || !validateFlankerResults(results)) {
      console.error("Flanker session contains invalid trial results.", results);
      return;
    }

    setMetrics(calculateFlankerMetrics(results));
    sessionCompletedAt.current ??= new Date().toISOString();
    setPhase("results");
  }, []);

  const saveCompletedSession = useCallback(async () => {
    if (
      !metrics ||
      !sessionStartedAt.current ||
      !sessionCompletedAt.current ||
      !submissionKey.current ||
      saving.current
    ) {
      return;
    }

    saving.current = true;
    setSaveStatus("saving");
    setSaveError(null);

    try {
      const saved = await submitFlankerSession({
        submissionKey: submissionKey.current,
        config: defaultFlankerConfig,
        startedAt: sessionStartedAt.current,
        completedAt: sessionCompletedAt.current,
        metrics,
        trials: completedResults.current,
        gamePoints: score,
      });
      setQualityFlags(saved.qualityFlags);
      setSaveStatus("saved");
    } catch (error) {
      setSaveError(
        error instanceof Error ? error.message : "Please try saving again."
      );
      setSaveStatus("error");
      saving.current = false;
    }
  }, [metrics, score]);

  useEffect(() => {
    if (phase === "results" && saveStatus === "idle") {
      void saveCompletedSession();
    }
  }, [phase, saveCompletedSession, saveStatus]);

  const resolveTrial = useCallback(
    (response: ResponseKey | null) => {
      if (!currentTrial || responseLocked.current || phase !== "playing") {
        return;
      }

      responseLocked.current = true;
      setResponseEnabled(false);
      if (timeoutTimer.current !== null) {
        window.clearTimeout(timeoutTimer.current);
        timeoutTimer.current = null;
      }

      const responseTimestampMs = response === null ? null : performance.now();
      const result = createFlankerTrialResult({
        trial: currentTrial,
        response,
        stimulusOnsetMs: trialStartMs.current,
        responseTimestampMs,
      });

      completedResults.current = [...completedResults.current, result];
      if (result.isCorrect) {
        setScore((previous) => previous + 10);
        setFeedback("correct");
        feedbackTimer.current = window.setTimeout(
          () => {
            setFeedback(null);
            setStimulusVisible(false);
          },
          300
        );
      } else if (response !== null) {
        setFeedback("incorrect");
        feedbackTimer.current = window.setTimeout(
          () => {
            setFeedback(null);
            setStimulusVisible(false);
          },
          400
        );
      } else {
        setStimulusVisible(false);
      }
    },
    [currentTrial, phase]
  );

  useEffect(() => {
    if (phase !== "playing" || !currentTrial) {
      return;
    }

    trialStartMs.current = performance.now();
    responseLocked.current = false;
    setResponseEnabled(true);
    setStimulusVisible(true);
    setFeedback(null);

    timeoutTimer.current = window.setTimeout(
      () => resolveTrial(null),
      defaultFlankerConfig.responseWindowMs
    );

    advanceTimer.current = window.setTimeout(() => {
      setStimulusVisible(false);
      setFeedback(null);

      if ((sessionDeadlineMs.current ?? 0) <= performance.now()) {
        finishSession(completedResults.current);
        return;
      }

      const nextTrialIndex = currentTrialIndex + 1;
      setTrials((previous) =>
        nextTrialIndex >= previous.length
          ? [
              ...previous,
              ...generateFlankerTrialBlock(
                defaultFlankerConfig,
                previous.length
              ),
            ]
          : previous
      );
      setCurrentTrialIndex(nextTrialIndex);
    }, defaultFlankerConfig.stimulusDurationMs + defaultFlankerConfig.interTrialIntervalMs);

    return () => {
      if (timeoutTimer.current !== null) {
        window.clearTimeout(timeoutTimer.current);
      }
      if (advanceTimer.current !== null) {
        window.clearTimeout(advanceTimer.current);
      }
    };
  }, [currentTrial, currentTrialIndex, finishSession, phase, resolveTrial]);

  useEffect(() => {
    if (phase !== "playing" || sessionDeadlineMs.current === null) {
      return;
    }

    countdownTimer.current = window.setInterval(() => {
      setTimeRemainingMs(
        Math.max(0, sessionDeadlineMs.current! - performance.now())
      );
    }, 100);

    return () => {
      if (countdownTimer.current !== null) {
        window.clearInterval(countdownTimer.current);
      }
    };
  }, [phase]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        resolveTrial("left");
      }
      if (event.key === "ArrowRight") {
        event.preventDefault();
        resolveTrial("right");
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [resolveTrial]);

  function startGame() {
    clearTimers();
    const firstBlock = generateFlankerTrialBlock(defaultFlankerConfig, 0);

    setTrials(firstBlock);
    setCurrentTrialIndex(0);
    completedResults.current = [];
    setMetrics(null);
    setFeedback(null);
    setStimulusVisible(false);
    setResponseEnabled(false);
    setScore(0);
    setSaveStatus("idle");
    setSaveError(null);
    setQualityFlags([]);
    saving.current = false;
    sessionStartedAt.current = new Date().toISOString();
    sessionCompletedAt.current = null;
    submissionKey.current = crypto.randomUUID();
    sessionDeadlineMs.current =
      performance.now() + defaultFlankerConfig.sessionDurationMs;
    setTimeRemainingMs(defaultFlankerConfig.sessionDurationMs);
    setPhase("playing");
  }

  if (phase === "results" && metrics) {
    return (
      <main className="mx-auto max-w-2xl p-6 md:p-10">
        <FlankerResults
          metrics={metrics}
          score={score}
          saveStatus={saveStatus}
          saveError={saveError}
          qualityFlags={qualityFlags}
          onRetrySave={() => {
            if (saveStatus === "error") {
              void saveCompletedSession();
            }
          }}
          onPlayAgain={startGame}
        />
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-2xl p-6 md:p-10">
      {phase === "instructions" ? (
        <section className="space-y-6 rounded-2xl border bg-white p-6 shadow-sm">
          <div>
            <p className="font-semibold text-blue-600">SELECTIVE ATTENTION</p>
            <h1 className="mt-2 text-3xl font-bold text-slate-900">
              Flanker Task
            </h1>
            <p className="mt-2 text-slate-600">
              For 3 minutes, respond to the direction of the centre arrow and
              ignore the arrows around it.
            </p>
          </div>
          <ul className="space-y-2 text-sm text-slate-700">
            <li>• Use the Left and Right arrow keys or on-screen buttons.</li>
            <li>• Correct responses flash green; incorrect responses flash red.</li>
            <li>• Your scientific performance measures remain separate from Session Score.</li>
          </ul>
          <button
            type="button"
            onClick={startGame}
            className="w-full rounded-xl bg-blue-600 px-6 py-3 font-semibold text-white hover:bg-blue-700"
          >
            Start 3-minute session
          </button>
        </section>
      ) : (
        <section className="space-y-6">
          <div className="flex items-end justify-between">
            <div>
              <p className="font-semibold text-blue-600">TIMED FLANKER</p>
              <h1 className="text-3xl font-bold text-slate-900">
                {formatCountdown(timeRemainingMs)}
              </h1>
            </div>
            <p className="text-sm text-slate-500">
              Trial {currentTrialIndex + 1}
            </p>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-slate-200">
            <div
              className="h-full bg-blue-600"
              style={{
                width: `${((defaultFlankerConfig.sessionDurationMs - timeRemainingMs) / defaultFlankerConfig.sessionDurationMs) * 100}%`,
              }}
            />
          </div>
          <p className="text-center text-sm text-slate-600">
            Which way does the centre arrow point?
          </p>
          <div
            aria-live="polite"
            aria-label="Flanker arrow stimulus"
            className={`flex min-h-36 items-center justify-center gap-1 rounded-2xl border p-6 transition-colors ${
              feedback === "correct"
                ? "border-green-300 bg-green-50 text-green-600"
                : feedback === "incorrect"
                  ? "border-red-300 bg-red-50 text-red-600"
                  : "border-slate-200 bg-white text-blue-600"
            }`}
          >
            {currentTrial && stimulusVisible
              ? getStimulus(currentTrial).map((direction, index) => (
                  <span
                    key={`${currentTrial.trialIndex}-${index}`}
                    className="text-5xl font-semibold"
                  >
                    {getArrow(direction)}
                  </span>
                ))
              : <span className="text-5xl font-semibold text-slate-300" aria-label="Focus point">+</span>}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => resolveTrial("left")}
              disabled={!responseEnabled}
              className="rounded-xl border-2 border-blue-600 bg-white px-6 py-4 text-lg font-bold text-blue-700 hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              ← Left
            </button>
            <button
              type="button"
              onClick={() => resolveTrial("right")}
              disabled={!responseEnabled}
              className="rounded-xl border-2 border-blue-600 bg-white px-6 py-4 text-lg font-bold text-blue-700 hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Right →
            </button>
          </div>
          <p className="text-center text-sm text-slate-500">
            Respond to the centre arrow, not the surrounding arrows.
          </p>
        </section>
      )}
    </main>
  );
}
