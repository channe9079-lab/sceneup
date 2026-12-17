-- 씬업 보안 2026-12-17: 한글 숫자로 풀어 쓴 전화번호 마스킹 (서버 측)
-- 전화번호를 한글 숫자로 풀어 쓰면(공일공 일이삼사 오육칠팔,
-- 010-일이삼사-5678처럼 숫자와 섞어 써도) 기존 서버 마스킹의
-- 숫자 패턴을 전부 빠져나갑니다. 한글 숫자 앞자리(공일공·공이)나
-- 숫자 앞자리 뒤 한글 숫자 덩어리가 있는 전화번호와, 한글 숫자만
-- 11자 이상 이어진 덩어리(주민·카드·계좌)를 가립니다. 숫자만으로 된
-- 날짜(2025.04.22)는 건드리지 않습니다. 클라이언트(js/app.js
-- communityCleanText·communityHasPersonalPattern,
-- js/supabase-client.js maskPersonal)에는 같은 기준을 이미 넣었습니다.
-- 십이월·이십오일 같은 날짜 말이나 일이삼사…구까지 세는 문장은
-- 그대로 둡니다.
-- 실행 순서: schema-security-20261217-separator-mask.sql 실행 뒤에
-- 이 파일을 실행하세요(먼저 실행하면 앞 파일이 덮어씁니다).
-- Supabase SQL Editor에서 실행해야 적용됩니다(미실행 시 클라이언트
-- 표시 마스킹만 동작).

create or replace function public.community_mask_personal(p_text text)
returns text
language sql
immutable
as $$
  select regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(translate(coalesce(p_text, ''), '０１２３４５６７８９ＡＢＣＤＥＦＧＨＩＪＫＬＭＮＯＰＱＲＳＴＵＶＷＸＹＺａｂｃｄｅｆｇｈｉｊｋｌｍｎｏｐｑｒｓｔｕｖｗｘｙｚ＠．－＿＋（）］：⓪①②③④⑤⑥⑦⑧⑨　', '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz@.-_+()]:0123456789 '), '([0-9])[\u2010-\u2015\u2212]([0-9])', '\1-\2', 'g'),
      '(비밀번호|패스워드|비번|암호|password)\s*(는|은|이|가|:|=)\s*["']?[A-Za-z0-9!@#$%^&*._~+-]{6,}', '\1 [가림]', 'gi'),
      '(인증번호|인증\s*코드|otp)\s*(는|은|이|가|:|=)?\s*[0-9]{4,8}', '\1 [가림]', 'gi'),
      '(여권\s*번호|운전면허\s*번호|면허\s*번호|학번|사번)\s*(는|은|이|가|:|=)?\s*[A-Za-z0-9-]{6,}', '\1 [가림]', 'gi'),
      'Bearer\s+[^[:space:]]+', 'Bearer [가림]', 'gi'),
      'eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}', '[가림]', 'g'),
      '(sb_secret|ghp|github_pat)_[A-Za-z0-9_-]{8,}|sk-[A-Za-z0-9_-]{16,}', '[가림]', 'g'),
      '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}', '[가림]', 'gi'),
      '[\x01-\x08\x0B\x0C\x0E-\x1F\x7F]', '', 'g'),
      '[\u00AD\u061C\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]', '', 'g'),
      'https?://open\.kakao\.com[^\s]*', '[가림]', 'gi'),
      '[0-9]{6}\s*[-/_·•:]\s*[1-4][0-9]{6}', '[가림]', 'g'),
      '[0-9]{6}[1-4][0-9]{6}', '[가림]', 'g'),
      '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}', '[가림]', 'g'),
      '[A-Za-z0-9._%+-]+\s*(골뱅이|@|\(at\)|\[at\]|\{at\})\s*[A-Za-z0-9.-]+\s*(닷|점|\.|\(dot\)|\[dot\]|\{dot\})\s*(com|net|kr|org|io|me)', '[가림]', 'gi'),
      '[A-Za-z0-9._%+-]+\s+at\s+[A-Za-z0-9-]+\s+dot\s+(com|net|kr|org|io|me)', '[가림]', 'gi'),
      '[0-9]{4}[-. /_·•:;,~|][0-9]{4}[-. /_·•:;,~|][0-9]{4}[-. /_·•:;,~|][0-9]{4}', '[가림]', 'g'),
      '\(\+82\)\s*1[016789][-. /_·•:;,~|]?[0-9]{3,4}[-. /_·•:;,~|]?[0-9]{4}', '[가림]', 'g'),
      '\(?0[0-9]{1,2}\)\s*[0-9]{3,4}[-. /_·•:;,~|]?[0-9]{4}', '[가림]', 'g'),
      '(\+82|0082)[-. /_·•:;,~|]?1[016789][-. /_·•:;,~|]?[0-9]{3,4}[-. /_·•:;,~|]?[0-9]{4}', '[가림]', 'g'),
      '01[016789][-. /_·•:;,~|]?[0-9]{3,4}[-. /_·•:;,~|]?[0-9]{4}', '[가림]', 'g'),
      '(02|0[3-9][0-9])[-. /_·•:;,~|][0-9]{3,4}[-. /_·•:;,~|][0-9]{4}', '[가림]', 'g'),
      '[0-9]{2,6}-[0-9]{2,6}-[0-9]{4,}(-[0-9]{2,6})*', '[가림]', 'g'),
      '([공영일이삼사오육칠팔구][[:space:].-]?){10}[공영일이삼사오육칠팔구]|(공|영)[[:space:].-]?일[[:space:].-]?(공|영|일|육|칠|팔|구)([[:space:].-]?[공영일이삼사오육칠팔구0-9]){7,8}|(공|영)[[:space:].-]?이([[:space:].-]?[공영일이삼사오육칠팔구0-9]){7,8}|(010|011|016|017|018|019|02)[[:space:].-]?([0-9]{3,4}[[:space:].-]?)?([공영일이삼사오육칠팔구][[:space:].-]?){3,4}([[:space:].-]?[공영일이삼사오육칠팔구0-9]){0,4}', '[가림]', 'g')
$$;

create or replace function public.group_mask_personal(p_text text)
returns text
language sql
immutable
as $$
  select regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(translate(coalesce(p_text, ''), '０１２３４５６７８９ＡＢＣＤＥＦＧＨＩＪＫＬＭＮＯＰＱＲＳＴＵＶＷＸＹＺａｂｃｄｅｆｇｈｉｊｋｌｍｎｏｐｑｒｓｔｕｖｗｘｙｚ＠．－＿＋（）］：⓪①②③④⑤⑥⑦⑧⑨　', '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz@.-_+()]:0123456789 '), '([0-9])[\u2010-\u2015\u2212]([0-9])', '\1-\2', 'g'),
      '(비밀번호|패스워드|비번|암호|password)\s*(는|은|이|가|:|=)\s*["']?[A-Za-z0-9!@#$%^&*._~+-]{6,}', '\1 [가림]', 'gi'),
      '(인증번호|인증\s*코드|otp)\s*(는|은|이|가|:|=)?\s*[0-9]{4,8}', '\1 [가림]', 'gi'),
      '(여권\s*번호|운전면허\s*번호|면허\s*번호|학번|사번)\s*(는|은|이|가|:|=)?\s*[A-Za-z0-9-]{6,}', '\1 [가림]', 'gi'),
      'Bearer\s+[^[:space:]]+', 'Bearer [가림]', 'gi'),
      'eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}', '[가림]', 'g'),
      '(sb_secret|ghp|github_pat)_[A-Za-z0-9_-]{8,}|sk-[A-Za-z0-9_-]{16,}', '[가림]', 'g'),
      '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}', '[가림]', 'gi'),
      '[\x01-\x08\x0B\x0C\x0E-\x1F\x7F]', '', 'g'),
      '[\u00AD\u061C\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]', '', 'g'),
      'https?://open\.kakao\.com[^\s]*', '[가림]', 'gi'),
      '[0-9]{6}\s*[-/_·•:]\s*[1-4][0-9]{6}', '[가림]', 'g'),
      '[0-9]{6}[1-4][0-9]{6}', '[가림]', 'g'),
      '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}', '[가림]', 'g'),
      '[A-Za-z0-9._%+-]+\s*(골뱅이|@|\(at\)|\[at\]|\{at\})\s*[A-Za-z0-9.-]+\s*(닷|점|\.|\(dot\)|\[dot\]|\{dot\})\s*(com|net|kr|org|io|me)', '[가림]', 'gi'),
      '[A-Za-z0-9._%+-]+\s+at\s+[A-Za-z0-9-]+\s+dot\s+(com|net|kr|org|io|me)', '[가림]', 'gi'),
      '[0-9]{4}[-. /_·•:;,~|][0-9]{4}[-. /_·•:;,~|][0-9]{4}[-. /_·•:;,~|][0-9]{4}', '[가림]', 'g'),
      '\(\+82\)\s*1[016789][-. /_·•:;,~|]?[0-9]{3,4}[-. /_·•:;,~|]?[0-9]{4}', '[가림]', 'g'),
      '\(?0[0-9]{1,2}\)\s*[0-9]{3,4}[-. /_·•:;,~|]?[0-9]{4}', '[가림]', 'g'),
      '(\+82|0082)[-. /_·•:;,~|]?1[016789][-. /_·•:;,~|]?[0-9]{3,4}[-. /_·•:;,~|]?[0-9]{4}', '[가림]', 'g'),
      '01[016789][-. /_·•:;,~|]?[0-9]{3,4}[-. /_·•:;,~|]?[0-9]{4}', '[가림]', 'g'),
      '(02|0[3-9][0-9])[-. /_·•:;,~|][0-9]{3,4}[-. /_·•:;,~|][0-9]{4}', '[가림]', 'g'),
      '[0-9]{2,6}-[0-9]{2,6}-[0-9]{4,}(-[0-9]{2,6})*', '[가림]', 'g'),
      '([공영일이삼사오육칠팔구][[:space:].-]?){10}[공영일이삼사오육칠팔구]|(공|영)[[:space:].-]?일[[:space:].-]?(공|영|일|육|칠|팔|구)([[:space:].-]?[공영일이삼사오육칠팔구0-9]){7,8}|(공|영)[[:space:].-]?이([[:space:].-]?[공영일이삼사오육칠팔구0-9]){7,8}|(010|011|016|017|018|019|02)[[:space:].-]?([0-9]{3,4}[[:space:].-]?)?([공영일이삼사오육칠팔구][[:space:].-]?){3,4}([[:space:].-]?[공영일이삼사오육칠팔구0-9]){0,4}', '[가림]', 'g')
$$;

create or replace function public.comments_mask_personal(p_text text)
returns text
language sql
immutable
as $$
  select regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(translate(coalesce(p_text, ''), '０１２３４５６７８９ＡＢＣＤＥＦＧＨＩＪＫＬＭＮＯＰＱＲＳＴＵＶＷＸＹＺａｂｃｄｅｆｇｈｉｊｋｌｍｎｏｐｑｒｓｔｕｖｗｘｙｚ＠．－＿＋（）］：⓪①②③④⑤⑥⑦⑧⑨　', '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz@.-_+()]:0123456789 '), '([0-9])[\u2010-\u2015\u2212]([0-9])', '\1-\2', 'g'),
      '(비밀번호|패스워드|비번|암호|password)\s*(는|은|이|가|:|=)\s*["']?[A-Za-z0-9!@#$%^&*._~+-]{6,}', '\1 [가림]', 'gi'),
      '(인증번호|인증\s*코드|otp)\s*(는|은|이|가|:|=)?\s*[0-9]{4,8}', '\1 [가림]', 'gi'),
      '(여권\s*번호|운전면허\s*번호|면허\s*번호|학번|사번)\s*(는|은|이|가|:|=)?\s*[A-Za-z0-9-]{6,}', '\1 [가림]', 'gi'),
      'Bearer\s+[^[:space:]]+', 'Bearer [가림]', 'gi'),
      'eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}', '[가림]', 'g'),
      '(sb_secret|ghp|github_pat)_[A-Za-z0-9_-]{8,}|sk-[A-Za-z0-9_-]{16,}', '[가림]', 'g'),
      '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}', '[가림]', 'gi'),
      '[\x01-\x08\x0B\x0C\x0E-\x1F\x7F]', '', 'g'),
      '[\u00AD\u061C\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]', '', 'g'),
      'https?://open\.kakao\.com[^\s]*', '[가림]', 'gi'),
      '[0-9]{6}\s*[-/_·•:]\s*[1-4][0-9]{6}', '[가림]', 'g'),
      '[0-9]{6}[1-4][0-9]{6}', '[가림]', 'g'),
      '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}', '[가림]', 'g'),
      '[A-Za-z0-9._%+-]+\s*(골뱅이|@|\(at\)|\[at\]|\{at\})\s*[A-Za-z0-9.-]+\s*(닷|점|\.|\(dot\)|\[dot\]|\{dot\})\s*(com|net|kr|org|io|me)', '[가림]', 'gi'),
      '[A-Za-z0-9._%+-]+\s+at\s+[A-Za-z0-9-]+\s+dot\s+(com|net|kr|org|io|me)', '[가림]', 'gi'),
      '[0-9]{4}[-. /_·•:;,~|][0-9]{4}[-. /_·•:;,~|][0-9]{4}[-. /_·•:;,~|][0-9]{4}', '[가림]', 'g'),
      '\(\+82\)\s*1[016789][-. /_·•:;,~|]?[0-9]{3,4}[-. /_·•:;,~|]?[0-9]{4}', '[가림]', 'g'),
      '\(?0[0-9]{1,2}\)\s*[0-9]{3,4}[-. /_·•:;,~|]?[0-9]{4}', '[가림]', 'g'),
      '(\+82|0082)[-. /_·•:;,~|]?1[016789][-. /_·•:;,~|]?[0-9]{3,4}[-. /_·•:;,~|]?[0-9]{4}', '[가림]', 'g'),
      '01[016789][-. /_·•:;,~|]?[0-9]{3,4}[-. /_·•:;,~|]?[0-9]{4}', '[가림]', 'g'),
      '(02|0[3-9][0-9])[-. /_·•:;,~|][0-9]{3,4}[-. /_·•:;,~|][0-9]{4}', '[가림]', 'g'),
      '[0-9]{2,6}-[0-9]{2,6}-[0-9]{4,}(-[0-9]{2,6})*', '[가림]', 'g'),
      '([공영일이삼사오육칠팔구][[:space:].-]?){10}[공영일이삼사오육칠팔구]|(공|영)[[:space:].-]?일[[:space:].-]?(공|영|일|육|칠|팔|구)([[:space:].-]?[공영일이삼사오육칠팔구0-9]){7,8}|(공|영)[[:space:].-]?이([[:space:].-]?[공영일이삼사오육칠팔구0-9]){7,8}|(010|011|016|017|018|019|02)[[:space:].-]?([0-9]{3,4}[[:space:].-]?)?([공영일이삼사오육칠팔구][[:space:].-]?){3,4}([[:space:].-]?[공영일이삼사오육칠팔구0-9]){0,4}', '[가림]', 'g')
$$;

create or replace function public.social_mask_personal(p_text text)
returns text
language sql
immutable
as $$
  select regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(translate(coalesce(p_text, ''), '０１２３４５６７８９ＡＢＣＤＥＦＧＨＩＪＫＬＭＮＯＰＱＲＳＴＵＶＷＸＹＺａｂｃｄｅｆｇｈｉｊｋｌｍｎｏｐｑｒｓｔｕｖｗｘｙｚ＠．－＿＋（）］：⓪①②③④⑤⑥⑦⑧⑨　', '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz@.-_+()]:0123456789 '), '([0-9])[\u2010-\u2015\u2212]([0-9])', '\1-\2', 'g'),
      '(비밀번호|패스워드|비번|암호|password)\s*(는|은|이|가|:|=)\s*["']?[A-Za-z0-9!@#$%^&*._~+-]{6,}', '\1 [가림]', 'gi'),
      '(인증번호|인증\s*코드|otp)\s*(는|은|이|가|:|=)?\s*[0-9]{4,8}', '\1 [가림]', 'gi'),
      '(여권\s*번호|운전면허\s*번호|면허\s*번호|학번|사번)\s*(는|은|이|가|:|=)?\s*[A-Za-z0-9-]{6,}', '\1 [가림]', 'gi'),
      'Bearer\s+[^[:space:]]+', 'Bearer [가림]', 'gi'),
      'eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}', '[가림]', 'g'),
      '(sb_secret|ghp|github_pat)_[A-Za-z0-9_-]{8,}|sk-[A-Za-z0-9_-]{16,}', '[가림]', 'g'),
      '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}', '[가림]', 'gi'),
      '[\x01-\x08\x0B\x0C\x0E-\x1F\x7F]', '', 'g'),
      '[\u00AD\u061C\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]', '', 'g'),
      'https?://open\.kakao\.com[^\s]*', '[가림]', 'gi'),
      '[0-9]{6}\s*[-/_·•:]\s*[1-4][0-9]{6}', '[가림]', 'g'),
      '[0-9]{6}[1-4][0-9]{6}', '[가림]', 'g'),
      '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}', '[가림]', 'g'),
      '[A-Za-z0-9._%+-]+\s*(골뱅이|@|\(at\)|\[at\]|\{at\})\s*[A-Za-z0-9.-]+\s*(닷|점|\.|\(dot\)|\[dot\]|\{dot\})\s*(com|net|kr|org|io|me)', '[가림]', 'gi'),
      '[A-Za-z0-9._%+-]+\s+at\s+[A-Za-z0-9-]+\s+dot\s+(com|net|kr|org|io|me)', '[가림]', 'gi'),
      '[0-9]{4}[-. /_·•:;,~|][0-9]{4}[-. /_·•:;,~|][0-9]{4}[-. /_·•:;,~|][0-9]{4}', '[가림]', 'g'),
      '\(\+82\)\s*1[016789][-. /_·•:;,~|]?[0-9]{3,4}[-. /_·•:;,~|]?[0-9]{4}', '[가림]', 'g'),
      '\(?0[0-9]{1,2}\)\s*[0-9]{3,4}[-. /_·•:;,~|]?[0-9]{4}', '[가림]', 'g'),
      '(\+82|0082)[-. /_·•:;,~|]?1[016789][-. /_·•:;,~|]?[0-9]{3,4}[-. /_·•:;,~|]?[0-9]{4}', '[가림]', 'g'),
      '01[016789][-. /_·•:;,~|]?[0-9]{3,4}[-. /_·•:;,~|]?[0-9]{4}', '[가림]', 'g'),
      '(02|0[3-9][0-9])[-. /_·•:;,~|][0-9]{3,4}[-. /_·•:;,~|][0-9]{4}', '[가림]', 'g'),
      '[0-9]{2,6}-[0-9]{2,6}-[0-9]{4,}(-[0-9]{2,6})*', '[가림]', 'g'),
      '([공영일이삼사오육칠팔구][[:space:].-]?){10}[공영일이삼사오육칠팔구]|(공|영)[[:space:].-]?일[[:space:].-]?(공|영|일|육|칠|팔|구)([[:space:].-]?[공영일이삼사오육칠팔구0-9]){7,8}|(공|영)[[:space:].-]?이([[:space:].-]?[공영일이삼사오육칠팔구0-9]){7,8}|(010|011|016|017|018|019|02)[[:space:].-]?([0-9]{3,4}[[:space:].-]?)?([공영일이삼사오육칠팔구][[:space:].-]?){3,4}([[:space:].-]?[공영일이삼사오육칠팔구0-9]){0,4}', '[가림]', 'g')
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

create or replace function public.sceneup_mask_ai_text(p_text text)
returns text
language sql
immutable
as $$
  select regexp_replace(regexp_replace(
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
    regexp_replace(
    regexp_replace(
    regexp_replace(
    regexp_replace(
    regexp_replace(translate(coalesce(p_text, ''), '０１２３４５６７８９ＡＢＣＤＥＦＧＨＩＪＫＬＭＮＯＰＱＲＳＴＵＶＷＸＹＺａｂｃｄｅｆｇｈｉｊｋｌｍｎｏｐｑｒｓｔｕｖｗｘｙｚ＠．－＿＋（）］：⓪①②③④⑤⑥⑦⑧⑨　', '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz@.-_+()]:0123456789 '), '([0-9])[\u2010-\u2015\u2212]([0-9])', '\1-\2', 'g'),
      '[\x01-\x08\x0B\x0C\x0E-\x1F\x7F\u00AD\u061C\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]', '', 'g'),
      '(비밀번호|패스워드|비번|암호|password|인증번호|인증\s*코드|otp)\s*(는|은|이|가|:|=)?\s*\S+', '\1 [가림]', 'gi'),
      '(여권\s*번호|운전면허\s*번호|면허\s*번호|주민등록\s*번호|주민\s*번호|계좌\s*번호|카드\s*번호|학번|사번)\s*(는|은|이|가|:|=)?\s*\S+', '\1 [가림]', 'gi'),
      'Bearer\s+\S+', 'Bearer [가림]', 'gi'),
      '[A-Za-z0-9_-]{32,}', '[가림]', 'g'),
      '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}', '[가림]', 'gi'),
      '(\d{1,3}\.){3}\d{1,3}', '[가림]', 'g'),
      '(19|20)\d{2}년생', '[가림]년생', 'g'),
      '(^|[^0-9])\d{2}년생', '\1[가림]년생', 'g'),
      '(카카오톡|카톡|인스타그램|인스타|instagram|insta)\s*(아이디|id|계정)?\s*(는|은|이|가|:|=|@)?\s*@?[A-Za-z0-9._]{3,30}', '\1 [가림]', 'gi'),
      '\d{6}\s*[-/_·•:]\s*[1-4]\d{6}', '[가림]', 'g'),
      '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}', '[가림]', 'g'),
      '[A-Za-z0-9._%+-]+\s*(골뱅이|@|\(at\)|\[at\]|\{at\})\s*[A-Za-z0-9.-]+\s*(닷|점|\.|\(dot\)|\[dot\]|\{dot\})\s*(com|net|kr|org|io|me)', '[가림]', 'gi'),
      '[A-Za-z0-9._%+-]+\s+at\s+[A-Za-z0-9-]+\s+dot\s+(com|net|kr|org|io|me)', '[가림]', 'gi'),
      '(^|\s)@[A-Za-z0-9._]{3,30}', '\1[가림]', 'g'),
      'open\.kakao\.com/\S+', '[가림]', 'gi'),
      '(https?://[^\s?]+)\?[^\s]*', '\1?[가림]', 'g'),
      '(https?://[^\s#]+)#[^\s]*=[^\s]*', '\1#[가림]', 'g'),
      '(\(\+82\)\s*1[016789][-. /_·•:;,~|]?\d{3,4}[-. /_·•:;,~|]?\d{4}|\(?0\d{1,2}\)\s*\d{3,4}[-. /_·•:;,~|]?\d{4})', '[가림]', 'g'),
      '(\+82|0082)[-. /_·•:;,~|]?1[016789][-. /_·•:;,~|]?\d{3,4}[-. /_·•:;,~|]?\d{4}', '[가림]', 'g'),
      '(01[016789]|02|0[3-9]\d)[-. /_·•:;,~|]?\d{3,4}[-. /_·•:;,~|]?\d{4}', '[가림]', 'g'),
      '(19\d{2}|200\d|201[0-5])\s*[-./]\s*(0?[1-9]|1[0-2])\s*[-./]\s*(0?[1-9]|[12]\d|3[01])', '[가림]', 'g'),
      '(19\d{2}|200\d|201[0-5])년\s*\d{1,2}월\s*\d{1,2}일', '[가림]', 'g'),
      '(생일|생년월일)\s*(은|는|이|가|:|=)?\s*\d{1,2}월\s*\d{1,2}일', '\1 [가림]', 'g'),
      '(생일|생년월일)\s*(은|는|이|가|:|=)?\s*\d{1,2}[-./]\d{1,2}', '\1 [가림]', 'g'),
      '\d{4}[-. /_·•:;,~|]\d{4}[-. /_·•:;,~|]\d{4}[-. /_·•:;,~|]\d{4}', '[가림]', 'g'),
      '(\d{3,6}-\d{2,6}-\d{2,6}|\d{2,6}-\d{3,6}-\d{2,6}|\d{2,6}-\d{2,6}-\d{3,6})(-\d{2,6})*', '[가림]', 'g'),
      '[가-힣]+(로|길)\s*\d+(-\d+)?', '[가림]', 'g'),
      '\d+동\s*\d+호', '[가림]', 'g'),
      '(내 이름은|제 이름은|이름은|이름이)\s*[가-힣]{2,4}', '\1 [가림]', 'g'),
      '(저는|나는|전)\s*[가-힣]{2,4}(입니다|이에요|예요|이야|야)([\s,.!?]|$)', '\1 [가림]\2\3', 'g'),
      '(저는|나는|전)\s*[가-힣]{2,4}(라고|이라)\s*(해요|합니다|불러)', '\1 [가림]\2 \3', 'g'),
      '[가-힣A-Za-z0-9]+(초등학교|중학교|고등학교)\s*\d학년(\s*\d반)?', '[가림]', 'g'),
      '등록된 이름은\s*\S+', '등록된 이름은 [가림]', 'g'),
      '\d{6,}', '[가림]', 'g'),
      '([공영일이삼사오육칠팔구][[:space:].-]?){10}[공영일이삼사오육칠팔구]|(공|영)[[:space:].-]?일[[:space:].-]?(공|영|일|육|칠|팔|구)([[:space:].-]?[공영일이삼사오육칠팔구0-9]){7,8}|(공|영)[[:space:].-]?이([[:space:].-]?[공영일이삼사오육칠팔구0-9]){7,8}|(010|011|016|017|018|019|02)[[:space:].-]?([0-9]{3,4}[[:space:].-]?)?([공영일이삼사오육칠팔구][[:space:].-]?){3,4}([[:space:].-]?[공영일이삼사오육칠팔구0-9]){0,4}', '[가림]', 'g')
$$;
