-- =============================================================================
-- Kestara — E07-D: Mentorship Session Cancellation & Soft Delete (KP-112)
-- Migration: 20261214110000_kp112_mentorship_cancel_soft_delete.sql
--
-- Extends public.mentorship_sessions (created by KP-100) with:
--   1. Audit columns for cancellation and soft delete (no hard delete).
--   2. Updated get_my_mentorship_sessions() excluding soft-deleted rows.
--   3. Column-level UPDATE grants and participant RLS UPDATE policy.
--   4. BEFORE UPDATE trigger enforcing status transitions, actor, now(),
--      and immutable columns even on direct table updates.
--   5. SECURITY INVOKER RPCs: cancel_mentorship_session & soft_delete_mentorship_session.
--   6. AFTER UPDATE OF status trigger inserting atomic notifications on cancel
--      without widening public.notifications INSERT RLS.
-- =============================================================================

alter table public.mentorship_sessions
  add column if not exists cancelled_at timestamptz,
  add column if not exists cancelled_by uuid references public.users (id) on delete set null,
  add column if not exists cancellation_reason text,
  add column if not exists deleted_at timestamptz,
  add column if not exists deleted_by uuid references public.users (id) on delete set null;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'mentorship_sessions_cancellation_reason_length'
  ) then
    alter table public.mentorship_sessions
      add constraint mentorship_sessions_cancellation_reason_length
      check (cancellation_reason is null or char_length(cancellation_reason) <= 500);
  end if;
end;
$$;

create index if not exists mentorship_sessions_jobseeker_active_idx
  on public.mentorship_sessions (jobseeker_id, session_date desc, start_time desc)
  where deleted_at is null;

create index if not exists mentorship_sessions_mentor_active_idx
  on public.mentorship_sessions (mentor_id, session_date desc, start_time desc)
  where deleted_at is null;

-- Update KP-100 read RPC to exclude soft-deleted sessions from active listings.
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
    and s.deleted_at is null
  order by s.session_date desc, s.start_time desc, s.created_at desc;
$$;

revoke all on function public.get_my_mentorship_sessions() from public, anon;
grant execute on function public.get_my_mentorship_sessions() to authenticated;

-- -----------------------------------------------------------------------------
-- RLS & Column-Level Grants (No DELETE grant for authenticated/anon)
-- -----------------------------------------------------------------------------
drop policy if exists mentorship_sessions_update_participant on public.mentorship_sessions;
create policy mentorship_sessions_update_participant on public.mentorship_sessions
  for update to authenticated
  using (
    public.is_active_account()
    and public.current_app_role() in ('jobseeker', 'mentor')
    and (jobseeker_id = auth.uid() or mentor_id = auth.uid())
  )
  with check (
    public.is_active_account()
    and public.current_app_role() in ('jobseeker', 'mentor')
    and (jobseeker_id = auth.uid() or mentor_id = auth.uid())
  );

grant select (
  cancelled_at, cancelled_by, cancellation_reason, deleted_at, deleted_by
) on public.mentorship_sessions to authenticated;

grant update (
  status, cancelled_at, cancelled_by, cancellation_reason, deleted_at, deleted_by
) on public.mentorship_sessions to authenticated;

-- -----------------------------------------------------------------------------
-- BEFORE UPDATE Trigger: enforces business rules, now(), and column immutability
-- -----------------------------------------------------------------------------
create or replace function public.enforce_mentorship_session_update_rules()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_scheduled_start timestamptz;
  v_trimmed_reason text;
begin
  if new.id is distinct from old.id
    or new.jobseeker_id is distinct from old.jobseeker_id
    or new.mentor_id is distinct from old.mentor_id
    or new.session_date is distinct from old.session_date
    or new.start_time is distinct from old.start_time
    or new.duration_minutes is distinct from old.duration_minutes
    or new.topic is distinct from old.topic
    or new.created_at is distinct from old.created_at
  then
    raise exception using errcode = '42501', message = 'FORBIDDEN: immutable columns cannot be modified';
  end if;

  if old.deleted_at is not null then
    raise exception using errcode = 'P0001', message = 'CONFLICT_ALREADY_DELETED';
  end if;

  if auth.uid() is null
    or not public.is_active_account()
    or public.current_app_role() not in ('jobseeker', 'mentor')
    or auth.uid() not in (old.jobseeker_id, old.mentor_id)
  then
    raise exception using errcode = '42501', message = 'FORBIDDEN';
  end if;

  -- Branch 1: Cancellation
  if new.status = 'cancelled' and old.status is distinct from 'cancelled' then
    if old.status not in ('requested', 'pending', 'approved') then
      raise exception using errcode = 'P0001', message = 'CONFLICT_STATUS';
    end if;

    v_scheduled_start := (old.session_date + old.start_time) at time zone 'Asia/Jakarta';
    if v_scheduled_start <= now() then
      raise exception using errcode = 'P0001', message = 'CONFLICT_PAST_START';
    end if;

    if new.deleted_at is distinct from old.deleted_at
      or new.deleted_by is distinct from old.deleted_by
    then
      raise exception using errcode = '22023', message = 'VALIDATION_ERROR';
    end if;

    v_trimmed_reason := nullif(btrim(new.cancellation_reason), '');
    if v_trimmed_reason is not null and char_length(v_trimmed_reason) > 500 then
      raise exception using errcode = '22023', message = 'VALIDATION_ERROR';
    end if;

    new.cancellation_reason := v_trimmed_reason;
    new.cancelled_at := now();
    new.cancelled_by := auth.uid();
    return new;
  end if;

  -- Branch 2: Soft Delete
  if new.deleted_at is not null and old.deleted_at is null then
    if old.status not in ('cancelled', 'rejected') then
      raise exception using errcode = 'P0001', message = 'CONFLICT_STATUS';
    end if;

    if new.status is distinct from old.status
      or new.cancelled_at is distinct from old.cancelled_at
      or new.cancelled_by is distinct from old.cancelled_by
      or new.cancellation_reason is distinct from old.cancellation_reason
    then
      raise exception using errcode = '22023', message = 'VALIDATION_ERROR';
    end if;

    new.deleted_at := now();
    new.deleted_by := auth.uid();
    return new;
  end if;

  -- Preserve valid non-KP-112 transitions (e.g., E07-U approval/rejection/completion)
  -- while preventing tampering with KP-112 audit columns.
  if new.cancelled_at is distinct from old.cancelled_at
    or new.cancelled_by is distinct from old.cancelled_by
    or new.cancellation_reason is distinct from old.cancellation_reason
    or new.deleted_at is distinct from old.deleted_at
    or new.deleted_by is distinct from old.deleted_by
  then
    raise exception using errcode = '42501', message = 'FORBIDDEN';
  end if;

  return new;
end;
$$;

drop trigger if exists mentorship_sessions_enforce_update on public.mentorship_sessions;
create trigger mentorship_sessions_enforce_update
before update on public.mentorship_sessions
for each row execute function public.enforce_mentorship_session_update_rules();

revoke all on function public.enforce_mentorship_session_update_rules() from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- AFTER UPDATE Trigger: atomic notification on valid cancellation only
-- -----------------------------------------------------------------------------
create or replace function public.notify_on_mentorship_session_cancelled()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_recipient_id uuid;
  v_message text;
begin
  if new.cancelled_by = new.mentor_id then
    v_recipient_id := new.jobseeker_id;
    v_message := 'Mentor membatalkan jadwal sesi bimbingan pada '
      || to_char(new.session_date, 'DD Mon YYYY')
      || ' pukul '
      || to_char(new.start_time, 'HH24:MI')
      || '.';
  else
    v_recipient_id := new.mentor_id;
    v_message := 'Pencari kerja membatalkan jadwal sesi bimbingan pada '
      || to_char(new.session_date, 'DD Mon YYYY')
      || ' pukul '
      || to_char(new.start_time, 'HH24:MI')
      || '.';
  end if;

  if not exists (
    select 1
    from public.notifications n
    where n.user_id = v_recipient_id
      and n.type = 'mentorship_cancelled'
      and n.reference_id = new.id
  ) then
    insert into public.notifications (
      user_id,
      title,
      message,
      type,
      reference_id
    )
    values (
      v_recipient_id,
      'Sesi Bimbingan Dibatalkan',
      v_message,
      'mentorship_cancelled',
      new.id
    );
  end if;

  return new;
end;
$$;

drop trigger if exists mentorship_sessions_notify_cancelled on public.mentorship_sessions;
create trigger mentorship_sessions_notify_cancelled
after update of status on public.mentorship_sessions
for each row
when (old.status is distinct from new.status and new.status = 'cancelled')
execute function public.notify_on_mentorship_session_cancelled();

revoke all on function public.notify_on_mentorship_session_cancelled() from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- SECURITY INVOKER RPCs: cancel_mentorship_session & soft_delete_mentorship_session
-- -----------------------------------------------------------------------------
create or replace function public.cancel_mentorship_session(
  p_session_id uuid,
  p_reason text default null
)
returns table (
  id uuid,
  status text,
  cancelled_at timestamptz,
  cancelled_by uuid,
  cancellation_reason text
)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_existing public.mentorship_sessions%rowtype;
  v_trimmed_reason text;
  v_updated record;
begin
  if auth.uid() is null
    or not public.is_active_account()
    or public.current_app_role() not in ('jobseeker', 'mentor')
  then
    raise exception using errcode = '42501', message = 'FORBIDDEN';
  end if;

  if p_session_id is null then
    raise exception using errcode = '22023', message = 'VALIDATION_ERROR';
  end if;

  v_trimmed_reason := nullif(btrim(p_reason), '');
  if v_trimmed_reason is not null and char_length(v_trimmed_reason) > 500 then
    raise exception using errcode = '22023', message = 'VALIDATION_ERROR';
  end if;

  update public.mentorship_sessions s
  set
    status = 'cancelled',
    cancelled_at = now(),
    cancelled_by = auth.uid(),
    cancellation_reason = v_trimmed_reason
  where s.id = p_session_id
    and (s.jobseeker_id = auth.uid() or s.mentor_id = auth.uid())
    and s.status in ('requested', 'pending', 'approved')
    and s.deleted_at is null
    and ((s.session_date + s.start_time) at time zone 'Asia/Jakarta') > now()
  returning
    s.id,
    s.status,
    s.cancelled_at,
    s.cancelled_by,
    s.cancellation_reason
  into v_updated;

  if found then
    return query select
      v_updated.id,
      v_updated.status,
      v_updated.cancelled_at,
      v_updated.cancelled_by,
      v_updated.cancellation_reason;
    return;
  end if;

  select *
  into v_existing
  from public.mentorship_sessions s
  where s.id = p_session_id;

  if not found or auth.uid() not in (v_existing.jobseeker_id, v_existing.mentor_id) then
    raise exception using errcode = 'P0002', message = 'NOT_FOUND';
  end if;

  if v_existing.deleted_at is not null then
    raise exception using errcode = 'P0001', message = 'CONFLICT_ALREADY_DELETED';
  end if;

  if v_existing.status not in ('requested', 'pending', 'approved') then
    raise exception using errcode = 'P0001', message = 'CONFLICT_STATUS';
  end if;

  raise exception using errcode = 'P0001', message = 'CONFLICT_PAST_START';
end;
$$;

revoke all on function public.cancel_mentorship_session(uuid, text) from public, anon;
grant execute on function public.cancel_mentorship_session(uuid, text) to authenticated;

create or replace function public.soft_delete_mentorship_session(
  p_session_id uuid
)
returns table (
  id uuid,
  status text,
  deleted_at timestamptz,
  deleted_by uuid
)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_existing public.mentorship_sessions%rowtype;
  v_updated record;
begin
  if auth.uid() is null
    or not public.is_active_account()
    or public.current_app_role() not in ('jobseeker', 'mentor')
  then
    raise exception using errcode = '42501', message = 'FORBIDDEN';
  end if;

  if p_session_id is null then
    raise exception using errcode = '22023', message = 'VALIDATION_ERROR';
  end if;

  update public.mentorship_sessions s
  set
    deleted_at = now(),
    deleted_by = auth.uid()
  where s.id = p_session_id
    and (s.jobseeker_id = auth.uid() or s.mentor_id = auth.uid())
    and s.status in ('cancelled', 'rejected')
    and s.deleted_at is null
  returning
    s.id,
    s.status,
    s.deleted_at,
    s.deleted_by
  into v_updated;

  if found then
    return query select
      v_updated.id,
      v_updated.status,
      v_updated.deleted_at,
      v_updated.deleted_by;
    return;
  end if;

  select *
  into v_existing
  from public.mentorship_sessions s
  where s.id = p_session_id;

  if not found or auth.uid() not in (v_existing.jobseeker_id, v_existing.mentor_id) then
    raise exception using errcode = 'P0002', message = 'NOT_FOUND';
  end if;

  if v_existing.deleted_at is not null then
    raise exception using errcode = 'P0001', message = 'CONFLICT_ALREADY_DELETED';
  end if;

  raise exception using errcode = 'P0001', message = 'CONFLICT_STATUS';
end;
$$;

revoke all on function public.soft_delete_mentorship_session(uuid) from public, anon;
grant execute on function public.soft_delete_mentorship_session(uuid) to authenticated;
