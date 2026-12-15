-- 배우 후원 정산 계좌 전체 번호 서버 측 차단 (2026-12-15 보안 배치)
-- 상태: 미실행. Supabase SQL Editor에서 이 파일 전체를 실행해야 서버에 적용됩니다.
--
-- 배경: actor_donation_accounts는 authenticated 역할에 테이블 단위 SELECT가
-- 부여돼 있어, RLS(본인·관리자만)를 통과하면 API 직접 호출로 전체
-- account_number를 읽을 수 있었습니다. 클라이언트(js/supabase-client.js)는
-- 2026-12-15부터 account_number를 조회하지 않지만, 서버에서도 컬럼 단위로
-- 막아 우회 조회를 차단합니다.
--
-- 영향:
-- - 앱에서 정산 계좌 등록/수정/삭제, 등록 여부 확인(donation_account_registered),
--   후원 신청 트리거(prepare_donation, security definer)는 그대로 동작합니다.
-- - 전체 계좌번호는 Supabase 대시보드/service_role로만 확인할 수 있습니다.
--   정산 실무에서 전체 번호가 필요하면 대시보드에서 확인하세요.
-- - INSERT/UPDATE 권한은 유지되므로 본인이 새 계좌번호를 저장하는 것은 가능합니다.

do $$
begin
  if to_regclass('public.actor_donation_accounts') is null then
    raise notice 'actor_donation_accounts 테이블이 없어 건너뜁니다.';
    return;
  end if;

  -- 테이블 단위 SELECT를 거두고, account_number를 뺀 컬럼만 다시 부여합니다.
  execute 'revoke select on public.actor_donation_accounts from public, anon, authenticated';
  execute 'grant select (
             id, actor_application_id, actor_key, owner_user_id, owner_email,
             actor_name, bank_name, account_holder, consent_public, is_active,
             created_at, updated_at
           ) on public.actor_donation_accounts to authenticated';
end $$;

notify pgrst, 'reload schema';
