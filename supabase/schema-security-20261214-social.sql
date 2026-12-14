-- 씬업 보안 강화: 친구 이메일 조회 남용 방지 (2026-12-14)
-- Supabase SQL Editor에서 실행하세요. 재실행해도 안전합니다(idempotent).
-- 전제: schema-social.sql이 먼저 실행돼 있어야 합니다.
--
-- 배경(점검 결과):
-- 1) find_member_by_email은 화면에서 쓰지 않는데도 로그인 회원 누구나
--    횟수 제한 없이 호출할 수 있어, 이메일이 가입돼 있는지와 닉네임·회원
--    구분을 무제한으로 캐낼 수 있었습니다(열거 공격). 실행 권한을 회수합니다.
--    친구 추가는 send_friend_request 하나로 충분합니다.
-- 2) send_friend_request는 '없는 이메일'이면 행을 만들지 않아 하루 20건
--    제한(insert 기준)에 걸리지 않았습니다. 조회 시도 자체를 세어
--    하루 30회로 제한합니다(정상 사용에는 넉넉한 수치입니다).
-- 3) 거절된 요청의 재요청은 update 경로라 하루 20건 제한을 우회했고,
--    거절 직후 바로 다시 보낼 수도 있었습니다. 재요청에도 같은 제한을
--    적용하고, 거절 후 24시간 안에는 다시 보낼 수 없게 합니다.
-- 결과 코드 추가: rate_limited / declined_recently (화면에서 안내 문구 표시)

-- ------------------------------------------------------------
-- 1) 쓰지 않는 이메일 조회 RPC 권한 회수
-- ------------------------------------------------------------
revoke all on function public.find_member_by_email(text)
  from public, anon, authenticated;

-- ------------------------------------------------------------
-- 2) 친구 요청 조회 시도 기록 (본인·타인 모두 직접 읽을 수 없음)
-- ------------------------------------------------------------
create table if not exists public.friend_lookup_attempts (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists idx_friend_lookup_attempts_user
  on public.friend_lookup_attempts (user_id, created_at desc);
alter table public.friend_lookup_attempts enable row level security;
revoke all on public.friend_lookup_attempts from anon, authenticated;
-- 정책 없음 = anon/authenticated 직접 접근 불가.
-- 기록은 아래 security definer RPC만 남깁니다.

-- ------------------------------------------------------------
-- 3) send_friend_request 교체: 시도 제한 + 거절 재요청 제한
-- ------------------------------------------------------------
create or replace function public.send_friend_request(p_email text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_target uuid;
  v_row public.friends%rowtype;
begin
  if v_me is null then return 'not_found'; end if;

  -- 조회 시도 제한: 없는 이메일을 반복 조회해 가입 여부를 캐내는 것을 막습니다.
  -- 오래된 기록은 가끔 정리합니다(별도 배치 없이 가볍게 유지).
  delete from public.friend_lookup_attempts
   where user_id = v_me and created_at < now() - interval '2 days';
  if (select count(*) from public.friend_lookup_attempts
       where user_id = v_me
         and created_at > now() - interval '24 hours') >= 30 then
    return 'rate_limited';
  end if;
  insert into public.friend_lookup_attempts (user_id) values (v_me);

  select id into v_target from public.profiles
  where lower(btrim(email)) = lower(btrim(coalesce(p_email, '')))
  limit 1;
  if v_target is null then return 'not_found'; end if;
  if v_target = v_me then return 'self'; end if;

  select * into v_row from public.friends
  where least(requester_id, addressee_id) = least(v_me, v_target)
    and greatest(requester_id, addressee_id) = greatest(v_me, v_target);
  if found then
    if v_row.status = 'accepted' then return 'already_friends'; end if;
    if v_row.status = 'pending' then
      return case when v_row.requester_id = v_me
                  then 'already_sent' else 'received_pending' end;
    end if;
    -- 거절됐던 관계: 거절 후 24시간이 지나야 다시 요청할 수 있고,
    -- 새 요청과 같은 하루 20건 제한을 적용합니다.
    if v_row.responded_at is not null
       and v_row.responded_at > now() - interval '24 hours' then
      return 'declined_recently';
    end if;
    if (select count(*) from public.friends
         where requester_id = v_me
           and created_at > now() - interval '24 hours') >= 20 then
      return 'rate_limited';
    end if;
    perform set_config('sceneup.social_internal', '1', true);
    update public.friends
    set requester_id = v_me, addressee_id = v_target,
        status = 'pending', created_at = now(), responded_at = null
    where id = v_row.id;
    return 'sent';
  end if;

  insert into public.friends (requester_id, addressee_id)
  values (v_me, v_target);
  return 'sent';
end;
$$;
revoke all on function public.send_friend_request(text) from public, anon;
grant execute on function public.send_friend_request(text) to authenticated;

notify pgrst, 'reload schema';
