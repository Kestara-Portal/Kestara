-- =============================================================================
-- Kestara: E06-R Kelola Tes Keterampilan (Skill Assessment) - Read
-- Migration: 20261218110000_e06_r_jobseeker_assessment_read
--
-- Mendukung E06-R:
--   * Pencari Kerja (jobseeker) dapat melihat daftar tes kompetensi terbit
--     dan membaca butir pertanyaan serta pilihan jawaban yang diujikan.
--   * Keamanan kunci jawaban (E06-R AC #2 & docs/database/rls-policies.md):
--     - assessment_questions dan assessment_options tetap tidak dapat di-SELECT
--       langsung oleh non-admin.
--     - Fungsi SECURITY DEFINER hanya mengembalikan proyeksi aman (tanpa
--       is_correct dan tanpa explanation) khusus untuk tes berstatus published
--       yang memiliki minimal 1 soal dan dipanggil oleh akun jobseeker aktif.
-- =============================================================================

create or replace function public.list_published_assessments_for_candidate()
returns table (
  id uuid,
  title text,
  category text,
  skill_tag text,
  description text,
  duration_minutes integer,
  passing_score integer,
  question_count integer,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = ''
set row_security = on
as $$
begin
  if auth.uid() is null then
    raise exception 'unauthenticated' using errcode = '42501';
  end if;
  if not public.is_active_account() then
    raise exception 'inactive account' using errcode = '42501';
  end if;
  if public.current_app_role() is distinct from 'jobseeker' then
    raise exception 'only jobseekers can read candidate assessments' using errcode = '42501';
  end if;

  return query
  select
    a.id,
    a.title,
    a.category,
    a.skill_tag,
    a.description,
    a.duration_minutes,
    a.passing_score,
    count(q.id)::integer as question_count,
    a.created_at
  from public.assessments a
  join public.assessment_questions q on q.assessment_id = a.id
  where a.status = 'published'
  group by
    a.id,
    a.title,
    a.category,
    a.skill_tag,
    a.description,
    a.duration_minutes,
    a.passing_score,
    a.created_at
  having count(q.id) > 0
  order by a.created_at desc, a.id desc;
end;
$$;

comment on function public.list_published_assessments_for_candidate() is
  'Daftar tes kompetensi berstatus published yang memiliki minimal 1 soal untuk jobseeker aktif.';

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
  v_assessment record;
  v_questions jsonb;
  v_question_count integer;
begin
  if auth.uid() is null then
    raise exception 'unauthenticated' using errcode = '42501';
  end if;
  if not public.is_active_account() then
    raise exception 'inactive account' using errcode = '42501';
  end if;
  if public.current_app_role() is distinct from 'jobseeker' then
    raise exception 'only jobseekers can read candidate assessments' using errcode = '42501';
  end if;
  if p_assessment_id is null then
    raise exception 'assessment not found' using errcode = 'P0002';
  end if;

  select
    a.id,
    a.title,
    a.category,
    a.skill_tag,
    a.description,
    a.duration_minutes,
    a.passing_score
  into v_assessment
  from public.assessments a
  where a.id = p_assessment_id
    and a.status = 'published';

  if not found then
    raise exception 'assessment not available' using errcode = 'P0002';
  end if;

  select
    count(*)::integer,
    coalesce(
      pg_catalog.jsonb_agg(
        pg_catalog.jsonb_build_object(
          'id', q.id,
          'prompt', q.prompt,
          'questionType', q.question_type,
          'points', q.points,
          'sortOrder', q.sort_order,
          'options', coalesce(
            (
              select pg_catalog.jsonb_agg(
                pg_catalog.jsonb_build_object(
                  'id', o.id,
                  'label', o.label,
                  'sortOrder', o.sort_order
                )
                order by o.sort_order asc, o.created_at asc
              )
              from public.assessment_options o
              where o.question_id = q.id
            ),
            '[]'::jsonb
          )
        )
        order by q.sort_order asc, q.created_at asc
      ),
      '[]'::jsonb
    )
  into v_question_count, v_questions
  from public.assessment_questions q
  where q.assessment_id = v_assessment.id;

  if coalesce(v_question_count, 0) < 1 then
    raise exception 'assessment not available' using errcode = 'P0002';
  end if;

  return pg_catalog.jsonb_build_object(
    'id', v_assessment.id,
    'title', v_assessment.title,
    'category', v_assessment.category,
    'skillTag', v_assessment.skill_tag,
    'description', v_assessment.description,
    'durationMinutes', v_assessment.duration_minutes,
    'passingScore', v_assessment.passing_score,
    'questionCount', v_question_count,
    'questions', v_questions
  );
end;
$$;

comment on function public.get_published_assessment_for_candidate(uuid) is
  'Mengembalikan soal dan pilihan jawaban tes published tanpa is_correct maupun explanation untuk jobseeker aktif.';

revoke all on function public.get_published_assessment_for_candidate(uuid) from public, anon;
grant execute on function public.get_published_assessment_for_candidate(uuid) to authenticated;
