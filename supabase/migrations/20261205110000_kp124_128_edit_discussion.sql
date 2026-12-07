-- =============================================================================
-- Kestara: KP-124 / KP-128 mengubah postingan dan balasan sendiri (E08-U)
-- Migration: 20261205110000_kp124_128_edit_discussion
--
-- Mendukung:
--   * KP-124: penulis dapat mengubah isi postingan pembuka topiknya.
--   * KP-128: penulis dapat mengubah isi balasan atau pesannya sendiri.
--
-- Keputusan yang dipegang:
--   * forum_posts.body adalah satu-satunya kolom yang boleh diubah penulis.
--     Judul topik, kategori, status, dan kepemilikan tidak ikut terbuka, jadi
--     moderasi tetap di tangan admin dan bukan di sini.
--   * edited_at diisi trigger, bukan oleh klien, sehingga penulis tidak dapat
--     memalsukan atau menghapus jejak suntingan.
--   * UPDATE policy hanya berlaku untuk baris milik pemanggil (author_id =
--     auth.uid()), akun aktif, dan status published. RLS dan GRANT kolom sama
--     sama menolak, jadi service aplikasi bukan satu-satunya penjaga.
--   * updated_at sudah diisi trigger forum_posts_set_updated_at dari migrasi
--     KP-119; migrasi ini menambah edited_at tanpa menyentuhnya.
-- =============================================================================

alter table public.forum_posts
  add column if not exists edited_at timestamptz;

comment on column public.forum_posts.edited_at is
  'Diisi trigger setiap kali isi postingan diubah. Null berarti belum pernah diedit.';

-- -----------------------------------------------------------------------------
-- Trigger edited_at
-- -----------------------------------------------------------------------------
create or replace function public.forum_posts_mark_edited()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.edited_at := now();
  return new;
end;
$$;

comment on function public.forum_posts_mark_edited() is
  'Menandai postingan forum sebagai sudah diedit. Nilai tidak dapat dikirim klien.';

revoke all on function public.forum_posts_mark_edited() from public;

drop trigger if exists forum_posts_mark_edited on public.forum_posts;
create trigger forum_posts_mark_edited
before update on public.forum_posts
for each row execute function public.forum_posts_mark_edited();

-- -----------------------------------------------------------------------------
-- Row Level Security: penulis hanya boleh mengubah barisnya sendiri.
-- -----------------------------------------------------------------------------
drop policy if exists forum_posts_update_author on public.forum_posts;
create policy forum_posts_update_author on public.forum_posts
  for update to authenticated
  using (
    author_id = auth.uid()
    and status = 'published'
    and public.is_active_account()
  )
  with check (
    author_id = auth.uid()
    and status = 'published'
  );

-- -----------------------------------------------------------------------------
-- Grants: hanya kolom body. status, author_id, topic_id, dan edited_at tidak
-- pernah dapat ditulis langsung oleh klien.
-- -----------------------------------------------------------------------------
revoke update on public.forum_posts from anon, authenticated;
grant update (body) on public.forum_posts to authenticated;
