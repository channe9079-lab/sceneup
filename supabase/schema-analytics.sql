-- 씬업 방문 통계 (2026-12-13)
-- 방문 세션·페이지뷰·체류 시간을 기록해 최종 관리자만 볼 수 있게 합니다.
-- 개인정보 최소화: IP·기기 지문은 저장하지 않고, 브라우저가 만든 무작위
-- 방문자/세션 ID와 처음 들어온 페이지 경로만 저장합니다.
-- Supabase SQL Editor에서 이 파일을 실행하세요.

create table if not exists public.analytics_sessions (
  id uuid primary key,
  visitor_id text not null check (char_length(visitor_id) between 8 and 80),
  user_id uuid references auth.users(id) on delete set null,
  first_path text not null default '/' check (char_length(first_path) <= 200),
  page_views integer not null default 1 check (page_views >= 0),
  duration_seconds integer not null default 0 check (duration_seconds >= 0),
  started_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

create index if not exists analytics_sessions_started_idx
  on public.analytics_sessions (started_at desc);
create index if not exists analytics_sessions_visitor_idx
  on public.analytics_sessions (visitor_id, started_at desc);
create index if not exists analytics_sessions_user_idx
  on public.analytics_sessions (user_id, last_seen_at desc);

alter table public.analytics_sessions enable row level security;

-- 조회는 최종 관리자만. 직접 insert/update/delete 정책은 만들지 않습니다.
-- 기록은 아래 security definer 함수로만 들어갑니다.
drop policy if exists "analytics select super admin" on public.analytics_sessions;
create policy "analytics select super admin"
  on public.analytics_sessions for select
  to authenticated
  using (public.is_super_admin());

revoke all on public.analytics_sessions from anon, authenticated;
grant select on public.analytics_sessions to authenticated;

-- 페이지 방문 기록: 같은 세션이면 페이지뷰 +1, 로그인 상태면 회원 연결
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
begin
  if p_session_id is null
     or p_visitor_id is null
     or char_length(p_visitor_id) < 8
     or char_length(p_visitor_id) > 80 then
    return;
  end if;
  insert into public.analytics_sessions
    (id, visitor_id, user_id, first_path, page_views, started_at, last_seen_at)
  values
    (p_session_id, p_visitor_id, auth.uid(),
     left(coalesce(nullif(p_path, ''), '/'), 200), 1, now(), now())
  on conflict (id) do update set
    page_views = public.analytics_sessions.page_views
      + case when coalesce(p_count_page_view, true) then 1 else 0 end,
    user_id = coalesce(excluded.user_id, public.analytics_sessions.user_id),
    last_seen_at = now()
  where public.analytics_sessions.visitor_id = excluded.visitor_id;
end;
$$;

-- 체류 시간 하트비트: 한 번에 최대 60초까지만 더해 조작을 막습니다.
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
  if p_session_id is null or p_visitor_id is null then
    return;
  end if;
  update public.analytics_sessions set
    duration_seconds = duration_seconds
      + least(greatest(coalesce(p_seconds, 0), 0), 60),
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
