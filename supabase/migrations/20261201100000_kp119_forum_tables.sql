-- =============================================================================
-- Kestara: KP-119 tabel forum komunitas (E08)
-- Migration: 20261201100000_kp119_forum_tables
--
-- Mendukung KP-116 (buat topik) dan KP-120 (baca topik dan balasan).
--   * public.forum_topics: wadah topik diskusi
--   * public.forum_posts: isi topik dan balasan (parent_post_id nullable)
--
-- Keputusan yang dipegang:
--   * Penulisan hanya lewat RPC create_forum_topic, tanpa grant insert langsung.
--   * Edit, hapus, dan moderasi belum diputuskan (TBD di
--     docs/database/database-schema.md), jadi tidak ada policy update/delete.
--   * on delete restrict: riwayat forum tidak hilang diam-diam (OPEN-008).
--   * Kategori berupa teks opsional karena daftar kategori belum ada di docs.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- public.forum_topics
-- -----------------------------------------------------------------------------
create table if not exists public.forum_topics (
  id         uuid primary key default gen_random_uuid(),
  author_id  uuid not null references public.users (id) on delete restrict,
  title      text not null
               check (char_length(btrim(title)) between 3 and 150),
  category   text
               check (category is null or char_length(btrim(category)) between 1 and 60),
  status     text not null default 'published'
               check (status in ('published', 'hidden', 'removed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.forum_topics is
  'Topik diskusi komunitas. Isi topik ada di forum_posts.';
comment on column public.forum_topics.status is
  'published | hidden | removed. Moderasi belum diputuskan, saat ini hanya published yang dibuat.';

create index if not exists forum_topics_status_created_idx
  on public.forum_topics (status, created_at desc);
create index if not exists forum_topics_author_idx
  on public.forum_topics (author_id);

drop trigger if exists forum_topics_set_updated_at on public.forum_topics;
create trigger forum_topics_set_updated_at
before update on public.forum_topics
for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- public.forum_posts
-- -----------------------------------------------------------------------------
create table if not exists public.forum_posts (
  id             uuid primary key default gen_random_uuid(),
  topic_id       uuid not null references public.forum_topics (id) on delete restrict,
  author_id      uuid not null references public.users (id) on delete restrict,
  parent_post_id uuid references public.forum_posts (id) on delete restrict,
  body           text not null
                   check (char_length(btrim(body)) between 10 and 5000),
  status         text not null default 'published'
                   check (status in ('published', 'hidden', 'removed')),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

comment on table public.forum_posts is
  'Postingan pertama sebuah topik dan balasannya. parent_post_id kosong untuk postingan pertama.';
comment on column public.forum_posts.parent_post_id is
  'Diisi untuk balasan. Aturan bahwa induk harus satu topik belum ditegakkan, ditentukan di PBI balasan.';

create index if not exists forum_posts_topic_created_idx
  on public.forum_posts (topic_id, created_at);
create index if not exists forum_posts_author_idx
  on public.forum_posts (author_id);
create index if not exists forum_posts_parent_idx
  on public.forum_posts (parent_post_id);

drop trigger if exists forum_posts_set_updated_at on public.forum_posts;
create trigger forum_posts_set_updated_at
before update on public.forum_posts
for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Row Level Security
-- Pengguna terautentikasi hanya membaca konten berstatus published.
-- Konten hidden atau removed tidak boleh sampai ke pembaca biasa (E08-R).
-- -----------------------------------------------------------------------------
alter table public.forum_topics enable row level security;
alter table public.forum_posts enable row level security;

drop policy if exists forum_topics_select_published on public.forum_topics;
create policy forum_topics_select_published on public.forum_topics
  for select to authenticated
  using (status = 'published');

drop policy if exists forum_posts_select_published on public.forum_posts;
create policy forum_posts_select_published on public.forum_posts
  for select to authenticated
  using (
    status = 'published'
    and exists (
      select 1
      from public.forum_topics t
      where t.id = forum_posts.topic_id
        and t.status = 'published'
    )
  );

-- -----------------------------------------------------------------------------
-- Grants: hanya baca. Menulis lewat RPC di bawah.
-- -----------------------------------------------------------------------------
revoke all on public.forum_topics from anon, authenticated;
revoke all on public.forum_posts from anon, authenticated;
grant select on public.forum_topics to authenticated;
grant select on public.forum_posts to authenticated;

-- -----------------------------------------------------------------------------
-- Buat topik beserta postingan pertamanya secara atomik.
-- Urutan cek mengikuti create_job_with_skills: sesi, akun aktif, role, input.
-- SECURITY DEFINER, jadi author_id selalu auth.uid() dan tidak pernah dari client.
-- -----------------------------------------------------------------------------
create or replace function public.create_forum_topic(
  p_title text,
  p_category text,
  p_body text
)
returns uuid
language plpgsql
security definer
set search_path = ''
set row_security = on
as $$
declare
  v_topic_id uuid;
  v_category text;
begin
  if auth.uid() is null then
    raise exception 'unauthenticated' using errcode = '42501';
  end if;
  if not public.is_active_account() then
    raise exception 'inactive account' using errcode = '42501';
  end if;
  if not public.can_manage_professional_data() then
    raise exception 'role cannot create forum topics' using errcode = '42501';
  end if;
  if p_title is null or char_length(btrim(p_title)) not between 3 and 150 then
    raise exception 'invalid topic title' using errcode = '22023';
  end if;
  if p_body is null or char_length(btrim(p_body)) not between 10 and 5000 then
    raise exception 'invalid topic body' using errcode = '22023';
  end if;

  v_category := nullif(btrim(coalesce(p_category, '')), '');
  if v_category is not null and char_length(v_category) > 60 then
    raise exception 'invalid topic category' using errcode = '22023';
  end if;

  insert into public.forum_topics (author_id, title, category)
  values (auth.uid(), btrim(p_title), v_category)
  returning id into v_topic_id;

  insert into public.forum_posts (topic_id, author_id, body)
  values (v_topic_id, auth.uid(), btrim(p_body));

  return v_topic_id;
end;
$$;

comment on function public.create_forum_topic(text, text, text) is
  'Membuat topik forum dan postingan pertamanya secara atomik untuk jobseeker, mentor, atau recruiter aktif.';

revoke all on function public.create_forum_topic(text, text, text) from public;
revoke all on function public.create_forum_topic(text, text, text) from anon;
grant execute on function public.create_forum_topic(text, text, text) to authenticated;