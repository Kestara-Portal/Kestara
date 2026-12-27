-- =============================================================================
-- Kestara: E06-R / Submit Jawaban Asesmen Kompetensi Pencari Kerja
-- Migration: 20261218120000_e06_r_assessment_attempts
--
-- Mendukung penyimpanan jawaban dan perhitungan skor di sisi basis data:
--   * public.assessment_attempts: riwayat pengerjaan & skor terhitung server.
--   * public.assessment_answers: jawaban per butir soal per percobaan.
--   * Penulisan dilakukan hanya lewat RPC `submit_assessment_attempt` agar
--     pencari kerja tidak dapat memalsukan skor, status lulus, atau user_id.
--   * Keamanan kunci jawaban: kolom `is_correct` dan `points_earned` pada
--     `assessment_answers` tidak diberikan hak SELECT ke `authenticated`.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. public.assessment_attempts
-- -----------------------------------------------------------------------------
create table if not exists public.assessment_attempts (
  id              uuid primary key default gen_random_uuid(),
  assessment_id   uuid not null references public.assessments (id) on delete restrict,
  user_id         uuid not null references public.users (id) on delete restrict,
  earned_points   integer not null check (earned_points >= 0),
  total_points    integer not null check (total_points > 0),
  score           integer not null check (score between 0 and 100),
  passed          boolean not null,
  answered_count  integer not null check (answered_count >= 1),
  total_questions integer not null check (total_questions >= 1),
  submitted_at    timestamptz not null default now(),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

comment on table public.assessment_attempts is
  'Hasil pengiriman jawaban asesmen kompetensi pencari kerja. Dihitung dan disimpan melalui RPC tervalidasi.';

create index if not exists assessment_attempts_user_assessment_idx
  on public.assessment_attempts (user_id, assessment_id, submitted_at desc);
create index if not exists assessment_attempts_assessment_idx
  on public.assessment_attempts (assessment_id, submitted_at desc);

drop trigger if exists assessment_attempts_set_updated_at on public.assessment_attempts;
create trigger assessment_attempts_set_updated_at
before update on public.assessment_attempts
for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 2. public.assessment_answers
-- -----------------------------------------------------------------------------
create table if not exists public.assessment_answers (
  id                 uuid primary key default gen_random_uuid(),
  attempt_id         uuid not null references public.assessment_attempts (id) on delete cascade,
  question_id        uuid not null references public.assessment_questions (id) on delete restrict,
  selected_option_id uuid not null references public.assessment_options (id) on delete restrict,
  is_correct         boolean not null,
  points_earned      integer not null check (points_earned >= 0),
  created_at         timestamptz not null default now(),
  constraint assessment_answers_attempt_question_unique unique (attempt_id, question_id)
);

comment on table public.assessment_answers is
  'Jawaban per soal pada setiap percobaan asesmen. Kolom kunci is_correct tidak pernah dibuka untuk SELECT klien.';

create index if not exists assessment_answers_attempt_idx
  on public.assessment_answers (attempt_id);

-- -----------------------------------------------------------------------------
-- 3. Row Level Security & Privileges
-- -----------------------------------------------------------------------------
alter table public.assessment_attempts enable row level security;
alter table public.assessment_answers enable row level security;

drop policy if exists assessment_attempts_select_own on public.assessment_attempts;
create policy assessment_attempts_select_own on public.assessment_attempts
  for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists assessment_answers_select_own on public.assessment_answers;
create policy assessment_answers_select_own on public.assessment_answers
  for select to authenticated
  using (
    public.is_admin()
    or exists (
      select 1
      from public.assessment_attempts a
      where a.id = attempt_id
        and a.user_id = auth.uid()
    )
  );

revoke all on public.assessment_attempts from anon, authenticated;
revoke all on public.assessment_answers from anon, authenticated;

grant select (
  id,
  assessment_id,
  user_id,
  earned_points,
  total_points,
  score,
  passed,
  answered_count,
  total_questions,
  submitted_at,
  created_at,
  updated_at
) on public.assessment_attempts to authenticated;

-- Kandidat hanya boleh membaca id pilihan yang dipilih, bukan is_correct/points_earned.
grant select (
  id,
  attempt_id,
  question_id,
  selected_option_id,
  created_at
) on public.assessment_answers to authenticated;

-- -----------------------------------------------------------------------------
-- 4. Atomic Submission RPC
-- -----------------------------------------------------------------------------
create or replace function public.submit_assessment_attempt(
  p_assessment_id uuid,
  p_answers jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
set row_security = on
as $$
declare
  v_actor_id uuid;
  v_assessment record;
  v_attempt_id uuid;
  v_total_questions integer := 0;
  v_total_points integer := 0;
  v_earned_points integer := 0;
  v_answered_count integer := 0;
  v_score integer := 0;
  v_passed boolean := false;
  v_submitted_at timestamptz := now();
  v_answer jsonb;
  v_question_id uuid;
  v_option_id uuid;
  v_q_points integer;
  v_opt_correct boolean;
  v_seen_questions uuid[] := array[]::uuid[];
begin
  v_actor_id := auth.uid();
  if v_actor_id is null then
    raise exception 'unauthenticated' using errcode = '42501';
  end if;
  if not public.is_active_account() then
    raise exception 'inactive account' using errcode = '42501';
  end if;
  if public.current_app_role() is distinct from 'jobseeker' then
    raise exception 'only jobseekers can submit assessments' using errcode = '42501';
  end if;
  if p_assessment_id is null then
    raise exception 'assessment not found' using errcode = 'P0002';
  end if;

  select a.id, a.passing_score
  into v_assessment
  from public.assessments a
  where a.id = p_assessment_id
    and a.status = 'published';

  if not found then
    raise exception 'assessment not available' using errcode = 'P0002';
  end if;

  select count(*)::integer, coalesce(sum(q.points), 0)::integer
  into v_total_questions, v_total_points
  from public.assessment_questions q
  where q.assessment_id = v_assessment.id;

  if v_total_questions < 1 or v_total_points < 1 then
    raise exception 'assessment has no questions' using errcode = 'P0002';
  end if;

  if p_answers is null or pg_catalog.jsonb_typeof(p_answers) <> 'array' then
    raise exception 'answers must be a json array' using errcode = '22023';
  end if;

  insert into public.assessment_attempts (
    assessment_id,
    user_id,
    earned_points,
    total_points,
    score,
    passed,
    answered_count,
    total_questions,
    submitted_at
  )
  values (
    v_assessment.id,
    v_actor_id,
    0,
    v_total_points,
    0,
    false,
    v_total_questions,
    v_total_questions,
    v_submitted_at
  )
  returning id into v_attempt_id;

  for v_answer in select * from pg_catalog.jsonb_array_elements(p_answers) loop
    if pg_catalog.jsonb_typeof(v_answer) <> 'object' then
      raise exception 'invalid answer item' using errcode = '22023';
    end if;

    begin
      v_question_id := nullif(v_answer ->> 'questionId', '')::uuid;
      v_option_id := nullif(v_answer ->> 'selectedOptionId', '')::uuid;
    exception when invalid_text_representation then
      raise exception 'invalid question or option id' using errcode = '22023';
    end;

    if v_question_id is null or v_option_id is null then
      raise exception 'questionId and selectedOptionId are required' using errcode = '22023';
    end if;

    if v_question_id = any(v_seen_questions) then
      raise exception 'duplicate answer for question' using errcode = '22023';
    end if;
    v_seen_questions := array_append(v_seen_questions, v_question_id);

    select q.points, o.is_correct
    into v_q_points, v_opt_correct
    from public.assessment_questions q
    join public.assessment_options o on o.question_id = q.id
    where q.id = v_question_id
      and q.assessment_id = v_assessment.id
      and o.id = v_option_id;

    if not found then
      raise exception 'question or option does not belong to assessment' using errcode = '22023';
    end if;

    v_answered_count := v_answered_count + 1;
    if v_opt_correct then
      v_earned_points := v_earned_points + v_q_points;
    end if;

    insert into public.assessment_answers (
      attempt_id,
      question_id,
      selected_option_id,
      is_correct,
      points_earned
    )
    values (
      v_attempt_id,
      v_question_id,
      v_option_id,
      v_opt_correct,
      case when v_opt_correct then v_q_points else 0 end
    );
  end loop;

  if v_answered_count <> v_total_questions then
    raise exception 'all questions must be answered' using errcode = '22023';
  end if;

  v_score := pg_catalog.round((v_earned_points::numeric / v_total_points::numeric) * 100)::integer;
  v_passed := v_score >= v_assessment.passing_score;

  update public.assessment_attempts
  set
    earned_points = v_earned_points,
    score = v_score,
    passed = v_passed,
    answered_count = v_answered_count,
    submitted_at = v_submitted_at
  where id = v_attempt_id;

  return pg_catalog.jsonb_build_object(
    'attemptId', v_attempt_id,
    'assessmentId', v_assessment.id,
    'earnedPoints', v_earned_points,
    'totalPoints', v_total_points,
    'score', v_score,
    'passed', v_passed,
    'passingScore', v_assessment.passing_score,
    'answeredCount', v_answered_count,
    'totalQuestions', v_total_questions,
    'submittedAt', v_submitted_at
  );
end;
$$;

comment on function public.submit_assessment_attempt(uuid, jsonb) is
  'Menyimpan jawaban pencari kerja dan menghitung skor akhir asesmen secara atomik di database.';

revoke all on function public.submit_assessment_attempt(uuid, jsonb) from public, anon;
grant execute on function public.submit_assessment_attempt(uuid, jsonb) to authenticated;
