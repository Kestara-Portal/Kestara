-- KP-108: Mentor schedule management, session approval/rejection,
-- atomic double-booking validation, and mentorship session notes (E07-U).

alter table public.mentorship_sessions
  add column if not exists mentor_notes text;

alter table public.mentorship_sessions
  drop constraint if exists mentorship_sessions_mentor_notes_length;

alter table public.mentorship_sessions
  add constraint mentorship_sessions_mentor_notes_length
  check (mentor_notes is null or char_length(btrim(mentor_notes)) between 1 and 2000);

comment on column public.mentorship_sessions.mentor_notes is
  'Catatan hasil bimbingan dari mentor untuk sesi berstatus approved atau completed.';

grant select (mentor_notes) on public.mentorship_sessions to authenticated;

drop function if exists public.get_my_mentorship_sessions();

create function public.get_my_mentorship_sessions()
returns table (
  id uuid,
  jobseeker_id uuid,
  jobseeker_name text,
  mentor_id uuid,
  mentor_name text,
  session_date date,
  start_time time,
  duration_minutes smallint,
  topic text,
  status text,
  mentor_notes text,
  created_at timestamptz,
  updated_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    s.id,
    s.jobseeker_id,
    jobseeker.full_name,
    s.mentor_id,
    mentor.full_name,
    s.session_date,
    s.start_time,
    s.duration_minutes,
    s.topic,
    s.status,
    s.mentor_notes,
    s.created_at,
    s.updated_at
  from public.mentorship_sessions s
  join public.users jobseeker on jobseeker.id = s.jobseeker_id
  join public.users mentor on mentor.id = s.mentor_id
  where auth.uid() is not null
    and public.is_active_account()
    and public.current_app_role() in ('jobseeker', 'mentor')
    and (s.jobseeker_id = auth.uid() or s.mentor_id = auth.uid())
  order by s.session_date desc, s.start_time desc, s.created_at desc;
$$;

comment on function public.get_my_mentorship_sessions() is
  'Returns mentorship sessions, participant display names, and mentor notes only to the participating jobseeker or mentor.';
revoke all on function public.get_my_mentorship_sessions() from public, anon;
grant execute on function public.get_my_mentorship_sessions() to authenticated;

create or replace function public.mentor_update_mentorship_session_status(
  p_session_id uuid,
  p_status text
)
returns table (
  id uuid,
  status text,
  mentor_notes text,
  updated_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session public.mentorship_sessions%rowtype;
  v_requested_start timestamp;
  v_requested_end timestamp;
  v_updated public.mentorship_sessions%rowtype;
begin
  if auth.uid() is null
    or public.current_app_role() <> 'mentor'
    or not public.is_active_account()
  then
    raise exception using errcode = '42501', message = 'MENTORSHIP_FORBIDDEN';
  end if;

  if p_session_id is null or p_status not in ('approved', 'rejected', 'completed') then
    raise exception using errcode = '22023', message = 'MENTORSHIP_INVALID_STATUS';
  end if;

  select *
  into v_session
  from public.mentorship_sessions s
  where s.id = p_session_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'MENTORSHIP_SESSION_NOT_FOUND';
  end if;

  if v_session.mentor_id <> auth.uid() then
    raise exception using errcode = '42501', message = 'MENTORSHIP_FORBIDDEN';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended(v_session.mentor_id::text || v_session.session_date::text, 0)
  );

  if not (
    (v_session.status = 'pending' and p_status in ('approved', 'rejected'))
    or (v_session.status = 'approved' and p_status = 'completed')
  ) then
    raise exception using errcode = 'P0001', message = 'MENTORSHIP_INVALID_TRANSITION';
  end if;

  if p_status = 'approved' then
    v_requested_start := v_session.session_date + v_session.start_time;
    v_requested_end := v_requested_start + make_interval(mins => v_session.duration_minutes);

    if exists (
      select 1
      from public.mentorship_sessions other
      where other.id <> v_session.id
        and other.mentor_id = v_session.mentor_id
        and other.session_date = v_session.session_date
        and other.status = 'approved'
        and (other.session_date + other.start_time) < v_requested_end
        and (other.session_date + other.start_time + make_interval(mins => other.duration_minutes)) > v_requested_start
    ) then
      raise exception using errcode = 'P0001', message = 'MENTORSHIP_SCHEDULE_CONFLICT';
    end if;
  end if;

  update public.mentorship_sessions
  set status = p_status
  where public.mentorship_sessions.id = v_session.id
  returning * into v_updated;

  return query
  select v_updated.id, v_updated.status, v_updated.mentor_notes, v_updated.updated_at;
exception
  when unique_violation then
    raise exception using errcode = 'P0001', message = 'MENTORSHIP_SCHEDULE_CONFLICT';
end;
$$;

comment on function public.mentor_update_mentorship_session_status(uuid, text) is
  'Atomically validates mentor ownership, allowed status transition, and interval overlap before updating mentorship session status.';
revoke all on function public.mentor_update_mentorship_session_status(uuid, text) from public, anon;
grant execute on function public.mentor_update_mentorship_session_status(uuid, text) to authenticated;

create or replace function public.mentor_update_mentorship_notes(
  p_session_id uuid,
  p_mentor_notes text
)
returns table (
  id uuid,
  status text,
  mentor_notes text,
  updated_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session public.mentorship_sessions%rowtype;
  v_trimmed text;
  v_updated public.mentorship_sessions%rowtype;
begin
  if auth.uid() is null
    or public.current_app_role() <> 'mentor'
    or not public.is_active_account()
  then
    raise exception using errcode = '42501', message = 'MENTORSHIP_FORBIDDEN';
  end if;

  v_trimmed := nullif(btrim(coalesce(p_mentor_notes, '')), '');
  if p_session_id is null or v_trimmed is null or char_length(v_trimmed) > 2000 then
    raise exception using errcode = '22023', message = 'MENTORSHIP_INVALID_NOTES';
  end if;

  select *
  into v_session
  from public.mentorship_sessions s
  where s.id = p_session_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'MENTORSHIP_SESSION_NOT_FOUND';
  end if;

  if v_session.mentor_id <> auth.uid() then
    raise exception using errcode = '42501', message = 'MENTORSHIP_FORBIDDEN';
  end if;

  if v_session.status not in ('approved', 'completed') then
    raise exception using errcode = 'P0001', message = 'MENTORSHIP_NOTES_NOT_ALLOWED';
  end if;

  update public.mentorship_sessions
  set mentor_notes = v_trimmed
  where public.mentorship_sessions.id = v_session.id
  returning * into v_updated;

  return query
  select v_updated.id, v_updated.status, v_updated.mentor_notes, v_updated.updated_at;
end;
$$;

comment on function public.mentor_update_mentorship_notes(uuid, text) is
  'Allows the assigned active mentor to add or update mentor_notes on approved or completed mentorship sessions.';
revoke all on function public.mentor_update_mentorship_notes(uuid, text) from public, anon;
grant execute on function public.mentor_update_mentorship_notes(uuid, text) to authenticated;

create or replace function public.replace_mentor_availability(
  p_slots jsonb
)
returns table (
  day_of_week smallint,
  start_time text,
  end_time text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_slot jsonb;
  v_day smallint;
  v_start time;
  v_end time;
begin
  if auth.uid() is null
    or public.current_app_role() <> 'mentor'
    or not public.is_active_account()
  then
    raise exception using errcode = '42501', message = 'MENTORSHIP_FORBIDDEN';
  end if;

  if p_slots is null or jsonb_typeof(p_slots) <> 'array' then
    raise exception using errcode = '22023', message = 'MENTORSHIP_INVALID_AVAILABILITY';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended('availability:' || auth.uid()::text, 0)
  );

  delete from public.mentor_availabilities a
  where a.mentor_id = auth.uid();

  for v_slot in select value from jsonb_array_elements(p_slots)
  loop
    if jsonb_typeof(v_slot) <> 'object'
      or not (v_slot ? 'dayOfWeek')
      or not (v_slot ? 'startTime')
      or not (v_slot ? 'endTime')
    then
      raise exception using errcode = '22023', message = 'MENTORSHIP_INVALID_AVAILABILITY';
    end if;

    v_day := (v_slot ->> 'dayOfWeek')::smallint;
    v_start := (v_slot ->> 'startTime')::time;
    v_end := (v_slot ->> 'endTime')::time;

    if v_day not between 0 and 6 or v_start >= v_end then
      raise exception using errcode = '22023', message = 'MENTORSHIP_INVALID_AVAILABILITY';
    end if;

    if exists (
      select 1
      from public.mentor_availabilities existing
      where existing.mentor_id = auth.uid()
        and existing.day_of_week = v_day
        and existing.start_time < v_end
        and existing.end_time > v_start
    ) then
      raise exception using errcode = 'P0001', message = 'MENTORSHIP_AVAILABILITY_OVERLAP';
    end if;

    insert into public.mentor_availabilities (mentor_id, day_of_week, start_time, end_time)
    values (auth.uid(), v_day, v_start, v_end);
  end loop;

  return query
  select
    a.day_of_week,
    to_char(a.start_time, 'HH24:MI'),
    to_char(a.end_time, 'HH24:MI')
  from public.mentor_availabilities a
  where a.mentor_id = auth.uid()
  order by a.day_of_week, a.start_time;
exception
  when invalid_text_representation or numeric_value_out_of_range then
    raise exception using errcode = '22023', message = 'MENTORSHIP_INVALID_AVAILABILITY';
  when unique_violation then
    raise exception using errcode = 'P0001', message = 'MENTORSHIP_AVAILABILITY_OVERLAP';
end;
$$;

comment on function public.replace_mentor_availability(jsonb) is
  'Atomically replaces the authenticated mentor weekly availability slots and rejects overlapping intervals.';
revoke all on function public.replace_mentor_availability(jsonb) from public, anon;
grant execute on function public.replace_mentor_availability(jsonb) to authenticated;
