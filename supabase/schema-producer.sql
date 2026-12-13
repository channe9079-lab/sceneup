-- 씬업 제작사 회원 승인 + 제작사 공연 업로드
-- Supabase SQL Editor에서 schema.sql 실행 후 이 파일을 실행하세요. 재실행해도 안전합니다.
--
-- 1) 회원가입 유형: general(일반) / actor(배우) / producer(제작사)
-- 2) 제작사는 소속을 밝히고 가입하며 producer_status='pending'으로 시작합니다.
--    관리자(is_admin())가 승인해야 공연을 업로드할 수 있습니다.
-- 3) 제작사 공연은 show_applications에 pending으로 신청되고,
--    관리자 승인 후에만 누구나 조회(공개)할 수 있습니다.

create extension if not exists pgcrypto;

-- ------------------------------------------------------------
-- profiles: 회원 유형·제작사 정보·승인 상태
-- ------------------------------------------------------------
alter table public.profiles
  add column if not exists member_type text not null default 'general',
  add column if not exists company_name text not null default '',
  add column if not exists company_contact_name text not null default '',
  add column if not exists company_phone text not null default '',
  add column if not exists company_email text not null default '',
  add column if not exists company_website text not null default '',
  add column if not exists company_intro text not null default '',
  add column if not exists producer_status text,
  add column if not exists producer_reject_reason text not null default '',
  add column if not exists producer_reviewed_at timestamptz;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'profiles_member_type_check'
  ) then
    alter table public.profiles
      add constraint profiles_member_type_check
      check (member_type in ('general', 'actor', 'producer'));
  end if;
  if not exists (
    select 1 from pg_constraint where conname = 'profiles_producer_status_check'
  ) then
    alter table public.profiles
      add constraint profiles_producer_status_check
      check (producer_status is null
        or producer_status in ('pending', 'approved', 'rejected'));
  end if;
end $$;

update public.profiles
set producer_status = 'pending'
where member_type = 'producer' and producer_status is null;

-- 일반 회원이 스스로 제작사 승인을 바꾸지 못하게 보호합니다.
-- (기존 role/points 보호도 함께 유지합니다.)
create or replace function public.protect_profile_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    new.id                     := old.id;
    new.email                  := old.email;
    new.role                   := old.role;
    new.points                 := old.points;
    new.coupons                := old.coupons;
    new.producer_status        := old.producer_status;
    new.producer_reject_reason := old.producer_reject_reason;
    new.producer_reviewed_at   := old.producer_reviewed_at;
    new.created_at             := old.created_at;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_protect_profile_fields on public.profiles;
create trigger trg_protect_profile_fields
  before update on public.profiles
  for each row execute function public.protect_profile_fields();

-- 회원가입 메타데이터의 회원 유형·제작사 정보를 프로필에 반영합니다.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_member_type text := case
    when meta ->> 'member_type' in ('general', 'actor', 'producer')
      then meta ->> 'member_type'
    else 'general'
  end;
begin
  insert into public.profiles (
    id, email, name, nickname, birthdate, gender, phone, region,
    interests, marketing_agree, role, member_type,
    company_name, company_contact_name, company_phone, company_email,
    company_website, company_intro, producer_status
  )
  values (
    new.id,
    new.email,
    nullif(meta ->> 'name', ''),
    nullif(meta ->> 'nickname', ''),
    case when meta ->> 'birthdate' ~ '^\d{4}-\d{2}-\d{2}$'
         then (meta ->> 'birthdate')::date end,
    nullif(meta ->> 'gender', ''),
    nullif(meta ->> 'phone', ''),
    nullif(meta ->> 'region', ''),
    case when jsonb_typeof(meta -> 'interests') = 'array'
         then coalesce(
                (select array_agg(v) from jsonb_array_elements_text(meta -> 'interests') as v),
                '{}'::text[])
         else '{}'::text[] end,
    case when meta ->> 'marketing_agree' in ('true', 'false')
         then (meta ->> 'marketing_agree')::boolean
         else false end,
    case when new.email = 'channe9079@gmail.com' then 'admin' else 'member' end,
    v_member_type,
    coalesce(meta ->> 'company_name', ''),
    coalesce(meta ->> 'company_contact_name', ''),
    coalesce(meta ->> 'company_phone', ''),
    coalesce(meta ->> 'company_email', ''),
    coalesce(meta ->> 'company_website', ''),
    coalesce(meta ->> 'company_intro', ''),
    case when v_member_type = 'producer' then 'pending' end
  )
  on conflict (id) do nothing;

  insert into public.notifications (user_id, target, title, body, link)
  values (
    new.id,
    'member',
    '회원가입을 환영합니다',
    case when v_member_type = 'producer'
      then '씬업에 오신 것을 환영합니다. 제작사 승인 검토가 끝나면 Upload에서 공연을 올릴 수 있어요.'
      else '씬업에 오신 것을 환영합니다. 관심 작품과 배우를 찜하고, 나만의 관람 기록을 쌓아보세요.'
    end,
    'mypage.html'
  );

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 승인된 제작사 여부 (RLS 재귀 없이 profiles 조회)
create or replace function public.is_approved_producer()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    public.is_admin()
    or exists (
      select 1 from public.profiles
      where id = auth.uid()
        and member_type = 'producer'
        and producer_status = 'approved'
    ),
    false
  );
$$;

-- ------------------------------------------------------------
-- show_applications: 제작사 공연 등록 신청
-- ------------------------------------------------------------
create table if not exists public.show_applications (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid references auth.users(id) on delete set null,
  owner_email      text not null default '',
  company_name     text not null default '',
  contact_name     text not null default '',
  contact_phone    text not null default '',
  contact_email    text not null default '',
  title            text not null check (char_length(btrim(title)) between 1 and 80),
  subtitle         text not null default '',
  show_type        text not null default '뮤지컬',
  genre            text not null default 'drama',
  sub_genres       text[] not null default '{}'::text[],
  start_date       date,
  end_date         date,
  performance_time text not null default '',
  venue            text not null default '',
  venue_address    text not null default '',
  poster           text,
  description      text not null default '',
  synopsis         text not null default '',
  casting          jsonb not null default '[]'::jsonb,
  price            int check (price is null or price >= 0),
  prices           jsonb not null default '[]'::jsonb,
  runtime          text not null default '',
  age_grade        text not null default '',
  ticket_url       text not null default '',
  schedule         text not null default '',
  notices          text not null default '',
  credits          jsonb not null default '{}'::jsonb,
  status           text not null default 'pending'
                   check (status in ('pending', 'approved', 'rejected')),
  reject_reason    text not null default '',
  reviewed_at      timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  check (end_date is null or start_date is null or end_date >= start_date)
);

alter table public.show_applications enable row level security;

-- 조회: 승인된 공연은 누구나, 신청 내역은 본인·관리자만
drop policy if exists "show_applications_select_public_or_own_or_admin"
  on public.show_applications;
create policy "show_applications_select_public_or_own_or_admin"
  on public.show_applications for select to anon, authenticated
  using (status = 'approved' or user_id = auth.uid() or public.is_admin());

-- 신청: 승인된 제작사(또는 관리자)만, 본인 명의로, pending 상태로만
drop policy if exists "show_applications_insert_approved_producer"
  on public.show_applications;
create policy "show_applications_insert_approved_producer"
  on public.show_applications for insert to authenticated
  with check (
    user_id = auth.uid()
    and status = 'pending'
    and public.is_approved_producer()
  );

-- 수정: 본인은 다시 검토 대기로 제출할 때만, 관리자는 전체
drop policy if exists "show_applications_update_own_pending_or_admin"
  on public.show_applications;
create policy "show_applications_update_own_pending_or_admin"
  on public.show_applications for update to authenticated
  using (user_id = auth.uid() or public.is_admin())
  with check (
    public.is_admin()
    or (user_id = auth.uid() and status = 'pending'
        and public.is_approved_producer())
  );

drop policy if exists "show_applications_delete_own_or_admin"
  on public.show_applications;
create policy "show_applications_delete_own_or_admin"
  on public.show_applications for delete to authenticated
  using (user_id = auth.uid() or public.is_admin());

-- 일반 제작사가 승인 상태·반려 사유를 스스로 바꾸지 못하게 보호합니다.
-- 본인 수정 제출은 pending 전환만 허용합니다.
create or replace function public.protect_show_application_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    new.user_id       := old.user_id;
    new.owner_email   := old.owner_email;
    new.status        := 'pending';
    new.reject_reason := '';
    new.reviewed_at   := null;
    new.created_at    := old.created_at;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_protect_show_application_fields
  on public.show_applications;
create trigger trg_protect_show_application_fields
  before update on public.show_applications
  for each row execute function public.protect_show_application_fields();

create index if not exists idx_show_applications_status
  on public.show_applications (status, created_at desc);
create index if not exists idx_show_applications_user
  on public.show_applications (user_id, created_at desc);
create index if not exists idx_profiles_member_type_status
  on public.profiles (member_type, producer_status);
