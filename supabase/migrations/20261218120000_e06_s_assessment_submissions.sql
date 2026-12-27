-- =============================================================================
-- Kestara: E06-S Pengiriman & Penilaian Asesmen Kompetensi
-- Migration: 20261218120000_e06_s_assessment_submissions
-- =============================================================================

-- 1. public.assessment_submissions
create table if not exists public.assessment_submissions (
  id            uuid primary key default gen_random_uuid(),
  assessment_id uuid not null references public.assessments (id) on delete cascade,
  user_id       uuid not null references public.users (id) on delete cascade,
  total_points  integer not null check (total_points > 0),
  earned_points integer not null check (earned_points >= 0 and earned_points <= total_points),
  score         integer not null check (score between 0 and 100),
  passed        boolean not null,
  submitted_at  timestamptz not null default now()
);

create index if not exists assessment_submissions_user_idx
  on public.assessment_submissions (user_id, submitted_at desc);
create index if not exists assessment_submissions_assessment_idx
  on public.assessment_submissions (assessment_id, submitted_at desc);

-- 2. public.assessment_answers
create table if not exists public.assessment_answers (
  id                 uuid primary key default gen_random_uuid(),
  submission_id      uuid not null references public.assessment_submissions (id) on delete cascade,
  question_id        uuid not null references public.assessment_questions (id) on delete cascade,
  selected_option_id uuid not null references public.assessment_options (id) on delete cascade,
  is_correct         boolean not null,
  points_earned      integer not null check (points_earned >= 0),
  created_at         timestamptz not null default now(),
  unique (submission_id, question_id)
);

create index if not exists assessment_answers_submission_idx
  on public.assessment_answers (submission_id);

-- 3. RLS & Grants
alter table public.assessment_submissions enable row level security;
alter table public.assessment_answers enable row level security;

revoke all on public.assessment_submissions from anon, authenticated;
revoke all on public.assessment_answers from anon, authenticated;

grant select on public.assessment_submissions to authenticated;
grant select on public.assessment_answers to authenticated;

drop policy if exists assessment_submissions_select_own_or_admin on public.assessment_submissions;
create policy assessment_submissions_select_own_or_admin
on public.assessment_submissions
for select
to authenticated
using (user_id = auth.uid() or public.is_admin());

drop policy if exists assessment_answers_select_own_or_admin on public.assessment_answers;
create policy assessment_answers_select_own_or_admin
on public.assessment_answers
for select
to authenticated
using (
  public.is_admin()
  or exists (
    select 1
    from public.assessment_submissions s
    where s.id = submission_id
      and s.user_id = auth.uid()
  )
);

-- 4. RPC submit_assessment (hitung skor atomik di server)
create or replace function public.submit_assessment(
  p_assessment_id uuid,
  p_answers jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor_id      uuid;
  v_passing_score integer;
  v_status        text;
  v_total_points  integer := 0;
  v_earned_points integer := 0;
  v_score         integer := 0;
  v_passed        boolean := false;
  v_q_count       integer := 0;
  v_answered      integer := 0;
  v_submission_id uuid;
  v_item          jsonb;
  v_question_id   uuid;
  v_option_id     uuid;
  v_q_points      integer;
  v_is_correct    boolean;
  v_pts_earned    integer;
begin
  v_actor_id := auth.uid();
  if v_actor_id is null then
    raise exception 'unauthenticated' using errcode = '42501';
  end if;
  if not public.is_active_account() then
    raise exception 'inactive account' using errcode = '42501';
  end if;

  select a.passing_score, a.status
  into v_passing_score, v_status
  from public.assessments a
  where a.id = p_assessment_id;

  if v_status is null then
    raise exception 'assessment not found' using errcode = 'P0002';
  end if;
  if v_status <> 'published' then
    raise exception 'assessment is not published' using errcode = '22023';
  end if;

  if p_answers is null or pg_catalog.jsonb_typeof(p_answers) <> 'array' then
    raise exception 'answers must be a json array' using errcode = '22023';
  end if;

  select pg_catalog.count(*), coalesce(pg_catalog.sum(q.points), 0)
  into v_q_count, v_total_points
  from public.assessment_questions q
  where q.assessment_id = p_assessment_id;

  if v_q_count = 0 or v_total_points <= 0 then
    raise exception 'assessment has no questions' using errcode = '22023';
  end if;

  v_answered := pg_catalog.jsonb_array_length(p_answers);
  if v_answered <> v_q_count then
    raise exception 'all questions must be answered' using errcode = '22023';
  end if;

  insert into public.assessment_submissions (
    assessment_id,
    user_id,
    total_points,
    earned_points,
    score,
    passed
  )
  values (
    p_assessment_id,
    v_actor_id,
    v_total_points,
    0,
    0,
    false
  )
  returning id into v_submission_id;

  for v_item in select * from pg_catalog.jsonb_array_elements(p_answers) loop
    v_question_id := nullif(v_item ->> 'questionId', '')::uuid;
    v_option_id   := nullif(v_item ->> 'optionId', '')::uuid;

    if v_question_id is null or v_option_id is null then
      raise exception 'invalid answer item' using errcode = '22023';
    end if;

    select q.points, o.is_correct
    into v_q_points, v_is_correct
    from public.assessment_questions q
    join public.assessment_options o
      on o.question_id = q.id
     and o.id = v_option_id
    where q.id = v_question_id
      and q.assessment_id = p_assessment_id;

    if v_q_points is null then
      raise exception 'question or option does not belong to assessment' using errcode = '22023';
    end if;

    v_pts_earned := case when v_is_correct then v_q_points else 0 end;
    v_earned_points := v_earned_points + v_pts_earned;

    insert into public.assessment_answers (
      submission_id,
      question_id,
      selected_option_id,
      is_correct,
      points_earned
    )
    values (
      v_submission_id,
      v_question_id,
      v_option_id,
      v_is_correct,
      v_pts_earned
    );
  end loop;

  v_score := pg_catalog.round((v_earned_points::numeric / v_total_points::numeric) * 100)::integer;
  v_passed := v_score >= v_passing_score;

  update public.assessment_submissions
  set earned_points = v_earned_points,
      score = v_score,
      passed = v_passed
  where id = v_submission_id;

  return pg_catalog.jsonb_build_object(
    'submissionId', v_submission_id,
    'earnedPoints', v_earned_points,
    'totalPoints', v_total_points,
    'score', v_score,
    'passed', v_passed
  );
end;
$$;

revoke all on function public.submit_assessment(uuid, jsonb) from public, anon;
grant execute on function public.submit_assessment(uuid, jsonb) to authenticated;