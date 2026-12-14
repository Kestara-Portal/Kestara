-- =============================================================================
-- Kestara: KP-120 nama penulis untuk membaca forum (E08-R)
-- Migration: 20261203100000_kp120_forum_author_names
--
-- public.users hanya bisa dibaca pemilik, admin, dan recruiter yang menyaring
-- pelamarnya, sehingga pembaca forum tidak bisa mengambil nama penulis lewat
-- RLS. Fungsi ini memberi HANYA id dan full_name, dan hanya untuk pengguna yang
-- punya konten forum berstatus published. Email, telepon, dan bio tidak ikut.
-- Persetujuan: nama penulis tampil ke semua akun yang login (disetujui Dwi).
-- =============================================================================

create or replace function public.forum_author_names(p_author_ids uuid[])
returns table (author_id uuid, author_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select u.id, u.full_name
  from public.users u
  where auth.uid() is not null
    and public.is_active_account()
    and u.id = any (p_author_ids)
    and (
      exists (
        select 1
        from public.forum_topics t
        where t.author_id = u.id
          and t.status = 'published'
      )
      or exists (
        select 1
        from public.forum_posts p
        where p.author_id = u.id
          and p.status = 'published'
      )
    );
$$;

comment on function public.forum_author_names(uuid[]) is
  'Mengembalikan id dan nama penulis konten forum published untuk pengguna aktif. Tidak membuka kolom lain dari public.users.';

revoke all on function public.forum_author_names(uuid[]) from public;
revoke all on function public.forum_author_names(uuid[]) from anon;
grant execute on function public.forum_author_names(uuid[]) to authenticated;