"use client";

import type { ReactNode } from "react";
import { Timer } from "lucide-react";

import type { CognitiveHistorySession } from "@/cognitive-history/types";
import type {
  FlankerSessionHistoryItem,
  GoNoGoSessionHistoryItem,
  NBackSessionHistoryItem,
  StroopSessionHistoryItem,
} from "@/lib/cognitive-session-history";
import {
  getStroopProtocolLabel,
  getTimedProtocolDurationLabel,
  isTimedStroopProtocol,
} from "@/lib/stroop-session-history-formatters";
import type {
  CardMetric,
  TaskMetric,
} from "@/components/athlete/task-progress-framework";

const formatNumber = (value: number | null, digits = 1) =>
  value === null ? "N/A" : value.toFixed(digits);

const formatMilliseconds = (value: number | null) =>
  value === null ? "N/A" : `${Math.round(value)} ms`;

/**
 * Strategy for presenting one task in the shared Progress framework.
 * It contains task science only; filters, graphs, quality notes and session
 * cards remain centralised in TaskProgressFramework.
 */
export interface TaskProgressDescriptor {
  gameId: "stroop" | "n-back" | "flanker" | "go-no-go";
  label: string;
  trendProtocolLabel: string;
  trendMetrics: TaskMetric<CognitiveHistorySession>[];
  cardMetrics: CardMetric<CognitiveHistorySession>[];
  getSessionProtocolLabel: (session: CognitiveHistorySession) => string;
  isTrendEligible?: (session: CognitiveHistorySession) => boolean;
  renderSessionContext?: (session: CognitiveHistorySession) => ReactNode;
  footer?: ReactNode;
}

function asStroopSession(session: CognitiveHistorySession) {
  return session as StroopSessionHistoryItem;
}

function asNBackSession(session: CognitiveHistorySession) {
  return session as NBackSessionHistoryItem;
}

function asFlankerSession(session: CognitiveHistorySession) {
  return session as FlankerSessionHistoryItem;
}

function asGoNoGoSession(session: CognitiveHistorySession) {
  return session as GoNoGoSessionHistoryItem;
}

function StroopContext({ session }: { session: StroopSessionHistoryItem }) {
  const protocolLabel = getStroopProtocolLabel(session.configVersion);
  const durationLabel = getTimedProtocolDurationLabel(
    session.configVersion,
    session.config
  );

  return (
    <section
      className="mt-5 rounded-xl bg-slate-50 p-4"
      aria-label="Session context"
    >
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
        Session context
      </p>
      <div className="mt-3 grid gap-4 sm:grid-cols-2">
        <div>
          <p className="text-xs font-medium uppercase text-slate-500">
            Protocol
          </p>
          <p className="mt-1 font-bold">{protocolLabel}</p>
        </div>
        {durationLabel && (
          <div>
            <p className="text-xs font-medium uppercase text-slate-500">
              Session duration
            </p>
            <p className="mt-1 font-bold">{durationLabel}</p>
          </div>
        )}
        {isTimedStroopProtocol(session.configVersion) && (
          <div>
            <p className="text-xs font-medium uppercase text-slate-500">
              Completed trials
            </p>
            <p className="mt-1 font-bold">{session.totalTrials ?? "N/A"}</p>
          </div>
        )}
      </div>
    </section>
  );
}

const stroopDescriptor: TaskProgressDescriptor = {
  gameId: "stroop",
  label: "Stroop",
  trendProtocolLabel: "3-minute timed Stroop",
  isTrendEligible: (session) =>
    asStroopSession(session).configVersion === "2.0.0",
  getSessionProtocolLabel: (session) =>
    getStroopProtocolLabel(asStroopSession(session).configVersion),
  renderSessionContext: (session) => (
    <StroopContext session={asStroopSession(session)} />
  ),
  trendMetrics: [
    {
      id: "accuracy",
      label: "Accuracy",
      value: (session) => asStroopSession(session).accuracy,
      format: (value) => `${value.toFixed(1)}%`,
      favourable: "higher",
    },
    {
      id: "meanReactionTimeMs",
      label: "Average RT",
      value: (session) => asStroopSession(session).meanReactionTimeMs,
      format: (value) => `${Math.round(value)} ms`,
      favourable: "lower",
    },
    {
      id: "stroopInterferenceMs",
      label: "Stroop interference",
      value: (session) => asStroopSession(session).stroopInterferenceMs,
      format: (value) => `${Math.round(value)} ms`,
      favourable: "lower",
    },
  ],
  cardMetrics: [
    {
      label: "Accuracy",
      value: (session) => `${formatNumber(asStroopSession(session).accuracy)}%`,
    },
    {
      label: "Average RT",
      value: (session) =>
        formatMilliseconds(asStroopSession(session).meanReactionTimeMs),
    },
    {
      label: "Correct",
      value: (session) => {
        const stroop = asStroopSession(session);
        return stroop.correctTrials !== null && stroop.totalTrials !== null
          ? `${stroop.correctTrials} / ${stroop.totalTrials}`
          : "N/A";
      },
    },
    {
      label: "Timeouts",
      value: (session) => String(asStroopSession(session).timeoutTrials ?? "N/A"),
    },
  ],
  footer: (
    <div className="flex gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
      <Timer className="h-5 w-5 shrink-0 text-purple-600" />
      <p>
        Reaction-time values are approximate browser-based measurements.
        Stroop interference is the average correct incongruent reaction time
        minus the average correct congruent reaction time.
      </p>
    </div>
  ),
};

const nBackDescriptor: TaskProgressDescriptor = {
  gameId: "n-back",
  label: "N-Back",
  trendProtocolLabel: "3-minute timed 2-back",
  getSessionProtocolLabel: () => "3-minute timed 2-back",
  trendMetrics: [
    {
      id: "accuracy",
      label: "Accuracy",
      value: (session) => asNBackSession(session).accuracy,
      format: (value) => `${value.toFixed(1)}%`,
      favourable: "higher",
    },
    {
      id: "dPrime",
      label: "d-prime",
      value: (session) => asNBackSession(session).dPrime,
      format: (value) => value.toFixed(2),
      favourable: "higher",
    },
    {
      id: "falseAlarmRate",
      label: "False-alarm rate",
      value: (session) => asNBackSession(session).falseAlarmRate,
      format: (value) => `${(value * 100).toFixed(1)}%`,
      favourable: "lower",
    },
  ],
  cardMetrics: [
    {
      label: "Accuracy",
      value: (session) => `${formatNumber(asNBackSession(session).accuracy)}%`,
    },
    {
      label: "Hits",
      value: (session) => {
        const nBack = asNBackSession(session);
        return `${nBack.hits ?? "N/A"} / ${nBack.targetTrials ?? "N/A"}`;
      },
    },
    {
      label: "False alarms",
      value: (session) => String(asNBackSession(session).falseAlarms ?? "N/A"),
    },
    {
      label: "d-prime",
      value: (session) => formatNumber(asNBackSession(session).dPrime, 2),
    },
  ],
};

const flankerDescriptor: TaskProgressDescriptor = {
  gameId: "flanker",
  label: "Flanker",
  trendProtocolLabel: "3-minute timed Flanker",
  getSessionProtocolLabel: () => "3-minute timed Flanker",
  trendMetrics: [
    {
      id: "accuracy",
      label: "Accuracy",
      value: (session) => asFlankerSession(session).accuracy,
      format: (value) => `${value.toFixed(1)}%`,
      favourable: "higher",
    },
    {
      id: "meanReactionTimeMs",
      label: "Average RT",
      value: (session) => asFlankerSession(session).meanReactionTimeMs,
      format: (value) => `${Math.round(value)} ms`,
      favourable: "lower",
    },
    {
      id: "flankerInterferenceMs",
      label: "Flanker interference",
      value: (session) => asFlankerSession(session).flankerInterferenceMs,
      format: (value) => `${Math.round(value)} ms`,
      favourable: "lower",
    },
  ],
  cardMetrics: [
    {
      label: "Accuracy",
      value: (session) => `${formatNumber(asFlankerSession(session).accuracy)}%`,
    },
    {
      label: "Average RT",
      value: (session) =>
        formatMilliseconds(asFlankerSession(session).meanReactionTimeMs),
    },
    {
      label: "Congruent accuracy",
      value: (session) =>
        `${formatNumber(asFlankerSession(session).congruentAccuracy)}%`,
    },
    {
      label: "Incongruent accuracy",
      value: (session) =>
        `${formatNumber(asFlankerSession(session).incongruentAccuracy)}%`,
    },
  ],
};

const goNoGoDescriptor: TaskProgressDescriptor = {
  gameId: "go-no-go",
  label: "Go/No-Go",
  trendProtocolLabel: "4-minute timed Go/No-Go",
  getSessionProtocolLabel: () => "4-minute timed Go/No-Go",
  trendMetrics: [
    {
      id: "accuracy",
      label: "Accuracy",
      value: (session) => asGoNoGoSession(session).accuracy,
      format: (value) => `${value.toFixed(1)}%`,
      favourable: "higher",
    },
    {
      id: "meanReactionTimeMs",
      label: "Average Go RT",
      value: (session) => asGoNoGoSession(session).meanReactionTimeMs,
      format: (value) => `${Math.round(value)} ms`,
      favourable: "lower",
    },
    {
      id: "commissionErrorRate",
      label: "Commission-error rate",
      value: (session) => asGoNoGoSession(session).commissionErrorRate,
      format: (value) => `${value.toFixed(1)}%`,
      favourable: "lower",
    },
  ],
  cardMetrics: [
    {
      label: "Accuracy",
      value: (session) => `${formatNumber(asGoNoGoSession(session).accuracy)}%`,
    },
    {
      label: "Average Go RT",
      value: (session) => formatMilliseconds(asGoNoGoSession(session).meanReactionTimeMs),
    },
    {
      label: "Commission errors",
      value: (session) => String(asGoNoGoSession(session).commissionErrors ?? "N/A"),
    },
    {
      label: "Omission errors",
      value: (session) => String(asGoNoGoSession(session).omissionErrors ?? "N/A"),
    },
  ],
};

export const taskProgressDescriptors = [
  stroopDescriptor,
  nBackDescriptor,
  flankerDescriptor,
  goNoGoDescriptor,
] as const;

export function getTaskProgressDescriptor(gameId: string) {
  return taskProgressDescriptors.find(
    (descriptor) => descriptor.gameId === gameId
  );
}
