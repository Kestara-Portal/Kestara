-- KP-96: archive training materials without deleting learner progress history.

alter table public.training_materials
  add column deleted_at timestamptz,
  add column deleted_by uuid references public.users (id) on delete set null;

create index training_materials_active_created_idx
  on public.training_materials (created_at desc)
  where deleted_at is null;

create index training_materials_deleted_at_idx
  on public.training_materials (deleted_at)
  where deleted_at is not null;

drop policy if exists training_materials_select_published on public.training_materials;
create policy training_materials_select_published on public.training_materials
  for select to authenticated
  using (is_published = true and deleted_at is null);

drop policy if exists training_materials_delete_admin on public.training_materials;
revoke delete on public.training_materials from anon, authenticated;

grant select (
  id,
  title,
  summary,
  content_type,
  content_body,
  media_url,
  category,
  skill_tag,
  estimated_minutes,
  is_published,
  created_by,
  created_at,
  updated_at,
  deleted_at,
  deleted_by
) on public.training_materials to authenticated;

grant update (deleted_at, deleted_by) on public.training_materials to authenticated;

create or replace function public.get_my_learning_history()
returns table (
  training_material_id uuid,
  title text,
  status text,
  last_activity_at timestamptz,
  completed_at timestamptz,
  deleted_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    progress.training_material_id,
    material.title,
    progress.status,
    progress.last_activity_at,
    progress.completed_at,
    material.deleted_at
  from public.learning_progress as progress
  join public.training_materials as material
    on material.id = progress.training_material_id
  where progress.user_id = auth.uid()
    and auth.uid() is not null
    and public.is_active_account()
  order by progress.last_activity_at desc, progress.training_material_id;
$$;

revoke all on function public.get_my_learning_history() from public, anon, authenticated;
grant execute on function public.get_my_learning_history() to authenticated;
