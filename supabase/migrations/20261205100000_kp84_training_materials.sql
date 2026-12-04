-- =============================================================================
-- Kestara: KP-84 / KP-88 materi pelatihan (E03)
-- Migration: 20261205100000_kp84_training_materials
--
-- Mendukung:
--   * KP-84 (E03-C/U/D): admin membuat, mengubah, menerbitkan, dan menghapus
--     materi micro-learning.
--   * KP-88 (E03-R): jobseeker membaca materi yang sudah diterbitkan.
--
-- Keputusan yang dipegang:
--   * Satu tabel `training_materials`. Progres belajar belum diputuskan
--     (docs/database/database-schema.md, OPEN: model progres), jadi tidak ada
--     tabel progres dan tidak ada angka progres palsu di UI.
--   * Admin memakai RLS biasa (is_admin()), bukan RPC: kolom yang boleh ditulis
--     sudah dibatasi GRANT per kolom, dan created_by tidak termasuk.
--   * Materi baru default draf (is_published = false), sesuai E03-C butir 1.
--   * Isi materi: tipe video wajib punya media_url, tipe article/module wajib
--     punya content_body. Aturan ini sama dengan validasi Zod di aplikasi.
--   * on delete restrict pada created_by: riwayat pembuat materi tidak hilang.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- public.training_materials
-- -----------------------------------------------------------------------------
create table if not exists public.training_materials (
  id                uuid primary key default gen_random_uuid(),
  title             text not null
                      check (char_length(btrim(title)) between 3 and 150),
  summary           text not null
                      check (char_length(btrim(summary)) between 10 and 400),
  content_type      text not null
                      check (content_type in ('article', 'video', 'module')),
  content_body      text
                      check (
                        content_body is null
                        or char_length(btrim(content_body)) between 20 and 20000
                      ),
  media_url         text
                      check (
                        media_url is null
                        or (media_url ~ '^https://' and char_length(media_url) between 10 and 2048)
                      ),
  category          text
                      check (category is null or char_length(btrim(category)) between 1 and 60),
  skill_tag         text
                      check (skill_tag is null or char_length(btrim(skill_tag)) between 1 and 60),
  estimated_minutes integer
                      check (estimated_minutes is null or estimated_minutes between 1 and 600),
  is_published      boolean not null default false,
  created_by        uuid not null references public.users (id) on delete restrict,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint training_materials_content_present check (
    (content_type = 'video' and media_url is not null)
    or (content_type <> 'video' and content_body is not null)
  )
);

comment on table public.training_materials is
  'Materi micro-learning. Admin mengelola, pengguna terautentikasi hanya membaca baris is_published.';
comment on column public.training_materials.content_type is
  'article | video | module. video wajib media_url, article/module wajib content_body.';
comment on column public.training_materials.content_body is
  'Isi teks materi. Ditampilkan sebagai teks biasa, bukan HTML.';
comment on column public.training_materials.estimated_minutes is
  'Perkiraan waktu baca/tonton dalam menit. Null berarti belum dicantumkan, bukan 0.';
comment on column public.training_materials.is_published is
  'false = draf, hanya terlihat admin. true = terbit, terlihat semua pengguna terautentikasi.';

create index if not exists training_materials_published_created_idx
  on public.training_materials (is_published, created_at desc);
create index if not exists training_materials_category_idx
  on public.training_materials (category);
create index if not exists training_materials_created_by_idx
  on public.training_materials (created_by);

drop trigger if exists training_materials_set_updated_at on public.training_materials;
create trigger training_materials_set_updated_at
before update on public.training_materials
for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Row Level Security
--   * admin: SELECT, INSERT, UPDATE, DELETE penuh lewat public.is_admin().
--   * pengguna terautentikasi lain: hanya SELECT baris is_published = true.
--   * anon: tidak mendapat grant apa pun.
-- -----------------------------------------------------------------------------
alter table public.training_materials enable row level security;

drop policy if exists training_materials_select_published on public.training_materials;
create policy training_materials_select_published on public.training_materials
  for select to authenticated
  using (is_published = true);

drop policy if exists training_materials_select_admin on public.training_materials;
create policy training_materials_select_admin on public.training_materials
  for select to authenticated
  using (public.is_admin());

drop policy if exists training_materials_insert_admin on public.training_materials;
create policy training_materials_insert_admin on public.training_materials
  for insert to authenticated
  with check (public.is_admin() and created_by = auth.uid());

drop policy if exists training_materials_update_admin on public.training_materials;
create policy training_materials_update_admin on public.training_materials
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists training_materials_delete_admin on public.training_materials;
create policy training_materials_delete_admin on public.training_materials
  for delete to authenticated
  using (public.is_admin());

-- -----------------------------------------------------------------------------
-- Grants
-- SELECT: semua kolom, karena pembaca hanya melihat baris terbit lewat RLS.
-- INSERT/UPDATE: per kolom, created_by hanya boleh diisi saat INSERT dan tidak
-- pernah boleh diubah. DELETE: hak baris tetap dibatasi policy admin.
-- -----------------------------------------------------------------------------
revoke all on public.training_materials from anon, authenticated;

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
  updated_at
) on public.training_materials to authenticated;

grant insert (
  title,
  summary,
  content_type,
  content_body,
  media_url,
  category,
  skill_tag,
  estimated_minutes,
  is_published,
  created_by
) on public.training_materials to authenticated;

grant update (
  title,
  summary,
  content_type,
  content_body,
  media_url,
  category,
  skill_tag,
  estimated_minutes,
  is_published
) on public.training_materials to authenticated;

grant delete on public.training_materials to authenticated;
