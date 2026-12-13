-- 씬업 배우 본인 확인 / 기존 배우 페이지 넘겨주기
-- Supabase SQL Editor에서 schema.sql 실행 후 이 파일을 실행하세요. 재실행해도 안전합니다.
--
-- 1) 이미 등록된 배우가 회원가입하면 가입 정보(이름·생년월일·성별)로 후보를 찾습니다.
-- 2) 이름+생년월일이 정확히 맞으면 status='approved'로 바로 연결되고,
--    애매하면 status='pending'으로 관리자 검토를 거칩니다.
-- 3) profiles.claimed_actor_* 에 연결된 배우 페이지가 기록됩니다.
--
-- 함께 필요한 설정: 이메일 인증
--   Authentication > Providers > Email 에서 "Confirm email"을 켜세요.
--   켜면 가입 시 인증 메일이 발송되고, 인증 링크를 누른 뒤 로그인할 수 있습니다.
--   Authentication > URL Configuration 의 Site URL / Redirect URLs에
--   https://sceneup.kro.kr 과 http://sceneup.kro.kr 을 넣어주세요.

create extension if not exists pgcrypto;

alter table public.profiles
  add column if not exists claimed_actor_id text,
  add column if not exists claimed_actor_name text not null default '',
  add column if not exists actor_claim_status text;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'profiles_actor_claim_status_check'
  ) then
    alter table public.profiles
      add constraint profiles_actor_claim_status_check
      check (actor_claim_status is null
        or actor_claim_status in ('pending', 'approved', 'rejected'));
  end if;
end $$;

create table if not exists public.actor_claims (
  id            uuid primary key default gen_random_uuid(),
  actor_key     text not null,
  actor_name    text not null default '',
  user_id       uuid not null references auth.users(id) on delete cascade,
  owner_email   text not null default '',
  member_name   text not null default '',
  birthdate     date,
  gender        text not null default '',
  region        text not null default '',
  match_score   int not null default 0,
  match_reasons jsonb not null default '[]'::jsonb,
  status        text not null default 'pending'
                check (status in ('pending', 'approved', 'rejected')),
  reject_reason text not null default '',
  created_at    timestamptz not null default now(),
  reviewed_at   timestamptz
);

alter table public.actor_claims enable row level security;

-- 조회: 본인 신청, 승인된 연결(중복 연결 방지 확인용), 관리자 전체
drop policy if exists "actor_claims_select" on public.actor_claims;
create policy "actor_claims_select"
  on public.actor_claims for select to authenticated
  using (user_id = auth.uid() or status = 'approved' or public.is_admin());

-- 신청: 로그인한 본인만. 강한 일치(점수 90+)만 즉시 승인으로 넣을 수 있고,
-- 그 외에는 pending으로만 신청할 수 있습니다.
drop policy if exists "actor_claims_insert_own" on public.actor_claims;
create policy "actor_claims_insert_own"
  on public.actor_claims for insert to authenticated
  with check (
    user_id = auth.uid()
    and (status = 'pending' or (status = 'approved' and match_score >= 90))
  );

-- 수정(승인·반려·연결 이동): 관리자만. 단, 본인은 승인된 자기 연결의
-- actor_key 이동(프로필 수정으로 신청 id가 바뀐 경우)만 할 수 있게 허용합니다.
drop policy if exists "actor_claims_update" on public.actor_claims;
create policy "actor_claims_update"
  on public.actor_claims for update to authenticated
  using (public.is_admin() or user_id = auth.uid())
  with check (public.is_admin() or user_id = auth.uid());

create or replace function public.protect_actor_claim_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    -- 일반 회원은 상태·점수·소유자를 바꿀 수 없습니다.
    new.id            := old.id;
    new.user_id       := old.user_id;
    new.owner_email   := old.owner_email;
    new.match_score   := old.match_score;
    new.match_reasons := old.match_reasons;
    new.status        := old.status;
    new.reject_reason := old.reject_reason;
    new.created_at    := old.created_at;
    new.reviewed_at   := old.reviewed_at;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_protect_actor_claim_fields on public.actor_claims;
create trigger trg_protect_actor_claim_fields
  before update on public.actor_claims
  for each row execute function public.protect_actor_claim_fields();

drop policy if exists "actor_claims_delete" on public.actor_claims;
create policy "actor_claims_delete"
  on public.actor_claims for delete to authenticated
  using (public.is_admin() or user_id = auth.uid());

create index if not exists idx_actor_claims_user on public.actor_claims (user_id);
create index if not exists idx_actor_claims_actor on public.actor_claims (actor_key);
create index if not exists idx_actor_claims_status on public.actor_claims (status);
