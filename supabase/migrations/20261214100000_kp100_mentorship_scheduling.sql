-- KP-100: career mentorship scheduling.
-- Mentors without configured availability use the default weekday schedule
-- (09:00-17:00, one-hour slots). Any custom availability replaces that default.

create table if not exists public.mentor_availabilities (
  id uuid primary key default gen_random_uuid(),
  mentor_id uuid not null references public.users (id) on delete cascade,
  day_of_week smallint not null check (day_of_week between 0 and 6),
  start_time time not null,
  end_time time not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint mentor_availabilities_time_order check (start_time < end_time),
  constraint mentor_availabilities_slot_unique
    unique (mentor_id, day_of_week, start_time)
);

comment on table public.mentor_availabilities is
  'Weekly mentor availability. If a mentor has no rows, booking uses weekdays 09:00-17:00.';
comment on column public.mentor_availabilities.day_of_week is
  'PostgreSQL day of week: 0=Sunday through 6=Saturday.';

create index if not exists mentor_availabilities_mentor_day_idx
  on public.mentor_availabilities (mentor_id, day_of_week, start_time);

drop trigger if exists mentor_availabilities_set_updated_at on public.mentor_availabilities;
create trigger mentor_availabilities_set_updated_at
before update on public.mentor_availabilities
for each row execute function public.set_updated_at();

alter table public.mentor_availabilities enable row level security;

drop policy if exists mentor_availabilities_select_active on public.mentor_availabilities;
create policy mentor_availabilities_select_active on public.mentor_availabilities
  for select to authenticated
  using (public.is_active_account());

drop policy if exists mentor_availabilities_insert_own on public.mentor_availabilities;
create policy mentor_availabilities_insert_own on public.mentor_availabilities
  for insert to authenticated
  with check (
    mentor_id = auth.uid()
    and public.current_app_role() = 'mentor'
    and public.is_active_account()
  );

drop policy if exists mentor_availabilities_update_own on public.mentor_availabilities;
create policy mentor_availabilities_update_own on public.mentor_availabilities
  for update to authenticated
  using (
    mentor_id = auth.uid()
    and public.current_app_role() = 'mentor'
    and public.is_active_account()
  )
  with check (
    mentor_id = auth.uid()
    and public.current_app_role() = 'mentor'
    and public.is_active_account()
  );

drop policy if exists mentor_availabilities_delete_own on public.mentor_availabilities;
create policy mentor_availabilities_delete_own on public.mentor_availabilities
  for delete to authenticated
  using (
    mentor_id = auth.uid()
    and public.current_app_role() = 'mentor'
    and public.is_active_account()
  );

revoke all on public.mentor_availabilities from anon, authenticated;
grant select on public.mentor_availabilities to authenticated;
grant insert (mentor_id, day_of_week, start_time, end_time)
  on public.mentor_availabilities to authenticated;
grant update (day_of_week, start_time, end_time)
  on public.mentor_availabilities to authenticated;
grant delete on public.mentor_availabilities to authenticated;

create table if not exists public.mentorship_sessions (
  id uuid primary key default gen_random_uuid(),
  jobseeker_id uuid not null references public.users (id) on delete cascade,
  mentor_id uuid not null references public.users (id) on delete cascade,
  session_date date not null,
  start_time time not null,
  duration_minutes smallint not null default 60 check (duration_minutes = 60),
  topic text not null check (char_length(btrim(topic)) between 5 and 1000),
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected', 'completed', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint mentorship_sessions_not_self check (jobseeker_id <> mentor_id),
  constraint mentorship_sessions_whole_hour check (extract(minute from start_time) = 0)
);

comment on table public.mentorship_sessions is
  'Career mentorship requests. Booking is created through create_mentorship_session so role, availability and conflicts are checked atomically.';
comment on column public.mentorship_sessions.status is
  'pending = waiting for mentor approval; approved, rejected, completed, cancelled are later lifecycle states.';
comment on column public.mentorship_sessions.duration_minutes is
  'KP-100 sessions use one-hour slots.';

create index if not exists mentorship_sessions_jobseeker_created_idx
  on public.mentorship_sessions (jobseeker_id, created_at desc);
create index if not exists mentorship_sessions_mentor_created_idx
  on public.mentorship_sessions (mentor_id, created_at desc);
create unique index if not exists mentorship_sessions_active_slot_unique
  on public.mentorship_sessions (mentor_id, session_date, start_time)
  where status in ('pending', 'approved');

drop trigger if exists mentorship_sessions_set_updated_at on public.mentorship_sessions;
create trigger mentorship_sessions_set_updated_at
before update on public.mentorship_sessions
for each row execute function public.set_updated_at();

alter table public.mentorship_sessions enable row level security;

drop policy if exists mentorship_sessions_select_participant on public.mentorship_sessions;
create policy mentorship_sessions_select_participant on public.mentorship_sessions
  for select to authenticated
  using (
    public.is_active_account()
    and (jobseeker_id = auth.uid() or mentor_id = auth.uid())
  );

revoke all on public.mentorship_sessions from anon, authenticated;
grant select (
  id, jobseeker_id, mentor_id, session_date, start_time, duration_minutes,
  topic, status, created_at, updated_at
) on public.mentorship_sessions to authenticated;

create or replace function public.list_active_mentors()
returns table (
  mentor_id uuid,
  mentor_name text,
  availability jsonb,
  uses_default_availability boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    u.id,
    u.full_name,
    case
      when exists (
        select 1
        from public.mentor_availabilities configured
        where configured.mentor_id = u.id
      ) then (
        select jsonb_agg(
          jsonb_build_object(
            'dayOfWeek', a.day_of_week,
            'startTime', to_char(a.start_time, 'HH24:MI'),
            'endTime', to_char(a.end_time, 'HH24:MI')
          )
          order by a.day_of_week, a.start_time
        )
        from public.mentor_availabilities a
        where a.mentor_id = u.id
      )
      else (
        select jsonb_agg(
          jsonb_build_object(
            'dayOfWeek', defaults.day_of_week,
            'startTime', '09:00',
            'endTime', '17:00'
          )
          order by defaults.day_of_week
        )
        from (values (1), (2), (3), (4), (5)) as defaults(day_of_week)
      )
    end,
    not exists (
      select 1
      from public.mentor_availabilities configured
      where configured.mentor_id = u.id
    )
  from public.users u
  where u.role = 'mentor'
    and u.account_status = 'active'
    and auth.uid() is not null
    and public.is_active_account()
  order by u.full_name;
$$;

comment on function public.list_active_mentors() is
  'Returns only active mentor IDs, names, and weekly availability to active authenticated users.';
revoke all on function public.list_active_mentors() from public, anon;
grant execute on function public.list_active_mentors() to authenticated;

create or replace function public.get_my_mentorship_sessions()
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
  created_at timestamptz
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
    s.created_at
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
  'Returns mentorship sessions and participant display names only to the authenticated jobseeker or mentor who participates in each session.';
revoke all on function public.get_my_mentorship_sessions() from public, anon;
grant execute on function public.get_my_mentorship_sessions() to authenticated;

create or replace function public.create_mentorship_session(
  p_mentor_id uuid,
  p_session_date date,
  p_start_time time,
  p_topic text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  created_id uuid;
  has_custom_availability boolean;
  slot_is_available boolean;
begin
  if auth.uid() is null
    or public.current_app_role() <> 'jobseeker'
    or not public.is_active_account()
  then
    raise exception using errcode = '42501', message = 'MENTORSHIP_FORBIDDEN';
  end if;

  if p_mentor_id is null or p_session_date is null or p_start_time is null
    or p_topic is null or char_length(btrim(p_topic)) not between 5 and 1000
  then
    raise exception using errcode = '22023', message = 'MENTORSHIP_INVALID_INPUT';
  end if;

  if not exists (
    select 1
    from public.users u
    where u.id = p_mentor_id
      and u.role = 'mentor'
      and u.account_status = 'active'
  ) then
    raise exception using errcode = 'P0002', message = 'MENTORSHIP_MENTOR_UNAVAILABLE';
  end if;

  if p_session_date < current_date
    or (p_session_date = current_date and p_start_time <= localtime)
    or extract(minute from p_start_time) <> 0
  then
    raise exception using errcode = '22023', message = 'MENTORSHIP_INVALID_SLOT';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended(p_mentor_id::text || p_session_date::text, 0)
  );

  select exists (
    select 1
    from public.mentor_availabilities a
    where a.mentor_id = p_mentor_id
  ) into has_custom_availability;

  if has_custom_availability then
    select exists (
      select 1
      from public.mentor_availabilities a
      where a.mentor_id = p_mentor_id
        and a.day_of_week = extract(dow from p_session_date)::smallint
        and p_start_time >= a.start_time
        and p_start_time + interval '1 hour' <= a.end_time
    ) into slot_is_available;
  else
    select
      extract(isodow from p_session_date) between 1 and 5
      and p_start_time >= time '09:00'
      and p_start_time + interval '1 hour' <= time '17:00'
    into slot_is_available;
  end if;

  if not slot_is_available then
    raise exception using errcode = 'P0001', message = 'MENTORSHIP_OUTSIDE_AVAILABILITY';
  end if;

  if exists (
    select 1
    from public.mentorship_sessions s
    where s.mentor_id = p_mentor_id
      and s.session_date = p_session_date
      and s.start_time = p_start_time
      and s.status in ('pending', 'approved')
  ) then
    raise exception using errcode = 'P0001', message = 'MENTORSHIP_SLOT_TAKEN';
  end if;

  insert into public.mentorship_sessions (
    jobseeker_id, mentor_id, session_date, start_time, topic, status
  )
  values (
    auth.uid(), p_mentor_id, p_session_date, p_start_time, btrim(p_topic), 'pending'
  )
  returning id into created_id;

  return created_id;
exception
  when unique_violation then
    raise exception using errcode = 'P0001', message = 'MENTORSHIP_SLOT_TAKEN';
end;
$$;

comment on function public.create_mentorship_session(uuid, date, time, text) is
  'Atomically validates jobseeker role, active mentor, weekly availability and slot uniqueness before creating a pending session.';
revoke all on function public.create_mentorship_session(uuid, date, time, text) from public, anon;
grant execute on function public.create_mentorship_session(uuid, date, time, text) to authenticated;
