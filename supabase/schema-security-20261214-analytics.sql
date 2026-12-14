-- 씬업 보안 강화: 방문 통계 남용 방지 + 탈퇴 시 통계 삭제 (2026-12-14 20:40)
-- Supabase SQL Editor에서 이 파일 전체를 실행하세요. 재실행해도 안전합니다.
--
-- 배경:
--   track_visit/track_heartbeat는 비로그인(anon)도 호출할 수 있어, 그대로 두면
--   누구나 무작위 세션 ID로 통계 행을 무한히 만들거나(무료 DB 용량 소진),
--   페이지뷰·체류 시간을 즉시 부풀리거나, 경로·방문자 ID 칸에 임의의
--   개인정보 텍스트를 넣어둘 수 있었습니다. 또 회원 탈퇴 시 통계 행은
--   user_id만 비워지고 방문자 ID가 남아 같은 브라우저의 다음 계정과
--   연결될 수 있었습니다.
--
-- 조치:
--   1) 방문자 ID는 UUID 형식만 허용 (임의 텍스트 저장 차단)
--   2) 경로는 쿼리스트링·해시를 떼고 허용 문자만 남김 (토큰·개인정보 차단)
--   3) 새 세션 행 생성은 분당 300개까지만 (정상 방문은 영향 없음)
--   4) 페이지뷰는 세션당 1초에 1회까지, 총 1000회 상한
--   5) 체류 시간은 서버 시계 기준 실제 경과 시간까지만 적립, 총 12시간 상한
--   6) 180일 지난 통계 행은 호출 중 확률적으로 조금씩 삭제 (보관 기간 제한)
--   7) 본인 탈퇴·관리자 회원 삭제 시 그 회원의 통계 행도 함께 삭제
--   최종 관리자 본인 방문 제외 동작은 기존과 동일하게 유지합니다.

create or replace function public.track_visit(
  p_session_id uuid,
  p_visitor_id text,
  p_path text,
  p_count_page_view boolean default true
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_path text;
begin
  -- 방문자 ID는 브라우저가 만든 UUID만 허용합니다.
  if p_session_id is null
     or p_visitor_id is null
     or p_visitor_id !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
    return;
  end if;
  if public.is_super_admin() then
    delete from public.analytics_sessions
     where id = p_session_id and visitor_id = p_visitor_id;
    return;
  end if;

  -- 보관 기간(180일) 지난 행을 가끔 조금씩 정리합니다.
  if random() < 0.02 then
    delete from public.analytics_sessions
     where id in (
       select id from public.analytics_sessions
        where started_at < now() - interval '180 days'
        limit 200
     );
  end if;

  -- 새 행 폭주 방지: 최근 1분간 만들어진 세션이 300개를 넘으면
  -- 새 행은 만들지 않습니다. 이미 있는 세션의 갱신은 그대로 진행합니다.
  if not exists (select 1 from public.analytics_sessions where id = p_session_id)
     and (select count(*) from public.analytics_sessions
           where started_at > now() - interval '1 minute') >= 300 then
    return;
  end if;

  -- 경로는 쿼리·해시를 떼고 안전한 문자만 남깁니다.
  v_path := split_part(split_part(coalesce(p_path, '/'), '?', 1), '#', 1);
  if v_path !~ '^/[A-Za-z0-9/_.\-]*$' then
    v_path := '/';
  end if;
  v_path := left(v_path, 200);

  insert into public.analytics_sessions
    (id, visitor_id, user_id, first_path, page_views, started_at, last_seen_at)
  values
    (p_session_id, p_visitor_id, auth.uid(), v_path, 1, now(), now())
  on conflict (id) do update set
    -- 페이지뷰는 1초에 1회까지만 세고, 세션 총 1000회를 넘기지 않습니다.
    page_views = least(
      public.analytics_sessions.page_views
        + case when coalesce(p_count_page_view, true)
                and public.analytics_sessions.last_seen_at < now() - interval '1 second'
               then 1 else 0 end,
      1000),
    user_id = coalesce(excluded.user_id, public.analytics_sessions.user_id),
    last_seen_at = now()
  where public.analytics_sessions.visitor_id = excluded.visitor_id;
end;
$$;

create or replace function public.track_heartbeat(
  p_session_id uuid,
  p_visitor_id text,
  p_seconds integer
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_session_id is null
     or p_visitor_id is null
     or p_visitor_id !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
    return;
  end if;
  if public.is_super_admin() then
    delete from public.analytics_sessions
     where id = p_session_id and visitor_id = p_visitor_id;
    return;
  end if;
  -- 체류 시간은 서버 시계로 실제 지난 시간(+2초 여유)까지만 적립합니다.
  -- 연달아 호출해도 시간이 부풀지 않고, 세션 총 12시간을 넘기지 않습니다.
  update public.analytics_sessions set
    duration_seconds = least(
      duration_seconds + least(
        greatest(coalesce(p_seconds, 0), 0),
        60,
        greatest(extract(epoch from (now() - last_seen_at))::integer, 0) + 2
      ),
      43200),
    user_id = coalesce(auth.uid(), user_id),
    last_seen_at = now()
  where id = p_session_id
    and visitor_id = p_visitor_id;
end;
$$;

revoke all on function public.track_visit(uuid, text, text, boolean) from public;
revoke all on function public.track_heartbeat(uuid, text, integer) from public;
grant execute on function public.track_visit(uuid, text, text, boolean) to anon, authenticated;
grant execute on function public.track_heartbeat(uuid, text, integer) to anon, authenticated;

-- 보관 기간이 지난 기존 행 정리 (지금은 해당 행이 없을 수 있습니다)
delete from public.analytics_sessions
 where started_at < now() - interval '180 days';

-- ------------------------------------------------------------
-- 회원 탈퇴 시 방문 통계 행도 함께 삭제
-- (기존 delete_my_account / admin_delete_member에 통계 삭제를 더한 버전.
--  이 파일 실행 후에는 옛 파일을 다시 실행하지 마세요.)
-- ------------------------------------------------------------
create or replace function public.delete_my_account()
returns boolean
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  my_id uuid := auth.uid();
  my_email text;
begin
  if my_id is null then
    raise exception 'not logged in';
  end if;
  select lower(email) into my_email from auth.users where id = my_id;
  if my_email = 'channe9079@gmail.com' then
    raise exception 'the super admin account cannot be deleted here';
  end if;

  if to_regclass('public.actor_applications') is not null then
    delete from public.actor_applications
      where user_id = my_id or lower(coalesce(owner_email, '')) = my_email;
  end if;
  if to_regclass('public.show_applications') is not null then
    delete from public.show_applications
      where user_id = my_id or lower(coalesce(owner_email, '')) = my_email;
  end if;
  if to_regclass('public.inquiries') is not null then
    delete from public.inquiries where user_id = my_id;
  end if;
  -- 방문 통계는 user_id가 set null이라, 지우지 않으면 방문자 ID가 남아
  -- 같은 브라우저의 다음 계정과 연결될 수 있어 함께 지웁니다.
  if to_regclass('public.analytics_sessions') is not null then
    delete from public.analytics_sessions where user_id = my_id;
  end if;

  delete from auth.users where id = my_id;
  return true;
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

create or replace function public.admin_delete_member(target_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  target_email text;
begin
  if lower(coalesce(auth.jwt() ->> 'email', '')) <> 'channe9079@gmail.com' then
    raise exception 'only the super admin can delete members';
  end if;

  select lower(email) into target_email from auth.users where id = target_id;
  if target_email is null then
    return true;
  end if;
  if target_email = 'channe9079@gmail.com' then
    raise exception 'cannot delete the super admin';
  end if;

  delete from public.actor_applications
    where user_id = target_id or lower(coalesce(owner_email, '')) = target_email;
  delete from public.show_applications
    where user_id = target_id or lower(coalesce(owner_email, '')) = target_email;
  delete from public.inquiries where user_id = target_id;
  if to_regclass('public.analytics_sessions') is not null then
    delete from public.analytics_sessions where user_id = target_id;
  end if;

  delete from auth.users where id = target_id;
  return true;
end;
$$;

revoke all on function public.admin_delete_member(uuid) from public, anon;
grant execute on function public.admin_delete_member(uuid) to authenticated;
