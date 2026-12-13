-- 씬업 문의 (About/문의 페이지 → 관리자페이지)
-- Supabase SQL Editor에서 schema.sql 실행 후 이 파일을 실행하세요. 재실행해도 안전합니다.
--
-- 1) 비회원(anon)도 문의를 남길 수 있습니다. 단, user_id는 비어 있거나 본인이어야 합니다.
-- 2) 본인 문의는 본인만, 전체 문의는 관리자(is_admin())만 조회할 수 있습니다.
-- 3) 답변·처리 상태 변경과 삭제는 관리자만 할 수 있습니다.

create table if not exists public.inquiries (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid references auth.users(id) on delete set null,
  email       text not null default '',
  name        text not null default '',
  category    text not null default '일반 문의',
  title       text not null,
  body        text not null,
  contact     text not null default '',
  status      text not null default 'pending'
              check (status in ('pending', 'answered', 'closed')),
  answer      text not null default '',
  answered_at timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

alter table public.inquiries enable row level security;

drop policy if exists "inquiries_insert_any" on public.inquiries;
create policy "inquiries_insert_any"
  on public.inquiries for insert to anon, authenticated
  with check (user_id is null or user_id = auth.uid());

drop policy if exists "inquiries_select_own_or_admin" on public.inquiries;
create policy "inquiries_select_own_or_admin"
  on public.inquiries for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists "inquiries_update_admin" on public.inquiries;
create policy "inquiries_update_admin"
  on public.inquiries for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "inquiries_delete_admin" on public.inquiries;
create policy "inquiries_delete_admin"
  on public.inquiries for delete to authenticated
  using (public.is_admin());

create index if not exists idx_inquiries_user
  on public.inquiries (user_id, created_at desc);
create index if not exists idx_inquiries_status
  on public.inquiries (status, created_at desc);
