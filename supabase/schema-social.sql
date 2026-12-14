-- 씬업 친구·1대1 채팅·배우 모집 공고 (2026-12-14)
-- Supabase SQL Editor에서 실행하세요. 재실행해도 안전합니다(idempotent).
-- 전제: schema.sql(is_admin(), set_updated_at(), profiles)과
--       schema-producer.sql(is_approved_producer(), member_type 등)이 먼저 실행돼 있어야 합니다.
--
-- 1) 친구 추가는 이메일로만 합니다. find_member_by_email / send_friend_request RPC가
--    정확히 일치하는 이메일의 회원만 찾아 닉네임을 돌려주며, 이메일 목록은 노출하지 않습니다.
-- 2) 1대1 채팅은 친구(수락됨)끼리, 또는 배우 모집 공고의 제작사와 지원자 사이에서만 가능합니다.
-- 3) 배우 모집 공고(casting_posts)는 누구나 읽을 수 있고(제작사 회원 id는 anon에게 주지 않음),
--    작성은 승인된 제작사 회원 본인만 가능합니다. 공개 본문의 연락처는 저장 직전 가립니다.
-- 4) 지원(casting_applications)은 지원자 본인과 공고 주인(제작사)·관리자만 읽을 수 있습니다.
-- 5) 도배 방지: 친구 요청 하루 20건, 메시지 분당 30건, 공고 하루 5건, 지원 하루 20건.

create extension if not exists pgcrypto;

-- ------------------------------------------------------------
-- 테이블
-- ------------------------------------------------------------
create table if not exists public.friends (
  id           uuid primary key default gen_random_uuid(),
  requester_id uuid not null references auth.users(id) on delete cascade,
  addressee_id uuid not null references auth.users(id) on delete cascade,
  status       text not null default 'pending'
               check (status in ('pending','accepted','declined')),
  created_at   timestamptz not null default now(),
  responded_at timestamptz,
  check (requester_id <> addressee_id)
);
-- 방향과 무관하게 두 회원 사이에는 행이 하나만 존재합니다.
create unique index if not exists idx_friends_pair
  on public.friends (least(requester_id, addressee_id),
                     greatest(requester_id, addressee_id));
create index if not exists idx_friends_requester
  on public.friends (requester_id, status, created_at desc);
create index if not exists idx_friends_addressee
  on public.friends (addressee_id, status, created_at desc);

create table if not exists public.messages (
  id           uuid primary key default gen_random_uuid(),
  sender_id    uuid not null references auth.users(id) on delete cascade,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  body         text not null check (char_length(btrim(body)) between 1 and 1000),
  read_at      timestamptz,
  created_at   timestamptz not null default now(),
  check (sender_id <> recipient_id)
);
create index if not exists idx_messages_pair
  on public.messages (least(sender_id, recipient_id),
                      greatest(sender_id, recipient_id), created_at);
create index if not exists idx_messages_recipient_unread
  on public.messages (recipient_id, created_at desc) where read_at is null;
create index if not exists idx_messages_sender
  on public.messages (sender_id, created_at desc);

create table if not exists public.casting_posts (
  id           uuid primary key default gen_random_uuid(),
  producer_id  uuid not null references auth.users(id) on delete cascade,
  company_name text not null default '씬업 제작사'
               check (char_length(company_name) <= 60),
  title        text not null check (char_length(btrim(title)) between 2 and 80),
  body         text not null check (char_length(btrim(body)) between 1 and 3000),
  role_wanted  text check (char_length(role_wanted) <= 80),
  headcount    int check (headcount is null or headcount between 1 and 100),
  region       text check (char_length(region) <= 40),
  deadline     date,
  status       text not null default 'open' check (status in ('open','closed')),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists idx_casting_posts_list
  on public.casting_posts (status, created_at desc);
create index if not exists idx_casting_posts_producer
  on public.casting_posts (producer_id, created_at desc);

create table if not exists public.casting_applications (
  id             uuid primary key default gen_random_uuid(),
  post_id        uuid not null references public.casting_posts(id) on delete cascade,
  applicant_id   uuid not null references auth.users(id) on delete cascade,
  applicant_name text not null default '씬업 멤버'
                 check (char_length(applicant_name) <= 60),
  message        text check (char_length(message) <= 1000),
  created_at     timestamptz not null default now(),
  unique (post_id, applicant_id)
);
create index if not exists idx_casting_applications_post
  on public.casting_applications (post_id, created_at);
create index if not exists idx_casting_applications_applicant
  on public.casting_applications (applicant_id, created_at desc);

alter table public.friends              enable row level security;
alter table public.messages             enable row level security;
alter table public.casting_posts        enable row level security;
alter table public.casting_applications enable row level security;

-- ------------------------------------------------------------
-- 컬럼 최소화
-- ------------------------------------------------------------
revoke all on public.friends from anon, authenticated;
grant select, insert, update, delete on public.friends to authenticated;

revoke all on public.messages from anon, authenticated;
grant select, insert, update, delete on public.messages to authenticated;

-- 공고: 비회원에게는 제작사 회원 id를 주지 않습니다.
-- 로그인 회원에게는 지원 후 제작사와 메시지하기 위해 producer_id를 줍니다.
revoke all on public.casting_posts from anon, authenticated;
grant select (id, company_name, title, body, role_wanted, headcount, region,
              deadline, status, created_at, updated_at)
  on public.casting_posts to anon;
grant select, insert, update, delete on public.casting_posts to authenticated;

revoke all on public.casting_applications from anon, authenticated;
grant select, insert, delete on public.casting_applications to authenticated;

-- ------------------------------------------------------------
-- 관계 확인 헬퍼 (RLS 재귀 없이 조회)
-- ------------------------------------------------------------
create or replace function public.are_friends(p_a uuid, p_b uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.friends
    where status = 'accepted'
      and ((requester_id = p_a and addressee_id = p_b)
        or (requester_id = p_b and addressee_id = p_a))
  );
$$;

-- 공고 제작사 ↔ 지원자 관계인지 확인합니다(소통용 메시지 허용 범위).
create or replace function public.has_casting_relation(p_a uuid, p_b uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.casting_applications a
    join public.casting_posts p on p.id = a.post_id
    where (p.producer_id = p_a and a.applicant_id = p_b)
       or (p.producer_id = p_b and a.applicant_id = p_a)
  );
$$;

create or replace function public.social_nickname(p_user_id uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(nullif(btrim(nickname), ''), '씬업 멤버')
  from public.profiles where id = p_user_id;
$$;

-- 공개 공고 본문의 개인정보 가림 (커뮤니티와 같은 규칙)
create or replace function public.social_mask_personal(p_text text)
returns text
language sql
immutable
as $$
  select regexp_replace(
    regexp_replace(
    regexp_replace(
    regexp_replace(
    regexp_replace(
    regexp_replace(
    regexp_replace(coalesce(p_text, ''),
      '[\x01-\x08\x0B\x0C\x0E-\x1F\x7F]', '', 'g'),
      '[\u202A-\u202E\u2066-\u2069\uFEFF]', '', 'g'),
      'https?://open\.kakao\.com[^\s]*', '[가림]', 'gi'),
      '\d{6}\s*-\s*[1-4]\d{6}', '[가림]', 'g'),
      '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}', '[가림]', 'g'),
      '01[016789][-. ]?\d{3,4}[-. ]?\d{4}', '[가림]', 'g'),
      '\d{2,6}-\d{2,6}-\d{4,}(-\d{2,6})*', '[가림]', 'g')
$$;

-- ------------------------------------------------------------
-- RLS 정책
-- ------------------------------------------------------------
drop policy if exists "friends_select_own" on public.friends;
create policy "friends_select_own" on public.friends
  for select to authenticated
  using (requester_id = auth.uid() or addressee_id = auth.uid());
drop policy if exists "friends_insert_own" on public.friends;
create policy "friends_insert_own" on public.friends
  for insert to authenticated
  with check (requester_id = auth.uid());
-- 수락/거절은 받은 사람만, 취소(삭제)는 보낸 사람·친구 끊기는 양쪽 모두.
drop policy if exists "friends_update_addressee" on public.friends;
create policy "friends_update_addressee" on public.friends
  for update to authenticated
  using (addressee_id = auth.uid())
  with check (addressee_id = auth.uid());
drop policy if exists "friends_delete_own" on public.friends;
create policy "friends_delete_own" on public.friends
  for delete to authenticated
  using (requester_id = auth.uid() or addressee_id = auth.uid());

drop policy if exists "messages_select_own" on public.messages;
create policy "messages_select_own" on public.messages
  for select to authenticated
  using (sender_id = auth.uid() or recipient_id = auth.uid());
drop policy if exists "messages_insert_friend_or_casting" on public.messages;
create policy "messages_insert_friend_or_casting" on public.messages
  for insert to authenticated
  with check (
    sender_id = auth.uid()
    and (public.are_friends(sender_id, recipient_id)
         or public.has_casting_relation(sender_id, recipient_id))
  );
-- 읽음 표시는 받은 사람만 (guard 트리거가 read_at 외 변경을 막습니다).
drop policy if exists "messages_update_recipient" on public.messages;
create policy "messages_update_recipient" on public.messages
  for update to authenticated
  using (recipient_id = auth.uid())
  with check (recipient_id = auth.uid());
drop policy if exists "messages_delete_sender" on public.messages;
create policy "messages_delete_sender" on public.messages
  for delete to authenticated
  using (sender_id = auth.uid());

drop policy if exists "casting_posts_select" on public.casting_posts;
create policy "casting_posts_select" on public.casting_posts
  for select to anon, authenticated
  using (status = 'open' or producer_id = auth.uid() or public.is_admin());
drop policy if exists "casting_posts_insert_producer" on public.casting_posts;
create policy "casting_posts_insert_producer" on public.casting_posts
  for insert to authenticated
  with check (producer_id = auth.uid() and public.is_approved_producer());
drop policy if exists "casting_posts_update_own_or_admin" on public.casting_posts;
create policy "casting_posts_update_own_or_admin" on public.casting_posts
  for update to authenticated
  using (producer_id = auth.uid() or public.is_admin())
  with check (producer_id = auth.uid() or public.is_admin());
drop policy if exists "casting_posts_delete_own_or_admin" on public.casting_posts;
create policy "casting_posts_delete_own_or_admin" on public.casting_posts
  for delete to authenticated
  using (producer_id = auth.uid() or public.is_admin());

drop policy if exists "casting_applications_select" on public.casting_applications;
create policy "casting_applications_select" on public.casting_applications
  for select to authenticated
  using (
    applicant_id = auth.uid()
    or public.is_admin()
    or exists (select 1 from public.casting_posts p
               where p.id = post_id and p.producer_id = auth.uid())
  );
drop policy if exists "casting_applications_insert_own" on public.casting_applications;
create policy "casting_applications_insert_own" on public.casting_applications
  for insert to authenticated
  with check (applicant_id = auth.uid());
drop policy if exists "casting_applications_delete_own_or_producer" on public.casting_applications;
create policy "casting_applications_delete_own_or_producer" on public.casting_applications
  for delete to authenticated
  using (
    applicant_id = auth.uid()
    or public.is_admin()
    or exists (select 1 from public.casting_posts p
               where p.id = post_id and p.producer_id = auth.uid())
  );

-- ------------------------------------------------------------
-- guard 트리거: 상태 전이·스냅샷·도배 방지
-- ------------------------------------------------------------
create or replace function public.friends_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    new.status := 'pending';
    new.responded_at := null;
    if (select count(*) from public.friends
        where requester_id = new.requester_id
          and created_at > now() - interval '24 hours') >= 20 then
      raise exception 'social_friend_rate_limited' using errcode = 'P0001';
    end if;
    return new;
  end if;
  -- UPDATE: 받은 사람이 pending 요청을 수락/거절하는 전이만 허용합니다.
  -- (거절된 요청의 재요청은 send_friend_request RPC가 내부 플래그로 처리합니다.)
  if coalesce(current_setting('sceneup.social_internal', true), '') = '1' then
    return new;
  end if;
  if old.status <> 'pending' or new.status not in ('accepted','declined') then
    raise exception 'social_friend_transition' using errcode = 'P0001';
  end if;
  new.requester_id := old.requester_id;
  new.addressee_id := old.addressee_id;
  new.created_at := old.created_at;
  new.responded_at := now();
  return new;
end;
$$;
drop trigger if exists friends_guard on public.friends;
create trigger friends_guard
  before insert or update on public.friends
  for each row execute function public.friends_guard();

create or replace function public.messages_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    new.read_at := null;
    new.body := btrim(new.body);
    if (select count(*) from public.messages
        where sender_id = new.sender_id
          and created_at > now() - interval '1 minute') >= 30 then
      raise exception 'social_message_rate_limited' using errcode = 'P0001';
    end if;
    return new;
  end if;
  -- UPDATE: 받은 사람의 읽음 표시만 허용합니다.
  new.sender_id := old.sender_id;
  new.recipient_id := old.recipient_id;
  new.body := old.body;
  new.created_at := old.created_at;
  if new.read_at is null then
    new.read_at := old.read_at;
  end if;
  return new;
end;
$$;
drop trigger if exists messages_guard on public.messages;
create trigger messages_guard
  before insert or update on public.messages
  for each row execute function public.messages_guard();

create or replace function public.casting_posts_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_company text;
begin
  if tg_op = 'INSERT' then
    -- 제작사명은 profiles의 등록 정보로 덮어써 사칭을 막습니다.
    select nullif(btrim(company_name), '') into v_company
    from public.profiles where id = new.producer_id;
    new.company_name := coalesce(v_company, '씬업 제작사');
    new.status := 'open';
    if (select count(*) from public.casting_posts
        where producer_id = new.producer_id
          and created_at > now() - interval '24 hours') >= 5 then
      raise exception 'social_casting_rate_limited' using errcode = 'P0001';
    end if;
  else
    new.producer_id := old.producer_id;
    new.company_name := old.company_name;
    new.created_at := old.created_at;
  end if;
  new.title := public.social_mask_personal(btrim(new.title));
  new.body := public.social_mask_personal(btrim(new.body));
  new.role_wanted := nullif(public.social_mask_personal(btrim(coalesce(new.role_wanted, ''))), '');
  new.region := nullif(btrim(coalesce(new.region, '')), '');
  new.updated_at := now();
  return new;
end;
$$;
drop trigger if exists casting_posts_guard on public.casting_posts;
create trigger casting_posts_guard
  before insert or update on public.casting_posts
  for each row execute function public.casting_posts_guard();

create or replace function public.casting_applications_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status text;
  v_deadline date;
  v_producer uuid;
begin
  select status, deadline, producer_id into v_status, v_deadline, v_producer
  from public.casting_posts where id = new.post_id;
  if v_status is null then
    raise exception 'social_casting_not_found' using errcode = 'P0001';
  end if;
  if v_producer = new.applicant_id then
    raise exception 'social_casting_self_apply' using errcode = 'P0001';
  end if;
  if v_status <> 'open' or (v_deadline is not null and v_deadline < current_date) then
    raise exception 'social_casting_closed' using errcode = 'P0001';
  end if;
  new.applicant_name := coalesce(public.social_nickname(new.applicant_id), '씬업 멤버');
  new.message := nullif(btrim(coalesce(new.message, '')), '');
  if (select count(*) from public.casting_applications
      where applicant_id = new.applicant_id
        and created_at > now() - interval '24 hours') >= 20 then
    raise exception 'social_apply_rate_limited' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
drop trigger if exists casting_applications_guard on public.casting_applications;
create trigger casting_applications_guard
  before insert on public.casting_applications
  for each row execute function public.casting_applications_guard();

-- ------------------------------------------------------------
-- RPC: 이메일로 친구 찾기 / 요청 보내기 / 내 친구 목록 / 내 공고 확인
-- ------------------------------------------------------------
-- 정확히 일치하는 이메일의 회원만 닉네임·회원 구분을 돌려줍니다.
-- 이메일 목록이나 부분 일치 검색은 제공하지 않습니다.
create or replace function public.find_member_by_email(p_email text)
returns table (member_id uuid, nickname text, member_type text, is_self boolean)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then return; end if;
  return query
    select p.id,
           coalesce(nullif(btrim(p.nickname), ''), '씬업 멤버'),
           coalesce(p.member_type, 'general'),
           p.id = auth.uid()
    from public.profiles p
    where lower(btrim(p.email)) = lower(btrim(coalesce(p_email, '')))
    limit 1;
end;
$$;
revoke all on function public.find_member_by_email(text) from public, anon;
grant execute on function public.find_member_by_email(text) to authenticated;

-- 이메일로 친구 요청을 보냅니다. 결과 코드:
-- sent / not_found / self / already_friends / already_sent / received_pending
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
    -- 거절됐던 관계는 새 요청으로 다시 시작합니다.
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

-- 내 친구·요청 목록 (상대 닉네임 포함, 이메일은 주지 않습니다).
create or replace function public.my_friends()
returns table (
  request_id uuid,
  friend_id uuid,
  nickname text,
  member_type text,
  status text,
  direction text,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then return; end if;
  return query
    select f.id,
           case when f.requester_id = auth.uid() then f.addressee_id
                else f.requester_id end,
           coalesce(nullif(btrim(p.nickname), ''), '씬업 멤버'),
           coalesce(p.member_type, 'general'),
           f.status,
           case when f.requester_id = auth.uid() then 'sent' else 'received' end,
           f.created_at
    from public.friends f
    join public.profiles p
      on p.id = case when f.requester_id = auth.uid() then f.addressee_id
                     else f.requester_id end
    where f.requester_id = auth.uid() or f.addressee_id = auth.uid()
    order by f.created_at desc;
end;
$$;
revoke all on function public.my_friends() from public, anon;
grant execute on function public.my_friends() to authenticated;

-- 내 공고 id만 돌려주는 RPC (다른 제작사의 식별자 노출 없이 본인 확인)
create or replace function public.casting_my_ids(p_ids uuid[])
returns setof uuid
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or p_ids is null or cardinality(p_ids) > 500 then
    return;
  end if;
  return query select id from public.casting_posts
    where producer_id = auth.uid() and id = any(p_ids);
end;
$$;
revoke all on function public.casting_my_ids(uuid[]) from public, anon;
grant execute on function public.casting_my_ids(uuid[]) to authenticated;

notify pgrst, 'reload schema';
