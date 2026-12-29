create or replace function public.auto_verify_company_membership_demo()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_id uuid;
begin
  select id into v_admin_id
  from public.users
  where role = 'admin' and id <> new.user_id
  order by created_at asc
  limit 1;

  if v_admin_id is null then
    raise exception 'admin account is required to verify company membership (run npm run seed:users first)'
      using errcode = '22023';
  end if;

  new.membership_status := 'verified';
  new.verified_at := now();
  new.verified_by := v_admin_id;
  new.revoked_at := null;
  new.revoked_by := null;

  return new;
end;
$$;

drop trigger if exists trg_auto_verify_demo on public.company_memberships;
create trigger trg_auto_verify_demo
before insert on public.company_memberships
for each row execute function public.auto_verify_company_membership_demo();

-- Langsung verifikasi semua baris pending yang sudah terlanjur ada (jika admin tersedia).
update public.company_memberships m
set membership_status = 'verified',
    verified_at = now(),
    verified_by = (
      select id from public.users u
      where u.role = 'admin' and u.id <> m.user_id
      order by u.created_at asc
      limit 1
    )
where m.membership_status = 'pending'
  and exists (
    select 1 from public.users u
    where u.role = 'admin' and u.id <> m.user_id
  );