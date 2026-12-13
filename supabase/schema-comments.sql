-- 씬업 작품별 댓글
-- Supabase SQL Editor에서 schema.sql 실행 후 이 파일을 실행하세요. 재실행해도 안전합니다.
--
-- 1) 댓글 목록은 비회원(anon) 포함 누구나 조회할 수 있습니다.
-- 2) 작성은 로그인한 회원만, user_id는 본인이어야 합니다.
-- 3) 삭제는 본인 또는 관리자(is_admin())만 할 수 있습니다. 수정은 허용하지 않습니다.

create table if not exists public.comments (
  id          uuid primary key default gen_random_uuid(),
  work_id     text not null,
  user_id     uuid not null references auth.users(id) on delete cascade,
  author_name text not null default '씬업 멤버',
  body        text not null check (char_length(btrim(body)) between 1 and 500),
  created_at  timestamptz not null default now()
);

alter table public.comments enable row level security;

-- RLS 정책만으로는 부족합니다. 테이블 권한(GRANT)이 없으면 anon 조회가
-- 42501 permission denied로 막혀 서버 댓글이 누구에게도 보이지 않습니다.
grant select on public.comments to anon, authenticated;
grant insert, delete on public.comments to authenticated;

drop policy if exists "comments_select_any" on public.comments;
create policy "comments_select_any"
  on public.comments for select to anon, authenticated
  using (true);

drop policy if exists "comments_insert_own" on public.comments;
create policy "comments_insert_own"
  on public.comments for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists "comments_delete_own_or_admin" on public.comments;
create policy "comments_delete_own_or_admin"
  on public.comments for delete to authenticated
  using (user_id = auth.uid() or public.is_admin());

create index if not exists idx_comments_work
  on public.comments (work_id, created_at desc);
