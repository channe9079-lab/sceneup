-- 씬업 운영자·공식 계정 사칭 닉네임 차단 (2026-12-17 보안 강화)
-- Supabase SQL Editor에서 실행하세요. 재실행해도 안전합니다.
-- 실행 순서: schema-security-20261216-nickname-invisible.sql 뒤에
-- 실행하세요(그 파일이 guard_profile_nickname을 다시 정의합니다).
--
-- 문제: 닉네임은 커뮤니티·채팅·친구 요청에서 그대로 보이는 이름이라,
-- '씬업 운영자'·'admin' 같은 닉네임을 누구나 만들 수 있으면 공식
-- 안내인 것처럼 속여 개인정보·입금을 요구할 수 있었습니다.
-- 클라이언트(js/app.js nicknameIsReserved)는 가입·닉네임 변경 단계에서
-- 막도록 고쳤고, 이 파일은 직접 API 호출까지 막도록 서버 기준을
-- 맞춥니다. 공백·구분자·전각 문자·adm1n 같은 숫자 치환으로 바꿔 쓴
-- 형태도 같은 이름으로 봅니다. '씬업팬'처럼 팬임을 밝히는 닉네임은
-- 허용합니다. 이미 그런 닉네임을 쓰는 기존 회원은 닉네임을 바꾸지
-- 않는 한 다른 정보 수정이 막히지 않습니다.

-- ------------------------------------------------------------
-- 사칭 닉네임 판정 (클라이언트 nicknameIsReserved와 같은 기준)
-- ------------------------------------------------------------
create or replace function public.nickname_is_reserved(p_nickname text)
returns boolean
language plpgsql
immutable
as $$
declare
  v_compact text;
  v_core text;
  v_leet text;
begin
  v_compact := lower(regexp_replace(
    translate(coalesce(p_nickname, ''),
      'ＡＢＣＤＥＦＧＨＩＪＫＬＭＮＯＰＱＲＳＴＵＶＷＸＹＺａｂｃｄｅｆｇｈｉｊｋｌｍｎｏｐｑｒｓｔｕｖｗｘｙｚ０１２３４５６７８９',
      'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'),
    '[^a-z0-9가-힣]+', '', 'g'));
  if v_compact = '' then
    return false;
  end if;
  v_core := regexp_replace(v_compact, '\d+$', '');
  v_leet := translate(v_core, '013457', 'oieast');
  return v_compact ~ '^(씬업|sceneup)(운영자|관리자|운영팀|관리팀|공식|공식계정|고객센터|고객지원|문의|팀장|팀|대표|계정|님|admin|official|support|team|help)?\d*$'
      or v_leet ~ '^(공식|official)(씬업|sceneup)$'
      or v_compact ~ '^(씬업|sceneup)(운영자|관리자|운영팀|공식계정)'
      or v_compact ~ '(운영자|관리자)(씬업|sceneup)$'
      or v_compact ~ '^(진짜|공식)?(운영자|관리자|운영팀|관리팀|고객센터|고객지원|시스템관리자|최고관리자|공식계정)(님|입니다|계정|문의)?\d*$'
      or v_leet ~ '^(admin|administrator|superadmin|sysadmin|moderator|official|support|system|root)$';
end;
$$;

revoke all on function public.nickname_is_reserved(text) from public;

-- ------------------------------------------------------------
-- 사용 가능 여부 확인에도 사칭 닉네임을 반영합니다.
-- (가입 화면이 '사용 가능'으로 잘못 안내하지 않게 합니다.)
-- ------------------------------------------------------------
create or replace function public.nickname_available(p_nickname text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.nickname_key(p_nickname) <> ''
     and not public.nickname_is_reserved(p_nickname)
     and not exists (
       select 1
       from public.profiles
       where public.nickname_key(nickname) = public.nickname_key(p_nickname)
         and (auth.uid() is null or id <> auth.uid())
     )
$$;

revoke all on function public.nickname_available(text) from public;
grant execute on function public.nickname_available(text) to anon, authenticated;

-- ------------------------------------------------------------
-- 서버 강제: profiles 삽입/닉네임 수정 시 사칭·중복 차단
-- (nickname-invisible 파일의 보이지 않는 문자 제거를 그대로 유지)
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
  if public.nickname_is_reserved(new.nickname) then
    raise exception 'nickname_reserved: 운영자·공식 계정으로 보일 수 있는 닉네임은 사용할 수 없습니다.'
      using errcode = '23514';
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

select '씬업 사칭 닉네임 차단 적용 완료' as result;

-- ------------------------------------------------------------
-- 기존 사칭 닉네임 확인 (필요할 때만 따로 실행)
-- select id, nickname from public.profiles
-- where public.nickname_is_reserved(nickname);
-- ------------------------------------------------------------
