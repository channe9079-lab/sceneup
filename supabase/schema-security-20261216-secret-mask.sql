-- 씬업 보안 2026-12-16: 공개 글 비밀값(비밀번호·인증번호·토큰) 마스킹
-- 커뮤니티·그룹·댓글·캐스팅 마스킹 함수 4개가 전화번호·이메일·계좌는
-- 가리지만, 실수로 적은 비밀번호·인증번호·학번·Bearer/JWT 토큰·API 키·
-- 회원 UUID는 그대로 저장·공개될 수 있었습니다. 클라이언트 표시 단계
-- 마스킹(js/app.js communityCleanText)과 같은 패턴으로 서버 함수도
-- 넓힙니다. Supabase SQL Editor에서 실행해야 적용됩니다(미실행 시
-- 클라이언트 표시 마스킹만 동작). 다음 SQL 묶음에 합쳐 실행하세요.
-- 공연 날짜(2026-12-20)·공연장 주소·가격은 패턴에 걸리지 않습니다.

create or replace function public.community_mask_personal(p_text text)
returns text
language sql
immutable
as $$
  select regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(coalesce(p_text, ''),
      '(비밀번호|패스워드|비번|암호|password)\s*(는|은|이|가|:|=)\s*["']?[A-Za-z0-9!@#$%^&*._~+-]{6,}', '\1 [가림]', 'gi'),
      '(인증번호|인증\s*코드|otp)\s*(는|은|이|가|:|=)?\s*[0-9]{4,8}', '\1 [가림]', 'gi'),
      '(여권\s*번호|운전면허\s*번호|면허\s*번호|학번|사번)\s*(는|은|이|가|:|=)?\s*[A-Za-z0-9-]{6,}', '\1 [가림]', 'gi'),
      'Bearer\s+[^[:space:]]+', 'Bearer [가림]', 'gi'),
      'eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}', '[가림]', 'g'),
      '(sb_secret|ghp|github_pat)_[A-Za-z0-9_-]{8,}|sk-[A-Za-z0-9_-]{16,}', '[가림]', 'g'),
      '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}', '[가림]', 'gi'),
      '[\x01-\x08\x0B\x0C\x0E-\x1F\x7F]', '', 'g'),
      '[\u202A-\u202E\u2066-\u2069\uFEFF]', '', 'g'),
      'https?://open\.kakao\.com[^\s]*', '[가림]', 'gi'),
      '[0-9]{6}\s*-\s*[1-4][0-9]{6}', '[가림]', 'g'),
      '[0-9]{6}[1-4][0-9]{6}', '[가림]', 'g'),
      '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}', '[가림]', 'g'),
      '[A-Za-z0-9._%+-]+\s*(골뱅이|@)\s*[A-Za-z0-9.-]+\s*(닷|점|\.)\s*(com|net|kr|org|io|me)', '[가림]', 'gi'),
      '[0-9]{4}[-. ][0-9]{4}[-. ][0-9]{4}[-. ][0-9]{4}', '[가림]', 'g'),
      '\(\+82\)\s*1[016789][-. ]?[0-9]{3,4}[-. ]?[0-9]{4}', '[가림]', 'g'),
      '\(?0[0-9]{1,2}\)\s*[0-9]{3,4}[-. ]?[0-9]{4}', '[가림]', 'g'),
      '(\+82|0082)[-. ]?1[016789][-. ]?[0-9]{3,4}[-. ]?[0-9]{4}', '[가림]', 'g'),
      '01[016789][-. ]?[0-9]{3,4}[-. ]?[0-9]{4}', '[가림]', 'g'),
      '(02|0[3-9][0-9])[-. ][0-9]{3,4}[-. ][0-9]{4}', '[가림]', 'g'),
      '[0-9]{2,6}-[0-9]{2,6}-[0-9]{4,}(-[0-9]{2,6})*', '[가림]', 'g')
$$;

create or replace function public.group_mask_personal(p_text text)
returns text
language sql
immutable
as $$
  select regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(coalesce(p_text, ''),
      '(비밀번호|패스워드|비번|암호|password)\s*(는|은|이|가|:|=)\s*["']?[A-Za-z0-9!@#$%^&*._~+-]{6,}', '\1 [가림]', 'gi'),
      '(인증번호|인증\s*코드|otp)\s*(는|은|이|가|:|=)?\s*[0-9]{4,8}', '\1 [가림]', 'gi'),
      '(여권\s*번호|운전면허\s*번호|면허\s*번호|학번|사번)\s*(는|은|이|가|:|=)?\s*[A-Za-z0-9-]{6,}', '\1 [가림]', 'gi'),
      'Bearer\s+[^[:space:]]+', 'Bearer [가림]', 'gi'),
      'eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}', '[가림]', 'g'),
      '(sb_secret|ghp|github_pat)_[A-Za-z0-9_-]{8,}|sk-[A-Za-z0-9_-]{16,}', '[가림]', 'g'),
      '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}', '[가림]', 'gi'),
      '[\x01-\x08\x0B\x0C\x0E-\x1F\x7F]', '', 'g'),
      '[\u202A-\u202E\u2066-\u2069\uFEFF]', '', 'g'),
      'https?://open\.kakao\.com[^\s]*', '[가림]', 'gi'),
      '[0-9]{6}\s*-\s*[1-4][0-9]{6}', '[가림]', 'g'),
      '[0-9]{6}[1-4][0-9]{6}', '[가림]', 'g'),
      '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}', '[가림]', 'g'),
      '[A-Za-z0-9._%+-]+\s*(골뱅이|@)\s*[A-Za-z0-9.-]+\s*(닷|점|\.)\s*(com|net|kr|org|io|me)', '[가림]', 'gi'),
      '[0-9]{4}[-. ][0-9]{4}[-. ][0-9]{4}[-. ][0-9]{4}', '[가림]', 'g'),
      '\(\+82\)\s*1[016789][-. ]?[0-9]{3,4}[-. ]?[0-9]{4}', '[가림]', 'g'),
      '\(?0[0-9]{1,2}\)\s*[0-9]{3,4}[-. ]?[0-9]{4}', '[가림]', 'g'),
      '(\+82|0082)[-. ]?1[016789][-. ]?[0-9]{3,4}[-. ]?[0-9]{4}', '[가림]', 'g'),
      '01[016789][-. ]?[0-9]{3,4}[-. ]?[0-9]{4}', '[가림]', 'g'),
      '(02|0[3-9][0-9])[-. ][0-9]{3,4}[-. ][0-9]{4}', '[가림]', 'g'),
      '[0-9]{2,6}-[0-9]{2,6}-[0-9]{4,}(-[0-9]{2,6})*', '[가림]', 'g')
$$;

create or replace function public.comments_mask_personal(p_text text)
returns text
language sql
immutable
as $$
  select regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(coalesce(p_text, ''),
      '(비밀번호|패스워드|비번|암호|password)\s*(는|은|이|가|:|=)\s*["']?[A-Za-z0-9!@#$%^&*._~+-]{6,}', '\1 [가림]', 'gi'),
      '(인증번호|인증\s*코드|otp)\s*(는|은|이|가|:|=)?\s*[0-9]{4,8}', '\1 [가림]', 'gi'),
      '(여권\s*번호|운전면허\s*번호|면허\s*번호|학번|사번)\s*(는|은|이|가|:|=)?\s*[A-Za-z0-9-]{6,}', '\1 [가림]', 'gi'),
      'Bearer\s+[^[:space:]]+', 'Bearer [가림]', 'gi'),
      'eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}', '[가림]', 'g'),
      '(sb_secret|ghp|github_pat)_[A-Za-z0-9_-]{8,}|sk-[A-Za-z0-9_-]{16,}', '[가림]', 'g'),
      '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}', '[가림]', 'gi'),
      '[\x01-\x08\x0B\x0C\x0E-\x1F\x7F]', '', 'g'),
      '[\u202A-\u202E\u2066-\u2069\uFEFF]', '', 'g'),
      'https?://open\.kakao\.com[^\s]*', '[가림]', 'gi'),
      '[0-9]{6}\s*-\s*[1-4][0-9]{6}', '[가림]', 'g'),
      '[0-9]{6}[1-4][0-9]{6}', '[가림]', 'g'),
      '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}', '[가림]', 'g'),
      '[A-Za-z0-9._%+-]+\s*(골뱅이|@)\s*[A-Za-z0-9.-]+\s*(닷|점|\.)\s*(com|net|kr|org|io|me)', '[가림]', 'gi'),
      '[0-9]{4}[-. ][0-9]{4}[-. ][0-9]{4}[-. ][0-9]{4}', '[가림]', 'g'),
      '\(\+82\)\s*1[016789][-. ]?[0-9]{3,4}[-. ]?[0-9]{4}', '[가림]', 'g'),
      '\(?0[0-9]{1,2}\)\s*[0-9]{3,4}[-. ]?[0-9]{4}', '[가림]', 'g'),
      '(\+82|0082)[-. ]?1[016789][-. ]?[0-9]{3,4}[-. ]?[0-9]{4}', '[가림]', 'g'),
      '01[016789][-. ]?[0-9]{3,4}[-. ]?[0-9]{4}', '[가림]', 'g'),
      '(02|0[3-9][0-9])[-. ][0-9]{3,4}[-. ][0-9]{4}', '[가림]', 'g'),
      '[0-9]{2,6}-[0-9]{2,6}-[0-9]{4,}(-[0-9]{2,6})*', '[가림]', 'g')
$$;

create or replace function public.social_mask_personal(p_text text)
returns text
language sql
immutable
as $$
  select regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(coalesce(p_text, ''),
      '(비밀번호|패스워드|비번|암호|password)\s*(는|은|이|가|:|=)\s*["']?[A-Za-z0-9!@#$%^&*._~+-]{6,}', '\1 [가림]', 'gi'),
      '(인증번호|인증\s*코드|otp)\s*(는|은|이|가|:|=)?\s*[0-9]{4,8}', '\1 [가림]', 'gi'),
      '(여권\s*번호|운전면허\s*번호|면허\s*번호|학번|사번)\s*(는|은|이|가|:|=)?\s*[A-Za-z0-9-]{6,}', '\1 [가림]', 'gi'),
      'Bearer\s+[^[:space:]]+', 'Bearer [가림]', 'gi'),
      'eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}', '[가림]', 'g'),
      '(sb_secret|ghp|github_pat)_[A-Za-z0-9_-]{8,}|sk-[A-Za-z0-9_-]{16,}', '[가림]', 'g'),
      '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}', '[가림]', 'gi'),
      '[\x01-\x08\x0B\x0C\x0E-\x1F\x7F]', '', 'g'),
      '[\u202A-\u202E\u2066-\u2069\uFEFF]', '', 'g'),
      'https?://open\.kakao\.com[^\s]*', '[가림]', 'gi'),
      '[0-9]{6}\s*-\s*[1-4][0-9]{6}', '[가림]', 'g'),
      '[0-9]{6}[1-4][0-9]{6}', '[가림]', 'g'),
      '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}', '[가림]', 'g'),
      '[A-Za-z0-9._%+-]+\s*(골뱅이|@)\s*[A-Za-z0-9.-]+\s*(닷|점|\.)\s*(com|net|kr|org|io|me)', '[가림]', 'gi'),
      '[0-9]{4}[-. ][0-9]{4}[-. ][0-9]{4}[-. ][0-9]{4}', '[가림]', 'g'),
      '\(\+82\)\s*1[016789][-. ]?[0-9]{3,4}[-. ]?[0-9]{4}', '[가림]', 'g'),
      '\(?0[0-9]{1,2}\)\s*[0-9]{3,4}[-. ]?[0-9]{4}', '[가림]', 'g'),
      '(\+82|0082)[-. ]?1[016789][-. ]?[0-9]{3,4}[-. ]?[0-9]{4}', '[가림]', 'g'),
      '01[016789][-. ]?[0-9]{3,4}[-. ]?[0-9]{4}', '[가림]', 'g'),
      '(02|0[3-9][0-9])[-. ][0-9]{3,4}[-. ][0-9]{4}', '[가림]', 'g'),
      '[0-9]{2,6}-[0-9]{2,6}-[0-9]{4,}(-[0-9]{2,6})*', '[가림]', 'g')
$$;

-- 이미 저장된 글도 새 패턴으로 다시 가립니다.
update public.community_posts
   set title = public.community_mask_personal(title),
       body = public.community_mask_personal(body)
 where title <> public.community_mask_personal(title)
    or body <> public.community_mask_personal(body);
update public.community_comments
   set body = public.community_mask_personal(body)
 where body <> public.community_mask_personal(body);
update public.groups
   set name = public.group_mask_personal(name),
       description = public.group_mask_personal(description)
 where name <> public.group_mask_personal(name)
    or description <> public.group_mask_personal(description);
update public.group_posts
   set title = public.group_mask_personal(title),
       body = public.group_mask_personal(body)
 where title <> public.group_mask_personal(title)
    or body <> public.group_mask_personal(body);
update public.group_comments
   set body = public.group_mask_personal(body)
 where body <> public.group_mask_personal(body);
update public.group_messages
   set body = public.group_mask_personal(body)
 where body <> public.group_mask_personal(body);
update public.comments
   set body = public.comments_mask_personal(body)
 where body is distinct from public.comments_mask_personal(body);
update public.casting_posts
   set title = public.social_mask_personal(title),
       body = public.social_mask_personal(body)
 where title <> public.social_mask_personal(title)
    or body <> public.social_mask_personal(body);
