import { createClient } from "@/lib/supabase/client";
import type {
  GoNoGoConfig,
  GoNoGoTrialResult,
  SessionMetrics,
  SessionQualityFlag,
  SessionQualityFlagCode,
} from "@/games/types";

interface SubmitGoNoGoSessionParams {
  submissionKey: string;
  config: GoNoGoConfig;
  startedAt: string;
  completedAt: string;
  metrics: SessionMetrics;
  trials: GoNoGoTrialResult[];
  gamePoints: number;
}

function isQualityFlagCode(value: unknown): value is SessionQualityFlagCode {
  return value === "high_timeout_rate" || value === "low_correct_response_count" || value === "very_short_response" || value === "long_session_duration";
}

function parseQualityFlags(value: unknown): SessionQualityFlag[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((flag) => {
    const code = typeof flag === "object" && flag !== null ? (flag as { code?: unknown }).code : null;
    return isQualityFlagCode(code) ? [{ code }] : [];
  });
}

export async function submitGoNoGoSession({
  submissionKey, config, startedAt, completedAt, metrics, trials, gamePoints,
}: SubmitGoNoGoSessionParams): Promise<{ sessionId: string; qualityFlags: SessionQualityFlag[] }> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("submit_go_no_go_session", {
    p_session: { submissionKey, status: "completed", config, startedAt, completedAt, metrics, gamePoints },
    p_trials: trials,
  });

  if (error) throw new Error(`Unable to save this Go/No-Go session: ${error.message}`);
  if (typeof data !== "string") throw new Error("The saved Go/No-Go session did not return a session ID.");

  const { data: session, error: sessionError } = await supabase
    .from("cognitive_game_sessions")
    .select("quality_flags")
    .eq("id", data)
    .maybeSingle();
  if (sessionError) console.warn("The session saved, but its quality flags could not be loaded:", sessionError);

  return { sessionId: data, qualityFlags: parseQualityFlags(session?.quality_flags) };
}
