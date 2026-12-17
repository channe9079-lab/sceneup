-- 씬업 닉네임 보이지 않는 문자 위장 차단 (2026-12-16 보안 강화)
-- Supabase SQL Editor에서 실행하세요. 재실행해도 안전합니다.
--
-- 문제: 너비 없는 공백(U+200B)·접합자(U+200C/U+200D)·양방향 조작
-- (U+202A~U+202E, U+2066~U+2069)·소프트 하이픈(U+00AD) 등을 이름
-- 사이에 끼우면 화면에서는 기존 회원·관리자와 똑같아 보이면서
-- 닉네임 중복 검사는 다른 닉네임으로 통과했습니다.
-- 클라이언트(js/app.js cleanNickname)는 입력 단계에서 걷어내도록
-- 고쳤고, 이 파일은 직접 API 호출까지 막도록 서버 기준을 맞춥니다.
--
-- 1) nickname_key: 보이지 않는 문자를 지운 뒤 비교합니다.
--    이미 저장된 위장 닉네임도 키가 같아져, 같은 이름의 새 가입·
--    변경이 nickname_taken으로 막힙니다.
-- 2) guard_profile_nickname: 저장할 때도 같은 문자를 지웁니다.
--    보이지 않는 문자만으로 이뤄진 닉네임은 빈 값이 됩니다.
-- 기존 행 자체는 바꾸지 않습니다(표시 단계에서 클라이언트가
-- 걷어냅니다). 기존 중복 확인 쿼리는 파일 맨 아래 주석 참고.

-- ------------------------------------------------------------
-- 닉네임 정규화 키 (보이지 않는 문자 제거 포함)
-- ------------------------------------------------------------
create or replace function public.nickname_key(p_nickname text)
returns text
language sql
immutable
as $$
  select lower(btrim(regexp_replace(
    regexp_replace(coalesce(p_nickname, ''),
      E'[\u0001-\u001F\u007F-\u009F\u00AD\u061C\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]',
      '', 'g'),
    '\s+', ' ', 'g')))
$$;

-- ------------------------------------------------------------
-- 서버 강제: profiles 삽입/닉네임 수정 시 정리 + 중복 차단
-- ------------------------------------------------------------
create or replace function public.guard_profile_nickname()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_key text;
begin
  -- 저장 형태 정리: 보이지 않는 문자 제거, 앞뒤 공백 제거, 연속 공백 축소
  new.nickname := nullif(btrim(regexp_replace(
    regexp_replace(coalesce(new.nickname, ''),
      E'[\u0001-\u001F\u007F-\u009F\u00AD\u061C\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]',
      '', 'g'),
    '\s+', ' ', 'g')), '');
  if new.nickname is null then
    return new;
  end if;
  -- 닉네임이 바뀌지 않은 수정은 검사하지 않습니다.
  if tg_op = 'UPDATE'
     and public.nickname_key(old.nickname) = public.nickname_key(new.nickname) then
    return new;
  end if;
  v_key := public.nickname_key(new.nickname);
  perform pg_advisory_xact_lock(hashtext('sceneup-nickname:' || v_key));
  if exists (
    select 1
    from public.profiles
    where id <> new.id
      and public.nickname_key(nickname) = v_key
  ) then
    raise exception 'nickname_taken: 이미 사용 중인 닉네임입니다.'
      using errcode = '23505';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_profiles_guard_nickname on public.profiles;
create trigger trg_profiles_guard_nickname
  before insert or update of nickname on public.profiles
  for each row execute function public.guard_profile_nickname();

-- nickname_key 정의가 바뀌었으므로 조회용 인덱스를 다시 만듭니다.
do $$
begin
  reindex index public.profiles_nickname_key_idx;
exception when undefined_table then
  null;
end $$;

select '씬업 닉네임 보이지 않는 문자 차단 적용 완료' as result;

-- ------------------------------------------------------------
-- 기존 위장·중복 확인 (필요할 때만 따로 실행)
-- select public.nickname_key(nickname) as nickname, count(*)
-- from public.profiles
-- where public.nickname_key(nickname) <> ''
-- group by 1 having count(*) > 1;
-- ------------------------------------------------------------
