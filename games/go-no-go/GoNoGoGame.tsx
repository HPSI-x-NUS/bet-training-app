"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { defaultGoNoGoConfig } from "./config";
import { generateGoNoGoTrialBlock, type GoNoGoTrial } from "./logic";
import { createGoNoGoTrialResult, validateGoNoGoResults } from "./results";
import { calculateGoNoGoMetrics } from "./statistics";
import GoNoGoResults from "./GoNoGoResults";
import type { GoNoGoTrialResult, SessionMetrics, SessionQualityFlag } from "../types";
import { submitGoNoGoSession } from "@/lib/go-no-go-sessions";

type Phase = "instructions" | "playing" | "results";
type Feedback = "correct" | "incorrect" | null;
type SaveStatus = "idle" | "saving" | "saved" | "error";

function formatCountdown(value: number) {
  const seconds = Math.ceil(value / 1_000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

export default function GoNoGoGame() {
  const [phase, setPhase] = useState<Phase>("instructions");
  const [trials, setTrials] = useState<GoNoGoTrial[]>([]);
  const [currentTrialIndex, setCurrentTrialIndex] = useState(0);
  const [metrics, setMetrics] = useState<SessionMetrics | null>(null);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [stimulusVisible, setStimulusVisible] = useState(false);
  const [responseEnabled, setResponseEnabled] = useState(false);
  const [timeRemainingMs, setTimeRemainingMs] = useState(
    defaultGoNoGoConfig.sessionDurationMs
  );
  const [score, setScore] = useState(0);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [qualityFlags, setQualityFlags] = useState<SessionQualityFlag[]>([]);

  const completedResults = useRef<GoNoGoTrialResult[]>([]);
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

  const finishSession = useCallback((results: GoNoGoTrialResult[]) => {
    if (results.length === 0 || !validateGoNoGoResults(results)) {
      console.error("Go/No-Go session contains invalid trial results.", results);
      return;
    }

    setMetrics(calculateGoNoGoMetrics(results));
    sessionCompletedAt.current ??= new Date().toISOString();
    setPhase("results");
  }, []);

  const saveCompletedSession = useCallback(async () => {
    if (!metrics || !sessionStartedAt.current || !sessionCompletedAt.current || !submissionKey.current || saving.current) return;
    saving.current = true;
    setSaveStatus("saving");
    setSaveError(null);
    try {
      const saved = await submitGoNoGoSession({
        submissionKey: submissionKey.current,
        config: defaultGoNoGoConfig,
        startedAt: sessionStartedAt.current,
        completedAt: sessionCompletedAt.current,
        metrics,
        trials: completedResults.current,
        gamePoints: score,
      });
      setQualityFlags(saved.qualityFlags);
      setSaveStatus("saved");
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "Please try saving again.");
      setSaveStatus("error");
      saving.current = false;
    }
  }, [metrics, score]);

  useEffect(() => {
    if (phase === "results" && saveStatus === "idle") void saveCompletedSession();
  }, [phase, saveCompletedSession, saveStatus]);

  const resolveTrial = useCallback(
    (response: "respond" | null) => {
      if (!currentTrial || responseLocked.current || phase !== "playing") {
        return;
      }

      responseLocked.current = true;
      setResponseEnabled(false);
      if (timeoutTimer.current !== null) {
        window.clearTimeout(timeoutTimer.current);
        timeoutTimer.current = null;
      }

      const responseTimestampMs = response === "respond" ? performance.now() : null;
      const result = createGoNoGoTrialResult({
        trial: currentTrial,
        response,
        stimulusOnsetMs: trialStartMs.current,
        responseTimestampMs,
      });

      completedResults.current = [...completedResults.current, result];
      if (result.isCorrect) {
        setScore((previous) => previous + 10);
      }

      // A correct No-Go withholding remains neutral; no green feedback is shown.
      if (result.trialType === "go" && result.isCorrect) {
        setFeedback("correct");
        feedbackTimer.current = window.setTimeout(() => {
          setFeedback(null);
          setStimulusVisible(false);
        }, 300);
      } else if (!result.isCorrect && response !== null) {
        setFeedback("incorrect");
        feedbackTimer.current = window.setTimeout(() => {
          setFeedback(null);
          setStimulusVisible(false);
        }, 400);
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
      defaultGoNoGoConfig.responseWindowMs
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
              ...generateGoNoGoTrialBlock(
                defaultGoNoGoConfig,
                previous.length
              ),
            ]
          : previous
      );
      setCurrentTrialIndex(nextTrialIndex);
    }, defaultGoNoGoConfig.stimulusDurationMs + defaultGoNoGoConfig.interTrialIntervalMs);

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
      if (event.code === "Space" || event.code === "Enter") {
        event.preventDefault();
        resolveTrial("respond");
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [resolveTrial]);

  function startGame() {
    clearTimers();
    const firstBlock = generateGoNoGoTrialBlock(defaultGoNoGoConfig, 0);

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
      performance.now() + defaultGoNoGoConfig.sessionDurationMs;
    setTimeRemainingMs(defaultGoNoGoConfig.sessionDurationMs);
    setPhase("playing");
  }

  if (phase === "results" && metrics) {
    return (
      <main className="mx-auto max-w-2xl p-6 md:p-10">
        <GoNoGoResults
          metrics={metrics}
          score={score}
          saveStatus={saveStatus}
          saveError={saveError}
          qualityFlags={qualityFlags}
          onRetrySave={() => { if (saveStatus === "error") void saveCompletedSession(); }}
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
            <p className="font-semibold text-blue-600">RESPONSE INHIBITION</p>
            <h1 className="mt-2 text-3xl font-bold text-slate-900">Go/No-Go</h1>
            <p className="mt-2 text-slate-600">
              For 4 minutes, respond to the green circle and withhold your
              response when the red circle appears.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-green-100 bg-green-50 p-4 text-center">
              <span className="mx-auto block h-12 w-12 rounded-full bg-green-500" />
              <p className="mt-3 font-semibold text-slate-900">Green circle: Go</p>
              <p className="mt-1 text-sm text-slate-600">Tap, press Space, or press Enter.</p>
            </div>
            <div className="rounded-xl border border-red-100 bg-red-50 p-4 text-center">
              <span className="mx-auto block h-12 w-12 rounded-full bg-red-500" />
              <p className="mt-3 font-semibold text-slate-900">Red circle: No-Go</p>
              <p className="mt-1 text-sm text-slate-600">Do not respond.</p>
            </div>
          </div>
          <ul className="space-y-2 text-sm text-slate-700">
            <li>• Filled circles appear more often than outlined circles.</li>
            <li>• Correct Go responses flash green; incorrect responses flash red.</li>
            <li>• Correct No-Go withholding remains neutral.</li>
          </ul>
          <button
            type="button"
            onClick={startGame}
            className="w-full rounded-xl bg-blue-600 px-6 py-3 font-semibold text-white hover:bg-blue-700"
          >
            Start 4-minute session
          </button>
        </section>
      ) : (
        <section className="space-y-6">
          <div className="flex items-end justify-between">
            <div>
              <p className="font-semibold text-blue-600">TIMED GO/NO-GO</p>
              <h1 className="text-3xl font-bold text-slate-900">
                {formatCountdown(timeRemainingMs)}
              </h1>
            </div>
            <p className="text-sm text-slate-500">Trial {currentTrialIndex + 1}</p>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-slate-200">
            <div
              className="h-full bg-blue-600"
              style={{
                width: `${((defaultGoNoGoConfig.sessionDurationMs - timeRemainingMs) / defaultGoNoGoConfig.sessionDurationMs) * 100}%`,
              }}
            />
          </div>
          <p className="text-center text-sm text-slate-600">
            Respond only to the green circle.
          </p>
          <div
            aria-live="polite"
            aria-label="Go or No-Go stimulus"
            className={`flex min-h-48 items-center justify-center rounded-2xl border p-6 transition-colors ${
              feedback === "correct"
                ? "border-green-300 bg-green-50"
                : feedback === "incorrect"
                  ? "border-red-300 bg-red-50"
                  : "border-slate-200 bg-white"
            }`}
          >
            {currentTrial && stimulusVisible ? (
              <span
                aria-label={currentTrial.trialType === "go" ? "Go" : "No-Go"}
                className={`block h-24 w-24 rounded-full transition-colors ${
                  feedback === "correct"
                    ? "bg-green-500"
                    : feedback === "incorrect"
                      ? "border-8 border-red-500"
                  : currentTrial.trialType === "go"
                        ? "bg-green-500"
                        : "bg-red-500"
                }`}
              />
            ) : (
              <span
                aria-label="Prepare for the next stimulus"
                className="block h-24 w-24 rounded-full border-4 border-slate-300 bg-white"
              />
            )}
          </div>
          <button
            type="button"
            onClick={() => resolveTrial("respond")}
            disabled={!responseEnabled}
            className="w-full rounded-xl border-2 border-blue-600 bg-white px-6 py-4 text-lg font-bold text-blue-700 hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Respond
          </button>
          <p className="text-center text-sm text-slate-500">
            Tap Respond, press Space, or press Enter for a green circle.
          </p>
        </section>
      )}
    </main>
  );
}
