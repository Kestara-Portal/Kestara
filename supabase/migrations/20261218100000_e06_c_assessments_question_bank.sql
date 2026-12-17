-- =============================================================================
-- Kestara: E06-C Kelola Tes Keterampilan (Skill Assessment) - Create
-- Migration: 20261218100000_e06_c_assessments_question_bank
--
-- Mendukung E06-C:
--   * Administrator membuat kategori tes kompetensi / asesmen baru beserta
--     daftar bank soal dan pilihan jawabannya ke dalam sistem.
--   * Penulisan dilakukan secara atomik melalui RPC SECURITY DEFINER agar
--     kategori tes, soal, dan pilihan jawaban tersimpan utuh dalam satu
--     transaksi dan aturan publikasi (wajib punya minimal 1 soal valid dengan
--     tepat 1 kunci jawaban) tidak dapat dilewati.
--   * Keamanan kunci jawaban (docs/database/rls-policies.md):
--     assessment_questions dan assessment_options hanya boleh dibaca langsung
--     oleh admin (public.is_admin()). Kandidat tidak pernah mendapat akses
--     SELECT ke is_correct maupun explanation.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. public.assessments
-- -----------------------------------------------------------------------------
create table if not exists public.assessments (
  id               uuid primary key default gen_random_uuid(),
  title            text not null
                     check (char_length(btrim(title)) between 3 and 150),
  category         text not null
                     check (char_length(btrim(category)) between 2 and 60),
  skill_tag        text
                     check (skill_tag is null or char_length(btrim(skill_tag)) between 1 and 60),
  description      text not null
                     check (char_length(btrim(description)) between 10 and 1000),
  duration_minutes integer
                     check (duration_minutes is null or duration_minutes between 1 and 240),
  passing_score    integer not null default 70
                     check (passing_score between 0 and 100),
  status           text not null default 'draft'
                     check (status in ('draft', 'published', 'archived')),
  created_by       uuid not null references public.users (id) on delete restrict,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

comment on table public.assessments is
  'Definisi tes kompetensi dan kategorinya. Penulisan atomik dilakukan lewat RPC admin.';
comment on column public.assessments.status is
  'draft = belum tampil ke pencari kerja; published = siap diujikan; archived = diarsipkan.';
comment on column public.assessments.duration_minutes is
  'Batas waktu pengerjaan dalam menit. Null berarti durasi belum dicantumkan.';

create index if not exists assessments_status_created_idx
  on public.assessments (status, created_at desc);
create index if not exists assessments_category_idx
  on public.assessments (category);
create index if not exists assessments_created_by_idx
  on public.assessments (created_by);

drop trigger if exists assessments_set_updated_at on public.assessments;
create trigger assessments_set_updated_at
before update on public.assessments
for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 2. public.assessment_questions
-- -----------------------------------------------------------------------------
create table if not exists public.assessment_questions (
  id            uuid primary key default gen_random_uuid(),
  assessment_id uuid not null references public.assessments (id) on delete cascade,
  prompt        text not null
                  check (char_length(btrim(prompt)) between 5 and 2000),
  question_type text not null default 'multiple_choice'
                  check (question_type in ('multiple_choice')),
  points        integer not null default 10
                  check (points between 1 and 100),
  sort_order    integer not null default 1
                  check (sort_order >= 1),
  explanation   text
                  check (explanation is null or char_length(btrim(explanation)) between 1 and 2000),
  created_by    uuid not null references public.users (id) on delete restrict,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

comment on table public.assessment_questions is
  'Bank soal per tes kompetensi. Hanya dapat dibaca langsung oleh Admin untuk melindungi kunci dan pembahasan.';

create index if not exists assessment_questions_assessment_order_idx
  on public.assessment_questions (assessment_id, sort_order, created_at);

drop trigger if exists assessment_questions_set_updated_at on public.assessment_questions;
create trigger assessment_questions_set_updated_at
before update on public.assessment_questions
for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 3. public.assessment_options
-- -----------------------------------------------------------------------------
create table if not exists public.assessment_options (
  id          uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.assessment_questions (id) on delete cascade,
  label       text not null
                check (char_length(btrim(label)) between 1 and 500),
  is_correct  boolean not null default false,
  sort_order  integer not null default 1
                check (sort_order >= 1),
  created_at  timestamptz not null default now()
);

comment on table public.assessment_options is
  'Pilihan jawaban bank soal beserta penanda kunci is_correct. Tidak pernah terbuka ke SELECT non-admin.';

create index if not exists assessment_options_question_order_idx
  on public.assessment_options (question_id, sort_order, created_at);

-- -----------------------------------------------------------------------------
-- 4. Row Level Security & Privileges
-- -----------------------------------------------------------------------------
alter table public.assessments enable row level security;
alter table public.assessment_questions enable row level security;
alter table public.assessment_options enable row level security;

-- public.assessments: Admin membaca semua baris; pengguna terautentikasi lain
-- hanya boleh membaca metadata tes yang berstatus published.
drop policy if exists assessments_select_admin on public.assessments;
create policy assessments_select_admin on public.assessments
  for select to authenticated
  using (public.is_admin());

drop policy if exists assessments_select_published on public.assessments;
create policy assessments_select_published on public.assessments
  for select to authenticated
  using (status = 'published');

-- public.assessment_questions & public.assessment_options: hanya Admin yang
-- boleh membaca langsung. Kandidat kelak memakai proyeksi/RPC aman tanpa is_correct.
drop policy if exists assessment_questions_select_admin on public.assessment_questions;
create policy assessment_questions_select_admin on public.assessment_questions
  for select to authenticated
  using (public.is_admin());

drop policy if exists assessment_options_select_admin on public.assessment_options;
create policy assessment_options_select_admin on public.assessment_options
  for select to authenticated
  using (public.is_admin());

-- Cabut semua hak akses bawaan, berikan hanya SELECT untuk authenticated.
-- Penulisan dilakukan lewat RPC tervalidasi (create_assessment_with_questions /
-- add_assessment_question) agar konsistensi bank soal dan status terjaga.
revoke all on public.assessments from anon, authenticated;
revoke all on public.assessment_questions from anon, authenticated;
revoke all on public.assessment_options from anon, authenticated;

grant select (
  id,
  title,
  category,
  skill_tag,
  description,
  duration_minutes,
  passing_score,
  status,
  created_by,
  created_at,
  updated_at
) on public.assessments to authenticated;

grant select (
  id,
  assessment_id,
  prompt,
  question_type,
  points,
  sort_order,
  explanation,
  created_by,
  created_at,
  updated_at
) on public.assessment_questions to authenticated;

grant select (
  id,
  question_id,
  label,
  is_correct,
  sort_order,
  created_at
) on public.assessment_options to authenticated;

-- -----------------------------------------------------------------------------
-- 5. Transactional RPCs for Admin Create (E06-C)
-- -----------------------------------------------------------------------------
create or replace function public.create_assessment_with_questions(
  p_title text,
  p_category text,
  p_skill_tag text,
  p_description text,
  p_duration_minutes integer,
  p_passing_score integer,
  p_status text,
  p_questions jsonb default '[]'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
set row_security = on
as $$
declare
  v_actor_id uuid;
  v_assessment_id uuid;
  v_question_id uuid;
  v_status text;
  v_title text;
  v_category text;
  v_skill_tag text;
  v_description text;
  v_question jsonb;
  v_option jsonb;
  v_options jsonb;
  v_prompt text;
  v_explanation text;
  v_points integer;
  v_q_order integer := 0;
  v_o_order integer;
  v_correct_count integer;
  v_option_label text;
  v_option_correct boolean;
begin
  v_actor_id := auth.uid();
  if v_actor_id is null then
    raise exception 'unauthenticated' using errcode = '42501';
  end if;
  if not public.is_active_account() then
    raise exception 'inactive account' using errcode = '42501';
  end if;
  if not public.is_admin() then
    raise exception 'only administrators can create assessments' using errcode = '42501';
  end if;

  v_title := pg_catalog.btrim(pg_catalog.coalesce(p_title, ''));
  v_category := pg_catalog.btrim(pg_catalog.coalesce(p_category, ''));
  v_skill_tag := pg_catalog.nullif(pg_catalog.btrim(pg_catalog.coalesce(p_skill_tag, '')), '');
  v_description := pg_catalog.btrim(pg_catalog.coalesce(p_description, ''));
  v_status := pg_catalog.coalesce(p_status, 'draft');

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
  if v_status not in ('draft', 'published') then
    raise exception 'invalid initial status' using errcode = '22023';
  end if;
  if p_questions is null or pg_catalog.jsonb_typeof(p_questions) <> 'array' then
    raise exception 'questions must be a json array' using errcode = '22023';
  end if;
  if pg_catalog.jsonb_array_length(p_questions) > 50 then
    raise exception 'too many questions in one request' using errcode = '22023';
  end if;
  if v_status = 'published' and pg_catalog.jsonb_array_length(p_questions) < 1 then
    raise exception 'published assessment requires at least one question' using errcode = '22023';
  end if;

  insert into public.assessments (
    title,
    category,
    skill_tag,
    description,
    duration_minutes,
    passing_score,
    status,
    created_by
  )
  values (
    v_title,
    v_category,
    v_skill_tag,
    v_description,
    p_duration_minutes,
    p_passing_score,
    v_status,
    v_actor_id
  )
  returning id into v_assessment_id;

  for v_question in select * from pg_catalog.jsonb_array_elements(p_questions) loop
    v_q_order := v_q_order + 1;

    if pg_catalog.jsonb_typeof(v_question) <> 'object' then
      raise exception 'invalid question object' using errcode = '22023';
    end if;

    v_prompt := pg_catalog.btrim(pg_catalog.coalesce(v_question ->> 'prompt', ''));
    if pg_catalog.char_length(v_prompt) not between 5 and 2000 then
      raise exception 'invalid question prompt' using errcode = '22023';
    end if;

    v_points := pg_catalog.coalesce(pg_catalog.nullif(v_question ->> 'points', '')::integer, 10);
    if v_points < 1 or v_points > 100 then
      raise exception 'invalid question points' using errcode = '22023';
    end if;

    v_explanation := pg_catalog.nullif(pg_catalog.btrim(pg_catalog.coalesce(v_question ->> 'explanation', '')), '');
    if v_explanation is not null and pg_catalog.char_length(v_explanation) > 2000 then
      raise exception 'invalid question explanation' using errcode = '22023';
    end if;

    v_options := v_question -> 'options';
    if v_options is null or pg_catalog.jsonb_typeof(v_options) <> 'array' then
      raise exception 'question options must be an array' using errcode = '22023';
    end if;
    if pg_catalog.jsonb_array_length(v_options) not between 2 and 6 then
      raise exception 'each question requires two to six options' using errcode = '22023';
    end if;

    insert into public.assessment_questions (
      assessment_id,
      prompt,
      question_type,
      points,
      sort_order,
      explanation,
      created_by
    )
    values (
      v_assessment_id,
      v_prompt,
      'multiple_choice',
      v_points,
      v_q_order,
      v_explanation,
      v_actor_id
    )
    returning id into v_question_id;

    v_o_order := 0;
    v_correct_count := 0;

    for v_option in select * from pg_catalog.jsonb_array_elements(v_options) loop
      v_o_order := v_o_order + 1;
      if pg_catalog.jsonb_typeof(v_option) <> 'object' then
        raise exception 'invalid option object' using errcode = '22023';
      end if;

      v_option_label := pg_catalog.btrim(pg_catalog.coalesce(v_option ->> 'label', ''));
      if pg_catalog.char_length(v_option_label) not between 1 and 500 then
        raise exception 'invalid option label' using errcode = '22023';
      end if;

      v_option_correct := pg_catalog.coalesce((v_option ->> 'isCorrect')::boolean, false);
      if v_option_correct then
        v_correct_count := v_correct_count + 1;
      end if;

      insert into public.assessment_options (
        question_id,
        label,
        is_correct,
        sort_order
      )
      values (
        v_question_id,
        v_option_label,
        v_option_correct,
        v_o_order
      );
    end loop;

    if v_correct_count <> 1 then
      raise exception 'each question must have exactly one correct option' using errcode = '22023';
    end if;
  end loop;

  return v_assessment_id;
end;
$$;

comment on function public.create_assessment_with_questions(text, text, text, text, integer, integer, text, jsonb) is
  'Membuat kategori tes kompetensi dan bank soal secara atomik untuk Admin aktif.';

revoke all on function public.create_assessment_with_questions(text, text, text, text, integer, integer, text, jsonb) from public, anon;
grant execute on function public.create_assessment_with_questions(text, text, text, text, integer, integer, text, jsonb) to authenticated;

create or replace function public.add_assessment_question(
  p_assessment_id uuid,
  p_prompt text,
  p_points integer,
  p_explanation text,
  p_options jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
set row_security = on
as $$
declare
  v_actor_id uuid;
  v_question_id uuid;
  v_next_order integer;
  v_prompt text;
  v_explanation text;
  v_option jsonb;
  v_o_order integer := 0;
  v_correct_count integer := 0;
  v_option_label text;
  v_option_correct boolean;
begin
  v_actor_id := auth.uid();
  if v_actor_id is null then
    raise exception 'unauthenticated' using errcode = '42501';
  end if;
  if not public.is_active_account() then
    raise exception 'inactive account' using errcode = '42501';
  end if;
  if not public.is_admin() then
    raise exception 'only administrators can add questions' using errcode = '42501';
  end if;

  perform 1 from public.assessments where id = p_assessment_id;
  if not found then
    raise exception 'assessment not found' using errcode = 'P0002';
  end if;

  v_prompt := pg_catalog.btrim(pg_catalog.coalesce(p_prompt, ''));
  if pg_catalog.char_length(v_prompt) not between 5 and 2000 then
    raise exception 'invalid question prompt' using errcode = '22023';
  end if;
  if p_points is null or p_points < 1 or p_points > 100 then
    raise exception 'invalid question points' using errcode = '22023';
  end if;

  v_explanation := pg_catalog.nullif(pg_catalog.btrim(pg_catalog.coalesce(p_explanation, '')), '');
  if v_explanation is not null and pg_catalog.char_length(v_explanation) > 2000 then
    raise exception 'invalid question explanation' using errcode = '22023';
  end if;

  if p_options is null or pg_catalog.jsonb_typeof(p_options) <> 'array' then
    raise exception 'question options must be an array' using errcode = '22023';
  end if;
  if pg_catalog.jsonb_array_length(p_options) not between 2 and 6 then
    raise exception 'each question requires two to six options' using errcode = '22023';
  end if;

  select pg_catalog.coalesce(max(sort_order), 0) + 1
  into v_next_order
  from public.assessment_questions
  where assessment_id = p_assessment_id;

  insert into public.assessment_questions (
    assessment_id,
    prompt,
    question_type,
    points,
    sort_order,
    explanation,
    created_by
  )
  values (
    p_assessment_id,
    v_prompt,
    'multiple_choice',
    p_points,
    v_next_order,
    v_explanation,
    v_actor_id
  )
  returning id into v_question_id;

  for v_option in select * from pg_catalog.jsonb_array_elements(p_options) loop
    v_o_order := v_o_order + 1;
    if pg_catalog.jsonb_typeof(v_option) <> 'object' then
      raise exception 'invalid option object' using errcode = '22023';
    end if;

    v_option_label := pg_catalog.btrim(pg_catalog.coalesce(v_option ->> 'label', ''));
    if pg_catalog.char_length(v_option_label) not between 1 and 500 then
      raise exception 'invalid option label' using errcode = '22023';
    end if;

    v_option_correct := pg_catalog.coalesce((v_option ->> 'isCorrect')::boolean, false);
    if v_option_correct then
      v_correct_count := v_correct_count + 1;
    end if;

    insert into public.assessment_options (
      question_id,
      label,
      is_correct,
      sort_order
    )
    values (
      v_question_id,
      v_option_label,
      v_option_correct,
      v_o_order
    );
  end loop;

  if v_correct_count <> 1 then
    raise exception 'each question must have exactly one correct option' using errcode = '22023';
  end if;

  return v_question_id;
end;
$$;

comment on function public.add_assessment_question(uuid, text, integer, text, jsonb) is
  'Menambahkan satu butir soal pilihan ganda beserta pilihan jawabannya ke bank soal yang sudah ada.';

revoke all on function public.add_assessment_question(uuid, text, integer, text, jsonb) from public, anon;
grant execute on function public.add_assessment_question(uuid, text, integer, text, jsonb) to authenticated;
