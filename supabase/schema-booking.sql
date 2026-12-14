-- 씬업 페이지 내 예매 (2026-12-14)
-- 보안 보강(시간 정규화·중복 차단·계좌 형식·알림 계좌 제거)은
-- schema-security-20261214-booking.sql을 이 파일 뒤에 실행하세요.
-- 제작사가 공연 업로드 시 "씬업 페이지에서 예매 가능"을 켜면 회원이
-- 공연 상세에서 회차·인원을 골라 예매를 신청할 수 있습니다.
-- 결제는 카드가 아니라 제작사 계좌로 직접 입금(계좌이체)하거나 현장 결제이며,
-- 씬업은 예매 신청·확인만 중개합니다. 실제 돈은 씬업을 거치지 않습니다.
-- 제작사가 입금을 확인하고 "입금 확인 · 예약 완료"를 누르면 예약이 확정됩니다.
--
-- Supabase SQL Editor에서 schema.sql, schema-producer.sql 실행 후 이 파일을
-- 실행하세요. 재실행해도 안전합니다(idempotent).
--
-- 보안 원칙:
--  * 제작사 입금 계좌는 공개 공연 정보(show_applications)에 넣지 않고
--    show_booking_accounts(본인·관리자만 조회)에 따로 둡니다.
--  * 예매를 신청한 회원에게만 신청 시점 계좌 스냅샷이 예매 행에 복사되어
--    보입니다. 공개 목록·다른 회원에게는 계좌가 노출되지 않습니다.
--  * 예매 생성/확정/취소는 RPC로만 합니다(직접 insert/update 불가).
--    금액·상태·계좌는 서버가 공연 정보 기준으로 정하므로 위조할 수 없습니다.
--  * 예매 행은 신청 회원 본인, 해당 공연 제작사, 관리자만 읽을 수 있습니다.

create extension if not exists pgcrypto;

-- ------------------------------------------------------------
-- 1. show_applications: 예매 가능 여부·가격·결제 방식 (공개 정보)
--    계좌 정보는 여기에 넣지 않습니다.
-- ------------------------------------------------------------
alter table public.show_applications
  add column if not exists booking_enabled boolean not null default false,
  add column if not exists booking_price int check (booking_price is null or booking_price >= 0),
  add column if not exists booking_payment_method text not null default 'bank_transfer',
  add column if not exists booking_capacity int check (booking_capacity is null or booking_capacity between 1 and 100000),
  add column if not exists booking_note text not null default '';

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'show_applications_booking_method_check'
  ) then
    alter table public.show_applications
      add constraint show_applications_booking_method_check
      check (booking_payment_method in ('bank_transfer', 'onsite'));
  end if;
  if not exists (
    select 1 from pg_constraint where conname = 'show_applications_booking_note_len'
  ) then
    alter table public.show_applications
      add constraint show_applications_booking_note_len
      check (char_length(booking_note) <= 500);
  end if;
end $$;

-- 비회원 공개 조회에는 예매 가능 여부·가격·방식만 추가합니다(계좌 없음).
revoke select on public.show_applications from anon;
grant select (id, company_name, title, subtitle, show_type, genre,
  sub_genres, start_date, end_date, venue, venue_address, poster,
  description, synopsis, casting, price, prices, runtime, age_grade,
  ticket_url, schedule, notices, performance_time, credits, status,
  created_at, booking_enabled, booking_price, booking_payment_method,
  booking_capacity, booking_note)
  on public.show_applications to anon;

-- ------------------------------------------------------------
-- 2. show_booking_accounts: 제작사 입금 계좌 (비공개)
-- ------------------------------------------------------------
create table if not exists public.show_booking_accounts (
  show_application_id uuid primary key
    references public.show_applications(id) on delete cascade,
  producer_id    uuid not null references auth.users(id) on delete cascade,
  bank_name      text not null default '' check (char_length(bank_name) <= 30),
  account_number text not null default '' check (char_length(account_number) <= 40),
  account_holder text not null default '' check (char_length(account_holder) <= 30),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

alter table public.show_booking_accounts enable row level security;
revoke all on public.show_booking_accounts from anon, authenticated;
grant select, insert, update, delete on public.show_booking_accounts to authenticated;

drop policy if exists "show_booking_accounts_own_or_admin"
  on public.show_booking_accounts;
create policy "show_booking_accounts_own_or_admin"
  on public.show_booking_accounts for all to authenticated
  using (producer_id = auth.uid() or public.is_admin())
  with check (
    public.is_admin()
    or (
      producer_id = auth.uid()
      and exists (
        select 1 from public.show_applications s
        where s.id = show_application_id and s.user_id = auth.uid()
      )
    )
  );

-- 계좌 저장/수정 RPC (본인 공연만). 계좌이체 예매를 켤 때 사용합니다.
create or replace function public.set_show_booking_account(
  p_show_application_id uuid,
  p_bank_name text,
  p_account_number text,
  p_account_holder text
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner uuid;
begin
  if auth.uid() is null then
    raise exception '로그인이 필요합니다.';
  end if;
  select user_id into v_owner
  from public.show_applications
  where id = p_show_application_id;
  if v_owner is null or (v_owner <> auth.uid() and not public.is_admin()) then
    raise exception '본인 공연의 계좌만 등록할 수 있습니다.';
  end if;
  insert into public.show_booking_accounts
    (show_application_id, producer_id, bank_name, account_number, account_holder)
  values (
    p_show_application_id, v_owner,
    left(btrim(coalesce(p_bank_name, '')), 30),
    left(btrim(coalesce(p_account_number, '')), 40),
    left(btrim(coalesce(p_account_holder, '')), 30)
  )
  on conflict (show_application_id) do update
    set bank_name = excluded.bank_name,
        account_number = excluded.account_number,
        account_holder = excluded.account_holder,
        updated_at = now();
  return true;
end;
$$;
revoke all on function public.set_show_booking_account(uuid, text, text, text)
  from public, anon;
grant execute on function public.set_show_booking_account(uuid, text, text, text)
  to authenticated;

-- ------------------------------------------------------------
-- 3. show_bookings: 씬업 내 예매 신청
--    기존 reservations(외부 예매 기록)와 별개 테이블입니다.
-- ------------------------------------------------------------
create table if not exists public.show_bookings (
  id                  uuid primary key default gen_random_uuid(),
  show_application_id uuid not null
                      references public.show_applications(id) on delete cascade,
  producer_id         uuid references auth.users(id) on delete set null,
  member_id           uuid not null references auth.users(id) on delete cascade,
  show_title          text not null default '',
  member_name         text not null default '',
  performance_date    date not null,
  performance_time    text not null default '' check (char_length(performance_time) <= 40),
  quantity            int not null check (quantity between 1 and 10),
  unit_price          int not null default 0 check (unit_price >= 0),
  total_amount        int not null default 0 check (total_amount >= 0),
  payment_method      text not null default 'bank_transfer'
                      check (payment_method in ('bank_transfer', 'onsite')),
  depositor_name      text not null default '' check (char_length(depositor_name) <= 30),
  -- 신청 시점 입금 계좌 스냅샷: 신청 회원 본인·제작사·관리자만 이 행을 읽습니다.
  bank_name           text not null default '',
  account_number      text not null default '',
  account_holder      text not null default '',
  status              text not null default 'pending_payment'
                      check (status in ('pending_payment', 'confirmed', 'cancelled')),
  confirmed_at        timestamptz,
  cancelled_at        timestamptz,
  cancelled_by        text check (cancelled_by is null
                      or cancelled_by in ('member', 'producer', 'admin')),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

create index if not exists idx_show_bookings_member
  on public.show_bookings (member_id, created_at desc);
create index if not exists idx_show_bookings_producer
  on public.show_bookings (producer_id, created_at desc);
create index if not exists idx_show_bookings_show
  on public.show_bookings (show_application_id, performance_date, status);

alter table public.show_bookings enable row level security;
-- 읽기만 허용하고 쓰기는 아래 RPC로만 합니다.
revoke all on public.show_bookings from anon, authenticated;
grant select on public.show_bookings to authenticated;

drop policy if exists "show_bookings_select_own_or_producer_or_admin"
  on public.show_bookings;
create policy "show_bookings_select_own_or_producer_or_admin"
  on public.show_bookings for select to authenticated
  using (
    member_id = auth.uid()
    or producer_id = auth.uid()
    or public.is_admin()
  );

-- ------------------------------------------------------------
-- 4. 알림 헬퍼 (기존 notifications 재사용)
--    schema-approval-notify.sql의 notify_member가 있으면 그대로 쓰고,
--    없으면 같은 이름으로 만들어 둡니다.
-- ------------------------------------------------------------
create or replace function public.notify_member(
  p_user_id uuid, p_title text, p_body text, p_link text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_user_id is null then return; end if;
  insert into public.notifications (user_id, target, title, body, link)
  values (p_user_id, 'member', left(p_title, 100), left(p_body, 1000), p_link);
end;
$$;
revoke all on function public.notify_member(uuid, text, text, text)
  from public, anon, authenticated;

-- 예매 각 단계 알림:
--  * 신청 접수: 제작사에게 "예매 내역이 도착했어요",
--               회원에게 "예매 신청이 완료됐어요"(계좌이체는 입금 안내)
--  * 입금 확인·확정: 회원에게 "예매가 성공적으로 완료되었어요"
--  * 취소: 상대방(회원 취소면 제작사, 제작사 취소면 회원)에게 알림
create or replace function public.notify_show_booking()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_when text := to_char(new.performance_date, 'YYYY.MM.DD')
    || case when nullif(btrim(new.performance_time), '') is not null
            then ' ' || btrim(new.performance_time) else '' end;
  v_amount text := to_char(new.total_amount, 'FM999,999,999') || '원';
begin
  if tg_op = 'INSERT' then
    perform public.notify_member(new.producer_id,
      '새 예매 내역이 도착했어요',
      format('"%s" %s · %s매(%s) 예매 신청이 들어왔어요. %s제작사 전용 페이지의 공연별 예매 관리에서 확인해주세요.',
        new.show_title, v_when, new.quantity, v_amount,
        case when new.payment_method = 'bank_transfer' and new.status = 'pending_payment'
             then format('입금자명: %s. 입금이 확인되면 "입금 확인 · 예약 완료"를 눌러주세요. ',
               coalesce(nullif(btrim(new.depositor_name), ''), new.member_name))
             else '' end),
      'producer.html');
    if new.status = 'confirmed' then
      perform public.notify_member(new.member_id,
        '예매가 성공적으로 완료되었어요',
        format('"%s" %s · %s매 예약이 확정됐어요.%s 마이페이지에서 예약한 공연 내역을 확인할 수 있어요.',
          new.show_title, v_when, new.quantity,
          case when new.payment_method = 'onsite'
               then format(' 공연 당일 현장에서 %s을 결제해주세요.', v_amount)
               else '' end),
        'mypage.html');
    else
      perform public.notify_member(new.member_id,
        '예매 신청이 완료됐어요',
        format('"%s" %s · %s매 예매를 신청했어요. 마이페이지 예매 내역에서 입금 계좌를 확인하고 %s을 입금해주세요. 제작사가 입금을 확인하면 예약이 확정되고 다시 알려드릴게요.',
          new.show_title, v_when, new.quantity, v_amount),
        'mypage.html');
    end if;
  elsif tg_op = 'UPDATE' and old.status is distinct from new.status then
    if new.status = 'confirmed' then
      perform public.notify_member(new.member_id,
        '예매가 성공적으로 완료되었어요',
        format('제작사가 입금을 확인했어요. "%s" %s · %s매 예약이 확정됐어요. 마이페이지에서 예약한 공연 내역을 확인할 수 있어요.',
          new.show_title, v_when, new.quantity),
        'mypage.html');
    elsif new.status = 'cancelled' then
      if new.cancelled_by = 'member' then
        perform public.notify_member(new.producer_id,
          '예매가 취소됐어요',
          format('"%s" %s · %s매 예매가 회원에 의해 취소됐어요. 제작사 전용 페이지에서 확인할 수 있어요.',
            new.show_title, v_when, new.quantity),
          'producer.html');
      else
        perform public.notify_member(new.member_id,
          '예매가 취소됐어요',
          format('"%s" %s · %s매 예매가 제작사에 의해 취소됐어요.%s 마이페이지에서 내역을 확인할 수 있어요.',
            new.show_title, v_when, new.quantity,
            case when old.status = 'confirmed'
                 then ' 이미 입금하셨다면 제작사에 환불을 문의해주세요.'
                 else '' end),
          'mypage.html');
      end if;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_notify_show_booking on public.show_bookings;
create trigger trg_notify_show_booking
  after insert or update of status on public.show_bookings
  for each row execute function public.notify_show_booking();

-- ------------------------------------------------------------
-- 5. 예매 신청 RPC
--    금액·결제 방식·계좌는 서버가 공연 정보에서 가져옵니다.
-- ------------------------------------------------------------
create or replace function public.create_show_booking(
  p_show_application_id uuid,
  p_performance_date date,
  p_performance_time text default '',
  p_quantity int default 1,
  p_depositor_name text default ''
)
returns public.show_bookings
language plpgsql
security definer
set search_path = public
as $$
declare
  v_show public.show_applications%rowtype;
  v_account public.show_booking_accounts%rowtype;
  v_member_name text;
  v_unit_price int;
  v_status text;
  v_booked int;
  v_booking public.show_bookings%rowtype;
begin
  if auth.uid() is null then
    raise exception '로그인 후 예매할 수 있습니다.';
  end if;
  if p_quantity is null or p_quantity < 1 or p_quantity > 10 then
    raise exception '인원은 1명부터 10명까지 선택할 수 있습니다.';
  end if;
  if p_performance_date is null or p_performance_date < current_date then
    raise exception '지난 날짜는 예매할 수 없습니다.';
  end if;

  select * into v_show
  from public.show_applications
  where id = p_show_application_id
  for update;
  if not found or v_show.status <> 'approved' or not v_show.booking_enabled then
    raise exception '씬업 예매가 열려 있지 않은 공연입니다.';
  end if;
  if v_show.start_date is not null and p_performance_date < v_show.start_date then
    raise exception '공연 기간 안의 날짜를 선택해주세요.';
  end if;
  if v_show.end_date is not null and p_performance_date > v_show.end_date then
    raise exception '공연 기간 안의 날짜를 선택해주세요.';
  end if;

  -- 하루 신청 남용 방지 (취소 제외 10건)
  if (select count(*) from public.show_bookings
      where member_id = auth.uid()
        and status <> 'cancelled'
        and created_at >= now() - interval '1 day') >= 10 then
    raise exception '하루 예매 신청 한도를 넘었어요. 내일 다시 시도해주세요.';
  end if;

  -- 회차 정원 확인 (제작사가 정한 경우)
  if v_show.booking_capacity is not null then
    select coalesce(sum(quantity), 0) into v_booked
    from public.show_bookings
    where show_application_id = v_show.id
      and performance_date = p_performance_date
      and btrim(performance_time) = btrim(coalesce(p_performance_time, ''))
      and status in ('pending_payment', 'confirmed');
    if v_booked + p_quantity > v_show.booking_capacity then
      raise exception '선택한 회차의 남은 자리가 부족합니다.';
    end if;
  end if;

  if v_show.booking_payment_method = 'bank_transfer' then
    select * into v_account
    from public.show_booking_accounts
    where show_application_id = v_show.id;
    if not found
       or btrim(coalesce(v_account.account_number, '')) = ''
       or btrim(coalesce(v_account.bank_name, '')) = '' then
      raise exception '제작사 입금 계좌가 아직 등록되지 않아 예매할 수 없습니다.';
    end if;
  end if;

  select coalesce(nullif(btrim(nickname), ''), nullif(btrim(name), ''), '씬업 회원')
    into v_member_name
  from public.profiles
  where id = auth.uid();
  v_member_name := coalesce(v_member_name, '씬업 회원');

  v_unit_price := coalesce(v_show.booking_price, v_show.price, 0);
  v_status := case
    when v_show.booking_payment_method = 'bank_transfer' and v_unit_price > 0
      then 'pending_payment'
    else 'confirmed'
  end;

  insert into public.show_bookings (
    show_application_id, producer_id, member_id, show_title, member_name,
    performance_date, performance_time, quantity, unit_price, total_amount,
    payment_method, depositor_name, bank_name, account_number, account_holder,
    status, confirmed_at
  ) values (
    v_show.id, v_show.user_id, auth.uid(), v_show.title, v_member_name,
    p_performance_date, left(btrim(coalesce(p_performance_time, '')), 40),
    p_quantity, v_unit_price, v_unit_price * p_quantity,
    v_show.booking_payment_method,
    left(btrim(coalesce(p_depositor_name, '')), 30),
    case when v_show.booking_payment_method = 'bank_transfer'
         then v_account.bank_name else '' end,
    case when v_show.booking_payment_method = 'bank_transfer'
         then v_account.account_number else '' end,
    case when v_show.booking_payment_method = 'bank_transfer'
         then v_account.account_holder else '' end,
    v_status,
    case when v_status = 'confirmed' then now() end
  )
  returning * into v_booking;

  return v_booking;
end;
$$;
revoke all on function public.create_show_booking(uuid, date, text, int, text)
  from public, anon;
grant execute on function public.create_show_booking(uuid, date, text, int, text)
  to authenticated;

-- ------------------------------------------------------------
-- 6. 제작사 입금 확인·예약 확정 RPC
-- ------------------------------------------------------------
create or replace function public.confirm_show_booking(p_booking_id uuid)
returns public.show_bookings
language plpgsql
security definer
set search_path = public
as $$
declare
  v_booking public.show_bookings%rowtype;
begin
  if auth.uid() is null then
    raise exception '로그인이 필요합니다.';
  end if;
  update public.show_bookings
     set status = 'confirmed',
         confirmed_at = now(),
         updated_at = now()
   where id = p_booking_id
     and status = 'pending_payment'
     and (producer_id = auth.uid() or public.is_admin())
  returning * into v_booking;
  if not found then
    raise exception '확정할 수 있는 예매가 아닙니다. 입금 대기 상태인지 확인해주세요.';
  end if;
  return v_booking;
end;
$$;
revoke all on function public.confirm_show_booking(uuid) from public, anon;
grant execute on function public.confirm_show_booking(uuid) to authenticated;

-- ------------------------------------------------------------
-- 7. 예매 취소 RPC (회원 본인 또는 해당 공연 제작사·관리자)
-- ------------------------------------------------------------
create or replace function public.cancel_show_booking(p_booking_id uuid)
returns public.show_bookings
language plpgsql
security definer
set search_path = public
as $$
declare
  v_booking public.show_bookings%rowtype;
  v_by text;
begin
  if auth.uid() is null then
    raise exception '로그인이 필요합니다.';
  end if;
  select * into v_booking
  from public.show_bookings
  where id = p_booking_id
  for update;
  if not found or v_booking.status = 'cancelled' then
    raise exception '취소할 수 있는 예매가 아닙니다.';
  end if;
  if v_booking.member_id = auth.uid() then
    v_by := 'member';
  elsif v_booking.producer_id = auth.uid() then
    v_by := 'producer';
  elsif public.is_admin() then
    v_by := 'admin';
  else
    raise exception '본인 예매나 본인 공연의 예매만 취소할 수 있습니다.';
  end if;

  update public.show_bookings
     set status = 'cancelled',
         cancelled_at = now(),
         cancelled_by = v_by,
         updated_at = now()
   where id = p_booking_id
  returning * into v_booking;
  return v_booking;
end;
$$;
revoke all on function public.cancel_show_booking(uuid) from public, anon;
grant execute on function public.cancel_show_booking(uuid) to authenticated;

notify pgrst, 'reload schema';
