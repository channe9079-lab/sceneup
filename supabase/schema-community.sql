-- 씬업 커뮤니티 (2026-12-14)
-- Supabase SQL Editor에서 실행하세요. 재실행해도 안전합니다(idempotent).
-- 전제: schema.sql(is_admin(), set_updated_at(), profiles)이 먼저 실행돼 있어야 합니다.
--
-- 1) 글·댓글 읽기는 비회원(anon) 포함 공개, 숨김 글은 본인·관리자만 봅니다.
-- 2) 쓰기는 로그인 회원 본인만. 작성자 표시는 닉네임 스냅샷(author_name)이며
--    INSERT 트리거가 profiles 닉네임으로 덮어써 사칭을 막습니다.
-- 3) 좋아요 개수는 like_count로 공개하고, 누가 눌렀는지는 본인만 조회합니다.
-- 4) 신고는 회원만, 목록 조회·처리는 관리자(is_admin())만. 서로 다른 회원
--    5명(가입 24시간 이상)의 pending 신고가 쌓이면 자동 숨김됩니다.
-- 5) 도배 방지: 글 60초/같은 글 10분, 댓글 10초/같은 내용 60초, 신고 30초.
--    본문 링크는 최대 2개, 가입 24시간 미만 회원은 링크 포함 글·댓글 불가.

create table if not exists public.community_posts (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users(id) on delete cascade,
  author_name   text not null default '씬업 멤버',
  category      text not null check (category in ('talk','together','cheer','question')),
  title         text not null check (char_length(btrim(title)) between 2 and 80),
  body          text not null check (char_length(btrim(body)) between 1 and 3000),
  work_id       text,
  work_title    text check (char_length(work_title) <= 120),
  actor_id      text,
  actor_name    text check (char_length(actor_name) <= 60),
  status        text not null default 'visible' check (status in ('visible','hidden')),
  hidden_reason text,
  like_count    int not null default 0 check (like_count >= 0),
  comment_count int not null default 0 check (comment_count >= 0),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table if not exists public.community_comments (
  id            uuid primary key default gen_random_uuid(),
  post_id       uuid not null references public.community_posts(id) on delete cascade,
  user_id       uuid not null references auth.users(id) on delete cascade,
  author_name   text not null default '씬업 멤버',
  body          text not null check (char_length(btrim(body)) between 1 and 500),
  status        text not null default 'visible' check (status in ('visible','hidden')),
  hidden_reason text,
  created_at    timestamptz not null default now()
);

create table if not exists public.community_likes (
  post_id    uuid not null references public.community_posts(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create table if not exists public.community_reports (
  id          uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references auth.users(id) on delete cascade,
  target_type text not null check (target_type in ('post','comment')),
  target_id   uuid not null,
  reason      text not null check (reason in
              ('spam','abuse','privacy','sexual','fraud','other')),
  detail      text check (char_length(detail) <= 300),
  status      text not null default 'pending'
              check (status in ('pending','resolved','dismissed')),
  created_at  timestamptz not null default now(),
  resolved_at timestamptz,
  unique (reporter_id, target_type, target_id)
);

create index if not exists idx_community_posts_list
  on public.community_posts (status, category, created_at desc);
create index if not exists idx_community_posts_popular
  on public.community_posts (status, like_count desc, created_at desc);
create index if not exists idx_community_posts_work
  on public.community_posts (work_id, created_at desc) where work_id is not null;
create index if not exists idx_community_posts_user
  on public.community_posts (user_id, created_at desc);
create index if not exists idx_community_comments_post
  on public.community_comments (post_id, created_at);
create index if not exists idx_community_comments_user
  on public.community_comments (user_id, created_at desc);
create index if not exists idx_community_reports_pending
  on public.community_reports (status, created_at desc);
create index if not exists idx_community_reports_target
  on public.community_reports (target_type, target_id, status);

alter table public.community_posts    enable row level security;
alter table public.community_comments enable row level security;
alter table public.community_likes    enable row level security;
alter table public.community_reports  enable row level security;

-- 컬럼 최소화: anon에게는 user_id를 주지 않습니다.
revoke all on public.community_posts from anon, authenticated;
grant select (id, author_name, category, title, body, work_id, work_title,
              actor_id, actor_name, status, like_count, comment_count,
              created_at, updated_at)
  on public.community_posts to anon;
grant select, insert, update, delete on public.community_posts to authenticated;

revoke all on public.community_comments from anon, authenticated;
grant select (id, post_id, author_name, body, status, created_at)
  on public.community_comments to anon;
grant select, insert, update, delete on public.community_comments to authenticated;

revoke all on public.community_likes from anon, authenticated;
grant select, insert, delete on public.community_likes to authenticated;

revoke all on public.community_reports from anon, authenticated;
grant select, insert, update on public.community_reports to authenticated;

drop policy if exists "community_posts_select" on public.community_posts;
create policy "community_posts_select" on public.community_posts
  for select to anon, authenticated
  using (status = 'visible' or user_id = auth.uid() or public.is_admin());
drop policy if exists "community_posts_insert_own" on public.community_posts;
create policy "community_posts_insert_own" on public.community_posts
  for insert to authenticated
  with check (user_id = auth.uid());
drop policy if exists "community_posts_update_own_or_admin" on public.community_posts;
create policy "community_posts_update_own_or_admin" on public.community_posts
  for update to authenticated
  using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid() or public.is_admin());
drop policy if exists "community_posts_delete_own_or_admin" on public.community_posts;
create policy "community_posts_delete_own_or_admin" on public.community_posts
  for delete to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists "community_comments_select" on public.community_comments;
create policy "community_comments_select" on public.community_comments
  for select to anon, authenticated
  using (status = 'visible' or user_id = auth.uid() or public.is_admin());
drop policy if exists "community_comments_insert_own" on public.community_comments;
create policy "community_comments_insert_own" on public.community_comments
  for insert to authenticated
  with check (user_id = auth.uid());
-- 댓글 수정은 허용하지 않고, 숨김/복원은 관리자만 할 수 있습니다.
drop policy if exists "community_comments_update_admin" on public.community_comments;
create policy "community_comments_update_admin" on public.community_comments
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());
drop policy if exists "community_comments_delete_own_or_admin" on public.community_comments;
create policy "community_comments_delete_own_or_admin" on public.community_comments
  for delete to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists "community_likes_select_own" on public.community_likes;
create policy "community_likes_select_own" on public.community_likes
  for select to authenticated
  using (user_id = auth.uid());
drop policy if exists "community_likes_insert_own" on public.community_likes;
create policy "community_likes_insert_own" on public.community_likes
  for insert to authenticated
  with check (user_id = auth.uid());
drop policy if exists "community_likes_delete_own" on public.community_likes;
create policy "community_likes_delete_own" on public.community_likes
  for delete to authenticated
  using (user_id = auth.uid());

drop policy if exists "community_reports_insert_own" on public.community_reports;
create policy "community_reports_insert_own" on public.community_reports
  for insert to authenticated
  with check (reporter_id = auth.uid());
drop policy if exists "community_reports_select_admin" on public.community_reports;
create policy "community_reports_select_admin" on public.community_reports
  for select to authenticated
  using (public.is_admin());
drop policy if exists "community_reports_update_admin" on public.community_reports;
create policy "community_reports_update_admin" on public.community_reports
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ------------------------------------------------------------
-- 공통 검사: 링크 제한 + 가입 24시간 미만 링크 금지
-- ------------------------------------------------------------
create or replace function public.community_check_links(p_user_id uuid, p_text text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_links int;
  v_created timestamptz;
begin
  v_links := (select count(*) from regexp_matches(coalesce(p_text, ''), 'https?://', 'gi'));
  if v_links > 2 then
    raise exception 'community_link_limit' using errcode = 'P0001';
  end if;
  if v_links > 0 and p_user_id is not null then
    select created_at into v_created from auth.users where id = p_user_id;
    if v_created is not null and v_created > now() - interval '24 hours' then
      raise exception 'community_new_account_link' using errcode = 'P0001';
    end if;
  end if;
end;
$$;

create or replace function public.community_author_nickname(p_user_id uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(nullif(btrim(nickname), ''), '씬업 멤버')
  from public.profiles where id = p_user_id;
$$;

-- ------------------------------------------------------------
-- 글 보호: 작성자 닉네임 덮어쓰기, 상태·카운트 강제/보호, 도배 방지
-- ------------------------------------------------------------
create or replace function public.community_posts_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    new.author_name := coalesce(public.community_author_nickname(new.user_id), '씬업 멤버');
    new.status := 'visible';
    new.hidden_reason := null;
    new.like_count := 0;
    new.comment_count := 0;
    perform public.community_check_links(new.user_id, new.title || ' ' || new.body);
    if exists (select 1 from public.community_posts p
               where p.user_id = new.user_id
                 and p.created_at > now() - interval '60 seconds') then
      raise exception 'community_post_rate_limited' using errcode = 'P0001';
    end if;
    if exists (select 1 from public.community_posts p
               where p.user_id = new.user_id
                 and p.title = new.title and p.body = new.body
                 and p.created_at > now() - interval '10 minutes') then
      raise exception 'community_post_duplicate' using errcode = 'P0001';
    end if;
  elsif tg_op = 'UPDATE' then
    -- 카운트/자동숨김 트리거가 내부 플래그를 세운 경우에만 보호 필드 변경 허용
    if coalesce(current_setting('sceneup.community_internal', true), '') <> '1'
       and not public.is_admin() then
      new.user_id := old.user_id;
      new.author_name := old.author_name;
      new.status := old.status;
      new.hidden_reason := old.hidden_reason;
      new.like_count := old.like_count;
      new.comment_count := old.comment_count;
      new.created_at := old.created_at;
    end if;
    perform public.community_check_links(new.user_id, new.title || ' ' || new.body);
  end if;
  return new;
end;
$$;

drop trigger if exists community_posts_guard on public.community_posts;
create trigger community_posts_guard
  before insert or update on public.community_posts
  for each row execute function public.community_posts_guard();

drop trigger if exists community_posts_updated_at on public.community_posts;
create trigger community_posts_updated_at
  before update on public.community_posts
  for each row execute function public.set_updated_at();

create or replace function public.community_comments_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    new.author_name := coalesce(public.community_author_nickname(new.user_id), '씬업 멤버');
    new.status := 'visible';
    new.hidden_reason := null;
    perform public.community_check_links(new.user_id, new.body);
    if exists (select 1 from public.community_comments c
               where c.user_id = new.user_id
                 and c.created_at > now() - interval '10 seconds') then
      raise exception 'community_comment_rate_limited' using errcode = 'P0001';
    end if;
    if exists (select 1 from public.community_comments c
               where c.user_id = new.user_id
                 and c.body = new.body
                 and c.created_at > now() - interval '60 seconds') then
      raise exception 'community_comment_duplicate' using errcode = 'P0001';
    end if;
  elsif tg_op = 'UPDATE' and not public.is_admin()
        and coalesce(current_setting('sceneup.community_internal', true), '') <> '1' then
    new.post_id := old.post_id;
    new.user_id := old.user_id;
    new.author_name := old.author_name;
    new.body := old.body;
    new.status := old.status;
    new.hidden_reason := old.hidden_reason;
    new.created_at := old.created_at;
  end if;
  return new;
end;
$$;

drop trigger if exists community_comments_guard on public.community_comments;
create trigger community_comments_guard
  before insert or update on public.community_comments
  for each row execute function public.community_comments_guard();

-- ------------------------------------------------------------
-- 카운트 유지 (숨김 댓글은 comment_count에서 제외)
-- ------------------------------------------------------------
create or replace function public.community_like_count_sync()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform set_config('sceneup.community_internal', '1', true);
  if tg_op = 'INSERT' then
    update public.community_posts
       set like_count = like_count + 1 where id = new.post_id;
    return new;
  else
    update public.community_posts
       set like_count = greatest(like_count - 1, 0) where id = old.post_id;
    return old;
  end if;
end;
$$;

drop trigger if exists community_like_count_sync on public.community_likes;
create trigger community_like_count_sync
  after insert or delete on public.community_likes
  for each row execute function public.community_like_count_sync();

create or replace function public.community_comment_count_sync()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_post uuid := coalesce(new.post_id, old.post_id);
begin
  perform set_config('sceneup.community_internal', '1', true);
  update public.community_posts p
     set comment_count = (select count(*) from public.community_comments c
                          where c.post_id = v_post and c.status = 'visible')
   where p.id = v_post;
  return coalesce(new, old);
end;
$$;

drop trigger if exists community_comment_count_sync on public.community_comments;
create trigger community_comment_count_sync
  after insert or delete or update of status on public.community_comments
  for each row execute function public.community_comment_count_sync();

-- ------------------------------------------------------------
-- 신고: 도배 방지 + 서로 다른 회원 5명 pending 시 자동 숨김
-- (가입 24시간 미만 회원의 신고는 자동 숨김 카운트에서 제외)
-- ------------------------------------------------------------
create or replace function public.community_reports_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.status := 'pending';
  new.resolved_at := null;
  if exists (select 1 from public.community_reports r
             where r.reporter_id = new.reporter_id
               and r.created_at > now() - interval '30 seconds') then
    raise exception 'community_report_rate_limited' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists community_reports_guard on public.community_reports;
create trigger community_reports_guard
  before insert on public.community_reports
  for each row execute function public.community_reports_guard();

create or replace function public.community_report_auto_hide()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count int;
begin
  select count(distinct r.reporter_id) into v_count
  from public.community_reports r
  join auth.users u on u.id = r.reporter_id
  where r.target_type = new.target_type
    and r.target_id = new.target_id
    and r.status = 'pending'
    and u.created_at <= now() - interval '24 hours';
  if v_count >= 5 then
    perform set_config('sceneup.community_internal', '1', true);
    if new.target_type = 'post' then
      update public.community_posts
         set status = 'hidden', hidden_reason = 'auto_report'
       where id = new.target_id and status = 'visible';
    else
      update public.community_comments
         set status = 'hidden', hidden_reason = 'auto_report'
       where id = new.target_id and status = 'visible';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists community_report_auto_hide on public.community_reports;
create trigger community_report_auto_hide
  after insert on public.community_reports
  for each row execute function public.community_report_auto_hide();

notify pgrst, 'reload schema';

-- ------------------------------------------------------------
-- 6) 보안 강화 (2026-12-14 09:40 배치, 재실행 안전)
--    - 로그인 회원에게도 다른 작성자의 user_id를 주지 않습니다.
--      내 글 여부는 community_my_ids RPC(본인 것만 반환)로 확인합니다.
--    - 전화번호·주민등록번호·이메일·계좌·카카오 오픈채팅 링크는
--      저장 직전 서버가 가립니다(공개 글·댓글 공통). 기존 글도 한 번 가립니다.
--    - 숨겨진 글에는 댓글·좋아요를 남길 수 없고, 작성자도 수정할 수 없습니다
--      (신고 후 내용 바꿔치기 방지). 삭제는 가능합니다.
--    - 신고는 존재하는 남의 글·댓글만 가능합니다.
--    - 작품·배우 태그 id 길이를 제한합니다.
-- ------------------------------------------------------------
create or replace function public.community_mask_personal(p_text text)
returns text
language sql
immutable
as $$
  -- 계좌로 보이는 하이픈 숫자 묶음도 가립니다(공연 날짜 2026-12-20은
  -- 마지막 묶음이 2자리라 걸리지 않습니다).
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

-- 내 글·댓글 id만 돌려주는 RPC (다른 회원의 user_id 노출 없이 본인 확인)
create or replace function public.community_my_ids(p_kind text, p_ids uuid[])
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
  if p_kind = 'post' then
    return query select id from public.community_posts
      where user_id = auth.uid() and id = any(p_ids);
  elsif p_kind = 'comment' then
    return query select id from public.community_comments
      where user_id = auth.uid() and id = any(p_ids);
  end if;
  return;
end;
$$;
revoke all on function public.community_my_ids(text, uuid[]) from public, anon;
grant execute on function public.community_my_ids(text, uuid[]) to authenticated;

-- 컬럼 최소화: 로그인 회원에게도 user_id는 주지 않습니다.
revoke select on public.community_posts from authenticated;
grant select (id, author_name, category, title, body, work_id, work_title,
              actor_id, actor_name, status, hidden_reason, like_count,
              comment_count, created_at, updated_at)
  on public.community_posts to authenticated;
revoke select on public.community_comments from authenticated;
grant select (id, post_id, author_name, body, status, hidden_reason, created_at)
  on public.community_comments to authenticated;

-- 태그 id 길이 제한 (기존 행은 검사하지 않는 NOT VALID로 안전하게 추가)
do $$
begin
  if not exists (select 1 from pg_constraint
                 where conname = 'community_posts_tag_id_len') then
    alter table public.community_posts
      add constraint community_posts_tag_id_len
      check ((work_id is null or char_length(work_id) <= 120)
         and (actor_id is null or char_length(actor_id) <= 120)) not valid;
  end if;
end $$;

-- 글 보호 재정의: 개인정보 마스킹 + 숨겨진 글 수정 차단 추가
create or replace function public.community_posts_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.title := public.community_mask_personal(new.title);
  new.body := public.community_mask_personal(new.body);
  if tg_op = 'INSERT' then
    new.author_name := coalesce(public.community_author_nickname(new.user_id), '씬업 멤버');
    new.status := 'visible';
    new.hidden_reason := null;
    new.like_count := 0;
    new.comment_count := 0;
    perform public.community_check_links(new.user_id, new.title || ' ' || new.body);
    if exists (select 1 from public.community_posts p
               where p.user_id = new.user_id
                 and p.created_at > now() - interval '60 seconds') then
      raise exception 'community_post_rate_limited' using errcode = 'P0001';
    end if;
    if exists (select 1 from public.community_posts p
               where p.user_id = new.user_id
                 and p.title = new.title and p.body = new.body
                 and p.created_at > now() - interval '10 minutes') then
      raise exception 'community_post_duplicate' using errcode = 'P0001';
    end if;
  elsif tg_op = 'UPDATE' then
    if coalesce(current_setting('sceneup.community_internal', true), '') <> '1'
       and not public.is_admin() then
      if old.status = 'hidden' then
        raise exception 'community_hidden_edit' using errcode = 'P0001';
      end if;
      new.user_id := old.user_id;
      new.author_name := old.author_name;
      new.status := old.status;
      new.hidden_reason := old.hidden_reason;
      new.like_count := old.like_count;
      new.comment_count := old.comment_count;
      new.created_at := old.created_at;
    end if;
    if coalesce(current_setting('sceneup.community_internal', true), '') <> '1'
       and not public.is_admin() then
      perform public.community_check_links(new.user_id, new.title || ' ' || new.body);
    end if;
  end if;
  return new;
end;
$$;

-- 댓글 보호 재정의: 개인정보 마스킹 + 숨겨진 글 댓글 차단 추가
create or replace function public.community_comments_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.body := public.community_mask_personal(new.body);
  if tg_op = 'INSERT' then
    if not exists (select 1 from public.community_posts p
                   where p.id = new.post_id
                     and (p.status = 'visible' or p.user_id = new.user_id
                          or public.is_admin())) then
      raise exception 'community_post_hidden' using errcode = 'P0001';
    end if;
    new.author_name := coalesce(public.community_author_nickname(new.user_id), '씬업 멤버');
    new.status := 'visible';
    new.hidden_reason := null;
    perform public.community_check_links(new.user_id, new.body);
    if exists (select 1 from public.community_comments c
               where c.user_id = new.user_id
                 and c.created_at > now() - interval '10 seconds') then
      raise exception 'community_comment_rate_limited' using errcode = 'P0001';
    end if;
    if exists (select 1 from public.community_comments c
               where c.user_id = new.user_id
                 and c.body = new.body
                 and c.created_at > now() - interval '60 seconds') then
      raise exception 'community_comment_duplicate' using errcode = 'P0001';
    end if;
  elsif tg_op = 'UPDATE' and not public.is_admin()
        and coalesce(current_setting('sceneup.community_internal', true), '') <> '1' then
    new.post_id := old.post_id;
    new.user_id := old.user_id;
    new.author_name := old.author_name;
    new.body := old.body;
    new.status := old.status;
    new.hidden_reason := old.hidden_reason;
    new.created_at := old.created_at;
  end if;
  return new;
end;
$$;

-- 숨겨진 글 좋아요 차단
create or replace function public.community_likes_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (select 1 from public.community_posts p
                 where p.id = new.post_id
                   and (p.status = 'visible' or p.user_id = new.user_id
                        or public.is_admin())) then
    raise exception 'community_post_hidden' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
drop trigger if exists community_likes_guard on public.community_likes;
create trigger community_likes_guard
  before insert on public.community_likes
  for each row execute function public.community_likes_guard();

-- 신고 보호 재정의: 존재하는 남의 글·댓글만 신고 가능
create or replace function public.community_reports_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_author uuid;
begin
  new.status := 'pending';
  new.resolved_at := null;
  new.detail := public.community_mask_personal(new.detail);
  if new.target_type = 'post' then
    select user_id into v_author from public.community_posts where id = new.target_id;
  else
    select user_id into v_author from public.community_comments where id = new.target_id;
  end if;
  if v_author is null then
    raise exception 'community_report_target' using errcode = 'P0001';
  end if;
  if v_author = new.reporter_id then
    raise exception 'community_report_self' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.community_reports r
             where r.reporter_id = new.reporter_id
               and r.created_at > now() - interval '30 seconds') then
    raise exception 'community_report_rate_limited' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

-- 기존 글·댓글에 이미 적힌 개인정보도 한 번 가립니다.
select set_config('sceneup.community_internal', '1', false);
update public.community_posts
   set title = public.community_mask_personal(title),
       body = public.community_mask_personal(body)
 where title <> public.community_mask_personal(title)
    or body <> public.community_mask_personal(body);
update public.community_comments
   set body = public.community_mask_personal(body)
 where body <> public.community_mask_personal(body);
select set_config('sceneup.community_internal', '', false);

notify pgrst, 'reload schema';
