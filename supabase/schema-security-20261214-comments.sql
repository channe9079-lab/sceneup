-- 씬업 보안 강화 (2026-12-14 14:40 실행)
-- Supabase SQL Editor에서 실행하세요. 재실행해도 안전합니다.
--
-- 1) 작품 댓글(comments): 로그인 회원에게도 작성자 회원 id(user_id)를
--    주지 않습니다. 비회원은 이미 공개 컬럼만 받았지만, 로그인 회원은
--    API 직접 조회로 모든 댓글 작성자의 user_id를 모아 같은 사람이
--    어느 작품에 댓글을 남겼는지 연결할 수 있었습니다.
--    내 댓글 여부는 본인 것만 돌려주는 comment_my_ids RPC로 확인합니다.
-- 2) 작품 댓글 서버 보호: 커뮤니티·그룹 댓글과 같은 수준으로 맞춥니다.
--    - 작성자 이름은 프로필 닉네임으로 강제(다른 사람·관리자 사칭 차단)
--    - 전화번호·주민등록번호·이메일·계좌·카카오 오픈채팅 링크 마스킹
--      (기존 댓글도 한 번 가립니다)
--    - 링크 최대 2개, 가입 24시간 미만 링크 금지
--    - 연속 등록 10초 간격, 같은 내용 60초 내 재등록 차단
--      (화면 쿨다운을 우회한 직접 API 도배 차단)
--    - id·작성 시각은 서버가 정합니다(과거 시각으로 넣어 도배 제한 우회 차단)
-- 3) 제작사 자기 공연 예매 차단: 제작사가 본인 공연을 예매해 회차 정원을
--    차지하거나 가짜 확정 예매를 만드는 것을 서버에서 막습니다.
--    관리자 계정은 운영·테스트를 위해 예외입니다.

-- ------------------------------------------------------------
-- 1. 내 댓글 id만 돌려주는 RPC
-- ------------------------------------------------------------
create or replace function public.comment_my_ids(p_ids uuid[])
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
  return query select id from public.comments
    where user_id = auth.uid() and id = any(p_ids);
  return;
end;
$$;
revoke all on function public.comment_my_ids(uuid[]) from public, anon;
grant execute on function public.comment_my_ids(uuid[]) to authenticated;

-- 컬럼 최소화: 로그인 회원·비회원 모두 공개 컬럼만 조회합니다.
revoke select on public.comments from anon, authenticated;
grant select (id, work_id, author_name, body, created_at)
  on public.comments to anon, authenticated;

-- ------------------------------------------------------------
-- 2. 작품 댓글 서버 보호
-- ------------------------------------------------------------
create or replace function public.comments_mask_personal(p_text text)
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

create or replace function public.comments_check_links(p_user_id uuid, p_text text)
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
    raise exception 'comment_link_limit' using errcode = 'P0001';
  end if;
  if v_links > 0 and p_user_id is not null then
    select created_at into v_created from auth.users where id = p_user_id;
    if v_created is not null and v_created > now() - interval '24 hours' then
      raise exception 'comment_new_account_link' using errcode = 'P0001';
    end if;
  end if;
end;
$$;
revoke all on function public.comments_check_links(uuid, text) from public, anon, authenticated;

create or replace function public.comments_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.body := public.comments_mask_personal(btrim(new.body));
  new.work_id := btrim(new.work_id);
  -- 작성자 이름은 프로필 닉네임으로 강제합니다(사칭 차단).
  new.author_name := coalesce(
    (select nullif(btrim(nickname), '') from public.profiles
      where id = new.user_id),
    '씬업 멤버');
  new.id := gen_random_uuid();
  new.created_at := now();
  perform public.comments_check_links(new.user_id, new.body);
  if exists (select 1 from public.comments c
             where c.user_id = new.user_id
               and c.created_at > now() - interval '10 seconds') then
    raise exception 'comment_rate_limited' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.comments c
             where c.user_id = new.user_id
               and c.body = new.body
               and c.created_at > now() - interval '60 seconds') then
    raise exception 'comment_duplicate' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke all on function public.comments_guard() from public, anon, authenticated;

drop trigger if exists comments_guard on public.comments;
create trigger comments_guard
  before insert on public.comments
  for each row execute function public.comments_guard();

-- 기존 댓글에 남아 있는 개인정보 표기도 한 번 가립니다.
update public.comments
   set body = public.comments_mask_personal(body)
 where body is distinct from public.comments_mask_personal(body);

-- ------------------------------------------------------------
-- 3. 제작사 자기 공연 예매 차단 (관리자 예외)
-- ------------------------------------------------------------
create or replace function public.show_bookings_self_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.producer_id is not null
     and new.member_id = new.producer_id
     and not public.is_admin() then
    raise exception '제작사는 본인이 올린 공연을 예매할 수 없어요. 예매자 관리는 마이페이지에서 해주세요.';
  end if;
  return new;
end;
$$;
revoke all on function public.show_bookings_self_guard() from public, anon, authenticated;

do $$
begin
  if to_regclass('public.show_bookings') is not null then
    execute 'drop trigger if exists show_bookings_self_guard on public.show_bookings';
    execute 'create trigger show_bookings_self_guard
               before insert on public.show_bookings
               for each row execute function public.show_bookings_self_guard()';
  end if;
end $$;

notify pgrst, 'reload schema';
