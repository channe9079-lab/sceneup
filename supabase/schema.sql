-- ============================================================
-- 씬업(scene up) Supabase 스키마
-- 실행 위치: Supabase 대시보드 > SQL Editor
-- 재실행해도 안전하도록 idempotent 하게 작성함
--   (create table if not exists / drop policy if exists 후 재생성)
-- 관리자 이메일: channe9079@gmail.com
-- ============================================================

-- gen_random_uuid() 용 (Postgres 13+ 에서는 기본 내장이지만 안전하게)
create extension if not exists pgcrypto;

-- ============================================================
-- 1. 테이블
-- ============================================================

-- 회원 프로필 (auth.users 와 1:1)
create table if not exists public.profiles (
  id              uuid primary key references auth.users(id) on delete cascade,
  email           text unique not null,
  name            text,
  nickname        text,
  birthdate       date,
  gender          text,
  phone           text,
  region          text,
  interests       text[]  not null default '{}'::text[],
  marketing_agree boolean not null default false,
  role            text    not null default 'member' check (role in ('member', 'admin')),
  points          int     not null default 0 check (points >= 0),
  coupons         jsonb   not null default '[]'::jsonb,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

-- 배우 프로필 등록 신청 (승인되면 공개)
create table if not exists public.actor_applications (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid references auth.users(id) on delete set null,
  owner_email   text,
  name          text not null,
  actor_type    text not null default 'pro' check (actor_type in ('pro', 'student', 'rookie')),
  school        text,
  department    text,
  grade         text,
  gender        text,
  birthdate     date,
  agency        text,
  fields        text[] not null default '{}'::text[],
  education     text,
  debut         text,
  body          text,
  intro         text,
  works         jsonb not null default '[]'::jsonb,
  photo         text,  -- dataURL 문자열
  status        text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reject_reason text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- 찜 (작품/배우)
create table if not exists public.favorites (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  kind       text not null check (kind in ('work', 'actor')),
  target_id  text not null,
  created_at timestamptz not null default now(),
  unique (user_id, kind, target_id)
);

-- 예매 내역
create table if not exists public.reservations (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  work_id    text not null,
  work_title text,
  date       text,
  qty        int not null default 1 check (qty > 0),
  seat_grade text,
  amount     int,
  status     text not null default 'completed',
  created_at timestamptz not null default now()
);

-- 작품 리뷰
create table if not exists public.reviews (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  work_id    text not null,
  work_title text,
  rating     int check (rating between 1 and 5),
  content    text,
  created_at timestamptz not null default now()
);

-- 관람 기록
create table if not exists public.watched (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users(id) on delete cascade,
  work_id      text,
  work_title   text,
  watched_date date,
  venue        text,
  seat         text,
  rating       int check (rating between 1 and 5),
  comment      text,
  created_at   timestamptz not null default now()
);

-- 취향 (회원당 1행)
create table if not exists public.tastes (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  genres     text[] not null default '{}'::text[],
  works      text[] not null default '{}'::text[],
  actors     text[] not null default '{}'::text[],
  updated_at timestamptz not null default now()
);

-- 알림
--   user_id 가 있으면 개인 발송, null 이면 target 구분으로 전체 발송
create table if not exists public.notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid references auth.users(id) on delete cascade,
  target     text check (target in ('all_members', 'all_actors', 'member', 'actor')),
  title      text not null,
  body       text,
  link       text,
  is_read    boolean not null default false,
  created_at timestamptz not null default now()
);

-- 조회용 인덱스
create index if not exists idx_actor_applications_status  on public.actor_applications (status);
create index if not exists idx_actor_applications_user    on public.actor_applications (user_id);
create index if not exists idx_favorites_user             on public.favorites (user_id);
create index if not exists idx_reservations_user          on public.reservations (user_id);
create index if not exists idx_reviews_work               on public.reviews (work_id);
create index if not exists idx_reviews_user               on public.reviews (user_id);
create index if not exists idx_watched_user               on public.watched (user_id);
create index if not exists idx_notifications_user_created on public.notifications (user_id, created_at desc);
create index if not exists idx_notifications_target       on public.notifications (target, created_at desc);

-- ============================================================
-- 2. 헬퍼 함수
-- ============================================================

-- 관리자 여부: profiles.role = 'admin' 이거나 JWT 이메일이 관리자 이메일
-- security definer 라서 profiles RLS 재귀 없이 조회 가능
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (auth.jwt() ->> 'email') = 'channe9079@gmail.com'
    or exists (
      select 1 from public.profiles
      where id = auth.uid() and role = 'admin'
    ),
    false
  );
$$;

-- updated_at 자동 갱신
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ------------------------------------------------------------
-- 권한 상승 방지 트리거들
-- RLS 는 행 단위라 컬럼 제한이 안 되므로, 일반 회원이 본인 행을
-- 수정하면서 role/points/승인상태 등을 바꾸지 못하게 되돌린다.
-- auth.uid() 가 null 인 경우(SQL Editor, service_role)는 허용.
-- ------------------------------------------------------------
create or replace function public.protect_profile_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    new.id         := old.id;
    new.email      := old.email;
    new.role       := old.role;
    new.points     := old.points;
    new.coupons    := old.coupons;
    new.created_at := old.created_at;
  end if;
  return new;
end;
$$;

create or replace function public.protect_actor_application_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    new.user_id       := old.user_id;
    new.owner_email   := old.owner_email;
    new.status        := old.status;
    new.reject_reason := old.reject_reason;
    new.created_at    := old.created_at;
  end if;
  return new;
end;
$$;

-- 일반 회원은 본인 알림의 is_read 만 바꿀 수 있게 나머지를 되돌린다
create or replace function public.protect_notification_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    new.id         := old.id;
    new.user_id    := old.user_id;
    new.target     := old.target;
    new.title      := old.title;
    new.body       := old.body;
    new.link       := old.link;
    new.created_at := old.created_at;
  end if;
  return new;
end;
$$;

-- ============================================================
-- 3. 회원가입 트리거: profiles 자동 생성 + 환영 알림
-- ============================================================
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  insert into public.profiles (
    id, email, name, nickname, birthdate, gender, phone, region,
    interests, marketing_agree, role
  )
  values (
    new.id,
    new.email,
    nullif(meta ->> 'name', ''),
    nullif(meta ->> 'nickname', ''),
    -- 형식이 올바른 날짜일 때만 변환 (잘못된 값으로 가입이 실패하지 않게)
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
    case when new.email = 'channe9079@gmail.com' then 'admin' else 'member' end
  )
  on conflict (id) do nothing;

  -- 환영 알림
  insert into public.notifications (user_id, target, title, body, link)
  values (
    new.id,
    'member',
    '회원가입을 환영합니다',
    '씬업에 오신 것을 환영합니다. 관심 작품과 배우를 찜하고, 나만의 관람 기록을 쌓아보세요.',
    'mypage.html'
  );

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 스키마 실행 전에 이미 가입한 사용자가 있으면 profiles 를 채워 넣는다
-- (환영 알림은 보내지 않음)
insert into public.profiles (
  id, email, name, nickname, birthdate, gender, phone, region,
  interests, marketing_agree, role
)
select
  u.id,
  u.email,
  nullif(u.raw_user_meta_data ->> 'name', ''),
  nullif(u.raw_user_meta_data ->> 'nickname', ''),
  case when u.raw_user_meta_data ->> 'birthdate' ~ '^\d{4}-\d{2}-\d{2}$'
       then (u.raw_user_meta_data ->> 'birthdate')::date end,
  nullif(u.raw_user_meta_data ->> 'gender', ''),
  nullif(u.raw_user_meta_data ->> 'phone', ''),
  nullif(u.raw_user_meta_data ->> 'region', ''),
  case when jsonb_typeof(u.raw_user_meta_data -> 'interests') = 'array'
       then coalesce(
              (select array_agg(v)
                 from jsonb_array_elements_text(u.raw_user_meta_data -> 'interests') as v),
              '{}'::text[])
       else '{}'::text[] end,
  case when u.raw_user_meta_data ->> 'marketing_agree' in ('true', 'false')
       then (u.raw_user_meta_data ->> 'marketing_agree')::boolean
       else false end,
  case when u.email = 'channe9079@gmail.com' then 'admin' else 'member' end
from auth.users u
where u.email is not null
on conflict (id) do nothing;

-- ============================================================
-- 4. updated_at / 보호 트리거 연결
-- ============================================================
drop trigger if exists trg_profiles_protect on public.profiles;
create trigger trg_profiles_protect
  before update on public.profiles
  for each row execute function public.protect_profile_fields();

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists trg_actor_applications_protect on public.actor_applications;
create trigger trg_actor_applications_protect
  before update on public.actor_applications
  for each row execute function public.protect_actor_application_fields();

drop trigger if exists trg_actor_applications_updated_at on public.actor_applications;
create trigger trg_actor_applications_updated_at
  before update on public.actor_applications
  for each row execute function public.set_updated_at();

drop trigger if exists trg_tastes_updated_at on public.tastes;
create trigger trg_tastes_updated_at
  before update on public.tastes
  for each row execute function public.set_updated_at();

drop trigger if exists trg_notifications_protect on public.notifications;
create trigger trg_notifications_protect
  before update on public.notifications
  for each row execute function public.protect_notification_fields();

-- ============================================================
-- 5. RLS 활성화 + 권한(grant)
--    grant 는 테이블 접근 자체, 실제 행 제한은 아래 정책이 담당
-- ============================================================
alter table public.profiles           enable row level security;
alter table public.actor_applications enable row level security;
alter table public.favorites          enable row level security;
alter table public.reservations       enable row level security;
alter table public.reviews            enable row level security;
alter table public.watched            enable row level security;
alter table public.tastes             enable row level security;
alter table public.notifications      enable row level security;

grant select, insert, update, delete
  on public.profiles, public.actor_applications, public.favorites,
     public.reservations, public.reviews, public.watched,
     public.tastes, public.notifications
  to authenticated;

-- 승인된 배우 프로필은 비로그인 방문자도 볼 수 있게
grant select on public.actor_applications to anon;

grant execute on function public.is_admin() to anon, authenticated;

-- ============================================================
-- 6. RLS 정책
-- ============================================================

-- ---------- profiles: 본인 select/update, 관리자 전체 ----------
drop policy if exists "profiles_select_own_or_admin" on public.profiles;
create policy "profiles_select_own_or_admin"
  on public.profiles for select to authenticated
  using (auth.uid() = id or public.is_admin());

-- insert 는 가입 트리거가 처리하지만, 본인 행 직접 insert 도 허용
-- (단, role/points 를 스스로 올리지 못하게 기본값만 허용)
drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own"
  on public.profiles for insert to authenticated
  with check (
    public.is_admin()
    or (auth.uid() = id and role = 'member' and points = 0)
  );

drop policy if exists "profiles_update_own_or_admin" on public.profiles;
create policy "profiles_update_own_or_admin"
  on public.profiles for update to authenticated
  using (auth.uid() = id or public.is_admin())
  with check (auth.uid() = id or public.is_admin());

-- 회원 탈퇴/관리자 계정 삭제: 본인 행 또는 관리자만 삭제
drop policy if exists "profiles_delete_own_or_admin" on public.profiles;
create policy "profiles_delete_own_or_admin"
  on public.profiles for delete to authenticated
  using (auth.uid() = id or public.is_admin());

-- ---------- actor_applications ----------
-- 누구나(비로그인 포함) 승인된 신청만 조회
drop policy if exists "actor_applications_select_approved" on public.actor_applications;
create policy "actor_applications_select_approved"
  on public.actor_applications for select to anon, authenticated
  using (status = 'approved');

-- 본인 신청 전체 조회 / 관리자 전체 조회
drop policy if exists "actor_applications_select_own_or_admin" on public.actor_applications;
create policy "actor_applications_select_own_or_admin"
  on public.actor_applications for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

-- 본인 신청 등록 (상태는 pending 으로만; 관리자는 임의 상태 가능)
drop policy if exists "actor_applications_insert_own" on public.actor_applications;
create policy "actor_applications_insert_own"
  on public.actor_applications for insert to authenticated
  with check (
    public.is_admin()
    or (user_id = auth.uid() and status = 'pending')
  );

-- 본인 수정 / 관리자 전체 수정 (status 변경은 보호 트리거가 차단)
drop policy if exists "actor_applications_update_own_or_admin" on public.actor_applications;
create policy "actor_applications_update_own_or_admin"
  on public.actor_applications for update to authenticated
  using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid() or public.is_admin());

drop policy if exists "actor_applications_delete_own_or_admin" on public.actor_applications;
create policy "actor_applications_delete_own_or_admin"
  on public.actor_applications for delete to authenticated
  using (user_id = auth.uid() or public.is_admin());

-- ---------- favorites / reservations / reviews / watched / tastes ----------
-- 본인만 전체, 관리자 select
drop policy if exists "favorites_all_own" on public.favorites;
create policy "favorites_all_own"
  on public.favorites for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "favorites_select_admin" on public.favorites;
create policy "favorites_select_admin"
  on public.favorites for select to authenticated
  using (public.is_admin());

drop policy if exists "reservations_all_own" on public.reservations;
create policy "reservations_all_own"
  on public.reservations for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "reservations_select_admin" on public.reservations;
create policy "reservations_select_admin"
  on public.reservations for select to authenticated
  using (public.is_admin());

drop policy if exists "reviews_all_own" on public.reviews;
create policy "reviews_all_own"
  on public.reviews for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "reviews_select_admin" on public.reviews;
create policy "reviews_select_admin"
  on public.reviews for select to authenticated
  using (public.is_admin());

drop policy if exists "watched_all_own" on public.watched;
create policy "watched_all_own"
  on public.watched for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "watched_select_admin" on public.watched;
create policy "watched_select_admin"
  on public.watched for select to authenticated
  using (public.is_admin());

drop policy if exists "tastes_all_own" on public.tastes;
create policy "tastes_all_own"
  on public.tastes for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "tastes_select_admin" on public.tastes;
create policy "tastes_select_admin"
  on public.tastes for select to authenticated
  using (public.is_admin());

-- ---------- notifications ----------
-- 본인 알림 조회
drop policy if exists "notifications_select_own" on public.notifications;
create policy "notifications_select_own"
  on public.notifications for select to authenticated
  using (user_id = auth.uid());

-- 대상 구분 전체 발송분은 로그인 사용자 조회 가능
drop policy if exists "notifications_select_broadcast" on public.notifications;
create policy "notifications_select_broadcast"
  on public.notifications for select to authenticated
  using (user_id is null and target in ('all_members', 'all_actors'));

-- 관리자 전체 조회
drop policy if exists "notifications_select_admin" on public.notifications;
create policy "notifications_select_admin"
  on public.notifications for select to authenticated
  using (public.is_admin());

-- 발송(insert)은 관리자만
drop policy if exists "notifications_insert_admin" on public.notifications;
create policy "notifications_insert_admin"
  on public.notifications for insert to authenticated
  with check (public.is_admin());

-- 본인 읽음 처리(is_read) / 관리자 수정
-- 주의: 전체 발송분(user_id null)은 행을 공유하므로 개인별 읽음 처리가
--       되지 않는다. 필요해지면 notification_reads 테이블을 따로 둘 것.
drop policy if exists "notifications_update_own_or_admin" on public.notifications;
create policy "notifications_update_own_or_admin"
  on public.notifications for update to authenticated
  using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid() or public.is_admin());

-- 삭제는 관리자만
drop policy if exists "notifications_delete_admin" on public.notifications;
create policy "notifications_delete_admin"
  on public.notifications for delete to authenticated
  using (public.is_admin());

-- ============================================================
-- 끝. 참고 (필요할 때만 주석 해제해서 실행)
-- ------------------------------------------------------------
-- 이미 가입한 관리자 계정의 role 을 강제로 admin 으로:
-- update public.profiles set role = 'admin'
--  where email = 'channe9079@gmail.com';
-- ============================================================
