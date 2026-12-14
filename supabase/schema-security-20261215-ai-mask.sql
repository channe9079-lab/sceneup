-- 씬업 AI 질문 로그 서버 측 마스킹 확장 (2026-12-15 보안 배치)
-- 상태: 미실행. Supabase SQL Editor에서 이 파일 전체를 실행해야 서버에 적용됩니다.
-- 클라이언트(js/supabase-client.js maskPersonal)와 같은 수준으로 맞췄습니다:
-- UUID·IP·@핸들·오픈채팅·주소 프래그먼트 토큰·+82 전화번호·연도 없는 생일·
-- 학교+학년/반·카드 점 구분·여권/계좌 등 번호 라벨·긴 토큰·년생·카톡 아이디를
-- RPC 직접 호출로 클라이언트 마스킹을 우회해도 저장 직전에 다시 가립니다.
-- 기존 sceneup_mask_ai_text / 트리거를 교체하는 멱등 스크립트입니다.

create or replace function public.sceneup_mask_ai_text(p_text text)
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
    regexp_replace(
    regexp_replace(
    regexp_replace(
    regexp_replace(
    regexp_replace(
    regexp_replace(
    regexp_replace(
    regexp_replace(
    regexp_replace(
    regexp_replace(
    regexp_replace(
    regexp_replace(
    regexp_replace(
    regexp_replace(
    regexp_replace(
    regexp_replace(
    regexp_replace(
    regexp_replace(
    regexp_replace(
    regexp_replace(
    regexp_replace(
    regexp_replace(
    regexp_replace(
    regexp_replace(
    regexp_replace(
    coalesce(p_text, ''),
      '(비밀번호|패스워드|비번|암호|password|인증번호|인증\s*코드|otp)\s*(는|은|이|가|:|=)?\s*\S+', '\1 [가림]', 'gi'),
      '(여권\s*번호|운전면허\s*번호|면허\s*번호|주민등록\s*번호|주민\s*번호|계좌\s*번호|카드\s*번호|학번|사번)\s*(는|은|이|가|:|=)?\s*\S+', '\1 [가림]', 'gi'),
      'Bearer\s+\S+', 'Bearer [가림]', 'gi'),
      '[A-Za-z0-9_-]{32,}', '[가림]', 'g'),
      '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}', '[가림]', 'gi'),
      '(\d{1,3}\.){3}\d{1,3}', '[가림]', 'g'),
      '(19|20)\d{2}년생', '[가림]년생', 'g'),
      '(^|[^0-9])\d{2}년생', '\1[가림]년생', 'g'),
      '(카카오톡|카톡|인스타그램|인스타|instagram|insta)\s*(아이디|id|계정)?\s*(는|은|이|가|:|=|@)?\s*@?[A-Za-z0-9._]{3,30}', '\1 [가림]', 'gi'),
      '\d{6}\s*-\s*[1-4]\d{6}', '[가림]', 'g'),
      '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}', '[가림]', 'g'),
      '(^|\s)@[A-Za-z0-9._]{3,30}', '\1[가림]', 'g'),
      'open\.kakao\.com/\S+', '[가림]', 'gi'),
      '(https?://[^\s?]+)\?[^\s]*', '\1?[가림]', 'g'),
      '(https?://[^\s#]+)#[^\s]*=[^\s]*', '\1#[가림]', 'g'),
      '(\+82|0082)[-. ]?1[016789][-. ]?\d{3,4}[-. ]?\d{4}', '[가림]', 'g'),
      '(01[016789]|02|0[3-9]\d)[-. ]?\d{3,4}[-. ]?\d{4}', '[가림]', 'g'),
      '(19\d{2}|200\d|201[0-5])\s*[-./]\s*(0?[1-9]|1[0-2])\s*[-./]\s*(0?[1-9]|[12]\d|3[01])', '[가림]', 'g'),
      '(19\d{2}|200\d|201[0-5])년\s*\d{1,2}월\s*\d{1,2}일', '[가림]', 'g'),
      '(생일|생년월일)\s*(은|는|이|가|:|=)?\s*\d{1,2}월\s*\d{1,2}일', '\1 [가림]', 'g'),
      '(생일|생년월일)\s*(은|는|이|가|:|=)?\s*\d{1,2}[-./]\d{1,2}', '\1 [가림]', 'g'),
      '\d{4}[-. ]\d{4}[-. ]\d{4}[-. ]\d{4}', '[가림]', 'g'),
      '(\d{3,6}-\d{2,6}-\d{2,6}|\d{2,6}-\d{3,6}-\d{2,6}|\d{2,6}-\d{2,6}-\d{3,6})(-\d{2,6})*', '[가림]', 'g'),
      '[가-힣]+(로|길)\s*\d+(-\d+)?', '[가림]', 'g'),
      '\d+동\s*\d+호', '[가림]', 'g'),
      '(내 이름은|제 이름은|이름은|이름이)\s*[가-힣]{2,4}', '\1 [가림]', 'g'),
      '(저는|나는|전)\s*[가-힣]{2,4}(입니다|이에요|예요|이야|야)([\s,.!?]|$)', '\1 [가림]\2\3', 'g'),
      '(저는|나는|전)\s*[가-힣]{2,4}(라고|이라)\s*(해요|합니다|불러)', '\1 [가림]\2 \3', 'g'),
      '[가-힣A-Za-z0-9]+(초등학교|중학교|고등학교)\s*\d학년(\s*\d반)?', '[가림]', 'g'),
      '등록된 이름은\s*\S+', '등록된 이름은 [가림]', 'g'),
      '\d{6,}', '[가림]', 'g')
$$;

create or replace function public.sceneup_ai_log_mask()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.question := left(public.sceneup_mask_ai_text(new.question), 300);
  new.answer_preview := left(public.sceneup_mask_ai_text(new.answer_preview), 300);
  new.page_path := left(split_part(coalesce(new.page_path, '/'), '?', 1), 200);
  return new;
end;
$$;

do $$
begin
  if to_regclass('public.ai_question_logs') is not null then
    execute 'drop trigger if exists ai_question_logs_mask on public.ai_question_logs';
    execute 'create trigger ai_question_logs_mask
             before insert on public.ai_question_logs
             for each row execute function public.sceneup_ai_log_mask()';
  end if;
end $$;

notify pgrst, 'reload schema';
