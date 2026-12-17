-- 씬업 보안 2026-12-17: 영문·한자 숫자로 풀어 쓴 전화번호 마스킹 (서버 측)
-- 전화번호를 영문(zero one zero…)·한자(零一零…) 숫자로 풀어 쓰거나
-- 010 뒤만 영문으로 섞어 쓰면 표시 마스킹·제출 전 경고·최근 검색어
-- 저장 차단·AI 질문 수집 마스킹을 빠져나갔습니다. 숫자 세는 문장은
-- 그대로 둡니다.
-- 클라이언트(js/app.js communityCleanText·communityHasPersonalPattern·
-- isSensitiveSearchKeyword, js/supabase-client.js maskPersonal)에는
-- 같은 기준을 이미 넣었습니다.
-- 실행 순서: schema-security-20261217-ip-gps-mask.sql
-- 실행 뒤에 이 파일을 실행하세요(먼저 실행하면 앞 파일이 덮어씁니다).
-- Supabase SQL Editor에서 실행해야 적용됩니다(미실행 시 클라이언트
-- 표시 마스킹만 동작).

create or replace function public.community_mask_personal(p_text text)
returns text
language sql
immutable
as $$
  select regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace((regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(translate(translate(coalesce(p_text, ''), '𝟎𝟏𝟐𝟑𝟒𝟓𝟔𝟕𝟖𝟗𝟘𝟙𝟚𝟛𝟜𝟝𝟞𝟟𝟠𝟡𝟢𝟣𝟤𝟥𝟦𝟧𝟨𝟩𝟪𝟫𝟬𝟭𝟮𝟯𝟰𝟱𝟲𝟳𝟴𝟵𝟶𝟷𝟸𝟹𝟺𝟻𝟼𝟽𝟾𝟿🯰🯱🯲🯳🯴🯵🯶🯷🯸🯹٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹०१२३४५६७८९০১২৩৪৫৬৭৮৯੦੧੨੩੪੫੬੭੮੯૦૧૨૩૪૫૬૭૮૯୦୧୨୩୪୫୬୭୮୯௦௧௨௩௪௫௬௭௮௯౦౧౨౩౪౫౬౭౮౯೦೧೨೩೪೫೬೭೮೯൦൧൨൩൪൫൬൭൮൯๐๑๒๓๔๕๖๗๘๙໐໑໒໓໔໕໖໗໘໙༠༡༢༣༤༥༦༧༨༩၀၁၂၃၄၅၆၇၈၉០១២៣៤៥៦៧៨៩᠐᠑᠒᠓᠔᠕᠖᠗᠘᠙꤀꤁꤂꤃꤄꤅꤆꤇꤈꤉꧐꧑꧒꧓꧔꧕꧖꧗꧘꧙꧰꧱꧲꧳꧴꧵꧶꧷꧸꧹꩐꩑꩒꩓꩔꩕꩖꩗꩘꩙꯰꯱꯲꯳꯴꯵꯶꯷꯸꯹𝐀𝐁𝐂𝐃𝐄𝐅𝐆𝐇𝐈𝐉𝐊𝐋𝐌𝐍𝐎𝐏𝐐𝐑𝐒𝐓𝐔𝐕𝐖𝐗𝐘𝐙𝐚𝐛𝐜𝐝𝐞𝐟𝐠𝐡𝐢𝐣𝐤𝐥𝐦𝐧𝐨𝐩𝐪𝐫𝐬𝐭𝐮𝐯𝐰𝐱𝐲𝐳𝐴𝐵𝐶𝐷𝐸𝐹𝐺𝐻𝐼𝐽𝐾𝐿𝑀𝑁𝑂𝑃𝑄𝑅𝑆𝑇𝑈𝑉𝑊𝑋𝑌𝑍𝑎𝑏𝑐𝑑𝑒𝑓𝑔𝑕𝑖𝑗𝑘𝑙𝑚𝑛𝑜𝑝𝑞𝑟𝑠𝑡𝑢𝑣𝑤𝑥𝑦𝑧𝑨𝑩𝑪𝑫𝑬𝑭𝑮𝑯𝑰𝑱𝑲𝑳𝑴𝑵𝑶𝑷𝑸𝑹𝑺𝑻𝑼𝑽𝑾𝑿𝒀𝒁𝒂𝒃𝒄𝒅𝒆𝒇𝒈𝒉𝒊𝒋𝒌𝒍𝒎𝒏𝒐𝒑𝒒𝒓𝒔𝒕𝒖𝒗𝒘𝒙𝒚𝒛𝒜𝒝𝒞𝒟𝒠𝒡𝒢𝒣𝒤𝒥𝒦𝒧𝒨𝒩𝒪𝒫𝒬𝒭𝒮𝒯𝒰𝒱𝒲𝒳𝒴𝒵𝒶𝒷𝒸𝒹𝒺𝒻𝒼𝒽𝒾𝒿𝓀𝓁𝓂𝓃𝓄𝓅𝓆𝓇𝓈𝓉𝓊𝓋𝓌𝓍𝓎𝓏𝓐𝓑𝓒𝓓𝓔𝓕𝓖𝓗𝓘𝓙𝓚𝓛𝓜𝓝𝓞𝓟𝓠𝓡𝓢𝓣𝓤𝓥𝓦𝓧𝓨𝓩𝓪𝓫𝓬𝓭𝓮𝓯𝓰𝓱𝓲𝓳𝓴𝓵𝓶𝓷𝓸𝓹𝓺𝓻𝓼𝓽𝓾𝓿𝔀𝔁𝔂𝔃𝔄𝔅𝔆𝔇𝔈𝔉𝔊𝔋𝔌𝔍𝔎𝔏𝔐𝔑𝔒𝔓𝔔𝔕𝔖𝔗𝔘𝔙𝔚𝔛𝔜𝔝𝔞𝔟𝔠𝔡𝔢𝔣𝔤𝔥𝔦𝔧𝔨𝔩𝔪𝔫𝔬𝔭𝔮𝔯𝔰𝔱𝔲𝔳𝔴𝔵𝔶𝔷𝔸𝔹𝔺𝔻𝔼𝔽𝔾𝔿𝕀𝕁𝕂𝕃𝕄𝕅𝕆𝕇𝕈𝕉𝕊𝕋𝕌𝕍𝕎𝕏𝕐𝕑𝕒𝕓𝕔𝕕𝕖𝕗𝕘𝕙𝕚𝕛𝕜𝕝𝕞𝕟𝕠𝕡𝕢𝕣𝕤𝕥𝕦𝕧𝕨𝕩𝕪𝕫𝕬𝕭𝕮𝕯𝕰𝕱𝕲𝕳𝕴𝕵𝕶𝕷𝕸𝕹𝕺𝕻𝕼𝕽𝕾𝕿𝖀𝖁𝖂𝖃𝖄𝖅𝖆𝖇𝖈𝖉𝖊𝖋𝖌𝖍𝖎𝖏𝖐𝖑𝖒𝖓𝖔𝖕𝖖𝖗𝖘𝖙𝖚𝖛𝖜𝖝𝖞𝖟𝖠𝖡𝖢𝖣𝖤𝖥𝖦𝖧𝖨𝖩𝖪𝖫𝖬𝖭𝖮𝖯𝖰𝖱𝖲𝖳𝖴𝖵𝖶𝖷𝖸𝖹𝖺𝖻𝖼𝖽𝖾𝖿𝗀𝗁𝗂𝗃𝗄𝗅𝗆𝗇𝗈𝗉𝗊𝗋𝗌𝗍𝗎𝗏𝗐𝗑𝗒𝗓𝗔𝗕𝗖𝗗𝗘𝗙𝗚𝗛𝗜𝗝𝗞𝗟𝗠𝗡𝗢𝗣𝗤𝗥𝗦𝗧𝗨𝗩𝗪𝗫𝗬𝗭𝗮𝗯𝗰𝗱𝗲𝗳𝗴𝗵𝗶𝗷𝗸𝗹𝗺𝗻𝗼𝗽𝗾𝗿𝘀𝘁𝘂𝘃𝘄𝘅𝘆𝘇𝘈𝘉𝘊𝘋𝘌𝘍𝘎𝘏𝘐𝘑𝘒𝘓𝘔𝘕𝘖𝘗𝘘𝘙𝘚𝘛𝘜𝘝𝘞𝘟𝘠𝘡𝘢𝘣𝘤𝘥𝘦𝘧𝘨𝘩𝘪𝘫𝘬𝘭𝘮𝘯𝘰𝘱𝘲𝘳𝘴𝘵𝘶𝘷𝘸𝘹𝘺𝘻𝘼𝘽𝘾𝘿𝙀𝙁𝙂𝙃𝙄𝙅𝙆𝙇𝙈𝙉𝙊𝙋𝙌𝙍𝙎𝙏𝙐𝙑𝙒𝙓𝙔𝙕𝙖𝙗𝙘𝙙𝙚𝙛𝙜𝙝𝙞𝙟𝙠𝙡𝙢𝙣𝙤𝙥𝙦𝙧𝙨𝙩𝙪𝙫𝙬𝙭𝙮𝙯𝙰𝙱𝙲𝙳𝙴𝙵𝙶𝙷𝙸𝙹𝙺𝙻𝙼𝙽𝙾𝙿𝚀𝚁𝚂𝚃𝚄𝚅𝚆𝚇𝚈𝚉𝚊𝚋𝚌𝚍𝚎𝚏𝚐𝚑𝚒𝚓𝚔𝚕𝚖𝚗𝚘𝚙𝚚𝚛𝚜𝚝𝚞𝚟𝚠𝚡𝚢𝚣ⒶⒷⒸⒹⒺⒻⒼⒽⒾⒿⓀⓁⓂⓃⓄⓅⓆⓇⓈⓉⓊⓋⓌⓍⓎⓏⓐⓑⓒⓓⓔⓕⓖⓗⓘⓙⓚⓛⓜⓝⓞⓟⓠⓡⓢⓣⓤⓥⓦⓧⓨⓩ⒜⒝⒞⒟⒠⒡⒢⒣⒤⒥⒦⒧⒨⒩⒪⒫⒬⒭⒮⒯⒰⒱⒲⒳⒴⒵₀₁₂₃₄₅₆₇₈₉⓵⓶⓷⓸⓹⓺⓻⓼⓽❶❷❸❹❺❻❼❽❾➊➋➌➍➎➏➐➑➒⑴⑵⑶⑷⑸⑹⑺⑻⑼⁰¹²³⁴⁵⁶⁷⁸⁹﹫﹒', '0123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyz01234567891234567891234567891234567891234567890123456789@.'), '０１２３４５６７８９ＡＢＣＤＥＦＧＨＩＪＫＬＭＮＯＰＱＲＳＴＵＶＷＸＹＺａｂｃｄｅｆｇｈｉｊｋｌｍｎｏｐｑｒｓｔｕｖｗｘｙｚ＠．－＿＋（）］：⓪①②③④⑤⑥⑦⑧⑨　', '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz@.-_+()]:0123456789 '), '([0-9A-Za-z#*])[\uFE00-\uFE0F\u20D0-\u20F0]+', '\1', 'g'), '([A-Za-z0-9])[\u0300-\u036F]+', '\1', 'g'), '([0-9])[\u2010-\u2015\u2212]([0-9])', '\1-\2', 'g'),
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
      '[0-9]{6}(\s*[-._/·•:]\s*|\s+)[0-9]{7}', '[가림]', 'g'),
      '[0-9]{13}', '[가림]', 'g'),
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
      '([공영일이삼사오육칠팔구][[:space:].-]?){10}[공영일이삼사오육칠팔구]|(공|영)[[:space:].-]?일[[:space:].-]?(공|영|일|육|칠|팔|구)([[:space:].-]?[공영일이삼사오육칠팔구0-9]){7,8}|(공|영)[[:space:].-]?이([[:space:].-]?[공영일이삼사오육칠팔구0-9]){7,8}|(010|011|016|017|018|019|02)[[:space:].-]?([0-9]{3,4}[[:space:].-]?)?([공영일이삼사오육칠팔구][[:space:].-]?){3,4}([[:space:].-]?[공영일이삼사오육칠팔구0-9]){0,4}', '[가림]', 'g')), '(^|[^0-9])(0[-[:space:]★☆#*+=.]?1[-[:space:]★☆#*+=.]?[016789]|01[016789]|0[-[:space:]★☆#*+=.]?2|0[-[:space:]★☆#*+=.]?[3-9][-[:space:]★☆#*+=.]?[0-9])([-[:space:]★☆#*+=./_·•:;,~|]?[0-9]){7,8}', '\1[가림]', 'g'), '[0-9]{4}[-. /_·•:;,~|★☆#*+=][0-9]{4}[-. /_·•:;,~|★☆#*+=][0-9]{4}[-. /_·•:;,~|★☆#*+=][0-9]{4}', '[가림]', 'g'), '((인스타그램|인스타|instagram)[[:space:]]*(아이디|id|계정)?[[:space:]]*(는|은|이|가|:|=|@)?[[:space:]]*@?)[A-Za-z0-9][A-Za-z0-9._]{2,29}', '\1[가림]', 'gi'), '(^|[[:space:]])@[A-Za-z0-9._]{3,30}', '\1[가림]', 'g'), '[0-9]{2,3}[가나다라마거너더러머버서어저고노도로모보소오조구누두루무부수우주아바사자배하허호] ?[0-9]{4}', '[가림]', 'g'), '((텔레그램|telegram|디스코드|discord)[[:space:]]*(아이디|id|계정)?[[:space:]]*(는|은|이|가|:|=|@)?[[:space:]]*@?)[A-Za-z0-9][A-Za-z0-9._]{2,29}', '\1[가림]', 'gi'), '((라인|line)[[:space:]]*(아이디|id|계정)[[:space:]]*(는|은|이|가|:|=|@)?[[:space:]]*@?)[A-Za-z0-9._]{3,30}', '\1[가림]', 'gi'), '(^|[^A-Za-z0-9.-])(https?://)?(t\.me|telegram\.me|discord\.gg|discord\.com/invite|line\.me|wa\.me|chat\.whatsapp\.com)/[^[:space:]]*', '\1[가림]', 'gi'), '(^|[^A-Za-z0-9.-])(https?://)?(open|pf)\.kakao\.com/[^[:space:]]*', '\1[가림]', 'gi'), '((네이버[[:space:]]*밴드|밴드|band)[[:space:]]*(아이디|id|계정)[[:space:]]*(는|은|이|가|:|=|@)?[[:space:]]*@?)[A-Za-z0-9._]{3,30}', '\1[가림]', 'gi'), '(^|[^A-Za-z0-9.-])(https?://)?band\.us/[^[:space:]]*', '\1[가림]', 'gi'), '((트위터|틱톡|유튜브|페이스북|스레드)[[:space:]]*(아이디|id|계정|채널)?[[:space:]]*(는|은|이|가|:|=|@)?[[:space:]]*@?)[A-Za-z0-9][A-Za-z0-9._]{2,29}', '\1[가림]', 'gi'), '(^|[^A-Za-z])((twitter|tiktok|youtube|facebook|threads|[Xx])[[:space:]]*(아이디|id|계정|채널)[[:space:]]*(는|은|이|가|:|=|@)?[[:space:]]*@?)[A-Za-z0-9][A-Za-z0-9._]{2,29}', '\1\2[가림]', 'gi'), '(^|[^A-Za-z0-9.-])(https?://)?(www\.)?(instagram|facebook)\.com/[A-Za-z0-9][A-Za-z0-9._-]{2,29}([^A-Za-z0-9._/?-]|$)', '\1[가림]\5', 'gi'), '(^|[^A-Za-z0-9.-])(https?://)?(www\.)?(facebook\.com/profile\.php\?id=[0-9]+|(x|twitter)\.com/[A-Za-z0-9][A-Za-z0-9._-]{2,29}|tiktok\.com/@?[A-Za-z0-9][A-Za-z0-9._-]{2,29}|(vm|vt)\.tiktok\.com/[A-Za-z0-9]{4,}|youtube\.com/(@|c/|channel/|user/)[A-Za-z0-9][A-Za-z0-9._-]{2,29}|threads\.net/@?[A-Za-z0-9][A-Za-z0-9._-]{2,29})', '\1[가림]', 'gi'), '[가-힣A-Za-z0-9]+(아파트|빌라|오피스텔|맨션)[[:space:]]*[0-9]+동[[:space:]]*[0-9]+호|[0-9]+동[[:space:]]*[0-9]+호|([가-힣A-Za-z0-9]+)?(아파트|빌라|오피스텔|맨션)[[:space:]]*[0-9]+호', '[가림]', 'g'), '((생년월일|생일)[[:space:]]*(은|는|이|가|:|=)?[[:space:]]*)([0-9]{4}[[:space:]]*[-./년][[:space:]]*[0-9]{1,2}[[:space:]]*[-./월][[:space:]]*[0-9]{1,2}일?|[0-9]{2}년[[:space:]]*[0-9]{1,2}월[[:space:]]*[0-9]{1,2}일|[0-9]{6}|[0-9]{1,2}월[[:space:]]*[0-9]{1,2}일)', '\1[가림]', 'g'), '((계좌[[:space:]]*번호|입금[[:space:]]*계좌|계좌|카드[[:space:]]*번호)[[:space:]]*(는|은|이|가|:|=)?[[:space:]]*)[0-9][0-9-]{8,}[0-9]', '\1[가림]', 'g'), '((국민|신한|우리|하나|농협|기업|카카오|토스|케이|새마을|우체국|부산|대구|광주|전북|경남|제주|수협|신협|산업)(은행|뱅크)[[:space:]]*(계좌[[:space:]]*)?(는|은|이|가|:|=)?[[:space:]]*)[0-9][0-9-]{8,}[0-9]', '\1[가림]', 'g'), '((cvc|cvv|보안[[:space:]]*코드)[[:space:]]*(는|은|이|가|:|=)?[[:space:]]*)[0-9]{3,4}', '\1[가림]', 'gi'), '((카드[[:space:]]*)?유효기간[[:space:]]*(은|는|이|가|:|=)?[[:space:]]*)(0?[1-9]|1[0-2])[[:space:]]*/[[:space:]]*(2[5-9]|3[0-9])', '\1[가림]', 'g'),
      '(^|[^A-Za-z0-9.-])(https?://)?(www\.|m\.)?(blog\.naver\.com/[^[:space:]?]*\?[^[:space:]]*blogId=[A-Za-z0-9][A-Za-z0-9._-]{2,29}|blog\.naver\.com/[A-Za-z0-9][A-Za-z0-9._-]{2,29}|github\.com/[A-Za-z0-9][A-Za-z0-9-]{0,38}|linktr\.ee/[A-Za-z0-9][A-Za-z0-9._-]{2,29}|velog\.io/@[A-Za-z0-9][A-Za-z0-9._-]{2,29}|brunch\.co\.kr/@[A-Za-z0-9][A-Za-z0-9._-]{2,29}|[A-Za-z0-9][A-Za-z0-9-]{2,29}\.tistory\.com)', '\1[가림]', 'gi'),
      '((네이버|깃허브|구글|블로그)[[:space:]]*(블로그[[:space:]]*)?(아이디|id|계정|주소)[[:space:]]*(는|은|이|가|:|=|@)?[[:space:]]*@?)[A-Za-z0-9][A-Za-z0-9._-]{2,29}', '\1[가림]', 'gi'),
      '(^|[^A-Za-z])((naver|github|google)[[:space:]]*(아이디|id|계정)[[:space:]]*(는|은|이|가|:|=|@)?[[:space:]]*@?)[A-Za-z0-9][A-Za-z0-9._-]{2,29}', '\1\2[가림]', 'gi'),
      '((예매[[:space:]]*번호|티켓[[:space:]]*번호|주문[[:space:]]*번호|운송장[[:space:]]*번호|송장[[:space:]]*번호|접수[[:space:]]*번호|신청[[:space:]]*번호|기프티콘[[:space:]]*(번호|코드)|상품권[[:space:]]*(번호|코드)|쿠폰[[:space:]]*(번호|코드))[[:space:]]*(는|은|이|가|:|=)?[[:space:]]*)[A-Za-z0-9][A-Za-z0-9-]{5,}', '\1[가림]', 'g'),
      '((공동[[:space:]]*현관|도어락)[[:space:]]*(는|은|:|=)?[[:space:]]*)[0-9]{4,8}', '\1[가림]', 'g'),
      '((비밀번호|비번|암호)[[:space:]]*(는|은|이|가|:|=)?[[:space:]]*)[0-9]{4,8}', '\1[가림]', 'g'),
      '((^|[[:space:]?&#])(access_token|refresh_token|provider_token|provider_refresh_token|token_hash|api_key|apikey|verification_code|token|secret|session|auth|code|key)=)[A-Za-z0-9._~%+-]{8,}', '\1[가림]', 'gi'),
      '((초대[[:space:]]*코드|추천인[[:space:]]*코드)[[:space:]]*(는|은|이|가|:|=)?[[:space:]]*)[A-Za-z0-9][A-Za-z0-9-]{5,}', '\1[가림]', 'g'),
      '(^|[^A-Za-z0-9.-])(https?://)?(qr\.kakaopay\.com/[A-Za-z0-9_-]+|toss\.me/[A-Za-z0-9_-]+|([A-Za-z0-9-]+\.)?zoom\.us/j/[0-9]+(\?[^[:space:]]*)?|meet\.google\.com/[a-z]{3}-[a-z]{4}-[a-z]{3})', '\1[가림]', 'gi'),
      '(((줌|zoom|회의)[[:space:]]*(아이디|id))[[:space:]]*(는|은|이|가|:|=)?[[:space:]]*)[0-9]{3}[- ]?[0-9]{3,4}[- ]?[0-9]{4}', '\1[가림]', 'gi'),
      '(^|[^0-9.])([0-9]{1,3}\.){3}[0-9]{1,3}', '\1[가림]', 'g'),
      '-?[0-9]{1,3}\.[0-9]{4,}[[:space:]]*,[[:space:]]*-?[0-9]{1,3}\.[0-9]{4,}', '[가림]', 'g'),
      '((위도|경도)[[:space:]]*(는|은|이|가|:|=)?[[:space:]]*)-?[0-9]{1,3}\.[0-9]{3,}', '\1[가림]', 'g'),
      '(^|[^A-Za-z])(zero|oh)[[:space:]-]one[[:space:]-](zero|one|six|seven|eight|nine)([[:space:]-]?(zero|oh|one|two|three|four|five|six|seven|eight|nine|[0-9])){7,8}', '\1[가림]', 'gi'),
      '(^|[^0-9])01[016789][[:space:]-]?((zero|oh|one|two|three|four|five|six|seven|eight|nine)[[:space:]-]?){3,4}((zero|oh|one|two|three|four|five|six|seven|eight|nine|[0-9])[[:space:]-]?){0,4}', '\1[가림]', 'gi'),
      '零[[:space:].-]?一[[:space:].-]?[零一六七八九]([[:space:].-]?[零一二三四五六七八九0-9]){7,8}|([零一二三四五六七八九][[:space:].-]?){10}[零一二三四五六七八九]', '[가림]', 'g')
$$;

create or replace function public.group_mask_personal(p_text text)
returns text
language sql
immutable
as $$
  select regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace((regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(translate(translate(coalesce(p_text, ''), '𝟎𝟏𝟐𝟑𝟒𝟓𝟔𝟕𝟖𝟗𝟘𝟙𝟚𝟛𝟜𝟝𝟞𝟟𝟠𝟡𝟢𝟣𝟤𝟥𝟦𝟧𝟨𝟩𝟪𝟫𝟬𝟭𝟮𝟯𝟰𝟱𝟲𝟳𝟴𝟵𝟶𝟷𝟸𝟹𝟺𝟻𝟼𝟽𝟾𝟿🯰🯱🯲🯳🯴🯵🯶🯷🯸🯹٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹०१२३४५६७८९০১২৩৪৫৬৭৮৯੦੧੨੩੪੫੬੭੮੯૦૧૨૩૪૫૬૭૮૯୦୧୨୩୪୫୬୭୮୯௦௧௨௩௪௫௬௭௮௯౦౧౨౩౪౫౬౭౮౯೦೧೨೩೪೫೬೭೮೯൦൧൨൩൪൫൬൭൮൯๐๑๒๓๔๕๖๗๘๙໐໑໒໓໔໕໖໗໘໙༠༡༢༣༤༥༦༧༨༩၀၁၂၃၄၅၆၇၈၉០១២៣៤៥៦៧៨៩᠐᠑᠒᠓᠔᠕᠖᠗᠘᠙꤀꤁꤂꤃꤄꤅꤆꤇꤈꤉꧐꧑꧒꧓꧔꧕꧖꧗꧘꧙꧰꧱꧲꧳꧴꧵꧶꧷꧸꧹꩐꩑꩒꩓꩔꩕꩖꩗꩘꩙꯰꯱꯲꯳꯴꯵꯶꯷꯸꯹𝐀𝐁𝐂𝐃𝐄𝐅𝐆𝐇𝐈𝐉𝐊𝐋𝐌𝐍𝐎𝐏𝐐𝐑𝐒𝐓𝐔𝐕𝐖𝐗𝐘𝐙𝐚𝐛𝐜𝐝𝐞𝐟𝐠𝐡𝐢𝐣𝐤𝐥𝐦𝐧𝐨𝐩𝐪𝐫𝐬𝐭𝐮𝐯𝐰𝐱𝐲𝐳𝐴𝐵𝐶𝐷𝐸𝐹𝐺𝐻𝐼𝐽𝐾𝐿𝑀𝑁𝑂𝑃𝑄𝑅𝑆𝑇𝑈𝑉𝑊𝑋𝑌𝑍𝑎𝑏𝑐𝑑𝑒𝑓𝑔𝑕𝑖𝑗𝑘𝑙𝑚𝑛𝑜𝑝𝑞𝑟𝑠𝑡𝑢𝑣𝑤𝑥𝑦𝑧𝑨𝑩𝑪𝑫𝑬𝑭𝑮𝑯𝑰𝑱𝑲𝑳𝑴𝑵𝑶𝑷𝑸𝑹𝑺𝑻𝑼𝑽𝑾𝑿𝒀𝒁𝒂𝒃𝒄𝒅𝒆𝒇𝒈𝒉𝒊𝒋𝒌𝒍𝒎𝒏𝒐𝒑𝒒𝒓𝒔𝒕𝒖𝒗𝒘𝒙𝒚𝒛𝒜𝒝𝒞𝒟𝒠𝒡𝒢𝒣𝒤𝒥𝒦𝒧𝒨𝒩𝒪𝒫𝒬𝒭𝒮𝒯𝒰𝒱𝒲𝒳𝒴𝒵𝒶𝒷𝒸𝒹𝒺𝒻𝒼𝒽𝒾𝒿𝓀𝓁𝓂𝓃𝓄𝓅𝓆𝓇𝓈𝓉𝓊𝓋𝓌𝓍𝓎𝓏𝓐𝓑𝓒𝓓𝓔𝓕𝓖𝓗𝓘𝓙𝓚𝓛𝓜𝓝𝓞𝓟𝓠𝓡𝓢𝓣𝓤𝓥𝓦𝓧𝓨𝓩𝓪𝓫𝓬𝓭𝓮𝓯𝓰𝓱𝓲𝓳𝓴𝓵𝓶𝓷𝓸𝓹𝓺𝓻𝓼𝓽𝓾𝓿𝔀𝔁𝔂𝔃𝔄𝔅𝔆𝔇𝔈𝔉𝔊𝔋𝔌𝔍𝔎𝔏𝔐𝔑𝔒𝔓𝔔𝔕𝔖𝔗𝔘𝔙𝔚𝔛𝔜𝔝𝔞𝔟𝔠𝔡𝔢𝔣𝔤𝔥𝔦𝔧𝔨𝔩𝔪𝔫𝔬𝔭𝔮𝔯𝔰𝔱𝔲𝔳𝔴𝔵𝔶𝔷𝔸𝔹𝔺𝔻𝔼𝔽𝔾𝔿𝕀𝕁𝕂𝕃𝕄𝕅𝕆𝕇𝕈𝕉𝕊𝕋𝕌𝕍𝕎𝕏𝕐𝕑𝕒𝕓𝕔𝕕𝕖𝕗𝕘𝕙𝕚𝕛𝕜𝕝𝕞𝕟𝕠𝕡𝕢𝕣𝕤𝕥𝕦𝕧𝕨𝕩𝕪𝕫𝕬𝕭𝕮𝕯𝕰𝕱𝕲𝕳𝕴𝕵𝕶𝕷𝕸𝕹𝕺𝕻𝕼𝕽𝕾𝕿𝖀𝖁𝖂𝖃𝖄𝖅𝖆𝖇𝖈𝖉𝖊𝖋𝖌𝖍𝖎𝖏𝖐𝖑𝖒𝖓𝖔𝖕𝖖𝖗𝖘𝖙𝖚𝖛𝖜𝖝𝖞𝖟𝖠𝖡𝖢𝖣𝖤𝖥𝖦𝖧𝖨𝖩𝖪𝖫𝖬𝖭𝖮𝖯𝖰𝖱𝖲𝖳𝖴𝖵𝖶𝖷𝖸𝖹𝖺𝖻𝖼𝖽𝖾𝖿𝗀𝗁𝗂𝗃𝗄𝗅𝗆𝗇𝗈𝗉𝗊𝗋𝗌𝗍𝗎𝗏𝗐𝗑𝗒𝗓𝗔𝗕𝗖𝗗𝗘𝗙𝗚𝗛𝗜𝗝𝗞𝗟𝗠𝗡𝗢𝗣𝗤𝗥𝗦𝗧𝗨𝗩𝗪𝗫𝗬𝗭𝗮𝗯𝗰𝗱𝗲𝗳𝗴𝗵𝗶𝗷𝗸𝗹𝗺𝗻𝗼𝗽𝗾𝗿𝘀𝘁𝘂𝘃𝘄𝘅𝘆𝘇𝘈𝘉𝘊𝘋𝘌𝘍𝘎𝘏𝘐𝘑𝘒𝘓𝘔𝘕𝘖𝘗𝘘𝘙𝘚𝘛𝘜𝘝𝘞𝘟𝘠𝘡𝘢𝘣𝘤𝘥𝘦𝘧𝘨𝘩𝘪𝘫𝘬𝘭𝘮𝘯𝘰𝘱𝘲𝘳𝘴𝘵𝘶𝘷𝘸𝘹𝘺𝘻𝘼𝘽𝘾𝘿𝙀𝙁𝙂𝙃𝙄𝙅𝙆𝙇𝙈𝙉𝙊𝙋𝙌𝙍𝙎𝙏𝙐𝙑𝙒𝙓𝙔𝙕𝙖𝙗𝙘𝙙𝙚𝙛𝙜𝙝𝙞𝙟𝙠𝙡𝙢𝙣𝙤𝙥𝙦𝙧𝙨𝙩𝙪𝙫𝙬𝙭𝙮𝙯𝙰𝙱𝙲𝙳𝙴𝙵𝙶𝙷𝙸𝙹𝙺𝙻𝙼𝙽𝙾𝙿𝚀𝚁𝚂𝚃𝚄𝚅𝚆𝚇𝚈𝚉𝚊𝚋𝚌𝚍𝚎𝚏𝚐𝚑𝚒𝚓𝚔𝚕𝚖𝚗𝚘𝚙𝚚𝚛𝚜𝚝𝚞𝚟𝚠𝚡𝚢𝚣ⒶⒷⒸⒹⒺⒻⒼⒽⒾⒿⓀⓁⓂⓃⓄⓅⓆⓇⓈⓉⓊⓋⓌⓍⓎⓏⓐⓑⓒⓓⓔⓕⓖⓗⓘⓙⓚⓛⓜⓝⓞⓟⓠⓡⓢⓣⓤⓥⓦⓧⓨⓩ⒜⒝⒞⒟⒠⒡⒢⒣⒤⒥⒦⒧⒨⒩⒪⒫⒬⒭⒮⒯⒰⒱⒲⒳⒴⒵₀₁₂₃₄₅₆₇₈₉⓵⓶⓷⓸⓹⓺⓻⓼⓽❶❷❸❹❺❻❼❽❾➊➋➌➍➎➏➐➑➒⑴⑵⑶⑷⑸⑹⑺⑻⑼⁰¹²³⁴⁵⁶⁷⁸⁹﹫﹒', '0123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyz01234567891234567891234567891234567891234567890123456789@.'), '０１２３４５６７８９ＡＢＣＤＥＦＧＨＩＪＫＬＭＮＯＰＱＲＳＴＵＶＷＸＹＺａｂｃｄｅｆｇｈｉｊｋｌｍｎｏｐｑｒｓｔｕｖｗｘｙｚ＠．－＿＋（）］：⓪①②③④⑤⑥⑦⑧⑨　', '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz@.-_+()]:0123456789 '), '([0-9A-Za-z#*])[\uFE00-\uFE0F\u20D0-\u20F0]+', '\1', 'g'), '([A-Za-z0-9])[\u0300-\u036F]+', '\1', 'g'), '([0-9])[\u2010-\u2015\u2212]([0-9])', '\1-\2', 'g'),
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
      '[0-9]{6}(\s*[-._/·•:]\s*|\s+)[0-9]{7}', '[가림]', 'g'),
      '[0-9]{13}', '[가림]', 'g'),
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
      '([공영일이삼사오육칠팔구][[:space:].-]?){10}[공영일이삼사오육칠팔구]|(공|영)[[:space:].-]?일[[:space:].-]?(공|영|일|육|칠|팔|구)([[:space:].-]?[공영일이삼사오육칠팔구0-9]){7,8}|(공|영)[[:space:].-]?이([[:space:].-]?[공영일이삼사오육칠팔구0-9]){7,8}|(010|011|016|017|018|019|02)[[:space:].-]?([0-9]{3,4}[[:space:].-]?)?([공영일이삼사오육칠팔구][[:space:].-]?){3,4}([[:space:].-]?[공영일이삼사오육칠팔구0-9]){0,4}', '[가림]', 'g')), '(^|[^0-9])(0[-[:space:]★☆#*+=.]?1[-[:space:]★☆#*+=.]?[016789]|01[016789]|0[-[:space:]★☆#*+=.]?2|0[-[:space:]★☆#*+=.]?[3-9][-[:space:]★☆#*+=.]?[0-9])([-[:space:]★☆#*+=./_·•:;,~|]?[0-9]){7,8}', '\1[가림]', 'g'), '[0-9]{4}[-. /_·•:;,~|★☆#*+=][0-9]{4}[-. /_·•:;,~|★☆#*+=][0-9]{4}[-. /_·•:;,~|★☆#*+=][0-9]{4}', '[가림]', 'g'), '((인스타그램|인스타|instagram)[[:space:]]*(아이디|id|계정)?[[:space:]]*(는|은|이|가|:|=|@)?[[:space:]]*@?)[A-Za-z0-9][A-Za-z0-9._]{2,29}', '\1[가림]', 'gi'), '(^|[[:space:]])@[A-Za-z0-9._]{3,30}', '\1[가림]', 'g'), '[0-9]{2,3}[가나다라마거너더러머버서어저고노도로모보소오조구누두루무부수우주아바사자배하허호] ?[0-9]{4}', '[가림]', 'g'), '((텔레그램|telegram|디스코드|discord)[[:space:]]*(아이디|id|계정)?[[:space:]]*(는|은|이|가|:|=|@)?[[:space:]]*@?)[A-Za-z0-9][A-Za-z0-9._]{2,29}', '\1[가림]', 'gi'), '((라인|line)[[:space:]]*(아이디|id|계정)[[:space:]]*(는|은|이|가|:|=|@)?[[:space:]]*@?)[A-Za-z0-9._]{3,30}', '\1[가림]', 'gi'), '(^|[^A-Za-z0-9.-])(https?://)?(t\.me|telegram\.me|discord\.gg|discord\.com/invite|line\.me|wa\.me|chat\.whatsapp\.com)/[^[:space:]]*', '\1[가림]', 'gi'), '(^|[^A-Za-z0-9.-])(https?://)?(open|pf)\.kakao\.com/[^[:space:]]*', '\1[가림]', 'gi'), '((네이버[[:space:]]*밴드|밴드|band)[[:space:]]*(아이디|id|계정)[[:space:]]*(는|은|이|가|:|=|@)?[[:space:]]*@?)[A-Za-z0-9._]{3,30}', '\1[가림]', 'gi'), '(^|[^A-Za-z0-9.-])(https?://)?band\.us/[^[:space:]]*', '\1[가림]', 'gi'), '((트위터|틱톡|유튜브|페이스북|스레드)[[:space:]]*(아이디|id|계정|채널)?[[:space:]]*(는|은|이|가|:|=|@)?[[:space:]]*@?)[A-Za-z0-9][A-Za-z0-9._]{2,29}', '\1[가림]', 'gi'), '(^|[^A-Za-z])((twitter|tiktok|youtube|facebook|threads|[Xx])[[:space:]]*(아이디|id|계정|채널)[[:space:]]*(는|은|이|가|:|=|@)?[[:space:]]*@?)[A-Za-z0-9][A-Za-z0-9._]{2,29}', '\1\2[가림]', 'gi'), '(^|[^A-Za-z0-9.-])(https?://)?(www\.)?(instagram|facebook)\.com/[A-Za-z0-9][A-Za-z0-9._-]{2,29}([^A-Za-z0-9._/?-]|$)', '\1[가림]\5', 'gi'), '(^|[^A-Za-z0-9.-])(https?://)?(www\.)?(facebook\.com/profile\.php\?id=[0-9]+|(x|twitter)\.com/[A-Za-z0-9][A-Za-z0-9._-]{2,29}|tiktok\.com/@?[A-Za-z0-9][A-Za-z0-9._-]{2,29}|(vm|vt)\.tiktok\.com/[A-Za-z0-9]{4,}|youtube\.com/(@|c/|channel/|user/)[A-Za-z0-9][A-Za-z0-9._-]{2,29}|threads\.net/@?[A-Za-z0-9][A-Za-z0-9._-]{2,29})', '\1[가림]', 'gi'), '[가-힣A-Za-z0-9]+(아파트|빌라|오피스텔|맨션)[[:space:]]*[0-9]+동[[:space:]]*[0-9]+호|[0-9]+동[[:space:]]*[0-9]+호|([가-힣A-Za-z0-9]+)?(아파트|빌라|오피스텔|맨션)[[:space:]]*[0-9]+호', '[가림]', 'g'), '((생년월일|생일)[[:space:]]*(은|는|이|가|:|=)?[[:space:]]*)([0-9]{4}[[:space:]]*[-./년][[:space:]]*[0-9]{1,2}[[:space:]]*[-./월][[:space:]]*[0-9]{1,2}일?|[0-9]{2}년[[:space:]]*[0-9]{1,2}월[[:space:]]*[0-9]{1,2}일|[0-9]{6}|[0-9]{1,2}월[[:space:]]*[0-9]{1,2}일)', '\1[가림]', 'g'), '((계좌[[:space:]]*번호|입금[[:space:]]*계좌|계좌|카드[[:space:]]*번호)[[:space:]]*(는|은|이|가|:|=)?[[:space:]]*)[0-9][0-9-]{8,}[0-9]', '\1[가림]', 'g'), '((국민|신한|우리|하나|농협|기업|카카오|토스|케이|새마을|우체국|부산|대구|광주|전북|경남|제주|수협|신협|산업)(은행|뱅크)[[:space:]]*(계좌[[:space:]]*)?(는|은|이|가|:|=)?[[:space:]]*)[0-9][0-9-]{8,}[0-9]', '\1[가림]', 'g'), '((cvc|cvv|보안[[:space:]]*코드)[[:space:]]*(는|은|이|가|:|=)?[[:space:]]*)[0-9]{3,4}', '\1[가림]', 'gi'), '((카드[[:space:]]*)?유효기간[[:space:]]*(은|는|이|가|:|=)?[[:space:]]*)(0?[1-9]|1[0-2])[[:space:]]*/[[:space:]]*(2[5-9]|3[0-9])', '\1[가림]', 'g'),
      '(^|[^A-Za-z0-9.-])(https?://)?(www\.|m\.)?(blog\.naver\.com/[^[:space:]?]*\?[^[:space:]]*blogId=[A-Za-z0-9][A-Za-z0-9._-]{2,29}|blog\.naver\.com/[A-Za-z0-9][A-Za-z0-9._-]{2,29}|github\.com/[A-Za-z0-9][A-Za-z0-9-]{0,38}|linktr\.ee/[A-Za-z0-9][A-Za-z0-9._-]{2,29}|velog\.io/@[A-Za-z0-9][A-Za-z0-9._-]{2,29}|brunch\.co\.kr/@[A-Za-z0-9][A-Za-z0-9._-]{2,29}|[A-Za-z0-9][A-Za-z0-9-]{2,29}\.tistory\.com)', '\1[가림]', 'gi'),
      '((네이버|깃허브|구글|블로그)[[:space:]]*(블로그[[:space:]]*)?(아이디|id|계정|주소)[[:space:]]*(는|은|이|가|:|=|@)?[[:space:]]*@?)[A-Za-z0-9][A-Za-z0-9._-]{2,29}', '\1[가림]', 'gi'),
      '(^|[^A-Za-z])((naver|github|google)[[:space:]]*(아이디|id|계정)[[:space:]]*(는|은|이|가|:|=|@)?[[:space:]]*@?)[A-Za-z0-9][A-Za-z0-9._-]{2,29}', '\1\2[가림]', 'gi'),
      '((예매[[:space:]]*번호|티켓[[:space:]]*번호|주문[[:space:]]*번호|운송장[[:space:]]*번호|송장[[:space:]]*번호|접수[[:space:]]*번호|신청[[:space:]]*번호|기프티콘[[:space:]]*(번호|코드)|상품권[[:space:]]*(번호|코드)|쿠폰[[:space:]]*(번호|코드))[[:space:]]*(는|은|이|가|:|=)?[[:space:]]*)[A-Za-z0-9][A-Za-z0-9-]{5,}', '\1[가림]', 'g'),
      '((공동[[:space:]]*현관|도어락)[[:space:]]*(는|은|:|=)?[[:space:]]*)[0-9]{4,8}', '\1[가림]', 'g'),
      '((비밀번호|비번|암호)[[:space:]]*(는|은|이|가|:|=)?[[:space:]]*)[0-9]{4,8}', '\1[가림]', 'g'),
      '((^|[[:space:]?&#])(access_token|refresh_token|provider_token|provider_refresh_token|token_hash|api_key|apikey|verification_code|token|secret|session|auth|code|key)=)[A-Za-z0-9._~%+-]{8,}', '\1[가림]', 'gi'),
      '((초대[[:space:]]*코드|추천인[[:space:]]*코드)[[:space:]]*(는|은|이|가|:|=)?[[:space:]]*)[A-Za-z0-9][A-Za-z0-9-]{5,}', '\1[가림]', 'g'),
      '(^|[^A-Za-z0-9.-])(https?://)?(qr\.kakaopay\.com/[A-Za-z0-9_-]+|toss\.me/[A-Za-z0-9_-]+|([A-Za-z0-9-]+\.)?zoom\.us/j/[0-9]+(\?[^[:space:]]*)?|meet\.google\.com/[a-z]{3}-[a-z]{4}-[a-z]{3})', '\1[가림]', 'gi'),
      '(((줌|zoom|회의)[[:space:]]*(아이디|id))[[:space:]]*(는|은|이|가|:|=)?[[:space:]]*)[0-9]{3}[- ]?[0-9]{3,4}[- ]?[0-9]{4}', '\1[가림]', 'gi'),
      '(^|[^0-9.])([0-9]{1,3}\.){3}[0-9]{1,3}', '\1[가림]', 'g'),
      '-?[0-9]{1,3}\.[0-9]{4,}[[:space:]]*,[[:space:]]*-?[0-9]{1,3}\.[0-9]{4,}', '[가림]', 'g'),
      '((위도|경도)[[:space:]]*(는|은|이|가|:|=)?[[:space:]]*)-?[0-9]{1,3}\.[0-9]{3,}', '\1[가림]', 'g'),
      '(^|[^A-Za-z])(zero|oh)[[:space:]-]one[[:space:]-](zero|one|six|seven|eight|nine)([[:space:]-]?(zero|oh|one|two|three|four|five|six|seven|eight|nine|[0-9])){7,8}', '\1[가림]', 'gi'),
      '(^|[^0-9])01[016789][[:space:]-]?((zero|oh|one|two|three|four|five|six|seven|eight|nine)[[:space:]-]?){3,4}((zero|oh|one|two|three|four|five|six|seven|eight|nine|[0-9])[[:space:]-]?){0,4}', '\1[가림]', 'gi'),
      '零[[:space:].-]?一[[:space:].-]?[零一六七八九]([[:space:].-]?[零一二三四五六七八九0-9]){7,8}|([零一二三四五六七八九][[:space:].-]?){10}[零一二三四五六七八九]', '[가림]', 'g')
$$;

create or replace function public.comments_mask_personal(p_text text)
returns text
language sql
immutable
as $$
  select regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace((regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(translate(translate(coalesce(p_text, ''), '𝟎𝟏𝟐𝟑𝟒𝟓𝟔𝟕𝟖𝟗𝟘𝟙𝟚𝟛𝟜𝟝𝟞𝟟𝟠𝟡𝟢𝟣𝟤𝟥𝟦𝟧𝟨𝟩𝟪𝟫𝟬𝟭𝟮𝟯𝟰𝟱𝟲𝟳𝟴𝟵𝟶𝟷𝟸𝟹𝟺𝟻𝟼𝟽𝟾𝟿🯰🯱🯲🯳🯴🯵🯶🯷🯸🯹٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹०१२३४५६७८९০১২৩৪৫৬৭৮৯੦੧੨੩੪੫੬੭੮੯૦૧૨૩૪૫૬૭૮૯୦୧୨୩୪୫୬୭୮୯௦௧௨௩௪௫௬௭௮௯౦౧౨౩౪౫౬౭౮౯೦೧೨೩೪೫೬೭೮೯൦൧൨൩൪൫൬൭൮൯๐๑๒๓๔๕๖๗๘๙໐໑໒໓໔໕໖໗໘໙༠༡༢༣༤༥༦༧༨༩၀၁၂၃၄၅၆၇၈၉០១២៣៤៥៦៧៨៩᠐᠑᠒᠓᠔᠕᠖᠗᠘᠙꤀꤁꤂꤃꤄꤅꤆꤇꤈꤉꧐꧑꧒꧓꧔꧕꧖꧗꧘꧙꧰꧱꧲꧳꧴꧵꧶꧷꧸꧹꩐꩑꩒꩓꩔꩕꩖꩗꩘꩙꯰꯱꯲꯳꯴꯵꯶꯷꯸꯹𝐀𝐁𝐂𝐃𝐄𝐅𝐆𝐇𝐈𝐉𝐊𝐋𝐌𝐍𝐎𝐏𝐐𝐑𝐒𝐓𝐔𝐕𝐖𝐗𝐘𝐙𝐚𝐛𝐜𝐝𝐞𝐟𝐠𝐡𝐢𝐣𝐤𝐥𝐦𝐧𝐨𝐩𝐪𝐫𝐬𝐭𝐮𝐯𝐰𝐱𝐲𝐳𝐴𝐵𝐶𝐷𝐸𝐹𝐺𝐻𝐼𝐽𝐾𝐿𝑀𝑁𝑂𝑃𝑄𝑅𝑆𝑇𝑈𝑉𝑊𝑋𝑌𝑍𝑎𝑏𝑐𝑑𝑒𝑓𝑔𝑕𝑖𝑗𝑘𝑙𝑚𝑛𝑜𝑝𝑞𝑟𝑠𝑡𝑢𝑣𝑤𝑥𝑦𝑧𝑨𝑩𝑪𝑫𝑬𝑭𝑮𝑯𝑰𝑱𝑲𝑳𝑴𝑵𝑶𝑷𝑸𝑹𝑺𝑻𝑼𝑽𝑾𝑿𝒀𝒁𝒂𝒃𝒄𝒅𝒆𝒇𝒈𝒉𝒊𝒋𝒌𝒍𝒎𝒏𝒐𝒑𝒒𝒓𝒔𝒕𝒖𝒗𝒘𝒙𝒚𝒛𝒜𝒝𝒞𝒟𝒠𝒡𝒢𝒣𝒤𝒥𝒦𝒧𝒨𝒩𝒪𝒫𝒬𝒭𝒮𝒯𝒰𝒱𝒲𝒳𝒴𝒵𝒶𝒷𝒸𝒹𝒺𝒻𝒼𝒽𝒾𝒿𝓀𝓁𝓂𝓃𝓄𝓅𝓆𝓇𝓈𝓉𝓊𝓋𝓌𝓍𝓎𝓏𝓐𝓑𝓒𝓓𝓔𝓕𝓖𝓗𝓘𝓙𝓚𝓛𝓜𝓝𝓞𝓟𝓠𝓡𝓢𝓣𝓤𝓥𝓦𝓧𝓨𝓩𝓪𝓫𝓬𝓭𝓮𝓯𝓰𝓱𝓲𝓳𝓴𝓵𝓶𝓷𝓸𝓹𝓺𝓻𝓼𝓽𝓾𝓿𝔀𝔁𝔂𝔃𝔄𝔅𝔆𝔇𝔈𝔉𝔊𝔋𝔌𝔍𝔎𝔏𝔐𝔑𝔒𝔓𝔔𝔕𝔖𝔗𝔘𝔙𝔚𝔛𝔜𝔝𝔞𝔟𝔠𝔡𝔢𝔣𝔤𝔥𝔦𝔧𝔨𝔩𝔪𝔫𝔬𝔭𝔮𝔯𝔰𝔱𝔲𝔳𝔴𝔵𝔶𝔷𝔸𝔹𝔺𝔻𝔼𝔽𝔾𝔿𝕀𝕁𝕂𝕃𝕄𝕅𝕆𝕇𝕈𝕉𝕊𝕋𝕌𝕍𝕎𝕏𝕐𝕑𝕒𝕓𝕔𝕕𝕖𝕗𝕘𝕙𝕚𝕛𝕜𝕝𝕞𝕟𝕠𝕡𝕢𝕣𝕤𝕥𝕦𝕧𝕨𝕩𝕪𝕫𝕬𝕭𝕮𝕯𝕰𝕱𝕲𝕳𝕴𝕵𝕶𝕷𝕸𝕹𝕺𝕻𝕼𝕽𝕾𝕿𝖀𝖁𝖂𝖃𝖄𝖅𝖆𝖇𝖈𝖉𝖊𝖋𝖌𝖍𝖎𝖏𝖐𝖑𝖒𝖓𝖔𝖕𝖖𝖗𝖘𝖙𝖚𝖛𝖜𝖝𝖞𝖟𝖠𝖡𝖢𝖣𝖤𝖥𝖦𝖧𝖨𝖩𝖪𝖫𝖬𝖭𝖮𝖯𝖰𝖱𝖲𝖳𝖴𝖵𝖶𝖷𝖸𝖹𝖺𝖻𝖼𝖽𝖾𝖿𝗀𝗁𝗂𝗃𝗄𝗅𝗆𝗇𝗈𝗉𝗊𝗋𝗌𝗍𝗎𝗏𝗐𝗑𝗒𝗓𝗔𝗕𝗖𝗗𝗘𝗙𝗚𝗛𝗜𝗝𝗞𝗟𝗠𝗡𝗢𝗣𝗤𝗥𝗦𝗧𝗨𝗩𝗪𝗫𝗬𝗭𝗮𝗯𝗰𝗱𝗲𝗳𝗴𝗵𝗶𝗷𝗸𝗹𝗺𝗻𝗼𝗽𝗾𝗿𝘀𝘁𝘂𝘃𝘄𝘅𝘆𝘇𝘈𝘉𝘊𝘋𝘌𝘍𝘎𝘏𝘐𝘑𝘒𝘓𝘔𝘕𝘖𝘗𝘘𝘙𝘚𝘛𝘜𝘝𝘞𝘟𝘠𝘡𝘢𝘣𝘤𝘥𝘦𝘧𝘨𝘩𝘪𝘫𝘬𝘭𝘮𝘯𝘰𝘱𝘲𝘳𝘴𝘵𝘶𝘷𝘸𝘹𝘺𝘻𝘼𝘽𝘾𝘿𝙀𝙁𝙂𝙃𝙄𝙅𝙆𝙇𝙈𝙉𝙊𝙋𝙌𝙍𝙎𝙏𝙐𝙑𝙒𝙓𝙔𝙕𝙖𝙗𝙘𝙙𝙚𝙛𝙜𝙝𝙞𝙟𝙠𝙡𝙢𝙣𝙤𝙥𝙦𝙧𝙨𝙩𝙪𝙫𝙬𝙭𝙮𝙯𝙰𝙱𝙲𝙳𝙴𝙵𝙶𝙷𝙸𝙹𝙺𝙻𝙼𝙽𝙾𝙿𝚀𝚁𝚂𝚃𝚄𝚅𝚆𝚇𝚈𝚉𝚊𝚋𝚌𝚍𝚎𝚏𝚐𝚑𝚒𝚓𝚔𝚕𝚖𝚗𝚘𝚙𝚚𝚛𝚜𝚝𝚞𝚟𝚠𝚡𝚢𝚣ⒶⒷⒸⒹⒺⒻⒼⒽⒾⒿⓀⓁⓂⓃⓄⓅⓆⓇⓈⓉⓊⓋⓌⓍⓎⓏⓐⓑⓒⓓⓔⓕⓖⓗⓘⓙⓚⓛⓜⓝⓞⓟⓠⓡⓢⓣⓤⓥⓦⓧⓨⓩ⒜⒝⒞⒟⒠⒡⒢⒣⒤⒥⒦⒧⒨⒩⒪⒫⒬⒭⒮⒯⒰⒱⒲⒳⒴⒵₀₁₂₃₄₅₆₇₈₉⓵⓶⓷⓸⓹⓺⓻⓼⓽❶❷❸❹❺❻❼❽❾➊➋➌➍➎➏➐➑➒⑴⑵⑶⑷⑸⑹⑺⑻⑼⁰¹²³⁴⁵⁶⁷⁸⁹﹫﹒', '0123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyz01234567891234567891234567891234567891234567890123456789@.'), '０１２３４５６７８９ＡＢＣＤＥＦＧＨＩＪＫＬＭＮＯＰＱＲＳＴＵＶＷＸＹＺａｂｃｄｅｆｇｈｉｊｋｌｍｎｏｐｑｒｓｔｕｖｗｘｙｚ＠．－＿＋（）］：⓪①②③④⑤⑥⑦⑧⑨　', '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz@.-_+()]:0123456789 '), '([0-9A-Za-z#*])[\uFE00-\uFE0F\u20D0-\u20F0]+', '\1', 'g'), '([A-Za-z0-9])[\u0300-\u036F]+', '\1', 'g'), '([0-9])[\u2010-\u2015\u2212]([0-9])', '\1-\2', 'g'),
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
      '[0-9]{6}(\s*[-._/·•:]\s*|\s+)[0-9]{7}', '[가림]', 'g'),
      '[0-9]{13}', '[가림]', 'g'),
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
      '([공영일이삼사오육칠팔구][[:space:].-]?){10}[공영일이삼사오육칠팔구]|(공|영)[[:space:].-]?일[[:space:].-]?(공|영|일|육|칠|팔|구)([[:space:].-]?[공영일이삼사오육칠팔구0-9]){7,8}|(공|영)[[:space:].-]?이([[:space:].-]?[공영일이삼사오육칠팔구0-9]){7,8}|(010|011|016|017|018|019|02)[[:space:].-]?([0-9]{3,4}[[:space:].-]?)?([공영일이삼사오육칠팔구][[:space:].-]?){3,4}([[:space:].-]?[공영일이삼사오육칠팔구0-9]){0,4}', '[가림]', 'g')), '(^|[^0-9])(0[-[:space:]★☆#*+=.]?1[-[:space:]★☆#*+=.]?[016789]|01[016789]|0[-[:space:]★☆#*+=.]?2|0[-[:space:]★☆#*+=.]?[3-9][-[:space:]★☆#*+=.]?[0-9])([-[:space:]★☆#*+=./_·•:;,~|]?[0-9]){7,8}', '\1[가림]', 'g'), '[0-9]{4}[-. /_·•:;,~|★☆#*+=][0-9]{4}[-. /_·•:;,~|★☆#*+=][0-9]{4}[-. /_·•:;,~|★☆#*+=][0-9]{4}', '[가림]', 'g'), '((인스타그램|인스타|instagram)[[:space:]]*(아이디|id|계정)?[[:space:]]*(는|은|이|가|:|=|@)?[[:space:]]*@?)[A-Za-z0-9][A-Za-z0-9._]{2,29}', '\1[가림]', 'gi'), '(^|[[:space:]])@[A-Za-z0-9._]{3,30}', '\1[가림]', 'g'), '[0-9]{2,3}[가나다라마거너더러머버서어저고노도로모보소오조구누두루무부수우주아바사자배하허호] ?[0-9]{4}', '[가림]', 'g'), '((텔레그램|telegram|디스코드|discord)[[:space:]]*(아이디|id|계정)?[[:space:]]*(는|은|이|가|:|=|@)?[[:space:]]*@?)[A-Za-z0-9][A-Za-z0-9._]{2,29}', '\1[가림]', 'gi'), '((라인|line)[[:space:]]*(아이디|id|계정)[[:space:]]*(는|은|이|가|:|=|@)?[[:space:]]*@?)[A-Za-z0-9._]{3,30}', '\1[가림]', 'gi'), '(^|[^A-Za-z0-9.-])(https?://)?(t\.me|telegram\.me|discord\.gg|discord\.com/invite|line\.me|wa\.me|chat\.whatsapp\.com)/[^[:space:]]*', '\1[가림]', 'gi'), '(^|[^A-Za-z0-9.-])(https?://)?(open|pf)\.kakao\.com/[^[:space:]]*', '\1[가림]', 'gi'), '((네이버[[:space:]]*밴드|밴드|band)[[:space:]]*(아이디|id|계정)[[:space:]]*(는|은|이|가|:|=|@)?[[:space:]]*@?)[A-Za-z0-9._]{3,30}', '\1[가림]', 'gi'), '(^|[^A-Za-z0-9.-])(https?://)?band\.us/[^[:space:]]*', '\1[가림]', 'gi'), '((트위터|틱톡|유튜브|페이스북|스레드)[[:space:]]*(아이디|id|계정|채널)?[[:space:]]*(는|은|이|가|:|=|@)?[[:space:]]*@?)[A-Za-z0-9][A-Za-z0-9._]{2,29}', '\1[가림]', 'gi'), '(^|[^A-Za-z])((twitter|tiktok|youtube|facebook|threads|[Xx])[[:space:]]*(아이디|id|계정|채널)[[:space:]]*(는|은|이|가|:|=|@)?[[:space:]]*@?)[A-Za-z0-9][A-Za-z0-9._]{2,29}', '\1\2[가림]', 'gi'), '(^|[^A-Za-z0-9.-])(https?://)?(www\.)?(instagram|facebook)\.com/[A-Za-z0-9][A-Za-z0-9._-]{2,29}([^A-Za-z0-9._/?-]|$)', '\1[가림]\5', 'gi'), '(^|[^A-Za-z0-9.-])(https?://)?(www\.)?(facebook\.com/profile\.php\?id=[0-9]+|(x|twitter)\.com/[A-Za-z0-9][A-Za-z0-9._-]{2,29}|tiktok\.com/@?[A-Za-z0-9][A-Za-z0-9._-]{2,29}|(vm|vt)\.tiktok\.com/[A-Za-z0-9]{4,}|youtube\.com/(@|c/|channel/|user/)[A-Za-z0-9][A-Za-z0-9._-]{2,29}|threads\.net/@?[A-Za-z0-9][A-Za-z0-9._-]{2,29})', '\1[가림]', 'gi'), '[가-힣A-Za-z0-9]+(아파트|빌라|오피스텔|맨션)[[:space:]]*[0-9]+동[[:space:]]*[0-9]+호|[0-9]+동[[:space:]]*[0-9]+호|([가-힣A-Za-z0-9]+)?(아파트|빌라|오피스텔|맨션)[[:space:]]*[0-9]+호', '[가림]', 'g'), '((생년월일|생일)[[:space:]]*(은|는|이|가|:|=)?[[:space:]]*)([0-9]{4}[[:space:]]*[-./년][[:space:]]*[0-9]{1,2}[[:space:]]*[-./월][[:space:]]*[0-9]{1,2}일?|[0-9]{2}년[[:space:]]*[0-9]{1,2}월[[:space:]]*[0-9]{1,2}일|[0-9]{6}|[0-9]{1,2}월[[:space:]]*[0-9]{1,2}일)', '\1[가림]', 'g'), '((계좌[[:space:]]*번호|입금[[:space:]]*계좌|계좌|카드[[:space:]]*번호)[[:space:]]*(는|은|이|가|:|=)?[[:space:]]*)[0-9][0-9-]{8,}[0-9]', '\1[가림]', 'g'), '((국민|신한|우리|하나|농협|기업|카카오|토스|케이|새마을|우체국|부산|대구|광주|전북|경남|제주|수협|신협|산업)(은행|뱅크)[[:space:]]*(계좌[[:space:]]*)?(는|은|이|가|:|=)?[[:space:]]*)[0-9][0-9-]{8,}[0-9]', '\1[가림]', 'g'), '((cvc|cvv|보안[[:space:]]*코드)[[:space:]]*(는|은|이|가|:|=)?[[:space:]]*)[0-9]{3,4}', '\1[가림]', 'gi'), '((카드[[:space:]]*)?유효기간[[:space:]]*(은|는|이|가|:|=)?[[:space:]]*)(0?[1-9]|1[0-2])[[:space:]]*/[[:space:]]*(2[5-9]|3[0-9])', '\1[가림]', 'g'),
      '(^|[^A-Za-z0-9.-])(https?://)?(www\.|m\.)?(blog\.naver\.com/[^[:space:]?]*\?[^[:space:]]*blogId=[A-Za-z0-9][A-Za-z0-9._-]{2,29}|blog\.naver\.com/[A-Za-z0-9][A-Za-z0-9._-]{2,29}|github\.com/[A-Za-z0-9][A-Za-z0-9-]{0,38}|linktr\.ee/[A-Za-z0-9][A-Za-z0-9._-]{2,29}|velog\.io/@[A-Za-z0-9][A-Za-z0-9._-]{2,29}|brunch\.co\.kr/@[A-Za-z0-9][A-Za-z0-9._-]{2,29}|[A-Za-z0-9][A-Za-z0-9-]{2,29}\.tistory\.com)', '\1[가림]', 'gi'),
      '((네이버|깃허브|구글|블로그)[[:space:]]*(블로그[[:space:]]*)?(아이디|id|계정|주소)[[:space:]]*(는|은|이|가|:|=|@)?[[:space:]]*@?)[A-Za-z0-9][A-Za-z0-9._-]{2,29}', '\1[가림]', 'gi'),
      '(^|[^A-Za-z])((naver|github|google)[[:space:]]*(아이디|id|계정)[[:space:]]*(는|은|이|가|:|=|@)?[[:space:]]*@?)[A-Za-z0-9][A-Za-z0-9._-]{2,29}', '\1\2[가림]', 'gi'),
      '((예매[[:space:]]*번호|티켓[[:space:]]*번호|주문[[:space:]]*번호|운송장[[:space:]]*번호|송장[[:space:]]*번호|접수[[:space:]]*번호|신청[[:space:]]*번호|기프티콘[[:space:]]*(번호|코드)|상품권[[:space:]]*(번호|코드)|쿠폰[[:space:]]*(번호|코드))[[:space:]]*(는|은|이|가|:|=)?[[:space:]]*)[A-Za-z0-9][A-Za-z0-9-]{5,}', '\1[가림]', 'g'),
      '((공동[[:space:]]*현관|도어락)[[:space:]]*(는|은|:|=)?[[:space:]]*)[0-9]{4,8}', '\1[가림]', 'g'),
      '((비밀번호|비번|암호)[[:space:]]*(는|은|이|가|:|=)?[[:space:]]*)[0-9]{4,8}', '\1[가림]', 'g'),
      '((^|[[:space:]?&#])(access_token|refresh_token|provider_token|provider_refresh_token|token_hash|api_key|apikey|verification_code|token|secret|session|auth|code|key)=)[A-Za-z0-9._~%+-]{8,}', '\1[가림]', 'gi'),
      '((초대[[:space:]]*코드|추천인[[:space:]]*코드)[[:space:]]*(는|은|이|가|:|=)?[[:space:]]*)[A-Za-z0-9][A-Za-z0-9-]{5,}', '\1[가림]', 'g'),
      '(^|[^A-Za-z0-9.-])(https?://)?(qr\.kakaopay\.com/[A-Za-z0-9_-]+|toss\.me/[A-Za-z0-9_-]+|([A-Za-z0-9-]+\.)?zoom\.us/j/[0-9]+(\?[^[:space:]]*)?|meet\.google\.com/[a-z]{3}-[a-z]{4}-[a-z]{3})', '\1[가림]', 'gi'),
      '(((줌|zoom|회의)[[:space:]]*(아이디|id))[[:space:]]*(는|은|이|가|:|=)?[[:space:]]*)[0-9]{3}[- ]?[0-9]{3,4}[- ]?[0-9]{4}', '\1[가림]', 'gi'),
      '(^|[^0-9.])([0-9]{1,3}\.){3}[0-9]{1,3}', '\1[가림]', 'g'),
      '-?[0-9]{1,3}\.[0-9]{4,}[[:space:]]*,[[:space:]]*-?[0-9]{1,3}\.[0-9]{4,}', '[가림]', 'g'),
      '((위도|경도)[[:space:]]*(는|은|이|가|:|=)?[[:space:]]*)-?[0-9]{1,3}\.[0-9]{3,}', '\1[가림]', 'g'),
      '(^|[^A-Za-z])(zero|oh)[[:space:]-]one[[:space:]-](zero|one|six|seven|eight|nine)([[:space:]-]?(zero|oh|one|two|three|four|five|six|seven|eight|nine|[0-9])){7,8}', '\1[가림]', 'gi'),
      '(^|[^0-9])01[016789][[:space:]-]?((zero|oh|one|two|three|four|five|six|seven|eight|nine)[[:space:]-]?){3,4}((zero|oh|one|two|three|four|five|six|seven|eight|nine|[0-9])[[:space:]-]?){0,4}', '\1[가림]', 'gi'),
      '零[[:space:].-]?一[[:space:].-]?[零一六七八九]([[:space:].-]?[零一二三四五六七八九0-9]){7,8}|([零一二三四五六七八九][[:space:].-]?){10}[零一二三四五六七八九]', '[가림]', 'g')
$$;

create or replace function public.social_mask_personal(p_text text)
returns text
language sql
immutable
as $$
  select regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace((regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(translate(translate(coalesce(p_text, ''), '𝟎𝟏𝟐𝟑𝟒𝟓𝟔𝟕𝟖𝟗𝟘𝟙𝟚𝟛𝟜𝟝𝟞𝟟𝟠𝟡𝟢𝟣𝟤𝟥𝟦𝟧𝟨𝟩𝟪𝟫𝟬𝟭𝟮𝟯𝟰𝟱𝟲𝟳𝟴𝟵𝟶𝟷𝟸𝟹𝟺𝟻𝟼𝟽𝟾𝟿🯰🯱🯲🯳🯴🯵🯶🯷🯸🯹٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹०१२३४५६७८९০১২৩৪৫৬৭৮৯੦੧੨੩੪੫੬੭੮੯૦૧૨૩૪૫૬૭૮૯୦୧୨୩୪୫୬୭୮୯௦௧௨௩௪௫௬௭௮௯౦౧౨౩౪౫౬౭౮౯೦೧೨೩೪೫೬೭೮೯൦൧൨൩൪൫൬൭൮൯๐๑๒๓๔๕๖๗๘๙໐໑໒໓໔໕໖໗໘໙༠༡༢༣༤༥༦༧༨༩၀၁၂၃၄၅၆၇၈၉០១២៣៤៥៦៧៨៩᠐᠑᠒᠓᠔᠕᠖᠗᠘᠙꤀꤁꤂꤃꤄꤅꤆꤇꤈꤉꧐꧑꧒꧓꧔꧕꧖꧗꧘꧙꧰꧱꧲꧳꧴꧵꧶꧷꧸꧹꩐꩑꩒꩓꩔꩕꩖꩗꩘꩙꯰꯱꯲꯳꯴꯵꯶꯷꯸꯹𝐀𝐁𝐂𝐃𝐄𝐅𝐆𝐇𝐈𝐉𝐊𝐋𝐌𝐍𝐎𝐏𝐐𝐑𝐒𝐓𝐔𝐕𝐖𝐗𝐘𝐙𝐚𝐛𝐜𝐝𝐞𝐟𝐠𝐡𝐢𝐣𝐤𝐥𝐦𝐧𝐨𝐩𝐪𝐫𝐬𝐭𝐮𝐯𝐰𝐱𝐲𝐳𝐴𝐵𝐶𝐷𝐸𝐹𝐺𝐻𝐼𝐽𝐾𝐿𝑀𝑁𝑂𝑃𝑄𝑅𝑆𝑇𝑈𝑉𝑊𝑋𝑌𝑍𝑎𝑏𝑐𝑑𝑒𝑓𝑔𝑕𝑖𝑗𝑘𝑙𝑚𝑛𝑜𝑝𝑞𝑟𝑠𝑡𝑢𝑣𝑤𝑥𝑦𝑧𝑨𝑩𝑪𝑫𝑬𝑭𝑮𝑯𝑰𝑱𝑲𝑳𝑴𝑵𝑶𝑷𝑸𝑹𝑺𝑻𝑼𝑽𝑾𝑿𝒀𝒁𝒂𝒃𝒄𝒅𝒆𝒇𝒈𝒉𝒊𝒋𝒌𝒍𝒎𝒏𝒐𝒑𝒒𝒓𝒔𝒕𝒖𝒗𝒘𝒙𝒚𝒛𝒜𝒝𝒞𝒟𝒠𝒡𝒢𝒣𝒤𝒥𝒦𝒧𝒨𝒩𝒪𝒫𝒬𝒭𝒮𝒯𝒰𝒱𝒲𝒳𝒴𝒵𝒶𝒷𝒸𝒹𝒺𝒻𝒼𝒽𝒾𝒿𝓀𝓁𝓂𝓃𝓄𝓅𝓆𝓇𝓈𝓉𝓊𝓋𝓌𝓍𝓎𝓏𝓐𝓑𝓒𝓓𝓔𝓕𝓖𝓗𝓘𝓙𝓚𝓛𝓜𝓝𝓞𝓟𝓠𝓡𝓢𝓣𝓤𝓥𝓦𝓧𝓨𝓩𝓪𝓫𝓬𝓭𝓮𝓯𝓰𝓱𝓲𝓳𝓴𝓵𝓶𝓷𝓸𝓹𝓺𝓻𝓼𝓽𝓾𝓿𝔀𝔁𝔂𝔃𝔄𝔅𝔆𝔇𝔈𝔉𝔊𝔋𝔌𝔍𝔎𝔏𝔐𝔑𝔒𝔓𝔔𝔕𝔖𝔗𝔘𝔙𝔚𝔛𝔜𝔝𝔞𝔟𝔠𝔡𝔢𝔣𝔤𝔥𝔦𝔧𝔨𝔩𝔪𝔫𝔬𝔭𝔮𝔯𝔰𝔱𝔲𝔳𝔴𝔵𝔶𝔷𝔸𝔹𝔺𝔻𝔼𝔽𝔾𝔿𝕀𝕁𝕂𝕃𝕄𝕅𝕆𝕇𝕈𝕉𝕊𝕋𝕌𝕍𝕎𝕏𝕐𝕑𝕒𝕓𝕔𝕕𝕖𝕗𝕘𝕙𝕚𝕛𝕜𝕝𝕞𝕟𝕠𝕡𝕢𝕣𝕤𝕥𝕦𝕧𝕨𝕩𝕪𝕫𝕬𝕭𝕮𝕯𝕰𝕱𝕲𝕳𝕴𝕵𝕶𝕷𝕸𝕹𝕺𝕻𝕼𝕽𝕾𝕿𝖀𝖁𝖂𝖃𝖄𝖅𝖆𝖇𝖈𝖉𝖊𝖋𝖌𝖍𝖎𝖏𝖐𝖑𝖒𝖓𝖔𝖕𝖖𝖗𝖘𝖙𝖚𝖛𝖜𝖝𝖞𝖟𝖠𝖡𝖢𝖣𝖤𝖥𝖦𝖧𝖨𝖩𝖪𝖫𝖬𝖭𝖮𝖯𝖰𝖱𝖲𝖳𝖴𝖵𝖶𝖷𝖸𝖹𝖺𝖻𝖼𝖽𝖾𝖿𝗀𝗁𝗂𝗃𝗄𝗅𝗆𝗇𝗈𝗉𝗊𝗋𝗌𝗍𝗎𝗏𝗐𝗑𝗒𝗓𝗔𝗕𝗖𝗗𝗘𝗙𝗚𝗛𝗜𝗝𝗞𝗟𝗠𝗡𝗢𝗣𝗤𝗥𝗦𝗧𝗨𝗩𝗪𝗫𝗬𝗭𝗮𝗯𝗰𝗱𝗲𝗳𝗴𝗵𝗶𝗷𝗸𝗹𝗺𝗻𝗼𝗽𝗾𝗿𝘀𝘁𝘂𝘃𝘄𝘅𝘆𝘇𝘈𝘉𝘊𝘋𝘌𝘍𝘎𝘏𝘐𝘑𝘒𝘓𝘔𝘕𝘖𝘗𝘘𝘙𝘚𝘛𝘜𝘝𝘞𝘟𝘠𝘡𝘢𝘣𝘤𝘥𝘦𝘧𝘨𝘩𝘪𝘫𝘬𝘭𝘮𝘯𝘰𝘱𝘲𝘳𝘴𝘵𝘶𝘷𝘸𝘹𝘺𝘻𝘼𝘽𝘾𝘿𝙀𝙁𝙂𝙃𝙄𝙅𝙆𝙇𝙈𝙉𝙊𝙋𝙌𝙍𝙎𝙏𝙐𝙑𝙒𝙓𝙔𝙕𝙖𝙗𝙘𝙙𝙚𝙛𝙜𝙝𝙞𝙟𝙠𝙡𝙢𝙣𝙤𝙥𝙦𝙧𝙨𝙩𝙪𝙫𝙬𝙭𝙮𝙯𝙰𝙱𝙲𝙳𝙴𝙵𝙶𝙷𝙸𝙹𝙺𝙻𝙼𝙽𝙾𝙿𝚀𝚁𝚂𝚃𝚄𝚅𝚆𝚇𝚈𝚉𝚊𝚋𝚌𝚍𝚎𝚏𝚐𝚑𝚒𝚓𝚔𝚕𝚖𝚗𝚘𝚙𝚚𝚛𝚜𝚝𝚞𝚟𝚠𝚡𝚢𝚣ⒶⒷⒸⒹⒺⒻⒼⒽⒾⒿⓀⓁⓂⓃⓄⓅⓆⓇⓈⓉⓊⓋⓌⓍⓎⓏⓐⓑⓒⓓⓔⓕⓖⓗⓘⓙⓚⓛⓜⓝⓞⓟⓠⓡⓢⓣⓤⓥⓦⓧⓨⓩ⒜⒝⒞⒟⒠⒡⒢⒣⒤⒥⒦⒧⒨⒩⒪⒫⒬⒭⒮⒯⒰⒱⒲⒳⒴⒵₀₁₂₃₄₅₆₇₈₉⓵⓶⓷⓸⓹⓺⓻⓼⓽❶❷❸❹❺❻❼❽❾➊➋➌➍➎➏➐➑➒⑴⑵⑶⑷⑸⑹⑺⑻⑼⁰¹²³⁴⁵⁶⁷⁸⁹﹫﹒', '0123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyz01234567891234567891234567891234567891234567890123456789@.'), '０１２３４５６７８９ＡＢＣＤＥＦＧＨＩＪＫＬＭＮＯＰＱＲＳＴＵＶＷＸＹＺａｂｃｄｅｆｇｈｉｊｋｌｍｎｏｐｑｒｓｔｕｖｗｘｙｚ＠．－＿＋（）］：⓪①②③④⑤⑥⑦⑧⑨　', '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz@.-_+()]:0123456789 '), '([0-9A-Za-z#*])[\uFE00-\uFE0F\u20D0-\u20F0]+', '\1', 'g'), '([A-Za-z0-9])[\u0300-\u036F]+', '\1', 'g'), '([0-9])[\u2010-\u2015\u2212]([0-9])', '\1-\2', 'g'),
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
      '[0-9]{6}(\s*[-._/·•:]\s*|\s+)[0-9]{7}', '[가림]', 'g'),
      '[0-9]{13}', '[가림]', 'g'),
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
      '([공영일이삼사오육칠팔구][[:space:].-]?){10}[공영일이삼사오육칠팔구]|(공|영)[[:space:].-]?일[[:space:].-]?(공|영|일|육|칠|팔|구)([[:space:].-]?[공영일이삼사오육칠팔구0-9]){7,8}|(공|영)[[:space:].-]?이([[:space:].-]?[공영일이삼사오육칠팔구0-9]){7,8}|(010|011|016|017|018|019|02)[[:space:].-]?([0-9]{3,4}[[:space:].-]?)?([공영일이삼사오육칠팔구][[:space:].-]?){3,4}([[:space:].-]?[공영일이삼사오육칠팔구0-9]){0,4}', '[가림]', 'g')), '(^|[^0-9])(0[-[:space:]★☆#*+=.]?1[-[:space:]★☆#*+=.]?[016789]|01[016789]|0[-[:space:]★☆#*+=.]?2|0[-[:space:]★☆#*+=.]?[3-9][-[:space:]★☆#*+=.]?[0-9])([-[:space:]★☆#*+=./_·•:;,~|]?[0-9]){7,8}', '\1[가림]', 'g'), '[0-9]{4}[-. /_·•:;,~|★☆#*+=][0-9]{4}[-. /_·•:;,~|★☆#*+=][0-9]{4}[-. /_·•:;,~|★☆#*+=][0-9]{4}', '[가림]', 'g'), '((인스타그램|인스타|instagram)[[:space:]]*(아이디|id|계정)?[[:space:]]*(는|은|이|가|:|=|@)?[[:space:]]*@?)[A-Za-z0-9][A-Za-z0-9._]{2,29}', '\1[가림]', 'gi'), '(^|[[:space:]])@[A-Za-z0-9._]{3,30}', '\1[가림]', 'g'), '[0-9]{2,3}[가나다라마거너더러머버서어저고노도로모보소오조구누두루무부수우주아바사자배하허호] ?[0-9]{4}', '[가림]', 'g'), '((텔레그램|telegram|디스코드|discord)[[:space:]]*(아이디|id|계정)?[[:space:]]*(는|은|이|가|:|=|@)?[[:space:]]*@?)[A-Za-z0-9][A-Za-z0-9._]{2,29}', '\1[가림]', 'gi'), '((라인|line)[[:space:]]*(아이디|id|계정)[[:space:]]*(는|은|이|가|:|=|@)?[[:space:]]*@?)[A-Za-z0-9._]{3,30}', '\1[가림]', 'gi'), '(^|[^A-Za-z0-9.-])(https?://)?(t\.me|telegram\.me|discord\.gg|discord\.com/invite|line\.me|wa\.me|chat\.whatsapp\.com)/[^[:space:]]*', '\1[가림]', 'gi'), '(^|[^A-Za-z0-9.-])(https?://)?(open|pf)\.kakao\.com/[^[:space:]]*', '\1[가림]', 'gi'), '((네이버[[:space:]]*밴드|밴드|band)[[:space:]]*(아이디|id|계정)[[:space:]]*(는|은|이|가|:|=|@)?[[:space:]]*@?)[A-Za-z0-9._]{3,30}', '\1[가림]', 'gi'), '(^|[^A-Za-z0-9.-])(https?://)?band\.us/[^[:space:]]*', '\1[가림]', 'gi'), '((트위터|틱톡|유튜브|페이스북|스레드)[[:space:]]*(아이디|id|계정|채널)?[[:space:]]*(는|은|이|가|:|=|@)?[[:space:]]*@?)[A-Za-z0-9][A-Za-z0-9._]{2,29}', '\1[가림]', 'gi'), '(^|[^A-Za-z])((twitter|tiktok|youtube|facebook|threads|[Xx])[[:space:]]*(아이디|id|계정|채널)[[:space:]]*(는|은|이|가|:|=|@)?[[:space:]]*@?)[A-Za-z0-9][A-Za-z0-9._]{2,29}', '\1\2[가림]', 'gi'), '(^|[^A-Za-z0-9.-])(https?://)?(www\.)?(instagram|facebook)\.com/[A-Za-z0-9][A-Za-z0-9._-]{2,29}([^A-Za-z0-9._/?-]|$)', '\1[가림]\5', 'gi'), '(^|[^A-Za-z0-9.-])(https?://)?(www\.)?(facebook\.com/profile\.php\?id=[0-9]+|(x|twitter)\.com/[A-Za-z0-9][A-Za-z0-9._-]{2,29}|tiktok\.com/@?[A-Za-z0-9][A-Za-z0-9._-]{2,29}|(vm|vt)\.tiktok\.com/[A-Za-z0-9]{4,}|youtube\.com/(@|c/|channel/|user/)[A-Za-z0-9][A-Za-z0-9._-]{2,29}|threads\.net/@?[A-Za-z0-9][A-Za-z0-9._-]{2,29})', '\1[가림]', 'gi'), '[가-힣A-Za-z0-9]+(아파트|빌라|오피스텔|맨션)[[:space:]]*[0-9]+동[[:space:]]*[0-9]+호|[0-9]+동[[:space:]]*[0-9]+호|([가-힣A-Za-z0-9]+)?(아파트|빌라|오피스텔|맨션)[[:space:]]*[0-9]+호', '[가림]', 'g'), '((생년월일|생일)[[:space:]]*(은|는|이|가|:|=)?[[:space:]]*)([0-9]{4}[[:space:]]*[-./년][[:space:]]*[0-9]{1,2}[[:space:]]*[-./월][[:space:]]*[0-9]{1,2}일?|[0-9]{2}년[[:space:]]*[0-9]{1,2}월[[:space:]]*[0-9]{1,2}일|[0-9]{6}|[0-9]{1,2}월[[:space:]]*[0-9]{1,2}일)', '\1[가림]', 'g'), '((계좌[[:space:]]*번호|입금[[:space:]]*계좌|계좌|카드[[:space:]]*번호)[[:space:]]*(는|은|이|가|:|=)?[[:space:]]*)[0-9][0-9-]{8,}[0-9]', '\1[가림]', 'g'), '((국민|신한|우리|하나|농협|기업|카카오|토스|케이|새마을|우체국|부산|대구|광주|전북|경남|제주|수협|신협|산업)(은행|뱅크)[[:space:]]*(계좌[[:space:]]*)?(는|은|이|가|:|=)?[[:space:]]*)[0-9][0-9-]{8,}[0-9]', '\1[가림]', 'g'), '((cvc|cvv|보안[[:space:]]*코드)[[:space:]]*(는|은|이|가|:|=)?[[:space:]]*)[0-9]{3,4}', '\1[가림]', 'gi'), '((카드[[:space:]]*)?유효기간[[:space:]]*(은|는|이|가|:|=)?[[:space:]]*)(0?[1-9]|1[0-2])[[:space:]]*/[[:space:]]*(2[5-9]|3[0-9])', '\1[가림]', 'g'),
      '(^|[^A-Za-z0-9.-])(https?://)?(www\.|m\.)?(blog\.naver\.com/[^[:space:]?]*\?[^[:space:]]*blogId=[A-Za-z0-9][A-Za-z0-9._-]{2,29}|blog\.naver\.com/[A-Za-z0-9][A-Za-z0-9._-]{2,29}|github\.com/[A-Za-z0-9][A-Za-z0-9-]{0,38}|linktr\.ee/[A-Za-z0-9][A-Za-z0-9._-]{2,29}|velog\.io/@[A-Za-z0-9][A-Za-z0-9._-]{2,29}|brunch\.co\.kr/@[A-Za-z0-9][A-Za-z0-9._-]{2,29}|[A-Za-z0-9][A-Za-z0-9-]{2,29}\.tistory\.com)', '\1[가림]', 'gi'),
      '((네이버|깃허브|구글|블로그)[[:space:]]*(블로그[[:space:]]*)?(아이디|id|계정|주소)[[:space:]]*(는|은|이|가|:|=|@)?[[:space:]]*@?)[A-Za-z0-9][A-Za-z0-9._-]{2,29}', '\1[가림]', 'gi'),
      '(^|[^A-Za-z])((naver|github|google)[[:space:]]*(아이디|id|계정)[[:space:]]*(는|은|이|가|:|=|@)?[[:space:]]*@?)[A-Za-z0-9][A-Za-z0-9._-]{2,29}', '\1\2[가림]', 'gi'),
      '((예매[[:space:]]*번호|티켓[[:space:]]*번호|주문[[:space:]]*번호|운송장[[:space:]]*번호|송장[[:space:]]*번호|접수[[:space:]]*번호|신청[[:space:]]*번호|기프티콘[[:space:]]*(번호|코드)|상품권[[:space:]]*(번호|코드)|쿠폰[[:space:]]*(번호|코드))[[:space:]]*(는|은|이|가|:|=)?[[:space:]]*)[A-Za-z0-9][A-Za-z0-9-]{5,}', '\1[가림]', 'g'),
      '((공동[[:space:]]*현관|도어락)[[:space:]]*(는|은|:|=)?[[:space:]]*)[0-9]{4,8}', '\1[가림]', 'g'),
      '((비밀번호|비번|암호)[[:space:]]*(는|은|이|가|:|=)?[[:space:]]*)[0-9]{4,8}', '\1[가림]', 'g'),
      '((^|[[:space:]?&#])(access_token|refresh_token|provider_token|provider_refresh_token|token_hash|api_key|apikey|verification_code|token|secret|session|auth|code|key)=)[A-Za-z0-9._~%+-]{8,}', '\1[가림]', 'gi'),
      '((초대[[:space:]]*코드|추천인[[:space:]]*코드)[[:space:]]*(는|은|이|가|:|=)?[[:space:]]*)[A-Za-z0-9][A-Za-z0-9-]{5,}', '\1[가림]', 'g'),
      '(^|[^A-Za-z0-9.-])(https?://)?(qr\.kakaopay\.com/[A-Za-z0-9_-]+|toss\.me/[A-Za-z0-9_-]+|([A-Za-z0-9-]+\.)?zoom\.us/j/[0-9]+(\?[^[:space:]]*)?|meet\.google\.com/[a-z]{3}-[a-z]{4}-[a-z]{3})', '\1[가림]', 'gi'),
      '(((줌|zoom|회의)[[:space:]]*(아이디|id))[[:space:]]*(는|은|이|가|:|=)?[[:space:]]*)[0-9]{3}[- ]?[0-9]{3,4}[- ]?[0-9]{4}', '\1[가림]', 'gi'),
      '(^|[^0-9.])([0-9]{1,3}\.){3}[0-9]{1,3}', '\1[가림]', 'g'),
      '-?[0-9]{1,3}\.[0-9]{4,}[[:space:]]*,[[:space:]]*-?[0-9]{1,3}\.[0-9]{4,}', '[가림]', 'g'),
      '((위도|경도)[[:space:]]*(는|은|이|가|:|=)?[[:space:]]*)-?[0-9]{1,3}\.[0-9]{3,}', '\1[가림]', 'g'),
      '(^|[^A-Za-z])(zero|oh)[[:space:]-]one[[:space:]-](zero|one|six|seven|eight|nine)([[:space:]-]?(zero|oh|one|two|three|four|five|six|seven|eight|nine|[0-9])){7,8}', '\1[가림]', 'gi'),
      '(^|[^0-9])01[016789][[:space:]-]?((zero|oh|one|two|three|four|five|six|seven|eight|nine)[[:space:]-]?){3,4}((zero|oh|one|two|three|four|five|six|seven|eight|nine|[0-9])[[:space:]-]?){0,4}', '\1[가림]', 'gi'),
      '零[[:space:].-]?一[[:space:].-]?[零一六七八九]([[:space:].-]?[零一二三四五六七八九0-9]){7,8}|([零一二三四五六七八九][[:space:].-]?){10}[零一二三四五六七八九]', '[가림]', 'g')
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
  select regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace((regexp_replace(regexp_replace(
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
    regexp_replace(regexp_replace(regexp_replace(translate(translate(coalesce(p_text, ''), '𝟎𝟏𝟐𝟑𝟒𝟓𝟔𝟕𝟖𝟗𝟘𝟙𝟚𝟛𝟜𝟝𝟞𝟟𝟠𝟡𝟢𝟣𝟤𝟥𝟦𝟧𝟨𝟩𝟪𝟫𝟬𝟭𝟮𝟯𝟰𝟱𝟲𝟳𝟴𝟵𝟶𝟷𝟸𝟹𝟺𝟻𝟼𝟽𝟾𝟿🯰🯱🯲🯳🯴🯵🯶🯷🯸🯹٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹०१२३४५६७८९০১২৩৪৫৬৭৮৯੦੧੨੩੪੫੬੭੮੯૦૧૨૩૪૫૬૭૮૯୦୧୨୩୪୫୬୭୮୯௦௧௨௩௪௫௬௭௮௯౦౧౨౩౪౫౬౭౮౯೦೧೨೩೪೫೬೭೮೯൦൧൨൩൪൫൬൭൮൯๐๑๒๓๔๕๖๗๘๙໐໑໒໓໔໕໖໗໘໙༠༡༢༣༤༥༦༧༨༩၀၁၂၃၄၅၆၇၈၉០១២៣៤៥៦៧៨៩᠐᠑᠒᠓᠔᠕᠖᠗᠘᠙꤀꤁꤂꤃꤄꤅꤆꤇꤈꤉꧐꧑꧒꧓꧔꧕꧖꧗꧘꧙꧰꧱꧲꧳꧴꧵꧶꧷꧸꧹꩐꩑꩒꩓꩔꩕꩖꩗꩘꩙꯰꯱꯲꯳꯴꯵꯶꯷꯸꯹𝐀𝐁𝐂𝐃𝐄𝐅𝐆𝐇𝐈𝐉𝐊𝐋𝐌𝐍𝐎𝐏𝐐𝐑𝐒𝐓𝐔𝐕𝐖𝐗𝐘𝐙𝐚𝐛𝐜𝐝𝐞𝐟𝐠𝐡𝐢𝐣𝐤𝐥𝐦𝐧𝐨𝐩𝐪𝐫𝐬𝐭𝐮𝐯𝐰𝐱𝐲𝐳𝐴𝐵𝐶𝐷𝐸𝐹𝐺𝐻𝐼𝐽𝐾𝐿𝑀𝑁𝑂𝑃𝑄𝑅𝑆𝑇𝑈𝑉𝑊𝑋𝑌𝑍𝑎𝑏𝑐𝑑𝑒𝑓𝑔𝑕𝑖𝑗𝑘𝑙𝑚𝑛𝑜𝑝𝑞𝑟𝑠𝑡𝑢𝑣𝑤𝑥𝑦𝑧𝑨𝑩𝑪𝑫𝑬𝑭𝑮𝑯𝑰𝑱𝑲𝑳𝑴𝑵𝑶𝑷𝑸𝑹𝑺𝑻𝑼𝑽𝑾𝑿𝒀𝒁𝒂𝒃𝒄𝒅𝒆𝒇𝒈𝒉𝒊𝒋𝒌𝒍𝒎𝒏𝒐𝒑𝒒𝒓𝒔𝒕𝒖𝒗𝒘𝒙𝒚𝒛𝒜𝒝𝒞𝒟𝒠𝒡𝒢𝒣𝒤𝒥𝒦𝒧𝒨𝒩𝒪𝒫𝒬𝒭𝒮𝒯𝒰𝒱𝒲𝒳𝒴𝒵𝒶𝒷𝒸𝒹𝒺𝒻𝒼𝒽𝒾𝒿𝓀𝓁𝓂𝓃𝓄𝓅𝓆𝓇𝓈𝓉𝓊𝓋𝓌𝓍𝓎𝓏𝓐𝓑𝓒𝓓𝓔𝓕𝓖𝓗𝓘𝓙𝓚𝓛𝓜𝓝𝓞𝓟𝓠𝓡𝓢𝓣𝓤𝓥𝓦𝓧𝓨𝓩𝓪𝓫𝓬𝓭𝓮𝓯𝓰𝓱𝓲𝓳𝓴𝓵𝓶𝓷𝓸𝓹𝓺𝓻𝓼𝓽𝓾𝓿𝔀𝔁𝔂𝔃𝔄𝔅𝔆𝔇𝔈𝔉𝔊𝔋𝔌𝔍𝔎𝔏𝔐𝔑𝔒𝔓𝔔𝔕𝔖𝔗𝔘𝔙𝔚𝔛𝔜𝔝𝔞𝔟𝔠𝔡𝔢𝔣𝔤𝔥𝔦𝔧𝔨𝔩𝔪𝔫𝔬𝔭𝔮𝔯𝔰𝔱𝔲𝔳𝔴𝔵𝔶𝔷𝔸𝔹𝔺𝔻𝔼𝔽𝔾𝔿𝕀𝕁𝕂𝕃𝕄𝕅𝕆𝕇𝕈𝕉𝕊𝕋𝕌𝕍𝕎𝕏𝕐𝕑𝕒𝕓𝕔𝕕𝕖𝕗𝕘𝕙𝕚𝕛𝕜𝕝𝕞𝕟𝕠𝕡𝕢𝕣𝕤𝕥𝕦𝕧𝕨𝕩𝕪𝕫𝕬𝕭𝕮𝕯𝕰𝕱𝕲𝕳𝕴𝕵𝕶𝕷𝕸𝕹𝕺𝕻𝕼𝕽𝕾𝕿𝖀𝖁𝖂𝖃𝖄𝖅𝖆𝖇𝖈𝖉𝖊𝖋𝖌𝖍𝖎𝖏𝖐𝖑𝖒𝖓𝖔𝖕𝖖𝖗𝖘𝖙𝖚𝖛𝖜𝖝𝖞𝖟𝖠𝖡𝖢𝖣𝖤𝖥𝖦𝖧𝖨𝖩𝖪𝖫𝖬𝖭𝖮𝖯𝖰𝖱𝖲𝖳𝖴𝖵𝖶𝖷𝖸𝖹𝖺𝖻𝖼𝖽𝖾𝖿𝗀𝗁𝗂𝗃𝗄𝗅𝗆𝗇𝗈𝗉𝗊𝗋𝗌𝗍𝗎𝗏𝗐𝗑𝗒𝗓𝗔𝗕𝗖𝗗𝗘𝗙𝗚𝗛𝗜𝗝𝗞𝗟𝗠𝗡𝗢𝗣𝗤𝗥𝗦𝗧𝗨𝗩𝗪𝗫𝗬𝗭𝗮𝗯𝗰𝗱𝗲𝗳𝗴𝗵𝗶𝗷𝗸𝗹𝗺𝗻𝗼𝗽𝗾𝗿𝘀𝘁𝘂𝘃𝘄𝘅𝘆𝘇𝘈𝘉𝘊𝘋𝘌𝘍𝘎𝘏𝘐𝘑𝘒𝘓𝘔𝘕𝘖𝘗𝘘𝘙𝘚𝘛𝘜𝘝𝘞𝘟𝘠𝘡𝘢𝘣𝘤𝘥𝘦𝘧𝘨𝘩𝘪𝘫𝘬𝘭𝘮𝘯𝘰𝘱𝘲𝘳𝘴𝘵𝘶𝘷𝘸𝘹𝘺𝘻𝘼𝘽𝘾𝘿𝙀𝙁𝙂𝙃𝙄𝙅𝙆𝙇𝙈𝙉𝙊𝙋𝙌𝙍𝙎𝙏𝙐𝙑𝙒𝙓𝙔𝙕𝙖𝙗𝙘𝙙𝙚𝙛𝙜𝙝𝙞𝙟𝙠𝙡𝙢𝙣𝙤𝙥𝙦𝙧𝙨𝙩𝙪𝙫𝙬𝙭𝙮𝙯𝙰𝙱𝙲𝙳𝙴𝙵𝙶𝙷𝙸𝙹𝙺𝙻𝙼𝙽𝙾𝙿𝚀𝚁𝚂𝚃𝚄𝚅𝚆𝚇𝚈𝚉𝚊𝚋𝚌𝚍𝚎𝚏𝚐𝚑𝚒𝚓𝚔𝚕𝚖𝚗𝚘𝚙𝚚𝚛𝚜𝚝𝚞𝚟𝚠𝚡𝚢𝚣ⒶⒷⒸⒹⒺⒻⒼⒽⒾⒿⓀⓁⓂⓃⓄⓅⓆⓇⓈⓉⓊⓋⓌⓍⓎⓏⓐⓑⓒⓓⓔⓕⓖⓗⓘⓙⓚⓛⓜⓝⓞⓟⓠⓡⓢⓣⓤⓥⓦⓧⓨⓩ⒜⒝⒞⒟⒠⒡⒢⒣⒤⒥⒦⒧⒨⒩⒪⒫⒬⒭⒮⒯⒰⒱⒲⒳⒴⒵₀₁₂₃₄₅₆₇₈₉⓵⓶⓷⓸⓹⓺⓻⓼⓽❶❷❸❹❺❻❼❽❾➊➋➌➍➎➏➐➑➒⑴⑵⑶⑷⑸⑹⑺⑻⑼⁰¹²³⁴⁵⁶⁷⁸⁹﹫﹒', '0123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyz01234567891234567891234567891234567891234567890123456789@.'), '０１２３４５６７８９ＡＢＣＤＥＦＧＨＩＪＫＬＭＮＯＰＱＲＳＴＵＶＷＸＹＺａｂｃｄｅｆｇｈｉｊｋｌｍｎｏｐｑｒｓｔｕｖｗｘｙｚ＠．－＿＋（）］：⓪①②③④⑤⑥⑦⑧⑨　', '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz@.-_+()]:0123456789 '), '([0-9A-Za-z#*])[\uFE00-\uFE0F\u20D0-\u20F0]+', '\1', 'g'), '([A-Za-z0-9])[\u0300-\u036F]+', '\1', 'g'), '([0-9])[\u2010-\u2015\u2212]([0-9])', '\1-\2', 'g'),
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
      '\d{6}(\s*[-._/·•:]\s*|\s+)\d{7}', '[가림]', 'g'),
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
      '([공영일이삼사오육칠팔구][[:space:].-]?){10}[공영일이삼사오육칠팔구]|(공|영)[[:space:].-]?일[[:space:].-]?(공|영|일|육|칠|팔|구)([[:space:].-]?[공영일이삼사오육칠팔구0-9]){7,8}|(공|영)[[:space:].-]?이([[:space:].-]?[공영일이삼사오육칠팔구0-9]){7,8}|(010|011|016|017|018|019|02)[[:space:].-]?([0-9]{3,4}[[:space:].-]?)?([공영일이삼사오육칠팔구][[:space:].-]?){3,4}([[:space:].-]?[공영일이삼사오육칠팔구0-9]){0,4}', '[가림]', 'g')), '(^|[^0-9])(0[-[:space:]★☆#*+=.]?1[-[:space:]★☆#*+=.]?[016789]|01[016789]|0[-[:space:]★☆#*+=.]?2|0[-[:space:]★☆#*+=.]?[3-9][-[:space:]★☆#*+=.]?[0-9])([-[:space:]★☆#*+=./_·•:;,~|]?[0-9]){7,8}', '\1[가림]', 'g'), '[0-9]{4}[-. /_·•:;,~|★☆#*+=][0-9]{4}[-. /_·•:;,~|★☆#*+=][0-9]{4}[-. /_·•:;,~|★☆#*+=][0-9]{4}', '[가림]', 'g'), '((인스타그램|인스타|instagram)[[:space:]]*(아이디|id|계정)?[[:space:]]*(는|은|이|가|:|=|@)?[[:space:]]*@?)[A-Za-z0-9][A-Za-z0-9._]{2,29}', '\1[가림]', 'gi'), '(^|[[:space:]])@[A-Za-z0-9._]{3,30}', '\1[가림]', 'g'), '[0-9]{2,3}[가나다라마거너더러머버서어저고노도로모보소오조구누두루무부수우주아바사자배하허호] ?[0-9]{4}', '[가림]', 'g'), '((텔레그램|telegram|디스코드|discord)[[:space:]]*(아이디|id|계정)?[[:space:]]*(는|은|이|가|:|=|@)?[[:space:]]*@?)[A-Za-z0-9][A-Za-z0-9._]{2,29}', '\1[가림]', 'gi'), '((라인|line)[[:space:]]*(아이디|id|계정)[[:space:]]*(는|은|이|가|:|=|@)?[[:space:]]*@?)[A-Za-z0-9._]{3,30}', '\1[가림]', 'gi'), '(^|[^A-Za-z0-9.-])(https?://)?(t\.me|telegram\.me|discord\.gg|discord\.com/invite|line\.me|wa\.me|chat\.whatsapp\.com)/[^[:space:]]*', '\1[가림]', 'gi'), '(^|[^A-Za-z0-9.-])(https?://)?(open|pf)\.kakao\.com/[^[:space:]]*', '\1[가림]', 'gi'), '((네이버[[:space:]]*밴드|밴드|band)[[:space:]]*(아이디|id|계정)[[:space:]]*(는|은|이|가|:|=|@)?[[:space:]]*@?)[A-Za-z0-9._]{3,30}', '\1[가림]', 'gi'), '(^|[^A-Za-z0-9.-])(https?://)?band\.us/[^[:space:]]*', '\1[가림]', 'gi'), '((트위터|틱톡|유튜브|페이스북|스레드)[[:space:]]*(아이디|id|계정|채널)?[[:space:]]*(는|은|이|가|:|=|@)?[[:space:]]*@?)[A-Za-z0-9][A-Za-z0-9._]{2,29}', '\1[가림]', 'gi'), '(^|[^A-Za-z])((twitter|tiktok|youtube|facebook|threads|[Xx])[[:space:]]*(아이디|id|계정|채널)[[:space:]]*(는|은|이|가|:|=|@)?[[:space:]]*@?)[A-Za-z0-9][A-Za-z0-9._]{2,29}', '\1\2[가림]', 'gi'), '(^|[^A-Za-z0-9.-])(https?://)?(www\.)?(instagram|facebook)\.com/[A-Za-z0-9][A-Za-z0-9._-]{2,29}([^A-Za-z0-9._/?-]|$)', '\1[가림]\5', 'gi'), '(^|[^A-Za-z0-9.-])(https?://)?(www\.)?(facebook\.com/profile\.php\?id=[0-9]+|(x|twitter)\.com/[A-Za-z0-9][A-Za-z0-9._-]{2,29}|tiktok\.com/@?[A-Za-z0-9][A-Za-z0-9._-]{2,29}|(vm|vt)\.tiktok\.com/[A-Za-z0-9]{4,}|youtube\.com/(@|c/|channel/|user/)[A-Za-z0-9][A-Za-z0-9._-]{2,29}|threads\.net/@?[A-Za-z0-9][A-Za-z0-9._-]{2,29})', '\1[가림]', 'gi'), '[가-힣A-Za-z0-9]+(아파트|빌라|오피스텔|맨션)[[:space:]]*[0-9]+동[[:space:]]*[0-9]+호|[0-9]+동[[:space:]]*[0-9]+호|([가-힣A-Za-z0-9]+)?(아파트|빌라|오피스텔|맨션)[[:space:]]*[0-9]+호', '[가림]', 'g'), '((생년월일|생일)[[:space:]]*(은|는|이|가|:|=)?[[:space:]]*)([0-9]{4}[[:space:]]*[-./년][[:space:]]*[0-9]{1,2}[[:space:]]*[-./월][[:space:]]*[0-9]{1,2}일?|[0-9]{2}년[[:space:]]*[0-9]{1,2}월[[:space:]]*[0-9]{1,2}일|[0-9]{6}|[0-9]{1,2}월[[:space:]]*[0-9]{1,2}일)', '\1[가림]', 'g'), '((계좌[[:space:]]*번호|입금[[:space:]]*계좌|계좌|카드[[:space:]]*번호)[[:space:]]*(는|은|이|가|:|=)?[[:space:]]*)[0-9][0-9-]{8,}[0-9]', '\1[가림]', 'g'), '((국민|신한|우리|하나|농협|기업|카카오|토스|케이|새마을|우체국|부산|대구|광주|전북|경남|제주|수협|신협|산업)(은행|뱅크)[[:space:]]*(계좌[[:space:]]*)?(는|은|이|가|:|=)?[[:space:]]*)[0-9][0-9-]{8,}[0-9]', '\1[가림]', 'g'), '((cvc|cvv|보안[[:space:]]*코드)[[:space:]]*(는|은|이|가|:|=)?[[:space:]]*)[0-9]{3,4}', '\1[가림]', 'gi'), '((카드[[:space:]]*)?유효기간[[:space:]]*(은|는|이|가|:|=)?[[:space:]]*)(0?[1-9]|1[0-2])[[:space:]]*/[[:space:]]*(2[5-9]|3[0-9])', '\1[가림]', 'g'),
      '(^|[^A-Za-z0-9.-])(https?://)?(www\.|m\.)?(blog\.naver\.com/[^[:space:]?]*\?[^[:space:]]*blogId=[A-Za-z0-9][A-Za-z0-9._-]{2,29}|blog\.naver\.com/[A-Za-z0-9][A-Za-z0-9._-]{2,29}|github\.com/[A-Za-z0-9][A-Za-z0-9-]{0,38}|linktr\.ee/[A-Za-z0-9][A-Za-z0-9._-]{2,29}|velog\.io/@[A-Za-z0-9][A-Za-z0-9._-]{2,29}|brunch\.co\.kr/@[A-Za-z0-9][A-Za-z0-9._-]{2,29}|[A-Za-z0-9][A-Za-z0-9-]{2,29}\.tistory\.com)', '\1[가림]', 'gi'),
      '((네이버|깃허브|구글|블로그)[[:space:]]*(블로그[[:space:]]*)?(아이디|id|계정|주소)[[:space:]]*(는|은|이|가|:|=|@)?[[:space:]]*@?)[A-Za-z0-9][A-Za-z0-9._-]{2,29}', '\1[가림]', 'gi'),
      '(^|[^A-Za-z])((naver|github|google)[[:space:]]*(아이디|id|계정)[[:space:]]*(는|은|이|가|:|=|@)?[[:space:]]*@?)[A-Za-z0-9][A-Za-z0-9._-]{2,29}', '\1\2[가림]', 'gi'),
      '((예매[[:space:]]*번호|티켓[[:space:]]*번호|주문[[:space:]]*번호|운송장[[:space:]]*번호|송장[[:space:]]*번호|접수[[:space:]]*번호|신청[[:space:]]*번호|기프티콘[[:space:]]*(번호|코드)|상품권[[:space:]]*(번호|코드)|쿠폰[[:space:]]*(번호|코드))[[:space:]]*(는|은|이|가|:|=)?[[:space:]]*)[A-Za-z0-9][A-Za-z0-9-]{5,}', '\1[가림]', 'g'),
      '((공동[[:space:]]*현관|도어락)[[:space:]]*(는|은|:|=)?[[:space:]]*)[0-9]{4,8}', '\1[가림]', 'g'),
      '((비밀번호|비번|암호)[[:space:]]*(는|은|이|가|:|=)?[[:space:]]*)[0-9]{4,8}', '\1[가림]', 'g'),
      '((^|[[:space:]?&#])(access_token|refresh_token|provider_token|provider_refresh_token|token_hash|api_key|apikey|verification_code|token|secret|session|auth|code|key)=)[A-Za-z0-9._~%+-]{8,}', '\1[가림]', 'gi'),
      '((초대[[:space:]]*코드|추천인[[:space:]]*코드)[[:space:]]*(는|은|이|가|:|=)?[[:space:]]*)[A-Za-z0-9][A-Za-z0-9-]{5,}', '\1[가림]', 'g'),
      '(^|[^A-Za-z0-9.-])(https?://)?(qr\.kakaopay\.com/[A-Za-z0-9_-]+|toss\.me/[A-Za-z0-9_-]+|([A-Za-z0-9-]+\.)?zoom\.us/j/[0-9]+(\?[^[:space:]]*)?|meet\.google\.com/[a-z]{3}-[a-z]{4}-[a-z]{3})', '\1[가림]', 'gi'),
      '(((줌|zoom|회의)[[:space:]]*(아이디|id))[[:space:]]*(는|은|이|가|:|=)?[[:space:]]*)[0-9]{3}[- ]?[0-9]{3,4}[- ]?[0-9]{4}', '\1[가림]', 'gi'),
      '(^|[^0-9.])([0-9]{1,3}\.){3}[0-9]{1,3}', '\1[가림]', 'g'),
      '-?[0-9]{1,3}\.[0-9]{4,}[[:space:]]*,[[:space:]]*-?[0-9]{1,3}\.[0-9]{4,}', '[가림]', 'g'),
      '((위도|경도)[[:space:]]*(는|은|이|가|:|=)?[[:space:]]*)-?[0-9]{1,3}\.[0-9]{3,}', '\1[가림]', 'g'),
      '(^|[^A-Za-z])(zero|oh)[[:space:]-]one[[:space:]-](zero|one|six|seven|eight|nine)([[:space:]-]?(zero|oh|one|two|three|four|five|six|seven|eight|nine|[0-9])){7,8}', '\1[가림]', 'gi'),
      '(^|[^0-9])01[016789][[:space:]-]?((zero|oh|one|two|three|four|five|six|seven|eight|nine)[[:space:]-]?){3,4}((zero|oh|one|two|three|four|five|six|seven|eight|nine|[0-9])[[:space:]-]?){0,4}', '\1[가림]', 'gi'),
      '零[[:space:].-]?一[[:space:].-]?[零一六七八九]([[:space:].-]?[零一二三四五六七八九0-9]){7,8}|([零一二三四五六七八九][[:space:].-]?){10}[零一二三四五六七八九]', '[가림]', 'g')
$$;
