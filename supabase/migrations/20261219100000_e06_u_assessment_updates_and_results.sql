-- =============================================================================
-- Kestara: E06-U Kelola Tes Keterampilan (Skill Assessment) - Update
-- Migration: 20261219100000_e06_u_assessment_updates_and_results
--
-- Mendukung E06-U:
--   * Administrator memperbarui deskripsi tes keterampilan beserta informasi
--     metadata/status tes agar tetap mutakhir (`update_assessment_details`).
--   * Sistem mencatat & memperbarui skor serta sertifikat hasil asesmen pencari
--     kerja secara tepercaya di server/database (`submit_assessment_attempt`,
--     `recalculate_assessment_results`, `update_assessment_certificate_status`)
--     agar rekap hasil evaluasi tercatat akurat.
--   * Keamanan kunci jawaban tetap terjaga:
--     `get_published_assessment_for_candidate` tidak pernah mengembalikan
--     `is_correct` maupun `explanation` ke klien pencari kerja.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. public.assessment_attempts
-- -----------------------------------------------------------------------------
create table if not exists public.assessment_attempts (
  id                     uuid primary key default gen_random_uuid(),
  assessment_id          uuid not null references public.assessments (id) on delete restrict,
  user_id                uuid not null references public.users (id) on delete restrict,
  status                 text not null default 'in_progress'
                           check (status in ('in_progress', 'completed')),
  earned_points          integer not null default 0
                           check (earned_points >= 0),
  max_points             integer not null default 0
                           check (max_points >= 0),
  score                  integer
                           check (score is null or score between 0 and 100),
  passed                 boolean not null default false,
  passing_score_snapshot integer not null
                           check (passing_score_snapshot between 0 and 100),
  started_at             timestamptz not null default now(),
  completed_at           timestamptz,
  evaluated_at           timestamptz,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);

comment on table public.assessment_attempts is
  'Percobaan dan rekap skor hasil asesmen pencari kerja. Nilai dihitung dan diperbarui hanya oleh RPC tepercaya.';

create index if not exists assessment_attempts_user_assessment_idx
  on public.assessment_attempts (user_id, assessment_id, created_at desc);
create index if not exists assessment_attempts_assessment_status_idx
  on public.assessment_attempts (assessment_id, status, evaluated_at desc);
create index if not exists assessment_attempts_status_completed_idx
  on public.assessment_attempts (status, completed_at desc);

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
  selected_option_id uuid references public.assessment_options (id) on delete restrict,
  is_correct         boolean not null default false,
  points_awarded     integer not null default 0
                       check (points_awarded >= 0),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  constraint assessment_answers_attempt_question_unique unique (attempt_id, question_id)
);

comment on table public.assessment_answers is
  'Jawaban per butir soal pada satu percobaan asesmen beserta skor evaluasi per soal.';

create index if not exists assessment_answers_attempt_idx
  on public.assessment_answers (attempt_id);
create index if not exists assessment_answers_question_idx
  on public.assessment_answers (question_id);

drop trigger if exists assessment_answers_set_updated_at on public.assessment_answers;
create trigger assessment_answers_set_updated_at
before update on public.assessment_answers
for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 3. public.assessment_certificates
-- -----------------------------------------------------------------------------
create table if not exists public.assessment_certificates (
  id                        uuid primary key default gen_random_uuid(),
  attempt_id                uuid not null unique references public.assessment_attempts (id) on delete restrict,
  assessment_id             uuid not null references public.assessments (id) on delete restrict,
  user_id                   uuid not null references public.users (id) on delete restrict,
  certificate_number        text not null unique
                              check (pg_catalog.char_length(pg_catalog.btrim(certificate_number)) between 6 and 64),
  assessment_title_snapshot text not null
                              check (pg_catalog.char_length(pg_catalog.btrim(assessment_title_snapshot)) between 3 and 150),
  skill_tag_snapshot        text
                              check (skill_tag_snapshot is null or pg_catalog.char_length(pg_catalog.btrim(skill_tag_snapshot)) between 1 and 60),
  score_snapshot            integer not null
                              check (score_snapshot between 0 and 100),
  status                    text not null default 'active'
                              check (status in ('active', 'revoked')),
  issued_at                 timestamptz not null default now(),
  revoked_at                timestamptz,
  revoked_reason            text
                              check (revoked_reason is null or pg_catalog.char_length(pg_catalog.btrim(revoked_reason)) between 1 and 500),
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now()
);

comment on table public.assessment_certificates is
  'Sertifikat hasil asesmen kompetensi yang diterbitkan atau diperbarui sistem saat kandidat lulus atau dievaluasi ulang.';

create index if not exists assessment_certificates_user_status_idx
  on public.assessment_certificates (user_id, status, issued_at desc);
create index if not exists assessment_certificates_assessment_status_idx
  on public.assessment_certificates (assessment_id, status);

drop trigger if exists assessment_certificates_set_updated_at on public.assessment_certificates;
create trigger assessment_certificates_set_updated_at
before update on public.assessment_certificates
for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 4. Row Level Security & Privileges
-- -----------------------------------------------------------------------------
alter table public.assessment_attempts enable row level security;
alter table public.assessment_answers enable row level security;
alter table public.assessment_certificates enable row level security;

drop policy if exists assessment_attempts_select_own on public.assessment_attempts;
create policy assessment_attempts_select_own on public.assessment_attempts
  for select to authenticated
  using (user_id = auth.uid());

drop policy if exists assessment_attempts_select_admin on public.assessment_attempts;
create policy assessment_attempts_select_admin on public.assessment_attempts
  for select to authenticated
  using (public.is_admin());

drop policy if exists assessment_answers_select_own_completed on public.assessment_answers;
create policy assessment_answers_select_own_completed on public.assessment_answers
  for select to authenticated
  using (
    exists (
      select 1
      from public.assessment_attempts a
      where a.id = attempt_id
        and a.user_id = auth.uid()
        and a.status = 'completed'
    )
  );

drop policy if exists assessment_answers_select_admin on public.assessment_answers;
create policy assessment_answers_select_admin on public.assessment_answers
  for select to authenticated
  using (public.is_admin());

drop policy if exists assessment_certificates_select_own on public.assessment_certificates;
create policy assessment_certificates_select_own on public.assessment_certificates
  for select to authenticated
  using (user_id = auth.uid());

drop policy if exists assessment_certificates_select_admin on public.assessment_certificates;
create policy assessment_certificates_select_admin on public.assessment_certificates
  for select to authenticated
  using (public.is_admin());

revoke all on public.assessment_attempts from anon, authenticated;
revoke all on public.assessment_answers from anon, authenticated;
revoke all on public.assessment_certificates from anon, authenticated;

grant select (
  id,
  assessment_id,
  user_id,
  status,
  earned_points,
  max_points,
  score,
  passed,
  passing_score_snapshot,
  started_at,
  completed_at,
  evaluated_at,
  created_at,
  updated_at
) on public.assessment_attempts to authenticated;

grant select (
  id,
  attempt_id,
  question_id,
  selected_option_id,
  is_correct,
  points_awarded,
  created_at,
  updated_at
) on public.assessment_answers to authenticated;

grant select (
  id,
  attempt_id,
  assessment_id,
  user_id,
  certificate_number,
  assessment_title_snapshot,
  skill_tag_snapshot,
  score_snapshot,
  status,
  issued_at,
  revoked_at,
  revoked_reason,
  created_at,
  updated_at
) on public.assessment_certificates to authenticated;

-- -----------------------------------------------------------------------------
-- 5. Internal Certificate Sync Helper (Server/RPC Only)
-- -----------------------------------------------------------------------------
create or replace function public.sync_assessment_certificate_for_attempt(p_attempt_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
set row_security = on
as $$
declare
  v_attempt record;
  v_assessment record;
  v_cert_id uuid;
  v_cert_number text;
begin
  select id, assessment_id, user_id, status, score, passed
  into v_attempt
  from public.assessment_attempts
  where id = p_attempt_id;

  if not found or v_attempt.status <> 'completed' or v_attempt.score is null then
    return;
  end if;

  select id, title, skill_tag
  into v_assessment
  from public.assessments
  where id = v_attempt.assessment_id;

  if not found then
    return;
  end if;

  select id
  into v_cert_id
  from public.assessment_certificates
  where attempt_id = v_attempt.id;

  if v_attempt.passed then
    if v_cert_id is not null then
      update public.assessment_certificates
      set
        assessment_title_snapshot = v_assessment.title,
        skill_tag_snapshot = v_assessment.skill_tag,
        score_snapshot = v_attempt.score,
        status = 'active',
        revoked_at = null,
        revoked_reason = null
      where id = v_cert_id;
    else
      v_cert_number :=
        'KST-ASM-'
        || pg_catalog.to_char(now() at time zone 'UTC', 'YYYYMMDD')
        || '-'
        || pg_catalog.upper(pg_catalog.substring(pg_catalog.replace(pg_catalog.gen_random_uuid()::text, '-', '') from 1 for 6));

      insert into public.assessment_certificates (
        attempt_id,
        assessment_id,
        user_id,
        certificate_number,
        assessment_title_snapshot,
        skill_tag_snapshot,
        score_snapshot,
        status,
        issued_at
      )
      values (
        v_attempt.id,
        v_attempt.assessment_id,
        v_attempt.user_id,
        v_cert_number,
        v_assessment.title,
        v_assessment.skill_tag,
        v_attempt.score,
        'active',
        now()
      );
    end if;
  else
    if v_cert_id is not null then
      update public.assessment_certificates
      set
        assessment_title_snapshot = v_assessment.title,
        skill_tag_snapshot = v_assessment.skill_tag,
        score_snapshot = v_attempt.score,
        status = 'revoked',
        revoked_at = now(),
        revoked_reason = 'Skor hasil evaluasi ulang berada di bawah batas kelulusan.'
      where id = v_cert_id;
    end if;
  end if;
end;
$$;

revoke all on function public.sync_assessment_certificate_for_attempt(uuid) from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 6. Admin Update Assessment Details RPC (E06-U)
-- -----------------------------------------------------------------------------
create or replace function public.update_assessment_details(
  p_assessment_id uuid,
  p_title text,
  p_category text,
  p_skill_tag text,
  p_description text,
  p_duration_minutes integer,
  p_passing_score integer,
  p_status text
)
returns uuid
language plpgsql
security definer
set search_path = ''
set row_security = on
as $$
declare
  v_actor_id uuid;
  v_title text;
  v_category text;
  v_skill_tag text;
  v_description text;
  v_status text;
  v_question_count integer;
begin
  v_actor_id := auth.uid();
  if v_actor_id is null then
    raise exception 'unauthenticated' using errcode = '42501';
  end if;
  if not public.is_active_account() then
    raise exception 'inactive account' using errcode = '42501';
  end if;
  if not public.is_admin() then
    raise exception 'only administrators can update assessments' using errcode = '42501';
  end if;

  perform 1 from public.assessments where id = p_assessment_id;
  if not found then
    raise exception 'assessment not found' using errcode = 'P0002';
  end if;

  v_title := pg_catalog.btrim(coalesce(p_title, ''));
  v_category := pg_catalog.btrim(coalesce(p_category, ''));
  v_skill_tag := nullif(pg_catalog.btrim(coalesce(p_skill_tag, '')), '');
  v_description := pg_catalog.btrim(coalesce(p_description, ''));
  v_status := pg_catalog.btrim(coalesce(p_status, ''));

  if pg_catalog.char_length(v_title) not between 3 and 150 then
    raise exception 'invalid assessment title' using errcode = '22023';
  end if;
  if pg_catalog.char_length(v_category) not between 2 and 60 then
    raise exception 'invalid assessment category' using errcode = '22023';
  end if;
  if v_skill_tag is not null and pg_catalog.char_length(v_skill_tag) > 60 then
    raise exception 'invalid skill tag' using errcode = '22023';
  end if;
  if pg_catalog.char_length(v_description) not between 10 and 1000 then
    raise exception 'invalid assessment description' using errcode = '22023';
  end if;
  if p_duration_minutes is not null and (p_duration_minutes < 1 or p_duration_minutes > 240) then
    raise exception 'invalid duration minutes' using errcode = '22023';
  end if;
  if p_passing_score is null or p_passing_score < 0 or p_passing_score > 100 then
    raise exception 'invalid passing score' using errcode = '22023';
  end if;
  if v_status not in ('draft', 'published', 'archived') then
    raise exception 'invalid assessment status' using errcode = '22023';
  end if;

  if v_status = 'published' then
    select count(*)::integer
    into v_question_count
    from public.assessment_questions
    where assessment_id = p_assessment_id;

    if coalesce(v_question_count, 0) < 1 then
      raise exception 'published assessment requires at least one question' using errcode = '22023';
    end if;
  end if;

  update public.assessments
  set
    title = v_title,
    category = v_category,
    skill_tag = v_skill_tag,
    description = v_description,
    duration_minutes = p_duration_minutes,
    passing_score = p_passing_score,
    status = v_status
  where id = p_assessment_id;

  return p_assessment_id;
end;
$$;

comment on function public.update_assessment_details(uuid, text, text, text, text, integer, integer, text) is
  'Memperbarui deskripsi dan metadata kategori tes keterampilan oleh Admin aktif.';

revoke all on function public.update_assessment_details(uuid, text, text, text, text, integer, integer, text) from public, anon;
grant execute on function public.update_assessment_details(uuid, text, text, text, text, integer, integer, text) to authenticated;

-- -----------------------------------------------------------------------------
-- 7. Candidate-safe Read RPCs (tanpa is_correct maupun explanation)
-- -----------------------------------------------------------------------------
create or replace function public.list_published_assessments_for_candidate()
returns jsonb
language plpgsql
security definer
set search_path = ''
set row_security = on
as $$
declare
  v_actor_id uuid;
  v_role text;
  v_result jsonb;
begin
  v_actor_id := auth.uid();
  if v_actor_id is null then
    raise exception 'unauthenticated' using errcode = '42501';
  end if;
  if not public.is_active_account() then
    raise exception 'inactive account' using errcode = '42501';
  end if;

  v_role := public.current_app_role();
  if v_role not in ('jobseeker', 'admin') then
    raise exception 'not authorized to access assessments' using errcode = '42501';
  end if;

  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'id', a.id,
        'title', a.title,
        'category', a.category,
        'skillTag', a.skill_tag,
        'description', a.description,
        'durationMinutes', a.duration_minutes,
        'passingScore', a.passing_score,
        'status', a.status,
        'questionCount', (
          select count(*)::integer
          from public.assessment_questions q
          where q.assessment_id = a.id
        ),
        'createdAt', a.created_at,
        'updatedAt', a.updated_at
      )
      order by a.updated_at desc, a.created_at desc
    ),
    '[]'::jsonb
  )
  into v_result
  from public.assessments a
  where a.status = 'published';

  return v_result;
end;
$$;

comment on function public.list_published_assessments_for_candidate() is
  'Mengembalikan daftar tes kompetensi berstatus terbit beserta jumlah soal untuk pencari kerja aktif.';

revoke all on function public.list_published_assessments_for_candidate() from public, anon;
grant execute on function public.list_published_assessments_for_candidate() to authenticated;

create or replace function public.get_published_assessment_for_candidate(p_assessment_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
set row_security = on
as $$
declare
  v_actor_id uuid;
  v_role text;
  v_assessment record;
  v_questions jsonb;
begin
  v_actor_id := auth.uid();
  if v_actor_id is null then
    raise exception 'unauthenticated' using errcode = '42501';
  end if;
  if not public.is_active_account() then
    raise exception 'inactive account' using errcode = '42501';
  end if;

  v_role := public.current_app_role();
  if v_role not in ('jobseeker', 'admin') then
    raise exception 'not authorized to access assessment questions' using errcode = '42501';
  end if;

  select
    id,
    title,
    category,
    skill_tag,
    description,
    duration_minutes,
    passing_score,
    status,
    created_at,
    updated_at
  into v_assessment
  from public.assessments
  where id = p_assessment_id
    and status = 'published';

  if not found then
    raise exception 'assessment not found' using errcode = 'P0002';
  end if;

  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'id', q.id,
        'prompt', q.prompt,
        'questionType', q.question_type,
        'points', q.points,
        'sortOrder', q.sort_order,
        'options', (
          select coalesce(
            pg_catalog.jsonb_agg(
              pg_catalog.jsonb_build_object(
                'id', o.id,
                'label', o.label,
                'sortOrder', o.sort_order
              )
              order by o.sort_order asc, o.created_at asc
            ),
            '[]'::jsonb
          )
          from public.assessment_options o
          where o.question_id = q.id
        )
      )
      order by q.sort_order asc, q.created_at asc
    ),
    '[]'::jsonb
  )
  into v_questions
  from public.assessment_questions q
  where q.assessment_id = v_assessment.id;

  return pg_catalog.jsonb_build_object(
    'id', v_assessment.id,
    'title', v_assessment.title,
    'category', v_assessment.category,
    'skillTag', v_assessment.skill_tag,
    'description', v_assessment.description,
    'durationMinutes', v_assessment.duration_minutes,
    'passingScore', v_assessment.passing_score,
    'status', v_assessment.status,
    'createdAt', v_assessment.created_at,
    'updatedAt', v_assessment.updated_at,
    'questions', v_questions
  );
end;
$$;

comment on function public.get_published_assessment_for_candidate(uuid) is
  'Mengembalikan soal tes kompetensi terbit tanpa kunci jawaban maupun pembahasan untuk pencari kerja aktif.';

revoke all on function public.get_published_assessment_for_candidate(uuid) from public, anon;
grant execute on function public.get_published_assessment_for_candidate(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- 8. Candidate Attempt Submission & Trusted Scoring/Certificate RPC
-- -----------------------------------------------------------------------------
create or replace function public.submit_assessment_attempt(
  p_assessment_id uuid,
  p_answers jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
set row_security = on
as $$
declare
  v_actor_id uuid;
  v_assessment record;
  v_question_count integer;
  v_attempt_id uuid;
  v_answer jsonb;
  v_question_id uuid;
  v_option_id uuid;
  v_seen_questions uuid[] := array[]::uuid[];
  v_earned_points integer := 0;
  v_max_points integer := 0;
  v_score integer := 0;
  v_passed boolean := false;
begin
  v_actor_id := auth.uid();
  if v_actor_id is null then
    raise exception 'unauthenticated' using errcode = '42501';
  end if;
  if not public.is_active_account() then
    raise exception 'inactive account' using errcode = '42501';
  end if;
  if public.current_app_role() <> 'jobseeker' then
    raise exception 'only jobseekers can submit assessment attempts' using errcode = '42501';
  end if;

  select id, title, skill_tag, passing_score, status
  into v_assessment
  from public.assessments
  where id = p_assessment_id;

  if not found then
    raise exception 'assessment not found' using errcode = 'P0002';
  end if;
  if v_assessment.status <> 'published' then
    raise exception 'assessment is not published' using errcode = '22023';
  end if;

  select count(*)::integer, coalesce(sum(points), 0)::integer
  into v_question_count, v_max_points
  from public.assessment_questions
  where assessment_id = p_assessment_id;

  if coalesce(v_question_count, 0) < 1 or v_max_points < 1 then
    raise exception 'assessment has no scorable questions' using errcode = '22023';
  end if;

  if p_answers is null or pg_catalog.jsonb_typeof(p_answers) <> 'array' then
    raise exception 'answers must be a json array' using errcode = '22023';
  end if;

  if pg_catalog.jsonb_array_length(p_answers) < 1 then
    raise exception 'at least one answer is required' using errcode = '22023';
  end if;

  insert into public.assessment_attempts (
    assessment_id,
    user_id,
    status,
    earned_points,
    max_points,
    score,
    passed,
    passing_score_snapshot,
    started_at,
    completed_at,
    evaluated_at
  )
  values (
    p_assessment_id,
    v_actor_id,
    'completed',
    0,
    v_max_points,
    0,
    false,
    v_assessment.passing_score,
    now(),
    now(),
    now()
  )
  returning id into v_attempt_id;

  for v_answer in select * from pg_catalog.jsonb_array_elements(p_answers) loop
    if pg_catalog.jsonb_typeof(v_answer) <> 'object' then
      raise exception 'invalid answer object' using errcode = '22023';
    end if;

    begin
      v_question_id := nullif(pg_catalog.btrim(coalesce(v_answer ->> 'questionId', '')), '')::uuid;
    exception when others then
      raise exception 'invalid question id' using errcode = '22023';
    end;

    if v_question_id is null then
      raise exception 'question id is required' using errcode = '22023';
    end if;

    if v_question_id = any(v_seen_questions) then
      raise exception 'duplicate answer for question' using errcode = '22023';
    end if;
    v_seen_questions := pg_catalog.array_append(v_seen_questions, v_question_id);

    perform 1
    from public.assessment_questions q
    where q.id = v_question_id
      and q.assessment_id = p_assessment_id;

    if not found then
      raise exception 'question does not belong to assessment' using errcode = '22023';
    end if;

    begin
      v_option_id := nullif(pg_catalog.btrim(coalesce(v_answer ->> 'selectedOptionId', '')), '')::uuid;
    exception when others then
      raise exception 'invalid option id' using errcode = '22023';
    end;

    if v_option_id is not null then
      perform 1
      from public.assessment_options o
      where o.id = v_option_id
        and o.question_id = v_question_id;

      if not found then
        raise exception 'selected option does not belong to question' using errcode = '22023';
      end if;
    end if;

    insert into public.assessment_answers (
      attempt_id,
      question_id,
      selected_option_id,
      is_correct,
      points_awarded
    )
    select
      v_attempt_id,
      q.id,
      v_option_id,
      coalesce(o.is_correct, false),
      case when coalesce(o.is_correct, false) then q.points else 0 end
    from public.assessment_questions q
    left join public.assessment_options o
      on o.id = v_option_id
     and o.question_id = q.id
    where q.id = v_question_id;
  end loop;

  select coalesce(sum(points_awarded), 0)::integer
  into v_earned_points
  from public.assessment_answers
  where attempt_id = v_attempt_id;

  v_score := least(
    100,
    greatest(
      0,
      pg_catalog.round((v_earned_points::numeric / v_max_points::numeric) * 100)::integer
    )
  );
  v_passed := v_score >= v_assessment.passing_score;

  update public.assessment_attempts
  set
    earned_points = v_earned_points,
    max_points = v_max_points,
    score = v_score,
    passed = v_passed,
    passing_score_snapshot = v_assessment.passing_score,
    completed_at = now(),
    evaluated_at = now()
  where id = v_attempt_id;

  perform public.sync_assessment_certificate_for_attempt(v_attempt_id);

  return v_attempt_id;
end;
$$;

comment on function public.submit_assessment_attempt(uuid, jsonb) is
  'Menyimpan jawaban pencari kerja, menghitung skor di server, serta menerbitkan/memperbarui sertifikat kelulusan.';

revoke all on function public.submit_assessment_attempt(uuid, jsonb) from public, anon;
grant execute on function public.submit_assessment_attempt(uuid, jsonb) to authenticated;

-- -----------------------------------------------------------------------------
-- 9. Admin / System Recalculate Scores & Certificates RPC (E06-U)
-- -----------------------------------------------------------------------------
create or replace function public.recalculate_assessment_results(
  p_assessment_id uuid,
  p_attempt_id uuid default null
)
returns integer
language plpgsql
security definer
set search_path = ''
set row_security = on
as $$
declare
  v_actor_id uuid;
  v_assessment record;
  v_max_points integer := 0;
  v_attempt record;
  v_earned_points integer := 0;
  v_score integer := 0;
  v_passed boolean := false;
  v_updated_count integer := 0;
begin
  v_actor_id := auth.uid();
  if v_actor_id is null then
    raise exception 'unauthenticated' using errcode = '42501';
  end if;
  if not public.is_active_account() then
    raise exception 'inactive account' using errcode = '42501';
  end if;
  if not public.is_admin() then
    raise exception 'only administrators can recalculate assessment results' using errcode = '42501';
  end if;

  select id, title, skill_tag, passing_score
  into v_assessment
  from public.assessments
  where id = p_assessment_id;

  if not found then
    raise exception 'assessment not found' using errcode = 'P0002';
  end if;

  if p_attempt_id is not null then
    perform 1
    from public.assessment_attempts
    where id = p_attempt_id
      and assessment_id = p_assessment_id
      and status = 'completed';

    if not found then
      raise exception 'completed attempt not found' using errcode = 'P0002';
    end if;
  end if;

  select coalesce(sum(points), 0)::integer
  into v_max_points
  from public.assessment_questions
  where assessment_id = p_assessment_id;

  for v_attempt in
    select id
    from public.assessment_attempts
    where assessment_id = p_assessment_id
      and status = 'completed'
      and (p_attempt_id is null or id = p_attempt_id)
    order by completed_at asc, created_at asc
  loop
    update public.assessment_answers ans
    set
      is_correct = coalesce(opt.is_correct, false),
      points_awarded = case when coalesce(opt.is_correct, false) then q.points else 0 end
    from public.assessment_questions q
    left join public.assessment_options opt
      on opt.id = ans.selected_option_id
     and opt.question_id = q.id
    where ans.attempt_id = v_attempt.id
      and q.id = ans.question_id
      and q.assessment_id = p_assessment_id;

    select coalesce(sum(points_awarded), 0)::integer
    into v_earned_points
    from public.assessment_answers
    where attempt_id = v_attempt.id;

    if v_max_points > 0 then
      v_score := least(
        100,
        greatest(
          0,
          pg_catalog.round((v_earned_points::numeric / v_max_points::numeric) * 100)::integer
        )
      );
    else
      v_score := 0;
    end if;

    v_passed := v_score >= v_assessment.passing_score;

    update public.assessment_attempts
    set
      earned_points = v_earned_points,
      max_points = v_max_points,
      score = v_score,
      passed = v_passed,
      passing_score_snapshot = v_assessment.passing_score,
      evaluated_at = now()
    where id = v_attempt.id;

    perform public.sync_assessment_certificate_for_attempt(v_attempt.id);
    v_updated_count := v_updated_count + 1;
  end loop;

  return v_updated_count;
end;
$$;

comment on function public.recalculate_assessment_results(uuid, uuid) is
  'Menghitung ulang skor hasil asesmen dan menyinkronkan sertifikat pencari kerja agar rekap evaluasi tetap akurat.';

revoke all on function public.recalculate_assessment_results(uuid, uuid) from public, anon;
grant execute on function public.recalculate_assessment_results(uuid, uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- 10. Admin Certificate Validity Update RPC (E06-U)
-- -----------------------------------------------------------------------------
create or replace function public.update_assessment_certificate_status(
  p_certificate_id uuid,
  p_status text,
  p_reason text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
set row_security = on
as $$
declare
  v_actor_id uuid;
  v_status text;
  v_reason text;
  v_cert record;
  v_attempt record;
  v_assessment record;
begin
  v_actor_id := auth.uid();
  if v_actor_id is null then
    raise exception 'unauthenticated' using errcode = '42501';
  end if;
  if not public.is_active_account() then
    raise exception 'inactive account' using errcode = '42501';
  end if;
  if not public.is_admin() then
    raise exception 'only administrators can update certificate status' using errcode = '42501';
  end if;

  v_status := pg_catalog.btrim(coalesce(p_status, ''));
  v_reason := nullif(pg_catalog.btrim(coalesce(p_reason, '')), '');

  if v_status not in ('active', 'revoked') then
    raise exception 'invalid certificate status' using errcode = '22023';
  end if;

  if v_status = 'revoked' and (v_reason is null or pg_catalog.char_length(v_reason) not between 3 and 500) then
    raise exception 'revocation reason is required (3 to 500 chars)' using errcode = '22023';
  end if;

  select id, attempt_id, assessment_id
  into v_cert
  from public.assessment_certificates
  where id = p_certificate_id;

  if not found then
    raise exception 'certificate not found' using errcode = 'P0002';
  end if;

  select id, status, score, passed
  into v_attempt
  from public.assessment_attempts
  where id = v_cert.attempt_id;

  if not found then
    raise exception 'attempt not found' using errcode = 'P0002';
  end if;

  select id, title, skill_tag
  into v_assessment
  from public.assessments
  where id = v_cert.assessment_id;

  if v_status = 'active' then
    if not v_attempt.passed or v_attempt.status <> 'completed' or v_attempt.score is null then
      raise exception 'cannot activate certificate for non-passing attempt' using errcode = '22023';
    end if;

    update public.assessment_certificates
    set
      assessment_title_snapshot = coalesce(v_assessment.title, assessment_title_snapshot),
      skill_tag_snapshot = coalesce(v_assessment.skill_tag, skill_tag_snapshot),
      score_snapshot = v_attempt.score,
      status = 'active',
      revoked_at = null,
      revoked_reason = null
    where id = p_certificate_id;
  else
    update public.assessment_certificates
    set
      status = 'revoked',
      revoked_at = now(),
      revoked_reason = v_reason
    where id = p_certificate_id;
  end if;

  return p_certificate_id;
end;
$$;

comment on function public.update_assessment_certificate_status(uuid, text, text) is
  'Memperbarui status keabsahan sertifikat hasil asesmen oleh Admin aktif.';

revoke all on function public.update_assessment_certificate_status(uuid, text, text) from public, anon;
grant execute on function public.update_assessment_certificate_status(uuid, text, text) to authenticated;
