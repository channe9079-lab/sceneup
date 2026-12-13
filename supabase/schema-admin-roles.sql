-- 씬업 관리자 권한 구분 (2026-12-13)
-- 최종 관리자(channe9079@gmail.com)만 관리자 권한을 부여·회수할 수 있습니다.
-- 부여받은 관리자(role='admin')는 검토·문의 답변 등 일반 관리 기능을 사용할 수 있지만,
-- 다른 회원의 role을 바꾸거나 최종 관리자 권한을 건드릴 수 없습니다.
-- 데이터·설정(내보내기/가져오기/초기화)은 프론트에서 최종 관리자 전용으로 제한됩니다.
-- Supabase SQL Editor에서 이 파일을 실행하세요.

create or replace function public.is_super_admin()
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select coalesce(
    lower(coalesce(auth.jwt() ->> 'email', '')) = 'channe9079@gmail.com',
    false
  );
$$;

grant execute on function public.is_super_admin() to anon, authenticated;

-- profiles 보호 트리거 갱신:
-- - role 변경은 최종 관리자만 가능 (부여받은 관리자는 role을 바꿀 수 없음)
-- - 그 외 기존 보호 규칙(본인 points/승인상태 등)은 그대로 유지
create or replace function public.protect_profile_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and new.role is distinct from old.role
     and not public.is_super_admin() then
    new.role := old.role;
  end if;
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
