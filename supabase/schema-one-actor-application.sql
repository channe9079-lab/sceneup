-- 씬업 배우 등록 신청 회원당 1개 제한 (2026-12-14)
-- Supabase SQL Editor에서 기존 스키마(schema.sql 등, public.is_admin() 포함)
-- 실행 후 이 파일을 실행하세요. 재실행해도 안전합니다.
--
-- 규칙: 회원(user_id)당 활성 신청(검토 중 pending / 승인 approved)은 1개만
-- 허용합니다. 반려(rejected) 신청은 개수 제한에서 제외되어, 반려 후 수정해
-- 다시 제출하거나 새로 신청할 수 있습니다.
-- 관리자(public.is_admin())의 대리 등록·수정은 이 제한을 받지 않습니다.
--
-- 부분 유니크 인덱스 대신 트리거를 쓰는 이유: 인덱스는 관리자 대리 등록까지
-- 막아버리지만, 트리거는 관리자(public.is_admin())를 예외로 둘 수 있습니다.
-- 동시 신청 경쟁은 회원별 advisory lock으로 직렬화해 막습니다.
--
-- 기존 중복 데이터 주의: 이미 활성 신청이 2개 이상인 회원이 있어도 이 파일은
-- 실패하지 않습니다. 중복 회원을 NOTICE로 알리고, 트리거는 설치해 이후의
-- 새 중복 신청을 막습니다. 기존 중복은 관리자 페이지에서 오래된 신청을
-- 반려/삭제해 정리해주세요.

-- ------------------------------------------------------------
-- 0. 기존 중복 확인 (실패시키지 않고 알리기만 합니다)
-- ------------------------------------------------------------
do $$
declare
  dup_count integer;
  dup_list text;
begin
  if to_regclass('public.actor_applications') is null then
    raise notice 'actor_applications 테이블이 없어 건너뜁니다. schema.sql을 먼저 실행하세요.';
    return;
  end if;

  select count(*), string_agg(user_id::text || ' (' || cnt || '건)', ', ')
    into dup_count, dup_list
  from (
    select user_id, count(*) as cnt
    from public.actor_applications
    where user_id is not null
      and status in ('pending', 'approved')
    group by user_id
    having count(*) > 1
  ) d;

  if coalesce(dup_count, 0) > 0 then
    raise notice '활성 배우 신청이 2개 이상인 회원이 %명 있습니다: %. 트리거는 설치되며 이후 새 중복 신청은 막힙니다. 기존 중복은 관리자 페이지에서 정리해주세요.',
      dup_count, dup_list;
  else
    raise notice '활성 배우 신청 중복이 없습니다.';
  end if;
end $$;

-- ------------------------------------------------------------
-- 1. 트리거: 친절한 오류 메시지와 상태 전이 검사
--    - 새 신청(insert)이 활성 상태이고 같은 회원의 다른 활성 신청이 있으면 거부
--    - 반려 건을 수정해 pending으로 되돌리는 전이도 같은 검사를 받습니다
--      (자기 자신은 제외하므로 반려 1건 재제출은 허용)
--    - 관리자는 예외 (대리 등록·상태 조정 가능)
--    - user_id가 없는 행(계정 미연결 레거시)은 제한 대상이 아닙니다
-- ------------------------------------------------------------
create or replace function public.enforce_one_active_actor_application()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.user_id is null then
    return new;
  end if;
  if coalesce(new.status, 'pending') not in ('pending', 'approved') then
    return new;
  end if;
  -- 관리자 대리 등록/수정은 막지 않습니다.
  if public.is_admin() then
    return new;
  end if;
  -- 같은 회원의 동시 신청을 직렬화해 검사-삽입 사이 경쟁을 막습니다.
  perform pg_advisory_xact_lock(hashtextextended(new.user_id::text, 0));
  if exists (
    select 1
    from public.actor_applications a
    where a.user_id = new.user_id
      and a.status in ('pending', 'approved')
      and (new.id is null or a.id <> new.id)
  ) then
    raise exception '이미 검토 중이거나 승인된 배우 등록 신청이 있어 다른 배우는 신청할 수 없습니다. 마이페이지에서 신청 상태를 확인해주세요.'
      using errcode = 'unique_violation';
  end if;
  return new;
end;
$$;

do $$
begin
  if to_regclass('public.actor_applications') is not null then
    drop trigger if exists trg_one_active_actor_application
      on public.actor_applications;
    create trigger trg_one_active_actor_application
      before insert or update of status, user_id
      on public.actor_applications
      for each row
      execute function public.enforce_one_active_actor_application();
  end if;
end $$;

-- 확인용 (선택 실행):
-- select user_id, count(*) from public.actor_applications
-- where status in ('pending','approved') and user_id is not null
-- group by user_id having count(*) > 1;
