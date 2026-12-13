-- ============================================================
-- 씬업(scene up) 배우 후원 스키마
-- 실행 위치: Supabase 대시보드 > SQL Editor
-- 전제: schema.sql 이 먼저 실행돼 있어야 합니다
--   (profiles / actor_applications / notifications / is_admin() / set_updated_at())
-- 재실행해도 안전하도록 idempotent 하게 작성함
--   (create table if not exists / drop policy if exists 후 재생성)
--
-- 흐름 (사용자 결정 2026-12-13):
--   후원금 → 씬업 운영 계좌 수령 → 입금 확인(completed)
--   → 배우 정산 계좌로 99% 정산(settled), 운영 수수료 1%.
--   배우 계좌는 후원자에게 공개되지 않는 정산받을 계좌입니다.
--   현재 후원 기능은 아직 활성화되지 않았습니다(준비 중 알림 표시).
--   실제 돈이 오가지 않는 상태이며, 활성화 시 운영 계좌 안내를 연결합니다.
-- ============================================================

create extension if not exists pgcrypto;

-- ============================================================
-- 1. 테이블
-- ============================================================

-- 배우 정산 계좌 (배우 본인이 등록, 후원자에게 공개되지 않음)
create table if not exists public.actor_donation_accounts (
  id                   uuid primary key default gen_random_uuid(),
  -- 배우 신청(actor_applications) id. 기본 데이터 배우는 신청이 없어 계좌를 등록할 수 없습니다.
  actor_application_id uuid references public.actor_applications(id) on delete cascade,
  -- 사이트 배우 식별자(문자열). 등록 배우는 신청 id와 같은 값을 씁니다.
  actor_key            text not null,
  owner_user_id        uuid not null references auth.users(id) on delete cascade,
  owner_email          text,
  actor_name           text,
  bank_name            text not null,
  account_number       text not null,
  account_holder       text not null,
  -- 정산 계좌 등록·이용 동의 (동의 없이는 활성화 불가). 컬럼명은 기존 유지
  consent_public       boolean not null default false,
  is_active            boolean not null default true,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  unique (actor_key)
);

-- 후원 내역
create table if not exists public.donations (
  id                   uuid primary key default gen_random_uuid(),
  donor_user_id        uuid not null references auth.users(id) on delete cascade,
  donor_email          text,
  donor_name           text,
  actor_application_id uuid references public.actor_applications(id) on delete set null,
  actor_key            text not null,
  actor_name           text not null,
  -- 받는 배우의 계정 (알림·조회 권한용)
  actor_owner_user_id  uuid references auth.users(id) on delete set null,
  amount               int not null check (amount >= 1000),
  -- 운영 수수료 1% (원 단위 내림), 배우 수령액 99%
  fee_amount           int not null default 0 check (fee_amount >= 0),
  actor_amount         int not null default 0 check (actor_amount >= 0),
  message              text check (message is null or char_length(message) <= 500),
  status               text not null default 'pending'
                         check (status in ('pending', 'completed', 'settled', 'cancelled')),
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  completed_at         timestamptz,
  settled_at           timestamptz
);

create index if not exists idx_donation_accounts_owner
  on public.actor_donation_accounts (owner_user_id);
create index if not exists idx_donations_donor
  on public.donations (donor_user_id, created_at desc);
create index if not exists idx_donations_actor_owner
  on public.donations (actor_owner_user_id, created_at desc);
create index if not exists idx_donations_actor_key
  on public.donations (actor_key, created_at desc);
create index if not exists idx_donations_status
  on public.donations (status, created_at desc);

-- ============================================================
-- 2. 트리거
-- ============================================================

-- 수수료/수령액은 클라이언트 값을 믿지 않고 서버에서 계산합니다.
-- 계좌 소유자 정보도 등록된 계좌 기준으로 채웁니다.
create or replace function public.prepare_donation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  acct public.actor_donation_accounts%rowtype;
begin
  select * into acct
    from public.actor_donation_accounts
   where actor_key = new.actor_key
     and is_active = true
     and consent_public = true
   limit 1;

  if acct.id is null and auth.uid() is not null and not public.is_admin() then
    raise exception '후원 계좌가 등록되지 않은 배우입니다.';
  end if;

  if acct.id is not null then
    new.actor_application_id := coalesce(new.actor_application_id, acct.actor_application_id);
    new.actor_owner_user_id := acct.owner_user_id;
    if coalesce(new.actor_name, '') = '' then
      new.actor_name := coalesce(acct.actor_name, '');
    end if;
  end if;

  new.fee_amount := floor(new.amount * 0.01)::int;
  new.actor_amount := new.amount - new.fee_amount;
  if new.status = 'completed' and new.completed_at is null then
    new.completed_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists trg_donations_prepare on public.donations;
create trigger trg_donations_prepare
  before insert on public.donations
  for each row execute function public.prepare_donation();

-- 일반 사용자는 금액·수수료·대상을 바꿀 수 없고 상태만 바꿀 수 있습니다.
-- 후원자는 본인 pending 후원을 취소만, 배우는 입금 완료/취소만 가능합니다.
create or replace function public.protect_donation_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    new.id := old.id;
    new.donor_user_id := old.donor_user_id;
    new.donor_email := old.donor_email;
    new.donor_name := old.donor_name;
    new.actor_application_id := old.actor_application_id;
    new.actor_key := old.actor_key;
    new.actor_name := old.actor_name;
    new.actor_owner_user_id := old.actor_owner_user_id;
    new.amount := old.amount;
    new.fee_amount := old.fee_amount;
    new.actor_amount := old.actor_amount;
    new.message := old.message;
    new.created_at := old.created_at;

    if (new.status = 'settled' and old.status <> 'settled')
       or (new.status = 'completed' and old.status = 'pending') then
      -- 운영 계좌 입금 확인과 정산 완료 처리는 관리자만
      new.status := old.status;
    end if;
    if auth.uid() = old.donor_user_id and auth.uid() is distinct from old.actor_owner_user_id then
      -- 후원자 본인: 입금 대기 상태에서 취소만 허용
      if not (old.status = 'pending' and new.status = 'cancelled') then
        new.status := old.status;
      end if;
    end if;

    if new.status = 'completed' and old.status <> 'completed' then
      new.completed_at := now();
    elsif new.status = 'pending' or new.status = 'cancelled' then
      new.completed_at := null;
    end if;
    if new.status = 'settled' and old.status <> 'settled' then
      new.settled_at := now();
      if new.completed_at is null then new.completed_at := now(); end if;
    elsif new.status <> 'settled' then
      new.settled_at := null;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_donations_protect on public.donations;
create trigger trg_donations_protect
  before update on public.donations
  for each row execute function public.protect_donation_fields();

drop trigger if exists trg_donations_updated_at on public.donations;
create trigger trg_donations_updated_at
  before update on public.donations
  for each row execute function public.set_updated_at();

drop trigger if exists trg_donation_accounts_updated_at on public.actor_donation_accounts;
create trigger trg_donation_accounts_updated_at
  before update on public.actor_donation_accounts
  for each row execute function public.set_updated_at();

-- 계좌 소유자는 바꿀 수 없습니다.
create or replace function public.protect_donation_account_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    new.id := old.id;
    new.owner_user_id := old.owner_user_id;
    new.actor_application_id := old.actor_application_id;
    new.actor_key := old.actor_key;
    new.created_at := old.created_at;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_donation_accounts_protect on public.actor_donation_accounts;
create trigger trg_donation_accounts_protect
  before update on public.actor_donation_accounts
  for each row execute function public.protect_donation_account_fields();

-- 후원 신청 시 배우에게, 입금 완료 시 후원자에게 알림
create or replace function public.notify_donation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    if new.actor_owner_user_id is not null
       and new.actor_owner_user_id is distinct from new.donor_user_id then
      insert into public.notifications (user_id, target, title, body, link)
      values (
        new.actor_owner_user_id,
        'actor',
        '새 후원이 도착했어요',
        coalesce(nullif(new.donor_name, ''), '한 팬') || '님이 '
          || to_char(new.amount, 'FM999,999,999') || '원 후원을 신청했어요.'
          || case when coalesce(new.message, '') <> ''
                  then ' 메시지: ' || left(new.message, 120) else '' end
          || ' 운영 계좌 입금이 확인되면 99%가 정산 계좌로 정산됩니다.',
        'mypage.html'
      );
    end if;
    return new;
  end if;

  if tg_op = 'UPDATE'
     and new.status = 'settled'
     and old.status is distinct from 'settled'
     and new.actor_owner_user_id is not null
     and new.actor_owner_user_id is distinct from auth.uid() then
    insert into public.notifications (user_id, target, title, body, link)
    values (
      new.actor_owner_user_id,
      'actor',
      '후원 정산이 완료됐어요',
      to_char(new.amount, 'FM999,999,999') || '원 후원 중 수수료 1%를 제외한 '
        || to_char(new.actor_amount, 'FM999,999,999') || '원이 정산 계좌로 정산됐어요.',
      'mypage.html'
    );
  end if;

  if tg_op = 'UPDATE'
     and new.status = 'completed'
     and old.status is distinct from 'completed'
     and new.donor_user_id is distinct from auth.uid() then
    insert into public.notifications (user_id, target, title, body, link)
    values (
      new.donor_user_id,
      'member',
      '후원 입금이 확인됐어요',
      new.actor_name || ' 배우님께 보낸 '
        || to_char(new.amount, 'FM999,999,999') || '원 후원이 입금 완료로 확인됐어요. 감사합니다.',
      'mypage.html'
    );
  end if;
  return new;
end;
$$;

drop trigger if exists trg_donations_notify_insert on public.donations;
create trigger trg_donations_notify_insert
  after insert on public.donations
  for each row execute function public.notify_donation();

drop trigger if exists trg_donations_notify_update on public.donations;
create trigger trg_donations_notify_update
  after update on public.donations
  for each row execute function public.notify_donation();

-- ============================================================
-- 3. RLS 활성화 + 권한(grant)
-- ============================================================
alter table public.actor_donation_accounts enable row level security;
alter table public.donations enable row level security;

grant select, insert, update, delete
  on public.actor_donation_accounts, public.donations
  to authenticated;

-- ============================================================
-- 4. RLS 정책
-- ============================================================

-- ---------- actor_donation_accounts ----------
-- 정산 계좌는 후원자에게 공개되지 않습니다. 본인과 관리자만 조회할 수 있고,
-- 후원 화면에서는 계좌 등록 여부만 아래 함수로 확인합니다.
drop policy if exists "donation_accounts_select_public" on public.actor_donation_accounts;

create or replace function public.donation_account_registered(p_actor_key text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.actor_donation_accounts
    where actor_key = p_actor_key and is_active = true and consent_public = true
  );
$$;
grant execute on function public.donation_account_registered(text) to authenticated;

drop policy if exists "donation_accounts_select_own_or_admin" on public.actor_donation_accounts;
create policy "donation_accounts_select_own_or_admin"
  on public.actor_donation_accounts for select to authenticated
  using (owner_user_id = auth.uid() or public.is_admin());

-- 본인 배우 신청에 대해서만 계좌 등록 가능
drop policy if exists "donation_accounts_insert_own" on public.actor_donation_accounts;
create policy "donation_accounts_insert_own"
  on public.actor_donation_accounts for insert to authenticated
  with check (
    public.is_admin()
    or (
      owner_user_id = auth.uid()
      and consent_public = true
      and exists (
        select 1 from public.actor_applications a
        where a.id = actor_application_id
          and a.user_id = auth.uid()
      )
    )
  );

drop policy if exists "donation_accounts_update_own_or_admin" on public.actor_donation_accounts;
create policy "donation_accounts_update_own_or_admin"
  on public.actor_donation_accounts for update to authenticated
  using (owner_user_id = auth.uid() or public.is_admin())
  with check (owner_user_id = auth.uid() or public.is_admin());

drop policy if exists "donation_accounts_delete_own_or_admin" on public.actor_donation_accounts;
create policy "donation_accounts_delete_own_or_admin"
  on public.actor_donation_accounts for delete to authenticated
  using (owner_user_id = auth.uid() or public.is_admin());

-- ---------- donations ----------
-- 후원자 본인, 받는 배우(소유 계정), 관리자만 조회
drop policy if exists "donations_select_related" on public.donations;
create policy "donations_select_related"
  on public.donations for select to authenticated
  using (
    donor_user_id = auth.uid()
    or actor_owner_user_id = auth.uid()
    or public.is_admin()
  );

-- 본인 이름으로, 입금 대기 상태로만 신청 (계좌 존재 여부는 트리거가 검증)
drop policy if exists "donations_insert_own" on public.donations;
create policy "donations_insert_own"
  on public.donations for insert to authenticated
  with check (
    public.is_admin()
    or (donor_user_id = auth.uid() and status = 'pending')
  );

-- 상태 변경: 후원자(취소), 배우(입금 완료/취소), 관리자
-- 세부 제한은 protect_donation_fields 트리거가 담당합니다.
drop policy if exists "donations_update_related" on public.donations;
create policy "donations_update_related"
  on public.donations for update to authenticated
  using (
    donor_user_id = auth.uid()
    or actor_owner_user_id = auth.uid()
    or public.is_admin()
  )
  with check (
    donor_user_id = auth.uid()
    or actor_owner_user_id = auth.uid()
    or public.is_admin()
  );

drop policy if exists "donations_delete_admin" on public.donations;
create policy "donations_delete_admin"
  on public.donations for delete to authenticated
  using (public.is_admin());

-- PostgREST 스키마 캐시 갱신
notify pgrst, 'reload schema';
