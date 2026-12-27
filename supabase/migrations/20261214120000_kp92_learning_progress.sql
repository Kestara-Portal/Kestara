-- KP-92: track per-user learning activity and allow validated HTTP(S) links.

alter table public.training_materials
  drop constraint if exists training_materials_media_url_check;

alter table public.training_materials
  add constraint training_materials_media_url_check
  check (
    media_url is null
    or (media_url ~ '^https?://' and char_length(media_url) between 10 and 2048)
  );

create table public.learning_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete restrict,
  training_material_id uuid not null
    references public.training_materials (id) on delete restrict,
  status text not null default 'not_started'
    check (status in ('not_started', 'in_progress', 'completed')),
  started_at timestamptz,
  completed_at timestamptz,
  last_activity_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint learning_progress_status_timestamps_check check (
    (status = 'not_started' and started_at is null and completed_at is null)
    or (status = 'in_progress' and started_at is not null and completed_at is null)
    or (status = 'completed' and started_at is not null and completed_at is not null)
  ),
  constraint learning_progress_user_material_unique unique (user_id, training_material_id)
);

comment on table public.learning_progress is
  'Status aktivitas belajar per pengguna dan materi. Referensi dibatasi agar riwayat tidak terhapus diam-diam.';
comment on column public.learning_progress.status is
  'not_started, in_progress, atau completed. Baris tidak ada berarti belum dimulai.';

create index learning_progress_material_status_idx
  on public.learning_progress (training_material_id, status, updated_at desc);

create trigger learning_progress_set_updated_at
before update on public.learning_progress
for each row execute function public.set_updated_at();

alter table public.learning_progress enable row level security;

create policy learning_progress_select_own on public.learning_progress
  for select to authenticated
  using (user_id = auth.uid());

create policy learning_progress_select_admin on public.learning_progress
  for select to authenticated
  using (public.is_admin());

create policy learning_progress_insert_own on public.learning_progress
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and exists (
      select 1
      from public.training_materials material
      where material.id = training_material_id
        and material.is_published = true
    )
  );

create policy learning_progress_insert_admin on public.learning_progress
  for insert to authenticated
  with check (public.is_admin());

create policy learning_progress_update_own on public.learning_progress
  for update to authenticated
  using (
    user_id = auth.uid()
    and exists (
      select 1
      from public.training_materials material
      where material.id = training_material_id
        and material.is_published = true
    )
  )
  with check (
    user_id = auth.uid()
    and exists (
      select 1
      from public.training_materials material
      where material.id = training_material_id
        and material.is_published = true
    )
  );

create policy learning_progress_update_admin on public.learning_progress
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

revoke all on public.learning_progress from anon, authenticated;
grant select on public.learning_progress to authenticated;
grant insert (
  user_id,
  training_material_id,
  status,
  started_at,
  completed_at,
  last_activity_at
) on public.learning_progress to authenticated;
grant update (
  status,
  started_at,
  completed_at,
  last_activity_at
) on public.learning_progress to authenticated;
