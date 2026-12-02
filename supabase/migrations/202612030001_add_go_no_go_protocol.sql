-- Adds the audited v1.0.0 four-minute timed Go/No-Go protocol.
-- Metrics are derived from raw trial records, not trusted from the browser.

create or replace function public.submit_go_no_go_session(
  p_session jsonb,
  p_trials jsonb
)
returns uuid
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  current_athlete_id uuid := auth.uid();
  new_session_id uuid := gen_random_uuid();
  saved_session_id uuid;
  submission_key_value uuid;
  session_started_at timestamptz;
  session_completed_at timestamptz;
  session_duration_ms double precision;
  session_game_points integer;
  trial jsonb;
  expected_trial_index integer := 0;
  trial_count integer;
  correct_count integer := 0;
  incorrect_count integer := 0;
  go_count integer := 0;
  no_go_count integer := 0;
  correct_go_count integer := 0;
  commission_count integer := 0;
  omission_count integer := 0;
  very_short_response_count integer := 0;
  correct_go_reaction_time_sum double precision := 0;
  block_go_count integer := 0;
  block_no_go_count integer := 0;
  accuracy_value double precision;
  mean_reaction_time_value double precision;
  commission_error_rate_value double precision;
  omission_error_rate_value double precision;
  canonical_metrics jsonb;
  quality_flags_value jsonb := '[]'::jsonb;
begin
  if current_athlete_id is null then
    raise exception 'You must be signed in to save a training session.';
  end if;
  if not exists (select 1 from public.profiles where id = current_athlete_id and role = 'athlete') then
    raise exception 'Only athlete accounts can save training sessions.';
  end if;
  if jsonb_typeof(p_session) <> 'object' or jsonb_typeof(p_trials) <> 'array' then
    raise exception 'A valid Go/No-Go session payload is required.';
  end if;

  if nullif(p_session ->> 'submissionKey', '') is not null then
    submission_key_value := (p_session ->> 'submissionKey')::uuid;
    select id into saved_session_id from public.cognitive_game_sessions
    where athlete_id = current_athlete_id and submission_key = submission_key_value;
    if saved_session_id is not null then return saved_session_id; end if;
  end if;

  if p_session ->> 'status' <> 'completed' or p_session -> 'config' ->> 'gameId' <> 'go-no-go' then
    raise exception 'A completed Go/No-Go session is required.';
  end if;
  if coalesce(p_session -> 'config' ->> 'configVersion', '') <> '1.0.0'
    or coalesce(p_session -> 'config' ->> 'sessionMode', '') <> 'fixed-duration'
    or coalesce(p_session -> 'config' ->> 'sessionDurationMs', '') <> '240000'
    or coalesce(p_session -> 'config' ->> 'stimulusDurationMs', '') <> '2000'
    or coalesce(p_session -> 'config' ->> 'responseWindowMs', '') <> '2000'
    or coalesce(p_session -> 'config' ->> 'interTrialIntervalMs', '') <> '500'
    or coalesce(p_session -> 'config' ->> 'goProportion', '') <> '0.75'
    or coalesce(p_session -> 'config' ->> 'goStimulus', '') <> 'green-circle'
    or coalesce(p_session -> 'config' ->> 'noGoStimulus', '') <> 'red-circle' then
    raise exception 'Unsupported Go/No-Go protocol configuration.';
  end if;
  if p_session ->> 'startedAt' is null or p_session ->> 'completedAt' is null or jsonb_typeof(p_session -> 'metrics') <> 'object' then
    raise exception 'Go/No-Go timestamps and metrics are required.';
  end if;
  if coalesce(p_session ->> 'gamePoints', '') !~ '^[0-9]+$' then
    raise exception 'Game points must be a non-negative whole number.';
  end if;

  session_started_at := (p_session ->> 'startedAt')::timestamptz;
  session_completed_at := (p_session ->> 'completedAt')::timestamptz;
  session_duration_ms := extract(epoch from (session_completed_at - session_started_at)) * 1000;
  session_game_points := (p_session ->> 'gamePoints')::integer;
  if session_duration_ms < 235000 then raise exception 'The timed Go/No-Go session ended too early.'; end if;

  trial_count := jsonb_array_length(p_trials);
  if trial_count < 1 or trial_count > 110 then raise exception 'The Go/No-Go trial count is invalid.'; end if;

  for trial in select value from jsonb_array_elements(p_trials) loop
    if trial ->> 'gameId' <> 'go-no-go'
      or jsonb_typeof(trial -> 'trialIndex') <> 'number'
      or (trial ->> 'trialIndex')::integer <> expected_trial_index then
      raise exception 'Go/No-Go trial indices must be sequential.';
    end if;
    expected_trial_index := expected_trial_index + 1;

    if coalesce(trial ->> 'trialType', '') not in ('go', 'no-go')
      or jsonb_typeof(trial -> 'isCorrect') <> 'boolean'
      or jsonb_typeof(trial -> 'stimulusOnsetMs') <> 'number' then
      raise exception 'A trial contains invalid Go/No-Go result data.';
    end if;

    if trial ->> 'trialType' = 'go' then
      if trial ->> 'correctResponse' <> 'respond' then raise exception 'Go trials require a response.'; end if;
      go_count := go_count + 1; block_go_count := block_go_count + 1;
    else
      if trial ->> 'correctResponse' is not null then raise exception 'No-Go trials require no response.'; end if;
      no_go_count := no_go_count + 1; block_no_go_count := block_no_go_count + 1;
    end if;

    if trial ->> 'response' is null then
      if trial ->> 'reactionTimeMs' is not null or trial ->> 'responseTimestampMs' is not null then
        raise exception 'Unanswered Go/No-Go trials cannot include response timing.';
      end if;
      if trial ->> 'trialType' = 'go' then
        if trial ->> 'errorType' <> 'omission' or (trial ->> 'isCorrect')::boolean then raise exception 'Missed Go trials must be omissions.'; end if;
        omission_count := omission_count + 1; incorrect_count := incorrect_count + 1;
      else
        if trial ->> 'errorType' is not null or not (trial ->> 'isCorrect')::boolean then raise exception 'Withheld No-Go trials must be correct.'; end if;
        correct_count := correct_count + 1;
      end if;
    else
      if trial ->> 'response' <> 'respond'
        or jsonb_typeof(trial -> 'reactionTimeMs') <> 'number'
        or jsonb_typeof(trial -> 'responseTimestampMs') <> 'number'
        or (trial ->> 'reactionTimeMs')::double precision < 0
        or (trial ->> 'reactionTimeMs')::double precision >= 2000
        or abs(((trial ->> 'responseTimestampMs')::double precision - (trial ->> 'stimulusOnsetMs')::double precision) - (trial ->> 'reactionTimeMs')::double precision) > 0.001 then
        raise exception 'Answered Go/No-Go trials require valid response timing.';
      end if;
      if (trial ->> 'reactionTimeMs')::double precision < 100 then very_short_response_count := very_short_response_count + 1; end if;
      if trial ->> 'trialType' = 'go' then
        if trial ->> 'errorType' is not null or not (trial ->> 'isCorrect')::boolean then raise exception 'Answered Go trials must be correct.'; end if;
        correct_count := correct_count + 1; correct_go_count := correct_go_count + 1;
        correct_go_reaction_time_sum := correct_go_reaction_time_sum + (trial ->> 'reactionTimeMs')::double precision;
      else
        if trial ->> 'errorType' <> 'commission' or (trial ->> 'isCorrect')::boolean then raise exception 'Answered No-Go trials must be commissions.'; end if;
        commission_count := commission_count + 1; incorrect_count := incorrect_count + 1;
      end if;
    end if;

    if expected_trial_index % 8 = 0 then
      if block_go_count <> 6 or block_no_go_count <> 2 then raise exception 'Each complete Go/No-Go block must contain six Go and two No-Go trials.'; end if;
      block_go_count := 0; block_no_go_count := 0;
    end if;
  end loop;

  accuracy_value := correct_count::double precision / trial_count * 100;
  mean_reaction_time_value := case when correct_go_count = 0 then null else correct_go_reaction_time_sum / correct_go_count end;
  commission_error_rate_value := case when no_go_count = 0 then null else commission_count::double precision / no_go_count * 100 end;
  omission_error_rate_value := case when go_count = 0 then null else omission_count::double precision / go_count * 100 end;
  if session_game_points <> correct_count * 10 then raise exception 'Go/No-Go Session Score does not agree with submitted trials.'; end if;

  canonical_metrics := jsonb_build_object(
    'totalTrials', trial_count, 'correctTrials', correct_count, 'incorrectTrials', incorrect_count,
    'accuracy', accuracy_value, 'meanReactionTimeMs', mean_reaction_time_value,
    'additionalMetrics', jsonb_build_object(
      'goTrials', go_count, 'noGoTrials', no_go_count, 'correctGoResponses', correct_go_count,
      'correctNoGoWithholds', no_go_count - commission_count, 'commissionErrors', commission_count,
      'omissionErrors', omission_count, 'commissionErrorRate', commission_error_rate_value,
      'omissionErrorRate', omission_error_rate_value
    )
  );
  if omission_count * 5 >= go_count then quality_flags_value := quality_flags_value || jsonb_build_array(jsonb_build_object('code', 'high_timeout_rate', 'omissionTrials', omission_count, 'goTrials', go_count)); end if;
  if correct_go_count < 5 then quality_flags_value := quality_flags_value || jsonb_build_array(jsonb_build_object('code', 'low_correct_response_count', 'correctGoResponses', correct_go_count)); end if;
  if very_short_response_count > 0 then quality_flags_value := quality_flags_value || jsonb_build_array(jsonb_build_object('code', 'very_short_response', 'trialCount', very_short_response_count, 'thresholdMs', 100)); end if;
  if session_duration_ms > 245000 then quality_flags_value := quality_flags_value || jsonb_build_array(jsonb_build_object('code', 'long_session_duration', 'durationMs', round(session_duration_ms)::integer, 'thresholdMs', 245000)); end if;

  insert into public.cognitive_game_sessions (id, athlete_id, submission_key, game_id, config_version, config, status, started_at, completed_at, metrics, game_points, quality_flags)
  values (new_session_id, current_athlete_id, submission_key_value, 'go-no-go', '1.0.0', p_session -> 'config', 'completed', session_started_at, session_completed_at, canonical_metrics, session_game_points, quality_flags_value)
  on conflict (athlete_id, submission_key) where submission_key is not null do nothing returning id into saved_session_id;
  if saved_session_id is null then
    select id into saved_session_id from public.cognitive_game_sessions where athlete_id = current_athlete_id and submission_key = submission_key_value;
    if saved_session_id is null then raise exception 'Unable to save this Go/No-Go session.'; end if;
    return saved_session_id;
  end if;

  insert into public.cognitive_game_trials (session_id, trial_index, condition, stimulus, selected_response, correct_response, is_correct, reaction_time_ms, stimulus_onset_ms, response_timestamp_ms)
  select saved_session_id, (value ->> 'trialIndex')::integer, value ->> 'trialType', jsonb_build_object('stimulus', case when value ->> 'trialType' = 'go' then 'green-circle' else 'red-circle' end), value ->> 'response', value ->> 'correctResponse', (value ->> 'isCorrect')::boolean, case when value ->> 'reactionTimeMs' is null then null else (value ->> 'reactionTimeMs')::double precision end, (value ->> 'stimulusOnsetMs')::double precision, case when value ->> 'responseTimestampMs' is null then null else (value ->> 'responseTimestampMs')::double precision end from jsonb_array_elements(p_trials);
  return saved_session_id;
end;
$function$;
