-- Adds the audited v1.0.0 three-minute visual-arrow Flanker protocol.
-- The database derives stored cognitive metrics from raw submitted trials.

create or replace function public.submit_flanker_session(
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
  trial_index_value integer;
  expected_trial_index integer := 0;
  trial_count integer;
  correct_count integer := 0;
  incorrect_count integer := 0;
  timeout_count integer := 0;
  very_short_response_count integer := 0;
  congruent_count integer := 0;
  incongruent_count integer := 0;
  congruent_correct_count integer := 0;
  incongruent_correct_count integer := 0;
  correct_reaction_time_sum double precision := 0;
  congruent_reaction_time_sum double precision := 0;
  incongruent_reaction_time_sum double precision := 0;
  correct_reaction_time_count integer := 0;
  congruent_reaction_time_count integer := 0;
  incongruent_reaction_time_count integer := 0;
  block_congruent_left integer := 0;
  block_congruent_right integer := 0;
  block_incongruent_left integer := 0;
  block_incongruent_right integer := 0;
  accuracy_value double precision;
  mean_reaction_time_value double precision;
  congruent_accuracy_value double precision;
  incongruent_accuracy_value double precision;
  mean_congruent_reaction_time_value double precision;
  mean_incongruent_reaction_time_value double precision;
  flanker_interference_value double precision;
  canonical_metrics jsonb;
  quality_flags_value jsonb := '[]'::jsonb;
begin
  if current_athlete_id is null then
    raise exception 'You must be signed in to save a training session.';
  end if;

  if not exists (
    select 1 from public.profiles
    where id = current_athlete_id and role = 'athlete'
  ) then
    raise exception 'Only athlete accounts can save training sessions.';
  end if;

  if jsonb_typeof(p_session) <> 'object' or jsonb_typeof(p_trials) <> 'array' then
    raise exception 'A valid Flanker session payload is required.';
  end if;

  if nullif(p_session ->> 'submissionKey', '') is not null then
    submission_key_value := (p_session ->> 'submissionKey')::uuid;
    select id into saved_session_id
    from public.cognitive_game_sessions
    where athlete_id = current_athlete_id
      and submission_key = submission_key_value;

    if saved_session_id is not null then
      return saved_session_id;
    end if;
  end if;

  if p_session ->> 'status' <> 'completed'
    or p_session -> 'config' ->> 'gameId' <> 'flanker' then
    raise exception 'A completed Flanker session is required.';
  end if;

  if coalesce(p_session -> 'config' ->> 'configVersion', '') <> '1.0.0'
    or coalesce(p_session -> 'config' ->> 'sessionMode', '') <> 'fixed-duration'
    or coalesce(p_session -> 'config' ->> 'sessionDurationMs', '') <> '180000'
    or coalesce(p_session -> 'config' ->> 'stimulusDurationMs', '') <> '2000'
    or coalesce(p_session -> 'config' ->> 'responseWindowMs', '') <> '2000'
    or coalesce(p_session -> 'config' ->> 'interTrialIntervalMs', '') <> '500'
    or coalesce(p_session -> 'config' ->> 'incongruentProportion', '') <> '0.5'
    or coalesce(p_session -> 'config' -> 'responseMapping' ->> 'left', '') <> 'ArrowLeft'
    or coalesce(p_session -> 'config' -> 'responseMapping' ->> 'right', '') <> 'ArrowRight' then
    raise exception 'Unsupported Flanker protocol configuration.';
  end if;

  if p_session ->> 'startedAt' is null
    or p_session ->> 'completedAt' is null
    or jsonb_typeof(p_session -> 'metrics') <> 'object' then
    raise exception 'Flanker timestamps and metrics are required.';
  end if;

  if coalesce(p_session ->> 'gamePoints', '') !~ '^[0-9]+$' then
    raise exception 'Game points must be a non-negative whole number.';
  end if;

  session_started_at := (p_session ->> 'startedAt')::timestamptz;
  session_completed_at := (p_session ->> 'completedAt')::timestamptz;
  session_duration_ms := extract(epoch from (session_completed_at - session_started_at)) * 1000;
  session_game_points := (p_session ->> 'gamePoints')::integer;

  if session_duration_ms < 175000 then
    raise exception 'The timed Flanker session ended too early.';
  end if;

  trial_count := jsonb_array_length(p_trials);
  if trial_count < 1 or trial_count > 100 then
    raise exception 'The Flanker trial count is invalid.';
  end if;

  for trial in select value from jsonb_array_elements(p_trials) loop
    if trial ->> 'gameId' <> 'flanker'
      or jsonb_typeof(trial -> 'trialIndex') <> 'number'
      or (trial ->> 'trialIndex')::integer <> expected_trial_index then
      raise exception 'Flanker trial indices must be sequential.';
    end if;

    trial_index_value := expected_trial_index;
    expected_trial_index := expected_trial_index + 1;

    if coalesce(trial ->> 'targetDirection', '') not in ('left', 'right')
      or coalesce(trial ->> 'flankerDirection', '') not in ('left', 'right')
      or coalesce(trial ->> 'correctResponse', '') not in ('left', 'right')
      or jsonb_typeof(trial -> 'isCorrect') <> 'boolean'
      or jsonb_typeof(trial -> 'stimulusOnsetMs') <> 'number' then
      raise exception 'A trial contains invalid Flanker result data.';
    end if;

    if trial ->> 'correctResponse' <> trial ->> 'targetDirection' then
      raise exception 'A Flanker correct response must match its centre arrow.';
    end if;

    if ((trial ->> 'targetDirection' = trial ->> 'flankerDirection')
      <> (trial ->> 'congruency' = 'congruent'))
      or coalesce(trial ->> 'congruency', '') not in ('congruent', 'incongruent') then
      raise exception 'A Flanker trial congruency value is invalid.';
    end if;

    if trial ->> 'response' is null then
      if trial ->> 'reactionTimeMs' is not null
        or trial ->> 'responseTimestampMs' is not null
        or (trial ->> 'isCorrect')::boolean then
        raise exception 'Unanswered Flanker trials must be incorrect without response timing.';
      end if;
      timeout_count := timeout_count + 1;
      incorrect_count := incorrect_count + 1;
    else
      if coalesce(trial ->> 'response', '') not in ('left', 'right')
        or jsonb_typeof(trial -> 'reactionTimeMs') <> 'number'
        or jsonb_typeof(trial -> 'responseTimestampMs') <> 'number'
        or (trial ->> 'reactionTimeMs')::double precision < 0
        or (trial ->> 'reactionTimeMs')::double precision >= 2000 then
        raise exception 'Answered Flanker trials require valid response timing.';
      end if;

      if abs(
        ((trial ->> 'responseTimestampMs')::double precision
          - (trial ->> 'stimulusOnsetMs')::double precision)
        - (trial ->> 'reactionTimeMs')::double precision
      ) > 0.001 then
        raise exception 'A Flanker reaction time must match its timestamps.';
      end if;

      if (trial ->> 'isCorrect')::boolean
        <> (trial ->> 'response' = trial ->> 'correctResponse') then
        raise exception 'A Flanker correctness value must match its response.';
      end if;

      if (trial ->> 'reactionTimeMs')::double precision < 100 then
        very_short_response_count := very_short_response_count + 1;
      end if;

      if (trial ->> 'isCorrect')::boolean then
        correct_count := correct_count + 1;
        correct_reaction_time_count := correct_reaction_time_count + 1;
        correct_reaction_time_sum := correct_reaction_time_sum
          + (trial ->> 'reactionTimeMs')::double precision;
      else
        incorrect_count := incorrect_count + 1;
      end if;
    end if;

    if trial ->> 'congruency' = 'congruent' then
      congruent_count := congruent_count + 1;
      if trial ->> 'targetDirection' = 'left' then
        block_congruent_left := block_congruent_left + 1;
      else
        block_congruent_right := block_congruent_right + 1;
      end if;

      if (trial ->> 'isCorrect')::boolean then
        congruent_correct_count := congruent_correct_count + 1;
        congruent_reaction_time_count := congruent_reaction_time_count + 1;
        congruent_reaction_time_sum := congruent_reaction_time_sum
          + (trial ->> 'reactionTimeMs')::double precision;
      end if;
    else
      incongruent_count := incongruent_count + 1;
      if trial ->> 'targetDirection' = 'left' then
        block_incongruent_left := block_incongruent_left + 1;
      else
        block_incongruent_right := block_incongruent_right + 1;
      end if;

      if (trial ->> 'isCorrect')::boolean then
        incongruent_correct_count := incongruent_correct_count + 1;
        incongruent_reaction_time_count := incongruent_reaction_time_count + 1;
        incongruent_reaction_time_sum := incongruent_reaction_time_sum
          + (trial ->> 'reactionTimeMs')::double precision;
      end if;
    end if;

    if (trial_index_value + 1) % 8 = 0 then
      if block_congruent_left <> 2
        or block_congruent_right <> 2
        or block_incongruent_left <> 2
        or block_incongruent_right <> 2 then
        raise exception 'Each complete Flanker block must contain balanced conditions.';
      end if;

      block_congruent_left := 0;
      block_congruent_right := 0;
      block_incongruent_left := 0;
      block_incongruent_right := 0;
    end if;
  end loop;

  accuracy_value := correct_count::double precision / trial_count * 100;
  mean_reaction_time_value := case when correct_reaction_time_count = 0 then null else correct_reaction_time_sum / correct_reaction_time_count end;
  congruent_accuracy_value := case when congruent_count = 0 then null else congruent_correct_count::double precision / congruent_count * 100 end;
  incongruent_accuracy_value := case when incongruent_count = 0 then null else incongruent_correct_count::double precision / incongruent_count * 100 end;
  mean_congruent_reaction_time_value := case when congruent_reaction_time_count = 0 then null else congruent_reaction_time_sum / congruent_reaction_time_count end;
  mean_incongruent_reaction_time_value := case when incongruent_reaction_time_count = 0 then null else incongruent_reaction_time_sum / incongruent_reaction_time_count end;
  flanker_interference_value := case when mean_congruent_reaction_time_value is null or mean_incongruent_reaction_time_value is null then null else mean_incongruent_reaction_time_value - mean_congruent_reaction_time_value end;

  if session_game_points <> correct_count * 10 then
    raise exception 'Flanker Session Score does not agree with submitted trials.';
  end if;

  canonical_metrics := jsonb_build_object(
    'totalTrials', trial_count,
    'correctTrials', correct_count,
    'incorrectTrials', incorrect_count,
    'accuracy', accuracy_value,
    'meanReactionTimeMs', mean_reaction_time_value,
    'additionalMetrics', jsonb_build_object(
      'timeoutTrials', timeout_count,
      'congruentTrials', congruent_count,
      'incongruentTrials', incongruent_count,
      'congruentAccuracy', congruent_accuracy_value,
      'incongruentAccuracy', incongruent_accuracy_value,
      'meanCongruentRT', mean_congruent_reaction_time_value,
      'meanIncongruentRT', mean_incongruent_reaction_time_value,
      'flankerInterferenceMs', flanker_interference_value
    )
  );

  if timeout_count * 5 >= trial_count then
    quality_flags_value := quality_flags_value || jsonb_build_array(
      jsonb_build_object('code', 'high_timeout_rate', 'timeoutTrials', timeout_count, 'totalTrials', trial_count)
    );
  end if;
  if correct_count < 5 then
    quality_flags_value := quality_flags_value || jsonb_build_array(
      jsonb_build_object('code', 'low_correct_response_count', 'correctTrials', correct_count)
    );
  end if;
  if very_short_response_count > 0 then
    quality_flags_value := quality_flags_value || jsonb_build_array(
      jsonb_build_object('code', 'very_short_response', 'trialCount', very_short_response_count, 'thresholdMs', 100)
    );
  end if;
  if session_duration_ms > 185000 then
    quality_flags_value := quality_flags_value || jsonb_build_array(
      jsonb_build_object('code', 'long_session_duration', 'durationMs', round(session_duration_ms)::integer, 'thresholdMs', 185000)
    );
  end if;

  insert into public.cognitive_game_sessions (
    id, athlete_id, submission_key, game_id, config_version, config, status,
    started_at, completed_at, metrics, game_points, quality_flags
  ) values (
    new_session_id, current_athlete_id, submission_key_value, 'flanker', '1.0.0',
    p_session -> 'config', 'completed', session_started_at, session_completed_at,
    canonical_metrics, session_game_points, quality_flags_value
  ) on conflict (athlete_id, submission_key) where submission_key is not null
    do nothing returning id into saved_session_id;

  if saved_session_id is null then
    select id into saved_session_id
    from public.cognitive_game_sessions
    where athlete_id = current_athlete_id and submission_key = submission_key_value;

    if saved_session_id is null then
      raise exception 'Unable to save this Flanker session.';
    end if;

    return saved_session_id;
  end if;

  insert into public.cognitive_game_trials (
    session_id, trial_index, condition, stimulus, selected_response,
    correct_response, is_correct, reaction_time_ms, stimulus_onset_ms,
    response_timestamp_ms
  )
  select
    saved_session_id,
    (value ->> 'trialIndex')::integer,
    value ->> 'congruency',
    jsonb_build_object(
      'targetDirection', value ->> 'targetDirection',
      'flankerDirection', value ->> 'flankerDirection'
    ),
    value ->> 'response',
    value ->> 'correctResponse',
    (value ->> 'isCorrect')::boolean,
    case when value ->> 'reactionTimeMs' is null then null else (value ->> 'reactionTimeMs')::double precision end,
    (value ->> 'stimulusOnsetMs')::double precision,
    case when value ->> 'responseTimestampMs' is null then null else (value ->> 'responseTimestampMs')::double precision end
  from jsonb_array_elements(p_trials);

  return saved_session_id;
end;
$function$;
