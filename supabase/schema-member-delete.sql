-- 씬업 관리자 회원 삭제 (2026-12-13)
-- Supabase SQL Editor에서 이 파일을 실행하세요. 재실행해도 안전합니다.
--
-- 왜 필요한가:
--   프론트에서 public.profiles 행만 지우면 로그인 계정(auth.users)이 남아 있어
--   그 회원이 다시 로그인할 때 프로필이 자동으로 되살아납니다.
--   이 RPC는 최종 관리자만 호출할 수 있고, auth.users 행을 지워
--   profiles·favorites·reservations·reviews·watched·tastes·comments 등
--   on delete cascade 로 연결된 기록까지 함께 삭제합니다.
--   실행 전에는 프론트가 프로필 삭제 + 삭제 기록으로 재등장을 막습니다.

create or replace function public.admin_delete_member(target_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  target_email text;
begin
  -- 최종 관리자만 회원 계정을 완전히 삭제할 수 있습니다.
  if lower(coalesce(auth.jwt() ->> 'email', '')) <> 'channe9079@gmail.com' then
    raise exception 'only the super admin can delete members';
  end if;

  select lower(email) into target_email from auth.users where id = target_id;
  if target_email is null then
    -- 이미 지워진 계정이면 성공으로 봅니다.
    return true;
  end if;
  if target_email = 'channe9079@gmail.com' then
    raise exception 'cannot delete the super admin';
  end if;

  -- user_id가 set null인 신청 기록은 소유자 이메일까지 지워 기록이 남지 않게 합니다.
  delete from public.actor_applications
    where user_id = target_id or lower(coalesce(owner_email, '')) = target_email;
  delete from public.show_applications
    where user_id = target_id or lower(coalesce(owner_email, '')) = target_email;
  delete from public.inquiries where user_id = target_id;

  -- auth 계정 삭제: profiles 등 cascade 연결 기록이 함께 삭제됩니다.
  delete from auth.users where id = target_id;
  return true;
end;
$$;

revoke all on function public.admin_delete_member(uuid) from public, anon;
grant execute on function public.admin_delete_member(uuid) to authenticated;
