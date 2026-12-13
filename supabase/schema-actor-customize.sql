-- 씬업 배우 페이지 꾸미기
-- Supabase SQL Editor에서 schema.sql 실행 후 이 파일을 실행하세요. 재실행해도 안전합니다.
--
-- 1) 꾸미기 설정은 비회원(anon) 포함 누구나 조회할 수 있습니다(공개 페이지 디자인).
-- 2) 저장·수정은 로그인한 본인만 할 수 있습니다(user_id = 본인).
-- 3) 삭제는 본인 또는 관리자(is_admin())만 할 수 있습니다.
-- style(jsonb): {theme, accent, backgroundImage, headline, gallery[], sns{}, videoUrl}

create table if not exists public.actor_page_customizations (
  actor_key   text primary key,
  user_id     uuid not null references auth.users(id) on delete cascade,
  owner_email text not null default '',
  style       jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

alter table public.actor_page_customizations enable row level security;

drop policy if exists "actor_customize_select_any" on public.actor_page_customizations;
create policy "actor_customize_select_any"
  on public.actor_page_customizations for select to anon, authenticated
  using (true);

drop policy if exists "actor_customize_insert_own" on public.actor_page_customizations;
create policy "actor_customize_insert_own"
  on public.actor_page_customizations for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists "actor_customize_update_own" on public.actor_page_customizations;
create policy "actor_customize_update_own"
  on public.actor_page_customizations for update to authenticated
  using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid() or public.is_admin());

drop policy if exists "actor_customize_delete_own_or_admin" on public.actor_page_customizations;
create policy "actor_customize_delete_own_or_admin"
  on public.actor_page_customizations for delete to authenticated
  using (user_id = auth.uid() or public.is_admin());

create index if not exists idx_actor_customize_user
  on public.actor_page_customizations (user_id);
