-- 씬업 보안 강화: 페이지 내 예매(계좌이체) (2026-12-14)
-- 전제: schema-booking.sql 실행 완료. 재실행해도 안전합니다(idempotent).
--
-- 막는 것:
--  1) 회차 시간을 자유 텍스트로 바꿔가며 회차 정원을 우회하는 것
--     (예: "19:30" / "7시30분" / "저녁"을 서로 다른 회차로 계산).
--     시간을 HH:MM으로 정규화하고 그 외 형식은 거부합니다.
--  2) 같은 회차에 활성 예매를 여러 건 만들어 좌석을 선점하거나
--     제작사 계좌를 반복 조회하는 것 (공연 행 잠금 안에서 검사).
--  3) 입금 계좌번호 전체가 알림 본문에 복사되어 오래 남는 것.
--     계좌는 예매 행(본인·제작사·관리자만 조회)에만 두고,
--     알림에는 마이페이지에서 확인하라고만 안내합니다.
--     이미 발송된 알림 본문의 계좌 표기도 함께 지웁니다.
--  4) 계좌번호 칸에 임의 텍스트/스크립트성 문자열을 넣는 것,
--     예매 가격을 비정상적으로 크게 넣어 금액 계산을 깨는 것.
--  5) 계좌이체 유료 예매에서 입금자명을 비워 제작사 확인을 어렵게 하는 것.

-- ------------------------------------------------------------
-- 1. 가격·회차 시간 형식 상한 (기존 행은 not valid로 건너뜀)
-- ------------------------------------------------------------
do $$
begin
  if to_regclass('public.show_applications') is not null
     and not exists (select 1 from pg_constraint
                     where conname = 'show_applications_booking_price_cap') then
    alter table public.show_applications
      add constraint show_applications_booking_price_cap
      check (booking_price is null or booking_price between 0 and 10000000)
      not valid;
  end if;
  if to_regclass('public.show_bookings') is not null then
    if not exists (select 1 from pg_constraint
                   where conname = 'show_bookings_time_format') then
      alter table public.show_bookings
        add constraint show_bookings_time_format
        check (performance_time = ''
               or performance_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$')
        not valid;
    end if;
    if not exists (select 1 from pg_constraint
                   where conname = 'show_bookings_amount_cap') then
      alter table public.show_bookings
        add constraint show_bookings_amount_cap
        check (unit_price between 0 and 10000000
               and total_amount between 0 and 100000000)
        not valid;
    end if;
  end if;
end $$;

-- ------------------------------------------------------------
-- 2. 제작사 입금 계좌 형식 검증 (직접 insert/update도 차단)
-- ------------------------------------------------------------
create or replace function public.guard_show_booking_account()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.bank_name := left(btrim(coalesce(new.bank_name, '')), 30);
  new.account_holder := left(btrim(coalesce(new.account_holder, '')), 30);
  new.account_number := replace(btrim(coalesce(new.account_number, '')), ' ', '');
  if new.bank_name ~ '[[:cntrl:]<>]' or new.account_holder ~ '[[:cntrl:]<>]' then
    raise exception '은행명과 예금주에는 사용할 수 없는 문자가 있습니다.';
  end if;
  if new.account_number <> ''
     and (new.account_number !~ '^[0-9-]{8,30}$'
          or char_length(regexp_replace(new.account_number, '\D', '', 'g')) < 8) then
    raise exception '계좌번호는 숫자와 - 만으로 입력해주세요.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function public.guard_show_booking_account() from public, anon, authenticated;

do $$
begin
  if to_regclass('public.show_booking_accounts') is not null then
    drop trigger if exists trg_guard_show_booking_account
      on public.show_booking_accounts;
    create trigger trg_guard_show_booking_account
      before insert or update on public.show_booking_accounts
      for each row execute function public.guard_show_booking_account();
  end if;
end $$;

-- 계좌 저장 RPC도 같은 검증을 거칩니다(트리거와 이중).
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
  v_account text := replace(btrim(coalesce(p_account_number, '')), ' ', '');
begin
  if auth.uid() is null then
    raise exception '로그인이 필요합니다.';
  end if;
  if v_account !~ '^[0-9-]{8,30}$'
     or char_length(regexp_replace(v_account, '\D', '', 'g')) < 8 then
    raise exception '계좌번호는 숫자와 - 만으로 입력해주세요.';
  end if;
  if btrim(coalesce(p_bank_name, '')) = ''
     or btrim(coalesce(p_account_holder, '')) = '' then
    raise exception '입금 은행과 예금주를 입력해주세요.';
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
    left(btrim(p_bank_name), 30), v_account,
    left(btrim(p_account_holder), 30)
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
-- 3. 예매 신청 RPC: 시간 정규화·중복 활성 예매·입금자명·가격 상한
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
  v_time text := btrim(coalesce(p_performance_time, ''));
  v_depositor text := left(
    regexp_replace(coalesce(p_depositor_name, ''),
                   '[[:cntrl:]]', '', 'g'), 30);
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
  -- 회차 시간은 비우거나 HH:MM만 허용합니다(정원 계산 우회 차단).
  if v_time <> '' then
    if v_time !~ '^([0-9]|[01][0-9]|2[0-3]):[0-5][0-9]$' then
      raise exception '회차 시간을 19:30처럼 입력해주세요.';
    end if;
    v_time := lpad(split_part(v_time, ':', 1), 2, '0')
              || ':' || split_part(v_time, ':', 2);
  end if;
  v_depositor := btrim(v_depositor);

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

  v_unit_price := coalesce(v_show.booking_price, v_show.price, 0);
  if v_unit_price < 0 or v_unit_price > 10000000 then
    raise exception '예매 가격이 올바르지 않아 신청할 수 없습니다.';
  end if;
  if v_show.booking_payment_method = 'bank_transfer'
     and v_unit_price > 0 and v_depositor = '' then
    raise exception '입금자명을 입력해주세요. 제작사가 입금을 확인하는 데 써요.';
  end if;

  -- 같은 회차 활성 예매 중복 차단 (공연 행 잠금으로 동시 신청도 직렬화)
  if exists (select 1 from public.show_bookings
             where member_id = auth.uid()
               and show_application_id = v_show.id
               and performance_date = p_performance_date
               and performance_time = v_time
               and status in ('pending_payment', 'confirmed')) then
    raise exception '이미 같은 회차로 신청한 예매가 있어요. 마이페이지에서 확인해주세요.';
  end if;

  -- 하루 신청 남용 방지 (취소 제외 10건)
  if (select count(*) from public.show_bookings
      where member_id = auth.uid()
        and status <> 'cancelled'
        and created_at >= now() - interval '1 day') >= 10 then
    raise exception '하루 예매 신청 한도를 넘었어요. 내일 다시 시도해주세요.';
  end if;

  -- 회차 정원 확인 (제작사가 정한 경우, 정규화된 시간 기준)
  if v_show.booking_capacity is not null then
    select coalesce(sum(quantity), 0) into v_booked
    from public.show_bookings
    where show_application_id = v_show.id
      and performance_date = p_performance_date
      and performance_time = v_time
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
    p_performance_date, v_time, p_quantity, v_unit_price,
    v_unit_price * p_quantity,
    v_show.booking_payment_method, v_depositor,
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
-- 4. 알림 본문에 계좌번호를 복사하지 않기 + 기존 알림에서 지우기
-- ------------------------------------------------------------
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
revoke all on function public.notify_show_booking() from public, anon, authenticated;

-- 기존 알림 본문에 복사됐던 계좌 표기 제거
do $$
begin
  if to_regclass('public.notifications') is not null then
    update public.notifications
       set body = regexp_replace(
             body,
             '아래 계좌로 ([^ ]+)을 입금해주세요\. .* \(예금주 .*\)\.',
             '마이페이지 예매 내역에서 입금 계좌를 확인하고 \1을 입금해주세요.')
     where body like '%아래 계좌로%입금해주세요%예금주%';
  end if;
end $$;

notify pgrst, 'reload schema';
