-- 씬업 커뮤니티 그룹(동아리) (2026-12-14)
-- Supabase SQL Editor에서 실행하세요. 재실행해도 안전합니다(idempotent).
-- 전제: schema.sql(is_admin(), set_updated_at(), profiles)이 먼저 실행돼 있어야 합니다.
--
-- 1) 공개 그룹은 비회원(anon) 포함 누구나 목록·소개·글·댓글을 읽을 수 있고,
--    비공개 그룹은 멤버(와 운영자)만 읽을 수 있습니다.
-- 2) 그룹 만들기는 로그인 회원만. 만든 사람이 그룹장(owner)으로 자동 가입됩니다.
--    공개 그룹은 누구나 가입할 수 있고, 비공개 그룹은 초대 기능이 생기기 전까지
--    그룹장만 멤버입니다(직접 가입 불가).
-- 3) 그룹 안 글쓰기·댓글은 멤버만. 좋아요는 읽을 수 있는 그룹의 글에만 가능합니다.
-- 4) 그룹 수정·삭제는 그룹장(과 운영자)만. 멤버 관리는 본인 탈퇴와
--    그룹장의 내보내기만 가능합니다. 그룹장은 탈퇴할 수 없고 그룹을 삭제해야 합니다.
-- 5) 작성자·멤버 표시는 닉네임 스냅샷이며 INSERT 트리거가 profiles 닉네임으로
--    덮어써 사칭을 막습니다. 다른 회원의 user_id는 조회 컬럼에서 제외하고,
--    멤버 목록은 group_members_list RPC(닉네임만, 그룹장에게만 내보내기용 id)로 봅니다.
-- 6) 도배 방지: 그룹 만들기 하루 5개, 가입 하루 20회, 글 60초/같은 글 10분,
--    댓글 10초/같은 내용 60초. 링크 최대 2개, 가입 24시간 미만 링크 금지.
--    전화번호·주민등록번호·이메일·계좌·카카오 오픈채팅 링크는 저장 직전 가립니다.

create table if not exists public.groups (
  id            uuid primary key default gen_random_uuid(),
  owner_id      uuid not null references auth.users(id) on delete cascade,
  owner_name    text not null default '씬업 멤버',
  name          text not null check (char_length(btrim(name)) between 2 and 40),
  description   text not null default '' check (char_length(description) <= 500),
  is_public     boolean not null default true,
  member_count  int not null default 0 check (member_count >= 0),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table if not exists public.group_members (
  group_id   uuid not null references public.groups(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  nickname   text not null default '씬업 멤버',
  role       text not null default 'member' check (role in ('owner','member')),
  created_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

create table if not exists public.group_posts (
  id            uuid primary key default gen_random_uuid(),
  group_id      uuid not null references public.groups(id) on delete cascade,
  user_id       uuid not null references auth.users(id) on delete cascade,
  author_name   text not null default '씬업 멤버',
  title         text not null check (char_length(btrim(title)) between 2 and 80),
  body          text not null check (char_length(btrim(body)) between 1 and 3000),
  like_count    int not null default 0 check (like_count >= 0),
  comment_count int not null default 0 check (comment_count >= 0),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table if not exists public.group_comments (
  id          uuid primary key default gen_random_uuid(),
  post_id     uuid not null references public.group_posts(id) on delete cascade,
  group_id    uuid not null references public.groups(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  author_name text not null default '씬업 멤버',
  body        text not null check (char_length(btrim(body)) between 1 and 500),
  created_at  timestamptz not null default now()
);

create table if not exists public.group_likes (
  post_id    uuid not null references public.group_posts(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create index if not exists idx_groups_list
  on public.groups (is_public, member_count desc, created_at desc);
create index if not exists idx_groups_owner
  on public.groups (owner_id, created_at desc);
create index if not exists idx_group_members_user
  on public.group_members (user_id, created_at desc);
create index if not exists idx_group_posts_group
  on public.group_posts (group_id, created_at desc);
create index if not exists idx_group_posts_user
  on public.group_posts (user_id, created_at desc);
create index if not exists idx_group_comments_post
  on public.group_comments (post_id, created_at);
create index if not exists idx_group_comments_user
  on public.group_comments (user_id, created_at desc);

alter table public.groups         enable row level security;
alter table public.group_members  enable row level security;
alter table public.group_posts    enable row level security;
alter table public.group_comments enable row level security;
alter table public.group_likes    enable row level security;

-- ------------------------------------------------------------
-- 도우미 함수 (security definer라 RLS 재귀 없이 멤버 여부를 확인합니다)
-- ------------------------------------------------------------
create or replace function public.group_is_member(p_group_id uuid, p_user_id uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select p_user_id is not null and exists (
    select 1 from public.group_members
    where group_id = p_group_id and user_id = p_user_id);
$$;

create or replace function public.group_is_owner(p_group_id uuid, p_user_id uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select p_user_id is not null and exists (
    select 1 from public.groups
    where id = p_group_id and owner_id = p_user_id);
$$;

create or replace function public.group_is_public(p_group_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select is_public from public.groups where id = p_group_id), false);
$$;

create or replace function public.group_can_read(p_group_id uuid, p_user_id uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.group_is_public(p_group_id)
      or public.group_is_member(p_group_id, p_user_id)
      or public.is_admin();
$$;

create or replace function public.group_post_group_id(p_post_id uuid)
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select group_id from public.group_posts where id = p_post_id;
$$;

create or replace function public.group_mask_personal(p_text text)
returns text
language sql
immutable
as $$
  -- 커뮤니티(schema-community.sql)와 같은 마스킹 규칙입니다.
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

create or replace function public.group_author_nickname(p_user_id uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(nullif(btrim(nickname), ''), '씬업 멤버')
  from public.profiles where id = p_user_id;
$$;

create or replace function public.group_check_links(p_user_id uuid, p_text text)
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
    raise exception 'group_link_limit' using errcode = 'P0001';
  end if;
  if v_links > 0 and p_user_id is not null then
    select created_at into v_created from auth.users where id = p_user_id;
    if v_created is not null and v_created > now() - interval '24 hours' then
      raise exception 'group_new_account_link' using errcode = 'P0001';
    end if;
  end if;
end;
$$;

-- ------------------------------------------------------------
-- 컬럼 최소화 + RLS 정책
-- ------------------------------------------------------------
revoke all on public.groups from anon, authenticated;
grant select (id, owner_name, name, description, is_public, member_count,
              created_at, updated_at)
  on public.groups to anon, authenticated;
grant insert, update, delete on public.groups to authenticated;

-- 멤버 표는 직접 조회하지 않고 RPC로만 봅니다(가입/탈퇴/내보내기만 허용).
revoke all on public.group_members from anon, authenticated;
grant insert, delete on public.group_members to authenticated;

revoke all on public.group_posts from anon, authenticated;
grant select (id, group_id, author_name, title, body, like_count,
              comment_count, created_at, updated_at)
  on public.group_posts to anon, authenticated;
grant insert, update, delete on public.group_posts to authenticated;

revoke all on public.group_comments from anon, authenticated;
grant select (id, post_id, group_id, author_name, body, created_at)
  on public.group_comments to anon, authenticated;
grant insert, delete on public.group_comments to authenticated;

revoke all on public.group_likes from anon, authenticated;
grant select, insert, delete on public.group_likes to authenticated;

drop policy if exists "groups_select" on public.groups;
create policy "groups_select" on public.groups
  for select to anon, authenticated
  using (is_public or public.group_is_member(id) or public.is_admin());
drop policy if exists "groups_insert_own" on public.groups;
create policy "groups_insert_own" on public.groups
  for insert to authenticated
  with check (owner_id = auth.uid());
drop policy if exists "groups_update_owner" on public.groups;
create policy "groups_update_owner" on public.groups
  for update to authenticated
  using (owner_id = auth.uid() or public.is_admin())
  with check (owner_id = auth.uid() or public.is_admin());
drop policy if exists "groups_delete_owner" on public.groups;
create policy "groups_delete_owner" on public.groups
  for delete to authenticated
  using (owner_id = auth.uid() or public.is_admin());

-- 가입: 공개 그룹만 직접 가입할 수 있습니다(그룹장 행은 트리거가 넣습니다).
drop policy if exists "group_members_insert_self" on public.group_members;
create policy "group_members_insert_self" on public.group_members
  for insert to authenticated
  with check (user_id = auth.uid() and public.group_is_public(group_id));
-- 탈퇴는 본인만, 내보내기는 그룹장만. 그룹장 본인은 나갈 수 없습니다.
drop policy if exists "group_members_delete_self_or_owner" on public.group_members;
create policy "group_members_delete_self_or_owner" on public.group_members
  for delete to authenticated
  using (role <> 'owner'
         and (user_id = auth.uid() or public.group_is_owner(group_id)
              or public.is_admin()));

drop policy if exists "group_posts_select" on public.group_posts;
create policy "group_posts_select" on public.group_posts
  for select to anon, authenticated
  using (public.group_can_read(group_id));
drop policy if exists "group_posts_insert_member" on public.group_posts;
create policy "group_posts_insert_member" on public.group_posts
  for insert to authenticated
  with check (user_id = auth.uid() and public.group_is_member(group_id));
drop policy if exists "group_posts_update_own" on public.group_posts;
create policy "group_posts_update_own" on public.group_posts
  for update to authenticated
  using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid() or public.is_admin());
drop policy if exists "group_posts_delete_own_or_owner" on public.group_posts;
create policy "group_posts_delete_own_or_owner" on public.group_posts
  for delete to authenticated
  using (user_id = auth.uid() or public.group_is_owner(group_id)
         or public.is_admin());

drop policy if exists "group_comments_select" on public.group_comments;
create policy "group_comments_select" on public.group_comments
  for select to anon, authenticated
  using (public.group_can_read(group_id));
drop policy if exists "group_comments_insert_member" on public.group_comments;
create policy "group_comments_insert_member" on public.group_comments
  for insert to authenticated
  with check (user_id = auth.uid() and public.group_is_member(group_id));
drop policy if exists "group_comments_delete_own_or_owner" on public.group_comments;
create policy "group_comments_delete_own_or_owner" on public.group_comments
  for delete to authenticated
  using (user_id = auth.uid() or public.group_is_owner(group_id)
         or public.is_admin());

drop policy if exists "group_likes_select_own" on public.group_likes;
create policy "group_likes_select_own" on public.group_likes
  for select to authenticated
  using (user_id = auth.uid());
drop policy if exists "group_likes_insert_own" on public.group_likes;
create policy "group_likes_insert_own" on public.group_likes
  for insert to authenticated
  with check (user_id = auth.uid()
              and public.group_can_read(public.group_post_group_id(post_id)));
drop policy if exists "group_likes_delete_own" on public.group_likes;
create policy "group_likes_delete_own" on public.group_likes
  for delete to authenticated
  using (user_id = auth.uid());

-- ------------------------------------------------------------
-- 그룹 보호: 닉네임 덮어쓰기, 마스킹, 도배 방지, 보호 필드
-- ------------------------------------------------------------
create or replace function public.groups_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.name := public.group_mask_personal(btrim(new.name));
  new.description := public.group_mask_personal(coalesce(new.description, ''));
  if tg_op = 'INSERT' then
    new.owner_name := coalesce(public.group_author_nickname(new.owner_id), '씬업 멤버');
    new.member_count := 0;
    perform public.group_check_links(new.owner_id, new.name || ' ' || new.description);
    if (select count(*) from public.groups g
        where g.owner_id = new.owner_id
          and g.created_at > now() - interval '24 hours') >= 5 then
      raise exception 'group_create_rate_limited' using errcode = 'P0001';
    end if;
  elsif tg_op = 'UPDATE' then
    if coalesce(current_setting('sceneup.group_internal', true), '') <> '1'
       and not public.is_admin() then
      new.owner_id := old.owner_id;
      new.owner_name := old.owner_name;
      new.member_count := old.member_count;
      new.created_at := old.created_at;
      perform public.group_check_links(new.owner_id, new.name || ' ' || new.description);
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists groups_guard on public.groups;
create trigger groups_guard
  before insert or update on public.groups
  for each row execute function public.groups_guard();

drop trigger if exists groups_updated_at on public.groups;
create trigger groups_updated_at
  before update on public.groups
  for each row execute function public.set_updated_at();

-- 그룹을 만들면 그룹장이 첫 멤버로 자동 가입됩니다.
create or replace function public.groups_add_owner_member()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.group_members (group_id, user_id, nickname, role)
  values (new.id, new.owner_id,
          coalesce(public.group_author_nickname(new.owner_id), '씬업 멤버'),
          'owner')
  on conflict (group_id, user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists groups_add_owner_member on public.groups;
create trigger groups_add_owner_member
  after insert on public.groups
  for each row execute function public.groups_add_owner_member();

-- ------------------------------------------------------------
-- 멤버 보호: 닉네임·역할 강제, 가입 도배 방지, 멤버 수 동기화
-- ------------------------------------------------------------
create or replace function public.group_members_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.nickname := coalesce(public.group_author_nickname(new.user_id), '씬업 멤버');
  -- 역할은 그룹장 본인일 때만 owner, 그 외에는 member로 강제합니다.
  new.role := case when public.group_is_owner(new.group_id, new.user_id)
                   then 'owner' else 'member' end;
  if (select count(*) from public.group_members m
      where m.user_id = new.user_id
        and m.created_at > now() - interval '24 hours') >= 20 then
    raise exception 'group_join_rate_limited' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists group_members_guard on public.group_members;
create trigger group_members_guard
  before insert on public.group_members
  for each row execute function public.group_members_guard();

create or replace function public.group_member_count_sync()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_group uuid := coalesce(new.group_id, old.group_id);
begin
  perform set_config('sceneup.group_internal', '1', true);
  update public.groups g
     set member_count = (select count(*) from public.group_members m
                         where m.group_id = v_group)
   where g.id = v_group;
  return coalesce(new, old);
end;
$$;

drop trigger if exists group_member_count_sync on public.group_members;
create trigger group_member_count_sync
  after insert or delete on public.group_members
  for each row execute function public.group_member_count_sync();

-- ------------------------------------------------------------
-- 그룹 글·댓글 보호 (커뮤니티와 같은 규칙)
-- ------------------------------------------------------------
create or replace function public.group_posts_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.title := public.group_mask_personal(new.title);
  new.body := public.group_mask_personal(new.body);
  if tg_op = 'INSERT' then
    if auth.uid() is not null and not public.group_is_member(new.group_id, new.user_id)
       and not public.is_admin() then
      raise exception 'group_member_only' using errcode = 'P0001';
    end if;
    new.author_name := coalesce(public.group_author_nickname(new.user_id), '씬업 멤버');
    new.like_count := 0;
    new.comment_count := 0;
    perform public.group_check_links(new.user_id, new.title || ' ' || new.body);
    if exists (select 1 from public.group_posts p
               where p.user_id = new.user_id
                 and p.created_at > now() - interval '60 seconds') then
      raise exception 'group_post_rate_limited' using errcode = 'P0001';
    end if;
    if exists (select 1 from public.group_posts p
               where p.user_id = new.user_id
                 and p.title = new.title and p.body = new.body
                 and p.created_at > now() - interval '10 minutes') then
      raise exception 'group_post_duplicate' using errcode = 'P0001';
    end if;
  elsif tg_op = 'UPDATE' then
    if coalesce(current_setting('sceneup.group_internal', true), '') <> '1'
       and not public.is_admin() then
      new.group_id := old.group_id;
      new.user_id := old.user_id;
      new.author_name := old.author_name;
      new.like_count := old.like_count;
      new.comment_count := old.comment_count;
      new.created_at := old.created_at;
      perform public.group_check_links(new.user_id, new.title || ' ' || new.body);
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists group_posts_guard on public.group_posts;
create trigger group_posts_guard
  before insert or update on public.group_posts
  for each row execute function public.group_posts_guard();

drop trigger if exists group_posts_updated_at on public.group_posts;
create trigger group_posts_updated_at
  before update on public.group_posts
  for each row execute function public.set_updated_at();

create or replace function public.group_comments_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.body := public.group_mask_personal(new.body);
  -- 댓글이 달린 글의 그룹과 group_id가 어긋나지 않게 서버가 맞춥니다.
  new.group_id := public.group_post_group_id(new.post_id);
  if new.group_id is null then
    raise exception 'group_post_not_found' using errcode = 'P0001';
  end if;
  if auth.uid() is not null and not public.group_is_member(new.group_id, new.user_id)
     and not public.is_admin() then
    raise exception 'group_member_only' using errcode = 'P0001';
  end if;
  new.author_name := coalesce(public.group_author_nickname(new.user_id), '씬업 멤버');
  perform public.group_check_links(new.user_id, new.body);
  if exists (select 1 from public.group_comments c
             where c.user_id = new.user_id
               and c.created_at > now() - interval '10 seconds') then
    raise exception 'group_comment_rate_limited' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.group_comments c
             where c.user_id = new.user_id
               and c.body = new.body
               and c.created_at > now() - interval '60 seconds') then
    raise exception 'group_comment_duplicate' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists group_comments_guard on public.group_comments;
create trigger group_comments_guard
  before insert on public.group_comments
  for each row execute function public.group_comments_guard();

create or replace function public.group_like_count_sync()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform set_config('sceneup.group_internal', '1', true);
  if tg_op = 'INSERT' then
    update public.group_posts
       set like_count = like_count + 1 where id = new.post_id;
    return new;
  else
    update public.group_posts
       set like_count = greatest(like_count - 1, 0) where id = old.post_id;
    return old;
  end if;
end;
$$;

drop trigger if exists group_like_count_sync on public.group_likes;
create trigger group_like_count_sync
  after insert or delete on public.group_likes
  for each row execute function public.group_like_count_sync();

create or replace function public.group_comment_count_sync()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_post uuid := coalesce(new.post_id, old.post_id);
begin
  perform set_config('sceneup.group_internal', '1', true);
  update public.group_posts p
     set comment_count = (select count(*) from public.group_comments c
                          where c.post_id = v_post)
   where p.id = v_post;
  return coalesce(new, old);
end;
$$;

drop trigger if exists group_comment_count_sync on public.group_comments;
create trigger group_comment_count_sync
  after insert or delete on public.group_comments
  for each row execute function public.group_comment_count_sync();

-- ------------------------------------------------------------
-- RPC: 내 가입 그룹 / 멤버 목록(닉네임만) / 내 글·댓글 확인
-- ------------------------------------------------------------
create or replace function public.group_my_memberships()
returns table (group_id uuid, role text)
language sql
stable
security definer
set search_path = public
as $$
  select m.group_id, m.role
  from public.group_members m
  where m.user_id = auth.uid();
$$;
revoke all on function public.group_my_memberships() from public, anon;
grant execute on function public.group_my_memberships() to authenticated;

-- 읽을 수 있는 그룹만 멤버 목록을 돌려줍니다. user_id는 그룹장(내보내기용)과
-- 운영자에게만 채우고, 그 외에는 null입니다.
create or replace function public.group_members_list(p_group_id uuid)
returns table (nickname text, role text, joined_at timestamptz,
               is_me boolean, user_id uuid)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_manage boolean := public.group_is_owner(p_group_id) or public.is_admin();
begin
  if not public.group_can_read(p_group_id) then
    return;
  end if;
  return query
    select m.nickname, m.role, m.created_at,
           (auth.uid() is not null and m.user_id = auth.uid()),
           case when v_manage then m.user_id else null end
    from public.group_members m
    where m.group_id = p_group_id
    order by (m.role = 'owner') desc, m.created_at
    limit 500;
end;
$$;
revoke all on function public.group_members_list(uuid) from public;
grant execute on function public.group_members_list(uuid) to anon, authenticated;

create or replace function public.group_my_ids(p_kind text, p_ids uuid[])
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
    return query select id from public.group_posts
      where user_id = auth.uid() and id = any(p_ids);
  elsif p_kind = 'comment' then
    return query select id from public.group_comments
      where user_id = auth.uid() and id = any(p_ids);
  end if;
  return;
end;
$$;
revoke all on function public.group_my_ids(text, uuid[]) from public, anon;
grant execute on function public.group_my_ids(text, uuid[]) to authenticated;

notify pgrst, 'reload schema';
