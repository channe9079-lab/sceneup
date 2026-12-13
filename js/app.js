/* scene up © 2026. All rights reserved.
 * 씬업의 코드·디자인·데이터베이스 구성은 저작권법의 보호를 받습니다.
 * 무단 복제·배포·상업적 이용을 금지합니다. 보안 취약점 제보는 문의 페이지를 이용해 주세요.
 */
(() => {
  const DATA = window.SCENEUP_DATA;
  const page = document.body.dataset.page || 'home';
  const $ = (s, r=document) => r.querySelector(s);
  const $$ = (s, r=document) => [...r.querySelectorAll(s)];
  const money = n => n ? `${Number(n).toLocaleString('ko-KR')}원` : '';
  const genreById = id => DATA.genres.find(g => g.id === id) || DATA.genres[0];
  // 세분 장르: 기존 genre(대분류)는 그대로 두고 subGenre 태그로 더 잘게 나눕니다.
  const SUB_GENRES = DATA.subGenres || [];
  const subGenreById = id => SUB_GENRES.find(g => g.id === id) || null;
  const workSubGenres = work => (work.subGenre || []).map(subGenreById).filter(Boolean);
  const workHasSubGenre = (work, id) => !id || (work.subGenre || []).includes(id);
  const showById = id => DATA.shows.find(s => s.id === id);
  const MOVIES = (DATA.movies || []).map(m => ({ ...m, type: '영화', isMovie: true,
    venue: `${m.status} · ${m.genreLabel || genreById(m.genre).name}`,
    date: `${m.releaseDate} 개봉`, ticketUrl: m.linkUrl || '' }));
  const workById = id => showById(id) || MOVIES.find(m => m.id === id);
  const actorById = id => allActors().find(a => a.id === id);
  // 사용자 입력 URL은 https만 허용하고, 자격 증명이 박힌 주소는 버립니다.
  const safeExternalUrl = value => {
    const v = String(value || '').trim();
    if (!v || v.length > 2048) return '';
    try {
      const u = new URL(/^https?:\/\//i.test(v) ? v : `https://${v}`);
      if (u.protocol !== 'https:' || u.username || u.password || !u.hostname) return '';
      return u.href;
    } catch { return ''; }
  };
  const safeImageSrc = value => {
    const v = String(value || '').trim();
    if (/^data:image\/(jpeg|png|webp|gif);base64,[a-z0-9+/=\s]+$/i.test(v)) return v;
    if (/^(?:\.\/|\.\.\/)?[a-z0-9._~!$&'()*+,;=:@%/-]+$/i.test(v)
        && !v.startsWith('//') && !v.includes('\\') && !/^[a-z][a-z0-9+.-]*:/i.test(v)) return v;
    return safeExternalUrl(v);
  };
  // 업로드 이미지: SVG(스크립트 포함 가능)는 받지 않고, 초대형 해상도
  // (작은 파일로 메모리를 부풀리는 압축 폭탄)도 캔버스 처리 전에 막습니다.
  // 통과한 이미지는 모두 캔버스로 JPEG 재인코딩되어 저장됩니다.
  const isUploadableImage = file => !!file
    && (!file.type || /^image\/(jpeg|png|webp|gif|heic|heif|avif|bmp)$/i.test(file.type));
  const imageDimensionsOk = img => img.naturalWidth > 0 && img.naturalHeight > 0
    && img.naturalWidth <= 12000 && img.naturalHeight <= 12000
    && img.naturalWidth * img.naturalHeight <= 50000000;
  const storage = {
    get(key, fallback) { try { const v = localStorage.getItem(`sceneup:${key}`); return v ? JSON.parse(v) : fallback; } catch { return fallback; } },
    set(key, value) { try { localStorage.setItem(`sceneup:${key}`, JSON.stringify(value)); } catch {} },
    remove(key) { try { localStorage.removeItem(`sceneup:${key}`); } catch {} }
  };
  const getUser = () => storage.get('user', null) || (() => { try { return JSON.parse(sessionStorage.getItem('sceneup:user')); } catch { return null; } })();
  // ---------- 자동로그인 ----------
  // 로그인 화면에서 자동로그인을 선택하면 다음 접속에도 로그인 유지(localStorage 미러),
  // 선택하지 않으면 이 탭 세션에서만 유지(sessionStorage 미러)되고 다시 접속하면 로그아웃됩니다.
  // Supabase 세션 자체는 localStorage에 남으므로, 자동로그인 꺼짐 + 새 브라우저 세션이면
  // 세션 복원을 막고 DB 세션까지 정리해 재접속 시 로그아웃 상태를 보장합니다.
  const sessionAlive = () => { try { return sessionStorage.getItem('sceneup:sessionAlive') === '1'; } catch { return false; } };
  const markSessionAlive = () => { try { sessionStorage.setItem('sceneup:sessionAlive', '1'); } catch {} };
  function autoLoginEnabled() {
    const flag = storage.get('autoLogin', null);
    if (flag === true || flag === false) return flag;
    // 자동로그인 도입 전 로그인: localStorage 미러가 있으면 유지 선택으로 간주합니다.
    return !!storage.get('user', null);
  }
  // 자동로그인 꺼짐 상태로 새 브라우저 세션에 접속했는지 (세션 복원 차단 대상)
  const shouldBlockSessionRestore = () => !autoLoginEnabled() && !sessionAlive()
    && !(() => { try { return !!sessionStorage.getItem('sceneup:user'); } catch { return false; } })();
  function applyAutoLoginChoice(remember) {
    storage.set('autoLogin', !!remember);
    markSessionAlive();
  }
  // ---------- 언어 전환 (한국어 / English / 日本語) ----------
  // UI 문구만 번역하고 작품명·배우명 등 고유명사와 소개글 본문은 그대로 둡니다.
  // 선택한 언어는 localStorage(sceneup:language)에 저장돼 다음 방문에도 유지됩니다.
  const I18N_LANGS = ['ko', 'en', 'ja'];
  let currentLang = I18N_LANGS.includes(storage.get('language', 'ko')) ? storage.get('language', 'ko') : 'ko';
  const I18N = {
    '＋ 배우 등록하기':['＋ Register as an actor','＋ 俳優登録'], '＋ 배우 등록':['＋ Register','＋ 俳優登録'],
    '＋ 배우 등록 신청하기':['＋ Apply as an actor','＋ 俳優登録を申請'], '배우 등록하기':['Register as an actor','俳優登録'],
    '회원만 가능해요':['Members only','会員のみ利用できます'],
    '배우 등록은 회원만 신청할 수 있습니다.':['Only members can apply to register as an actor.','俳優登録は会員のみ申請できます。'],
    '회원가입 또는 로그인 후 배우 프로필을 등록해주세요.':['Please sign up or log in before registering your actor profile.','会員登録またはログイン後に俳優プロフィールを登録してください。'],
    '로그인':['Log in','ログイン'], '로그인하기':['Log in','ログイン'], '로그아웃':['Log out','ログアウト'],
    '회원가입':['Sign up','会員登録'], '가입하기':['Sign up','登録する'], '프로필':['Profile','プロフィール'],
    '검색':['Search','検索'], '검색 열기':['Open search','検索を開く'], '검색 닫기':['Close search','検索を閉じる'],
    '알림':['Notifications','通知'], '닫기':['Close','閉じる'], '취소':['Cancel','キャンセル'],
    '확인':['OK','確認'], '이전':['Back','戻る'], '다음':['Next','次へ'], '삭제':['Delete','削除'],
    '수정':['Edit','編集'], '보기':['View','見る'], '상세 보기':['View details','詳細を見る'],
    '공연, 배우, 장르를 검색해보세요':['Search shows, actors, and genres','公演・俳優・ジャンルを検索'],
    '최근 검색어':['Recent searches','最近の検索'], '인기 검색어':['Popular searches','人気の検索'],
    '최근 검색어가 없습니다.':['No recent searches.','最近の検索はありません。'],
    '검색 결과가 없습니다.':['No results found.','検索結果がありません。'],
    '씬업 계정으로 찜한 공연과 예매 내역을 확인하세요.':['See your saved shows and bookings with your scene up account.','scene upアカウントで保存した公演と予約を確認できます。'],
    '이메일':['Email','メールアドレス'], '비밀번호':['Password','パスワード'],
    '로그인 상태 유지':['Stay logged in','ログイン状態を維持'],
    '자동로그인':['Auto-login','自動ログイン'],
    '선택하지 않으면 다시 접속할 때 로그아웃됩니다.':['If unchecked, you will be logged out on your next visit.','選択しない場合、次回アクセス時にログアウトされます。'],
    '이름':['Name','名前'], '닉네임':['Nickname','ニックネーム'], '생년월일':['Date of birth','生年月日'],
    '연도':['Year','年'], '월':['Month','月'], '일':['Day','日'],
    '성별':['Gender','性別'], '선택':['Optional','任意'], '선택 안 함':['Not selected','選択しない'],
    '여성':['Female','女性'], '남성':['Male','男性'], '기타':['Other','その他'],
    '휴대폰 번호':['Phone number','携帯電話番号'], '거주 지역':['Region','居住地域'],
    '관심 분야':['Interests','関心分野'], '복수 선택 가능':['Multiple choices allowed','複数選択可'],
    '전체 동의':['Agree to all','すべて同意'], '필수 및 선택 항목에 모두 동의합니다.':['Agree to required and optional items.','必須・任意項目すべてに同意します。'],
    '[필수]':['[Required]','[必須]'], '[선택]':['[Optional]','[任意]'],
    '이용약관 동의':['Terms of Service','利用規約への同意'], '개인정보 수집·이용 동의':['Privacy consent','個人情報の収集・利用への同意'],
    '마케팅 정보 수신 동의':['Marketing consent','マーケティング情報の受信に同意'], '이메일·문자':['Email · SMS','メール・SMS'],
    '실명을 입력하세요':['Enter your real name','本名を入力してください'],
    '씬업에서 사용할 이름':['Name to use on scene up','scene upで使う名前'],
    '8자 이상, 영문+숫자':['8+ characters, letters + numbers','8文字以上、英字＋数字'],
    '비밀번호를 다시 입력하세요':['Enter your password again','パスワードを再入力してください'],
    '로그인과 예매·알림 안내에 사용됩니다.':['Used for login, booking, and notification updates.','ログイン、予約・通知案内に使用します。'],
    '오늘의 공연':["Today's shows",'今日の公演'], '전체 공연 보기':['View all shows','すべての公演を見る'],
    '최근 뮤지컬':['Recent musicals','最近のミュージカル'], '장르별 보기':['Browse by genre','ジャンル別に見る'],
    '영화':['Movies','映画'], '뮤지컬 배우':['Musical actors','ミュージカル俳優'],
    '전체 배우 보기':['View all actors','すべての俳優を見る'],
    '지금 예매 중인 공연을 순위별로 만나보세요. (NOL 티켓 2026.12.13 수집 기준)':['See currently booking shows by ranking. (NOL Ticket, collected Dec 13, 2026)','予約受付中の公演をランキングで紹介します。（NOLチケット 2026.12.13収集）'],
    '지금 가장 사랑받는 공연을 순위별로 모았습니다.':['The most loved shows right now, ranked.','今いちばん愛されている公演をランキングで集めました。'],
    '막 개막했거나 곧 개막하는 뮤지컬을 모았습니다. (NOL 티켓 2026.12.13 수집 기준)':['Musicals that just opened or open soon. (NOL Ticket, collected Dec 13, 2026)','開幕したばかり、またはまもなく開幕するミュージカルです。（NOLチケット 2026.12.13収集）'],
    '지금 상영 중이거나 12월 개봉 예정인 영화를 모았습니다. (2026.12.13 수집 기준)':['Movies now showing or opening in December. (Collected Dec 13, 2026)','上映中または12月公開予定の映画です。（2026.12.13収集）'],
    '공연과 배우, 그리고 당신의 취향을 연결합니다.':['Connecting shows, actors, and your taste.','公演と俳優、そしてあなたの好みをつなぎます。'],
    '원하는 장르를 선택해주세요':['Choose a genre','ジャンルを選んでください'],
    '씬업이 다 리스트했어요. 원하는 장르를 선택해주세요.':['scene up listed them all. Pick a genre you like.','scene upがすべてリストしました。好きなジャンルを選んでください。'],
    '전체':['All','すべて'], '현재 공연 중':['Now playing','公演中'], '공연·개봉 예정':['Upcoming','公演・公開予定'],
    '종료된 공연':['Ended','終了した公演'], '인기순':['Popular','人気順'], '최신순':['Newest','新着順'], '조회순':['Most viewed','閲覧順'],
    '전체 장르':['All genres','全ジャンル'], '세분 장르 전체':['All sub-genres','すべてのサブジャンル'],
    '남자 배우':['Male actors','男性俳優'], '여자 배우':['Female actors','女性俳優'],
    '대학생 배우':['Student actors','大学生俳優'], '♥ 최애 배우':['♥ Favorite actors','♥ お気に入り俳優'],
    '배우 더 보기':['Show more actors','俳優をもっと見る'], '당신의 최애는 누구인가요?':['Who is your favorite?','あなたのお気に入りは誰ですか？'],
    '찾으시는 배우가 있으신가요?':['Looking for an actor?','お探しの俳優はいますか？'],
    '배우 검색':['Search actors','俳優検索'], '초성 필터':['Initial filter','頭文字フィルター'],
    '한국 배우 502명을 한곳에 모았습니다.':['502 Korean actors, all in one place.','韓国俳優502名を一か所に集めました。'],
    '검색·초성·성별 필터로 찾고, 배우를 선택하면 프로필과 대표작을 확인할 수 있어요.':['Search by name, initial, or gender, then open a profile to see key works.','検索・頭文字・性別で探し、俳優を選ぶとプロフィールと代表作を確認できます。'],
    '마이페이지':['My page','マイページ'], '마이페이지로':['Go to my page','マイページへ'],
    '찜한 공연과 최애 배우, 예매 내역, 쿠폰과 후기를 한곳에서 관리하세요.':['Manage saved shows, favorite actors, bookings, coupons, and reviews in one place.','保存した公演、お気に入り俳優、予約、クーポン、レビューをまとめて管理できます。'],
    '씬업에 아직 없는 배우를 신청해보세요.':['Apply to add an actor not yet on scene up.','scene upにまだいない俳優を申請してみましょう。'],
    '신청한 배우는 관리자 검토 후 배우 목록·검색에 공개됩니다.':['After admin review, the actor appears in the actor list and search.','管理者の審査後、俳優リストと検索に公開されます。'],
    '내 배우 프로필 수정':['Edit my actor profile','俳優プロフィールを編集'],
    '등록한 배우 정보를 수정할 수 있습니다.':['You can edit your registered actor information.','登録した俳優情報を編集できます。'],
    '일반 정보는 즉시 반영되고, 이름·사진 변경은 관리자 재검토 후 공개됩니다.':['General info updates instantly. Name and photo changes are published after admin review.','一般情報はすぐ反映され、名前・写真の変更は管理者の再審査後に公開されます。'],
    '내 정보 수정':['Edit my info','会員情報を編集'],
    '이름과 닉네임, 생년월일, 연락처, 거주 지역, 관심 분야와 알림 설정을 관리할 수 있습니다.':['Manage your name, nickname, birthdate, contact, region, interests, and notifications.','名前、ニックネーム、生年月日、連絡先、居住地域、関心分野、通知設定を管理できます。'],
    '배우 프로필 수정과는 별개의 회원 정보입니다.':['This is member info, separate from your actor profile.','俳優プロフィールとは別の会員情報です。'],
    '프로필 사진':['Profile photo','プロフィール写真'], '3:4 비율로 자동 크롭됩니다':['Auto-cropped to 3:4','3:4比率に自動で切り抜かれます'],
    '＋ 프로필 사진 업로드':['＋ Upload profile photo','＋ プロフィール写真をアップロード'],
    '얼굴이 가운데·위쪽에 오도록 찍힌 사진이 좋아요.':['A photo with your face centered near the top works best.','顔が中央・上寄りに写った写真がおすすめです。'],
    '사진은 자동으로 줄여서 저장됩니다. (선택)':['Photos are resized automatically. (Optional)','写真は自動で縮小して保存されます。（任意）'],
    '배우 구분':['Actor type','俳優区分'], '프로 배우':['Professional actor','プロ俳優'], '신인 배우':['Rookie actor','新人俳優'],
    '학교명':['School','学校名'], '학과':['Department','学科'], '학년':['Year','学年'],
    '1학년':['1st year','1年生'], '2학년':['2nd year','2年生'], '3학년':['3rd year','3年生'], '4학년':['4th year','4年生'],
    '5학년 이상':['5th year or above','5年生以上'], '휴학 중':['On leave','休学中'], '졸업 예정':['Graduating soon','卒業予定'],
    '대학생 배우로 등록하면 프로필에 대학생 배지와 학교 정보가 표시됩니다. (선택 입력)':['Student actors get a student badge and school info on their profile. (Optional)','大学生俳優として登録すると、プロフィールに大学生バッジと学校情報が表示されます。（任意入力）'],
    '소속사':['Agency','所属事務所'], '활동 분야':['Field','活動分野'], '학력':['Education','学歴'],
    '데뷔 연도':['Debut year','デビュー年'], '데뷔작':['Debut work','デビュー作'],
    '키 (cm)':['Height (cm)','身長 (cm)'], '몸무게 (kg)':['Weight (kg)','体重 (kg)'],
    '소개글':['Introduction','紹介文'], '대표작':['Key works','代表作'], '＋ 작품 추가':['＋ Add work','＋ 作品を追加'],
    '연도 · 작품명 · 배역을 입력하세요. 작품명이 비어 있는 줄은 저장되지 않습니다.':['Enter year · title · role. Rows without a title are not saved.','年・作品名・役名を入力してください。作品名が空の行は保存されません。'],
    '프로필 수정 저장':['Save profile changes','プロフィールの変更を保存'],
    '예: 홍길동':['e.g. Hong Gil-dong','例：ホン・ギルドン'], '예: 한국예술종합학교':['e.g. Korea National University of Arts','例：韓国芸術総合学校'],
    '예: 연극원 연기과':['e.g. School of Drama, Acting','例：演劇院 演技科'], '예: 씬업컴퍼니':['e.g. Scene Up Company','例：scene upカンパニー'],
    '예: 뮤지컬 배우':['e.g. Musical actor','例：ミュージカル俳優'], '예: 한국예술종합학교 연기과':['e.g. Korea National University of Arts, Acting','例：韓国芸術総合学校 演技科'],
    '예: 뮤지컬 《레미제라블》':['e.g. Musical 《Les Misérables》','例：ミュージカル《レ・ミゼラブル》'],
    '배우를 소개하는 글을 적어주세요.':['Write an introduction for the actor.','俳優の紹介文を書いてください。'],
    '씬업 관리자':['scene up admin','scene up管理者'],
    '배우 등록 검토부터 배우·공연·영화, 예매·후기, 데이터까지 한곳에서 관리합니다.':['Manage actor applications, actors, shows, movies, bookings, reviews, and data in one place.','俳優登録の審査から俳優・公演・映画、予約・レビュー、データまで一か所で管理します。'],
    '편하게 물어보세요':['Ask me anything','気軽に聞いてください'],
    '안녕하세요. 오늘은 어떤 공연이 끌리세요? 기분이나 날짜만 편하게 말해줘도 같이 골라볼게요.':['Hello. What kind of show are you in the mood for today? Tell me your mood or a date and I will help you pick.','こんにちは。今日はどんな公演が気になりますか？気分や日付を教えてくれれば一緒に選びます。'],
    '예: 오늘 좀 피곤한데 가볍게 볼 거 없을까?':['e.g. I am tired today. Anything light to watch?','例：今日は疲れているけど、気軽に見られるものはある？'],
    '씬업에 등록된 작품·배우 데이터를 바탕으로 찾아드려요.':['I search using show and actor data registered on scene up.','scene upに登録された作品・俳優データをもとに探します。'],
    '씬업 AI 검색 열기':['Open scene up AI search','scene up AI検索を開く'], '씬업 AI 검색':['scene up AI search','scene up AI検索'],
    'AI 검색 닫기':['Close AI search','AI検索を閉じる'], 'AI에게 질문하기':['Ask the AI','AIに質問する'], '질문 보내기':['Send question','質問を送信'],
    '로맨스':['Romance','ロマンス'], '코미디':['Comedy','コメディ'], '드라마':['Drama','ドラマ'],
    '공포':['Horror','ホラー'], '스릴러':['Thriller','スリラー'], '판타지':['Fantasy','ファンタジー'],
    '시대/역사':['Period / History','時代／歴史'], '뮤지컬':['Musical','ミュージカル'], '연극':['Play','演劇'],
    '시리즈':['Series','シリーズ'], '오페라':['Opera','オペラ'], '기타':['Other','その他'],
    '가족·어린이':['Family · Kids','家族・子ども'], '힐링':['Healing','ヒーリング'], '미스터리':['Mystery','ミステリー'],
    '액션':['Action','アクション'], '범죄·누아르':['Crime · Noir','犯罪・ノワール'], '고전':['Classics','古典'],
    '현대극':['Contemporary','現代劇'], '음악·콘서트형':['Music · Concert','音楽・コンサート型'],
    '대극장':['Large theatre','大劇場'], '소극장':['Small theatre','小劇場'], '창작':['Original','創作'],
    '라이선스·내한':['Licensed · Touring','ライセンス・来韓'], '애니메이션':['Animation','アニメーション'],
    '실화·인물':['True story · Biography','実話・人物'], '청춘·성장':['Youth · Coming of age','青春・成長'],
    '고딕':['Gothic','ゴシック'], '블랙코미디':['Black comedy','ブラックコメディ'], '다큐멘터리':['Documentary','ドキュメンタリー'],
    '대서사·스펙터클':['Epic · Spectacle','大叙事・スペクタクル'], '시즌·연말':['Seasonal','シーズン・年末'],
    '공연 중':['Now playing','公演中'], '상영 중':['Now showing','上映中'], '개봉 예정':['Coming soon','公開予定'],
    '공연 예정':['Upcoming','公演予定'], '공연 종료':['Ended','公演終了'], '종영':['Ended','上映終了'],
    '대학생':['Student','大学生'], '신인':['Rookie','新人'],
    '아직 등록된 신인 배우가 없습니다. 배우 등록하기로 첫 신인 배우를 등록해보세요.':['No rookie actors registered yet. Be the first to register one.','まだ新人俳優の登録がありません。最初の新人俳優を登録してみてください。'],
    '아직 등록된 대학생 배우가 없습니다. 배우 등록하기로 첫 대학생 배우를 등록해보세요.':['No student actors registered yet. Be the first to register one.','まだ大学生俳優の登録がありません。最初の大学生俳優を登録してみてください。'], '새 알림':['New','新着'], '검토 중':['Under review','審査中'],
    '승인됨':['Approved','承認済み'], '반려됨':['Rejected','却下'], '등록됨':['Registered','登録済み'], '미등록':['Not registered','未登録'],
    '♡ 찜하기':['♡ Save','♡ 保存'], '♥ 찜 취소':['♥ Saved','♥ 保存済み'],
    '♡ 최애로 등록':['♡ Add favorite','♡ お気に入りに追加'], '♥ 최애 배우':['♥ Favorite actor','♥ お気に入り俳優'],
    '♡ 후원하기':['♡ Donate','♡ 応援する'],
    '문의하기':['Contact us','お問い合わせ'],
    '실물 티켓 사진으로 자동 등록':['Auto-fill from a ticket photo','チケット写真で自動登録'],
    '🎟 티켓 사진 올리기':['🎟 Upload ticket photo','🎟 チケット写真をアップロード'], '문의 남기기':['Send an inquiry','お問い合わせを送る'],
    '내 문의 내역':['My inquiries','私のお問い合わせ'], '문의 유형':['Inquiry type','お問い合わせの種類'],
    '일반 문의':['General inquiry','一般のお問い合わせ'], '공연 정보':['Show information','公演情報'],
    '계정·로그인':['Account & login','アカウント・ログイン'], '제휴·제작':['Partnership & production','提携・制作'],
    '오류 신고':['Report an error','エラー報告'], '문의 보내기':['Send inquiry','送信する'],
    '답변 대기':['Awaiting reply','回答待ち'], '답변 완료':['Answered','回答済み'],
    '씬업 답변':['Scene Up reply','scene upからの回答'],
    '아직 남긴 문의가 없습니다.':['No inquiries yet.','まだお問い合わせがありません。'],
    '배우와 관객을 잇는 무대':['A stage connecting actors and audiences','俳優と観客をつなぐ舞台'], '네이버지도에서 위치 확인 ↗':['View location on Naver Map ↗','NAVER地図で場所を確認 ↗'],
    '네이버지도에서 위치 확인':['View location on Naver Map','NAVER地図で場所を確認'],
    '공연장':['Venue','劇場'], '주소':['Address','住所'], '위치 확인':['View location','場所を確認'],
    '기본 정보':['Basic info','基本情報'], '대표 작품':['Key works','代表作'], '주요 장면':['Key scenes','主なシーン'],
    '씬업 AI 분석':['scene up AI analysis','scene up AI分析'], '핵심 인사이트':['Key insights','主なインサイト'],
    '활동 분야 분포':['Field distribution','活動分野の分布'], '필모그래피 타임라인':['Filmography timeline','フィルモグラフィーの年表'],
    '지금 출연 중인 작품':['Now appearing in','現在出演中の作品'], '함께 출연한 배우 · 비슷한 배우':['Co-stars · Similar actors','共演俳優・似た俳優'],
    '비슷한 작품':['Similar works','似た作品'], '출연 작품':['Works','出演作品'], '배역':['Role','役名'],
    '출생':['Born','生年月日'], '데뷔':['Debut','デビュー'], '신체':['Body','身体'],
    '줄거리':['Synopsis','あらすじ'], '공연 소개':['About the show','公演紹介'], '캐스팅':['Cast','キャスト'],
    '가격':['Prices','料金'], '좌석 안내':['Seat guide','座席案内'], '이용 안내':['Visitor info','利用案内'],
    '취소 · 환불':['Cancellation · Refunds','キャンセル・払い戻し'], '장소':['Location','場所'],
    '예매 안내':['Booking info','予約案内'], '할인 정보':['Discounts','割引情報'], '티켓 오픈':['Ticket opening','チケット発売'],
    '관람객 평점':['Audience rating','観客評価'], '후기':['Reviews','レビュー'], '후기 등록':['Post review','レビューを投稿'],
    '댓글':['Comments','コメント'], '댓글 남기기':['Post comment','コメントする'],
    '아직 댓글이 없어요. 첫 댓글을 남겨보세요.':['No comments yet. Be the first to comment.','まだコメントがありません。最初のコメントをどうぞ。'],
    '댓글을 남기려면 로그인해주세요.':['Please log in to leave a comment.','コメントするにはログインしてください。'],
    '로그인하고 댓글 남기기':['Log in to comment','ログインしてコメント'], '댓글 삭제':['Delete comment','コメントを削除'],
    '내 배우 프로필':['My actor profile','私の俳優プロフィール'], '내 취향':['My taste','私の好み'],
    '찜한 작품':['Saved shows','保存した作品'], '최애 배우':['Favorite actors','お気に入り俳優'],
    '예매 내역':['Bookings','予約履歴'], '관람 기록':['Viewing history','観覧記録'],
    '내가 남긴 후기':['My reviews','私のレビュー'], '알림함':['Notifications','通知ボックス'],
    '포인트 · 쿠폰':['Points · Coupons','ポイント・クーポン'], '보유 포인트':['Points','保有ポイント'], '보유 쿠폰':['Coupons','保有クーポン'],
    '후원 내역':['Donations','応援履歴'], '내가 보낸 후원':['Donations sent','送った応援'], '내가 받은 후원':['Donations received','受け取った応援'],
    '인스타 스토리용 이미지':['Instagram Story image','Instagramストーリー用画像'],
    '선택한 티켓 이미지 저장':['Save selected ticket image','選択したチケット画像を保存'], '공유하기':['Share','共有'],
    '관람 기록 등록':['Add viewing record','観覧記録を追加'], '기록 삭제':['Delete record','記録を削除'],
    '그날의 장면을 기록했습니다.':['A scene from that day, saved.','あの日のシーンを記録しました。'],
    '알림 보내기':['Send notification','通知を送信'], '받는 사람':['Recipients','受信者'], '제목':['Title','タイトル'], '내용':['Message','内容'],
    '모두 읽음':['Mark all read','すべて既読'], '전체 지우기':['Delete all','すべて削除'],
    '아직 받은 알림이 없어요.':['No notifications yet.','まだ通知はありません。'],
    '공연 둘러보기':['Browse shows','公演を見る'], '배우 둘러보기':['Browse actors','俳優を見る'],
    '그냥 보기':['Just browse','そのまま見る'], '회원가입하고 취향 고르기':['Sign up and pick your taste','登録して好みを選ぶ'],
    '취향 고르기':['Pick your taste','好みを選ぶ'], '취향 다시 고르기':['Re-pick your taste','好みを選び直す'],
    '맞춤 추천':['For you','おすすめ'], '취향 분석 기반':['Based on your taste','好み分析に基づく'],
    '좋아하는 장르':['Favorite genres','好きなジャンル'], '좋아하는 배우':['Favorite actors','好きな俳優'],
    '가나다 순':['Alphabetical','五十音順'], '최신 순':['Newest','新着順'], '오래된 순':['Oldest','古い順'],
    '검색 결과 전체 선택':['Select all results','検索結果をすべて選択'], '선택 해제':['Clear selection','選択を解除'],
    '작품 검색':['Search works','作品検索'], '다시 선택':['Choose again','選び直す'],
    '별점 선택':['Choose a rating','評価を選択'], '한줄평 (선택)':['One-line review (optional)','一言レビュー（任意）'],
    '좌석 (선택)':['Seat (optional)','座席（任意）'], '관람 날짜':['Viewing date','観覧日'],
    '은행명':['Bank','銀行名'], '계좌번호':['Account number','口座番号'], '예금주':['Account holder','口座名義'],
    '후원 정산 계좌':['Donation payout account','応援精算口座'], '후원 기능은 아직 준비 중입니다.':['Donations are coming soon.','応援機能はまだ準備中です。'],
    '관리자 페이지':['Admin page','管理者ページ'], '회원 관리':['Members','会員管理'], '배우 관리':['Actors','俳優管理'],
    '공연·영화 관리':['Shows & movies','公演・映画管理'], '예매 관리':['Bookings','予約管理'], '후기 관리':['Reviews','レビュー管理'],
    '관람 기록 관리':['Viewing records','観覧記録管理'], '데이터 관리':['Data','データ管理'],
    '데이터 내보내기':['Export data','データを書き出す'], '데이터 가져오기':['Import data','データを取り込む'],
    '사용자 데이터 초기화':['Reset user data','ユーザーデータを初期化'], '전체 초기화':['Reset all','すべて初期化'],
    '비밀번호 변경':['Change password','パスワード変更'], '현재 비밀번호':['Current password','現在のパスワード'],
    '새 비밀번호':['New password','新しいパスワード'], '새 비밀번호 확인':['Confirm new password','新しいパスワード確認'],
    '내 정보 저장':['Save my info','会員情報を保存'], '회원 탈퇴':['Delete account','退会'],
    '알림 설정':['Notification settings','通知設定'], '관심 장르':['Favorite genres','関心ジャンル'],
    '프로필 이미지 변경':['Change profile image','プロフィール画像を変更'],
    '← 뒤로':['← Back','← 戻る'], '홈':['Home','ホーム'], '정보 준비 중':['Profile coming soon','情報準備中'],
    '작품 상세 보기':['View work details','作品詳細を見る'],
    '작품 정보 준비 중':['Work details coming soon','作品情報準備中'],
    '배우 프로필로 돌아가기':['Back to actor profile','俳優プロフィールに戻る'],
    '작품 정보 제보하기':['Share work information','作品情報を知らせる'],
    '이 작품에 출연한 배우':['Actors in this work','この作品に出演した俳優'],
    '분야':['Category','分野'], '작품 정보 상태':['Work information status','作品情報の状態'],
    '등록된 대표작이 없습니다.':['No key works registered.','登録された代表作がありません。'],
    '등록된 관람 기록이 없습니다.':['No viewing records yet.','観覧記録はまだありません。'],
    '찜한 작품이 없습니다.':['No saved shows yet.','保存した作品はまだありません。'],
    '작성한 후기가 없습니다.':['No reviews yet.','レビューはまだありません。'],
    '예매 내역이 없습니다.':['No bookings yet.','予約履歴はまだありません。'],
    '아직 보낸 후원이 없습니다.':['No donations sent yet.','送った応援はまだありません。'],
    '아직 후원 내역이 없습니다.':['No donations yet.','応援履歴はまだありません。'],
    '다른 연도, 상태나 장르를 선택해보세요.':['Try another year, status, or genre.','別の年、状態、ジャンルを選んでみてください。'],
    '언어':['Language','言語'], '한국어':['Korean','韓国語'],
    '배우':['Actor','俳優'], '공연':['Shows','公演'], '작품':['Work','作品'], '회원':['Member','会員'],
    '제작사':['Production company','制作会社'], '관리자':['Admin','管理者'], '장르':['Genre','ジャンル'],
    '가족':['Family','家族'], '범죄':['Crime','犯罪'], '호러':['Horror','ホラー'], '누아르':['Noir','ノワール'],
    '콘서트':['Concert','コンサート'], '무용':['Dance','舞踊'], '후원':['Donation','応援'],
    '인증 메일을 못 받으셨나요?':["Didn't get the verification email?",'認証メールが届きませんか？'],
    '인증 메일 다시 받기':['Resend verification email','認証メールを再送'],
    '인증 메일을 보냈어요':['Verification email sent','認証メールを送信しました'],
    '회원 유형':['Member type','会員タイプ'], '일반 회원':['General member','一般会員'],
    '공연을 보고 찜·후기·관람 기록을 남기는 회원입니다.':['For audience members who save shows, write reviews, and keep viewing records.','公演を見て、保存・レビュー・観覧記録を残す会員です。'],
    '배우 회원입니다. 가입 후 배우 등록 신청으로 프로필을 공개할 수 있어요.':['For actors. After signing up, apply to publish your actor profile.','俳優会員です。登録後、俳優登録申請でプロフィールを公開できます。'],
    '공연을 만드는 제작사 회원입니다. 대학생도 가능해요. 소속을 대학교로 해서 가입하면 관리자 승인 후 제작사로 표시됩니다.':['For production companies — university students are welcome too. State your university as your affiliation when signing up; show uploads are reviewed by an admin before publishing.','公演を制作する制作会社向けです。大学生も可能です。所属を大学として登録してください。公演アップロードは管理者の承認後に公開されます。'],
    '제작사 정보':['Production company info','制作会社情報'],
    '소속 제작사를 밝히고 가입하면 관리자 승인 후 제작사로 표시됩니다. 대학생은 소속을 대학교로 해서 가입해주세요. 공연 업로드는 제작사 회원만 신청할 수 있고, 관리자 승인 후 공개됩니다.':['State your production company when signing up. University students should enter their university as their affiliation. Only production-company members can submit a show; it is published after admin approval.','所属制作会社を明記して登録してください。大学生は所属に大学名を入力してください。公演は制作会社会員のみ申請でき、管理者の承認後に公開されます。'],
    '제작사명':['Company name','制作会社名'], '담당자 이름':['Contact name','担当者名'],
    '담당자 연락처':['Contact phone','担当者連絡先'], '담당자':['Contact person','担当者'],
    '제작사 이메일':['Company email','制作会社メール'], '웹사이트':['Website','ウェブサイト'],
    '제작사 소개':['About the company','制作会社紹介'],
    '어떤 공연을 만드는 제작사인가요?':['What kind of shows does your company produce?','どんな公演を制作する会社ですか？'],
    '서울특별시':['Seoul','ソウル特別市'], '부산광역시':['Busan','釜山広域市'], '대구광역시':['Daegu','大邱広域市'],
    '인천광역시':['Incheon','仁川広域市'], '광주광역시':['Gwangju','光州広域市'], '대전광역시':['Daejeon','大田広域市'],
    '울산광역시':['Ulsan','蔚山広域市'], '세종특별자치시':['Sejong','世宗特別自治市'], '경기도':['Gyeonggi-do','京畿道'],
    '강원특별자치도':['Gangwon-do','江原特別自治道'], '충청북도':['Chungcheongbuk-do','忠清北道'],
    '충청남도':['Chungcheongnam-do','忠清南道'], '전북특별자치도':['Jeonbuk-do','全北特別自治道'],
    '전라남도':['Jeollanam-do','全羅南道'], '경상북도':['Gyeongsangbuk-do','慶尚北道'],
    '경상남도':['Gyeongsangnam-do','慶尚南道'], '제주특별자치도':['Jeju-do','済州特別自治道'], '해외':['Outside Korea','海外'],
    '만 14세 미만 회원 안내':['Members under 14','14歳未満の会員について'],
    '만 14세 미만은 법정대리인(보호자)의 동의가 필요합니다. 보호자와 함께 내용을 확인한 뒤 아래 항목에 체크해주세요.':['Members under 14 need consent from a legal guardian. Please review this with your guardian and check the box below.','14歳未満の方は法定代理人（保護者）の同意が必要です。保護者と内容を確認し、下の項目にチェックしてください。'],
    '법정대리인 동의를 받았습니다.':['I have my guardian’s consent.','法定代理人の同意を得ました。'],
    '아직 계정이 없으신가요?':['Don’t have an account yet?','まだアカウントがありませんか？'],
    '이미 계정이 있으신가요?':['Already have an account?','すでにアカウントをお持ちですか？'],
    '계정 정보를 입력해주세요. 다음 단계에서 프로필과 좋아하는 공연을 고를 수 있어요.':['Enter your account details. Next, you can set up your profile and pick shows you like.','アカウント情報を入力してください。次にプロフィールと好きな公演を選べます。'],
    '가입하고 취향 고르기':['Sign up and pick your taste','登録して好みを選ぶ'],
    '공연과 배우, 그리고 당신의 취향을 연결합니다':['Connecting shows, actors, and your taste','公演と俳優、そしてあなたの好みをつなぎます'],
    '취향을 알려주면, 공연을 골라드릴게요':['Tell us your taste, and we’ll pick shows for you','好みを教えてくれれば、公演を選びます'],
    '회원가입할 때 좋아하는 작품을 고르면 취향을 분석해 맞춤 공연을 상단에 띄워드립니다.':['Pick shows you like when you sign up, and we’ll analyze your taste to surface personalized shows first.','登録時に好きな作品を選ぶと、好みを分析してあなた向けの公演を上位に表示します。'],
    '마음이 먼저 닿는 이야기':['Stories that reach the heart first','心にまず届く物語'],
    '웃음이 객석을 흔드는 밤':['Nights when laughter shakes the house','笑いが客席を揺らす夜'],
    '삶의 결을 따라가는 무대':['Stages that follow the grain of life','人生の肌理をたどる舞台'],
    '어둠 속에서 시작되는 긴장':['Tension that begins in the dark','闇の中で始まる緊張'],
    '끝까지 눈을 뗄 수 없는 전개':['Twists you can’t look away from','最後まで目が離せない展開'],
    '현실 너머의 세계로 떠나는 여행':['Journeys beyond reality','現実の向こうの世界への旅'],
    '시간을 건너 만나는 사람들':['People met across time','時を越えて出会う人々'],
    '온 가족이 함께 보기 좋은 작품':['Great for the whole family','家族みんなで楽しめる作品'],
    '마음이 편안해지는 이야기':['Stories that put your mind at ease','心が安らぐ物語'],
    '진실을 파헤치는 긴장감':['The tension of uncovering the truth','真実を掘り下げる緊張感'],
    '미래와 우주를 향한 상상':['Imagination toward the future and space','未来と宇宙への想像'],
    '몸이 먼저 반응하는 속도감':['Speed your body feels first','体が先に反応するスピード感'],
    '어둠 속 인물들의 선택':['Choices made by people in the dark','闇の中の人物たちの選択'],
    '시대를 넘어 사랑받는 원작':['Beloved originals across the ages','時代を越えて愛される原作'],
    '지금 우리의 삶을 비추는 무대':['Stages reflecting our lives today','今の私たちの人生を映す舞台'],
    '노래와 연주가 주인공인 무대':['Stages where songs and music take the lead','歌と演奏が主役の舞台'],
    '웅장한 스케일의 대극장 공연':['Grand-scale large-theatre shows','壮大なスケールの大劇場公演'],
    '가까이서 느끼는 대학로 감성':['Daehangno intimacy, up close','近くで感じる大学路の感性'],
    '한국에서 만든 창작 공연':['Original shows made in Korea','韓国で作られた創作公演'],
    '해외에서 온 검증된 작품':['Proven works from overseas','海外から来た実績ある作品'],
    '그림으로 만나는 이야기':['Stories told through animation','絵で出会う物語'],
    '실존 인물의 삶과 기록':['Lives and records of real people','実在の人物の人生と記録'],
    '젊은 날의 방황과 성장':['Youthful wandering and growth','若き日の葛藤と成長'],
    '어둡고 아름다운 분위기':['Dark and beautiful moods','暗く美しい雰囲気'],
    '웃음 뒤에 남는 씁쓸함':['Bitterness left behind the laughter','笑いの後に残る苦さ'],
    '현실을 기록한 작품':['Works documenting reality','現実を記録した作品'],
    '압도적인 규모와 볼거리':['Overwhelming scale and spectacle','圧倒的な規模と見どころ'],
    '계절의 분위기를 담은 작품':['Works filled with the season’s mood','季節の雰囲気を込めた作品'],
    '연극을, 좀 더':['Theatre, a little','演劇を、もう少し'],
    '가깝게 보고 싶어서.':['closer to you.','近くで見たくて。'],
    '씬업은 연극과 공연을 찾는 사람들을 위해 만들었습니다. 어떤 작품이 어디서 올라가는지, 그 무대에 누가 서는지. 흩어져 있던 정보를 한곳에 모아두면, 공연을 고르는 일이 조금은 쉬워지지 않을까 싶었어요.':['Scene up was made for people looking for plays and shows — what is on, where, and who is on stage. We thought gathering scattered information in one place might make choosing a show a little easier.','scene upは演劇や公演を探す人のために作りました。どんな作品がどこで上演され、その舞台に誰が立つのか。散らばっていた情報を一か所に集めれば、公演選びが少し楽になるのではないかと思いました。'],
    '등록된 한국 배우':['Korean actors registered','登録された韓国俳優'],
    '뮤지컬·연극 작품':['Musicals and plays','ミュージカル・演劇作品'],
    '함께 보는 영화':['Movies to watch together','一緒に見る映画'],
    '프로젝트 가치':['Project value','プロジェクトの価値'],
    '프로젝트를 통해 다양한 연극을 접할 기회를 넓히고, 더 많은 관객들이 연극을 즐기도록 참여를 증진시킵니다. 특히, 대중에게 덜 알려진 작품들과 소극장 공연 활성화에 크게 기여할 것으로 기대됩니다.':['Through this project, we broaden opportunities to encounter diverse plays and encourage more audiences to enjoy theatre. In particular, we hope to help lesser-known works and small-theatre productions thrive.','このプロジェクトを通じて多様な演劇に出会う機会を広げ、より多くの観客が演劇を楽しめるよう参加を促します。特に、あまり知られていない作品や小劇場公演の活性化に大きく貢献できると期待しています。'],
    '선택지를 넓히기':['Widening the choices','選択肢を広げる'],
    '관객의 연극 선택지를 다양화하고, 참여율을 높입니다. 유명한 작품만 반복해서 보는 게 아니라, 취향에 맞는 다른 무대도 찾을 수 있게요.':['We diversify what audiences can choose and raise participation — so it is not only famous titles again and again, but other stages that fit your taste.','観客の演劇の選択肢を多様化し、参加率を高めます。有名な作品を繰り返し見るだけでなく、好みに合う別の舞台も見つけられるように。'],
    '숨겨진 작품 알리기':['Bringing hidden works to light','隠れた作品を知らせる'],
    '숨겨진 명작과 소극장 공연의 활성화를 지원합니다. 좋은 작품이 홍보가 부족해서 묻히는 일은 조금이라도 줄이고 싶습니다.':['We support hidden masterpieces and small-theatre productions, and want fewer good works to be buried for lack of promotion.','隠れた名作と小劇場公演の活性化を支援します。良い作品が宣伝不足で埋もれることを少しでも減らしたいのです。'],
    '배우를 기록하기':['Recording the actors','俳優を記録する'],
    '무대에 선 배우들의 프로필과 출연작을 차곡차곡 모아둡니다. 한 번 본 배우의 다음 작품을 찾기 쉬워지도록요.':['We steadily collect profiles and credits of actors on stage, so the next work of an actor you have seen is easy to find.','舞台に立つ俳優のプロフィールと出演作を少しずつ集めています。一度見た俳優の次の作品を見つけやすくするために。'],
    '왜 만들었냐면':['Why we made it','なぜ作ったかというと'],
    '공연을 보러 가려고 하면, 생각보다 찾는 데 시간이 오래 걸립니다. 작품 정보는 여기저기 흩어져 있고, 소극장 공연은 아는 사람만 아는 경우가 많고요. 마음에 들었던 배우가 다음에 어떤 작품에 나오는지도 일일이 찾아봐야 합니다.':['Finding a show to see takes longer than you would think. Information is scattered, small-theatre productions are often known only to insiders, and you have to look up one by one what a favorite actor is in next.','公演を見に行こうとすると、思ったより探すのに時間がかかります。作品情報はあちこちに散らばり、小劇場公演は知る人ぞ知ることが多く、気に入った俳優が次にどんな作品に出るかも一つひとつ調べなければなりません。'],
    '그래서 직접 모아보기로 했습니다. 작품과 배우를 한곳에 정리하고, 본 공연은 기록으로 남기고, 취향에 맞는 다음 작품을 추천받을 수 있게요. 이름은 scene up, 장면이 올라간다는 뜻입니다. 무대 위 한 장면이 관객에게 닿는 순간을 생각하면서 지었어요.':['So we decided to gather it ourselves: shows and actors in one place, records of what you have seen, and recommendations for what to see next. The name is scene up — a scene rising — named while thinking of the moment a scene on stage reaches the audience.','そこで自分たちで集めることにしました。作品と俳優を一か所に整理し、見た公演は記録に残し、好みに合う次の作品をおすすめできるように。名前はscene up、シーンが上がるという意味です。舞台上の一場面が観客に届く瞬間を考えて名付けました。'],
    '씬업에서 할 수 있는 것':['What you can do on scene up','scene upでできること'],
    '작품 찾기':['Find shows','作品を探す'],
    '뮤지컬·연극·영화를 장르별로 살펴볼 수 있습니다. 뭘 볼지 모르겠으면 AI한테 상황을 말해보세요. 데이트인지, 혼자 보는지 같은 것만 알려줘도 골라줍니다.':['Browse musicals, plays, and movies by genre. If you are not sure what to watch, tell the AI your situation — a date, or going solo — and it will pick for you.','ミュージカル・演劇・映画をジャンル別に見られます。何を見るか迷ったら、AIに状況を伝えてみてください。デートか、一人で見るかだけでも選んでくれます。'],
    '배우 알아보기':['Get to know actors','俳優を知る'],
    '배우 프로필과 출연작을 확인할 수 있습니다. 대학생 배우와 신인 배우도 직접 등록할 수 있게 열어뒀어요.':['Check actor profiles and credits. Student and rookie actors can also register themselves.','俳優のプロフィールと出演作を確認できます。大学生俳優や新人俳優も直接登録できるように開いています。'],
    '기록 남기기':['Keep records','記録を残す'],
    '본 공연을 티켓처럼 남겨둘 수 있습니다. 기록이 쌓일수록 추천도 취향에 맞게 달라져요.':['Keep shows you have seen like tickets. As your records grow, recommendations adapt to your taste.','見た公演をチケットのように残せます。記録が増えるほど、おすすめも好みに合わせて変わります。'],
    '작품과 배우 정보를 한곳에 모아, 공연 고르는 일을 조금 쉽게 만들었습니다.':['We gathered show and actor information in one place to make choosing a show a little easier.','作品と俳優の情報を一か所に集め、公演選びを少し楽にしました。'],
    '관객의 연극 선택지를 다양화하고, 참여율을 높입니다.':['We diversify what audiences can choose and raise participation.','観客の演劇の選択肢を多様化し、参加率を高めます。'],
    '숨겨진 명작과 소극장 공연의 활성화를 지원합니다.':['We support hidden masterpieces and small-theatre productions.','隠れた名作と小劇場公演の活性化を支援します。'],
    '배우들의 프로필과 출연작을 모아둡니다.':['We collect actor profiles and credits.','俳優のプロフィールと出演作を集めています。'],
    '관객의 연극 선택지를 다양화하고 참여율을 높이며, 숨겨진 명작과 소극장 공연의 활성화를 지원합니다. 배우들의 프로필과 출연작도 모아둡니다.':['We diversify what audiences can choose, raise participation, and support hidden masterpieces and small-theatre productions. We also collect actor profiles and credits.','観客の演劇の選択肢を多様化して参加率を高め、隠れた名作と小劇場公演の活性化を支援します。俳優のプロフィールと出演作も集めています。'],
    '씬업 광고 안내':['Advertising on scene up','scene upの広告案内'],
    '홈 화면에 가장 먼저 뜨는 히어로 슬라이더에 공연을 올릴 수 있습니다. 방문자가 씬업에 들어오자마자 보는 자리라, 새 공연이나 티켓 오픈 소식을 알리기 좋습니다.':['Place your show in the hero slider visitors see first on the home page — a good spot to announce a new production or ticket opening.','ホーム画面で最初に表示されるヒーロースライダーに公演を掲載できます。訪問者がscene upに入ってすぐ見る場所なので、新しい公演やチケット発売のお知らせに適しています。'],
    '아직 미확정입니다.':['Not confirmed yet.','まだ未確定です。'],
    '아래 상품 구성과 가격은 확정 전 안내이며, 실제 운영 여부·가격·일정은 달라질 수 있습니다.':['The packages and prices below are preliminary; availability, pricing, and timing may change.','以下の商品構成と価格は確定前の案内であり、実際の実施可否・価格・日程は変更される場合があります。'],
    '상품':['Product','商品'],
    '기간':['Period','期間'],
    '예상 가격 (미확정)':['Estimated price (not confirmed)','予想価格（未確定）'],
    '포함 내용':['Includes','含まれる内容'],
    '홈 히어로 슬라이더':['Home hero slider','ホーム ヒーロースライダー'],
    '7일':['7 days','7日'],
    '14일':['14 days','14日'],
    '28일':['28 days','28日'],
    '이미지·제목·링크 1개 슬롯':['One slot with image, title, and link','画像・タイトル・リンク1枠'],
    '이미지·제목·링크 1개 슬롯, 소재 교체 1회':['One slot with image, title, and link, plus one creative change','画像・タイトル・リンク1枠、素材差し替え1回'],
    '히어로 슬라이더는 여러 작품이 순서대로 돌아가는 자리입니다. 슬롯 수에 따라 시작 일정이 달라질 수 있습니다.':['The hero slider rotates through several shows in turn. Start dates may vary depending on available slots.','ヒーロースライダーは複数の作品が順番に切り替わる場所です。枠数により開始日程が変わる場合があります。'],
    '공연 장면 사진이나 포스터, 제목, 연결할 링크를 보내주시면 됩니다. 소재 규격은 문의 후 안내드립니다.':['Send a production photo or poster, a title, and the link to connect. We will share creative specifications after your inquiry.','公演写真やポスター、タイトル、リンク先をお送りください。素材の仕様はお問い合わせ後にご案内します。'],
    '표시 가격은 미확정 예상가이며 부가세 별도입니다. 대학생·소극장 공연은 문의 시 할인 가능 여부를 함께 확인해드립니다.':['The prices shown are unconfirmed estimates and exclude VAT. For student and small-theatre productions, ask us about possible discounts.','表示価格は未確定の予想価格で、税別です。大学生・小劇場公演は、お問い合わせ時に割引の可否も確認いたします。'],
    '광고 문의하기':['Ask about advertising','広告について問い合わせる'],
    '궁금한 게 있으면 물어보세요.':['Ask us anything.','気になることがあれば聞いてください。'],
    '배우 등록이나 공연 등록, 그 외 어떤 문의든 괜찮습니다. 확인하고 답장드릴게요.':['Actor registration, show registration, or anything else — we will check and reply.','俳優登録や公演登録、その他どんなお問い合わせでも大丈夫です。確認して返信します。'],
    '궁금한 점, 전하고 싶은 이야기, 제휴·제작 제안까지 편하게 남겨주세요. 접수된 문의는 관리자페이지에서 확인하고 답변드립니다.':['Questions, stories you want to share, or partnership and production proposals — leave them here. We check inquiries on the admin page and reply.','気になる点、伝えたい話、提携・制作の提案まで気軽に残してください。受け付けたお問い合わせは管理者ページで確認して回答します。'],
    '비로그인으로도 문의할 수 있어요. 답변 확인을 위해 연락처를 남겨주세요. 로그인하면 내 문의 내역을 볼 수 있습니다.':['You can contact us without logging in. Please leave contact details so we can reply. Log in to see your inquiry history.','ログインしなくてもお問い合わせできます。回答確認のため連絡先を残してください。ログインするとお問い合わせ履歴が見られます。'],
    '배우 등록':['Actor registration','俳優登録'], '연락처':['Contact','連絡先'],
    '문의 답변을 위해 입력한 정보를 사용하는 데 동의합니다.':['I agree to the use of the information I entered for replying to my inquiry.','お問い合わせへの回答のために入力した情報を使用することに同意します。'],
    '로그인하면 서버에 저장된 내 문의와 답변을 확인할 수 있어요. 아래는 이 브라우저에서 보낸 문의입니다.':['Log in to see your inquiries and replies saved on the server. Below are inquiries sent from this browser.','ログインするとサーバーに保存されたお問い合わせと回答を確認できます。下はこのブラウザから送ったお問い合わせです。'],
    '이름 또는 닉네임':['Name or nickname','名前またはニックネーム'],
    '문의 제목을 입력하세요':['Enter an inquiry title','お問い合わせのタイトルを入力してください'],
    '궁금한 점이나 전하고 싶은 이야기를 적어주세요.':['Write your question or story.','気になる点や伝えたい話を書いてください。'],
    '답변 받을 이메일 또는 전화번호':['Email or phone number for our reply','回答を受け取るメールまたは電話番号'],
    '로그인 후 내 정보를 수정할 수 있습니다':['Log in to edit your info','ログイン後に会員情報を編集できます'],
    '회원가입 또는 로그인 후 이름, 프로필 이미지, 관심 장르와 알림 설정을 관리하세요.':['Sign up or log in to manage your name, profile image, favorite genres, and notification settings.','登録またはログイン後、名前、プロフィール画像、関心ジャンル、通知設定を管理できます。'],
    '수정할 배우 프로필을 찾을 수 없습니다.':['We could not find the actor profile to edit.','編集する俳優プロフィールが見つかりません。'],
    '마이페이지에서 내 배우 프로필을 다시 선택해주세요.':['Please choose your actor profile again from My page.','マイページで俳優プロフィールを選び直してください。'],
    '로그인 후 마이페이지를 확인하세요':['Log in to see your page','ログイン後にマイページを確認してください'],
    '찜한 공연, 최애 배우, 예매 내역, 쿠폰과 후기를 한곳에서 관리할 수 있습니다.':['Manage saved shows, favorite actors, bookings, coupons, and reviews in one place.','保存した公演、お気に入り俳優、予約履歴、クーポン、レビューをまとめて管理できます。'],
    '♥ 찜한 공연':['♥ Saved shows','♥ 保存した公演'], '활동 포인트':['Activity points','活動ポイント'],
    '배우 등록 신청하기':['Apply for actor registration','俳優登録を申請する'],
    '제작사 공연을 업로드하세요. 공연 일시·장소·시간, 출연 배우와 제작진까지 입력하면 관리자 승인 후 공개됩니다.':['Upload a show. Enter the date, venue, time, cast, and crew — it will be published after admin approval.','公演をアップロードしてください。日時・場所・時間、出演俳優と制作陣まで入力すると、管理者の承認後に公開されます。'],
    '로그인해주세요':['Please log in','ログインしてください'],
    '공연 업로드는 제작사 회원만 신청할 수 있습니다. 신청한 공연은 관리자 승인 후 공개됩니다.':['Only production-company members can submit a show. Submitted shows are published after admin approval.','公演は制作会社会員のみ申請できます。申請した公演は管理者の承認後に公開されます。'],
    '제작사 회원만 가능해요':['Production-company members only','制作会社会員のみ利用できます'],
    '공연 업로드는 제작사로 회원가입한 회원에게만 열려 있습니다.':['Show upload is open only to members who signed up as a production company.','公演アップロードは制作会社として登録した会員のみ利用できます。'],
    '회원가입':['Sign up','会員登録'],
    '공연 업로드':['Upload a show','公演アップロード'],
    '신청한 공연은 관리자 승인 후 홈·장르·검색에 공개됩니다.':['Submitted shows appear on Home, Genres, and Search after admin approval.','申請した公演は管理者の承認後、ホーム・ジャンル・検索に公開されます。'],
    '공연 기본 정보':['Show basics','公演の基本情報'], '공연명':['Show title','公演名'], '부제':['Subtitle','副題'],
    '공연 유형':['Show type','公演タイプ'], '세부 장르':['Sub-genres','サブジャンル'],
    '공연 시작일':['Start date','公演開始日'], '공연 종료일':['End date','公演終了日'],
    '공연 일시·회차':['Dates and times','公演日時・回次'], '러닝타임':['Running time','上演時間'],
    '공연 장소':['Venue','公演場所'], '공연장 주소':['Venue address','劇場住所'],
    '관람 연령':['Age guidance','観覧年齢'], '예매 링크':['Booking link','予約リンク'],
    '포스터':['Poster','ポスター'], '＋ 포스터 사진 업로드':['＋ Upload poster photo','＋ ポスター写真をアップロード'],
    '또는 포스터 이미지 주소':['Or poster image URL','またはポスター画像URL'],
    '세로형 포스터가 좋아요. 사진은 자동으로 줄여서 저장됩니다.':['A portrait poster works best. Photos are resized automatically.','縦型ポスターがおすすめです。写真は自動で縮小して保存されます。'],
    '한줄 소개':['One-line intro','一言紹介'], '운영·예매 안내':['Visitor and booking info','運営・予約案内'],
    '공지사항':['Notices','お知らせ'], '출연 배우':['Cast','出演俳優'],
    '동명이인이 있을 수 있어 프로필 사진과 소속·대표작을 보고 선택하세요. 선택한 배우마다 맡은 역을 입력할 수 있습니다.':['There may be actors with the same name, so check the photo, agency, and key works. You can enter a role for each selected actor.','同名の俳優がいる場合があるので、プロフィール写真と所属・代表作を見て選んでください。選んだ俳優ごとに役名を入力できます。'],
    '아직 선택한 배우가 없습니다. 아래에서 검색해 프로필을 눌러 선택하세요.':['No actors selected yet. Search below and tap a profile to select.','まだ選んだ俳優がいません。下で検索してプロフィールを押して選んでください。'],
    '목록에 없는 배우 직접 입력':['Add an actor not in the list','リストにない俳優を直接入力'],
    '역할':['Role','役割'], '배우 추가':['Add actor','俳優を追加'],
    '제작사·제작진':['Company and crew','制作会社・制作陣'], '제작사 이름':['Company name','制作会社名'],
    '제작':['Producer','制作'], '연출':['Director','演出'], '작가·극본':['Writer','作家・脚本'],
    '작곡·음악감독':['Composer / Music director','作曲・音楽監督'], '안무':['Choreography','振付'],
    '음향':['Sound','音響'], '조명':['Lighting','照明'], '무대':['Stage','舞台'], '의상':['Costume','衣装'],
    '분장':['Makeup','メイク'], '영상':['Video','映像'], '소품':['Props','小道具'],
    '무대감독':['Stage manager','舞台監督'], '기획':['Planning','企画'], '홍보·마케팅':['PR / Marketing','広報・マーケティング'],
    '기타 제작진':['Other crew','その他制作陣'], '기본 가격 (원)':['Base price (KRW)','基本料金（ウォン）'],
    '등급별 가격':['Prices by grade','等級別料金'], '공연 등록 신청하기':['Submit show','公演登録を申請する'],
    '내 공연':['My shows','私の公演'], '등록 신청':['Applications','登録申請'],
    '아직 업로드한 공연이 없습니다.':['No shows uploaded yet.','まだアップロードした公演がありません。'],
    '영문 제목·시즌명 등':['English title, season name, etc.','英語タイトル・シーズン名など'],
    '예: 화~금 19:30, 토·일 14:00/18:30':['e.g. Tue–Fri 19:30, Sat–Sun 14:00/18:30','例：火〜金 19:30、土・日 14:00/18:30'],
    '예: 150분 (인터미션 20분)':['e.g. 150 min (20 min intermission)','例：150分（休憩20分）'],
    '네이버지도 검색에 사용됩니다':['Used for Naver Map search','NAVER地図検索に使用されます'],
    '예: 8세 이상 관람가능':['e.g. Ages 8 and up','例：8歳以上観覧可能'],
    '공연을 한 줄로 소개해주세요':['Introduce the show in one line','公演を一言で紹介してください'],
    '줄거리와 공연 소개를 적어주세요':['Write the synopsis and show introduction','あらすじと公演紹介を書いてください'],
    '예매 오픈, 운영 시간 등':['Ticket opening, hours, etc.','予約開始、運営時間など'],
    '한 줄에 하나씩 입력하세요':['Enter one per line','1行に1つずつ入力してください'],
    '배우 이름·소속사·학교·대표작 검색':['Search actor name, agency, school, key works','俳優名・所属事務所・学校・代表作を検索'],
    '배우 이름':['Actor name','俳優名'], '예: 주인공 역':['e.g. Lead role','例：主人公役'],
    '제작 이름':['Producer name','制作名'], '연출 이름':['Director name','演出名'],
    '작가·극본 이름':['Writer name','作家・脚本名'], '작곡·음악감독 이름':['Composer / music director name','作曲・音楽監督名'],
    '안무 이름':['Choreographer name','振付名'], '음향 이름':['Sound designer name','音響名'],
    '조명 이름':['Lighting designer name','照明名'], '무대 이름':['Stage designer name','舞台名'],
    '의상 이름':['Costume designer name','衣装名'], '분장 이름':['Makeup designer name','メイク名'],
    '영상 이름':['Video designer name','映像名'], '소품 이름':['Props designer name','小道具名'],
    '무대감독 이름':['Stage manager name','舞台監督名'], '기획 이름':['Planner name','企画名'],
    '홍보·마케팅 이름':['PR / marketing name','広報・マーケティング名'],
    '한 줄에 하나씩 예: 조연출 홍길동':['One per line, e.g. Assistant director Hong Gil-dong','1行に1つずつ 例：演出助手 ホン・ギルドン'],
    '예: 90000':['e.g. 90000','例：90000'],
    '포인트':['Points','ポイント'], '제작사 · 내 공연':['My shows','私の公演'],
    '제작사 회원만 Upload에서 공연을 올릴 수 있고, 관리자 승인 후 공개됩니다.':['Only production-company members can submit a show from Upload; it is published after admin approval.','制作会社会員のみUploadから公演を申請でき、管理者の承認後に公開されます。'],
    '가입할 때 고른 작품·장르·배우와 찜·최애·관람·조회·검색 기록을 분석한 결과입니다. 메인 페이지 추천에 반영됩니다.':['Based on the works, genres, and actors you picked at signup, plus saves, favorites, viewing, browsing, and search history. It shapes recommendations on the home page.','登録時に選んだ作品・ジャンル・俳優と、保存・お気に入り・観覧・閲覧・検索記録を分析した結果です。メインページのおすすめに反映されます。'],
    '아직 취향 데이터가 없어요. 좋아하는 작품을 골라보세요.':['No taste data yet. Pick some works you like.','まだ好みデータがありません。好きな作品を選んでみてください。'],
    '아직 취향 데이터가 없어요. 좋아하는 작품을 고르거나, 찜·관람·검색 기록이 쌓이면 취향이 만들어져요.':['No taste data yet. Pick works you like, or your taste will form as saves, viewing, and search history build up.','まだ好みデータがありません。好きな作品を選ぶか、保存・観覧・検索記録が積み重なると好みが作られます。'],
    '보낸 후원':['Donations sent','送った応援'],
    '후원 기능은 아직 준비 중입니다. 열리면 후원금은 씬업 운영 계좌로 수령한 뒤 수수료 1%를 제외한 99%가 배우 정산 계좌로 정산됩니다. 지금은 실제 돈이 오가지 않습니다.':['Donations are coming soon. When they open, funds will be received into the scene up operating account, then 99% will be paid to the actor after a 1% fee. No real money moves yet.','応援機能はまだ準備中です。開始後はscene up運営口座で受け取り、手数料1%を除く99%が俳優の精算口座に支払われます。今は実際のお金は動きません。'],
    '최애 배우 프로필에서 후원하기를 눌러보세요.':['Try Donate on a favorite actor’s profile.','お気に入り俳優のプロフィールで応援を押してみてください。'],
    '아직 찜한 작품이 없습니다.':['No saved shows yet.','まだ保存した作品がありません。'],
    '마음에 드는 공연과 영화에 하트를 눌러보세요.':['Tap the heart on shows and movies you like.','気に入った公演や映画にハートを押してみてください。'],
    '예매를 완료하면 포인트가 적립됩니다.':['Complete a booking to earn points.','予約を完了するとポイントが貯まります。'],
    '공연 예매하기':['Book a show','公演を予約する'],
    '봤던 공연과 영화를 등록하면 씬업 탑승권 카드로 남습니다.':['Register shows and movies you have seen to keep them as scene up boarding-pass cards.','見た公演や映画を登録すると、scene upの搭乗券カードとして残ります。'],
    '티켓 사진을 올리면 작품·날짜·공연장·좌석을 읽어 아래 폼을 채워드려요. 사진은 이 기기의 브라우저에서만 분석되고 서버로 전송되지 않습니다.':['Upload a ticket photo and we will read the title, date, venue, and seat to fill the form below. The photo is analyzed only in this browser and never sent to a server.','チケット写真をアップロードすると、作品・日付・劇場・座席を読み取って下のフォームに入力します。写真はこのブラウザでのみ分析され、サーバーへ送信されません。'],
    '공연장 / 극장':['Venue / Theatre','劇場'], '별점 (선택)':['Rating (optional)','評価（任意）'],
    '아직 관람 기록이 없습니다.':['No viewing records yet.','まだ観覧記録がありません。'],
    '봤던 작품을 등록해 탑승권으로 남겨보세요.':['Register a work you have seen and keep it as a boarding pass.','見た作品を登録して搭乗券として残してみてください。'],
    '후기를 작성하면 100P가 적립되고, 후기 3개마다 감사 쿠폰이 지급됩니다.':['Write a review to earn 100P, and get a thank-you coupon for every 3 reviews.','レビューを書くと100Pが貯まり、レビュー3件ごとに感謝クーポンがもらえます。'],
    '아직 등록한 최애 배우가 없습니다.':['No favorite actors registered yet.','まだ登録したお気に入り俳優がいません。'],
    '포인트와 쿠폰은 가입 시 지급되지 않습니다. 예매 완료와 후기 작성 같은 활동으로 모을 수 있습니다.':['Points and coupons are not given at signup. Earn them through activities like bookings and reviews.','ポイントとクーポンは登録時にはもらえません。予約完了やレビュー作成などの活動で集められます。'],
    '아직 보유한 쿠폰이 없습니다.':['No coupons yet.','まだ保有クーポンがありません。'],
    '예매와 후기 활동으로 쿠폰을 모아보세요.':['Collect coupons through bookings and reviews.','予約やレビュー活動でクーポンを集めてみてください。'],
    '누적 구매금':['Total spent','累計購入金額'],
    '아직 받은 알림이 없습니다.':['No notifications yet.','まだ通知はありません。'],
    '마이페이지 메뉴':['My page menu','マイページメニュー'],
    '작품명을 검색하세요 (예: 오페라의 유령)':['Search by title (e.g. The Phantom of the Opera)','作品名を検索（例：オペラ座の怪人）'],
    '예: 블루스퀘어 우리은행홀':['e.g. Blue Square Woori Bank Hall','例：ブルースクエア ウリ銀行ホール'],
    '예: 1층 8열 12번':['e.g. 1F Row 8 Seat 12','例：1階8列12番'],
    '그날의 장면을 한 줄로 남겨보세요':['Leave that day’s scene in one line','あの日のシーンを一言で残してみてください'],
    '관람 후기를 남겨주세요':['Leave a review','観覧レビューを残してください'],
    '대시보드':['Dashboard','ダッシュボード'], '등록 검토':['Application review','登録審査'],
    '제작사 승인':['Producer approval','制作会社承認'], '배우 본인 확인':['Actor identity check','俳優本人確認'],
    '공연 검토':['Show review','公演審査'], '공연·영화':['Shows & movies','公演・映画'],
    '후원 관리':['Donations','応援管理'], '문의 관리':['Inquiries','お問い合わせ管理'],
    '예매·후기':['Bookings & reviews','予約・レビュー'], '데이터·설정':['Data & settings','データ・設定'],
    '마이페이지로 돌아가기':['Back to My page','マイページに戻る'],
    '씬업은 서버(Supabase)와 연동되어 있습니다. 배우 등록 검토·승인, 회원, 알림 데이터는 서버 기준으로 관리되며 다른 기기나 방문자의 신청도 이곳에 모입니다. 연결이 끊기면 이 브라우저에 저장된 사본으로 표시됩니다.':['Scene up is connected to the server (Supabase). Actor applications, members, and notifications are managed on the server, so submissions from other devices and visitors gather here. If the connection drops, a copy saved in this browser is shown.','scene upはサーバー（Supabase）と連携しています。俳優登録の審査・承認、会員、通知データはサーバー基準で管理され、他の端末や訪問者の申請もここに集まります。接続が切れた場合はこのブラウザに保存されたコピーが表示されます。'],
    '공개 배우':['Public actors','公開俳優'], '검토 대기':['Awaiting review','審査待ち'],
    '배우 등록 신청':['Actor applications','俳優登録申請'], '등록 배우':['Registered actors','登録俳優'],
    '제작사 승인 대기':['Producer approvals pending','制作会社承認待ち'], '제작사 회원가입':['Producer signups','制作会社登録'],
    '배우 본인 확인 대기':['Identity checks pending','本人確認待ち'], '기존 배우 페이지 연결':['Existing actor page links','既存俳優ページ連携'],
    '공연 검토 대기':['Show reviews pending','公演審査待ち'], '제작사 공연 업로드':['Show submissions','公演申請'],
    '최근 검토 대기':['Recently awaiting review','最近の審査待ち'], '전체 검토하기':['Review all','すべて審査する'],
    '검토 대기 중인 배우 등록 신청이 없습니다.':['No actor applications awaiting review.','審査待ちの俳優登録申請はありません。'],
    '관리자 메뉴':['Admin menu','管理者メニュー'],
    '정사각형으로 자동 크롭됩니다.':['Auto-cropped to a square.','正方形に自動で切り抜かれます。'],
    '이메일은 계정 식별자로 사용되어 변경할 수 없습니다.':['Email is your account identifier and cannot be changed.','メールはアカウント識別子として使われるため変更できません。'],
    '선택한 분야는 맞춤 추천에 반영됩니다.':['Selected fields shape your personalized recommendations.','選んだ分野はおすすめに反映されます。'],
    '공연 알림':['Show notifications','公演通知'],
    '관심 공연의 티켓 오픈과 일정 소식을 받습니다.':['Get ticket-opening and schedule news for shows you care about.','関心のある公演のチケット発売や日程のお知らせを受け取ります。'],
    '배우 알림':['Actor notifications','俳優通知'],
    '최애 배우와 내 배우 프로필 검토 소식을 받습니다.':['Get news about favorite actors and your actor profile review.','お気に入り俳優や自分の俳優プロフィール審査のお知らせを受け取ります。'],
    '이메일·문자로 이벤트와 혜택 소식을 받습니다. (선택)':['Get event and benefit news by email and SMS. (Optional)','メール・SMSでイベントや特典のお知らせを受け取ります。（任意）'],
    '변경하지 않으려면 아래 칸을 비워두세요.':['Leave the fields below blank if you do not want to change it.','変更しない場合は下の欄を空にしてください。'],
    '탈퇴하면 계정 정보와 포인트·쿠폰, 찜, 예매, 후기, 관람 기록과 배우 등록 신청 데이터가 삭제됩니다. 되돌릴 수 없습니다.':['Deleting your account removes your account info, points and coupons, saves, bookings, reviews, viewing records, and actor application data. This cannot be undone.','退会するとアカウント情報とポイント・クーポン、保存、予約、レビュー、観覧記録、俳優登録申請データが削除されます。元に戻せません。'],
    '탈퇴 확정':['Confirm account deletion','退会を確定'],
    '4자 이상':['4+ characters','4文字以上'],
    '확인을 위해 현재 비밀번호를 입력하세요':['Enter your current password to confirm','確認のため現在のパスワードを入力してください'],
    '공연 상세':['Show details','公演詳細'], '배우 상세':['Actor details','俳優詳細'],
    '씬업 안내':['About scene up','scene up案内'], '인기 작품 슬라이더':['Popular shows slider','人気作品スライダー'],
    '이전 작품':['Previous show','前の作品'], '다음 작품':['Next show','次の作品'], '슬라이드 선택':['Choose slide','スライド選択'],
    '프로필 사진 일러스트':['Profile photo illustration','プロフィール写真イラスト'],
    '예: 2020':['e.g. 2020','例：2020'], '예: 175':['e.g. 175','例：175'], '예: 65':['e.g. 65','例：65'],
    '작품 연도':['Work year','作品の年'], '작품명':['Work title','作品名'], '작품 줄 삭제':['Remove work row','作品行を削除'],
    'NOL에서 예매 ↗':['Book on NOL ↗','NOLで予約 ↗'], '기간':['Period','期間'], '공연 시간':['Running time','公演時間'],
    'NOL 티켓에서 실시간 잔여석 확인 ↗':['Check live seat availability on NOL Ticket ↗','NOLチケットでリアルタイム残席を確認 ↗'],
    '오픈예정 · 공지사항':['Opening soon · Notices','発売予定・お知らせ'],
    '종합 점수':['Overall score','総合スコア'], '인기':['Popularity','人気'], '작품성':['Artistry','作品性'],
    '접근성':['Accessibility','アクセス'], '화제성':['Buzz','話題性'],
    '로그인하고 취향을 고르면 취향 매칭도를 보여드려요.':['Log in and pick your taste to see your match score.','ログインして好みを選ぶと、好みマッチ度を表示します。'],
    '씬업에 등록된 작품 데이터(순위·평점·캐스팅·기간·가격 등)를 바탕으로 계산한 분석입니다.':['Analysis calculated from show data registered on scene up (ranking, ratings, cast, period, prices, etc.).','scene upに登録された作品データ（ランキング・評価・キャスト・期間・料金など）をもとに計算した分析です。'],
    '무대':['Stage','舞台'],
    '위 배치도는 좌석등급 구성을 보여주는 예시 도식입니다. 실제 좌석 위치와 회차별 잔여석은 예매처에서 실시간으로 확인하세요.':['This chart is an example diagram of seat grades. Check actual seat locations and live availability at the booking site.','この配置図は座席等級の構成を示す例示図です。実際の座席位置と回次ごとの残席は予約サイトでリアルタイムに確認してください。'],
    '예매 가능 시간':['Booking window','予約可能時間'], '운영 시간':['Hours','運営時間'],
    '티켓 수령':['Ticket pickup','チケット受取'], '주최/주관':['Host / Organizer','主催／主管'],
    '취소 · 환불 규정':['Cancellation · Refund policy','キャンセル・払い戻し規定'],
    '서버 댓글을 불러오지 못해 이 브라우저에 저장된 댓글만 보여요. 댓글 테이블이 준비되면 모두에게 공개됩니다.':['We could not load server comments, so only comments saved in this browser are shown. Once the comments table is ready, they will be public to everyone.','サーバーコメントを読み込めなかったため、このブラウザに保存されたコメントのみ表示しています。コメントテーブルが準備できれば全員に公開されます。'],
    '뒤로가기':['Go back','戻る'], '좌석 배치도 예시':['Example seat chart','座席配置図の例'],
    '안녕하세요 배우':['Hello, actor','こんにちは、俳優'], '님':['','さん'],
    '직업':['Occupation','職業'], '공연 보러 가기':['Go see a show','公演を見に行く'],
    '응원 메시지와 함께 후원하는 기능이 준비 중이에요.':['Donating with a support message is coming soon.','応援メッセージと一緒に支援する機能を準備中です。'],
    '출연 중':['Now appearing','出演中'], '함께 출연 중':['Appearing together','共演中'],
    '활동 지표':['Activity index','活動指標'], '경력':['Career','キャリア'], '활동량':['Activity','活動量'],
    '최근 활동':['Recent activity','最近の活動'], '분야 다양성':['Field diversity','分野の多様性'],
    '데뷔 연차':['Years since debut','デビュー年数'], '등록 대표작':['Registered key works','登録代表作'],
    '최근 대표작':['Latest key work','最近の代表作'], '출연 중인 작품':['Works now appearing in','出演中の作品'],
    '씬업에 등록된 배우 데이터(데뷔·대표작·분야·현재 출연작 등)를 바탕으로 계산한 분석입니다.':['Analysis calculated from actor data registered on scene up (debut, key works, fields, current works, etc.).','scene upに登録された俳優データ（デビュー・代表作・分野・現在出演作など）をもとに計算した分析です。'],
    '사진 크게 보기':['View photo larger','写真を大きく見る'],
    '씬업 scene up | 뮤지컬·연극·영화와 배우를 연결하는 공연 플랫폼':['scene up | A stage platform connecting musicals, plays, movies, and actors','scene up | ミュージカル・演劇・映画と俳優をつなぐ公演プラットフォーム'],
    '배우 프로필 | 씬업 scene up':['Actor profiles | scene up','俳優プロフィール | scene up'],
    '관리자 | 씬업 scene up':['Admin | scene up','管理者 | scene up'],
    '문의하기 | 씬업 scene up':['Contact | scene up','お問い合わせ | scene up'],
    '내 정보 수정 | 씬업 scene up':['Edit my info | scene up','会員情報編集 | scene up'],
    '내 배우 프로필 수정 | 씬업 scene up':['Edit my actor profile | scene up','俳優プロフィール編集 | scene up'],
    '장르별 공연 찾기 | 씬업 scene up':['Find shows by genre | scene up','ジャンル別公演検索 | scene up'],
    '마이페이지 | 씬업 scene up':['My page | scene up','マイページ | scene up'],
    '배우 등록하기 | 씬업 scene up':['Register as an actor | scene up','俳優登録 | scene up'],
    'Upload · 공연 업로드 | 씬업 scene up':['Upload a show | scene up','公演アップロード | scene up'],
    'About | 씬업 scene up':['About | scene up','About | scene up'],
    '관리자 권한 관리':['Admin roles','管理者権限管理'],
    '최종 관리자만 관리자 권한을 부여·회수할 수 있습니다. 부여받은 관리자는 검토·문의 답변 등 일반 관리 기능을 사용할 수 있지만, 데이터·설정은 최종 관리자만 사용할 수 있습니다.':['Only the final admin can grant or revoke admin roles. Delegated admins can use general management features such as reviews and inquiry replies, but Data & settings is for the final admin only.','最終管理者のみが管理者権限を付与・回収できます。付与された管理者は審査・お問い合わせ回答など一般管理機能を使えますが、データ・設定は最終管理者のみ使用できます。'],
    '회원 이메일':['Member email','会員メール'], '관리자 권한 부여':['Grant admin role','管理者権限を付与'],
    '최종 관리자':['Final admin','最終管理者'], '권한 회수':['Revoke role','権限を回収'],
    '데이터·설정은 최종 관리자만 사용할 수 있습니다.':['Data & settings is for the final admin only.','データ・設定は最終管理者のみ使用できます。'],
    '최근 검색어 삭제':['Delete recent search','最近の検索を削除'],
    '인기 검색어 슬라이드':['Popular searches slider','人気検索スライダー'],
    '이전 인기 검색어':['Previous popular search','前の人気検索'], '다음 인기 검색어':['Next popular search','次の人気検索'],
'로맨스 작품 더 보기':['More Romance works','ロマンス作品をもっと見る'],
    '코미디 작품 더 보기':['More Comedy works','コメディ作品をもっと見る'],
    '드라마 작품 더 보기':['More Drama works','ドラマ作品をもっと見る'],
    '공포 작품 더 보기':['More Horror works','ホラー作品をもっと見る'],
    '스릴러 작품 더 보기':['More Thriller works','スリラー作品をもっと見る'],
    '판타지 작품 더 보기':['More Fantasy works','ファンタジー作品をもっと見る'],
    '시대/역사 작품 더 보기':['More Period / History works','時代／歴史作品をもっと見る'],
    '장르 공연':['genre shows','ジャンル公演'], '에 올라 있는 작품이에요.':['ranked work.','にランクインしている作品です。'],
    '관람객 평점':['Audience rating','観客評価'], '장르 평균':['genre average','ジャンル平均'],
    '보다 높아요':['higher than average','より高いです'], '과 비슷한 수준이에요':['about the same level','と同程度です'],
    '지금':['Now','今'], '남았어요.':['left.','残っています。'], '종료까지':['until it ends','終了まで'],
    '이미 종료된 작품이라, 비슷한 작품을 함께 살펴보는 걸 추천해요.':['This work has ended, so we recommend browsing similar works.','すでに終了した作品なので、似た作品も一緒に見ることをおすすめします。'],
    '최근에 새로 올라온 신작이라 지금 보기 좋은 타이밍이에요.':['It is a newly added work, so now is a good time to see it.','最近追加された新作なので、今見るのに良いタイミングです。'],
    '등록 대표작 기준':['Based on registered key works','登録代表作基準'],
    '작품이':['works','作品が'], '으로 가장 많아요':['is the most','で最も多いです'],
    '중심으로 활동하는 배우예요.':['is the main field of this actor.','を中心に活動する俳優です。'],
    '데뷔해':['debuted','デビューし'], '경력을 쌓아 왔어요.':['of career built up.','のキャリアを積んできました。'],
    '데뷔한':['debuted','デビューした'], '배우예요.':['actor.','俳優です。'],
    '에 출연 중이라 무대에서 만날 수 있어요.':['now appearing, so you can see them on stage.','に出演中なので舞台で会えます。'],
    '외':['and','他'],
    '최근 5년 사이 대표작':['Key works in the last 5 years','最近5年間の代表作'],
    '이 등록될 만큼 활발히 활동 중이에요.':['registered — actively working.','が登録されるほど活発に活動中です。'],
    '등록된 대표작 기준 최근 작품은':['Based on registered key works, the latest work is from','登録代表作基準で最近の作品は'],
    '작품이에요.':['work.','作品です。'],
    '대학생 배우로 등록되어 있어요':['Registered as a student actor','大学生俳優として登録されています'],
    '대표작':['Key works','代表作'],
    '이 등록된 필모그래피가 탄탄한 배우예요.':['registered — a solid filmography.','が登録された、フィルモグラフィーの厚い俳優です。'],
    '배우가 출연해 취향 일치도가 높아요.':['appears in it, so your taste match is high.','が出演しているため好みマッチ度が高いです。'],
    '씬업에 등록된 배우':['Actors registered on scene up','scene upに登録された俳優'],
    '이 출연하는 캐스팅이 탄탄한 작품이에요.':['in the cast — a strong lineup.','が出演する、キャスティングの厚い作品です。'],
    '개막까지':['until opening','開幕まで'], '개봉까지':['until release','公開まで'],
    '남은 기대작이에요.':['left — an anticipated work.','残った期待作です。'],
    '최저가':['Lowest price','最安値'],
    '로 전체 공연 평균보다 부담이 적은 편이에요.':['— lighter on the wallet than the average show.','で、全公演平均より負担が少ないほうです。'],
    '이 브라우저에서':['In this browser','このブラウザで'], '살펴본 작품이에요.':['times viewed.','回見た作品です。'],
    '같은':['Same','同じ'], '장르':['Genre','ジャンル'],
    '기본':['Base','基本'], '승인 등록':['approved registrations','承認登録'],
    '승인':['Approved','承認'], '반려':['Rejected','却下'], '대기':['Pending','待機'],
    '서버 연동 기준':['Server-based','サーバー連携基準'], '이 브라우저 기준':['This browser','このブラウザ基準'],
    '뮤지컬·연극':['Musicals and plays','ミュージカル・演劇'], '상영 중·개봉 예정':['Now showing · Coming soon','上映中・公開予定'],
    '배우 등록 신청 상태와 공개 프로필을 관리할 수 있습니다. 승인된 배우의 일반 정보 수정은 즉시 반영되고, 이름·사진 변경은 관리자 재검토 후 공개됩니다.':['Manage your actor application status and public profile. General info changes for approved actors apply instantly; name and photo changes are published after admin review.','俳優登録申請の状態と公開プロフィールを管理できます。承認された俳優の一般情報の変更はすぐ反映され、名前・写真の変更は管理者の再審査後に公開されます。'],
    '새 배우를 더 신청할 수 있어요.':['You can apply for another actor.','新しい俳優をさらに申請できます。'],
    '공개 프로필 보기':['View public profile','公開プロフィールを見る'],
    '프로필 수정':['Edit profile','プロフィール編集'], '수정 후 다시 제출':['Edit and resubmit','修正して再提出'],
    '신청 내용 수정':['Edit application','申請内容を編集'],
    '고른 작품':['Picked works','選んだ作品'],
    '관리자 검토 후 배우 목록에 공개됩니다.':['Published in the actor list after admin review.','管理者の審査後、俳優リストに公開されます。'],
    '반려 사유':['Rejection reason','却下理由'],
    '사유가 입력되지 않았습니다.':['No reason was entered.','理由が入力されていません。'],
    '사유 미입력':['No reason entered','理由未入力'],
    '관리자 승인 후 공연 목록·검색에 공개됩니다.':['Published in show listings and search after admin approval.','管理者の承認後、公演リスト・検索に公開されます。'],
    '출연':['Cast','出演'], '공개 공연 보기':['View published show','公開公演を見る'],
    '수정 후 다시 신청':['Edit and reapply','修正して再申請'],
    '신청':['Applications','申請'],
    '검색 결과가 없습니다. 다른 키워드로 검색해보세요.':['No results. Try another keyword.','検索結果がありません。別のキーワードで検索してみてください。'],
    '찜 목록에서 제거했습니다.':['Removed from your saved list.','保存リストから削除しました。'],
    '찜 목록에 추가했습니다.':['Added to your saved list.','保存リストに追加しました。'],
    '로그아웃되었습니다.':['You have been logged out.','ログアウトしました。'],
    '로그아웃하시나요?':['Do you want to log out?','ログアウトしますか？'],
    '명':[' people','名'], '개':['','件'], '편':[' works','作品'], '건':[' items','件'],
    '전체 연도':['All years','全年'], '공연 예정':['Upcoming','公演予定'], '공연 중':['Now playing','公演中'],
    '공연 종료':['Ended','公演終了'], '개봉 예정':['Coming soon','公開予定'], '상영 중':['Now showing','上映中'],
    '장르 목록':['Genre list','ジャンル一覧'], '세분 장르':['Sub-genres','サブジャンル'],
    '작품 상태와 정렬':['Work status and sorting','作品状態と並び替え'], '공연 상태':['Show status','公演状態'],
    '공연 연도':['Show year','公演年'], '작품 정렬':['Sort works','作品の並び替え'],
    'About | 씬업 scene up':['About | scene up','About | scene up'],
    '비밀번호 확인':['Confirm password','パスワード確認'],
    '스릴러 뮤지컬':['Thriller musical','スリラーミュージカル'], '코미디 뮤지컬':['Comedy musical','コメディミュージカル'],
    '판타지 뮤지컬':['Fantasy musical','ファンタジーミュージカル'], '공포 뮤지컬':['Horror musical','ホラーミュージカル'],
    '로맨스 뮤지컬':['Romance musical','ロマンスミュージカル'], '드라마 뮤지컬':['Drama musical','ドラマミュージカル'],
    '시대/역사 뮤지컬':['Period / History musical','時代／歴史ミュージカル'],
    '죽은 전 부인의 그림자가 지배하는 저택, 고딕 로맨스 스릴러.':['A mansion ruled by the shadow of a dead former wife — a gothic romance thriller.','亡くなった前妻の影が支配する邸宅、ゴシック・ロマンス・スリラー。'],
    '재즈와 범죄, 유명세가 뒤섞인 1920년대 시카고의 블랙 코미디.':['A black comedy of 1920s Chicago, where jazz, crime, and fame collide.','ジャズと犯罪、名声が入り混じる1920年代シカゴのブラックコメディ。'],
    '디즈니 애니메이션의 한국 초연, 엘사와 안나 자매의 이야기.':['The Korean premiere of the Disney animation — the story of sisters Elsa and Anna.','ディズニーアニメーションの韓国初演、エルサとアナ姉妹の物語。'],
    '아이들과 함께하기 위해 할머니로 변장한 아빠의 소동극.':['A dad disguises himself as a grandmother to be with his kids — a delightful farce.','子どもたちと一緒にいるためにおばあさんに変装したパパの騒動劇。'],
    '복수에 사로잡힌 이발사의 잔혹한 이야기, 10주년 시즌.':['The brutal story of a barber consumed by revenge — the 10th anniversary season.','復讐に取り憑かれた理髪師の残酷な物語、10周年シーズン。'],
    '40주년 스페셜 시즌으로 돌아온 앤드루 로이드 웨버의 대표작':['Andrew Lloyd Webber’s signature work returns for its 40th anniversary special season','40周年スペシャルシーズンで戻ってきたアンドリュー・ロイド・ウェバーの代表作'],
    // 전 페이지 점검에서 발견한 누락 UI 문구 (부분 치환으로 섞이지 않게 문장 전체를 등록)
    '예매':['Bookings','予約'], '작품 둘러보기':['Browse works','作品を見る'],
    '담당자 이메일':['Contact email','担当者メール'],
    '개봉일':['Release date','公開日'], '감독':['Director','監督'], '관람등급':['Rating','観覧等級'],
    '예매율':['Booking rate','予約率'], '상영 일시':['Screening times','上映日時'],
    '제작/배급':['Production / Distribution','制作／配給'], '제작 국가':['Country','制作国'],
    '공연 일시':['Performance times','公演日時'], '출연 · 제작진':['Cast & crew','出演・制作陣'],
    '상영 정보':['Screening info','上映情報'], '예매처 확인':['Check at booking site','予約サイトで確認'],
    '기본가':['Base price','基本料金'], '학교':['School','学校'],
    '극장에서 상영시간·좌석 확인':['Check showtimes and seats at the cinema','劇場で上映時間・座席を確認'],
    '극장에서 상영시간·좌석 확인 ↗':['Check showtimes and seats at the cinema ↗','劇場で上映時間・座席を確認 ↗'],
    'NOL 티켓에서 실시간 잔여석 확인':['Check live seat availability on NOL Ticket','NOLチケットでリアルタイム残席を確認'],
    '상영시간과 좌석은 극장 예매 페이지에서 확인해주세요.':['Please check showtimes and seats on the cinema booking page.','上映時間と座席は劇場の予約ページで確認してください。'],
    '실시간 잔여석과 좌석 선택은 NOL 티켓 회차 선택 화면에서 확인할 수 있습니다.':['Live seat availability and seat selection are available on the NOL Ticket session selection screen.','リアルタイム残席と座席選択は、NOLチケットの回次選択画面で確認できます。'],
    '예매처 링크를 준비 중입니다. 공연장·예매처 공지를 확인해주세요.':['The booking link is being prepared. Please check notices from the venue and booking site.','予約リンクを準備中です。劇場・予約サイトのお知らせを確認してください。'],
    '종영된 작품이에요':['This movie has ended','上映終了した作品です'],
    '공연이 종료된 작품이에요':['This show has ended','公演終了した作品です'],
    '좋아하는 작품을 고르면 내 취향 매칭도를 보여드려요.':['Pick works you like to see your taste match score.','好きな作品を選ぶと、好みマッチ度を表示します。'],
    '로그인하고 취향을 고르면 내 취향 매칭도를 보여드려요.':['Log in and pick your taste to see your match score.','ログインして好みを選ぶと、好みマッチ度を表示します。'],
    '평점이 없는 작품은 같은 장르 평균으로 보정했어요.':['Works without a rating are adjusted using the genre average.','評価のない作品は同じジャンルの平均で補正しました。'],
    '씬업에 등록된 배우 데이터(데뷔·대표작·활동 분야·현재 출연작 등)를 바탕으로 계산한 분석입니다.':['Analysis calculated from actor data registered on scene up (debut, key works, fields, current works, etc.).','scene upに登録された俳優データ（デビュー・代表作・活動分野・現在出演作など）をもとに計算した分析です。'],
    '등록된 활동 분야가 없습니다.':['No fields registered.','登録された活動分野がありません。'],
    '정보 없음':['No info','情報なし'], '비슷한 시기 데뷔':['Debuted around the same time','同時期にデビュー'],
    '관리자 계정으로 로그인해주세요':['Please log in with an admin account','管理者アカウントでログインしてください'],
    '배우 등록 검토와 사이트 데이터 관리는 지정된 관리자 계정으로 로그인한 경우에만 사용할 수 있습니다.':['Actor application review and site data management are available only when logged in with a designated admin account.','俳優登録の審査とサイトデータ管理は、指定された管理者アカウントでログインした場合のみ使用できます。'],
    '씬업은 서버(Supabase)와 연동되어 있습니다. 관리자 계정으로 로그인하면 모든 기기·방문자의 배우 신청과 회원 데이터를 이곳에서 관리할 수 있습니다.':['Scene up is connected to the server (Supabase). Log in with an admin account to manage actor applications and member data from all devices and visitors here.','scene upはサーバー（Supabase）と連携しています。管理者アカウントでログインすると、すべての端末・訪問者の俳優申請と会員データをここで管理できます。'],
    '좋아하는 배우 프로필에서 후원하기를 눌러보세요.':['Try Donate on a favorite actor’s profile.','好きな俳優のプロフィールで応援を押してみてください。'],
    '후기 작품 검색':['Search works for a review','レビュー作品検索'],
    '예: 오페라의 유령':['e.g. The Phantom of the Opera','例：オペラ座の怪人'],
    'PD 이름':['PD name','PD名'],
    '한 줄에 하나씩\nVIP | 170000\nR석 | 150000':['One per line\nVIP | 170000\nR seat | 150000','1行に1つずつ\nVIP | 170000\nR席 | 150000'],
    '내 취향 매칭도':['My taste match','私の好みマッチ度'],
    '취향 데이터와 작품 특성을 비교했어요':['We compared your taste data with this work.','好みデータと作品の特徴を比較しました。'],
    '이전 사진':['Previous photo','前の写真'], '다음 사진':['Next photo','次の写真'],
    '지우기':['Delete','削除'], '읽음':['Read','既読'],
    '뮤지컬 작품':['Musical works','ミュージカル作品'], '연극 작품':['Play works','演劇作品'],
    '오페라 작품':['Opera works','オペラ作品'], '영화 작품':['Movie works','映画作品'],
    '시리즈 작품':['Series works','シリーズ作品'], '기타 작품':['Other works','その他の作品'],
    'ARTIST':['ACTORS','ACTORS'],
  };
  const I18N_PATTERNS = [
    [/^전체 (\d+)명 중 (\d+)명$/, '$2 of $1 people', '全$1名中 $2名'],
    [/^관람 (\d+)시간 전까지$/, 'Until $1 hours before the show', '観覧$1時間前まで'],
    [/^(.+) 배우의 작품을 뮤지컬 · 연극 · 오페라 · 영화 · 시리즈로 나눠 보여드려요\.$/, 'Here are $1’s works, grouped by musical, play, opera, movie, and series.', '$1さんの作品をミュージカル・演劇・オペラ・映画・シリーズに分けて紹介します。'],
    [/^네이버지도에서 (.+) 위치 확인$/, 'View $1 on Naver Map', 'NAVER地図で$1の場所を確認'],
    [/^(.+) 주요 장면$/, 'Key scenes of $1', '$1の主なシーン'],
    [/^(.+) 알림 지우기$/, 'Delete notification: $1', '通知を削除：$1'],
    [/^(.+) 선택$/, 'Select $1', '$1を選択'],
    [/^(\d{4})년 데뷔$/, 'Debuted in $1', '$1年デビュー'],
    [/^한국 배우 (\d+)명을 만나고, 당신의 최애를 등록해보세요\.$/, 'Meet $1 Korean actors and save your favorites.', '韓国俳優$1名に出会い、お気に入りを登録してみましょう。'],
    [/^한국 배우 (\d+)명을 한곳에 모았습니다\.$/, '$1 Korean actors, all in one place.', '韓国俳優$1名を一か所に集めました。'],
    [/^취향 일치 (\d+)%$/, 'Taste match $1%', '好み一致 $1%'],
    [/^조회 (\d+)회 · (.+)$/, '$1 views · $2', '閲覧 $1回 · $2'],
    [/^검색 결과 (\d+)명$/, '$1 results', '検索結果 $1名'],
    [/^안 읽음 (\d+)개$/, '$1 unread', '未読 $1件'],
    [/^사진 (\d+)장 · 눌러서 크게 보기$/, '$1 photos · Tap to enlarge', '写真 $1枚 · タップで拡大'],
    [/^(\d+)개의 작품$/, '$1 works', '$1作品'],
    [/^(\d+)개 작품$/, '$1 works', '$1作品'],
    [/^(\d+)편$/, '$1 works', '$1作品'],
    [/^(\d+)명$/, '$1 people', '$1名'],
    [/^(\d+)건$/, '$1 items', '$1件'],
    [/^(\d+)개$/, '$1 items', '$1件'],
    [/^(\d+)장$/, '$1 coupons', '$1枚'],
    [/^(\d+)등급$/, 'Grade $1', '$1等級'],
    [/^(\d+)위$/, 'No. $1', '$1位'],
    [/^(\d+)점$/, '$1 pts', '$1点'],
    [/^(\d+)년차$/, 'Year $1', '$1年目'],
    [/^(\d+)일$/, '$1 days', '$1日'],
    [/^예매율 ([\d.]+)%$/, 'Booking rate $1%', '予約率 $1%'],
    [/^(.+) 작품 정보 준비 중 안내 보기$/, '$1 work details coming soon', '$1 作品情報準備中の案内を見る'],
    [/^(.+) 작품 상세 보기$/, '$1 work details', '$1 作品詳細を見る'],
    [/^(.+) 작품 더 보기$/, 'More $1 works', '$1作品をもっと見る'],
    [/^(.+) 바로가기$/, 'Go to $1', '$1へ移動'],
    [/^(.+) 역$/, 'as $1', '$1役'],
    [/^(.+)님 안녕하세요$/, 'Hello, $1', '$1さん、こんにちは'],
    [/^(.+)님을 위한 추천$/, 'Recommended for $1', '$1さんへのおすすめ'],
    [/^(.+)님, 어떤 작품을 좋아하세요\?$/, '$1, what works do you like?', '$1さん、どんな作品が好きですか？']
  ];
  // 짧은 일반 단어는 문장 중간에서 치환하면 고유명사·문장이 깨지므로
  // (예: 오페라의 유령, 선택지, 확인할 수) 정확히 일치할 때만 번역합니다.
  const I18N_NO_SUBSTRING = new Set(['로그인','로그인하기','로그아웃','회원가입','가입하기','검색','알림','닫기',
    '취소','확인','이전','다음','삭제','수정','보기','프로필','이름','닉네임','연도','월','일','성별','선택',
    '여성','남성','기타','영화','뮤지컬','연극','오페라','시리즈','드라마','로맨스','코미디','공포','스릴러',
    '판타지','전체','대학생','신인','제목','내용','주소','가격','장소','배우','공연','작품','회원','제작사','관리자',
    '장르','후기','댓글','대표작','학과','데뷔','신체','배역','줄거리','캐스팅','공연장','기본 정보','주요 장면',
    '비슷한 작품','대극장','소극장','이메일','비밀번호','후원','가족','범죄','호러','누아르','인기','경력',
    '지금','같은','외','기본','승인','반려','대기','신청','출연','무대','제작','연출','음향','조명','의상','분장',
    '영상','소품','기획','역할','포스터','부제','공연명','연락처','웹사이트','포인트','직업','접근성','화제성']);
  // 긴 UI 구절부터 치환합니다. 짧은 단어는 위 목록으로 제외해 문장이 깨지지 않습니다.
  const I18N_PHRASES = Object.keys(I18N).filter(k => k.length >= 5 && !I18N_NO_SUBSTRING.has(k))
    .sort((a, b) => b.length - a.length);
  // 숫자·단위처럼 문장 중간에 끼는 표현은 패턴으로 번역합니다.
  const I18N_EMBEDDED = [
    // 긴 합성 표현을 짧은 숫자 패턴보다 먼저 처리해야 "전체 603명 중" 같은 문구가 깨지지 않습니다.
    [/전체 (\d+)명 중 (\d+)명/g, '$2 of $1 people', '全$1名中 $2名'],
    [/회원 (\d+)명/g, '$1 members', '会員 $1名'],
    [/쿠폰 (\d+)장/g, '$1 coupons', 'クーポン $1枚'],
    [/대표작 /g, 'Key work: ', '代表作 '],
    [/인터미션 (\d+)분 포함/g, 'including a $1-min intermission', '休憩$1分含む'],
    [/(\d{4})년 데뷔/g, 'Debuted in $1', '$1年デビュー'],
    [/(\d{4})년 뮤지컬/g, '$1 musical', '$1年ミュージカル'],
    [/(\d{4})년 연극/g, '$1 play', '$1年演劇'],
    [/(\d{4})년 영화/g, '$1 movie', '$1年映画'],
    [/(\d{4})년 드라마/g, '$1 drama', '$1年ドラマ'],
    [/오전 (\d+)시/g, '$1 AM', '午前$1時'],
    [/오후 (\d+)시/g, '$1 PM', '午後$1時'],
    [/(\d+)시 ?(\d+)분/g, '$1:$2', '$1時$2分'],
    [/(\d+)시/g, '$1:00', '$1時'],
    [/월요일/g, 'Monday', '月曜日'], [/화요일/g, 'Tuesday', '火曜日'],
    [/수요일/g, 'Wednesday', '水曜日'], [/목요일/g, 'Thursday', '木曜日'],
    [/금요일/g, 'Friday', '金曜日'], [/토요일/g, 'Saturday', '土曜日'],
    [/일요일/g, 'Sunday', '日曜日'], [/공휴일/g, 'public holidays', '祝日'],
    [/관람가능/g, 'admitted', '観覧可'],
    [/전체 (\d+)작품/g, 'All $1 works', '全$1作品'],
    [/(\d+)작품/g, '$1 works', '$1作品'],
    [/전체 (\d+)/g, 'All $1', '全$1'],
    [/ 기준/g, ' as of', ' 基準'],
    [/기본 (\d+)명/g, 'Base $1', '基本 $1名'],
    [/승인 등록 (\d+)명/g, '$1 approved registrations', '承認登録 $1名'],
    [/승인 (\d+) · 반려 (\d+)/g, 'Approved $1 · Rejected $2', '承認 $1 · 却下 $2'],
    [/대기 (\d+)건/g, '$1 pending', '待機 $1件'],
    [/등록 신청 (\d+)건/g, '$1 applications', '登録申請 $1件'],
    // 지역명은 합성 표기(경기도 고양시 등)에서도 번역하고, 도시명 등 고유명사는 그대로 둡니다.
    [/서울특별시/g, 'Seoul', 'ソウル特別市'], [/부산광역시/g, 'Busan', '釜山広域市'],
    [/대구광역시/g, 'Daegu', '大邱広域市'], [/인천광역시/g, 'Incheon', '仁川広域市'],
    [/광주광역시/g, 'Gwangju', '光州広域市'], [/대전광역시/g, 'Daejeon', '大田広域市'],
    [/울산광역시/g, 'Ulsan', '蔚山広域市'], [/세종특별자치시/g, 'Sejong', '世宗特別自治市'],
    [/경기도/g, 'Gyeonggi-do', '京畿道'], [/강원특별자치도/g, 'Gangwon-do', '江原特別自治道'],
    [/충청북도/g, 'Chungcheongbuk-do', '忠清北道'], [/충청남도/g, 'Chungcheongnam-do', '忠清南道'],
    [/전북특별자치도/g, 'Jeonbuk-do', '全北特別自治道'], [/전라남도/g, 'Jeollanam-do', '全羅南道'],
    [/경상북도/g, 'Gyeongsangbuk-do', '慶尚北道'], [/경상남도/g, 'Gyeongsangnam-do', '慶尚南道'],
    [/제주특별자치도/g, 'Jeju-do', '済州特別自治道'],
    // AI 분석 축 이름은 숫자 앞 라벨로만 번역합니다.
    [/인기 (?=\d)/g, 'Popularity ', '人気 '], [/작품성 (?=\d)/g, 'Artistry ', '作品性 '],
    [/캐스팅 (?=\d)/g, 'Cast ', 'キャスティング '], [/접근성 (?=\d)/g, 'Accessibility ', 'アクセス '],
    [/화제성 (?=\d)/g, 'Buzz ', '話題性 '], [/경력 (?=\d)/g, 'Career ', 'キャリア '],
    [/활동량 (?=\d)/g, 'Activity ', '活動量 '], [/최근 활동 (?=\d)/g, 'Recent activity ', '最近の活動 '],
    [/분야 다양성 (?=\d)/g, 'Field diversity ', '分野の多様性 '],
    [/\b([A-Z]{1,2})형/g, 'Type $1', '$1型'],
    [/(\d+)개의 작품/g, '$1 works', '$1作品'],
    [/(\d+)개 작품/g, '$1 works', '$1作品'],
    [/취향 일치 (\d+)%/g, 'Taste match $1%', '好み一致 $1%'],
    [/예매율 ([\d.]+)%/g, 'Booking rate $1%', '予約率 $1%'],
    [/조회 (\d+)회/g, '$1 views', '閲覧 $1回'],
    [/([\d,]+)원/g, 'KRW $1', '$1ウォン'],
    [/(\d{4})년 (\d{1,2})월 (\d{1,2})일/g, '$2/$3/$1', '$1年$2月$3日'],
    [/(\d{1,2})월 (\d{1,2})일/g, '$1/$2', '$1月$2日'],
    [/(\d+)년대/g, 'the $1s', '$1年代'],
    [/(\d+)년차/g, 'Year $1', '$1年目'],
    [/(\d{4})년/g, '$1', '$1年'],
    [/(\d+)분/g, '$1 min', '$1分'],
    [/(\d+)세 이상/g, 'Ages $1+', '$1歳以上'],
    [/(\d+)세/g, 'Age $1', '$1歳'],
    [/ 개봉/g, ' release', ' 公開'],
    [/([A-Z]+)석/g, '$1 seat', '$1席'],
    [/전석/g, 'All seats', '全席'],
    [/([SABCD])등급/g, 'Grade $1', '$1等級'],
    [/(\d+)일전/g, '$1 days before', '$1日前'],
    [/(\d+)편/g, '$1 works', '$1作品'],
    [/(\d+)건/g, '$1 items', '$1件'],
    [/(\d+)명/g, '$1 people', '$1名'],
    [/(\d+)개/g, '$1 items', '$1件'],
    [/(\d+)장/g, '$1 coupons', '$1枚'],
    [/(\d+)점/g, '$1 pts', '$1点'],
    [/(\d+)위/g, 'No. $1', '$1位'],
    [/(\d+)번/g, '$1 times', '$1回'],
    [/(\d+)일/g, '$1 days', '$1日'],
    [/ 배우 상세 보기$/g, ' actor details', ' 俳優詳細'],
    [/ 사진 크게 보기$/g, ' view photo larger', ' 写真を大きく見る'],
    [/ 찜하기$/g, ' save', ' 保存'],
    [/ 슬라이드$/g, ' slide', ' スライド'],
    [/ 포스터$/g, ' poster', ' ポスター'],
    [/ 프로필 사진$/g, ' profile photo', ' プロフィール写真']
  ];
  // 본문 번역 사전(js/i18n-content.js)은 영어/일본어일 때만 불러옵니다.
  let i18nContentPromise = null;
  function ensureI18nContent() {
    if (currentLang === 'ko' || window.SCENEUP_I18N_CONTENT || i18nContentPromise) return;
    i18nContentPromise = new Promise(resolve => {
      const script = document.createElement('script');
      const appScript = [...document.scripts].find(s => /js\/app\.js/.test(s.src || ''));
      const base = appScript ? appScript.src.replace(/js\/app\.js.*$/, '') : '';
      script.referrerPolicy = 'strict-origin-when-cross-origin';
      script.src = `${base}js/i18n-content.js?v=202612132150`;
      script.onload = () => { applyLanguage(document.body); resolve(true); };
      script.onerror = () => resolve(false);
      document.head.appendChild(script);
    });
  }
  function i18nTranslateText(text) {
    if (currentLang === 'ko' || !/[가-힣]/.test(text)) return text;
    const idx = currentLang === 'en' ? 0 : 1;
    const trimmed = text.trim();
    const content = window.SCENEUP_I18N_CONTENT || {};
    if (content[trimmed]) return text.replace(trimmed, content[trimmed][idx]);
    if (I18N[trimmed]) return text.replace(trimmed, I18N[trimmed][idx]);
    for (const [re, en, ja] of I18N_PATTERNS) {
      if (re.test(trimmed)) {
        const result = text.replace(trimmed, trimmed.replace(re, idx === 0 ? en : ja));
        // 패턴 뒤에 남은 한국어(예: 조회 0회 · 공연 예정의 상태)는 이어서 번역합니다.
        return /[가-힣]/.test(result) && !re.test(result.trim())
          ? i18nTranslateText(result) : result;
      }
    }
    // "뮤지컬 · 영화 · 드라마 배우" 같은 토큰 나열 라벨은 토큰별로 번역합니다.
    if (trimmed.length <= 80 && /[·\/]/.test(trimmed)) {
      const parts = trimmed.split(/(\s*[·\/]\s*)/);
      let changed = false;
      const mapped = parts.map(part => {
        const key = part.trim();
        if (I18N[key]) { changed = true; return part.replace(key, I18N[key][idx]); }
        if (/ 배우$/.test(key) && I18N[key.replace(/ 배우$/, '')]) {
          changed = true;
          return part.replace(key, I18N[key.replace(/ 배우$/, '')][idx] + (idx === 0 ? ' actor' : '俳優'));
        }
        if (/ 역$/.test(key)) {
          changed = true;
          const role = key.replace(/ 역$/, '');
          return part.replace(key, idx === 0 ? `as ${role}` : `${role}役`);
        }
        if (/^대표작 /.test(key)) {
          changed = true;
          return part.replace(key, (idx === 0 ? 'Key work: ' : '代表作 ') + key.replace(/^대표작 /, ''));
        }
        return part;
      });
      if (changed && !/[가-힣]/.test(mapped.join(''))) return text.replace(trimmed, mapped.join(''));
      if (changed) text = text.replace(trimmed, mapped.join(''));
    }
    let out = text;
    for (const [re, en, ja] of I18N_EMBEDDED) out = out.replace(re, idx === 0 ? en : ja);
    for (const phrase of I18N_PHRASES) {
      if (out.includes(phrase)) out = out.split(phrase).join(I18N[phrase][idx]);
    }
    // 긴 문장이 일부만 번역돼 언어가 섞이는 것보다, 번역 사전에 없는 본문은
    // 원문 전체를 그대로 보여주는 편이 자연스럽습니다. (고유명사+짧은 라벨은 유지)
    const hangulLeft = (out.match(/[가-힣]/g) || []).length;
    const looksLikeSentence = /[.!?。]|습니다|입니다|해요|예요|됩니다|주세요|입니다/.test(trimmed);
    if (trimmed.length > 40 && (hangulLeft > 24 || (looksLikeSentence && hangulLeft > 12))) return text;
    return out;
  }
  // 숫자와 고유명사가 끼는 동적 문장은 조각 치환 대신 언어별 문장 전체로 만듭니다.
  const t3 = (ko, en, ja) => currentLang === 'en' ? en : currentLang === 'ja' ? ja : ko;
  const i18nWord = word => {
    if (currentLang === 'ko' || !word) return word || '';
    const entry = I18N[String(word).trim()];
    return entry ? entry[currentLang === 'en' ? 0 : 1] : i18nTranslateText(String(word));
  };
  const i18nOriginals = new WeakMap();
  const i18nAttrOriginals = new WeakMap();
  function i18nSkipNode(node) {
    const el = node.nodeType === 1 ? node : node.parentElement;
    if (!el) return true;
    // 작품 줄거리·공지·배우 소개(.desc/.detail-body)는 번역 사전으로 전체 번역합니다.
    // 댓글·문의·후기·알림처럼 사용자가 쓴 글과 고유명사 영역은 원문을 유지해 섞임을 막습니다.
    if (el.closest('script,style,textarea,[data-no-i18n],.ai-msg-user,.terms-body,'
      + '.comment-body,.inquiry-body,.notice-body,.notif-banner-body,'
      + '.detail-topbar-title,.cast-name,.cast-initial,.show-meta h3,.hero-slide h1,'
      + '.actor-cell .name,.actor-cell .role,.works-list .title,.works-list .part,'
      + '.poster-title,.poster-sub,.detail-page h2,.actor-question .actor-accent-text')) return true;
    const bot = el.closest('.ai-msg-bot');
    if (bot && !bot.classList.contains('ai-msg-initial')
      && !el.closest('.ai-result-card,.ai-follow-chips')) return true;
    return false;
  }
  function i18nApplyTextNode(node) {
    if (i18nSkipNode(node)) return;
    const saved = i18nOriginals.get(node);
    const original = (!saved || node.nodeValue !== saved.output) ? node.nodeValue : saved.original;
    const output = currentLang === 'ko' ? original : i18nTranslateText(original);
    i18nOriginals.set(node, {original, output});
    if (node.nodeValue !== output) node.nodeValue = output;
  }
  function i18nApplyAttrs(el) {
    // textarea 본문은 원문을 유지하되 placeholder·aria-label은 번역합니다.
    if (!el || el.closest?.('script,style,[data-no-i18n]')) return;
    if (el.tagName !== 'TEXTAREA' && i18nSkipNode(el)) return;
    ['placeholder', 'aria-label', 'title'].forEach(attr => {
      if (!el.hasAttribute?.(attr)) return;
      let saved = i18nAttrOriginals.get(el);
      if (!saved) { saved = {}; i18nAttrOriginals.set(el, saved); }
      const current = el.getAttribute(attr);
      const original = (!saved[attr] || current !== saved[attr].output) ? current : saved[attr].original;
      const output = currentLang === 'ko' ? original : i18nTranslateText(original);
      saved[attr] = {original, output};
      if (current !== output) el.setAttribute(attr, output);
    });
  }
  let i18nOriginalTitle = '';
  function applyLanguage(root = document.body) {
    if (!root) return;
    document.documentElement.lang = currentLang === 'ja' ? 'ja' : currentLang;
    if (!i18nOriginalTitle) i18nOriginalTitle = document.title;
    document.title = currentLang === 'ko' ? i18nOriginalTitle : i18nTranslateText(i18nOriginalTitle);
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach(i18nApplyTextNode);
    if (root.nodeType === 1) i18nApplyAttrs(root);
    root.querySelectorAll?.('[placeholder],[aria-label],[title]').forEach(i18nApplyAttrs);
    const select = $('#langSelect');
    if (select && select.value !== currentLang) select.value = currentLang;
  }
  let i18nObserver = null;
  function initLanguage() {
    ensureI18nContent();
    applyLanguage(document.body);
    if (i18nObserver || typeof MutationObserver === 'undefined') return;
    i18nObserver = new MutationObserver(mutations => {
      if (currentLang === 'ko') return;
      i18nObserver.disconnect();
      mutations.forEach(m => {
        if (m.type === 'characterData') i18nApplyTextNode(m.target);
        else if (m.type === 'attributes') i18nApplyAttrs(m.target);
        else m.addedNodes.forEach(node => {
          if (node.nodeType === 3) i18nApplyTextNode(node);
          else if (node.nodeType === 1) applyLanguage(node);
        });
      });
      i18nObserver.observe(document.body, {childList:true, subtree:true, characterData:true,
        attributes:true, attributeFilter:['placeholder','aria-label','title']});
    });
    i18nObserver.observe(document.body, {childList:true, subtree:true, characterData:true,
      attributes:true, attributeFilter:['placeholder','aria-label','title']});
  }
  function setLanguage(lang) {
    if (!I18N_LANGS.includes(lang)) return;
    currentLang = lang;
    storage.set('language', lang);
    ensureI18nContent();
    applyLanguage(document.body);
  }

  // ---------- 생년월일 연도/월/일 스크롤 선택 ----------
  // 연도는 최근 연도부터 과거로 스크롤해 고르고, 값은 숨은 입력에 YYYY-MM-DD로 동기화합니다.
  function birthdateSelectsHTML(id) {
    return `<span class="birthdate-selects" data-birthdate-for="${id}">
      <select class="field" id="${id}Year" aria-label="연도" autocomplete="bday-year"></select>
      <select class="field" id="${id}Month" aria-label="월" autocomplete="bday-month"></select>
      <select class="field" id="${id}Day" aria-label="일" autocomplete="bday-day"></select>
    </span>`;
  }
  function syncBirthdateSelects(id) {
    const hidden = document.getElementById(id);
    const year = document.getElementById(id + 'Year');
    const month = document.getElementById(id + 'Month');
    const day = document.getElementById(id + 'Day');
    if (!hidden || !year || !month || !day) return;
    const m = String(hidden.value || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    year.value = m ? m[1] : '';
    month.value = m ? String(Number(m[2])) : '';
    day.value = m ? String(Number(m[3])) : '';
  }
  function bindBirthdateSelects(root = document) {
    root.querySelectorAll('[data-birthdate-for]').forEach(box => {
      if (box.dataset.boundBirthdate) return;
      box.dataset.boundBirthdate = '1';
      const id = box.dataset.birthdateFor;
      const hidden = document.getElementById(id);
      const year = document.getElementById(id + 'Year');
      const month = document.getElementById(id + 'Month');
      const day = document.getElementById(id + 'Day');
      if (!hidden || !year || !month || !day) return;
      const thisYear = new Date().getFullYear();
      year.innerHTML = '<option value="">연도</option>'
        + Array.from({length: 101}, (_, i) => thisYear - i)
          .map(y => `<option value="${y}">${y}</option>`).join('');
      month.innerHTML = '<option value="">월</option>'
        + Array.from({length: 12}, (_, i) => i + 1)
          .map(m => `<option value="${m}">${m}</option>`).join('');
      const fillDays = () => {
        const y = Number(year.value) || 2000;
        const m = Number(month.value) || 1;
        const last = new Date(y, m, 0).getDate();
        const prev = day.value;
        day.innerHTML = '<option value="">일</option>'
          + Array.from({length: last}, (_, i) => i + 1)
            .map(d => `<option value="${d}">${d}</option>`).join('');
        if (prev && Number(prev) <= last) day.value = prev;
      };
      const syncHidden = () => {
        fillDays();
        hidden.value = (year.value && month.value && day.value)
          ? `${year.value}-${String(month.value).padStart(2, '0')}-${String(day.value).padStart(2, '0')}` : '';
        hidden.dispatchEvent(new Event('change', {bubbles:true}));
        hidden.dispatchEvent(new Event('input', {bubbles:true}));
      };
      [year, month, day].forEach(sel => sel.addEventListener('change', syncHidden));
      fillDays();
      syncBirthdateSelects(id);
      fillDays();
      syncBirthdateSelects(id);
    });
  }
  // ---------- Supabase 연동 ----------
  // 로그인 상태에서는 DB가 원본이고 localStorage는 화면 렌더링용 미러입니다.
  // CDN 로드 실패·오프라인·비로그인이면 기존 localStorage 동작을 그대로 유지합니다.
  const DB = window.SceneUpDB || null;
  const dbAvailable = () => !!(DB && DB.available);
  const dbUserId = () => getUser()?.id || DB?.currentUserId || null;
  const dbLoggedIn = () => dbAvailable() && !!dbUserId();
  function dbPush(promise) { try { Promise.resolve(promise).catch(() => {}); } catch {} }
  const isDbId = id => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(id || ''));
  // 관리자 지정 이메일 목록: 이 이메일로 회원가입하면 관리자 권한이 붙습니다.
  // 비밀번호는 코드에 두지 않습니다. 가입할 때 본인이 정한 값만 브라우저에 저장됩니다.
  const ADMIN_EMAILS = ['channe9079@gmail.com'];
  // 최종 관리자: 관리자 권한 부여·회수와 데이터·설정은 이 계정만 할 수 있습니다.
  const SUPER_ADMIN_EMAIL = 'channe9079@gmail.com';
  const isSuperAdminUser = (user = getUser()) => !!user
    && String(user.email || '').trim().toLowerCase() === SUPER_ADMIN_EMAIL;
  const isAdminEmail = email => ADMIN_EMAILS.includes(String(email || '').trim().toLowerCase());
  // 이미 만들어진 관리자 계정이 있으면 권한만 보장합니다. 계정을 새로 만들거나 비밀번호를 건드리지 않습니다.
  (function ensureAdminRole() {
    const accounts = storage.get('accounts', {});
    let changed = false;
    ADMIN_EMAILS.forEach(email => {
      if (accounts[email] && accounts[email].role !== 'admin') { accounts[email].role = 'admin'; changed = true; }
    });
    if (changed) storage.set('accounts', accounts);
  })();
  const isAdminUser = (user = getUser()) => !!user && (user.role === 'admin' || isAdminEmail(user.email));

  // ---------- 방문 통계 (최종 관리자 전용 조회) ----------
  // IP·기기 지문 없이 무작위 방문자/세션 ID와 첫 페이지 경로만 서버에 남깁니다.
  // 조회는 RLS로 최종 관리자만 가능하고, 기록은 track_visit/track_heartbeat
  // 함수로만 들어갑니다. (supabase/schema-analytics.sql 실행 후 활성화)
  const analyticsRandomId = () => {
    try { if (crypto.randomUUID) return crypto.randomUUID(); } catch {}
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
      const r = Math.random() * 16 | 0;
      return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
    });
  };
  let analyticsVisitorId = storage.get('analyticsVisitor', '');
  if (!analyticsVisitorId) {
    analyticsVisitorId = analyticsRandomId();
    storage.set('analyticsVisitor', analyticsVisitorId);
  }
  let analyticsSessionId = '';
  try { analyticsSessionId = sessionStorage.getItem('sceneup:analyticsSession') || ''; } catch {}
  if (!analyticsSessionId) {
    analyticsSessionId = analyticsRandomId();
    try { sessionStorage.setItem('sceneup:analyticsSession', analyticsSessionId); } catch {}
  }
  let analyticsStarted = false;
  let analyticsLastBeat = Date.now();
  function analyticsRpc(name, args) {
    if (!dbAvailable() || !DB.client) return;
    try { Promise.resolve(DB.client.rpc(name, args)).catch(() => {}); } catch {}
  }
  function trackVisit(countPageView = true) {
    analyticsRpc('track_visit', {
      p_session_id: analyticsSessionId,
      p_visitor_id: analyticsVisitorId,
      p_path: location.pathname || '/',
      p_count_page_view: countPageView
    });
  }
  function trackHeartbeat() {
    const now = Date.now();
    const seconds = Math.round((now - analyticsLastBeat) / 1000);
    analyticsLastBeat = now;
    if (seconds <= 0 || document.visibilityState !== 'visible') return;
    analyticsRpc('track_heartbeat', {
      p_session_id: analyticsSessionId,
      p_visitor_id: analyticsVisitorId,
      p_seconds: Math.min(seconds, 60)
    });
  }
  function initAnalytics() {
    if (analyticsStarted) { trackVisit(); return; }
    analyticsStarted = true;
    analyticsLastBeat = Date.now();
    trackVisit();
    setInterval(trackHeartbeat, 30000);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') trackHeartbeat();
      else analyticsLastBeat = Date.now();
    });
    window.addEventListener('pagehide', trackHeartbeat);
  }
  // 개인 기록(찜·최애·예매·후기·관람·조회)은 로그인한 회원별로만 분리해 저장합니다.
  // 비회원은 개인 기록을 읽지도 저장하지도 않습니다. 예전 전역 키나 guest 기록을
  // 그대로 쓰면 로그아웃 뒤에도 이전 회원의 하트가 비회원 화면에 남았습니다.
  const PERSONAL_KEYS = ['favorites', 'favoriteActors', 'reservations', 'reviews', 'watchedRecords', 'workViews'];
  const emptyPersonalRecords = () => ({
    favorites: [], favoriteActors: [], reservations: [], reviews: [], watchedRecords: [], workViews: {}
  });
  const personalOwnerKey = () => {
    const email = String(getUser()?.email || '').trim().toLowerCase();
    return email ? `member:${email}` : null;
  };
  function personalByOwner() {
    let byOwner = storage.get('personalByOwner', null);
    if (byOwner && typeof byOwner === 'object' && !Array.isArray(byOwner)) {
      let changed = false;
      // 개인 기록은 회원 전용이므로 예전 guest 버킷은 소유자를 알 수 없는 잔여 기록으로 보고 지웁니다.
      if (Object.prototype.hasOwnProperty.call(byOwner, 'guest')) {
        delete byOwner.guest;
        changed = true;
      }
      // 회원별 저장으로 바뀐 뒤 남은 전역 키도 비회원·새 회원에게 새지 않게 정리합니다.
      PERSONAL_KEYS.forEach(key => {
        if (storage.get(key, null) !== null) {
          storage.remove(key);
          changed = true;
        }
      });
      if (changed) storage.set('personalByOwner', byOwner);
      return byOwner;
    }
    byOwner = {};
    // 예전 전역 기록은 소유자를 확실히 알 때만 옮깁니다.
    // 계정이 하나뿐인 브라우저면 그 계정 것으로 보고, 그 밖의 경우(비회원 포함)는 버립니다.
    const legacy = {};
    PERSONAL_KEYS.forEach(key => {
      const value = storage.get(key, null);
      if (value !== null) legacy[key] = value;
    });
    if (Object.keys(legacy).length) {
      const accountEmails = Object.keys(storage.get('accounts', {}));
      if (accountEmails.length === 1) {
        byOwner[`member:${String(accountEmails[0]).trim().toLowerCase()}`] = legacy;
      }
    }
    storage.set('personalByOwner', byOwner);
    PERSONAL_KEYS.forEach(key => storage.remove(key));
    return byOwner;
  }
  function personalGet(key, fallback) {
    const owner = personalOwnerKey();
    if (!owner) {
      // 비회원 화면에서는 이전 계정 기록이 하트 등으로 보이지 않게 항상 빈 값을 씁니다.
      personalByOwner();
      return fallback;
    }
    const value = personalByOwner()[owner]?.[key];
    return value === undefined ? fallback : value;
  }
  function personalSet(key, value) {
    const owner = personalOwnerKey();
    if (!owner) {
      personalByOwner();
      return false;
    }
    const byOwner = personalByOwner();
    byOwner[owner] = {...(byOwner[owner] || {}), [key]: value};
    storage.set('personalByOwner', byOwner);
    return true;
  }
  // 새 회원은 같은 브라우저·같은 이메일로 남아 있던 로컬 기록을 물려받지 않습니다.
  // 가입 성공 직후(DB 동기화 전)에 호출해 마이페이지를 빈 상태로 시작하게 합니다.
  function initializeNewMemberRecords(email) {
    const normalizedEmail = String(email || '').trim().toLowerCase();
    if (!normalizedEmail) return;
    const owner = `member:${normalizedEmail}`;
    const byOwner = personalByOwner();
    byOwner[owner] = emptyPersonalRecords();
    storage.set('personalByOwner', byOwner);

    const tastes = storage.get('tastes', {});
    if (tastes && typeof tastes === 'object') {
      delete tastes[normalizedEmail];
      storage.set('tastes', tastes);
    }
    const allWallets = storage.get('wallets', {});
    if (allWallets && typeof allWallets === 'object') {
      allWallets[normalizedEmail] = {points:0, coupons:[], rewardedReservations:[], reviewMilestones:0};
      storage.set('wallets', allWallets);
    }
    const searches = storage.get('recentSearchesByOwner', {});
    if (searches && typeof searches === 'object') {
      delete searches[owner];
      storage.set('recentSearchesByOwner', searches);
    }
    const hiddenNotifications = storage.get('hiddenNotifications', {});
    if (hiddenNotifications && typeof hiddenNotifications === 'object') {
      delete hiddenNotifications[normalizedEmail];
      storage.set('hiddenNotifications', hiddenNotifications);
    }
    const localNotifications = storage.get('notifications', []);
    if (Array.isArray(localNotifications)) {
      storage.set('notifications', localNotifications.filter(n =>
        String(n?.targetId || '').trim().toLowerCase() !== normalizedEmail));
    }
    const localCustomActors = storage.get('customActors', []);
    if (Array.isArray(localCustomActors)) {
      storage.set('customActors', localCustomActors.filter(a =>
        String(a?.ownerEmail || a?.owner_email || '').trim().toLowerCase() !== normalizedEmail));
    }
    const localShowApps = storage.get('showApplications', []);
    if (Array.isArray(localShowApps)) {
      storage.set('showApplications', localShowApps.filter(a =>
        String(a?.ownerEmail || a?.owner_email || '').trim().toLowerCase() !== normalizedEmail));
    }
    const localDonationRows = storage.get('donations', []);
    if (Array.isArray(localDonationRows)) {
      storage.set('donations', localDonationRows.filter(d =>
        String(d?.donorEmail || d?.donor_email || '').trim().toLowerCase() !== normalizedEmail));
    }
  }
  // 관리자 회원 삭제 기록: 서버 프로필만 지우면 로그인 계정(auth)이 남아 있어
  // 그 회원이 다시 로그인할 때 프로필이 자동으로 되살아났습니다.
  // 삭제한 이메일·계정 id를 이 브라우저에 남겨 목록 재등장과 자동 재생성을 막습니다.
  // 같은 이메일로 새로 가입해 계정 id가 바뀌면 새 회원으로 보고 기록을 지웁니다.
  const deletedAccounts = () => {
    const v = storage.get('deletedAccounts', {});
    return (v && typeof v === 'object' && !Array.isArray(v)) ? v : {};
  };
  const deletedAccountRecord = email =>
    deletedAccounts()[String(email || '').trim().toLowerCase()] || null;
  function isDeletedAccount(email, id = '') {
    const rec = deletedAccountRecord(email);
    if (!rec) return false;
    if (rec.id && id && rec.id !== id) {
      const all = deletedAccounts();
      delete all[String(email || '').trim().toLowerCase()];
      storage.set('deletedAccounts', all);
      return false;
    }
    return true;
  }
  function markAccountDeleted(email, id = '') {
    const normalized = String(email || '').trim().toLowerCase();
    if (!normalized || normalized === SUPER_ADMIN_EMAIL) return;
    const all = deletedAccounts();
    all[normalized] = {id: id || all[normalized]?.id || '', deletedAt: new Date().toISOString()};
    storage.set('deletedAccounts', all);
  }
  // 삭제한 회원의 이 브라우저 기록을 전부 지웁니다(계정·찜·최애·예매·후기·관람·취향 등).
  function purgeLocalMemberRecords(email, id = '') {
    const normalized = String(email || '').trim().toLowerCase();
    if (!normalized) return;
    const accounts = storage.get('accounts', {});
    Object.keys(accounts).forEach(key => {
      if (String(key).trim().toLowerCase() === normalized
          || (id && accounts[key]?.id === id)) delete accounts[key];
    });
    storage.set('accounts', accounts);
    const byOwner = personalByOwner();
    delete byOwner[`member:${normalized}`];
    storage.set('personalByOwner', byOwner);
    const dropKey = (storeKey, key) => {
      const all = storage.get(storeKey, {});
      if (all && typeof all === 'object' && !Array.isArray(all)) {
        delete all[key];
        storage.set(storeKey, all);
      }
    };
    dropKey('wallets', normalized);
    dropKey('tastes', normalized);
    dropKey('recentSearchesByOwner', `member:${normalized}`);
    dropKey('hiddenNotifications', normalized);
    dropKey('loginFails', normalized);
    if (id) dropKey('dbMigrated', id);
    const dropRows = (storeKey, match) => {
      const rows = storage.get(storeKey, []);
      if (Array.isArray(rows)) storage.set(storeKey, rows.filter(row => !match(row)));
    };
    const mine = row => String(row?.ownerEmail || row?.owner_email || '').trim().toLowerCase() === normalized
      || (!!id && (row?.ownerId === id || row?.user_id === id));
    dropRows('customActors', mine);
    dropRows('showApplications', mine);
    dropRows('donations', row =>
      String(row?.donorEmail || row?.donor_email || '').trim().toLowerCase() === normalized
      || (!!id && (row?.donorId === id || row?.donor_id === id)));
    dropRows('notifications', row =>
      String(row?.targetId || '').trim().toLowerCase() === normalized
      || (!!id && row?.targetId === id));
    try {
      if (Array.isArray(dbActorsCache)) {
        dbActorsCache = dbActorsCache.filter(a =>
          String(a?.ownerEmail || '').trim().toLowerCase() !== normalized
          && !(id && a?.ownerId === id));
      }
    } catch {}
  }
  const favorites = () => personalGet('favorites', []).filter(id => workById(id));
  const favoriteActors = () => personalGet('favoriteActors', []).filter(id => actorById(id));
  const reservations = () => personalGet('reservations', []);
  const reviews = () => personalGet('reviews', []);
  const watchedRecords = () => personalGet('watchedRecords', []);
  const workViews = () => personalGet('workViews', {});
  const parseWorkDate = value => {
    const m = String(value || '').match(/(\d{4})\.(\d{1,2})\.(\d{1,2})/);
    return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
  };
  function workDateRange(work) {
    if (work.isMovie) {
      const release = parseWorkDate(work.releaseDate);
      return {start:release, end:null};
    }
    const parts = String(work.date || '').split('~').map(x => parseWorkDate(x.trim()));
    return {start:parts[0] || null, end:parts[1] || parts[0] || null};
  }
  function workStatus(work, today = new Date()) {
    const day = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    const {start, end} = workDateRange(work);
    if (work.isMovie) {
      if (work.status === '종영') return 'ended';
      if ((start && start > day) || work.status === '개봉 예정') return 'upcoming';
      return 'current';
    }
    if (end && end < day) return 'ended';
    if (start && start > day) return 'upcoming';
    return 'current';
  }
  function workYear(work) {
    if (work.year) return Number(work.year);
    const {start} = workDateRange(work);
    return start ? start.getFullYear() : null;
  }
  const workStatusLabel = work => ({current:work.isMovie ? '상영 중' : '공연 중', upcoming:work.isMovie ? '개봉 예정' : '공연 예정', ended:work.isMovie ? '종영' : '공연 종료'}[workStatus(work)]);
  // 포인트·쿠폰은 가입 시 지급하지 않고, 예매·후기 같은 활동으로만 쌓입니다.
  const wallets = () => storage.get('wallets', {});
  function getWallet(email = getUser()?.email) {
    storage.remove('points'); storage.remove('coupons'); // 과거 가입 지급분으로 보이는 전역 값 정리
    if (!email) return {points:0, coupons:[], rewardedReservations:[], reviewMilestones:0};
    const all = wallets();
    if (!all[email]) {
      all[email] = {points:0, coupons:[], rewardedReservations:[], reviewMilestones:0};
      storage.set('wallets', all);
    }
    const wallet = all[email];
    wallet.points = Number(wallet.points) || 0;
    wallet.coupons = Array.isArray(wallet.coupons) ? wallet.coupons : [];
    wallet.rewardedReservations = Array.isArray(wallet.rewardedReservations) ? wallet.rewardedReservations : [];
    wallet.reviewMilestones = Number(wallet.reviewMilestones) || 0;
    return wallet;
  }
  function saveWallet(wallet, email = getUser()?.email) {
    if (!email) return;
    const all = wallets(); all[email] = wallet; storage.set('wallets', all);
    if (dbLoggedIn() && email === getUser()?.email) {
      dbPush(DB.updateProfile(dbUserId(), {points: Number(wallet.points) || 0, coupons: wallet.coupons || []}));
    }
  }
  function rewardReservation(reservation) {
    const wallet = getWallet();
    if (wallet.rewardedReservations.includes(reservation.id)) return '';
    const points = Math.max(1, Number(reservation.qty) || 1) * 100;
    wallet.points += points;
    wallet.rewardedReservations.push(reservation.id);
    let couponText = '';
    if (wallet.rewardedReservations.length === 1) {
      wallet.coupons.unshift({id:`coupon-${Date.now()}`, title:'5% 할인 쿠폰',
        desc:'예매 완료 감사 쿠폰 · 다음 예매 시 사용 가능', used:false, createdAt:new Date().toISOString()});
      couponText = ' 첫 예매 감사 쿠폰도 지급됐습니다.';
    }
    saveWallet(wallet);
    return ` ${points.toLocaleString('ko-KR')}P가 적립됐습니다.${couponText}`;
  }
  function rewardReview(totalReviews) {
    const wallet = getWallet();
    wallet.points += 100;
    let couponText = '';
    const milestone = Math.floor(totalReviews / 3);
    if (milestone > wallet.reviewMilestones) {
      wallet.reviewMilestones = milestone;
      wallet.coupons.unshift({id:`coupon-${Date.now()}`, title:'10% 할인 쿠폰',
        desc:'후기 3개 작성 감사 쿠폰 · 일부 공연 제외', used:false, createdAt:new Date().toISOString()});
      couponText = ' 후기 감사 쿠폰도 지급됐습니다.';
    }
    saveWallet(wallet);
    return ` 100P가 적립됐습니다.${couponText}`;
  }
  // 사용자가 신청한 배우. 로그인 시 DB(actor_applications)가 원본이고,
  // localStorage customActors는 미러/오프라인 폴백입니다. 상태가 없는 기존 등록분은 승인된 것으로 취급합니다.
  let dbActorsCache = [];
  const customActors = () => {
    const merged = [...dbActorsCache];
    storage.get('customActors', []).forEach(a => {
      if (a && a.id && !merged.some(x => x.id === a.id)) merged.push(a);
    });
    // 승인 배우 사진은 회원 입력이라 렌더링 전에 형식을 검증합니다(SVG·스크립트 주소 차단).
    return merged.filter(a => a && a.id && a.name)
      .map(a => ({...a, image: safeImageSrc(a.image) || placeholderImage(a.name)}));
  };
  const actorStatus = a => a.status || 'approved';
  // 내 신청은 현재 계정의 소유자 ID/이메일이 정확히 일치할 때만 인정합니다.
  // 소유자 정보가 없는 예전 로컬 등록분을 모든 새 회원의 기록으로 보여주지 않습니다.
  const myCustomActors = () => {
    const user = getUser();
    if (!user?.email) return [];
    const email = String(user.email).trim().toLowerCase();
    return customActors().filter(a => a.ownerId
      ? !!user.id && a.ownerId === user.id
      : String(a.ownerEmail || '').trim().toLowerCase() === email);
  };
  const approvedCustomActors = () => customActors().filter(a => actorStatus(a) === 'approved');
  const pendingCustomActors = () => customActors().filter(a => actorStatus(a) === 'pending');
  const allActors = () => {
    // 새로 등록한 배우(등록 신청 승인 배우)는 기본 목록에 나오지 않고 검색하면 나옵니다.
    const approved = approvedCustomActors().map(a => ({...a, hiddenFromList: true}));
    const seenIds = new Set(approved.map(a => a.id));
    const seenNames = new Set(approved.map(a => a.name));
    return [...approved, ...DATA.actors.filter(a => !seenIds.has(a.id) && !seenNames.has(a.name))];
  };
  const listedActors = () => allActors().filter(a => !a.hiddenFromList);
  const statusLabel = status => ({pending:'검토 중', approved:'승인됨', rejected:'반려됨'}[status] || '검토 중');
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  // ---------- 배우·작품별 SEO ----------
  // 기본 배우는 정적 프로필 페이지(actors/<id>.html)가 검색엔진에 색인되고,
  // 상세 화면을 열면 제목·설명·구조화 데이터도 그 배우/작품 기준으로 바꿉니다.
  const SITE_ORIGIN = 'https://sceneup.kro.kr';
  const actorProfileUrl = actor => DATA.actors.some(a => a.id === actor?.id)
    ? `${SITE_ORIGIN}/actors/${encodeURIComponent(actor.id)}.html`
    : `${SITE_ORIGIN}/actors.html#${encodeURIComponent(actor?.id || '')}`;
  function updateSeo({title, description, url, image, jsonLd}) {
    const setMeta = (selector, attr, value) => {
      let el = document.head.querySelector(selector);
      if (!el) { el = document.createElement('meta'); document.head.appendChild(el); }
      el.setAttribute(attr, value);
      return el;
    };
    if (title) { document.title = title; i18nOriginalTitle = title; }
    if (description) {
      setMeta('meta[name="description"]', 'content', description).setAttribute('name', 'description');
      setMeta('meta[property="og:description"]', 'content', description).setAttribute('property', 'og:description');
      setMeta('meta[name="twitter:description"]', 'content', description).setAttribute('name', 'twitter:description');
    }
    if (title) {
      setMeta('meta[property="og:title"]', 'content', title).setAttribute('property', 'og:title');
      setMeta('meta[name="twitter:title"]', 'content', title).setAttribute('name', 'twitter:title');
    }
    if (url) {
      let canonical = document.head.querySelector('link[rel="canonical"]');
      if (!canonical) { canonical = document.createElement('link'); canonical.rel = 'canonical'; document.head.appendChild(canonical); }
      canonical.href = url;
      setMeta('meta[property="og:url"]', 'content', url).setAttribute('property', 'og:url');
    }
    if (image) {
      const absolute = /^https?:\/\//.test(image) ? image : `${SITE_ORIGIN}/${String(image).replace(/^\//, '')}`;
      setMeta('meta[property="og:image"]', 'content', absolute).setAttribute('property', 'og:image');
      setMeta('meta[name="twitter:image"]', 'content', absolute).setAttribute('name', 'twitter:image');
    }
    if (jsonLd) {
      let script = document.getElementById('sceneupDynamicLd');
      if (!script) {
        script = document.createElement('script');
        script.type = 'application/ld+json'; script.id = 'sceneupDynamicLd';
        document.head.appendChild(script);
      }
      script.textContent = JSON.stringify(jsonLd);
    }
  }
  function actorSeo(actor) {
    const works = (actor.works || []).map(w => Array.isArray(w) ? w[1] : w.title).filter(Boolean);
    const description = actor.desc
      || `${actor.name} ${actor.role || '배우'} 프로필${works.length ? ` · 대표작 ${works.slice(0, 3).join(', ')}` : ''} · 씬업 scene up`;
    const url = actorProfileUrl(actor);
    updateSeo({
      title: t3(`${actor.name} 배우 프로필 | 씬업 scene up`,
        `${actor.name} Actor Profile | scene up`, `${actor.name} 俳優プロフィール | scene up`),
      description, url, image: actor.image,
      jsonLd: {'@context': 'https://schema.org', '@type': 'ProfilePage', url,
        mainEntity: {'@type': 'Person', name: actor.name,
          jobTitle: actor.role || '배우', description,
          image: actor.image ? `${SITE_ORIGIN}/${String(actor.image).replace(/^\//, '')}` : undefined,
          affiliation: actor.agency ? {'@type': 'Organization', name: actor.agency} : undefined,
          alumniOf: actor.education || undefined,
          knowsAbout: works.slice(0, 8)}}
    });
  }
  // 배우 구분: 구분이 없는 기존 등록분·기본 데이터는 프로 배우로 간주합니다.
  const ACTOR_TYPES = {pro:'프로 배우', student:'대학생 배우', rookie:'신인 배우'};
  const actorTypeOf = a => ACTOR_TYPES[a?.actorType] ? a.actorType : 'pro';
  const actorTypeLabel = a => ACTOR_TYPES[actorTypeOf(a)];
  const isStudentActor = a => actorTypeOf(a) === 'student';
  const isRookieActor = a => actorTypeOf(a) === 'rookie';
  const studentInfoText = a => isStudentActor(a)
    ? [a.school, a.department, a.grade].filter(Boolean).join(' · ') : '';
  const studentBadgeHTML = a => isStudentActor(a) ? '<span class="student-badge">대학생</span>'
    : isRookieActor(a) ? '<span class="student-badge rookie-badge">신인</span>' : '';

  // ---------- 제작사 공연 등록 신청 ----------
  // 제작사 회원이 등록한 공연은 관리자 승인 후에만 공개 작품 목록에 들어갑니다.
  // Supabase show_applications 테이블(schema-producer.sql)이 준비되면 서버가 원본이고,
  // 실행 전·오프라인에서는 이 브라우저(localStorage)에 저장해 동작합니다.
  let dbShowApplicationsCache = null;
  let showApplicationsDbState = 'unknown'; // 'ok' | 'unavailable' | 'unknown'
  let showApplicationsLoadTriedFor = '';
  const injectedShowIds = new Set();
  const localShowApplications = () => storage.get('showApplications', []);
  function saveLocalShowApplications(list) {
    try { storage.set('showApplications', list); return true; }
    catch { toast('저장 공간이 부족해 공연 신청을 저장하지 못했습니다. 포스터를 더 작은 파일로 바꿔주세요.'); return false; }
  }
  const showApplicationStatus = app => ['pending','approved','rejected'].includes(app?.status) ? app.status : 'pending';
  function normalizeShowApplication(app = {}) {
    return {
      id: app.id || '', dbId: app.dbId || (isDbId(app.id) ? app.id : ''),
      ownerId: app.ownerId || '', ownerEmail: app.ownerEmail || '',
      companyName: app.companyName || '', contactName: app.contactName || '',
      contactPhone: app.contactPhone || '', contactEmail: app.contactEmail || '',
      title: app.title || '', subtitle: app.subtitle || '', type: app.type || '뮤지컬',
      genre: DATA.genres.some(g => g.id === app.genre) ? app.genre : 'drama',
      subGenre: Array.isArray(app.subGenre) ? app.subGenre.filter(id => subGenreById(id)) : [],
      startDate: app.startDate || '', endDate: app.endDate || '',
      venue: app.venue || '', venueAddress: app.venueAddress || '',
      poster: safeImageSrc(app.poster), desc: app.desc || '', long: app.long || '',
      cast: Array.isArray(app.cast)
        ? app.cast.filter(c => c && c.name)
            .map(c => ({...c, image: safeImageSrc(c.image)})) : [],
      price: Number(app.price) || 0,
      prices: Array.isArray(app.prices) ? app.prices.filter(x => x && x.grade) : [],
      runtime: app.runtime || '', grade: app.grade || '', ticketUrl: safeExternalUrl(app.ticketUrl),
      schedule: app.schedule || '', notices: app.notices || '',
      performanceTime: app.performanceTime || '',
      credits: (app.credits && typeof app.credits === 'object' && !Array.isArray(app.credits)) ? app.credits : {},
      status: showApplicationStatus(app), rejectionReason: app.rejectionReason || '',
      submittedAt: app.submittedAt || app.createdAt || '', reviewedAt: app.reviewedAt || '',
      source: app.source || 'local', dbSubmitted: !!app.dbSubmitted
    };
  }
  function allShowApplications() {
    const db = (dbShowApplicationsCache || []).map(normalizeShowApplication);
    const dbIds = new Set(db.map(x => x.id));
    const local = localShowApplications().map(normalizeShowApplication)
      .filter(x => x.id && x.title && !dbIds.has(x.id) && !x.dbSubmitted);
    return [...db, ...local]
      .sort((a,b) => String(b.submittedAt).localeCompare(String(a.submittedAt)));
  }
  const approvedShowApplications = () =>
    allShowApplications().filter(x => showApplicationStatus(x) === 'approved');
  const pendingShowApplications = () =>
    allShowApplications().filter(x => showApplicationStatus(x) === 'pending');
  function myShowApplications() {
    const user = getUser(); if (!user?.email) return [];
    const email = String(user.email).trim().toLowerCase();
    return allShowApplications().filter(x => x.ownerId
      ? !!dbUserId() && x.ownerId === dbUserId()
      : String(x.ownerEmail || '').trim().toLowerCase() === email);
  }
  const formatShowDate = value => {
    const m = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return m ? `${m[1]}.${m[2]}.${m[3]}` : String(value || '');
  };
  function showApplicationToWork(app) {
    const a = normalizeShowApplication(app);
    const prices = a.prices.length ? a.prices
      : (a.price ? [{grade:'기본가', price:a.price}] : []);
    const minPrice = prices.length
      ? Math.min(...prices.map(x => Number(x.price) || Infinity)) : a.price;
    return {
      id: a.id, title: a.title, subtitle: a.subtitle, genre: a.genre,
      genreLabel: genreById(a.genre).name, subGenre: a.subGenre,
      type: a.type, venue: a.venue,
      date: [formatShowDate(a.startDate), formatShowDate(a.endDate)].filter(Boolean).join(' ~ '),
      price: Number.isFinite(minPrice) ? minPrice : 0,
      grade: a.grade, runtime: a.runtime, desc: a.desc, long: a.long || a.desc,
      poster: a.poster || placeholderImage(a.title), ticketUrl: a.ticketUrl,
      year: Number(String(a.startDate).slice(0,4)) || new Date().getFullYear(),
      cast: a.cast.map(c => c.name), producer: a.companyName,
      director: a.credits?.director || '',
      isMovie: a.type === '영화',
      releaseDate: formatShowDate(a.startDate),
      status: a.startDate && a.startDate > new Date().toISOString().slice(0,10)
        ? '개봉 예정' : '상영 중',
      customShow: true, producerShow: true, ownerEmail: a.ownerEmail
    };
  }
  // 승인된 제작사 공연만 DATA.shows에 주입해 홈·장르·검색·상세·AI가 같은 목록을 씁니다.
  function syncApprovedShowsToData() {
    const approved = approvedShowApplications();
    const approvedIds = new Set(approved.map(x => x.id));
    [DATA.shows, MOVIES].forEach(list => {
      for (let i = list.length - 1; i >= 0; i--) {
        if (injectedShowIds.has(list[i].id) && !approvedIds.has(list[i].id)) {
          list.splice(i, 1);
        }
      }
    });
    injectedShowIds.forEach(id => {
      if (!approvedIds.has(id) && window.SCENEUP_SHOW_INFO) delete window.SCENEUP_SHOW_INFO[id];
    });
    injectedShowIds.clear();
    approved.forEach(app => {
      const work = showApplicationToWork(app);
      const targetList = work.isMovie ? MOVIES : DATA.shows;
      const otherList = work.isMovie ? DATA.shows : MOVIES;
      const otherIdx = otherList.findIndex(x => x.id === work.id);
      if (otherIdx >= 0) otherList.splice(otherIdx, 1);
      const idx = targetList.findIndex(x => x.id === work.id);
      if (idx >= 0) targetList[idx] = work; else targetList.unshift(work);
      injectedShowIds.add(work.id);
      if (window.SCENEUP_SHOW_INFO) {
        window.SCENEUP_SHOW_INFO[work.id] = {
          ...(window.SCENEUP_SHOW_INFO[work.id] || {}),
          synopsis: app.long || app.desc, casting: app.cast,
          prices: app.prices.length ? app.prices
            : (app.price ? [{grade:'기본가', price:app.price}] : []),
          venueAddress: app.venueAddress, producer: app.companyName,
          host: app.companyName, schedule: app.schedule,
          performanceTime: app.performanceTime, credits: app.credits,
          notices: app.notices ? app.notices.split('\n').map(x => x.trim()).filter(Boolean) : [],
          ticketUrl: app.ticketUrl
        };
      }
    });
  }
  function showApplicationFromDb(row) {
    return normalizeShowApplication({
      id: row.id, dbId: row.id, ownerId: row.user_id || '', ownerEmail: row.owner_email || '',
      companyName: row.company_name || '', contactName: row.contact_name || '',
      contactPhone: row.contact_phone || '', contactEmail: row.contact_email || '',
      title: row.title || '', subtitle: row.subtitle || '', type: row.show_type || '뮤지컬',
      genre: row.genre || 'drama', subGenre: row.sub_genres || [],
      startDate: row.start_date || '', endDate: row.end_date || '',
      venue: row.venue || '', venueAddress: row.venue_address || '',
      poster: row.poster || '', desc: row.description || '', long: row.synopsis || '',
      cast: row.casting || [], price: row.price || 0, prices: row.prices || [],
      runtime: row.runtime || '', grade: row.age_grade || '', ticketUrl: row.ticket_url || '',
      schedule: row.schedule || '', notices: row.notices || '',
      performanceTime: row.performance_time || '', credits: row.credits || {},
      status: row.status || 'pending', rejectionReason: row.reject_reason || '',
      submittedAt: row.created_at || '', reviewedAt: row.reviewed_at || '', source: 'db'
    });
  }
  function showApplicationToDb(app, options = {}) {
    const a = normalizeShowApplication(app);
    const row = {
      owner_email: a.ownerEmail || getUser()?.email || '',
      company_name: a.companyName, contact_name: a.contactName,
      contact_phone: a.contactPhone, contact_email: a.contactEmail,
      title: a.title, subtitle: a.subtitle, show_type: a.type, genre: a.genre,
      sub_genres: a.subGenre, start_date: a.startDate || null, end_date: a.endDate || null,
      venue: a.venue, venue_address: a.venueAddress,
      poster: safeImageSrc(a.poster) || null,
      description: a.desc, synopsis: a.long, casting: a.cast,
      price: a.price || null, prices: a.prices, runtime: a.runtime,
      age_grade: a.grade, ticket_url: a.ticketUrl, schedule: a.schedule,
      notices: a.notices, performance_time: a.performanceTime, credits: a.credits,
      status: showApplicationStatus(a),
      reject_reason: a.rejectionReason || '',
      reviewed_at: a.reviewedAt || null
    };
    if (!options.forUpdate) row.user_id = a.ownerId || dbUserId();
    return row;
  }
  async function loadShowApplicationsFromDb(options = {}) {
    if (!dbAvailable() || !DB.client) { showApplicationsDbState = 'unavailable'; return false; }
    try {
      const queries = [
        // 공개 공연은 담당자 연락처·소유자 이메일을 받지 않습니다(본인·관리자 조회는 아래 전체 조회).
        DB.client.from('show_applications')
          .select('id,company_name,title,subtitle,show_type,genre,sub_genres,start_date,end_date,venue,venue_address,poster,description,synopsis,casting,price,prices,runtime,age_grade,ticket_url,schedule,notices,performance_time,credits,status,created_at')
          .eq('status', 'approved').order('created_at', {ascending:false}).limit(500)
      ];
      if (options.admin) {
        queries.push(DB.client.from('show_applications').select('*')
          .order('created_at', {ascending:false}).limit(500));
      } else if (dbLoggedIn()) {
        queries.push(DB.client.from('show_applications').select('*')
          .eq('user_id', dbUserId()).order('created_at', {ascending:false}).limit(500));
      }
      const results = await Promise.all(queries);
      if (results.some(r => r.error)) { showApplicationsDbState = 'unavailable'; return false; }
      const byId = new Map();
      results.forEach(r => (r.data || []).forEach(row => byId.set(row.id, showApplicationFromDb(row))));
      dbShowApplicationsCache = [...byId.values()];
      showApplicationsDbState = 'ok';
      syncApprovedShowsToData();
      return true;
    } catch {
      showApplicationsDbState = 'unavailable';
      return false;
    }
  }
  function persistShowApplication(app) {
    const normalized = normalizeShowApplication(app);
    if (dbShowApplicationsCache && (normalized.source === 'db' || isDbId(normalized.id))) {
      dbShowApplicationsCache = [normalized,
        ...dbShowApplicationsCache.filter(x => x.id !== normalized.id)];
    }
    const local = [normalized,
      ...localShowApplications().map(normalizeShowApplication).filter(x => x.id !== normalized.id)];
    const ok = saveLocalShowApplications(local);
    syncApprovedShowsToData();
    return ok;
  }
  async function submitShowApplication(input, existing = null) {
    const user = getUser();
    const now = new Date().toISOString();
    let app = normalizeShowApplication({
      ...(existing || {}), ...input,
      id: existing?.id || `show-${Date.now().toString(36)}${Math.floor(Math.random()*1e4).toString(36)}`,
      ownerId: existing?.ownerId || dbUserId() || '',
      ownerEmail: existing?.ownerEmail || user?.email || '',
      status: 'pending', rejectionReason: '', reviewedAt: '',
      submittedAt: now, source: existing?.source || 'local', dbSubmitted: false
    });
    let dbOk = false;
    if (dbLoggedIn() && DB.client) {
      try {
        if (existing && isDbId(existing.id)) {
          const res = await DB.client.from('show_applications')
            .update(showApplicationToDb(app, {forUpdate:true})).eq('id', existing.id)
            .select().single();
          if (!res.error && res.data) { app = showApplicationFromDb(res.data); dbOk = true; }
        } else {
          const row = showApplicationToDb(app);
          const res = await DB.client.from('show_applications').insert(row).select().single();
          if (!res.error && res.data) { app = showApplicationFromDb(res.data); dbOk = true; }
          else {
            const retry = await DB.client.from('show_applications').insert(row);
            if (!retry.error) { app.dbSubmitted = true; dbOk = true; }
          }
        }
      } catch {}
      showApplicationsDbState = dbOk ? 'ok' : 'unavailable';
    }
    const saved = persistShowApplication(app);
    return {application: app, dbOk, saved};
  }
  async function updateShowApplication(id, patch) {
    const current = allShowApplications().find(x => x.id === id);
    if (!current) return {ok:false, dbOk:false};
    const next = normalizeShowApplication({...current, ...patch});
    let dbOk = !isDbId(id);
    if (isDbId(id) && dbLoggedIn() && DB.client) {
      try {
        const res = await DB.client.from('show_applications')
          .update(showApplicationToDb(next, {forUpdate:true})).eq('id', id);
        dbOk = !res.error;
      } catch { dbOk = false; }
      showApplicationsDbState = dbOk ? 'ok' : 'unavailable';
    }
    const saved = persistShowApplication(next);
    return {ok: saved, dbOk, application: next};
  }
  async function deleteShowApplication(id) {
    let dbOk = !isDbId(id);
    if (isDbId(id) && dbLoggedIn() && DB.client) {
      try {
        const res = await DB.client.from('show_applications').delete().eq('id', id);
        dbOk = !res.error;
      } catch { dbOk = false; }
    }
    if (dbShowApplicationsCache) {
      dbShowApplicationsCache = dbShowApplicationsCache.filter(x => x.id !== id);
    }
    saveLocalShowApplications(localShowApplications().filter(x => x.id !== id));
    syncApprovedShowsToData();
    return dbOk;
  }
  syncApprovedShowsToData();

  // ---------- 회원 프로필 공통 ----------
  const REGIONS = ['서울특별시','부산광역시','대구광역시','인천광역시','광주광역시','대전광역시','울산광역시','세종특별자치시','경기도','강원특별자치도','충청북도','충청남도','전북특별자치도','전라남도','경상북도','경상남도','제주특별자치도','해외'];
  const INTEREST_TYPES = ['뮤지컬','연극','영화'];
  const GENDER_LABELS = {female:'여성', male:'남성', other:'기타', undisclosed:'선택 안 함'};
  const MEMBER_TYPES = {general:'일반 회원', actor:'배우 회원', producer:'제작사 회원'};
  const memberTypeOf = account => MEMBER_TYPES[account?.memberType] ? account.memberType : 'general';
  const memberTypeLabel = account => MEMBER_TYPES[memberTypeOf(account)];
  const isProducerUser = (user = getUser()) => !!user && (memberTypeOf(user) === 'producer' || isAdminUser(user));
  const producerStatusOf = account => memberTypeOf(account) !== 'producer' ? ''
    : ['pending','approved','rejected'].includes(account?.producerStatus) ? account.producerStatus : 'pending';
  const producerStatusLabel = account => ({pending:'제작사 승인 검토 중',
    approved:'제작사 승인됨', rejected:'제작사 승인 반려'}[producerStatusOf(account)] || '');
  // 공연 업로드는 제작사로 회원가입한 회원에게만 보입니다(관리자 제외).
  // 제작사 승인 검토 중이어도 가입 유형이 제작사면 보이고, 신청한 공연은 관리자 승인 후에만 공개됩니다.
  const canUploadShow = (user = getUser()) => isProducerUser(user);
  const normalizeAccount = (account = {}) => ({
    id:'', name:'', nickname:'', email:'', password:'', passwordHash:'', role:'member', avatar:'',
    memberType:'general', companyName:'', companyContactName:'', companyPhone:'',
    companyEmail:'', companyWebsite:'', companyIntro:'',
    producerStatus:'', producerRejectReason:'', producerReviewedAt:'',
    claimedActorId:'', claimedActorName:'', actorClaimStatus:'', actorClaimRejectReason:'',
    birthdate:'', gender:'', phone:'', region:'', interestTypes:[], interests:[],
    notifications:{shows:true, actors:true, marketing:false},
    marketingConsent:false, termsAgreedAt:'', privacyAgreedAt:'', guardianConsent:false, createdAt:'',
    ...account,
    password: '',
    passwordHash: /^pbkdf2-sha256\$\d+\$[a-z0-9+/=]+\$[a-z0-9+/=]+$/i.test(account.passwordHash || '')
      ? account.passwordHash : '',
    memberType: MEMBER_TYPES[account.memberType] ? account.memberType : 'general',
    companyName: account.companyName || '', companyContactName: account.companyContactName || '',
    companyPhone: account.companyPhone || '', companyEmail: account.companyEmail || '',
    avatar: safeImageSrc(account.avatar),
    companyWebsite: safeExternalUrl(account.companyWebsite), companyIntro: account.companyIntro || '',
    producerStatus: account.producerStatus || '',
    producerRejectReason: account.producerRejectReason || '',
    producerReviewedAt: account.producerReviewedAt || '',
    claimedActorId: account.claimedActorId || '',
    claimedActorName: account.claimedActorName || '',
    actorClaimStatus: ['pending','approved','rejected'].includes(account.actorClaimStatus)
      ? account.actorClaimStatus : '',
    actorClaimRejectReason: account.actorClaimRejectReason || '',
    nickname: account.nickname || account.name || '',
    interestTypes: Array.isArray(account.interestTypes) ? account.interestTypes : [],
    interests: Array.isArray(account.interests) ? account.interests : [],
    notifications:{shows:true, actors:true, marketing:!!account.marketingConsent, ...(account.notifications || {})}
  });
  const displayNameOf = account => normalizeAccount(account).nickname || normalizeAccount(account).name || String(account?.email || '').split('@')[0];
  const sessionFromAccount = account => {
    const a = normalizeAccount(account);
    return {id:a.id || '', name:displayNameOf(a), realName:a.name || '', nickname:a.nickname || '', email:a.email,
      role:isAdminEmail(a.email) ? 'admin' : (a.role || 'member'), avatar:a.avatar || '',
      memberType:a.memberType, companyName:a.companyName, companyContactName:a.companyContactName,
      companyPhone:a.companyPhone, companyEmail:a.companyEmail, companyWebsite:a.companyWebsite,
      companyIntro:a.companyIntro, producerStatus:a.producerStatus,
      producerRejectReason:a.producerRejectReason, producerReviewedAt:a.producerReviewedAt,
      claimedActorId:a.claimedActorId, claimedActorName:a.claimedActorName,
      actorClaimStatus:a.actorClaimStatus, actorClaimRejectReason:a.actorClaimRejectReason,
      birthdate:a.birthdate || '', gender:a.gender || '', phone:a.phone || '', region:a.region || '',
      interestTypes:a.interestTypes, interests:a.interests, notifications:a.notifications,
      marketingConsent:!!a.marketingConsent, createdAt:a.createdAt || ''};
  };
  const validEmail = email => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(email || '').trim());
  const passwordError = pw => {
    if (!pw) return '비밀번호를 입력해주세요.';
    if (pw.length < 8) return '비밀번호는 8자 이상이어야 합니다.';
    if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return '영문과 숫자를 함께 사용해주세요.';
    if (/\s/.test(pw)) return '비밀번호에는 공백을 사용할 수 없습니다.';
    return '';
  };
  // 로컬 폴백 계정 비밀번호는 평문으로 저장하지 않습니다.
  // HTTPS에서는 WebCrypto PBKDF2를 쓰고, HTTP 등 WebCrypto가 없는 환경에서는
  // 같은 형식의 순수 JS PBKDF2로 대체합니다(서버 계정은 Supabase Auth가 원본입니다).
  const bytesToBase64 = bytes => btoa(String.fromCharCode(...bytes));
  const base64ToBytes = value => Uint8Array.from(atob(value), c => c.charCodeAt(0));
  const timingSafeEqual = (a, b) => {
    if (a.length !== b.length) return false;
    let diff = 0;
    for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
    return diff === 0;
  };
  function sha256Bytes(input) {
    const K = [0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
      0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
      0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
      0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
      0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
      0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
      0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
      0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
    let h0=0x6a09e667,h1=0xbb67ae85,h2=0x3c6ef372,h3=0xa54ff53a;
    let h4=0x510e527f,h5=0x9b05688c,h6=0x1f83d9ab,h7=0x5be0cd19;
    const bitLength = input.length * 8;
    const paddedLength = Math.ceil((input.length + 9) / 64) * 64;
    const bytes = new Uint8Array(paddedLength);
    bytes.set(input); bytes[input.length] = 0x80;
    const view = new DataView(bytes.buffer);
    view.setUint32(paddedLength - 4, bitLength >>> 0);
    view.setUint32(paddedLength - 8, Math.floor(bitLength / 0x100000000));
    const w = new Uint32Array(64);
    const rotr = (x,n) => (x >>> n) | (x << (32 - n));
    for (let offset = 0; offset < paddedLength; offset += 64) {
      for (let i = 0; i < 16; i++) w[i] = view.getUint32(offset + i * 4);
      for (let i = 16; i < 64; i++) {
        const s0 = rotr(w[i-15],7) ^ rotr(w[i-15],18) ^ (w[i-15] >>> 3);
        const s1 = rotr(w[i-2],17) ^ rotr(w[i-2],19) ^ (w[i-2] >>> 10);
        w[i] = (w[i-16] + s0 + w[i-7] + s1) >>> 0;
      }
      let a=h0,b=h1,c=h2,d=h3,e=h4,f=h5,g=h6,h=h7;
      for (let i = 0; i < 64; i++) {
        const s1 = rotr(e,6) ^ rotr(e,11) ^ rotr(e,25);
        const ch = (e & f) ^ (~e & g);
        const temp1 = (h + s1 + ch + K[i] + w[i]) >>> 0;
        const s0 = rotr(a,2) ^ rotr(a,13) ^ rotr(a,22);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const temp2 = (s0 + maj) >>> 0;
        h=g; g=f; f=e; e=(d+temp1)>>>0; d=c; c=b; b=a; a=(temp1+temp2)>>>0;
      }
      h0=(h0+a)>>>0; h1=(h1+b)>>>0; h2=(h2+c)>>>0; h3=(h3+d)>>>0;
      h4=(h4+e)>>>0; h5=(h5+f)>>>0; h6=(h6+g)>>>0; h7=(h7+h)>>>0;
    }
    const out = new Uint8Array(32), outView = new DataView(out.buffer);
    [h0,h1,h2,h3,h4,h5,h6,h7].forEach((word,i) => outView.setUint32(i*4, word));
    return out;
  }
  function pbkdf2Sha256Fallback(passwordBytes, salt, iterations) {
    const key = passwordBytes.length > 64 ? sha256Bytes(passwordBytes) : passwordBytes;
    const ipad = new Uint8Array(64), opad = new Uint8Array(64);
    for (let i = 0; i < 64; i++) {
      const byte = key[i] || 0;
      ipad[i] = byte ^ 0x36; opad[i] = byte ^ 0x5c;
    }
    const hmac = message => {
      const inner = new Uint8Array(64 + message.length);
      inner.set(ipad); inner.set(message, 64);
      const innerHash = sha256Bytes(inner);
      const outer = new Uint8Array(96);
      outer.set(opad); outer.set(innerHash, 64);
      return sha256Bytes(outer);
    };
    const first = new Uint8Array(salt.length + 4);
    first.set(salt); new DataView(first.buffer).setUint32(salt.length, 1);
    let u = hmac(first);
    const result = new Uint8Array(u);
    for (let i = 1; i < iterations; i++) {
      u = hmac(u);
      for (let j = 0; j < result.length; j++) result[j] ^= u[j];
    }
    return result;
  }
  async function deriveLocalPassword(password, salt, iterations) {
    const passwordBytes = new TextEncoder().encode(String(password || ''));
    if (window.crypto?.subtle) {
      const key = await window.crypto.subtle.importKey('raw', passwordBytes, 'PBKDF2', false, ['deriveBits']);
      const bits = await window.crypto.subtle.deriveBits(
        {name:'PBKDF2', hash:'SHA-256', salt, iterations}, key, 256);
      return new Uint8Array(bits);
    }
    return pbkdf2Sha256Fallback(passwordBytes, salt, iterations);
  }
  async function hashLocalPassword(password) {
    const iterations = window.crypto?.subtle ? 210000 : 20000;
    const salt = new Uint8Array(16);
    window.crypto.getRandomValues(salt);
    const hash = await deriveLocalPassword(password, salt, iterations);
    return `pbkdf2-sha256$${iterations}$${bytesToBase64(salt)}$${bytesToBase64(hash)}`;
  }
  async function verifyLocalPassword(account, password) {
    const stored = String(account?.passwordHash || '');
    const match = stored.match(/^pbkdf2-sha256\$(\d+)\$([a-z0-9+/=]+)\$([a-z0-9+/=]+)$/i);
    if (match) {
      const iterations = Math.min(600000, Math.max(1000, Number(match[1]) || 0));
      try {
        const actual = await deriveLocalPassword(password, base64ToBytes(match[2]), iterations);
        return timingSafeEqual(actual, base64ToBytes(match[3]));
      } catch { return false; }
    }
    // 구버전 평문은 로그인 성공 시 즉시 해시로 교체합니다.
    return !!account?.password && account.password === password;
  }
  async function migrateLocalPasswords() {
    const initial = storage.get('accounts', {});
    for (const [email, raw] of Object.entries(initial || {})) {
      if (!raw?.password) continue;
      const passwordHash = raw.passwordHash || await hashLocalPassword(raw.password);
      // 해시 계산 중 다른 동기화가 계정을 바꿨을 수 있어 최신 값을 다시 읽어 병합합니다.
      const latest = storage.get('accounts', {});
      const current = latest[email];
      if (!current) continue;
      latest[email] = {...normalizeAccount(current),
        passwordHash: current.passwordHash || passwordHash};
      storage.set('accounts', latest);
    }
  }
  const formatPhone = value => {
    const digits = String(value || '').replace(/\D/g, '').slice(0, 11);
    if (digits.length <= 3) return digits;
    if (digits.length <= 7) return `${digits.slice(0,3)}-${digits.slice(3)}`;
    return `${digits.slice(0,3)}-${digits.slice(3, digits.length - 4)}-${digits.slice(-4)}`;
  };
  const validPhone = value => !value || /^01[016789]-\d{3,4}-\d{4}$/.test(formatPhone(value));
  const ageFromBirthdate = value => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return null;
    const birth = new Date(`${value}T00:00:00`);
    if (Number.isNaN(birth.getTime())) return null;
    const today = new Date();
    let age = today.getFullYear() - birth.getFullYear();
    if (today.getMonth() < birth.getMonth() || (today.getMonth() === birth.getMonth() && today.getDate() < birth.getDate())) age--;
    return age;
  };
  const birthdateError = value => {
    if (!value) return '생년월일을 입력해주세요.';
    const age = ageFromBirthdate(value);
    if (age === null || age < 0) return '올바른 생년월일을 입력해주세요.';
    if (age > 120) return '생년월일을 다시 확인해주세요.';
    return '';
  };

  // ---------- 배우 본인 확인 / 기존 배우 페이지 넘겨주기 ----------
  // 사용자 지시(2026-12-13): 회원가입 시 "배우이신가요?" 자동 팝업은 지금은 하지 않습니다.
  // 나중에 다시 켜려면 아래 값을 true로 바꾸면 됩니다. (마이페이지에서 직접 찾는 버튼과
  // 이미 연결된 배우 페이지·관리자 검토는 그대로 동작합니다.)
  const ACTOR_CLAIM_PROMPT_ENABLED = false;
  // 이미 등록된 배우가 회원가입하면 가입 정보(이름·생년월일·성별·지역)로 후보를 찾아
  // "어떤 배우님이신가요?"라고 묻습니다. 이름+생년월일이 정확히 맞으면 바로 연결하고,
  // 애매하면 관리자 검토(actor_claims)로 넘깁니다. 테이블 실행 전에는 로컬에 저장합니다.
  let dbActorClaimsCache = null;
  let actorClaimsDbState = 'unknown'; // 'ok' | 'unavailable' | 'unknown'
  let actorClaimsLoadTriedFor = '';
  const localActorClaims = () => storage.get('actorClaims', []);
  const actorClaimStatusOf = c =>
    ['pending','approved','rejected'].includes(c?.status) ? c.status : 'pending';
  function normalizeActorClaim(c = {}) {
    return {
      id: c.id || '', actorKey: c.actorKey || c.actor_key || '',
      actorName: c.actorName || c.actor_name || '',
      userId: c.userId || c.user_id || '', ownerEmail: c.ownerEmail || c.owner_email || '',
      memberName: c.memberName || c.member_name || '',
      birthdate: c.birthdate || '', gender: c.gender || '', region: c.region || '',
      matchScore: Number(c.matchScore ?? c.match_score) || 0,
      matchReasons: Array.isArray(c.matchReasons || c.match_reasons)
        ? (c.matchReasons || c.match_reasons) : [],
      status: actorClaimStatusOf(c),
      rejectReason: c.rejectReason || c.reject_reason || '',
      submittedAt: c.submittedAt || c.created_at || '',
      reviewedAt: c.reviewedAt || c.reviewed_at || '',
      source: c.source || 'local'
    };
  }
  function allActorClaims() {
    const db = (dbActorClaimsCache || []).map(normalizeActorClaim);
    const dbIds = new Set(db.map(x => x.id));
    const local = localActorClaims().map(normalizeActorClaim)
      .filter(x => x.id && !dbIds.has(x.id));
    return [...db, ...local]
      .sort((a,b) => String(b.submittedAt).localeCompare(String(a.submittedAt)));
  }
  const pendingActorClaims = () =>
    allActorClaims().filter(c => actorClaimStatusOf(c) === 'pending');
  const myActorClaims = () => {
    const user = getUser(); if (!user) return [];
    return allActorClaims().filter(c =>
      (c.userId && dbUserId() && c.userId === dbUserId())
      || (c.ownerEmail && user.email
        && c.ownerEmail.toLowerCase() === user.email.toLowerCase()));
  };
  const approvedClaimForActor = actorId => allActorClaims().find(c =>
    c.actorKey === actorId && actorClaimStatusOf(c) === 'approved');
  function saveLocalActorClaim(claim) {
    const next = normalizeActorClaim(claim);
    const list = [next, ...localActorClaims().map(normalizeActorClaim)
      .filter(x => x.id !== next.id)];
    storage.set('actorClaims', list);
    if (dbActorClaimsCache && (next.source === 'db' || isDbId(next.id))) {
      dbActorClaimsCache = [next, ...dbActorClaimsCache.filter(x => x.id !== next.id)];
    }
    return next;
  }
  // 계정(로컬 미러 + 세션)에 연결된 배우 정보를 반영합니다.
  function applyClaimToAccount(email, claim) {
    if (!email) return;
    const accounts = storage.get('accounts', {});
    const account = normalizeAccount(accounts[email] || {email});
    const next = {...account,
      claimedActorId: claim ? claim.actorKey : '',
      claimedActorName: claim ? claim.actorName : '',
      actorClaimStatus: claim ? actorClaimStatusOf(claim) : '',
      actorClaimRejectReason: claim && actorClaimStatusOf(claim) === 'rejected'
        ? (claim.rejectReason || '') : '',
      memberType: claim && account.memberType === 'general' ? 'actor' : account.memberType};
    accounts[email] = next;
    storage.set('accounts', accounts);
    const user = getUser();
    if (user && user.email && user.email.toLowerCase() === email.toLowerCase()) {
      setUser(sessionFromAccount(next), autoLoginEnabled());
    }
    if (dbLoggedIn() && user && user.email.toLowerCase() === email.toLowerCase()) {
      dbPush(DB.updateProfile(dbUserId(), {
        claimed_actor_id: next.claimedActorId || null,
        claimed_actor_name: next.claimedActorName || '',
        actor_claim_status: next.actorClaimStatus || null,
        member_type: next.memberType
      }));
    }
  }
  const actorBirthdateOf = actor => {
    const raw = String(actor?.birthdate || actor?.birth || '');
    let m = raw.match(/(\d{4})-(\d{2})-(\d{2})/);
    if (m) return `${m[1]}-${m[2]}-${m[3]}`;
    m = raw.match(/(\d{4})년\s*(\d{1,2})월\s*(\d{1,2})일/);
    if (m) return `${m[1]}-${m[2].padStart(2,'0')}-${m[3].padStart(2,'0')}`;
    m = raw.match(/(\d{4})년/);
    return m ? m[1] : '';
  };
  const normalizePersonName = v => String(v || '').replace(/\s+/g, '').toLowerCase();
  // 가입 정보와 기존 배우를 대조해 점수와 근거를 냅니다. 이름이 같아야 후보가 됩니다.
  function actorClaimCandidates(info = {}) {
    const name = normalizePersonName(info.name);
    if (!name) return [];
    const user = getUser();
    return allActors().map(actor => {
      if (normalizePersonName(actor.name) !== name) return null;
      // 이미 내 배우로 등록·연결된 페이지는 다시 묻지 않습니다.
      if (myCustomActors().some(a => a.id === actor.id)) return null;
      if (user?.claimedActorId === actor.id && user?.actorClaimStatus === 'approved') return null;
      let score = 60;
      const reasons = ['이름 일치'];
      const actorBirth = actorBirthdateOf(actor);
      const myBirth = String(info.birthdate || '');
      if (myBirth && actorBirth && actorBirth.length === 10) {
        if (actorBirth === myBirth) { score += 30; reasons.push('생년월일 일치'); }
        else { score -= 25; reasons.push('생년월일 다름'); }
      } else if (myBirth && actorBirth && actorBirth === myBirth.slice(0,4)) {
        score += 12; reasons.push('출생 연도 일치');
      } else if (actorBirth) {
        reasons.push('생년월일 확인 필요');
      }
      if (info.gender && actor.gender) {
        if (info.gender === actor.gender) { score += 10; reasons.push('성별 일치'); }
        else { score -= 30; reasons.push('성별 다름'); }
      }
      const regionShort = String(info.region || '').replace(/(특별시|광역시|특별자치시|특별자치도|도)$/, '');
      if (regionShort && String(actor.birth || '').includes(regionShort)) {
        score += 5; reasons.push('출생 지역 일치');
      }
      const otherClaim = approvedClaimForActor(actor.id);
      const myEmail = info.email || user?.email || '';
      const ownedByOther = (actor.ownerEmail && myEmail
          && actor.ownerEmail.toLowerCase() !== myEmail.toLowerCase())
        || (otherClaim && ((otherClaim.ownerEmail && myEmail
            && otherClaim.ownerEmail.toLowerCase() !== myEmail.toLowerCase())
          || (otherClaim.userId && dbUserId() && otherClaim.userId !== dbUserId())));
      if (ownedByOther) reasons.push('다른 계정에 연결된 페이지');
      const exactBirth = !!(myBirth && actorBirth && actorBirth.length === 10 && actorBirth === myBirth);
      return {actor, score, reasons, ownedByOther: !!ownedByOther, exactBirth};
    }).filter(Boolean).sort((a,b) => b.score - a.score);
  }
  // 이름+생년월일(+성별)이 정확히 맞으면 강한 일치로 표시해 관리자가 우선 확인합니다(자가 승인 없음).
  const isStrongActorMatch = (cand, candidates) => !!cand && !cand.ownedByOther
    && cand.score >= 90 && candidates.filter(c => c.score >= 90).length === 1;
  async function submitActorClaim(cand, info = {}) {
    const user = getUser();
    const actor = cand.actor;
    const existing = myActorClaims().find(c => c.actorKey === actor.id
      && actorClaimStatusOf(c) !== 'rejected');
    if (existing) return existing;
    // 보안: 일치 점수는 브라우저가 계산하므로 자가 승인의 근거가 될 수 없습니다.
    // 강한 일치여도 서버에는 pending으로만 신청하고, 승인은 관리자만 합니다.
    // (RLS도 pending 신청만 허용합니다: supabase/schema-security-20261213.sql)
    const strong = isStrongActorMatch(cand, actorClaimCandidates(info));
    let claim = normalizeActorClaim({
      id: `claim-${Date.now().toString(36)}${Math.floor(Math.random()*1e4).toString(36)}`,
      actorKey: actor.id, actorName: actor.name,
      userId: dbUserId() || user?.id || '', ownerEmail: user?.email || info.email || '',
      memberName: info.name || user?.realName || user?.name || '',
      birthdate: info.birthdate || user?.birthdate || '',
      gender: info.gender || user?.gender || '', region: info.region || user?.region || '',
      matchScore: cand.score,
      matchReasons: strong ? [...cand.reasons, '강한 일치(관리자 우선 확인)'] : cand.reasons,
      status: 'pending',
      submittedAt: new Date().toISOString(),
      reviewedAt: '', source: 'local'
    });
    if (dbLoggedIn() && DB.client) {
      try {
        const res = await DB.client.from('actor_claims').insert({
          actor_key: claim.actorKey, actor_name: claim.actorName,
          user_id: dbUserId(), owner_email: claim.ownerEmail,
          member_name: claim.memberName,
          birthdate: /^\d{4}-\d{2}-\d{2}$/.test(claim.birthdate) ? claim.birthdate : null,
          gender: claim.gender, region: claim.region,
          match_score: claim.matchScore, match_reasons: claim.matchReasons,
          status: claim.status,
          reviewed_at: claim.reviewedAt || null
        }).select().single();
        if (!res.error && res.data) {
          claim = normalizeActorClaim({...res.data, source: 'db'});
          actorClaimsDbState = 'ok';
        } else actorClaimsDbState = 'unavailable';
      } catch { actorClaimsDbState = 'unavailable'; }
    }
    claim = saveLocalActorClaim(claim);
    applyClaimToAccount(claim.ownerEmail, claim);
    return claim;
  }
  async function loadActorClaimsFromDb(options = {}) {
    if (!dbAvailable() || !DB.client) { actorClaimsDbState = 'unavailable'; return false; }
    try {
      const queries = [];
      if (options.admin) {
        queries.push(DB.client.from('actor_claims').select('*')
          .order('created_at', {ascending:false}).limit(500));
      } else if (dbLoggedIn()) {
        queries.push(DB.client.from('actor_claims').select('*')
          .eq('user_id', dbUserId()).order('created_at', {ascending:false}).limit(100));
        // 다른 회원의 생년월일·이메일·이름은 받지 않습니다. 중복 연결 확인에는
        // actor_key와 소유자 id만 있으면 됩니다. 보안 SQL 실행 후에는 최소 정보만
        // 돌려주는 RPC를 쓰고, 실행 전에는 최소 컬럼 조회로 폴백합니다.
        queries.push(DB.client.rpc('approved_actor_claim_keys').then(r => r.error
          ? DB.client.from('actor_claims').select('id,actor_key,actor_name,user_id,status')
              .eq('status', 'approved').order('created_at', {ascending:false}).limit(500)
          : {data: (r.data || []).filter(row => row.user_id !== dbUserId())
              .map(row => ({id: `approved-${row.actor_key}`, actor_key: row.actor_key,
                actor_name: '', user_id: row.user_id, status: 'approved'})), error: null}));
      } else return false;
      const results = await Promise.all(queries);
      if (results.some(r => r.error)) { actorClaimsDbState = 'unavailable'; return false; }
      const byId = new Map();
      results.forEach(r => (r.data || []).forEach(row =>
        byId.set(row.id, normalizeActorClaim({...row, source: 'db'}))));
      dbActorClaimsCache = [...byId.values()];
      actorClaimsDbState = 'ok';
      // 서버에서 승인된 내 연결이 있으면 계정에 반영합니다.
      const mine = myActorClaims().find(c => actorClaimStatusOf(c) === 'approved')
        || myActorClaims()[0];
      const user = getUser();
      if (mine && user && (user.claimedActorId !== mine.actorKey
          || user.actorClaimStatus !== actorClaimStatusOf(mine))) {
        applyClaimToAccount(user.email, mine);
      }
      return true;
    } catch { actorClaimsDbState = 'unavailable'; return false; }
  }
  async function reviewActorClaim(id, status, reason = '') {
    const claim = allActorClaims().find(c => c.id === id);
    if (!claim) return {ok:false, dbOk:false};
    const next = normalizeActorClaim({...claim, status,
      rejectReason: status === 'rejected' ? reason : '',
      reviewedAt: new Date().toISOString()});
    let dbOk = !isDbId(id);
    if (isDbId(id) && dbLoggedIn() && DB.client) {
      try {
        const res = await DB.client.from('actor_claims').update({
          status, reject_reason: next.rejectReason, reviewed_at: next.reviewedAt
        }).eq('id', id);
        dbOk = !res.error;
      } catch { dbOk = false; }
      actorClaimsDbState = dbOk ? 'ok' : 'unavailable';
    }
    saveLocalActorClaim(next);
    applyClaimToAccount(next.ownerEmail, next);
    // 관리자 기기에 그 회원 계정이 있고 서버 프로필 id를 알면 서버에도 반영합니다.
    const account = normalizeAccount(storage.get('accounts', {})[next.ownerEmail] || {});
    if (account.id && dbLoggedIn() && next.ownerEmail !== getUser()?.email) {
      dbPush(DB.updateProfile(account.id, {
        claimed_actor_id: next.actorKey, claimed_actor_name: next.actorName,
        actor_claim_status: status, member_type: 'actor'
      }));
    }
    return {ok:true, dbOk, claim: next};
  }
  async function deleteActorClaim(id) {
    const claim = allActorClaims().find(c => c.id === id);
    let dbOk = !isDbId(id);
    if (isDbId(id) && dbLoggedIn() && DB.client) {
      try {
        const res = await DB.client.from('actor_claims').delete().eq('id', id);
        dbOk = !res.error;
      } catch { dbOk = false; }
    }
    if (dbActorClaimsCache) dbActorClaimsCache = dbActorClaimsCache.filter(c => c.id !== id);
    storage.set('actorClaims', localActorClaims().filter(c => c.id !== id));
    if (claim) applyClaimToAccount(claim.ownerEmail, null);
    return dbOk;
  }
  const myClaimedActor = () => {
    const user = getUser();
    if (!user?.claimedActorId || user.actorClaimStatus !== 'approved') return null;
    return actorById(user.claimedActorId)
      || {id: user.claimedActorId, name: user.claimedActorName || '배우',
          image: placeholderImage(user.claimedActorName || '?'), role: '', works: []};
  };
  // 이름+생년월일이 정확히 맞는 후보가 있으면 회원 유형과 상관없이 반드시 묻습니다.
  const shouldAskActorClaim = (candidates, memberType) => !!candidates.length
    && (memberType === 'actor' || candidates.some(c => c.exactBirth)
      || isStrongActorMatch(candidates[0], candidates));
  const actorClaimDismissedFor = (email, info = {}) => {
    const rec = storage.get('actorClaimDismissed', {})[String(email || '').toLowerCase()];
    return !!rec && normalizePersonName(rec.name) === normalizePersonName(info.name)
      && (!rec.birthdate || !info.birthdate || rec.birthdate === info.birthdate);
  };
  const saveActorClaimDismissed = (email, info = {}) => {
    if (!email) return;
    const all = storage.get('actorClaimDismissed', {});
    all[String(email).toLowerCase()] = {name: info.name || '', birthdate: info.birthdate || ''};
    storage.set('actorClaimDismissed', all);
  };
  // 가입 직후/마이페이지에서 후보를 보여주고 선택받습니다. 후보가 없으면 바로 onDone.
  function maybeOpenActorClaimPicker(info = {}, onDone = () => {}) {
    if (!ACTOR_CLAIM_PROMPT_ENABLED) { onDone(); return; }
    const user = getUser();
    if (!user) { onDone(); return; }
    const merged = {name: info.name || user.realName || user.name || '',
      birthdate: info.birthdate || user.birthdate || '',
      gender: info.gender || user.gender || '', region: info.region || user.region || '',
      memberType: info.memberType || user.memberType || 'general', email: user.email};
    if (actorClaimDismissedFor(user.email, merged)) { onDone(); return; }
    const pending = storage.get('pendingActorClaim', null);
    if (pending && String(pending.email || '').toLowerCase() === user.email.toLowerCase()) {
      checkActorClaimAfterLogin(); onDone(); return;
    }
    const candidates = actorClaimCandidates(merged);
    if (!shouldAskActorClaim(candidates, merged.memberType)) { onDone(); return; }
    if (myActorClaims().some(c => actorClaimStatusOf(c) !== 'rejected')) { onDone(); return; }
    openActorClaimPicker(candidates, merged, onDone);
  }
  // 회원가입 흐름 중(이메일 인증 전)에도 본인 확인 창을 띄웁니다.
  // 선택은 pendingActorClaim에 저장해 두고, 인증 후 로그인하면 자동으로 연결합니다.
  function maybeOpenActorClaimPickerBeforeSignup(info = {}, onDone = () => {}) {
    if (!ACTOR_CLAIM_PROMPT_ENABLED) return false;
    if (actorClaimDismissedFor(info.email, info)) return false;
    const candidates = actorClaimCandidates(info);
    if (!shouldAskActorClaim(candidates, info.memberType)) return false;
    openActorClaimPicker(candidates, info, onDone, {preSignup: true});
    return true;
  }
  // 이메일 인증 후 로그인/세션 복원 시: 가입 중 선택한 배우가 있으면 바로 연결하고,
  // 선택하지 않았으면 본인 확인 창을 다시 띄웁니다.
  let actorClaimAfterLoginRunning = false;
  async function checkActorClaimAfterLogin() {
    if (!ACTOR_CLAIM_PROMPT_ENABLED) return;
    const user = getUser();
    if (!user?.email || actorClaimAfterLoginRunning) return;
    if ($('#actorClaimOverlay')?.classList.contains('open')) return;
    actorClaimAfterLoginRunning = true;
    try {
      try { await loadActorClaimsFromDb(); } catch {}
      if (myActorClaims().some(c => actorClaimStatusOf(c) !== 'rejected')) return;
      const pending = storage.get('pendingActorClaim', null);
      if (pending && String(pending.email || '').toLowerCase() === user.email.toLowerCase()
          && pending.actorId) {
        const info = {name: pending.info?.name || user.realName || user.name || '',
          birthdate: pending.info?.birthdate || user.birthdate || '',
          gender: pending.info?.gender || user.gender || '',
          region: pending.info?.region || user.region || '',
          memberType: pending.info?.memberType || user.memberType || 'general',
          email: user.email};
        const cand = actorClaimCandidates(info).find(c => c.actor.id === pending.actorId);
        storage.remove('pendingActorClaim');
        if (cand) {
          const claim = await submitActorClaim(cand, info);
          toast(actorClaimStatusOf(claim) === 'approved'
            ? `${claim.actorName} 배우 페이지를 넘겨드렸어요. 마이페이지에서 꾸미기와 프로필 수정을 할 수 있습니다.`
            : `${claim.actorName} 배우 본인 확인을 신청했어요. 관리자 확인 후 페이지를 넘겨드립니다.`);
          refreshDynamic();
          return;
        }
      }
      maybeOpenActorClaimPicker({}, () => {});
    } catch {} finally { actorClaimAfterLoginRunning = false; }
  }
  function openActorClaimPicker(candidates, info, onDone = () => {}, options = {}) {
    let overlay = $('#actorClaimOverlay');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'actorClaimOverlay';
      overlay.className = 'overlay actor-claim-overlay';
      overlay.setAttribute('role', 'dialog');
      overlay.setAttribute('aria-modal', 'true');
      overlay.setAttribute('aria-label', '배우 본인 확인');
      document.body.appendChild(overlay);
    }
    const cardHTML = ({actor, score, reasons, ownedByOther}) => {
      const strong = isStrongActorMatch({actor, score, reasons, ownedByOther}, candidates);
      const meta = [actorTypeLabel(actor), studentInfoText(actor), actor.agency,
        actor.birth, actor.role].filter(Boolean).join(' · ');
      const works = (actor.works || []).slice(-3)
        .map(w => `${w[0]} ${w[1]}${w[2] ? ` · ${w[2]}` : ''}`).join(' / ');
      return `<label class="actor-claim-card">
        <input type="radio" name="actorClaimPick" value="${esc(actor.id)}">
        <img src="${esc(actor.image)}" alt="${esc(actor.name)} 프로필 사진" loading="lazy">
        <span class="actor-claim-main">
          <strong>${esc(actor.name)} ${studentBadgeHTML(actor)}
            <span class="badge">${strong ? '정보가 잘 맞아요' : '확인 필요'}</span></strong>
          <small>${esc(meta)}</small>
          ${works ? `<small>대표작 ${esc(works)}</small>` : ''}
          <small class="actor-claim-reasons">${esc(reasons.join(' · '))}</small>
          <small>${options.preSignup
            ? '선택하면 로그인했을 때 이 배우 페이지를 넘겨드려요.'
            : strong
              ? '정보가 잘 맞아요. 선택하면 관리자 확인을 거쳐 배우 페이지를 넘겨드려요.'
              : '선택하면 관리자 확인 후 배우 페이지를 넘겨드려요.'}</small>
        </span>
        <span class="actor-claim-check" aria-hidden="true">✓</span>
      </label>`;
    };
    overlay.innerHTML = `<div class="modal-card actor-claim-card-wrap">
      <p class="eyebrow">Is this you?</p>
      <h2>${candidates.length === 1 ? `혹시 ${esc(candidates[0].actor.name)} 배우님이신가요?` : '어떤 배우님이신가요?'}</h2>
      <p class="muted">입력하신 정보와 같은 이름의 배우 페이지가 이미 씬업에 있어요.
        본인 페이지가 있으면 골라주세요. 동명이인일 수 있으니 사진·생년월일·대표작을 확인해주세요.</p>
      <div class="actor-claim-list" role="radiogroup" aria-label="배우 후보 선택">
        ${candidates.map(cardHTML).join('')}
        <label class="actor-claim-card actor-claim-none">
          <input type="radio" name="actorClaimPick" value="">
          <span class="actor-claim-none-mark" aria-hidden="true">＋</span>
          <span class="actor-claim-main"><strong>해당 없음</strong>
            <small>여기에 제 페이지가 없어요. 배우 등록 신청으로 새로 만들게요.</small></span>
          <span class="actor-claim-check" aria-hidden="true">✓</span>
        </label>
      </div>
      <p class="form-error" id="actorClaimError" role="alert"></p>
      <div class="complete-actions actor-claim-actions">
        <button class="btn btn-ghost" type="button" id="actorClaimLaterBtn">나중에 하기</button>
        <button class="btn btn-purple" type="button" id="actorClaimSubmitBtn" disabled>선택 완료</button>
      </div>
    </div>`;
    overlay.classList.add('open');
    document.body.style.overflow = 'hidden';
    const submitBtn = $('#actorClaimSubmitBtn', overlay);
    $$('input[name="actorClaimPick"]', overlay).forEach(radio =>
      radio.addEventListener('change', () => { submitBtn.disabled = false; }));
    const close = () => {
      overlay.classList.remove('open');
      if (!$$('.overlay.open').length) document.body.style.overflow = '';
    };
    $('#actorClaimLaterBtn', overlay).addEventListener('click', () => { close(); onDone(); });
    submitBtn.addEventListener('click', async () => {
      const picked = overlay.querySelector('input[name="actorClaimPick"]:checked');
      if (!picked) { $('#actorClaimError', overlay).textContent = '배우를 선택하거나 해당 없음을 골라주세요.'; return; }
      if (!picked.value) {
        saveActorClaimDismissed(info.email || getUser()?.email, info);
        if (options.preSignup) storage.remove('pendingActorClaim');
        close(); onDone(); return;
      }
      const cand = candidates.find(c => c.actor.id === picked.value);
      if (!cand) { close(); onDone(); return; }
      if (options.preSignup) {
        storage.set('pendingActorClaim', {email: info.email || '', actorId: cand.actor.id,
          actorName: cand.actor.name, info, savedAt: new Date().toISOString()});
        close();
        toast(`${cand.actor.name} 배우님으로 확인했어요. 로그인하면 배우 페이지를 넘겨드릴게요.`);
        onDone(); return;
      }
      submitBtn.disabled = true; submitBtn.textContent = '연결 중…';
      try {
        const claim = await submitActorClaim(cand, info);
        close();
        toast(actorClaimStatusOf(claim) === 'approved'
          ? `${claim.actorName} 배우 페이지를 넘겨드렸어요. 마이페이지에서 꾸미기와 프로필 수정을 할 수 있습니다.`
          : `${claim.actorName} 배우 본인 확인을 신청했어요. 관리자 확인 후 페이지를 넘겨드립니다.`);
        refreshDynamic();
        onDone();
      } catch {
        submitBtn.disabled = false; submitBtn.textContent = '선택 완료';
        $('#actorClaimError', overlay).textContent = '연결에 실패했습니다. 잠시 후 다시 시도해주세요.';
      }
    });
  }

  const stepIndicatorHTML = (step, labels=['계정 정보','프로필 정보','취향 선택']) => `
    <div class="signup-steps" aria-label="회원가입 ${step}단계 / 3단계">
      <div class="signup-step-meta"><strong>${step} / 3</strong><span>${labels[step-1]}</span></div>
      <div class="signup-step-track" aria-hidden="true">${labels.map((label,i)=>`<i class="${i < step ? 'done' : ''}"></i>`).join('')}</div>
      <ol>${labels.map((label,i)=>`<li class="${i+1===step?'current':i+1<step?'done':''}">${i+1}. ${label}</li>`).join('')}</ol>
    </div>`;

  // ---------- 취향 선택 · 분석 · 추천 ----------
  const tastesAll = () => storage.get('tastes', {});
  const getTaste = (email = getUser()?.email) => (email && tastesAll()[email]) || null;
  function saveTaste(taste, email = getUser()?.email) {
    if (!email) return;
    const all = tastesAll();
    all[email] = { works: [], genres: [], actors: [], ...taste, updatedAt: new Date().toISOString() };
    storage.set('tastes', all);
    if (dbLoggedIn() && email === getUser()?.email) dbPush(DB.saveTaste(dbUserId(), all[email]));
  }
  const castingNames = work => {
    const extra = (window.SCENEUP_SHOW_INFO || {})[work.id] || {};
    const names = (extra.casting && extra.casting.length)
      ? extra.casting.map(c => c.name)
      : (work.cast || []);
    return [...new Set(names.filter(Boolean))];
  };
  // 취향 프로필: 선택(작품·장르·배우) + 행동(찜·최애·관람·예매·후기·조회)을 가중치로 환산
  function tasteProfile() {
    const taste = getTaste() || { works: [], genres: [], actors: [] };
    const genre = {}, type = {}, actor = {};
    const add = (map, key, w) => { if (key) map[key] = (map[key] || 0) + w; };
    const addWork = (work, w) => {
      if (!work) return;
      add(genre, work.genre, w);
      add(type, work.type, w * 0.6);
      castingNames(work).slice(0, 6).forEach(name => add(actor, name, w * 0.55));
    };
    (taste.genres || []).forEach(id => add(genre, id, 4));
    const myAccount = normalizeAccount(storage.get('accounts', {})[getUser()?.email] || {});
    (myAccount.interestTypes || []).forEach(t => add(type, t, 3));
    (taste.works || []).forEach(id => addWork(workById(id), 3));
    (taste.actors || []).forEach(id => { const a = actorById(id); if (a) add(actor, a.name, 5); });
    favorites().forEach(id => addWork(workById(id), 2.5));
    favoriteActors().forEach(id => { const a = actorById(id); if (a) add(actor, a.name, 5); });
    watchedRecords().forEach(r => addWork(workById(r.workId), 2 + (Number(r.rating) >= 4 ? 1 : 0)));
    reservations().forEach(r => {
      if (r.status === '취소') return;
      addWork(workById(r.showId), r.status === '관람 완료' ? 2 : 1.6);
    });
    reviews().forEach(r => addWork(workById(r.showId), 1));
    // 조회·검색은 약한 신호입니다. 몇 번 본 것만으로 "코미디 50%"처럼
    // 취향이 확정된 듯 보이지 않도록 가중치를 낮추고, 아래 신호량 기준을 넘을 때만 표시합니다.
    const viewEntries = Object.entries(workViews()).filter(([id]) => workById(id));
    viewEntries.forEach(([id, count]) => {
      const work = workById(id);
      add(genre, work.genre, Math.min(Number(count) || 0, 3) * 0.4);
    });
    const searchKeywords = [...new Set(myRecentSearches().map(x => String(x || '').trim()).filter(Boolean))];
    searchKeywords.forEach(keyword => {
      const q = keyword.toLowerCase();
      const genreHit = DATA.genres.find(g => q.includes(g.name));
      if (genreHit) add(genre, genreHit.id, 0.8);
      ['뮤지컬', '연극', '영화'].forEach(t => { if (q.includes(t)) add(type, t, 0.8); });
      const workHit = [...DATA.shows, ...MOVIES].find(w => w.title.toLowerCase() === q
        || (q.length >= 2 && w.title.toLowerCase().includes(q)));
      if (workHit) addWork(workHit, 0.8);
      const actorHit = allActors().find(a => a.name.toLowerCase() === q);
      if (actorHit) add(actor, actorHit.name, 1);
    });
    const sorted = map => Object.entries(map).sort((a, b) => b[1] - a[1]);
    const explicitCount = (taste.works || []).length + (taste.genres || []).length + (taste.actors || []).length;
    const activityCount = favorites().length + favoriteActors().length + watchedRecords().length
      + reservations().filter(r => r.status !== '취소').length + reviews().length;
    return { taste, genre, type, actor, topGenres: sorted(genre), topTypes: sorted(type),
      topActors: sorted(actor), explicitCount, activityCount,
      viewCount: viewEntries.length, searchCount: searchKeywords.length,
      genreWeightTotal: Object.values(genre).reduce((s, w) => s + w, 0) };
  }
  const watchedWorkIds = () => [...new Set([
    ...watchedRecords().map(r => r.workId),
    ...reservations().filter(r => r.status === '관람 완료').map(r => r.showId)
  ])].filter(id => workById(id));
  function recommendWorks(limit = 10) {
    const profile = tasteProfile();
    const favIds = favorites();
    const watchedIds = watchedWorkIds();
    const exclude = new Set([...favIds, ...watchedIds, ...(profile.taste.works || [])]);
    const likedWorks = [...(profile.taste.works || []), ...favIds].map(workById).filter(Boolean);
    const favActorNames = new Set(favoriteActors().map(id => actorById(id)?.name).filter(Boolean));
    const pickedActorNames = new Set((profile.taste.actors || []).map(id => actorById(id)?.name).filter(Boolean));
    const maxGenre = profile.topGenres[0]?.[1] || 1;
    const scored = [...DATA.shows, ...MOVIES]
      .filter(work => !exclude.has(work.id))
      .map(work => {
        const genreW = profile.genre[work.genre] || 0;
        const typeW = profile.type[work.type] || 0;
        const cast = castingNames(work);
        const actorHits = cast
          .map(name => ({ name, w: profile.actor[name] || 0 }))
          .filter(h => h.w > 0)
          .sort((a, b) => b.w - a.w);
        const actorScore = Math.min(actorHits.reduce((s, h) => s + h.w, 0), 12);
        const similar = likedWorks.find(w => w.id !== work.id && w.genre === work.genre);
        const popularity = work.isMovie
          ? Math.min(Number(work.rating) || 0, 40) / 8
          : Math.max(0, 14 - (Number(work.rank) || 14)) * 0.55;
        const status = workStatus(work);
        const statusScore = status === 'current' ? 3 : status === 'upcoming' ? 2.2 : -7;
        const score = (genreW / maxGenre) * 10 + typeW * 0.35 + actorScore * 0.9
          + popularity + statusScore + (work.recent ? 0.8 : 0);
        let reason = '';
        const topHit = actorHits[0];
        if (topHit && favActorNames.has(topHit.name)) reason = `최애 배우 ${topHit.name} 출연`;
        else if (topHit && pickedActorNames.has(topHit.name)) reason = `좋아하는 배우 ${topHit.name} 출연`;
        else if (genreW > 0 && profile.topGenres[0]?.[0] === work.genre) reason = `${genreById(work.genre).name} 취향에 딱 맞아요`;
        else if (similar && favIds.includes(similar.id)) reason = `찜한 '${similar.title}'와 비슷한 분위기`;
        else if (similar) reason = `좋아하는 '${similar.title}'와 같은 ${genreById(work.genre).name}`;
        else if (topHit) reason = `${topHit.name} 배우 출연작`;
        else if (genreW > 0) reason = `${genreById(work.genre).name} 작품을 자주 보시네요`;
        else reason = status === 'upcoming' ? '곧 개막하는 화제작' : '지금 인기 있는 작품';
        return { work, score, reason, match: matchPercent(work, profile) };
      })
      .sort((a, b) => b.score - a.score);
    return scored.slice(0, limit);
  }
  // ---------- 작품별 프로필 · 취향 매칭 (홈 개인화 정렬) ----------
  // 작품 특성 벡터: 장르·유형·캐스팅·공연 상태·인기 지표를 한 묶음으로 정리합니다.
  function workVector(work) {
    const popularity = work.isMovie
      ? (Number(work.rating) ? Math.min(1, Number(work.rating) / 70) : 0.4)
      : Math.max(0, 1 - ((Number(work.rank) || 25) - 1) / 25);
    return {
      genre: work.genre,
      type: work.type,
      cast: castingNames(work),
      status: workStatus(work),
      popularity,
      recent: !!work.recent
    };
  }
  // 개인화할 만큼의 취향 신호가 있는지: 가입 취향 선택 + 찜·최애·관람·예매·후기·조회 행동
  function hasTasteSignal(profile) {
    const user = getUser();
    if (!user) return false;
    const taste = (profile && profile.taste) || {};
    const account = normalizeAccount(storage.get('accounts', {})[user.email] || {});
    const explicit = (taste.works || []).length || (taste.genres || []).length || (taste.actors || []).length;
    const activity = favorites().length || favoriteActors().length || watchedWorkIds().length
      || reservations().some(r => r.status !== '취소') || reviews().length;
    // 조회·검색만으로는 다섯 번 이상 쌓여야 취향으로 봅니다. 가입 취향을 건너뛴
    // 새 회원이 작품 몇 개를 눌러본 것만으로 취향이 생긴 것처럼 보이지 않게 합니다.
    const passive = (profile?.viewCount || 0) + (profile?.searchCount || 0);
    return !!(explicit || activity || (account.interestTypes || []).length || passive >= 5);
  }
  // 작품-취향 매칭도(0~99%): 장르 42 + 배우 26 + 유형 14 + 인기 10 + 상태 8 (+신작·직접 신호 보정)
  function matchPercent(work, profile) {
    const vector = workVector(work);
    const maxGenre = profile.topGenres[0]?.[1] || 0;
    const maxType = profile.topTypes[0]?.[1] || 0;
    const maxActor = profile.topActors[0]?.[1] || 0;
    const genreAffinity = maxGenre ? (profile.genre[vector.genre] || 0) / maxGenre : 0;
    const typeAffinity = maxType ? (profile.type[vector.type] || 0) / maxType : 0;
    const actorWeight = vector.cast.reduce((sum, name) => sum + (profile.actor[name] || 0), 0);
    const actorAffinity = maxActor ? Math.min(1, actorWeight / (maxActor * 1.6)) : 0;
    const statusScore = vector.status === 'current' ? 1 : vector.status === 'upcoming' ? 0.85 : 0.15;
    let direct = 0;
    if ((profile.taste.works || []).includes(work.id)) direct += 6;
    if (favorites().includes(work.id)) direct += 8;
    if (watchedWorkIds().includes(work.id)) direct += 3;
    const raw = genreAffinity * 42 + actorAffinity * 26 + typeAffinity * 14
      + vector.popularity * 10 + statusScore * 8 + (vector.recent ? 2 : 0) + direct;
    return Math.max(0, Math.min(99, Math.round(raw)));
  }
  // 섹션 내부 순서 재배열: 취향 일치도 높은 작품 앞쪽, 종료된 작품은 뒤쪽으로.
  // 개인화 대상이 아니면 원래 순서(인기순)를 그대로 유지합니다.
  function personalizedWorks(works, profile, personalized) {
    const scored = works.map((work, index) => ({
      work, index, match: personalized ? matchPercent(work, profile) : null
    }));
    if (!personalized) return scored;
    return scored.sort((a, b) => {
      const aEnded = workStatus(a.work) === 'ended' ? 1 : 0;
      const bEnded = workStatus(b.work) === 'ended' ? 1 : 0;
      return aEnded - bEnded || b.match - a.match || a.index - b.index;
    });
  }
  function tasteSummaryHTML(profile) {
    const total = profile.genreWeightTotal || profile.topGenres.reduce((s, [, w]) => s + w, 0);
    // 신호가 적을 때 비율(%)을 보여주면 취향이 확정된 것처럼 보입니다.
    // 직접 선택·찜·관람 같은 실제 활동이 있거나 조회·검색이 충분히 쌓일 때만 표시합니다.
    const enoughGenreSignal = total >= 2
      && ((profile.explicitCount || 0) > 0 || (profile.activityCount || 0) > 0
        || ((profile.viewCount || 0) + (profile.searchCount || 0)) >= 5);
    const bars = enoughGenreSignal ? profile.topGenres.slice(0, 4).map(([id, w]) => {
      const pct = Math.round((w / total) * 100);
      const g = genreById(id);
      return `<div class="taste-bar-row"><span>${g.name}</span><span class="taste-bar"><i style="width:${pct}%;background:${g.accent}"></i></span><strong>${pct}%</strong></div>`;
    }).join('') : '';
    const actors = profile.topActors.filter(([, w]) => w >= 2).slice(0, 5)
      .map(([name]) => `<span class="taste-chip">${esc(name)}</span>`).join('');
    if (!bars && !actors) return '<p class="muted">아직 취향 데이터가 없어요. 좋아하는 작품을 고르거나, 찜·관람·검색 기록이 쌓이면 취향이 만들어져요.</p>';
    return `${bars ? `<div class="taste-bars">${bars}</div>` : ''}${actors ? `<p class="taste-actors-label">좋아하는 배우</p><div class="taste-chips">${actors}</div>` : ''}`;
  }
  function renderRecommend() {
    const root = $('#recommendRoot');
    if (!root) return;
    const user = getUser();
    if (!user) {
      root.innerHTML = `<div class="recommend-banner">
        <div><p class="eyebrow">For You</p><h2>취향을 알려주면, 공연을 골라드릴게요</h2>
        <p>회원가입할 때 좋아하는 작품을 고르면 취향을 분석해 맞춤 공연을 상단에 띄워드립니다.</p></div>
        <button class="btn btn-purple" id="recommendSignupBtn" type="button">회원가입하고 취향 고르기</button>
      </div>`;
      $('#recommendSignupBtn')?.addEventListener('click', () => openAuth('signup'));
      return;
    }
    const profile = tasteProfile();
    const hasTaste = hasTasteSignal(profile);
    const favWorks = favorites().map(workById).filter(Boolean);
    const watchedWorks = watchedWorkIds().map(workById).filter(Boolean);
    const recs = recommendWorks(10);
    const strip = (title, works, reason) => works.length ? `
      <div class="recommend-row-head"><h3>${title}</h3><span>${works.length}개</span></div>
      <div class="recommend-strip">${works.map(w => showCard(w, false, { reason, match: hasTaste ? matchPercent(w, profile) : null })).join('')}</div>` : '';
    root.innerHTML = `
      <div class="section-head recommend-head">
        <div><p class="eyebrow">For You</p><h2>${esc(user.name)}님을 위한 추천</h2>
        <p class="section-sub">${hasTaste ? '고른 작품과 찜·관람 기록을 분석해 골랐어요.' : '아직 취향 정보가 없어 인기작 중심으로 보여드려요. 취향을 고르면 더 정확해집니다.'}</p></div>
        <button class="btn btn-ghost btn-small" id="tasteEditBtn" type="button">${hasTaste ? '취향 다시 고르기' : '취향 고르기'}</button>
      </div>
      ${hasTaste ? `<div class="taste-summary">${tasteSummaryHTML(profile)}</div>` : ''}
      ${strip('보고 싶은 작품 · 찜한 작품', favWorks, '찜해둔 작품이에요')}
      ${strip('다시 보고 싶은 작품 · 관람 기록', watchedWorks, '이미 관람한 작품이에요')}
      <div class="recommend-row-head"><h3>맞춤 추천</h3><span>취향 분석 기반</span></div>
      <div class="show-grid recommend-grid">${recs.map(r => showCard(r.work, false, { reason: r.reason, match: hasTaste ? r.match : null })).join('')}</div>`;
    $('#tasteEditBtn')?.addEventListener('click', () => openTastePicker());
    bindShowCards(root);
  }
  // 취향 선택 오버레이 (회원가입 직후 / 마이페이지·추천 섹션에서 수정)
  function openTastePicker(options = {}) {
    const user = getUser();
    if (!user) { openAuth('signup'); return; }
    let overlay = $('#tasteOverlay');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'tasteOverlay';
      overlay.className = 'overlay taste-overlay';
      overlay.setAttribute('role', 'dialog');
      overlay.setAttribute('aria-modal', 'true');
      overlay.setAttribute('aria-label', '취향 선택');
      document.body.appendChild(overlay);
    }
    const current = getTaste() || { works: [], genres: [], actors: [] };
    const picked = {
      works: new Set(current.works || []),
      genres: new Set(current.genres || []),
      actors: new Set(current.actors || [])
    };
    const works = [...DATA.shows, ...MOVIES];
    const popularActors = listedActors().slice(0, 24);
    const actorPickHTML = list => list.map(a => `
      <button type="button" class="taste-actor ${picked.actors.has(a.id) ? 'picked' : ''}" data-taste-actor="${esc(a.id)}" aria-pressed="${picked.actors.has(a.id)}">
        <img src="${esc(a.image)}" alt="" loading="lazy"><span>${esc(a.name)}</span><i class="taste-check">✓</i>
      </button>`).join('');
    overlay.innerHTML = `<div class="taste-card">
      ${options.signupStep ? stepIndicatorHTML(3) : ''}
      <p class="eyebrow">scene up taste</p>
      <h2>${esc(user.name)}님, 어떤 작품을 좋아하세요?</h2>
      <p class="muted">좋아하는 작품을 3개 이상 고르면 취향을 분석해 맞춤 공연을 추천해드려요. 장르와 배우도 함께 고를 수 있습니다.</p>
      <h3 class="taste-step">좋아하는 장르</h3>
      <div class="chips taste-genre-chips">${DATA.genres.map(g => `<button type="button" class="chip ${picked.genres.has(g.id) ? 'active' : ''}" data-taste-genre="${esc(g.id)}" aria-pressed="${picked.genres.has(g.id)}">${esc(g.name)}</button>`).join('')}</div>
      <h3 class="taste-step">좋아하는 작품 <span id="tasteWorkCount"></span></h3>
      <div class="taste-work-grid">${works.map(w => `
        <button type="button" class="taste-work ${picked.works.has(w.id) ? 'picked' : ''}" data-taste-work="${esc(w.id)}" aria-pressed="${picked.works.has(w.id)}">
          ${w.poster ? `<img src="${esc(w.poster)}" alt="" loading="lazy">` : `<span class="taste-work-fallback" style="${posterStyle(w)}">${esc(w.title)}</span>`}
          <span class="taste-work-title">${esc(w.title)}</span>
          <span class="taste-work-sub">${esc(w.type)} · ${esc(genreById(w.genre).name)}</span>
          <i class="taste-check">✓</i>
        </button>`).join('')}</div>
      <h3 class="taste-step">좋아하는 배우</h3>
      <input class="field taste-actor-search" id="tasteActorSearch" type="search" placeholder="배우 이름 검색" autocomplete="off">
      <div class="taste-actor-grid" id="tasteActorGrid">${actorPickHTML(popularActors)}</div>
    </div>
    <div class="taste-actions">
      <button class="btn btn-ghost" type="button" id="tasteSkipBtn">${options.signupStep ? '건너뛰고 가입 완료' : '건너뛰기'}</button>
      <button class="btn btn-purple" type="button" id="tasteDoneBtn">${options.signupStep ? '가입 완료하고 추천 보기' : '취향 저장하고 추천 보기'}</button>
    </div>`;
    const syncCount = () => {
      const el = $('#tasteWorkCount', overlay);
      if (el) el.textContent = `· ${picked.works.size}개 선택${picked.works.size < 3 ? ' (3개 이상 권장)' : ''}`;
    };
    const bindPick = (selector, set, key) => $$(selector, overlay).forEach(btn => btn.addEventListener('click', () => {
      const id = btn.dataset[key];
      if (set.has(id)) set.delete(id); else set.add(id);
      btn.classList.toggle('picked', set.has(id));
      btn.classList.toggle('active', set.has(id));
      btn.setAttribute('aria-pressed', String(set.has(id)));
      syncCount();
    }));
    bindPick('[data-taste-genre]', picked.genres, 'tasteGenre');
    bindPick('[data-taste-work]', picked.works, 'tasteWork');
    const bindActors = () => bindPick('[data-taste-actor]', picked.actors, 'tasteActor');
    bindActors();
    $('#tasteActorSearch', overlay)?.addEventListener('input', e => {
      const q = e.target.value.trim().toLowerCase();
      const list = q
        ? allActors().filter(a => a.name.toLowerCase().includes(q)).slice(0, 24)
        : popularActors;
      $('#tasteActorGrid', overlay).innerHTML = list.length ? actorPickHTML(list) : '<p class="muted">검색 결과가 없습니다.</p>';
      bindActors();
    });
    const finish = save => {
      if (save) {
        saveTaste({ works: [...picked.works], genres: [...picked.genres], actors: [...picked.actors], onboarded: true });
        toast(options.signupStep ? '회원가입이 완료되었습니다. 맞춤 추천을 확인해보세요.' : '취향이 저장되었습니다. 맞춤 추천을 확인해보세요.');
      } else if (!getTaste()) {
        saveTaste({ works: [], genres: [], actors: [], onboarded: true });
      }
      overlay.classList.remove('open');
      if (!$$('.overlay.open').length) document.body.style.overflow = '';
      refreshDynamic();
      if (typeof options.onDone === 'function') options.onDone();
    };
    overlay._finish = finish;
    overlay.onclick = e => { if (e.target === overlay) finish(false); };
    $('#tasteDoneBtn', overlay)?.addEventListener('click', () => finish(true));
    $('#tasteSkipBtn', overlay)?.addEventListener('click', () => finish(false));
    syncCount();
    overlay.classList.add('open');
    document.body.style.overflow = 'hidden';
    overlay.scrollTop = 0;
  }

  // ---------- 알림 ----------
  // 로그인 시 DB(notifications)가 원본이고 localStorage는 미러입니다. 비로그인/오프라인이면 로컬만 동작합니다.
  const notifications = () => storage.get('notifications', []);
  // 내가 지운 알림: 개인 알림은 DB 행을 지우고, 전체 발송분은 나에게만 숨깁니다.
  const hiddenNotificationIds = () => {
    const email = getUser()?.email; if (!email) return new Set();
    return new Set(storage.get('hiddenNotifications', {})[email] || []);
  };
  function hideNotificationForMe(id) {
    const email = getUser()?.email; if (!email) return;
    const all = storage.get('hiddenNotifications', {});
    all[email] = [...new Set([...(all[email] || []), id])];
    storage.set('hiddenNotifications', all);
  }
  function deleteMyNotification(id) {
    const user = getUser(); if (!user) return false;
    const target = myNotifications().find(n => n.id === id);
    if (!target) return false;
    hideNotificationForMe(id);
    updateNotificationBadge();
    if (dbLoggedIn() && isDbId(id)) {
      const uid = dbUserId();
      const isPersonal = target.targetId === uid
        || ((target.targetType === 'member' || target.targetType === 'actor') && target.targetId === user.email);
      if (isPersonal) {
        dbPush(DB.deleteNotification(id));
      } else if (DB.client) {
        // 전체 발송분은 행을 지우면 다른 사람 알림까지 사라지므로 본인 숨김 기록만 남깁니다.
        dbPush(Promise.resolve(DB.client.from('notification_hides')
          .upsert({user_id: uid, notification_id: id},
            {onConflict: 'user_id,notification_id'})).then(res => {
          if (res?.error) console.warn('[SceneUpDB] hideNotification', res.error.message || res.error);
          return !res?.error;
        }).catch(() => false));
      }
    }
    return true;
  }
  function deleteAllMyNotifications() {
    const ids = myNotifications().map(n => n.id);
    ids.forEach(id => deleteMyNotification(id));
    updateNotificationBadge();
    return ids.length;
  }
  // 가입 시각: 세션 → 로컬 계정 순. 알 수 없으면(기존 계정) 전체 알림을 그대로 보여줍니다.
  function myJoinedAt() {
    const user = getUser(); if (!user) return '';
    return user.createdAt || storage.get('accounts', {})[user.email]?.createdAt || '';
  }
  // 전체 발송 알림은 가입 이후 발송분만 보입니다. 개인 알림(환영 알림 포함)은 항상 보입니다.
  function isBroadcastBeforeJoin(n) {
    if (n.targetType !== 'all-members' && n.targetType !== 'all-actors') return false;
    const joined = Date.parse(myJoinedAt());
    const sent = Date.parse(n.createdAt || '');
    return !Number.isNaN(joined) && !Number.isNaN(sent) && sent < joined;
  }
  function myNotifications() {
    const user = getUser(); if (!user) return [];
    const hidden = hiddenNotificationIds();
    const myActorIds = myCustomActors().map(a => a.id);
    // 로컬 알림은 이메일, DB 알림은 회원 UUID(user_id)를 targetId로 씁니다.
    // 가입 트리거가 만든 환영 알림도 UUID 대상이라 둘 다 본인으로 인정해야 합니다.
    const uid = user.id || dbUserId();
    const isMine = n => n.targetId === user.email || (!!uid && n.targetId === uid);
    return notifications().filter(n => !hidden.has(n.id) && !isBroadcastBeforeJoin(n) && (
      n.targetType === 'all-members' ||
      (n.targetType === 'member' && isMine(n)) ||
      (n.targetType === 'all-actors' && myActorIds.length > 0) ||
      (n.targetType === 'actor' && (isMine(n) || myActorIds.includes(n.targetId)))));
  }
  // 알림 클릭은 페이지 이동이 아니라 현재 화면에서 내용을 펼치는 동작입니다.
  // 이동 링크가 있으면 펼친 내용 안 작은 '바로가기' 버튼으로만 제공합니다.
  let expandedNotificationId = '';
  const NOTIF_LINK_LABELS = {'index.html':'홈', 'genres.html':'장르·공연', 'actors.html':'배우',
    'mypage.html':'마이페이지', 'register.html':'배우 등록', 'admin.html':'관리자',
    'edit-profile.html':'프로필 수정', 'edit-account.html':'계정 설정'};
  function notificationLink(n) {
    return /^(index|genres|actors|mypage|register|admin|edit-profile|edit-account)\.html(#.*)?$/.test(n?.link || '')
      ? n.link : '';
  }
  function notificationGoHTML(n) {
    const link = notificationLink(n);
    if (!link || location.pathname.endsWith(link.split('#')[0])) return '';
    const label = NOTIF_LINK_LABELS[link.split('#')[0]] || '관련 화면';
    return `<a class="notif-go-btn" href="${esc(link)}">${esc(label)} 바로가기</a>`;
  }
  function notificationDetailHTML(n) {
    const go = notificationGoHTML(n);
    return `<div class="notif-detail"><small>${esc(fmtDateTime(n.createdAt))}</small>${go}</div>`;
  }
  const isNotificationRead = n => (n.readBy || []).includes(getUser()?.email);
  const unreadNotificationCount = () => myNotifications().filter(n => !isNotificationRead(n)).length;
  function updateNotificationBadge() {
    const badge = $('#noticeBadge'); if (!badge) return;
    const count = unreadNotificationCount();
    badge.textContent = count > 9 ? '9+' : String(count);
    badge.hidden = count === 0;
  }
  function markNotificationRead(id) {
    const user = getUser(); if (!user) return;
    const list = notifications().map(n => n.id === id
      ? {...n, readBy:[...new Set([...(n.readBy || []), user.email])]} : n);
    storage.set('notifications', list);
    updateNotificationBadge();
    if (dbLoggedIn() && isDbId(id)) dbPush(DB.markNotificationRead(id));
  }
  function showNotificationBanner(n) {
    document.querySelector('.notif-banner')?.remove();
    const el = document.createElement('div');
    el.className = 'notif-banner';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-label', `알림: ${n.title}`);
    el.innerHTML = `<span class="notif-banner-icon">UP</span>
      <span class="notif-banner-main">
        <button type="button" class="notif-banner-open" aria-expanded="false"
          aria-label="알림 내용 펼치기: ${esc(n.title)}">
          <span class="notif-banner-top"><strong>scene up</strong><small>지금</small></span>
          <span class="notif-banner-title">${esc(n.title)}</span>
          <span class="notif-banner-body">${esc(n.body)}</span>
        </button>
        <span class="notif-banner-detail" hidden>${notificationDetailHTML(n)}</span>
      </span>
      <button type="button" class="notif-banner-close" aria-label="알림 닫기">×</button>`;
    document.body.appendChild(el);
    requestAnimationFrame(() => el.classList.add('show'));
    const dismiss = () => { el.classList.remove('show'); setTimeout(() => el.remove(), 450); };
    let timer = setTimeout(dismiss, 5000);
    const openBtn = el.querySelector('.notif-banner-open');
    openBtn.addEventListener('click', () => {
      // 눌러도 다른 페이지로 가지 않고, 이 자리에서 내용을 펼쳐 보여줍니다.
      clearTimeout(timer);
      markNotificationRead(n.id);
      const expanded = el.classList.toggle('expanded');
      openBtn.setAttribute('aria-expanded', String(expanded));
      el.querySelector('.notif-banner-detail').hidden = !expanded;
      if (!expanded) timer = setTimeout(dismiss, 3000);
    });
    el.querySelector('.notif-banner-close').addEventListener('click', () => {
      clearTimeout(timer);
      markNotificationRead(n.id);
      dismiss();
    });
  }
  function sendNotification({title, body, targetType, targetId = '', link = '', silent = false}) {
    const n = {
      id:`notif-${Date.now().toString(36)}${Math.floor(Math.random()*1e4).toString(36)}`,
      title, body, targetType, targetId, link,
      createdAt:new Date().toISOString(), readBy:[]
    };
    storage.set('notifications', [n, ...notifications()]);
    updateNotificationBadge();
    if (!silent && myNotifications().some(x => x.id === n.id)) showNotificationBanner(n);
    if (dbLoggedIn()) dbPush(pushNotificationToDb(n));
    return n;
  }
  // 로컬 알림 형태 → DB notifications 행으로 변환해 삽입 (관리자 발송용)
  async function pushNotificationToDb(n) {
    const targetMap = {'all-members':'all_members', 'all-actors':'all_actors', member:'member', actor:'actor'};
    const target = targetMap[n.targetType] || 'all_members';
    let userId = null;
    if (target === 'member') {
      const profile = await DB.findProfileByEmail(n.targetId);
      userId = profile?.id || null;
      if (!userId) return false;
    } else if (target === 'actor') {
      const actor = customActors().find(a => a.id === n.targetId);
      userId = actor?.ownerId || null;
    }
    const inserted = await DB.insertNotification({
      user_id: userId, target, title: n.title, body: n.body, link: n.link || null
    });
    return !!inserted;
  }
  function checkUnreadNotificationBanner() {
    updateNotificationBadge();
    const unread = myNotifications().filter(n => !isNotificationRead(n));
    if (!unread.length) return;
    let shown = [];
    try { shown = JSON.parse(sessionStorage.getItem('sceneup:notifBannerShown') || '[]'); } catch {}
    const next = unread.find(n => !shown.includes(n.id));
    if (!next) return;
    try { sessionStorage.setItem('sceneup:notifBannerShown', JSON.stringify([...shown, next.id])); } catch {}
    setTimeout(() => showNotificationBanner(next), 700);
  }
  // 회원가입 직후 환영 알림을 보장합니다.
  // 보통은 DB 가입 트리거가 만든 알림을 동기화해 보여주고, 동기화에서 빠졌으면
  // 로컬 알림으로라도 즉시 배너·알림함·배지에 표시합니다.
  function ensureWelcomeNotification(account = {}) {
    const user = getUser(); if (!user) return null;
    const welcome = myNotifications().find(n => n.title === '회원가입을 환영합니다');
    if (welcome) {
      updateNotificationBadge();
      if (!isNotificationRead(welcome)) {
        let shown = [];
        try { shown = JSON.parse(sessionStorage.getItem('sceneup:notifBannerShown') || '[]'); } catch {}
        if (!shown.includes(welcome.id)) {
          try {
            sessionStorage.setItem('sceneup:notifBannerShown',
              JSON.stringify([...shown, welcome.id]));
          } catch {}
          setTimeout(() => showNotificationBanner(welcome), 700);
        }
      }
      return welcome;
    }
    const nickname = account.nickname || user.nickname || user.name || '회원';
    const memberType = account.memberType || user.memberType;
    return sendNotification({
      title:'회원가입을 환영합니다',
      body: memberType === 'producer'
        ? '씬업에 오신 것을 환영합니다. 제작사 승인 검토가 끝나면 Upload에서 공연을 올릴 수 있어요.'
        : `${nickname}님, 씬업에 오신 것을 환영합니다. 좋아하는 공연과 배우를 골라 맞춤 추천을 받아보세요.`,
      targetType:'member', targetId:user.email, link:'mypage.html'
    });
  }

  // ---------- 알림 종 패널 ----------
  function renderNotificationPanel() {
    const panel = $('#notifPanel'); if (!panel) return;
    const user = getUser();
    const list = user ? [...myNotifications()]
      .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || ''))) : [];
    const unread = list.filter(n => !isNotificationRead(n)).length;
    panel.innerHTML = `
      <div class="notif-panel-head">
        <strong>알림${unread ? ` <span class="notif-panel-count">${unread}</span>` : ''}</strong>
        ${user && list.length ? `<span class="notif-panel-tools">
          ${unread ? '<button type="button" class="notif-read-all" id="notifReadAll">모두 읽음</button>' : ''}
          <button type="button" class="notif-read-all notif-delete-all" id="notifDeleteAll">전체 지우기</button>
        </span>` : ''}
      </div>
      ${!user ? `<div class="notif-panel-empty">
          <p>로그인하면 받은 알림을 여기서 볼 수 있어요.</p>
          <button type="button" class="btn btn-purple btn-small" id="notifLoginBtn">로그인하기</button>
        </div>`
        : list.length ? `<div class="notif-panel-list">${list.map(n => `
          <div class="notif-panel-item ${isNotificationRead(n) ? 'read' : 'unread'} ${expandedNotificationId === n.id ? 'expanded' : ''}">
            <button type="button" class="notif-panel-open" data-notif-panel-item="${esc(n.id)}"
              aria-expanded="${expandedNotificationId === n.id}">
              <span class="notice-dot" aria-hidden="true"></span>
              <span class="notif-panel-main">
                <strong>${esc(n.title)}</strong>
                <span class="notif-panel-body">${esc(n.body || '')}</span>
                <small>${esc(fmtDateTime(n.createdAt))}</small>
              </span>
              ${isNotificationRead(n) ? '' : '<span class="badge">새 알림</span>'}
            </button>
            ${expandedNotificationId === n.id ? notificationDetailHTML(n) : ''}
            <button type="button" class="notif-delete-btn" data-notif-delete="${esc(n.id)}"
              aria-label="${esc(n.title)} 알림 지우기" title="지우기">×</button>
          </div>`).join('')}</div>`
        : '<div class="notif-panel-empty"><p>아직 받은 알림이 없어요.</p></div>'}`;
    $('#notifLoginBtn', panel)?.addEventListener('click', () => { closeNotificationPanel(); openAuth('login'); });
    $('#notifReadAll', panel)?.addEventListener('click', () => {
      myNotifications().forEach(n => markNotificationRead(n.id));
      renderNotificationPanel();
      if (page === 'mypage') renderMypage();
    });
    $('#notifDeleteAll', panel)?.addEventListener('click', () => {
      if (!confirm('받은 알림을 모두 지울까요?')) return;
      deleteAllMyNotifications();
      renderNotificationPanel();
      if (page === 'mypage') renderMypage();
      toast('알림을 모두 지웠습니다.');
    });
    $$('[data-notif-delete]', panel).forEach(btn => btn.addEventListener('click', () => {
      deleteMyNotification(btn.dataset.notifDelete);
      renderNotificationPanel();
      if (page === 'mypage') renderMypage();
    }));
    $$('[data-notif-panel-item]', panel).forEach(btn => btn.addEventListener('click', () => {
      const n = myNotifications().find(x => x.id === btn.dataset.notifPanelItem);
      if (!n) return;
      // 어느 페이지에 있든 이동하지 않고 패널 안에서 내용을 펼칩니다.
      markNotificationRead(n.id);
      expandedNotificationId = n.id;
      if (page === 'mypage') renderMypage();
      renderNotificationPanel();
    }));
  }
  function closeNotificationPanel() {
    const panel = $('#notifPanel');
    if (panel) { panel.classList.remove('open'); panel.hidden = true; }
    $('#noticeBtn')?.setAttribute('aria-expanded', 'false');
  }
  function toggleNotificationPanel() {
    let panel = $('#notifPanel');
    if (!panel) {
      document.body.insertAdjacentHTML('beforeend',
        '<section class="notif-panel" id="notifPanel" aria-label="받은 알림" hidden></section>');
      panel = $('#notifPanel');
      document.addEventListener('click', e => {
        if (!panel.hidden && !panel.contains(e.target) && !e.target.closest('#noticeBtn'))
          closeNotificationPanel();
      });
    }
    if (!panel.hidden) { closeNotificationPanel(); return; }
    renderNotificationPanel();
    panel.hidden = false;
    requestAnimationFrame(() => panel.classList.add('open'));
    $('#noticeBtn')?.setAttribute('aria-expanded', 'true');
  }
  // ---------- 배우 후원 ----------
  // 실제 결제대행(PG)이 없어 계좌이체 안내 방식입니다.
  // 후원 신청은 '입금 대기'로 기록되고, 입금 확인 후 배우/관리자가 완료 처리합니다.
  // 수수료 1%는 정산 기록 기준값이며 입금액에서 자동 차감되지 않습니다.
  const DONATION_FEE_RATE = 0.01;
  const DONATION_MIN_AMOUNT = 1000;
  const calcDonation = amount => {
    const total = Math.max(0, Math.floor(Number(amount) || 0));
    const fee = Math.floor(total * DONATION_FEE_RATE);
    return { amount: total, fee, actorAmount: total - fee };
  };
  const donationStatusLabel = status =>
    ({pending:'입금 대기', completed:'입금 확인', settled:'정산 완료', cancelled:'취소됨'}[status] || '입금 대기');
  const localDonationAccounts = () => storage.get('donationAccounts', {});
  const localDonations = () => storage.get('donations', []);
  let donationAccountCache = {};
  let myDonationAccountsCache = null;
  let sentDonationsCache = null;
  let receivedDonationsCache = null;
  let adminDonationsCache = null;
  let donationLoadAttempted = '';

  function normalizeDonationAccount(row) {
    if (!row) return null;
    return {
      id: row.id || '',
      actorKey: row.actor_key || row.actorKey || '',
      actorApplicationId: row.actor_application_id || row.actorApplicationId || '',
      ownerUserId: row.owner_user_id || row.ownerUserId || '',
      ownerEmail: row.owner_email || row.ownerEmail || '',
      actorName: row.actor_name || row.actorName || '',
      bankName: row.bank_name || row.bankName || '',
      accountNumber: row.account_number || row.accountNumber || '',
      accountNumberLast4: String(row.account_number_last4 || row.accountNumberLast4 ||
        String(row.account_number || row.accountNumber || '').replace(/\D/g, '').slice(-4)),
      accountHolder: row.account_holder || row.accountHolder || '',
      consentPublic: row.consent_public ?? row.consentPublic ?? true,
      isActive: row.is_active ?? row.isActive ?? true,
      createdAt: row.created_at || row.createdAt || '',
      updatedAt: row.updated_at || row.updatedAt || ''
    };
  }
  function normalizeDonation(row) {
    if (!row) return null;
    const calc = calcDonation(row.amount);
    return {
      id: row.id || '',
      donorUserId: row.donor_user_id || row.donorUserId || '',
      donorEmail: row.donor_email || row.donorEmail || '',
      donorName: row.donor_name || row.donorName || '',
      actorApplicationId: row.actor_application_id || row.actorApplicationId || '',
      actorKey: row.actor_key || row.actorKey || '',
      actorName: row.actor_name || row.actorName || '',
      actorOwnerUserId: row.actor_owner_user_id || row.actorOwnerUserId || '',
      amount: calc.amount,
      feeAmount: Number(row.fee_amount ?? row.feeAmount ?? calc.fee) || 0,
      actorAmount: Number(row.actor_amount ?? row.actorAmount ?? calc.actorAmount) || 0,
      message: row.message || '',
      status: row.status || 'pending',
      createdAt: row.created_at || row.createdAt || '',
      completedAt: row.completed_at || row.completedAt || ''
    };
  }
  const isMyActor = actor => !!actor && (myCustomActors().some(a => a.id === actor.id)
    || myClaimedActor()?.id === actor.id);
  function maskDonationAccountForLocal(account) {
    if (!account) return account;
    const digits = String(account.accountNumber || '').replace(/\D/g, '');
    return {...account, accountNumber: '',
      accountNumberLast4: account.accountNumberLast4 || digits.slice(-4),
      registered: true};
  }
  function migrateLocalDonationAccounts() {
    const all = localDonationAccounts();
    let changed = false;
    Object.entries(all || {}).forEach(([key, account]) => {
      if (account?.accountNumber) { all[key] = maskDonationAccountForLocal(account); changed = true; }
    });
    if (changed) storage.set('donationAccounts', all);
  }
  function saveLocalDonationAccount(account) {
    const all = localDonationAccounts();
    if (account) all[account.actorKey] = maskDonationAccountForLocal(account);
    storage.set('donationAccounts', all);
    if (account) donationAccountCache[account.actorKey] = account;
  }
  function removeLocalDonationAccount(actorKey) {
    const all = localDonationAccounts();
    delete all[actorKey];
    storage.set('donationAccounts', all);
    donationAccountCache[actorKey] = null;
    if (myDonationAccountsCache) {
      myDonationAccountsCache = myDonationAccountsCache.filter(a => a.actorKey !== actorKey);
    }
  }
  async function fetchDonationAccount(actor) {
    if (!actor) return null;
    if (Object.prototype.hasOwnProperty.call(donationAccountCache, actor.id)) {
      return donationAccountCache[actor.id];
    }
    let account = null;
    if (dbLoggedIn() && DB.checkDonationAccount) {
      const registered = await DB.checkDonationAccount(actor.id);
      if (registered) account = {actorKey: actor.id, registered: true};
    }
    if (!account) {
      const local = normalizeDonationAccount(localDonationAccounts()[actor.id]);
      if (local && local.isActive && local.consentPublic) account = {actorKey: actor.id, registered: true};
    }
    donationAccountCache[actor.id] = account;
    return account;
  }
  function myDonationAccountFor(actor) {
    const fromCache = (myDonationAccountsCache || []).find(a => a.actorKey === actor?.id);
    if (fromCache) return fromCache;
    const local = normalizeDonationAccount(localDonationAccounts()[actor?.id]);
    return local || donationAccountCache[actor?.id] || null;
  }
  async function loadMyDonationAccounts() {
    if (!dbLoggedIn() || !DB.listMyDonationAccounts) return myDonationAccountsCache;
    const rows = await DB.listMyDonationAccounts(dbUserId());
    if (rows) {
      myDonationAccountsCache = rows.map(normalizeDonationAccount).filter(Boolean);
      myDonationAccountsCache.forEach(a => { donationAccountCache[a.actorKey] = a; });
    }
    return myDonationAccountsCache;
  }
  function mergeDonations(dbRows, localFilter) {
    const byId = new Map();
    localDonations().filter(localFilter).forEach(d => byId.set(d.id, normalizeDonation(d)));
    (dbRows || []).map(normalizeDonation).filter(Boolean)
      .forEach(d => byId.set(d.id, d));
    return [...byId.values()]
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  }
  function sentDonations() {
    const user = getUser();
    if (sentDonationsCache) return sentDonationsCache;
    return mergeDonations(null, d =>
      (user && (d.donorEmail === user.email || d.donorUserId === user.id)));
  }
  function receivedDonations() {
    const user = getUser();
    if (receivedDonationsCache) return receivedDonationsCache;
    const myIds = myCustomActors().map(a => a.id);
    return mergeDonations(null, d =>
      myIds.includes(d.actorKey) || (user && d.actorOwnerUserId === user.id));
  }
  function allDonationsForAdmin() {
    if (adminDonationsCache) return adminDonationsCache;
    return mergeDonations(null, () => true);
  }
  async function loadDonationsForPage() {
    const user = getUser();
    if (!user || !dbLoggedIn()) return false;
    const key = `${page}:${user.email}:${adminTab}`;
    if (donationLoadAttempted === key) return false;
    donationLoadAttempted = key;
    let changed = false;
    const [accounts, sent, received, all] = await Promise.all([
      DB.listMyDonationAccounts ? DB.listMyDonationAccounts(dbUserId()) : null,
      DB.listSentDonations ? DB.listSentDonations(dbUserId()) : null,
      DB.listReceivedDonations ? DB.listReceivedDonations(dbUserId()) : null,
      (page === 'admin' && isAdminUser() && DB.listAllDonations)
        ? DB.listAllDonations() : null
    ]);
    if (accounts) {
      myDonationAccountsCache = accounts.map(normalizeDonationAccount).filter(Boolean);
      myDonationAccountsCache.forEach(a => { donationAccountCache[a.actorKey] = a; });
      changed = true;
    }
    if (sent) {
      sentDonationsCache = mergeDonations(sent, d =>
        d.donorEmail === user.email || d.donorUserId === user.id);
      changed = true;
    }
    if (received) {
      const myIds = myCustomActors().map(a => a.id);
      receivedDonationsCache = mergeDonations(received, d =>
        myIds.includes(d.actorKey) || d.actorOwnerUserId === user.id);
      changed = true;
    }
    if (all) {
      adminDonationsCache = mergeDonations(all, () => true);
      changed = true;
    }
    return changed;
  }
  function donationAccountFormHTML(actor) {
    const account = myDonationAccountFor(actor);
    return `<form class="donation-account-form" data-donation-account-form="${esc(actor.id)}">
      <div class="donation-account-head">
        <div><strong>후원 정산 계좌</strong>
        <p>${account ? '후원금의 99%가 이 계좌로 정산됩니다. 계좌 정보는 후원자에게 공개되지 않아요.' : '후원금의 99%를 정산받을 계좌를 등록해주세요.'}</p></div>
        ${account ? '<span class="status-badge status-approved">등록됨</span>' : '<span class="status-badge status-pending">미등록</span>'}
      </div>
      <div class="donation-account-grid">
        <label class="form-field"><span>은행명</span>
          <input class="field don-bank" type="text" maxlength="30" placeholder="예: 국민은행" value="${esc(account?.bankName || '')}" required></label>
        <label class="form-field"><span>계좌번호</span>
          <input class="field don-number" type="password" inputmode="numeric" maxlength="30" autocomplete="off" placeholder="${account ? `등록됨${account.accountNumberLast4 ? ` · 끝자리 ${esc(account.accountNumberLast4)}` : ''} · 변경 시 새 계좌번호 입력` : '숫자와 - 만 입력'}" value="" ${account ? '' : 'required'}></label>
        <label class="form-field"><span>예금주</span>
          <input class="field don-holder" type="text" maxlength="30" placeholder="예: 홍길동" value="${esc(account?.accountHolder || '')}" required></label>
      </div>
      <label class="check-row donation-consent">
        <input class="don-consent" type="checkbox" ${account?.consentPublic ? 'checked' : ''}>
        <span>씬업이 후원금 정산을 위해 이 계좌 정보를 보관·이용하는 것에 동의합니다. <strong>(필수)</strong></span>
      </label>
      <p class="field-hint">후원금은 씬업 운영 계좌로 수령한 뒤 수수료 1%를 제외한 99%가 이 계좌로 정산됩니다. 현재 후원 기능은 준비 중이라 실제 돈이 오가지 않습니다.</p>
      <p class="form-error don-error" role="alert"></p>
      <div class="donation-account-actions">
        ${account ? `<button class="btn btn-small btn-danger" type="button" data-donation-account-delete="${esc(actor.id)}">계좌 삭제</button>` : ''}
        <button class="btn btn-small btn-purple" type="submit">${account ? '계좌 수정 저장' : '정산 계좌 등록'}</button>
      </div>
    </form>`;
  }
  function bindDonationAccountForms(root = document) {
    $$('[data-donation-account-form]', root).forEach(form => {
      if (form.dataset.bound) return;
      form.dataset.bound = '1';
      form.addEventListener('submit', async e => {
        e.preventDefault();
        const actor = actorById(form.dataset.donationAccountForm)
          || myCustomActors().find(a => a.id === form.dataset.donationAccountForm);
        const err = form.querySelector('.don-error');
        const bankName = form.querySelector('.don-bank').value.trim();
        const accountNumber = form.querySelector('.don-number').value.trim();
        const accountHolder = form.querySelector('.don-holder').value.trim();
        const consent = form.querySelector('.don-consent').checked;
        if (!actor) { err.textContent = '배우 프로필을 찾을 수 없습니다.'; return; }
        if (!bankName || !accountHolder) { err.textContent = '은행명과 예금주를 입력해주세요.'; return; }
        const existingForCheck = myDonationAccountFor(actor);
        if (!accountNumber && existingForCheck
            && bankName === (existingForCheck.bankName || '')
            && accountHolder === (existingForCheck.accountHolder || '')) {
          toast('정산 계좌가 이미 등록돼 있습니다. 전체 계좌번호는 이 기기에 보관하지 않아요.');
          return;
        }
        if (!/^[0-9-]{8,30}$/.test(accountNumber) || accountNumber.replace(/\D/g, '').length < 8) {
          err.textContent = '계좌번호를 숫자와 - 로 정확히 입력해주세요.'; return;
        }
        if (!consent) { err.textContent = '정산 계좌 등록·이용 동의가 필요합니다.'; return; }
        const user = getUser();
        const existing = myDonationAccountFor(actor);
        const account = {
          id: existing?.id || `don-acct-${Date.now().toString(36)}`,
          actorKey: actor.id,
          actorApplicationId: isDbId(actor.id) ? actor.id : '',
          ownerUserId: dbUserId() || user?.id || '',
          ownerEmail: user?.email || '',
          actorName: actor.name,
          bankName, accountNumber, accountHolder,
          consentPublic: true, isActive: true,
          createdAt: existing?.createdAt || new Date().toISOString(),
          updatedAt: new Date().toISOString()
        };
        let serverSaved = false;
        if (dbLoggedIn() && isDbId(actor.id) && DB.upsertDonationAccount) {
          const row = await DB.upsertDonationAccount({
            actor_application_id: actor.id,
            actor_key: actor.id,
            owner_user_id: dbUserId(),
            owner_email: user?.email || '',
            actor_name: actor.name,
            bank_name: bankName,
            account_number: accountNumber,
            account_holder: accountHolder,
            consent_public: true,
            is_active: true
          });
          if (row?.id) { account.id = row.id; serverSaved = true; }
        }
        saveLocalDonationAccount(account);
        if (myDonationAccountsCache) {
          myDonationAccountsCache = [account,
            ...myDonationAccountsCache.filter(a => a.actorKey !== account.actorKey)];
        }
        toast(dbLoggedIn() && isDbId(actor.id) && !serverSaved
          ? '이 기기에 저장했습니다. 서버 저장은 연결 후 다시 확인해주세요.'
          : '정산 계좌가 등록됐습니다. 후원 기능이 열리면 정산에 사용됩니다.');
        if (page === 'mypage') renderMypage();
        else if (page === 'edit-profile') bindEditProfileDonationAccount(actor);
      });
    });
    $$('[data-donation-account-delete]', root).forEach(btn => {
      if (btn.dataset.bound) return;
      btn.dataset.bound = '1';
      btn.addEventListener('click', async () => {
        const actorId = btn.dataset.donationAccountDelete;
        const actor = actorById(actorId) || myCustomActors().find(a => a.id === actorId);
        if (!confirm(`${actor?.name || '이 배우'} 정산 계좌를 삭제할까요? 후원금을 정산받을 수 없게 됩니다.`)) return;
        const account = actor ? myDonationAccountFor(actor) : null;
        if (dbLoggedIn() && account && isDbId(account.id) && DB.deleteDonationAccount) {
          await DB.deleteDonationAccount(account.id);
        }
        removeLocalDonationAccount(actorId);
        toast('정산 계좌를 삭제했습니다.');
        if (page === 'mypage') renderMypage();
        else if (page === 'edit-profile' && actor) bindEditProfileDonationAccount(actor);
      });
    });
  }
  function bindEditProfileDonationAccount(actor) {
    let section = $('#donationAccountSection');
    const form = $('#registerForm');
    if (!form || !actor) return;
    if (!section) {
      section = document.createElement('section');
      section.id = 'donationAccountSection';
      section.className = 'panel donation-account-panel';
      form.insertAdjacentElement('afterend', section);
    }
    section.innerHTML = `<div class="panel-head"><div>
      <p class="eyebrow">Donation</p><h2>후원 정산 계좌 등록</h2></div></div>
      <p class="panel-note">배우 본인이 직접 등록하는 정산받을 계좌입니다. 후원자에게 공개되지 않으며, 후원금의 99%가 이 계좌로 정산됩니다.</p>
      ${donationAccountFormHTML(actor)}`;
    bindDonationAccountForms(section);
  }
  function donationItemHTML(d, mode) {
    const status = d.status || 'pending';
    const actions = [];
    if (status === 'pending' && mode === 'admin') {
      actions.push(`<button class="btn btn-small btn-purple" type="button" data-donation-status="completed" data-donation-id="${esc(d.id)}">운영 계좌 입금 확인</button>`);
    }
    if (status === 'completed' && mode === 'admin') {
      actions.push(`<button class="btn btn-small btn-purple" type="button" data-donation-status="settled" data-donation-id="${esc(d.id)}">배우 정산 완료 처리</button>`);
    }
    if (status === 'pending') {
      actions.push(`<button class="btn btn-small btn-danger" type="button" data-donation-status="cancelled" data-donation-id="${esc(d.id)}">취소</button>`);
    }
    const title = mode === 'sent'
      ? `${esc(d.actorName)} 배우님께 후원`
      : `${esc(d.donorName || '팬')}님의 후원${mode === 'admin' ? ` → ${esc(d.actorName)} 배우` : ''}`;
    return `<article class="donation-item">
      <div class="donation-item-main">
        <div class="donation-item-head"><h3>${title}</h3>
          <span class="status-badge status-${(status === 'completed' || status === 'settled') ? 'approved' : status === 'cancelled' ? 'rejected' : 'pending'}">${donationStatusLabel(status)}</span></div>
        <p class="donation-amount"><strong>${money(d.amount)}</strong>
          <span>수수료 1% ${money(d.feeAmount)} · 배우 수령액 ${money(d.actorAmount)}</span></p>
        ${d.message ? `<p class="donation-message">“${esc(d.message)}”</p>` : ''}
        <p class="donation-date">${fmtDateTime(d.createdAt)}${mode === 'admin' && d.donorEmail ? ` · ${esc(d.donorEmail)}` : ''}</p>
      </div>
      ${actions.length ? `<div class="list-actions donation-actions">${actions.join('')}</div>` : ''}
    </article>`;
  }
  function bindDonationActions(root = document) {
    $$('[data-donation-status]', root).forEach(btn => {
      if (btn.dataset.bound) return;
      btn.dataset.bound = '1';
      btn.addEventListener('click', () => updateDonationStatus(btn.dataset.donationId, btn.dataset.donationStatus));
    });
  }
  async function updateDonationStatus(id, status) {
    if (status === 'cancelled' && !confirm('이 후원을 취소로 처리할까요?')) return;
    const patch = d => d.id === id
      ? {...d, status, completedAt: (status === 'completed' || status === 'settled') ? new Date().toISOString() : (d.completedAt || '')} : d;
    storage.set('donations', localDonations().map(d => patch(normalizeDonation(d))));
    if (sentDonationsCache) sentDonationsCache = sentDonationsCache.map(patch);
    if (receivedDonationsCache) receivedDonationsCache = receivedDonationsCache.map(patch);
    if (adminDonationsCache) adminDonationsCache = adminDonationsCache.map(patch);
    if (dbLoggedIn() && isDbId(id) && DB.updateDonation) {
      await DB.updateDonation(id, {
        status,
        completed_at: (status === 'completed' || status === 'settled') ? new Date().toISOString() : null,
        settled_at: status === 'settled' ? new Date().toISOString() : null
      });
    }
    toast(status === 'settled' ? '배우 정산 완료로 처리했습니다.' : status === 'completed' ? '운영 계좌 입금을 확인했습니다.' : '후원을 취소로 처리했습니다.');
    if (page === 'mypage') renderMypage();
    if (page === 'upload') renderUploadPage();
    if (page === 'admin') renderAdmin();
  }
  function donationPanelHTML() {
    const sent = sentDonations();
    const received = receivedDonations();
    const showReceived = myCustomActors().length > 0 || received.length > 0;
    return `<section class="panel donation-panel" id="myDonationPanel">
      <div class="panel-head"><div><p class="eyebrow">Donation</p><h2>후원 내역</h2></div>
      <span class="count">보낸 후원 ${sent.length}건${showReceived ? ` · 받은 후원 ${received.length}건` : ''}</span></div>
      <p class="panel-note">후원 기능은 아직 준비 중입니다. 열리면 후원금은 씬업 운영 계좌로 수령한 뒤 수수료 1%를 제외한 99%가 배우 정산 계좌로 정산됩니다. 지금은 실제 돈이 오가지 않습니다.</p>
      <h3 class="donation-subhead">내가 보낸 후원</h3>
      ${sent.length ? `<div class="donation-list">${sent.map(d => donationItemHTML(d, 'sent')).join('')}</div>`
        : '<div class="empty-state"><p>아직 보낸 후원이 없습니다.<br>좋아하는 배우 프로필에서 후원하기를 눌러보세요.</p><a class="btn btn-small btn-ghost" href="actors.html">배우 둘러보기</a></div>'}
      ${showReceived ? `<h3 class="donation-subhead">내가 받은 후원</h3>
      ${received.length ? `<div class="donation-list">${received.map(d => donationItemHTML(d, 'received')).join('')}</div>`
        : '<div class="empty-state"><p>아직 받은 후원이 없습니다. 정산 계좌를 등록해두면 후원 기능이 열릴 때 바로 정산받을 수 있어요.</p></div>'}` : ''}
    </section>`;
  }
  function closeDonationModal() {
    const overlay = $('#donationOverlay');
    if (overlay) closeOneOverlay(overlay);
  }
  async function copyDonationAccount(account) {
    if (!account?.accountNumber) {
      toast('전체 계좌번호는 이 기기에 보관하지 않아 복사할 수 없습니다.');
      return;
    }
    const text = `${account.bankName} ${account.accountNumber} ${account.accountHolder}`;
    try {
      await navigator.clipboard.writeText(text);
      toast('계좌 정보를 복사했습니다.');
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); toast('계좌 정보를 복사했습니다.'); }
      catch { toast('복사에 실패했습니다. 계좌번호를 직접 입력해주세요.'); }
      ta.remove();
    }
  }
  async function openDonationModal(actorId) {
    const actor = actorById(actorId)
      || myCustomActors().find(a => a.id === actorId)
      || (String(actorId).startsWith('cast:')
        ? {id: actorId, name: String(actorId).slice(5)} : null);
    if (!actor) return;
    if (!getUser()) {
      requireAuth(`${actor.name} 배우님께 후원하려면 회원가입이 필요해요.`,
        () => openDonationModal(actorId));
      return;
    }
    let overlay = $('#donationOverlay');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'donationOverlay';
      overlay.className = 'overlay donation-overlay';
      overlay.setAttribute('role', 'dialog');
      overlay.setAttribute('aria-modal', 'true');
      overlay.setAttribute('aria-label', '배우 후원하기');
      document.body.appendChild(overlay);
      overlay.addEventListener('click', e => { if (e.target === overlay) closeDonationModal(); });
    }
    overlay.innerHTML = `<div class="modal-card donation-card">
      <button class="modal-close" type="button" data-donation-close aria-label="닫기">×</button>
      <p class="eyebrow">Donation</p><h2>${esc(actor.name)} 배우님께 후원하기</h2>
      <p class="muted">후원 계좌를 확인하고 있어요…</p></div>`;
    overlay.classList.add('open');
    document.body.style.overflow = 'hidden';
    overlay.querySelector('[data-donation-close]')
      .addEventListener('click', closeDonationModal);

    const account = await fetchDonationAccount(actor);
    if (!overlay.classList.contains('open')) return;
    if (!account) {
      overlay.innerHTML = `<div class="modal-card donation-card">
        <button class="modal-close" type="button" data-donation-close aria-label="닫기">×</button>
        <span class="complete-icon donation-empty-icon" aria-hidden="true">♡</span>
        <p class="eyebrow">Donation</p>
        <h2>${esc(actor.name)} 배우님께서 아직 정산 계좌를 등록하지 않으셨습니다.</h2>
        <p class="muted">배우 본인이 정산 계좌를 등록하면 후원 기능이 열릴 때 이곳에서 메시지와 함께 후원할 수 있어요.</p>
        <div class="complete-actions">
          ${isMyActor(actor)
            ? `<a class="btn btn-purple" href="edit-profile.html?id=${encodeURIComponent(actor.id)}">내 정산 계좌 등록하기</a>`
            : '<button class="btn btn-purple" type="button" data-donation-close>확인</button>'}
        </div></div>`;
      $$('[data-donation-close]', overlay).forEach(btn =>
        btn.addEventListener('click', closeDonationModal));
      return;
    }

    const example = calcDonation(10000);
    overlay.innerHTML = `<div class="modal-card donation-card">
      <button class="modal-close" type="button" data-donation-close aria-label="닫기">×</button>
      <span class="complete-icon donation-empty-icon" aria-hidden="true">♡</span>
      <p class="eyebrow">Donation</p>
      <h2>후원 기능은 아직 준비 중입니다.</h2>
      <p class="muted">${esc(actor.name)} 배우님께 응원 메시지와 함께 후원하는 기능을 곧 열 예정이에요.<br>
      지금은 실제 후원이나 입금이 진행되지 않습니다.</p>
      <div class="donation-summary" aria-label="후원 정산 예시">
        <div><span>예시 후원금</span><strong>${money(example.amount)}</strong></div>
        <div><span>씬업 운영 수수료 (1%)</span><strong>${money(example.fee)}</strong></div>
        <div class="donation-summary-total"><span>배우 정산액 (99%)</span><strong>${money(example.actorAmount)}</strong></div>
      </div>
      <p class="donation-note">열리면 후원금은 씬업 운영 계좌로 수령한 뒤, 입금 확인 후 수수료 1%를 제외한 99%가 배우님의 정산 계좌로 정산됩니다.</p>
      <div class="complete-actions">
        <button class="btn btn-purple" type="button" data-donation-close>확인</button>
      </div></div>`;
    $$('[data-donation-close]', overlay).forEach(btn =>
      btn.addEventListener('click', closeDonationModal));
  }

  // ---------- 인트로 스플래시 ----------
  // 첫 진입 시 보라빛 로고가 부드럽게 떠오른 뒤 홈이 드러납니다.
  // 같은 세션 재방문은 생략, 클릭하면 바로 건너뛰기, reduced-motion 존중.
  function showSplashIntro() {
    if (page !== 'home') return;
    try {
      if (sessionStorage.getItem('sceneup:introShown')) return;
      sessionStorage.setItem('sceneup:introShown', '1');
    } catch {}
    const reduced = window.matchMedia
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const splash = document.createElement('div');
    splash.id = 'sceneupSplash';
    splash.className = 'sceneup-splash';
    splash.setAttribute('role', 'presentation');
    splash.setAttribute('aria-hidden', 'true');
    splash.innerHTML = `<div class="splash-glow" aria-hidden="true"></div>
      <div class="splash-logo">scene <span>up</span></div>
      <p class="splash-tagline">공연과 배우, 그리고 당신의 취향을 연결합니다</p>`;
    document.body.appendChild(splash);
    document.body.classList.add('splash-active');
    let dismissed = false;
    const dismiss = () => {
      if (dismissed) return;
      dismissed = true;
      splash.classList.add('splash-out');
      document.body.classList.remove('splash-active');
      setTimeout(() => splash.remove(), reduced ? 60 : 520);
    };
    splash.addEventListener('click', dismiss);
    requestAnimationFrame(() => splash.classList.add('splash-in'));
    setTimeout(dismiss, reduced ? 350 : 1850);
  }

  function toast(message) {
    let el = $('.toast');
    if (!el) { el = document.createElement('div'); el.className='toast'; document.body.appendChild(el); }
    el.textContent = message; el.classList.add('show');
    clearTimeout(el._timer); el._timer = setTimeout(() => el.classList.remove('show'), 2600);
  }
  function posterInner(show) {
    const posterSrc = safeImageSrc(show.poster);
    if (posterSrc) return `<img class="poster-bg" src="${esc(posterSrc)}" alt="" aria-hidden="true" loading="lazy"><img class="poster-main" src="${esc(posterSrc)}" alt="${esc(show.title)} 포스터" loading="lazy">`;
    return `<span class="poster-fallback"><span class="poster-type">${esc(show.type)} · ${esc(genreById(show.genre).name)}</span>
      <span class="poster-motif">${esc(show.motif || '✦')}</span>
      <span><span class="poster-title">${esc(show.title)}</span><span class="poster-sub">${esc(show.subtitle || '')}</span></span></span>`;
  }
  function posterStyle(show) {
    const fallback = ['#1c1430','#4c1d95','#c4b5fd'];
    const p = Array.isArray(show.palette) ? show.palette : fallback;
    const hex = (v, i) => /^#[0-9a-f]{3,8}$/i.test(String(v || '')) ? v : fallback[i];
    return `--p1:${hex(p[0],0)};--p2:${hex(p[1],1)};--p3:${hex(p[2],2)}`;
  }
  function showCard(show, rank=false, options={}) {
    const fav = favorites().includes(show.id);
    const foot = show.price
      ? `<span class="rating">${show.rating ? '★ ' + Number(show.rating).toFixed(1) : esc(show.type)}</span><span class="price">${money(show.price)}~</span>`
      : `<span class="rating">${esc(show.type)} · ${esc(show.genreLabel || genreById(show.genre).name)}</span><span class="price">${show.rating ? (show.isMovie ? '예매율 ' + esc(show.rating) + '%' : '★ ' + Number(show.rating).toFixed(1)) : ''}</span>`;
    return `<article class="show-card" data-show-card="${esc(show.id)}"${options.match != null ? ` data-match="${Number(options.match) || 0}"` : ''}>
      ${rank ? `<span class="rank-badge ${show.rank<=3?'top':''}">${esc(show.rank)}</span>` : ''}
      ${options.match >= 60 ? `<span class="match-badge">취향 일치 ${Number(options.match) || 0}%</span>` : ''}
      <button class="fav-btn ${fav?'active':''}" data-fav="${esc(show.id)}" aria-label="${esc(show.title)} 찜하기">${fav?'♥':'♡'}</button>
      <button class="poster" style="${posterStyle(show)}" data-open-show="${esc(show.id)}" aria-label="${esc(show.title)} 상세 보기">${posterInner(show)}${workStatus(show) !== 'current' ? `<span class="work-badge">${esc(workStatusLabel(show))}</span>` : (show.isMovie ? `<span class="work-badge">${esc(show.status)}</span>` : (show.recent ? '<span class="work-badge">NEW</span>' : ''))}</button>
      <div class="show-meta"><h3>${esc(show.title)}</h3><p>${esc(show.venue || '')}</p><p>${esc(show.date || '')}</p>
      <div class="show-foot">${foot}</div>${options.reason ? `<p class="recommend-reason">✦ ${esc(options.reason)}</p>` : ''}${options.showViews ? `<p class="work-views">조회 ${Number(workViews()[show.id]) || 0}회 · ${workStatusLabel(show)}</p>` : ''}</div>
    </article>`;
  }
  function bindShowCards(root=document) {
    $$('[data-open-show]', root).forEach(btn => {
      if (btn.dataset.boundOpen) return; btn.dataset.boundOpen = '1';
      btn.addEventListener('click', () => openShow(btn.dataset.openShow));
    });
    $$('[data-fav]', root).forEach(btn => {
      if (btn.dataset.boundFav) return; btn.dataset.boundFav = '1';
      btn.addEventListener('click', e => { e.stopPropagation(); toggleFavorite(btn.dataset.fav); });
    });
  }
  function toggleFavorite(id) {
    if (!getUser()) {
      requireAuth('찜한 작품을 저장하려면 회원가입이 필요해요.', () => toggleFavorite(id));
      return false;
    }
    const list = favorites(); const idx = list.indexOf(id);
    if (idx >= 0) { list.splice(idx,1); toast('찜 목록에서 제거했습니다.'); }
    else { list.push(id); toast('찜 목록에 추가했습니다.'); }
    personalSet('favorites', list); refreshDynamic();
    if (dbLoggedIn()) dbPush(idx >= 0
      ? DB.removeFavorite(dbUserId(), 'work', id)
      : DB.addFavorite(dbUserId(), 'work', id));
    return true;
  }
  function refreshDynamic() {
    if (page === 'home') renderHome();
    if (page === 'genres') renderGenreShows(currentGenre);
    if (page === 'mypage') renderMypage();
    if (page === 'register') syncRegisterMemberGate();
    updateHeaderUser();
  }

  function avatarHTML(user, className='avatar-dot') {
    if (!user) return `<span class="${className} avatar-up">UP</span>`;
    return `<span class="${className}">${user.avatar ? `<img class="avatar-img" src="${esc(user.avatar)}" alt="">` : esc(user.name.slice(0,1))}</span>`;
  }
  function headerHTML() {
    const user = getUser();
    const nav = [['home','Home','index.html'],['genres','Genres','genres.html'],['actors','Actors','actors.html'],['mypage','Mypage','mypage.html'],['about','About','about.html']];
    return `<header class="site-header">
      <a class="logo" href="index.html">scene <span>up</span></a>
      <nav class="main-nav" id="mainNav">${nav.map(([id,label,href])=>`<a class="${page===id?'active':''}" href="${href}">${label}</a>`).join('')}<a class="nav-register ${page==='register'?'active':''}" href="register.html">＋ 배우 등록하기</a></nav>
      <div class="header-actions">
        <a class="btn btn-purple btn-small header-register" href="register.html"><span class="hr-full">＋ 배우 등록하기</span><span class="hr-short">＋ 배우 등록</span></a>
        <button class="icon-btn" id="searchOpenBtn" aria-label="검색 열기"><svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8"/><line x1="15.9" y1="15.9" x2="21" y2="21"/></svg></button>
        <button class="icon-btn notice-btn" id="noticeBtn" aria-label="알림"><svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 1 0-12 0c0 7-3 8-3 8h18s-3-1-3-8"/><path d="M13.7 20a2 2 0 0 1-3.4 0"/></svg><span class="notice-badge" id="noticeBadge" hidden>0</span></button>
        <button class="icon-btn profile-btn" id="profileBtn" aria-label="프로필">${user?`${avatarHTML(user)}<span class="p-name">${esc(user.name)}</span>`:'<span class="avatar-dot avatar-up">UP</span><span class="p-name">로그인</span>'}</button>
        <button class="btn btn-purple btn-small header-logout" id="headerLogoutBtn" type="button" ${user?'':'hidden'}>로그아웃</button>
        <label class="lang-switch"><span class="sr-only">언어</span><select id="langSelect" aria-label="언어">
          <option value="ko" data-no-i18n ${currentLang==='ko'?'selected':''}>한국어</option>
          <option value="en" ${currentLang==='en'?'selected':''}>English</option>
          <option value="ja" ${currentLang==='ja'?'selected':''}>日本語</option>
        </select></label>
      </div>
    </header>
    <div class="overlay" id="searchOverlay" role="dialog" aria-modal="true" aria-label="검색">
      <div class="search-box">
        <div class="search-input-row"><span class="s-icon">⌕</span><input id="searchInput" type="search" placeholder="공연, 배우, 장르를 검색해보세요" autocomplete="off"><button class="close-btn" data-close-overlay aria-label="검색 닫기">×</button></div>
        <div class="search-cols">
          <section><h3>최근 검색어</h3><div class="keyword-list" id="recentKeywords"></div></section>
          <section><h3>인기 검색어</h3><div class="keyword-list" id="popularKeywords"></div></section>
        </div>
        <div class="search-results" id="searchResults"></div>
      </div>
    </div>
    <div class="overlay" id="authOverlay" role="dialog" aria-modal="true" aria-label="로그인">
      <div class="modal-card auth-card"><button class="modal-close" data-close-overlay aria-label="닫기">×</button>
        <p class="eyebrow">scene up</p><h2 id="authTitle">로그인</h2><p class="muted" id="authDesc">씬업 계정으로 찜한 공연과 예매 내역을 확인하세요.</p>
        <div id="authStepIndicator"></div>
        <form class="auth-form" id="authForm" novalidate>
          <div class="auth-step" id="authLoginFields">
            <label class="form-field"><span>이메일</span>
              <input class="field" id="authEmail" type="email" placeholder="you@example.com" autocomplete="email">
              <small class="field-error" id="err-authEmail"></small></label>
            <label class="form-field"><span>비밀번호</span>
              <input class="field" id="authPassword" type="password" placeholder="비밀번호" autocomplete="current-password">
              <small class="field-error" id="err-authPassword"></small></label>
            <label class="check-row auto-login-row"><input id="rememberMe" type="checkbox"> 자동로그인 <small class="check-hint">선택하지 않으면 다시 접속할 때 로그아웃됩니다.</small></label>
          </div>

          <div class="auth-step" id="authSignupStep1" hidden>
            <fieldset class="auth-fieldset member-type-field">
              <legend>회원 유형 <em class="req">*</em></legend>
              <div class="choice-chips member-type-chips" role="radiogroup" aria-label="회원 유형">
                <label class="choice-chip"><input type="radio" name="signupMemberType" value="general" checked><span>일반 회원</span></label>
                <label class="choice-chip"><input type="radio" name="signupMemberType" value="actor"><span>배우</span></label>
                <label class="choice-chip"><input type="radio" name="signupMemberType" value="producer"><span>제작사</span></label>
              </div>
              <p class="field-hint" id="signupMemberTypeHint">공연을 보고 찜·후기·관람 기록을 남기는 회원입니다.</p>
            </fieldset>
            <div class="auth-grid">
              <label class="form-field"><span>이름 <em class="req">*</em></span>
                <input class="field" id="signupName" type="text" placeholder="실명을 입력하세요" autocomplete="name" maxlength="30">
                <small class="field-error" id="err-signupName"></small></label>
              <label class="form-field"><span>닉네임 <em class="req">*</em></span>
                <input class="field" id="signupNickname" type="text" placeholder="씬업에서 사용할 이름" autocomplete="nickname" maxlength="20">
                <small class="field-error" id="err-signupNickname"></small></label>
            </div>
            <label class="form-field"><span>이메일 <em class="req">*</em></span>
              <input class="field" id="signupEmail" type="email" placeholder="you@example.com" autocomplete="email">
              <small class="field-error" id="err-signupEmail"></small></label>
            <div class="auth-grid">
              <label class="form-field"><span>비밀번호 <em class="req">*</em></span>
                <input class="field" id="signupPassword" type="password" placeholder="8자 이상, 영문+숫자" autocomplete="new-password">
                <small class="field-error" id="err-signupPassword"></small></label>
              <label class="form-field"><span>비밀번호 확인 <em class="req">*</em></span>
                <input class="field" id="signupPasswordConfirm" type="password" placeholder="비밀번호를 다시 입력하세요" autocomplete="new-password">
                <small class="field-error" id="err-signupPasswordConfirm"></small></label>
            </div>
          </div>

          <div class="auth-step" id="authSignupStep2" hidden>
            <section class="producer-signup-fields" id="producerSignupFields" hidden aria-label="제작사 정보">
              <div class="producer-signup-head"><strong>제작사 정보</strong>
                <span>소속 제작사를 밝히고 가입하면 관리자 승인 후 제작사로 표시됩니다. 대학생은 소속을 대학교로 해서 가입해주세요. 공연 업로드는 제작사 회원만 신청할 수 있고, 관리자 승인 후 공개됩니다.</span></div>
              <div class="auth-grid">
                <label class="form-field"><span>제작사명 <em class="req">*</em></span>
                  <input class="field" id="signupCompanyName" type="text" placeholder="예: 씬업컴퍼니" maxlength="60" autocomplete="organization">
                  <small class="field-error" id="err-signupCompanyName"></small></label>
                <label class="form-field"><span>담당자 이름 <em class="req">*</em></span>
                  <input class="field" id="signupCompanyContactName" type="text" placeholder="담당자 이름" maxlength="30" autocomplete="name">
                  <small class="field-error" id="err-signupCompanyContactName"></small></label>
                <label class="form-field"><span>담당자 연락처 <em class="req">*</em></span>
                  <input class="field" id="signupCompanyPhone" type="tel" inputmode="tel" placeholder="010-1234-5678" maxlength="13" autocomplete="tel">
                  <small class="field-error" id="err-signupCompanyPhone"></small></label>
                <label class="form-field"><span>제작사 이메일 <small class="optional">선택</small></span>
                  <input class="field" id="signupCompanyEmail" type="email" placeholder="company@example.com" maxlength="80" autocomplete="email">
                  <small class="field-error" id="err-signupCompanyEmail"></small></label>
                <label class="form-field"><span>웹사이트 <small class="optional">선택</small></span>
                  <input class="field" id="signupCompanyWebsite" type="url" placeholder="https://example.com" maxlength="160" autocomplete="url">
                  <small class="field-error" id="err-signupCompanyWebsite"></small></label>
                <label class="form-field"><span>제작사 소개 <small class="optional">선택</small></span>
                  <input class="field" id="signupCompanyIntro" type="text" placeholder="어떤 공연을 만드는 제작사인가요?" maxlength="120">
                  <small class="field-error" id="err-signupCompanyIntro"></small></label>
              </div>
            </section>
            <div class="auth-grid">
              <label class="form-field"><span>생년월일 <em class="req">*</em></span>
                ${birthdateSelectsHTML('signupBirthdate')}
                <input id="signupBirthdate" type="hidden" autocomplete="bday">
                <small class="field-error" id="err-signupBirthdate"></small></label>
              <label class="form-field"><span>성별 <small class="optional">선택</small></span>
                <select class="field" id="signupGender" autocomplete="sex">
                  <option value="">선택 안 함</option><option value="female">여성</option>
                  <option value="male">남성</option><option value="other">기타</option>
                </select><small class="field-error" id="err-signupGender"></small></label>
              <label class="form-field"><span>휴대폰 번호 <small class="optional">선택</small></span>
                <input class="field" id="signupPhone" type="tel" inputmode="tel" placeholder="010-1234-5678" autocomplete="tel" maxlength="13">
                <small class="field-error" id="err-signupPhone"></small></label>
              <label class="form-field"><span>거주 지역 <small class="optional">선택</small></span>
                <select class="field" id="signupRegion" autocomplete="address-level1">
                  <option value="">선택 안 함</option>${REGIONS.map(r=>`<option value="${r}">${r}</option>`).join('')}
                </select><small class="field-error" id="err-signupRegion"></small></label>
            </div>
            <fieldset class="auth-fieldset">
              <legend>관심 분야 <small class="optional">복수 선택 가능</small></legend>
              <div class="choice-chips">${INTEREST_TYPES.map(t=>`<label class="choice-chip"><input type="checkbox" name="signupInterestType" value="${t}"><span>${t}</span></label>`).join('')}</div>
            </fieldset>
            <div class="consent-box">
              <label class="consent-row consent-all"><input type="checkbox" id="consentAll"><span><strong>전체 동의</strong><small>필수 및 선택 항목에 모두 동의합니다.</small></span></label>
              <div class="consent-row">
                <label><input type="checkbox" id="consentTerms"><span><strong>[필수]</strong> 이용약관 동의</span></label>
                <button class="consent-view" type="button" data-terms-view="terms">보기</button>
              </div>
              <div class="consent-row">
                <label><input type="checkbox" id="consentPrivacy"><span><strong>[필수]</strong> 개인정보 수집·이용 동의</span></label>
                <button class="consent-view" type="button" data-terms-view="privacy">보기</button>
              </div>
              <label class="consent-row consent-single"><input type="checkbox" id="consentMarketing"><span><strong>[선택]</strong> 마케팅 정보 수신 동의 <small>이메일·문자</small></span></label>
              <div class="guardian-box" id="guardianConsentBox" hidden>
                <p><strong>만 14세 미만 회원 안내</strong><br>만 14세 미만은 법정대리인(보호자)의 동의가 필요합니다. 보호자와 함께 내용을 확인한 뒤 아래 항목에 체크해주세요.</p>
                <label class="consent-row consent-single"><input type="checkbox" id="consentGuardian"><span><strong>[필수]</strong> 법정대리인 동의를 받았습니다.</span></label>
              </div>
              <small class="field-error" id="err-consent"></small>
            </div>
          </div>

          <div class="form-error" id="authError" role="alert"></div>
          <div class="auth-actions">
            <button class="btn btn-ghost" type="button" id="authBackBtn" hidden>이전</button>
            <button class="btn btn-purple" type="submit" id="authSubmit">로그인</button>
          </div>
        </form>
        <div class="auth-switch" id="authSwitch"></div>
      </div>
    </div>
    <div class="overlay" id="showOverlay" role="dialog" aria-modal="true" aria-label="공연 상세"></div>
    <div class="overlay" id="actorOverlay" role="dialog" aria-modal="true" aria-label="배우 상세"></div>`;
  }
  function footerHTML() {
    return `<footer class="footer"><div class="wrap">
      <div><strong>scene up</strong><br>공연과 배우, 그리고 당신의 취향을 연결합니다.</div>
      <nav class="footer-links" aria-label="씬업 안내"><a href="about.html">About</a><a href="contact.html">문의하기</a><a href="register.html">배우 등록하기</a></nav>
      <div class="footer-version" lang="en">Version 1</div>
    </div></footer>`;
  }
  function updateHeaderUser() {
    const btn = $('#profileBtn'); if (!btn) return;
    const user = getUser();
    btn.innerHTML = user ? `${avatarHTML(user)}<span class="p-name">${esc(user.name)}</span>` : '<span class="avatar-dot avatar-up">UP</span><span class="p-name">로그인</span>';
    const logoutBtn = $('#headerLogoutBtn');
    if (logoutBtn) logoutBtn.hidden = !user;
  }
  function openOverlay(id) { $(id)?.classList.add('open'); document.body.style.overflow='hidden'; }
  function closeOverlays() { $$('.overlay').forEach(o=>o.classList.remove('open')); document.body.style.overflow=''; }
  // 맨 위 오버레이 하나만 닫습니다(약관→가입폼, 인증→상세처럼 아래 화면 유지).
  function closeOneOverlay(el) {
    if (!el) return;
    if (el.id === 'tasteOverlay' && typeof el._finish === 'function') { el._finish(false); return; }
    if (el.id === 'authOverlay' || el.id === 'authPromptOverlay') pendingAuthAction = null;
    el.classList.remove('open');
    if (!$$('.overlay.open').length) document.body.style.overflow = '';
  }
  function closeTopOverlay() {
    const open = $$('.overlay.open');
    if (!open.length) return false;
    open.sort((a, b) => (parseInt(getComputedStyle(b).zIndex) || 0) - (parseInt(getComputedStyle(a).zIndex) || 0));
    // 회원가입 창은 입력 중 실수로 꺼지지 않게 닫기 버튼으로만 닫습니다.
    if (open[0].id === 'authOverlay' && authMode === 'signup') return true;
    closeOneOverlay(open[0]);
    return true;
  }
  let authMode = 'login';
  let signupStep = 1;
  const TERMS_DOCS = {
    terms: {
      title:'씬업 이용약관', checkbox:'consentTerms',
      body:`
        <p class="terms-meta">시행일: 2026년 12월 13일 · 버전 1.0</p>
        <h3>제1조 (목적)</h3>
        <p>이 약관은 씬업(scene up, 이하 "서비스")이 제공하는 공연·영화 정보, 배우 정보, 예매 및 관람 기록 관리 등 제반 서비스의 이용 조건과 절차, 서비스와 회원 간의 권리·의무 및 책임 사항을 정함을 목적으로 합니다.</p>
        <h3>제2조 (정의)</h3>
        <p>① "회원"이란 이 약관에 동의하고 서비스에 가입해 계정을 부여받은 사람을 말합니다. ② "콘텐츠"란 서비스가 제공하는 공연·영화·배우 정보, 이미지, 후기 등 일체의 정보를 말합니다. ③ "예매"란 회원이 서비스를 통해 공연·영화 관람을 신청하는 행위를 말하며, 실제 좌석 확정과 결제는 제휴 예매처의 정책에 따를 수 있습니다.</p>
        <h3>제3조 (약관의 효력과 변경)</h3>
        <p>서비스는 이 약관을 회원가입 화면과 서비스 내에 게시합니다. 관련 법령을 위반하지 않는 범위에서 약관을 변경할 수 있으며, 변경 시 시행일 7일 전부터 서비스 내 공지로 알립니다. 회원에게 불리한 변경은 30일 전에 알리고, 회원이 동의하지 않을 경우 회원 탈퇴를 요청할 수 있습니다.</p>
        <h3>제4조 (회원가입과 계정)</h3>
        <p>① 가입 신청자는 실명 또는 본인을 확인할 수 있는 정보를 정확히 입력해야 합니다. ② 만 14세 미만은 법정대리인의 동의를 받아야 가입할 수 있습니다. ③ 계정과 비밀번호의 관리 책임은 회원에게 있으며, 타인에게 양도하거나 대여할 수 없습니다. ④ 타인의 정보를 도용하거나 허위 정보를 입력한 경우 서비스 이용이 제한될 수 있습니다.</p>
        <h3>제5조 (서비스의 제공)</h3>
        <p>서비스는 공연·영화 정보 제공, 취향 기반 추천, 찜·최애 배우 관리, 예매 신청, 관람 기록과 후기 작성, 배우 등록 신청 및 검토, 포인트·쿠폰 등의 기능을 제공합니다. 서비스는 운영상·기술상 필요에 따라 제공 내용을 변경할 수 있으며, 중요한 변경은 사전에 공지합니다.</p>
        <h3>제6조 (예매, 취소와 환불)</h3>
        <p>① 공연·영화의 일정, 가격, 좌석, 캐스팅은 제작사·극장·예매처 사정에 따라 변경될 수 있으며, 최종 정보는 예매처 안내를 기준으로 합니다. ② 예매 취소와 환불은 각 공연·영화의 취소 규정을 따르며, 관람일이 가까울수록 취소 수수료가 부과될 수 있습니다. ③ 공연이 취소되거나 연기된 경우 서비스는 확인되는 대로 회원에게 안내하고, 환불 절차는 예매처 정책을 따릅니다. ④ 회원은 예매한 티켓을 영리 목적으로 재판매하거나 양도해서는 안 됩니다.</p>
        <h3>제7조 (포인트와 쿠폰)</h3>
        <p>포인트와 쿠폰은 예매, 후기 작성 등 서비스가 정한 활동으로 적립·지급되며, 현금으로 환급되지 않습니다. 유효기간과 사용 조건은 각 쿠폰에 표시된 내용을 따르고, 회원 탈퇴 시 보유 포인트와 쿠폰은 소멸합니다.</p>
        <h3>제8조 (회원의 의무)</h3>
        <p>회원은 법령과 이 약관, 서비스 안내를 준수해야 합니다. 타인의 권리를 침해하는 게시물 등록, 허위 정보 입력, 서비스 운영 방해, 무단 크롤링·자동화 도구를 이용한 대량 조회, 배우 등록 신청 시 타인 사칭 등의 행위는 금지되며, 위반 시 게시물 삭제, 이용 제한, 계정 해지 등의 조치가 이루어질 수 있습니다.</p>
        <h3>제9조 (배우 등록 신청)</h3>
        <p>배우 등록 신청자는 본인 또는 정당한 권한을 가진 정보만 제출해야 합니다. 제출된 정보는 관리자 검토 후 공개되며, 허위이거나 권리 침해가 확인되면 반려·삭제될 수 있습니다. 공개된 프로필의 수정 중 이름·사진 변경은 재검토를 거칠 수 있습니다.</p>
        <h3>제10조 (게시물의 권리와 책임)</h3>
        <p>회원이 작성한 후기 등 게시물의 저작권은 작성자에게 있습니다. 다만 서비스는 서비스 운영과 홍보를 위해 필요한 범위에서 게시물을 노출·복제할 수 있습니다. 게시물로 인한 법적 책임은 작성자에게 있습니다.</p>
        <h3>제11조 (서비스 중단과 면책)</h3>
        <p>천재지변, 시스템 점검, 제휴처 사정 등 불가피한 사유로 서비스가 일시 중단될 수 있습니다. 서비스는 외부 예매처·제작사가 제공한 정보의 정확성을 보장하지 않으며, 회원이 최종 예매 정보를 확인하지 않아 발생한 손해에 대해 고의 또는 중대한 과실이 없는 한 책임을 지지 않습니다.</p>
        <h3>제12조 (회원 탈퇴와 이용 제한)</h3>
        <p>회원은 언제든지 마이페이지에서 탈퇴할 수 있습니다. 탈퇴 시 개인정보는 개인정보 처리방침에 따라 처리됩니다. 약관을 위반한 회원은 사전 통지 후 이용이 제한되거나 계약이 해지될 수 있습니다.</p>
        <h3>제13조 (준거법과 분쟁 해결)</h3>
        <p>이 약관은 대한민국 법령에 따라 해석됩니다. 서비스 이용과 관련해 분쟁이 발생한 경우 서비스와 회원은 성실히 협의해 해결하며, 협의가 이루어지지 않으면 민사소송법상 관할 법원에 소를 제기할 수 있습니다.</p>`
    },
    privacy: {
      title:'개인정보 수집·이용 동의', checkbox:'consentPrivacy',
      body:`
        <p class="terms-meta">시행일: 2026년 12월 13일 · 버전 1.0</p>
        <p>씬업은 회원가입과 서비스 제공을 위해 아래와 같이 개인정보를 수집·이용합니다. 필수 항목에 동의하지 않으면 회원가입이 제한됩니다.</p>
        <div class="terms-table-wrap"><table class="terms-table">
          <thead><tr><th>구분</th><th>수집 항목</th><th>수집·이용 목적</th><th>보유·이용 기간</th></tr></thead>
          <tbody>
            <tr><td>필수</td><td>이름, 닉네임, 이메일, 비밀번호, 생년월일</td><td>회원 식별과 로그인, 연령 확인, 서비스 제공, 문의 대응</td><td>회원 탈퇴 시까지</td></tr>
            <tr><td>필수</td><td>이용약관·개인정보 동의 기록, 가입 일시</td><td>동의 사실 확인과 분쟁 대응</td><td>회원 탈퇴 후 3년</td></tr>
            <tr><td>선택</td><td>성별, 휴대폰 번호, 거주 지역, 관심 분야</td><td>맞춤 공연 추천, 지역 기반 공연 안내, 예매·취소 안내</td><td>회원 탈퇴 시까지 또는 동의 철회 시까지</td></tr>
            <tr><td>선택</td><td>마케팅 수신 동의 여부</td><td>이메일·문자로 이벤트와 혜택 안내</td><td>동의 철회 시까지</td></tr>
            <tr><td>자동 수집</td><td>접속 기록, 기기·브라우저 정보, 서비스 이용 기록(찜, 조회, 예매, 후기)</td><td>서비스 품질 개선, 취향 분석과 추천, 부정 이용 방지</td><td>회원 탈퇴 시까지</td></tr>
          </tbody>
        </table></div>
        <h3>만 14세 미만 아동의 개인정보</h3>
        <p>만 14세 미만 아동이 가입하는 경우 법정대리인의 동의를 받아야 하며, 서비스는 법정대리인 동의 여부를 확인하기 위해 필요한 최소한의 정보를 처리할 수 있습니다.</p>
        <h3>개인정보의 제3자 제공과 처리 위탁</h3>
        <p>서비스는 회원의 동의 없이 개인정보를 제3자에게 제공하지 않습니다. 다만 예매 진행을 위해 필요한 경우 예매처·극장에 이름, 연락처, 예매 정보가 제공될 수 있으며, 법령에 따른 요청이 있는 경우 관련 기관에 제공될 수 있습니다. 서비스 운영을 위해 클라우드, 문자·이메일 발송 등 업무를 위탁하는 경우 위탁 업체와 업무 내용을 개인정보 처리방침에 공개합니다.</p>
        <h3>회원의 권리</h3>
        <p>회원은 언제든지 마이페이지에서 개인정보를 조회·수정할 수 있고, 마케팅 수신 동의를 철회하거나 회원 탈퇴를 통해 개인정보 삭제를 요청할 수 있습니다. 법령상 보관 의무가 있는 정보는 해당 기간 동안 분리 보관 후 파기합니다.</p>
        <h3>개인정보의 파기</h3>
        <p>보유 기간이 지나거나 처리 목적이 달성된 개인정보는 지체 없이 파기합니다. 전자 파일은 복구할 수 없는 방법으로 삭제하고, 출력물은 분쇄하거나 소각합니다.</p>
        <h3>문의처</h3>
        <p>개인정보 처리에 관한 문의, 열람·정정·삭제 요청은 서비스 내 공지 또는 관리자 문의를 통해 접수할 수 있습니다.</p>`
    }
  };
  function openTermsModal(kind) {
    const doc = TERMS_DOCS[kind]; if (!doc) return;
    let overlay = $('#termsOverlay');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'termsOverlay';
      overlay.className = 'overlay terms-overlay';
      overlay.setAttribute('role', 'dialog');
      overlay.setAttribute('aria-modal', 'true');
      document.body.appendChild(overlay);
      overlay.addEventListener('click', e => { if (e.target === overlay) closeTermsModal(); });
    }
    overlay.setAttribute('aria-label', doc.title);
    overlay.innerHTML = `<div class="modal-card terms-card">
      <button class="modal-close" type="button" data-terms-close aria-label="닫기">×</button>
      <p class="eyebrow">scene up</p><h2>${doc.title}</h2>
      <div class="terms-body">${doc.body}</div>
      <div class="terms-actions">
        <button class="btn btn-ghost" type="button" data-terms-close>닫기</button>
        <button class="btn btn-purple" type="button" id="termsAgreeBtn">동의하고 닫기</button>
      </div>
    </div>`;
    overlay.classList.add('open');
    document.body.style.overflow = 'hidden';
    $$('[data-terms-close]', overlay).forEach(btn => btn.addEventListener('click', closeTermsModal));
    $('#termsAgreeBtn', overlay).addEventListener('click', () => {
      const box = document.getElementById(doc.checkbox);
      if (box) { box.checked = true; box.dispatchEvent(new Event('change', {bubbles:true})); }
      closeTermsModal();
    });
    $('.terms-body', overlay).scrollTop = 0;
  }
  function closeTermsModal() {
    $('#termsOverlay')?.classList.remove('open');
    if (!$$('.overlay.open').length) document.body.style.overflow = '';
  }
  function setFieldError(id, message) {
    const input = document.getElementById(id);
    const err = document.getElementById(`err-${id}`);
    if (err) err.textContent = message || '';
    if (input) {
      input.classList.toggle('invalid', !!message);
      if (message) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
    }
    return !message;
  }
  function clearAuthErrors() {
    $$('#authForm .field-error').forEach(el => { el.textContent = ''; });
    $$('#authForm .invalid').forEach(el => { el.classList.remove('invalid'); el.removeAttribute('aria-invalid'); });
    $('#authError').textContent = '';
  }
  function syncConsentAll() {
    const boxes = ['consentTerms','consentPrivacy','consentMarketing'].map(id => document.getElementById(id)).filter(Boolean);
    const all = $('#consentAll');
    if (all && boxes.length) {
      all.checked = boxes.every(b => b.checked);
      all.indeterminate = !all.checked && boxes.some(b => b.checked);
    }
  }
  function syncGuardianBox() {
    const age = ageFromBirthdate($('#signupBirthdate')?.value || '');
    const box = $('#guardianConsentBox');
    if (box) box.hidden = !(age !== null && age < 14);
    if (age !== null && age >= 14) { const g = $('#consentGuardian'); if (g) g.checked = false; }
  }
  const signupMemberType = () =>
    document.querySelector('input[name="signupMemberType"]:checked')?.value || 'general';
  function syncSignupMemberType() {
    const type = signupMemberType();
    const box = $('#producerSignupFields');
    if (box) box.hidden = type !== 'producer';
    const hint = $('#signupMemberTypeHint');
    if (hint) hint.textContent = type === 'producer'
      ? '공연을 만드는 제작사 회원입니다. 대학생도 가능해요. 소속을 대학교로 해서 가입하면 관리자 승인 후 제작사로 표시됩니다.'
      : type === 'actor'
        ? '배우 회원입니다. 가입 후 배우 등록 신청으로 프로필을 공개할 수 있어요.'
        : '공연을 보고 찜·후기·관람 기록을 남기는 회원입니다.';
  }
  function bindAuthExtras() {
    if (document.body.dataset.authExtrasBound) return;
    document.body.dataset.authExtrasBound = '1';
    $$('[data-terms-view]').forEach(btn => btn.addEventListener('click', () => openTermsModal(btn.dataset.termsView)));
    $('#consentAll')?.addEventListener('change', e => {
      ['consentTerms','consentPrivacy','consentMarketing'].forEach(id => { const b = document.getElementById(id); if (b) b.checked = e.target.checked; });
      syncConsentAll();
    });
    ['consentTerms','consentPrivacy','consentMarketing'].forEach(id =>
      document.getElementById(id)?.addEventListener('change', syncConsentAll));
    $('#signupBirthdate')?.addEventListener('change', syncGuardianBox);
    $('#signupBirthdate')?.addEventListener('input', syncGuardianBox);
    $('#signupPhone')?.addEventListener('input', e => { e.target.value = formatPhone(e.target.value); });
    $('#signupCompanyPhone')?.addEventListener('input', e => { e.target.value = formatPhone(e.target.value); });
    $$('input[name="signupMemberType"]').forEach(radio =>
      radio.addEventListener('change', syncSignupMemberType));
    syncSignupMemberType();
    $('#authBackBtn')?.addEventListener('click', () => { if (authMode === 'signup' && signupStep === 2) setSignupStep(1); });
    $$('#authForm input, #authForm select').forEach(el => el.addEventListener('input', () => {
      if (el.id) setFieldError(el.id, '');
    }));
  }
  function setSignupStep(step) {
    signupStep = step;
    $('#authSignupStep1').hidden = step !== 1;
    $('#authSignupStep2').hidden = step !== 2;
    $('#authBackBtn').hidden = step !== 2;
    $('#authSubmit').textContent = step === 1 ? '다음' : '가입하고 취향 고르기';
    $('#authStepIndicator').innerHTML = stepIndicatorHTML(step);
    $('#authDesc').textContent = step === 1
      ? '계정 정보를 입력해주세요. 다음 단계에서 프로필과 좋아하는 공연을 고를 수 있어요.'
      : '프로필 정보를 입력해주세요. 가입 후 좋아하는 공연·장르·배우를 고르면 맞춤 추천을 보여드려요.';
    syncGuardianBox();
    syncSignupMemberType();
    const first = step === 1 ? $('#signupName')
      : signupMemberType() === 'producer' ? $('#signupCompanyName') : $('#signupBirthdateYear');
    setTimeout(() => first?.focus(), 50);
  }
  function openAuth(mode='login') {
    authMode = mode;
    bindAuthExtras();
    clearAuthErrors();
    const card = $('#authOverlay .auth-card');
    card?.classList.toggle('signup-mode', mode === 'signup');
    $('#authOverlay').setAttribute('aria-label', mode === 'login' ? '로그인' : '회원가입');
    $('#authTitle').textContent = mode === 'login' ? '로그인' : '회원가입';
    $('#authLoginFields').hidden = mode !== 'login';
    $('#authSignupStep1').hidden = true;
    $('#authSignupStep2').hidden = true;
    $('#authBackBtn').hidden = true;
    if (mode === 'login') {
      $('#authStepIndicator').innerHTML = '';
      $('#authDesc').textContent = '씬업 계정으로 찜한 공연과 예매 내역을 확인하세요.';
      $('#authSubmit').textContent = '로그인';
    } else {
      setSignupStep(1);
    }
    $('#authSwitch').innerHTML = mode === 'login' ? '아직 계정이 없으신가요? <button type="button" id="authModeBtn">가입하기</button>' : '이미 계정이 있으신가요? <button type="button" id="authModeBtn">로그인</button>';
    $('#authModeBtn').addEventListener('click', () => openAuth(mode === 'login' ? 'signup' : 'login'));
    openOverlay('#authOverlay');
    setTimeout(()=> (mode === 'login' ? $('#authEmail') : $('#signupName'))?.focus(),50);
  }
  let pendingAuthAction = null;
  function requireAuth(message, action) {
    if (getUser()) return true;
    pendingAuthAction = typeof action === 'function' ? action : null;
    let overlay = $('#authPromptOverlay');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'authPromptOverlay';
      overlay.className = 'overlay auth-prompt-overlay';
      overlay.setAttribute('role', 'dialog');
      overlay.setAttribute('aria-modal', 'true');
      overlay.setAttribute('aria-label', '회원가입 안내');
      document.body.appendChild(overlay);
      overlay.addEventListener('click', e => { if (e.target === overlay) closeAuthPrompt(); });
    }
    overlay.innerHTML = `<div class="modal-card auth-prompt-card">
      <span class="complete-icon" aria-hidden="true">♡</span>
      <p class="eyebrow">scene up membership</p>
      <h2>${esc(message)}</h2>
      <p>회원가입하면 찜한 작품과 최애 배우, 예매와 관람 기록을 마이페이지에서 이어서 관리할 수 있어요.</p>
      <div class="auth-prompt-actions">
        <button class="btn btn-ghost" type="button" id="authPromptBrowseBtn">그냥 보기</button>
        <button class="btn btn-purple" type="button" id="authPromptSignupBtn">회원가입</button>
      </div>
    </div>`;
    overlay.classList.add('open');
    document.body.style.overflow = 'hidden';
    $('#authPromptBrowseBtn').addEventListener('click', closeAuthPrompt);
    $('#authPromptSignupBtn').addEventListener('click', () => {
      overlay.classList.remove('open');
      openAuth('signup');
      // 안내 모달이 위에 남아 회원가입 모달을 가리지 않도록 확실히 닫습니다.
      overlay.classList.remove('open');
      $('#authOverlay')?.classList.add('open');
      document.body.style.overflow = 'hidden';
    });
    return false;
  }
  function closeAuthPrompt() {
    pendingAuthAction = null;
    $('#authPromptOverlay')?.classList.remove('open');
    if (!$$('.overlay.open').length) document.body.style.overflow = '';
  }
  function validateSignupStep1() {
    clearAuthErrors();
    const accounts = storage.get('accounts', {});
    const name = $('#signupName').value.trim();
    const nickname = $('#signupNickname').value.trim();
    const email = $('#signupEmail').value.trim().toLowerCase();
    const password = $('#signupPassword').value;
    const confirm = $('#signupPasswordConfirm').value;
    let ok = true;
    ok = setFieldError('signupName', name ? '' : '이름을 입력해주세요.') && ok;
    ok = setFieldError('signupNickname',
      !nickname ? '닉네임을 입력해주세요.'
      : nickname.length < 2 ? '닉네임은 2자 이상 입력해주세요.'
      : !dbAvailable() && Object.values(accounts).some(a => (a.nickname || a.name) === nickname) ? '이미 사용 중인 닉네임입니다.'
      : '') && ok;
    ok = setFieldError('signupEmail',
      !email ? '이메일을 입력해주세요.'
      : !validEmail(email) ? '이메일 형식을 확인해주세요. 예: you@example.com'
      : !dbAvailable() && accounts[email] ? '이미 가입된 이메일입니다. 로그인해주세요.'
      : '') && ok;
    ok = setFieldError('signupPassword', passwordError(password)) && ok;
    ok = setFieldError('signupPasswordConfirm',
      !confirm ? '비밀번호 확인을 입력해주세요.'
      : confirm !== password ? '비밀번호가 일치하지 않습니다.'
      : '') && ok;
    if (!ok) $('#authForm .invalid')?.focus();
    return ok ? {name, nickname, email, password, memberType: signupMemberType()} : null;
  }
  function validateSignupStep2() {
    clearAuthErrors();
    const birthdate = $('#signupBirthdate').value;
    const phone = formatPhone($('#signupPhone').value);
    $('#signupPhone').value = phone;
    let ok = true;
    ok = setFieldError('signupBirthdate', birthdateError(birthdate)) && ok;
    ok = setFieldError('signupPhone', validPhone(phone) ? '' : '휴대폰 번호 형식을 확인해주세요. 예: 010-1234-5678') && ok;
    const memberType = signupMemberType();
    const companyName = $('#signupCompanyName')?.value.trim() || '';
    const companyContactName = $('#signupCompanyContactName')?.value.trim() || '';
    const companyPhone = formatPhone($('#signupCompanyPhone')?.value || '');
    if ($('#signupCompanyPhone')) $('#signupCompanyPhone').value = companyPhone;
    const companyEmail = ($('#signupCompanyEmail')?.value || '').trim().toLowerCase();
    const companyWebsite = ($('#signupCompanyWebsite')?.value || '').trim();
    const companyIntro = ($('#signupCompanyIntro')?.value || '').trim();
    if (memberType === 'producer') {
      ok = setFieldError('signupCompanyName', companyName ? '' : '제작사명을 입력해주세요.') && ok;
      ok = setFieldError('signupCompanyContactName',
        companyContactName ? '' : '담당자 이름을 입력해주세요.') && ok;
      ok = setFieldError('signupCompanyPhone',
        !companyPhone ? '담당자 연락처를 입력해주세요.'
        : validPhone(companyPhone) ? '' : '연락처 형식을 확인해주세요. 예: 010-1234-5678') && ok;
      ok = setFieldError('signupCompanyEmail',
        !companyEmail || validEmail(companyEmail) ? '' : '제작사 이메일 형식을 확인해주세요.') && ok;
      ok = setFieldError('signupCompanyWebsite',
        !companyWebsite || /^https?:\/\/[^\s]+$/i.test(companyWebsite)
          ? '' : '웹사이트 주소는 https:// 로 시작하게 입력해주세요.') && ok;
    }
    const age = ageFromBirthdate(birthdate);
    const consentErr = $('#err-consent');
    if (!$('#consentTerms').checked || !$('#consentPrivacy').checked) {
      consentErr.textContent = '필수 약관에 동의해야 가입할 수 있습니다.';
      ok = false;
    } else if (age !== null && age < 14 && !$('#consentGuardian').checked) {
      consentErr.textContent = '만 14세 미만은 법정대리인 동의가 필요합니다.';
      ok = false;
    } else {
      consentErr.textContent = '';
    }
    if (!ok) ($('#authForm .invalid') || $('#consentTerms'))?.focus();
    if (!ok) return null;
    return {
      birthdate,
      gender: $('#signupGender').value,
      phone,
      region: $('#signupRegion').value,
      interestTypes: $$('input[name="signupInterestType"]:checked').map(i => i.value),
      memberType,
      companyName: memberType === 'producer' ? companyName : '',
      companyContactName: memberType === 'producer' ? companyContactName : '',
      companyPhone: memberType === 'producer' ? companyPhone : '',
      companyEmail: memberType === 'producer' ? companyEmail : '',
      companyWebsite: memberType === 'producer' ? companyWebsite : '',
      companyIntro: memberType === 'producer' ? companyIntro : '',
      producerStatus: memberType === 'producer' ? 'pending' : '',
      marketingConsent: $('#consentMarketing').checked,
      guardianConsent: age !== null && age < 14 ? $('#consentGuardian').checked : false
    };
  }
  // DB 프로필 행 → 로컬 계정 형태
  function accountFromProfile(profile, authUser, fallback = {}) {
    const meta = authUser?.user_metadata || {};
    const interests = Array.isArray(profile?.interests) ? profile.interests : [];
    return normalizeAccount({
      ...fallback,
      id: profile?.id || authUser?.id || fallback.id || '',
      email: profile?.email || authUser?.email || fallback.email || '',
      name: profile?.name || meta.name || fallback.name || '',
      nickname: profile?.nickname || meta.nickname || fallback.nickname || '',
      birthdate: profile?.birthdate || meta.birthdate || fallback.birthdate || '',
      gender: profile?.gender || meta.gender || fallback.gender || '',
      phone: profile?.phone || meta.phone || fallback.phone || '',
      region: profile?.region || meta.region || fallback.region || '',
      interestTypes: interests.filter(t => INTEREST_TYPES.includes(t)).length
        ? interests.filter(t => INTEREST_TYPES.includes(t)) : (fallback.interestTypes || []),
      interests: interests.filter(t => !INTEREST_TYPES.includes(t)).length
        ? interests.filter(t => !INTEREST_TYPES.includes(t)) : (fallback.interests || []),
      marketingConsent: profile?.marketing_agree ?? meta.marketing_agree ?? fallback.marketingConsent ?? false,
      memberType: profile?.member_type || meta.member_type || fallback.memberType || 'general',
      companyName: profile?.company_name || meta.company_name || fallback.companyName || '',
      companyContactName: profile?.company_contact_name || meta.company_contact_name
        || fallback.companyContactName || '',
      companyPhone: profile?.company_phone || meta.company_phone || fallback.companyPhone || '',
      companyEmail: profile?.company_email || meta.company_email || fallback.companyEmail || '',
      companyWebsite: profile?.company_website || meta.company_website || fallback.companyWebsite || '',
      companyIntro: profile?.company_intro || meta.company_intro || fallback.companyIntro || '',
      producerStatus: profile?.producer_status || meta.producer_status || fallback.producerStatus || '',
      producerRejectReason: profile?.producer_reject_reason || fallback.producerRejectReason || '',
      producerReviewedAt: profile?.producer_reviewed_at || fallback.producerReviewedAt || '',
      claimedActorId: profile?.claimed_actor_id || meta.claimed_actor_id || fallback.claimedActorId || '',
      claimedActorName: profile?.claimed_actor_name || meta.claimed_actor_name || fallback.claimedActorName || '',
      actorClaimStatus: profile?.actor_claim_status || meta.actor_claim_status || fallback.actorClaimStatus || '',
      role: profile?.role || fallback.role || 'member',
      createdAt: profile?.created_at || fallback.createdAt || ''
    });
  }
  // DB 로그인/가입 성공 후: profiles를 읽어 sceneup:user에 미러링하고 데이터 동기화
  let dbLoginPromise = null;
  let dbSyncedFor = '';
  function afterDbLogin(authUser, options = {}) {
    if (!authUser) return Promise.resolve(null);
    if (isDeletedAccount(authUser.email, authUser.id)) {
      // 관리자가 삭제한 계정입니다. 프로필을 다시 만들지 않고 로그아웃시킵니다.
      purgeLocalMemberRecords(authUser.email, authUser.id);
      storage.remove('user');
      try { sessionStorage.removeItem('sceneup:user'); } catch {}
      if (dbAvailable()) dbPush(DB.signOut());
      toast('삭제된 계정입니다. 다시 이용하려면 새로 회원가입해주세요.');
      return Promise.resolve(null);
    }
    if (dbSyncedFor === authUser.id && !options.force) {
      return Promise.resolve(normalizeAccount(storage.get('accounts', {})[authUser.email] || {email: authUser.email}));
    }
    if (dbLoginPromise && dbLoginPromise.userId === authUser.id) return dbLoginPromise.promise;
    const promise = (async () => {
      let profile = await DB.fetchProfile(authUser.id);
      if (!profile) {
        // 트리거가 아직 프로필을 만들지 않았으면 메타데이터로 한 번 생성 시도
        const meta = authUser.user_metadata || {};
        const row = {
          id: authUser.id, email: authUser.email,
          name: meta.name || '', nickname: meta.nickname || '',
          birthdate: meta.birthdate || null, gender: meta.gender || '',
          phone: meta.phone || '', region: meta.region || '',
          interests: Array.isArray(meta.interests) ? meta.interests : [],
          marketing_agree: !!meta.marketing_agree,
          member_type: MEMBER_TYPES[meta.member_type] ? meta.member_type : 'general',
          company_name: meta.company_name || '', company_contact_name: meta.company_contact_name || '',
          company_phone: meta.company_phone || '', company_email: meta.company_email || '',
          company_website: meta.company_website || '', company_intro: meta.company_intro || '',
          producer_status: meta.member_type === 'producer' ? 'pending' : null,
          claimed_actor_id: meta.claimed_actor_id || null,
          claimed_actor_name: meta.claimed_actor_name || '',
          actor_claim_status: meta.actor_claim_status || null,
          role: isAdminEmail(authUser.email) ? 'admin' : 'member'
        };
        profile = await DB.upsertProfile(row);
        if (!profile) {
          // 제작사 컬럼(schema-producer.sql) 실행 전이면 기본 컬럼만으로 다시 시도합니다.
          const basicRow = {...row};
          ['member_type','company_name','company_contact_name','company_phone',
            'company_email','company_website','company_intro','producer_status',
            'claimed_actor_id','claimed_actor_name','actor_claim_status'].forEach(k => delete basicRow[k]);
          profile = await DB.upsertProfile(basicRow);
        }
        if (!profile && row.role === 'admin') profile = await DB.upsertProfile({...row, role: 'member'});
      } else if (authUser.user_metadata?.member_type
          && profile.member_type !== authUser.user_metadata.member_type) {
        // 가입 트리거가 만든 프로필에 회원 유형·제작사 정보를 채웁니다.
        const meta = authUser.user_metadata;
        dbPush(DB.updateProfile(authUser.id, {
          member_type: meta.member_type, company_name: meta.company_name || '',
          company_contact_name: meta.company_contact_name || '',
          company_phone: meta.company_phone || '', company_email: meta.company_email || '',
          company_website: meta.company_website || '', company_intro: meta.company_intro || ''
        }));
      }
      const accounts = storage.get('accounts', {});
      const account = accountFromProfile(profile, authUser, accounts[authUser.email] || options.fallback || {});
      accounts[account.email] = {...account, passwordHash: accounts[account.email]?.passwordHash || ''};
      storage.set('accounts', accounts);
      const remember = options.remember ?? autoLoginEnabled();
      setUser(sessionFromAccount(account), remember);
      await syncWithDB();
      dbSyncedFor = authUser.id;
      return account;
    })();
    dbLoginPromise = {userId: authUser.id, promise};
    promise.finally(() => { if (dbLoginPromise?.promise === promise) dbLoginPromise = null; });
    return promise;
  }
  // 로그인 실패 반복 제한: 같은 이메일로 5회 실패하면 이 브라우저에서 5분간 잠급니다.
  const LOGIN_FAIL_LIMIT = 5, LOGIN_LOCK_MS = 5 * 60 * 1000;
  function loginLockRemaining(email) {
    const rec = storage.get('loginFails', {})[email];
    if (!rec || rec.count < LOGIN_FAIL_LIMIT) return 0;
    return Math.max(0, rec.lockedUntil - Date.now());
  }
  function recordLoginFail(email) {
    const all = storage.get('loginFails', {});
    const rec = all[email] || {count: 0, lockedUntil: 0};
    rec.count += 1;
    if (rec.count >= LOGIN_FAIL_LIMIT) rec.lockedUntil = Date.now() + LOGIN_LOCK_MS;
    all[email] = rec; storage.set('loginFails', all);
    return rec;
  }
  function clearLoginFails(email) {
    const all = storage.get('loginFails', {});
    if (all[email]) { delete all[email]; storage.set('loginFails', all); }
  }

  // ---------- 이메일 인증 ----------
  // Supabase Auth의 Confirm email이 켜져 있으면 가입 직후 세션이 생기지 않고
  // 인증 메일이 발송됩니다. 인증 링크를 누른 뒤 로그인할 수 있습니다.
  const emailRedirectUrl = () => {
    try {
      if (/^https?:$/.test(location.protocol)) return `${location.origin}${location.pathname}`;
    } catch {}
    return undefined;
  };
  let resendCooldownUntil = 0;
  async function resendVerificationEmail(email) {
    if (!dbAvailable() || !DB.client) return {ok:false, message:'서버 연결 후 다시 시도해주세요.'};
    try {
      if (DB.resendVerification) return await DB.resendVerification(email, emailRedirectUrl());
      const res = await DB.client.auth.resend({
        type: 'signup', email, options: {emailRedirectTo: emailRedirectUrl()}
      });
      if (res.error) return {ok:false, message: res.error.message || '재발송에 실패했습니다.'};
      return {ok:true};
    } catch (e) { return {ok:false, message: e?.message || '재발송에 실패했습니다.'}; }
  }
  function openEmailVerifyPending(email) {
    let overlay = $('#emailVerifyOverlay');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'emailVerifyOverlay';
      overlay.className = 'overlay email-verify-overlay';
      overlay.setAttribute('role', 'dialog');
      overlay.setAttribute('aria-modal', 'true');
      overlay.setAttribute('aria-label', '이메일 인증 안내');
      document.body.appendChild(overlay);
    }
    overlay.innerHTML = `<div class="modal-card email-verify-card">
      <span class="complete-icon" aria-hidden="true">✉</span>
      <p class="eyebrow">Verify your email</p>
      <h2>인증 메일을 보냈어요</h2>
      <p class="complete-copy"><strong>${esc(email)}</strong> 로 인증 메일을 보냈습니다.<br>
        메일 속 인증 링크를 누르면 가입이 완료되고 로그인할 수 있어요.<br>
        메일이 안 보이면 스팸 메일함도 확인해주세요.</p>
      <p class="form-error" id="emailVerifyError" role="alert"></p>
      <div class="complete-actions">
        <button class="btn btn-purple" type="button" id="emailVerifyResendBtn">인증 메일 다시 받기</button>
        <button class="btn btn-ghost" type="button" id="emailVerifyLoginBtn">로그인하러 가기</button>
        <button class="btn btn-ghost" type="button" id="emailVerifyCloseBtn">닫기</button>
      </div>
    </div>`;
    overlay.classList.add('open');
    document.body.style.overflow = 'hidden';
    const close = () => {
      overlay.classList.remove('open');
      if (!$$('.overlay.open').length) document.body.style.overflow = '';
    };
    $('#emailVerifyCloseBtn', overlay).addEventListener('click', close);
    $('#emailVerifyLoginBtn', overlay).addEventListener('click', () => {
      close(); openAuth('login');
      const input = $('#authEmail'); if (input) input.value = email;
    });
    const resendBtn = $('#emailVerifyResendBtn', overlay);
    const tickCooldown = () => {
      const left = Math.ceil((resendCooldownUntil - Date.now()) / 1000);
      if (left > 0) {
        resendBtn.disabled = true;
        resendBtn.textContent = `인증 메일 다시 받기 (${left}초 후)`;
        setTimeout(tickCooldown, 1000);
      } else {
        resendBtn.disabled = false;
        resendBtn.textContent = '인증 메일 다시 받기';
      }
    };
    tickCooldown();
    resendBtn.addEventListener('click', async () => {
      if (Date.now() < resendCooldownUntil) return;
      resendBtn.disabled = true; resendBtn.textContent = '보내는 중…';
      const result = await resendVerificationEmail(email);
      const err = $('#emailVerifyError', overlay);
      if (result.ok) {
        err.textContent = '';
        resendCooldownUntil = Date.now() + 60 * 1000;
        toast('인증 메일을 다시 보냈습니다. 메일함을 확인해주세요.');
      } else {
        err.textContent = /rate|too many|seconds/i.test(result.message || '')
          ? '잠시 후 다시 시도해주세요. 인증 메일은 짧은 시간에 여러 번 보낼 수 없어요.'
          : '인증 메일 재발송에 실패했습니다. 이메일 주소를 확인하고 다시 시도해주세요.';
        resendCooldownUntil = Date.now() + 10 * 1000;
      }
      tickCooldown();
    });
  }

  let signupClaimCheckDoneFor = '';
  async function handleAuth(e) {
    e.preventDefault();
    bindAuthExtras();
    const accounts = storage.get('accounts', {});
    const submitBtn = $('#authSubmit');
    const setBusy = busy => { if (submitBtn) submitBtn.disabled = busy; };
    if (authMode === 'signup') {
      if (signupStep === 1) {
        if (validateSignupStep1()) setSignupStep(2);
        return;
      }
      const step1 = validateSignupStep1();
      if (!step1) { setSignupStep(1); return; }
      const step2 = validateSignupStep2();
      if (!step2) return;
      // 이메일 인증 전이라도 가입 정보로 기존 배우 후보가 있으면 본인 확인 창을 먼저 띄웁니다.
      const claimInfo = {name: step1.name, birthdate: step2.birthdate, gender: step2.gender,
        region: step2.region, memberType: step2.memberType, email: step1.email};
      const claimKey = `${step1.email}|${step1.name}|${step2.birthdate}`;
      if (signupClaimCheckDoneFor !== claimKey) {
        signupClaimCheckDoneFor = claimKey;
        const asked = maybeOpenActorClaimPickerBeforeSignup(claimInfo, () => {
          const form = $('#authForm');
          if (form?.requestSubmit) form.requestSubmit();
          else if (form) form.dispatchEvent(new Event('submit', {bubbles:true, cancelable:true}));
        });
        if (asked) return;
      }
      if (dbAvailable()) {
        const prevAutoLogin = storage.get('autoLogin', null);
        applyAutoLoginChoice(false);
        setBusy(true);
        const result = await DB.signUp(step1.email, step1.password, {
          name: step1.name, nickname: step1.nickname,
          birthdate: step2.birthdate, gender: step2.gender, phone: step2.phone,
          region: step2.region, interests: step2.interestTypes,
          interest_types: step2.interestTypes,
          member_type: step2.memberType,
          company_name: step2.companyName,
          company_contact_name: step2.companyContactName,
          company_phone: step2.companyPhone,
          company_email: step2.companyEmail,
          company_website: step2.companyWebsite,
          company_intro: step2.companyIntro,
          producer_status: step2.producerStatus,
          marketing_agree: step2.marketingConsent,
          marketingConsent: step2.marketingConsent
        }, {emailRedirectTo: emailRedirectUrl()});
        setBusy(false);
        if (!result.error) {
          initializeNewMemberRecords(step1.email);
          if (!result.session) {
            // 이메일 인증이 켜져 있어 세션이 생기지 않은 경우:
            // 인증 메일의 링크를 누른 뒤 로그인할 수 있습니다.
            closeOverlays();
            openEmailVerifyPending(step1.email);
            return;
          }
          const account = await afterDbLogin(result.user, {
            remember: false,
            fallback: {name: step1.name, nickname: step1.nickname, email: step1.email,
              birthdate: step2.birthdate, gender: step2.gender, phone: step2.phone,
              region: step2.region, interestTypes: step2.interestTypes,
              memberType: step2.memberType, companyName: step2.companyName,
              companyContactName: step2.companyContactName, companyPhone: step2.companyPhone,
              companyEmail: step2.companyEmail, companyWebsite: step2.companyWebsite,
              companyIntro: step2.companyIntro, producerStatus: step2.producerStatus,
              marketingConsent: step2.marketingConsent}
          });
          toast(`${account?.nickname || step1.nickname}님, 씬업에 오신 것을 환영합니다.`);
          closeOverlays(); refreshDynamic(); rerenderAfterSync();
          ensureWelcomeNotification(account || {nickname: step1.nickname, memberType: step2.memberType});
          const signupAction = pendingAuthAction; pendingAuthAction = null;
          maybeOpenActorClaimPicker(
            {name: step1.name, birthdate: step2.birthdate, gender: step2.gender,
             region: step2.region, memberType: step2.memberType},
            () => openTastePicker({ signupStep:true,
              onDone: () => { if (signupAction) signupAction(); } }));
          if (page === 'edit-account') renderEditAccount();
          return;
        }
        if (!result.offline) {
          if (prevAutoLogin === null) storage.remove('autoLogin'); else storage.set('autoLogin', prevAutoLogin);
          const msg = String(result.error?.message || '');
          if (/already|registered|exists/i.test(msg)) {
            setSignupStep(1);
            setFieldError('signupEmail', '이미 가입된 이메일입니다. 로그인해주세요.');
          } else if (/password/i.test(msg)) {
            setSignupStep(1);
            setFieldError('signupPassword', '비밀번호 조건을 확인해주세요. (8자 이상, 영문+숫자)');
          } else {
            toast('회원가입에 실패했습니다. 잠시 후 다시 시도해주세요.');
          }
          return;
        }
        toast('서버 연결이 불안정해 이 기기에서만 가입됩니다.');
        // 오프라인이면 아래 로컬 가입으로 폴백
      }
      if (accounts[step1.email]) { setSignupStep(1); setFieldError('signupEmail', '이미 가입된 이메일입니다. 로그인해주세요.'); return; }
      const now = new Date().toISOString();
      const account = normalizeAccount({
        name:step1.name, nickname:step1.nickname, email:step1.email,
        passwordHash: await hashLocalPassword(step1.password),
        birthdate:step2.birthdate, gender:step2.gender, phone:step2.phone, region:step2.region,
        interestTypes:step2.interestTypes, interests:[], avatar:'', role:isAdminEmail(step1.email) ? 'admin' : 'member',
        memberType:step2.memberType, companyName:step2.companyName,
        companyContactName:step2.companyContactName, companyPhone:step2.companyPhone,
        companyEmail:step2.companyEmail, companyWebsite:step2.companyWebsite,
        companyIntro:step2.companyIntro, producerStatus:step2.producerStatus,
        notifications:{shows:true, actors:true, marketing:step2.marketingConsent},
        marketingConsent:step2.marketingConsent,
        termsAgreedAt:now, privacyAgreedAt:now, guardianConsent:step2.guardianConsent,
        createdAt:now
      });
      accounts[step1.email] = account; storage.set('accounts', accounts);
      initializeNewMemberRecords(step1.email);
      setUser(sessionFromAccount(account), false);
      sendNotification({title:'회원가입을 환영합니다', body:`${account.nickname}님, 씬업에 오신 것을 환영합니다. 좋아하는 공연과 배우를 골라 맞춤 추천을 받아보세요.`, targetType:'member', targetId:step1.email, link:'mypage.html'});
      toast(`${account.nickname}님, 씬업에 오신 것을 환영합니다.`);
      closeOverlays(); refreshDynamic();
      const signupAction = pendingAuthAction; pendingAuthAction = null;
      maybeOpenActorClaimPicker(
        {name: step1.name, birthdate: step2.birthdate, gender: step2.gender,
         region: step2.region, memberType: step2.memberType},
        () => openTastePicker({ signupStep:true,
          onDone: () => { if (signupAction) signupAction(); } }));
      if (page === 'edit-account') renderEditAccount();
      return;
    }
    clearAuthErrors();
    const email = $('#authEmail').value.trim().toLowerCase();
    const password = $('#authPassword').value;
    let ok = true;
    ok = setFieldError('authEmail', !email ? '이메일을 입력해주세요.' : !validEmail(email) ? '이메일 형식을 확인해주세요.' : '') && ok;
    ok = setFieldError('authPassword', password ? '' : '비밀번호를 입력해주세요.') && ok;
    if (!ok) return;
    const lockMs = loginLockRemaining(email);
    if (lockMs > 0) {
      setFieldError('authPassword', `로그인 시도가 많아 잠시 잠겼습니다. ${Math.ceil(lockMs / 60000)}분 후 다시 시도해주세요.`);
      return;
    }
    if (dbAvailable()) {
      const prevAutoLogin = storage.get('autoLogin', null);
      applyAutoLoginChoice($('#rememberMe').checked);
      setBusy(true);
      const result = await DB.signIn(email, password);
      setBusy(false);
      if (!result.error && result.user) {
        clearLoginFails(email);
        const account = await afterDbLogin(result.user, {remember: $('#rememberMe').checked});
        toast(`${displayNameOf(account || {email})}님, 로그인되었습니다.`);
        closeOverlays(); refreshDynamic(); rerenderAfterSync();
        checkUnreadNotificationBanner();
        const action = pendingAuthAction; pendingAuthAction = null;
        if (action) setTimeout(action, 0);
        checkActorClaimAfterLogin();
        if (page === 'edit-account') renderEditAccount();
        return;
      }
      if (!result.offline) {
        if (prevAutoLogin === null) storage.remove('autoLogin'); else storage.set('autoLogin', prevAutoLogin);
        const msg = String(result.error?.message || '');
        if (/confirm/i.test(msg)) {
          setFieldError('authEmail', '이메일 인증 후 로그인해주세요. 인증 메일을 확인하세요.');
          closeOverlays();
          openEmailVerifyPending(email);
        } else {
          const rec = recordLoginFail(email);
          setFieldError('authPassword', rec.count >= LOGIN_FAIL_LIMIT
            ? '로그인 시도가 많아 5분간 잠겼습니다. 잠시 후 다시 시도해주세요.'
            : `이메일 또는 비밀번호가 일치하지 않습니다. (${rec.count}/${LOGIN_FAIL_LIMIT}회)`);
        }
        return;
      }
      toast('서버 연결이 불안정해 이 기기의 계정으로 로그인합니다.');
      // 오프라인이면 아래 로컬 로그인으로 폴백
    }
    const account = accounts[email];
    if (!account && isDeletedAccount(email)) {
      setFieldError('authEmail', '삭제된 계정입니다. 다시 이용하려면 새로 회원가입해주세요.');
      return;
    }
    if (account && !await verifyLocalPassword(account, password)) {
      const rec = recordLoginFail(email);
      setFieldError('authPassword', rec.count >= LOGIN_FAIL_LIMIT
        ? '로그인 시도가 많아 5분간 잠겼습니다. 잠시 후 다시 시도해주세요.'
        : `비밀번호가 일치하지 않습니다. (${rec.count}/${LOGIN_FAIL_LIMIT}회)`);
      return;
    }
    clearLoginFails(email);
    const name = account ? displayNameOf(account) : email.split('@')[0];
    const isNewLocalAccount = !account;
    if (!account) {
      accounts[email] = normalizeAccount({name, nickname:name, email,
        passwordHash: await hashLocalPassword(password),
        role:isAdminEmail(email) ? 'admin' : 'member', createdAt:new Date().toISOString()});
      storage.set('accounts',accounts);
      initializeNewMemberRecords(email);
    } else if (account.password && !account.passwordHash) {
      accounts[email] = {...normalizeAccount(account),
        passwordHash: await hashLocalPassword(password)};
      storage.set('accounts',accounts);
    }
    setUser(sessionFromAccount(accounts[email]), $('#rememberMe').checked);
    toast(`${name}님, 로그인되었습니다.`);
    closeOverlays(); refreshDynamic();
    if (isNewLocalAccount) ensureWelcomeNotification(accounts[email]);
    else checkUnreadNotificationBanner();
    const action = pendingAuthAction; pendingAuthAction = null;
    if (action) setTimeout(action, 0);
    checkActorClaimAfterLogin();
    if (page === 'edit-account') renderEditAccount();
  }
  function setUser(user, remember) {
    applyAutoLoginChoice(remember);
    if (remember) { storage.set('user', user); try{sessionStorage.removeItem('sceneup:user');}catch{} }
    else { storage.remove('user'); try{sessionStorage.setItem('sceneup:user', JSON.stringify(user));}catch{} }
  }
  function logout() {
    storage.remove('user');
    storage.set('autoLogin', false);
    try{sessionStorage.removeItem('sceneup:user'); sessionStorage.removeItem('sceneup:sessionAlive');}catch{}
    personalByOwner(); // 비회원 상태로 전환하며 guest·전역 잔여 개인 기록을 정리합니다.
    dbSyncedFor = '';
    if (dbAvailable()) dbPush(DB.signOut());
    toast('로그아웃되었습니다.'); refreshDynamic(); rerenderAfterSync();
  }
  // 브라우저 기본 confirm()은 인앱 웹뷰 등에서 뜨지 않고 바로 통과될 수 있어,
  // 화면 안에 직접 확인 창을 띄웁니다. [로그아웃] 버튼을 눌러야만 로그아웃됩니다.
  function confirmLogout() {
    if (!getUser()) return;
    let overlay = $('#logoutConfirmOverlay');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'logoutConfirmOverlay';
      overlay.className = 'overlay logout-confirm-overlay';
      overlay.setAttribute('role', 'alertdialog');
      overlay.setAttribute('aria-modal', 'true');
      overlay.setAttribute('aria-label', '로그아웃 확인');
      document.body.appendChild(overlay);
      overlay.addEventListener('click', e => { if (e.target === overlay) closeLogoutConfirm(); });
    }
    overlay.innerHTML = `<div class="modal-card logout-confirm-card">
      <p class="eyebrow">scene up</p>
      <h2>${esc(i18nTranslateText('로그아웃하시나요?'))}</h2>
      <div class="logout-confirm-actions">
        <button class="btn btn-ghost" type="button" id="logoutCancelBtn">${esc(i18nTranslateText('취소'))}</button>
        <button class="btn btn-purple" type="button" id="logoutConfirmBtn">${esc(i18nTranslateText('로그아웃'))}</button>
      </div>
    </div>`;
    overlay.classList.add('open');
    document.body.style.overflow = 'hidden';
    $('#logoutCancelBtn').addEventListener('click', closeLogoutConfirm);
    $('#logoutConfirmBtn').addEventListener('click', () => {
      closeLogoutConfirm();
      logout();
    });
    // 실수로 Enter를 눌러 로그아웃되지 않도록 취소 버튼에 먼저 포커스를 둡니다.
    setTimeout(() => $('#logoutCancelBtn')?.focus(), 50);
  }
  function closeLogoutConfirm() {
    $('#logoutConfirmOverlay')?.classList.remove('open');
    if (!$$('.overlay.open').length) document.body.style.overflow = '';
  }

  // 최근 검색어는 회원별로 나눠 저장합니다. 비로그인은 이 브라우저(guest) 기준입니다.
  function recentSearchOwnerKey() {
    const user = getUser();
    return user?.email ? `member:${String(user.email).trim().toLowerCase()}` : 'guest';
  }
  function recentSearchesByOwner() {
    const byOwner = storage.get('recentSearchesByOwner', null);
    if (byOwner && typeof byOwner === 'object') return byOwner;
    // 예전 공용 최근 검색어는 비로그인(guest) 기록으로 옮깁니다.
    const legacy = storage.get('recentSearches', []);
    const migrated = {guest: Array.isArray(legacy) ? legacy : []};
    storage.set('recentSearchesByOwner', migrated);
    return migrated;
  }
  function myRecentSearches() {
    const list = recentSearchesByOwner()[recentSearchOwnerKey()];
    return Array.isArray(list) ? list : [];
  }
  function saveRecentSearch(keyword) {
    const word = String(keyword || '').trim();
    if (!word) return;
    const byOwner = recentSearchesByOwner();
    const owner = recentSearchOwnerKey();
    byOwner[owner] = [word, ...(byOwner[owner] || []).filter(x => x !== word)].slice(0, 8);
    storage.set('recentSearchesByOwner', byOwner);
  }
  function removeRecentSearch(keyword) {
    const byOwner = recentSearchesByOwner();
    const owner = recentSearchOwnerKey();
    byOwner[owner] = (byOwner[owner] || []).filter(x => x !== keyword);
    storage.set('recentSearchesByOwner', byOwner);
  }
  let popularKeywordTimer = null;
  let popularKeywordIndex = 0;
  function renderSearchKeywords() {
    const recent = myRecentSearches();
    const popular = ['오페라의 유령','모차르트!','어벤져스: 둠스데이','듄: 파트 3','조승우','옥주현'];
    $('#recentKeywords').innerHTML = recent.length
      ? recent.map(k => `<span class="recent-keyword-item"><button type="button" data-keyword="${esc(k)}">${esc(k)}</button><button type="button" class="recent-keyword-remove" data-remove-keyword="${esc(k)}" aria-label="최근 검색어 삭제">×</button></span>`).join('')
      : '<p class="muted" style="margin:0">최근 검색어가 없습니다.</p>';
    // 인기 검색어는 목록으로 길게 늘어놓지 않고 한 개씩만 보여줍니다.
    // 현재 검색어가 왼쪽으로 밀려 나가고 다음 검색어가 오른쪽에서 들어오도록,
    // 트랙에는 순위 순서대로 배치하고 양 끝에 복제 슬라이드를 둬 끊김 없이 순환시킵니다.
    const popularItems = popular.map((k, i) => ({ keyword: k, rank: i + 1 }));
    const slides = [popularItems[popularItems.length - 1], ...popularItems, popularItems[0]];
    $('#popularKeywords').innerHTML = `<div class="popular-slider" aria-label="인기 검색어 슬라이드">
      <div class="popular-track" id="popularKeywordTrack" style="transform:translateX(-100%)">${slides.map((item, i) =>
        `<button type="button" class="popular-slide" data-keyword="${esc(item.keyword)}" ${i === 0 || i === slides.length - 1 ? 'aria-hidden="true" tabindex="-1"' : ''}><span class="popular-rank">${item.rank}</span><span class="popular-keyword">${esc(item.keyword)}</span></button>`).join('')}
      </div>
      <span class="popular-slider-controls">
        <button type="button" id="popularPrevBtn" aria-label="이전 인기 검색어">‹</button>
        <button type="button" id="popularNextBtn" aria-label="다음 인기 검색어">›</button>
      </span>
    </div>`;
    $$('[data-keyword]').forEach(btn => btn.addEventListener('click', () => {
      $('#searchInput').value = btn.dataset.keyword;
      runSearch(btn.dataset.keyword, true);
    }));
    $$('[data-remove-keyword]').forEach(btn => btn.addEventListener('click', e => {
      e.stopPropagation();
      removeRecentSearch(btn.dataset.removeKeyword);
      renderSearchKeywords();
    }));
    startPopularKeywordSlider(popular.length);
  }
  function startPopularKeywordSlider(count) {
    const track = $('#popularKeywordTrack');
    if (!track || !count) return;
    clearInterval(popularKeywordTimer);
    // 트랙 순서: [6위 복제, 1위, 2위, …, 6위, 1위 복제] (count=6 기준)
    // 1위에서 시작해 인덱스를 늘리면 트랙이 왼쪽으로 움직이며 다음 순위가 들어옵니다.
    popularKeywordIndex = 1;
    let snapTimer = null;
    const place = (index, animate) => {
      track.style.transition = animate ? 'transform .55s cubic-bezier(.22,1,.36,1)' : 'none';
      track.style.transform = `translate3d(-${index * 100}%,0,0)`;
    };
    place(popularKeywordIndex, false);
    const go = next => {
      clearTimeout(snapTimer);
      popularKeywordIndex = next;
      place(popularKeywordIndex, true);
      if (popularKeywordIndex <= 0 || popularKeywordIndex >= count + 1) {
        snapTimer = setTimeout(() => {
          popularKeywordIndex = popularKeywordIndex <= 0 ? count : 1;
          place(popularKeywordIndex, false);
        }, 580);
      }
    };
    const step = dir => {
      // 복제 슬라이드에 머문 상태에서 또 넘기면 실제 위치로 먼저 되돌립니다.
      if (popularKeywordIndex <= 0) { popularKeywordIndex = count; place(popularKeywordIndex, false); }
      if (popularKeywordIndex >= count + 1) { popularKeywordIndex = 1; place(popularKeywordIndex, false); }
      go(popularKeywordIndex + (dir > 0 ? 1 : -1));
    };
    $('#popularNextBtn')?.addEventListener('click', () => step(1));
    $('#popularPrevBtn')?.addEventListener('click', () => step(-1));
    let paused = false;
    const slider = track.closest('.popular-slider');
    slider?.addEventListener('mouseenter', () => { paused = true; });
    slider?.addEventListener('mouseleave', () => { paused = false; });
    slider?.addEventListener('focusin', () => { paused = true; });
    slider?.addEventListener('focusout', () => { paused = false; });
    // 모바일에서는 왼쪽으로 밀면 다음 검색어, 오른쪽으로 밀면 이전 검색어로 넘어갑니다.
    let swipeStartX = null;
    let swipeMoved = false;
    slider?.addEventListener('pointerdown', e => { swipeStartX = e.clientX; swipeMoved = false; });
    slider?.addEventListener('pointermove', e => {
      if (swipeStartX === null) return;
      const dx = e.clientX - swipeStartX;
      if (Math.abs(dx) < 6) return;
      swipeMoved = true;
      track.style.transition = 'none';
      track.style.transform = `translate3d(calc(-${popularKeywordIndex * 100}% + ${dx}px),0,0)`;
    });
    slider?.addEventListener('pointerup', e => {
      if (swipeStartX === null) return;
      const dx = e.clientX - swipeStartX;
      swipeStartX = null;
      if (Math.abs(dx) < 40) { if (swipeMoved) place(popularKeywordIndex, true); return; }
      swipeMoved = true;
      step(dx < 0 ? 1 : -1);
    });
    slider?.addEventListener('pointercancel', () => {
      if (swipeStartX !== null && swipeMoved) place(popularKeywordIndex, true);
      swipeStartX = null;
    });
    slider?.addEventListener('click', e => {
      if (!swipeMoved) return;
      swipeMoved = false;
      e.preventDefault();
      e.stopPropagation();
    }, true);
    const reduced = window.matchMedia
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;
    popularKeywordTimer = setInterval(() => {
      if (!paused && $('#searchOverlay')?.classList.contains('open')) step(1);
    }, 2200);
  }
  function runSearch(query, save=false) {
    const q = query.trim().toLowerCase(); const box = $('#searchResults');
    if (!q) { box.innerHTML=''; return; }
    if (save) {
      saveRecentSearch(query);
      renderSearchKeywords();
    }
    const shows = [...DATA.shows, ...MOVIES].filter(s=>[s.title,s.subtitle||'',s.venue||'',s.type,genreById(s.genre).name,...workSubGenres(s).map(g=>g.name),s.genreLabel||'',s.director||'',...(s.cast||[])].join(' ').toLowerCase().includes(q));
    const actors = allActors().filter(a=>[a.name,a.role,actorTypeLabel(a),a.school,a.department,...(a.works||[]).map(w=>w[1])].join(' ').toLowerCase().includes(q));
    box.innerHTML = [
      ...shows.map(s=>`<button class="result-item" data-result-show="${esc(s.id)}"><span class="result-left">${s.poster?`<img class="r-poster" src="${esc(s.poster)}" alt="">`:''}<span><strong>${esc(s.title)}</strong><span class="r-sub">${esc(s.type)} · ${esc(s.genreLabel || genreById(s.genre).name)} · ${esc(s.venue||'')}</span></span></span><span class="r-sub">${esc(s.date||'')}</span></button>`),
      ...actors.map(a=>`<button class="result-item" data-result-actor="${esc(a.id)}"><span class="result-left"><img class="r-thumb" src="${esc(a.image)}" alt=""><span><strong>${esc(a.name)} ${studentBadgeHTML(a)}</strong><span class="r-sub">${studentInfoText(a) ? esc(studentInfoText(a)) + ' · ' : ''}${esc(a.role)}</span></span></span><span class="r-sub">Actors →</span></button>`)
    ].join('') || '<div class="empty">검색 결과가 없습니다. 다른 키워드로 검색해보세요.</div>';
    $$('[data-result-show]',box).forEach(btn=>btn.addEventListener('click',()=>{closeOverlays();openShow(btn.dataset.resultShow);}));
    $$('[data-result-actor]',box).forEach(btn=>btn.addEventListener('click',()=>{closeOverlays();if(page==='actors')openActorDetail(btn.dataset.resultActor);else location.href=`actors.html#${btn.dataset.resultActor}`;}));
  }
  const SHOW_INFO = window.SCENEUP_SHOW_INFO || {};
  const GRADE_COLORS = ['#f43f5e','#a855f7','#3b82f6','#22c55e','#eab308','#f97316','#06b6d4','#ec4899'];
  function seatDiagram(prices) {
    const grades = (prices && prices.length) ? prices : [{grade:'전석', price:0}];
    const rowsFor = (color, rows, cols) => Array.from({length:rows},(_,r)=>
      `<div class="seat-row">${Array.from({length:cols},(_,c)=>
        `<span class="seat-dot" style="background:${color};opacity:${0.55+0.45*((r+c)%3)/2}"></span>`).join('')}</div>`).join('');
    const zones = grades.map((g,i)=>{
      const rows = i===0?3:(i===grades.length-1?4:3);
      const cols = 14 + i*2;
      return `<div class="seat-zone">${rowsFor(GRADE_COLORS[i%GRADE_COLORS.length], rows, cols)}</div>`;
    }).join('');
    const legend = grades.map((g,i)=>
      `<span class="seat-legend-item"><span class="seat-swatch" style="background:${GRADE_COLORS[i%GRADE_COLORS.length]}"></span>${esc(g.grade)}${g.price?` · ${money(g.price)}`:''}</span>`).join('');
    return `<div class="seat-map" aria-label="좌석 배치도 예시">
      <div class="seat-stage">STAGE · 무대</div>${zones}
      <div class="seat-legend">${legend}</div>
      <p class="seat-note">위 배치도는 좌석등급 구성을 보여주는 예시 도식입니다. 실제 좌석 위치와 회차별 잔여석은 예매처에서 실시간으로 확인하세요.</p>
    </div>`;
  }
  function castingHTML(list, work) {
    if (!list || !list.length) return '';
    return `<div class="cast-grid">${list.map(c=>{
      const actor = allActors().find(a=>a.name===c.name);
      const inner = `${actor?`<img src="${esc(actor.image)}" alt="${esc(c.name)}" loading="lazy">`:`<span class="cast-initial">${esc((c.name||'?').slice(0,1))}</span>`}
        <span class="cast-name">${esc(c.name)} ${actor?studentBadgeHTML(actor):''}</span>${c.role?`<span class="cast-role">${esc(c.role)} 역</span>`:''}`;
      // DB에 없는 캐스팅 배우도 죽은 클릭이 없도록 기본 프로필 화면으로 연결합니다.
      return actor
        ? `<button class="cast-card" type="button" data-open-actor="${esc(actor.id)}" aria-label="${esc(c.name)} 배우 상세 보기">${inner}</button>`
        : `<button class="cast-card" type="button" data-open-cast="${esc(c.name)}" data-cast-role="${esc(c.role || '')}" data-cast-work="${esc(work?.id || '')}" aria-label="${esc(c.name)} 배우 상세 보기">${inner}</button>`;
    }).join('')}</div>`;
  }
  // 배우 DB에 아직 없는 캐스팅 배우의 기본 프로필 화면
  function openCastProfile(name, role, workId) {
    const actor = allActors().find(a => a.name === name);
    if (actor) { openActorDetail(actor.id); return; }
    const works = [...DATA.shows, ...MOVIES].filter(w => castingNames(w).includes(name));
    const mainWork = workById(workId) || works[0];
    const roleOf = w => {
      const extra = SHOW_INFO[w.id] || {};
      const found = (extra.casting || []).find(c => c.name === name);
      return found?.role || (w.id === workId ? role : '');
    };
    const otherCast = mainWork
      ? ((SHOW_INFO[mainWork.id]?.casting?.length ? SHOW_INFO[mainWork.id].casting : (mainWork.cast || []).map(n => ({name:n})))
          .filter(c => c.name !== name))
      : [];
    $('#actorOverlay').innerHTML = `<article class="detail-page actor-detail-page">
      <div class="detail-topbar">
        <button class="detail-back" data-close-overlay aria-label="뒤로가기">← 뒤로</button>
        <strong class="detail-topbar-title">${esc(name)}</strong>
        <span class="detail-topbar-actions"></span>
      </div>
      <div class="detail-wrap actor-detail-wrap">
        <div class="actor-card">
          <div class="actor-photo cast-profile-photo"><span class="cast-profile-initial">${esc((name || '?').slice(0,1))}</span>
            <div class="photo-name"><p>${role ? esc(role) + ' 역' : '배우'}</p><h2>${esc(name)}</h2></div>
          </div>
          <div class="actor-info">
            <p class="eyebrow">Profile</p>
            <p class="desc">${mainWork ? `${esc(mainWork.title)}${role ? `에서 ${esc(role)} 역으로 ` : '에 '}출연 중인 배우입니다. ` : ''}상세 프로필 정보는 준비 중이에요. 씬업 배우 DB에 등록되면 출생·소속사·대표작 정보가 이곳에 표시됩니다.</p>
            <dl class="info-table">
              ${role ? `<div><dt>배역</dt><dd>${esc(role)} 역</dd></div>` : ''}
              ${mainWork ? `<div><dt>출연 작품</dt><dd>${esc(mainWork.title)}${mainWork.venue ? ` · ${esc(mainWork.venue)}` : ''}</dd></div>` : ''}
              <div><dt>프로필</dt><dd>정보 준비 중</dd></div>
            </dl>
            <div class="actor-actions">
              <button class="btn btn-purple" data-donate-cast="${esc(name)}">♡ 후원하기</button>
              <a class="btn btn-ghost" href="register.html">배우 등록 신청하기</a>
              <a class="btn btn-ghost" href="actors.html">배우 목록 보기</a>
            </div>
          </div>
        </div>
        ${actorGalleryHTML({name, works: works.map(w => [workYear(w), w.title, roleOf(w)])})}
        ${works.length ? `<div class="works"><h3>출연 작품</h3><p class="sub">씬업에 등록된 작품 중 ${esc(name)} 배우가 캐스팅된 작품입니다.</p>
          <div class="works-list">${works.map(w => `<button class="work-item work-item-link" type="button" data-open-work="${esc(w.id)}"><span class="year">${esc(workYear(w) || '')}</span><span><span class="title">${esc(w.title)}</span><span class="part">${roleOf(w) ? esc(roleOf(w)) + ' 역 · ' : ''}${esc(w.venue || '')}</span></span></button>`).join('')}</div></div>` : ''}
        ${otherCast.length ? detailSection('같은 작품 다른 캐스팅', castingHTML(otherCast, mainWork)) : ''}
      </div>
    </article>`;
    $$('.overlay').forEach(o => { if (o.id !== 'actorOverlay') o.classList.remove('open'); });
    openOverlay('#actorOverlay');
    $('#actorOverlay').scrollTop = 0;
    $$('[data-close-overlay]', $('#actorOverlay')).forEach(btn => btn.addEventListener('click', () => closeOneOverlay($('#actorOverlay'))));
    bindDetailLinks($('#actorOverlay'));
    bindActorGallery({name, works: works.map(w => [workYear(w), w.title, roleOf(w)])}, $('#actorOverlay'));
    $$('[data-donate-cast]', $('#actorOverlay')).forEach(btn =>
      btn.addEventListener('click', () => openDonationModal('cast:' + btn.dataset.donateCast)));
  }
  function detailSection(title, body) {
    return body ? `<section class="detail-section"><h3>${title}</h3>${body}</section>` : '';
  }
  function infoGrid(rows) {
    // 값은 제작사·회원 입력이 섞이므로 여기서 이스케이프합니다. 호출부는 원문을 넘깁니다.
    const items = rows.filter(([,v])=>v);
    return items.length ? `<div class="detail-info">${items.map(([k,v])=>`<div><span>${esc(k)}</span>${esc(v)}</div>`).join('')}</div>` : '';
  }
  function venueSectionHTML(show, extra) {
    const venue = show.venue || '';
    const address = extra.venueAddress || '';
    if (!venue && !address) return '';
    const query = [venue, address].filter(Boolean).join(' ');
    const mapUrl = `https://map.naver.com/p/search/${encodeURIComponent(query)}`;
    return `<div class="venue-grid${address ? '' : ' venue-grid-no-address'}">
      ${venue ? `<div class="venue-box"><span>공연장</span><span data-no-i18n>${esc(venue)}</span></div>` : ''}
      ${address ? `<div class="venue-box"><span>주소</span><span data-no-i18n>${esc(address)}</span></div>` : ''}
      <a class="venue-box venue-map-btn" href="${esc(mapUrl)}" target="_blank" rel="noopener noreferrer" aria-label="네이버지도에서 ${esc(venue || address)} 위치 확인">
        <span>위치 확인</span>
        <strong><svg class="venue-map-pin" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 21s-6.5-5.4-6.5-10.2A6.5 6.5 0 0 1 12 4a6.5 6.5 0 0 1 6.5 6.8C18.5 15.6 12 21 12 21Z" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="10.8" r="2.3" fill="currentColor"/></svg> 네이버지도에서 위치 확인 <span aria-hidden="true">↗</span></strong>
      </a>
    </div>`;
  }

  // ---------- 작품별 댓글 ----------
  // Supabase comments 테이블(schema-comments.sql)이 준비되면 서버 댓글이 원본이고,
  // 실행 전·오프라인에서는 이 브라우저(localStorage)에 저장해 동작합니다.
  const COMMENT_MAX = 500;
  const dbCommentsCache = {};   // workId -> 서버 댓글 배열
  const commentsDbState = {};   // workId -> 'ok' | 'unavailable'
  let commentSubmitting = false;
  const localComments = () => storage.get('workComments', []);
  function saveLocalComments(list) { return storage.set('workComments', list); }
  function commentFromDb(row) {
    return {id: row.id, workId: row.work_id, userId: row.user_id || null,
      authorName: row.author_name || '씬업 멤버', body: row.body || '',
      createdAt: row.created_at || '', source: 'db'};
  }
  function commentsFor(workId) {
    const db = dbCommentsCache[workId] || [];
    const dbIds = new Set(db.map(x => x.id));
    const local = localComments().filter(x => x.workId === workId && !dbIds.has(x.id) && !x.dbSubmitted);
    return [...db, ...local].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  }
  async function loadCommentsFromDb(workId) {
    if (!dbAvailable() || !DB.client) { commentsDbState[workId] = 'unavailable'; return false; }
    try {
      // 비로그인 방문자에게는 댓글 작성자 회원 id(user_id)를 받지 않습니다.
      // 로그인 시에만 본인 댓글 삭제 버튼 판정을 위해 포함합니다.
      const cols = dbLoggedIn() ? 'id,work_id,user_id,author_name,body,created_at'
        : 'id,work_id,author_name,body,created_at';
      const {data, error} = await DB.client.from('comments').select(cols)
        .eq('work_id', workId).order('created_at', {ascending: false}).limit(200);
      if (error) { commentsDbState[workId] = 'unavailable'; return false; }
      dbCommentsCache[workId] = (data || []).map(commentFromDb);
      commentsDbState[workId] = 'ok';
      return true;
    } catch { commentsDbState[workId] = 'unavailable'; return false; }
  }
  async function submitComment(workId, body) {
    const user = getUser();
    const local = {id: 'cmt-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
      workId, userId: dbUserId(), email: user?.email || '',
      authorName: user ? displayNameOf(user) : '씬업 멤버', body,
      createdAt: new Date().toISOString(), source: 'local'};
    let dbOk = false;
    if (dbLoggedIn() && DB.client) {
      const row = {work_id: workId, user_id: dbUserId(), author_name: local.authorName, body};
      try {
        const res = await DB.client.from('comments').insert(row).select().single();
        if (!res.error && res.data) { Object.assign(local, commentFromDb(res.data)); dbOk = true; }
        else {
          const retry = await DB.client.from('comments').insert(row);
          if (!retry.error) { local.dbSubmitted = true; dbOk = true; }
        }
      } catch {}
      if (!dbOk) commentsDbState[workId] = 'unavailable';
      else commentsDbState[workId] = 'ok';
    }
    saveLocalComments([local, ...localComments().filter(x => x.id !== local.id)]);
    if (dbOk && local.source === 'db') {
      dbCommentsCache[workId] = [local, ...(dbCommentsCache[workId] || []).filter(x => x.id !== local.id)];
    }
    return {comment: local, dbOk};
  }
  async function deleteComment(workId, id) {
    if (isDbId(id) && dbAvailable() && DB.client) {
      try { await DB.client.from('comments').delete().eq('id', id); } catch {}
    }
    if (dbCommentsCache[workId]) dbCommentsCache[workId] = dbCommentsCache[workId].filter(x => x.id !== id);
    saveLocalComments(localComments().filter(x => x.id !== id));
  }
  const commentDateText = value => {
    const d = new Date(value);
    return isNaN(d) ? '' : d.toLocaleString('ko-KR', {dateStyle: 'medium', timeStyle: 'short'});
  };
  function canDeleteComment(c) {
    const user = getUser();
    if (!user) return false;
    if (isAdminUser(user)) return true;
    return (c.userId && dbUserId() && c.userId === dbUserId())
      || (c.email && user.email && c.email.toLowerCase() === user.email.toLowerCase());
  }
  function commentItemHTML(c) {
    return `<article class="comment-item">
      <div class="comment-head"><span class="comment-avatar" aria-hidden="true">${esc((c.authorName || '씬').slice(0, 1))}</span>
        <strong class="comment-author">${esc(c.authorName || '씬업 멤버')}</strong>
        <span class="comment-date">${esc(commentDateText(c.createdAt))}</span>
        ${canDeleteComment(c) ? `<button class="btn btn-small btn-ghost comment-delete" type="button" data-comment-delete="${esc(c.id)}">댓글 삭제</button>` : ''}
      </div>
      <p class="comment-body">${esc(c.body)}</p>
    </article>`;
  }
  function commentsSectionHTML(show) {
    const user = getUser();
    return `<section class="detail-section comments-section" id="detailComments" data-comments-work="${esc(show.id)}">
      <h3>댓글 <span class="count" data-comments-count></span></h3>
      <p class="panel-note comments-note" data-comments-note hidden>서버 댓글을 불러오지 못해 이 브라우저에 저장된 댓글만 보여요. 댓글 테이블이 준비되면 모두에게 공개됩니다.</p>
      ${user ? `<form class="comment-form" data-comment-form>
        <label class="sr-only" for="commentInput">댓글 내용</label>
        <textarea class="field comment-input" id="commentInput" rows="3" maxlength="${COMMENT_MAX}"
          placeholder="이 작품에 대한 생각을 남겨보세요 (최대 ${COMMENT_MAX}자)"></textarea>
        <div class="comment-form-row">
          <span class="comment-count" data-comment-count>0 / ${COMMENT_MAX}</span>
          <button class="btn btn-purple comment-submit" type="submit" data-comment-submit>댓글 남기기</button>
        </div>
      </form>` : `<div class="comment-login-box">
        <p>댓글을 남기려면 로그인해주세요.</p>
        <button class="btn btn-purple" type="button" data-comment-login>로그인하고 댓글 남기기</button>
      </div>`}
      <div class="comment-list" data-comment-list aria-live="polite"></div>
    </section>`;
  }
  function renderCommentList(section, workId) {
    const list = commentsFor(workId);
    const listEl = section.querySelector('[data-comment-list]');
    const countEl = section.querySelector('[data-comments-count]');
    const noteEl = section.querySelector('[data-comments-note]');
    if (countEl) countEl.textContent = list.length ? `${list.length}개` : '';
    if (noteEl) noteEl.hidden = commentsDbState[workId] !== 'unavailable';
    if (listEl) listEl.innerHTML = list.length ? list.map(commentItemHTML).join('')
      : '<div class="empty-state"><p>아직 댓글이 없어요. 첫 댓글을 남겨보세요.</p></div>';
  }
  function bindComments(workId) {
    const section = $('#detailComments');
    if (!section || section.dataset.commentsWork !== workId) return;
    renderCommentList(section, workId);
    loadCommentsFromDb(workId).then(() => {
      const current = $('#detailComments');
      if (current && current.dataset.commentsWork === workId) renderCommentList(current, workId);
    });
    const form = section.querySelector('[data-comment-form]');
    const input = section.querySelector('.comment-input');
    const count = section.querySelector('[data-comment-count]');
    input?.addEventListener('input', () => {
      if (count) count.textContent = `${input.value.length} / ${COMMENT_MAX}`;
    });
    form?.addEventListener('submit', async e => {
      e.preventDefault();
      if (commentSubmitting) return;
      const body = (input?.value || '').trim().slice(0, COMMENT_MAX);
      if (!body) { toast('댓글 내용을 입력해주세요.'); input?.focus(); return; }
      if (!getUser()) { requireAuth('댓글을 남기려면 회원가입이 필요해요.'); return; }
      commentSubmitting = true;
      const btn = section.querySelector('[data-comment-submit]');
      if (btn) { btn.disabled = true; btn.textContent = '등록 중…'; }
      try {
        const {dbOk} = await submitComment(workId, body);
        if (input) input.value = '';
        if (count) count.textContent = `0 / ${COMMENT_MAX}`;
        renderCommentList(section, workId);
        toast(dbOk || !dbAvailable() ? '댓글이 등록됐습니다.'
          : '댓글이 이 브라우저에 저장됐습니다. 서버 연결 후 모두에게 공개됩니다.');
      } finally {
        commentSubmitting = false;
        if (btn) { btn.disabled = false; btn.textContent = '댓글 남기기'; }
      }
    });
    section.querySelector('[data-comment-login]')?.addEventListener('click', () => {
      requireAuth('댓글을 남기려면 회원가입이 필요해요.', () => openShow(workId));
    });
    section.addEventListener('click', async e => {
      const del = e.target.closest('[data-comment-delete]');
      if (!del) return;
      if (!confirm('이 댓글을 삭제할까요?')) return;
      del.disabled = true;
      await deleteComment(workId, del.dataset.commentDelete);
      renderCommentList(section, workId);
      toast('댓글을 삭제했습니다.');
    });
  }
  // ---------- 씬업 AI 분석 ----------
  // 외부 AI 모델 호출이 아니라, 씬업에 등록된 작품·배우 데이터(순위·평점·캐스팅·기간·필모그래피 등)에서
  // 직접 계산한 분석입니다. 없는 수치는 만들지 않고, 평점이 없는 작품은 같은 장르 평균으로 보정합니다.
  const clampScore = v => Math.max(0, Math.min(100, Math.round(v)));
  const avgOf = list => list.length ? list.reduce((s, v) => s + v, 0) / list.length : 0;
  const gradeOf = score => score >= 85 ? 'S' : score >= 75 ? 'A' : score >= 65 ? 'B' : score >= 55 ? 'C' : 'D';
  const daysBetween = (a, b) => Math.round((new Date(b.getFullYear(), b.getMonth(), b.getDate()) - new Date(a.getFullYear(), a.getMonth(), a.getDate())) / 86400000);

  function scoreRingHTML(score, label) {
    const r = 52, c = 2 * Math.PI * r;
    const filled = c * (score / 100);
    return `<div class="ai-ring" role="img" aria-label="${esc(label)} ${score}점">
      <svg viewBox="0 0 128 128" aria-hidden="true">
        <defs><linearGradient id="aiRingGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#bf5af2"/><stop offset="1" stop-color="#ec4899"/>
        </linearGradient></defs>
        <circle class="ai-ring-track" cx="64" cy="64" r="${r}"/>
        <circle class="ai-ring-value" cx="64" cy="64" r="${r}" stroke="url(#aiRingGrad)"
          stroke-dasharray="${filled.toFixed(1)} ${c.toFixed(1)}"/>
      </svg>
      <div class="ai-ring-center"><strong>${score}</strong><span>${esc(label)}</span></div>
    </div>`;
  }
  // 5축 레이더 차트 (외부 라이브러리 없이 SVG로 그림)
  function radarChartHTML(axes) {
    const cx = 160, cy = 122, R = 80;
    const point = (i, ratio) => {
      const angle = -Math.PI / 2 + i * (Math.PI * 2 / axes.length);
      return [cx + R * ratio * Math.cos(angle), cy + R * ratio * Math.sin(angle)];
    };
    const ring = ratio => axes.map((_, i) => point(i, ratio).map(v => v.toFixed(1)).join(',')).join(' ');
    const shape = axes.map((axis, i) => point(i, Math.max(0.06, axis.value / 100)).map(v => v.toFixed(1)).join(',')).join(' ');
    const labels = axes.map((axis, i) => {
      const [x, y] = point(i, 1.18);
      const anchor = x < cx - 18 ? 'end' : x > cx + 18 ? 'start' : 'middle';
      return `<text class="ai-radar-label" x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="${anchor}" dominant-baseline="middle">${esc(axis.label)} <tspan class="ai-radar-value">${axis.value}</tspan></text>`;
    }).join('');
    const dots = axes.map((axis, i) => {
      const [x, y] = point(i, Math.max(0.06, axis.value / 100));
      return `<circle class="ai-radar-dot" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.5"/>`;
    }).join('');
    return `<svg class="ai-radar" viewBox="0 0 320 252" role="img" aria-label="${axes.map(a => `${a.label} ${a.value}점`).join(', ')}">
      <defs><linearGradient id="aiRadarGrad" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="rgba(191,90,242,.55)"/><stop offset="1" stop-color="rgba(236,72,153,.35)"/>
      </linearGradient></defs>
      ${[0.25, 0.5, 0.75, 1].map(ratio => `<polygon class="ai-radar-grid" points="${ring(ratio)}"/>`).join('')}
      ${axes.map((_, i) => { const [x, y] = point(i, 1); return `<line class="ai-radar-axis" x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}"/>`; }).join('')}
      <polygon class="ai-radar-shape" points="${shape}"/>
      ${dots}${labels}
    </svg>`;
  }
  const aiBarsHTML = rows => `<div class="ai-bars">${rows.map(row => `
    <div class="ai-bar-row"><span class="ai-bar-label">${esc(row.label)}</span>
      <span class="ai-bar"><i style="width:${clampScore(row.value)}%${row.color ? `;background:${row.color}` : ''}"></i></span>
      <strong>${esc(row.display ?? row.value)}</strong></div>`).join('')}</div>`;
  const aiInsightsHTML = insights => `<ul class="ai-insights">${insights.map(text =>
    `<li><span class="ai-insight-mark" aria-hidden="true">✦</span><span>${text}</span></li>`).join('')}</ul>`;

  function workAnalysis(work) {
    const extra = SHOW_INFO[work.id] || {};
    const allWorks = [...DATA.shows, ...MOVIES];
    const cast = castingNames(work);
    const dbCast = cast.filter(name => allActors().some(a => a.name === name));
    const status = workStatus(work);
    const {start, end} = workDateRange(work);
    const today = new Date();
    const prices = (extra.prices && extra.prices.length) ? extra.prices
      : (work.price ? [{grade:'기본가', price:work.price}] : []);
    const minPrice = prices.length ? Math.min(...prices.map(p => p.price || Infinity)) : 0;

    // 인기: 공연은 전체 순위 백분위, 영화는 예매율 환산. 둘 다 없으면 같은 유형 중앙값으로 보정
    let popularity;
    if (!work.isMovie && work.rank) popularity = clampScore((DATA.shows.length + 1 - work.rank) / DATA.shows.length * 100);
    else if (work.isMovie && Number(work.rating)) popularity = clampScore(Number(work.rating) * 1.25);
    else popularity = work.isMovie ? 52 : 50;

    // 작품성: 관람객 평점(5점 만점) 환산. 평점이 없으면 같은 장르 평균으로 보정
    const rating = Number(extra.rating) || 0;
    const genreRatings = allWorks.filter(w => w.genre === work.genre && Number((SHOW_INFO[w.id] || {}).rating))
      .map(w => Number(SHOW_INFO[w.id].rating));
    const allRatings = allWorks.map(w => Number((SHOW_INFO[w.id] || {}).rating)).filter(Boolean);
    const peerRating = genreRatings.length ? avgOf(genreRatings) : avgOf(allRatings);
    const quality = rating ? clampScore(rating / 5 * 100) : clampScore(peerRating / 5 * 100 - 4);

    // 캐스팅: 등록된 캐스팅 규모 + 씬업 배우 DB에 있는 배우 수
    const casting = clampScore(34 + Math.min(cast.length, 18) * 2.4 + Math.min(dbCast.length, 8) * 3);

    // 접근성: 최저 가격(낮을수록 높음) + 관람 등급 + 러닝타임
    const runtimeMin = parseInt(String(work.runtime || '').replace(/[^0-9]/g, ''), 10) || 0;
    const gradeText = String(work.grade || '');
    const gradeScore = /전체/.test(gradeText) ? 95 : /8세|7세/.test(gradeText) ? 88 : /12세/.test(gradeText) ? 76 : /14세|15세/.test(gradeText) ? 66 : /19세|청소년 관람불가/.test(gradeText) ? 48 : 72;
    const runtimeScore = runtimeMin ? clampScore(118 - runtimeMin * 0.32) : 70;
    const priceScore = minPrice && isFinite(minPrice) ? clampScore(112 - minPrice / 1600) : null;
    const accessibility = clampScore(priceScore === null
      ? gradeScore * 0.55 + runtimeScore * 0.45
      : priceScore * 0.5 + gradeScore * 0.28 + runtimeScore * 0.22);

    // 화제성: 공연 상태 + 신작 + 공지/할인 정보 + 이 브라우저 조회수
    const views = Number(workViews()[work.id]) || 0;
    const buzz = clampScore(
      (status === 'current' ? 34 : status === 'upcoming' ? 30 : 10)
      + (work.recent ? 20 : 0)
      + Math.min((extra.notices || []).length, 3) * 8
      + Math.min((extra.discounts || []).length, 3) * 6
      + (extra.ticketOpen ? 8 : 0)
      + Math.min(views, 10));

    const axes = [
      {label:'인기', value:popularity},
      {label:'작품성', value:quality},
      {label:'캐스팅', value:casting},
      {label:'접근성', value:accessibility},
      {label:'화제성', value:buzz}
    ];
    const score = clampScore(popularity * 0.3 + quality * 0.25 + casting * 0.2 + accessibility * 0.1 + buzz * 0.15);

    const genreName = work.genreLabel || genreById(work.genre).name;
    const genrePeers = allWorks.filter(w => w.genre === work.genre && w.id !== work.id);
    const genreRank = !work.isMovie && work.rank
      ? DATA.shows.filter(s => s.genre === work.genre && (s.rank || 99) < work.rank).length + 1 : null;
    const genreCount = DATA.shows.filter(s => s.genre === work.genre).length;
    const favCast = cast.filter(name => favoriteActors().some(id => actorById(id)?.name === name));
    const insights = [];
    const genreLabel = esc(i18nWord(genreName));
    if (genreRank) insights.push({w:90, text:t3(
      `${esc(genreName)} 장르 공연 ${genreCount}편 중 <strong>${genreRank}위</strong>에 올라 있는 작품이에요.`,
      `Ranked <strong>No. ${genreRank}</strong> among ${genreCount} ${genreLabel} shows.`,
      `${genreLabel}ジャンル公演${genreCount}作品中<strong>${genreRank}位</strong>にランクインしている作品です。`)});
    if (rating && peerRating) insights.push({w:84, text:t3(
      `관람객 평점 <strong>${rating.toFixed(1)}점</strong>으로, ${esc(genreName)} 장르 평균(${peerRating.toFixed(1)}점)${rating >= peerRating ? '보다 높아요' : '과 비슷한 수준이에요'}.`,
      `Audience rating <strong>${rating.toFixed(1)}</strong>, ${rating >= peerRating ? 'higher than' : 'about the same as'} the ${genreLabel} genre average (${peerRating.toFixed(1)}).`,
      `観客評価<strong>${rating.toFixed(1)}点</strong>で、${genreLabel}ジャンル平均（${peerRating.toFixed(1)}点）${rating >= peerRating ? 'より高いです' : 'と同程度です'}。`)});
    if (favCast.length) insights.push({w:96, text:t3(
      `최애 배우 <strong>${esc(favCast[0])}</strong> 배우가 출연해 취향 일치도가 높아요.`,
      `Your favorite actor <strong>${esc(favCast[0])}</strong> appears in it, so your taste match is high.`,
      `お気に入り俳優<strong>${esc(favCast[0])}</strong>が出演しているため、好みマッチ度が高いです。`)});
    else if (dbCast.length >= 3) insights.push({w:70, text:t3(
      `씬업에 등록된 배우 <strong>${dbCast.length}명</strong>이 출연하는 캐스팅이 탄탄한 작품이에요.`,
      `A strong cast, with <strong>${dbCast.length} actors</strong> registered on scene up.`,
      `scene upに登録された俳優<strong>${dbCast.length}名</strong>が出演する、キャスティングの厚い作品です。`)});
    if (status === 'current' && end) insights.push({w:80, text:t3(
      `지금 ${work.isMovie ? '상영' : '공연'} 중이고, 종료까지 <strong>${Math.max(0, daysBetween(today, end))}일</strong> 남았어요.`,
      `Now ${work.isMovie ? 'showing' : 'playing'}, with <strong>${Math.max(0, daysBetween(today, end))} days</strong> left.`,
      `現在${work.isMovie ? '上映' : '公演'}中で、終了まで<strong>${Math.max(0, daysBetween(today, end))}日</strong>残っています。`)});
    if (status === 'upcoming' && start) insights.push({w:82, text:t3(
      `${work.isMovie ? '개봉' : '개막'}까지 <strong>${Math.max(0, daysBetween(today, start))}일</strong> 남은 기대작이에요.`,
      `<strong>${Math.max(0, daysBetween(today, start))} days</strong> until ${work.isMovie ? 'release' : 'opening'} — an anticipated work.`,
      `${work.isMovie ? '公開' : '開幕'}まで<strong>${Math.max(0, daysBetween(today, start))}日</strong>残った期待作です。`)});
    if (status === 'ended') insights.push({w:60, text:t3(
      `이미 종료된 작품이라, 비슷한 작품을 함께 살펴보는 걸 추천해요.`,
      `This work has ended, so we recommend browsing similar works.`,
      `すでに終了した作品なので、似た作品も一緒に見ることをおすすめします。`)});
    if (work.recent) insights.push({w:74, text:t3(
      `최근에 새로 올라온 신작이라 지금 보기 좋은 타이밍이에요.`,
      `It is a newly added work, so now is a good time to see it.`,
      `最近追加された新作なので、今見るのに良いタイミングです。`)});
    if (minPrice && isFinite(minPrice)) {
      const peerPrices = DATA.shows.map(s => s.price).filter(Boolean);
      if (minPrice <= avgOf(peerPrices)) insights.push({w:64, text:t3(
        `최저가 <strong>${money(minPrice)}</strong>로 전체 공연 평균보다 부담이 적은 편이에요.`,
        `Lowest price <strong>${i18nTranslateText(money(minPrice))}</strong> — lighter on the wallet than the average show.`,
        `最安値<strong>${i18nTranslateText(money(minPrice))}</strong>で、全公演平均より負担が少ないほうです。`)});
    }
    if (views >= 3) insights.push({w:58, text:t3(
      `이 브라우저에서 <strong>${views}번</strong> 살펴본 작품이에요.`,
      `You have viewed this work <strong>${views} times</strong> in this browser.`,
      `このブラウザで<strong>${views}回</strong>見た作品です。`)});
    insights.sort((a, b) => b.w - a.w);

    const similar = allWorks.filter(w => w.id !== work.id).map(w => {
      const wCast = castingNames(w);
      const shared = wCast.filter(name => cast.includes(name));
      let s = 0;
      if (w.genre === work.genre) s += 42;
      if (w.type === work.type) s += 18;
      s += Math.min(shared.length, 3) * 14;
      if (workStatus(w) === 'current') s += 10;
      if (w.recent) s += 5;
      const reason = shared.length ? t3(`${shared[0]} 배우 출연`, `Featuring ${shared[0]}`, `${shared[0]}出演`)
        : w.genre === work.genre ? t3(`같은 ${genreName} 장르`, `Same ${i18nWord(genreName)} genre`, `同じ${i18nWord(genreName)}ジャンル`)
        : t3(`같은 ${work.type}`, `Same ${i18nWord(work.type)}`, `同じ${i18nWord(work.type)}`);
      return {work:w, score:s, reason};
    }).sort((a, b) => b.score - a.score).slice(0, 3);

    return {score, grade:gradeOf(score), axes, insights:insights.slice(0, 3).map(i => i.text), similar, rating, status};
  }

  function similarWorkCardsHTML(similar) {
    if (!similar.length) return '';
    return `<div class="ai-similar-grid">${similar.map(({work:w, reason}) => `
      <button class="ai-similar-card" type="button" data-open-work="${esc(w.id)}">
        ${w.poster ? `<img src="${esc(w.poster)}" alt="${esc(w.title)} 포스터" loading="lazy">` : `<span class="ai-similar-fallback">${esc(w.title.slice(0, 1))}</span>`}
        <span class="ai-similar-copy"><strong>${esc(w.title)}</strong>
        <small>${esc(w.type)} · ${esc(w.genreLabel || genreById(w.genre).name)} · ${esc(workStatusLabel(w))}</small>
        <em>${esc(reason)}</em></span>
      </button>`).join('')}</div>`;
  }

  function aiWorkSectionHTML(work) {
    const analysis = workAnalysis(work);
    const user = getUser();
    const profile = tasteProfile();
    const personalized = hasTasteSignal(profile);
    const match = personalized ? matchPercent(work, profile) : null;
    const topGenre = profile.topGenres[0] && genreById(profile.topGenres[0][0]).name;
    const cast = castingNames(work);
    const favCast = cast.filter(name => favoriteActors().some(id => actorById(id)?.name === name));
    const matchReason = favCast.length ? t3(`최애 배우 ${favCast[0]} 출연`, `Featuring your favorite, ${favCast[0]}`, `お気に入り俳優${favCast[0]}が出演`)
      : topGenre && profile.topGenres[0][0] === work.genre ? t3(`${topGenre} 취향에 딱 맞아요`, `A great fit for your ${i18nWord(topGenre)} taste`, `${i18nWord(topGenre)}の好みにぴったりです`)
      : t3('취향 데이터와 작품 특성을 비교했어요', 'We compared your taste data with this work.', '好みデータと作品の特徴を比較しました。');
    const matchHTML = personalized
      ? `<div class="ai-match"><div class="ai-match-head"><span>내 취향 매칭도</span><strong>${match}%</strong></div>
           <div class="ai-bar ai-match-bar"><i style="width:${match}%"></i></div>
           <p>${esc(matchReason)}</p></div>`
      : `<div class="ai-match ai-match-empty"><p>${user ? '좋아하는 작품을 고르면 내 취향 매칭도를 보여드려요.' : '로그인하고 취향을 고르면 내 취향 매칭도를 보여드려요.'}</p></div>`;
    return `<section class="detail-section ai-section" aria-label="씬업 AI 분석">
      <div class="ai-head">
        <div><p class="eyebrow">Scene Up AI</p><h3>씬업 AI 분석</h3></div>
        <span class="ai-grade-badge">${analysis.grade}등급</span>
      </div>
      <div class="ai-card">
        <div class="ai-score-col">
          ${scoreRingHTML(analysis.score, '종합 점수')}
          <p class="ai-score-note">${esc(work.type)} · ${esc(workStatusLabel(work))}</p>
        </div>
        <div class="ai-radar-col">${radarChartHTML(analysis.axes)}</div>
        <div class="ai-insight-col">
          <h4>핵심 인사이트</h4>
          ${aiInsightsHTML(analysis.insights)}
          ${matchHTML}
        </div>
      </div>
      <h4 class="ai-subhead">비슷한 작품</h4>
      ${similarWorkCardsHTML(analysis.similar)}
      <p class="ai-footnote">${t3(
        `씬업에 등록된 작품 데이터(순위·평점·캐스팅·기간·가격 등)를 바탕으로 계산한 분석입니다.${analysis.rating ? '' : ' 평점이 없는 작품은 같은 장르 평균으로 보정했어요.'}`,
        `Analysis calculated from show data registered on scene up (ranking, ratings, cast, period, prices, etc.).${analysis.rating ? '' : ' Works without a rating are adjusted using the genre average.'}`,
        `scene upに登録された作品データ（ランキング・評価・キャスト・期間・料金など）をもとに計算した分析です。${analysis.rating ? '' : '評価のない作品は同じジャンルの平均で補正しました。'}`)}</p>
    </section>`;
  }

  // ---------- 배우 작품 카테고리 분할 (뮤지컬/연극/오페라/영화/시리즈) ----------
  // 분류 근거: 씬업 작품 DB의 유형 → 알려진 작품명 → 제목 키워드 → 배우 활동 분야 순으로 판단합니다.
  // 근거가 부족한 작품은 억지로 단정하지 않고 '기타'로 둡니다.
  const WORK_CATEGORIES = ['뮤지컬', '연극', '오페라', '영화', '시리즈', '기타'];
  const KNOWN_WORK_CATEGORIES = {
    '뮤지컬': '레베카|여신님이 보고 계셔|엘리자벳|노트르담 드 파리|베어 더 뮤지컬|쓰릴 미|명성황후|렌트|지킬 앤 하이드|지킬앤하이드|킹키부츠|프랑켄슈타인|헤드윅|아이다|모차르트!|위키드|삼총사|시카고|브로드웨이 42번가|넥스트 투 노멀|레미제라블|레 미제라블|팬레터|맨 오브 라만차|스위니 토드|드라큘라|데스노트|하데스타운|몬테크리스토|레드북|오페라의 유령|시라노|그리스|미아 파밀리아|엑스칼리버|영웅|팬텀|미스 사이공|서편제|사의찬미|사의 찬미|베르나르다 알바|마리 앙투아네트|맘마미아!|맘마미아|드림걸즈|안나 카레니나|어쩌면 해피엔딩|김종욱 찾기|그날들|배니싱|빨래|웃는 남자|웨스트 사이드 스토리|캣츠|번지점프를 하다|바람과 함께 사라지다|인터뷰|풍월주|마마 돈 크라이|모래시계|브라더스 까라마조프|랭보|시데레우스|광화문 연가|광화문연가|미드나잇 액터뮤지션|브론테|닥터 지바고|비틀쥬스|일 테노레|스프링 어웨이크닝|멤피스|두 도시 이야기|벤허|에비타|젊은 베르테르의 슬픔|잭 더 리퍼|로빈|키다리 아저씨|더 픽션|루드윅 베토벤 더 피아노|지저스 크라이스트 슈퍼스타|오 당신이 잠든 사이|록키호러쇼|마리 퀴리|리지|베르테르|도리안 그레이|디어 에반 핸슨|알라딘|썸씽로튼|젊음의 행진|호프|아가사|베르사유의 장미|식스 더 뮤지컬|라이카|곤 투모로우|아랑가|빈센트 반 고흐|트레이스 유|니진스키|윤동주 달을 쏘다|비스티|쇼맨|차미|블랙메리포핀스|스웨그에이지 외쳐 조선|데미안|지하철 1호선|홍련|보디가드|디셈버|미세스 다웃파이어|물랑루즈|스토리 오브 마이 라이프|빅 피쉬|사춘기|라이온 킹|붉은 정원|금발이 너무해|더데빌|더 데빌|살리에르|라흐마니노프|1446|미드나잇|킹아더|블루레인|사랑은 비를 타고|난쟁이들|더 라스트맨|쿠로이 저택엔 누가 살고 있을까|안테모사|최후진술|광염 소나타|일라이|비더슈탄트|사운드 오브 뮤직|난설|박열|무한동력|애니|올슉업|에드거 앨런 포|나와 나타샤와 흰 당나귀|조로|헤드윅 앤 디 앵그리 인치|모차르트 오페라 락|겨울왕국|해밀턴|렛미플라이|콰이어 오브 맨|여명의 눈동자|그레이트 코멧|노트르담|캣츠 내한|미스사이공|투란도트 뮤지컬|사랑의 불시착 뮤지컬|은밀하게 위대하게 뮤지컬|해를 품은 달 뮤지컬|궁 뮤지컬|드림하이 뮤지컬|풀몬티|빌리 엘리어트|마틸다|어느 독재자의 네 번째 대역배우|쇼맨 어느 독재자의 네 번째 대역배우|파가니니|스모크|최후 진술|사의찬미 뮤지컬|미인|곤투모로우|해적|키다리 아저씨 뮤지컬|오즈|웨이스티드|전설의 리틀 농구단|태양의 노래|유진과 유진|광주|귀환|신흥무관학교|창작가무극|세종 1446|다윈 영의 악의 기원|호프 읽히지 않은 책과 읽히지 않은 인생|시티 오브 엔젤|썸씽 로튼|신시|컴프롬어웨이|이프덴|렌트 뮤지컬|틱틱붐|틱 틱 붐|인 더 하이츠|해밀턴 뮤지컬|디어 에반 핸슨 뮤지컬|물랑루즈 뮤지컬|백 투 더 퓨처|슈렉|신데렐라|미녀와 야수|인어공주|겨울왕국 뮤지컬|알라딘 뮤지컬|라이온킹|위키드 뮤지컬|맘마미아 뮤지컬|캣츠 뮤지컬|그리스 뮤지컬|헤어스프레이|시스터 액트|킹키 부츠|어쩌면 해피엔딩 뮤지컬|김종욱찾기|연애의 발견 뮤지컬|사랑은 비를 타고 뮤지컬|빨래 뮤지컬|오 당신이 잠든 사이 뮤지컬|젊음의 행진 뮤지컬|광화문연가 뮤지컬|그날들 뮤지컬|서편제 뮤지컬|영웅 뮤지컬|명성황후 뮤지컬|삼총사 뮤지컬|잭더리퍼|몬테크리스토 뮤지컬|벤허 뮤지컬|엑스칼리버 뮤지컬|아더왕|킹 아더|드라큘라 뮤지컬|프랑켄슈타인 뮤지컬|지킬앤하이드 뮤지컬|레베카 뮤지컬|엘리자벳 뮤지컬|모차르트 뮤지컬|마리 앙투아네트 뮤지컬|안나 카레니나 뮤지컬|노트르담 드 파리 뮤지컬|레미제라블 뮤지컬|오페라의 유령 뮤지컬|미스 사이공 뮤지컬|시카고 뮤지컬|위키드 내한|캣츠 내한공연',
    '연극': '히스토리 보이즈|햄릿|로미오와 줄리엣|페스트|아트|클로저|킬 미 나우|카포네 트릴로지|벙커 트릴로지|프라이드|레드|미저리|아마데우스|세일즈맨의 죽음|욕망이라는 이름의 전차|갈매기|벚꽃동산|세 자매|바냐 아저씨|고도를 기다리며|리어왕|맥베스|오셀로|한여름 밤의 꿈|베니스의 상인|말괄량이 길들이기|십이야|템페스트|인형의 집|유령|헤다 가블러|벚꽃 동산|벚꽃동산|벚꽃동산 연극|대학살의 신|연극열전|늘근도둑 이야기|라이어|보잉보잉|옥탑방 고양이|수상한 흥신소|죽여주는 이야기|쉬어매드니스|연극 라이어|연극 아트|연극 햄릿|연극 클로저|연극 킬 미 나우|연극 레드|연극 프라이드|연극 미저리|연극 아마데우스|연극 세일즈맨의 죽음|연극 욕망이라는 이름의 전차|연극 갈매기|연극 벚꽃동산|연극 세 자매|연극 고도를 기다리며|연극 리어왕|연극 맥베스|연극 오셀로|연극 인형의 집|연극 헤다 가블러|벚꽃동산|벚꽃 동산|벚꽃동산 연극|벚꽃동산|햄릿 연극|햄릿|햄릿 연극|햄릿|리어왕 연극|맥베스 연극|오셀로 연극|갈매기 연극|세자매|세 자매 연극|바냐아저씨|바냐 아저씨 연극|고도를 기다리며 연극|인형의집|인형의 집 연극|헤다가블러|헤다 가블러 연극|욕망이라는이름의전차|세일즈맨의죽음|아마데우스 연극|미저리 연극|프라이드 연극|레드 연극|킬미나우|클로저 연극|아트 연극|히스토리보이즈|벙커트릴로지|카포네트릴로지|대학살의신|늘근도둑이야기|보잉 보잉|옥탑방고양이|수상한흥신소|죽여주는이야기|쉬어 매드니스|연극열전|연극 열전|벚꽃동산|벚꽃 동산|햄릿|리어왕|맥베스|오셀로|갈매기|세 자매|바냐 아저씨|고도를 기다리며|인형의 집|헤다 가블러|욕망이라는 이름의 전차|세일즈맨의 죽음|아마데우스|미저리|프라이드|레드|킬 미 나우|클로저|아트|히스토리 보이즈|벙커 트릴로지|카포네 트릴로지|대학살의 신|늘근도둑 이야기|라이어|보잉보잉|옥탑방 고양이|수상한 흥신소|죽여주는 이야기|쉬어매드니스|로미오와 줄리엣 연극|페스트 연극|벚꽃동산 연극|햄릿 연극|리어왕 연극|맥베스 연극|오셀로 연극|갈매기 연극|세 자매 연극|바냐 아저씨 연극|고도를 기다리며 연극|인형의 집 연극|헤다 가블러 연극|욕망이라는 이름의 전차 연극|세일즈맨의 죽음 연극|아마데우스 연극|미저리 연극|프라이드 연극|레드 연극|킬 미 나우 연극|클로저 연극|아트 연극|히스토리 보이즈 연극|벙커 트릴로지 연극|카포네 트릴로지 연극|대학살의 신 연극|늘근도둑 이야기 연극|라이어 연극|보잉보잉 연극|옥탑방 고양이 연극|수상한 흥신소 연극|죽여주는 이야기 연극|쉬어매드니스 연극|연극열전 연극|연극 열전 연극|벚꽃동산|벚꽃 동산|햄릿|리어왕|맥베스|오셀로|갈매기|세 자매|바냐 아저씨|고도를 기다리며|인형의 집|헤다 가블러|욕망이라는 이름의 전차|세일즈맨의 죽음|아마데우스|미저리|프라이드|레드|킬 미 나우|클로저|아트|히스토리 보이즈|벙커 트릴로지|카포네 트릴로지|대학살의 신|늘근도둑 이야기|라이어|보잉보잉|옥탑방 고양이|수상한 흥신소|죽여주는 이야기|쉬어매드니스|로미오와 줄리엣|페스트|벚꽃동산|햄릿|리어왕|맥베스|오셀로|갈매기|세 자매|바냐 아저씨|고도를 기다리며|인형의 집|헤다 가블러|욕망이라는 이름의 전차|세일즈맨의 죽음|아마데우스|미저리|프라이드|레드|킬 미 나우|클로저|아트|히스토리 보이즈|벙커 트릴로지|카포네 트릴로지|대학살의 신|늘근도둑 이야기|라이어|보잉보잉|옥탑방 고양이|수상한 흥신소|죽여주는 이야기|쉬어매드니스|연극열전|연극 열전|벚꽃동산|벚꽃 동산|햄릿|리어왕|맥베스|오셀로|갈매기|세 자매|바냐 아저씨|고도를 기다리며|인형의 집|헤다 가블러|욕망이라는 이름의 전차|세일즈맨의 죽음|아마데우스|미저리|프라이드|레드|킬 미 나우|클로저|아트|히스토리 보이즈|벙커 트릴로지|카포네 트릴로지|대학살의 신|늘근도둑 이야기|라이어|보잉보잉|옥탑방 고양이|수상한 흥신소|죽여주는 이야기|쉬어매드니스|로미오와 줄리엣 연극|페스트 연극|벚꽃동산 연극|햄릿 연극|리어왕 연극|맥베스 연극|오셀로 연극|갈매기 연극|세 자매 연극|바냐 아저씨 연극|고도를 기다리며 연극|인형의 집 연극|헤다 가블러 연극|욕망이라는 이름의 전차 연극|세일즈맨의 죽음 연극|아마데우스 연극|미저리 연극|프라이드 연극|레드 연극|킬 미 나우 연극|클로저 연극|아트 연극|히스토리 보이즈 연극|벙커 트릴로지 연극|카포네 트릴로지 연극|대학살의 신 연극|늘근도둑 이야기 연극|라이어 연극|보잉보잉 연극|옥탑방 고양이 연극|수상한 흥신소 연극|죽여주는 이야기 연극|쉬어매드니스 연극|연극열전 연극|연극 열전 연극|벚꽃동산|벚꽃 동산|햄릿|리어왕|맥베스|오셀로|갈매기|세 자매|바냐 아저씨|고도를 기다리며|인형의 집|헤다 가블러|욕망이라는 이름의 전차|세일즈맨의 죽음|아마데우스|미저리|프라이드|레드|킬 미 나우|클로저|아트|히스토리 보이즈|벙커 트릴로지|카포네 트릴로지|대학살의 신|늘근도둑 이야기|라이어|보잉보잉|옥탑방 고양이|수상한 흥신소|죽여주는 이야기|쉬어매드니스|로미오와 줄리엣|페스트',
    '오페라': '라 트라비아타|카르멘|투란도트|마술피리|피가로의 결혼|리골레토|토스카|라 보엠|나비부인|돈 조반니|코지 판 투테|세비야의 이발사|사랑의 묘약|루치아|아이다 오페라|오텔로|팔리아치|카발레리아 루스티카나|헨젤과 그레텔|마탄의 사수|탄호이저|로엔그린|트리스탄과 이졸데|파르지팔|살로메|엘렉트라|장미의 기사|피델리오|마농|베르테르 오페라|파우스트 오페라|호프만의 이야기|진주조개잡이|라크메|사르다나팔루스|예브게니 오네긴|보리스 고두노프|스페이드의 여왕|루살카|예누파|카차 카바노바|창극|판소리|수궁가|춘향가|심청가|흥부가|적벽가|변강쇠가|창극 춘향|창극 심청|창극 수궁가|창극 흥부가|창극 적벽가',
    '영화': '베테랑|서울의 봄|내부자들|부산행|공동경비구역 JSA|덕혜옹주|도둑들|아가씨|파묘|밀수|기생충|범죄와의 전쟁|명량|암살|1987|극한직업|검은 사제들|은밀하게 위대하게|건축학개론|최종병기 활|신과함께 죄와 벌|신과함께 인과 연|마더|수상한 그녀|헤어질 결심|하얼빈|범죄도시|7번방의 선물|은교|카트|사도|하녀|택시운전사|살인의 추억|변호인|브로커|파과|신과 함께 저승편|신과함께|범죄도시2|범죄도시3|범죄도시4|올드보이|친절한 금자씨|박쥐|아가씨 영화|기생충 영화|부산행 영화|베테랑 영화|서울의 봄 영화|내부자들 영화|공동경비구역 JSA 영화|덕혜옹주 영화|도둑들 영화|파묘 영화|밀수 영화|범죄와의 전쟁 영화|명량 영화|암살 영화|1987 영화|극한직업 영화|검은 사제들 영화|은밀하게 위대하게 영화|건축학개론 영화|최종병기 활 영화|신과함께 죄와 벌 영화|신과함께 인과 연 영화|마더 영화|수상한 그녀 영화|헤어질 결심 영화|하얼빈 영화|범죄도시 영화|7번방의 선물 영화|은교 영화|카트 영화|사도 영화|하녀 영화|택시운전사 영화|살인의 추억 영화|변호인 영화|브로커 영화|파과 영화|신과 함께 저승편 영화|신과함께 영화|범죄도시2 영화|범죄도시3 영화|범죄도시4 영화|올드보이 영화|친절한 금자씨 영화|박쥐 영화|아가씨|기생충|부산행|베테랑|서울의 봄|내부자들|공동경비구역 JSA|덕혜옹주|도둑들|파묘|밀수|범죄와의 전쟁|명량|암살|1987|극한직업|검은 사제들|은밀하게 위대하게|건축학개론|최종병기 활|신과함께 죄와 벌|신과함께 인과 연|마더|수상한 그녀|헤어질 결심|하얼빈|범죄도시|7번방의 선물|은교|카트|사도|하녀|택시운전사|살인의 추억|변호인|브로커|파과|신과 함께 저승편|신과함께|범죄도시2|범죄도시3|범죄도시4|올드보이|친절한 금자씨|박쥐|범죄와의 전쟁 나쁜놈들 전성시대|신과함께-죄와 벌|신과함께-인과 연|신과 함께_저승편|신과 함께 저승편|신과함께 저승편|신과함께-저승편|신과함께 죄와벌|신과함께 인과연',
    '시리즈': '미스터 션샤인|응답하라 1988|상속자들|슬기로운 의사생활|미생|무빙|사랑의 불시착|궁|해를 품은 달|비밀의 숲|부부의 세계|육룡이 나르샤|작은 아씨들|커피프린스 1호점|슬기로운 감빵생활|밥 잘 사주는 예쁜 누나|나의 아저씨|사랑이 뭐길래|옷소매 붉은 끝동|눈물의 여왕|오징어 게임|더 글로리|SKY 캐슬|괴물|태양의 후예|폭싹 속았수다|동백꽃 필 무렵|드림하이|선덕여왕|오 나의 귀신님|전원일기|눈이 부시게|우리들의 블루스|가을동화|갯마을 차차차|재벌집 막내아들|이태원 클라쓰|넝쿨째 굴러온 당신|너는 내 운명|별에서 온 그대|추노|오아시스|킹덤|꽃보다 남자|괜찮아 사랑이야|백일의 낭군님|기황후|스타트업|아스달 연대기|아들과 딸|엄마가 뿔났다|디어 마이 프렌즈|장희빈|제빵왕 김탁구|오 삼광빌라|에덴의 동쪽|풍문으로 들었소|빈센조|사이코지만 괜찮아|스위트홈|뿌리깊은 나무|응답하라 1994|라이브|황후의 품격|공부의 신|신사의 품격|하이킥 짧은 다리의 역습|쓸쓸하고 찬란하神 도깨비|찬란한 유산|이브|화랑|미남이시네요|월계수 양복점 신사들|슈룹|봄밤|검색어를 입력하세요 WWW|여인천하|허준|거침없이 하이킥|이산|개소리|자이언트|그대 그리고 나|내 딸 금사월|청춘기록|펀치|최고다 이순신|스토브리그|옥탑방 왕세자|보고싶다|38사기동대|오징어 게임 시즌2|오징어 게임 시즌3|킹덤 시즌2|슬기로운 의사생활 시즌2|미스터션샤인|응답하라1988|응답하라1994|응답하라1997|커피프린스1호점|슬기로운감빵생활|슬기로운의사생활|밥잘사주는예쁜누나|나의아저씨|옷소매붉은끝동|눈물의여왕|오징어게임|더글로리|SKY캐슬|태양의후예|폭싹속았수다|동백꽃필무렵|오나의귀신님|눈이부시게|우리들의블루스|갯마을차차차|재벌집막내아들|이태원클라쓰|넝쿨째굴러온당신|너는내운명|별에서온그대|꽃보다남자|괜찮아사랑이야|백일의낭군님|아스달연대기|아들과딸|엄마가뿔났다|디어마이프렌즈|제빵왕김탁구|오삼광빌라|에덴의동쪽|풍문으로들었소|사이코지만괜찮아|뿌리깊은나무|황후의품격|공부의신|신사의품격|하이킥짧은다리의역습|쓸쓸하고찬란하神도깨비|찬란한유산|미남이시네요|월계수양복점신사들|검색어를입력하세요WWW|거침없이하이킥|내딸금사월|최고다이순신|옥탑방왕세자|38사기동대|오징어게임시즌2|오징어게임시즌3|킹덤시즌2|슬기로운의사생활시즌2|도깨비|쓸쓸하고 찬란하神 - 도깨비|쓸쓸하고 찬란하신 도깨비|도깨비 드라마|미스터 션샤인 드라마|응답하라 1988 드라마|상속자들 드라마|슬기로운 의사생활 드라마|미생 드라마|무빙 드라마|사랑의 불시착 드라마|궁 드라마|해를 품은 달 드라마|비밀의 숲 드라마|부부의 세계 드라마|육룡이 나르샤 드라마|작은 아씨들 드라마|커피프린스 1호점 드라마|슬기로운 감빵생활 드라마|밥 잘 사주는 예쁜 누나 드라마|나의 아저씨 드라마|사랑이 뭐길래 드라마|옷소매 붉은 끝동 드라마|눈물의 여왕 드라마|오징어 게임 드라마|더 글로리 드라마|SKY 캐슬 드라마|괴물 드라마|태양의 후예 드라마|폭싹 속았수다 드라마|동백꽃 필 무렵 드라마|드림하이 드라마|선덕여왕 드라마|오 나의 귀신님 드라마|전원일기 드라마|눈이 부시게 드라마|우리들의 블루스 드라마|가을동화 드라마|갯마을 차차차 드라마|재벌집 막내아들 드라마|이태원 클라쓰 드라마|넝쿨째 굴러온 당신 드라마|너는 내 운명 드라마|별에서 온 그대 드라마|추노 드라마|오아시스 드라마|킹덤 드라마|꽃보다 남자 드라마|괜찮아 사랑이야 드라마|백일의 낭군님 드라마|기황후 드라마|스타트업 드라마|아스달 연대기 드라마|아들과 딸 드라마|엄마가 뿔났다 드라마|디어 마이 프렌즈 드라마|장희빈 드라마|제빵왕 김탁구 드라마|오 삼광빌라 드라마|에덴의 동쪽 드라마|풍문으로 들었소 드라마|빈센조 드라마|사이코지만 괜찮아 드라마|스위트홈 드라마|뿌리깊은 나무 드라마|응답하라 1994 드라마|라이브 드라마|황후의 품격 드라마|공부의 신 드라마|신사의 품격 드라마|하이킥 짧은 다리의 역습 드라마|쓸쓸하고 찬란하神 도깨비 드라마|찬란한 유산 드라마|이브 드라마|화랑 드라마|미남이시네요 드라마|월계수 양복점 신사들 드라마|슈룹 드라마|봄밤 드라마|검색어를 입력하세요 WWW 드라마|여인천하 드라마|허준 드라마|거침없이 하이킥 드라마|이산 드라마|개소리 드라마|자이언트 드라마|그대 그리고 나 드라마|내 딸 금사월 드라마|청춘기록 드라마|펀치 드라마|최고다 이순신 드라마|스토브리그 드라마|옥탑방 왕세자 드라마|보고싶다 드라마|38사기동대 드라마'
  };
  const normWorkTitle = title => String(title || '').toLowerCase().replace(/[\s!·:：\-_~.,'"“”‘’()]/g, '');
  const KNOWN_WORK_CATEGORY_MAP = (() => {
    const map = {};
    Object.entries(KNOWN_WORK_CATEGORIES).forEach(([category, titles]) => {
      titles.split('|').forEach(title => { if (title.trim()) map[normWorkTitle(title)] = category; });
    });
    return map;
  })();
  function classifyActorWork(actor, work) {
    const title = Array.isArray(work) ? work[1] : work?.title;
    const part = Array.isArray(work) ? work[2] : work?.part;
    const cleanTitle = String(title || '').trim();
    if (!cleanTitle) return '기타';
    const siteShow = DATA.shows.find(w => w.title === cleanTitle);
    if (siteShow) return siteShow.type === '연극' ? '연극' : '뮤지컬';
    if (MOVIES.some(w => w.title === cleanTitle)) return '영화';
    const known = KNOWN_WORK_CATEGORY_MAP[normWorkTitle(cleanTitle)];
    if (known) return known;
    const compact = cleanTitle.replace(/\s/g, '');
    if (/뮤지컬/.test(compact)) return '뮤지컬';
    if (/^연극/.test(compact) || /연극$/.test(compact)) return '연극';
    if (/오페라|창극/.test(compact) && !/오페라의유령/.test(compact)) return '오페라';
    if (/시즌\d|드라마$/.test(compact)) return '시리즈';
    if (/영화$/.test(compact)) return '영화';
    const role = String(actor?.role || '');
    const fields = role.split('·').map(s => s.trim()).filter(Boolean);
    if (/소프라노|테너|바리톤|성악|오페라/.test(role)) return '오페라';
    if (fields.length === 1) {
      if (/뮤지컬/.test(fields[0])) return '뮤지컬';
      if (/연극/.test(fields[0])) return '연극';
      if (/영화/.test(fields[0])) return '영화';
      if (/드라마/.test(fields[0])) return '시리즈';
    }
    // 뮤지컬 중심 배우의 무대 작품은 뮤지컬로, 연극 중심 배우는 연극으로 가깝게 분류합니다.
    if (/^뮤지컬/.test(role)) return '뮤지컬';
    if (/^연극/.test(role) && !/영화|드라마/.test(role)) return '연극';
    if (/^드라마/.test(role) && !/영화/.test(role)) return '시리즈';
    if (/^영화/.test(role) && !/드라마/.test(role)) return '영화';
    // 영화·드라마를 오가는 배우는 알려진 시리즈가 아니면 영화 쪽으로 둡니다.
    if (/영화/.test(role) && /드라마/.test(role)) return '영화';
    if (/연극/.test(role)) return '연극';
    if (/뮤지컬/.test(role)) return '뮤지컬';
    return '기타';
  }
  function actorWorksByCategory(actor) {
    const grouped = Object.fromEntries(WORK_CATEGORIES.map(c => [c, []]));
    (actor.works || []).forEach(work => {
      const [year, title, part] = Array.isArray(work) ? work : [work.year, work.title, work.part];
      const category = classifyActorWork(actor, work);
      grouped[category].push({year, title, part, category});
    });
    WORK_CATEGORIES.forEach(c => grouped[c].sort((a, b) => (Number(b.year) || 0) - (Number(a.year) || 0)));
    return grouped;
  }
  // 배우 대표작 제목과 씬업 작품 DB를 연결합니다.
  // 띄어쓰기·부제 표기가 조금 달라도 같은 작품으로 확인되는 경우만 연결하고,
  // 같은 제목의 시즌이 여러 개면 대표작 연도와 가장 가까운 시즌을 고릅니다.
  function workMatchKey(title) {
    let key = normWorkTitle(title);
    key = key.replace(/^(뮤지컬|연극|오페라|영화|드라마)/, '');
    key = key.replace(/(뮤지컬|연극|오페라|영화|드라마|시리즈)$/, '');
    return key;
  }
  function registeredWorkForActorWork({year, title, category} = {}) {
    const key = workMatchKey(title);
    if (!key) return null;
    const categoryMatches = work => {
      if (category === '영화') return !!work.isMovie;
      if (category === '시리즈') return false;
      if (work.isMovie) return category === '기타';
      if (!category || category === '기타') return true;
      return work.type === category || (category === '뮤지컬' && !work.type);
    };
    const titleScore = work => {
      const candidateKey = workMatchKey(work.title);
      if (!candidateKey) return Infinity;
      if (candidateKey === key) return 0;
      const [shortKey, longKey] = key.length < candidateKey.length
        ? [key, candidateKey] : [candidateKey, key];
      if (!longKey.startsWith(shortKey)) return Infinity;
      const suffix = longKey.slice(shortKey.length);
      return /^(액터뮤지션|앤틀러스)?(더파이널|thefinal|final)?$/.test(suffix)
        || /^(더뮤지컬|내한공연|내한|앙코르|앵콜|리바이벌|시즌\d+)$/.test(suffix)
        || /^내한공연(부산|서울)$/.test(suffix)
        ? 1 : Infinity;
    };
    const actorYear = Number(year) || 0;
    const candidates = [...DATA.shows, ...MOVIES]
      .filter(categoryMatches)
      .map(work => ({work, score:titleScore(work), candidateYear:workYear(work) || 0}))
      .filter(item => Number.isFinite(item.score));
    candidates.sort((a, b) => {
      if (a.score !== b.score) return a.score - b.score;
      if (actorYear) {
        const yearGap = Math.abs((a.candidateYear || actorYear) - actorYear)
          - Math.abs((b.candidateYear || actorYear) - actorYear);
        if (yearGap) return yearGap;
      }
      const statusRank = work => workStatus(work) === 'current' ? 0
        : workStatus(work) === 'upcoming' ? 1 : 2;
      return statusRank(a.work) - statusRank(b.work)
        || b.candidateYear - a.candidateYear;
    });
    return candidates[0]?.work || null;
  }
  function filmographyHTML(actor) {
    const grouped = actorWorksByCategory(actor);
    const total = (actor.works || []).length;
    if (!total) return '<div class="empty">등록된 대표작이 없습니다.</div>';
    const summary = WORK_CATEGORIES.filter(c => grouped[c].length)
      .map(c => `<span class="filmography-chip">${c} <strong>${grouped[c].length}</strong></span>`).join('');
    const sections = WORK_CATEGORIES.filter(c => grouped[c].length).map(category => `
      <section class="work-cat-section" data-work-category="${category}" aria-label="${category} 작품">
        <h4>${category} <span>${grouped[category].length}편</span></h4>
        <div class="works-list">${grouped[category].map(({year, title, part}) => {
          const registeredWork = registeredWorkForActorWork({year, title, category});
          const inner = `<span class="year">${esc(year || '')}</span>
            <span class="work-item-main"><span class="title">${esc(title)}</span>
            ${part ? `<span class="part">${esc(part)}</span>` : ''}
            <span class="work-item-status">${registeredWork ? '작품 상세 보기' : '작품 정보 준비 중'}</span></span>
            <span class="work-item-arrow" aria-hidden="true">›</span>`;
          return registeredWork
            ? `<button class="work-item work-item-link" type="button" data-open-work="${esc(registeredWork.id)}"
                aria-label="${esc(title)} 작품 상세 보기">${inner}</button>`
            : `<button class="work-item work-item-link work-item-unregistered" type="button"
                data-open-unregistered-work="1" data-work-title="${esc(title)}"
                data-work-year="${esc(year || '')}" data-work-part="${esc(part || '')}"
                data-work-category="${esc(category)}" data-work-actor-id="${esc(actor.id || '')}"
                data-work-actor-name="${esc(actor.name || '')}"
                aria-label="${esc(title)} 작품 정보 준비 중 안내 보기">${inner}</button>`;
        }).join('')}</div>
      </section>`).join('');
    return `<div class="filmography-summary">${summary}</div>${sections}`;
  }
  // 아직 작품 DB에 없는 대표작도 죽은 클릭이 되지 않도록 기본 작품 안내 화면을 엽니다.
  function openUnregisteredWork({title, year, part, category, actorId, actorName} = {}) {
    const cleanTitle = String(title || '').trim();
    if (!cleanTitle) return;
    const registeredWork = registeredWorkForActorWork({year, title:cleanTitle, category});
    if (registeredWork) { openShow(registeredWork.id); return; }
    const cleanYear = String(year || '').trim();
    const cleanPart = String(part || '').trim();
    const cleanCategory = String(category || '기타').trim() || '기타';
    const cleanActorName = String(actorName || '').trim();
    const titleKey = workMatchKey(cleanTitle);
    const sameWorkActors = [];
    const seenActorIds = new Set();
    allActors().forEach(actor => {
      if (!actor?.id || seenActorIds.has(actor.id)) return;
      const matchedWork = (actor.works || []).map(work => Array.isArray(work)
        ? {year:work[0], title:work[1], part:work[2]}
        : {year:work.year, title:work.title, part:work.part})
        .find(work => workMatchKey(work.title) === titleKey
          && (!cleanYear || !work.year || String(work.year) === cleanYear)
          && (cleanCategory === '기타' || classifyActorWork(actor, [work.year, work.title, work.part]) === cleanCategory));
      if (!matchedWork) return;
      seenActorIds.add(actor.id);
      sameWorkActors.push({actor, part:matchedWork.part || ''});
    });
    sameWorkActors.sort((a, b) => Number(b.actor.id === actorId) - Number(a.actor.id === actorId)
      || String(a.actor.name || '').localeCompare(String(b.actor.name || ''), 'ko'));
    const sameWorkHTML = sameWorkActors.length ? `<div class="cast-grid">${sameWorkActors.slice(0, 18).map(({actor, part:role}) => `
      <button class="cast-card" type="button" data-open-actor="${esc(actor.id)}"
        aria-label="${esc(actor.name)} 배우 상세 보기">
        ${actor.image ? `<img src="${esc(actor.image)}" alt="${esc(actor.name)}" loading="lazy">`
          : `<span class="cast-initial">${esc(String(actor.name || '?').slice(0, 1))}</span>`}
        <span class="cast-name">${esc(actor.name)} ${studentBadgeHTML(actor)}</span>
        ${role ? `<span class="cast-role">${esc(role)} 역</span>` : ''}
      </button>`).join('')}</div>` : '';
    updateSeo({
      title: t3(`${cleanTitle} ${cleanCategory} | 씬업 scene up`,
        `${cleanTitle} | scene up`, `${cleanTitle} | scene up`),
      description: t3(`${cleanTitle} 작품 정보는 준비 중입니다. 씬업 scene up`,
        `Details for ${cleanTitle} are coming soon on scene up.`,
        `${cleanTitle}の作品情報は準備中です。scene up`)
    });
    $('#showOverlay').innerHTML = `<article class="detail-page unregistered-work-page">
      <div class="detail-topbar">
        <button class="detail-back" ${actorId ? `data-back-actor="${esc(actorId)}"` : 'data-close-overlay'}
          aria-label="뒤로가기">← 뒤로</button>
        <strong class="detail-topbar-title">${esc(cleanTitle)}</strong>
        <span class="detail-topbar-actions"></span>
      </div>
      <div class="detail-wrap unregistered-work-wrap">
        <p class="eyebrow">${esc(i18nWord(cleanCategory))}${cleanYear ? ` · ${esc(cleanYear)}` : ''}</p>
        <h2>${esc(cleanTitle)}</h2>
        <p class="detail-lead">${t3(
          '아직 씬업 작품 DB에 등록되지 않은 작품이에요.',
          'This work is not registered in the scene up database yet.',
          'まだscene upの作品データベースに登録されていない作品です。')}</p>
        ${infoGrid([
          ['배우', cleanActorName],
          ['배역', cleanPart ? `${cleanPart} 역` : ''],
          ['연도', cleanYear],
          ['분야', i18nWord(cleanCategory)],
          ['작품 정보 상태', t3('정보 준비 중', 'Details coming soon', '情報準備中')]
        ])}
        <section class="detail-section unregistered-work-notice">
          <h3>작품 정보 준비 중</h3>
          <p class="detail-body">${t3(
            '포스터·공연 기간·공연장·줄거리·캐스팅 정보를 확인해 차례로 추가하고 있어요. 작품이 등록되면 배우 대표작 카드에서 바로 작품 상세 페이지로 이동합니다.',
            'We are checking and adding the poster, dates, venue, synopsis, and cast. Once registered, this actor work card will open the full work page.',
            'ポスター・公演期間・劇場・あらすじ・キャスト情報を確認して順次追加しています。登録されると、俳優の代表作カードから作品詳細ページへ移動します。')}</p>
          <div class="detail-actions">
            ${actorId ? `<button class="btn btn-purple" type="button" data-open-actor="${esc(actorId)}">배우 프로필로 돌아가기</button>` : ''}
            <a class="btn btn-ghost" href="genres.html">작품 둘러보기</a>
            <a class="btn btn-ghost" href="contact.html">작품 정보 제보하기</a>
          </div>
        </section>
        ${sameWorkHTML ? `<section class="detail-section">
          <h3>이 작품에 출연한 배우</h3>
          <p class="detail-body unregistered-work-note">${t3(
            '씬업 배우 대표작 기록에서 같은 작품으로 확인된 배우입니다.',
            'Actors confirmed in this work from scene up actor records.',
            'scene upの俳優代表作記録で同じ作品に出演が確認された俳優です。')}</p>
          ${sameWorkHTML}
        </section>` : ''}
      </div>
    </article>`;
    $$('.overlay').forEach(o => { if (o.id !== 'showOverlay') o.classList.remove('open'); });
    openOverlay('#showOverlay');
    $('#showOverlay').scrollTop = 0;
    bindDetailLinks($('#showOverlay'));
    $$('[data-close-overlay]', $('#showOverlay')).forEach(btn =>
      btn.addEventListener('click', () => closeOneOverlay($('#showOverlay'))));
    $$('[data-back-actor]', $('#showOverlay')).forEach(btn =>
      btn.addEventListener('click', () => openActorDetail(btn.dataset.backActor)));
  }

  function actorAnalysis(actor) {
    const works = [...(actor.works || [])]
      .map(([year, title, part]) => ({year:Number(year) || 0, title, part}))
      .sort((a, b) => a.year - b.year);
    const debutMatch = String(actor.debut || '').match(/(19|20)\d{2}/);
    const debutYear = debutMatch ? Number(debutMatch[0]) : (works[0]?.year || 0);
    const thisYear = new Date().getFullYear();
    const careerYears = debutYear ? Math.max(1, thisYear - debutYear + 1) : 0;
    const latestYear = works.length ? works[works.length - 1].year : 0;
    const recentWorks = works.filter(w => w.year >= thisYear - 4);
    const fields = [...new Set(String(actor.role || '').split('·').map(s => s.trim()).filter(Boolean))];
    const currentWorks = Object.keys(SHOW_INFO)
      .filter(id => (SHOW_INFO[id].casting || []).some(c => c.name === actor.name))
      .map(id => workById(id)).filter(Boolean);
    const coCastNames = [...new Set(currentWorks.flatMap(w => castingNames(w)).filter(name => name !== actor.name))];
    const coCast = coCastNames.map(name => allActors().find(a => a.name === name)).filter(Boolean);

    const career = clampScore(careerYears * 2.4);
    const volume = clampScore(works.length / 8 * 100);
    const recency = latestYear ? clampScore(100 - Math.max(0, thisYear - latestYear) * 9 + recentWorks.length * 4) : 30;
    const buzz = clampScore(28 + Math.min(currentWorks.length, 3) * 18 + Math.min(works.length, 8) * 4
      + (favoriteActors().includes(actor.id) ? 12 : 0));
    const groupedWorks = actorWorksByCategory(actor);
    const categoryCounts = WORK_CATEGORIES.filter(c => groupedWorks[c].length)
      .map(c => ({category:c, count:groupedWorks[c].length}));
    const versatility = clampScore(30 + categoryCounts.length * 16);
    const axes = [
      {label:'경력', value:career},
      {label:'활동량', value:volume},
      {label:'최근 활동', value:recency},
      {label:'화제성', value:buzz},
      {label:'분야 다양성', value:versatility}
    ];
    const score = clampScore(career * 0.22 + volume * 0.22 + recency * 0.24 + buzz * 0.2 + versatility * 0.12);

    const fieldRows = categoryCounts.map(({category, count}) => ({
      label:category,
      value:clampScore(count / Math.max(works.length, 1) * 100),
      display:`${count}편`
    }));
    const decades = {};
    works.forEach(w => { if (w.year) { const d = `${Math.floor(w.year / 10) * 10}년대`; decades[d] = (decades[d] || 0) + 1; } });
    const decadeRows = Object.entries(decades).sort().map(([label, count]) => ({
      label, value:clampScore(count / Math.max(works.length, 1) * 100), display:`${count}편`
    }));

    const insights = [];
    if (categoryCounts.length) {
      const topCategory = [...categoryCounts].sort((a,b)=>b.count-a.count)[0];
      const breakdown = categoryCounts.length > 1
        ? ` (${categoryCounts.map(({category,count})=>t3(`${esc(category)} ${count}편`, `${esc(i18nWord(category))} ${count}`, `${esc(i18nWord(category))} ${count}作品`)).join(' · ')})` : '';
      insights.push({w:88, text:t3(
        `등록 대표작 기준 <strong>${esc(topCategory.category)}</strong> 작품이 ${topCategory.count}편으로 가장 많아요${breakdown}.`,
        `Based on registered key works, <strong>${esc(i18nWord(topCategory.category))}</strong> is the largest category with ${topCategory.count} works${breakdown}.`,
        `登録代表作基準では<strong>${esc(i18nWord(topCategory.category))}</strong>作品が${topCategory.count}作品で最も多いです${breakdown}。`)});
    } else if (fields.length) insights.push({w:88, text:t3(
      `<strong>${esc(fields[0])}</strong> 중심으로 활동하는 배우예요.`,
      `An actor mainly active in <strong>${esc(i18nWord(fields[0]))}</strong>.`,
      `<strong>${esc(i18nWord(fields[0]))}</strong>を中心に活動する俳優です。`)});
    if (careerYears >= 10) insights.push({w:82, text:t3(
      `${debutYear}년 데뷔해 <strong>${careerYears}년차</strong> 경력을 쌓아 왔어요.`,
      `Debuted in ${debutYear}, now in <strong>year ${careerYears}</strong> of their career.`,
      `${debutYear}年にデビューし、<strong>${careerYears}年目</strong>のキャリアを積んできました。`)});
    else if (careerYears) insights.push({w:72, text:t3(
      `${debutYear}년 데뷔한 <strong>${careerYears}년차</strong> 배우예요.`,
      `Debuted in ${debutYear}; now in <strong>year ${careerYears}</strong>.`,
      `${debutYear}年にデビューした<strong>${careerYears}年目</strong>の俳優です。`)});
    if (currentWorks.length) insights.push({w:96, text:t3(
      `지금 <strong>${esc(currentWorks[0].title)}</strong>${currentWorks.length > 1 ? ` 외 ${currentWorks.length - 1}편` : ''}에 출연 중이라 무대에서 만날 수 있어요.`,
      `Now appearing in <strong>${esc(currentWorks[0].title)}</strong>${currentWorks.length > 1 ? ` and ${currentWorks.length - 1} more` : ''} — you can see them on stage.`,
      `現在<strong>${esc(currentWorks[0].title)}</strong>${currentWorks.length > 1 ? `他${currentWorks.length - 1}作品` : ''}に出演中なので、舞台で会えます。`)});
    if (recentWorks.length >= 2) insights.push({w:80, text:t3(
      `최근 5년 사이 대표작 <strong>${recentWorks.length}편</strong>이 등록될 만큼 활발히 활동 중이에요.`,
      `Actively working, with <strong>${recentWorks.length} key works</strong> registered in the last five years.`,
      `最近5年間に代表作<strong>${recentWorks.length}作品</strong>が登録されるほど活発に活動中です。`)});
    else if (latestYear && thisYear - latestYear >= 5) insights.push({w:62, text:t3(
      `등록된 대표작 기준 최근 작품은 <strong>${latestYear}년</strong> 작품이에요.`,
      `Based on registered key works, the latest work is from <strong>${latestYear}</strong>.`,
      `登録代表作基準で最近の作品は<strong>${latestYear}年</strong>の作品です。`)});
    if (isStudentActor(actor)) insights.push({w:90, text:t3(
      `대학생 배우로 등록되어 있어요${studentInfoText(actor) ? ` (${esc(studentInfoText(actor))})` : ''}.`,
      `Registered as a student actor${studentInfoText(actor) ? ` (${esc(studentInfoText(actor))})` : ''}.`,
      `大学生俳優として登録されています${studentInfoText(actor) ? `（${esc(studentInfoText(actor))}）` : ''}。`)});
    if (works.length >= 6) insights.push({w:68, text:t3(
      `대표작 <strong>${works.length}편</strong>이 등록된 필모그래피가 탄탄한 배우예요.`,
      `A solid filmography, with <strong>${works.length} key works</strong> registered.`,
      `代表作<strong>${works.length}作品</strong>が登録された、フィルモグラフィーの厚い俳優です。`)});
    insights.sort((a, b) => b.w - a.w);

    const similar = allActors().filter(a => a.id !== actor.id).map(a => {
      const aFields = String(a.role || '').split('·').map(s => s.trim());
      const sharedFields = aFields.filter(f => fields.includes(f)).length;
      const aDebut = Number((String(a.debut || '').match(/(19|20)\d{2}/) || [])[0]) || 0;
      let s = sharedFields * 22;
      if (coCastNames.includes(a.name)) s += 46;
      if (debutYear && aDebut) s += Math.max(0, 18 - Math.abs(debutYear - aDebut));
      if (a.gender && actor.gender && a.gender === actor.gender) s += 6;
      const sharedField = aFields.find(f => fields.includes(f));
      const reason = coCastNames.includes(a.name) ? t3('함께 출연 중', 'Appearing together', '共演中')
        : sharedFields ? t3(`${sharedField} 분야`, `${i18nWord(sharedField)} field`, `${i18nWord(sharedField)}分野`)
        : t3('비슷한 시기 데뷔', 'Debuted around the same time', '同時期にデビュー');
      return {actor:a, score:s, reason};
    }).sort((a, b) => b.score - a.score).slice(0, 4);

    return {score, grade:gradeOf(score), axes, insights:insights.slice(0, 3).map(i => i.text),
      fieldRows, decadeRows, currentWorks, similar, careerYears, debutYear, latestYear, works};
  }

  function similarActorCardsHTML(similar) {
    if (!similar.length) return '';
    return `<div class="ai-similar-actors">${similar.map(({actor:a, reason}) => `
      <button class="ai-actor-card" type="button" data-open-actor="${esc(a.id)}">
        <img src="${esc(a.image)}" alt="${esc(a.name)}" loading="lazy">
        <strong>${esc(a.name)} ${studentBadgeHTML(a)}</strong>
        <small>${esc(a.role || '')}</small>
        <em>${esc(reason)}</em>
      </button>`).join('')}</div>`;
  }

  function aiActorSectionHTML(actor) {
    const analysis = actorAnalysis(actor);
    const stats = [
      ['데뷔 연차', analysis.careerYears ? `${analysis.careerYears}년차` : '정보 없음'],
      ['등록 대표작', `${analysis.works.length}편`],
      ['최근 대표작', analysis.latestYear ? `${analysis.latestYear}년` : '정보 없음'],
      ['출연 중인 작품', `${analysis.currentWorks.length}편`]
    ];
    return `<section class="ai-section ai-actor-section" aria-label="씬업 AI 분석">
      <div class="ai-head">
        <div><p class="eyebrow">Scene Up AI</p><h3>씬업 AI 분석</h3></div>
        <span class="ai-grade-badge">${analysis.grade}등급</span>
      </div>
      <div class="ai-card">
        <div class="ai-score-col">
          ${scoreRingHTML(analysis.score, '활동 지표')}
          <p class="ai-score-note">${esc(actorTypeLabel(actor))}${analysis.debutYear ? ` · ${analysis.debutYear}년 데뷔` : ''}</p>
        </div>
        <div class="ai-radar-col">${radarChartHTML(analysis.axes)}</div>
        <div class="ai-insight-col">
          <h4>핵심 인사이트</h4>
          ${aiInsightsHTML(analysis.insights)}
          <div class="ai-stat-grid">${stats.map(([k, v]) => `<div><span>${esc(k)}</span><strong>${esc(v)}</strong></div>`).join('')}</div>
        </div>
      </div>
      <div class="ai-two-col">
        <div><h4 class="ai-subhead">활동 분야 분포</h4>${analysis.fieldRows.length ? aiBarsHTML(analysis.fieldRows) : '<p class="muted">등록된 활동 분야가 없습니다.</p>'}</div>
        <div><h4 class="ai-subhead">필모그래피 타임라인</h4>${analysis.decadeRows.length ? aiBarsHTML(analysis.decadeRows) : '<p class="muted">등록된 대표작이 없습니다.</p>'}</div>
      </div>
      ${analysis.currentWorks.length ? `<h4 class="ai-subhead">지금 출연 중인 작품</h4>${similarWorkCardsHTML(analysis.currentWorks.map(w => ({work:w, reason:'출연 중'})))}` : ''}
      <h4 class="ai-subhead">함께 출연한 배우 · 비슷한 배우</h4>
      ${similarActorCardsHTML(analysis.similar)}
      <p class="ai-footnote">씬업에 등록된 배우 데이터(데뷔·대표작·활동 분야·현재 출연작 등)를 바탕으로 계산한 분석입니다.</p>
    </section>`;
  }

  // 상세 화면 안의 작품/배우 링크: 이전 화면을 닫고 새 상세만 전체 화면으로 엽니다.
  function bindDetailLinks(root) {
    if (!root) return;
    $$('[data-open-actor]', root).forEach(btn => btn.addEventListener('click', () => openActorDetail(btn.dataset.openActor)));
    $$('[data-open-cast]', root).forEach(btn => btn.addEventListener('click', () => openCastProfile(btn.dataset.openCast, btn.dataset.castRole, btn.dataset.castWork)));
    $$('[data-open-work]', root).forEach(btn => btn.addEventListener('click', () => openShow(btn.dataset.openWork)));
    $$('[data-open-unregistered-work]', root).forEach(btn => btn.addEventListener('click', () => openUnregisteredWork({
      title:btn.dataset.workTitle,
      year:btn.dataset.workYear,
      part:btn.dataset.workPart,
      category:btn.dataset.workCategory,
      actorId:btn.dataset.workActorId,
      actorName:btn.dataset.workActorName
    })));
  }

  // ---------- 배우 주요 장면 갤러리 + 라이트박스 ----------
  function actorGalleryItems(actor) {
    const items = [];
    const seen = new Set();
    const add = (src, title, caption, kind) => {
      if (!src || seen.has(src)) return;
      seen.add(src);
      items.push({src, title: title || actor.name, caption: caption || '', kind: kind || ''});
    };
    // 프로필 사진 (여러 장이면 전부)
    [actor.image, actor.photo, ...(actor.images || []), ...(actor.photos || [])]
      .forEach((src, i) => add(src, actor.name, i === 0 ? '프로필 사진' : `프로필 사진 ${i + 1}`, '프로필'));
    // 지금 출연 중인 작품 포스터
    Object.keys(SHOW_INFO).forEach(id => {
      const cast = (SHOW_INFO[id].casting || []).find(c => c.name === actor.name);
      const work = cast && workById(id);
      if (work?.poster) add(work.poster, work.title,
        `${work.year || ''}${cast.role ? ' · ' + cast.role + ' 역' : ''} · 출연 중`, '출연 중');
    });
    // 대표작 중 씬업 DB에 포스터가 있는 작품 (최신순)
    [...(actor.works || [])]
      .map(w => Array.isArray(w) ? {year:w[0], title:w[1], part:w[2]} : w)
      .sort((a, b) => (Number(b.year) || 0) - (Number(a.year) || 0))
      .forEach(({year, title, part}) => {
        const category = classifyActorWork(actor, [year, title, part]);
        const work = registeredWorkForActorWork({year, title, category});
        if (work?.poster) add(work.poster, title,
          `${year || work.year || ''}${part ? ' · ' + part : ''}`, category);
      });
    return items;
  }
  function actorGalleryHTML(actor) {
    const items = actorGalleryItems(actor);
    if (!items.length) return '';
    return `<section class="actor-gallery" aria-label="${esc(actor.name)} 주요 장면">
      <div class="actor-gallery-head">
        <div><p class="eyebrow">Gallery</p><h3>주요 장면</h3></div>
        <span class="actor-gallery-count">사진 ${items.length}장 · 눌러서 크게 보기</span>
      </div>
      <div class="actor-gallery-strip" role="list">
        ${items.map((item, i) => `
          <button type="button" class="actor-gallery-item" role="listitem" data-gallery-index="${i}"
            aria-label="${esc(item.title)} 사진 크게 보기">
            <img src="${esc(item.src)}" alt="${esc(item.title)}" loading="lazy" decoding="async">
            <span class="actor-gallery-caption">
              ${item.kind ? `<em>${esc(item.kind)}</em>` : ''}
              <strong>${esc(item.title)}</strong>
              ${item.caption ? `<small>${esc(item.caption)}</small>` : ''}
            </span>
          </button>`).join('')}
      </div>
    </section>`;
  }
  let lightboxState = null;
  function openLightbox(items, index) {
    if (!items.length) return;
    let box = $('#sceneupLightbox');
    if (!box) {
      document.body.insertAdjacentHTML('beforeend', `
        <div class="lightbox" id="sceneupLightbox" role="dialog" aria-modal="true" aria-label="사진 크게 보기" hidden>
          <button type="button" class="lightbox-close" aria-label="닫기">×</button>
          <button type="button" class="lightbox-nav lightbox-prev" aria-label="이전 사진">‹</button>
          <figure class="lightbox-figure">
            <img class="lightbox-img" alt="">
            <figcaption class="lightbox-caption"></figcaption>
          </figure>
          <button type="button" class="lightbox-nav lightbox-next" aria-label="다음 사진">›</button>
          <span class="lightbox-counter" aria-live="polite"></span>
        </div>`);
      box = $('#sceneupLightbox');
      box.querySelector('.lightbox-close').addEventListener('click', closeLightbox);
      box.querySelector('.lightbox-prev').addEventListener('click', () => stepLightbox(-1));
      box.querySelector('.lightbox-next').addEventListener('click', () => stepLightbox(1));
      box.addEventListener('click', e => { if (e.target === box) closeLightbox(); });
      let startX = null;
      box.addEventListener('pointerdown', e => { startX = e.clientX; });
      box.addEventListener('pointercancel', () => { startX = null; });
      box.addEventListener('pointerup', e => {
        if (startX === null) return;
        const dx = e.clientX - startX; startX = null;
        if (Math.abs(dx) > 48) stepLightbox(dx < 0 ? 1 : -1);
      });
    }
    lightboxState = {items, index};
    box.hidden = false;
    requestAnimationFrame(() => box.classList.add('open'));
    document.body.style.overflow = 'hidden';
    renderLightbox();
  }
  function renderLightbox() {
    if (!lightboxState) return;
    const {items, index} = lightboxState;
    const item = items[index];
    const box = $('#sceneupLightbox');
    const img = box.querySelector('.lightbox-img');
    img.src = item.src; // 원본 해상도 그대로 로드
    img.alt = item.title;
    box.querySelector('.lightbox-caption').innerHTML =
      `<strong>${esc(item.title)}</strong>${item.caption ? `<span>${esc(item.caption)}</span>` : ''}`;
    box.querySelector('.lightbox-counter').textContent = `${index + 1} / ${items.length}`;
    box.querySelector('.lightbox-prev').style.visibility = items.length > 1 ? '' : 'hidden';
    box.querySelector('.lightbox-next').style.visibility = items.length > 1 ? '' : 'hidden';
  }
  function stepLightbox(dir) {
    if (!lightboxState) return;
    const n = lightboxState.items.length;
    lightboxState.index = ((lightboxState.index + dir) % n + n) % n;
    renderLightbox();
  }
  function closeLightbox() {
    const box = $('#sceneupLightbox');
    if (!box || box.hidden) return;
    box.classList.remove('open');
    box.hidden = true;
    lightboxState = null;
    if (!$$('.overlay.open').length) document.body.style.overflow = '';
  }
  function bindActorGallery(actor, root) {
    const items = actorGalleryItems(actor);
    $$('[data-gallery-index]', root).forEach(btn =>
      btn.addEventListener('click', () => openLightbox(items, Number(btn.dataset.galleryIndex))));
  }

  // ---------- 배우 페이지 꾸미기 ----------
  // 등록한 본인이 자기 배우 페이지의 테마·배경·한줄 소개·갤러리·SNS·대표 영상을 꾸밉니다.
  // Supabase actor_page_customizations 테이블(schema-actor-customize.sql)이 준비되면 서버가 원본이고,
  // 실행 전·오프라인에서는 이 브라우저(localStorage)에 저장해 동작합니다.
  const ACTOR_THEMES = {
    purple:   {label:'씬업 퍼플', accent:'#a259e6', gradient:'linear-gradient(135deg,#2a1450,#12081f 60%)'},
    gold:     {label:'골드 무대', accent:'#e8b64c', gradient:'linear-gradient(135deg,#3a2a08,#171106 60%)'},
    rose:     {label:'로즈', accent:'#f06ba8', gradient:'linear-gradient(135deg,#45122c,#1c0713 60%)'},
    ocean:    {label:'오션', accent:'#4cc3e8', gradient:'linear-gradient(135deg,#0a2e42,#06141d 60%)'},
    forest:   {label:'포레스트', accent:'#5fd08a', gradient:'linear-gradient(135deg,#0e3524,#07170f 60%)'},
    mono:     {label:'모노', accent:'#e8e8ee', gradient:'linear-gradient(135deg,#26262e,#0c0c10 60%)'}
  };
  const actorStyleCache = {};   // actorId -> 꾸미기 설정
  const actorStyleDbState = {}; // actorId -> 'ok' | 'unavailable'
  const localActorStyles = () => storage.get('actorPageStyles', {});
  const safeHttpsUrl = safeExternalUrl;
  function normalizeActorStyle(raw = {}) {
    const theme = ACTOR_THEMES[raw.theme] ? raw.theme : 'purple';
    const accent = /^#[0-9a-f]{6}$/i.test(raw.accent || '') ? raw.accent : ACTOR_THEMES[theme].accent;
    const snsRaw = raw.sns || {};
    const sns = {};
    ['instagram','youtube','tiktok','x','website'].forEach(k => {
      let v = String(snsRaw[k] || '').trim();
      if (k === 'instagram' && v && !v.includes('.') && !v.includes('/')) v = `instagram.com/${v.replace(/^@/, '')}`;
      const url = safeHttpsUrl(v); if (url) sns[k] = url;
    });
    return {
      theme, accent,
      backgroundImage: safeImageSrc(raw.backgroundImage),
      headline: String(raw.headline || '').trim().slice(0, 80),
      gallery: (Array.isArray(raw.gallery) ? raw.gallery : []).map(safeImageSrc).filter(Boolean).slice(0, 8),
      sns,
      videoUrl: safeHttpsUrl(raw.videoUrl)
    };
  }
  const hasActorStyle = s => !!s && (s.theme !== 'purple' || s.backgroundImage || s.headline
    || s.gallery.length || Object.keys(s.sns).length || s.videoUrl);
  function actorStyleFor(actorId) {
    if (actorStyleCache[actorId]) return actorStyleCache[actorId];
    const local = localActorStyles()[actorId];
    return local ? normalizeActorStyle(local) : null;
  }
  async function loadActorStyleFromDb(actorId) {
    if (!dbAvailable() || !DB.client) { actorStyleDbState[actorId] = 'unavailable'; return false; }
    try {
      const {data, error} = await DB.client.from('actor_page_customizations')
        .select('style').eq('actor_key', actorId).maybeSingle();
      if (error) { actorStyleDbState[actorId] = 'unavailable'; return false; }
      actorStyleDbState[actorId] = 'ok';
      if (data?.style) {
        actorStyleCache[actorId] = normalizeActorStyle(data.style);
        return true;
      }
      return false;
    } catch { actorStyleDbState[actorId] = 'unavailable'; return false; }
  }
  async function saveActorStyle(actor, style) {
    const clean = normalizeActorStyle(style);
    actorStyleCache[actor.id] = clean;
    const all = localActorStyles(); all[actor.id] = clean;
    storage.set('actorPageStyles', all);
    let dbOk = false;
    if (dbLoggedIn() && DB.client) {
      const row = {actor_key: actor.id, user_id: dbUserId(),
        style: clean, updated_at: new Date().toISOString()};
      try {
        const res = await DB.client.from('actor_page_customizations')
          .upsert(row, {onConflict: 'actor_key'});
        dbOk = !res.error;
      } catch {}
      actorStyleDbState[actor.id] = dbOk ? 'ok' : 'unavailable';
    }
    return {style: clean, dbOk};
  }
  const canCustomizeActor = actor => !!getUser() && isMyActor(actor);
  const youtubeEmbedUrl = url => {
    const m = String(url || '').match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{6,})/);
    return m ? `https://www.youtube-nocookie.com/embed/${m[1]}` : '';
  };
  function actorCustomSectionsHTML(actor, style) {
    if (!style || !hasActorStyle(style)) return '';
    const snsLabels = {instagram:'인스타그램', youtube:'유튜브', tiktok:'틱톡', x:'X', website:'웹사이트'};
    const sns = Object.entries(style.sns).map(([k, url]) =>
      `<a class="actor-sns-chip" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${snsLabels[k]} ↗</a>`).join('');
    const embed = youtubeEmbedUrl(style.videoUrl);
    return `
      ${sns ? `<div class="actor-sns-row" aria-label="배우 SNS">${sns}</div>` : ''}
      ${style.gallery.length ? `<section class="actor-custom-gallery"><h3>사진 갤러리</h3>
        <div class="actor-custom-gallery-grid">${style.gallery.map((src, i) =>
          `<button type="button" class="actor-custom-photo" data-custom-photo="${i}" aria-label="갤러리 사진 ${i + 1} 크게 보기"><img src="${esc(src)}" alt="${esc(actor.name)} 갤러리 사진 ${i + 1}" loading="lazy"></button>`).join('')}</div></section>` : ''}
      ${embed ? `<section class="actor-custom-video"><h3>대표 영상</h3>
        <div class="actor-video-frame"><iframe src="${esc(embed)}" title="${esc(actor.name)} 대표 영상" loading="lazy" allow="accelerometer; autoplay; encrypted-media; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div></section>`
        : style.videoUrl ? `<div class="actor-sns-row"><a class="actor-sns-chip" href="${esc(style.videoUrl)}" target="_blank" rel="noopener noreferrer">대표 영상 보기 ↗</a></div>` : ''}`;
  }
  function applyActorStyleToDetail(actor) {
    const article = $('#actorOverlay .actor-detail-page');
    if (!article) return;
    const style = actorStyleFor(actor.id);
    const theme = ACTOR_THEMES[style?.theme || 'purple'];
    article.style.setProperty('--actor-accent', style?.accent || theme.accent);
    article.classList.toggle('actor-customized', hasActorStyle(style));
    const bg = article.querySelector('.actor-custom-bg');
    if (bg) {
      bg.style.background = style?.backgroundImage
        ? `linear-gradient(rgba(8,6,16,.72),rgba(8,6,16,.92)),url("${style.backgroundImage.replace(/"/g, '')}") center/cover`
        : theme.gradient;
    }
    const headline = article.querySelector('[data-actor-headline]');
    if (headline) { headline.textContent = style?.headline || ''; headline.hidden = !style?.headline; }
    const slot = article.querySelector('[data-actor-custom-sections]');
    if (slot) {
      slot.innerHTML = actorCustomSectionsHTML(actor, style);
      $$('[data-custom-photo]', slot).forEach(btn => btn.addEventListener('click', () => {
        const items = (style?.gallery || []).map(src => ({src, title: `${actor.name} 사진 갤러리`, caption: ''}));
        if (items.length) openLightbox(items, Number(btn.dataset.customPhoto) || 0);
      }));
    }
  }
  function actorCustomizePanelHTML(actor) {
    const style = actorStyleFor(actor.id) || normalizeActorStyle({});
    const themeChips = Object.entries(ACTOR_THEMES).map(([id, t]) =>
      `<label class="actor-theme-chip"><input type="radio" name="actorTheme" value="${id}" ${style.theme === id ? 'checked' : ''}><span style="--chip:${t.accent}">${t.label}</span></label>`).join('');
    return `<section class="actor-customize-panel" id="actorCustomizePanel" hidden aria-label="내 배우 페이지 꾸미기">
      <div class="panel-head"><div><p class="eyebrow">Customize</p><h3>내 배우 페이지 꾸미기</h3></div>
      <button type="button" class="btn btn-small btn-ghost" data-customize-close>닫기</button></div>
      <p class="panel-note" data-customize-note hidden>서버 저장이 아직 준비되지 않아 이 브라우저에 저장돼요. 꾸미기 테이블이 준비되면 모두에게 공개됩니다.</p>
      <form data-customize-form>
        <fieldset class="actor-customize-field"><legend>대표 색상 · 테마</legend>
          <div class="actor-theme-row">${themeChips}</div>
          <label class="actor-customize-color">포인트 색상 직접 선택
            <input type="color" name="accent" value="${esc(style.accent)}"></label>
        </fieldset>
        <label class="actor-customize-field">한줄 소개 강조
          <input class="field" name="headline" maxlength="80" value="${esc(style.headline)}" placeholder="예: 무대 위에서 가장 빛나는 순간을 만듭니다"></label>
        <label class="actor-customize-field">배경 이미지 주소 (비우면 테마 그라디언트)
          <input class="field" name="backgroundImage" inputmode="url" value="${esc(/^https:/.test(style.backgroundImage) ? style.backgroundImage : '')}" placeholder="https://…"></label>
        <div class="actor-customize-field"><span>사진 갤러리 (최대 8장)</span>
          <div class="actor-customize-gallery" data-customize-gallery></div>
          <label class="btn btn-ghost actor-customize-upload">＋ 사진 추가
            <input type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/heic,image/heif,image/avif" multiple data-customize-photos hidden></label>
        </div>
        <div class="actor-customize-grid">
          <label class="actor-customize-field">인스타그램
            <input class="field" name="snsInstagram" value="${esc(style.sns.instagram || '')}" placeholder="@아이디 또는 주소"></label>
          <label class="actor-customize-field">유튜브
            <input class="field" name="snsYoutube" inputmode="url" value="${esc(style.sns.youtube || '')}" placeholder="https://youtube.com/@…"></label>
          <label class="actor-customize-field">틱톡
            <input class="field" name="snsTiktok" inputmode="url" value="${esc(style.sns.tiktok || '')}" placeholder="https://tiktok.com/@…"></label>
          <label class="actor-customize-field">웹사이트
            <input class="field" name="snsWebsite" inputmode="url" value="${esc(style.sns.website || '')}" placeholder="https://…"></label>
        </div>
        <label class="actor-customize-field">대표 영상 링크 (유튜브면 페이지에서 바로 재생)
          <input class="field" name="videoUrl" inputmode="url" value="${esc(style.videoUrl)}" placeholder="https://youtube.com/watch?v=…"></label>
        <div class="actor-customize-actions">
          <button type="submit" class="btn btn-purple" data-customize-save>꾸미기 저장</button>
          <button type="button" class="btn btn-ghost" data-customize-reset>기본으로 되돌리기</button>
        </div>
      </form>
    </section>`;
  }
  function bindActorCustomize(actor) {
    const openBtns = $$('[data-customize-actor]', $('#actorOverlay'));
    const panel = $('#actorCustomizePanel');
    if (!panel || !openBtns.length) return;
    let gallery = [...(actorStyleFor(actor.id)?.gallery || [])];
    const galleryBox = panel.querySelector('[data-customize-gallery]');
    const renderGallery = () => {
      galleryBox.innerHTML = gallery.length ? gallery.map((src, i) =>
        `<span class="actor-customize-thumb"><img src="${esc(src)}" alt="갤러리 사진 ${i + 1}"><button type="button" data-customize-remove="${i}" aria-label="사진 ${i + 1} 삭제">×</button></span>`).join('')
        : '<p class="panel-note">아직 추가한 사진이 없어요.</p>';
      $$('[data-customize-remove]', galleryBox).forEach(btn => btn.addEventListener('click', () => {
        gallery.splice(Number(btn.dataset.customizeRemove), 1); renderGallery();
      }));
    };
    renderGallery();
    openBtns.forEach(btn => btn.addEventListener('click', () => {
      panel.hidden = !panel.hidden;
      if (!panel.hidden) panel.scrollIntoView({behavior: 'smooth', block: 'start'});
    }));
    panel.querySelector('[data-customize-close]').addEventListener('click', () => { panel.hidden = true; });
    panel.querySelector('[data-customize-photos]').addEventListener('change', e => {
      [...(e.target.files || [])].slice(0, 8 - gallery.length).forEach(file => {
        if (!isUploadableImage(file) || file.size > 15 * 1024 * 1024) return;
        const reader = new FileReader();
        reader.onload = () => {
          const img = new Image();
          img.onload = () => {
            if (!imageDimensionsOk(img)) return;
            const canvas = document.createElement('canvas');
            const scale = Math.min(1, 900 / Math.max(img.naturalWidth, img.naturalHeight));
            canvas.width = Math.round(img.naturalWidth * scale);
            canvas.height = Math.round(img.naturalHeight * scale);
            canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
            gallery.push(canvas.toDataURL('image/jpeg', 0.8));
            renderGallery();
          };
          img.src = reader.result;
        };
        reader.readAsDataURL(file);
      });
      e.target.value = '';
    });
    const form = panel.querySelector('[data-customize-form]');
    $$('input[name=actorTheme]', form).forEach(radio => radio.addEventListener('change', () => {
      if (form.elements.accent && ACTOR_THEMES[radio.value]) form.elements.accent.value = ACTOR_THEMES[radio.value].accent;
    }));
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const val = name => (form.elements[name]?.value || '').trim();
      const saveBtn = panel.querySelector('[data-customize-save]');
      saveBtn.disabled = true; saveBtn.textContent = '저장 중…';
      try {
        const {dbOk} = await saveActorStyle(actor, {
          theme: form.elements.actorTheme?.value || 'purple',
          accent: val('accent'), headline: val('headline'),
          backgroundImage: val('backgroundImage') || (/^data:image/.test(actorStyleFor(actor.id)?.backgroundImage || '') ? actorStyleFor(actor.id).backgroundImage : ''),
          gallery,
          sns: {instagram: val('snsInstagram'), youtube: val('snsYoutube'),
            tiktok: val('snsTiktok'), website: val('snsWebsite')},
          videoUrl: val('videoUrl')
        });
        applyActorStyleToDetail(actor);
        const note = panel.querySelector('[data-customize-note]');
        if (note) note.hidden = dbOk || !dbLoggedIn();
        toast(dbOk || !dbLoggedIn() ? '배우 페이지 꾸미기가 저장됐습니다.'
          : '이 브라우저에 저장됐습니다. 서버 연결 후 모두에게 공개됩니다.');
      } finally { saveBtn.disabled = false; saveBtn.textContent = '꾸미기 저장'; }
    });
    panel.querySelector('[data-customize-reset]').addEventListener('click', async () => {
      gallery = []; renderGallery();
      await saveActorStyle(actor, {});
      applyActorStyleToDetail(actor);
      toast('기본 디자인으로 되돌렸습니다.');
    });
  }

  function openActorDetail(id) {
    const actor = actorById(id); if (!actor) return;
    currentActor = id;
    actorSeo(actor);
    if (page === 'actors') {
      history.replaceState(null, '', `#${id}`);
      $$('[data-actor]').forEach(btn => btn.classList.toggle('active', btn.dataset.actor === id));
    }
    const fav = favoriteActors().includes(id);
    const rows = [['배우 구분', actor.actorType ? actorTypeLabel(actor) : ''], ['학교', isStudentActor(actor) ? actor.school : ''],
      ['학과', isStudentActor(actor) ? actor.department : ''], ['학년', isStudentActor(actor) ? actor.grade : ''],
      ['출생', actor.birth], ['소속사', actor.agency], ['데뷔', actor.debut], ['학력', actor.education], ['신체', actor.body], ['직업', actor.role]]
      .filter(([, v]) => v);
    const workTitleToId = title => [...DATA.shows, ...MOVIES].find(w => w.title === title)?.id;
    const mine = canCustomizeActor(actor);
    $('#actorOverlay').innerHTML = `<article class="detail-page actor-detail-page">
      <div class="actor-custom-bg" aria-hidden="true"></div>
      <div class="detail-topbar">
        <button class="detail-back" data-close-overlay aria-label="뒤로가기">← 뒤로</button>
        <strong class="detail-topbar-title">${esc(actor.name)}</strong>
        <span class="detail-topbar-actions">
          ${mine ? '<button class="btn btn-small btn-ghost" data-customize-actor>✎ 내 페이지 꾸미기</button>' : ''}
          <button class="btn btn-small btn-ghost" data-donate-actor="${esc(actor.id)}">♡ 후원하기</button>
          <button class="btn btn-small btn-purple" id="actorFavBtn">${fav ? '♥ 최애 배우' : '♡ 최애로 등록'}</button>
        </span>
      </div>
      <div class="detail-wrap actor-detail-wrap">
        <p class="actor-question">안녕하세요 배우 <span class="actor-accent-text">${esc(actor.name)}</span>님</p>
        <p class="actor-headline" data-actor-headline hidden></p>
        ${mine ? actorCustomizePanelHTML(actor) : ''}
        <div class="actor-card">
          <div class="actor-photo"><img src="${esc(actor.image)}" alt="${esc(actor.name)}">
            <div class="photo-name"><p>${esc(actor.role || '')}${studentBadgeHTML(actor)}</p><h2>${esc(actor.name)}</h2>${studentInfoText(actor) ? `<p class="photo-student-info">${esc(studentInfoText(actor))}</p>` : ''}</div>
          </div>
          <div class="actor-info">
            <p class="eyebrow">Profile</p>
            <p class="desc">${esc(actor.desc || '')}</p>
            <dl class="info-table">${rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
            <div class="actor-actions">
              <button class="btn btn-purple" data-actor-fav>${fav ? '♥ 최애 배우' : '♡ 최애로 등록'}</button>
              <button class="btn btn-ghost donation-open-btn" data-donate-actor="${esc(actor.id)}">♡ 후원하기</button>
              <a class="btn btn-ghost" href="genres.html">공연 보러 가기</a>
            </div>
            <p class="donation-profile-note">응원 메시지와 함께 후원하는 기능이 준비 중이에요.</p>
          </div>
        </div>
        <div data-actor-custom-sections></div>
        ${actorGalleryHTML(actor)}
        <div class="works">
          <h3>대표 작품</h3>
          <p class="sub">${esc(actor.name)} 배우의 작품을 뮤지컬 · 연극 · 오페라 · 영화 · 시리즈로 나눠 보여드려요.</p>
          ${filmographyHTML(actor)}
        </div>
        ${aiActorSectionHTML(actor)}
      </div>
    </article>`;
    // 작품 상세 등 다른 오버레이가 열려 있으면 닫아 겹쳐 보이지 않게 합니다.
    $$('.overlay').forEach(o => { if (o.id !== 'actorOverlay') o.classList.remove('open'); });
    openOverlay('#actorOverlay');
    $('#actorOverlay').scrollTop = 0;
    $$('[data-close-overlay]', $('#actorOverlay')).forEach(btn => btn.addEventListener('click', () => closeOneOverlay($('#actorOverlay'))));
    const syncFavButtons = () => {
      const nowFav = favoriteActors().includes(id);
      $$('#actorFavBtn, [data-actor-fav]', $('#actorOverlay')).forEach(b => b.textContent = nowFav ? '♥ 최애 배우' : '♡ 최애로 등록');
    };
    $$('#actorFavBtn, [data-actor-fav]', $('#actorOverlay')).forEach(btn =>
      btn.addEventListener('click', () => { if (toggleFavoriteActor(id)) syncFavButtons(); }));
    bindDetailLinks($('#actorOverlay'));
    bindActorGallery(actor, $('#actorOverlay'));
    $$('[data-donate-actor]', $('#actorOverlay')).forEach(btn =>
      btn.addEventListener('click', () => openDonationModal(btn.dataset.donateActor)));
    applyActorStyleToDetail(actor);
    bindActorCustomize(actor);
    loadActorStyleFromDb(actor.id).then(changed => {
      if (changed && currentActor === actor.id) applyActorStyleToDetail(actor);
    });
  }

  function openShow(id) {
    const show = workById(id); if (!show) return;
    updateSeo({
      title: t3(`${show.title} ${show.type || ''} | 씬업 scene up`,
        `${show.title} | scene up`, `${show.title} | scene up`),
      description: show.desc || show.long || `${show.title} 공연 정보 · 씬업 scene up`,
      url: `${SITE_ORIGIN}/genres.html#${encodeURIComponent(show.id)}`,
      image: show.poster,
      jsonLd: {'@context': 'https://schema.org',
        '@type': show.isMovie ? 'Movie' : 'TheaterEvent',
        name: show.title, description: show.desc || show.long || '',
        image: show.poster ? `${SITE_ORIGIN}/${String(show.poster).replace(/^\//, '')}` : undefined,
        location: show.venue ? {'@type': 'Place', name: show.venue} : undefined}
    });
    const views = workViews(); views[id] = (Number(views[id]) || 0) + 1; personalSet('workViews', views);
    const extra = SHOW_INFO[id] || {};
    const ticketUrl = safeExternalUrl(show.ticketUrl || extra.ticketUrl || '');
    const fav = favorites().includes(id);
    const isEnded = workStatus(show) === 'ended';
    const prices = (extra.prices && extra.prices.length) ? extra.prices
      : (show.price ? [{grade:'기본가', price:show.price}] : []);
    const minPrice = prices.length ? Math.min(...prices.map(p=>p.price||Infinity)) : 0;
    const rating = extra.rating || (!show.isMovie && show.rating ? show.rating : '');
    const runtimeText = show.runtime
      ? `${show.runtime}${extra.intermission ? ` (인터미션 ${extra.intermission}${extra.intermission==='없음'?'':' 포함'})` : ''}` : '';
    const heroMeta = show.isMovie ? [
      ['개봉일', show.releaseDate ? `${show.releaseDate} (${show.status||''})` : ''],
      ['감독', extra.director || show.director],
      ['장르', show.genreLabel || genreById(show.genre).name],
      ['러닝타임', show.runtime],
      ['관람등급', show.grade],
      ['예매율', show.rating ? show.rating + '%' : '']
    ] : [
      ['장소', show.venue],
      ['기간', show.date],
      ['공연 시간', runtimeText],
      ['관람 연령', show.grade],
      ['제작', extra.producer || show.producer],
      ['가격', minPrice && isFinite(minPrice) ? `${money(minPrice)}~` : '']
    ];
    const notices = [
      ...(extra.ticketOpen ? [`<li><strong>티켓 오픈</strong> ${esc(extra.ticketOpen)}</li>`] : []),
      ...((extra.notices||[]).map(n=>`<li>${esc(n)}</li>`))
    ].join('');
    const synopsis = extra.synopsis || show.long || show.desc || '';
    const casting = (extra.casting && extra.casting.length) ? extra.casting
      : (show.cast||[]).map(name=>({name}));
    const priceTable = prices.length ? `<div class="price-table">${prices.map((p,i)=>
      `<div class="price-row"><span class="seat-swatch" style="background:${GRADE_COLORS[i%GRADE_COLORS.length]}"></span><span class="price-grade">${esc(p.grade)}</span><strong>${p.price?money(p.price):'예매처 확인'}</strong></div>`).join('')}</div>` : '';
    const guideRows = show.isMovie ? [
      ['상영 일시', extra.performanceTime],
      ['감독', extra.director || show.director],
      ['제작/배급', extra.producer],
      ['PD', extra.credits?.pd], ['작가·극본', extra.credits?.writer],
      ['작곡·음악감독', extra.credits?.music], ['음향', extra.credits?.sound],
      ['조명', extra.credits?.lighting], ['무대', extra.credits?.stage],
      ['의상', extra.credits?.costume], ['분장', extra.credits?.makeup],
      ['영상', extra.credits?.video], ['기타 제작진', extra.credits?.etc],
      ['제작 국가', extra.country],
      ['언어', extra.language],
      ['관람등급', show.grade],
      ['러닝타임', show.runtime]
    ] : [
      ['공연 일시', extra.performanceTime],
      ['예매 가능 시간', extra.bookingDeadline],
      ['운영 시간', extra.schedule],
      ['티켓 수령', extra.ticketPickup],
      ['주최/주관', extra.host],
      ['제작', extra.producer || show.producer],
      ['PD', extra.credits?.pd], ['연출', extra.credits?.director],
      ['작가·극본', extra.credits?.writer], ['작곡·음악감독', extra.credits?.music],
      ['안무', extra.credits?.choreography], ['음향', extra.credits?.sound],
      ['조명', extra.credits?.lighting], ['무대', extra.credits?.stage],
      ['의상', extra.credits?.costume], ['분장', extra.credits?.makeup],
      ['영상', extra.credits?.video], ['소품', extra.credits?.props],
      ['무대감독', extra.credits?.stageManager], ['기획', extra.credits?.planning],
      ['홍보·마케팅', extra.credits?.marketing], ['기타 제작진', extra.credits?.etc],
      ['관람 연령', show.grade]
    ];
    const discountList = (extra.discounts||[]).length
      ? `<ul class="detail-list">${extra.discounts.map(d=>`<li>${esc(d)}</li>`).join('')}</ul>` : '';
    const realtimeBtn = ticketUrl
      ? `<a class="btn btn-primary" href="${esc(ticketUrl)}" target="_blank" rel="noopener noreferrer">${show.isMovie?'극장에서 상영시간·좌석 확인':'NOL 티켓에서 실시간 잔여석 확인'} ↗</a>` : '';
    const reserveSection = isEnded ? `<section class="detail-section" id="detailReserve"><h3>${show.isMovie?'종영된 작품이에요':'공연이 종료된 작품이에요'}</h3>
      <p class="detail-body">${esc(t3(
        `${show.year ? show.year + '년 ' : ''}${show.date ? show.date + ' ' : ''}${show.venue ? show.venue + '에서 ' : ''}${show.isMovie?'상영이 끝난 작품입니다.':'공연이 끝난 작품입니다.'} 관람하셨다면 기록으로 남겨보세요.`,
        `This ${show.isMovie ? 'movie has finished its run' : 'show has ended'}${show.date ? ` (${show.date})` : ''}${show.venue ? ` at ${show.venue}` : ''}. If you saw it, save it as a viewing record.`,
        `${show.date ? show.date + ' ' : ''}${show.venue ? show.venue + 'で' : ''}${show.isMovie ? '上映が終了した作品です。' : '公演が終了した作品です。'}観覧した場合は記録に残してみてください。`))}</p>
      <div class="reserve-row"><input class="field" id="watchedDetailDate" type="date" aria-label="관람 날짜"><select class="field" id="watchedDetailRating" aria-label="별점"><option value="">별점 선택</option><option value="5">★★★★★</option><option value="4">★★★★</option><option value="3">★★★</option><option value="2">★★</option><option value="1">★</option></select></div>
      <div class="detail-actions">
        <button class="btn btn-purple" id="watchedDetailBtn">관람 기록 등록</button>
        <button class="btn btn-ghost" data-detail-fav>${fav?'♥ 찜 취소':'♡ 찜하기'}</button>
      </div>
    </section>` : `<section class="detail-section" id="detailReserve"><h3>예매 안내</h3>
      <p class="detail-body">${ticketUrl
        ? (show.isMovie ? '상영시간과 좌석은 극장 예매 페이지에서 확인해주세요.'
          : '실시간 잔여석과 좌석 선택은 NOL 티켓 회차 선택 화면에서 확인할 수 있습니다.')
        : '예매처 링크를 준비 중입니다. 공연장·예매처 공지를 확인해주세요.'}</p>
      <div class="detail-actions">
        ${realtimeBtn}
        <button class="btn btn-ghost" data-detail-fav>${fav?'♥ 찜 취소':'♡ 찜하기'}</button>
      </div>
    </section>`;
    $('#showOverlay').innerHTML = `<article class="detail-page">
      <div class="detail-topbar">
        <button class="detail-back" data-close-overlay aria-label="뒤로가기">← 뒤로</button>
        <strong class="detail-topbar-title">${esc(show.title)}</strong>
        <span class="detail-topbar-actions">
          <button class="btn btn-small btn-ghost" data-detail-fav>${fav?'♥ 찜 취소':'♡ 찜하기'}</button>
          ${isEnded ? '<span class="btn btn-small btn-ghost" aria-disabled="true">공연 종료</span>'
            : ticketUrl ? `<a class="btn btn-small btn-purple" href="${esc(ticketUrl)}" target="_blank" rel="noopener noreferrer">NOL에서 예매 ↗</a>`
            : '<button class="btn btn-small btn-purple" data-scroll-reserve>예매 안내</button>'}
        </span>
      </div>
      <header class="detail-hero">
        ${show.poster?`<img class="detail-hero-bg" src="${esc(show.poster)}" alt="" aria-hidden="true">`:''}
        <div class="detail-hero-inner">
          <figure class="detail-poster-frame" style="${posterStyle(show)}">${show.poster?`<img src="${esc(show.poster)}" alt="${esc(show.title)} 포스터">`:posterInner(show)}</figure>
          <div class="detail-hero-copy">
            <p class="eyebrow">${esc(show.type)} · ${esc(show.genreLabel || genreById(show.genre).name)}</p>
            <h2>${esc(show.title)}</h2>
            ${show.subtitle?`<p class="detail-subtitle">${esc(show.subtitle)}</p>`:''}
            ${rating?`<p class="detail-rating">★ ${Number(rating).toFixed(1)} <span>관람객 평점</span></p>`:''}
            ${show.desc?`<p class="detail-lead">${esc(show.desc)}</p>`:''}
            ${infoGrid(heroMeta)}
            <div class="detail-actions">
              ${isEnded ? '<button class="btn btn-purple" data-scroll-reserve>관람 기록 등록</button>' : realtimeBtn}
              <button class="btn btn-ghost" data-detail-fav>${fav?'♥ 찜 취소':'♡ 찜하기'}</button>
            </div>
          </div>
        </div>
      </header>
      <div class="detail-wrap">
        ${notices?detailSection('오픈예정 · 공지사항', `<ul class="detail-list notice-list">${notices}</ul>`):''}
        ${detailSection(show.isMovie?'줄거리':'공연 소개', synopsis?`<p class="detail-body">${esc(synopsis)}</p>`:'')}
        ${aiWorkSectionHTML(show)}
        ${detailSection(show.isMovie?'출연 · 제작진':'캐스팅', castingHTML(casting, show))}
        ${!show.isMovie && priceTable?detailSection('가격', priceTable):''}
        ${!show.isMovie && !isEnded?detailSection('좌석 안내', `${seatDiagram(prices)}<div class="detail-actions" style="margin-top:18px">${realtimeBtn}</div>`):''}
        ${detailSection(show.isMovie?'상영 정보':'이용 안내', infoGrid(guideRows) + (discountList?`<h4 class="detail-subhead">할인 정보</h4>${discountList}`:''))}
        ${reserveSection}
        ${!show.isMovie && extra.cancelPolicy?detailSection('취소 · 환불 규정', `<p class="detail-body">${esc(extra.cancelPolicy)}</p>`):''}
        ${!show.isMovie?detailSection('장소', venueSectionHTML(show, extra)):''}
        ${commentsSectionHTML(show)}
      </div>
    </article>`;
    $$('.overlay').forEach(o=>{ if (o.id !== 'showOverlay') o.classList.remove('open'); });
    openOverlay('#showOverlay');
    $('#showOverlay').scrollTop = 0;
    bindDetailLinks($('#showOverlay'));
    bindComments(id);
    $$('[data-close-overlay]', $('#showOverlay')).forEach(btn=>btn.addEventListener('click', () => closeOneOverlay($('#showOverlay'))));
    $$('[data-scroll-reserve]', $('#showOverlay')).forEach(btn=>btn.addEventListener('click',()=>{
      $('#detailReserve')?.scrollIntoView({behavior:'smooth', block:'start'});
    }));
    $$('[data-detail-fav]', $('#showOverlay')).forEach(btn=>btn.addEventListener('click',()=>{
      if (!toggleFavorite(id)) return;
      const nowFav = favorites().includes(id);
      $$('[data-detail-fav]', $('#showOverlay')).forEach(b=>b.textContent = nowFav?'♥ 찜 취소':'♡ 찜하기');
    }));
    $('#watchedDetailBtn')?.addEventListener('click',()=>{
      const saveWatched = () => {
        const list = watchedRecords();
        list.unshift({
          id:`watched-${Date.now().toString(36)}${Math.floor(Math.random()*1e4).toString(36)}`,
          workId:id,
          date:$('#watchedDetailDate').value || '',
          venue:show.venue || '',
          seat:'',
          rating:$('#watchedDetailRating').value ? Number($('#watchedDetailRating').value) : '',
          comment:''
        });
        personalSet('watchedRecords', list);
        if (dbLoggedIn()) dbPush(DB.insertWatched(watchedToDb(list[0])).then(row => {
          if (row?.id) { list[0].dbId = row.id; personalSet('watchedRecords', list); }
        }));
        toast('관람 기록이 등록되었습니다. 마이페이지에서 확인할 수 있어요.');
      };
      if (!getUser()) { requireAuth('관람 기록을 남기려면 회원가입이 필요해요.', saveWatched); return; }
      saveWatched();
    });
  }

  let movieFilter = '전체';
  const HOME_SECTION_SUBS = {
    todaySub: '지금 예매 중인 공연을 순위별로 만나보세요. (NOL 티켓 2026.12.13 수집 기준)',
    topSub: '지금 가장 사랑받는 공연을 순위별로 모았습니다.',
    recentSub: '막 개막했거나 곧 개막하는 뮤지컬을 모았습니다. (NOL 티켓 2026.12.13 수집 기준)',
    movieSub: '지금 상영 중이거나 12월 개봉 예정인 영화를 모았습니다. (2026.12.13 수집 기준)'
  };
  function updateHomePersonalNotes(personalized, user) {
    Object.entries(HOME_SECTION_SUBS).forEach(([id, fallback]) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.textContent = personalized
        ? `${user.name}님의 취향 분석으로 정렬했어요. 취향 일치도가 높은 작품부터 보여드립니다.${id === 'topSub' ? ' 숫자는 전체 순위예요.' : ''}`
        : fallback;
    });
  }
  // ---------- 홈 히어로 슬라이더 (인기 작품 5개 자동 전환) ----------
  let heroTimer = null, heroIndex = 0, heroSlideIds = '', heroPaused = false;
  function heroWorks(profile, personalized) {
    const pool = DATA.shows.filter(s => workStatus(s) !== 'ended')
      .sort((a, b) => (workStatus(a) === 'upcoming') - (workStatus(b) === 'upcoming')
        || (a.rank || 99) - (b.rank || 99));
    const top = pool.slice(0, 10);
    const picked = personalized
      ? personalizedWorks(top, profile, true).slice(0, 5).map(x => x.work)
      : top.slice(0, 5);
    return picked.length ? picked : DATA.shows.slice(0, 5);
  }
  function renderHeroSlider(profile, personalized) {
    const root = $('#heroSlider'), slidesEl = $('#heroSlides'), dotsEl = $('#heroDots');
    if (!root || !slidesEl || !dotsEl) return;
    const works = heroWorks(profile, personalized);
    const ids = works.map(w => w.id).join(',');
    if (ids === heroSlideIds && slidesEl.children.length) return; // 재렌더 시 슬라이더 유지
    heroSlideIds = ids; heroIndex = 0;
    slidesEl.innerHTML = works.map((w, i) => `
      <article class="hero-slide${i === 0 ? ' active' : ''}" data-hero-slide="${esc(w.id)}" aria-hidden="${i !== 0}">
        <img class="hero-bg" src="${esc(w.heroImage || w.poster || '')}" alt="${esc(w.title)} 공연 장면" decoding="async"${i === 0 ? ' fetchpriority="high"' : ''}>
        <div class="hero-content">
          <span class="hero-badge">${esc(workStatusLabel(w))} · ${esc(genreById(w.genre).name)} ${esc(w.type)}</span>
          <h1>${esc(w.title)}${w.subtitle ? `<small>${esc(String(w.subtitle).toUpperCase())}</small>` : ''}</h1>
          <p class="hero-lead">${esc(w.desc || '')}</p>
          <p class="hero-desc">${esc(w.venue || '')}${w.date ? ' · ' + esc(w.date) : ''}</p>
          <div class="hero-actions">
            <button type="button" class="btn btn-primary" data-hero-open="${esc(w.id)}">▶ 상세 보기</button>
            <a class="btn btn-ghost" href="genres.html#${esc(w.genre)}">${esc(genreById(w.genre).name)} 작품 더 보기</a>
          </div>
        </div>
      </article>`).join('');
    dotsEl.innerHTML = works.map((w, i) =>
      `<button type="button" class="hero-dot${i === 0 ? ' active' : ''}" data-hero-dot="${i}" role="tab" aria-label="${esc(w.title)} 슬라이드" aria-selected="${i === 0}"></button>`).join('');
    const slides = $$('.hero-slide', slidesEl), dots = $$('.hero-dot', dotsEl);
    const go = (next, user) => {
      heroIndex = ((next % slides.length) + slides.length) % slides.length;
      slides.forEach((s, i) => { s.classList.toggle('active', i === heroIndex); s.setAttribute('aria-hidden', i !== heroIndex); });
      dots.forEach((d, i) => { d.classList.toggle('active', i === heroIndex); d.setAttribute('aria-selected', i === heroIndex); });
      if (user) restart();
    };
    const restart = () => {
      clearInterval(heroTimer);
      if (slides.length < 2) return;
      heroTimer = setInterval(() => { if (!heroPaused && !document.hidden) go(heroIndex + 1); }, 5000);
    };
    root._heroGo = go;
    $$('[data-hero-open]', slidesEl).forEach(btn =>
      btn.addEventListener('click', () => openShow(btn.dataset.heroOpen)));
    dots.forEach(d => d.addEventListener('click', () => go(Number(d.dataset.heroDot), true)));
    const prev = $('#heroPrev'), nextBtn = $('#heroNext');
    if (prev) prev.onclick = () => go(heroIndex - 1, true);
    if (nextBtn) nextBtn.onclick = () => go(heroIndex + 1, true);
    root.onmouseenter = () => { heroPaused = true; };
    root.onmouseleave = () => { heroPaused = false; };
    root.onfocusin = () => { heroPaused = true; };
    root.onfocusout = () => { heroPaused = false; };
    // 스와이프/드래그: 손가락을 따라 살짝 움직이다 놓으면 전환됩니다.
    let startX = null, startY = null, heroDragged = false;
    const resetHeroDrag = animate => {
      slidesEl.style.transition = animate ? 'transform .45s cubic-bezier(.22,1,.36,1)' : 'none';
      slidesEl.style.transform = '';
    };
    root.onpointerdown = e => { startX = e.clientX; startY = e.clientY; heroDragged = false; };
    root.onpointermove = e => {
      if (startX === null) return;
      const dx = e.clientX - startX, dy = e.clientY - startY;
      if (Math.abs(dx) < 8 || Math.abs(dx) <= Math.abs(dy)) return;
      heroDragged = true;
      slidesEl.style.transition = 'none';
      slidesEl.style.transform = `translate3d(${dx * 0.18}px,0,0)`;
    };
    root.onpointercancel = () => { startX = null; startY = null; resetHeroDrag(true); };
    root.onpointerup = e => {
      if (startX === null) return;
      const dx = e.clientX - startX; startX = null; startY = null;
      resetHeroDrag(true);
      if (Math.abs(dx) > 48) go(heroIndex + (dx < 0 ? 1 : -1), true);
    };
    if (root._heroClickGuard) root.removeEventListener('click', root._heroClickGuard, true);
    root._heroClickGuard = e => {
      if (!heroDragged) return;
      heroDragged = false;
      e.preventDefault(); e.stopPropagation();
    };
    root.addEventListener('click', root._heroClickGuard, true);
    root.onkeydown = e => {
      if (e.key === 'ArrowLeft') go(heroIndex - 1, true);
      if (e.key === 'ArrowRight') go(heroIndex + 1, true);
    };
    restart();
  }

  let homeRevealInitialized = false;
  function initHomeSectionReveal() {
    if (page !== 'home' || homeRevealInitialized) return;
    const sections = $$('.home-reveal-section');
    if (!sections.length) return;
    homeRevealInitialized = true;
    document.body.classList.add('home-reveal-ready');

    const reduced = window.matchMedia
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      sections.forEach(section => section.classList.add('is-revealed'));
      return;
    }

    // 아이패드에 트랙패드가 연결돼 hover/pointer 값이 데스크톱처럼 나와도
    // 터치 가능한 기기에서는 전용 모션을 쓰도록 maxTouchPoints까지 확인합니다.
    const touchLike = Boolean(
      (window.matchMedia
        && window.matchMedia('(hover: none), (pointer: coarse)').matches)
      || navigator.maxTouchPoints > 0
      || window.innerWidth <= 1180
    );
    if (touchLike) document.body.classList.add('home-reveal-touch');

    let observer = null;
    let checkQueued = false;
    let splashRetryQueued = false;
    const targetSelector = '.section-head,.recommend-banner,.recommend-row-head,.chips,.today-main,.today-item,.show-card,.strip-actor';
    const revealTargets = section => $$(targetSelector, section);

    const reset = section => {
      if (!section.classList.contains('is-revealed')
          && !section.classList.contains('is-revealing')) return;
      section._homeRevealToken = (section._homeRevealToken || 0) + 1;
      section.classList.remove('is-revealed', 'is-revealing');
      revealTargets(section).forEach(target =>
        target.style.removeProperty('--home-reveal-delay'));
    };

    const reveal = section => {
      if (section.classList.contains('is-revealed')
          || section.classList.contains('is-revealing')) return;
      const token = (section._homeRevealToken || 0) + 1;
      section._homeRevealToken = token;
      const targets = revealTargets(section);
      const step = touchLike ? 65 : 55;
      const maxDelay = touchLike ? 455 : 440;
      targets.forEach((target, index) => {
        target.style.setProperty('--home-reveal-delay',
          `${Math.min(index * step, maxDelay)}ms`);
      });

      // 터치 기기에서는 CSS transition 타이밍에 기대지 않고
      // is-revealing이 붙는 순간 keyframes 애니메이션이 바로 시작됩니다.
      section.classList.add('is-revealing');
      void section.offsetWidth;
      requestAnimationFrame(() => {
        if (section._homeRevealToken === token) {
          section.classList.add('is-revealed');
        }
      });
      window.setTimeout(() => {
        if (section._homeRevealToken === token) {
          section.classList.add('is-revealed');
        }
      }, 180);
      window.setTimeout(() => {
        if (section._homeRevealToken !== token) return;
        section.classList.remove('is-revealing');
        targets.forEach(target =>
          target.style.removeProperty('--home-reveal-delay'));
      }, 2100);
    };

    const checkVisibleSections = () => {
      checkQueued = false;

      // 인트로 스플래시 뒤에서 모션이 먼저 끝나버리지 않게 잠시 기다립니다.
      if (document.body.classList.contains('splash-active')) {
        if (!splashRetryQueued) {
          splashRetryQueued = true;
          window.setTimeout(() => {
            splashRetryQueued = false;
            queueCheck();
          }, 140);
        }
        return;
      }

      const viewportHeight = (window.visualViewport && window.visualViewport.height)
        || window.innerHeight
        || document.documentElement.clientHeight;
      // 기존 88%보다 조금 더 들어온 뒤 시작해야 스크롤 중에도
      // 섹션이 눈앞에 있을 때 모션이 진행되는 모습을 볼 수 있습니다.
      const triggerLine = viewportHeight * (touchLike ? 0.86 : 0.92);

      sections.forEach(section => {
        const rect = section.getBoundingClientRect();
        // 완전히 화면 밖으로 나간 섹션은 초기화해, 다시 들어올 때
        // 모션이 재생됩니다. 처음 한 번만 재생돼 놓치는 일을 막습니다.
        if (rect.bottom < -90 || rect.top > viewportHeight + 90) {
          reset(section);
          return;
        }
        if (rect.top <= triggerLine && rect.bottom > 0) reveal(section);
      });
    };

    function queueCheck() {
      if (checkQueued) return;
      checkQueued = true;
      requestAnimationFrame(checkVisibleSections);
    }

    if ('IntersectionObserver' in window) {
      observer = new IntersectionObserver(queueCheck, {
        threshold: [0, 0.01, 0.08],
        rootMargin: touchLike ? '90px 0px -14% 0px' : '90px 0px -8% 0px'
      });
      sections.forEach(section => observer.observe(section));
    }

    // IntersectionObserver가 없거나 터치 관성 스크롤 중 콜백이 늦어져도
    // 스크롤·회전·주소창 높이 변화에 맞춰 섹션이 반드시 등장하게 합니다.
    window.addEventListener('scroll', queueCheck, { passive: true });
    window.addEventListener('touchend', queueCheck, { passive: true });
    window.addEventListener('resize', queueCheck, { passive: true });
    window.addEventListener('orientationchange', queueCheck, { passive: true });
    window.addEventListener('pageshow', queueCheck);
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', queueCheck, { passive: true });
      window.visualViewport.addEventListener('scroll', queueCheck, { passive: true });
    }

    queueCheck();
    window.setTimeout(queueCheck, 450);
    window.setTimeout(queueCheck, 1400);
  }

  function renderHome() {
    renderRecommend();
    const user = getUser();
    const profile = tasteProfile();
    const personalized = hasTasteSignal(profile);
    updateHomePersonalNotes(personalized, user);
    renderHeroSlider(profile, personalized);
    const ranked = [...DATA.shows].sort((a,b)=>(a.rank||99)-(b.rank||99));
    const todayList = $('#todayList');
    if (todayList) {
      // 개인화 시: 상위 10개 중 오늘의 메인 작품을 뺀 풀에서 취향 매칭 순으로 5개 선정
      const todayPool = ranked.slice(0,10).filter(s=>s.id!=='phantom-of-the-opera');
      const todayItems = personalized
        ? personalizedWorks(todayPool, profile, true).slice(0,5)
        : ranked.slice(1,6).map(work=>({work, match:null}));
      todayList.innerHTML = todayItems.map(({work:s, match})=>`<button class="today-item" data-open-show="${esc(s.id)}"${match != null ? ` data-match="${Number(match) || 0}"` : ''}><span class="today-rank">${esc(s.rank||'')}</span><span><h3>${esc(s.title)}${match >= 60 ? `<span class="match-chip">취향 일치 ${Number(match) || 0}%</span>` : ''}</h3><p>${esc(s.venue||'')} · ${esc(genreById(s.genre).name)} · ${esc(s.date||'')}</p></span></button>`).join('');
    }
    const topGrid = $('#topGrid');
    if (topGrid) topGrid.innerHTML = personalizedWorks(ranked.slice(0,10), profile, personalized)
      .map(({work, match})=>showCard(work,true,{match})).join('');
    const chips = $('#genreChips');
    if (chips) {
      const allWorks = [...DATA.shows, ...MOVIES];
      const subChips = SUB_GENRES
        .map(g => ({...g, count: allWorks.filter(w => workHasSubGenre(w, g.id)).length}))
        .filter(g => g.count > 0)
        .sort((a, b) => b.count - a.count).slice(0, 10);
      chips.innerHTML = DATA.genres.map(g=>`<a class="chip chip-genre" href="genres.html#${g.id}"><img src="assets/genre-${g.id}.jpg" alt="" loading="lazy">${g.name}</a>`).join('')
        + subChips.map(g=>`<a class="chip chip-subgenre" href="genres.html#all/${g.id}">${g.name} <small>${g.count}</small></a>`).join('');
    }
    const recentGrid = $('#recentMusicalGrid');
    if (recentGrid) recentGrid.innerHTML = personalizedWorks(DATA.shows.filter(s=>s.recent), profile, personalized)
      .map(({work, match})=>showCard(work,false,{match})).join('');
    const movieChips = $('#movieChips');
    if (movieChips) {
      movieChips.innerHTML = ['전체','상영 중','개봉 예정'].map(f=>`<button type="button" class="chip ${movieFilter===f?'active':''}" data-movie-filter="${f}">${f}</button>`).join('');
      $$('[data-movie-filter]', movieChips).forEach(btn=>btn.addEventListener('click',()=>{ movieFilter = btn.dataset.movieFilter; renderHome(); }));
    }
    const movieGrid = $('#movieGrid');
    if (movieGrid) movieGrid.innerHTML = personalizedWorks(
      MOVIES.filter(m=>movieFilter==='전체' || m.status===movieFilter), profile, personalized)
      .map(({work, match})=>showCard(work,false,{match})).join('');
    const strip = $('#homeActors');
    if (strip) strip.innerHTML = listedActors().slice(0,24).map(a=>`<a class="strip-actor" href="actors.html#${esc(a.id)}"><span class="strip-photo"><img src="${esc(a.image)}" alt="${esc(a.name)}" loading="lazy">${studentBadgeHTML(a)}</span><span>${esc(a.name)}</span><small>${esc(studentInfoText(a) || ((a.works&&a.works[a.works.length-1])?a.works[a.works.length-1][1]:''))}</small></a>`).join('');
    bindShowCards();
    initHomeSectionReveal();
  }

  const [hashGenre, hashSub] = location.hash.replace('#','').split('/');
  let currentGenre = hashGenre || 'all';
  let currentSubGenre = subGenreById(hashSub) ? hashSub : '';
  let genreStatusFilter = 'all';
  let genreYearFilter = 'all';
  let genreSort = 'popular';
  if (currentGenre !== 'all' && !DATA.genres.find(g=>g.id===currentGenre)) currentGenre = 'all';
  function renderGenres() {
    $('#genreRail').innerHTML = DATA.genres.map(g=>{
      const count = [...DATA.shows, ...MOVIES].filter(s=>s.genre===g.id).length;
      return `<button class="genre-tile ${g.id===currentGenre?'active':''}" data-genre="${g.id}" style="--g1:${g.theme}"><img class="genre-tile-img" src="assets/genre-${g.id}.jpg" alt="${g.name} 대표 이미지" loading="lazy"><span>${g.name}</span><small>${count}개의 작품</small></button>`;
    }).join('');
    $('#genreSide').innerHTML = `<button class="${currentGenre==='all'?'active':''}" data-genre="all">전체 장르</button>`
      + DATA.genres.map(g=>`<button class="${g.id===currentGenre?'active':''}" data-genre="${g.id}">${g.name}</button>`).join('');
    $$('[data-genre]').forEach(btn=>btn.addEventListener('click',()=>selectGenre(btn.dataset.genre,true)));
    $$('[data-work-status]').forEach(btn=>btn.addEventListener('click',()=>{
      genreStatusFilter = btn.dataset.workStatus; renderGenreShows(currentGenre);
    }));
    $$('[data-work-sort]').forEach(btn=>btn.addEventListener('click',()=>{
      genreSort = btn.dataset.workSort; renderGenreShows(currentGenre);
    }));
    const yearBox = $('#genreYearFilter');
    if (yearBox) {
      const years = [...new Set([...DATA.shows, ...MOVIES].map(workYear).filter(Boolean))].sort((a,b)=>b-a);
      yearBox.innerHTML = ['all', ...years].map(y=>`<button type="button" data-work-year="${y}" class="${String(genreYearFilter)===String(y)?'active':''}">${y==='all'?'전체 연도':y}</button>`).join('');
      $$('[data-work-year]', yearBox).forEach(btn=>btn.addEventListener('click',()=>{
        genreYearFilter = btn.dataset.workYear; renderGenreShows(currentGenre);
      }));
    }
    selectGenre(currentGenre,false,true);
  }
  function selectGenre(id, scroll, keepSub) {
    currentGenre = id;
    if (!keepSub) currentSubGenre = '';
    const genre = id === 'all'
      ? {name:'전체 장르', copy:'세분 장르로 더 잘게 골라보세요.', theme:'#17102c', accent:'#bf5af2'}
      : genreById(id);
    document.documentElement.style.setProperty('--theme', genre.theme);
    document.documentElement.style.setProperty('--accent', genre.accent);
    history.replaceState(null,'',`#${id}${currentSubGenre ? '/' + currentSubGenre : ''}`);
    $$('[data-genre]').forEach(btn=>btn.classList.toggle('active',btn.dataset.genre===id));
    const sub = subGenreById(currentSubGenre);
    $('#genreTitle').textContent = sub ? `${genre.name} · ${sub.name}` : genre.name;
    $('#genreCopy').textContent = sub ? sub.copy : genre.copy;
    renderGenreShows(id);
    if (scroll) $('#genreResults').scrollIntoView({behavior:'smooth',block:'start'});
  }
  function renderSubGenreChips(id) {
    const box = $('#genreSubFilter');
    if (!box) return;
    const pool = [...DATA.shows, ...MOVIES].filter(s => id === 'all' || s.genre === id);
    const subs = SUB_GENRES
      .map(g => ({...g, count: pool.filter(w => workHasSubGenre(w, g.id)).length}))
      .filter(g => g.count > 0);
    if (currentSubGenre && !subs.some(g => g.id === currentSubGenre)) currentSubGenre = '';
    box.innerHTML = `<button type="button" data-sub-genre="" class="${!currentSubGenre ? 'active' : ''}">세분 장르 전체</button>`
      + subs.map(g => `<button type="button" data-sub-genre="${g.id}" class="${g.id === currentSubGenre ? 'active' : ''}">${g.name} <small>${g.count}</small></button>`).join('');
    $$('[data-sub-genre]', box).forEach(btn => btn.addEventListener('click', () => {
      currentSubGenre = btn.dataset.subGenre;
      selectGenre(currentGenre, false, true);
    }));
  }
  function renderGenreShows(id) {
    renderSubGenreChips(id);
    const all = [...DATA.shows, ...MOVIES]
      .filter(s => (id === 'all' || s.genre === id) && workHasSubGenre(s, currentSubGenre));
    const views = workViews();
    const popularity = work => (work.isMovie ? (Number(work.rating) || 0) : Math.max(0, 100 - (Number(work.rank) || 100)))
      + (favorites().includes(work.id) ? 20 : 0);
    const startTime = work => workDateRange(work).start?.getTime() || 0;
    const list = all
      .filter(work => genreStatusFilter === 'all' || workStatus(work) === genreStatusFilter)
      .filter(work => genreYearFilter === 'all' || workYear(work) === Number(genreYearFilter))
      .sort((a,b) => {
        if (genreSort === 'latest') return startTime(b) - startTime(a) || popularity(b) - popularity(a);
        if (genreSort === 'views') return (Number(views[b.id]) || 0) - (Number(views[a.id]) || 0) || popularity(b) - popularity(a);
        return popularity(b) - popularity(a) || startTime(b) - startTime(a);
      });
    $$('[data-work-status]').forEach(btn=>btn.classList.toggle('active', btn.dataset.workStatus === genreStatusFilter));
    $$('[data-work-sort]').forEach(btn=>btn.classList.toggle('active', btn.dataset.workSort === genreSort));
    $$('[data-work-year]').forEach(btn=>btn.classList.toggle('active', btn.dataset.workYear === String(genreYearFilter)));
    const statusText = {all:'전체', current:'현재 공연 중', upcoming:'공연·개봉 예정', ended:'종료된 공연'}[genreStatusFilter];
    const sortText = {popular:'인기순', latest:'최신순', views:'조회순'}[genreSort];
    const subName = subGenreById(currentSubGenre)?.name;
    $('#genreCount').textContent = `${subName ? subName + ' · ' : ''}${genreYearFilter==='all'?'':genreYearFilter+'년 · '}${statusText} ${list.length}개의 작품 · ${sortText}`;
    $('#genreGrid').innerHTML = list.length ? list.map(s=>showCard(s,false,{showViews:true})).join('')
      : `<div class="empty genre-empty"><strong>${statusText} 작품이 없습니다.</strong><span>다른 연도, 상태나 장르를 선택해보세요.</span></div>`;
    bindShowCards($('#genreGrid'));
  }
  let currentActor = location.hash.replace('#','') || (DATA.actors[0] && DATA.actors[0].id);
  if (!actorById(currentActor)) currentActor = DATA.actors[0].id;
  let actorFilter = 'all';
  let actorQuery = '';
  let actorInitial = '전체';
  let actorShown = 48;
  const INITIALS = ['ㄱ','ㄲ','ㄴ','ㄷ','ㄸ','ㄹ','ㅁ','ㅂ','ㅃ','ㅅ','ㅆ','ㅇ','ㅈ','ㅉ','ㅊ','ㅋ','ㅌ','ㅍ','ㅎ'];
  const initialOf = name => { const c = name.charCodeAt(0) - 0xAC00; return (c >= 0 && c < 11172) ? INITIALS[Math.floor(c / 588)] : ''; };
  function visibleActors() {
    return allActors().filter(a=>{
      // 새로 등록한 배우는 검색할 때(또는 내 최애 목록에서)만 보입니다.
      if (a.hiddenFromList && !actorQuery && !['fav','student','rookie'].includes(actorFilter)) return false;
      if (actorFilter==='male' && a.gender!=='male') return false;
      if (actorFilter==='female' && a.gender!=='female') return false;
      if (actorFilter==='student' && !isStudentActor(a)) return false;
      if (actorFilter==='rookie' && !isRookieActor(a)) return false;
      if (actorFilter==='fav' && !favoriteActors().includes(a.id)) return false;
      if (actorInitial !== '전체' && initialOf(a.name) !== actorInitial) return false;
      if (actorQuery && ![a.name,a.role,actorTypeLabel(a),a.school,a.department,...(a.works||[]).map(w=>w[1])].join(' ').toLowerCase().includes(actorQuery)) return false;
      return true;
    });
  }
  function renderActors() {
    const list = visibleActors();
    const favs = favoriteActors();
    $('#actorCount').textContent = `전체 ${allActors().length}명 중 ${list.length}명`;
    const pageList = list.slice(0, actorShown);
    $('#actorGrid').innerHTML = pageList.length ? pageList.map(a=>`
      <button class="actor-cell ${a.id===currentActor?'active':''}" data-actor="${esc(a.id)}" aria-label="${esc(a.name)} 선택">
        <span class="ring"><img src="${esc(a.image)}" alt="${esc(a.name)}" loading="lazy">${studentBadgeHTML(a)}${favs.includes(a.id)?'<span class="fav-mark">♥</span>':''}</span>
        <span class="name">${esc(a.name)}</span>
        ${studentInfoText(a)?`<span class="student-school">${esc(studentInfoText(a))}</span>`:''}
        <span class="role">${esc((a.works&&a.works.length)?a.works[a.works.length-1][1]+' · '+a.works[a.works.length-1][2]:a.role)}</span>
      </button>`).join('')
      : `<div class="empty">${actorFilter==='rookie' ? '아직 등록된 신인 배우가 없습니다. 배우 등록하기로 첫 신인 배우를 등록해보세요.'
        : actorFilter==='student' ? '아직 등록된 대학생 배우가 없습니다. 배우 등록하기로 첫 대학생 배우를 등록해보세요.'
        : '조건에 맞는 배우가 없습니다. 검색어나 필터를 바꿔보세요.'}</div>`;
    $$('[data-actor]').forEach(btn=>btn.addEventListener('click',()=>selectActor(btn.dataset.actor,true)));
    const more = $('#actorMoreBtn');
    if (more) { more.style.display = list.length > actorShown ? '' : 'none'; more.textContent = `배우 더 보기 (${Math.min(actorShown,list.length)} / ${list.length})`; }
  }
  function selectActor(id, scroll) {
    // 배우를 선택하면 목록이 보이지 않는 전체 화면 상세만 표시합니다.
    openActorDetail(id);
  }
  function toggleFavoriteActor(id) {
    const actor = actorById(id); if (!actor) return false;
    if (!getUser()) {
      requireAuth('최애 배우를 등록하려면 회원가입이 필요해요.', () => toggleFavoriteActor(id));
      return false;
    }
    const list = favoriteActors(); const idx = list.indexOf(id);
    if (idx >= 0) { list.splice(idx,1); toast('최애 배우에서 해제했습니다.'); }
    else { list.push(id); toast(`${actor.name} 배우를 최애로 등록했습니다.`); }
    personalSet('favoriteActors', list);
    if (dbLoggedIn()) dbPush(idx >= 0
      ? DB.removeFavorite(dbUserId(), 'actor', id)
      : DB.addFavorite(dbUserId(), 'actor', id));
    if (page === 'actors') renderActors();
    if (page === 'mypage') renderMypage();
    return true;
  }
  function bindActorControls() {
    const input = $('#actorSearchInput'); if (!input) return;
    input.addEventListener('input',()=>{ actorQuery = input.value.trim().toLowerCase(); actorShown = 48; renderActors(); });
    input.addEventListener('keydown',e=>{ if(e.key==='Enter'){ e.preventDefault(); const list=visibleActors(); if(list.length) selectActor(list[0].id,true); else toast('찾으시는 배우가 없습니다.'); }});
    $('#actorSearchBtn').addEventListener('click',()=>{
      const list=visibleActors();
      if(list.length) selectActor(list[0].id,true); else toast('찾으시는 배우가 없습니다.');
    });
    $$('#actorFilters [data-filter]').forEach(btn=>btn.addEventListener('click',()=>{
      actorFilter = btn.dataset.filter; actorShown = 48;
      $$('#actorFilters [data-filter]').forEach(b=>b.classList.toggle('active',b===btn));
      renderActors();
    }));
    const initialBox = $('#actorInitials');
    if (initialBox) {
      const present = ['전체', ...INITIALS.filter(i => allActors().some(a => initialOf(a.name) === i))];
      initialBox.innerHTML = present.map(i=>`<button class="chip small ${i===actorInitial?'active':''}" data-initial="${i}" type="button">${i}</button>`).join('');
      $$('#actorInitials [data-initial]').forEach(btn=>btn.addEventListener('click',()=>{
        actorInitial = btn.dataset.initial; actorShown = 48;
        $$('#actorInitials [data-initial]').forEach(b=>b.classList.toggle('active',b===btn));
        renderActors();
      }));
    }
    const more = $('#actorMoreBtn');
    if (more) more.addEventListener('click',()=>{ actorShown += 48; renderActors(); });
  }

  // ---------- 배우 등록 ----------
  function placeholderImage(name) {
    const initial = esc((name || '?').slice(0,1));
    const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='600' height='800'><defs><linearGradient id='g' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='#2a1a4d'/><stop offset='1' stop-color='#6d28d9'/></linearGradient></defs><rect width='600' height='800' fill='url(#g)'/><text x='50%' y='46%' font-size='240' font-weight='800' fill='rgba(255,255,255,.92)' text-anchor='middle' font-family='sans-serif'>${initial}</text><text x='50%' y='58%' font-size='34' fill='rgba(255,255,255,.65)' text-anchor='middle' font-family='sans-serif'>scene up</text></svg>`;
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }
  function syncRegisterMemberGate() {
    if (page !== 'register') return;
    const gate = $('#registerMemberGate');
    const form = $('#registerForm');
    if (!gate || !form) return;
    const isMember = !!getUser();
    gate.hidden = isMember;
    form.hidden = !isMember;
    if (isMember) bindRegisterForm();
  }
  function bindRegisterMemberGate() {
    if (page !== 'register') return;
    const signupBtn = $('#registerGateSignupBtn');
    const loginBtn = $('#registerGateLoginBtn');
    if (signupBtn && !signupBtn.dataset.boundRegisterGate) {
      signupBtn.dataset.boundRegisterGate = '1';
      signupBtn.addEventListener('click', () => openAuth('signup'));
    }
    if (loginBtn && !loginBtn.dataset.boundRegisterGate) {
      loginBtn.dataset.boundRegisterGate = '1';
      loginBtn.addEventListener('click', () => openAuth('login'));
    }
    syncRegisterMemberGate();
  }
  function bindRegisterForm() {
    const form = $('#registerForm'); if (!form) return;
    if (page === 'register' && !getUser()) return;
    if (form.dataset.boundRegisterForm) return;
    form.dataset.boundRegisterForm = '1';
    bindBirthdateSelects(form);
    const isEdit = page === 'edit-profile';
    const editId = isEdit ? new URLSearchParams(location.search).get('id') : '';
    const existing = isEdit
      ? (myCustomActors().find(a => a.id === editId)
        || (myClaimedActor()?.id === editId ? myClaimedActor() : null))
      : null;
    let photoDataUrl = existing?.image || '';
    let photoChanged = false;
    const worksRows = $('#worksRows');
    const syncStudentFields = () => {
      const type = form.querySelector('input[name="regActorType"]:checked')?.value || 'pro';
      const box = $('#studentFields');
      if (box) box.hidden = type !== 'student';
    };
    $$('input[name="regActorType"]', form).forEach(radio => radio.addEventListener('change', syncStudentFields));
    const addWorkRow = (year='', title='', part='') => {
      const row = document.createElement('div');
      row.className = 'work-row';
      row.innerHTML = `<input class="field work-year" type="number" min="1900" max="2100" placeholder="연도" value="${esc(year)}" aria-label="작품 연도">
        <input class="field work-title" type="text" placeholder="작품명" maxlength="60" value="${esc(title)}" aria-label="작품명">
        <input class="field work-part" type="text" placeholder="배역" maxlength="40" value="${esc(part)}" aria-label="배역">
        <button class="btn btn-ghost btn-small work-remove" type="button" aria-label="작품 줄 삭제">삭제</button>`;
      row.querySelector('.work-remove').addEventListener('click', () => row.remove());
      worksRows.appendChild(row);
    };
    if (isEdit && !existing) {
      form.innerHTML = `<div class="empty-state"><span class="e-icon">!</span><p>수정할 배우 프로필을 찾을 수 없습니다.<br>마이페이지에서 내 배우 프로필을 다시 선택해주세요.</p><a class="btn btn-purple btn-small" href="mypage.html">마이페이지로</a></div>`;
      return;
    }
    if (existing) {
      const setVal = (id, value) => { const el = $(id); if (el) el.value = value || ''; };
      setVal('#regName', existing.name); setVal('#regGender', existing.gender);
      const birthMatch = String(existing.birth || '').match(/(\d{4})년\s*(\d{1,2})월\s*(\d{1,2})일/);
      if (birthMatch) { setVal('#regBirth', `${birthMatch[1]}-${birthMatch[2].padStart(2,'0')}-${birthMatch[3].padStart(2,'0')}`); syncBirthdateSelects('regBirth'); }
      setVal('#regAgency', existing.agency); setVal('#regRole', existing.role); setVal('#regEducation', existing.education);
      const typeRadio = form.querySelector(`input[name="regActorType"][value="${actorTypeOf(existing)}"]`);
      if (typeRadio) typeRadio.checked = true;
      setVal('#regSchool', existing.school); setVal('#regDepartment', existing.department); setVal('#regGrade', existing.grade);
      const debutMatch = String(existing.debut || '').match(/^(\d{4})년\s*(.*)$/);
      setVal('#regDebutYear', debutMatch ? debutMatch[1] : '');
      setVal('#regDebutWork', debutMatch ? debutMatch[2] : existing.debut);
      setVal('#regHeight', (String(existing.body || '').match(/(\d+(?:\.\d+)?)cm/) || [])[1]);
      setVal('#regWeight', (String(existing.body || '').match(/(\d+(?:\.\d+)?)kg/) || [])[1]);
      setVal('#regDesc', existing.desc);
      const preview = $('#photoPreviewImg');
      if (existing.image) {
        preview.onerror = () => { preview.hidden = true; preview.removeAttribute('src'); $('#photoPlaceholder').hidden = false; };
        preview.src = existing.image; preview.hidden = false; $('#photoPlaceholder').hidden = true;
      }
      const statusBox = $('#editStatusBox');
      if (statusBox) {
        const st = actorStatus(existing);
        statusBox.innerHTML = `<span class="status-badge status-${st}">${statusLabel(st)}</span><span>${st === 'approved' ? '일반 정보 수정은 즉시 공개 반영됩니다. 이름·사진을 바꾸면 관리자 재검토 후 공개됩니다.' : st === 'rejected' ? `반려 사유: ${esc(existing.rejectionReason || '사유가 입력되지 않았습니다.')} 내용을 수정해 다시 제출할 수 있습니다.` : '관리자 검토 중입니다. 내용을 수정하면 최신 신청 내용으로 다시 제출됩니다.'}</span>`;
      }
      const submitBtn = $('#registerSubmit');
      if (submitBtn) submitBtn.textContent = actorStatus(existing) === 'approved' ? '프로필 수정 저장' : '수정 후 다시 제출';
    }
    if (existing?.works?.length) existing.works.forEach(w => addWorkRow(w[0], w[1], w[2]));
    else addWorkRow();
    syncStudentFields();
    $('#addWorkBtn').addEventListener('click', () => addWorkRow());

    $('#regPhoto').addEventListener('change', e => {
      const file = e.target.files && e.target.files[0];
      const err = $('#photoError'); err.textContent = '';
      if (!file) return;
      if (!isUploadableImage(file)) { err.textContent = 'JPG·PNG 등 이미지 파일을 선택해주세요. (SVG는 올릴 수 없어요)'; return; }
      if (file.size > 15 * 1024 * 1024) { err.textContent = '사진 용량이 너무 큽니다. 15MB 이하 사진을 올려주세요.'; return; }
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          if (!imageDimensionsOk(img)) { err.textContent = '사진 해상도가 너무 큽니다. 더 작은 사진을 올려주세요.'; return; }
          // 얼굴 중심 3:4 크롭(위쪽 기준) 후 최대 600x800 JPEG로 축소 저장
          const targetRatio = 3 / 4;
          let cw = img.naturalWidth, ch = cw / targetRatio;
          if (ch > img.naturalHeight) { ch = img.naturalHeight; cw = ch * targetRatio; }
          const sx = (img.naturalWidth - cw) / 2;
          const sy = Math.min((img.naturalHeight - ch) * 0.18, img.naturalHeight - ch);
          const canvas = document.createElement('canvas');
          canvas.width = Math.min(600, Math.round(cw));
          canvas.height = Math.round(canvas.width / targetRatio);
          canvas.getContext('2d').drawImage(img, sx, sy, cw, ch, 0, 0, canvas.width, canvas.height);
          photoDataUrl = canvas.toDataURL('image/jpeg', 0.82);
          if (photoDataUrl.length > 700000) photoDataUrl = canvas.toDataURL('image/jpeg', 0.6);
          photoChanged = true;
          const preview = $('#photoPreviewImg');
          preview.src = photoDataUrl; preview.hidden = false;
          $('#photoPlaceholder').hidden = true;
        };
        img.onerror = () => { err.textContent = '사진을 불러오지 못했습니다. 다른 사진을 올려주세요.'; };
        img.src = reader.result;
      };
      reader.onerror = () => { err.textContent = '사진을 읽지 못했습니다. 다시 시도해주세요.'; };
      reader.readAsDataURL(file);
    });

    if (isEdit && existing) {
      bindEditProfileDonationAccount(existing);
      loadDonationsForPage().then(changed => {
        if (changed) bindEditProfileDonationAccount(existing);
      }).catch(() => {});
    }
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const err = $('#registerError'); err.textContent = '';
      const val = id => ($(id).value || '').trim();
      const name = val('#regName');
      if (!name) { err.textContent = '이름은 필수입니다. 배우 이름을 입력해주세요.'; $('#regName').focus(); return; }
      const debutYear = val('#regDebutYear'), debutWork = val('#regDebutWork');
      if (debutYear && (Number(debutYear) < 1900 || Number(debutYear) > 2100)) {
        err.textContent = '데뷔 연도를 확인해주세요. (예: 2020)'; $('#regDebutYear').focus(); return;
      }
      const birthRaw = val('#regBirth');
      let birth = '';
      if (birthRaw) {
        const [y,m,d] = birthRaw.split('-').map(Number);
        if (!y || !m || !d) { err.textContent = '생년월일을 확인해주세요.'; return; }
        birth = `${y}년 ${m}월 ${d}일`;
      }
      const actorType = form.querySelector('input[name="regActorType"]:checked')?.value || 'pro';
      const height = val('#regHeight'), weight = val('#regWeight');
      const body = [height ? `${height}cm` : '', weight ? `${weight}kg` : ''].filter(Boolean).join(', ');
      const works = $$('.work-row', worksRows).map(row => [
        row.querySelector('.work-year').value.trim(),
        row.querySelector('.work-title').value.trim(),
        row.querySelector('.work-part').value.trim()
      ]).filter(([,title]) => title).map(([y,t,p]) => [esc(y), esc(t), esc(p)]);
      const now = new Date().toISOString();
      const previousStatus = existing ? actorStatus(existing) : 'pending';
      const coreChanged = !!existing && (esc(name) !== existing.name || photoChanged);
      const nextStatus = !existing ? 'pending'
        : previousStatus === 'approved' && !coreChanged ? 'approved' : 'pending';
      const actor = {
        ...(existing || {}),
        id: existing?.id || `custom-${Date.now().toString(36)}${Math.floor(Math.random()*1e4).toString(36)}`,
        name: esc(name),
        gender: val('#regGender'),
        role: esc(val('#regRole') || '뮤지컬 배우'),
        image: photoDataUrl || placeholderImage(name),
        desc: esc(val('#regDesc')),
        birth: esc(birth),
        agency: esc(val('#regAgency')),
        debut: esc([debutYear ? `${debutYear}년` : '', debutWork].filter(Boolean).join(' ')),
        education: esc(val('#regEducation')),
        actorType,
        school: actorType === 'student' ? esc(val('#regSchool')) : '',
        department: actorType === 'student' ? esc(val('#regDepartment')) : '',
        grade: actorType === 'student' ? esc(val('#regGrade')) : '',
        body: esc(body),
        works,
        custom: true,
        status: nextStatus,
        submittedAt: nextStatus === 'pending' ? now : (existing?.submittedAt || now),
        reviewedAt: nextStatus === 'approved' ? (existing?.reviewedAt || '') : '',
        rejectionReason: ''
      };
      const user = getUser();
      if (user?.email) actor.ownerEmail = user.email;
      if (dbLoggedIn()) {
        actor.ownerId = dbUserId();
        const submitBtn = $('#registerSubmit');
        if (submitBtn) submitBtn.disabled = true;
        let saved = null;
        if (existing && isDbId(existing.id)) {
          const okUpdate = await DB.updateApplication(existing.id, actorToDb(actor, {forUpdate: true}));
          if (okUpdate) saved = {id: existing.id};
        } else {
          saved = await DB.insertApplication(actorToDb(actor));
        }
        if (submitBtn) submitBtn.disabled = false;
        if (saved?.id) {
          const prevActorId = actor.id;
          actor.id = saved.id;
          actor.dbId = saved.id;
          dbActorsCache = [actor, ...dbActorsCache.filter(a => a.id !== actor.id)];
          // 넘겨받은 기존 페이지를 수정해 새 신청 id가 생기면 연결도 함께 옮깁니다.
          if (prevActorId !== actor.id && getUser()?.claimedActorId === prevActorId) {
            const claim = myActorClaims().find(c => c.actorKey === prevActorId);
            if (claim) {
              const moved = saveLocalActorClaim({...claim, actorKey: actor.id});
              applyClaimToAccount(moved.ownerEmail, moved);
              if (isDbId(claim.id) && DB.client) {
                dbPush(DB.client.from('actor_claims')
                  .update({actor_key: actor.id}).eq('id', claim.id));
              }
            }
            const styles = localActorStyles();
            if (styles[prevActorId] && !styles[actor.id]) {
              styles[actor.id] = styles[prevActorId];
              storage.set('actorPageStyles', styles);
            }
          }
        } else {
          toast('서버 저장에 실패해 이 기기에만 신청이 저장됐습니다.');
        }
      }
      const list = customActors().filter(a => a.id !== actor.id);
      list.unshift(actor);
      try {
        localStorage.setItem('sceneup:customActors', JSON.stringify(list));
      } catch {
        err.textContent = '저장 공간이 부족합니다. 사진을 더 작은 파일로 바꾸거나, 마이페이지에서 등록한 배우를 삭제한 뒤 다시 시도해주세요.';
        return;
      }
      if (nextStatus !== 'approved') {
        personalSet('favoriteActors', personalGet('favoriteActors', []).filter(x => x !== actor.id));
      }
      showRegisterComplete(name, () => {
        form.reset(); photoDataUrl = ''; photoChanged = false;
        const preview = $('#photoPreviewImg'); preview.hidden = true; preview.removeAttribute('src');
        $('#photoPlaceholder').hidden = false;
        worksRows.innerHTML = ''; addWorkRow(); syncStudentFields();
        window.scrollTo({top:0, behavior:'smooth'}); $('#regName').focus();
      }, {isEdit, status: nextStatus, coreChanged, previousStatus});
    });
  }
  function showRegisterComplete(name, onAgain, options = {}) {
    let overlay = $('#registerCompleteOverlay');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'registerCompleteOverlay';
      overlay.className = 'overlay register-complete-overlay';
      overlay.setAttribute('role', 'dialog');
      overlay.setAttribute('aria-modal', 'true');
      overlay.setAttribute('aria-label', '배우 등록 신청 완료');
      document.body.appendChild(overlay);
    }
    const approvedEdit = options.isEdit && options.status === 'approved';
    const title = approvedEdit ? '프로필이 수정되었습니다.'
      : options.isEdit ? '수정 내용이 다시 제출되었습니다.' : '등록 신청이 접수되었습니다.';
    const copy = approvedEdit
      ? `<strong>${esc(name)}</strong> 배우 프로필 수정이 공개 목록·검색·상세에 즉시 반영되었습니다.`
      : options.isEdit && options.previousStatus === 'approved'
        ? `<strong>${esc(name)}</strong> 배우의 이름 또는 사진이 변경되어 관리자 재검토 대기로 전환되었습니다.<br>재검토가 끝나기 전까지 공개 목록과 검색에는 표시되지 않습니다.`
        : `<strong>${esc(name)}</strong> 배우 정보는 관리자 검토 후 배우 목록에 공개됩니다.<br>검토 상태는 마이페이지의 ‘내 배우 프로필’에서 확인할 수 있습니다.`;
    overlay.innerHTML = `<div class="modal-card register-complete-card">
      <span class="complete-icon" aria-hidden="true">✓</span>
      <p class="eyebrow">${approvedEdit ? 'Profile updated' : 'Application received'}</p>
      <h2>${title}</h2>
      <p class="complete-copy">${copy}</p>
      <div class="complete-status"><span class="status-badge status-${options.status || 'pending'}">${statusLabel(options.status || 'pending')}</span><span>${approvedEdit ? '공개 프로필에 바로 반영됐습니다.' : '아직 공개 목록과 검색에는 표시되지 않습니다.'}</span></div>
      <div class="complete-actions">
        <a class="btn btn-purple" href="mypage.html">마이페이지에서 상태 확인</a>
        ${options.isEdit ? '' : '<button class="btn btn-ghost" type="button" id="registerAgainBtn">다른 배우 신청하기</button>'}
        <a class="btn btn-ghost" href="actors.html">배우 목록으로</a>
      </div>
    </div>`;
    overlay.classList.add('open');
    document.body.style.overflow = 'hidden';
    $('#registerAgainBtn')?.addEventListener('click', () => {
      overlay.classList.remove('open');
      document.body.style.overflow = '';
      if (onAgain) onAgain();
    });
  }
  function deleteCustomActor(id) {
    if (dbLoggedIn() && isDbId(id)) dbPush(DB.deleteApplication(id));
    dbActorsCache = dbActorsCache.filter(a => a.id !== id);
    storage.set('customActors', customActors().filter(a => a.id !== id));
    personalSet('favoriteActors', personalGet('favoriteActors', []).filter(x => x !== id));
    toast('등록한 배우를 삭제했습니다.');
    if (page === 'mypage') renderMypage();
    if (page === 'actors') renderActors();
  }

  // ---------- 관리자 ----------
  let adminTab = 'dashboard';
  let analyticsCache = null; // {sessions, profiles} | 'unavailable' | 'loading'
  let analyticsPeriod = 7;
  let adminActorQuery = '';
  let adminWorkQuery = '';
  let adminWorkType = 'all';
  let adminEditingActorId = '';
  // 알림 대상 선택 상태: 회원 그룹과 배우 그룹을 각각 나눠 고릅니다.
  // mode: 'none'(보내지 않기) | 'all'(전체) | 'some'(일부 선택)
  const adminNotifState = {memberMode:'all', actorMode:'none',
    memberSel:new Set(), actorSel:new Set(), memberQuery:'', actorQuery:''};
  const fmtDateTime = value => value ? new Date(value).toLocaleString('ko-KR', {dateStyle:'medium', timeStyle:'short'}) : '-';
  const saveCustomActors = list => {
    try { localStorage.setItem('sceneup:customActors', JSON.stringify(list)); return true; }
    catch { toast('저장 공간이 부족해 저장하지 못했습니다.'); return false; }
  };
  function adminStats() {
    const custom = customActors();
    return {
      publicActors: allActors().length,
      baseActors: DATA.actors.length,
      customActors: custom.length,
      pending: custom.filter(a => actorStatus(a) === 'pending').length,
      approved: custom.filter(a => actorStatus(a) === 'approved').length,
      rejected: custom.filter(a => actorStatus(a) === 'rejected').length,
      shows: DATA.shows.length,
      pendingShows: pendingShowApplications().length,
      pendingProducers: producerAccounts().filter(a => producerStatusOf(a) === 'pending').length,
      pendingClaims: pendingActorClaims().length,
      movies: MOVIES.length,
      favorites: favorites().length,
      favoriteActors: favoriteActors().length,
      reservations: reservations().length,
      reviews: reviews().length,
      watched: watchedRecords().length,
      accounts: Object.keys(storage.get('accounts', {})).length
    };
  }
  function actorDetailHTML(a) {
    const rows = [['성별', a.gender === 'male' ? '남자 배우' : a.gender === 'female' ? '여자 배우' : '선택 안 함'],
      ['배우 구분', actorTypeLabel(a)],
      ['학교', isStudentActor(a) ? a.school : ''], ['학과', isStudentActor(a) ? a.department : ''],
      ['학년', isStudentActor(a) ? a.grade : ''],
      ['출생', a.birth], ['소속사', a.agency], ['활동 분야', a.role], ['데뷔', a.debut],
      ['학력', a.education], ['신체', a.body], ['신청 일시', fmtDateTime(a.submittedAt)],
      ['검토 일시', a.reviewedAt ? fmtDateTime(a.reviewedAt) : '']].filter(([,v]) => v);
    return `<dl class="admin-detail-grid">${rows.map(([k,v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
      ${a.desc ? `<p class="admin-desc">${esc(a.desc)}</p>` : ''}
      ${(a.works || []).length ? `<div class="admin-works">${a.works.map(w => `<span>${esc(w[0])} · ${esc(w[1])}${w[2] ? ` · ${esc(w[2])}` : ''}</span>`).join('')}</div>` : '<p class="muted">등록된 대표작이 없습니다.</p>'}`;
  }

  // ---------- 알림 대상 선택 ----------
  const notifMemberOptions = () => Object.values(storage.get('accounts', {}))
    .map(raw => normalizeAccount(raw)).filter(a => a.email)
    .sort((a, b) => displayNameOf(a).localeCompare(displayNameOf(b), 'ko'));
  // 배우 알림은 계정이 연결된 등록 배우에게만 닿으므로 등록 배우만 대상으로 합니다.
  const notifActorOptions = () => [...customActors()]
    .sort((a, b) => String(a.name).localeCompare(String(b.name), 'ko'));
  function notifTargetPlan() {
    const st = adminNotifState;
    const members = notifMemberOptions();
    const actors = notifActorOptions();
    const selMembers = st.memberMode === 'all' ? members
      : st.memberMode === 'some' ? members.filter(a => st.memberSel.has(a.email)) : [];
    const selActors = st.actorMode === 'all' ? actors
      : st.actorMode === 'some' ? actors.filter(a => st.actorSel.has(a.id)) : [];
    // 최종 받는 사람: 회원·배우 양쪽에 걸친 사람은 한 번만 셉니다.
    const recipientKeys = new Set();
    selMembers.forEach(a => recipientKeys.add(String(a.email).toLowerCase()));
    selActors.forEach(a => recipientKeys.add(
      a.ownerEmail ? String(a.ownerEmail).toLowerCase() : `actor:${a.id}`));
    // 실제 발송 단위: 전체는 방송 1건, 일부는 개인별 1건. 중복 수신은 제외합니다.
    const sends = [];
    const memberEmails = new Set(members.map(a => String(a.email).toLowerCase()));
    const selMemberEmails = new Set(selMembers.map(a => String(a.email).toLowerCase()));
    const selActorOwnerEmails = new Set(selActors.map(a => String(a.ownerEmail || '').toLowerCase()).filter(Boolean));
    if (st.memberMode === 'all') sends.push({targetType:'all-members', targetId:''});
    if (st.actorMode === 'all' && st.memberMode !== 'all')
      sends.push({targetType:'all-actors', targetId:''});
    if (st.memberMode === 'some') selMembers.forEach(a => {
      if (st.actorMode === 'all' && selActorOwnerEmails.has(String(a.email).toLowerCase())) return;
      sends.push({targetType:'member', targetId:a.email});
    });
    if (st.actorMode === 'some') selActors.forEach(a => {
      const owner = String(a.ownerEmail || '').toLowerCase();
      if (st.memberMode === 'all' && owner && memberEmails.has(owner)) return;
      if (st.memberMode === 'some' && owner && selMemberEmails.has(owner)) return;
      sends.push({targetType:'actor', targetId:a.id});
    });
    const groupLabel = (mode, count, allLabel, someLabel) =>
      mode === 'all' ? `${allLabel} ${count}명`
      : mode === 'some' ? `${someLabel} ${count}명` : '';
    return {
      members, actors, selMembers, selActors, sends,
      memberCount: selMembers.length, actorCount: selActors.length,
      total: recipientKeys.size,
      memberLabel: groupLabel(st.memberMode, selMembers.length, '전체 회원', '선택한 회원'),
      actorLabel: groupLabel(st.actorMode, selActors.length, '전체 배우', '선택한 배우')
    };
  }
  function notifPickerListHTML(group) {
    const st = adminNotifState;
    const isMember = group === 'member';
    const query = (isMember ? st.memberQuery : st.actorQuery).trim().toLowerCase();
    const options = isMember ? notifMemberOptions() : notifActorOptions();
    const selected = isMember ? st.memberSel : st.actorSel;
    const rows = options.filter(item => {
      const text = isMember
        ? `${displayNameOf(item)} ${item.name || ''} ${item.email}`
        : `${item.name} ${actorTypeLabel(item)} ${item.school || ''} ${item.ownerEmail || ''}`;
      return !query || text.toLowerCase().includes(query);
    });
    if (!options.length) return `<p class="notif-picker-empty">${isMember
      ? '가입한 회원이 없습니다.' : '계정이 연결된 등록 배우가 없습니다.'}</p>`;
    if (!rows.length) return '<p class="notif-picker-empty">검색 결과가 없습니다.</p>';
    const shown = rows.slice(0, 200);
    return shown.map(item => {
      const value = isMember ? item.email : item.id;
      const title = isMember ? displayNameOf(item) : item.name;
      const sub = isMember ? item.email
        : `${actorTypeLabel(item)}${studentInfoText(item) ? ` · ${studentInfoText(item)}` : ''} · ${statusLabel(actorStatus(item))}${item.ownerEmail ? ` · ${item.ownerEmail}` : ' · 계정 미연결'}`;
      return `<label class="notif-picker-item">
        <input type="checkbox" data-notif-pick="${group}" value="${esc(value)}" ${selected.has(value) ? 'checked' : ''}>
        <span class="notif-picker-main"><strong>${esc(title)}</strong><small>${esc(sub)}</small></span>
      </label>`;
    }).join('') + (rows.length > shown.length
      ? `<p class="notif-picker-empty">처음 ${shown.length}명만 표시했습니다. 검색으로 좁혀주세요.</p>` : '');
  }
  function notifTargetGroupHTML(group) {
    const st = adminNotifState;
    const isMember = group === 'member';
    const mode = isMember ? st.memberMode : st.actorMode;
    const totalCount = isMember ? notifMemberOptions().length : notifActorOptions().length;
    const modes = isMember
      ? [['none','보내지 않기'],['all',`전체 회원 ${totalCount}명`],['some','일부 회원 선택']]
      : [['none','배우에게는 보내지 않기'],['all',`전체 배우 ${totalCount}명`],['some','일부 배우 선택']];
    const query = isMember ? st.memberQuery : st.actorQuery;
    return `<section class="notif-target-group" data-notif-group="${group}">
      <div class="notif-target-head">
        <strong>${isMember ? '회원' : '배우'}</strong>
        <span class="notif-target-count" data-notif-group-count="${group}"></span>
      </div>
      <div class="segmented notif-mode-segmented" role="group" aria-label="${isMember ? '회원' : '배우'} 대상 선택">
        ${modes.map(([value,label]) => `<button type="button" data-notif-mode="${group}:${value}"
          class="${mode === value ? 'active' : ''}" aria-pressed="${mode === value}">${label}</button>`).join('')}
      </div>
      <div class="notif-picker" data-notif-picker="${group}" ${mode === 'some' ? '' : 'hidden'}>
        <input class="field notif-picker-search" type="search" data-notif-search="${group}"
          value="${esc(query)}" placeholder="${isMember ? '회원 이름·이메일 검색' : '배우 이름·학교·이메일 검색'}"
          aria-label="${isMember ? '회원' : '배우'} 검색">
        <div class="notif-picker-tools">
          <span data-notif-pick-count="${group}"></span>
          <span class="notif-picker-tool-btns">
            <button type="button" class="btn btn-small btn-ghost" data-notif-select-all="${group}">검색 결과 전체 선택</button>
            <button type="button" class="btn btn-small btn-ghost" data-notif-select-none="${group}">선택 해제</button>
          </span>
        </div>
        <div class="notif-picker-list" data-notif-list="${group}">${notifPickerListHTML(group)}</div>
      </div>
    </section>`;
  }
  function notifTargetSummaryHTML(plan) {
    if (!plan.total) return `<strong>받는 사람이 아직 없어요.</strong>
      <span>회원이나 배우 중 한쪽 이상을 골라주세요.</span>`;
    const parts = [plan.memberLabel, plan.actorLabel].filter(Boolean).join(' + ');
    const names = [...plan.selMembers.map(a => displayNameOf(a)),
      ...plan.selActors.map(a => `${a.name} 배우`)];
    const preview = names.slice(0, 6).join(', ')
      + (names.length > 6 ? ` 외 ${names.length - 6}명` : '');
    const overlap = plan.memberCount + plan.actorCount - plan.total;
    return `<strong>최종 받는 사람 총 ${plan.total}명</strong>
      <span>${esc(parts)}${overlap > 0 ? ` · 양쪽에 걸친 ${overlap}명은 한 번만 받아요` : ''}</span>
      ${preview ? `<span class="notif-summary-names">${esc(preview)}</span>` : ''}`;
  }
  function notifTargetHTML() {
    return `<fieldset class="notif-target-box">
      <legend>받는 사람</legend>
      <p class="notif-target-guide">회원과 배우를 각각 나눠 고를 수 있어요. 둘 다 고르면 함께 보냅니다.</p>
      ${notifTargetGroupHTML('member')}
      ${notifTargetGroupHTML('actor')}
      <div class="notif-target-summary" id="notifTargetSummary" aria-live="polite"></div>
    </fieldset>`;
  }

  // ---------- 문의 (About/문의 페이지 + 관리자) ----------
  const INQUIRY_CATEGORIES = ['일반 문의','배우 등록','공연 정보','계정·로그인','후원','제휴·제작','오류 신고','기타'];
  const INQUIRY_STATUS = {pending:'답변 대기', answered:'답변 완료', closed:'종료'};
  let dbInquiriesCache = null;
  let inquiriesLoadTried = false;
  const localInquiries = () => storage.get('inquiries', []);
  function saveLocalInquiries(list) { return storage.set('inquiries', list); }
  function inquiryFromDb(row) {
    return {id: row.id, category: row.category || '일반 문의', title: row.title || '',
      body: row.body || '', contact: row.contact || '', name: row.name || '',
      email: row.email || '', userId: row.user_id || null,
      status: row.status || 'pending', answer: row.answer || '',
      createdAt: row.created_at || '', answeredAt: row.answered_at || '', source: 'db'};
  }
  function allInquiries() {
    const db = dbInquiriesCache || [];
    const dbIds = new Set(db.map(x => x.id));
    const local = localInquiries().filter(x => !dbIds.has(x.id) && !x.dbSubmitted);
    return [...db, ...local].sort((a,b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  }
  function myInquiries() {
    const user = getUser();
    if (!user) return localInquiries().slice().sort((a,b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    return allInquiries().filter(x => (x.userId && x.userId === dbUserId())
      || (x.email && user.email && x.email.toLowerCase() === user.email.toLowerCase()));
  }
  async function loadInquiriesFromDb() {
    if (!dbAvailable() || !DB.client) return false;
    try {
      const {data, error} = await DB.client.from('inquiries').select('*')
        .order('created_at', {ascending: false}).limit(500);
      if (error) return false;
      dbInquiriesCache = (data || []).map(inquiryFromDb);
      return true;
    } catch { return false; }
  }
  async function submitInquiry(input) {
    const user = getUser();
    const local = {id: 'inq-' + Date.now().toString(36) + Math.random().toString(36).slice(2,7),
      ...input, email: user?.email || input.contact || '', userId: dbUserId(),
      status: 'pending', answer: '', createdAt: new Date().toISOString(), source: 'local'};
    let dbOk = false;
    if (dbAvailable() && DB.client) {
      const row = {user_id: dbUserId(), email: local.email, name: input.name || '',
        category: input.category, title: input.title, body: input.body, contact: input.contact};
      try {
        const res = await DB.client.from('inquiries').insert(row).select().single();
        if (!res.error && res.data) { Object.assign(local, inquiryFromDb(res.data)); dbOk = true; }
        else {
          const retry = await DB.client.from('inquiries').insert(row);
          if (!retry.error) { local.dbSubmitted = true; dbOk = true; }
        }
      } catch {}
    }
    saveLocalInquiries([local, ...localInquiries().filter(x => x.id !== local.id)]);
    if (dbOk && local.source === 'db') {
      dbInquiriesCache = [local, ...(dbInquiriesCache || []).filter(x => x.id !== local.id)];
    }
    return {inquiry: local, dbOk};
  }
  async function updateInquiry(id, patch) {
    let ok = true;
    if (isDbId(id) && dbAvailable() && DB.client) {
      try {
        const {error} = await DB.client.from('inquiries').update({
          status: patch.status, answer: patch.answer,
          answered_at: patch.answer ? new Date().toISOString() : null,
          updated_at: new Date().toISOString()
        }).eq('id', id);
        ok = !error;
      } catch { ok = false; }
    }
    if (dbInquiriesCache) dbInquiriesCache = dbInquiriesCache.map(x =>
      x.id === id ? {...x, ...patch, answeredAt: patch.answer ? new Date().toISOString() : ''} : x);
    saveLocalInquiries(localInquiries().map(x => x.id === id ? {...x, ...patch} : x));
    return ok;
  }
  async function deleteInquiry(id) {
    if (isDbId(id) && dbAvailable() && DB.client) {
      try { await DB.client.from('inquiries').delete().eq('id', id); } catch {}
    }
    if (dbInquiriesCache) dbInquiriesCache = dbInquiriesCache.filter(x => x.id !== id);
    saveLocalInquiries(localInquiries().filter(x => x.id !== id));
  }
  function inquiryItemHTML(x, mode) {
    const st = INQUIRY_STATUS[x.status] ? x.status : 'pending';
    return `<article class="inquiry-item">
      <div class="inquiry-head"><span class="badge">${esc(x.category)}</span>
        <span class="status-badge status-${st === 'answered' ? 'approved' : st === 'closed' ? 'rejected' : 'pending'}">${INQUIRY_STATUS[st]}</span>
        <span class="inquiry-date">${fmtDateTime(x.createdAt)}</span></div>
      <h3>${esc(x.title)}</h3><p class="inquiry-body">${esc(x.body)}</p>
      ${mode === 'admin' ? `<p class="inquiry-meta">${esc(x.name || '이름 없음')} · ${esc(x.contact || x.email || '연락처 없음')}${x.userId ? ' · 회원' : ' · 비회원'}</p>` : ''}
      ${x.answer ? `<div class="inquiry-answer"><strong>씬업 답변</strong><p>${esc(x.answer)}</p></div>` : ''}
      ${mode === 'admin' ? `<div class="inquiry-admin-actions">
        <textarea class="field" rows="3" maxlength="2000" placeholder="답변을 입력하세요" data-inquiry-answer="${esc(x.id)}">${esc(x.answer || '')}</textarea>
        <div class="inquiry-admin-row">
          <select class="field" data-inquiry-status="${esc(x.id)}">
            ${Object.entries(INQUIRY_STATUS).map(([v,l]) => `<option value="${v}" ${st===v?'selected':''}>${l}</option>`).join('')}
          </select>
          <button class="btn btn-purple btn-small" type="button" data-inquiry-save="${esc(x.id)}">답변·상태 저장</button>
          <button class="btn btn-danger btn-small" type="button" data-inquiry-delete="${esc(x.id)}">삭제</button>
        </div></div>` : ''}
    </article>`;
  }
  function renderContact() {
    const root = $('#contactRoot'); if (!root) return;
    const user = getUser();
    const mine = myInquiries();
    root.innerHTML = `
      <form id="inquiryForm" class="panel inquiry-form">
        <div class="panel-head"><h2>문의 남기기</h2></div>
        <p class="panel-note">${user ? '로그인 상태로 문의하면 아래 내 문의 내역에서 답변을 확인할 수 있어요.' : '비로그인으로도 문의할 수 있어요. 답변 확인을 위해 연락처를 남겨주세요. 로그인하면 내 문의 내역을 볼 수 있습니다.'}</p>
        <div class="inquiry-grid">
          <label class="form-field"><span>문의 유형 <em class="req">*</em></span>
            <select class="field" id="inqCategory">${INQUIRY_CATEGORIES.map(c => `<option>${c}</option>`).join('')}</select></label>
          <label class="form-field"><span>이름 <small class="optional">선택</small></span>
            <input class="field" id="inqName" type="text" maxlength="30" value="${esc(user?.name || '')}" placeholder="이름 또는 닉네임"></label>
        </div>
        <label class="form-field"><span>제목 <em class="req">*</em></span>
          <input class="field" id="inqTitle" type="text" maxlength="80" placeholder="문의 제목을 입력하세요" required></label>
        <label class="form-field"><span>내용 <em class="req">*</em></span>
          <textarea class="field" id="inqBody" rows="6" maxlength="3000" placeholder="궁금한 점이나 전하고 싶은 이야기를 적어주세요." required></textarea></label>
        <label class="form-field"><span>연락처 <em class="req">*</em></span>
          <input class="field" id="inqContact" type="text" maxlength="80" value="${esc(user?.email || '')}" placeholder="답변 받을 이메일 또는 전화번호" required></label>
        <label class="check-row"><input id="inqConsent" type="checkbox"> 문의 답변을 위해 입력한 정보를 사용하는 데 동의합니다.</label>
        <p class="form-error" id="inqError" role="alert"></p>
        <button class="btn btn-purple inquiry-submit" type="submit" id="inqSubmitBtn">문의 보내기</button>
      </form>
      <section class="panel inquiry-mine">
        <div class="panel-head"><h2>내 문의 내역</h2><span class="count">${mine.length}건</span></div>
        ${user ? '' : '<p class="panel-note">로그인하면 서버에 저장된 내 문의와 답변을 확인할 수 있어요. 아래는 이 브라우저에서 보낸 문의입니다.</p>'}
        ${mine.length ? mine.map(x => inquiryItemHTML(x, 'mine')).join('')
          : '<div class="empty-state"><p>아직 남긴 문의가 없습니다.</p></div>'}
      </section>`;
    $('#inquiryForm').addEventListener('submit', async e => {
      e.preventDefault();
      const err = $('#inqError');
      const input = {category: $('#inqCategory').value, name: $('#inqName').value.trim(),
        title: $('#inqTitle').value.trim(), body: $('#inqBody').value.trim(),
        contact: $('#inqContact').value.trim()};
      if (!input.title || !input.body || !input.contact) { err.textContent = '제목, 내용, 연락처를 모두 입력해주세요.'; return; }
      if (!$('#inqConsent').checked) { err.textContent = '정보 사용 동의에 체크해주세요.'; return; }
      const btn = $('#inqSubmitBtn'); btn.disabled = true; btn.textContent = '보내는 중…';
      const {dbOk} = await submitInquiry(input);
      toast(dbOk ? '문의가 접수됐습니다. 관리자페이지에서 확인해 답변드릴게요.'
        : '문의가 이 브라우저에 저장됐습니다. 서버 연결 후 관리자페이지에 표시됩니다.');
      renderContact(); applyLanguage(root);
    });
    loadInquiriesFromDb().then(changed => {
      if (changed && page === 'contact') { renderContact(); applyLanguage(root); }
    }).catch(() => {});
  }
  function renderAboutCounts() {
    const counts = {actors: allActors().length, shows: DATA.shows.length, movies: MOVIES.length};
    $$('[data-about-count]').forEach(el => {
      const key = el.dataset.aboutCount;
      if (counts[key] != null) el.textContent = counts[key].toLocaleString('ko-KR');
    });
  }
  const producerAccounts = () => Object.values(storage.get('accounts', {}))
    .map(raw => normalizeAccount(raw))
    .filter(a => a.email && memberTypeOf(a) === 'producer')
    .sort((a,b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  async function updateProducerApproval(email, status, reason = '') {
    const accounts = storage.get('accounts', {});
    const account = normalizeAccount(accounts[email] || {});
    if (!account.email) return {ok:false, dbOk:false};
    const reviewedAt = new Date().toISOString();
    accounts[email] = {...account, producerStatus: status,
      producerRejectReason: status === 'rejected' ? reason : '',
      producerReviewedAt: reviewedAt};
    storage.set('accounts', accounts);
    let dbOk = !account.id;
    if (account.id && dbLoggedIn()) {
      dbOk = await DB.updateProfile(account.id, {
        producer_status: status,
        producer_reject_reason: status === 'rejected' ? reason : '',
        producer_reviewed_at: reviewedAt
      });
    }
    return {ok:true, dbOk};
  }
  function producerApprovalItemHTML(a) {
    const st = producerStatusOf(a);
    return `<article class="admin-review-card producer-approval-card">
      <div class="admin-review-main">
        <span class="producer-company-mark" aria-hidden="true">${esc((a.companyName || '제').slice(0,1))}</span>
        <div><h3>${esc(a.companyName || '제작사명 미입력')}
          <span class="status-badge status-${st}">${esc(producerStatusLabel(a))}</span></h3>
          <dl class="admin-detail-grid">
            <div><dt>담당자</dt><dd>${esc(a.companyContactName || a.name || '-')}</dd></div>
            <div><dt>연락처</dt><dd>${esc(a.companyPhone || a.phone || '-')}</dd></div>
            <div><dt>계정 이메일</dt><dd>${esc(a.email)}</dd></div>
            <div><dt>제작사 이메일</dt><dd>${esc(a.companyEmail || '-')}</dd></div>
            <div><dt>웹사이트</dt><dd>${safeExternalUrl(a.companyWebsite)
              ? `<a href="${esc(safeExternalUrl(a.companyWebsite))}" target="_blank" rel="noopener noreferrer">${esc(a.companyWebsite)}</a>` : '-'}</dd></div>
            <div><dt>가입일</dt><dd>${esc(String(a.createdAt || '').slice(0,10) || '-')}</dd></div>
          </dl>
          ${a.companyIntro ? `<p class="admin-desc">${esc(a.companyIntro)}</p>` : ''}
          ${st === 'rejected' && a.producerRejectReason
            ? `<p class="reject-reason">반려 사유: ${esc(a.producerRejectReason)}</p>` : ''}
        </div>
      </div>
      <div class="admin-review-actions">
        <input class="field" data-producer-reject-reason="${esc(a.email)}" type="text" maxlength="200"
          placeholder="반려할 경우 사유를 입력하세요" value="${esc(a.producerRejectReason || '')}">
        <button class="btn btn-purple" type="button" data-approve-producer="${esc(a.email)}">제작사 승인</button>
        <button class="btn btn-danger" type="button" data-reject-producer="${esc(a.email)}">반려</button>
      </div>
    </article>`;
  }
  function showApplicationDetailHTML(app) {
    const creditRows = CREDIT_FIELDS
      .map(([key,label]) => [label, app.credits?.[key] || ''])
      .filter(([,v]) => v);
    if (app.credits?.etc) creditRows.push(['기타 제작진', app.credits.etc]);
    const rows = [
      ['제작사', app.companyName], ['담당자', app.contactName],
      ['연락처', app.contactPhone], ['이메일', app.contactEmail || app.ownerEmail],
      ['유형·장르', `${app.type} · ${genreById(app.genre).name}`],
      ['기간', [formatShowDate(app.startDate), formatShowDate(app.endDate)].filter(Boolean).join(' ~ ')],
      ['공연 일시', app.performanceTime], ['장소', app.venue],
      ['주소', app.venueAddress], ['러닝타임', app.runtime], ['관람 연령', app.grade],
      ['가격', app.prices?.length
        ? app.prices.map(x => `${x.grade} ${money(x.price)}`).join(' · ')
        : money(app.price)],
      ['신청 일시', fmtDateTime(app.submittedAt)]
    ].filter(([,v]) => v);
    return `<dl class="admin-detail-grid">${rows.map(([k,v]) =>
      `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
      ${app.desc ? `<p class="admin-desc">${esc(app.desc)}</p>` : ''}
      ${app.long ? `<p class="admin-desc">${esc(app.long)}</p>` : ''}
      ${app.cast?.length ? `<div class="admin-works">${app.cast.map(c =>
        `<span>${esc(c.name)}${c.role ? ` · ${esc(c.role)}` : ''}</span>`).join('')}</div>` : ''}
      ${creditRows.length ? `<dl class="admin-detail-grid">${creditRows.map(([k,v]) =>
        `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>` : ''}`;
  }

  function renderAdmin() {
    const root = $('#adminRoot'); if (!root) return;
    if (!isAdminUser()) {
      root.innerHTML = `<section class="panel admin-gate">
        <span class="gate-icon" aria-hidden="true">⌘</span>
        <p class="eyebrow">Admin only</p><h2>관리자 계정으로 로그인해주세요</h2>
        <p>배우 등록 검토와 사이트 데이터 관리는 지정된 관리자 계정으로 로그인한 경우에만 사용할 수 있습니다.</p>
        <div class="complete-actions"><a class="btn btn-ghost" href="index.html">그냥 보기</a><button class="btn btn-purple" id="adminLoginBtn" type="button">로그인</button></div>
        <p class="admin-static-note">씬업은 서버(Supabase)와 연동되어 있습니다. 관리자 계정으로 로그인하면 모든 기기·방문자의 배우 신청과 회원 데이터를 이곳에서 관리할 수 있습니다.</p>
      </section>`;
      $('#adminLoginBtn').addEventListener('click', () => openAuth('login'));
      return;
    }
    const stats = adminStats();
    const tabs = [['dashboard','대시보드'],['reviews',`등록 검토${stats.pending ? ` (${stats.pending})` : ''}`],
      ['producers',`제작사 승인${stats.pendingProducers ? ` (${stats.pendingProducers})` : ''}`],
      ['actor-claims',`배우 본인 확인${stats.pendingClaims ? ` (${stats.pendingClaims})` : ''}`],
      ['show-reviews',`공연 검토${stats.pendingShows ? ` (${stats.pendingShows})` : ''}`],
      ['actors','배우 관리'],['works','공연·영화'],['donations','후원 관리'],['inquiries',`문의 관리${allInquiries().filter(x=>x.status==='pending').length ? ` (${allInquiries().filter(x=>x.status==='pending').length})` : ''}`],['activity','예매·후기'],['notifications','알림 보내기'],...(isSuperAdminUser() ? [['analytics','방문 통계'],['data','데이터·설정']] : [])];
    root.innerHTML = `
      <div class="admin-toolbar">
        <nav class="admin-tabs" aria-label="관리자 메뉴">${tabs.map(([id,label]) =>
          `<button type="button" class="${adminTab === id ? 'active' : ''}" data-admin-tab="${id}">${label}</button>`).join('')}</nav>
        <button class="btn btn-ghost btn-small" id="adminLogoutBtn" type="button">마이페이지로 돌아가기</button>
      </div>
      <p class="admin-static-note admin-note-bar">씬업은 서버(Supabase)와 연동되어 있습니다. 배우 등록 검토·승인, 회원, 알림 데이터는 서버 기준으로 관리되며 다른 기기나 방문자의 신청도 이곳에 모입니다. 연결이 끊기면 이 브라우저에 저장된 사본으로 표시됩니다.</p>
      <div id="adminContent">${adminContentHTML(stats)}</div>`;
    $$('[data-admin-tab]', root).forEach(btn => btn.addEventListener('click', () => { adminTab = btn.dataset.adminTab; renderAdmin(); }));
    $('#adminLogoutBtn').addEventListener('click', () => { location.href = 'mypage.html'; });
    bindAdminContent();
  }
  function adminContentHTML(stats) {
    if (adminTab === 'dashboard') {
      const cards = [['공개 배우', `${stats.publicActors}명`, `기본 ${stats.baseActors}명 · 승인 등록 ${stats.approved}명`],
        ['검토 대기', `${stats.pending}건`, '배우 등록 신청'], ['등록 배우', `${stats.customActors}명`, `승인 ${stats.approved} · 반려 ${stats.rejected}`],
        ['제작사 승인 대기', `${stats.pendingProducers}건`, '제작사 회원가입'],
        ['배우 본인 확인 대기', `${stats.pendingClaims}건`, '기존 배우 페이지 연결'],
        ['공연 검토 대기', `${stats.pendingShows}건`, '제작사 공연 업로드'],
        ['공연', `${stats.shows}개`, '뮤지컬·연극'], ['영화', `${stats.movies}편`, '상영 중·개봉 예정'],
        ['찜한 작품', `${stats.favorites}개`, `최애 배우 ${stats.favoriteActors}명`],
        ['예매', `${stats.reservations}건`, dbAvailable() ? '서버 연동 기준' : '이 브라우저 기준'], ['후기', `${stats.reviews}개`, `관람 기록 ${stats.watched}건 · 회원 ${stats.accounts}명`]];
      const pending = pendingCustomActors().slice(0, 5);
      return `<section class="admin-stat-grid">${cards.map(([label,value,sub]) =>
        `<article class="admin-stat-card"><span>${label}</span><strong>${value}</strong><small>${sub}</small></article>`).join('')}</section>
        <section class="panel admin-panel"><div class="panel-head"><h2>최근 검토 대기</h2><button class="btn btn-small btn-purple" data-admin-go="reviews">전체 검토하기</button></div>
        ${pending.length ? pending.map(a => `<div class="list-item"><div class="list-main"><img class="thumb actor-thumb" src="${esc(a.image)}" alt=""><div><h3>${esc(a.name)} ${studentBadgeHTML(a)} <span class="status-badge status-pending">검토 중</span></h3><p>${esc(actorTypeLabel(a))}${studentInfoText(a) ? ` · ${esc(studentInfoText(a))}` : ''} · ${esc(a.role || '')} · ${fmtDateTime(a.submittedAt)}</p></div></div><button class="btn btn-small btn-ghost" data-admin-go="reviews">검토</button></div>`).join('')
          : '<div class="empty-state"><span class="e-icon">✓</span><p>검토 대기 중인 배우 등록 신청이 없습니다.</p></div>'}</section>`;
    }
    if (adminTab === 'reviews') {
      const pending = pendingCustomActors();
      const decided = customActors().filter(a => actorStatus(a) !== 'pending');
      return `<section class="panel admin-panel"><div class="panel-head"><h2>배우 등록 검토</h2><span class="count">대기 ${pending.length}건</span></div>
        ${pending.length ? pending.map(a => `<article class="admin-review-card">
          <div class="admin-review-main"><img src="${esc(a.image)}" alt="${esc(a.name)} 프로필 사진">
            <div><h3>${esc(a.name)} ${studentBadgeHTML(a)} <span class="status-badge status-pending">검토 중</span></h3>${actorDetailHTML(a)}</div></div>
          <div class="admin-review-actions">
            <input class="field" data-reject-reason="${esc(a.id)}" type="text" maxlength="200" placeholder="반려할 경우 사유를 입력하세요">
            <button class="btn btn-purple" data-approve-actor="${esc(a.id)}">승인하고 공개</button>
            <button class="btn btn-danger" data-reject-actor="${esc(a.id)}">반려</button>
            <button class="btn btn-ghost" data-admin-delete-actor="${esc(a.id)}">신청 삭제</button>
          </div></article>`).join('')
          : '<div class="empty-state"><span class="e-icon">✓</span><p>검토 대기 중인 신청이 없습니다.</p></div>'}
        </section>
        <section class="panel admin-panel"><div class="panel-head"><h2>검토 완료</h2><span class="count">${decided.length}명</span></div>
        ${decided.length ? decided.map(a => { const st = actorStatus(a); return `<div class="list-item"><div class="list-main"><img class="thumb actor-thumb" src="${esc(a.image)}" alt=""><div><h3>${esc(a.name)} ${studentBadgeHTML(a)} <span class="status-badge status-${st}">${statusLabel(st)}</span></h3><p>${esc(actorTypeLabel(a))}${studentInfoText(a) ? ` · ${esc(studentInfoText(a))}` : ''} · ${esc(a.role || '')}${st === 'rejected' && a.rejectionReason ? ` · 반려 사유: ${esc(a.rejectionReason)}` : ''}</p></div></div><span class="list-actions"><button class="btn btn-small btn-ghost" data-admin-edit-actor="${esc(a.id)}">수정</button><button class="btn btn-small btn-danger" data-admin-delete-actor="${esc(a.id)}">삭제</button></span></div>`; }).join('')
          : '<div class="empty-state"><p>아직 검토 완료된 신청이 없습니다.</p></div>'}</section>`;
    }

    if (adminTab === 'actor-claims') {
      const pending = pendingActorClaims();
      const decided = allActorClaims().filter(c => actorClaimStatusOf(c) !== 'pending');
      const itemHTML = c => {
        const actor = actorById(c.actorKey);
        const st = actorClaimStatusOf(c);
        return `<article class="admin-review-card actor-claim-admin-card">
          <div class="admin-review-main">
            <img src="${esc(actor?.image || placeholderImage(c.actorName))}" alt="${esc(c.actorName)} 프로필 사진">
            <div><h3>${esc(c.actorName)} 배우 페이지 연결
              <span class="status-badge status-${st}">${statusLabel(st)}</span></h3>
              <dl class="admin-detail-grid">
                <div><dt>신청 회원</dt><dd>${esc(c.memberName || '-')} · ${esc(c.ownerEmail || '-')}</dd></div>
                <div><dt>가입 생년월일</dt><dd>${esc(c.birthdate || '-')}</dd></div>
                <div><dt>배우 생년월일</dt><dd>${esc(actor?.birth || '-')}</dd></div>
                <div><dt>성별·지역</dt><dd>${esc([GENDER_LABELS[c.gender] || c.gender, c.region].filter(Boolean).join(' · ') || '-')}</dd></div>
                <div><dt>일치 근거</dt><dd>${esc((c.matchReasons || []).join(' · ') || '-')} (점수 ${esc(c.matchScore)})</dd></div>
                <div><dt>신청 일시</dt><dd>${fmtDateTime(c.submittedAt)}</dd></div>
              </dl>
              ${actor ? `<p class="admin-desc">${esc([actor.agency, actor.role, actor.education].filter(Boolean).join(' · '))}</p>` : ''}
              ${st === 'rejected' && c.rejectReason ? `<p class="reject-reason">반려 사유: ${esc(c.rejectReason)}</p>` : ''}
            </div>
          </div>
          <div class="admin-review-actions">
            <input class="field" data-claim-reject-reason="${esc(c.id)}" type="text" maxlength="200"
              placeholder="반려할 경우 사유를 입력하세요" value="${esc(c.rejectReason || '')}">
            <button class="btn btn-purple" type="button" data-approve-claim="${esc(c.id)}">본인 확인 승인</button>
            <button class="btn btn-danger" type="button" data-reject-claim="${esc(c.id)}">반려</button>
            <button class="btn btn-ghost" type="button" data-delete-claim="${esc(c.id)}">신청 삭제</button>
          </div>
        </article>`;
      };
      return `<section class="panel admin-panel"><div class="panel-head"><h2>배우 본인 확인</h2>
        <span class="count">대기 ${pending.length}건</span></div>
        <p class="panel-note">가입 정보와 기존 배우 페이지가 애매하게 맞는 경우 이곳에서 확인합니다.
          승인하면 그 배우 페이지를 신청 회원에게 넘겨 꾸미기·프로필 수정을 할 수 있게 됩니다.
          이름·생년월일이 정확히 맞는 신청도 자가 승인을 막기 위해 관리자 확인 후 연결됩니다.${actorClaimsDbState === 'unavailable'
          ? ' 서버 본인 확인 테이블이 아직 준비되지 않아 이 브라우저의 신청만 표시됩니다.' : ''}</p>
        ${pending.length ? pending.map(itemHTML).join('')
          : '<div class="empty-state"><span class="e-icon">✓</span><p>본인 확인 대기 중인 신청이 없습니다.</p></div>'}
        </section>
        <section class="panel admin-panel"><div class="panel-head"><h2>처리 완료</h2><span class="count">${decided.length}건</span></div>
        ${decided.length ? decided.map(itemHTML).join('')
          : '<div class="empty-state"><p>아직 처리 완료된 본인 확인이 없습니다.</p></div>'}</section>`;
    }
    if (adminTab === 'producers') {
      const producers = producerAccounts();
      const pending = producers.filter(a => producerStatusOf(a) === 'pending');
      const decided = producers.filter(a => producerStatusOf(a) !== 'pending');
      return `<section class="panel admin-panel"><div class="panel-head"><h2>제작사 가입 승인</h2>
        <span class="count">대기 ${pending.length}건 · 전체 ${producers.length}곳</span></div>
        <p class="panel-note">소속 제작사를 밝히고 가입한 회원을 확인해 승인하세요. 공연 업로드는 제작사 회원에게만 보이며, 승인 여부는 제작사 표시 기준입니다.</p>
        ${pending.length ? pending.map(producerApprovalItemHTML).join('')
          : '<div class="empty-state"><span class="e-icon">✓</span><p>승인 대기 중인 제작사가 없습니다.</p></div>'}
        </section>
        <section class="panel admin-panel"><div class="panel-head"><h2>승인·반려 완료</h2><span class="count">${decided.length}곳</span></div>
        ${decided.length ? decided.map(producerApprovalItemHTML).join('')
          : '<div class="empty-state"><p>아직 처리 완료된 제작사가 없습니다.</p></div>'}</section>`;
    }
    if (adminTab === 'show-reviews') {
      const pending = pendingShowApplications();
      const decided = allShowApplications().filter(x => showApplicationStatus(x) !== 'pending');
      return `<section class="panel admin-panel"><div class="panel-head"><h2>제작사 공연 검토</h2>
        <span class="count">대기 ${pending.length}건</span></div>
        <p class="panel-note">승인한 공연만 홈·장르·검색에 공개됩니다.${showApplicationsDbState === 'unavailable'
          ? ' 서버 공연 테이블이 아직 준비되지 않아 이 브라우저의 신청만 표시됩니다.' : ''}</p>
        ${pending.length ? pending.map(app => `<article class="admin-review-card">
          <div class="admin-review-main"><img src="${esc(app.poster || placeholderImage(app.title))}" alt="${esc(app.title)} 포스터">
            <div><h3>${esc(app.title)} <span class="status-badge status-pending">검토 중</span></h3>
            ${showApplicationDetailHTML(app)}</div></div>
          <div class="admin-review-actions">
            <input class="field" data-show-reject-reason="${esc(app.id)}" type="text" maxlength="200" placeholder="반려할 경우 사유를 입력하세요">
            <button class="btn btn-purple" type="button" data-approve-show="${esc(app.id)}">승인하고 공개</button>
            <button class="btn btn-danger" type="button" data-reject-show="${esc(app.id)}">반려</button>
            <button class="btn btn-ghost" type="button" data-admin-delete-show="${esc(app.id)}">신청 삭제</button>
          </div></article>`).join('')
          : '<div class="empty-state"><span class="e-icon">✓</span><p>검토 대기 중인 공연이 없습니다.</p></div>'}
        </section>
        <section class="panel admin-panel"><div class="panel-head"><h2>검토 완료</h2><span class="count">${decided.length}건</span></div>
        ${decided.length ? `<div class="producer-show-list">${decided.map(app => showApplicationItemHTML(app, 'admin')).join('')}</div>`
          : '<div class="empty-state"><p>아직 검토 완료된 공연이 없습니다.</p></div>'}</section>`;
    }
    if (adminTab === 'actors') {
      const q = adminActorQuery.trim().toLowerCase();
      const custom = customActors().map(a => ({...a, source:'등록 신청'}));
      const base = DATA.actors.map(a => ({...a, source:'기본 데이터', status:'approved'}));
      const list = [...custom, ...base].filter(a => !q || [a.name, a.role, a.agency, actorTypeLabel(a), a.school, a.department, ...(a.works || []).map(w => w[1])].join(' ').toLowerCase().includes(q));
      const editing = customActors().find(a => a.id === adminEditingActorId);
      return `<section class="panel admin-panel"><div class="panel-head"><h2>배우 관리</h2><span class="count">검색 결과 ${list.length}명</span></div>
        <form class="admin-search" id="adminActorSearchForm"><input class="field" id="adminActorQuery" type="search" value="${esc(adminActorQuery)}" placeholder="배우 이름, 소속사, 대표작 검색"><button class="btn btn-purple" type="submit">검색</button></form>
        <p class="panel-note">사용자가 신청한 배우는 수정·삭제할 수 있습니다. 기본 배우 데이터는 조회만 가능하며, 데이터 파일 갱신으로 관리됩니다.</p>
        ${editing ? adminActorEditHTML(editing) : ''}
        <div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>배우</th><th>구분</th><th>상태</th><th>소속사</th><th>관리</th></tr></thead>
        <tbody>${list.slice(0, 100).map(a => { const st = actorStatus(a); const isCustom = a.source === '등록 신청'; return `<tr>
          <td><span class="admin-person"><img src="${esc(a.image)}" alt=""><span><strong>${esc(a.name)} ${studentBadgeHTML(a)}</strong><small>${esc(actorTypeLabel(a))}${studentInfoText(a) ? ` · ${esc(studentInfoText(a))}` : ''} · ${esc(a.role || '')}</small></span></span></td>
          <td>${a.source}</td><td><span class="status-badge status-${st}">${statusLabel(st)}</span></td><td>${esc(a.agency || '-')}</td>
          <td><span class="list-actions">${st === 'approved' ? `<a class="btn btn-small btn-ghost" href="actors.html#${encodeURIComponent(a.id)}">보기</a>` : ''}${isCustom ? `<button class="btn btn-small btn-purple" data-admin-edit-actor="${esc(a.id)}">수정</button><button class="btn btn-small btn-danger" data-admin-delete-actor="${esc(a.id)}">삭제</button>` : ''}</span></td></tr>`; }).join('')}</tbody></table></div>
        ${list.length > 100 ? `<p class="panel-note">처음 100명만 표시했습니다. 검색어를 입력해 범위를 좁혀주세요.</p>` : ''}
        ${!list.length ? '<div class="empty-state"><p>검색 결과가 없습니다.</p></div>' : ''}</section>`;
    }
    if (adminTab === 'works') {
      const q = adminWorkQuery.trim().toLowerCase();
      const works = [...DATA.shows, ...MOVIES].filter(w =>
        (adminWorkType === 'all' || (adminWorkType === 'movie' ? w.isMovie : !w.isMovie)) &&
        (!q || [w.title, w.venue, w.type, genreById(w.genre).name].join(' ').toLowerCase().includes(q)));
      return `<section class="panel admin-panel"><div class="panel-head"><h2>공연·영화 관리</h2><span class="count">${works.length}개 작품</span></div>
        <form class="admin-search" id="adminWorkSearchForm"><input class="field" id="adminWorkQuery" type="search" value="${esc(adminWorkQuery)}" placeholder="작품명, 공연장, 장르 검색">
        <select class="field admin-type-select" id="adminWorkType"><option value="all" ${adminWorkType==='all'?'selected':''}>전체</option><option value="show" ${adminWorkType==='show'?'selected':''}>공연</option><option value="movie" ${adminWorkType==='movie'?'selected':''}>영화</option></select>
        <button class="btn btn-purple" type="submit">검색</button></form>
        <p class="panel-note">찜·예매 수는 내 계정 데이터 기준입니다. 작품 기본 정보는 데이터 파일로 관리됩니다.</p>
        <div class="admin-work-grid">${works.map(w => {
          const favCount = favorites().includes(w.id) ? 1 : 0;
          const resCount = reservations().filter(r => r.showId === w.id).length;
          const reviewCount = reviews().filter(r => r.showId === w.id).length;
          return `<article class="admin-work-card">${w.poster ? `<img src="${esc(w.poster)}" alt="">` : '<span class="admin-work-empty">포스터 없음</span>'}
            <div><span class="badge">${esc(w.type)}</span><h3>${esc(w.title)}</h3><p>${esc(w.venue || '')}<br>${esc(w.date || '')}</p>
            <p class="admin-work-stats">찜 ${favCount} · 예매 ${resCount}건 · 후기 ${reviewCount}개</p>
            <button class="btn btn-small btn-ghost" data-admin-open-work="${esc(w.id)}">상세 보기</button></div></article>`;
        }).join('')}</div>${!works.length ? '<div class="empty-state"><p>검색 결과가 없습니다.</p></div>' : ''}</section>`;
    }
    if (adminTab === 'donations') {
      const list = allDonationsForAdmin();
      const completed = list.filter(d => d.status === 'completed' || d.status === 'settled');
      const pending = list.filter(d => d.status === 'pending');
      const sum = (rows, key) => rows.reduce((total, d) => total + (Number(d[key]) || 0), 0);
      const cards = [
        ['후원 신청', `${list.length}건`, `입금 대기 ${pending.length}건`],
        ['입금 확인액', money(sum(completed, 'amount')) || '0원', `완료 ${completed.length}건`],
        ['수수료 합계 (1%)', money(sum(completed, 'feeAmount')) || '0원', `대기 포함 ${money(sum(list.filter(d => d.status !== 'cancelled'), 'feeAmount')) || '0원'}`],
        ['배우 수령액 합계', money(sum(completed, 'actorAmount')) || '0원', '입금 완료 기준']
      ];
      return `<section class="admin-stat-grid donation-stat-grid">${cards.map(([label,value,sub]) =>
        `<article class="admin-stat-card"><span>${label}</span><strong>${value}</strong><small>${sub}</small></article>`).join('')}</section>
        <section class="panel admin-panel"><div class="panel-head"><h2>후원 내역</h2><span class="count">${list.length}건</span></div>
        <p class="panel-note">후원 기능은 아직 준비 중이라 실제 돈이 오가지 않습니다. 활성화 후 흐름은 운영 계좌 수령 → 입금 확인 → 배우 정산(99%) → 수수료(1%) 순서입니다.</p>
        ${list.length ? `<div class="donation-list">${list.map(d => donationItemHTML(d, 'admin')).join('')}</div>`
          : '<div class="empty-state"><p>아직 후원 내역이 없습니다.</p></div>'}
        </section>`;
    }
    if (adminTab === 'inquiries') {
      const list = allInquiries();
      const pendingCount = list.filter(x => x.status === 'pending').length;
      return `<section class="panel admin-panel"><div class="panel-head"><h2>문의 관리</h2><span class="count">전체 ${list.length}건 · 답변 대기 ${pendingCount}건</span></div>
        <p class="panel-note">문의 페이지에서 접수된 문의가 이곳에 모입니다. 답변을 저장하면 로그인한 회원은 문의 페이지의 내 문의 내역에서 확인할 수 있어요.${dbInquiriesCache ? '' : ' 서버 문의 목록을 불러오는 중이거나, 문의 테이블이 아직 준비되지 않아 이 브라우저의 문의만 표시됩니다.'}</p>
        ${list.length ? list.map(x => inquiryItemHTML(x, 'admin')).join('')
          : '<div class="empty-state"><p>아직 접수된 문의가 없습니다.</p></div>'}
        </section>`;
    }
    if (adminTab === 'notifications') {
      const sent = notifications();
      const targetLabel = n => ({'all-members':'전체 회원','all-actors':'전체 배우',
        'member':`특정 회원 · ${n.targetId}`,
        'actor':`특정 배우 · ${actorById(n.targetId)?.name || n.targetId}`}[n.targetType] || n.targetType);
      return `<section class="panel admin-panel"><div class="panel-head"><h2>알림 보내기</h2></div>
        <p class="panel-note">알림은 서버를 통해 발송됩니다. 회원과 배우 대상을 각각 나눠 고르면 해당 계정의 알림함과 배너로 표시됩니다.</p>
        <form id="adminNotificationForm" class="admin-notif-form">
          ${notifTargetHTML()}
          <label class="form-field"><span>제목</span>
            <input class="field" id="notifTitle" type="text" maxlength="60" placeholder="알림 제목" required></label>
          <label class="form-field"><span>내용</span>
            <textarea class="field" id="notifBody" rows="3" maxlength="300" placeholder="알림 내용" required></textarea></label>
          <label class="form-field"><span>바로가기 화면 (선택)</span>
            <select class="field" id="notifLink">
              <option value="">없음</option>
              <option value="mypage.html">마이페이지</option>
              <option value="index.html">홈</option>
              <option value="genres.html">장르·공연</option>
              <option value="actors.html">배우</option>
            </select></label>
          <button class="btn btn-purple" type="submit" id="notifSubmitBtn">알림 보내기</button>
        </form></section>
        <section class="panel admin-panel"><div class="panel-head"><h2>보낸 알림</h2><span class="count">${sent.length}개</span></div>
          ${sent.length ? sent.map(n=>`<div class="list-item"><div class="list-main"><h3>${esc(n.title)}</h3><p>${esc(n.body)}</p><p>${esc(targetLabel(n))} · ${fmtDateTime(n.createdAt)} · 읽음 ${(n.readBy||[]).length}명</p></div><button class="btn btn-small btn-danger" data-admin-delete-notification="${esc(n.id)}">삭제</button></div>`).join('')
            : '<div class="empty-state"><p>아직 보낸 알림이 없습니다.</p></div>'}
        </section>`;
    }

    if (adminTab === 'analytics') {
      if (!isSuperAdminUser()) {
        return `<section class="panel admin-panel"><div class="panel-head"><h2>방문 통계</h2></div>
          <div class="empty-state"><p>방문 통계는 최종 관리자만 볼 수 있습니다.</p></div></section>`;
      }
      if (analyticsCache === 'unavailable') {
        return `<section class="panel admin-panel"><div class="panel-head"><h2>방문 통계</h2></div>
          <div class="empty-state"><p>통계 테이블이 아직 준비되지 않았습니다. Supabase SQL Editor에서 supabase/schema-analytics.sql을 실행하면 방문 기록이 쌓이기 시작합니다.</p></div></section>`;
      }
      if (!analyticsCache || analyticsCache === 'loading') {
        return `<section class="panel admin-panel"><div class="panel-head"><h2>방문 통계</h2></div>
          <div class="empty-state"><p>통계를 불러오는 중입니다…</p></div></section>`;
      }
      const sessions = analyticsCache.sessions || [];
      const profiles = analyticsCache.profiles || [];
      const nowMs = Date.now();
      const dayMs = 86400000;
      const periodStart = days => {
        const d = new Date(); d.setHours(0, 0, 0, 0);
        return d.getTime() - (days - 1) * dayMs;
      };
      const fmtDuration = sec => {
        sec = Math.max(0, Math.round(Number(sec) || 0));
        if (sec < 60) return `${sec}초`;
        const m = Math.floor(sec / 60), h = Math.floor(m / 60);
        return h ? `${h}시간 ${m % 60}분` : `${m}분 ${sec % 60}초`;
      };
      const statsFor = days => {
        const from = periodStart(days);
        const rows = sessions.filter(r => new Date(r.started_at).getTime() >= from);
        const visitors = new Set(rows.map(r => r.visitor_id));
        const byVisitor = {};
        rows.forEach(r => { byVisitor[r.visitor_id] = (byVisitor[r.visitor_id] || 0) + 1; });
        const returning = Object.values(byVisitor).filter(n => n > 1).length;
        const signups = profiles.filter(pr =>
          pr.created_at && new Date(pr.created_at).getTime() >= from).length;
        return {
          visits: rows.length,
          visitors: visitors.size,
          pageViews: rows.reduce((sum, r) => sum + (Number(r.page_views) || 0), 0),
          returnRate: visitors.size ? returning / visitors.size * 100 : 0,
          signups,
          conversion: visitors.size ? signups / visitors.size * 100 : 0,
          avgDuration: rows.length
            ? rows.reduce((sum, r) => sum + (Number(r.duration_seconds) || 0), 0) / rows.length : 0
        };
      };
      const cur = statsFor(analyticsPeriod);
      const pct = v => `${v.toFixed(1)}%`;
      const cards = [
        ['방문 세션', `${cur.visits}회`, `최근 ${analyticsPeriod}일`],
        ['순 방문자', `${cur.visitors}명`, '브라우저 기준'],
        ['페이지뷰', `${cur.pageViews}회`, '열어본 페이지 수'],
        ['재방문율', pct(cur.returnRate), '2회 이상 방문한 방문자 비율'],
        ['신규 회원가입', `${cur.signups}명`, `최근 ${analyticsPeriod}일 가입`],
        ['회원가입 전환율', pct(cur.conversion), '신규 가입 ÷ 순 방문자'],
        ['평균 체류 시간', fmtDuration(cur.avgDuration), '방문 세션당 평균'],
        ['전체 회원', `${profiles.length}명`, '서버 가입 기준']
      ];
      // 최근 14일 일별 방문 막대
      const daily = [];
      for (let i = 13; i >= 0; i--) {
        const start = periodStart(1) - i * dayMs;
        const rows = sessions.filter(r => {
          const t = new Date(r.started_at).getTime();
          return t >= start && t < start + dayMs;
        });
        daily.push({label: new Date(start).toLocaleDateString('ko-KR', {month:'numeric', day:'numeric'}),
          visits: rows.length, visitors: new Set(rows.map(r => r.visitor_id)).size});
      }
      const dailyMax = Math.max(1, ...daily.map(d => d.visits));
      // 회원별 접속 정리
      const byUser = {};
      sessions.filter(r => r.user_id).forEach(r => {
        const u = byUser[r.user_id] || (byUser[r.user_id] =
          {sessions: 0, pageViews: 0, duration: 0, lastSeen: ''});
        u.sessions += 1;
        u.pageViews += Number(r.page_views) || 0;
        u.duration += Number(r.duration_seconds) || 0;
        if (!u.lastSeen || r.last_seen_at > u.lastSeen) u.lastSeen = r.last_seen_at;
      });
      const memberRows = profiles.map(pr => ({
        profile: pr, ...(byUser[pr.id] || {sessions: 0, pageViews: 0, duration: 0, lastSeen: ''})
      })).sort((a, b) => String(b.lastSeen).localeCompare(String(a.lastSeen)));
      return `<section class="panel admin-panel"><div class="panel-head"><h2>방문 통계</h2>
        <span class="count">최종 관리자 전용</span></div>
        <p class="panel-note">방문 기록이 쌓이기 시작한 뒤부터 집계됩니다. 순 방문자는 브라우저 기준이며,
          회원가입 전환율은 기간 내 신규 가입자 ÷ 순 방문자입니다.</p>
        <div class="analytics-periods" role="group" aria-label="통계 기간">
          ${[1, 7, 30].map(d => `<button type="button" class="btn btn-small ${analyticsPeriod === d ? 'btn-purple' : 'btn-ghost'}"
            data-analytics-period="${d}">${d === 1 ? '오늘' : `최근 ${d}일`}</button>`).join('')}
          <button type="button" class="btn btn-small btn-ghost" data-analytics-refresh>새로고침</button>
        </div></section>
        <section class="admin-stat-grid analytics-stat-grid">${cards.map(([label, value, sub]) =>
          `<article class="admin-stat-card"><span>${label}</span><strong>${value}</strong><small>${sub}</small></article>`).join('')}</section>
        <section class="panel admin-panel"><div class="panel-head"><h2>일별 방문 (최근 14일)</h2></div>
          <div class="analytics-chart">${daily.map(d => `<div class="analytics-bar-wrap" title="${d.label} 방문 ${d.visits}회 · 순 방문자 ${d.visitors}명">
            <span class="analytics-bar-value">${d.visits || ''}</span>
            <span class="analytics-bar" style="height:${Math.max(3, d.visits / dailyMax * 100)}%"></span>
            <span class="analytics-bar-label">${d.label}</span></div>`).join('')}</div></section>
        <section class="panel admin-panel"><div class="panel-head"><h2>회원별 접속 시간</h2>
          <span class="count">${memberRows.length}명</span></div>
          ${memberRows.length ? `<div class="admin-table-wrap"><table class="admin-table analytics-table">
            <thead><tr><th>회원</th><th>가입일</th><th>최근 접속</th><th>접속 횟수</th><th>페이지뷰</th><th>누적 체류</th><th>평균 체류</th></tr></thead>
            <tbody>${memberRows.map(m => `<tr>
              <td><strong>${esc(m.profile.nickname || m.profile.name || '-')}</strong><br><small>${esc(m.profile.email || '')}</small></td>
              <td>${m.profile.created_at ? esc(String(m.profile.created_at).slice(0, 10)) : '-'}</td>
              <td>${m.lastSeen ? fmtDateTime(m.lastSeen) : '기록 없음'}</td>
              <td>${m.sessions}회</td><td>${m.pageViews}회</td>
              <td>${fmtDuration(m.duration)}</td>
              <td>${m.sessions ? fmtDuration(m.duration / m.sessions) : '-'}</td></tr>`).join('')}</tbody></table></div>`
          : '<div class="empty-state"><p>가입된 회원이 없습니다.</p></div>'}</section>`;
    }
    if (adminTab === 'activity') {
      const res = reservations(); const revs = reviews(); const favs = favorites().map(workById).filter(Boolean);
      return `<section class="panel admin-panel"><div class="panel-head"><h2>예매 관리</h2><span class="count">${res.length}건</span></div>
        ${res.length ? res.map(r => { const w = workById(r.showId); return `<div class="list-item"><div class="list-main">${w?.poster ? `<img class="thumb" src="${esc(w.poster)}" alt="">` : ''}<div><h3>${esc(w?.title || '작품')}</h3><p>${esc(r.date)} ${esc(r.time || '')} · ${esc(r.qty)}매 · ${esc(r.seat || '')}</p></div></div>
          <span class="list-actions"><select class="field admin-status-select" data-reservation-status="${esc(r.id)}">${['예매 완료','관람 완료','취소'].map(st => `<option ${r.status === st ? 'selected' : ''}>${st}</option>`).join('')}</select>
          <button class="btn btn-small btn-danger" data-admin-delete-reservation="${esc(r.id)}">삭제</button></span></div>`; }).join('')
          : '<div class="empty-state"><p>예매 내역이 없습니다.</p></div>'}</section>
        <section class="panel admin-panel"><div class="panel-head"><h2>후기 관리</h2><span class="count">${revs.length}개</span></div>
        ${revs.length ? revs.map(r => `<div class="list-item"><div><h3>${esc(workById(r.showId)?.title || '작품')}</h3><p>${esc(r.text)}</p><p>${esc(r.date || '')}</p></div><button class="btn btn-small btn-danger" data-admin-delete-review="${esc(r.id)}">후기 삭제</button></div>`).join('')
          : '<div class="empty-state"><p>작성된 후기가 없습니다.</p></div>'}</section>
        <section class="panel admin-panel"><div class="panel-head"><h2>관람 기록 관리</h2><span class="count">${watchedRecords().length}건</span></div>
        ${watchedRecords().length ? watchedRecords().map(r => { const w = workById(r.workId); return `<div class="list-item"><div class="list-main">${w?.poster ? `<img class="thumb" src="${esc(w.poster)}" alt="">` : ''}<div><h3>${esc(w?.title || '작품')}</h3><p>${esc(r.date || '')} · ${esc(r.venue || '')} · ${esc(r.seat || '좌석 미입력')}${r.rating ? ` · ★ ${esc(r.rating)}` : ''}</p>${r.comment ? `<p>${esc(r.comment)}</p>` : ''}</div></div><button class="btn btn-small btn-danger" data-admin-delete-watched="${esc(r.id)}">기록 삭제</button></div>`; }).join('')
          : '<div class="empty-state"><p>등록된 관람 기록이 없습니다.</p></div>'}</section>
        <section class="panel admin-panel"><div class="panel-head"><h2>찜 현황</h2><span class="count">${favs.length}개</span></div>
        ${favs.length ? favs.map(w => `<div class="list-item"><div class="list-main">${w.poster ? `<img class="thumb" src="${esc(w.poster)}" alt="">` : ''}<div><h3>${esc(w.title)}</h3><p>${esc(w.type)} · ${esc(w.venue || '')}</p></div></div><button class="btn btn-small btn-ghost" data-admin-open-work="${esc(w.id)}">보기</button></div>`).join('')
          : '<div class="empty-state"><p>찜한 작품이 없습니다.</p></div>'}</section>`;
    }
    if (!isSuperAdminUser()) {
      return `<section class="panel admin-panel"><div class="panel-head"><h2>데이터·설정</h2></div>
        <div class="empty-state"><p>데이터·설정은 최종 관리자만 사용할 수 있습니다.</p></div></section>`;
    }
    const accounts = storage.get('accounts', {});
    const accountList = Object.values(accounts)
      .filter(raw => !isDeletedAccount(raw?.email, raw?.id));
    const adminAccounts = accountList.map(raw => normalizeAccount(raw))
      .filter(a => a.role === 'admin' || isAdminEmail(a.email));
    return `<section class="panel admin-panel"><div class="panel-head"><h2>관리자 권한 관리</h2><span class="count">관리자 ${adminAccounts.length}명</span></div>
      <p class="panel-note">최종 관리자만 관리자 권한을 부여·회수할 수 있습니다. 부여받은 관리자는 검토·문의 답변 등 일반 관리 기능을 사용할 수 있지만, 데이터·설정은 최종 관리자만 사용할 수 있습니다.</p>
      <form class="admin-search" id="adminGrantForm">
        <input class="field" id="adminGrantEmail" type="email" placeholder="회원 이메일" autocomplete="off" required>
        <button class="btn btn-purple" type="submit">관리자 권한 부여</button>
      </form>
      <div class="admin-role-list">${adminAccounts.length ? adminAccounts.map(a => {
        const isSuper = String(a.email || '').toLowerCase() === SUPER_ADMIN_EMAIL;
        return `<div class="list-item"><div class="list-main"><span class="avatar-dot">${esc((displayNameOf(a) || '?').slice(0,1))}</span>
          <div><h3>${esc(displayNameOf(a))} <span class="status-badge status-approved">${isSuper ? '최종 관리자' : '관리자'}</span></h3>
          <p>${esc(a.email || '')}</p></div></div>
          ${isSuper ? '' : `<button class="btn btn-small btn-danger" type="button" data-revoke-admin="${esc(a.email || '')}">권한 회수</button>`}</div>`;
      }).join('') : '<div class="empty-state"><p>관리자 계정이 없습니다.</p></div>'}</div>
      </section>
      <section class="panel admin-panel"><div class="panel-head"><h2>회원 관리</h2><span class="count">${accountList.length}명</span></div>
      <p class="panel-note">서버에 가입된 회원 목록입니다. 비밀번호는 화면에 표시하지 않습니다.</p>
      ${accountList.length ? accountList.map(raw => { const a = normalizeAccount(raw); const meta = [
          a.name && a.name !== a.nickname ? `이름 ${a.name}` : '',
          a.birthdate ? `생년월일 ${a.birthdate}` : '',
          a.gender ? GENDER_LABELS[a.gender] || a.gender : '',
          a.phone, a.region,
          a.interestTypes.length ? `관심 ${a.interestTypes.join('·')}` : '',
          `마케팅 ${a.marketingConsent ? '동의' : '미동의'}`,
          a.createdAt ? `가입 ${String(a.createdAt).slice(0,10)}` : ''
        ].filter(Boolean).join(' · ');
        return `<div class="list-item"><div class="list-main"><span class="avatar-dot">${esc((displayNameOf(a) || '?').slice(0,1))}</span><div><h3>${esc(displayNameOf(a))}${a.role==='admin'?' <span class="status-badge status-approved">관리자</span>':''} <span class="badge">${esc(memberTypeLabel(a))}</span>${memberTypeOf(a)==='producer'?` <span class="status-badge status-${producerStatusOf(a)}">${esc(producerStatusLabel(a))}</span>`:''}</h3><p>${esc(a.email || '')}${a.companyName?` · ${esc(a.companyName)}`:''}</p>${meta?`<p class="admin-account-meta">${esc(meta)}</p>`:''}</div></div><button class="btn btn-small btn-danger" data-admin-delete-account="${esc(a.email || '')}">계정 삭제</button></div>`; }).join('')
        : '<div class="empty-state"><p>가입된 계정이 없습니다.</p></div>'}</section>
      <section class="panel admin-panel"><div class="panel-head"><h2>데이터 관리</h2></div>
        <div class="admin-data-grid">
          <article><h3>데이터 내보내기</h3><p>배우 신청, 찜, 예매, 후기, 계정 등 이 브라우저에 저장된 씬업 사본 데이터를 JSON 파일로 저장합니다. 서버 데이터의 백업이 아니며, 계정 정보가 포함될 수 있으니 안전하게 보관하세요.</p><button class="btn btn-purple" id="adminExportBtn">JSON 다운로드</button></article>
          <article><h3>데이터 가져오기</h3><p>내보낸 JSON 파일을 불러와 현재 브라우저 데이터를 덮어씁니다.</p><label class="btn btn-ghost" for="adminImportFile">JSON 파일 선택</label><input id="adminImportFile" type="file" accept="application/json,.json" hidden><p class="form-error" id="adminImportError"></p></article>
          <article><h3>사용자 데이터 초기화</h3><p>이 브라우저의 배우 신청·찜·예매·후기·계정 사본을 지웁니다. 서버 데이터는 삭제되지 않습니다.</p><button class="btn btn-danger" id="adminResetUserBtn">사용자 데이터 초기화</button></article>
          <article><h3>전체 초기화</h3><p>이 브라우저의 모든 씬업 사본 데이터를 지웁니다. 서버 데이터는 삭제되지 않습니다.</p><button class="btn btn-danger" id="adminResetAllBtn">전체 초기화</button></article>
        </div></section>`;
  }
  function adminActorEditHTML(a) {
    const worksText = (a.works || []).map(w => w.join(' | ')).join('\n');
    return `<form class="admin-edit-form" id="adminActorEditForm" data-id="${esc(a.id)}">
      <div class="panel-head"><h3>${esc(a.name)} 배우 수정</h3><button class="btn btn-small btn-ghost" type="button" id="adminEditCancel">닫기</button></div>
      <div class="admin-edit-grid">
        <label class="form-field"><span>이름</span><input class="field" id="admName" value="${esc(a.name)}" required></label>
        <label class="form-field"><span>성별</span><select class="field" id="admGender"><option value="" ${!a.gender?'selected':''}>선택 안 함</option><option value="male" ${a.gender==='male'?'selected':''}>남자 배우</option><option value="female" ${a.gender==='female'?'selected':''}>여자 배우</option></select></label>
        <label class="form-field"><span>배우 구분</span><select class="field" id="admActorType">${Object.entries(ACTOR_TYPES).map(([v,l]) => `<option value="${v}" ${actorTypeOf(a)===v?'selected':''}>${l}</option>`).join('')}</select></label>
        <label class="form-field"><span>활동 분야</span><input class="field" id="admRole" value="${esc(a.role || '')}"></label>
        <label class="form-field adm-student-field" ${isStudentActor(a)?'':'hidden'}><span>학교명</span><input class="field" id="admSchool" value="${esc(a.school || '')}"></label>
        <label class="form-field adm-student-field" ${isStudentActor(a)?'':'hidden'}><span>학과</span><input class="field" id="admDepartment" value="${esc(a.department || '')}"></label>
        <label class="form-field adm-student-field" ${isStudentActor(a)?'':'hidden'}><span>학년</span><select class="field" id="admGrade">${['','1학년','2학년','3학년','4학년','5학년 이상','휴학 중','졸업 예정'].map(g => `<option value="${g}" ${(a.grade||'')===g?'selected':''}>${g || '선택 안 함'}</option>`).join('')}</select></label>
        <label class="form-field"><span>소속사</span><input class="field" id="admAgency" value="${esc(a.agency || '')}"></label>
        <label class="form-field"><span>출생</span><input class="field" id="admBirth" value="${esc(a.birth || '')}"></label>
        <label class="form-field"><span>데뷔</span><input class="field" id="admDebut" value="${esc(a.debut || '')}"></label>
        <label class="form-field"><span>학력</span><input class="field" id="admEducation" value="${esc(a.education || '')}"></label>
        <label class="form-field"><span>신체</span><input class="field" id="admBody" value="${esc(a.body || '')}"></label>
        <label class="form-field"><span>공개 상태</span><select class="field" id="admStatus">${[['pending','검토 중'],['approved','승인됨'],['rejected','반려됨']].map(([v,l]) => `<option value="${v}" ${actorStatus(a)===v?'selected':''}>${l}</option>`).join('')}</select></label>
        <label class="form-field"><span>반려 사유</span><input class="field" id="admRejectionReason" value="${esc(a.rejectionReason || '')}"></label>
      </div>
      <label class="form-field"><span>소개글</span><textarea class="field" id="admDesc">${esc(a.desc || '')}</textarea></label>
      <label class="form-field"><span>대표작 (한 줄에 연도 | 작품명 | 배역)</span><textarea class="field" id="admWorks">${esc(worksText)}</textarea></label>
      <label class="form-field"><span>사진 경로 또는 데이터 URL</span><input class="field" id="admImage" value="${esc(a.image || '')}"></label>
      <div class="complete-actions"><button class="btn btn-purple" type="submit">수정 저장</button></div>
    </form>`;
  }
  function updateCustomActor(id, patch) {
    const list = customActors();
    const idx = list.findIndex(a => a.id === id); if (idx < 0) return false;
    list[idx] = {...list[idx], ...patch};
    if (dbLoggedIn() && isDbId(id)) dbPush(DB.updateApplication(id, actorToDb(list[idx], {forUpdate: true})));
    dbActorsCache = dbActorsCache.map(a => a.id === id ? list[idx] : a);
    if (!saveCustomActors(list)) return false;
    if (actorStatus(list[idx]) !== 'approved') {
      personalSet('favoriteActors', personalGet('favoriteActors', []).filter(x => x !== id));
    }
    return true;
  }
  async function setAdminRoleByEmail(email, role) {
    if (!isSuperAdminUser()) return {ok:false, reason:'not-super'};
    const target = String(email || '').trim().toLowerCase();
    if (!target) return {ok:false, reason:'empty'};
    if (target === SUPER_ADMIN_EMAIL) return {ok:false, reason:'super'};
    const accounts = storage.get('accounts', {});
    let account = accounts[target] ? normalizeAccount(accounts[target]) : null;
    let dbOk = false;
    if (dbLoggedIn() && DB.client) {
      try {
        const found = await DB.client.from('profiles').select('*').eq('email', target).limit(1);
        const profile = found?.data?.[0];
        if (profile) {
          if (!account) account = accountFromProfile(profile, null, {});
          const updated = await DB.client.from('profiles').update({role}).eq('id', profile.id).select();
          dbOk = !updated.error && (updated.data || []).length > 0;
        }
      } catch {}
    }
    if (!account && !dbOk) return {ok:false, reason:'not-found'};
    if (account) {
      accounts[target] = {...account, role};
      storage.set('accounts', accounts);
    }
    return {ok:true, dbOk, account};
  }
  // 회원 삭제: 서버 프로필(과 연결 기록)을 실제로 지워졌는지 확인한 뒤에만
  // 로컬 목록에서 제거합니다. 예전 코드는 결과를 확인하지 않는 dbPush로 던져놓고
  // 바로 "삭제했습니다"라고 해서, 실패해도 성공한 것처럼 보였고
  // 계정 id가 로컬에 없으면 서버 삭제 자체를 건너뛰었습니다.
  async function deleteMemberAccount(email) {
    const normalized = String(email || '').trim().toLowerCase();
    if (!normalized || normalized === SUPER_ADMIN_EMAIL) return {ok:false, server:'none'};
    const accounts = storage.get('accounts', {});
    const localKey = Object.keys(accounts)
      .find(key => String(key).trim().toLowerCase() === normalized);
    let targetId = (localKey && accounts[localKey]?.id) || '';
    let server = 'none';
    if (dbLoggedIn() && DB.client) {
      try {
        if (!targetId) {
          const found = await DB.client.from('profiles').select('id,email')
            .eq('email', normalized).limit(1);
          if (found?.error) throw found.error;
          targetId = found?.data?.[0]?.id || '';
        }
        if (targetId) {
          // 로그인 계정(auth)까지 지우는 RPC가 있으면 그걸 먼저 씁니다.
          // (supabase/schema-member-delete.sql 실행 후 활성화됩니다)
          const rpc = await DB.client.rpc('admin_delete_member', {target_id: targetId});
          if (!rpc?.error && rpc?.data === true) {
            server = 'auth';
          } else {
            // RPC가 없거나 실패하면 프로필 행을 지우고, 지워진 행이 있는지 확인합니다.
            const related = ['favorites','reservations','reviews','watched','tastes',
              'comments','actor_claims','actor_page_customizations','notification_hides'];
            await Promise.all(related.map(table =>
              Promise.resolve(DB.client.from(table).delete().eq('user_id', targetId)).catch(() => null)));
            const deleted = await DB.client.from('profiles').delete()
              .eq('id', targetId).select('id');
            if (deleted?.error) throw deleted.error;
            if ((deleted?.data || []).length) server = 'profile';
            else {
              // 이미 지워진 상태인지 재확인합니다.
              const check = await DB.client.from('profiles').select('id')
                .eq('id', targetId).limit(1);
              if (!check?.error && !(check?.data || []).length) server = 'profile';
            }
          }
        } else {
          // 서버에 프로필이 없는 로컬 전용 계정입니다.
          server = 'local';
        }
      } catch (error) {
        console.warn('[sceneup] 회원 삭제 실패', error?.message || error);
        return {ok:false, server:'failed'};
      }
      if (server === 'none') return {ok:false, server:'failed'};
    }
    markAccountDeleted(normalized, targetId);
    purgeLocalMemberRecords(normalized, targetId);
    if (String(getUser()?.email || '').trim().toLowerCase() === normalized) logout();
    return {ok:true, server, id: targetId};
  }
  function bindAdminContent() {
    const root = $('#adminContent'); if (!root) return;
    bindDonationActions(root);
    if (adminTab === 'analytics' && isSuperAdminUser()) {
      $$('[data-analytics-period]', root).forEach(btn =>
        btn.addEventListener('click', () => {
          analyticsPeriod = Number(btn.dataset.analyticsPeriod) || 7;
          renderAdmin();
        }));
      $('[data-analytics-refresh]', root)?.addEventListener('click', () => {
        analyticsCache = null; renderAdmin();
      });
      if (analyticsCache === null) {
        analyticsCache = 'loading';
        (async () => {
          if (!dbAvailable() || !DB.client) { analyticsCache = 'unavailable'; }
          else {
            try {
              const from = new Date(Date.now() - 30 * 86400000).toISOString();
              const [sess, profs] = await Promise.all([
                DB.client.from('analytics_sessions').select('*')
                  .gte('started_at', from)
                  .order('started_at', {ascending: false}).limit(10000),
                DB.client.from('profiles')
                  .select('id,email,name,nickname,created_at')
                  .order('created_at', {ascending: false}).limit(10000)
              ]);
              analyticsCache = (sess.error || profs.error) ? 'unavailable'
                : {sessions: sess.data || [], profiles: profs.data || []};
            } catch { analyticsCache = 'unavailable'; }
          }
          if (page === 'admin' && adminTab === 'analytics') renderAdmin();
        })();
      }
    }
    if (adminTab === 'inquiries' && dbInquiriesCache === null && !inquiriesLoadTried) {
      inquiriesLoadTried = true;
      loadInquiriesFromDb().then(changed => {
        if (changed && page === 'admin' && adminTab === 'inquiries') renderAdmin();
      }).catch(() => {});
    }
    $$('[data-inquiry-save]', root).forEach(btn => btn.addEventListener('click', async () => {
      const id = btn.dataset.inquirySave;
      const answer = $(`[data-inquiry-answer="${CSS.escape(id)}"]`, root)?.value.trim() || '';
      let status = $(`[data-inquiry-status="${CSS.escape(id)}"]`, root)?.value || 'pending';
      if (answer && status === 'pending') status = 'answered';
      btn.disabled = true;
      const ok = await updateInquiry(id, {answer, status});
      toast(ok ? '문의 답변과 상태를 저장했습니다.' : '이 브라우저에는 저장했지만 서버 저장에 실패했습니다.');
      renderAdmin();
    }));
    $$('[data-inquiry-delete]', root).forEach(btn => btn.addEventListener('click', async () => {
      if (!confirm('이 문의를 삭제할까요?')) return;
      await deleteInquiry(btn.dataset.inquiryDelete);
      toast('문의를 삭제했습니다.'); renderAdmin();
    }));
    if (adminTab === 'actor-claims' && actorClaimsLoadTriedFor !== 'admin-page') {
      actorClaimsLoadTriedFor = 'admin-page';
      loadActorClaimsFromDb({admin:true}).then(changed => {
        if (changed && page === 'admin' && adminTab === 'actor-claims') renderAdmin();
      }).catch(() => {});
    }
    $$('[data-approve-claim]', root).forEach(btn => btn.addEventListener('click', async () => {
      btn.disabled = true;
      const {dbOk, claim} = await reviewActorClaim(btn.dataset.approveClaim, 'approved');
      toast(dbOk ? `${claim?.actorName || '배우'} 페이지를 회원에게 넘겨줬습니다.`
        : '이 브라우저에는 승인했지만 서버 저장에 실패했습니다.');
      renderAdmin();
    }));
    $$('[data-reject-claim]', root).forEach(btn => btn.addEventListener('click', async () => {
      const id = btn.dataset.rejectClaim;
      const reason = $(`[data-claim-reject-reason="${CSS.escape(id)}"]`, root)?.value.trim();
      if (!reason) { toast('반려 사유를 입력해주세요.'); return; }
      btn.disabled = true;
      const {dbOk} = await reviewActorClaim(id, 'rejected', reason);
      toast(dbOk ? '배우 본인 확인을 반려했습니다.' : '이 브라우저에는 저장했지만 서버 저장에 실패했습니다.');
      renderAdmin();
    }));
    $$('[data-delete-claim]', root).forEach(btn => btn.addEventListener('click', async () => {
      if (!confirm('이 본인 확인 신청을 삭제할까요?')) return;
      await deleteActorClaim(btn.dataset.deleteClaim);
      toast('본인 확인 신청을 삭제했습니다.'); renderAdmin();
    }));
    if ((adminTab === 'producers' || adminTab === 'show-reviews')
        && showApplicationsLoadTriedFor !== 'admin-page') {
      showApplicationsLoadTriedFor = 'admin-page';
      Promise.all([
        loadShowApplicationsFromDb({admin:true}),
        dbLoggedIn() ? DB.listProfiles() : Promise.resolve(null)
      ]).then(([changed, profileRows]) => {
        if (profileRows) {
          const accounts = storage.get('accounts', {});
          profileRows.forEach(profile => {
            if (profile.email && !isDeletedAccount(profile.email, profile.id)) accounts[profile.email] = {
              ...accountFromProfile(profile, null, accounts[profile.email] || {}),
              passwordHash: accounts[profile.email]?.passwordHash || ''
            };
          });
          storage.set('accounts', accounts);
        }
        if ((changed || profileRows) && page === 'admin') renderAdmin();
      }).catch(() => {});
    }
    $$('[data-approve-producer]', root).forEach(btn => btn.addEventListener('click', async () => {
      btn.disabled = true;
      const {dbOk} = await updateProducerApproval(btn.dataset.approveProducer, 'approved');
      toast(dbOk ? '제작사를 승인했습니다.'
        : '이 브라우저에는 승인했지만 서버 저장에 실패했습니다.');
      renderAdmin();
    }));
    $$('[data-reject-producer]', root).forEach(btn => btn.addEventListener('click', async () => {
      const email = btn.dataset.rejectProducer;
      const reason = $(`[data-producer-reject-reason="${CSS.escape(email)}"]`, root)?.value.trim();
      if (!reason) { toast('반려 사유를 입력해주세요.'); return; }
      btn.disabled = true;
      const {dbOk} = await updateProducerApproval(email, 'rejected', reason);
      toast(dbOk ? '제작사 가입을 반려했습니다.' : '이 브라우저에는 저장했지만 서버 저장에 실패했습니다.');
      renderAdmin();
    }));
    $$('[data-approve-show]', root).forEach(btn => btn.addEventListener('click', async () => {
      btn.disabled = true;
      const {ok, dbOk} = await updateShowApplication(btn.dataset.approveShow, {
        status:'approved', rejectionReason:'', reviewedAt:new Date().toISOString()
      });
      toast(ok && dbOk ? '공연을 승인했습니다. 공개 목록에 반영됐습니다.'
        : '이 브라우저에는 승인했지만 서버 저장에 실패했습니다.');
      renderAdmin();
    }));
    $$('[data-reject-show]', root).forEach(btn => btn.addEventListener('click', async () => {
      const id = btn.dataset.rejectShow;
      const reason = $(`[data-show-reject-reason="${CSS.escape(id)}"]`, root)?.value.trim();
      if (!reason) { toast('반려 사유를 입력해주세요.'); return; }
      btn.disabled = true;
      const {dbOk} = await updateShowApplication(id, {
        status:'rejected', rejectionReason:reason, reviewedAt:new Date().toISOString()
      });
      toast(dbOk ? '공연 등록 신청을 반려했습니다.' : '이 브라우저에는 저장했지만 서버 저장에 실패했습니다.');
      renderAdmin();
    }));
    $$('[data-admin-delete-show]', root).forEach(btn => btn.addEventListener('click', async () => {
      const app = allShowApplications().find(x => x.id === btn.dataset.adminDeleteShow);
      if (!confirm(`${app?.title || '이 공연'} 등록 신청을 삭제할까요?`)) return;
      await deleteShowApplication(btn.dataset.adminDeleteShow);
      toast('공연 등록 신청을 삭제했습니다.'); renderAdmin();
    }));
    bindShowCards(root);
    if (adminTab === 'donations') {
      loadDonationsForPage().then(changed => { if (changed && page === 'admin' && adminTab === 'donations') renderAdmin(); }).catch(() => {});
    }
    $$('[data-admin-go]', root).forEach(btn => btn.addEventListener('click', () => { adminTab = btn.dataset.adminGo; renderAdmin(); }));
    const syncNotifTargetUI = () => {
      const form = $('#adminNotificationForm', root); if (!form) return;
      const plan = notifTargetPlan();
      ['member','actor'].forEach(group => {
        const mode = group === 'member' ? adminNotifState.memberMode : adminNotifState.actorMode;
        $$(`[data-notif-mode^="${group}:"]`, form).forEach(btn => {
          const active = btn.dataset.notifMode === `${group}:${mode}`;
          btn.classList.toggle('active', active);
          btn.setAttribute('aria-pressed', String(active));
        });
        const picker = $(`[data-notif-picker="${group}"]`, form);
        if (picker) picker.hidden = mode !== 'some';
        const count = group === 'member' ? plan.memberCount : plan.actorCount;
        const label = group === 'member' ? plan.memberLabel : plan.actorLabel;
        const headCount = $(`[data-notif-group-count="${group}"]`, form);
        if (headCount) headCount.textContent = mode === 'none' ? '보내지 않음' : label;
        const pickCount = $(`[data-notif-pick-count="${group}"]`, form);
        if (pickCount) pickCount.textContent = `${count}명 선택됨`;
      });
      const summary = $('#notifTargetSummary', form);
      if (summary) summary.innerHTML = notifTargetSummaryHTML(plan);
      const submitBtn = $('#notifSubmitBtn', form);
      if (submitBtn) {
        submitBtn.textContent = plan.total ? `알림 보내기 (총 ${plan.total}명)` : '알림 보내기';
        submitBtn.disabled = !plan.total;
      }
      return plan;
    };
    const notifForm = $('#adminNotificationForm', root);
    if (notifForm) {
      $$('[data-notif-mode]', notifForm).forEach(btn => btn.addEventListener('click', () => {
        const [group, mode] = btn.dataset.notifMode.split(':');
        if (group === 'member') adminNotifState.memberMode = mode;
        else adminNotifState.actorMode = mode;
        syncNotifTargetUI();
      }));
      $$('[data-notif-search]', notifForm).forEach(input =>
        input.addEventListener('input', () => {
          const group = input.dataset.notifSearch;
          if (group === 'member') adminNotifState.memberQuery = input.value;
          else adminNotifState.actorQuery = input.value;
          const list = $(`[data-notif-list="${group}"]`, notifForm);
          if (list) list.innerHTML = notifPickerListHTML(group);
        }));
      notifForm.addEventListener('change', e => {
        const box = e.target.closest?.('[data-notif-pick]');
        if (!box) return;
        const selected = box.dataset.notifPick === 'member'
          ? adminNotifState.memberSel : adminNotifState.actorSel;
        if (box.checked) selected.add(box.value); else selected.delete(box.value);
        syncNotifTargetUI();
      });
      $$('[data-notif-select-all]', notifForm).forEach(btn =>
        btn.addEventListener('click', () => {
          const group = btn.dataset.notifSelectAll;
          $$(`[data-notif-pick="${group}"]`, notifForm).forEach(box => {
            box.checked = true;
            (group === 'member' ? adminNotifState.memberSel : adminNotifState.actorSel).add(box.value);
          });
          syncNotifTargetUI();
        }));
      $$('[data-notif-select-none]', notifForm).forEach(btn =>
        btn.addEventListener('click', () => {
          const group = btn.dataset.notifSelectNone;
          (group === 'member' ? adminNotifState.memberSel : adminNotifState.actorSel).clear();
          $$(`[data-notif-pick="${group}"]`, notifForm).forEach(box => { box.checked = false; });
          syncNotifTargetUI();
        }));
      syncNotifTargetUI();
    }
    notifForm?.addEventListener('submit', e => {
      e.preventDefault();
      const plan = notifTargetPlan();
      if (!plan.total || !plan.sends.length) { toast('받는 사람을 선택해주세요.'); return; }
      const title = $('#notifTitle', root).value.trim();
      const body = $('#notifBody', root).value.trim();
      const parts = [plan.memberLabel, plan.actorLabel].filter(Boolean).join(' + ');
      if (!confirm(`총 ${plan.total}명에게 알림을 보낼까요?
${parts}
제목: ${title}`)) return;
      plan.sends.forEach(send => sendNotification({
        title, body, targetType: send.targetType, targetId: send.targetId,
        link: $('#notifLink', root).value, silent: true
      }));
      toast(`총 ${plan.total}명에게 알림을 보냈습니다.`);
      renderAdmin();
    });
    $$('[data-admin-delete-notification]', root).forEach(btn => btn.addEventListener('click', () => {
      if (dbLoggedIn() && isDbId(btn.dataset.adminDeleteNotification)) dbPush(DB.deleteNotification(btn.dataset.adminDeleteNotification));
      storage.set('notifications', notifications().filter(n => n.id !== btn.dataset.adminDeleteNotification));
      updateNotificationBadge(); renderAdmin();
    }));
    $$('[data-approve-actor]', root).forEach(btn => btn.addEventListener('click', () => {
      if (updateCustomActor(btn.dataset.approveActor, {status:'approved', reviewedAt:new Date().toISOString(), rejectionReason:''})) {
        toast('배우 등록을 승인했습니다. 공개 목록에 반영됐습니다.'); renderAdmin();
      }
    }));
    $$('[data-reject-actor]', root).forEach(btn => btn.addEventListener('click', () => {
      const id = btn.dataset.rejectActor;
      const reason = $(`[data-reject-reason="${CSS.escape(id)}"]`, root)?.value.trim();
      if (!reason) { toast('반려 사유를 입력해주세요.'); $(`[data-reject-reason="${CSS.escape(id)}"]`, root)?.focus(); return; }
      if (updateCustomActor(id, {status:'rejected', reviewedAt:new Date().toISOString(), rejectionReason:reason})) {
        toast('배우 등록 신청을 반려했습니다.'); renderAdmin();
      }
    }));
    $$('[data-admin-delete-actor]', root).forEach(btn => btn.addEventListener('click', () => {
      const actor = customActors().find(a => a.id === btn.dataset.adminDeleteActor);
      if (!confirm(`${actor?.name || '이 배우'} 등록 신청을 삭제할까요?`)) return;
      if (dbLoggedIn() && isDbId(btn.dataset.adminDeleteActor)) dbPush(DB.deleteApplication(btn.dataset.adminDeleteActor));
      dbActorsCache = dbActorsCache.filter(a => a.id !== btn.dataset.adminDeleteActor);
      if (saveCustomActors(customActors().filter(a => a.id !== btn.dataset.adminDeleteActor))) {
        personalSet('favoriteActors', personalGet('favoriteActors', []).filter(x => x !== btn.dataset.adminDeleteActor));
        if (adminEditingActorId === btn.dataset.adminDeleteActor) adminEditingActorId = '';
        toast('배우 등록 신청을 삭제했습니다.'); renderAdmin();
      }
    }));
    $$('[data-admin-edit-actor]', root).forEach(btn => btn.addEventListener('click', () => {
      adminEditingActorId = btn.dataset.adminEditActor; adminTab = 'actors'; renderAdmin();
      $('#adminActorEditForm')?.scrollIntoView({behavior:'smooth', block:'start'});
    }));
    $('#adminActorSearchForm')?.addEventListener('submit', e => { e.preventDefault(); adminActorQuery = $('#adminActorQuery').value; renderAdmin(); });
    $('#adminWorkSearchForm')?.addEventListener('submit', e => { e.preventDefault(); adminWorkQuery = $('#adminWorkQuery').value; adminWorkType = $('#adminWorkType').value; renderAdmin(); });
    $('#adminEditCancel')?.addEventListener('click', () => { adminEditingActorId = ''; renderAdmin(); });
    $('#admActorType', root)?.addEventListener('change', e => {
      $$('.adm-student-field', root).forEach(el => { el.hidden = e.target.value !== 'student'; });
    });
    $('#adminActorEditForm')?.addEventListener('submit', e => {
      e.preventDefault();
      const id = e.currentTarget.dataset.id;
      const val = sel => ($(sel, root)?.value || '').trim();
      const works = val('#admWorks').split('\n').map(line => line.split('|').map(x => x.trim()))
        .filter(parts => parts[1]).map(parts => [esc(parts[0] || ''), esc(parts[1]), esc(parts[2] || '')]);
      const status = val('#admStatus');
      const actorType = ACTOR_TYPES[val('#admActorType')] ? val('#admActorType') : 'pro';
      const ok = updateCustomActor(id, {
        actorType,
        school: actorType === 'student' ? esc(val('#admSchool')) : '',
        department: actorType === 'student' ? esc(val('#admDepartment')) : '',
        grade: actorType === 'student' ? esc(val('#admGrade')) : '',
        name: esc(val('#admName')), gender: val('#admGender'), role: esc(val('#admRole') || '뮤지컬 배우'),
        agency: esc(val('#admAgency')), birth: esc(val('#admBirth')), debut: esc(val('#admDebut')),
        education: esc(val('#admEducation')), body: esc(val('#admBody')), desc: esc(val('#admDesc')),
        image: safeImageSrc(val('#admImage')) || placeholderImage(val('#admName')), works, status,
        rejectionReason: status === 'rejected' ? val('#admRejectionReason') : '',
        reviewedAt: status === 'pending' ? '' : new Date().toISOString()
      });
      if (ok) { adminEditingActorId = ''; toast('배우 정보를 수정했습니다.'); renderAdmin(); }
    });
    $$('[data-admin-open-work]', root).forEach(btn => btn.addEventListener('click', () => openShow(btn.dataset.adminOpenWork)));
    $$('[data-reservation-status]', root).forEach(sel => sel.addEventListener('change', () => {
      const target = reservations().find(r => r.id === sel.dataset.reservationStatus);
      const list = reservations().map(r => r.id === sel.dataset.reservationStatus ? {...r, status:sel.value} : r);
      personalSet('reservations', list);
      const dbId = target?.dbId || (isDbId(target?.id) ? target.id : '');
      if (dbLoggedIn() && dbId) dbPush(DB.updateReservation(dbId, {status: sel.value}));
      toast('예매 상태를 변경했습니다.'); renderAdmin();
    }));
    $$('[data-admin-delete-reservation]', root).forEach(btn => btn.addEventListener('click', () => {
      if (!confirm('이 예매 내역을 삭제할까요?')) return;
      const target = reservations().find(r => r.id === btn.dataset.adminDeleteReservation);
      const dbId = target?.dbId || (isDbId(target?.id) ? target.id : '');
      if (dbLoggedIn() && dbId) dbPush(DB.deleteReservation(dbId));
      personalSet('reservations', reservations().filter(r => r.id !== btn.dataset.adminDeleteReservation));
      toast('예매 내역을 삭제했습니다.'); renderAdmin();
    }));
    $$('[data-admin-delete-review]', root).forEach(btn => btn.addEventListener('click', () => {
      if (!confirm('이 후기를 삭제할까요?')) return;
      const target = reviews().find(r => r.id === btn.dataset.adminDeleteReview);
      const dbId = target?.dbId || (isDbId(target?.id) ? target.id : '');
      if (dbLoggedIn() && dbId) dbPush(DB.deleteReview(dbId));
      personalSet('reviews', reviews().filter(r => r.id !== btn.dataset.adminDeleteReview));
      toast('후기를 삭제했습니다.'); renderAdmin();
    }));
    $$('[data-admin-delete-watched]', root).forEach(btn => btn.addEventListener('click', () => {
      if (!confirm('이 관람 기록을 삭제할까요?')) return;
      const target = watchedRecords().find(r => r.id === btn.dataset.adminDeleteWatched);
      const dbId = target?.dbId || (isDbId(target?.id) ? target.id : '');
      if (dbLoggedIn() && dbId) dbPush(DB.deleteWatched(dbId));
      personalSet('watchedRecords', watchedRecords().filter(r => r.id !== btn.dataset.adminDeleteWatched));
      toast('관람 기록을 삭제했습니다.'); renderAdmin();
    }));
    $('#adminGrantForm')?.addEventListener('submit', async e => {
      e.preventDefault();
      if (!isSuperAdminUser()) { toast('데이터·설정은 최종 관리자만 사용할 수 있습니다.'); return; }
      const email = $('#adminGrantEmail')?.value.trim().toLowerCase() || '';
      const result = await setAdminRoleByEmail(email, 'admin');
      if (!result.ok) {
        toast(result.reason === 'super' ? '최종 관리자 권한은 변경할 수 없습니다.'
          : result.reason === 'not-found' ? '가입된 회원을 찾을 수 없습니다. 이메일을 확인해주세요.'
          : '관리자 권한을 부여하지 못했습니다.');
        return;
      }
      toast(result.dbOk ? `${email} 님에게 관리자 권한을 부여했습니다.`
        : `${email} 님에게 이 브라우저 기준으로 관리자 권한을 부여했습니다. 서버 반영은 확인이 필요합니다.`);
      renderAdmin();
    });
    $$('[data-revoke-admin]', root).forEach(btn => btn.addEventListener('click', async () => {
      if (!isSuperAdminUser()) { toast('데이터·설정은 최종 관리자만 사용할 수 있습니다.'); return; }
      const email = btn.dataset.revokeAdmin;
      if (!confirm(`${email} 님의 관리자 권한을 회수할까요?`)) return;
      btn.disabled = true;
      const result = await setAdminRoleByEmail(email, 'member');
      toast(result.ok ? `${email} 님의 관리자 권한을 회수했습니다.` : '권한을 회수하지 못했습니다.');
      renderAdmin();
    }));
    $$('[data-admin-delete-account]', root).forEach(btn => btn.addEventListener('click', async () => {
      if (!isSuperAdminUser()) { toast('데이터·설정은 최종 관리자만 사용할 수 있습니다.'); return; }
      const email = String(btn.dataset.adminDeleteAccount || '').trim().toLowerCase();
      if (!email) return;
      if (email === SUPER_ADMIN_EMAIL) { toast('최종 관리자 계정은 삭제할 수 없습니다.'); return; }
      if (!confirm(`${email} 계정을 삭제할까요?\n회원 정보와 찜·예매·후기 등 기록이 함께 삭제되며, 다시 로그인할 수 없게 됩니다.`)) return;
      btn.disabled = true;
      btn.textContent = '삭제 중…';
      const result = await deleteMemberAccount(email);
      if (result.ok) {
        toast(result.server === 'auth'
          ? `${email} 계정을 서버에서 완전히 삭제했습니다.`
          : result.server === 'profile'
            ? `${email} 계정을 삭제했습니다. 목록과 기록에서 사라졌고 다시 로그인해도 되살아나지 않습니다.`
            : `${email} 계정을 이 브라우저에서 삭제했습니다. 서버 연결이 없어 서버 삭제는 확인하지 못했습니다.`);
      } else {
        toast('서버에서 계정을 삭제하지 못했습니다. 잠시 후 다시 시도해주세요.');
      }
      renderAdmin();
    }));
    $('#adminExportBtn')?.addEventListener('click', () => {
      if (!isSuperAdminUser()) { toast('데이터·설정은 최종 관리자만 사용할 수 있습니다.'); return; }
      const redactSecrets = value => {
        if (Array.isArray(value)) return value.map(redactSecrets);
        if (!value || typeof value !== 'object') return value;
        return Object.fromEntries(Object.entries(value)
          .filter(([key]) => !['password','passwordHash','accountNumber','account_number'].includes(key))
          .map(([key, item]) => [key, redactSecrets(item)]));
      };
      const entries = {};
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key || !key.startsWith('sceneup:')) continue;
        const raw = localStorage.getItem(key);
        try { entries[key] = JSON.stringify(redactSecrets(JSON.parse(raw))); }
        catch { entries[key] = raw; }
      }
      const blob = new Blob([JSON.stringify({exportedAt:new Date().toISOString(),
        secretsRedacted:true, entries}, null, 2)], {type:'application/json'});
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = `sceneup-data-${new Date().toISOString().slice(0,10)}.json`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast('비밀번호와 계좌번호를 제외하고 씬업 데이터를 내보냈습니다.');
    });
    $('#adminImportFile')?.addEventListener('change', e => {
      if (!isSuperAdminUser()) { toast('데이터·설정은 최종 관리자만 사용할 수 있습니다.'); return; }
      const file = e.target.files && e.target.files[0]; if (!file) return;
      if (file.size > 10 * 1024 * 1024) {
        const err = $('#adminImportError'); if (err) err.textContent = '10MB 이하 JSON 파일만 가져올 수 있습니다.';
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(reader.result);
          const entries = parsed.entries || parsed;
          if (!entries || typeof entries !== 'object' || Array.isArray(entries)) throw new Error('invalid entries');
          const keys = Object.keys(entries).filter(k =>
            /^sceneup:[a-zA-Z0-9:_-]{1,80}$/.test(k)
            && !['sceneup:user','sceneup:autoLogin'].includes(k)
            && String(typeof entries[k] === 'string' ? entries[k] : JSON.stringify(entries[k])).length <= 5 * 1024 * 1024);
          if (!keys.length || keys.length > 200) throw new Error('no valid sceneup keys');
          const stripSecrets = value => {
            if (Array.isArray(value)) return value.map(stripSecrets);
            if (!value || typeof value !== 'object') return value;
            return Object.fromEntries(Object.entries(value)
              .filter(([key]) => !['password','passwordHash','accountNumber','account_number'].includes(key))
              .map(([key, item]) => [key, stripSecrets(item)]));
          };
          if (!confirm(`씬업 데이터 ${keys.length}개 항목을 가져와 현재 데이터를 덮어쓸까요?\n로그인 상태와 비밀번호·계좌번호는 가져오지 않습니다.`)) return;
          keys.forEach(k => {
            let value = entries[k];
            try {
              const parsedValue = typeof value === 'string' ? JSON.parse(value) : value;
              value = JSON.stringify(stripSecrets(parsedValue));
            } catch {
              value = typeof value === 'string' ? value : JSON.stringify(value);
            }
            localStorage.setItem(k, value);
          });
          toast('데이터를 가져왔습니다.'); renderAdmin();
        } catch {
          const err = $('#adminImportError'); if (err) err.textContent = '올바른 씬업 JSON 파일이 아닙니다.';
        }
      };
      reader.readAsText(file);
    });
    const resetData = () => {
      const keys = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith('sceneup:')) keys.push(key);
      }
      keys.forEach(k => localStorage.removeItem(k));
      try { sessionStorage.removeItem('sceneup:user'); } catch {}
      adminEditingActorId = ''; renderAdmin();
    };
    $('#adminResetUserBtn')?.addEventListener('click', () => {
      if (!isSuperAdminUser()) { toast('데이터·설정은 최종 관리자만 사용할 수 있습니다.'); return; }
      if (confirm('배우 신청·찜·예매·후기·계정 데이터를 모두 초기화할까요?')) {
        resetData(); toast('사용자 데이터를 초기화했습니다.');
      }
    });
    $('#adminResetAllBtn')?.addEventListener('click', () => {
      if (!isSuperAdminUser()) { toast('데이터·설정은 최종 관리자만 사용할 수 있습니다.'); return; }
      if (confirm('모든 씬업 데이터를 초기화할까요?')) {
        resetData(); toast('전체 데이터를 초기화했습니다.');
      }
    });
  }

  // ---------- 내 정보 수정 ----------
  function renderEditAccount() {
    const root = $('#accountRoot'); if (!root) return;
    const user = getUser();
    if (!user) {
      root.innerHTML = `<div class="panel login-gate"><span class="gate-icon">◯</span><p class="eyebrow">My Account</p>
        <h2>로그인 후 내 정보를 수정할 수 있습니다</h2><p>회원가입 또는 로그인 후 이름, 프로필 이미지, 관심 장르와 알림 설정을 관리하세요.</p>
        <div class="complete-actions"><a class="btn btn-ghost" href="index.html">그냥 보기</a><button class="btn btn-purple" id="accountSignupBtn">회원가입</button></div></div>`;
      $('#accountSignupBtn').addEventListener('click', () => openAuth('signup'));
      return;
    }
    const accounts = storage.get('accounts', {});
    const account = normalizeAccount(accounts[user.email] || {name:user.realName || user.name, nickname:user.nickname || user.name, email:user.email, passwordHash:''});
    const interests = account.interests || user.interests || [];
    const notifications = {shows:true, actors:true, marketing:!!account.marketingConsent, ...(account.notifications || user.notifications || {})};
    let avatarDataUrl = account.avatar || user.avatar || '';
    root.innerHTML = `<div class="account-layout">
      <aside class="panel account-summary">
        <div class="account-avatar-preview" id="accountAvatarPreview">${avatarDataUrl ? `<img src="${esc(avatarDataUrl)}" alt="프로필 이미지">` : esc(user.name.slice(0,1))}</div>
        <h2 id="accountSummaryName">${esc(displayNameOf(account))}</h2><p>${esc(user.email)}</p>
        ${account.region || account.interestTypes.length ? `<p class="account-summary-meta">${esc([account.region, account.interestTypes.join(' · ')].filter(Boolean).join(' · '))}</p>` : ''}
        <label class="btn btn-ghost btn-small" for="accountAvatarInput">프로필 이미지 변경</label>
        <input id="accountAvatarInput" type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/heic,image/heif,image/avif" hidden>
        <p class="field-hint">정사각형으로 자동 크롭됩니다.</p>
        <p class="form-error" id="accountPhotoError"></p>
        <div class="profile-actions" style="justify-content:center">
          <a class="btn btn-ghost btn-small" href="mypage.html">마이페이지</a>
          ${myCustomActors().length ? '<a class="btn btn-ghost btn-small" href="mypage.html#myArtistPanel">내 배우 프로필 수정</a>' : '<a class="btn btn-ghost btn-small" href="register.html">＋ 배우 등록 신청하기</a>'}
        </div>
      </aside>
      <form class="panel account-form" id="accountForm" novalidate>
        <section class="account-section"><h2>기본 정보</h2>
          <div class="account-grid">
            <label class="form-field"><span>이름 <em class="req">*</em></span>
              <input class="field" id="accountName" type="text" maxlength="30" autocomplete="name" value="${esc(account.name || '')}">
              <small class="field-error" id="err-accountName"></small></label>
            <label class="form-field"><span>닉네임 <em class="req">*</em></span>
              <input class="field" id="accountNickname" type="text" maxlength="20" autocomplete="nickname" value="${esc(account.nickname || '')}">
              <small class="field-error" id="err-accountNickname"></small></label>
            <label class="form-field"><span>이메일</span>
              <input class="field" type="email" value="${esc(user.email)}" readonly>
              <small class="field-hint">이메일은 계정 식별자로 사용되어 변경할 수 없습니다.</small></label>
            <label class="form-field"><span>생년월일</span>
              ${birthdateSelectsHTML('accountBirthdate')}
              <input id="accountBirthdate" type="hidden" autocomplete="bday" value="${esc(account.birthdate || '')}">
              <small class="field-error" id="err-accountBirthdate"></small></label>
            <label class="form-field"><span>성별 <small class="optional">선택</small></span>
              <select class="field" id="accountGender">
                <option value="" ${!account.gender?'selected':''}>선택 안 함</option>
                <option value="female" ${account.gender==='female'?'selected':''}>여성</option>
                <option value="male" ${account.gender==='male'?'selected':''}>남성</option>
                <option value="other" ${account.gender==='other'?'selected':''}>기타</option>
              </select></label>
            <label class="form-field"><span>휴대폰 번호 <small class="optional">선택</small></span>
              <input class="field" id="accountPhone" type="tel" inputmode="tel" maxlength="13" autocomplete="tel" placeholder="010-1234-5678" value="${esc(account.phone || '')}">
              <small class="field-error" id="err-accountPhone"></small></label>
            <label class="form-field"><span>거주 지역 <small class="optional">선택</small></span>
              <select class="field" id="accountRegion">
                <option value="">선택 안 함</option>
                ${REGIONS.map(r=>`<option value="${r}" ${account.region===r?'selected':''}>${r}</option>`).join('')}
              </select></label>
          </div>
        </section>
        <section class="account-section"><h2>관심 분야</h2>
          <div class="choice-chips">${INTEREST_TYPES.map(t=>`<label class="choice-chip"><input type="checkbox" name="interestType" value="${t}" ${account.interestTypes.includes(t)?'checked':''}><span>${t}</span></label>`).join('')}</div>
          <p class="panel-note" style="margin:14px 0 0">선택한 분야는 맞춤 추천에 반영됩니다.</p>
        </section>
        <section class="account-section"><h2>관심 장르</h2>
          <div class="genre-checks">${DATA.genres.map(g => `<label class="genre-check">
            <input type="checkbox" name="interestGenre" value="${esc(g.id)}" ${interests.includes(g.id) ? 'checked' : ''}><span>${esc(g.name)}</span></label>`).join('')}</div>
        </section>
        <section class="account-section"><h2>알림 설정</h2>
          <div class="toggle-list">
            ${[['shows','공연 알림','관심 공연의 티켓 오픈과 일정 소식을 받습니다.'],
               ['actors','배우 알림','최애 배우와 내 배우 프로필 검토 소식을 받습니다.'],
               ['marketing','마케팅 정보 수신 동의','이메일·문자로 이벤트와 혜택 소식을 받습니다. (선택)']].map(([key,label,desc]) => `
              <div class="toggle-row"><span><strong>${label}</strong><small>${desc}</small></span>
              <label class="switch"><input type="checkbox" id="notify-${key}" ${notifications[key] ? 'checked' : ''} aria-label="${label}"><i></i></label></div>`).join('')}
          </div>
        </section>
        <section class="account-section"><h2>비밀번호 변경</h2>
          <p class="panel-note">변경하지 않으려면 아래 칸을 비워두세요.</p>
          <div class="account-grid">
            <label class="form-field"><span>현재 비밀번호</span><input class="field" id="accountCurrentPassword" type="password" autocomplete="current-password"></label>
            <label class="form-field"><span>새 비밀번호</span><input class="field" id="accountNewPassword" type="password" autocomplete="new-password" minlength="8" placeholder="8자 이상, 영문+숫자"></label>
            <label class="form-field"><span>새 비밀번호 확인</span><input class="field" id="accountNewPasswordConfirm" type="password" autocomplete="new-password" minlength="8"></label>
          </div>
        </section>
        <p class="form-error" id="accountError" role="alert"></p>
        <div class="complete-actions" style="justify-content:flex-end">
          <a class="btn btn-ghost" href="mypage.html">취소</a>
          <button class="btn btn-purple" type="submit">내 정보 저장</button>
        </div>
        <section class="danger-zone">
          <h2>회원 탈퇴</h2>
          <p>탈퇴하면 계정 정보와 포인트·쿠폰, 찜, 예매, 후기, 관람 기록과 배우 등록 신청 데이터가 삭제됩니다. 되돌릴 수 없습니다.</p>
          <button class="btn btn-danger" type="button" id="deleteAccountBtn">회원 탈퇴</button>
          <div class="delete-confirm" id="deleteAccountConfirm">
            <input class="field" id="deleteAccountPassword" type="password" placeholder="확인을 위해 현재 비밀번호를 입력하세요" autocomplete="current-password">
            <p class="form-error" id="deleteAccountError"></p>
            <div class="complete-actions" style="justify-content:flex-start">
              <button class="btn btn-ghost" type="button" id="deleteAccountCancel">취소</button>
              <button class="btn btn-danger" type="button" id="deleteAccountConfirmBtn">탈퇴 확정</button>
            </div>
          </div>
        </section>
      </form>
    </div>`;
    $('#accountAvatarInput').addEventListener('change', e => {
      const file = e.target.files && e.target.files[0];
      const err = $('#accountPhotoError'); err.textContent = '';
      if (!file) return;
      if (!isUploadableImage(file)) { err.textContent = 'JPG·PNG 등 이미지 파일을 선택해주세요. (SVG는 올릴 수 없어요)'; return; }
      if (file.size > 15 * 1024 * 1024) { err.textContent = '사진 용량이 너무 큽니다. 15MB 이하 사진을 올려주세요.'; return; }
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          if (!imageDimensionsOk(img)) { err.textContent = '사진 해상도가 너무 큽니다. 더 작은 사진을 올려주세요.'; return; }
          const size = Math.min(img.naturalWidth, img.naturalHeight);
          const sx = (img.naturalWidth - size) / 2;
          const sy = Math.max(0, (img.naturalHeight - size) * 0.18);
          const canvas = document.createElement('canvas');
          canvas.width = 400; canvas.height = 400;
          canvas.getContext('2d').drawImage(img, sx, sy, size, size, 0, 0, 400, 400);
          avatarDataUrl = canvas.toDataURL('image/jpeg', 0.82);
          $('#accountAvatarPreview').innerHTML = `<img src="${esc(avatarDataUrl)}" alt="프로필 이미지">`;
        };
        img.onerror = () => { err.textContent = '사진을 불러오지 못했습니다.'; };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
    bindBirthdateSelects(root);
    $('#accountPhone')?.addEventListener('input', e => { e.target.value = formatPhone(e.target.value); });
    $('#accountForm').addEventListener('submit', async e => {
      e.preventDefault();
      const err = $('#accountError'); err.textContent = '';
      const name = $('#accountName').value.trim();
      const nickname = $('#accountNickname').value.trim();
      const birthdate = $('#accountBirthdate').value;
      const phone = formatPhone($('#accountPhone').value);
      $('#accountPhone').value = phone;
      const latestForCheck = storage.get('accounts', {});
      let valid = true;
      valid = setFieldError('accountName', name ? '' : '이름을 입력해주세요.') && valid;
      valid = setFieldError('accountNickname',
        !nickname ? '닉네임을 입력해주세요.'
        : nickname.length < 2 ? '닉네임은 2자 이상 입력해주세요.'
        : !dbLoggedIn() && Object.entries(latestForCheck).some(([email,a]) => email !== user.email && (a.nickname || a.name) === nickname) ? '이미 사용 중인 닉네임입니다.'
        : '') && valid;
      valid = setFieldError('accountBirthdate', birthdate ? birthdateError(birthdate) : '') && valid;
      valid = setFieldError('accountPhone', validPhone(phone) ? '' : '휴대폰 번호 형식을 확인해주세요. 예: 010-1234-5678') && valid;
      if (!valid) { err.textContent = '입력 내용을 확인해주세요.'; $('#accountForm .invalid')?.focus(); return; }
      const currentPassword = $('#accountCurrentPassword').value;
      const newPassword = $('#accountNewPassword').value;
      const confirmPassword = $('#accountNewPasswordConfirm').value;
      const latestAccounts = storage.get('accounts', {});
      const latestAccount = latestAccounts[user.email] || account;
      if (currentPassword || newPassword || confirmPassword) {
        const pwErr = passwordError(newPassword);
        if (pwErr) { err.textContent = pwErr; return; }
        if (newPassword !== confirmPassword) { err.textContent = '새 비밀번호 확인이 일치하지 않습니다.'; return; }
        if (dbLoggedIn()) {
          const verified = await DB.signIn(user.email, currentPassword);
          if (verified.error) { err.textContent = '현재 비밀번호가 일치하지 않습니다.'; return; }
          if (!await DB.updatePassword(newPassword)) { err.textContent = '비밀번호 변경에 실패했습니다. 잠시 후 다시 시도해주세요.'; return; }
        } else if (!await verifyLocalPassword(latestAccount, currentPassword)) {
          err.textContent = '현재 비밀번호가 일치하지 않습니다.'; return;
        }
      }
      const nextInterests = $$('input[name="interestGenre"]:checked', root).map(input => input.value);
      const nextNotifications = {
        shows: $('#notify-shows').checked,
        actors: $('#notify-actors').checked,
        marketing: $('#notify-marketing').checked
      };
      const nextInterestTypes = $$('input[name="interestType"]:checked', root).map(input => input.value);
      const savedAccount = normalizeAccount({
        ...latestAccount, name, nickname, email:user.email, avatar:avatarDataUrl,
        birthdate, gender:$('#accountGender').value, phone, region:$('#accountRegion').value,
        interestTypes:nextInterestTypes,
        interests:nextInterests, notifications:nextNotifications,
        marketingConsent:nextNotifications.marketing,
        ...(newPassword && !dbLoggedIn()
          ? {passwordHash: await hashLocalPassword(newPassword)} : {})
      });
      latestAccounts[user.email] = savedAccount;
      storage.set('accounts', latestAccounts);
      if (dbLoggedIn()) {
        dbPush(DB.updateProfile(dbUserId(), {
          name, nickname, birthdate: birthdate || null,
          gender: savedAccount.gender, phone, region: savedAccount.region,
          interests: [...nextInterestTypes, ...nextInterests],
          marketing_agree: nextNotifications.marketing
        }));
      }
      setUser(sessionFromAccount({...savedAccount, role:user.role || savedAccount.role}), autoLoginEnabled());
      updateHeaderUser();
      $('#accountSummaryName').textContent = nickname;
      $('#accountCurrentPassword').value = ''; $('#accountNewPassword').value = ''; $('#accountNewPasswordConfirm').value = '';
      toast('내 정보가 저장되었습니다.');
    });
    $('#deleteAccountBtn').addEventListener('click', () => {
      $('#deleteAccountConfirm').classList.add('open');
      $('#deleteAccountPassword').focus();
    });
    $('#deleteAccountCancel').addEventListener('click', () => $('#deleteAccountConfirm').classList.remove('open'));
    $('#deleteAccountConfirmBtn').addEventListener('click', async () => {
      const latestAccounts = storage.get('accounts', {});
      const latestAccount = latestAccounts[user.email] || account;
      if (dbLoggedIn()) {
        const verified = await DB.signIn(user.email, $('#deleteAccountPassword').value);
        if (verified.error) {
          $('#deleteAccountError').textContent = '현재 비밀번호가 일치하지 않습니다.'; return;
        }
      } else if (!await verifyLocalPassword(latestAccount, $('#deleteAccountPassword').value)) {
        $('#deleteAccountError').textContent = '현재 비밀번호가 일치하지 않습니다.'; return;
      }
      if (!confirm('정말 회원 탈퇴할까요? 회원 데이터가 삭제됩니다.')) return;
      if (dbLoggedIn()) {
        // 프로필 행만 지우면 로그인 계정이 남아 재로그인 시 되살아나므로,
        // 서버 계정까지 지우는 delete_my_account RPC를 먼저 씁니다.
        // (RPC 미실행 환경에서는 기존 프로필 삭제로 폴백합니다.)
        const deleted = DB.deleteMyAccount ? await DB.deleteMyAccount() : false;
        if (!deleted) await DB.deleteProfile(dbUserId());
        await DB.signOut();
        dbSyncedFor = '';
      }
      delete latestAccounts[user.email]; storage.set('accounts', latestAccounts);
      const allWallets = wallets(); delete allWallets[user.email]; storage.set('wallets', allWallets);
      const personalAll = personalByOwner();
      delete personalAll[`member:${String(user.email).trim().toLowerCase()}`];
      storage.set('personalByOwner', personalAll);
      const tastes = tastesAll(); delete tastes[user.email]; storage.set('tastes', tastes);
      const searches = recentSearchesByOwner();
      delete searches[`member:${String(user.email).trim().toLowerCase()}`];
      storage.set('recentSearchesByOwner', searches);
      ['user','favorites','favoriteActors','reservations','reviews','watchedRecords','workViews','customActors','recentSearches']
        .forEach(key => storage.remove(key));
      storage.set('autoLogin', false);
      try { sessionStorage.removeItem('sceneup:user'); sessionStorage.removeItem('sceneup:sessionAlive'); } catch {}
      toast('회원 탈퇴가 완료되었습니다.');
      location.href = 'index.html';
    });
  }


  // ---------- 관람 티켓: 진짜 탑승권 디자인 + 작품별 테마 ----------
  // 작품 특징을 담은 테마(오페라의 유령=가면, 겨울왕국=눈꽃 등). 장르 공통 하트 모티프는 쓰지 않습니다.
  const TICKET_WORK_THEMES = [
    [/오페라의 유령|팬텀/, {theme:'#0d0b10', accent:'#c9a227', motif:'mask', label:'가면'}],
    [/레베카/, {theme:'#1a0f14', accent:'#ff5a3c', motif:'monogram', glyph:'R', label:'맨덜리'}],
    [/시카고/, {theme:'#101014', accent:'#f5c518', motif:'star', glyph:'★', label:'재즈'}],
    [/스위니 ?토드/, {theme:'#101418', accent:'#c7d0da', motif:'slash', glyph:'╱', label:'면도날'}],
    [/겨울왕국|겨울 왕국/, {theme:'#0e2233', accent:'#7fd4ff', motif:'snow', glyph:'❄', label:'눈꽃'}],
    [/해밀턴/, {theme:'#141021', accent:'#d4af37', motif:'star', glyph:'✪', label:'혁명'}],
    [/모차르트/, {theme:'#1c1430', accent:'#b388ff', motif:'note', glyph:'♪', label:'악보'}],
    [/식스/, {theme:'#20082e', accent:'#ff4fd8', motif:'crown', glyph:'♛', label:'왕관'}],
    [/여신님이 보고 계셔/, {theme:'#0d2130', accent:'#ffd166', motif:'star', glyph:'✦', label:'섬의 별'}],
    [/러브레터/, {theme:'#2b1a1e', accent:'#e8b4a0', motif:'letter', glyph:'✉', label:'편지'}],
    [/로미오와 줄리엣/, {theme:'#1d1226', accent:'#ff8fab', motif:'moon', glyph:'☾', label:'발코니의 달'}],
    [/크리스마스 캐럴/, {theme:'#0f2418', accent:'#7be0a3', motif:'snow', glyph:'❄', label:'성탄의 눈'}],
    [/아가사/, {theme:'#17130e', accent:'#d9a441', motif:'pen', glyph:'✒', label:'추리'}],
    [/앨런 튜링/, {theme:'#0b1a1a', accent:'#4de3c2', motif:'gear', glyph:'⚙', label:'암호'}],
    [/미세스 다웃파이어/, {theme:'#10242a', accent:'#4fd1c5', motif:'umbrella', glyph:'☂', label:'유모'}],
    [/두 도시 이야기/, {theme:'#1c1410', accent:'#e0a458', motif:'flag', glyph:'⚑', label:'혁명의 깃발'}],
    [/미드나잇/, {theme:'#120e24', accent:'#9d8cff', motif:'note', glyph:'♫', label:'액터뮤지션'}],
    [/콰이어 오브 맨/, {theme:'#14202e', accent:'#ffc46b', motif:'note', glyph:'♬', label:'합창'}],
    [/렛미플라이/, {theme:'#0f2030', accent:'#8fd0ff', motif:'plane', glyph:'➤', label:'종이비행기'}],
    [/오픈 더 도어/, {theme:'#1a1408', accent:'#ffcf5c', motif:'key', glyph:'⚿', label:'열쇠'}],
    [/꽃의 비밀/, {theme:'#241118', accent:'#ff9ec4', motif:'flower', glyph:'✿', label:'꽃'}],
    [/미안해 아빠/, {theme:'#1c1a14', accent:'#e8c98a', motif:'moon', glyph:'☾', label:'밤하늘'}],
    [/인트라 무로스/, {theme:'#12161c', accent:'#a8c0d8', motif:'slash', glyph:'╱', label:'벽 너머'}],
    [/해적|보물/, {theme:'#0d2028', accent:'#ffd166', motif:'anchor', glyph:'⚓', label:'바다'}],
    [/위키드/, {theme:'#0c2416', accent:'#5ee08a', motif:'star', glyph:'✦', label:'에메랄드'}],
    [/드라큘라/, {theme:'#1c0a12', accent:'#ff4d6d', motif:'moon', glyph:'☾', label:'밤의 성'}],
    [/지킬|하이드/, {theme:'#101c14', accent:'#7be0a3', motif:'slash', glyph:'╱', label:'두 얼굴'}],
    [/프랑켄슈타인/, {theme:'#0e1a12', accent:'#8fe388', motif:'bolt', glyph:'ϟ', label:'번개'}],
    [/엘리자벳/, {theme:'#1c1024', accent:'#d8b4fe', motif:'crown', glyph:'♛', label:'황후'}],
    [/명성황후|영웅/, {theme:'#241408', accent:'#ffb84d', motif:'ridge', glyph:'△', label:'능선'}],
    [/킹키부츠/, {theme:'#240a16', accent:'#ff4d7e', motif:'star', glyph:'★', label:'레드 부츠'}],
    [/렌트/, {theme:'#141414', accent:'#ff7847', motif:'note', glyph:'♪', label:'시즌 오브 러브'}],
    [/노트르담/, {theme:'#141824', accent:'#a8b8e8', motif:'bell', glyph:'♩', label:'종소리'}],
    [/캣츠/, {theme:'#100c1c', accent:'#c4a8ff', motif:'moon', glyph:'☾', label:'젤리클 달'}],
    [/알라딘/, {theme:'#1c1030', accent:'#ffd166', motif:'lamp', glyph:'✦', label:'램프'}],
    [/라이온 킹|라이온킹/, {theme:'#241408', accent:'#ffb84d', motif:'sun', glyph:'☀', label:'사바나'}],
    [/맘마미아/, {theme:'#0d2436', accent:'#6bd5ff', motif:'sun', glyph:'☀', label:'지중해'}],
    [/헤드윅/, {theme:'#20081c', accent:'#ff5fd2', motif:'bolt', glyph:'ϟ', label:'글램 록'}],
    [/데스노트/, {theme:'#0c0c10', accent:'#e8e8f0', motif:'pen', glyph:'✒', label:'노트'}],
    [/하데스타운/, {theme:'#1c1008', accent:'#ff9a3c', motif:'flower', glyph:'✿', label:'카네이션'}]
  ];
  const TICKET_GENRE_THEMES = {
    romance: {motif:'moon', glyph:'☾', label:'달빛'},
    comedy: {motif:'rays', glyph:'✦', label:'스포트라이트'},
    drama: {motif:'curtain', glyph:'❧', label:'무대 막'},
    horror: {motif:'eye', glyph:'◉', label:'어둠 속 시선'},
    thriller: {motif:'slash', glyph:'╱', label:'날카로운 전개'},
    fantasy: {motif:'sparkle', glyph:'✧', label:'마법'},
    history: {motif:'ridge', glyph:'△', label:'능선'}
  };
  function ticketTheme(work) {
    const genre = genreById(work.genre);
    const base = { genre, theme: genre.theme || '#17102c', accent: genre.accent || '#bf5af2',
      ...(TICKET_GENRE_THEMES[work.genre] || TICKET_GENRE_THEMES.drama) };
    const hit = TICKET_WORK_THEMES.find(([re]) => re.test(work.title || ''));
    return hit ? {...base, ...hit[1]} : base;
  }
  function ticketMotifHTML(theme) {
    if (theme.motif === 'mask') {
      // 오페라의 유령 반쪽 가면
      return `<svg class="ticket-mask" viewBox="0 0 120 96" aria-hidden="true">
        <path d="M12 18 Q60 2 108 18 Q106 58 72 82 Q44 96 26 70 Q10 48 12 18 Z" fill="currentColor"/>
        <ellipse cx="42" cy="40" rx="11" ry="7" fill="#0d0b10" transform="rotate(-8 42 40)"/>
        <ellipse cx="80" cy="40" rx="11" ry="7" fill="#0d0b10" transform="rotate(8 80 40)"/>
        <path d="M48 66 Q62 74 76 64" stroke="#0d0b10" stroke-width="4" fill="none" stroke-linecap="round"/>
      </svg>`;
    }
    return `<span class="ticket-glyph">${esc(theme.glyph || '✦')}</span>`;
  }
  function ticketCodeOf(record, work) {
    return String(record.id || work.id).replace(/[^a-z0-9]/gi,'').slice(-8).toUpperCase() || 'SCENEUP';
  }
  function ticketFlightNo(record, work) {
    const code = ticketCodeOf(record, work);
    const num = [...code].reduce((a, c) => a + c.charCodeAt(0), 0) % 900 + 100;
    return `SU ${num}`;
  }
  function drawTicketMotif(ctx, theme, cx, cy, size, color, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha; ctx.fillStyle = color; ctx.strokeStyle = color;
    if (theme.motif === 'mask') {
      ctx.beginPath();
      ctx.moveTo(cx - size * .5, cy - size * .32);
      ctx.quadraticCurveTo(cx, cy - size * .52, cx + size * .5, cy - size * .32);
      ctx.quadraticCurveTo(cx + size * .48, cy + size * .28, cx + size * .14, cy + size * .46);
      ctx.quadraticCurveTo(cx - size * .18, cy + size * .52, cx - size * .36, cy + size * .26);
      ctx.quadraticCurveTo(cx - size * .52, cy, cx - size * .5, cy - size * .32);
      ctx.fill();
      ctx.globalCompositeOperation = 'destination-out';
      [[-.18, -.06], [.18, -.06]].forEach(([dx, dy]) => {
        ctx.beginPath(); ctx.ellipse(cx + dx * size, cy + dy * size, size * .09, size * .055, 0, 0, Math.PI * 2); ctx.fill();
      });
      ctx.globalCompositeOperation = 'source-over';
    } else if (theme.motif === 'slash') {
      ctx.lineWidth = size * .07; ctx.lineCap = 'round';
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(cx + i * size * .34 - size * .3, cy + size * .42);
        ctx.lineTo(cx + i * size * .34 + size * .3, cy - size * .42);
        ctx.stroke();
      }
    } else if (theme.motif === 'ridge') {
      ctx.lineWidth = size * .05; ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - size * .55, cy + size * .3);
      ctx.lineTo(cx - size * .28, cy - size * .18); ctx.lineTo(cx - size * .05, cy + size * .08);
      ctx.lineTo(cx + size * .2, cy - size * .38); ctx.lineTo(cx + size * .55, cy + size * .3);
      ctx.stroke();
    } else if (theme.motif === 'rays') {
      ctx.lineWidth = size * .045; ctx.lineCap = 'round';
      for (let i = 0; i < 12; i++) {
        const a = i * Math.PI / 6;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * size * .22, cy + Math.sin(a) * size * .22);
        ctx.lineTo(cx + Math.cos(a) * size * .5, cy + Math.sin(a) * size * .5);
        ctx.stroke();
      }
    } else if (theme.motif === 'curtain') {
      ctx.lineWidth = size * .04;
      for (let i = -3; i <= 3; i++) {
        ctx.beginPath();
        ctx.moveTo(cx + i * size * .16, cy - size * .45);
        ctx.quadraticCurveTo(cx + i * size * .2, cy, cx + i * size * .16, cy + size * .45);
        ctx.stroke();
      }
    } else if (theme.motif === 'snow') {
      ctx.lineWidth = size * .05; ctx.lineCap = 'round';
      for (let i = 0; i < 6; i++) {
        const a = i * Math.PI / 3;
        ctx.beginPath(); ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(a) * size * .48, cy + Math.sin(a) * size * .48); ctx.stroke();
        const bx = cx + Math.cos(a) * size * .3, by = cy + Math.sin(a) * size * .3;
        [-.6, .6].forEach(d => {
          ctx.beginPath(); ctx.moveTo(bx, by);
          ctx.lineTo(bx + Math.cos(a + d) * size * .18, by + Math.sin(a + d) * size * .18); ctx.stroke();
        });
      }
    } else {
      ctx.font = `800 ${size}px -apple-system, "Apple SD Gothic Neo", sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(theme.glyph || '✦', cx, cy);
      ctx.textBaseline = 'alphabetic';
    }
    ctx.restore();
  }
  function drawStoryPattern(ctx, work, theme) {
    // 배경에 작품 모티프를 크게, 옅게 반복합니다.
    const spots = [[150, 240, 190], [930, 420, 240], [180, 1620, 220], [920, 1760, 180], [540, 90, 130]];
    spots.forEach(([x, y, size], i) => drawTicketMotif(ctx, theme, x, y, size, theme.accent, 0.10 + (i % 3) * 0.035));
  }
  function roundRectPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function wrapCanvasText(ctx, text, maxWidth, maxLines) {
    const words = String(text || '').split(/\s+/).filter(Boolean);
    const lines = []; let line = '';
    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > maxWidth && line) { lines.push(line); line = word; }
      else line = test;
      if (lines.length >= maxLines) break;
    }
    if (line && lines.length < maxLines) lines.push(line);
    return lines;
  }
  function drawCanvasBarcode(ctx, code, x, y, w, h, color = '#1d1d1f') {
    ctx.save(); ctx.fillStyle = color;
    let cx = x; let i = 0;
    while (cx < x + w - 4) {
      const seed = code.charCodeAt(i % code.length) + i * 7;
      const bw = 2 + (seed % 5) * 2;
      if (i % 2 === 0) ctx.fillRect(cx, y, bw, h);
      cx += bw + 3; i++;
    }
    ctx.restore();
  }
  async function makeStoryImage(record) {
    const work = workById(record.workId);
    if (!work) return null;
    const canvas = document.createElement('canvas');
    canvas.width = 1080; canvas.height = 1920;
    const ctx = canvas.getContext && canvas.getContext('2d');
    if (!ctx) return null;
    const theme = ticketTheme(work);
    const {genre, accent} = theme;
    const font = weight => `${weight} -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif`;
    // 배경
    const grad = ctx.createLinearGradient(0, 0, 1080, 1920);
    grad.addColorStop(0, theme.theme); grad.addColorStop(0.55, '#0b0b12'); grad.addColorStop(1, theme.theme);
    ctx.fillStyle = grad; ctx.fillRect(0, 0, 1080, 1920);
    drawStoryPattern(ctx, work, theme);
    // 로고
    ctx.textAlign = 'center'; ctx.fillStyle = '#ffffff';
    ctx.font = font('800 56px'); ctx.fillText('scene up', 540, 118);
    ctx.fillStyle = accent; ctx.font = font('700 30px');
    ctx.fillText(`${theme.label} · ${work.type} · ${genre.name}`, 540, 172);

    // ===== 탑승권 카드 (주인공) =====
    const tx = 64, ty = 300, tw = 952, th = 1240, stubY = ty + 900;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 70; ctx.shadowOffsetY = 34;
    roundRectPath(ctx, tx, ty, tw, th, 44); ctx.fillStyle = '#14141c'; ctx.fill();
    ctx.restore();
    ctx.save();
    roundRectPath(ctx, tx, ty, tw, th, 40); ctx.clip();
    // 상단 스트립 (작품 테마 색)
    const strip = ctx.createLinearGradient(tx, ty, tx + tw, ty);
    strip.addColorStop(0, theme.theme); strip.addColorStop(1, accent);
    ctx.fillStyle = 'rgba(255,255,255,.04)'; ctx.fillRect(tx, ty, tw, 118);
    ctx.fillStyle = strip; ctx.fillRect(tx, ty + 116, tw, 2);
    drawTicketMotif(ctx, theme, tx + tw - 96, ty + 59, 92, '#ffffff', 0.9);
    ctx.textAlign = 'left'; ctx.fillStyle = '#ffffff';
    ctx.font = font('800 44px'); ctx.fillText('SCENE UP', tx + 48, ty + 58);
    ctx.font = font('700 27px'); ctx.globalAlpha = .88;
    ctx.fillText('BOARDING PASS · 관람 탑승권', tx + 48, ty + 98);
    ctx.globalAlpha = 1;
    // 포스터 (왼쪽)
    const px = tx + 48, py = ty + 162, pw = 330, ph = 440;
    let posterDrawn = false;
    if (work.poster) {
      try {
        const img = await new Promise((resolve, reject) => {
          const image = new Image();
          image.onload = () => resolve(image); image.onerror = reject;
          image.src = work.poster; // 같은 도메인 이미지라 캔버스 오염이 없습니다.
        });
        ctx.save(); roundRectPath(ctx, px, py, pw, ph, 24); ctx.clip();
        const scale = Math.max(pw / img.width, ph / img.height);
        const dw = img.width * scale, dh = img.height * scale;
        ctx.drawImage(img, px + (pw - dw) / 2, py + Math.min(0, (ph - dh) * 0.16), dw, dh);
        ctx.restore(); posterDrawn = true;
      } catch { posterDrawn = false; }
    }
    if (!posterDrawn) {
      ctx.save(); roundRectPath(ctx, px, py, pw, ph, 24); ctx.clip();
      const pg = ctx.createLinearGradient(px, py, px + pw, py + ph);
      pg.addColorStop(0, accent); pg.addColorStop(1, theme.theme);
      ctx.fillStyle = pg; ctx.fillRect(px, py, pw, ph);
      drawTicketMotif(ctx, theme, px + pw / 2, py + ph / 2, 210, '#ffffff', 0.92);
      ctx.restore();
    }
    ctx.strokeStyle = 'rgba(255,255,255,.18)'; ctx.lineWidth = 2;
    roundRectPath(ctx, px, py, pw, ph, 24); ctx.stroke();
    // 제목 + 구간 (오른쪽)
    const rx = px + pw + 44, rw = tx + tw - rx - 48;
    ctx.fillStyle = 'rgba(245,245,247,.5)'; ctx.font = font('800 25px');
    ctx.fillText('D E S T I N A T I O N · 작품', rx, py + 34);
    ctx.fillStyle = '#ffffff'; ctx.font = font('800 64px');
    const titleLines = wrapCanvasText(ctx, work.title, rw, 3);
    titleLines.forEach((line, i) => ctx.fillText(line, rx, py + 108 + i * 76));
    let ry = py + 108 + titleLines.length * 76 + 26;
    ctx.fillStyle = accent; ctx.font = font('800 34px');
    ctx.fillText(`일상  ✈  ${theme.label}`, rx, ry); ry += 58;
    const rating = Number(record.rating) || 0;
    if (rating) {
      ctx.fillStyle = '#ff9f0a'; ctx.font = font('700 46px');
      ctx.fillText('★'.repeat(rating) + '☆'.repeat(5 - rating), rx, ry + 8); ry += 70;
    }
    if (record.comment) {
      ctx.fillStyle = 'rgba(245,245,247,.68)'; ctx.font = font('600 36px');
      wrapCanvasText(ctx, `“${record.comment}”`, rw, 3)
        .forEach(line => { ctx.fillText(line, rx, ry + 8); ry += 52; });
    }
    // 탑승 정보 그리드
    const passenger = displayNameOf(getUser() || {}) || 'SCENE UP MEMBER';
    const fields = [
      ['PASSENGER · 승객', passenger],
      ['FLIGHT · 편명', ticketFlightNo(record, work)],
      ['DATE · 관람일', record.date || '-'],
      ['GATE · 공연장', record.venue || work.venue || '-'],
      ['CLASS · 등급', `${work.type} · ${genre.name}`],
      ['SEAT · 좌석', record.seat || '자유석']
    ];
    const fy = ty + 656;
    fields.forEach(([label, value], i) => {
      const col = i % 3, row = Math.floor(i / 3);
      const fx = tx + 48 + col * 300, fyy = fy + row * 108;
      ctx.fillStyle = 'rgba(245,245,247,.45)'; ctx.font = font('800 23px');
      ctx.fillText(label, fx, fyy);
      ctx.fillStyle = '#f5f5f7'; ctx.font = font('750 36px');
      const v = wrapCanvasText(ctx, String(value), 282, 1)[0] || '-';
      ctx.fillText(v, fx, fyy + 48);
    });
    // 절취선 + 반원 노치
    ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 3; ctx.setLineDash([14, 12]);
    ctx.beginPath(); ctx.moveTo(tx + 26, stubY); ctx.lineTo(tx + tw - 26, stubY); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = accent; ctx.font = font('700 34px'); ctx.textAlign = 'center';
    ctx.fillText('✂', tx + 44, stubY + 12);
    ctx.restore(); // 카드 클립 해제
    // 노치는 배경색으로 파냅니다
    [tx, tx + tw].forEach(nx => {
      ctx.save(); ctx.beginPath(); ctx.arc(nx, stubY, 30, 0, Math.PI * 2);
      ctx.fillStyle = '#14121e'; ctx.fill(); ctx.restore();
    });
    // ===== 스텁 =====
    ctx.textAlign = 'left'; ctx.fillStyle = 'rgba(245,245,247,.45)'; ctx.font = font('800 23px');
    ctx.fillText('S T U B · 보관용', tx + 48, stubY + 62);
    ctx.fillStyle = '#ffffff'; ctx.font = font('800 44px');
    ctx.fillText(wrapCanvasText(ctx, work.title, 520, 1)[0] || work.title, tx + 48, stubY + 122);
    ctx.font = font('650 33px'); ctx.fillStyle = 'rgba(245,245,247,.68)';
    ctx.fillText([record.date || '', record.seat ? `좌석 ${record.seat}` : '자유석'].filter(Boolean).join('  ·  '),
      tx + 48, stubY + 176);
    ctx.fillStyle = 'rgba(245,245,247,.5)'; ctx.font = font('700 25px');
    ctx.fillText(ticketCodeOf(record, work), tx + 48, stubY + 232);
    drawCanvasBarcode(ctx, ticketCodeOf(record, work), tx + 560, stubY + 52, 344, 150, '#f5f5f7');
    ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(245,245,247,.5)'; ctx.font = font('700 24px');
    ctx.fillText(ticketCodeOf(record, work).split('').join(' '), tx + 732, stubY + 240);
    // 하단 문구
    ctx.fillStyle = 'rgba(255,255,255,.92)'; ctx.font = font('700 40px');
    ctx.fillText('그날의 장면으로, 탑승 완료.', 540, ty + th + 104);
    ctx.fillStyle = 'rgba(255,255,255,.66)'; ctx.font = font('600 30px');
    ctx.fillText('sceneup.kro.kr', 540, ty + th + 176);
    return canvas;
  }
  async function shareStoryImage(record, mode = 'share') {
    try {
      const canvas = await makeStoryImage(record);
      if (!canvas || !canvas.toBlob) {
        toast('이 브라우저에서는 스토리 이미지를 만들 수 없어요. 다른 브라우저에서 시도해주세요.');
        return false;
      }
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
      if (!blob) { toast('스토리 이미지 생성에 실패했어요.'); return false; }
      const work = workById(record.workId);
      const file = new File([blob], `sceneup-${work?.id || 'ticket'}-story.png`, {type: 'image/png'});
      if (mode !== 'download' && navigator.canShare && navigator.canShare({files: [file]}) && navigator.share) {
        await navigator.share({files: [file], title: '씬업 관람 기록', text: `${work?.title || ''} 관람 기록`});
        toast('공유 창에서 인스타그램 스토리를 선택해주세요.');
        return true;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = file.name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      toast('스토리 이미지를 저장했어요. 인스타그램 스토리에 올려주세요.');
      return true;
    } catch (error) {
      if (error && error.name === 'AbortError') return false;
      toast('스토리 이미지를 만들지 못했어요. 다시 시도해주세요.');
      return false;
    }
  }

  let selectedStoryRecordId = '';
  function storyRecordById(id) {
    return watchedRecords().find(r => r.id === id)
      || reservations().filter(r => r.status === '관람 완료')
        .map(r => ({id:r.id, workId:r.showId, date:r.date, venue:workById(r.showId)?.venue || '',
          seat:r.seat, rating:0, comment:''})).find(r => r.id === id)
      || null;
  }
  function boardingTicketHTML(record, deletable=false) {
    const work = workById(record.workId); if (!work) return '';
    const rating = Number(record.rating) || 0;
    const stars = rating ? '★'.repeat(rating) + '☆'.repeat(Math.max(0, 5 - rating)) : '기록 완료';
    const code = ticketCodeOf(record, work);
    const bars = Array.from({length:40}, (_,i) => {
      const seed = code.charCodeAt(i % code.length) + i * 7;
      return `<i style="width:${1 + (seed % 4)}px;opacity:${.6 + (seed % 5) / 12}"></i>`;
    }).join('');
    const theme = ticketTheme(work);
    const passenger = displayNameOf(getUser() || {}) || 'SCENE UP MEMBER';
    const field = (label, value) =>
      `<div class="ticket-field"><span>${label}</span><strong>${esc(value)}</strong></div>`;
    return `<article class="boarding-ticket ticket-genre-${esc(work.genre)} ticket-motif-${esc(theme.motif)}" data-ticket-work="${esc(work.id)}" tabindex="0" aria-label="${esc(work.title)} 관람 기록 상세 보기" style="--ticket-theme:${esc(theme.theme)};--ticket-accent:${esc(theme.accent)}">
      <div class="ticket-topbar">
        <span class="ticket-airline"><strong>SCENE UP</strong><small>BOARDING PASS · 관람 탑승권</small></span>
        <span class="ticket-flight">${esc(ticketFlightNo(record, work))}</span>
        <span class="ticket-motif-mark" aria-hidden="true">${ticketMotifHTML(theme)}</span>
      </div>
      <div class="ticket-body">
        <div class="ticket-main">
          ${work.poster ? `<img class="ticket-poster" src="${esc(work.poster)}" alt="">` : `<span class="ticket-poster ticket-poster-empty">${ticketMotifHTML(theme)}</span>`}
          <div class="ticket-info">
            <span class="ticket-dest-label">DESTINATION · 작품</span>
            <h3>${esc(work.title)}</h3>
            <p class="ticket-route">일상 <span aria-hidden="true">✈</span> ${esc(theme.label)}
              <span class="ticket-genre-chip">${esc(work.type)} · ${esc(theme.genre.name)}</span></p>
            ${record.comment ? `<p class="ticket-comment">“${esc(record.comment)}”</p>` : '<p class="ticket-comment">그날의 장면을 기록했습니다.</p>'}
            <div class="ticket-fields">
              ${field('Passenger · 승객', passenger)}
              ${field('Date · 관람일', record.date || '-')}
              ${field('Gate · 공연장', record.venue || work.venue || '-')}
              ${field('Class · 등급', `${work.type} · ${work.genreLabel || theme.genre.name}`)}
              ${field('Boarding · 탑승', '관람 완료')}
              ${field('Seat · 좌석', record.seat || '자유석')}
            </div>
          </div>
        </div>
        <aside class="ticket-stub">
          <span class="ticket-scissors" aria-hidden="true">✂</span>
          <span class="ticket-stub-label">STUB · 보관용</span>
          <strong class="ticket-stub-title">${esc(work.title)}</strong>
          <div class="ticket-stub-field"><span>Date · Seat</span><strong>${esc(record.date || '-')} · ${esc(record.seat || '자유석')}</strong></div>
          <div class="ticket-stub-field"><span>Rating · 별점</span><strong class="ticket-stars">${stars}</strong></div>
          <div class="ticket-barcode" aria-hidden="true">${bars}</div>
          <div class="ticket-code">${esc(code.split('').join(' '))}</div>
        </aside>
      </div>
      ${deletable ? `<button class="btn btn-small ticket-delete" data-delete-watched="${esc(record.id)}">기록 삭제</button>` : ''}
    </article>`;
  }


  // ---------- 작품 검색 자동완성 (후기·관람 기록) ----------
  const workYearOf = work => work.year
    || (String(work.date || work.releaseDate || '').match(/(\d{4})/) || [])[1] || '';
  const normalizeWorkQuery = q => String(q || '').toLowerCase().replace(/[\s·:：!！?？'"“”‘’()\[\]-]/g, '');
  function searchWorks(query, limit = 8) {
    const q = normalizeWorkQuery(query);
    const all = [...DATA.shows, ...MOVIES];
    if (!q) return [...all].sort((a, b) => (a.rank || 999) - (b.rank || 999)).slice(0, limit);
    return all.map(work => {
      const title = normalizeWorkQuery(work.title);
      const hay = normalizeWorkQuery(`${work.title} ${work.subtitle || ''} ${work.type} ${genreById(work.genre).name} ${workYearOf(work)}`);
      let score = -1;
      if (title === q) score = 0;
      else if (title.startsWith(q)) score = 1;
      else if (title.includes(q)) score = 2;
      else if (hay.includes(q)) score = 3;
      return {work, score};
    }).filter(x => x.score >= 0)
      .sort((a, b) => a.score - b.score || (a.work.rank || 999) - (b.work.rank || 999)
        || String(workYearOf(b.work)).localeCompare(String(workYearOf(a.work))))
      .slice(0, limit).map(x => x.work);
  }

  // ---------- 실물 티켓 사진 OCR (관람 기록 자동 채우기) ----------
  // 사진은 브라우저 안에서만 분석합니다. 서버로 전송하지 않습니다.
  let tesseractLoadPromise = null;
  function loadTesseract() {
    if (window.Tesseract) return Promise.resolve(window.Tesseract);
    if (tesseractLoadPromise) return tesseractLoadPromise;
    tesseractLoadPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.referrerPolicy = 'strict-origin-when-cross-origin';
      script.crossOrigin = 'anonymous';
      script.integrity = 'sha384-GJqSu7vueQ9qN0E9yLPb3Wtpd7OrgK8KmYzC8T1IysG1bcvxvIO4qtYR/D3A991F';
      script.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
      script.onload = () => window.Tesseract ? resolve(window.Tesseract) : reject(new Error('ocr-load'));
      script.onerror = () => { tesseractLoadPromise = null; reject(new Error('ocr-load')); };
      document.head.appendChild(script);
    });
    return tesseractLoadPromise;
  }
  const ocrNorm = value => String(value || '').toLowerCase().replace(/[^0-9a-z가-힣]/g, '');
  function ocrBigramDice(a, b) {
    if (!a || !b) return 0;
    if (a === b) return 1;
    const grams = text => {
      const set = new Map();
      for (let i = 0; i < text.length - 1; i++) {
        const g = text.slice(i, i + 2);
        set.set(g, (set.get(g) || 0) + 1);
      }
      return set;
    };
    const ga = grams(a), gb = grams(b);
    let hit = 0;
    ga.forEach((count, g) => { hit += Math.min(count, gb.get(g) || 0); });
    const total = [...ga.values()].reduce((x,y)=>x+y,0) + [...gb.values()].reduce((x,y)=>x+y,0);
    return total ? (2 * hit) / total : 0;
  }
  function matchWorkFromTicketText(text) {
    const flat = ocrNorm(text);
    if (flat.length < 4) return null;
    let best = null;
    [...DATA.shows, ...MOVIES].forEach(work => {
      const title = ocrNorm(work.title);
      if (title.length < 2) return;
      let score = 0;
      if (flat.includes(title)) score = 1;
      else {
        // 제목 일부(앞부분)가 읽힌 경우와 오인식(비슷한 글자)을 함께 봅니다.
        const partial = title.length >= 5 && flat.includes(title.slice(0, Math.ceil(title.length * 0.7)));
        score = Math.max(partial ? 0.82 : 0, ocrBigramDice(title, flat.slice(0, Math.max(title.length * 3, 30))));
        // 줄 단위 비교가 더 정확할 때가 많습니다.
        String(text).split(/\n+/).forEach(line => {
          const ln = ocrNorm(line);
          if (ln.length >= 2) score = Math.max(score, ocrBigramDice(title, ln));
        });
      }
      if (!best || score > best.score) best = {work, score};
    });
    return best && best.score >= 0.62 ? best : null;
  }
  function parseTicketText(text) {
    const raw = String(text || '');
    const result = {work: null, date: '', venue: '', seat: '', time: ''};
    const matched = matchWorkFromTicketText(raw);
    if (matched) result.work = matched.work;
    let m = raw.match(/(20\d{2})\s*[.\-/년]\s*(\d{1,2})\s*[.\-/월]\s*(\d{1,2})/);
    if (m) {
      result.date = `${m[1]}-${String(m[2]).padStart(2,'0')}-${String(m[3]).padStart(2,'0')}`;
    } else {
      m = raw.match(/(?:^|\D)(\d{1,2})\s*[.\/월]\s*(\d{1,2})\s*(?:일|\(|\s|$)/);
      if (m && Number(m[1]) >= 1 && Number(m[1]) <= 12 && Number(m[2]) >= 1 && Number(m[2]) <= 31) {
        result.date = `${new Date().getFullYear()}-${String(m[1]).padStart(2,'0')}-${String(m[2]).padStart(2,'0')}`;
      }
    }
    m = raw.match(/(\d{1,2})\s*[:시]\s*(\d{2})\s*분?/);
    if (m && Number(m[1]) <= 24 && Number(m[2]) < 60) {
      result.time = `${String(m[1]).padStart(2,'0')}:${m[2]}`;
    }
    const seatParts = [];
    m = raw.match(/(\d+)\s*층/); if (m) seatParts.push(`${m[1]}층`);
    m = raw.match(/([A-Za-z가-힣]?\d*)\s*구역/); if (m && m[1]) seatParts.push(`${m[1]}구역`);
    m = raw.match(/(\d+)\s*열/); if (m) seatParts.push(`${m[1]}열`);
    m = raw.match(/(\d+)\s*번/); if (m) seatParts.push(`${m[1]}번`);
    if (!seatParts.length) {
      m = raw.match(/(VIP석|R석|S석|A석|OP석|장애인석)/i);
      if (m) seatParts.push(m[1].toUpperCase());
    }
    result.seat = seatParts.join(' ');
    const flat = ocrNorm(raw);
    const venues = [...new Set(DATA.shows.map(w => w.venue).filter(Boolean))];
    const venueHit = venues.find(v => flat.includes(ocrNorm(v)));
    if (venueHit) result.venue = venueHit;
    else {
      const line = raw.split(/\n+/).map(x => x.trim()).find(x =>
        /(홀|극장|아트센터|공연장|CGV|메가박스|롯데시네마|시어터|theatre|theater)/i.test(x) && x.length <= 40);
      if (line) result.venue = line.replace(/^[^가-힣A-Za-z0-9]+|[^가-힣A-Za-z0-9)]+$/g, '').slice(0, 60);
    }
    if (!result.venue && result.work && !result.work.isMovie) result.venue = result.work.venue || '';
    return result;
  }
  function fillWatchedFormFromTicket(parsed) {
    const filled = [];
    if (parsed.work) {
      const box = $('[data-work-picker="watched"]');
      if (box) {
        box.querySelector('input[type="hidden"]').value = parsed.work.id;
        box.querySelector('.work-picker-input').value = parsed.work.title;
        const selected = box.querySelector('.work-picker-selected');
        selected.hidden = false;
        selected.innerHTML = `${parsed.work.poster ? `<img src="${esc(parsed.work.poster)}" alt="">` : ''}
          <span>${esc(parsed.work.title)}${workYearOf(parsed.work) ? ` (${esc(workYearOf(parsed.work))})` : ''} · ${esc(parsed.work.type)}</span>
          <button type="button" data-work-clear>다시 선택</button>`;
        selected.querySelector('[data-work-clear]').addEventListener('click', () => {
          box.querySelector('input[type="hidden"]').value = '';
          box.querySelector('.work-picker-input').value = '';
          selected.hidden = true;
          box.querySelector('.work-picker-input').focus();
        });
      }
      filled.push('작품');
    }
    if (parsed.date && $('#watchedDate')) { $('#watchedDate').value = parsed.date; filled.push('날짜'); }
    if (parsed.venue && $('#watchedVenue')) { $('#watchedVenue').value = parsed.venue; filled.push('공연장'); }
    if (parsed.seat && $('#watchedSeat')) { $('#watchedSeat').value = parsed.seat; filled.push('좌석'); }
    return filled;
  }
  function bindTicketOcr(root) {
    const input = $('#ticketPhotoInput', root);
    if (!input || input.dataset.bound) return;
    input.dataset.bound = '1';
    const status = $('#ticketOcrStatus', root);
    const preview = $('#ticketPhotoPreview', root);
    const setStatus = (message, kind) => {
      if (!status) return;
      status.hidden = false;
      status.className = `ticket-ocr-status ${kind || ''}`;
      status.textContent = message;
    };
    input.addEventListener('change', async () => {
      const file = input.files && input.files[0];
      input.value = '';
      if (!file) return;
      if (!isUploadableImage(file)) {
        setStatus('인식이 어려워요. JPG·PNG 등 티켓 사진 파일로 올려주세요. (SVG는 올릴 수 없어요)', 'error');
        return;
      }
      if (file.size > 15 * 1024 * 1024) {
        setStatus('사진 용량이 너무 큽니다. 15MB 이하 사진을 올려주세요.', 'error');
        return;
      }
      if (preview) {
        try {
          preview.src = URL.createObjectURL(file);
          preview.hidden = false;
        } catch {}
      }
      setStatus('티켓 사진을 읽고 있어요… 처음에는 조금 걸릴 수 있어요.', 'loading');
      try {
        const Tesseract = await loadTesseract();
        const {data} = await Tesseract.recognize(file, 'kor+eng', {
          workerPath: 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/worker.min.js',
          corePath: 'https://cdn.jsdelivr.net/npm/tesseract.js-core@5.1.1',
          logger: info => {
            if (info && info.status === 'recognizing text' && typeof info.progress === 'number') {
              setStatus(`티켓 사진을 읽고 있어요… ${Math.round(info.progress * 100)}%`, 'loading');
            }
          }
        });
        const text = (data && data.text) || '';
        const parsed = parseTicketText(text);
        const filled = fillWatchedFormFromTicket(parsed);
        if (parsed.work && filled.length >= 2) {
          setStatus(`티켓을 읽었어요. ${filled.join('·')}을(를) 채웠으니 내용을 확인하고 관람 기록 등록 버튼을 눌러주세요.`, 'success');
          $('#watchedForm')?.scrollIntoView({behavior: 'smooth', block: 'center'});
        } else if (filled.length) {
          setStatus(`일부만 읽었어요(${filled.join('·')}). 작품명은 인식이 어려워요. 직접 검색해서 선택해주세요.`, 'error');
          $('#watchedWorkSearch')?.focus();
        } else {
          setStatus('인식이 어려워요. 직접 입력해주세요. 밝은 곳에서 티켓 전체가 보이게 찍으면 더 잘 읽혀요.', 'error');
          $('#watchedWorkSearch')?.focus();
        }
      } catch (error) {
        setStatus('인식이 어려워요. 직접 입력해주세요. 네트워크 상태를 확인하고 다시 시도할 수도 있어요.', 'error');
        $('#watchedWorkSearch')?.focus();
      }
    });
  }
  function workPickerHTML(prefix, label) {
    return `<div class="work-picker" data-work-picker="${prefix}">
      <input class="field work-picker-input" id="${prefix}WorkSearch" type="search" maxlength="60"
        placeholder="작품명을 검색하세요 (예: 오페라의 유령)" autocomplete="off"
        role="combobox" aria-expanded="false" aria-label="${esc(label)} 작품 검색">
      <input type="hidden" id="${prefix}Work" value="">
      <div class="work-picker-list" role="listbox" hidden></div>
      <div class="work-picker-selected" hidden></div>
    </div>`;
  }
  function bindWorkPicker(root, prefix, onSelect) {
    const box = $(`[data-work-picker="${prefix}"]`, root); if (!box) return;
    const input = box.querySelector('.work-picker-input');
    const hidden = box.querySelector('input[type="hidden"]');
    const list = box.querySelector('.work-picker-list');
    const selected = box.querySelector('.work-picker-selected');
    let activeIndex = -1;
    const close = () => { list.hidden = true; input.setAttribute('aria-expanded', 'false'); activeIndex = -1; };
    const choose = work => {
      hidden.value = work.id;
      input.value = work.title;
      selected.hidden = false;
      selected.innerHTML = `${work.poster ? `<img src="${esc(work.poster)}" alt="">` : ''}
        <span>${esc(work.title)}${workYearOf(work) ? ` (${esc(workYearOf(work))})` : ''} · ${esc(work.type)}</span>
        <button type="button" data-work-clear>다시 선택</button>`;
      selected.querySelector('[data-work-clear]').addEventListener('click', () => {
        hidden.value = ''; input.value = ''; selected.hidden = true; selected.innerHTML = '';
        input.focus(); renderList();
      });
      close();
      if (onSelect) onSelect(work);
    };
    const renderList = () => {
      const rows = searchWorks(input.value);
      list.innerHTML = rows.length ? rows.map(work => `
        <button type="button" class="work-picker-item" role="option" data-work-pick="${esc(work.id)}">
          ${work.poster ? `<img src="${esc(work.poster)}" alt="" loading="lazy">`
            : '<span class="work-picker-thumb-empty">✦</span>'}
          <span class="work-picker-main"><strong>${esc(work.title)}</strong>
            <small>${esc(work.type)} · ${esc(genreById(work.genre).name)}${workYearOf(work) ? ` · ${esc(workYearOf(work))}년` : ''}${work.venue ? ` · ${esc(work.venue)}` : ''}</small></span>
        </button>`).join('')
        : '<p class="work-picker-empty">검색 결과가 없어요. 작품명을 다시 확인해주세요.</p>';
      list.hidden = false;
      input.setAttribute('aria-expanded', 'true');
      activeIndex = -1;
      $$('[data-work-pick]', list).forEach(btn => btn.addEventListener('mousedown', e => {
        e.preventDefault();
        const work = workById(btn.dataset.workPick);
        if (work) choose(work);
      }));
    };
    input.addEventListener('input', () => {
      // 직접 타이핑하면 기존 선택은 해제됩니다. 목록에서 골라야 선택이 확정됩니다.
      if (hidden.value && workById(hidden.value)?.title !== input.value) {
        hidden.value = ''; selected.hidden = true; selected.innerHTML = '';
      }
      renderList();
    });
    input.addEventListener('focus', renderList);
    input.addEventListener('keydown', e => {
      const items = $$('[data-work-pick]', list);
      if (e.key === 'Escape') { close(); return; }
      if (!items.length) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        activeIndex = e.key === 'ArrowDown'
          ? Math.min(activeIndex + 1, items.length - 1) : Math.max(activeIndex - 1, 0);
        items.forEach((item, i) => item.classList.toggle('active', i === activeIndex));
        items[activeIndex]?.scrollIntoView({block: 'nearest'});
      } else if (e.key === 'Enter' && activeIndex >= 0) {
        e.preventDefault();
        const work = workById(items[activeIndex].dataset.workPick);
        if (work) choose(work);
      }
    });
    document.addEventListener('click', e => { if (!box.contains(e.target)) close(); });
  }

  // ---------- 제작사 Upload (공연 업로드) ----------
  const CREDIT_FIELDS = [
    ['producer','제작'], ['pd','PD'], ['director','연출'], ['writer','작가·극본'],
    ['music','작곡·음악감독'], ['choreography','안무'], ['sound','음향'],
    ['lighting','조명'], ['stage','무대'], ['costume','의상'], ['makeup','분장'],
    ['video','영상'], ['props','소품'], ['stageManager','무대감독'],
    ['planning','기획'], ['marketing','홍보·마케팅']
  ];
  let uploadSelectedCast = [];
  let uploadPosterDataUrl = '';
  function producerGateHTML() {
    const user = getUser();
    if (!user) return `<section class="panel producer-gate">
      <p class="eyebrow">Upload</p><h2>로그인해주세요</h2>
      <p>공연 업로드는 제작사 회원만 신청할 수 있습니다. 신청한 공연은 관리자 승인 후 공개됩니다.</p>
      <div class="complete-actions"><button class="btn btn-purple" type="button" id="uploadLoginBtn">로그인</button>
      <button class="btn btn-ghost" type="button" id="uploadSignupBtn">회원가입</button></div></section>`;
    if (!canUploadShow(user)) return `<section class="panel producer-gate">
      <p class="eyebrow">Upload</p><h2>제작사 회원만 가능해요</h2>
      <p>공연 업로드는 제작사로 회원가입한 회원에게만 열려 있습니다.</p>
      <div class="complete-actions"><a class="btn btn-purple" href="mypage.html">마이페이지로</a></div></section>`;
    return '';
  }
  function showApplicationItemHTML(app, mode = 'mine') {
    const st = showApplicationStatus(app);
    const poster = app.poster || placeholderImage(app.title || '?');
    return `<article class="producer-show-item">
      <img src="${esc(poster)}" alt="${esc(app.title)} 포스터">
      <div class="producer-show-main">
        <div class="producer-show-head"><h3>${esc(app.title)}</h3>
          <span class="status-badge status-${st}">${statusLabel(st)}</span></div>
        <p>${esc(app.type)} · ${esc(genreById(app.genre).name)} · ${esc(app.companyName || '')}</p>
        <p>${esc([formatShowDate(app.startDate), formatShowDate(app.endDate)].filter(Boolean).join(' ~ '))}
          ${app.performanceTime ? ` · ${esc(app.performanceTime)}` : ''}${app.venue ? ` · ${esc(app.venue)}` : ''}</p>
        ${app.cast?.length ? `<p>출연 ${app.cast.map(c => esc(c.name) + (c.role ? `(${esc(c.role)})` : '')).join(' · ')}</p>` : ''}
        ${st === 'pending' ? '<p>관리자 승인 후 공연 목록·검색에 공개됩니다.</p>' : ''}
        ${st === 'rejected' ? `<p class="reject-reason">반려 사유: ${esc(app.rejectionReason || '사유가 입력되지 않았습니다.')}</p>` : ''}
      </div>
      <div class="producer-show-actions">
        ${st === 'approved' ? `<button class="btn btn-small btn-purple" type="button" data-open-show="${esc(app.id)}">공개 공연 보기</button>` : ''}
        ${mode === 'mine' ? `<a class="btn btn-small btn-ghost" href="upload.html?id=${encodeURIComponent(app.id)}">${st === 'rejected' ? '수정 후 다시 신청' : '수정'}</a>
        <button class="btn btn-small btn-danger" type="button" data-delete-show-application="${esc(app.id)}">삭제</button>` : ''}
      </div>
    </article>`;
  }
  function producerPanelHTML() {
    const user = getUser(); if (!canUploadShow(user)) return '';
    const st = producerStatusOf(user);
    const mine = myShowApplications();
    return `<section class="panel producer-panel" id="producerPanel">
      <div class="panel-head"><div><p class="eyebrow">Upload</p><h2>내 공연</h2></div>
      ${st ? `<span class="status-badge status-${st}">${esc(producerStatusLabel(user))}</span>` : ''}</div>
      <p class="panel-note">${user.companyName ? `${esc(user.companyName)}${user.companyContactName ? ` · 담당 ${esc(user.companyContactName)}` : ''} · ` : ''}제작사 회원만 Upload에서 공연을 올릴 수 있고, 관리자 승인 후 공개됩니다.</p>
      <div class="complete-actions producer-panel-actions">
        <a class="btn btn-purple" href="upload.html">Upload · 공연 업로드</a>
        <span class="count">등록 신청 ${mine.length}건</span>
      </div>
      ${mine.length ? `<div class="producer-show-list">${mine.map(app => showApplicationItemHTML(app)).join('')}</div>`
        : '<div class="empty-state"><p>아직 업로드한 공연이 없습니다.</p></div>'}
    </section>`;
  }
  function bindProducerPanel(root) {
    bindShowCards(root);
    $$('[data-delete-show-application]', root).forEach(btn =>
      btn.addEventListener('click', async () => {
        const app = allShowApplications().find(x => x.id === btn.dataset.deleteShowApplication);
        if (!confirm(`${app?.title || '이 공연'} 등록 신청을 삭제할까요?`)) return;
        btn.disabled = true;
        const dbOk = await deleteShowApplication(btn.dataset.deleteShowApplication);
        toast(dbOk ? '공연 등록 신청을 삭제했습니다.' : '이 브라우저에서는 삭제했지만 서버 삭제에 실패했습니다.');
        if (page === 'mypage') renderMypage();
        if (page === 'upload') renderUploadPage();
      }));
  }
  function castPickerSelectedHTML() {
    if (!uploadSelectedCast.length) return '<p class="field-hint">아직 선택한 배우가 없습니다. 아래에서 검색해 프로필을 눌러 선택하세요.</p>';
    return uploadSelectedCast.map((c, i) => `<div class="cast-selected-item">
      ${c.image ? `<img src="${esc(c.image)}" alt="${esc(c.name)} 프로필 사진">`
        : `<span class="cast-selected-initial">${esc((c.name || '?').slice(0,1))}</span>`}
      <span class="cast-selected-main"><strong>${esc(c.name)}</strong>
      <small>${esc(c.actorInfo || '직접 입력한 배우')}</small></span>
      <label class="cast-role-field"><span>역할</span>
        <input class="field" type="text" maxlength="40" placeholder="예: 크리스틴 역"
          value="${esc(c.role || '')}" data-cast-role="${i}" aria-label="${esc(c.name)} 역할"></label>
      <button class="btn btn-small btn-danger" type="button" data-cast-remove="${i}">삭제</button>
    </div>`).join('');
  }
  function castPickerResultsHTML(query = '') {
    const q = query.trim().toLowerCase().replace(/\s/g, '');
    const selectedIds = new Set(uploadSelectedCast.map(c => c.actorId).filter(Boolean));
    const list = allActors().filter(a => {
      if (!q) return true;
      return [a.name, a.agency, a.role, a.school, ...(a.works || []).map(w => w[1])]
        .join(' ').toLowerCase().replace(/\s/g, '').includes(q);
    }).slice(0, 30);
    if (!list.length) return '<p class="field-hint">검색 결과가 없습니다. 아래 직접 입력으로 배우를 추가할 수 있어요.</p>';
    return list.map(a => {
      const info = [actorTypeLabel(a), studentInfoText(a), a.agency, a.birth,
        (a.works || [])[0] ? `대표작 ${(a.works)[0][1]}` : ''].filter(Boolean).join(' · ');
      const selected = selectedIds.has(a.id);
      return `<button type="button" class="cast-picker-item ${selected ? 'selected' : ''}"
        data-cast-pick="${esc(a.id)}" aria-pressed="${selected}">
        <img src="${esc(a.image)}" alt="${esc(a.name)} 프로필 사진" loading="lazy">
        <span class="cast-picker-main"><strong>${esc(a.name)} ${studentBadgeHTML(a)}</strong>
        <small>${esc(info || a.role || '배우')}</small></span>
        <span class="cast-picker-check">${selected ? '선택됨 ✓' : '선택'}</span>
      </button>`;
    }).join('');
  }
  function renderUploadPage() {
    const root = $('#uploadRoot'); if (!root) return;
    const user = getUser();
    const gate = producerGateHTML();
    if (gate) {
      root.innerHTML = gate;
      $('#uploadLoginBtn')?.addEventListener('click', () => openAuth('login'));
      $('#uploadSignupBtn')?.addEventListener('click', () => {
        openAuth('signup');
        const radio = document.querySelector('input[name="signupMemberType"][value="producer"]');
        if (radio) { radio.checked = true; syncSignupMemberType(); }
      });
      bindProducerPanel(root);
      return;
    }
    const editId = new URLSearchParams(location.search).get('id') || '';
    const existing = editId ? myShowApplications().find(x => x.id === editId) : null;
    if (editId && !existing) {
      root.innerHTML = `<section class="panel producer-gate"><h2>수정할 공연 신청을 찾을 수 없습니다</h2>
        <p>마이페이지의 내 공연 목록에서 다시 선택해주세요.</p>
        <div class="complete-actions"><a class="btn btn-purple" href="mypage.html">마이페이지로</a>
        <a class="btn btn-ghost" href="upload.html">새 공연 업로드</a></div></section>`;
      return;
    }
    const app = existing || normalizeShowApplication({
      companyName: user.companyName || '', contactName: user.companyContactName || '',
      contactPhone: user.companyPhone || '', contactEmail: user.companyEmail || user.email || '',
      credits: {producer: user.companyName || ''}
    });
    uploadSelectedCast = (app.cast || []).map(c => {
      const actor = c.actorId ? actorById(c.actorId) : allActors().find(a => a.name === c.name);
      return {...c, actorId: c.actorId || actor?.id || '', image: c.image || actor?.image || '',
        actorInfo: c.actorInfo || (actor ? [actorTypeLabel(actor), actor.agency].filter(Boolean).join(' · ') : '')};
    });
    uploadPosterDataUrl = /^data:image\//.test(app.poster || '') ? app.poster : '';
    const creditValue = key => esc(app.credits?.[key] || (key === 'producer' ? app.companyName : '') || '');
    root.innerHTML = `
      <form class="panel upload-form" id="showUploadForm" novalidate>
        <div class="panel-head"><div><p class="eyebrow">Upload</p>
          <h2>${existing ? '공연 신청 수정' : '공연 업로드'}</h2></div>
          <span class="status-badge status-approved">${esc(producerStatusLabel(user) || '관리자')}</span></div>
        <p class="panel-note">신청한 공연은 관리자 승인 후 홈·장르·검색에 공개됩니다.
          ${showApplicationsDbState === 'unavailable' ? '서버 공연 테이블이 아직 준비되지 않아 이 브라우저에 저장될 수 있어요.' : ''}</p>

        <h3 class="upload-section-title">공연 기본 정보</h3>
        <div class="upload-grid">
          <label class="form-field"><span>공연명 <em class="req">*</em></span>
            <input class="field" id="upTitle" type="text" maxlength="80" required value="${esc(app.title)}" placeholder="예: 오페라의 유령"></label>
          <label class="form-field"><span>부제</span>
            <input class="field" id="upSubtitle" type="text" maxlength="80" value="${esc(app.subtitle)}" placeholder="영문 제목·시즌명 등"></label>
          <label class="form-field"><span>공연 유형 <em class="req">*</em></span>
            <select class="field" id="upType">${['뮤지컬','연극','오페라','영화','콘서트','무용','기타']
              .map(t => `<option ${app.type === t ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
          <label class="form-field"><span>장르 <em class="req">*</em></span>
            <select class="field" id="upGenre">${DATA.genres.map(g =>
              `<option value="${g.id}" ${app.genre === g.id ? 'selected' : ''}>${g.name}</option>`).join('')}</select></label>
        </div>
        <fieldset class="auth-fieldset"><legend>세부 장르 <small class="optional">복수 선택 가능</small></legend>
          <div class="choice-chips">${SUB_GENRES.map(g => `<label class="choice-chip">
            <input type="checkbox" name="upSubGenre" value="${g.id}" ${app.subGenre.includes(g.id) ? 'checked' : ''}>
            <span>${esc(g.name)}</span></label>`).join('')}</div>
        </fieldset>
        <div class="upload-grid">
          <label class="form-field"><span>공연 시작일 <em class="req">*</em></span>
            <input class="field" id="upStartDate" type="date" required value="${esc(app.startDate)}"></label>
          <label class="form-field"><span>공연 종료일 <em class="req">*</em></span>
            <input class="field" id="upEndDate" type="date" required value="${esc(app.endDate)}"></label>
          <label class="form-field"><span>공연 일시·회차</span>
            <input class="field" id="upPerformanceTime" type="text" maxlength="160"
              value="${esc(app.performanceTime)}" placeholder="예: 화~금 19:30, 토·일 14:00/18:30"></label>
          <label class="form-field"><span>러닝타임</span>
            <input class="field" id="upRuntime" type="text" maxlength="40" value="${esc(app.runtime)}" placeholder="예: 150분 (인터미션 20분)"></label>
          <label class="form-field"><span>공연 장소 <em class="req">*</em></span>
            <input class="field" id="upVenue" type="text" maxlength="80" required value="${esc(app.venue)}" placeholder="예: 블루스퀘어 우리은행홀"></label>
          <label class="form-field"><span>공연장 주소</span>
            <input class="field" id="upVenueAddress" type="text" maxlength="160" value="${esc(app.venueAddress)}" placeholder="네이버지도 검색에 사용됩니다"></label>
          <label class="form-field"><span>관람 연령</span>
            <input class="field" id="upGrade" type="text" maxlength="40" value="${esc(app.grade)}" placeholder="예: 8세 이상 관람가능"></label>
          <label class="form-field"><span>예매 링크</span>
            <input class="field" id="upTicketUrl" type="url" maxlength="300" value="${esc(app.ticketUrl)}" placeholder="https://..."></label>
        </div>

        <h3 class="upload-section-title">포스터</h3>
        <div class="upload-poster-row">
          <img id="upPosterPreview" class="upload-poster-preview" alt="공연 포스터 미리보기"
            src="${esc(app.poster || placeholderImage(app.title || '공연'))}">
          <div class="upload-poster-fields">
            <label class="btn btn-purple photo-upload-btn" for="upPosterFile">＋ 포스터 사진 업로드</label>
            <input id="upPosterFile" type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/heic,image/heif,image/avif" hidden>
            <label class="form-field"><span>또는 포스터 이미지 주소</span>
              <input class="field" id="upPosterUrl" type="url" maxlength="500"
                value="${/^https?:\/\//.test(app.poster || '') ? esc(app.poster) : ''}" placeholder="https://..."></label>
            <p class="field-hint">세로형 포스터가 좋아요. 사진은 자동으로 줄여서 저장됩니다.</p>
            <p class="form-error" id="upPosterError"></p>
          </div>
        </div>

        <h3 class="upload-section-title">공연 소개</h3>
        <label class="form-field"><span>한줄 소개</span>
          <input class="field" id="upDesc" type="text" maxlength="160" value="${esc(app.desc)}" placeholder="공연을 한 줄로 소개해주세요"></label>
        <label class="form-field"><span>줄거리·공연 소개 <em class="req">*</em></span>
          <textarea class="field upload-textarea" id="upLong" rows="6" maxlength="3000" required
            placeholder="줄거리와 공연 소개를 적어주세요">${esc(app.long)}</textarea></label>
        <div class="upload-grid">
          <label class="form-field"><span>운영·예매 안내</span>
            <textarea class="field" id="upSchedule" rows="3" maxlength="1000"
              placeholder="예매 오픈, 운영 시간 등">${esc(app.schedule)}</textarea></label>
          <label class="form-field"><span>공지사항</span>
            <textarea class="field" id="upNotices" rows="3" maxlength="1000"
              placeholder="한 줄에 하나씩 입력하세요">${esc(app.notices)}</textarea></label>
        </div>

        <h3 class="upload-section-title">출연 배우</h3>
        <p class="panel-note">동명이인이 있을 수 있어 프로필 사진과 소속·대표작을 보고 선택하세요. 선택한 배우마다 맡은 역을 입력할 수 있습니다.</p>
        <div class="cast-selected-list" id="castSelectedList">${castPickerSelectedHTML()}</div>
        <label class="form-field"><span>배우 검색</span>
          <input class="field" id="castSearchInput" type="search" placeholder="배우 이름·소속사·학교·대표작 검색" autocomplete="off"></label>
        <div class="cast-picker-list" id="castPickerList">${castPickerResultsHTML()}</div>
        <div class="cast-manual-row">
          <label class="form-field"><span>목록에 없는 배우 직접 입력</span>
            <input class="field" id="castManualName" type="text" maxlength="30" placeholder="배우 이름"></label>
          <label class="form-field"><span>역할</span>
            <input class="field" id="castManualRole" type="text" maxlength="40" placeholder="예: 주인공 역"></label>
          <button class="btn btn-ghost" type="button" id="castManualAddBtn">배우 추가</button>
        </div>

        <h3 class="upload-section-title">제작사·제작진</h3>
        <div class="upload-grid">
          <label class="form-field"><span>제작사 이름 <em class="req">*</em></span>
            <input class="field" id="upCompanyName" type="text" maxlength="60" required value="${esc(app.companyName)}"></label>
          <label class="form-field"><span>담당자</span>
            <input class="field" id="upContactName" type="text" maxlength="30" value="${esc(app.contactName)}"></label>
          <label class="form-field"><span>담당자 연락처</span>
            <input class="field" id="upContactPhone" type="tel" inputmode="tel" maxlength="13" value="${esc(app.contactPhone)}"></label>
          <label class="form-field"><span>담당자 이메일</span>
            <input class="field" id="upContactEmail" type="email" maxlength="80" value="${esc(app.contactEmail)}"></label>
          ${CREDIT_FIELDS.map(([key,label]) => `<label class="form-field"><span>${label}</span>
            <input class="field" id="upCredit-${key}" type="text" maxlength="120"
              value="${creditValue(key)}" placeholder="${label} 이름"></label>`).join('')}
          <label class="form-field upload-wide"><span>기타 제작진</span>
            <textarea class="field" id="upCreditEtc" rows="3" maxlength="1000"
              placeholder="한 줄에 하나씩 예: 조연출 홍길동">${esc(app.credits?.etc || '')}</textarea></label>
        </div>

        <h3 class="upload-section-title">가격</h3>
        <div class="upload-grid">
          <label class="form-field"><span>기본 가격 (원)</span>
            <input class="field" id="upPrice" type="number" min="0" step="1000" inputmode="numeric"
              value="${app.price || ''}" placeholder="예: 90000"></label>
          <label class="form-field"><span>등급별 가격</span>
            <textarea class="field" id="upPrices" rows="4" maxlength="1000"
              placeholder="한 줄에 하나씩&#10;VIP | 170000&#10;R석 | 150000">${esc((app.prices || []).map(x => `${x.grade} | ${x.price}`).join('\n'))}</textarea></label>
        </div>
        <p class="form-error" id="upError" role="alert"></p>
        <div class="register-actions">
          <a class="btn btn-ghost" href="mypage.html">마이페이지로</a>
          <button class="btn btn-purple" type="submit" id="upSubmitBtn">
            ${existing ? '수정 내용 다시 신청하기' : '공연 등록 신청하기'}</button>
        </div>
      </form>
      ${producerPanelHTML()}`;
    bindUploadForm(existing);
    bindProducerPanel(root);
    const loadKey = `${user.email}:${isAdminUser(user) ? 'admin' : 'mine'}`;
    if (showApplicationsLoadTriedFor !== loadKey) {
      showApplicationsLoadTriedFor = loadKey;
      loadShowApplicationsFromDb({admin:isAdminUser(user)}).then(changed => {
        if (changed && page === 'upload') renderUploadPage();
      }).catch(() => {});
    }
  }
  function bindUploadForm(existing) {
    const form = $('#showUploadForm'); if (!form) return;
    const refreshCast = () => {
      $('#castSelectedList').innerHTML = castPickerSelectedHTML();
      $('#castPickerList').innerHTML = castPickerResultsHTML($('#castSearchInput')?.value || '');
      bindCastSelected();
    };
    const bindCastSelected = () => {
      $$('[data-cast-role]', form).forEach(input => input.addEventListener('input', () => {
        const item = uploadSelectedCast[Number(input.dataset.castRole)];
        if (item) item.role = input.value.trim();
      }));
      $$('[data-cast-remove]', form).forEach(btn => btn.addEventListener('click', () => {
        uploadSelectedCast.splice(Number(btn.dataset.castRemove), 1);
        refreshCast();
      }));
    };
    bindCastSelected();
    $('#castSearchInput')?.addEventListener('input', e => {
      $('#castPickerList').innerHTML = castPickerResultsHTML(e.target.value);
    });
    $('#castPickerList')?.addEventListener('click', e => {
      const btn = e.target.closest('[data-cast-pick]'); if (!btn) return;
      const actor = actorById(btn.dataset.castPick); if (!actor) return;
      const idx = uploadSelectedCast.findIndex(c => c.actorId === actor.id);
      if (idx >= 0) uploadSelectedCast.splice(idx, 1);
      else uploadSelectedCast.push({
        actorId: actor.id, name: actor.name, role: '', image: actor.image,
        actorInfo: [actorTypeLabel(actor), studentInfoText(actor), actor.agency, actor.birth]
          .filter(Boolean).join(' · ')
      });
      refreshCast();
    });
    $('#castManualAddBtn')?.addEventListener('click', () => {
      const name = $('#castManualName').value.trim();
      if (!name) { toast('배우 이름을 입력해주세요.'); $('#castManualName').focus(); return; }
      uploadSelectedCast.push({actorId:'', name, role:$('#castManualRole').value.trim(),
        image:'', actorInfo:'직접 입력한 배우'});
      $('#castManualName').value = ''; $('#castManualRole').value = '';
      refreshCast();
    });
    $('#upContactPhone')?.addEventListener('input', e => {
      e.target.value = formatPhone(e.target.value);
    });
    $('#upPosterUrl')?.addEventListener('input', e => {
      const url = e.target.value.trim();
      const safeUrl = safeExternalUrl(url);
      if (safeUrl) {
        uploadPosterDataUrl = '';
        $('#upPosterPreview').src = safeUrl;
      }
    });
    $('#upPosterFile')?.addEventListener('change', e => {
      const file = e.target.files && e.target.files[0];
      const err = $('#upPosterError'); err.textContent = '';
      if (!file) return;
      if (!isUploadableImage(file)) { err.textContent = 'JPG·PNG 등 이미지 파일을 선택해주세요. (SVG는 올릴 수 없어요)'; return; }
      if (file.size > 15 * 1024 * 1024) { err.textContent = '포스터 용량이 너무 큽니다. 15MB 이하로 올려주세요.'; return; }
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          if (!imageDimensionsOk(img)) { err.textContent = '포스터 해상도가 너무 큽니다. 더 작은 사진을 올려주세요.'; return; }
          const scale = Math.min(1, 700 / img.naturalWidth, 1000 / img.naturalHeight);
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
          canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
          canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
          uploadPosterDataUrl = canvas.toDataURL('image/jpeg', 0.82);
          if (uploadPosterDataUrl.length > 900000) {
            uploadPosterDataUrl = canvas.toDataURL('image/jpeg', 0.6);
          }
          $('#upPosterPreview').src = uploadPosterDataUrl;
          $('#upPosterUrl').value = '';
        };
        img.onerror = () => { err.textContent = '포스터를 불러오지 못했습니다. 다른 사진을 올려주세요.'; };
        img.src = reader.result;
      };
      reader.onerror = () => { err.textContent = '포스터를 읽지 못했습니다. 다시 시도해주세요.'; };
      reader.readAsDataURL(file);
    });
    form.addEventListener('submit', async e => {
      e.preventDefault();
      if (form.dataset.submitting) return;
      const err = $('#upError'); err.textContent = '';
      const val = id => ($(id)?.value || '').trim();
      const title = val('#upTitle'), startDate = val('#upStartDate'), endDate = val('#upEndDate');
      const venue = val('#upVenue'), long = val('#upLong'), companyName = val('#upCompanyName');
      const fail = (message, selector) => {
        err.textContent = message; $(selector)?.focus(); return true;
      };
      if (!title && fail('공연명을 입력해주세요.', '#upTitle')) return;
      if (!startDate && fail('공연 시작일을 선택해주세요.', '#upStartDate')) return;
      if (!endDate && fail('공연 종료일을 선택해주세요.', '#upEndDate')) return;
      if (endDate < startDate && fail('종료일은 시작일보다 빠를 수 없습니다.', '#upEndDate')) return;
      if (!venue && fail('공연 장소를 입력해주세요.', '#upVenue')) return;
      if (!long && fail('줄거리·공연 소개를 입력해주세요.', '#upLong')) return;
      if (!companyName && fail('제작사 이름을 입력해주세요.', '#upCompanyName')) return;
      const ticketUrl = val('#upTicketUrl'), posterUrl = val('#upPosterUrl');
      if (ticketUrl && !safeExternalUrl(ticketUrl)
          && fail('예매 링크는 https:// 로 시작하게 입력해주세요.', '#upTicketUrl')) return;
      if (posterUrl && !safeExternalUrl(posterUrl)
          && fail('포스터 주소는 https:// 로 시작하게 입력해주세요.', '#upPosterUrl')) return;
      const contactEmail = val('#upContactEmail').toLowerCase();
      if (contactEmail && !validEmail(contactEmail)
          && fail('담당자 이메일 형식을 확인해주세요.', '#upContactEmail')) return;
      const prices = val('#upPrices').split('\n').map(line => {
        const [grade, price] = line.split('|').map(x => (x || '').trim());
        return grade ? {grade, price:Number(String(price || '').replace(/[^\d]/g, '')) || 0} : null;
      }).filter(Boolean);
      const credits = {};
      CREDIT_FIELDS.forEach(([key]) => {
        const value = val(`#upCredit-${key}`);
        if (value) credits[key] = value;
      });
      if (val('#upCreditEtc')) credits.etc = val('#upCreditEtc');
      if (!credits.producer) credits.producer = companyName;
      const cast = uploadSelectedCast.map(c => ({
        actorId: c.actorId || '', name: c.name, role: (c.role || '').trim(),
        image: c.image || '', actorInfo: c.actorInfo || ''
      })).filter(c => c.name);
      form.dataset.submitting = '1';
      const btn = $('#upSubmitBtn'); btn.disabled = true; btn.textContent = '신청 중…';
      try {
        const {dbOk, saved} = await submitShowApplication({
          title, subtitle: val('#upSubtitle'), type: val('#upType'), genre: val('#upGenre'),
          subGenre: $$('input[name="upSubGenre"]:checked', form).map(x => x.value),
          startDate, endDate, performanceTime: val('#upPerformanceTime'),
          venue, venueAddress: val('#upVenueAddress'),
          poster: uploadPosterDataUrl || safeExternalUrl(posterUrl), desc: val('#upDesc'), long,
          cast, price: Number(val('#upPrice')) || (prices.length
            ? Math.min(...prices.map(x => x.price || Infinity)) : 0),
          prices, runtime: val('#upRuntime'), grade: val('#upGrade'),
          ticketUrl: safeExternalUrl(ticketUrl), schedule: val('#upSchedule'), notices: val('#upNotices'),
          companyName, contactName: val('#upContactName'),
          contactPhone: formatPhone(val('#upContactPhone')), contactEmail, credits
        }, existing);
        if (!saved) { err.textContent = '저장 공간이 부족합니다. 포스터를 더 작은 파일로 바꿔주세요.'; return; }
        toast(dbOk || !dbLoggedIn()
          ? '공연 등록 신청이 접수됐습니다. 관리자 승인 후 공개됩니다.'
          : '공연 신청이 이 브라우저에 저장됐습니다. 서버 연결 후 관리자페이지에 표시됩니다.');
        history.replaceState(null, '', 'upload.html');
        renderUploadPage();
        window.scrollTo({top:0, behavior:'smooth'});
      } finally {
        delete form.dataset.submitting;
        const nextBtn = $('#upSubmitBtn');
        if (nextBtn) nextBtn.disabled = false;
      }
    });
  }


  function actorClaimPanelHTML() {
    const user = getUser(); if (!user) return '';
    const claimed = myClaimedActor();
    const myClaim = myActorClaims()[0]
      || (user.claimedActorId ? normalizeActorClaim({
          actorKey: user.claimedActorId, actorName: user.claimedActorName,
          status: user.actorClaimStatus, rejectReason: user.actorClaimRejectReason,
          ownerEmail: user.email}) : null);
    const isActorMember = memberTypeOf(user) === 'actor';
    if (!claimed && !myClaim && !isActorMember) return '';
    if (claimed) {
      return `<section class="panel my-artist-panel" id="myClaimedActorPanel">
        <div class="panel-head"><div><p class="eyebrow">My Artist Page</p><h2>내 배우 페이지</h2></div>
        <span class="status-badge status-approved">본인 확인 완료</span></div>
        <div class="list-item my-artist-item"><div class="list-main">
          <img class="thumb actor-thumb" src="${esc(claimed.image)}" alt="">
          <div><h3>${esc(claimed.name)} ${studentBadgeHTML(claimed)}</h3>
          <p>${esc([actorTypeLabel(claimed), studentInfoText(claimed), claimed.agency, claimed.role].filter(Boolean).join(' · '))}</p>
          <p>기존 배우 페이지를 넘겨받았어요. 꾸미기와 프로필 수정을 할 수 있습니다.</p></div></div>
          <span class="list-actions">
            <a class="btn btn-small btn-ghost" href="actors.html#${encodeURIComponent(claimed.id)}">내 페이지 보기·꾸미기</a>
            <a class="btn btn-small btn-purple" href="edit-profile.html?id=${encodeURIComponent(claimed.id)}">프로필 수정</a>
          </span></div>
      </section>`;
    }
    if (myClaim && actorClaimStatusOf(myClaim) === 'pending') {
      const actor = actorById(myClaim.actorKey);
      return `<section class="panel my-artist-panel" id="myClaimedActorPanel">
        <div class="panel-head"><div><p class="eyebrow">My Artist Page</p><h2>내 배우 페이지</h2></div>
        <span class="status-badge status-pending">본인 확인 검토 중</span></div>
        <div class="list-item my-artist-item"><div class="list-main">
          <img class="thumb actor-thumb" src="${esc(actor?.image || placeholderImage(myClaim.actorName))}" alt="">
          <div><h3>${esc(myClaim.actorName)}</h3>
          <p>관리자 확인 후 이 배우 페이지를 넘겨드립니다. 승인되면 꾸미기와 프로필 수정을 할 수 있어요.</p></div></div>
        </div>
      </section>`;
    }
    const rejected = myClaim && actorClaimStatusOf(myClaim) === 'rejected';
    return `<section class="panel my-artist-panel" id="myClaimedActorPanel">
      <div class="panel-head"><div><p class="eyebrow">My Artist Page</p><h2>내 배우 페이지 찾기</h2></div></div>
      <p class="panel-note">${rejected
        ? `본인 확인이 반려됐어요${myClaim.rejectReason ? `: ${esc(myClaim.rejectReason)}` : ''}. 정보를 확인하고 다시 신청할 수 있습니다.`
        : '이미 씬업에 등록된 배우 페이지가 있으면 가입 정보로 찾아서 넘겨드려요.'}</p>
      <div class="complete-actions">
        <button class="btn btn-purple" type="button" id="findMyActorPageBtn">어떤 배우님이신가요? 내 페이지 찾기</button>
        <a class="btn btn-ghost" href="register.html">새 배우로 등록 신청하기</a>
      </div>
    </section>`;
  }
  function bindActorClaimPanel(root = document) {
    $('#findMyActorPageBtn', root)?.addEventListener('click', () => {
      const user = getUser(); if (!user) return;
      const account = normalizeAccount(storage.get('accounts', {})[user.email] || user);
      const info = {name: account.name || user.realName || '', birthdate: account.birthdate,
        gender: account.gender, region: account.region, memberType: 'actor', email: user.email};
      const candidates = actorClaimCandidates(info);
      if (!candidates.length) {
        toast('가입 정보와 같은 이름의 배우 페이지를 찾지 못했어요. 배우 등록 신청으로 새로 만들어주세요.');
        return;
      }
      openActorClaimPicker(candidates, info, () => { if (page === 'mypage') renderMypage(); });
    });
    const user = getUser();
    if (user && actorClaimsLoadTriedFor !== `mypage:${user.email}`) {
      actorClaimsLoadTriedFor = `mypage:${user.email}`;
      loadActorClaimsFromDb().then(changed => {
        if (changed && page === 'mypage') renderMypage();
      }).catch(() => {});
    }
  }

  function renderMypage() {
    const root = $('#mypageRoot'); if (!root) return;
    const user = getUser();
    if (!user) {
      root.innerHTML = `<div class="panel login-gate"><span class="gate-icon">🎭</span><p class="eyebrow">Mypage</p><h2>로그인 후 마이페이지를 확인하세요</h2><p>찜한 공연, 최애 배우, 예매 내역, 쿠폰과 후기를 한곳에서 관리할 수 있습니다.</p><div class="gate-perks"><span>♥ 찜한 공연</span><span>★ 최애 배우</span><span>🎟 예매 내역</span><span>활동 포인트</span></div><button class="btn btn-purple" id="mypageLoginBtn">로그인하기</button></div>`;
      $('#mypageLoginBtn').addEventListener('click',()=>openAuth('login')); return;
    }
    const favShows = favorites().map(workById).filter(Boolean);
    const favActors = favoriteActors().map(actorById).filter(Boolean);
    const res = reservations(); const revs = reviews();
    const empty = (icon,msg,href,label)=>`<div class="empty-state"><span class="e-icon">${icon}</span><p>${msg}</p>${href?`<a class="btn btn-small btn-ghost" href="${href}">${label}</a>`:''}</div>`;
    const myActors = myCustomActors();
    const myAccount = normalizeAccount(storage.get('accounts', {})[user.email] || user);
    const profileMeta = [myAccount.name && myAccount.name !== displayNameOf(myAccount) ? myAccount.name : '',
      myAccount.region, myAccount.interestTypes.join(' · ')].filter(Boolean).join(' · ');
    const wallet = getWallet(user.email);
    const activeCoupons = wallet.coupons.filter(c => !c.used);
    const totalPurchase = res.filter(r => r.status !== '취소').reduce((sum,r) => sum + ((workById(r.showId)?.price || 0) * (Number(r.qty) || 0)), 0);
    root.innerHTML = `
    <div class="mypage-shell">
      <aside class="mypage-side-menu" aria-label="마이페이지 메뉴">
        <a class="mypage-menu-item active" href="mypage.html">마이페이지</a>
        ${canUploadShow(user) ? `<a class="mypage-menu-item upload-menu-item" href="upload.html">
          <span>Upload</span><small>${memberTypeOf(user) === 'producer'
            ? esc(producerStatusLabel(user)) : '공연 업로드'}</small></a>` : ''}
        ${myActors.length ? '<a class="mypage-menu-item" href="#myArtistPanel">내 배우 프로필</a>' : ''}
        <a class="mypage-menu-item" href="edit-account.html">내 정보 수정</a>
        ${isAdminUser(user) ? '<a class="mypage-menu-item" href="admin.html">관리자 페이지</a>' : ''}
      </aside>
      <div class="mypage-content">
      <section class="profile-card">
        <div class="profile-main">${avatarHTML(user)}
          <div><h2>${esc(displayNameOf(myAccount))}님 안녕하세요</h2><p>${esc(user.email)}${profileMeta ? ` · ${esc(profileMeta)}` : ''}</p><span class="grade">${isAdminUser(user) ? '씬업 관리자' : esc(memberTypeLabel(user))}</span>
          ${memberTypeOf(user) === 'producer' ? `<span class="status-badge status-${producerStatusOf(user)}">${esc(producerStatusLabel(user))}</span>` : ''}
          <div class="profile-actions">${isAdminUser(user) ? '<a class="btn btn-purple btn-small" href="admin.html">관리자 페이지</a>' : ''}<a class="btn btn-purple btn-small" href="edit-account.html">내 정보 수정</a>${myActors.length?'<a class="btn btn-ghost btn-small" href="#myArtistPanel">내 배우 프로필 수정</a>':'<a class="btn btn-ghost btn-small" href="register.html">＋ 배우 등록 신청하기</a>'}</div></div>
          <button class="btn btn-ghost btn-small profile-logout" id="logoutBtn">로그아웃</button>
        </div>
        <div class="profile-stats">
          <div class="profile-stat"><strong>${wallet.points.toLocaleString('ko-KR')}P</strong><span>포인트</span></div>
          <div class="profile-stat"><strong>${activeCoupons.length}장</strong><span>보유 쿠폰</span></div>
          <div class="profile-stat"><strong>${res.length}건</strong><span>예매 내역</span></div>
          <div class="profile-stat"><strong>${favShows.length}개</strong><span>찜한 작품</span></div>
        </div>
      </section>

      ${producerPanelHTML()}

      ${actorClaimPanelHTML()}

      <section class="panel taste-panel" id="myTastePanel">
        <div class="panel-head"><div><p class="eyebrow">My Taste</p><h2>내 취향</h2></div>
        <button class="btn btn-ghost btn-small" id="mypageTasteBtn" type="button">취향 다시 고르기</button></div>
        <p class="panel-note">가입할 때 고른 작품·장르·배우와 찜·최애·관람·조회·검색 기록을 분석한 결과입니다. 메인 페이지 추천에 반영됩니다.</p>
        ${tasteSummaryHTML(tasteProfile())}
        ${(getTaste()?.works || []).length ? `<p class="taste-picked-works">고른 작품: ${(getTaste().works).map(id => workById(id)?.title).filter(Boolean).map(esc).join(' · ')}</p>` : ''}
      </section>

      ${myActors.length?`<section class="panel my-artist-panel" id="myArtistPanel">
        <div class="panel-head"><div><p class="eyebrow">My Artist</p><h2>내 배우 프로필</h2></div><span class="count">신청 ${myActors.length}명</span></div>
        <p class="panel-note">배우 등록 신청 상태와 공개 프로필을 관리할 수 있습니다. 승인된 배우의 일반 정보 수정은 즉시 반영되고, 이름·사진 변경은 관리자 재검토 후 공개됩니다.</p>
        ${myActors.map(a=>{const st=actorStatus(a);return `<div class="my-artist-block"><div class="list-item my-artist-item"><div class="list-main"><img class="thumb actor-thumb" src="${esc(a.image)}" alt=""><div><h3>${esc(a.name)} ${studentBadgeHTML(a)} <span class="status-badge status-${st}">${statusLabel(st)}</span></h3><p>${esc(actorTypeLabel(a))}${studentInfoText(a)?` · ${esc(studentInfoText(a))}`:''} · ${esc(a.role||'')}${a.agency?` · ${esc(a.agency)}`:''}</p>${st==='rejected'?`<p class="reject-reason">반려 사유: ${esc(a.rejectionReason||'사유가 입력되지 않았습니다.')}</p>`:''}${st==='pending'?'<p>관리자 검토 후 배우 목록에 공개됩니다.</p>':''}</div></div><span class="list-actions">${st==='approved'?`<a class="btn btn-small btn-ghost" href="actors.html#${encodeURIComponent(a.id)}">공개 프로필 보기</a>`:''}<a class="btn btn-small btn-purple" href="edit-profile.html?id=${encodeURIComponent(a.id)}">${st==='approved'?'프로필 수정':st==='rejected'?'수정 후 다시 제출':'신청 내용 수정'}</a><button class="btn btn-small btn-danger" data-delete-actor="${esc(a.id)}">삭제</button></span></div>${donationAccountFormHTML(a)}</div>`}).join('')}
        <div class="my-account-row"><p>새 배우를 더 신청할 수 있어요.</p><a class="btn btn-ghost btn-small" href="register.html">＋ 배우 등록 신청하기</a></div>
      </section>`:''}

      ${donationPanelHTML()}

      <div class="my-layout">
        <div class="my-main-column">
          <section class="panel"><div class="panel-head"><h2>찜한 작품</h2><span class="count">${favShows.length}개</span></div>
            ${favShows.length?favShows.map(s=>`<div class="list-item"><div class="list-main">${s.poster?`<img class="thumb" src="${esc(s.poster)}" alt="">`:''}<div><h3>${esc(s.title)}</h3><p>${esc(s.venue||'')} · ${esc(s.date||'')}</p></div></div><button class="btn btn-small btn-ghost" data-open-show="${esc(s.id)}">보기</button></div>`).join(''):empty('♥','아직 찜한 작품이 없습니다.<br>마음에 드는 공연과 영화에 하트를 눌러보세요.','genres.html','작품 둘러보기')}
          </section>

          <section class="panel"><div class="panel-head"><h2>예매 내역</h2><span class="count">${res.length}건</span></div>
            ${res.length?res.map(r=>{const s=workById(r.showId);return `<div class="list-item"><div class="list-main">${s?.poster?`<img class="thumb" src="${esc(s.poster)}" alt="">`:''}<div><span class="badge">${esc(r.status)}</span><h3 style="margin-top:8px">${esc(s?.title||'공연')}</h3><p>${esc(r.date)} ${esc(r.time||'')} · ${esc(r.qty)}매 · ${esc(r.seat)}</p></div></div>${r.status!=='취소'?`<button class="btn btn-small btn-danger" data-cancel-res="${esc(r.id)}">예매 취소</button>`:''}</div>`}).join(''):empty('🎟','예매 내역이 없습니다.<br>예매를 완료하면 포인트가 적립됩니다.','index.html','공연 예매하기')}
          </section>

          <section class="panel"><div class="panel-head"><h2>관람 기록</h2><span class="count">${watchedRecords().length + res.filter(r=>r.status==='관람 완료').length}건</span></div>
            <p class="panel-note">봤던 공연과 영화를 등록하면 씬업 탑승권 카드로 남습니다.</p>
            <div class="ticket-ocr-box">
              <div class="ticket-ocr-copy">
                <strong>실물 티켓 사진으로 자동 등록</strong>
                <span>티켓 사진을 올리면 작품·날짜·공연장·좌석을 읽어 아래 폼을 채워드려요. 사진은 이 기기의 브라우저에서만 분석되고 서버로 전송되지 않습니다.</span>
              </div>
              <label class="btn btn-purple ticket-ocr-btn" for="ticketPhotoInput">🎟 티켓 사진 올리기</label>
              <input id="ticketPhotoInput" type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/heic,image/heif,image/avif" hidden>
              <img id="ticketPhotoPreview" class="ticket-photo-preview" alt="올린 티켓 사진 미리보기" hidden>
              <p id="ticketOcrStatus" class="ticket-ocr-status" role="status" aria-live="polite" hidden></p>
            </div>
            <form class="watched-form" id="watchedForm">
              <div class="watched-form-grid">
                <div class="form-field"><span>작품 검색</span>${workPickerHTML('watched', '관람 기록')}</div>
                <label class="form-field"><span>관람 날짜</span><input class="field" id="watchedDate" type="date" value="${new Date().toISOString().slice(0,10)}" required></label>
                <label class="form-field"><span>공연장 / 극장</span><input class="field" id="watchedVenue" type="text" maxlength="60" placeholder="예: 블루스퀘어 우리은행홀"></label>
              </div>
              <div class="watched-form-grid second">
                <label class="form-field"><span>좌석 (선택)</span><input class="field" id="watchedSeat" type="text" maxlength="40" placeholder="예: 1층 8열 12번"></label>
                <label class="form-field"><span>별점 (선택)</span><select class="field" id="watchedRating">
                  <option value="0">선택 안 함</option><option value="5">★★★★★</option><option value="4">★★★★☆</option>
                  <option value="3">★★★☆☆</option><option value="2">★★☆☆☆</option><option value="1">★☆☆☆☆</option></select></label>
                <label class="form-field"><span>한줄평 (선택)</span><input class="field" id="watchedComment" type="text" maxlength="100" placeholder="그날의 장면을 한 줄로 남겨보세요"></label>
                <button class="btn btn-purple" type="submit">관람 기록 등록</button>
              </div>
            </form>
            ${(() => {
              const tickets = [
                ...watchedRecords().map(r => ({...r, deletable:true})),
                ...res.filter(r=>r.status==='관람 완료').map(r => ({id:r.id, workId:r.showId, date:r.date, venue:workById(r.showId)?.venue || '', seat:r.seat, rating:0, comment:'예매 내역에서 관람 완료된 작품입니다.', deletable:false}))
              ].sort((a,b)=>String(b.date).localeCompare(String(a.date)));
              if (!tickets.length) return empty('🎟','아직 관람 기록이 없습니다.<br>봤던 작품을 등록해 탑승권으로 남겨보세요.','','');
              const selected = tickets.find(r => r.id === selectedStoryRecordId) || tickets[0];
              selectedStoryRecordId = selected.id;
              const picker = `<div class="story-picker">
                <div class="story-picker-head"><strong>인스타 스토리용 이미지</strong>
                  <span>티켓을 선택하면 그 티켓의 스토리 이미지를 저장·공유할 수 있어요.</span></div>
                <div class="story-picker-list" role="radiogroup" aria-label="스토리 이미지로 만들 티켓 선택">
                  ${tickets.map(r => { const w = workById(r.workId); return w ? `<button type="button" role="radio" aria-checked="${r.id === selected.id}" class="story-pick ${r.id === selected.id ? 'active' : ''}" data-story-pick="${esc(r.id)}">
                    ${w.poster ? `<img src="${esc(w.poster)}" alt="" loading="lazy">` : ''}
                    <span><strong>${esc(w.title)}</strong><small>${esc(r.date || '')}${r.seat ? ' · ' + esc(r.seat) : ''}</small></span>
                    <i aria-hidden="true">${r.id === selected.id ? '✓' : ''}</i></button>` : ''; }).join('')}
                </div>
                <div class="story-picker-actions">
                  <button type="button" class="btn btn-purple" id="storyDownloadBtn">선택한 티켓 이미지 저장</button>
                  <button type="button" class="btn btn-ghost" id="storyShareBtn">공유하기</button>
                </div>
              </div>`;
              return picker + `<div class="ticket-list">${tickets.map(r=>boardingTicketHTML(r, r.deletable)).join('')}</div>`;
            })()}
          </section>

          <section class="panel"><div class="panel-head"><h2>내가 남긴 후기</h2><span class="count">${revs.length}개</span></div>
            <p class="panel-note">후기를 작성하면 100P가 적립되고, 후기 3개마다 감사 쿠폰이 지급됩니다.</p>
            <form class="review-form" id="reviewForm">${workPickerHTML('review', '후기')}
            <textarea class="field" id="reviewText" placeholder="관람 후기를 남겨주세요" maxlength="1000" required></textarea>
            <div class="form-row"><select class="field" id="reviewSort"><option value="new">최신 순</option><option value="old">오래된 순</option><option value="name">가나다 순</option></select><button class="btn btn-purple" type="submit">후기 등록</button></div></form>
            <div id="reviewList"></div>
          </section>
        </div>

        <aside class="my-side-column">
          <section class="panel"><div class="panel-head"><h2>최애 배우</h2><span class="count">${favActors.length}명</span></div>
            ${favActors.length?favActors.map(a=>`<div class="list-item"><div class="list-main"><img class="thumb actor-thumb" src="${esc(a.image)}" alt=""><div><h3>${esc(a.name)} ${studentBadgeHTML(a)}</h3><p>${studentInfoText(a)?`${esc(studentInfoText(a))} · `:''}${esc(a.role)}</p></div></div><a class="btn btn-small btn-ghost" href="actors.html#${encodeURIComponent(a.id)}">보기</a></div>`).join(''):empty('★','아직 등록한 최애 배우가 없습니다.','actors.html','배우 둘러보기')}
          </section>

          <section class="panel wallet-panel"><div class="panel-head"><h2>포인트 · 쿠폰</h2><span class="count">쿠폰 ${activeCoupons.length}장</span></div>
            <div class="wallet-points"><span>보유 포인트</span><strong>${wallet.points.toLocaleString('ko-KR')}P</strong></div>
            <p class="panel-note">포인트와 쿠폰은 가입 시 지급되지 않습니다. 예매 완료와 후기 작성 같은 활동으로 모을 수 있습니다.</p>
            ${activeCoupons.length?`<div class="coupon-grid">${activeCoupons.map(c=>`<div class="coupon"><strong>${esc(c.title)}</strong><p>${esc(c.desc)}</p><button class="btn btn-small btn-purple" data-coupon-id="${esc(c.id)}">사용하기</button></div>`).join('')}</div>`
              :empty('🎟','아직 보유한 쿠폰이 없습니다.<br>예매와 후기 활동으로 쿠폰을 모아보세요.','index.html','공연 둘러보기')}
            <div class="my-account-row"><p>누적 구매금 <strong>${totalPurchase.toLocaleString('ko-KR')}원</strong></p></div>
          </section>

          <section class="panel" id="notificationPanel"><div class="panel-head"><h2>알림함</h2><span class="count">안 읽음 ${unreadNotificationCount()}개</span></div>
            ${myNotifications().length ? myNotifications().map(n=>`<div class="list-item notice-item ${isNotificationRead(n)?'read':'unread'} ${expandedNotificationId===n.id?'expanded':''}"><button type="button" class="notice-open" data-notification="${esc(n.id)}" aria-expanded="${expandedNotificationId===n.id}"><span class="notice-dot" aria-hidden="true"></span><span class="list-main"><h3>${esc(n.title)}</h3><p class="notice-body">${esc(n.body)}</p><p class="notice-date">${fmtDateTime(n.createdAt)}</p></span>${isNotificationRead(n)?'':'<span class="badge">새 알림</span>'}</button><button type="button" class="notif-delete-btn" data-notification-delete="${esc(n.id)}" aria-label="${esc(n.title)} 알림 지우기" title="지우기">×</button>${expandedNotificationId===n.id?notificationDetailHTML(n):''}</div>`).join('')
              : empty('🔔','아직 받은 알림이 없습니다.','index.html','공연 둘러보기')}
            ${myNotifications().length ? `<div class="notice-actions">${unreadNotificationCount() ? '<button class="btn btn-small btn-ghost" id="readAllNotificationsBtn" type="button">모두 읽음 처리</button>' : ''}<button class="btn btn-small btn-danger" id="deleteAllNotificationsBtn" type="button">전체 지우기</button></div>` : ''}
          </section>
        </aside>
      </div>
      </div>
    </div>`;
    bindShowCards(root);
    bindProducerPanel(root);
    bindActorClaimPanel(root);
    const showLoadKey = `${user.email}:${isAdminUser(user) ? 'admin' : 'mine'}`;
    if (showApplicationsLoadTriedFor !== showLoadKey) {
      showApplicationsLoadTriedFor = showLoadKey;
      loadShowApplicationsFromDb({admin:isAdminUser(user)}).then(changed => {
        if (changed && page === 'mypage') renderMypage();
      }).catch(() => {});
    }
    bindDonationAccountForms(root);
    bindDonationActions(root);
    loadDonationsForPage().then(changed => { if (changed && page === 'mypage') renderMypage(); }).catch(() => {});
    $$('[data-notification]', root).forEach(btn => btn.addEventListener('click', () => {
      markNotificationRead(btn.dataset.notification);
      expandedNotificationId = expandedNotificationId === btn.dataset.notification ? '' : btn.dataset.notification;
      renderMypage();
    }));
    $$('[data-notification-delete]', root).forEach(btn => btn.addEventListener('click', () => {
      deleteMyNotification(btn.dataset.notificationDelete); renderMypage();
    }));
    $('#readAllNotificationsBtn')?.addEventListener('click', () => {
      myNotifications().forEach(n => markNotificationRead(n.id)); renderMypage();
    });
    $('#deleteAllNotificationsBtn')?.addEventListener('click', () => {
      if (!confirm('받은 알림을 모두 지울까요?')) return;
      deleteAllMyNotifications(); renderMypage();
      toast('알림을 모두 지웠습니다.');
    });
    bindWorkPicker(root, 'watched', work => {
      const venueInput = $('#watchedVenue');
      if (venueInput && (!venueInput.value || venueInput.dataset.auto === '1')) {
        venueInput.value = work.isMovie ? '' : (work.venue || '');
        venueInput.dataset.auto = '1';
      }
    });
    bindWorkPicker(root, 'review');
    $('#watchedVenue')?.addEventListener('input', e => { e.target.dataset.auto = '0'; });
    bindTicketOcr(root);
    $('#watchedForm')?.addEventListener('submit', e => {
      e.preventDefault();
      if (e.target.dataset.submitting) return;
      const work = workById($('#watchedWork').value);
      if (!work) { toast('작품을 검색해서 목록에서 선택해주세요.'); $('#watchedWorkSearch')?.focus(); return; }
      e.target.dataset.submitting = '1';
      const list = watchedRecords();
      list.unshift({
        id:`watched-${Date.now().toString(36)}${Math.floor(Math.random()*1e4).toString(36)}`,
        workId:work.id,
        date:$('#watchedDate').value,
        venue:$('#watchedVenue').value.trim() || (work.isMovie ? '극장' : work.venue || ''),
        seat:$('#watchedSeat').value.trim(),
        rating:Number($('#watchedRating').value) || 0,
        comment:$('#watchedComment').value.trim(),
        createdAt:new Date().toISOString()
      });
      personalSet('watchedRecords', list);
      if (dbLoggedIn()) dbPush(DB.insertWatched(watchedToDb(list[0])).then(row => {
        if (row?.id) { list[0].dbId = row.id; personalSet('watchedRecords', list); }
      }));
      toast('관람 기록이 탑승권으로 등록되었습니다.');
      renderMypage();
    });
    $$('[data-delete-watched]',root).forEach(btn=>btn.addEventListener('click',e=>{
      e.stopPropagation();
      if (!confirm('이 관람 기록을 삭제할까요?')) return;
      const target = watchedRecords().find(r=>r.id===btn.dataset.deleteWatched);
      const dbId = target?.dbId || (isDbId(target?.id) ? target.id : '');
      if (dbLoggedIn() && dbId) dbPush(DB.deleteWatched(dbId));
      personalSet('watchedRecords', watchedRecords().filter(r=>r.id!==btn.dataset.deleteWatched));
      toast('관람 기록을 삭제했습니다.'); renderMypage();
    }));
    $$('[data-story-pick]',root).forEach(btn=>btn.addEventListener('click',e=>{
      e.stopPropagation();
      selectedStoryRecordId = btn.dataset.storyPick;
      $$('[data-story-pick]',root).forEach(b => {
        const on = b.dataset.storyPick === selectedStoryRecordId;
        b.classList.toggle('active', on);
        b.setAttribute('aria-checked', on ? 'true' : 'false');
        const mark = b.querySelector('i'); if (mark) mark.textContent = on ? '✓' : '';
      });
    }));
    const runStory = mode => {
      const record = storyRecordById(selectedStoryRecordId)
        || storyRecordById($('[data-story-pick]',root)?.dataset.storyPick);
      if (!record) { toast('먼저 티켓을 선택해주세요.'); return; }
      shareStoryImage(record, mode);
    };
    $('#storyDownloadBtn',root)?.addEventListener('click', () => runStory('download'));
    $('#storyShareBtn',root)?.addEventListener('click', () => runStory('share'));
    $$('[data-ticket-work]',root).forEach(card=>{
      card.addEventListener('click',()=>openShow(card.dataset.ticketWork));
      card.addEventListener('keydown',e=>{ if(e.key==='Enter' || e.key===' ') { e.preventDefault(); openShow(card.dataset.ticketWork); } });
    });
    $('#logoutBtn').addEventListener('click',confirmLogout);
    $('#mypageTasteBtn')?.addEventListener('click',()=>openTastePicker());
    $$('[data-delete-actor]',root).forEach(btn=>btn.addEventListener('click',()=>deleteCustomActor(btn.dataset.deleteActor)));
    $$('[data-coupon-id]',root).forEach(btn=>btn.addEventListener('click',()=>{
      const currentWallet = getWallet(user.email);
      const coupon = currentWallet.coupons.find(c => c.id === btn.dataset.couponId && !c.used);
      if (!coupon) return;
      coupon.used = true; coupon.usedAt = new Date().toISOString(); saveWallet(currentWallet, user.email);
      toast('쿠폰을 사용했습니다.'); renderMypage();
    }));
    $$('[data-cancel-res]',root).forEach(btn=>btn.addEventListener('click',()=>{
      const target = reservations().find(r=>r.id===btn.dataset.cancelRes);
      const dbId = target?.dbId || (isDbId(target?.id) ? target.id : '');
      if (dbLoggedIn() && dbId) dbPush(DB.deleteReservation(dbId));
      personalSet('reservations',reservations().filter(r=>r.id!==btn.dataset.cancelRes)); toast('예매가 취소되었습니다.'); renderMypage();
    }));
    const renderReviews = () => {
      const sort = $('#reviewSort').value; let list=[...reviews()];
      if(sort==='old') list.reverse();
      if(sort==='name') list.sort((a,b)=>(workById(a.showId)?.title||'').localeCompare(workById(b.showId)?.title||'','ko'));
      $('#reviewList').innerHTML = list.length ? list.map(r=>`<div class="list-item"><div><h3>${esc(workById(r.showId)?.title||'공연')}</h3><p>${esc(r.text)}</p><p>${esc(r.date)}</p></div><button class="btn btn-small btn-danger" data-delete-review="${esc(r.id)}">삭제</button></div>`).join('') : '<div class="empty-state"><span class="e-icon">✎</span><p>작성한 후기가 없습니다.</p></div>';
      $$('[data-delete-review]').forEach(btn=>btn.addEventListener('click',()=>{const target=reviews().find(r=>r.id===btn.dataset.deleteReview);const dbId=target?.dbId||(isDbId(target?.id)?target.id:'');if(dbLoggedIn()&&dbId)dbPush(DB.deleteReview(dbId));personalSet('reviews',reviews().filter(r=>r.id!==btn.dataset.deleteReview));renderReviews();toast('후기를 삭제했습니다.');}));
    };
    renderReviews(); $('#reviewSort').addEventListener('change',renderReviews);
    $('#reviewForm').addEventListener('submit',e=>{e.preventDefault();if(e.target.dataset.submitting)return;const reviewWork=workById($('#reviewWork').value);if(!reviewWork){toast('후기를 남길 작품을 검색해서 목록에서 선택해주세요.');$('#reviewWorkSearch')?.focus();return;}const reviewText=$('#reviewText').value.trim().slice(0,1000);if(!reviewText){toast('후기 내용을 입력해주세요.');return;}e.target.dataset.submitting='1';const list=reviews();const review={id:`rev-${Date.now()}`,showId:reviewWork.id,text:reviewText,date:new Date().toISOString().slice(0,10)};list.unshift(review);personalSet('reviews',list);if(dbLoggedIn())dbPush(DB.insertReview(reviewToDb(review)).then(row=>{if(row?.id){const current=reviews();const target=current.find(r=>r.id===review.id);if(target){target.dbId=row.id;personalSet('reviews',current);}}}));const rewardText=rewardReview(list.length);renderMypage();toast(`후기가 등록되었습니다.${rewardText}`);});
  }

  // ---------- 씬업 AI 검색 패널 (데이터 기반 매칭) ----------
  // 외부 AI 호출이 아니라 씬업에 등록된 작품·배우 데이터에서 조건을 파악해 찾아줍니다.
  const SCHOOL_ALIASES = {
    '동국대':'동국대학교','서울예대':'서울예술대학교','한예종':'한국예술종합학교','중앙대':'중앙대학교',
    '단국대':'단국대학교','명지대':'명지대학교','성균관대':'성균관대학교','한양대':'한양대학교',
    '경희대':'경희대학교','서울대':'서울대학교','연세대':'연세대학교','고려대':'고려대학교',
    '홍익대':'홍익대학교','추계예대':'추계예술대학교','계원예고':'계원예술고등학교','서울예고':'서울예술고등학교',
    '국민대':'국민대학교','세종대':'세종대학교','동덕여대':'동덕여자대학교','성신여대':'성신여자대학교',
    '이화여대':'이화여자대학교','숙명여대':'숙명여자대학교','건국대':'건국대학교','서경대':'서경대학교',
    '한세대':'한세대학교','백석예대':'백석예술대학교','청강대':'청강문화산업대학교','대진대':'대진대학교',
    '용인대':'용인대학교','경기대':'경기대학교','상명대':'상명대학교','한국외대':'한국외국어대학교'
  };
  function aiWorkCard(w, note) {
    return `<button type="button" class="ai-result-card" data-ai-work="${esc(w.id)}">
      ${w.poster ? `<img src="${esc(w.poster)}" alt="" loading="lazy">` : '<span class="ai-result-poster-fallback">✦</span>'}
      <span class="ai-result-main"><strong>${esc(w.title)}</strong>
      <small>${esc(w.type)} · ${esc(genreById(w.genre).name)} · ${esc(workStatusLabel(w))}</small>
      <small>${esc(w.venue || '')}${w.date ? ' · ' + esc(w.date) : (w.releaseDate ? ' · ' + esc(w.releaseDate) + ' 개봉' : '')}</small>
      ${note ? `<small class="ai-result-note">${esc(note)}</small>` : ''}</span></button>`;
  }
  function aiActorCard(a, note) {
    return `<button type="button" class="ai-result-card" data-ai-actor="${esc(a.id)}">
      <img class="ai-result-actor-img" src="${esc(a.image)}" alt="" loading="lazy">
      <span class="ai-result-main"><strong>${esc(a.name)} ${studentBadgeHTML(a)}</strong>
      <small>${esc(studentInfoText(a) || a.role || '')}</small>
      ${note ? `<small class="ai-result-note">${esc(note)}</small>` : ''}</span></button>`;
  }
  function aiAnswerCore(query) {
    const q = String(query || '').trim();
    const compact = q.replace(/\s+/g, '');
    const works = [...DATA.shows, ...MOVIES];
    const today = new Date(); today.setHours(0,0,0,0);
    const sortWorks = list => [...list].sort((a,b) =>
      (workStatus(a)==='ended') - (workStatus(b)==='ended') || (a.rank||99) - (b.rank||99));
    const reply = (text, cards) => ({text, cards: cards || []});

    // 날짜 질문: 크리스마스/내일/이번 주말/다음 주/N월 N일/N월
    let targetDate = null, dateLabel = '';
    const md = q.match(/(\d{1,2})\s*월\s*(\d{1,2})\s*일/)
      || q.match(/(\d{1,2})\s*[\/.]\s*(\d{1,2})(?!\d)/);
    const monthOnly = !md && q.match(/(\d{1,2})\s*월/);
    if (/크리스마스\s*이브|성탄\s*이브/.test(q)) { targetDate = new Date(today.getFullYear(), 11, 24); dateLabel = '크리스마스 이브(12월 24일)'; }
    else if (/크리스마스|성탄/.test(q)) { targetDate = new Date(today.getFullYear(), 11, 25); dateLabel = '크리스마스(12월 25일)'; }
    else if (/글피/.test(q)) { targetDate = new Date(today.getTime() + 3 * 86400000); dateLabel = '글피'; }
    else if (/모레/.test(q)) { targetDate = new Date(today.getTime() + 2 * 86400000); dateLabel = '모레'; }
    else if (/내일/.test(q)) { targetDate = new Date(today.getTime() + 86400000); dateLabel = '내일'; }
    else if (/오늘/.test(q)) { targetDate = today; dateLabel = '오늘'; }
    else if (/이번\s*주말|주말/.test(q)) {
      const d = new Date(today); const add = (6 - d.getDay() + 7) % 7; d.setDate(d.getDate() + add);
      targetDate = d; dateLabel = '이번 주말(토요일)';
    } else if (/다음\s*주/.test(q)) { targetDate = new Date(today.getTime() + 7*86400000); dateLabel = '다음 주'; }
    else if (md) {
      targetDate = new Date(today.getFullYear(), Number(md[1])-1, Number(md[2]));
      if (targetDate < today) targetDate.setFullYear(targetDate.getFullYear()+1);
      dateLabel = `${md[1]}월 ${md[2]}일`;
    }
    if (targetDate || monthOnly) {
      let inRange, opening;
      if (monthOnly) {
        const m = Number(monthOnly[1]);
        const year = m < today.getMonth()+1 ? today.getFullYear()+1 : today.getFullYear();
        const from = new Date(year, m-1, 1), to = new Date(year, m, 0);
        dateLabel = `${m}월`;
        inRange = works.filter(w => { const {start,end} = workDateRange(w);
          return w.isMovie ? (start && start >= from && start <= to) : (start && start <= to && (!end || end >= from)); });
        opening = works.filter(w => { const {start} = workDateRange(w); return start && start >= from && start <= to; });
      } else {
        inRange = works.filter(w => { const {start,end} = workDateRange(w);
          if (!start) return false;
          return w.isMovie ? (start <= targetDate && w.status !== '종영') : (start <= targetDate && (!end || end >= targetDate)); });
        opening = works.filter(w => { const {start} = workDateRange(w);
          return start && start > targetDate && start <= new Date(targetDate.getTime() + 30*86400000); });
      }
      const picked = sortWorks(inRange).slice(0,6);
      const soon = sortWorks(opening.filter(w => !picked.includes(w))).slice(0,3);
      if (!picked.length && !soon.length) {
        const nearest = sortWorks(works.filter(w => workStatus(w) !== 'ended')).slice(0,4);
        return reply(`${dateLabel}에 맞는 작품을 찾지 못했어요. 가장 가까운 시기에 볼 수 있는 작품을 보여드릴게요.`,
          nearest.map(w => aiWorkCard(w)));
      }
      return reply(`${dateLabel}에 볼 수 있는 작품이에요.${soon.length ? ' 그 무렵 개막·개봉하는 작품도 함께 보여드릴게요.' : ''}`,
        [...picked.map(w => aiWorkCard(w)), ...soon.map(w => aiWorkCard(w, '곧 개막·개봉'))]);
    }

    // 학교 출신 배우
    const schoolHit = Object.entries(SCHOOL_ALIASES).find(([alias]) => compact.includes(alias))
      || (() => { const m = q.match(/([가-힣]+(?:대학교|예술대학교|고등학교))/);
          return m ? [m[1], m[1]] : null; })();
    if (schoolHit && /출신|나온|졸업|학교|배우|찾아/.test(q)) {
      const [alias, full] = schoolHit;
      const list = allActors().filter(a =>
        (a.education || '').includes(full) || (a.school || '').includes(full) || (a.school || '').includes(alias));
      if (list.length) return reply(`${full} 출신 배우 ${list.length}명을 찾았어요.`,
        list.slice(0,8).map(a => aiActorCard(a, a.education || a.school || '')));
      return reply(`${full} 출신으로 등록된 배우가 아직 없어요. 다른 학교로 물어보거나, "대학생 배우 보여줘"처럼 찾아보세요.`, []);
    }

    // 소속사 배우
    const agencyMatch = q.match(/([가-힣A-Za-z0-9]+)\s*소속/);
    if (agencyMatch) {
      const key = agencyMatch[1];
      const list = allActors().filter(a => (a.agency || '').replace(/\s/g,'').includes(key));
      if (list.length) return reply(`${key} 소속 배우 ${list.length}명이에요.`,
        list.slice(0,8).map(a => aiActorCard(a, a.agency)));
    }

    // 데뷔 연도 배우
    const debutYear = q.match(/(\d{4})\s*년[^.]*데뷔/) || q.match(/데뷔[^.]*(\d{4})/);
    if (debutYear) {
      const list = allActors().filter(a => (a.debut || '').includes(debutYear[1]));
      if (list.length) return reply(`${debutYear[1]}년에 데뷔한 배우예요.`,
        list.slice(0,8).map(a => aiActorCard(a, a.debut)));
      return reply(`${debutYear[1]}년 데뷔로 등록된 배우가 없어요.`, []);
    }

    // 배우 이름 직접 언급
    const namedActor = allActors().find(a => a.name.length >= 2 && compact.includes(a.name.replace(/\s/g,'')));
    if (namedActor && !/추천/.test(q)) {
      const castWorks = works.filter(w => castingNames(w).includes(namedActor.name));
      const cards = [aiActorCard(namedActor, namedActor.education || namedActor.agency || ''),
        ...sortWorks(castWorks).slice(0,4).map(w => aiWorkCard(w, `${namedActor.name} 출연`))];
      return reply(`${namedActor.name} 배우예요.${castWorks.length ? ' 지금 씬업에 등록된 출연작도 함께 보여드릴게요.' : ''}`, cards);
    }

    // 대학생 배우
    if (/대학생/.test(q)) {
      const list = allActors().filter(isStudentActor);
      return reply(list.length ? `등록된 대학생 배우 ${list.length}명이에요.` :
        '아직 등록된 대학생 배우가 없어요. 배우 등록하기로 첫 대학생 배우를 등록해보세요.',
        list.slice(0,8).map(a => aiActorCard(a)));
    }

    // 인기 배우
    if (/인기\s*배우|유명한\s*배우/.test(q)) {
      return reply('씬업에서 많이 찾는 배우들이에요.', listedActors().slice(0,8).map(a => aiActorCard(a)));
    }

    // 작품 조건: 장르/유형/상태/연도/공연장/추천
    const genre = DATA.genres.find(g => q.includes(g.name) || (g.id==='history' && /시대|역사/.test(q)));
    const type = /뮤지컬/.test(q) ? '뮤지컬' : /연극/.test(q) ? '연극' : /영화/.test(q) ? '영화' : '';
    const status = /공연\s*중|상영\s*중|지금|현재|이번\s*달|볼만한|볼\s*만한/.test(q) ? 'current'
      : /예정|개막|개봉\s*예정|곧/.test(q) ? 'upcoming'
      : /종료|끝난|지난|과거|예전/.test(q) ? 'ended' : '';
    const yearMatch = q.match(/(20\d{2})\s*년/);
    const venueHit = [...new Set(DATA.shows.map(s => s.venue).filter(Boolean))]
      .find(v => compact.includes(v.split(' ')[0].replace(/\s/g,'')) && v.split(' ')[0].length >= 3);
    const wantsRecommend = /추천|볼만한|볼\s*만한|뭐\s*볼|골라/.test(q);

    if (genre || type || status || yearMatch || venueHit || wantsRecommend) {
      if (wantsRecommend && getUser() && !genre && !type && !yearMatch && !venueHit) {
        const recs = recommendWorks(6);
        if (recs.length) return reply('회원님의 취향을 분석해서 골랐어요.',
          recs.map(r => aiWorkCard(r.work, r.reason)));
      }
      let list = works.filter(w =>
        (!genre || w.genre === genre.id) &&
        (!type || w.type === type) &&
        (!status || workStatus(w) === status) &&
        (!yearMatch || workYear(w) === Number(yearMatch[1])) &&
        (!venueHit || (w.venue || '').startsWith(venueHit.split(' ')[0])));
      if (!status && !yearMatch) list = list.filter(w => workStatus(w) !== 'ended');
      list = sortWorks(list);
      if (list.length) {
        const cond = [yearMatch ? yearMatch[1]+'년' : '', genre ? genre.name : '', type,
          status==='current' ? '공연·상영 중' : status==='upcoming' ? '예정' : status==='ended' ? '종료된' : '',
          venueHit ? venueHit : ''].filter(Boolean).join(' ');
        return reply(`${cond ? cond + ' 작품' : '추천 작품'} ${list.length}개를 찾았어요.`,
          list.slice(0,8).map(w => aiWorkCard(w)));
      }
      return reply('조건에 맞는 작품이 없어요. 연도나 장르를 바꿔서 물어보세요. 예: "2024년 뮤지컬", "로맨스 추천해줘"', []);
    }

    // 일반 키워드 검색
    const keyword = q.replace(/찾아줘|보여줘|알려줘|검색|배우|작품|공연/g, '').trim();
    if (keyword) {
      const actorHits = allActors().filter(a =>
        [a.name, a.agency, a.education, a.school, ...(a.works||[]).map(w=>w[1])].join(' ').includes(keyword));
      const workHits = works.filter(w =>
        [w.title, w.venue, genreById(w.genre).name, ...(w.cast||[])].join(' ').includes(keyword));
      if (actorHits.length || workHits.length) {
        return reply(`"${keyword}" 검색 결과예요.`,
          [...actorHits.slice(0,4).map(a => aiActorCard(a)),
           ...sortWorks(workHits).slice(0,6).map(w => aiWorkCard(w))]);
      }
    }
    return reply('잘 찾지 못했어요. 이렇게 물어보세요: "로맨스 뮤지컬 추천해줘", "동국대 출신 배우", "이번 주말 공연", "2024년 작품", "대학생 배우 보여줘"', []);
  }
  // ---------- AI 자연어 이해 확장 (인사·동의어·감정·후속 질문·오타) ----------
  let aiContext = { workIds: [], actorIds: [], genre: '', type: '', shown: [], cond: {}, pendingCards: [], turns: 0 };
  const AI_GENRE_SYNONYMS = [
    [/사랑\s*이야기|연애|설레|달달|로맨틱|커플|데이트/, '로맨스'],
    [/무서운|무섭|오싹|귀신|호러|소름/, '공포'],
    [/웃긴|웃기|재밌는|재미있는|코믹|유쾌|신나/, '코미디'],
    [/긴장|반전|미스터리|추리|스릴/, '스릴러'],
    [/마법|동화|환상|신비/, '판타지'],
    [/옛날|조선|역사|시대극|고전/, '시대/역사'],
    [/울고|울컥|감동|눈물|슬픈|슬퍼|인생|잔잔|차분|조용한|편안한/, '드라마']
  ];
  const aiNorm = q => String(q || '').toLowerCase().replace(/[?!.,~…·'"“”‘’()]/g, ' ')
    .replace(/로멘스|로맨쓰|로멘쓰/g, '로맨스').replace(/코메디|코미디이/g, '코미디')
    .replace(/뮤지칼|뮤지컬이이/g, '뮤지컬').replace(/스릴라/g, '스릴러')
    .replace(/판타쥐|판타지이/g, '판타지').replace(/추천해조|추천해죠|추천좀|추천점/g, '추천해줘')
    .replace(/잼있|재밋/g, '재밌').replace(/보구\s*싶/g, '보고 싶').replace(/볼거/g, '볼 거').replace(/뭐없/g, '뭐 없')
    .replace(/\s+/g, ' ').trim();
  function aiEditDistance(a, b) {
    const dp = Array.from({length: a.length + 1}, (_, i) => [i, ...Array(b.length).fill(0)]);
    for (let j = 1; j <= b.length; j++) dp[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
      dp[i][j] = Math.min(dp[i-1][j] + 1, dp[i][j-1] + 1, dp[i-1][j-1] + (a[i-1] === b[j-1] ? 0 : 1));
    return dp[a.length][b.length];
  }
  function aiFuzzyFind(query) {
    const compact = query.replace(/\s/g, '');
    if (compact.length < 2) return null;
    const tokens = aiNorm(query).split(' ').filter(t => t.length >= 2
      && !/추천|보여|찾아|알려|배우|작품|공연|뮤지컬|연극|영화|해줘|주세요|있어|뭐|좀/.test(t));
    const candidates = [
      ...allActors().map(a => ({kind: 'actor', item: a, name: a.name.replace(/\s/g, '')})),
      ...[...DATA.shows, ...MOVIES].map(w => ({kind: 'work', item: w, name: w.title.replace(/\s/g, '')}))
    ];
    let best = null;
    for (const c of candidates) {
      if (c.name.length < 2) continue;
      if (compact.includes(c.name)) return c;
      // 부분 일치: 이름의 앞 2글자 이상이 질문에 들어 있으면 후보
      for (let len = Math.min(c.name.length, 4); len >= 2; len--) {
        if (compact.includes(c.name.slice(0, len))) {
          if (!best || len > best.len) best = {...c, len};
          break;
        }
      }
      // 오타 허용: 토큰과 이름의 편집 거리 1
      for (const t of tokens) {
        const tc = t.replace(/(은|는|이|가|을|를|의|도|요)$/, '');
        if (tc.length >= 3 && Math.abs(tc.length - c.name.length) <= 1
            && aiEditDistance(tc, c.name) <= 1) return c;
      }
    }
    return best && best.len >= 2 ? best : null;
  }
  function aiReasonNote(work) {
    const status = workStatusLabel(work);
    if (work.rank && work.rank <= 10) return `지금 ${work.rank}위 · ${status}`;
    if (work.recent) return `최근 화제작 · ${status}`;
    return status;
  }
  function aiPopularCards(excludeIds, limit) {
    return [...DATA.shows, ...MOVIES]
      .filter(w => workStatus(w) !== 'ended' && !excludeIds.includes(w.id))
      .sort((a, b) => (a.rank || 99) - (b.rank || 99))
      .slice(0, limit).map(w => aiWorkCard(w, aiReasonNote(w)));
  }
  function aiRecordContext(result, query) {
    const html = (result.cards || []).join('');
    const nextWorkIds = [...html.matchAll(/data-ai-work="([^"]+)"/g)].map(m => m[1]);
    const nextActorIds = [...html.matchAll(/data-ai-actor="([^"]+)"/g)].map(m => m[1]);
    // 단일 카드 답변(가격 확인 등)이 원래 목록 맥락을 지우지 않게, 목록과 초점을 따로 둡니다.
    if (nextWorkIds.length) {
      const isSubset = nextWorkIds.every(id => (aiContext.workIds || []).includes(id));
      if (!isSubset || nextWorkIds.length >= (aiContext.workIds || []).length) aiContext.workIds = nextWorkIds;
      aiContext.focusWorkId = nextWorkIds[0];
    }
    if (nextActorIds.length) {
      const isSubset = nextActorIds.every(id => (aiContext.actorIds || []).includes(id));
      if (!isSubset || nextActorIds.length >= (aiContext.actorIds || []).length) aiContext.actorIds = nextActorIds;
      aiContext.focusActorId = nextActorIds[0];
    }
    aiContext.shown = [...new Set([...aiContext.shown, ...aiContext.workIds])];
    const genre = DATA.genres.find(g => query.includes(g.name));
    if (genre) aiContext.genre = genre.id;
    const type = /뮤지컬/.test(query) ? '뮤지컬' : /연극/.test(query) ? '연극' : /영화/.test(query) ? '영화' : '';
    if (type) aiContext.type = type;
    if (result.cond) aiContext.cond = result.cond;
    return result;
  }
  // ---------- AI 강화: 복합 조건 · 비교/순위 · 배우 심화 · 맥락 수정 · 추천 고도화 ----------
  // 외부 LLM 호출 없이 씬업 데이터(작품·캐스팅·가격·평점·기간·취향 행동)를 조합해 답합니다.
  const AI_ENGLISH_GENRES = [
    [/\bromance\b|romantic/, '로맨스'], [/\bcomedy\b|funny/, '코미디'],
    [/\bdrama\b/, '드라마'], [/\bhorror\b|scary/, '공포'],
    [/\bthriller\b|mystery/, '스릴러'], [/\bfantasy\b/, '판타지'],
    [/\bhistory\b|historical/, '시대/역사']
  ];
  const AI_REGIONS = ['서울','부산','대구','인천','광주','대전','울산','세종','제주','성남','수원','고양','경기'];
  function aiAllWorks() { return [...DATA.shows, ...MOVIES]; }
  function aiMinPrice(work) {
    const extra = SHOW_INFO[work.id] || {};
    const prices = (extra.prices && extra.prices.length) ? extra.prices.map(p => Number(p.price)).filter(Boolean)
      : (work.price ? [Number(work.price)] : []);
    return prices.length ? Math.min(...prices) : 0;
  }
  function aiWorkRating(work) {
    const extra = SHOW_INFO[work.id] || {};
    if (Number(extra.rating)) return Number(extra.rating);
    if (!work.isMovie && Number(work.rating)) return Number(work.rating);
    return 0;
  }
  function aiDurationDays(work) {
    const {start, end} = workDateRange(work);
    if (!start || !end) return 0;
    return Math.round((end - start) / 86400000) + 1;
  }
  function aiWorkRegion(work) {
    if (work.isMovie) return '';
    const venue = String(work.venue || '');
    if (venue.includes('세종문화회관')) return '서울';
    const hit = AI_REGIONS.find(r => venue.includes(r));
    if (hit) return hit;
    // 씬업 등록 공연장은 대부분 서울 소재입니다. 부산·성남 등 지역명이 있는 경우만 위에서 잡힙니다.
    return venue ? '서울' : '';
  }
  function aiRuntimeMinutes(work) {
    const m = String(work.runtime || '').match(/(\d+)\s*분/);
    return m ? Number(m[1]) : 0;
  }
  function aiGradeAge(work) {
    const grade = String(work.grade || '');
    if (/전체/.test(grade)) return 0;
    const m = grade.match(/(\d+)\s*세/);
    return m ? Number(m[1]) : 99;
  }
  function aiFindActorInQuery(compact) {
    const actors = allActors().filter(a => a.name && a.name.length >= 2
      && compact.includes(a.name.replace(/\s/g, '')));
    actors.sort((a, b) => b.name.length - a.name.length);
    if (actors.length) return actors[0];
    // 배우 DB에 없어도 캐스팅에 있는 이름은 찾습니다.
    const castNames = [...new Set(aiAllWorks().flatMap(w => castingNames(w)))]
      .filter(name => name.length >= 2 && compact.includes(name.replace(/\s/g, '')))
      .sort((a, b) => b.length - a.length);
    return castNames.length ? {name: castNames[0], castOnly: true} : null;
  }
  function aiFindWorksInQuery(compact) {
    const hits = aiAllWorks()
      .filter(w => w.title && w.title.replace(/\s/g, '').length >= 2
        && compact.includes(w.title.replace(/\s/g, '')))
      .map(w => {
        const title = w.title.replace(/\s/g, '');
        return {w, title, start: compact.indexOf(title), end: compact.indexOf(title) + title.length};
      })
      .sort((a, b) => b.title.length - a.title.length || a.start - b.start);
    const picked = [];
    for (const hit of hits) {
      if (picked.some(x => x.title === hit.title || (hit.start < x.end && x.start < hit.end))) continue;
      picked.push(hit);
    }
    return picked.sort((a, b) => a.start - b.start).map(x => x.w);
  }
  function aiParseDateCondition(q, raw) {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const slash = String(raw || q).match(/(\d{1,2})\s*[\/.]\s*(\d{1,2})(?!\d)/);
    if (slash && Number(slash[1]) >= 1 && Number(slash[1]) <= 12 && Number(slash[2]) >= 1 && Number(slash[2]) <= 31) {
      const d = new Date(today.getFullYear(), Number(slash[1]) - 1, Number(slash[2]));
      if (d < today) d.setFullYear(d.getFullYear() + 1);
      return {date: d, dateLabel: `${Number(slash[1])}월 ${Number(slash[2])}일`};
    }
    const md = q.match(/(\d{1,2})\s*월\s*(\d{1,2})\s*일/);
    if (/크리스마스\s*이브|성탄\s*이브|이브/.test(q) && /크리스마스|성탄|이브/.test(q) && /크리스마스|성탄/.test(q)) return {date: new Date(today.getFullYear(), 11, 24), dateLabel: '크리스마스 이브(12월 24일)'};
    if (/christmas eve/.test(q)) return {date: new Date(today.getFullYear(), 11, 24), dateLabel: '크리스마스 이브(12월 24일)'};
    if (/크리스마스|성탄|christmas/.test(q)) return {date: new Date(today.getFullYear(), 11, 25), dateLabel: '크리스마스(12월 25일)'};
    const weekday = q.match(/(이번\s*주|다음\s*주)?\s*(일|월|화|수|목|금|토)요일/);
    if (weekday && /공연|뮤지컬|연극|영화|추천|볼|데이트|예매/.test(q)) {
      const target = '일월화수목금토'.indexOf(weekday[2]);
      let add = (target - today.getDay() + 7) % 7;
      if (/다음\s*주/.test(weekday[1] || '')) add += add === 0 ? 7 : 7;
      const d = new Date(today); d.setDate(d.getDate() + add);
      return {date: d, dateLabel: `${weekday[1] ? weekday[1].replace(/\s/g, '') + ' ' : ''}${weekday[2]}요일`};
    }
    if (/글피/.test(q)) return {date: new Date(today.getTime() + 3 * 86400000), dateLabel: '글피'};
    if (/모레/.test(q)) return {date: new Date(today.getTime() + 2 * 86400000), dateLabel: '모레'};
    if (/연말/.test(q)) return {date: new Date(today.getFullYear(), 11, 31), dateLabel: '연말(12월 31일)'};
    if (/내일|tomorrow/.test(q)) return {date: new Date(today.getTime() + 86400000), dateLabel: '내일'};
    if (/오늘|today|tonight/.test(q)) return {date: today, dateLabel: '오늘'};
    if (/이번\s*주말|주말|this weekend|weekend/.test(q)) {
      const d = new Date(today);
      const add = d.getDay() === 0 ? 0 : (6 - d.getDay() + 7) % 7;
      d.setDate(d.getDate() + add);
      return {date: d, dateLabel: d.getDay() === 0 ? '이번 주말(일요일)' : '이번 주말(토요일)'};
    }
    if (/다음\s*주/.test(q)) return {date: new Date(today.getTime() + 7 * 86400000), dateLabel: '다음 주'};
    if (/이번\s*달/.test(q)) return {month: today.getMonth() + 1, year: today.getFullYear(), dateLabel: '이번 달'};
    if (/다음\s*달/.test(q)) {
      const d = new Date(today.getFullYear(), today.getMonth() + 1, 1);
      return {month: d.getMonth() + 1, year: d.getFullYear(), dateLabel: '다음 달'};
    }
    if (md) {
      const d = new Date(today.getFullYear(), Number(md[1]) - 1, Number(md[2]));
      if (d < today) d.setFullYear(d.getFullYear() + 1);
      return {date: d, dateLabel: `${md[1]}월 ${md[2]}일`};
    }
    const monthOnly = q.match(/(\d{1,2})\s*월/);
    if (monthOnly) {
      const m = Number(monthOnly[1]);
      return {month: m, year: m < today.getMonth() + 1 ? today.getFullYear() + 1 : today.getFullYear(), dateLabel: `${m}월`};
    }
    return null;
  }
  function aiParseConditions(raw, q) {
    const compact = q.replace(/\s/g, '');
    const cond = {};
    // 부정 조건: "공포는 싫어", "로맨스 빼고 코미디", "뮤지컬 말고 연극"
    const negAfter = name => new RegExp(`${name}(?:은|는|이|가)?\\s*(?:싫|빼고|제외|말고|아닌|안\\s*볼|안\\s*봐)`).test(q);
    const excludedGenres = DATA.genres.filter(g => negAfter(g.name.split('/')[0]) || negAfter(g.name));
    if (excludedGenres.length) cond.avoidGenres = excludedGenres.map(g => g.id);
    const excludedTypes = ['뮤지컬', '연극', '영화'].filter(t => negAfter(t));
    if (excludedTypes.length) cond.avoidTypes = excludedTypes;
    const genreByName = DATA.genres.find(g => !excludedGenres.includes(g)
      && (q.includes(g.name) || (g.id === 'history' && /시대|역사/.test(q) && !negAfter('시대') && !negAfter('역사'))));
    const english = AI_ENGLISH_GENRES.find(([re]) => re.test(q));
    const synonym = AI_GENRE_SYNONYMS.find(([re]) => re.test(q));
    const genreName = genreByName?.name || english?.[1] || synonym?.[1] || '';
    if (genreName) cond.genre = DATA.genres.find(g => g.name === genreName)?.id || '';
    if (/뮤지컬|musical/.test(q) && !excludedTypes.includes('뮤지컬')) cond.type = '뮤지컬';
    else if (/연극|play\b/.test(q) && !excludedTypes.includes('연극')) cond.type = '연극';
    else if (/영화|movie|film/.test(q) && !excludedTypes.includes('영화')) cond.type = '영화';
    // "뮤지컬 말고 연극"처럼 부정한 유형 뒤에 오는 유형이 진짜 원하는 유형입니다.
    const typeAfterNeg = q.match(/(?:뮤지컬|연극|영화)\s*말고\s*(뮤지컬|연극|영화)/);
    if (typeAfterNeg) cond.type = typeAfterNeg[1];
    const genreAfterNeg = DATA.genres.find(g => new RegExp(`말고\\s*${g.name.split('/')[0]}`).test(q));
    if (genreAfterNeg && !excludedGenres.includes(genreAfterNeg)) cond.genre = genreAfterNeg.id;
    if ((cond.avoidGenres || cond.avoidTypes) && !cond.genre && !cond.type) {
      cond.status = 'current'; cond.sort = 'rank';
    }
    else if (/오페라|opera/.test(q)) cond.type = '오페라';
    if (/공연\s*중|상영\s*중|지금|현재|볼만한|볼\s*만한|핫한|뜨는/.test(q)) cond.status = 'current';
    else if (/예정|개막|개봉\s*예정|곧/.test(q)) cond.status = 'upcoming';
    else if (/종료|끝난|지난|과거|예전/.test(q)) cond.status = 'ended';
    const yearMatch = q.match(/(20\d{2})\s*년/);
    if (yearMatch && !/데뷔/.test(q)) cond.year = Number(yearMatch[1]);
    const dateCond = aiParseDateCondition(q, raw);
    if (dateCond) Object.assign(cond, dateCond);
    // 가격: "5만원 이하", "10만 원 아래", "80,000원 이하", "5만 이하", "저렴하게"
    const priceRange = q.match(/(\d+(?:\.\d+)?)\s*만\s*원?\s*(?:에서|부터|~|-)\s*(\d+(?:\.\d+)?)\s*만\s*원?\s*(?:사이|까지|이하|안쪽)?/)
      || q.match(/(\d+(?:\.\d+)?)\s*[~\-]\s*(\d+(?:\.\d+)?)\s*만\s*원/);
    if (priceRange) {
      cond.priceMin = Math.round(Math.min(Number(priceRange[1]), Number(priceRange[2])) * 10000);
      cond.priceMax = Math.round(Math.max(Number(priceRange[1]), Number(priceRange[2])) * 10000);
    }
    const manMax = !priceRange && q.match(/(\d+(?:\.\d+)?)\s*만\s*원?\s*(이하|아래|미만|까지|넘지|안쪽)/);
    const wonMax = q.match(/([\d,]{4,})\s*원\s*(이하|아래|미만|까지)/);
    const manMin = q.match(/(\d+(?:\.\d+)?)\s*만\s*원?\s*(이상|넘는|초과)/);
    const korMan = !manMax && q.match(/(십|구|팔|칠|육|오|사|삼|이|일)?\s*만\s*원\s*(이하|아래|미만|까지|안쪽)/);
    if (korMan) cond.priceMax = ({십:10,구:9,팔:8,칠:7,육:6,오:5,사:4,삼:3,이:2,일:1}[korMan[1]] || 1) * 10000;
    if (manMax) cond.priceMax = Math.round(Number(manMax[1]) * 10000);
    else if (wonMax) cond.priceMax = Number(wonMax[1].replace(/,/g, ''));
    if (manMin && !priceRange) cond.priceMin = Math.round(Number(manMin[1]) * 10000);
    if (!cond.priceMax && /저렴|싸게|싼\s*공연|가성비/.test(q)) { cond.priceMax = 80000; cond.priceLabel = '저렴한 편(최저가 8만원 이하)'; }
    const ratingMatch = q.match(/(?:평점|별점)\s*(\d(?:\.\d)?)\s*(?:점\s*)?(이상|넘는|높은)/);
    if (ratingMatch) cond.ratingMin = Number(ratingMatch[1]);
    if (/평점\s*(높은|좋은)|별점\s*(높은|좋은)|작품성/.test(q)) cond.sort = 'rating';
    else if (/인기\s*(순|있는|많은)|핫한|뜨는|화제/.test(q)) cond.sort = 'rank';
    else if (/최신|새로운|신작/.test(q)) cond.sort = 'newest';
    else if (/가격\s*(낮은|싼)|싼\s*순|저렴한\s*순/.test(q)) cond.sort = 'priceAsc';
    else if (/비싼\s*순|가격\s*높은/.test(q)) cond.sort = 'priceDesc';
    const enRegion = [['부산', /\bbusan\b/], ['서울', /\bseoul\b/], ['대구', /\bdaegu\b/],
      ['인천', /\bincheon\b/], ['광주', /\bgwangju\b/], ['대전', /\bdaejeon\b/], ['제주', /\bjeju\b/]]
      .find(([, re]) => re.test(q));
    if (enRegion) cond.region = enRegion[0];
    const region = AI_REGIONS.find(r => compact.includes(r + '에서') || compact.includes(r + '공연') || compact.includes(r + '쪽') || new RegExp(`(^|\\s)${r}(\\s|$|에서|쪽|공연)`).test(q));
    if (region) cond.region = region;
    if (enRegion && !region) cond.region = enRegion[0];
    const venueHit = [...new Set(DATA.shows.map(s => s.venue).filter(Boolean))]
      .find(v => { const head = v.split(' ')[0].replace(/\s/g, ''); return head.length >= 3 && compact.includes(head); });
    if (venueHit) cond.venue = venueHit;
    const actor = aiFindActorInQuery(compact);
    if (actor) cond.actorName = actor.name;
    if (/짧은|짧게|가볍게/.test(q)) cond.runtimeMax = 110;
    const hourRuntime = q.match(/(\d)\s*시간\s*(\d{1,2})?\s*분?\s*(안\s*넘는|넘지\s*않는|넘는|이상|초과|이하|미만|이내|안쪽|보다\s*짧은|짜리)?/);
    const minRuntime = q.match(/(\d{2,3})\s*분\s*(안\s*넘는|넘지\s*않는|넘는|이상|초과|이하|미만|이내|안쪽|보다\s*짧은)/);
    if (/한\s*시간\s*반\s*(이내|이하|안쪽|안\s*넘)/.test(q)) cond.runtimeMax = 90;
    else if (hourRuntime && hourRuntime[3]) {
      const mins = Number(hourRuntime[1]) * 60 + Number(hourRuntime[2] || 0);
      if (/^(넘는|이상|초과)$/.test(hourRuntime[3].trim())) cond.runtimeMin = mins; else cond.runtimeMax = mins;
    } else if (minRuntime) {
      if (/^(넘는|이상|초과)$/.test(minRuntime[2].trim())) cond.runtimeMin = Number(minRuntime[1]);
      else cond.runtimeMax = Number(minRuntime[1]);
    }
    if (/인터미션\s*(없는|없이|없고)|쉬는\s*시간\s*없는/.test(q)) cond.noIntermission = true;
    const areaHit = [['강남', /강남/], ['홍대', /홍대|상수|합정/], ['대학로', /대학로|혜화/],
      ['잠실', /잠실/], ['서초', /서초|예술의전당/], ['용산', /용산|한남/],
      ['광화문', /광화문/], ['종로', /종로/], ['신촌', /신촌/], ['건대', /건대/]]
      .find(([, re]) => re.test(q));
    if (areaHit && /공연|뮤지컬|연극|볼|추천|에서|쪽/.test(q)) cond.area = areaHit[0];
    if (/아이랑|아이와|가족|전체\s*관람|어린이/.test(q)) cond.gradeMax = 8;
    if (/초등학생|초등\s*아이/.test(q)) { cond.gradeMax = 12; cond.subGenre = cond.subGenre || 'family'; }
    else if (/중학생/.test(q)) cond.gradeMax = 15;
    else if (/고등학생/.test(q)) cond.gradeMax = 19;
    else if (/유치원|미취학|아기랑|아기와/.test(q)) cond.gradeMax = 0;
    if (/부모님|어른|효도/.test(q)) { cond.gradeMax = 12; if (!cond.genre) cond.genre = 'drama'; }
    if (/입문|처음|초보/.test(q)) { cond.beginner = true; cond.status = cond.status || 'current'; cond.sort = cond.sort || 'rank'; }
    if (/데이트|커플|연인/.test(q) && !cond.genre) cond.genre = 'romance';
    // 세분 장르 질문: "가족 뮤지컬", "창작 뮤지컬", "소극장 연극", "미스터리" 등
    const SUB_KEYWORDS = [
      [/가족|어린이|아이랑|아이와|키즈/, 'family'], [/힐링|위로|편안한|따뜻한|잔잔|차분|조용한/, 'healing'],
      [/미스터리|추리/, 'mystery'], [/\bsf\b|공상과학|우주|미래/, 'sf'],
      [/액션/, 'action'], [/범죄|누아르/, 'crime'], [/고전|원작/, 'classic'],
      [/현대극|현대\s*이야기|지금\s*이야기/, 'modern'],
      [/음악|콘서트|주크박스|록\s*뮤지컬|재즈/, 'music'],
      [/대극장|웅장한|스케일\s*큰|화려한|화려/, 'large'], [/소극장|대학로/, 'small'],
      [/창작/, 'original'], [/라이선스|내한|해외\s*작품/, 'licensed'],
      [/애니메이션|애니/, 'animation'], [/실화|인물|전기/, 'biography'],
      [/청춘|성장/, 'youth'], [/고딕/, 'gothic'], [/블랙\s*코미디/, 'blackcomedy'],
      [/다큐/, 'documentary'], [/대서사|스펙터클|블록버스터/, 'epic'],
      [/크리스마스\s*분위기|시즌\s*공연|연말\s*분위기/, 'seasonal']
    ];
    const subHit = SUB_KEYWORDS.find(([re]) => re.test(q));
    if (subHit) cond.subGenre = subHit[1];
    // 상황 기반 추천: 누구와, 어떤 날에 보는지
    const SITUATIONS = [
      [/여자\s*친구|남자\s*친구|여친|남친|데이트|커플|연인|썸/, 'date'],
      [/부모님|엄마|아빠|어머니|아버지|효도/, 'parents'],
      [/가족|아이랑|아이와|조카|동생이랑/, 'family'],
      [/친구랑|친구와|친구들/, 'friends'],
      [/혼자|나\s*혼자|솔로/, 'solo'],
      [/기념일|생일|100일|결혼\s*기념/, 'anniversary'],
      [/첫\s*공연|처음\s*보는|입문|초보/, 'beginner']
    ];
    const sitHit = SITUATIONS.find(([re]) => re.test(q));
    if (sitHit) {
      cond.situation = sitHit[1];
      if (cond.situation === 'date' || cond.situation === 'anniversary') {
        if (!cond.genre) cond.genre = 'romance';
        cond.avoidGenres = ['horror'];
      } else if (cond.situation === 'parents') {
        if (!cond.genre) cond.genre = 'drama';
        cond.gradeMax = Math.min(cond.gradeMax ?? 99, 12);
      } else if (cond.situation === 'family') {
        cond.subGenre = cond.subGenre || 'family';
        cond.gradeMax = Math.min(cond.gradeMax ?? 99, 8);
      } else if (cond.situation === 'friends') {
        if (!cond.genre) cond.genre = 'comedy';
      } else if (cond.situation === 'beginner') {
        cond.beginner = true; cond.status = cond.status || 'current'; cond.sort = cond.sort || 'rank';
      }
      if (!cond.status && !cond.year && !cond.date && !cond.month) cond.status = 'current';
    }
    return cond;
  }
  function aiConditionParts(cond) {
    const parts = [];
    if (cond.dateLabel) parts.push(cond.dateLabel);
    if (cond.year && !cond.month) parts.push(`${cond.year}년`);
    if (cond.region) parts.push(`${cond.region} 지역`);
    if (cond.venue) parts.push(cond.venue);
    if (cond.situation) parts.push({date:'데이트', parents:'부모님과 함께', family:'가족과 함께',
      friends:'친구와 함께', solo:'혼자 보기', anniversary:'기념일', beginner:'입문'}[cond.situation]);
    if (cond.genre) parts.push(genreById(cond.genre).name);
    if (cond.subGenre && subGenreById(cond.subGenre)) parts.push(subGenreById(cond.subGenre).name);
    if (cond.type) parts.push(cond.type);
    if (cond.actorName) parts.push(`${cond.actorName} 출연`);
    if (cond.priceLabel) parts.push(cond.priceLabel);
    else if (cond.priceMax) parts.push(`최저가 ${money(cond.priceMax)} 이하`);
    if (cond.priceMin) parts.push(`최저가 ${money(cond.priceMin)} 이상`);
    if (cond.ratingMin) parts.push(`평점 ${cond.ratingMin} 이상`);
    if (cond.runtimeMax) parts.push(`${cond.runtimeMax}분 이하`);
    if (cond.runtimeMin) parts.push(`${cond.runtimeMin}분 이상`);
    if (cond.noIntermission) parts.push('인터미션 없음');
    if (cond.area) parts.push(`${cond.area} 쪽`);
    if (cond.avoidGenres) parts.push(`${cond.avoidGenres.map(id => genreById(id).name).join('·')} 제외`);
    if (cond.avoidTypes) parts.push(`${cond.avoidTypes.join('·')} 제외`);
    if (cond.gradeMax !== undefined) parts.push(cond.gradeMax === 0 ? '전체 관람' : `${cond.gradeMax}세 이하 관람 가능`);
    if (cond.status) parts.push({current: '공연·상영 중', upcoming: '예정', ended: '종료'}[cond.status]);
    if (cond.sort) parts.push({rating: '평점 높은 순', rank: '인기순', newest: '최신순', priceAsc: '가격 낮은 순', priceDesc: '가격 높은 순'}[cond.sort]);
    if (cond.beginner) parts.push('입문 추천');
    return parts;
  }
  function aiWorkMatchesDate(work, cond) {
    const {start, end} = workDateRange(work);
    if (!start) return false;
    if (cond.month) {
      const from = new Date(cond.year, cond.month - 1, 1), to = new Date(cond.year, cond.month, 0);
      return work.isMovie ? (start >= from && start <= to) : (start <= to && (!end || end >= from));
    }
    if (cond.date) {
      return work.isMovie ? (start <= cond.date && work.status !== '종영')
        : (start <= cond.date && (!end || end >= cond.date));
    }
    return true;
  }
  function aiFilterWorks(cond, pool) {
    return (pool || aiAllWorks()).filter(work => {
      if (cond.genre && work.genre !== cond.genre) return false;
      if (cond.avoidGenres && cond.avoidGenres.includes(work.genre)) return false;
      if (cond.avoidTypes && cond.avoidTypes.includes(work.type)) return false;
      if (cond.noIntermission && (SHOW_INFO[work.id] || {}).intermission !== '없음') return false;
      if (cond.area) {
        const addr = `${(SHOW_INFO[work.id] || {}).venueAddress || ''} ${work.venue || ''}`;
        const areaKeys = {강남: ['강남구'], 홍대: ['마포구'], 대학로: ['대학로', '동숭'],
          잠실: ['송파구'], 서초: ['서초구', '예술의전당'], 용산: ['용산구', '한남'],
          광화문: ['세종대로', '광화문'], 종로: ['종로구'], 신촌: ['서대문구', '신촌'], 건대: ['광진구', '건대']}[cond.area] || [cond.area];
        if (!areaKeys.some(k => addr.includes(k))) return false;
      }
      if (cond.subGenre && !workHasSubGenre(work, cond.subGenre)) return false;
      if (cond.type === '오페라') return false; // 씬업 작품 DB에는 오페라 공연이 따로 없습니다.
      if (cond.type && work.type !== cond.type) return false;
      if (cond.status && workStatus(work) !== cond.status) return false;
      if (cond.year && workYear(work) !== cond.year) return false;
      if ((cond.date || cond.month) && !aiWorkMatchesDate(work, cond)) return false;
      if (cond.region && aiWorkRegion(work) !== cond.region) return false;
      if (cond.venue && !(work.venue || '').startsWith(cond.venue.split(' ')[0])) return false;
      if (cond.actorName && !castingNames(work).includes(cond.actorName)) return false;
      const price = aiMinPrice(work);
      if (cond.priceMax && (!price || price > cond.priceMax)) return false;
      if (cond.priceMin) {
        const seatPrices = ((SHOW_INFO[work.id] || {}).prices || []).map(x => Number(x.price)).filter(Boolean);
        const maxPrice = seatPrices.length ? Math.max(...seatPrices) : price;
        if (!maxPrice || maxPrice < cond.priceMin) return false;
      }
      if (cond.ratingMin && aiWorkRating(work) < cond.ratingMin) return false;
      if (cond.runtimeMax && (!aiRuntimeMinutes(work) || aiRuntimeMinutes(work) > cond.runtimeMax)) return false;
      if (cond.runtimeMin && aiRuntimeMinutes(work) < cond.runtimeMin) return false;
      if (cond.gradeMax !== undefined && aiGradeAge(work) > cond.gradeMax) return false;
      return true;
    });
  }
  function aiSortWorks(list, cond) {
    const profile = getUser() && hasTasteSignal(tasteProfile()) ? tasteProfile() : null;
    return [...list].sort((a, b) => {
      if (cond.sort === 'rating') return aiWorkRating(b) - aiWorkRating(a) || (a.rank || 99) - (b.rank || 99);
      if (cond.sort === 'newest') return (workDateRange(b).start || 0) - (workDateRange(a).start || 0);
      if (cond.sort === 'priceAsc') return (aiMinPrice(a) || Infinity) - (aiMinPrice(b) || Infinity);
      if (cond.sort === 'priceDesc') return aiMinPrice(b) - aiMinPrice(a);
      const endedDiff = (workStatus(a) === 'ended') - (workStatus(b) === 'ended');
      if (endedDiff) return endedDiff;
      if (profile) {
        const diff = matchPercent(b, profile) - matchPercent(a, profile);
        if (Math.abs(diff) >= 8) return diff;
      }
      return (a.rank || 99) - (b.rank || 99);
    });
  }
  function aiWorkReasonFor(work, cond) {
    const bits = [];
    if (cond.actorName && castingNames(work).includes(cond.actorName)) bits.push(`${cond.actorName} 출연`);
    if (cond.genre && work.genre === cond.genre) bits.push(`${genreById(work.genre).name} 장르`);
    if (cond.subGenre && workHasSubGenre(work, cond.subGenre)) bits.push(subGenreById(cond.subGenre).name);
    if (cond.situation === 'date' && work.genre === 'romance') bits.push('데이트 분위기에 잘 맞아요');
    if (cond.situation === 'parents' && aiGradeAge(work) <= 12) bits.push('부모님과 보기 편한 등급');
    if (cond.situation === 'family' && workHasSubGenre(work, 'family')) bits.push('온 가족이 함께 보기 좋아요');
    if (cond.dateLabel && aiWorkMatchesDate(work, cond)) bits.push(`${cond.dateLabel} 관람 가능`);
    const price = aiMinPrice(work);
    if (price) bits.push(`최저 ${money(price)}`);
    const rating = aiWorkRating(work);
    if (rating) bits.push(`평점 ${rating.toFixed(1)}`);
    if (work.rank && work.rank <= 10) bits.push(`인기 ${work.rank}위`);
    if (cond.region && aiWorkRegion(work) === cond.region) bits.push(`${cond.region} 공연`);
    if (!bits.length) bits.push(aiReasonNote(work));
    return bits.slice(0, 3).join(' · ');
  }
  function aiFollowChips(cond, kind) {
    if (kind === 'actor') return ['같이 출연한 배우 보여줘', '같은 학교 출신 배우', '이번 주말 공연', '내 취향 추천해줘'];
    if (kind === 'compare') return ['더 싼 거 보여줘', '이번 주말 공연', '내 취향 추천해줘'];
    const chips = [];
    if (!cond.priceMax) chips.push('더 싼 거 보여줘');
    if (cond.type !== '연극') chips.push('뮤지컬 말고 연극으로');
    if (!cond.dateLabel) chips.push('이번 주말에 볼 수 있는 거');
    chips.push('다른 장르도 보여줘', '내 취향 추천해줘');
    return [...new Set(chips)].slice(0, 4);
  }
  function aiCompositeAnswer(raw, q, cond, intro) {
    if (cond.type === '오페라') {
      return {text: '씬업 작품 목록에는 오페라 공연이 따로 등록되어 있지 않아요. 배우 프로필의 오페라 작품은 배우 이름으로 물어보면 찾아드릴게요. 대신 지금 볼 수 있는 인기 공연을 보여드릴게요.',
        cards: aiPopularCards([], 4), chips: ['인기 배우 보여줘', '이번 주말 공연', '내 취향 추천해줘']};
    }
    let list = aiSortWorks(aiFilterWorks(cond), cond);
    const parts = aiConditionParts(cond);
    if (!list.length) {
      // 조건을 하나씩 풀어 가장 가까운 대안을 제시합니다.
      const relaxKeys = ['priceMax', 'priceMin', 'date', 'month', 'region', 'area', 'ratingMin', 'runtimeMax', 'runtimeMin', 'noIntermission', 'gradeMax', 'venue', 'year', 'status', 'subGenre', 'genre'];
      for (const key of relaxKeys) {
        if (cond[key] === undefined) continue;
        const relaxed = {...cond}; delete relaxed[key];
        if (key === 'date' || key === 'month') { delete relaxed.date; delete relaxed.month; delete relaxed.dateLabel; }
          const altPool = aiFilterWorks(relaxed);
        const alt = (key === 'priceMax'
            ? [...altPool].sort((a, b) => (aiMinPrice(a) || Infinity) - (aiMinPrice(b) || Infinity))
            : key === 'runtimeMax'
              ? [...altPool].sort((a, b) => (aiRuntimeMinutes(a) || Infinity) - (aiRuntimeMinutes(b) || Infinity))
              : aiSortWorks(altPool, relaxed));
        if (alt.length) {
          const relaxNote = (key === 'area' || key === 'region')
            ? `${cond.area || cond.region} 쪽 공연장으로 등록된 작품은 찾지 못했어요. 다른 지역 작품 중 지금 볼 수 있는 걸 보여드릴게요.`
            : `${parts.join(' + ')} 조건을 모두 만족하는 작품은 없어요. 조건 하나를 풀어서 가장 가까운 작품을 보여드릴게요.`;
          return {text: relaxNote,
            cards: alt.slice(0, 6).map(w => aiWorkCard(w, aiWorkReasonFor(w, relaxed))),
            chips: aiFollowChips(cond, 'work'), cond};
        }
      }
      return {text: `${parts.join(' + ')} 조건에 맞는 작품을 찾지 못했어요. 대신 지금 인기 작품을 보여드릴게요.`,
        cards: aiPopularCards([], 4), chips: aiFollowChips(cond, 'work'), cond};
    }
    const profile = getUser() ? tasteProfile() : null;
    const tasteNote = profile && hasTasteSignal(profile)
      ? ' 회원님 취향과 맞는 순서로 정렬했어요.' : '';
    return {text: `${intro || `${parts.join(' + ')} 조건으로 ${list.length}개를 찾았어요.`}${tasteNote}`,
      cards: list.slice(0, 8).map(w => aiWorkCard(w, aiWorkReasonFor(w, cond))),
      chips: aiFollowChips(cond, 'work'), cond};
  }
  function aiCompareAnswer(raw, q) {
    const compact = q.replace(/\s/g, '');
    const works = aiFindWorksInQuery(compact);
    const wantsCompare = /비교|중에|중\s*뭐|중\s*어느|차이|vs|대결|뭐가\s*더|어느\s*게|어떤\s*게|뭐\s*볼까|뭐가\s*나아|골라줘/.test(q);
    if (works.length >= 2 && !wantsCompare
        && /어디서|장소|공연장|언제까지|기간|얼마|가격|러닝타임|캐스팅|누가\s*나와|등급|평점|할인/.test(q)) {
      const [a, b] = works.slice(0, 2);
      const line = w => {
        const extra = SHOW_INFO[w.id] || {};
        if (/어디서|장소|공연장/.test(q)) return w.venue ? `${w.venue}${extra.venueAddress ? ` (${extra.venueAddress})` : ''}` : '공연장 정보 없음';
        if (/언제까지|기간/.test(q)) return w.date || w.releaseDate || '기간 정보 없음';
        if (/얼마|가격/.test(q)) return aiMinPrice(w) ? `최저 ${money(aiMinPrice(w))}` : '가격 정보 없음';
        if (/러닝타임/.test(q)) return w.runtime || '러닝타임 정보 없음';
        if (/캐스팅|누가\s*나와/.test(q)) return castingNames(w).slice(0, 5).join(', ') || '캐스팅 정보 없음';
        if (/할인/.test(q)) return extra.discounts && extra.discounts.length ? extra.discounts.join(' · ') : '등록된 할인 없음';
        if (/등급/.test(q)) return w.grade || '등급 정보 없음';
        return aiWorkRating(w) ? `평점 ${aiWorkRating(w).toFixed(1)}` : '평점 정보 없음';
      };
      return {text: `두 작품을 나란히 놓아봤어요.\n· ${a.title}: ${line(a)}\n· ${b.title}: ${line(b)}`,
        cards: [a, b].map(w => aiWorkCard(w, line(w))), chips: aiFollowChips({}, 'compare')};
    }
    if (works.length >= 2 && wantsCompare) {
      const [a, b] = works.slice(0, 2);
      const metric = /가격|비싸|싸|저렴/.test(q) ? 'price' : /평점|별점|작품성/.test(q) ? 'rating'
        : /러닝타임|길어|짧아|긴\s*거|짧은\s*거/.test(q) ? 'runtime'
        : /기간|오래/.test(q) ? 'duration' : /캐스팅|배우/.test(q) ? 'cast' : 'rank';
      const value = w => metric === 'price' ? aiMinPrice(w) : metric === 'rating' ? aiWorkRating(w)
        : metric === 'runtime' ? aiRuntimeMinutes(w)
        : metric === 'duration' ? aiDurationDays(w) : metric === 'cast' ? castingNames(w).length : (w.rank || 99);
      const lowerWins = metric === 'rank' || (metric === 'price' && !/비싸/.test(q)) || /짧/.test(q);
      const better = lowerWins
        ? (value(a) <= value(b) ? a : b) : (value(a) >= value(b) ? a : b);
      const describe = w => {
        const bits = [];
        if (w.rank) bits.push(`인기 ${w.rank}위`);
        if (aiWorkRating(w)) bits.push(`평점 ${aiWorkRating(w).toFixed(1)}`);
        if (aiMinPrice(w)) bits.push(`최저 ${money(aiMinPrice(w))}`);
        if (aiDurationDays(w)) bits.push(`공연 기간 ${aiDurationDays(w)}일`);
        if (w.runtime) bits.push(`러닝타임 ${w.runtime}`);
        bits.push(`캐스팅 ${castingNames(w).length}명`);
        return bits.join(' · ');
      };
      const metricLabel = {price: /비싸/.test(q) ? '가격이 더 높은 쪽' : '가격이 더 낮은 쪽', rating: '평점이 더 높은 쪽', runtime: /짧/.test(q) ? '러닝타임이 더 짧은 쪽' : '러닝타임이 더 긴 쪽', duration: '공연 기간이 더 긴 쪽', cast: '캐스팅이 더 많은 쪽', rank: '인기 순위가 더 높은 쪽'}[metric];
      return {text: `${metricLabel}은 '${better.title}'이에요.\n· ${a.title}: ${describe(a)}\n· ${b.title}: ${describe(b)}`,
        cards: [a, b].map(w => aiWorkCard(w, describe(w))), chips: aiFollowChips({}, 'compare')};
    }
    // 최상급 질문
    if (/가장|제일|최고|최저|평점.*(낮은|높은)|러닝타임.*(긴|짧은)|짧게\s*하는/.test(q)) {
      const current = DATA.shows.filter(w => workStatus(w) !== 'ended');
      let pool = current, label = '', score = null, note = null;
      if (/비싼/.test(q)) { label = '가장 비싼 공연'; score = w => aiMinPrice(w); note = w => `최저 ${money(aiMinPrice(w))}`; }
      else if (/싼|저렴/.test(q)) { label = '가장 저렴한 공연'; score = w => -(aiMinPrice(w) || Infinity); note = w => `최저 ${money(aiMinPrice(w))}`; }
      else if (/평점|별점|작품성/.test(q) && /낮/.test(q)) { label = '평점이 가장 낮은 공연'; score = w => aiWorkRating(w) ? -aiWorkRating(w) : 0; note = w => `평점 ${aiWorkRating(w).toFixed(1)}`; }
      else if (/평점|별점|작품성/.test(q)) { label = '평점이 가장 높은 공연'; score = w => aiWorkRating(w); note = w => `평점 ${aiWorkRating(w).toFixed(1)}`; }
      else if (/러닝타임.*짧|가장\s*짧은|제일\s*짧은/.test(q)) { label = '러닝타임이 가장 짧은 공연'; score = w => aiRuntimeMinutes(w) ? -aiRuntimeMinutes(w) : 0; note = w => w.runtime; }
      else if (/러닝타임.*긴|가장\s*긴|제일\s*긴/.test(q)) { label = '러닝타임이 가장 긴 공연'; score = w => aiRuntimeMinutes(w); note = w => w.runtime; }
      else if (/짧게\s*하는|기간.*짧/.test(q)) { pool = DATA.shows.filter(w => workStatus(w) === 'current'); label = '공연 기간이 가장 짧은 작품'; score = w => aiDurationDays(w) ? -aiDurationDays(w) : 0; note = w => `${aiDurationDays(w)}일 공연`; }
      else if (/오래|긴\s*기간|기간/.test(q)) { pool = DATA.shows; label = '공연 기간이 가장 긴 작품'; score = w => aiDurationDays(w); note = w => `${aiDurationDays(w)}일 공연`; }
      else if (/캐스팅|배우.*많/.test(q)) { label = '캐스팅 배우가 가장 많은 작품'; score = w => castingNames(w).length; note = w => `캐스팅 ${castingNames(w).length}명`; }
      else if (/인기|화제|핫/.test(q)) { label = '지금 가장 인기 있는 공연'; score = w => -(w.rank || 99); note = w => `인기 ${w.rank}위`; }
      if (score) {
        const ranked = pool.filter(w => score(w) > -Infinity && score(w) !== 0)
          .sort((a, b) => score(b) - score(a)).slice(0, 3);
        if (ranked.length) return {text: `${label}은 '${ranked[0].title}'이에요. (${note(ranked[0])})`,
          cards: ranked.map(w => aiWorkCard(w, note(w))), chips: aiFollowChips({}, 'compare')};
      }
    }
    return null;
  }
  function aiActorDeepAnswer(raw, q) {
    const compact = q.replace(/\s/g, '');
    // 최근 활동 많은 배우
    if (/최근.*활동.*많|요즘.*활발|활동.*많은\s*배우/.test(q)) {
      const thisYear = new Date().getFullYear();
      const ranked = allActors().map(a => {
        const recent = (a.works || []).filter(w => Number(w[0]) >= thisYear - 4).length;
        const current = aiAllWorks().filter(w => workStatus(w) !== 'ended' && castingNames(w).includes(a.name)).length;
        return {a, recent, current, score: recent * 2 + current * 3};
      }).filter(x => x.score > 0).sort((x, y) => y.score - x.score).slice(0, 8);
      if (ranked.length) return {text: '최근 대표작과 현재 출연작을 합쳐 활동이 많은 배우를 골랐어요.',
        cards: ranked.map(({a, recent, current}) => aiActorCard(a, `최근 대표작 ${recent}편 · 출연 중 ${current}편`)),
        chips: aiFollowChips({}, 'actor')};
    }
    const actor = aiFindActorInQuery(compact);
    // 같은 학교 출신 (배우 이름이 있을 때)
    if (actor && !actor.castOnly && /같은\s*학교|동문/.test(q)) {
      const schoolText = `${actor.education || ''} ${actor.school || ''}`;
      const school = Object.values(SCHOOL_ALIASES).find(full => schoolText.includes(full))
        || (schoolText.match(/([가-힣]+(?:대학교|예술대학교|고등학교))/) || [])[1];
      if (school) {
        const list = allActors().filter(a => a.name !== actor.name
          && (`${a.education || ''} ${a.school || ''}`).includes(school));
        return {text: list.length ? `${actor.name} 배우와 같은 ${school} 출신 배우 ${list.length}명이에요.` : `${school} 출신으로 등록된 다른 배우가 아직 없어요.`,
          cards: list.slice(0, 8).map(a => aiActorCard(a, a.education || a.school || '')),
          chips: aiFollowChips({}, 'actor')};
      }
      return {text: `${actor.name} 배우의 학교 정보가 등록되어 있지 않아 같은 학교 출신을 찾기 어려워요.`, cards: [aiActorCard(actor)], chips: aiFollowChips({}, 'actor')};
    }
    // 같이 출연한 배우
    if (actor && /같이\s*출연|함께\s*출연|공동\s*출연|같이\s*나온|함께\s*나온/.test(q)) {
      const together = {};
      aiAllWorks().filter(w => castingNames(w).includes(actor.name)).forEach(w => {
        castingNames(w).filter(name => name !== actor.name).forEach(name => {
          if (!together[name]) together[name] = [];
          together[name].push(w.title);
        });
      });
      const ranked = Object.entries(together).sort((a, b) => b[1].length - a[1].length).slice(0, 8);
      if (ranked.length) return {text: `${actor.name} 배우와 씬업 등록 작품에서 함께 출연한 배우들이에요.`,
        cards: ranked.map(([name, titles]) => {
          const found = allActors().find(a => a.name === name);
          const note = `${titles.slice(0, 2).join(' · ')} 함께 출연`;
          return found ? aiActorCard(found, note)
            : `<button type="button" class="ai-result-card" data-ai-cast="${esc(name)}"><span class="ai-result-poster-fallback">${esc(name.slice(0, 1))}</span><span class="ai-result-main"><strong>${esc(name)}</strong><small>${esc(note)}</small></span></button>`;
        }), chips: aiFollowChips({}, 'actor')};
      return {text: `${actor.name} 배우와 함께 출연한 배우 정보가 아직 없어요.`, cards: [], chips: aiFollowChips({}, 'actor')};
    }
    // 필모그래피 / 카테고리별 작품
    if (actor && !actor.castOnly && /필모그래피|작품\s*목록|뭐\s*나왔|출연작|작품들|뮤지컬\s*작품|연극\s*작품|영화\s*작품|드라마\s*작품|시리즈\s*작품|오페라\s*작품/.test(q)) {
      const grouped = actorWorksByCategory(actor);
      const category = ['뮤지컬', '연극', '오페라', '영화', '시리즈'].find(c => q.includes(c))
        || (/드라마/.test(q) ? '시리즈' : '');
      const summary = WORK_CATEGORIES.filter(c => grouped[c].length)
        .map(c => `${c} ${grouped[c].length}편`).join(' · ');
      if (category) {
        const list = grouped[category] || [];
        const titles = list.slice(0, 8).map(w => `${w.year} ${w.title}${w.part ? ` (${w.part})` : ''}`).join('\n· ');
        return {text: `${actor.name} 배우의 ${category} 작품은 ${list.length}편이에요.${list.length ? `\n· ${titles}` : ''}`,
          cards: [aiActorCard(actor, summary)], chips: aiFollowChips({}, 'actor')};
      }
      const current = aiAllWorks().filter(w => castingNames(w).includes(actor.name))
        .sort((a, b) => (a.rank || 99) - (b.rank || 99)).slice(0, 4);
      return {text: `${actor.name} 배우 필모그래피예요. ${summary || '등록된 대표작이 없어요.'}`,
        cards: [aiActorCard(actor, summary), ...current.map(w => aiWorkCard(w, `${actor.name} 출연`))],
        chips: aiFollowChips({}, 'actor')};
    }
    return null;
  }
  // ---------- AI 캐스팅 추천 (제작사 관점 배우 찾기) ----------
  // 나이·성별·키/체형·분야·학교·경력·이미지 조건을 배우 데이터와 대조합니다.
  // 거주 지역은 등록 데이터에 없어 추정하지 않습니다. 출생지가 확인될 때만 근거로 표시합니다.
  const AI_CASTING_MOODS = [
    {label:'청순한 이미지', query:/청순|순수한|맑은|청아한/, desc:['청순','순수','맑은','청아','소녀','소년'], genres:['romance','drama'], subs:['healing','youth']},
    {label:'카리스마 있는 이미지', query:/카리스마|강렬한|압도적인|존재감/, desc:['카리스마','강렬','압도','존재감','폭발'], genres:['thriller','drama','history'], subs:['gothic','epic']},
    {label:'코믹한 이미지', query:/코믹|웃긴|유쾌한|개그/, desc:['코믹','유쾌','웃음','개그','능청'], genres:['comedy'], subs:['blackcomedy']},
    {label:'따뜻한 이미지', query:/따뜻한|포근한|힐링/, desc:['따뜻','포근','위로','다정'], genres:['drama','romance'], subs:['healing','family']},
    {label:'도시적인 이미지', query:/도시적|세련된|시크한|냉철한/, desc:['도시','세련','시크','냉철','차가운'], genres:['thriller','drama'], subs:['modern','crime']},
    {label:'발랄한 이미지', query:/귀여운|발랄한|밝은|사랑스러운/, desc:['귀여','발랄','밝은','사랑스'], genres:['comedy','romance'], subs:['youth']},
    {label:'우아한 이미지', query:/우아한|고급스러운|품격/, desc:['우아','품격','고전적'], genres:['history','drama'], subs:['classic']},
    {label:'매혹적인 이미지', query:/섹시한|매혹적인|치명적인/, desc:['섹시','매혹','치명'], genres:['romance','thriller'], subs:['gothic']},
    {label:'신비로운 이미지', query:/신비로운|몽환적인/, desc:['신비','몽환'], genres:['fantasy','thriller'], subs:['gothic']},
    {label:'중후한 이미지', query:/중후한|무게감|연륜/, desc:['중후','무게','연륜','깊이'], genres:['drama','history'], subs:['classic','biography']},
    {label:'청춘 이미지', query:/소년|소녀|청춘|성장/, desc:['소년','소녀','청춘','성장'], genres:['romance','drama'], subs:['youth']},
    {label:'악역 이미지', query:/악역|빌런/, desc:['악역','빌런'], genres:['thriller'], subs:['crime']},
    {label:'액션 이미지', query:/액션|무술/, desc:['액션','무술'], genres:['thriller'], subs:['action']},
    {label:'가창력', query:/가창|성량|노래\s*잘|보컬/, desc:['성량','가창','보컬','노래'], genres:['romance','drama'], subs:['music']},
    {label:'춤·무용', query:/춤|무용|발레/, desc:['춤','무용','발레'], genres:['romance','fantasy'], subs:['music']}
  ];
  const AI_CASTING_REGIONS = [
    ['경기도',/경기도|경기\s*(?:지역|쪽|출신|에\s*살|사는|거주)/], ['서울특별시',/서울(?:특별시|시|지역|쪽|출신|에\s*살|사는|거주)/],
    ['부산광역시',/부산(?:광역시|지역|쪽|출신|에\s*살|사는|거주)/], ['인천광역시',/인천(?:광역시|지역|쪽|출신|에\s*살|사는|거주)/],
    ['대구광역시',/대구(?:광역시|지역|쪽|출신|에\s*살|사는|거주)/], ['광주광역시',/광주(?:광역시|지역|쪽|출신|에\s*살|사는|거주)/],
    ['대전광역시',/대전(?:광역시|지역|쪽|출신|에\s*살|사는|거주)/], ['울산광역시',/울산(?:광역시|지역|쪽|출신|에\s*살|사는|거주)/],
    ['세종특별자치시',/세종(?:특별자치시|시|지역|쪽|출신|에\s*살|사는|거주)/], ['강원특별자치도',/강원(?:특별자치도|도|지역|쪽|출신|에\s*살|사는|거주)/],
    ['충청북도',/충청북도|충북/], ['충청남도',/충청남도|충남/], ['전북특별자치도',/전북(?:특별자치도|지역|쪽|출신|에\s*살|사는|거주)/],
    ['전라남도',/전라남도|전남/], ['경상북도',/경상북도|경북/], ['경상남도',/경상남도|경남/],
    ['제주특별자치도',/제주(?:특별자치도|도|지역|쪽|출신|에\s*살|사는|거주)/]
  ];
  function aiActorAge(actor) {
    const text = String(actor.birthdate || actor.birth || '');
    const m = text.match(/(\d{4})(?:년|-)\s*(\d{1,2})?(?:월|-)?\s*(\d{1,2})?/);
    if (!m) return null;
    const now = new Date();
    let age = now.getFullYear() - Number(m[1]);
    if (m[2] && m[3] && (now.getMonth() + 1 < Number(m[2])
      || (now.getMonth() + 1 === Number(m[2]) && now.getDate() < Number(m[3])))) age -= 1;
    return age >= 0 && age < 120 ? age : null;
  }
  function aiActorHeight(actor) {
    const m = String(actor.body || '').match(/(\d{3}(?:\.\d+)?)\s*cm/i);
    return m ? Number(m[1]) : null;
  }
  function aiActorWeight(actor) {
    const m = String(actor.body || '').match(/(\d{2,3}(?:\.\d+)?)\s*kg/i);
    return m ? Number(m[1]) : null;
  }
  function aiActorBirthplace(actor) {
    const birth = String(actor.birth || '');
    const parts = birth.split(/[·,()]/).map(s => s.trim()).filter(Boolean);
    return parts.find(p => /(?:특별시|광역시|특별자치시|특별자치도|경기도|강원도|충청북도|충청남도|전라북도|전라남도|경상북도|경상남도|제주도)/.test(p)) || '';
  }
  function aiActorResidence(actor) {
    return String(actor.residence || actor.activityRegion || actor.baseRegion || actor.region || '').trim();
  }
  function aiCastingAnswer(raw, q) {
    if (/캐스팅.*(뜻|뭐|의미)/.test(q)) return null;
    const compact = q.replace(/\s/g, '');
    const genderText = q.replace(/여자\s*친구|남자\s*친구|여친|남친/g, '');
    const castingIntent = /캐스팅|제작사|섭외|오디션|배역|역에\s*어울|역할에\s*어울|주인공\s*역|후보/.test(q);
    const actorSearch = /배우/.test(q) && /추천|찾아|찾고|골라|어울|있어|있을까|보여줘|알려줘/.test(q);
    const similarMatch = q.match(/(.+?)(?:와|과|랑|이랑)?\s*비슷한\s*(?:느낌의\s*)?배우/);
    const similarActor = similarMatch ? aiFindActorInQuery(compact) : null;

    const cond = {};
    if (/여배우|여자\s*배우|여성\s*배우|여자\s*(?:뮤지컬|연극|영화|드라마)\s*배우|여주인공|여주/.test(genderText)) cond.gender = 'female';
    else if (/남배우|남자\s*배우|남성\s*배우|남자\s*(?:뮤지컬|연극|영화|드라마)\s*배우|남주인공|남주/.test(genderText)) cond.gender = 'male';

    const decade = q.match(/(\d)0대\s*(초반|중반|후반)?/);
    const exactAge = q.match(/(\d{1,2})\s*(?:세|살)(?:\s*(?:정도|쯤|배우|남자|여자))?/);
    if (decade) {
      const base = Number(decade[1]) * 10;
      cond.ageLabel = `${base}대${decade[2] ? ' ' + decade[2] : ''}`;
      cond.ageMin = decade[2] === '중반' ? base + 4 : decade[2] === '후반' ? base + 7 : base;
      cond.ageMax = decade[2] === '초반' ? base + 3 : decade[2] === '중반' ? base + 6 : base + 9;
    } else if (exactAge && Number(exactAge[1]) >= 5 && Number(exactAge[1]) <= 90) {
      cond.ageLabel = `${exactAge[1]}세쯤`;
      cond.ageMin = Number(exactAge[1]) - 2;
      cond.ageMax = Number(exactAge[1]) + 2;
    } else if (/아역|어린이\s*배우/.test(q)) { cond.ageLabel = '아역'; cond.ageMin = 5; cond.ageMax = 13; }
    else if (/청소년\s*배우|고등학생\s*배우/.test(q)) { cond.ageLabel = '청소년'; cond.ageMin = 14; cond.ageMax = 19; }
    else if (/청년\s*배우|젊은\s*배우/.test(q)) { cond.ageLabel = '청년'; cond.ageMin = 19; cond.ageMax = 34; }
    else if (/중년\s*배우/.test(q)) { cond.ageLabel = '중년'; cond.ageMin = 40; cond.ageMax = 59; }
    else if (/노년|시니어|어르신\s*배우/.test(q)) { cond.ageLabel = '노년'; cond.ageMin = 60; cond.ageMax = 99; }

    const heightExact = q.match(/키\s*(?:가\s*)?(\d{3})\s*(?:cm)?\s*(이상|넘는|초과|이하|미만|정도|쯤)?/);
    if (heightExact) {
      const h = Number(heightExact[1]);
      cond.heightLabel = `키 ${h}cm${heightExact[2] || '쯤'}`;
      if (/이상|넘는|초과/.test(heightExact[2] || '')) cond.heightMin = h;
      else if (/이하|미만/.test(heightExact[2] || '')) cond.heightMax = h;
      else { cond.heightMin = h - 3; cond.heightMax = h + 3; }
    } else if (/키\s*(?:가\s*)?(?:큰|크고)|장신/.test(q)) {
      cond.heightMin = cond.gender === 'female' ? 168 : cond.gender === 'male' ? 180 : 175;
      cond.heightLabel = '키 큰 편';
    } else if (/키\s*(?:가\s*)?(?:작은|작고)|단신/.test(q)) {
      cond.heightMax = cond.gender === 'female' ? 160 : cond.gender === 'male' ? 168 : 165;
      cond.heightLabel = '키 작은 편';
    }
    if (/마른|슬림한|날씬한/.test(q)) cond.bodyType = 'slim';
    else if (/근육|건장한|덩치|체격\s*좋은/.test(q)) cond.bodyType = 'sturdy';

    const fields = ['뮤지컬','연극','영화','드라마','시리즈','오페라'].filter(f =>
      new RegExp(`${f}\\s*(?:배우|쪽|분야|출신|경력)`).test(q) || (castingIntent && q.includes(f)));
    if (fields.length) cond.fields = [...new Set(fields.map(f => f === '드라마' ? '시리즈' : f))];

    if (/대학생\s*배우|대학생인\s*배우|재학생\s*배우/.test(q)) cond.actorType = 'student';
    else if (/신인\s*배우|신인인\s*배우/.test(q)) cond.actorType = 'rookie';
    else if (/프로\s*배우/.test(q)) cond.actorType = 'pro';

    const schoolHit = Object.entries(SCHOOL_ALIASES).find(([alias]) => compact.includes(alias))
      || (() => { const m = q.match(/([가-힣]+(?:대학교|예술대학교|고등학교))/); return m ? [m[1], m[1]] : null; })();
    if (schoolHit && /출신|나온|졸업|학교|재학/.test(q)) cond.school = schoolHit[1];

    const regionHit = AI_CASTING_REGIONS.find(([, re]) => re.test(q));
    if (regionHit) {
      cond.region = regionHit[0];
      cond.regionResidence = /살고|사는|거주|활동\s*지역|지역\s*배우|쪽\s*배우/.test(q);
    }
    cond.moods = AI_CASTING_MOODS.filter(m => m.query.test(q));
    if (/경력\s*(?:많은|풍부한)|베테랑|작품\s*많은|주연\s*경험/.test(q)) cond.career = 'experienced';
    else if (/경력\s*(?:적은|짧은)|데뷔한\s*지\s*얼마/.test(q)) cond.career = 'new';
    if (similarActor && !similarActor.castOnly) cond.similarActor = similarActor;

    const attributeCount = [cond.gender, cond.ageLabel, cond.heightLabel, cond.bodyType,
      cond.fields?.length, cond.actorType, cond.school, cond.region,
      cond.moods.length, cond.career, cond.similarActor].filter(Boolean).length;
    if (!castingIntent && !(actorSearch && attributeCount >= 1)) return null;
    if (!attributeCount && !castingIntent) return null;

    const worksByTitle = new Map(aiAllWorks().map(w => [w.title, w]));
    const currentNames = new Set(aiAllWorks().filter(w => workStatus(w) !== 'ended')
      .flatMap(w => castingNames(w)));
    const scored = allActors().map((actor, index) => {
      let score = 0;
      const reasons = [];
      const misses = [];
      const age = aiActorAge(actor);
      const height = aiActorHeight(actor);
      const weight = aiActorWeight(actor);
      const grouped = actorWorksByCategory(actor);
      const actorWorks = (actor.works || []).map(w => worksByTitle.get(Array.isArray(w) ? w[1] : w.title)).filter(Boolean);

      if (cond.gender) {
        if (actor.gender === cond.gender) { score += 40; reasons.push(cond.gender === 'female' ? '여자 배우' : '남자 배우'); }
        else score -= 120;
      }
      if (cond.ageLabel) {
        if (age != null && age >= cond.ageMin && age <= cond.ageMax) { score += 34; reasons.push(`${age}세`); }
        else if (age != null && age >= cond.ageMin - 3 && age <= cond.ageMax + 3) { score += 13; reasons.push(`${age}세로 나이대가 가까워요`); misses.push('age'); }
        else { score -= age == null ? 5 : 28; misses.push('age'); }
      }
      if (cond.fields?.length) {
        const matched = cond.fields.filter(f => String(actor.role || '').includes(f === '시리즈' ? '드라마' : f)
          || (grouped[f]?.length || 0) > 0);
        if (matched.length) {
          score += 24 + matched.length * 5;
          reasons.push(matched.map(f => `${f}${grouped[f]?.length ? ` 대표작 ${grouped[f].length}편` : ' 분야'}`).join(' · '));
        } else { score -= 22; misses.push('field'); }
      }
      if (cond.actorType) {
        if (actorTypeOf(actor) === cond.actorType) {
          score += 38;
          reasons.push(actorTypeLabel(actor) + (studentInfoText(actor) ? ` · ${studentInfoText(actor)}` : ''));
        } else { score -= 38; misses.push('actorType'); }
      }
      if (cond.heightLabel) {
        const inRange = height != null
          && (cond.heightMin == null || height >= cond.heightMin)
          && (cond.heightMax == null || height <= cond.heightMax);
        const near = height != null
          && (cond.heightMin == null || height >= cond.heightMin - 2)
          && (cond.heightMax == null || height <= cond.heightMax + 2);
        if (inRange) { score += 26; reasons.push(`키 ${height}cm`); }
        else if (near) { score += 10; reasons.push(`키 ${height}cm로 가까워요`); misses.push('height'); }
        else { score -= height == null ? 4 : 22; misses.push('height'); }
      }
      if (cond.bodyType) {
        const bmi = height && weight ? weight / Math.pow(height / 100, 2) : null;
        if (bmi && ((cond.bodyType === 'slim' && bmi < 20) || (cond.bodyType === 'sturdy' && bmi >= 24))) {
          score += 16; reasons.push(`${height}cm · ${weight}kg`);
        } else { score -= bmi ? 10 : 3; misses.push('bodyType'); }
      }
      if (cond.school) {
        const schoolText = `${actor.education || ''} ${actor.school || ''}`;
        if (schoolText.includes(cond.school)) { score += 32; reasons.push(`${cond.school} 출신`); }
        else { score -= 24; misses.push('school'); }
      }
      if (cond.region) {
        const residence = aiActorResidence(actor);
        const birthplace = aiActorBirthplace(actor);
        if (residence && residence.includes(cond.region.replace(/(특별시|광역시|특별자치시|특별자치도|도)$/, ''))) {
          score += 34; reasons.push(`${residence} 거주·활동`);
        } else if (birthplace && birthplace.includes(cond.region.replace(/(특별자치도|도)$/, ''))) {
          score += 15; reasons.push(`출생지 ${birthplace}`);
          if (cond.regionResidence) misses.push('residence');
        } else { score -= 6; misses.push('region'); }
      }
      cond.moods.forEach(mood => {
        let moodScore = 0;
        const descHit = mood.desc.find(word => String(actor.desc || '').includes(word));
        if (descHit) moodScore += 20;
        const genreHits = actorWorks.filter(w => mood.genres.includes(w.genre)).length;
        const subHits = actorWorks.filter(w => (w.subGenre || []).some(id => mood.subs.includes(id))).length;
        moodScore += Math.min(14, genreHits * 5 + subHits * 7);
        if (moodScore) {
          score += Math.min(36, moodScore);
          reasons.push(descHit ? `${mood.label} · 소개에 '${descHit}'` : `${mood.label} · 관련 장르 대표작`);
        } else misses.push('mood');
      });
      if (cond.career === 'experienced') {
        const years = Number((String(actor.debut || '').match(/(19|20)\d{2}/) || [])[0]);
        const careerYears = years ? new Date().getFullYear() - years : 0;
        score += Math.min(24, (actor.works || []).length * 2 + Math.min(10, careerYears / 2));
        reasons.push(`대표작 ${(actor.works || []).length}편${careerYears ? ` · ${careerYears}년 경력` : ''}`);
      } else if (cond.career === 'new') {
        const years = Number((String(actor.debut || '').match(/(19|20)\d{2}/) || [])[0]);
        const careerYears = years ? new Date().getFullYear() - years : 99;
        if (careerYears <= 5) { score += 20; reasons.push(`${years}년 데뷔`); }
        else { score -= 14; misses.push('career'); }
      }
      if (cond.similarActor && actor.name !== cond.similarActor.name) {
        const sim = cond.similarActor;
        if (actor.gender === sim.gender) score += 12;
        const simAge = aiActorAge(sim);
        if (age != null && simAge != null && Math.abs(age - simAge) <= 5) { score += 12; reasons.push(`${sim.name} 배우와 나이대가 가까워요`); }
        const sharedField = ['뮤지컬','연극','영화','드라마'].find(f =>
          String(actor.role || '').includes(f) && String(sim.role || '').includes(f));
        if (sharedField) { score += 14; reasons.push(`${sharedField} 분야가 겹쳐요`); }
      }
      if (currentNames.has(actor.name)) { score += 4; reasons.push('현재 출연작 있음'); }
      if (!reasons.length && actor.role) reasons.push(actor.role);
      return {actor, index, score, reasons: [...new Set(reasons)].slice(0, 4), misses};
    }).filter(x => !cond.similarActor || x.actor.name !== cond.similarActor.name)
      .sort((a, b) => b.score - a.score || a.index - b.index);

    const conditionLabels = [
      cond.region ? `${cond.region}${cond.regionResidence ? ' 거주·활동' : ''}` : '',
      cond.ageLabel || '',
      cond.gender === 'female' ? '여자 배우' : cond.gender === 'male' ? '남자 배우' : '',
      cond.fields?.join('·') || '',
      cond.actorType ? ACTOR_TYPES[cond.actorType] : '',
      cond.heightLabel || '',
      cond.bodyType === 'slim' ? '슬림한 체형' : cond.bodyType === 'sturdy' ? '건장한 체형' : '',
      cond.school ? `${cond.school} 출신` : '',
      ...cond.moods.map(m => m.label),
      cond.career === 'experienced' ? '경력 많은 배우' : cond.career === 'new' ? '데뷔한 지 얼마 안 된 배우' : '',
      cond.similarActor ? `${cond.similarActor.name} 배우와 비슷한 느낌` : ''
    ].filter(Boolean);
    const hardMisses = new Set(['gender','age','field','actorType','height','school']);
    const exactCount = scored.filter(x => !x.misses.some(m => hardMisses.has(m))).length;
    const hasResidenceData = allActors().some(a => aiActorResidence(a));
    const notes = [];
    if (cond.region && cond.regionResidence && !hasResidenceData) {
      notes.push('씬업에는 배우 거주 지역 정보가 등록돼 있지 않아서, 그 지역에 산다고 단정할 수는 없어요. 출생지가 확인되는 경우만 근거에 표시했고, 나머지 조건이 맞는 배우부터 골랐어요.');
    }
    if (cond.actorType === 'student' && !allActors().some(isStudentActor)) {
      notes.push('대학생 배우로 등록된 분은 아직 없어서, 이미지와 나이대가 가까운 배우로 골랐어요.');
    }
    const intro = exactCount
      ? `캐스팅 조건으로 보니 ${conditionLabels.join(' · ') || '말씀하신 느낌'}에 맞는 배우들이에요.`
      : `모든 조건이 딱 맞는 배우는 없어서, ${conditionLabels.join(' · ') || '말씀하신 느낌'}에 가장 가까운 배우부터 보여드릴게요.`;
    return {text: [intro, ...notes].join(' '),
      cards: scored.slice(0, 8).map(({actor, reasons}) => aiActorCard(actor, reasons.join(' · '))),
      chips: ['20대 남자 뮤지컬 배우 추천해줘', '청순한 대학생 배우 있어?', '키 큰 카리스마 있는 여배우 찾아줘']};
  }
  function aiPersonalRecommendAnswer(raw, q, cond) {
    const wantsRecommend = /추천|골라|뭐\s*볼|볼만한|볼\s*만한|괜찮은\s*거|맞는\s*거/.test(q);
    if (!wantsRecommend) return null;
    const user = getUser();
    const profile = user ? tasteProfile() : null;
    const hasSignal = profile && hasTasteSignal(profile);
    const condCount = Object.keys(cond).length;
    if (condCount >= 1 && hasSignal) {
      // 조건 + 취향: 조건으로 거른 뒤 취향 매칭 순으로 설명합니다.
      const list = aiSortWorks(aiFilterWorks(cond), cond).slice(0, 6);
      if (list.length) {
        const topGenre = profile.topGenres[0] ? genreById(profile.topGenres[0][0]).name : '';
        return {text: `${aiConditionParts(cond).join(' + ')} 조건에서, ${topGenre ? `${topGenre} 취향을 반영해 ` : ''}골랐어요.`,
          cards: list.map(w => aiWorkCard(w, `${aiWorkReasonFor(w, cond)} · 취향 매칭 ${matchPercent(w, profile)}%`)),
          chips: aiFollowChips(cond, 'work'), cond};
      }
    }
    if (!hasSignal) return null; // 취향 신호가 없으면 기존 흐름(인기/장르 추천)이 답합니다.
    const recs = recommendWorks(5);
    const seenGenres = new Set(profile.topGenres.map(([id]) => id));
    const exploration = aiAllWorks()
      .filter(w => workStatus(w) === 'current' && !seenGenres.has(w.genre)
        && !recs.some(r => r.work.id === w.id) && !favorites().includes(w.id))
      .sort((a, b) => (a.rank || 99) - (b.rank || 99)).slice(0, 2);
    const favGenreNames = profile.topGenres.slice(0, 2).map(([id]) => genreById(id).name);
    const favActorNames = favoriteActors().map(id => actorById(id)?.name).filter(Boolean);
    const basis = [
      favGenreNames.length ? `${favGenreNames.join('·')} 작품을 자주 찜·관람하셨어요` : '',
      favActorNames.length ? `최애 배우는 ${favActorNames.slice(0, 2).join(', ')}` : ''
    ].filter(Boolean).join(' · ');
    return {text: `회원님 취향을 분석해서 골랐어요.${basis ? ` (${basis})` : ''}${exploration.length ? ' 마지막에는 안 보던 장르 탐색 추천도 섞었어요.' : ''}`,
      cards: [...recs.map(r => aiWorkCard(r.work, `${r.reason} · 취향 매칭 ${r.match}%`)),
        ...exploration.map(w => aiWorkCard(w, `새로운 장르 탐색 · ${genreById(w.genre).name}`))],
      chips: ['더 싼 거 보여줘', '이번 주말에 볼 수 있는 거', '다른 장르도 보여줘', '인기 배우 보여줘'], cond};
  }
  function aiContextModifyAnswer(raw, q) {
    if (/그거\s*말고|그것\s*말고|그\s*작품\s*말고/.test(q)) {
      const focus = workById(aiContext.focusWorkId)
        || (aiContext.workIds || []).map(workById).filter(Boolean)[0];
      if (focus) {
        const alts = aiAllWorks().filter(w => w.id !== focus.id && w.genre === focus.genre
          && workStatus(w) !== 'ended' && !(aiContext.shown || []).includes(w.id))
          .sort((a, b) => (a.rank || 99) - (b.rank || 99)).slice(0, 6);
        if (alts.length) return {text: `알겠어요, '${focus.title}' 말고 비슷한 분위기로 다른 작품을 골라봤어요.`,
          cards: alts.map(w => aiWorkCard(w, aiReasonNote(w))), chips: ['더 보여줘', '다른 장르도 보여줘']};
      }
    }
    const isModify = /거기서|그중에서|그\s*중에서|말고|바꿔|더\s*싼|더\s*저렴|가격\s*낮춰|더\s*비싼|더\s*인기|다른\s*지역|서울\s*말고|부산\s*말고/.test(q);
    if (!isModify) return null;
    const base = {...(aiContext.cond || {})};
    const fresh = aiParseConditions(raw, q);
    // "서울 말고 부산"처럼 부정 뒤에 오는 지역/유형/장르를 새 조건으로 씁니다.
    const negRegion = q.match(/(서울|부산|대구|인천|광주|대전|울산|제주|성남)\s*말고\s*(서울|부산|대구|인천|광주|대전|울산|제주|성남)/);
    if (negRegion) { fresh.region = negRegion[2];
      delete base.runtimeMax; delete base.runtimeMin; delete base.priceMax; delete base.priceMin; delete base.area; }
    const negType = q.match(/(뮤지컬|연극|영화)\s*말고\s*(뮤지컬|연극|영화)/);
    if (negType) fresh.type = negType[2];
    const cond = {...base, ...fresh};
    if (/더\s*싼|더\s*저렴|가격\s*낮춰/.test(q)) {
      cond.sort = 'priceAsc';
      const lastPrices = (aiContext.workIds || []).map(workById).filter(Boolean).map(aiMinPrice).filter(Boolean);
      if (lastPrices.length && !fresh.priceMax) cond.priceMax = Math.max(...lastPrices);
    }
    if (/더\s*비싼/.test(q)) cond.sort = 'priceDesc';
    if (/더\s*인기/.test(q)) cond.sort = 'rank';
    if (!Object.keys(cond).length && !(aiContext.workIds || []).length) return null;
    if (!Object.keys(base).length && (aiContext.workIds || []).length && !Object.keys(fresh).length) {
      // 저장된 조건이 없으면 방금 목록 안에서 정렬만 바꿉니다.
      const pool = aiContext.workIds.map(workById).filter(Boolean);
      const sorted = aiSortWorks(pool, cond);
      return {text: '방금 보여드린 작품을 조건에 맞게 다시 정렬했어요.',
        cards: sorted.map(w => aiWorkCard(w, aiWorkReasonFor(w, cond))),
        chips: aiFollowChips(cond, 'work'), cond};
    }
    return aiCompositeAnswer(raw, q, cond,
      `이전 조건에서 ${aiConditionParts(fresh).join(' + ') || '정렬'}만 바꿔서 다시 찾았어요.`);
  }
  function aiAdvancedAnswer(raw, q) {
    const compare = aiCompareAnswer(raw, q);
    if (compare) return compare;
    const modify = aiContextModifyAnswer(raw, q);
    if (modify) return modify;
    const actorDeep = aiActorDeepAnswer(raw, q);
    if (actorDeep) return actorDeep;
    const cond = aiParseConditions(raw, q);
    const personal = aiPersonalRecommendAnswer(raw, q, cond);
    if (personal) return personal;
    const condCount = Object.keys(cond).filter(k => !['date', 'month', 'year'].includes(k)).length
      + ((cond.date || cond.month) ? 1 : 0) + (cond.year ? 1 : 0);
    const hasSpecial = cond.priceMax || cond.priceMin || cond.region || cond.ratingMin
      || cond.runtimeMax || cond.runtimeMin || cond.noIntermission || cond.area
      || cond.avoidGenres || cond.avoidTypes
      || cond.gradeMax !== undefined || cond.sort || cond.beginner
      || cond.situation || cond.subGenre;
    if (condCount >= 2 || hasSpecial) return aiCompositeAnswer(raw, q, cond);
    return null;
  }


  // ---------- AI 질문 분석: 작품/배우 정보 · 통계 · 사용법 · 내 기록 · 일상 대화 ----------
  const aiCallName = () => {
    const user = getUser();
    return user ? (user.nickname || user.name || '') : '';
  };
  // ---------- AI 강화: 씬업 자체 · 내 정보/마이페이지 질문 ----------
  // 작품 추천으로 흘려보내지 않고, 씬업 안내와 로그인한 본인의 실제 데이터로 답합니다.
  function aiSceneUpAnswer(raw, q) {
    const compact = q.replace(/\s/g, '');
    const answer = (text, chips = []) => ({text, cards: [], chips});
    const aboutSceneUp = /씬업|scene\s*up|이\s*사이트|이\s*서비스|여기/.test(q);

    if (/누가\s*만들|만든\s*사람|제작자|개발자|운영자|주인(?!공)/.test(q)
        && (/너|씬업|scene|사이트|서비스|여기/.test(q) || compact.length <= 12)) {
      return answer('씬업은 오병찬님이 만들었어요. 저도 그 안에서 작품이랑 배우를 찾아드리는 안내 역할이에요. 공연 정보나 배우 프로필을 흩어지지 않게 한곳에 모아보려고 만든 플랫폼이에요.',
        ['씬업이 뭐야?', '왜 만들었어?', '어떻게 써?']);
    }
    if (/너는\s*누구|넌\s*누구|너\s*뭐야|ai가\s*뭐|ai는\s*뭐|인공지능/.test(q)
        || /어떻게\s*(답|알아|추천)/.test(q) && /너|ai|씬업/.test(q)) {
      return answer('저는 씬업 AI예요. 씬업에 등록된 작품·배우 데이터와, 로그인하시면 본인의 찜·관람·취향 기록을 바탕으로 답해요. 없는 정보는 지어내지 않고 모른다고 말할게요. 날짜, 기분, 배우 이름처럼 편하게 말해줘도 돼요.',
        ['씬업이 뭐야?', '내 취향 알려줘', '이번 주말 공연']);
    }
    if (/이름.*뜻|scene\s*up.*뜻|씬업.*뜻/.test(q)) {
      return answer('scene up은 “장면이 올라간다”는 뜻으로 지은 이름이에요. 무대 위 한 장면이 관객에게 닿는 순간을 생각한 이름이에요.',
        ['왜 만들었어?', '씬업이 뭐야?']);
    }
    if (/씬업이\s*뭐|씬업.*뭐야|scene\s*up.*뭐|어떤\s*(사이트|서비스|플랫폼)|씬업\s*소개|사이트\s*소개/.test(q)) {
      return answer(`씬업(scene up)은 뮤지컬·연극·영화와 한국 배우 프로필을 한곳에 모은 공연 플랫폼이에요. 지금 배우 ${allActors().length}명과 작품 ${aiAllWorks().length}개가 등록돼 있어요. 작품 찾기, 배우 알아보기, 찜·관람 기록 남기기, 취향 추천까지 할 수 있어요.`,
        ['어떻게 써?', '왜 만들었어?', '인기 배우 보여줘']);
    }
    if (/왜\s*만들|만든\s*이유|목적|가치|어떤\s*생각/.test(q)
        && (aboutSceneUp || compact.length <= 14)) {
      return answer('공연 정보를 찾으려면 여기저기 흩어진 걸 일일이 뒤져야 하고, 소극장 공연이나 덜 알려진 작품은 아는 사람만 아는 경우가 많잖아요. 그래서 작품과 배우를 한곳에 모으고, 관객의 선택지를 넓히고, 숨겨진 명작과 소극장 공연이 더 많은 사람에게 닿게 하려고 만들었어요.',
        ['씬업이 뭐야?', '배우 등록 어떻게 해?', '공연 업로드 어떻게 해?']);
    }
    if (/회원가입|가입해야|가입하면|가입\s*혜택|비회원/.test(q)) {
      return answer('둘러보기와 검색은 비회원도 할 수 있어요. 회원가입은 오른쪽 위 로그인 버튼에서 시작하면 되고, 이메일 인증 없이 바로 로그인돼요. 가입하면 찜·최애 배우·관람 기록·취향 추천·포인트와 쿠폰을 쓸 수 있고, 배우 등록도 신청할 수 있어요. 공연 업로드는 제작사로 회원가입한 회원에게만 열려 있어요.',
        ['내 정보 알려줘', '배우 등록 어떻게 해?', '공연 업로드 어떻게 해?']);
    }
    if (/배우\s*(등록|신청)|배우로\s*등록|프로필\s*등록|내\s*배우\s*페이지|배우\s*본인\s*확인/.test(q)) {
      return answer('배우 등록은 회원만 신청할 수 있어요. 위쪽 “＋ 배우 등록하기”에서 프로 배우·대학생 배우·신인 배우 중 골라 프로필을 적으면, 관리자 검토 후 검색과 프로필에 공개돼요. 이미 등록된 배우 본인이라면 마이페이지의 “내 배우 페이지 찾기”에서 본인 확인을 하면 그 배우 페이지 편집 권한을 넘겨드려요. 관리자 권한은 드리지 않아요.',
        ['내 배우 등록 상태 알려줘', '회원가입 어떻게 해?', '문의 어떻게 해?']);
    }
    if (/공연\s*(업로드|등록|올리)|업로드.*공연|upload/.test(q)) {
      return answer('공연 업로드는 제작사로 회원가입한 회원만 신청할 수 있어요. 제작사 회원이면 마이페이지에 Upload가 보이고, 거기서 공연 일시·장소·출연 배우·제작진·포스터를 입력하면 관리자 승인 후 공개돼요.',
        ['내 공연 신청 상태 알려줘', '회원가입 어떻게 해?', '문의 어떻게 해?']);
    }
    if (/후원/.test(q)) {
      return answer('배우 후원 기능은 아직 준비 중이라 지금은 실제 돈이 오가지 않아요. 배우 프로필의 “♡ 후원하기”에서 흐름을 미리 볼 수 있고, 열리면 후원금은 씬업 운영 계좌로 받은 뒤 수수료 1%를 제외한 99%가 배우 정산 계좌로 정산될 예정이에요. 정산 계좌를 등록하지 않은 배우는 후원받을 수 없다고 안내돼요.',
        ['문의 어떻게 해?', '배우 등록 어떻게 해?']);
    }
    if (/문의|연락|고객센터|제휴|오류\s*신고/.test(q)) {
      return answer('문의는 아래쪽이나 About 옆 문의하기 페이지에서 남길 수 있어요. 비회원도 문의할 수 있고, 로그인하면 내 문의 내역에서 답변을 확인할 수 있어요. 배우 등록, 공연 정보, 계정, 제휴·제작, 오류 신고까지 편하게 남겨주세요.',
        ['씬업이 뭐야?', '배우 등록 어떻게 해?']);
    }
    if (/언어|영어|일본어|english|日本語|번역/.test(q) && !/자막/.test(q)
        && (/바꾸|변경|설정|지원|되|가능|어디/.test(q) || compact.length <= 12)) {
      return answer('오른쪽 위 언어 선택에서 한국어, English, 日本語로 바꿀 수 있어요. 고른 언어는 다음에 와도 유지돼요. 작품명과 배우 이름 같은 고유명사는 원래 이름 그대로 보여드려요.',
        ['씬업이 뭐야?', '어떻게 써?']);
    }
    if (/관리자.*(어떻게|되|신청|권한)|운영자.*(어떻게|되)/.test(q)) {
      return answer('관리자 권한은 신청해서 받는 게 아니에요. 배우 등록이나 공연 업로드를 신청하면 관리자 검토를 거쳐 공개되고, 본인 확인된 배우는 자기 배우 페이지 편집 권한만 받아요. 궁금한 건 문의하기로 남겨주세요.',
        ['배우 등록 어떻게 해?', '문의 어떻게 해?']);
    }
    if (/예매/.test(q) && /어떻게|방법|어디|직접|씬업에서/.test(q) && !/취소|환불|양도/.test(q)) {
      return answer('작품 상세에서 기간·가격·캐스팅을 확인하고, 예매 버튼을 누르면 NOL 티켓 같은 외부 예매처로 이동해요. 실시간 잔여석은 예매처에서 확인해야 정확해요. 씬업에서는 찜해두고 관람 기록과 후기를 남길 수 있어요.',
        ['이번 주말 공연', '내 찜 알려줘']);
    }
    if (/개인정보|보안|비밀번호.*안전|내\s*정보.*안전/.test(q)) {
      return answer('비밀번호는 원문 그대로 저장하지 않고 인증 시스템에서 안전하게 관리해요. 찜·관람·취향 같은 개인 기록은 로그인한 본인 계정 기준으로만 보여주고, 비회원 화면에는 다른 회원의 기록이 남지 않게 분리해뒀어요. 배우 정산 계좌도 후원자에게 공개되지 않아요.',
        ['내 정보 알려줘', '문의 어떻게 해?']);
    }
    if (/무료|돈\s*내|이용료|요금/.test(q) && (aboutSceneUp || compact.length <= 12)) {
      return answer('씬업 둘러보기와 회원가입은 무료예요. 공연 티켓값은 작품마다 다르고 외부 예매처에서 결제해요. 배우 후원 기능은 아직 준비 중이라 지금은 실제 결제가 일어나지 않아요.',
        ['회원가입 어떻게 해?', '이번 주말 공연']);
    }
    if (/앱|모바일|휴대폰|핸드폰|아이패드|태블릿/.test(q)
        && /있|되|가능|어떻게|써/.test(q)) {
      return answer('따로 앱을 깔지 않아도 브라우저에서 바로 쓸 수 있어요. 모바일, 아이패드, 갤럭시 탭 화면에도 맞게 조정해뒀고, AI 버튼은 모든 페이지 오른쪽 아래에 떠 있어요.',
        ['어떻게 써?', '씬업이 뭐야?']);
    }
    if ((/어떻게\s*써|사용법|뭐\s*할\s*수|무엇을\s*할|기능|도움말/.test(q)
        && !/후기|리뷰|로그아웃|탈퇴|알림|비밀번호|주차|자막|굿즈|환불|취소|프로필\s*사진/.test(q)
        && (aboutSceneUp || /너|ai/.test(q) || compact.length <= 16))
        || /^뭐\s*할\s*수\s*있/.test(q)) {
      return answer('이렇게 써보세요. 홈과 장르에서 작품을 찾고, 배우 페이지에서 프로필과 출연작을 보고, 마음에 드는 작품은 찜하고 배우는 최애로 등록해요. 본 공연은 마이페이지에 티켓처럼 기록할 수 있고, 저한테 “데이트할 때 볼 거”, “내 취향 알려줘”, “씬업이 뭐야?”처럼 편하게 물어봐도 돼요.',
        ['이번 주말 공연', '내 취향 알려줘', '인기 배우 보여줘']);
    }
    return null;
  }
  function aiMyProfileAnswer(raw, q) {
    const compact = q.replace(/\s/g, '');
    const answer = (text, chips = [], cards = []) => ({text, cards, chips});
    const wantsMyPageGuide = /마이페이지/.test(q) && /어디|어떻게\s*가|가는\s*법|들어가/.test(q);
    const wantsEditGuide = /내\s*정보/.test(q) && /수정|바꾸|변경/.test(q);
    const wantsTaste = /내\s*취향|취향.*(알려|뭐|분석|어때)|취향이\s*뭐/.test(q);
    const wantsWallet = /내\s*(포인트|쿠폰)|포인트\s*(몇|얼마|알려)|쿠폰\s*(몇|얼마|알려|보유)|보유\s*쿠폰/.test(q);
    const wantsNotifications = /내\s*알림|안\s*읽은\s*알림|알림\s*(몇|알려|있어)/.test(q);
    const wantsApplications = /내\s*(배우\s*등록|공연\s*신청|신청\s*상태|업로드한\s*공연)|배우\s*등록\s*상태|공연\s*신청\s*상태/.test(q);
    const wantsDonations = /내\s*후원|후원\s*내역|보낸\s*후원|받은\s*후원/.test(q);
    const wantsSummary = /마이페이지|내\s*기록|내\s*현황|내\s*활동|내\s*정보\s*(알려|보여|요약)?$|내정보|내\s*계정|내\s*프로필/.test(q)
      || /^(내\s*정보|마이페이지|내\s*기록)\s*(알려줘|보여줘)?$/.test(q.trim());
    const wantsField = /내\s*(이름|닉네임|이메일|지역|회원\s*유형|가입일|전화번호|휴대폰|생일|생년월일|관심\s*분야|관심\s*장르)/.test(q)
      || /나는\s*(누구|어떤\s*회원)|내가\s*누구/.test(q);
    if (!wantsMyPageGuide && !wantsEditGuide && !wantsTaste && !wantsWallet
        && !wantsNotifications && !wantsApplications && !wantsDonations && !wantsSummary && !wantsField) return null;

    if (wantsMyPageGuide) {
      return answer('마이페이지는 위쪽 메뉴의 Mypage를 누르거나, 오른쪽 위 내 계정 이름을 누르면 들어가요. 로그인하지 않았으면 먼저 로그인 안내가 떠요.',
        ['내 정보 알려줘', '내 취향 알려줘']);
    }
    if (wantsEditGuide) {
      return answer('내 정보 수정은 마이페이지에서 “내 정보 수정”을 누르면 돼요. 닉네임, 프로필 이미지, 관심 분야, 알림 설정과 비밀번호를 바꿀 수 있어요.',
        ['내 정보 알려줘', '마이페이지 어디 있어?']);
    }
    const user = getUser();
    if (!user) {
      return answer('그건 로그인해야 볼 수 있어요. 로그인하시면 마이페이지 기록이랑 취향, 포인트와 쿠폰을 제가 바로 알려드릴게요. 새 회원은 기록이 없는 상태로 시작해요.',
        ['회원가입 어떻게 해?', '씬업이 뭐야?']);
    }
    const account = normalizeAccount(storage.get('accounts', {})[user.email] || user);
    const displayName = displayNameOf(account);
    const wallet = getWallet(user.email);
    const activeCoupons = (wallet.coupons || []).filter(c => !c.used);
    const watchedCount = watchedRecords().length
      + reservations().filter(r => r.status === '관람 완료').length;

    if (wantsTaste) {
      const profile = tasteProfile();
      if (!hasTasteSignal(profile)) {
        return answer(`${displayName}님은 아직 취향 데이터가 없어요. 가입 취향을 건너뛰었거나 찜·최애·관람 기록이 아직 없는 상태예요. 좋아하는 작품을 고르거나 하트를 눌러두면, 그때부터 취향을 분석해드릴게요.`,
          ['이번 주말 공연', '인기 배우 보여줘']);
      }
      const total = profile.genreWeightTotal || 0;
      const genres = total >= 2 ? profile.topGenres.slice(0, 3)
        .map(([id, w]) => `${genreById(id).name} ${Math.round((w / total) * 100)}%`) : [];
      const types = profile.topTypes.slice(0, 2).map(([type]) => type);
      const actors = profile.topActors.filter(([, w]) => w >= 2).slice(0, 4).map(([name]) => name);
      const pickedWorks = (profile.taste.works || []).map(id => workById(id)?.title).filter(Boolean).slice(0, 4);
      const parts = [];
      if (genres.length) parts.push(`장르는 ${genres.join(', ')} 쪽이에요`);
      if (types.length) parts.push(`주로 ${types.join('·')}을 보시는 편이고요`);
      if (actors.length) parts.push(`좋아하는 배우로는 ${actors.join(', ')}가 보여요`);
      if (pickedWorks.length) parts.push(`고른 작품은 ${pickedWorks.join(', ')}예요`);
      return answer(`${displayName}님 취향은 ${parts.join('. ')}. 이 기록으로 홈 추천 순서도 맞춰드리고 있어요.`,
        ['내 취향 추천해줘', '내 기록 알려줘']);
    }
    if (wantsWallet) {
      const couponNames = activeCoupons.slice(0, 3).map(c => c.title).filter(Boolean);
      return answer(`${displayName}님 포인트는 ${(wallet.points || 0).toLocaleString('ko-KR')}P, 쓸 수 있는 쿠폰은 ${activeCoupons.length}장이에요${couponNames.length ? `. 쿠폰은 ${couponNames.join(', ')}${activeCoupons.length > 3 ? ' 등이에요' : '예요'}` : ''}. 포인트와 쿠폰은 가입 때 주는 게 아니라 예매와 후기 같은 활동으로 쌓여요.`,
        ['내 기록 알려줘', '이번 주말 공연']);
    }
    if (wantsNotifications) {
      const list = myNotifications();
      const unread = unreadNotificationCount();
      const titles = list.slice(0, 3).map(n => n.title).filter(Boolean);
      return answer(list.length
        ? `${displayName}님 알림은 전체 ${list.length}개, 안 읽은 건 ${unread}개예요${titles.length ? `. 최근 알림은 ${titles.join(', ')}예요` : ''}. 위쪽 종 버튼이나 마이페이지 알림함에서 볼 수 있어요.`
        : `${displayName}님은 아직 받은 알림이 없어요. 새 소식이 오면 위쪽 종 버튼에 표시돼요.`,
        ['내 정보 알려줘']);
    }
    if (wantsApplications) {
      const actorApps = myCustomActors();
      const showApps = myShowApplications();
      const lines = [];
      if (account.claimedActorName) {
        lines.push(`연결된 배우 페이지는 ${account.claimedActorName} 배우예요. 상태는 ${statusLabel(account.actorClaimStatus || 'approved')}예요.`);
      }
      actorApps.slice(0, 3).forEach(a => lines.push(
        `배우 등록 신청 ${a.name}: ${statusLabel(actorStatus(a))}${actorStatus(a) === 'rejected' && a.rejectionReason ? ` (사유: ${a.rejectionReason})` : ''}`));
      showApps.slice(0, 3).forEach(a => lines.push(
        `공연 신청 ${a.title}: ${statusLabel(showApplicationStatus(a))}${showApplicationStatus(a) === 'rejected' && a.rejectionReason ? ` (사유: ${a.rejectionReason})` : ''}`));
      return answer(lines.length ? lines.join('\n')
        : `${displayName}님은 아직 배우 등록이나 공연 신청 기록이 없어요. 배우 등록은 회원만, 공연 업로드는 제작사 회원만 신청할 수 있어요.`,
        ['배우 등록 어떻게 해?', '공연 업로드 어떻게 해?']);
    }
    if (wantsDonations) {
      const sent = sentDonations(); const received = receivedDonations();
      return answer(`${displayName}님 후원 내역은 보낸 후원 ${sent.length}건, 받은 후원 ${received.length}건이에요. 후원 기능은 아직 준비 중이라 지금은 실제 돈이 오가지 않아요.`,
        ['내 정보 알려줘', '후원 어떻게 해?']);
    }
    if (wantsField && !wantsSummary) {
      if (/이메일/.test(q)) return answer(`${displayName}님 이메일은 ${maskEmailForAi(user.email)}예요. 전체 주소는 내 정보 수정에서 확인할 수 있어요.`, ['내 정보 알려줘']);
      if (/닉네임/.test(q)) return answer(`닉네임은 ${account.nickname || displayName}이에요.`, ['내 정보 알려줘']);
      if (/이름/.test(q)) return answer(`등록된 이름은 ${account.name || displayName}이에요. 화면에는 ${displayName}님으로 보여요.`, ['내 정보 알려줘']);
      if (/지역/.test(q)) return answer(account.region ? `등록된 지역은 ${account.region}이에요.` : '등록된 지역은 아직 없어요. 마이페이지 내 정보 수정에서 정할 수 있어요.', ['내 정보 알려줘']);
      if (/회원\s*유형|어떤\s*회원/.test(q)) return answer(`${displayName}님은 ${isAdminUser(user) ? '씬업 관리자' : memberTypeLabel(user)}예요${memberTypeOf(user) === 'producer' ? `. 제작사 상태는 ${producerStatusLabel(user)}예요` : ''}.`, ['내 정보 알려줘']);
      if (/가입일/.test(q)) return answer(account.createdAt ? `가입일은 ${String(account.createdAt).slice(0, 10)}예요.` : '가입일 정보는 아직 확인되지 않아요.', ['내 정보 알려줘']);
      if (/전화|휴대폰/.test(q)) {
        const digits = String(account.phone || '').replace(/\D/g, '');
        return answer(digits ? `전화번호는 뒤 ${digits.slice(-4)}번으로 등록돼 있어요. 전체 번호는 내 정보 수정에서 확인할 수 있어요.` : '등록된 전화번호는 없어요.', ['내 정보 알려줘']);
      }
      if (/생일|생년월일/.test(q)) {
        const year = String(account.birthdate || '').match(/^(19|20)\d{2}/)?.[0];
        return answer(year ? `생년월일은 ${year}년생으로 등록돼 있어요. 자세한 날짜는 내 정보 수정에서 확인할 수 있어요.` : '등록된 생년월일은 없어요.', ['내 정보 알려줘']);
      }
      if (/관심/.test(q)) return answer((account.interestTypes || []).length
        ? `관심 분야는 ${account.interestTypes.join(', ')}예요.` : '등록된 관심 분야는 아직 없어요.', ['내 취향 알려줘']);
    }
    const favWorks = favorites().map(workById).filter(Boolean);
    const favActors = favoriteActors().map(actorById).filter(Boolean);
    const lines = [
      `${displayName}님 마이페이지예요.`,
      `계정: ${maskEmailForAi(user.email)} · ${isAdminUser(user) ? '씬업 관리자' : memberTypeLabel(user)}${account.region ? ` · ${account.region}` : ''}`,
      `포인트 ${(wallet.points || 0).toLocaleString('ko-KR')}P · 쿠폰 ${activeCoupons.length}장 · 안 읽은 알림 ${unreadNotificationCount()}개`,
      `찜한 작품 ${favWorks.length}개 · 최애 배우 ${favActors.length}명 · 관람 기록 ${watchedCount}건 · 예매 ${reservations().length}건 · 후기 ${reviews().length}개`
    ];
    if (!favWorks.length && !favActors.length && !watchedCount && !reservations().length && !reviews().length) {
      lines.push('아직 기록이 없는 깨끗한 상태예요. 작품에 하트를 누르거나 본 공연을 기록하면 여기서부터 쌓여요.');
    }
    return answer(lines.join('\n'), ['내 취향 알려줘', '내 찜 알려줘', '내 포인트 알려줘'],
      favWorks.slice(0, 3).map(w => aiWorkCard(w, '찜한 작품')));
  }
  // AI 답변에 본인 이메일을 그대로 노출하지 않습니다(화면 공유·캡처 대비).
  const maskEmailForAi = email => {
    const [id, domain] = String(email || '').split('@');
    if (!id || !domain) return '등록된 이메일';
    return `${id.slice(0, 2)}***@${domain}`;
  };
  function aiMyRecordsAnswer(raw, q) {
    const mine = /내가|내\s|내꺼|내\s*거|지금까지|저는|제가/.test(q)
      || /관람\s*기록|찜한|최애\s*배우\s*누구|예매한\s*거|좋아요\s*누른|리뷰\s*몇\s*개|후기\s*몇\s*개/.test(q);
    if (!mine) return null;
    const isRating = /평점\s*평균|평균\s*평점|내\s*평점/.test(q);
    const isWatched = !isRating && /봤|보았|관람|본\s*(거|작품|공연|뮤지컬|연극|영화)/.test(q);
    const isFavActor = /최애|좋아요.*배우|배우.*좋아요/.test(q);
    const isFavWork = !isFavActor && /찜|좋아요/.test(q);
    const isReservation = /예매|예약|티켓/.test(q) && !/수령|어디서\s*받|받아야/.test(q);
    const isReview = /후기|리뷰/.test(q);
    const isWallet = /포인트|쿠폰/.test(q);
    if (!isWatched && !isFavWork && !isFavActor && !isReservation && !isReview && !isWallet && !isRating) return null;
    if (!getUser()) {
      return {text: '그건 로그인해야 볼 수 있어요. 로그인하시면 관람 기록이랑 찜, 예매 내역을 제가 바로 세어드릴게요.',
        cards: [], chips: []};
    }
    const name = aiCallName();
    if (isRating) {
      const ratings = [...watchedRecords(), ...reviews()]
        .map(r => Number(r.rating)).filter(v => v > 0);
      if (!ratings.length) return {text: '아직 평점을 남긴 기록이 없어요. 본 작품에 평점을 남기면 평균을 계산해드릴게요.',
        cards: [], chips: ['이번 주말 공연', '내 취향 추천해줘']};
      const avg = ratings.reduce((x, y) => x + y, 0) / ratings.length;
      return {text: `${name ? name + '님이 ' : ''}남긴 평점은 ${ratings.length}개, 평균 ${avg.toFixed(1)}점이에요.`,
        cards: [], chips: ['내 취향 추천해줘']};
    }
    if (isWatched) {
      const type = /뮤지컬/.test(q) ? '뮤지컬' : /연극/.test(q) ? '연극' : /영화/.test(q) ? '영화' : '';
      let records = watchedRecords();
      if (type) records = records.filter(r => workById(r.workId)?.type === type);
      const titles = records.map(r => r.workTitle || workById(r.workId)?.title).filter(Boolean);
      if (!records.length) return {text: type
        ? `아직 ${type} 관람 기록은 없어요. 보고 온 작품이 있으면 마이페이지에서 관람 기록으로 남겨보세요. 티켓 모양으로 예쁘게 쌓여요.`
        : '아직 관람 기록이 없어요. 보고 온 작품을 마이페이지에서 기록하면, 다음에 제가 세어드릴게요.',
        cards: [], chips: ['이번 주말 공연', '내 취향 추천해줘']};
      return {text: `${name ? name + '님은 ' : ''}지금까지 ${type ? type + ' ' : '작품 '}${records.length}편 보셨어요. ${titles.slice(0, 4).join(', ')}${titles.length > 4 ? ' 같은 작품들이에요.' : ' 보셨네요.'}`,
        cards: records.slice(0, 3).map(r => workById(r.workId)).filter(Boolean)
          .map(w => aiWorkCard(w, '관람 기록')), chips: ['내 취향 추천해줘', '이번 주말 공연']};
    }
    if (isFavActor) {
      const actors = favoriteActors().map(actorById).filter(Boolean);
      if (!actors.length) return {text: '아직 최애 배우를 등록하지 않으셨어요. 배우 페이지에서 마음에 드는 배우를 최애로 눌러보세요.',
        cards: [], chips: ['인기 배우 보여줘']};
      return {text: `최애 배우는 ${actors.map(a => a.name).slice(0, 4).join(', ')}${actors.length > 4 ? ` 외 ${actors.length - 4}명` : ''}이에요. 총 ${actors.length}명 등록하셨어요.`,
        cards: actors.slice(0, 3).map(a => aiActorCard(a, '최애 배우')), chips: ['내 취향 추천해줘']};
    }
    if (isFavWork) {
      const works = favorites().map(workById).filter(Boolean);
      if (!works.length) return {text: '아직 찜한 작품이 없어요. 보고 싶은 작품에 하트를 눌러두면 여기서 모아볼 수 있어요.',
        cards: [], chips: ['이번 주말 공연', '내 취향 추천해줘']};
      return {text: `찜해둔 작품이 ${works.length}개 있어요. ${works.slice(0, 3).map(w => w.title).join(', ')} 같은 작품들이에요.`,
        cards: works.slice(0, 3).map(w => aiWorkCard(w, '찜한 작품')), chips: ['더 보여줘']};
    }
    if (isReservation) {
      const list = reservations();
      if (!list.length) return {text: '예매 내역은 아직 없어요. 마음에 드는 작품을 골라 예매해볼까요?',
        cards: [], chips: ['이번 주말 공연', '내 취향 추천해줘']};
      const titles = list.map(r => r.workTitle || workById(r.showId)?.title).filter(Boolean);
      return {text: `예매 내역이 ${list.length}건 있어요. ${titles.slice(0, 3).join(', ')} 예매하셨네요. 자세한 건 마이페이지에서 볼 수 있어요.`,
        cards: list.slice(0, 3).map(r => workById(r.showId)).filter(Boolean)
          .map(w => aiWorkCard(w, '예매한 작품')), chips: []};
    }
    if (isReview) {
      const list = reviews();
      return {text: list.length ? `후기를 ${list.length}개 남기셨어요. 마이페이지에서 다시 볼 수 있어요.`
        : '아직 남긴 후기가 없어요. 본 작품 후기를 남기면 포인트도 쌓여요.',
        cards: [], chips: []};
    }
    if (isWallet) {
      const wallet = getWallet();
      const coupons = (wallet.coupons || []).filter(c => !c.used).length;
      return {text: `포인트는 ${wallet.points || 0}P, 쓸 수 있는 쿠폰은 ${coupons}장 있어요. 예매하거나 후기를 남기면 쌓여요.`,
        cards: [], chips: []};
    }
    return null;
  }
  function aiQuestionAnswer(raw, q) {
    const compact = q.replace(/\s/g, '');
    // 통계: 성별·유형별·평균 (일반 개수 질문보다 먼저)
    if (/(여자|여성|여배우|남자|남성|남배우).*몇\s*명|몇\s*명.*(여자|남자)\s*배우/.test(q)) {
      const female = allActors().filter(a => a.gender === 'female').length;
      const male = allActors().filter(a => a.gender === 'male').length;
      return {text: `씬업 배우 ${allActors().length}명 중에 여자 배우가 ${female}명, 남자 배우가 ${male}명이에요.`,
        cards: [], chips: ['인기 배우 보여줘', '대학생 배우 보여줘']};
    }
    if (/배우.*평균\s*나이|평균\s*나이.*배우/.test(q)) {
      const ages = allActors().map(aiActorAge).filter(v => v != null);
      const avg = ages.length ? Math.round(ages.reduce((x, y) => x + y, 0) / ages.length) : 0;
      return {text: ages.length ? `나이 정보가 등록된 배우 ${ages.length}명 기준 평균 만 ${avg}세예요.` : '나이 정보가 등록된 배우가 아직 없어요.',
        cards: [], chips: ['인기 배우 보여줘']};
    }
    const typeCount = q.match(/(뮤지컬|연극|영화)\s*(몇\s*(개|편)|수|총)/);
    if (typeCount) {
      const type = typeCount[1];
      const all = aiAllWorks().filter(w => w.type === type);
      const current = all.filter(w => workStatus(w) === 'current').length;
      const upcoming = all.filter(w => workStatus(w) === 'upcoming').length;
      return {text: `${type}${type === '영화' ? '는' : '은'} 총 ${all.length}개 등록돼 있고, 지금 볼 수 있는 건 ${current}개${upcoming ? `, 예정이 ${upcoming}개` : ''}예요.`,
        cards: all.filter(w => workStatus(w) !== 'ended').sort((a, b) => (a.rank || 99) - (b.rank || 99))
          .slice(0, 3).map(w => aiWorkCard(w, aiReasonNote(w))), chips: [`${type} 추천해줘`]};
    }
    if (/대학생\s*배우\s*(몇\s*명|수)/.test(q)) {
      const students = allActors().filter(isStudentActor).length;
      return {text: `대학생 배우는 ${students}명이 등록돼 있어요. 학교·학과까지 적힌 프로필도 있어요.`,
        cards: [], chips: ['대학생 배우 보여줘']};
    }
    // 곧 끝나는 공연 / 막 개막하는 공연
    if (/곧\s*끝나|끝나기\s*전|종료\s*임박|막공\s*임박|얼마\s*안\s*남은\s*공연/.test(q)) {
      const today = new Date(); today.setHours(0, 0, 0, 0);
      const list = DATA.shows.filter(w => workStatus(w) === 'current')
        .map(w => ({w, end: workDateRange(w).end}))
        .filter(x => x.end && x.end >= today)
        .sort((a, b) => a.end - b.end).slice(0, 6);
      if (list.length) return {text: '곧 막을 내리는 순서예요. 놓치기 전에 한 번 보세요.',
        cards: list.map(({w, end}) => aiWorkCard(w, `${end.getMonth() + 1}월 ${end.getDate()}일까지`)),
        chips: ['이번 주말 공연', '내 찜 알려줘']};
    }
    if (/(오늘|이번\s*주|곧|내일)\s*(개막|시작)하는|개막\s*임박|새로\s*시작하는\s*공연/.test(q)) {
      const today = new Date(); today.setHours(0, 0, 0, 0);
      const list = DATA.shows.map(w => ({w, start: workDateRange(w).start}))
        .filter(x => x.start && x.start >= today)
        .sort((a, b) => a.start - b.start).slice(0, 6);
      if (list.length) return {text: '가장 먼저 개막하는 순서예요.',
        cards: list.map(({w, start}) => aiWorkCard(w, `${start.getMonth() + 1}월 ${start.getDate()}일 개막`)),
        chips: ['이번 주말 공연', '인기 공연 보여줘']};
    }
    // 통계
    if (/배우\s*(몇\s*명|수|총)|몇\s*명.*배우/.test(q)) {
      const students = allActors().filter(isStudentActor).length;
      return {text: `씬업에는 지금 배우 ${allActors().length}명이 등록돼 있어요${students ? `. 그중에 대학생 배우가 ${students}명이에요` : ''}. 계속 늘어나고 있어요.`,
        cards: [], chips: ['인기 배우 보여줘', '대학생 배우 보여줘']};
    }
    if (/작품\s*(몇\s*개|수|총)|공연\s*(총\s*)?몇\s*개|총\s*몇\s*개|몇\s*개.*작품/.test(q)) {
      const current = aiAllWorks().filter(w => workStatus(w) === 'current').length;
      return {text: `작품은 총 ${aiAllWorks().length}개 등록돼 있고, 지금 볼 수 있는 건 ${current}개예요. 과거 작품까지 연도별로 모아뒀어요.`,
        cards: aiPopularCards([], 3), chips: ['이번 주말 공연']};
    }
    if (/인기.*장르|장르.*인기|어떤\s*장르/.test(q)) {
      const counts = {};
      aiAllWorks().filter(w => workStatus(w) !== 'ended')
        .forEach(w => { counts[w.genre] = (counts[w.genre] || 0) + 1; });
      const top = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 3);
      return {text: `지금 볼 수 있는 작품 기준으로는 ${top.map(([id, n]) => `${genreById(id).name} ${n}개`).join(', ')} 순으로 많아요. 어떤 장르가 끌리세요?`,
        cards: [], chips: top.map(([id]) => `${genreById(id).name} 추천해줘`)};
    }
    if (/소속사.*(제일|가장)\s*많|배우.*많은\s*소속사/.test(q)) {
      const counts = {};
      allActors().forEach(a => { if (a.agency) counts[a.agency] = (counts[a.agency] || 0) + 1; });
      const top = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 3);
      return {text: top.length
        ? `등록된 배우 기준으로는 ${top.map(([name, n]) => `${name} ${n}명`).join(', ')} 순으로 많아요.`
        : '소속사 정보가 등록된 배우가 아직 없어요.', cards: [], chips: ['인기 배우 보여줘']};
    }
    if (/학교.*(제일|가장)\s*많|출신.*많은\s*학교/.test(q)) {
      const schools = [...new Set(Object.values(SCHOOL_ALIASES))];
      const ranked = schools.map(name => [name,
        allActors().filter(a => `${a.education || ''} ${a.school || ''}`.includes(name)).length])
        .filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).slice(0, 3);
      return {text: ranked.length
        ? `학력이 등록된 배우 기준으로는 ${ranked.map(([name, n]) => `${name} ${n}명`).join(', ')} 순으로 많아요.`
        : '학교 정보가 등록된 배우가 아직 없어요.', cards: [], chips: ['대학생 배우 보여줘']};
    }
    // 매진·잔여석: 실시간 좌석은 씬업 데이터에 없어 지어내지 않습니다.
    if (/매진|잔여석|좌석\s*남|예매\s*가능한\s*(공연|작품)/.test(q)
        && !aiFindWorksInQuery(compact).length) {
      return {text: '실시간 잔여석이나 매진 여부는 씬업에 등록돼 있지 않아서 정확히 말씀드리긴 어려워요. 작품 상세에서 예매처로 이동하면 남은 좌석을 바로 확인할 수 있어요. 대신 지금 볼 수 있는 작품부터 보여드릴게요.',
        cards: aiPopularCards([], 3), chips: ['이번 주말 공연', '내 찜 알려줘']};
    }
    // 작품 할인·좌석 질문 (등록 데이터에 없는 건 없다고 말합니다)
    const namedWorksEarly = aiFindWorksInQuery(compact);
    const namedWorkEarly = namedWorksEarly.length === 1 ? namedWorksEarly[0] : null;
    if (namedWorkEarly && /할인/.test(q)) {
      const extra = SHOW_INFO[namedWorkEarly.id] || {};
      const price = aiMinPrice(namedWorkEarly);
      if (extra.discounts && extra.discounts.length) {
        return {text: `'${namedWorkEarly.title}' 등록된 할인은 ${extra.discounts.join(' · ')}예요. 적용 조건과 잔여 좌석은 예매처에서 확인해줘요.${price ? ` 기본 최저가는 ${money(price)}예요.` : ''}`,
          cards: [aiWorkCard(namedWorkEarly, aiReasonNote(namedWorkEarly))], chips: ['그 작품 얼마야?', '더 싼 거 보여줘']};
      }
      return {text: `'${namedWorkEarly.title}' 할인 정보는 씬업에 따로 등록돼 있지 않아요. 학생·조기예매 같은 할인은 예매처 공지에서 확인해야 정확해요.${price ? ` 기본 최저가는 ${money(price)}예요.` : ''}`,
        cards: [aiWorkCard(namedWorkEarly, aiReasonNote(namedWorkEarly))], chips: ['더 싼 거 보여줘']};
    }
    // 작품 회차·요일·시작 시간 (등록된 schedule 사용)
    if (namedWorkEarly && /몇\s*시.*(시작|공연|상영)|시작\s*시간|공연\s*시간|상영\s*시간|요일.*(공연|해|볼)|주말에도|평일에도|(월|화|수|목|금|토|일)요일에도|회차/.test(q)) {
      const extra = SHOW_INFO[namedWorkEarly.id] || {};
      return {text: extra.schedule
        ? `'${namedWorkEarly.title}' 공연 시간은 ${extra.schedule}예요. 공연 기간은 ${namedWorkEarly.date || '정보 없음'}이고, 날짜별 캐스팅과 잔여석은 예매처에서 확인해줘요.`
        : `'${namedWorkEarly.title}' 요일별 회차 시간은 씬업에 따로 등록돼 있지 않아요. 공연 기간은 ${namedWorkEarly.date || namedWorkEarly.releaseDate || '정보 없음'}예요. 정확한 회차는 예매처에서 확인해줘요.`,
        cards: [aiWorkCard(namedWorkEarly, aiReasonNote(namedWorkEarly))], chips: ['그 작품 어디서 해?', '그 작품 얼마야?']};
    }
    // 작품 취소·수령·예매마감·공지·주최 (등록 데이터 사용)
    if (namedWorkEarly && /취소|환불/.test(q)) {
      const extra = SHOW_INFO[namedWorkEarly.id] || {};
      return {text: extra.cancelPolicy
        ? `'${namedWorkEarly.title}' 취소 규정은 ${extra.cancelPolicy}예요. 실제 수수료는 예매처에서 최종 확인해줘요.`
        : `'${namedWorkEarly.title}' 취소·환불 규정은 씬업에 따로 등록돼 있지 않아요. 티켓을 산 예매처 안내를 확인해줘요.`,
        cards: [aiWorkCard(namedWorkEarly, aiReasonNote(namedWorkEarly))], chips: []};
    }
    if (namedWorkEarly && /티켓.*(받|수령)|수령|모바일\s*티켓/.test(q)) {
      const extra = SHOW_INFO[namedWorkEarly.id] || {};
      return {text: extra.ticketPickup
        ? `'${namedWorkEarly.title}' 티켓은 ${extra.ticketPickup}. 예매처 안내도 함께 확인해줘요.`
        : `'${namedWorkEarly.title}' 티켓 수령 방법은 씬업에 따로 등록돼 있지 않아요. 예매처 안내에서 현장 수령인지 모바일 티켓인지 확인해줘요.`,
        cards: [aiWorkCard(namedWorkEarly, aiReasonNote(namedWorkEarly))], chips: []};
    }
    if (namedWorkEarly && /예매\s*마감|언제까지\s*예매|예매.*언제까지/.test(q)) {
      const extra = SHOW_INFO[namedWorkEarly.id] || {};
      return {text: extra.bookingDeadline
        ? `'${namedWorkEarly.title}' 예매는 ${extra.bookingDeadline} 가능해요.`
        : `'${namedWorkEarly.title}' 예매 마감 정보는 씬업에 따로 등록돼 있지 않아요. 예매처에서 확인해줘요.`,
        cards: [aiWorkCard(namedWorkEarly, aiReasonNote(namedWorkEarly))], chips: []};
    }
    if (namedWorkEarly && /공지|주의\s*사항|전관|커튼콜\s*데이|알아둘/.test(q)) {
      const extra = SHOW_INFO[namedWorkEarly.id] || {};
      return {text: extra.notices && extra.notices.length
        ? `'${namedWorkEarly.title}' 등록된 공지는 ${extra.notices.join(' · ')}예요.`
        : `'${namedWorkEarly.title}' 따로 등록된 공지는 없어요. 예매처 공지를 확인해줘요.`,
        cards: [aiWorkCard(namedWorkEarly, aiReasonNote(namedWorkEarly))], chips: []};
    }
    // 작품 원작·창작진·결말·넘버: 등록 안 된 건 지어내지 않음
    if (namedWorkEarly && /원작|작곡|작사|극본|몇\s*막|결말|스포|ost|넘버|명곡|대표곡|주제곡/.test(q)) {
      const extra = SHOW_INFO[namedWorkEarly.id] || {};
      const synopsis = extra.synopsis || namedWorkEarly.long || namedWorkEarly.desc || '';
      if (/원작/.test(q)) {
        const sentence = synopsis.split(/(?<=다\.)\s*/).find(t => t.includes('원작'));
        if (sentence) return {text: `'${namedWorkEarly.title}'은 ${sentence}`,
          cards: [aiWorkCard(namedWorkEarly, aiReasonNote(namedWorkEarly))], chips: ['그 작품 줄거리 알려줘']};
      }
      if (/결말|스포/.test(q)) {
        return {text: `결말은 스포일러라 제가 먼저 말하진 않을게요. '${namedWorkEarly.title}' 줄거리는 결말 빼고 알려드릴 수 있어요.${synopsis ? ` ${synopsis}` : ''}`,
          cards: [aiWorkCard(namedWorkEarly, aiReasonNote(namedWorkEarly))], chips: ['비슷한 작품 추천해줘']};
      }
      const label = /작곡/.test(q) ? '작곡가' : /작사/.test(q) ? '작사가' : /극본/.test(q) ? '극본 작가'
        : /몇\s*막/.test(q) ? '막 구성' : /ost|넘버|명곡|대표곡|주제곡/.test(q) ? '넘버·OST' : '원작';
      return {text: `'${namedWorkEarly.title}' ${label} 정보는 씬업에 따로 등록돼 있지 않아서 지어내서 말씀드리긴 어려워요. 제작은 ${extra.producer || namedWorkEarly.producer || '정보 없음'} 쪽으로 등록돼 있어요. 줄거리나 캐스팅은 바로 알려드릴게요.`,
        cards: [aiWorkCard(namedWorkEarly, aiReasonNote(namedWorkEarly))],
        chips: ['그 작품 줄거리 알려줘', '그 작품 캐스팅 알려줘']};
    }
    // 배역 질문: "레베카 댄버스 누구야", "옥주현 무슨 역할이야" (작품 언급 시)
    if (namedWorkEarly && /누구|역할|무슨\s*역|어떤\s*역/.test(q)) {
      const extra = SHOW_INFO[namedWorkEarly.id] || {};
      const casting = extra.casting || [];
      const namedActor = aiFindActorsInQuery(compact)[0];
      if (casting.length && namedActor) {
        const hit = casting.find(c => c.name === namedActor.name);
        if (hit) return {text: `${namedActor.name} 배우는 '${namedWorkEarly.title}'에서 ${hit.role} 역이에요.`,
          cards: [aiWorkCard(namedWorkEarly, `${namedActor.name} · ${hit.role}`)], chips: [`${namedActor.name} 필모그래피`]};
      }
      if (casting.length) {
        const rest = compact.replace(namedWorkEarly.title.replace(/\s/g, ''), '')
          .replace(/누구야|누구|역할|무슨역|어떤역|알려줘|해|이야/g, '');
        if (rest.length >= 2) {
          const hits = casting.filter(c => c.role.replace(/\s/g, '').includes(rest)
            || rest.includes(c.role.replace(/\s/g, '').slice(0, 3)));
          if (hits.length) return {text: `'${namedWorkEarly.title}' ${hits[0].role} 역은 ${hits.map(c => c.name).join(', ')} 배우예요.`,
            cards: [aiWorkCard(namedWorkEarly, `${hits[0].role} · ${hits.map(c => c.name).join(', ')}`)],
            chips: ['그 작품 캐스팅 알려줘']};
        }
      }
    }
    if (namedWorkEarly && /좌석|시야|어디\s*앉|자리|명당/.test(q)) {
      const extra = SHOW_INFO[namedWorkEarly.id] || {};
      const prices = (extra.prices && extra.prices.length) ? extra.prices : [];
      return {text: `'${namedWorkEarly.title}'은 보통 무대와 가깝고 중앙에 가까운 자리가 표정까지 잘 보여요. 다만 공연장 구조마다 달라서, 실제 좌석 배치와 잔여석은 예매처에서 확인해줘요.${prices.length ? ` 등급은 ${prices.map(p => `${p.grade} ${money(p.price)}`).join(', ')}예요.` : ''}`,
        cards: [aiWorkCard(namedWorkEarly, aiReasonNote(namedWorkEarly))], chips: ['그 작품 얼마야?']};
    }
    // 사이트 사용법
    const howto = [
      [/늦으면|지연\s*입장|늦게\s*가면/, '공연이 시작된 뒤에는 작품과 공연장마다 지연 입장 가능 여부와 시점이 달라요. 어떤 공연은 정해진 장면 전환 때만 들여보내고, 어떤 공연은 아예 입장이 어려울 수 있어요. 예매처 공지를 꼭 확인하고 조금 일찍 도착하는 게 안전해요.'],
      [/사진\s*(찍|촬영)|촬영\s*(돼|가능|금지)|녹음/, '대부분의 공연은 공연 중 사진·영상 촬영과 녹음이 금지돼 있어요. 커튼콜 때만 허용되는 경우도 있는데, 그건 작품마다 달라서 시작 전 안내 방송과 예매처 공지를 확인해줘요.'],
      [/음식|음료\s*반입|먹을\s*거\s*가져/, '객석 안 음식 반입은 대부분 제한되고, 뚜껑 있는 생수만 허용되는 경우가 많아요. 공연장마다 다르니 예매처나 공연장 안내를 확인해줘요.'],
      [/뮤지컬.*연극.*차이|연극.*뮤지컬.*차이/, '뮤지컬은 노래와 춤으로 이야기를 끌고 가는 공연이고, 연극은 대사와 연기 중심으로 이야기를 풀어요. 둘 다 무대 공연이라 배우의 호흡을 가까이서 느낄 수 있다는 건 같아요. 어느 쪽이 더 끌려요?'],
      [/인터미션.*(뜻|뭐)|쉬는\s*시간.*뭐/, '인터미션은 공연 중간에 쉬는 시간이에요. 긴 공연은 보통 1부와 2부 사이에 15~20분 정도 쉬어요. 작품마다 있는지 없는지는 제가 찾아드릴 수 있어요.'],
      [/커튼콜.*(뜻|뭐)/, '커튼콜은 공연이 끝난 뒤 배우들이 무대에 나와 인사하는 시간이에요. 관객이 박수로 화답하는 순간이죠.'],
      [/프리뷰.*(뜻|뭐|기간)|프리뷰가\s*뭐/, '프리뷰는 정식 개막 전에 먼저 올리는 공연 기간이에요. 작품을 다듬는 단계라 보통 조금 저렴하고, 장면이나 연출이 바뀔 수도 있어요.'],
      [/막공.*(뜻|뭐)|마지막\s*공연.*(뜻|뭐)/, '막공은 그 시즌의 마지막 공연이에요. 배우들 인사가 길어지거나 특별한 이벤트가 있는 경우가 많아서 표가 빨리 나가는 편이에요. 작품 이름을 말해주면 막공 날짜도 찾아드릴게요.'],
      [/첫공.*(뜻|뭐)/, '첫공은 그 시즌의 첫 공연이에요. 개막 첫날이라 배우도 관객도 설레는 분위기예요. 작품 이름을 말해주면 개막 날짜도 찾아드릴게요.'],
      [/초연.*(뜻|뭐)/, '초연은 그 작품을 처음 무대에 올리는 공연이에요. 한국에서 처음 올리면 한국 초연이라고 해요.'],
      [/재연.*(뜻|뭐)/, '재연은 초연 이후에 다시 올리는 공연이에요. 캐스팅이나 연출이 달라지는 경우도 많아요.'],
      [/앙코르.*(뜻|뭐)/, '앙코르는 공연이 끝난 뒤 관객 요청으로 한 번 더 보여주는 거예요. 뮤지컬에서는 커튼콜 때 대표 넘버를 다시 부르는 경우가 많아요.'],
      [/캐스팅.*(뜻|뭐)/, '캐스팅은 어떤 배우가 어떤 역할을 맡는지를 정한 거예요. 같은 역할도 날짜마다 배우가 다를 수 있어서, 보고 싶은 배우가 있으면 예매 전에 날짜별 캐스팅을 확인해야 해요.'],
      [/넘버.*(뜻|뭐)/, '넘버는 뮤지컬에서 부르는 노래 한 곡 한 곡을 말해요. 대표 넘버는 그 작품을 떠올리게 하는 유명한 곡이고요.'],
      [/회전문.*(뜻|뭐)|회전\s*돈다/, '회전문은 같은 공연을 여러 번 보러 가는 관객을 말해요. 회전문을 돈다고 표현해요. 캐스팅 조합이 달라서 매번 다르게 느껴지거든요.'],
      [/자첫.*(뜻|뭐)/, '자첫은 자기가 그 작품을 처음 보는 날을 말해요. 반대로 총첫은 시즌 전체 첫 공연, 총막은 시즌 전체 마지막 공연이에요.'],
      [/티켓.*(받|수령|어디서)|수령.*(어떻게|어디)/, '티켓 수령 방법은 작품과 예매처마다 달라요. 현장 키오스크나 매표소에서 받는 경우도 있고 모바일 티켓인 경우도 있어요. 작품 이름을 말해주면 등록된 수령 방법을 찾아드릴게요.'],
      [/모바일\s*티켓/, '모바일 티켓 제공 여부는 예매처와 작품마다 달라요. 작품 이름을 말해주면 등록된 수령 방법을 찾아드릴게요.'],
      [/더블\s*캐스팅|트리플\s*캐스팅/, '더블 캐스팅은 한 역할을 두 배우가 번갈아 맡는 거예요. 보고 싶은 배우가 있으면 예매할 때 날짜별 캐스팅을 꼭 확인해야 해요.'],
      [/op석|오피석/, 'OP석은 오케스트라 피트 자리에 만든 객석으로, 무대와 아주 가까운 대신 목을 들어 봐야 할 수 있어요. 공연장마다 운영 여부가 달라요.'],
      [/학생\s*할인|할인.*(있어|돼|가능)/, '할인 정보는 작품마다 다르고 씬업에 따로 등록돼 있지 않아요. 학생·조기예매·재관람 할인은 예매처 공지에서 확인해야 정확해요. 저렴한 작품부터 보고 싶으면 "5만원 이하 공연"처럼 말해줘요.'],
      [/예매(?!\s*취소).*(어떻게|방법)|어떻게.*예매(?!\s*취소)/, '작품 상세에서 날짜랑 매수를 고르고 예매하면 돼요. 실제 티켓은 작품 상세의 NOL 티켓 버튼에서도 확인할 수 있어요.'],
      [/배우\s*등록.*(어떻게|방법)|어떻게.*배우\s*등록/, '위쪽 "＋ 배우 등록하기" 버튼에서 신청하면 돼요. 대학생이면 학교·학과도 같이 적을 수 있고, 관리자 검토를 거쳐 공개돼요.'],
      [/포인트.*(뭐|어떻게|모으)|쿠폰.*(뭐|어떻게)/, '예매하면 1매당 100P, 후기를 남기면 100P가 쌓여요. 첫 예매랑 후기 3개마다 할인 쿠폰도 드려요.'],
      [/찜.*(어떻게|방법)|최애.*(어떻게|방법)/, '작품 카드의 하트를 누르면 찜, 배우 상세에서 "최애로 등록"을 누르면 최애 배우가 돼요. 로그인해야 저장돼요.'],
      [/회원가입.*(어떻게|방법)|가입.*어떻게/, '오른쪽 위 로그인 버튼을 누르고 회원가입으로 가면 돼요. 좋아하는 작품이랑 배우를 고르면 취향 추천도 해드려요.'],
      [/관람\s*기록.*(어떻게|방법|남기)/, '마이페이지에서 본 작품을 기록하면 티켓 모양으로 쌓여요. 인스타 스토리용 이미지로 저장·공유도 할 수 있어요.'],
      [/인스타.*스토리|스토리.*올리/, '마이페이지 관람 기록 위쪽 "인스타 스토리용 이미지"에서 티켓을 선택하면 9:16 이미지로 저장하거나 바로 공유할 수 있어요.'],
      [/후기|(?<!프)리뷰/, '후기는 본 작품 상세나 마이페이지 관람 기록에서 남길 수 있어요. 로그인해야 하고, 후기를 남기면 포인트도 쌓여요.'],
      [/로그아웃/, '로그아웃은 오른쪽 위 내 계정 메뉴에서 할 수 있어요. 로그아웃해도 찜·관람 기록은 계정에 그대로 남아 있어요.'],
      [/탈퇴|계정\s*삭제/, '회원 탈퇴는 마이페이지 내 정보 수정 쪽에서 할 수 있어요. 탈퇴하면 찜·관람 기록·포인트가 사라지니 한 번 더 생각해보고 진행해줘요. 막히면 문의하기로 남겨주세요.'],
      [/알림.*(끄|꺼|차단|안\s*받)|알림\s*설정/, '알림 설정은 마이페이지 내 정보 수정에서 바꿀 수 있어요. 끄고 싶은 알림만 골라서 조정하면 돼요.'],
      [/비밀번호.*(바꾸|변경|잊|찾기|재설정)/, '비밀번호 변경은 마이페이지 내 정보 수정에서 할 수 있어요. 로그인이 안 되면 로그인 화면의 비밀번호 찾기 흐름을 이용해줘요.'],
      [/프로필\s*(사진|이미지).*(바꾸|변경|어떻게)/, '프로필 사진은 마이페이지 내 정보 수정에서 바꿀 수 있어요. 닉네임이랑 관심 분야도 거기서 같이 바꿀 수 있어요.'],
      [/주차/, '주차 가능 여부와 요금은 공연장마다 달라서 씬업에 따로 등록돼 있지 않아요. 작품 상세의 공연장을 확인하고, 공연장 안내나 예매처 공지를 봐줘요. 대중교통이 편한 공연장도 많아요.'],
      [/휠체어|장애인|배리어프리|접근성/, '휠체어석과 접근성 안내는 공연장·작품마다 달라서 예매처 공지에서 확인해야 정확해요. 씬업에 따로 등록된 정보는 아직 없어요. 필요한 좌석이 있으면 예매처에 먼저 문의하는 게 안전해요.'],
      [/자막|수어|음성해설|오디오\s*디스크립션/, '자막·수어·음성해설 제공 여부는 작품과 회차마다 달라서 씬업에 따로 등록돼 있지 않아요. 예매처 공지에서 해당 회차 안내를 확인해줘요.'],
      [/굿즈|md\s*상품|프로그램북/, '굿즈와 프로그램북 판매 여부는 작품마다 달라서 씬업에 따로 등록돼 있지 않아요. 공연장 로비에서 파는 경우가 많으니 예매처 공지를 확인해줘요.'],
      [/취소|환불|양도/, '예매 취소·환불·양도 규정은 예매처와 작품마다 달라요. 실제 티켓을 산 예매처의 취소 수수료 안내를 확인해줘요. 씬업에서는 찜과 관람 기록만 관리해요.'],
      [/알림.*(어디|어떻게|봐)/, '위쪽 종 버튼을 누르면 받은 알림을 볼 수 있어요. 마이페이지 알림함에서도 같은 내용을 볼 수 있어요.']
    ].find(([re]) => re.test(q));
    if (howto) return {text: howto[1], cards: [], chips: []};
    // 작품 정보 질문
    const works = aiFindWorksInQuery(compact);
    const work = works[0];
    if (works.length >= 2 && /어디서|장소|공연장|언제까지|기간|얼마|가격|러닝타임|캐스팅|등급|평점|할인/.test(q)) return null;
    if (work && !/비교|중에|추천/.test(q)) {
      const extra = SHOW_INFO[work.id] || {};
      const card = [aiWorkCard(work, aiReasonNote(work))];
      if (/막공|마지막\s*공연|폐막|언제\s*끝나/.test(q)) {
        const {end} = workDateRange(work);
        return {text: end ? `'${work.title}' 막공은 ${end.getFullYear()}년 ${end.getMonth() + 1}월 ${end.getDate()}일이에요. 공연 기간은 ${work.date}예요.`
          : `'${work.title}' 종료일 정보는 아직 없어요.`, cards: card, chips: ['곧 끝나는 공연']};
      }
      if (/개막|첫\s*공연|첫공|언제\s*시작/.test(q)) {
        const {start} = workDateRange(work);
        return {text: start ? `'${work.title}' 개막은 ${start.getFullYear()}년 ${start.getMonth() + 1}월 ${start.getDate()}일이에요. 공연 기간은 ${work.date}예요.`
          : `'${work.title}' 개막일 정보는 아직 없어요.`, cards: card, chips: ['이번 주말 공연']};
      }
      if (/얼마|가격|티켓값|비용/.test(q) && !/러닝타임|몇\s*분|얼마나\s*길/.test(q)) {
        const prices = (extra.prices && extra.prices.length) ? extra.prices
          : (work.price ? [{grade: '기본가', price: work.price}] : []);
        if (prices.length) {
          const peopleMatch = q.match(/(\d+)\s*명/) || q.match(/(두|세|네|다섯)\s*명/);
          const people = peopleMatch ? ({두: 2, 세: 3, 네: 4, 다섯: 5}[peopleMatch[1]] || Number(peopleMatch[1])) : 1;
          const amounts = prices.map(p => Number(p.price)).filter(Boolean);
          const totalNote = people > 1 && amounts.length
            ? ` ${people}명이면 등급에 따라 ${money(Math.min(...amounts) * people)}부터 ${money(Math.max(...amounts) * people)}까지예요.` : '';
          return {text: `'${work.title}' 가격은 ${prices.map(p => `${p.grade} ${money(p.price)}`).join(', ')}이에요.${totalNote}`,
            cards: card, chips: ['더 싼 거 보여줘', '이번 주말 공연']};
        }
        return {text: `'${work.title}' 가격 정보는 아직 등록돼 있지 않아요. 작품 상세에서 예매처를 확인해볼 수 있어요.`, cards: card, chips: []};
      }
      if (/언제까지|언제\s*끝|기간|언제\s*해|날짜/.test(q)) {
        return {text: work.isMovie
          ? `'${work.title}'은 ${work.releaseDate || '개봉일 정보 없음'} 개봉이에요. 지금 상태는 ${workStatusLabel(work)}예요.`
          : `'${work.title}' 공연 기간은 ${work.date || '아직 정보가 없어요'}예요. ${work.venue ? work.venue + '에서 해요.' : ''}`,
          cards: card, chips: ['이번 주말 공연']};
      }
      if (/어디서|장소|공연장|극장|주소/.test(q)) {
        return {text: work.venue ? `'${work.title}'은 ${work.venue}에서 해요.${extra.venueAddress ? ` 주소는 ${extra.venueAddress}예요.` : ''}`
          : `'${work.title}' 공연장 정보는 아직 없어요.`, cards: card, chips: []};
      }
      if (/러닝타임|몇\s*분|얼마나\s*길|시간/.test(q)) {
        return {text: work.runtime ? `'${work.title}' 러닝타임은 ${work.runtime}${extra.intermission ? `, 인터미션은 ${extra.intermission}` : ''}이에요.`
          : `'${work.title}' 러닝타임 정보는 아직 없어요.`, cards: card, chips: []};
      }
      if (/등급|몇\s*세|나이\s*제한|어린이/.test(q)) {
        return {text: work.grade ? `'${work.title}' 관람 등급은 ${work.grade}예요.` : `'${work.title}' 관람 등급 정보는 아직 없어요.`,
          cards: card, chips: []};
      }
      if (/캐스팅|누가\s*나와|출연/.test(q)) {
        const cast = castingNames(work);
        return {text: cast.length ? `'${work.title}'에는 ${cast.slice(0, 6).join(', ')}${cast.length > 6 ? ` 외 ${cast.length - 6}명` : ''}이 출연해요.`
          : `'${work.title}' 캐스팅 정보는 아직 없어요.`, cards: card, chips: []};
      }
      if (/줄거리|내용|어떤\s*작품|뭐\s*하는|소개/.test(q)) {
        const synopsis = extra.synopsis || work.long || work.desc || '';
        return {text: synopsis ? `'${work.title}'은 ${synopsis}` : `'${work.title}' 줄거리는 아직 등록돼 있지 않아요. ${genreById(work.genre).name} ${work.type} 작품이에요.`,
          cards: card, chips: ['비슷한 작품 추천해줘']};
      }
      if (/평점|별점|재밌|인기/.test(q)) {
        const rating = aiWorkRating(work);
        return {text: rating ? `'${work.title}' 평점은 ${rating.toFixed(1)}점이에요${work.rank ? `. 인기 순위는 ${work.rank}위예요` : ''}.`
          : `'${work.title}' 평점 정보는 아직 없어요${work.rank ? `. 인기 순위는 ${work.rank}위예요` : ''}.`,
          cards: card, chips: []};
      }
      if (/감독|제작|연출/.test(q)) {
        const maker = extra.director || work.director || extra.producer || work.producer;
        return {text: maker ? `'${work.title}' 제작·연출 쪽은 ${maker}예요.` : `'${work.title}' 제작 정보는 아직 없어요.`,
          cards: card, chips: []};
      }
      if (/오픈|예매\s*시작|티켓\s*오픈/.test(q)) {
        return {text: extra.ticketOpen ? `'${work.title}' 티켓 오픈은 ${extra.ticketOpen}예요.`
          : `'${work.title}' 티켓 오픈 일정은 아직 공지가 없어요.`, cards: card, chips: []};
      }
    }
    // 배우 정보 질문
    const actor = aiFindActorInQuery(compact);
    if (actor && !actor.castOnly) {
      const card = [aiActorCard(actor, actor.education || actor.agency || '')];
      if (/몇\s*살|나이|출생|생일|태어/.test(q)) {
        const year = Number((String(actor.birth || '').match(/(19|20)\d{2}/) || [])[0]) || 0;
        const birthDate = String(actor.birth || '').split(/[·,]/)[0].trim();
        if (year) return {text: `${actor.name} 배우는 ${birthDate}생이라 만 ${aiActorAge(actor) ?? (new Date().getFullYear() - year)}세예요.`,
          cards: card, chips: [`${actor.name} 필모그래피`]};
        return {text: `${actor.name} 배우 출생 정보는 아직 등록돼 있지 않아요.`, cards: card, chips: []};
      }
      if (/같은\s*소속사|소속사.*(배우|누구|같은)/.test(q) && actor.agency) {
        const mates = allActors().filter(a => a.name !== actor.name && a.agency === actor.agency);
        return {text: mates.length
          ? `${actor.name} 배우와 같은 ${actor.agency} 소속 배우가 ${mates.length}명 등록돼 있어요.`
          : `${actor.agency} 소속으로 등록된 다른 배우는 아직 없어요.`,
          cards: mates.slice(0, 8).map(a => aiActorCard(a, a.agency)), chips: ['인기 배우 보여줘']};
      }
      if (/소속/.test(q)) return {text: actor.agency ? `${actor.name} 배우 소속사는 ${actor.agency}예요.`
        : `${actor.name} 배우 소속사 정보는 아직 없어요.`, cards: card, chips: []};
      if (/대표작|유명한\s*작품|알려진\s*작품/.test(q)) {
        const works = actor.works || [];
        return {text: works.length
          ? `${actor.name} 배우 대표작으로는 ${works.slice(0, 5).map(w => `${w[1]}(${w[0]})`).join(', ')} 등이 등록돼 있어요. 전체 목록은 필모그래피로 보여드릴게요.`
          : `${actor.name} 배우 대표작 정보는 아직 등록돼 있지 않아요.`,
          cards: card, chips: [`${actor.name} 필모그래피`]};
      }
      if (/고향|출생지|어디\s*출신|어디서\s*태어/.test(q)) {
        const place = aiActorBirthplace(actor);
        return {text: place ? `${actor.name} 배우 출생지는 ${place}로 등록돼 있어요.`
          : `${actor.name} 배우 출생지 정보는 아직 등록돼 있지 않아요.`,
          cards: card, chips: [`${actor.name} 필모그래피`]};
      }
      if (/혈액형/.test(q)) {
        const blood = String(actor.body || '').match(/([ABO]{1,2})형/);
        return {text: blood ? `${actor.name} 배우 혈액형은 ${blood[1]}형으로 등록돼 있어요.`
          : `${actor.name} 배우 혈액형 정보는 아직 등록돼 있지 않아요.`,
          cards: card, chips: []};
      }
      if (/결혼|배우자|남편|아내|자녀|가족\s*관계|mbti|인스타|sns|유튜브|연락처|전화번호|집\s*주소/.test(q)) {
        return {text: `${actor.name} 배우의 그 정보는 씬업 프로필에 등록돼 있지 않아서 제가 지어내서 말씀드리긴 어려워요. 대신 출연작이나 프로필은 바로 보여드릴게요.`,
          cards: card, chips: [`${actor.name} 필모그래피`, '같이 출연한 배우 보여줘']};
      }
      if (/멋있|예쁘|잘생|귀여|좋아해|팬이야|최고야/.test(q)) {
        return {text: `그쵸, ${actor.name} 배우 매력 있죠. ${actor.desc || ''} 출연작도 같이 볼까요?`,
          cards: card, chips: [`${actor.name} 필모그래피`, '같이 출연한 배우 보여줘']};
      }
      if (/학교|학력|졸업|대학/.test(q)) return {text: (actor.education || actor.school)
        ? `${actor.name} 배우는 ${actor.education || studentInfoText(actor)}예요.`
        : `${actor.name} 배우 학력 정보는 아직 없어요.`, cards: card, chips: ['같은 학교 출신 배우']};
      if (/데뷔/.test(q)) return {text: actor.debut ? `${actor.name} 배우 데뷔는 ${actor.debut}예요.`
        : `${actor.name} 배우 데뷔 정보는 아직 없어요.`, cards: card, chips: [`${actor.name} 필모그래피`]};
      if (/키|신체|몸무게/.test(q)) return {text: actor.body ? `${actor.name} 배우 신체 정보는 ${actor.body}예요.`
        : `${actor.name} 배우 신체 정보는 아직 없어요.`, cards: card, chips: []};
      if (/누구|소개|어떤\s*배우/.test(q)) return {text: actor.desc || `${actor.name} 배우예요. ${actor.role || ''}로 활동하고 있어요.`,
        cards: card, chips: [`${actor.name} 필모그래피`, '같이 출연한 배우 보여줘']};
    }
    return null;
  }
  function aiSmallTalkAnswer(raw, q) {
    const name = aiCallName();
    const lightPicks = genreId => aiAllWorks()
      .filter(w => workStatus(w) === 'current' && (!genreId || w.genre === genreId))
      .sort((a, b) => (a.rank || 99) - (b.rank || 99)).slice(0, 3)
      .map(w => aiWorkCard(w, aiReasonNote(w)));
    if (/피곤|지쳤|힘들|스트레스|녹초/.test(q) && !/추천|뮤지컬|연극|영화|로맨스|코미디|드라마/.test(q)) {
      return {text: `오늘 좀 지치셨나 봐요${name ? ', ' + name + '님' : ''}. 무겁지 않게 웃고 나올 수 있는 걸로 골라봤어요. 이 중에 끌리는 거 있어요?`,
        cards: lightPicks('comedy'), chips: ['더 보여줘', '울고 싶어', '이번 주말 공연']};
    }
    if (/우울|슬퍼|울고|눈물|마음이\s*무거/.test(q) && !/추천|뮤지컬|연극|영화/.test(q)) {
      return {text: '마음이 좀 가라앉은 날인가 봐요. 조용히 위로받는 느낌의 작품으로 골라봤어요.',
        cards: lightPicks('drama'), chips: ['더 보여줘', '신나는 거 보여줘']};
    }
    if (/외로워|외롭|혼자인\s*기분/.test(q) && !/추천|뮤지컬|연극|영화/.test(q)) {
      return {text: '혼자인 기분이 드는 날인가 봐요. 옆에 누가 앉아 있는 듯한 따뜻한 작품으로 골라봤어요.',
        cards: lightPicks('drama'), chips: ['더 보여줘', '신나는 거 보여줘']};
    }
    if (/웃고\s*싶|웃긴\s*거|빵\s*터지/.test(q) && !/뮤지컬|연극|영화/.test(q)) {
      return {text: '실컷 웃고 싶은 날이네요. 가볍게 웃고 나올 수 있는 걸로 골라봤어요.',
        cards: lightPicks('comedy'), chips: ['더 보여줘', '이번 주말 공연']};
    }
    if (/짜증|답답해|화나|열받/.test(q) && !/추천|뮤지컬|연극|영화/.test(q)) {
      return {text: '오늘 뭔가 답답한 일이 있었나 봐요. 머리를 비울 수 있게 가볍고 신나는 쪽으로 골라봤어요.',
        cards: lightPicks('comedy'), chips: ['더 보여줘', '울고 싶어']};
    }
    if (/설레고\s*싶|두근거리고\s*싶/.test(q) && !/뮤지컬|연극|영화/.test(q)) {
      return {text: '설레는 기분이 필요한 날이네요. 마음이 몽글해지는 작품으로 골라봤어요.',
        cards: lightPicks('romance'), chips: ['더 보여줘', '데이트할 때 볼 거']};
    }
    if (/심심|뭐하지|뭐\s*하지|할\s*거\s*없|뭐\s*볼\s*거\s*없|뭐\s*없어/.test(q)) {
      return {text: '심심할 땐 공연 한 편이 딱이죠. 요즘 많이 보는 작품부터 보여드릴게요. 기분이랑 맞는 게 있으면 말해줘요.',
        cards: lightPicks(''), chips: ['신나는 거 보여줘', '데이트할 때 볼 거', '이번 주말 공연']};
    }
    if (/기분\s*좋|행복|신나|즐거/.test(q) && !/추천|뮤지컬|연극|영화|공연/.test(q)) {
      return {text: '기분 좋은 날이네요. 그 기분 이어갈 수 있게 신나는 작품으로 골라봤어요.',
        cards: lightPicks('comedy'), chips: ['더 보여줘', '이번 주말 공연']};
    }
    if (/아무거나|아무\s*거나|맘대로\s*골라|알아서\s*골라/.test(q)) {
      return {text: '그럼 제 맘대로 골라볼게요. 요즘 제일 많이 보는 작품들이에요.',
        cards: lightPicks(''), chips: ['더 보여줘', '내 취향 추천해줘']};
    }
    // 막연한 추천 요청은 바로 목록을 던지지 않고 한 가지만 되묻습니다.
    if (/뭐\s*볼까|뭐\s*보지|뭐\s*볼\s*거|추천해줘(\s*해줘)?$|추천해\s*줘$|추천좀|추천\s*좀|골라줘$/.test(q)
        && !/뮤지컬|연극|영화|로맨스|코미디|드라마|공포|스릴러|판타지|주말|오늘|내일|데이트|만원|비슷한|또\s*추천/.test(q)) {
      const profile = getUser() ? tasteProfile() : null;
      if (!(profile && hasTasteSignal(profile))) {
        return {text: `좋아요${name ? ', ' + name + '님' : ''}. 뮤지컬이랑 연극 중에 어느 쪽이 더 끌려요? 영화도 괜찮고요.`,
          cards: [], chips: ['뮤지컬이 끌려요', '연극이 끌려요', '영화가 끌려요', '아무거나 골라줘']};
      }
    }
    if (/시험\s*(끝|끝났|끝남)|합격|월급|보너스|승진|취업\s*(했|성공)|졸업했/.test(q)) {
      return {text: '수고 많았어요. 그 기분으로 공연 한 편 보는 것도 좋겠네요. 가볍게 웃고 나올 수 있는 걸로 골라봤어요.',
        cards: lightPicks('comedy'), chips: ['더 보여줘', '데이트할 때 볼 거']};
    }
    if (/내\s*생일|생일이야|생일인데/.test(q)) {
      return {text: '생일 축하해요. 특별한 날이니까 설레는 작품으로 골라봤어요.',
        cards: lightPicks('romance'), chips: ['더 보여줘', '이번 주말 공연']};
    }
    if (/너\s*(몇\s*살|나이)|네\s*나이/.test(q)) {
      return {text: '저는 나이가 없어요. 씬업 안에서 작품이랑 배우를 찾아드리는 안내 역할이에요. 대신 배우 나이 물어보면 정확히 알려드릴게요.',
        cards: [], chips: ['인기 배우 보여줘', '씬업이 뭐야?']};
    }
    if (/너\s*(좋아|사랑)|좋아해\s*너|사랑해/.test(q)) {
      return {text: '고마워요. 저도 같이 공연 고르는 시간이 좋아요. 오늘은 어떤 공연이 끌려요?',
        cards: [], chips: ['이번 주말 공연', '내 취향 추천해줘']};
    }
    if (/운세|로또|점\s*봐|사주/.test(q)) {
      return {text: '운세는 제가 볼 줄 몰라요. 대신 오늘 기분에 맞는 공연은 골라드릴 수 있어요. 기분이 어때요?',
        cards: [], chips: ['심심해', '이번 주말 공연']};
    }
    if (/얘기하자|이야기하자|대화하자|말동무/.test(q)) {
      return {text: '좋아요, 얘기해요. 요즘 어떤 공연이 끌려요? 최근에 본 작품 얘기부터 해도 좋고요.',
        cards: [], chips: ['내 취향 추천해줘', '인기 배우 보여줘']};
    }
    if (/^(미안해|미안|죄송해|죄송합니다|쏘리)/.test(q.replace(/\s/g, ''))) {
      return {text: '괜찮아요, 전혀 신경 쓰지 마세요. 편하게 말해줘요. 오늘은 어떤 공연이 끌려요?',
        cards: [], chips: ['이번 주말 공연', '심심해']};
    }
    if (/잘\s*자|굿나잇|좋은\s*밤/.test(q)) {
      return {text: '잘 자요. 내일 공연 보고 싶어지면 언제든 불러줘요.',
        cards: [], chips: ['내일 볼 수 있는 공연']};
    }
    if (/굿모닝|좋은\s*아침/.test(q)) {
      return {text: '좋은 아침이에요. 오늘은 어떤 공연이 끌리세요?',
        cards: [], chips: ['오늘 볼 수 있는 공연', '이번 주말 공연']};
    }
    if (/^뭐해|^뭐\s*하고\s*있|뭐\s*하는\s*중/.test(q)) {
      return {text: '저는 씬업에서 작품이랑 배우를 찾으면서 기다리고 있었어요. 오늘 기분이나 보고 싶은 장르를 말해주면 같이 골라볼게요.',
        cards: [], chips: ['심심해', '이번 주말 공연']};
    }
    if (/^(몰라|글쎄|상관없어|상관\s*없어|아무렇게나|아무거나\s*좋아)/.test(q.replace(/\s/g, ''))) {
      return {text: '그럼 제가 골라볼게요. 요즘 많이 보는 작품부터 보여드릴게요. 끌리는 게 없으면 다른 장르로 바꿔줄게요.',
        cards: lightPicks(''), chips: ['더 보여줘', '다른 장르도 보여줘']};
    }
    if (/배고파|배고프|허기/.test(q)) {
      return {text: '배고플 땐 밥부터 챙겨요. 다 먹고 나면 가볍게 볼 공연도 골라드릴게요.',
        cards: [], chips: ['심심해', '이번 주말 공연']};
    }
    if (/졸려|졸립|잠\s*와|자고\s*싶/.test(q)) {
      return {text: '졸릴 땐 무리하지 말고 쉬어요. 잠 깨고 나면 가볍게 웃을 수 있는 작품으로 골라드릴게요.',
        cards: [], chips: ['웃고 싶어', '이번 주말 공연']};
    }
    if (/날씨|밥\s*먹/.test(q)) {
      return {text: '그건 제가 잘 모르지만, 공연 고르는 건 자신 있어요. 오늘 기분만 말해주면 맞는 작품 골라볼게요.',
        cards: [], chips: ['심심해', '이번 주말 공연']};
    }
    // 비슷한 거 / 또 추천: 방금 작품 장르로 이어서 추천
    if (/비슷한\s*(거|작품|공연)|또\s*추천|다른\s*것도\s*추천/.test(q)) {
      const focus = workById(aiContext.focusWorkId)
        || (aiContext.workIds || []).map(workById).filter(Boolean)[0];
      if (focus) {
        const alts = aiAllWorks().filter(w => w.id !== focus.id && w.genre === focus.genre
          && workStatus(w) !== 'ended' && !(aiContext.shown || []).includes(w.id))
          .sort((a, b) => (a.rank || 99) - (b.rank || 99)).slice(0, 6);
        if (alts.length) return {text: `'${focus.title}'랑 비슷한 분위기로 골라봤어요.`,
          cards: alts.map(w => aiWorkCard(w, aiReasonNote(w))), chips: ['더 보여줘', '다른 장르도 보여줘']};
      }
    }
    return null;
  }
  // 답변을 대화체로 다듬고 카드를 핵심 3개까지만 보여줍니다.
  function aiConversationalize(result, raw, q) {
    if (!result) return result;
    let text = String(result.text || '');
    text = text
      .replace(/조건으로 \d+개를 찾았어요\./, '이 정도 어때요?')
      .replace(/조건을 모두 만족하는 작품은 없어요\. 조건 하나를 풀어서 가장 가까운 작품을 보여드릴게요\./,
        '딱 맞는 건 없었지만, 가까운 걸로 골라봤어요.')
      .replace(/조건에 맞는 작품을 찾지 못했어요\. 대신 지금 인기 작품을 보여드릴게요\./,
        '음, 그 조건으로는 딱 맞는 게 없네요. 대신 요즘 많이 보는 작품은 어때요?')
      .replace(/회원님 취향과 맞는 순서로 정렬했어요\./, '취향에 맞을 만한 순서로 놓아봤어요.')
      .replace(/회원님 취향을 분석해서 골랐어요\./, '취향 보고 골라봤어요.')
      .replace(/이전 조건에서 (.+?)만 바꿔서 다시 찾았어요\./, '좋아요, $1만 바꿔서 다시 골라봤어요.')
      .replace(/방금 보여드린 작품을 조건에 맞게 다시 정렬했어요\./, '방금 작품들 순서만 바꿔봤어요.')
      .replace(/이어서 다른 작품도 보여드릴게요\./, '그럼 다른 작품도 보여드릴게요.')
      .replace(/딱 맞는 결과를 찾지 못했어요\. 대신 지금 인기 있는 작품을 보여드릴게요\. .*/,
        '음, 그건 제가 잘 못 찾겠어요. 대신 요즘 많이 보는 작품은 어때요? 기분이나 날짜로 말해줘도 돼요.');
    const empathy = /피곤|지쳤|힘들|스트레스/.test(q) ? '오늘 좀 지치셨나 봐요. '
      : /우울|슬퍼|울고/.test(q) ? '마음이 좀 가라앉은 날인가 봐요. '
      : /여자\s*친구|남자\s*친구|여친|남친|데이트|커플|연인/.test(q) ? '데이트로 볼 거 찾으시는구나. '
      : /부모님|엄마|아빠/.test(q) ? '부모님 모시고 볼 거 찾으시는구나. '
      : /기념일|내\s*생일|생일이야|생일인데/.test(q) ? '특별한 날이네요. '
      : /심심/.test(q) ? '심심할 땐 공연 한 편이 딱이죠. ' : '';
    if (empathy && !text.startsWith(empathy.trim().slice(0, 6))) text = empathy + text;
    const name = aiCallName();
    if (name && aiContext.turns > 1 && aiContext.turns % 3 === 0 && !text.includes(name)) {
      text = `${name}님, ${text.charAt(0).toLowerCase()}${text.slice(1)}`;
    }
    let cards = result.cards || [];
    let chips = [...(result.chips || [])];
    if (cards.length > 3) {
      aiContext.pendingCards = cards.slice(3);
      cards = cards.slice(0, 3);
      if (!/더 볼까요|더 보여/.test(text)) {
        text += /^[A-Za-z'"]/.test(text) && !/[가-힣]{4,}/.test(text.slice(0, 40))
          ? ' Here are the first three. Want more?'
          : ' 우선 이 세 개만 골라봤어요. 더 볼까요?';
      }
      chips = ['더 보여줘', ...chips.filter(c => c !== '더 보여줘')];
    } else {
      aiContext.pendingCards = [];
    }
    return {...result, text, cards, chips: [...new Set(chips)].slice(0, 3)};
  }

  // 날짜·요일·시간 질문은 공연 목록이 아니라 실제 날짜로 답합니다.
  function aiDateTimeAnswer(raw, q) {
    if (/운세|로또|사주/.test(q)) return null;
    if (/시작|공연\s*시간|상영\s*시간|회차/.test(q)
        && aiFindWorksInQuery(q.replace(/\s/g, '')).length) return null;
    const compact = q.replace(/\s/g, '');
    const watchIntent = /볼\s*수|뭐\s*볼|공연|뮤지컬|연극|영화|추천|데이트|예매|상영/.test(q);
    const days = ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일'];
    const fmt = d => `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 ${days[d.getDay()]}`;
    const now = new Date();
    const at = offset => { const d = new Date(now); d.setDate(d.getDate() + offset); return d; };
    // 날씨: 모른다고 솔직히, 공연 목록은 던지지 않음
    if (/날씨|기온|비\s*와|눈\s*와|추워|더워/.test(q) && !watchIntent) {
      return {text: '날씨는 제가 실시간으로 알 수가 없어요. 나가기 전에 날씨 앱 한 번 확인해줘요. 공연 고르는 건 도와드릴게요.',
        cards: [], chips: ['오늘 볼 수 있는 공연', '이번 주말 공연']};
    }
    // 며칠 남았어
    if (/며칠\s*남|몇\s*일\s*남|얼마나\s*남/.test(q)) {
      const target = /크리스마스|성탄/.test(q) ? new Date(now.getFullYear(), 11, 25)
        : /연말|새해|내년/.test(q) ? new Date(now.getFullYear() + (/내년/.test(q) ? 1 : 0), 0, 1)
        : /주말/.test(q) ? at((6 - now.getDay() + 7) % 7)
        : null;
      if (target) {
        const today0 = new Date(now); today0.setHours(0, 0, 0, 0);
        const diff = Math.round((new Date(target).setHours(0, 0, 0, 0) - today0) / 86400000);
        const label = /크리스마스|성탄/.test(q) ? '크리스마스' : /주말/.test(q) ? '이번 주말(토요일)' : '새해';
        return {text: diff === 0 ? `오늘이 ${label}이에요. ${fmt(now)}이에요.`
          : `${label}까지 ${diff}일 남았어요. 오늘은 ${fmt(now)}이에요.`,
          cards: [], chips: ['이번 주말 공연', '오늘 볼 수 있는 공연']};
      }
      if (!watchIntent) return {text: `뭐까지 며칠 남았는지 말해주면 세어볼게요. 오늘은 ${fmt(now)}이에요.`,
        cards: [], chips: ['크리스마스까지 며칠 남았어?', '주말까지 며칠 남았어?']};
    }
    const asksDate = /몇\s*일|무슨\s*요일|요일\s*(이|야|이지|알려)|날짜\s*(알려|뭐|이지|야)|오늘\s*(은|이)?\s*(몇|무슨|날짜)/.test(q)
      || /^(오늘|내일|어제|모레|그제|지금)\s*(몇일|며칠|무슨요일|요일)/.test(compact);
    const asksTime = /몇\s*시|현재\s*시간|지금\s*시간/.test(q);
    const asksYearMonth = /몇\s*년\s*(도|이지|이야|야)|올해\s*몇|이번\s*달\s*몇\s*월|몇\s*월\s*(이지|이야|야)/.test(q);
    if (!asksDate && !asksTime && !asksYearMonth) return null;
    if (watchIntent && !asksDate) return null; // "오늘 공연 몇시에 해?" 류는 기존 흐름
    const offset = /모레/.test(q) ? 2 : /내일/.test(q) ? 1 : /어제/.test(q) ? -1 : /그제|그저께/.test(q) ? -2 : 0;
    const label = offset === 2 ? '모레' : offset === 1 ? '내일' : offset === -1 ? '어제' : offset === -2 ? '그제' : '오늘';
    let text;
    if (asksTime && !asksDate) {
      const h = now.getHours(), m = now.getMinutes();
      text = `지금은 ${h < 12 ? '오전' : '오후'} ${h % 12 || 12}시${m ? ` ${m}분` : ''}이에요. 오늘은 ${fmt(now)}이고요.`;
    } else if (asksYearMonth && !asksDate) {
      text = `올해는 ${now.getFullYear()}년, 이번 달은 ${now.getMonth() + 1}월이에요. 오늘은 ${fmt(now)}이에요.`;
    } else {
      text = `${label}은 ${fmt(at(offset))}이에요.`;
      if (asksTime) text += ` 지금은 ${now.getHours()}시 ${now.getMinutes()}분이고요.`;
    }
    return {text, cards: [], chips: watchIntent ? [] : ['오늘 볼 수 있는 공연', '이번 주말 공연']};
  }

  // ---------- AI 강화: 배우 비교·최상급 / 맥락 참조 / 영어 / 무료 공연 ----------
  function aiFindActorsInQuery(compact) {
    const hits = allActors()
      .filter(a => a.name && a.name.length >= 2 && compact.includes(a.name.replace(/\s/g, '')))
      .map(a => {
        const name = a.name.replace(/\s/g, '');
        return {a, name, start: compact.indexOf(name), end: compact.indexOf(name) + name.length};
      })
      .sort((a, b) => b.name.length - a.name.length || a.start - b.start);
    const picked = [];
    for (const hit of hits) {
      // 옥주현 안의 주현처럼 긴 이름에 포함된 짧은 이름은 따로 세지 않습니다.
      if (picked.some(x => x.name === hit.name || (hit.start < x.end && x.start < hit.end))) continue;
      picked.push(hit);
    }
    return picked.sort((a, b) => a.start - b.start).map(x => x.a);
  }
  function aiActorCompareAnswer(raw, q) {
    const compact = q.replace(/\s/g, '');
    // 배우 최상급: "가장 나이 많은 배우", "키 가장 큰 배우", "작품 가장 많은 배우"
    if (/배우/.test(q) && /가장|제일|최연장|최연소|최고령/.test(q)) {
      let label = '', score = null, note = null, valid = null;
      if (/나이.*(많은|많)|연장|고령/.test(q)) { label = '나이가 가장 많은 배우'; score = a => aiActorAge(a) ?? -1; note = a => `${aiActorAge(a)}세`; valid = a => aiActorAge(a) != null; }
      else if (/나이.*(어린|적)|연소|어린/.test(q)) { label = '나이가 가장 어린 배우'; score = a => -(aiActorAge(a) ?? 999); note = a => `${aiActorAge(a)}세`; valid = a => aiActorAge(a) != null; }
      else if (/키.*(큰|크)|장신/.test(q)) { label = '키가 가장 큰 배우'; score = a => aiActorHeight(a) || 0; note = a => `키 ${aiActorHeight(a)}cm`; valid = a => !!aiActorHeight(a); }
      else if (/키.*(작은|작)|단신/.test(q)) { label = '키가 가장 작은 배우'; score = a => -(aiActorHeight(a) || 999); note = a => `키 ${aiActorHeight(a)}cm`; valid = a => !!aiActorHeight(a); }
      else if (/작품|필모|출연/.test(q)) { label = '등록된 대표작이 가장 많은 배우'; score = a => (a.works || []).length; note = a => `대표작 ${(a.works || []).length}편`; valid = a => (a.works || []).length > 0; }
      else if (/데뷔.*(빠른|오래|먼저)|경력/.test(q)) {
        const year = a => Number((String(a.debut || '').match(/(19|20)\d{2}/) || [])[0]) || 9999;
        label = '데뷔가 가장 빠른 배우'; score = a => -year(a); note = a => a.debut; valid = a => year(a) !== 9999;
      }
      if (score) {
        const pool = allActors().filter(valid);
        const ranked = [...pool].sort((a, b) => score(b) - score(a)).slice(0, 3);
        if (ranked.length) return {text: `씬업에 정보가 등록된 배우 ${pool.length}명 중 ${label}는 ${ranked[0].name} 배우예요. (${note(ranked[0])})`,
          cards: ranked.map(a => aiActorCard(a, note(a))), chips: ['인기 배우 보여줘', '이번 주말 공연']};
      }
    }
    // 배우 두 명 비교: "조승우랑 김준수 중 누가 더 나이 많아?"
    const actors = aiFindActorsInQuery(compact);
    if (actors.length >= 2 && /중|비교|누가|차이|vs|더|같|소속사|학교/.test(q)) {
      const [a, b] = actors.slice(0, 2);
      const debutYear = x => Number((String(x.debut || '').match(/(19|20)\d{2}/) || [])[0]) || 0;
      let metric = 'summary', label = '', value = null, fmt = null, higherWins = true;
      if (/소속사/.test(q)) {
        const same = a.agency && b.agency && a.agency === b.agency;
        return {text: same
          ? `네, 두 배우 모두 ${a.agency} 소속이에요.`
          : `아니요, 소속사가 달라요.\n· ${a.name}: ${a.agency || '소속사 정보 없음'}\n· ${b.name}: ${b.agency || '소속사 정보 없음'}`,
          cards: [a, b].map(x => aiActorCard(x, x.agency || '')), chips: ['인기 배우 보여줘']};
      }
      if (/나이|몇\s*살|연상|연하/.test(q)) { metric = 'age'; label = '나이가 더 많은 쪽'; value = x => aiActorAge(x); fmt = x => aiActorAge(x) != null ? `${aiActorAge(x)}세` : '나이 정보 없음'; }
      else if (/키/.test(q)) { metric = 'height'; label = '키가 더 큰 쪽'; value = x => aiActorHeight(x); fmt = x => aiActorHeight(x) ? `${aiActorHeight(x)}cm` : '키 정보 없음'; }
      else if (/작품|필모|출연/.test(q)) { metric = 'works'; label = '등록된 대표작이 더 많은 쪽'; value = x => (x.works || []).length; fmt = x => `대표작 ${(x.works || []).length}편`; }
      else if (/데뷔|경력/.test(q)) { metric = 'debut'; label = '데뷔가 더 빠른 쪽'; value = x => debutYear(x); fmt = x => x.debut || '데뷔 정보 없음'; higherWins = false; }
      const describe = x => [aiActorAge(x) != null ? `${aiActorAge(x)}세` : '',
        aiActorHeight(x) ? `키 ${aiActorHeight(x)}cm` : '',
        x.debut ? `데뷔 ${x.debut}` : '', `대표작 ${(x.works || []).length}편`,
        x.agency || ''].filter(Boolean).join(' · ');
      if (metric === 'summary') {
        return {text: `두 배우를 나란히 놓아봤어요.\n· ${a.name}: ${describe(a)}\n· ${b.name}: ${describe(b)}`,
          cards: [a, b].map(x => aiActorCard(x, describe(x))), chips: [`${a.name} 필모그래피`, `${b.name} 필모그래피`]};
      }
      const va = value(a), vb = value(b);
      if (va == null || vb == null || !va || !vb) {
        return {text: `한쪽 정보가 등록돼 있지 않아 정확히 비교하기 어려워요.\n· ${a.name}: ${fmt(a)}\n· ${b.name}: ${fmt(b)}`,
          cards: [a, b].map(x => aiActorCard(x, fmt(x))), chips: ['인기 배우 보여줘']};
      }
      if (va === vb) return {text: `${a.name} 배우와 ${b.name} 배우는 ${fmt(a)}로 같아요.`,
        cards: [a, b].map(x => aiActorCard(x, fmt(x))), chips: ['인기 배우 보여줘']};
      const winner = (higherWins ? va > vb : va < vb) ? a : b;
      return {text: `${label}은 ${winner.name} 배우예요.\n· ${a.name}: ${fmt(a)}\n· ${b.name}: ${fmt(b)}`,
        cards: [a, b].map(x => aiActorCard(x, fmt(x))), chips: [`${winner.name} 필모그래피`, '인기 배우 보여줘']};
    }
    return null;
  }
  function aiContextReferenceAnswer(raw, q) {
    const compact = q.replace(/\s/g, '');
    const contextWorks = (aiContext.workIds || []).map(workById).filter(Boolean);
    const contextActors = (aiContext.actorIds || []).map(actorById).filter(Boolean);
    const focusWork = workById(aiContext.focusWorkId) || contextWorks[0];
    const focusActor = actorById(aiContext.focusActorId) || contextActors[0];
    // 왜 추천했는지 설명
    if (/왜\s*(추천|골랐|이걸)|추천\s*이유|근거가\s*뭐|이유는/.test(q)) {
      if (!contextWorks.length) return {text: '아직 추천해드린 작품이 없어서 이유를 말씀드리긴 어려워요. 기분이나 날짜를 말해주면 골라보고, 왜 골랐는지도 같이 설명할게요.',
        cards: [], chips: ['이번 주말 공연', '내 취향 추천해줘']};
      const parts = aiConditionParts(aiContext.cond || {});
      const first = contextWorks[0];
      return {text: `${parts.length ? `${parts.join(' + ')} 조건에 맞으면서 ` : ''}지금 많이 보는 순서로 골랐어요. 예를 들어 '${first.title}'은 ${aiWorkReasonFor(first, aiContext.cond || {})} 쪽이라 앞에 놓았어요. 다른 기준으로 보고 싶으면 "더 싼 거"처럼 말해줘요.`,
        cards: contextWorks.slice(0, 3).map(w => aiWorkCard(w, aiWorkReasonFor(w, aiContext.cond || {}))),
        chips: ['더 싼 거 보여줘', '다른 장르도 보여줘']};
    }
    // 방금 목록 안에서 최상급: "그중에서 제일 싼 거"
    if (/그중|그\s*중|방금|여기서/.test(q) && /가장|제일/.test(q) && contextWorks.length) {
      let label = '인기가 가장 높은 작품', score = w => -(w.rank || 99), note = w => w.rank ? `인기 ${w.rank}위` : aiReasonNote(w);
      if (/싼|저렴/.test(q)) { label = '가장 저렴한 작품'; score = w => -(aiMinPrice(w) || Infinity); note = w => `최저 ${money(aiMinPrice(w))}`; }
      else if (/비싼/.test(q)) { label = '가장 비싼 작품'; score = w => aiMinPrice(w); note = w => `최저 ${money(aiMinPrice(w))}`; }
      else if (/평점|별점/.test(q)) { label = '평점이 가장 높은 작품'; score = w => aiWorkRating(w); note = w => `평점 ${aiWorkRating(w).toFixed(1)}`; }
      else if (/짧은/.test(q)) { label = '가장 짧은 작품'; score = w => -(aiRuntimeMinutes(w) || Infinity); note = w => w.runtime || ''; }
      const ranked = [...contextWorks].filter(w => score(w) > -Infinity && score(w) !== 0)
        .sort((a, b) => score(b) - score(a));
      if (ranked.length) return {text: `방금 작품 중 ${label}은 '${ranked[0].title}'이에요. (${note(ranked[0])})`,
        cards: ranked.slice(0, 3).map(w => aiWorkCard(w, note(w))), chips: ['더 보여줘', '이번 주말 공연']};
    }
    if (/학생\s*할인|조기예매\s*할인|재관람\s*할인/.test(q) && !aiFindWorksInQuery(compact).length) return null;
    const explicitRef = /그\s*배우|그\s*작품|그\s*공연|그거|그것|방금|아까|(첫|두|세|네|다섯|\d)\s*(번째|째|번)/.test(q);
    if (!explicitRef && /티켓|수령|매진|잔여석|예매\s*가능|취소|환불|양도/.test(q)) return null;
    if (!explicitRef && /(캐스팅|프리뷰|막공|첫공|초연|재연|앙코르|넘버|인터미션|커튼콜).*(뭐|뜻|의미)/.test(q)) return null;
    const ordinalMap = {'첫': 0, '1': 0, '두': 1, '2': 1, '세': 2, '3': 2, '네': 3, '4': 3, '다섯': 4, '5': 4};
    const ordinalMatch = q.match(/(첫|두|세|네|다섯|\d)\s*(?:번째|째|번)/);
    const isLast = /마지막\s*(거|작품|공연|배우)/.test(q);
    const actorPronoun = /그\s*배우|그분|그\s*사람|방금\s*배우|아까\s*배우/.test(q);
    const workPronoun = /그\s*작품|그\s*공연|그\s*뮤지컬|그\s*연극|그\s*영화|그거|그것|방금\s*거|아까\s*거/.test(q)
      && !/그거\s*말고|그것\s*말고/.test(q);
    const namedWork = aiFindWorksInQuery(compact).length > 0;
    const namedActor = aiFindActorsInQuery(compact).length > 0;
    const aspect = /얼마|가격|어디서|장소|언제|기간|줄거리|내용|캐스팅|누가\s*나와|러닝타임|몇\s*분|등급|평점|할인|좌석|예매|몇\s*살|나이|소속|학교|학력|데뷔|키|소개|필모|비슷한|자세히|보여줘/.test(q);
    const hasContext = !!(focusWork || focusActor);
    const bareAspect = !namedWork && !namedActor && aspect && compact.length <= 16
      && !/가장|제일|평균|통계|몇\s*(명|개|편)|너|전체/.test(q)
      && !/추천|공연\s*보여|작품\s*보여|배우\s*보여/.test(q)
      && (hasContext || /얼마|어디서|몇\s*살|소속사/.test(q));
    if (!ordinalMatch && !isLast && !actorPronoun && !workPronoun && !bareAspect) return null;
    const clarify = kind => ({text: kind === 'actor'
      ? '어느 배우를 말하는 건지 아직 모르겠어요. 배우 이름을 말해주거나, 배우를 먼저 찾아본 뒤에 "그 배우"라고 해줘요.'
      : '어느 작품을 말하는 건지 아직 모르겠어요. 작품 이름을 말해주거나, 먼저 추천을 받아본 뒤에 "첫 번째 거"처럼 말해줘요.',
      cards: [], chips: kind === 'actor' ? ['인기 배우 보여줘'] : ['이번 주말 공연', '내 취향 추천해줘']});
    // 배우 참조
    if (actorPronoun || (ordinalMatch && /배우/.test(q)) || (bareAspect && /몇\s*살|나이|소속|학교|학력|데뷔|필모|키|신체/.test(q) && contextActors.length)) {
      const idx = ordinalMatch ? (ordinalMap[ordinalMatch[1]] ?? 0) : 0;
      const actor = ordinalMatch ? contextActors[idx] : focusActor;
      if (!actor) return clarify('actor');
      if (/비슷한/.test(q)) return aiCastingAnswer(`${actor.name}랑 비슷한 배우 추천해줘`, aiNorm(`${actor.name}랑 비슷한 배우 추천해줘`));
      if (/필모|출연작|작품\s*목록/.test(q)) {
        const deep = aiActorDeepAnswer(`${actor.name} 필모그래피`, aiNorm(`${actor.name} 필모그래피`));
        if (deep) return deep;
      }
      const synthetic = `${actor.name} ${raw.replace(/그\s*배우|그분|그\s*사람|방금\s*배우|아까\s*배우/g, '')}`;
      const qa = aiQuestionAnswer(synthetic, aiNorm(synthetic));
      if (qa) return qa;
      return {text: `${actor.name} 배우예요. ${actor.desc || actor.role || ''}`,
        cards: [aiActorCard(actor, actor.education || actor.agency || '')],
        chips: [`${actor.name} 필모그래피`, '같이 출연한 배우 보여줘']};
    }
    // 작품 참조
    const idx = isLast ? contextWorks.length - 1 : ordinalMatch ? (ordinalMap[ordinalMatch[1]] ?? 0) : 0;
    const work = (ordinalMatch || isLast) ? contextWorks[idx] : focusWork;
    if (!work) return clarify('work');
    if (/예매/.test(q) && /어떻게|방법|어디|할래|하고/.test(q)) {
      return {text: `'${work.title}' 카드를 누르면 상세에서 기간·가격·캐스팅을 볼 수 있고, 예매 버튼으로 외부 예매처로 이동해요. 실시간 잔여석은 예매처에서 확인하는 게 정확해요.`,
        cards: [aiWorkCard(work, aiReasonNote(work))], chips: ['내 찜 알려줘', '이번 주말 공연']};
    }
    const synthetic = `${work.title} ${raw.replace(/그\s*작품|그\s*공연|그거|그것|방금\s*거|아까\s*거|(첫|두|세|네|다섯|\d)\s*(번째|째|번)\s*(거|작품|공연)?/g, '')}`;
    const qa = aiQuestionAnswer(synthetic, aiNorm(synthetic));
    if (qa && aspect) return qa;
    const extra = SHOW_INFO[work.id] || {};
    const synopsis = extra.synopsis || work.long || work.desc || '';
    return {text: `'${work.title}' 말씀이시죠. ${genreById(work.genre).name} ${work.type}이고 ${workStatusLabel(work)} 상태예요.${synopsis ? ` ${synopsis}` : ''}`,
      cards: [aiWorkCard(work, aiReasonNote(work))],
      chips: ['그 작품 얼마야?', '그 작품 어디서 해?', '비슷한 작품 추천해줘']};
  }
  function aiFreeShowAnswer(raw, q) {
    if (!/무료/.test(q) || !/공연|작품|뮤지컬|연극|티켓|영화/.test(q)) return null;
    const explicitFree = aiAllWorks().filter(w => {
      const prices = ((SHOW_INFO[w.id] || {}).prices || []).map(p => Number(p.price));
      return prices.length && prices.every(p => p === 0);
    });
    if (explicitFree.length) return {text: '무료로 등록된 작품이 있어요.',
      cards: explicitFree.slice(0, 3).map(w => aiWorkCard(w, '무료')), chips: ['이번 주말 공연']};
    const cheapest = aiAllWorks().filter(w => workStatus(w) === 'current' && aiMinPrice(w) > 0)
      .sort((a, b) => aiMinPrice(a) - aiMinPrice(b)).slice(0, 3);
    return {text: '씬업에 무료라고 등록된 공연은 아직 없어요. 가격 정보가 없는 작품을 무료라고 볼 수는 없어서, 대신 지금 볼 수 있는 작품 중 가장 저렴한 쪽을 보여드릴게요.',
      cards: cheapest.map(w => aiWorkCard(w, `최저 ${money(aiMinPrice(w))}`)),
      chips: ['5만원 이하 공연', '이번 주말 공연']};
  }
  function aiEnglishAnswer(raw, q) {
    if (!/[a-z]/.test(q)) return null;
    const who = q.match(/who is ([a-z][a-z \-]*)/);
    if (who) {
      const key = who[1].replace(/[^a-z]/g, '');
      const actor = allActors().find(a => String(a.id || '').replace(/-/g, '') === key);
      if (actor) return {text: `${actor.name} is an actor on scene up. ${actor.role || ''}`,
        cards: [aiActorCard(actor, actor.agency || actor.education || '')], chips: [`${actor.name} 필모그래피`]};
    }
    // English work questions by slug: "how much is Rebecca", "where is Chicago"
    const enWork = aiAllWorks().find(w => {
      const slug = String(w.id || '').replace(/-/g, ' ');
      const head = slug.split(' ')[0];
      return (slug.length >= 4 && q.includes(slug)) || (head.length >= 4 && new RegExp(`\\b${head}\\b`).test(q));
    });
    if (enWork && /how much|price|ticket|where|when|runtime|how long|who is in|who stars|stars in|cast/.test(q)) {
      const extra = SHOW_INFO[enWork.id] || {};
      let text;
      if (/how much|price|ticket/.test(q)) {
        const prices = (extra.prices && extra.prices.length) ? extra.prices
          : (enWork.price ? [{grade: 'ticket', price: enWork.price}] : []);
        text = prices.length
          ? `Tickets for '${enWork.title}' are ${prices.map(x => `${x.grade} ${money(x.price)}`).join(', ')}.`
          : `Ticket prices for '${enWork.title}' are not listed on scene up yet.`;
      } else if (/where/.test(q)) {
        text = enWork.venue ? `'${enWork.title}' plays at ${enWork.venue}${extra.venueAddress ? ` (${extra.venueAddress})` : ''}.`
          : `The venue for '${enWork.title}' is not listed yet.`;
      } else if (/runtime|how long/.test(q)) {
        text = enWork.runtime ? `'${enWork.title}' runs ${enWork.runtime}${extra.intermission ? ` with a ${extra.intermission} intermission` : ''}.`
          : `The runtime for '${enWork.title}' is not listed yet.`;
      } else if (/who is in|who stars|stars in|cast/.test(q)) {
        const cast = castingNames(enWork);
        text = cast.length ? `'${enWork.title}' stars ${cast.slice(0, 6).join(', ')}${cast.length > 6 ? ` and ${cast.length - 6} more` : ''}.`
          : `Casting for '${enWork.title}' is not listed yet.`;
      } else {
        text = `'${enWork.title}' runs ${enWork.date || enWork.releaseDate || 'on dates not listed yet'}${enWork.venue ? ` at ${enWork.venue}` : ''}.`;
      }
      return {text, cards: [aiWorkCard(enWork, aiReasonNote(enWork))], chips: ['이번 주말 공연']};
    }
    if (!/recommend|suggest|popular|best|cheap|what.*watch|show me|looking for|weekend|romantic|musical|play|movie|shows?/.test(q)) return null;
    const cond = aiParseConditions(raw, q);
    if (!cond.status && !cond.date && !cond.month) cond.status = 'current';
    if (/popular|best|hot/.test(q)) cond.sort = 'rank';
    if (/cheap|budget/.test(q)) cond.sort = 'priceAsc';
    const list = aiSortWorks(aiFilterWorks(cond), cond).slice(0, 6);
    if (!list.length) return {text: 'I could not find a match for that yet. Here are popular shows on scene up right now.',
      cards: aiPopularCards([], 3), chips: ['이번 주말 공연', '내 취향 추천해줘'], cond};
    return {text: 'Here are some picks from scene up for you.',
      cards: list.map(w => aiWorkCard(w, aiWorkReasonFor(w, cond))),
      chips: ['더 보여줘', '이번 주말 공연'], cond};
  }
  // ---------- AI 강화 (2026-12-13 22:09 실행): 빈틈 질문 보완 ----------
  // 인터미션 유무·캐스팅 스케줄·포스터/상세·예매율·표 유무·후기 평가,
  // 연령대+성별/키/출신 배우, 같은 학교·같은 작품 배우, 작품명 기준 비슷 추천,
  // 비 오는 날·퇴근 후·평일 저녁·주말 낮·새해·내년, 통계·사용법·일상 질문.
  function aiExtraAnswer(raw, q) {
    const compact = q.replace(/\s/g, '');
    const works = aiFindWorksInQuery(compact);
    const work = works.length ? works[0] : null;
    const actor = aiFindActorInQuery(compact);
    const current = () => aiAllWorks().filter(w => workStatus(w) === 'current')
      .sort((a, b) => (a.rank || 99) - (b.rank || 99));
    const pick = (list, note) => list.slice(0, 3).map(w => aiWorkCard(w, note ? note(w) : aiReasonNote(w)));

    // 일상·사용법·통계 (씬업 일반 안내로 흘러가기 전에 구체적으로 답합니다)
    if (/뭐\s*먹|먹을까|맛집|배고픈데\s*뭐/.test(q) && !work) {
      return {text: '먹는 건 제가 골라드리기 어렵지만, 공연 보고 나오면 근처에서 한 끼 하기 좋은 동네가 많아요. 대학로·혜화나 강남 쪽 공연을 골라드릴까요? 아니면 오늘 기분으로 작품부터 정해볼까요?',
        cards: [], chips: ['대학로 공연', '강남에서 볼 공연', '오늘 공연 추천해줘']};
    }
    if (/포인트.*(어떻게|쓰|사용|쌓|모으|적립)/.test(q)) {
      return {text: '포인트는 가입할 때 주는 게 아니라 예매 완료나 후기 작성 같은 활동으로 쌓여요. 보유 포인트와 쿠폰은 마이페이지 "포인트 · 쿠폰"에서 확인할 수 있고, 쿠폰 사용 조건은 각 쿠폰에 적힌 내용을 따라요. 현금으로 바꿀 수는 없어요.',
        cards: [], chips: ['내 포인트 알려줘', '후기 어떻게 써']};
    }
    if (/쿠폰/.test(q) && !/내\s*쿠폰/.test(q)) {
      return {text: '쿠폰은 마이페이지 "포인트 · 쿠폰"에서 볼 수 있어요. 가입만으로는 지급되지 않고, 예매나 후기 같은 활동으로 모을 수 있어요. 로그인해야 확인할 수 있어요.',
        cards: [], chips: ['내 쿠폰 알려줘', '포인트 어떻게 쌓아']};
    }
    if (/다크\s*모드|어두운\s*모드|야간\s*모드/.test(q)) {
      return {text: '씬업에는 따로 켜는 다크모드 설정이 아직 없어요. 밤에 눈이 부시면 기기 화면 밝기를 낮추거나 브라우저의 어두운 테마를 써보세요. 다른 사용법도 물어보세요.',
        cards: [], chips: ['검색 어떻게 해', '언어 바꿀 수 있어']};
    }
    if (/검색\s*(어떻게|방법)|필터\s*(어떻게|방법|쓰)/.test(q)) {
      return {text: '홈 위쪽 검색창에 작품명이나 배우 이름을 치면 바로 찾을 수 있어요. 장르 페이지에서는 뮤지컬·연극·영화와 장르로 걸러볼 수 있고, 저한테 "로맨스 뮤지컬 추천해줘"처럼 말해도 찾아드려요.',
        cards: [], chips: ['로맨스 뮤지컬 추천해줘', '인기 배우 보여줘']};
    }
    if (/장르\s*(몇\s*개|수|종류)/.test(q)) {
      return {text: `씬업 장르는 ${DATA.genres.length}개예요. ${DATA.genres.map(g => g.name).join(', ')}로 나눠서 볼 수 있어요. 어떤 장르가 끌리세요?`,
        cards: [], chips: DATA.genres.slice(0, 3).map(g => `${g.name} 추천해줘`)};
    }
    if (/공연장\s*(몇\s*개|수)|극장\s*몇\s*개/.test(q)) {
      const venues = [...new Set(DATA.shows.map(w => w.venue).filter(Boolean))];
      return {text: `씬업 작품에 등록된 공연장은 ${venues.length}곳이에요. 대학로·강남처럼 동네로 말해주면 그쪽 공연만 골라드릴게요.`,
        cards: [], chips: ['대학로 공연', '강남에서 볼 공연']};
    }
    const dayCount = q.match(/(오늘|내일|모레).*(공연|작품|영화).*(몇\s*개|몇\s*편)/);
    if (dayCount) {
      const add = dayCount[1] === '오늘' ? 0 : dayCount[1] === '내일' ? 1 : 2;
      const day = new Date(); day.setHours(0, 0, 0, 0); day.setDate(day.getDate() + add);
      const list = aiAllWorks().filter(w => {
        const {start, end} = workDateRange(w);
        return start && (w.isMovie ? (start <= day && w.status !== '종영') : (start <= day && (!end || end >= day)));
      }).sort((a, b) => (a.rank || 99) - (b.rank || 99));
      return {text: `${dayCount[1]} 볼 수 있는 작품은 ${list.length}개예요. 그중 많이 찾는 순서로 보여드릴게요.`,
        cards: pick(list), chips: [`${dayCount[1]} 공연 추천해줘`, '이번 주말 공연']};
    }
    if (/(랭킹|인기\s*순위|순위).*(보여|알려|뭐|1위|일위)|1위\s*(뭐|작품|공연)/.test(q) && !work) {
      const list = aiAllWorks().filter(w => workStatus(w) !== 'ended')
        .sort((a, b) => (a.rank || 99) - (b.rank || 99));
      return {text: list.length ? `지금 인기 순위 1위는 '${list[0].title}'예요. 위쪽 순서로 보여드릴게요.` : '순위 정보가 아직 없어요.',
        cards: pick(list, w => w.rank ? `인기 ${w.rank}위` : ''), chips: ['더 보여줘', '이번 주말 공연']};
    }
    if (/랜덤|무작위/.test(q) && /추천|골라|뽑아|작품|공연/.test(q)) {
      const pool = current();
      const shuffled = [...pool].sort(() => Math.random() - 0.5).slice(0, 3);
      return {text: '랜덤으로 뽑아봤어요. 마음에 안 들면 다시 뽑아드릴게요.',
        cards: pick(shuffled), chips: ['랜덤으로 다시 뽑아줘', '내 취향 추천해줘']};
    }
    if (/공연\s*(보러\s*)?가고\s*싶|공연\s*보고\s*싶|보러\s*가고\s*싶다/.test(q) && !work && !actor) {
      return {text: '좋아요, 그럼 같이 골라볼까요? 요즘 많이 보는 작품부터 보여드릴게요. 기분이나 날짜를 말해주면 더 좁혀드릴 수 있어요.',
        cards: pick(current()), chips: ['이번 주말 공연', '데이트할 때 볼 거', '혼자 보기 좋은 공연']};
    }
    if (/새해|신년|1월\s*1일/.test(q) && /공연|작품|뮤지컬|연극|영화|볼/.test(q)) {
      const now = new Date();
      const day = new Date(now.getMonth() === 0 && now.getDate() === 1 ? now.getFullYear() : now.getFullYear() + 1, 0, 1);
      const list = aiAllWorks().filter(w => {
        const {start, end} = workDateRange(w);
        return start && start <= day && (!end || end >= day);
      }).sort((a, b) => (a.rank || 99) - (b.rank || 99));
      return {text: list.length ? `새해 첫날(${day.getFullYear()}년 1월 1일)에도 볼 수 있는 작품이에요.` : '새해 첫날에 맞는 작품을 아직 찾지 못했어요. 연말에 볼 수 있는 작품부터 보여드릴게요.',
        cards: pick(list.length ? list : current()), chips: ['연말 공연 추천', '이번 주말 공연']};
    }
    if (/내년/.test(q) && /공연|작품|뮤지컬|연극|영화/.test(q)) {
      const year = new Date().getFullYear() + 1;
      const list = aiAllWorks().filter(w => workYear(w) === year)
        .sort((a, b) => (a.rank || 99) - (b.rank || 99));
      return {text: list.length ? `${year}년 작품 ${list.length}개를 찾았어요.` : `${year}년 작품은 아직 등록된 게 없어요. 지금 볼 수 있는 작품부터 보여드릴게요.`,
        cards: pick(list.length ? list : current()), chips: ['이번 주말 공연', '곧 개막하는 공연']};
    }
    if (/비\s*오는\s*날|비올\s*때|장마|우산/.test(q) && /공연|작품|뮤지컬|연극|영화|볼|추천/.test(q)) {
      const list = current().filter(w => ['healing', 'drama', 'romance'].includes(w.genre));
      return {text: '비 오는 날엔 실내에서 잔잔하게 몰입하는 작품이 좋죠. 따뜻하고 차분한 쪽으로 골라봤어요.',
        cards: pick(list.length ? list : current()), chips: ['잔잔한 공연', '혼자 보기 좋은 공연']};
    }
    if (/퇴근/.test(q) && /공연|작품|뮤지컬|연극|영화|볼|추천/.test(q)) {
      const list = current().filter(w => !w.isMovie)
        .sort((a, b) => (aiRuntimeMinutes(a) || 999) - (aiRuntimeMinutes(b) || 999));
      return {text: '퇴근하고 가볍게 보기 좋게, 러닝타임이 짧은 쪽부터 골라봤어요. 오늘 저녁 회차는 작품 상세에서 확인해줘요.',
        cards: pick(list, w => aiRuntimeMinutes(w) ? `러닝타임 ${aiRuntimeMinutes(w)}분` : ''), chips: ['짧은 공연 추천', '오늘 공연 추천해줘']};
    }
    if (/평일\s*(저녁|공연|밤)|평일에도/.test(q) && !work) {
      const list = current().filter(w => /평일|화|수|목|금/.test((SHOW_INFO[w.id] || {}).schedule || ''));
      return {text: list.length ? '평일 회차가 등록된 작품이에요. 요일별 시간은 카드에서 확인해줘요.' : '평일 회차 정보가 등록된 작품을 찾지 못했어요. 지금 볼 수 있는 작품부터 보여드릴게요.',
        cards: pick(list.length ? list : current(), w => (SHOW_INFO[w.id] || {}).schedule || ''), chips: ['주말 낮 공연', '이번 주말 공연']};
    }
    if (/주말\s*낮|낮\s*공연|마티네/.test(q) && !/마티네.*(뭐|뜻)/.test(q) && !work) {
      const list = current().filter(w => /낮|토|일|주말/.test((SHOW_INFO[w.id] || {}).schedule || ''));
      return {text: list.length ? '주말 낮 회차가 등록된 작품이에요. 정확한 시간은 작품 상세에서 확인해줘요.' : '낮 회차 정보가 등록된 작품을 찾지 못했어요. 이번 주말에 볼 수 있는 작품부터 보여드릴게요.',
        cards: pick(list.length ? list : current(), w => (SHOW_INFO[w.id] || {}).schedule || ''), chips: ['이번 주말 공연', '평일 저녁 공연']};
    }
    if (/마티네.*(뭐|뜻|의미)/.test(q)) {
      return {text: '마티네는 낮에 하는 공연 회차예요. 보통 주말 낮 공연을 그렇게 불러요. 주말 낮에 볼 작품도 골라드릴까요?',
        cards: [], chips: ['주말 낮 공연', '이번 주말 공연']};
    }
    if (/긴\s*공연|길게\s*보는|러닝타임\s*긴/.test(q) && /추천|공연|작품/.test(q) && !work && !/제일|가장/.test(q)) {
      const list = current().filter(w => aiRuntimeMinutes(w) >= 150)
        .sort((a, b) => aiRuntimeMinutes(b) - aiRuntimeMinutes(a));
      return {text: list.length ? '러닝타임이 긴 작품부터 보여드릴게요. 푹 빠져서 보기 좋은 쪽이에요.' : '긴 작품 정보를 찾지 못했어요. 인기 작품부터 보여드릴게요.',
        cards: pick(list.length ? list : current(), w => aiRuntimeMinutes(w) ? `러닝타임 ${aiRuntimeMinutes(w)}분` : ''), chips: ['짧은 공연 추천', '인터미션 없는 공연']};
    }

    // 작품명을 콕 집은 질문
    if (work) {
      const extra = SHOW_INFO[work.id] || {};
      if (/인터미션|쉬는\s*시간/.test(q) && !/(뭐|뜻|의미)/.test(q)) {
        const im = extra.intermission;
        return {text: im === '없음' ? `'${work.title}'은 인터미션 없이 ${work.runtime || ''} 쭉 이어져요.`
            : im ? `'${work.title}'은 인터미션이 ${im} 있어요.${work.runtime ? ` 러닝타임은 ${work.runtime}이에요.` : ''}`
            : `'${work.title}' 인터미션 정보는 씬업에 따로 등록돼 있지 않아요.${work.runtime ? ` 러닝타임은 ${work.runtime}으로 등록돼 있어요.` : ''}`,
          cards: [aiWorkCard(work, im ? `인터미션 ${im}` : '')], chips: [`${work.title} 몇 시에 시작해`, `${work.title} 할인 있어`]};
      }
      if (/캐스팅\s*(스케줄|표|일정)|스케줄표|날짜별\s*캐스팅/.test(q)) {
        const cast = (extra.casting && extra.casting.length) ? extra.casting : (work.cast || []).map(name => ({name}));
        const castText = cast.slice(0, 6).map(c => c.role ? `${c.role} 역 ${c.name}` : c.name).join(', ');
        return {text: castText
            ? `'${work.title}' 캐스팅은 ${castText} 배우예요. 날짜별 캐스팅표는 씬업에 등록돼 있지 않아서, 보고 싶은 배우가 나오는 날은 예매처에서 확인해줘요.${extra.schedule ? ` 공연 시간은 ${extra.schedule}예요.` : ''}`
            : `'${work.title}' 캐스팅 정보가 아직 등록돼 있지 않아요.`,
          cards: [aiWorkCard(work)], chips: [`${work.title} 몇 시에 시작해`, `${work.title} 예매 어디서 해`]};
      }
      if (/포스터|상세\s*(정보|페이지)?\s*(보여|알려)|정보\s*보여/.test(q)) {
        return {text: `'${work.title}'은 ${genreById(work.genre).name} ${work.type}이고 ${workStatusLabel(work)} 상태예요.${work.venue ? ` ${work.venue}에서` : ''}${work.date ? ` ${work.date} 일정이에요.` : ' 해요.'} 카드를 누르면 포스터와 상세를 볼 수 있어요.`,
          cards: [aiWorkCard(work)], chips: [`${work.title} 줄거리 알려줘`, `${work.title} 얼마야`]};
      }
      if (/예매율/.test(q)) {
        const rate = Number(work.rating);
        return {text: work.isMovie && rate > 10
            ? `'${work.title}' 예매율은 ${rate}%로 등록돼 있어요. 실시간 수치는 예매처에서 확인해줘요.`
            : `'${work.title}' 예매율은 씬업에 등록돼 있지 않아요.${work.rank ? ` 대신 인기 순위는 ${work.rank}위예요.` : ''}${aiWorkRating(work) ? ` 평점은 ${aiWorkRating(work)}점이에요.` : ''}`,
          cards: [aiWorkCard(work)], chips: ['인기 순위 보여줘', `${work.title} 평점`]};
      }
      if (/표\s*있|티켓\s*있|자리\s*있|남은\s*표|잔여/.test(q)) {
        return {text: `'${work.title}' 남은 표는 실시간 정보라 씬업에서 확인할 수 없어요. 작품 상세에서 예매 버튼을 누르면 예매처에서 남은 좌석을 바로 볼 수 있어요.`,
          cards: [aiWorkCard(work)], chips: [`${work.title} 예매 어디서 해`, `${work.title} 할인 있어`]};
      }
      if (/잼써|재밌|재미있|볼만|후기\s*어때|평가\s*어때|괜찮아\?/.test(q) && !/추천/.test(q)) {
        const rating = aiWorkRating(work);
        return {text: rating
            ? `'${work.title}' 평점은 ${rating}점이에요${work.rank ? `, 인기 순위는 ${work.rank}위고요` : ''}. ${rating >= 4.5 ? '반응이 좋은 편이라 기대해도 좋을 것 같아요.' : '취향이 갈릴 수 있으니 줄거리도 한 번 보고 정해보세요.'} 실제 후기는 작품 상세에서 볼 수 있어요.`
            : `'${work.title}' 평점 정보는 아직 등록돼 있지 않아요. 줄거리나 캐스팅으로 취향에 맞을지 같이 봐드릴게요.`,
          cards: [aiWorkCard(work, rating ? `평점 ${rating}점` : '')], chips: [`${work.title} 줄거리 알려줘`, `${work.title} 캐스팅 알려줘`]};
      }
      if (/비슷한\s*(작품|공연|거|것)|같은\s*느낌/.test(q)) {
        const list = aiAllWorks().filter(w => w.id !== work.id && w.genre === work.genre && workStatus(w) !== 'ended')
          .sort((a, b) => (a.rank || 99) - (b.rank || 99));
        return {text: list.length ? `'${work.title}'이랑 비슷한 분위기(${genreById(work.genre).name})로 골라봤어요.` : `'${work.title}'이랑 비슷한 작품을 찾지 못했어요. 인기 작품부터 보여드릴게요.`,
          cards: pick(list.length ? list : current(), () => '비슷한 분위기'), chips: ['더 보여줘', '다른 장르도 보여줘']};
      }
    }

    // 배우를 콕 집은 관계 질문
    if (actor && !actor.castOnly) {
      if (/같은\s*학교|동문|학교\s*선후배/.test(q)) {
        const school = String(actor.education || actor.school || '').split(/[,\s]/).find(s => /(대학교|고등학교|예술학교)/.test(s)) || '';
        const list = school ? allActors().filter(a => a.id !== actor.id
          && `${a.education || ''} ${a.school || ''}`.includes(school)) : [];
        return {text: !school ? `${actor.name} 배우 학력 정보가 등록돼 있지 않아서 같은 학교 출신을 찾기 어려워요.`
            : list.length ? `${actor.name} 배우와 같은 ${school} 출신 배우 ${list.length}명을 찾았어요.`
            : `${school} 출신으로 등록된 다른 배우는 아직 없어요.`,
          cards: list.slice(0, 3).map(a => aiActorCard(a, a.education || a.school || '')),
          chips: [`${actor.name} 학력`, '인기 배우 보여줘']};
      }
      if (/같은\s*작품|함께\s*(나온|출연)|같이\s*(나온|출연)/.test(q)) {
        const names = [...new Set(aiAllWorks()
          .filter(w => castingNames(w).includes(actor.name))
          .flatMap(w => castingNames(w)).filter(n => n !== actor.name))];
        const list = names.map(n => allActors().find(a => a.name === n)).filter(Boolean);
        return {text: list.length ? `${actor.name} 배우와 씬업 등록 작품에 함께 출연한 배우예요.`
            : `${actor.name} 배우와 함께 출연한 배우 정보가 씬업 작품에 아직 없어요.`,
          cards: list.slice(0, 3).map(a => aiActorCard(a, '함께 출연')), chips: [`${actor.name} 출연 공연`, '인기 배우 보여줘']};
      }
    }

    // 조건만 말한 배우 찾기 (추천/보여줘 같은 동사가 없어도 답합니다)
    if (/배우/.test(q) && !actor) {
      const decade = q.match(/(\d)0대/);
      const gender = /여배우|여자|여성/.test(q) ? 'female' : /남배우|남자|남성/.test(q) ? 'male' : '';
      const heightM = q.match(/키\s*(\d{3})\s*(?:cm)?\s*(이상|넘는|초과|이하|미만)/);
      const regionM = q.match(/(서울|부산|대구|인천|광주|대전|울산|세종|제주|경기|강원|충북|충남|전북|전남|경북|경남)\s*출신/);
      if ((decade && gender) || heightM || regionM || /가장\s*젊은|제일\s*젊은/.test(q)) {
        let list = allActors();
        const labels = [];
        if (/가장\s*젊은|제일\s*젊은/.test(q)) {
          list = list.map(a => [a, aiActorAge(a)]).filter(([, age]) => age != null)
            .sort((x, y) => x[1] - y[1]).map(([a]) => a);
          const top = list[0];
          return {text: top ? `씬업에 정보가 등록된 배우 중 가장 젊은 배우는 ${top.name} 배우예요. (${aiActorAge(top)}세)` : '나이 정보가 등록된 배우가 없어요.',
            cards: list.slice(0, 3).map(a => aiActorCard(a, `${aiActorAge(a)}세`)), chips: ['가장 나이 많은 배우', '인기 배우 보여줘']};
        }
        if (decade) {
          const base = Number(decade[1]) * 10;
          list = list.filter(a => { const age = aiActorAge(a); return age != null && age >= base && age <= base + 9; });
          labels.push(`${base}대`);
        }
        if (gender) { list = list.filter(a => a.gender === gender); labels.push(gender === 'female' ? '여자' : '남자'); }
        if (heightM) {
          const h = Number(heightM[1]);
          const over = /이상|넘는|초과/.test(heightM[2]);
          list = list.filter(a => { const v = aiActorHeight(a); return v != null && (over ? v >= h : v <= h); })
            .sort((a, b) => over ? aiActorHeight(b) - aiActorHeight(a) : aiActorHeight(a) - aiActorHeight(b));
          labels.push(`키 ${h}cm ${heightM[2]}`);
        }
        if (regionM) {
          list = list.filter(a => aiActorBirthplace(a).includes(regionM[1])
            || String(a.birth || '').includes(regionM[1]));
          labels.push(`${regionM[1]} 출신`);
        }
        const note = a => [aiActorAge(a) != null ? `${aiActorAge(a)}세` : '',
          aiActorHeight(a) ? `${aiActorHeight(a)}cm` : '', aiActorBirthplace(a)].filter(Boolean).join(' · ');
        return {text: list.length ? `${labels.join(' ')} 배우 ${list.length}명을 찾았어요.` : `${labels.join(' ')} 배우로 등록된 분이 아직 없어요. 조건을 바꿔서 물어보세요.`,
          cards: list.slice(0, 3).map(a => aiActorCard(a, note(a))), chips: ['인기 배우 보여줘', '대학생 배우 보여줘']};
      }
    }

    // 영어: 캐스팅·아이 동반
    if (/who\s*(stars|is in|plays)|cast\s*of/.test(q) && work) {
      const extra = SHOW_INFO[work.id] || {};
      const cast = (extra.casting && extra.casting.length) ? extra.casting : (work.cast || []).map(name => ({name}));
      return {text: cast.length
          ? `'${work.title}' stars ${cast.slice(0, 5).map(c => c.role ? `${c.name} as ${c.role}` : c.name).join(', ')}.`
          : `Cast info for '${work.title}' is not registered on scene up yet.`,
        cards: [aiWorkCard(work)], chips: []};
    }
    if (/for\s*kids|for\s*children|family\s*show/.test(q)) {
      const list = current().filter(w => aiGradeAge(w) <= 8);
      return {text: 'Here are family-friendly picks kids can watch too.',
        cards: pick(list.length ? list : current(), w => w.grade || ''), chips: []};
    }
    return null;
  }
  // ---------- AI 강화 2: 생일·세대·관계·관람 예절·기념일 ----------
  // ---------- AI 강화 (2026-12-13 22:30 실행): 계산·요일·연령·상황 빈틈 보완 ----------
  // 할인율 적용가 계산, 요일별 회차 찾기(schedule 파싱), 배우 별자리·띠(생일 계산),
  // N살 아이 관람 등급, 임산부·어르신 동반, 유형 평균가 비교, 첫 공연 입문,
  // 팬미팅·퇴근길 정직 안내, 소개팅·프로포즈 상황, 영어 최상급·내일 공연.
  function aiPlusAnswer(raw, q) {
    const compact = q.replace(/\s/g, '');
    const works = aiFindWorksInQuery(compact);
    const work = works.length ? works[0] : null;
    const actors = aiFindActorsInQuery(compact);
    const actor = actors.length ? actors[0] : null;
    const current = () => aiAllWorks().filter(w => workStatus(w) === 'current')
      .sort((a, b) => (a.rank || 99) - (b.rank || 99));
    const pick = (list, note) => list.slice(0, 3).map(w => aiWorkCard(w, note ? note(w) : aiReasonNote(w)));

    // 할인율 적용가 계산: "레베카 20% 할인하면 얼마", "반값이면 얼마"
    const rateM = q.match(/(\d{1,2})\s*%\s*(할인|적용)/) || (/반값/.test(q) ? [null, '50'] : null);
    if (work && rateM && /얼마|가격|되면|하면|적용/.test(q)) {
      const rate = Number(rateM[1]);
      const extra = SHOW_INFO[work.id] || {};
      const prices = (extra.prices && extra.prices.length) ? extra.prices
        : (work.price ? [{grade: '기본', price: work.price}] : []);
      if (prices.length && rate > 0 && rate < 100) {
        const calc = prices.map(p => `${p.grade} ${money(p.price)} → ${money(Math.round(p.price * (100 - rate) / 100))}`).join(', ');
        return {text: `'${work.title}'에 ${rate}% 할인을 적용하면 ${calc}예요. 실제 할인 적용 좌석과 조건은 예매처에서 확인해줘요.`,
          cards: [aiWorkCard(work, `${rate}% 할인 적용가 계산`)],
          chips: [`${work.title} 할인 있어`, `${work.title} 두명 가면 얼마`]};
      }
    }

    // 요일별 회차 찾기: "금요일 저녁 공연", "토요일 낮 공연", "월요일 공연 있어"
    const dayM = q.match(/(월|화|수|목|금|토|일)요일/);
    if (dayM && /공연|작품|뮤지컬|연극|볼|추천|있어|해/.test(q) && !work && !/몇|무슨\s*요일|요일이야/.test(q)) {
      const day = dayM[1];
      const dayOrder = '월화수목금토일';
      const hasDay = schedule => {
        const s = String(schedule || '').replace(/\([^)]*\)/g, '').replace(/단,.*$/, '');
        if (!s) return false;
        if (/평일/.test(s) && '월화수목금'.includes(day)) return true;
        if (/주말/.test(s) && '토일'.includes(day)) return true;
        const range = s.match(/([월화수목금토일])\s*[~\-]\s*([월화수목금토일])/g) || [];
        for (const r of range) {
          const [a, b] = r.replace(/\s/g, '').split(/[~\-]/);
          if (dayOrder.indexOf(day) >= dayOrder.indexOf(a) && dayOrder.indexOf(day) <= dayOrder.indexOf(b)) return true;
        }
        return s.includes(day);
      };
      const list = current().filter(w => hasDay((SHOW_INFO[w.id] || {}).schedule));
      const when = /저녁|밤/.test(q) ? ' 저녁' : /낮|오후/.test(q) ? ' 낮' : '';
      if (list.length) {
        return {text: `${day}요일${when} 회차가 등록된 작품 ${list.length}개를 찾았어요. 요일별 정확한 시간은 카드 아래 일정에서 확인해줘요.`,
          cards: list.slice(0, 6).map(w => aiWorkCard(w, (SHOW_INFO[w.id] || {}).schedule || '')),
          chips: ['이번 주말 공연', '평일 저녁 공연']};
      }
      return {text: `${day}요일 회차가 등록된 작품을 찾지 못했어요. 공연은 보통 월요일에 쉬는 곳이 많아요. 다른 요일이나 이번 주말 작품부터 보여드릴게요.`,
        cards: pick(current()), chips: ['이번 주말 공연', '금요일 저녁 공연']};
    }

    // 배우 별자리·띠: 생일에서 계산 (등록 안 된 생일은 지어내지 않음)
    if (actor && /별자리|띠|무슨\s*띠/.test(q)) {
      const m = String(actor.birth || '').match(/(\d{4})년\s*(\d{1,2})월\s*(\d{1,2})일/);
      if (!m) return {text: `${actor.name} 배우 생일 정보가 등록돼 있지 않아서 별자리·띠를 계산하기 어려워요.`,
        cards: [aiActorCard(actor)], chips: [`${actor.name} 몇 살이야`, '인기 배우 보여줘']};
      const [, y, mo, d] = m.map(Number);
      const signs = [[1,19,'염소자리'],[2,18,'물병자리'],[3,20,'물고기자리'],[4,19,'양자리'],[5,20,'황소자리'],
        [6,21,'쌍둥이자리'],[7,22,'게자리'],[8,22,'사자자리'],[9,22,'처녀자리'],[10,22,'천칭자리'],
        [11,22,'전갈자리'],[12,21,'사수자리'],[12,31,'염소자리']];
      const sign = signs.find(([sm, sd]) => mo < sm || (mo === sm && d <= sd))[2];
      const zodiac = ['쥐','소','호랑이','토끼','용','뱀','말','양','원숭이','닭','개','돼지'][(y - 4) % 12];
      return {text: `${actor.name} 배우는 ${y}년 ${mo}월 ${d}일생이라 ${sign}이고, ${zodiac}띠예요.`,
        cards: [aiActorCard(actor, `${sign} · ${zodiac}띠`)],
        chips: [`${actor.name} 몇 살이야`, '오늘 생일인 배우']};
    }

    // N살 아이 관람: "8살 아이 볼 수 있는 공연" (배우 이름 오인 방지)
    const kidM = q.match(/(\d{1,2})\s*살/);
    if (kidM && /아이|아기|어린이|아들|딸|조카|볼\s*수|관람/.test(q) && !actor) {
      const age = Number(kidM[1]);
      const list = current().filter(w => aiGradeAge(w) <= age)
        .sort((a, b) => (a.genre === 'family' ? 0 : 1) - (b.genre === 'family' ? 0 : 1)
          || (a.rank || 99) - (b.rank || 99));
      return {text: list.length
          ? `${age}살 아이도 관람 등급상 볼 수 있는 작품 ${list.length}개를 찾았어요. 아이 동반 조건은 작품마다 다를 수 있으니 예매 전에 한 번만 확인해줘요.`
          : `${age}살 관람 등급에 맞는 작품을 지금 찾지 못했어요. 가족이랑 보기 좋은 작품부터 보여드릴게요.`,
        cards: pick(list.length ? list : current().filter(w => w.genre === 'family'),
          w => w.grade ? `관람 등급 ${w.grade}` : ''),
        chips: ['아이랑 볼 공연', '가족이랑 볼 공연']};
    }

    // 임산부·어르신 동반: 정직 안내 + 짧고 인터미션 있는 작품
    if (/임산부|임신/.test(q) && !work) {
      const list = current().filter(w => !w.isMovie)
        .sort((a, b) => (aiRuntimeMinutes(a) || 999) - (aiRuntimeMinutes(b) || 999));
      return {text: '임산부 관람 제한은 작품마다 따로 정해져 있지 않은 경우가 많지만, 큰 소리나 섬광 효과가 있는 작품은 예매처 공지를 확인하는 게 좋아요. 오래 앉아 있기 부담스럽지 않게 러닝타임이 짧은 쪽부터 골라봤어요. 통로 쪽 좌석을 고르면 중간에 나가기도 편해요.',
        cards: pick(list, w => aiRuntimeMinutes(w) ? `러닝타임 ${aiRuntimeMinutes(w)}분` : ''),
        chips: ['짧은 공연 추천', '인터미션 있는 공연']};
    }
    if (/어르신|할머니|할아버지|노인/.test(q) && /공연|작품|모시고|볼|추천/.test(q) && !work) {
      const list = current().filter(w => ['drama', 'healing', 'history'].includes(w.genre) && aiGradeAge(w) <= 12);
      return {text: '어르신 모시고 볼 거 찾으시는구나. 잔잔하게 몰입할 수 있고 관람 등급도 무난한 쪽으로 골라봤어요.',
        cards: pick(list.length ? list : current()), chips: ['부모님 모시고 갈 공연', '잔잔한 공연']};
    }

    // 유형 평균가 비교·평균 가격 통계
    const avgPrice = type => {
      const list = current().filter(w => w.type === type && aiMinPrice(w) > 0);
      return list.length ? {n: list.length, avg: Math.round(list.reduce((s, w) => s + aiMinPrice(w), 0) / list.length)} : null;
    };
    if (/뮤지컬/.test(q) && /연극/.test(q) && /비싸|싸|가격|얼마/.test(q) && !work) {
      const mu = avgPrice('뮤지컬'), pl = avgPrice('연극');
      if (mu && pl) {
        const dearer = mu.avg >= pl.avg ? '뮤지컬' : '연극';
        return {text: `지금 공연 중인 작품의 최저가 평균으로는 뮤지컬 ${mu.n}개가 평균 ${money(mu.avg)}, 연극 ${pl.n}개가 평균 ${money(pl.avg)}이라 ${dearer} 쪽이 더 비싼 편이에요. 작품마다 차이가 크니, 저렴한 쪽부터 보고 싶으면 말해줘요.`,
          cards: [], chips: ['5만원 이하 공연', '대학로 연극 싼 거']};
      }
    }
    if (/평균\s*(티켓\s*)?가격|티켓\s*평균/.test(q) && !work) {
      const parts = ['뮤지컬', '연극', '영화'].map(t => [t, avgPrice(t)]).filter(([, v]) => v);
      if (parts.length) return {text: `지금 볼 수 있는 작품 최저가 평균은 ${parts.map(([t, v]) => `${t} ${money(v.avg)}(${v.n}개)`).join(', ')}예요. 좌석 등급에 따라 실제 가격은 달라져요.`,
        cards: [], chips: ['싼 공연 추천해줘', '가장 비싼 공연']};
    }

    // 첫 공연 입문: "첫 뮤지컬 추천", "연극 입문"
    if (/첫\s*(뮤지컬|연극|공연)|입문/.test(q) && !work) {
      const type = /연극/.test(q) ? '연극' : /뮤지컬/.test(q) ? '뮤지컬' : '';
      const list = current().filter(w => !type || w.type === type)
        .sort((a, b) => (aiWorkRating(b) || 0) - (aiWorkRating(a) || 0) || (a.rank || 99) - (b.rank || 99));
      return {text: `첫 ${type || '공연'}이면 많이들 보고 평점도 좋은 작품부터 시작하는 게 실패가 적어요. 그런 순서로 골라봤어요.`,
        cards: pick(list, w => aiWorkRating(w) ? `평점 ${aiWorkRating(w)}점 · ${aiReasonNote(w)}` : aiReasonNote(w)),
        chips: ['이번 주말 공연', '데이트할 때 볼 거']};
    }

    // 팬미팅·팬사인회·퇴근길: 등록 정보 없음 정직 안내
    if (/팬미팅|팬\s*사인회|팬싸|퇴근길|사인회/.test(q)) {
      const who = actor ? `${actor.name} 배우 ` : '';
      return {text: `${who}팬미팅·사인회·퇴근길 일정은 씬업에 등록돼 있지 않아요. 소속사 공식 공지나 작품 예매처 공지에서 확인해야 정확해요.${actor ? ` 대신 ${actor.name} 배우 출연작은 바로 보여드릴 수 있어요.` : ''}`,
        cards: actor ? [aiActorCard(actor, actor.agency || '')] : [],
        chips: actor ? [`${actor.name} 출연 공연`, '인기 배우 보여줘'] : ['인기 배우 보여줘', '이번 주말 공연']};
    }

    // 소개팅·프로포즈 상황 추천
    if (/소개팅|프로포즈|고백/.test(q) && !work) {
      const list = current().filter(w => ['romance', 'healing', 'comedy'].includes(w.genre));
      const label = /프로포즈|고백/.test(q) ? '프로포즈처럼 특별한 날엔' : '소개팅 자리엔';
      return {text: `${label} 너무 무겁지 않으면서 이야깃거리가 남는 작품이 좋죠. 로맨스·힐링 쪽으로 골라봤어요.`,
        cards: pick(list.length ? list : current()), chips: ['데이트할 때 볼 거', '로맨스 뮤지컬 추천해줘']};
    }

    // 영어 최상급·내일 공연
    if (/[a-z]/.test(q) && !work) {
      const superM = q.match(/cheapest|most expensive|longest|shortest|highest rated|best rated/);
      if (superM && /show|musical|play|movie|ticket/.test(q)) {
        const kind = superM[0];
        const score = /cheap/.test(kind) ? w => -aiMinPrice(w)
          : /expensive/.test(kind) ? w => aiMinPrice(w)
          : /longest/.test(kind) ? w => aiRuntimeMinutes(w)
          : /shortest/.test(kind) ? w => -(aiRuntimeMinutes(w) || 9999)
          : w => aiWorkRating(w) || 0;
        const pool = current().filter(w => (/cheap|expensive/.test(kind) ? aiMinPrice(w) > 0
          : /longest|shortest/.test(kind) ? aiRuntimeMinutes(w) > 0 : aiWorkRating(w) > 0));
        const list = [...pool].sort((a, b) => score(b) - score(a));
        if (list.length) return {text: `The ${kind} show on scene up right now is '${list[0].title}'. Here are the top picks in that order.`,
          cards: pick(list, w => /cheap|expensive/.test(kind) ? `from ${money(aiMinPrice(w))}`
            : /longest|shortest/.test(kind) ? `${aiRuntimeMinutes(w)} min` : `rating ${aiWorkRating(w)}`),
          chips: ['이번 주말 공연', '더 보여줘']};
      }
      if (/tomorrow/.test(q) && /show|musical|play|movie|watch/.test(q)) {
        const day = new Date(); day.setHours(0, 0, 0, 0); day.setDate(day.getDate() + 1);
        const list = aiAllWorks().filter(w => {
          const {start, end} = workDateRange(w);
          return start && start <= day && (!end || end >= day) && workStatus(w) !== 'ended';
        }).sort((a, b) => (a.rank || 99) - (b.rank || 99));
        return {text: list.length ? 'Here are shows you can catch tomorrow on scene up.'
            : 'I could not find a show for tomorrow yet. Here are popular shows right now.',
          cards: pick(list.length ? list : current()), chips: ['이번 주말 공연', '더 보여줘']};
      }
    }
    return null;
  }
  function aiMoreAnswer(raw, q) {
    const compact = q.replace(/\s/g, '');
    const works = aiFindWorksInQuery(compact);
    const work = works.length ? works[0] : null;
    const actors = aiFindActorsInQuery(compact);
    const actor = actors.length ? actors[0] : null;
    const current = () => aiAllWorks().filter(w => workStatus(w) === 'current')
      .sort((a, b) => (a.rank || 99) - (b.rank || 99));
    const pick = (list, note) => list.slice(0, 3).map(w => aiWorkCard(w, note ? note(w) : aiReasonNote(w)));
    const birthOf = a => {
      const m = String(a.birth || '').match(/(\d{4})년\s*(\d{1,2})월\s*(\d{1,2})일/);
      return m ? {year: +m[1], month: +m[2], day: +m[3]} : null;
    };
    const debutYear = a => {
      const m = String(a.debut || '').match(/(\d{4})년/);
      return m ? +m[1] : null;
    };
    const onDate = day => aiAllWorks().filter(w => {
      const {start, end} = workDateRange(w);
      return start && start <= day && (!end || end >= day) && workStatus(w) !== 'ended';
    }).sort((a, b) => (a.rank || 99) - (b.rank || 99));

    // 생일 배우: 오늘 / N월 (기념일 장르 추천으로 새지 않게)
    if (/생일/.test(q) && /배우/.test(q) && !actor) {
      const now = new Date();
      const monthM = q.match(/(\d{1,2})\s*월/);
      const month = /오늘/.test(q) ? now.getMonth() + 1 : monthM ? +monthM[1] : null;
      const day = /오늘/.test(q) ? now.getDate() : null;
      if (month) {
        const list = allActors().map(a => [a, birthOf(a)])
          .filter(([, b]) => b && b.month === month && (!day || b.day === day))
          .sort((x, y) => x[1].day - y[1].day);
        const label = day ? `오늘(${month}월 ${day}일) 생일인 배우` : `${month}월 생일인 배우`;
        return {text: list.length
            ? `${label}가 ${list.length}명 있어요. ${list.slice(0, 4).map(([a, b]) => `${a.name}(${b.month}/${b.day})`).join(', ')}${list.length > 4 ? ' 같은 분들이에요.' : '예요.'}`
            : `${label}는 씬업에 등록된 정보로는 없어요. 생일이 등록되지 않은 배우도 있으니, 다른 달도 물어보세요.`,
          cards: list.slice(0, 3).map(([a, b]) => aiActorCard(a, `${b.month}월 ${b.day}일생`)),
          chips: ['오늘 생일인 배우', `${(month % 12) + 1}월 생일 배우`]};
      }
    }

    // 세대·데뷔 연도 배우 찾기
    const genM = q.match(/(\d{4})\s*년대생/);
    if (genM && /배우/.test(q) && !actor) {
      const base = Math.floor(+genM[1] / 10) * 10;
      const list = allActors().filter(a => { const b = birthOf(a); return b && b.year >= base && b.year <= base + 9; })
        .sort((a, b) => (birthOf(a).year - birthOf(b).year));
      return {text: list.length ? `${base}년대생 배우 ${list.length}명을 찾았어요.` : `${base}년대생으로 등록된 배우가 아직 없어요.`,
        cards: list.slice(0, 3).map(a => aiActorCard(a, `${birthOf(a).year}년생 · ${aiActorAge(a)}세`)),
        chips: ['인기 배우 보여줘', '30대 여자 배우']};
    }
    const debutM = q.match(/(\d{4})\s*년\s*(이후|부터|이전|전에|대)?\s*데뷔/);
    if (debutM && /배우/.test(q) && !actor) {
      const year = +debutM[1];
      const mode = debutM[2] || '';
      const list = allActors().filter(a => {
        const y = debutYear(a); if (!y) return false;
        if (mode === '대') return y >= year && y <= year + 9;
        if (mode === '이전' || mode === '전에') return y < year;
        return y >= year;
      }).sort((a, b) => debutYear(b) - debutYear(a));
      const label = mode === '대' ? `${year}년대 데뷔 배우` : `${year}년 ${mode === '이전' || mode === '전에' ? '이전' : '이후'} 데뷔 배우`;
      return {text: list.length ? `${label} ${list.length}명을 찾았어요. 최근 데뷔 순으로 보여드릴게요.` : `${label}로 등록된 분이 아직 없어요.`,
        cards: list.slice(0, 3).map(a => aiActorCard(a, `${debutYear(a)}년 데뷔`)),
        chips: ['인기 배우 보여줘', '가장 젊은 배우']};
    }
    if (actor && /데뷔\s*몇\s*년차|몇\s*년차/.test(q)) {
      const y = debutYear(actor);
      return {text: y ? `${actor.name} 배우는 ${y}년에 데뷔해서 올해로 ${new Date().getFullYear() - y + 1}년차예요. 데뷔작은 ${actor.debut}로 등록돼 있어요.`
          : `${actor.name} 배우 데뷔 연도 정보가 등록돼 있지 않아요.`,
        cards: [aiActorCard(actor, actor.debut || '')], chips: [`${actor.name} 대표작 뭐야`, `${actor.name} 출연 공연`]};
    }

    // 두 배우 같은 역할 / 두 작품 겹치는 배우
    if (actors.length >= 2 && /같은\s*역할|같은\s*역|같은\s*배역/.test(q)) {
      const [a1, a2] = actors;
      const rolesOf = name => {
        const map = new Map();
        aiAllWorks().forEach(w => {
          const cast = (SHOW_INFO[w.id] || {}).casting || [];
          cast.filter(c => c.name === name && c.role).forEach(c => map.set(c.role, w.title));
        });
        return map;
      };
      const r1 = rolesOf(a1.name), r2 = rolesOf(a2.name);
      const shared = [...r1.keys()].filter(r => r2.has(r));
      return {text: shared.length
          ? `네, ${a1.name} 배우와 ${a2.name} 배우는 둘 다 ${shared.map(r => `${r} 역`).join(', ')}을 맡은 적이 있어요. 씬업 캐스팅 정보 기준이에요.`
          : `씬업 캐스팅 정보로는 ${a1.name} 배우와 ${a2.name} 배우가 같은 역할을 맡은 기록을 찾지 못했어요. 등록되지 않은 과거 공연까지는 제가 알 수 없어요.`,
        cards: [aiActorCard(a1, [...r1.keys()].slice(0, 2).join(' · ')), aiActorCard(a2, [...r2.keys()].slice(0, 2).join(' · '))],
        chips: [`${a1.name} 출연 공연`, `${a2.name} 출연 공연`]};
    }
    if (works.length >= 2 && /같은\s*배우|겹치는\s*배우|둘\s*다\s*나오|공통/.test(q)) {
      const [w1, w2] = works;
      const common = castingNames(w1).filter(n => castingNames(w2).includes(n));
      return {text: common.length
          ? `'${w1.title}'과 '${w2.title}'에 둘 다 나오는 배우는 ${common.join(', ')}예요.`
          : `씬업 캐스팅 정보로는 '${w1.title}'과 '${w2.title}'에 겹치는 배우가 없어요.`,
        cards: [aiWorkCard(w1), aiWorkCard(w2)], chips: [`${w1.title} 캐스팅 알려줘`, `${w2.title} 캐스팅 알려줘`]};
    }

    // 작품 제작사·총 회차
    if (work && /제작사|제작\s*어디|어디서\s*만들|기획사/.test(q)) {
      const extra = SHOW_INFO[work.id] || {};
      const maker = extra.producer || extra.host || '';
      return {text: maker ? `'${work.title}' 제작은 ${maker} 쪽으로 등록돼 있어요.`
          : `'${work.title}' 제작사 정보는 씬업에 따로 등록돼 있지 않아요.`,
        cards: [aiWorkCard(work, maker)], chips: [`${work.title} 연출 누구야`, `${work.title} 캐스팅 알려줘`]};
    }
    if (work && /총\s*몇\s*회|몇\s*회\s*공연|회차\s*몇|몇\s*번\s*공연/.test(q)) {
      const extra = SHOW_INFO[work.id] || {};
      return {text: `'${work.title}' 총 공연 횟수는 씬업에 등록돼 있지 않아서 세어드리긴 어려워요.${work.date ? ` 공연 기간은 ${work.date}이고요.` : ''}${extra.schedule ? ` 공연 시간은 ${extra.schedule}예요.` : ''} 정확한 회차는 예매처에서 확인해줘요.`,
        cards: [aiWorkCard(work, work.date || '')], chips: [`${work.title} 막공 언제야`, `${work.title} 몇 시에 시작해`]};
    }

    // 공연 기간 최상급 (러닝타임과 헷갈리지 않게)
    if (/공연\s*기간.*(제일|가장)\s*(긴|길)|기간이?\s*(제일|가장)\s*긴/.test(q) && !work) {
      const list = aiAllWorks().filter(w => aiDurationDays(w) > 0 && workStatus(w) !== 'ended')
        .sort((a, b) => aiDurationDays(b) - aiDurationDays(a));
      return {text: list.length ? `공연 기간이 가장 긴 작품은 '${list[0].title}'이에요. (${aiDurationDays(list[0])}일 공연)` : '공연 기간 정보가 있는 작품을 찾지 못했어요.',
        cards: pick(list, w => `${aiDurationDays(w)}일 공연`), chips: ['곧 끝나는 공연', '러닝타임 제일 긴 공연']};
    }

    // 이번 달·다음 주 개막/막공
    const spanM = q.match(/(이번\s*달|다음\s*달|이번\s*주|다음\s*주).*(개막|막공|끝나|시작)/);
    if (spanM && /공연|작품|뮤지컬|연극/.test(q) && !work) {
      const now = new Date(); now.setHours(0, 0, 0, 0);
      let from, to;
      if (/달/.test(spanM[1])) {
        const add = /다음/.test(spanM[1]) ? 1 : 0;
        from = new Date(now.getFullYear(), now.getMonth() + add, 1);
        to = new Date(now.getFullYear(), now.getMonth() + add + 1, 0);
      } else {
        const dow = (now.getDay() + 6) % 7;
        from = new Date(now); from.setDate(now.getDate() - dow + (/다음/.test(spanM[1]) ? 7 : 0));
        to = new Date(from); to.setDate(from.getDate() + 6);
      }
      const closing = /막공|끝나/.test(spanM[2]);
      const list = aiAllWorks().filter(w => {
        const {start, end} = workDateRange(w);
        const d = closing ? end : start;
        return d && d >= from && d <= to;
      }).sort((a, b) => {
        const da = closing ? workDateRange(a).end : workDateRange(a).start;
        const db = closing ? workDateRange(b).end : workDateRange(b).start;
        return da - db;
      });
      const fmt = d => `${d.getMonth() + 1}월 ${d.getDate()}일`;
      return {text: list.length
          ? `${spanM[1].replace(/\s/g, '')} ${closing ? '막공인' : '개막하는'} 작품 ${list.length}개를 찾았어요. ${closing ? '끝나는' : '시작하는'} 순서로 보여드릴게요.`
          : `${spanM[1].replace(/\s/g, '')} ${closing ? '막공인' : '개막하는'} 작품은 씬업에 등록된 게 없어요. 지금 볼 수 있는 작품부터 보여드릴게요.`,
        cards: pick(list.length ? list : current(), w => {
          const d = closing ? workDateRange(w).end : workDateRange(w).start;
          return d ? `${closing ? '막공' : '개막'} ${fmt(d)}` : '';
        }),
        chips: ['곧 끝나는 공연', '곧 개막하는 공연']};
    }

    // 고정 기념일 공연 (설날처럼 음력인 날은 날짜를 지어내지 않습니다)
    const fixedDays = [
      [/밸런타인|발렌타인/, 1, 14, '밸런타인데이(2월 14일)'],
      [/화이트\s*데이/, 2, 14, '화이트데이(3월 14일)'],
      [/어버이\s*날/, 4, 8, '어버이날(5월 8일)'],
      [/할로윈/, 9, 31, '할로윈(10월 31일)'],
      [/빼빼로/, 10, 11, '빼빼로데이(11월 11일)'],
      [/크리스마스/, 11, 25, '크리스마스(12월 25일)']
    ];
    const fixed = fixedDays.find(([re]) => re.test(q));
    if (fixed && /공연|작품|뮤지컬|연극|볼|추천/.test(q) && !/이브/.test(q)) {
      const now = new Date();
      let day = new Date(now.getFullYear(), fixed[1], fixed[2]);
      if (day < new Date(now.getFullYear(), now.getMonth(), now.getDate())) day = new Date(now.getFullYear() + 1, fixed[1], fixed[2]);
      const list = onDate(day);
      return {text: list.length ? `${fixed[3]}에 볼 수 있는 작품이에요. 데이트나 선물로도 좋을 것 같아요.`
          : `${fixed[3]}에 맞는 작품을 아직 찾지 못했어요. 지금 볼 수 있는 작품부터 보여드릴게요.`,
        cards: pick(list.length ? list : current()), chips: ['데이트할 때 볼 거', '이번 주말 공연']};
    }
    if (/설날|추석/.test(q) && /공연|작품|볼/.test(q)) {
      const name = /설날/.test(q) ? '설날' : '추석';
      return {text: `${name}은 음력이라 해마다 날짜가 달라서, 정확한 날짜를 말해주면 그날 볼 수 있는 작품을 바로 골라드릴게요. 일단 지금 볼 수 있는 작품부터 보여드릴게요.`,
        cards: pick(current()), chips: ['이번 주말 공연', '가족이랑 볼 공연']};
    }
    if (/졸업|입학/.test(q) && /선물|공연|작품/.test(q)) {
      const list = current().filter(w => ['healing', 'romance', 'comedy'].includes(w.genre));
      return {text: '졸업 선물로는 가볍게 웃거나 따뜻하게 남는 작품이 좋죠. 그런 쪽으로 골라봤어요.',
        cards: pick(list.length ? list : current()), chips: ['데이트할 때 볼 거', '가족이랑 볼 공연']};
    }

    // 배우 되는 법·오디션·티켓팅 팁 (일반 안내, 수치 지어내지 않기)
    if (/(뮤지컬\s*)?배우\s*(되는|되려면|되고\s*싶)|연기\s*배우려면|오디션\s*(준비|팁|어떻게)/.test(q)) {
      return {text: '배우를 꿈꾸는군요. 보통은 연기·노래·춤 기본기를 꾸준히 쌓고, 학교나 극단·제작사 오디션 공고를 챙겨보는 순서로 준비해요. 씬업에서는 배우로 등록 신청을 할 수 있고, 다른 배우들의 프로필과 출연작을 보면서 어떤 길을 걸었는지 참고할 수 있어요.',
        cards: [], chips: ['배우 신청 어떻게 해', '인기 배우 보여줘']};
    }
    if (/티켓팅|피켓팅/.test(q)) {
      return {text: '티켓팅은 예매 오픈 시간을 미리 확인하고, 예매처 로그인과 결제 수단을 미리 준비해두는 게 기본이에요. 원하는 날짜·좌석 등급을 1순위와 2순위로 정해두면 망설이는 시간을 줄일 수 있어요. 작품명을 말해주면 티켓 오픈 일정이 등록돼 있는지 확인해드릴게요.',
        cards: [], chips: ['레베카 티켓 오픈', '인기 순위 보여줘']};
    }

    // 관람 예절·현장 안내 FAQ
    if (/앙코르|앵콜/.test(q) && !work) {
      return {text: '앙코르는 공연이 끝난 뒤 관객 요청에 응해 추가로 보여주는 무대예요. 뮤지컬은 보통 커튼콜로 마무리하고, 앙코르가 있는지는 작품과 회차마다 달라요.',
        cards: [], chips: ['커튼콜 촬영 돼?', '이번 주말 공연']};
    }
    if (/(r|s|a|vip)석.*(차이|뭐가\s*달라)|좌석\s*등급.*차이/i.test(q)) {
      const extra = work ? (SHOW_INFO[work.id] || {}) : {};
      const prices = extra.prices && extra.prices.length
        ? extra.prices.map(p => `${p.grade} ${Number(p.price).toLocaleString()}원`).join(', ') : '';
      return {text: `좌석 등급은 보통 무대와 가깝고 중앙에 가까울수록 높은 등급(VIP·R석)이고, 멀거나 옆쪽일수록 S·A석으로 나뉘어요. 정확한 위치는 공연장마다 달라서 예매처 좌석 배치도를 확인하는 게 좋아요.${prices ? ` '${work.title}'은 ${prices}예요.` : ''}`,
        cards: work ? [aiWorkCard(work)] : [], chips: ['레베카 좌석 추천', '싼 공연 추천해줘']};
    }
    if (/예매\s*수수료|수수료\s*얼마/.test(q) && !/취소/.test(q)) {
      return {text: '예매 수수료는 예매처와 결제 방식마다 달라서 씬업에 등록돼 있지 않아요. 결제 단계에서 최종 금액으로 확인할 수 있어요. 작품명을 말해주면 좌석 등급별 가격과 등록된 할인은 알려드릴게요.',
        cards: [], chips: ['레베카 얼마야', '레베카 할인 있어']};
    }
    if (/당일\s*예매|현장\s*(구매|예매|판매)/.test(q)) {
      return {text: '당일 예매와 현장 구매 가능 여부는 작품과 예매처마다 달라요. 보통 공연 시작 몇 시간 전까지 온라인 예매가 열리고, 현장 판매는 잔여석이 있을 때만 해요. 작품명을 말해주면 예매 마감 정보가 등록돼 있는지 확인해드릴게요.',
        cards: [], chips: ['오늘 공연 추천해줘', '레베카 표 있어?']};
    }
    if (/신분증/.test(q)) {
      return {text: '일반 예매 티켓은 보통 예매 번호나 모바일 티켓으로 수령해요. 다만 학생·복지 할인처럼 자격 확인이 필요한 할인은 신분증이나 증빙을 요구할 수 있어요. 예매처 안내를 확인해줘요.',
        cards: [], chips: ['학생 할인 있어?', '레베카 티켓 어디서 받아']};
    }
    if (/물\s*마셔|음료\s*마셔|생수/.test(q) && !work) {
      return {text: '객석에서는 보통 뚜껑 있는 생수만 허용되고, 다른 음료와 음식은 제한되는 경우가 많아요. 공연장마다 다르니 입장 전 안내를 확인해줘요.',
        cards: [], chips: ['음식 반입 돼', '공연장 예절 알려줘']};
    }
    if (/휴대폰|핸드폰|스마트폰/.test(q) && /꺼|끄|사용|봐도|켜/.test(q)) {
      return {text: '공연 중에는 휴대폰을 무음이나 비행기 모드로 해두는 게 예절이에요. 화면 빛과 벨소리가 옆 관객에게 방해가 될 수 있거든요. 촬영도 대부분 금지돼 있어요.',
        cards: [], chips: ['커튼콜 촬영 돼?', '공연장 예절 알려줘']};
    }
    if (/화장실/.test(q) && /공연\s*중|중간|가도|나가/.test(q)) {
      return {text: '공연 중 화장실에 다녀오는 건 가능하지만, 다시 들어올 때는 안내원의 안내에 따라 장면이 바뀌는 타이밍까지 기다려야 할 수 있어요. 시작 전에 다녀오는 게 가장 편해요.',
        cards: [], chips: ['인터미션 없는 공연', '늦으면 입장할 수 있어?']};
    }
    if (/늦게\s*도착|늦으면\s*어떻게|지각/.test(q)) {
      return {text: '늦게 도착하면 바로 입장하지 못하고, 안내원이 지정한 지연 입장 타이밍까지 기다려야 하는 경우가 많아요. 작품마다 규정이 다르니 예매처 공지를 확인하고, 조금 일찍 도착하는 게 좋아요.',
        cards: [], chips: ['늦으면 입장할 수 있어?', '오늘 공연 추천해줘']};
    }
    if (/주차\s*할인/.test(q)) {
      return {text: '주차 할인은 공연장마다 달라서 씬업에 등록돼 있지 않아요. 보통 티켓 소지자 할인이나 정산 도장을 주는 곳이 있으니, 공연장 안내를 확인해줘요.',
        cards: [], chips: ['주차 되나요', '대학로 공연']};
    }
    if (/대중교통|지하철.*어떻게|버스.*어떻게|어떻게\s*가/.test(q) && !work) {
      return {text: '작품명을 말해주면 공연장을 알려드릴게요. 공연장 이름으로 지도 앱에서 길찾기를 하면 지하철·버스 경로를 바로 볼 수 있어요. 공연 당일에는 주차보다 대중교통이 편한 곳이 많아요.',
        cards: [], chips: ['레베카 어디서 해', '대학로 공연']};
    }
    if (/미성년자|청소년.*혼자|혼자\s*입장/.test(q) && !/추천|공연\s*추천/.test(q)) {
      return {text: '입장 가능 연령은 작품마다 관람 등급으로 정해져 있어요. 등급을 충족하면 혼자 입장도 보통 가능하지만, 어린이는 보호자 동반을 요구하는 작품도 있어요. 작품명을 말해주면 관람 등급을 확인해드릴게요.',
        cards: [], chips: ['초등학생 볼 수 있는 공연', '레베카 몇 세부터 볼 수 있어']};
    }
    return null;
  }
  // ---------- AI 강화 (2026-12-13 22:39 실행): 관계·통계·약칭·영어·일상 빈틈 ----------
  // 작품 기준 비교(보다 싼/짧은), 같은 공연장·제작사, 배우 동갑·연상·출연작 순위,
  // 장르별·지역별 통계, 작년/올해, 약칭·부분 제목·이름 오타, 영어 조건, 감정·반려동물.
  // 2026-12-13 22:57 강화: 배역 부분 이름·두 배우 공통 출연·할인 종류·종료 시간·
  // 티켓 오픈/잔여석·평점 기준·회차 시간대처럼 어색하게 답하던 질문을 보완합니다.
  function aiGapAnswer(raw, q) {
    const compact = q.replace(/\s/g, '');
    const works = aiFindWorksInQuery(compact);
    const work = works.length ? works[0] : null;
    const actors = aiFindActorsInQuery(compact);
    const actor = actors.length ? actors[0] : null;
    const live = () => aiAllWorks().filter(w => workStatus(w) !== 'ended')
      .sort((a, b) => (a.rank || 99) - (b.rank || 99));
    const pick = (list, note) => list.slice(0, 3).map(w => aiWorkCard(w, note ? note(w) : aiReasonNote(w)));
    const extraOf = w => SHOW_INFO[w.id] || {};
    const contextWork = () => {
      const id = (aiContext.workIds || [])[0];
      return id ? workById(id) : null;
    };

    // 배역 부분 이름: "시카고 벨마 누가 해", "레베카 주인공 누구야"
    if (work && /주인공|역할.*누가|누가.*역할|역\s*누가|누가\s*(해|맡|연기)/.test(q)) {
      const casting = (extraOf(work).casting || []).filter(c => c.name && c.role);
      if (/주인공/.test(q)) {
        const roles = [];
        casting.forEach(c => { if (!roles.includes(c.role)) roles.push(c.role); });
        if (roles.length) {
          const lines = roles.slice(0, 3).map(role =>
            `${role} 역 ${casting.filter(c => c.role === role).map(c => c.name).join(', ')}`);
          return {text: `'${work.title}' 주요 배역은 ${lines.join(' · ')} 배우예요. 날짜별 캐스팅은 예매처에서 확인해줘요.`,
            cards: [aiWorkCard(work, '주요 배역')], chips: [`${work.title} 캐스팅 알려줘`, `${work.title} 줄거리 알려줘`]};
        }
        const names = castingNames(work);
        return {text: names.length
            ? `'${work.title}' 배역 정보는 따로 등록돼 있지 않지만, 캐스팅에는 ${names.slice(0, 6).join(', ')} 배우가 있어요.`
            : `'${work.title}' 주인공·캐스팅 정보가 아직 등록돼 있지 않아요.`,
          cards: [aiWorkCard(work)], chips: [`${work.title} 줄거리 알려줘`, '이번 주말 공연']};
      }
      const roleHit = [...new Set(casting.map(c => c.role))].find(role => {
        const roleCompact = role.replace(/\s/g, '');
        const firstToken = role.split(/[\s·/]/)[0].replace(/\s/g, '');
        return (roleCompact.length >= 2 && compact.includes(roleCompact))
          || (firstToken.length >= 2 && compact.includes(firstToken));
      });
      if (roleHit) {
        const names = casting.filter(c => c.role === roleHit).map(c => c.name);
        return {text: `'${work.title}' ${roleHit} 역은 ${names.join(', ')} 배우예요. 날짜별 캐스팅은 예매처에서 확인해줘요.`,
          cards: [aiWorkCard(work, `${roleHit} 역`)], chips: [`${work.title} 캐스팅 알려줘`, `${work.title} 언제 해`]};
      }
    }

    // 두 배우 공통 출연: "옥주현이랑 신영숙 같이 나온 작품"
    if (actors.length >= 2 && /같이|함께|공통/.test(q) && /작품|공연|나온|출연|영화/.test(q)) {
      const [a, b] = actors;
      const together = aiAllWorks().filter(w => {
        const names = castingNames(w);
        return names.includes(a.name) && names.includes(b.name);
      }).sort((x, y) => (workStatus(x) === 'ended') - (workStatus(y) === 'ended') || (x.rank || 99) - (y.rank || 99));
      const sharedTitles = (a.works || []).filter(t => (b.works || []).includes(t));
      if (together.length) {
        return {text: `${a.name} 배우와 ${b.name} 배우가 함께 출연한 작품 ${together.length}개를 찾았어요.`,
          cards: pick(together, () => `${a.name} · ${b.name} 출연`),
          chips: [`${a.name} 출연 공연`, `${b.name} 출연 공연`]};
      }
      return {text: sharedTitles.length
          ? `씬업 캐스팅 정보로는 두 배우가 함께 나온 작품을 찾지 못했지만, 대표작에는 ${sharedTitles.join(', ')}이(가) 겹쳐요. 시즌이 다를 수 있어요.`
          : `${a.name} 배우와 ${b.name} 배우가 함께 출연한 작품은 씬업 등록 정보에서 찾지 못했어요. 각자 출연작부터 보여드릴게요.`,
        cards: [aiActorCard(a, ''), aiActorCard(b, '')],
        chips: [`${a.name} 출연 공연`, `${b.name} 출연 공연`]};
    }

    // 배우 작품 추천: "조승우 작품 추천"
    if (actor && !work && /(작품|공연|영화)\s*추천|추천.*(작품|공연)/.test(q)) {
      const castWorks = aiAllWorks().filter(w => castingNames(w).includes(actor.name))
        .sort((x, y) => (workStatus(x) === 'ended') - (workStatus(y) === 'ended') || (x.rank || 99) - (y.rank || 99));
      if (castWorks.length) {
        return {text: `${actor.name} 배우 작품으로는 이쪽부터 추천해요. 지금 볼 수 있는 작품을 먼저 놓았어요.`,
          cards: pick(castWorks, () => `${actor.name} 출연`),
          chips: [`${actor.name} 대표작 뭐야`, `${actor.name}랑 비슷한 배우`]};
      }
      return {text: `${actor.name} 배우 출연작이 씬업 작품 캐스팅에 아직 연결돼 있지 않아요.${(actor.works || []).length ? ` 대표작으로는 ${actor.works.slice(0, 3).join(', ')}이(가) 등록돼 있어요.` : ''}`,
        cards: [aiActorCard(actor, '')], chips: [`${actor.name} 대표작 뭐야`, '인기 배우 보여줘']};
    }

    // 두 작품 재미 비교: "레베카랑 시카고 중에 뭐가 더 재밌어"
    if (works.length >= 2 && /더\s*(재밌|재미|볼만|추천|좋)|뭐가\s*더|어느\s*(게|것)/.test(q)
        && !/싸|비싸|길|짧|가까/.test(q)) {
      const [x, y] = works;
      const describe = w => {
        const bits = [];
        if (aiWorkRating(w)) bits.push(`평점 ${aiWorkRating(w)}점`);
        if (w.rank) bits.push(`인기 ${w.rank}위`);
        bits.push(`${genreById(w.genre).name} ${w.type}`);
        if (aiRuntimeMinutes(w)) bits.push(`${aiRuntimeMinutes(w)}분`);
        return `'${w.title}'은 ${bits.join(', ')}`;
      };
      const score = w => (aiWorkRating(w) || 0) * 10 - (w.rank || 50);
      const winner = score(x) === score(y) ? null : (score(x) > score(y) ? x : y);
      return {text: `${describe(x)}이고, ${describe(y)}예요. ${winner
          ? `등록 평점·인기만 놓고 보면 '${winner.title}' 쪽이 조금 앞이에요. 다만 재미는 취향이라, ${genreById(x.genre).name} 분위기가 끌리면 '${x.title}', ${genreById(y.genre).name} 쪽이면 '${y.title}'을 골라봐요.`
          : '등록 지표만으로는 우열을 가리기 어려워요. 끌리는 장르 쪽으로 골라봐요.'}`,
        cards: [aiWorkCard(x, aiWorkRating(x) ? `평점 ${aiWorkRating(x)}점` : ''), aiWorkCard(y, aiWorkRating(y) ? `평점 ${aiWorkRating(y)}점` : '')],
        chips: [`${x.title} 줄거리 알려줘`, `${y.title} 줄거리 알려줘`]};
    }

    // 티켓 오픈: "티켓 오픈 언제야", "레베카 티켓 오픈"
    if (/티켓\s*오픈|예매\s*오픈|오픈\s*언제|언제\s*오픈|when do tickets open|ticket open/.test(q)) {
      const english = /when do tickets open|ticket open/.test(q);
      if (work) {
        const open = extraOf(work).ticketOpen;
        return {text: open
            ? `'${work.title}' 티켓 오픈 정보는 ${open}예요. 잔여석은 예매처에서 확인해줘요.`
            : `'${work.title}' 티켓 오픈 일정은 씬업에 따로 등록돼 있지 않아요. 작품 상세에서 예매처 공지를 확인해줘요.`,
          cards: [aiWorkCard(work, open ? '티켓 오픈 정보' : '')], chips: [`${work.title} 할인 있어`, `${work.title} 언제 해`]};
      }
      const list = live().filter(w => extraOf(w).ticketOpen);
      return {text: list.length
          ? (english
            ? `Here are ticket-opening notes registered on scene up: ${list.slice(0, 3).map(w => `${w.title} — ${extraOf(w).ticketOpen}`).join(' · ')}`
            : `씬업에 티켓 오픈 정보가 등록된 작품이에요. ${list.slice(0, 3).map(w => `'${w.title}' ${extraOf(w).ticketOpen}`).join(' · ')}`)
          : '티켓 오픈 정보가 등록된 작품을 찾지 못했어요.',
        cards: pick(list, () => '티켓 오픈 정보'), chips: ['이번 주말 공연', '곧 개막하는 공연']};
    }

    // 잔여석·매진: 실시간 정보는 지어내지 않습니다.
    if (/잔여석|티켓.*남|표.*남|자리\s*있|매진/.test(q) && (work || /티켓|표|자리|매진/.test(q))) {
      const target = work || contextWork();
      return {text: `실시간 잔여석이나 매진 여부는 씬업에 등록돼 있지 않아서 정확히 말씀드리긴 어려워요.${target ? ` '${target.title}' 작품 상세에서 예매처로 이동하면 남은 좌석을 바로 확인할 수 있어요.${extraOf(target).ticketOpen ? ` 티켓 오픈 정보는 ${extraOf(target).ticketOpen}예요.` : ''}` : ' 작품 상세에서 예매처로 이동하면 남은 좌석을 바로 확인할 수 있어요.'}`,
        cards: target ? [aiWorkCard(target, '예매처에서 잔여석 확인')] : pick(live()),
        chips: ['이번 주말 공연', '인기 순위 보여줘']};
    }

    // 할인 종류별 찾기: "조기예매 할인", "장애인 할인", "student discount"
    const discountKinds = [
      [/학생|초중고|수험생/, '학생', /학생|초중고|수험생|청소년/],
      [/청소년/, '청소년', /청소년|초중고|학생/],
      [/대학생/, '대학생', /대학생|학생/],
      [/경로|어르신|시니어/, '경로·어르신', /경로|어르신|시니어|65세/],
      [/장애인/, '장애인', /장애인|장애/],
      [/국가유공자|유공자/, '국가유공자', /국가유공자|유공자/],
      [/조기예매/, '조기예매', /조기예매|얼리버드/],
      [/재관람/, '재관람', /재관람/],
      [/문화가\s*있는\s*날/, '문화가 있는 날', /문화가 있는 날/],
      [/2인|커플|동반/, '2인·동반', /2인|커플|동반|두\s*명/],
      [/단체/, '단체', /단체/],
      [/student discount|discounts? for students/, '학생', /학생|초중고|수험생|청소년/]
    ];
    const kindHit = /할인|discount/.test(q) && !/%|퍼센트/.test(q)
      ? discountKinds.find(([re]) => re.test(q)) : null;
    if (kindHit) {
      const [, label, matchRe] = kindHit;
      const pool = work ? [work] : live();
      const hits = [];
      pool.forEach(w => {
        (extraOf(w).discounts || []).forEach(d => {
          const line = typeof d === 'string' ? d : `${d.name || ''}${d.detail ? `: ${d.detail}` : ''}`;
          if (matchRe.test(line)) hits.push({w, line});
        });
      });
      const english = /student discount|discounts? for students/.test(q);
      if (hits.length) {
        const shown = hits.slice(0, 3);
        return {text: english
            ? `Discounts vary by show. Student discounts registered on scene up: ${shown.map(h => `${h.w.title} — ${h.line}`).join(' · ')}. Check eligibility at the ticket seller.`
            : `할인 정보는 작품마다 달라요. 씬업에 등록된 ${label} 할인은 ${shown.map(h => `'${h.w.title}' ${h.line}`).join(' · ')}예요. 적용 조건과 잔여 좌석은 예매처에서 확인해줘요.`,
          cards: pick([...new Set(shown.map(h => h.w))], () => `${label} 할인`),
          chips: ['이번 주말 공연', '더 싼 거 보여줘']};
      }
      return {text: `할인 정보는 작품마다 달라요. ${work ? `'${work.title}'에는` : '지금 볼 수 있는 작품 중에는'} ${label} 할인으로 등록된 정보가 아직 없어요. 작품 상세의 할인 목록과 예매처 공지를 확인해줘요.`,
        cards: work ? [aiWorkCard(work)] : pick(live()), chips: ['이번 주말 공연', '더 싼 거 보여줘']};
    }

    // 종료 시간 계산: "레베카 7시 공연 끝나면 몇 시"
    if (/끝나면\s*몇\s*시|몇\s*시에\s*끝나|종료\s*시간|끝나는\s*시간|when does .* end/.test(q)) {
      const target = work || contextWork();
      if (!target) {
        return {text: '어떤 작품인지 말해주면 러닝타임으로 끝나는 시간을 계산해드릴게요. 예: "레베카 7시 공연 끝나면 몇 시"',
          cards: [], chips: ['이번 주말 공연']};
      }
      const runtime = aiRuntimeMinutes(target);
      const timeM = q.match(/(오전|오후|저녁|밤|낮)?\s*(\d{1,2})\s*시\s*(\d{1,2})?\s*분?/);
      const schedule = extraOf(target).schedule;
      if (!runtime) {
        return {text: `'${target.title}' 러닝타임 정보가 등록돼 있지 않아서 끝나는 시간을 계산하기 어려워요.${schedule ? ` 공연 시간은 ${schedule}예요.` : ''}`,
          cards: [aiWorkCard(target)], chips: [`${target.title} 몇 시에 시작해`]};
      }
      if (timeM) {
        let hour = Number(timeM[2]);
        const minute = Number(timeM[3] || 0);
        if (timeM[1] === '오후' || timeM[1] === '저녁' || timeM[1] === '밤') { if (hour < 12) hour += 12; }
        else if (!timeM[1] && hour >= 1 && hour <= 11) hour += 12;
        const endTotal = hour * 60 + minute + runtime;
        const endHour24 = Math.floor(endTotal / 60) % 24;
        const endMinute = endTotal % 60;
        const period = endHour24 >= 12 ? '오후' : '오전';
        const endHour = endHour24 % 12 === 0 ? 12 : endHour24 % 12;
        const intermission = extraOf(target).intermission;
        return {text: `'${target.title}' ${timeM[2]}시${minute ? ` ${minute}분` : ''} 공연은 등록 러닝타임 ${runtime}분${intermission && intermission !== '없음' ? `, 인터미션 ${intermission}` : ''}으로 계산하면 ${period} ${endHour}시${endMinute ? ` ${endMinute}분` : ''}쯤 끝나요. 커튼콜이나 지연으로 조금 늦어질 수 있어요.`,
          cards: [aiWorkCard(target, `러닝타임 ${runtime}분`)], chips: [`${target.title} 몇 시에 시작해`, '이번 주말 공연']};
      }
      return {text: `'${target.title}' 러닝타임은 ${runtime}분이에요.${schedule ? ` 공연 시간은 ${schedule}이고요.` : ''} 시작 시간을 말해주면 끝나는 시간까지 계산해드릴게요.`,
        cards: [aiWorkCard(target, `러닝타임 ${runtime}분`)], chips: [`${target.title} 7시 공연 끝나면 몇 시`]};
    }

    // 특정 작품 날짜 공연 여부: "내일 레베카 공연 있어"
    const dayRelM = q.match(/(오늘|내일|모레|이번\s*주말)/);
    if (work && dayRelM && /공연|해|있|볼\s*수/.test(q) && !/추천/.test(q)) {
      const today = new Date(); today.setHours(0, 0, 0, 0);
      const target = new Date(today);
      if (/내일/.test(dayRelM[1])) target.setDate(target.getDate() + 1);
      else if (/모레/.test(dayRelM[1])) target.setDate(target.getDate() + 2);
      else if (/주말/.test(dayRelM[1])) target.setDate(target.getDate() + ((6 - target.getDay() + 7) % 7));
      const {start, end} = workDateRange(work);
      const inPeriod = (!start || target >= start) && (!end || target <= end);
      const schedule = extraOf(work).schedule || '';
      const weekday = '일월화수목금토'[target.getDay()];
      const noDay = new RegExp(`${weekday}\\s*공연\\s*없음`).test(schedule)
        || (weekday === '월' && /월\s*공연\s*없음/.test(schedule));
      const hasDay = schedule.includes(weekday)
        || (['월', '화', '수', '목', '금'].includes(weekday) && /평일/.test(schedule) && !noDay)
        || (['토', '일'].includes(weekday) && /주말/.test(schedule));
      const dateText = `${target.getMonth() + 1}월 ${target.getDate()}일 ${weekday}요일`;
      return {text: !inPeriod
          ? `'${work.title}'은 ${dateText}에는 공연 기간이 아니에요. 공연 기간은 ${work.date || '등록 정보 없음'}예요.`
          : noDay
            ? `'${work.title}'은 ${dateText} 공연이 없어요. 공연 시간은 ${schedule}예요.`
            : hasDay
              ? `'${work.title}'은 ${dateText}에도 공연이 있는 걸로 등록돼 있어요. 공연 시간은 ${schedule}예요. 날짜별 캐스팅과 잔여석은 예매처에서 확인해줘요.`
              : `'${work.title}' ${dateText} 회차는 등록 정보만으로 확정하기 어려워요.${schedule ? ` 공연 시간은 ${schedule}예요.` : ''} 예매처에서 그날 회차를 확인해줘요.`,
        cards: [aiWorkCard(work, dateText)], chips: [`${work.title} 할인 있어`, `${work.title} 캐스팅 알려줘`]};
    }

    // 회차 시간대: 평일에만·주말에만·밤·조조
    if (!work && /평일에만|주말에만|밤\s*공연|조조|아침\s*공연/.test(q)) {
      const withSchedule = live().filter(w => extraOf(w).schedule);
      let list = [];
      let label = '';
      if (/평일에만/.test(q)) {
        label = '평일에만 하는 공연';
        list = withSchedule.filter(w => {
          const s = extraOf(w).schedule;
          return (/평일|화~금|화·수·목|화,목/.test(s)) && !/토|일|주말/.test(s.replace(/\(.*?\)/g, ''));
        });
      } else if (/주말에만/.test(q)) {
        label = '주말에만 하는 공연';
        list = withSchedule.filter(w => {
          const s = extraOf(w).schedule;
          return /토|일|주말/.test(s) && !/평일|화~금|화·수·목|화,목|수,금/.test(s);
        });
      } else if (/밤\s*공연/.test(q)) {
        label = '밤 회차가 있는 공연';
        list = withSchedule.filter(w => /19시|20시|19:|20:|7시\s*30분|7시30분|8시/.test(extraOf(w).schedule));
      } else {
        label = '조조·아침 회차';
        list = withSchedule.filter(w => /오전\s*(9|10|11)시|9시|10시|11시/.test(extraOf(w).schedule));
      }
      if (list.length) {
        return {text: `${label} ${list.length}개를 찾았어요. 정확한 회차는 작품 상세에서 확인해줘요.`,
          cards: pick(list, w => extraOf(w).schedule), chips: ['이번 주말 공연', '마티네 공연']};
      }
      const matinee = withSchedule.filter(w => /14시|15시|16시|2시|3시|4시/.test(extraOf(w).schedule));
      return {text: `${label}으로 등록된 작품은 찾지 못했어요. 대신 낮 회차(마티네)가 있는 작품을 보여드릴게요.`,
        cards: pick(matinee.length ? matinee : live(), w => extraOf(w).schedule || ''), chips: ['마티네 공연', '이번 주말 공연']};
    }

    // 평점 기준: "평점 4.5 이상 공연"
    const ratingM = String(raw).match(/(?:평점|별점)\s*(\d(?:\.\d)?)\s*(이상|넘는|초과|이하|미만)?/);
    if (ratingM && /공연|작품|뮤지컬|연극|영화|추천|보여/.test(q)) {
      const base = Number(ratingM[1]);
      const below = /이하|미만/.test(ratingM[2] || '');
      const list = live().filter(w => aiWorkRating(w) && (below ? aiWorkRating(w) <= base : aiWorkRating(w) >= base))
        .sort((a, b) => below ? aiWorkRating(a) - aiWorkRating(b) : aiWorkRating(b) - aiWorkRating(a));
      const rated = live().filter(w => aiWorkRating(w)).sort((a, b) => aiWorkRating(b) - aiWorkRating(a));
      return {text: list.length
          ? `평점 ${base}점 ${below ? '이하' : '이상'}으로 등록된 작품 ${list.length}개를 찾았어요. 평점 정보가 있는 작품 기준이에요.`
          : `평점 ${base}점 ${below ? '이하' : '이상'}으로 등록된 작품은 찾지 못했어요. 평점이 높은 작품부터 보여드릴게요.`,
        cards: pick(list.length ? list : rated, w => `평점 ${aiWorkRating(w)}점`),
        chips: ['인기 순위 보여줘', '이번 주말 공연']};
    }

    // 조회수·후기 수: 등록 지표가 없으면 인기 순위로 대신합니다.
    if (/조회수|많이\s*본\s*작품|많이\s*찾는\s*작품/.test(q) && !/내|내가/.test(q)) {
      return {text: '작품별 조회수는 씬업 AI가 볼 수 있는 등록 정보에 없어요. 대신 인기 순위 기준으로 많이 찾는 작품을 보여드릴게요.',
        cards: pick(live().filter(w => w.rank), w => `인기 ${w.rank}위`), chips: ['인기 순위 보여줘', '이번 주말 공연']};
    }
    if (/(리뷰|후기)\s*(많은|수(?!정)|개수|순)/.test(q) && !/내|내가|수정|삭제|지우/.test(q)) {
      const rated = live().filter(w => aiWorkRating(w)).sort((a, b) => aiWorkRating(b) - aiWorkRating(a));
      return {text: '작품별 후기 수는 씬업 AI가 볼 수 있는 등록 정보에 없어서 순위를 매기긴 어려워요. 대신 평점이 높은 작품부터 보여드릴게요.',
        cards: pick(rated.length ? rated : live(), w => aiWorkRating(w) ? `평점 ${aiWorkRating(w)}점` : ''),
        chips: ['인기 순위 보여줘', '이번 주말 공연']};
    }

    // 입문: "뮤지컬 처음인데 뭐부터 봐"
    if (/처음인데|처음\s*보는데|입문|뭐부터\s*봐/.test(q) && !work && !actor) {
      const type = /연극/.test(q) ? '연극' : /영화/.test(q) ? '영화' : '뮤지컬';
      const list = live().filter(w => w.type === type)
        .sort((a, b) => (aiWorkRating(b) - aiWorkRating(a)) || ((a.rank || 99) - (b.rank || 99)));
      return {text: `첫 ${type}이면 줄거리가 익숙하고 반응이 검증된 작품부터가 좋아요. 평점·인기 기준으로 골라봤어요.`,
        cards: pick(list.length ? list : live(), w => aiWorkRating(w) ? `평점 ${aiWorkRating(w)}점` : aiReasonNote(w)),
        chips: [`${type} 추천해줘`, '이번 주말 공연']};
    }

    // 작품 관람 횟수: 내 기록으로 안내합니다.
    if (work && /몇\s*번\s*봤|몇\s*번\s*관람/.test(q)) {
      return {text: `'${work.title}'을 몇 번 봤는지는 로그인한 관람 기록에서 셀 수 있어요. 마이페이지 관람 기록을 확인하거나, 로그인한 뒤 저한테 "내 관람 기록 알려줘"라고 말해줘요.`,
        cards: [aiWorkCard(work)], chips: ['내 관람 기록 알려줘', `${work.title} 후기 남기고 싶어`]};
    }
    return null;
  }
  function aiRelationAnswer(raw, q) {
    const compact = q.replace(/\s/g, '');
    const works = aiFindWorksInQuery(compact);
    const work = works.length ? works[0] : null;
    const actors = aiFindActorsInQuery(compact);
    const actor = actors.length ? actors[0] : null;
    const live = () => aiAllWorks().filter(w => workStatus(w) !== 'ended')
      .sort((a, b) => (a.rank || 99) - (b.rank || 99));
    const pick = (list, note) => list.slice(0, 3).map(w => aiWorkCard(w, note ? note(w) : aiReasonNote(w)));
    const pickActors = (list, note) => list.slice(0, 3).map(a => aiActorCard(a, note ? note(a) : ''));
    const birthYear = a => {
      const m = String(a.birth || '').match(/(\d{4})년/);
      return m ? Number(m[1]) : null;
    };
    const debutYearOf = a => {
      const m = String(a.debut || '').match(/(\d{4})년/);
      return m ? Number(m[1]) : null;
    };
    const fmtDay = d => d ? `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일` : '';

    // 간단한 계산: "1 더하기 1은", "12 곱하기 3"
    const calcM = q.match(/(-?\d+(?:\.\d+)?)\s*(더하기|빼기|곱하기|나누기|\+|-|×|x|÷|\/)\s*(-?\d+(?:\.\d+)?)/);
    if (calcM && !work && !/월|일|만원|공연|작품|배우/.test(q)) {
      const a = Number(calcM[1]), b = Number(calcM[3]);
      const op = calcM[2];
      if ((op === '나누기' || op === '÷' || op === '/') && b === 0) {
        return {text: '0으로는 나눌 수 없어요. 다른 계산이나 공연 추천은 바로 도와드릴게요.', cards: [], chips: ['이번 주말 공연']};
      }
      const value = op === '더하기' || op === '+' ? a + b
        : op === '빼기' || op === '-' ? a - b
        : op === '곱하기' || op === '×' || op === 'x' ? a * b : a / b;
      const shown = Number.isInteger(value) ? value.toLocaleString() : String(Math.round(value * 1000) / 1000);
      return {text: `${a.toLocaleString()} ${op} ${b.toLocaleString()}은 ${shown}이에요. 공연 고르는 것도 편하게 말해줘요.`,
        cards: [], chips: ['이번 주말 공연', '내 취향 추천해줘']};
    }

    // 영어 조건: 가격 상한·출생 연도·최상급 배우·곧 끝나는 공연
    const underM = q.match(/(?:under|below|less than)\s*([\d,]+)\s*(?:won|krw)?/);
    if (underM && /musical|play|movie|show/.test(q)) {
      const max = Number(underM[1].replace(/,/g, ''));
      const type = /musical/.test(q) ? '뮤지컬' : /movie|film/.test(q) ? '영화' : /play/.test(q) ? '연극' : '';
      const list = live().filter(w => (!type || w.type === type) && aiMinPrice(w) && aiMinPrice(w) <= max)
        .sort((a, b) => aiMinPrice(a) - aiMinPrice(b));
      return {text: list.length
          ? `Here are ${type === '뮤지컬' ? 'musicals' : 'shows'} with tickets from ${max.toLocaleString()} won or less on scene up.`
          : `I could not find a show at ${max.toLocaleString()} won or less yet. Here are the lowest-priced picks instead.`,
        cards: pick(list.length ? list : live().filter(w => aiMinPrice(w)).sort((a, b) => aiMinPrice(a) - aiMinPrice(b)),
          w => `from ${money(aiMinPrice(w))}`), chips: ['cheap musicals', 'shows this weekend']};
    }
    const bornM = q.match(/actors?\s+born\s+in\s+(\d{4})/);
    if (bornM) {
      const list = allActors().filter(a => birthYear(a) === Number(bornM[1]));
      return {text: list.length
          ? `I found ${list.length} actors born in ${bornM[1]} on scene up.`
          : `No actor born in ${bornM[1]} is registered on scene up yet.`,
        cards: pickActors(list, a => `born in ${bornM[1]}`), chips: ['popular actors', 'shows this weekend']};
    }
    if (/who is the (tallest|shortest|oldest|youngest) actor/.test(q)) {
      const kind = q.match(/who is the (tallest|shortest|oldest|youngest) actor/)[1];
      const value = a => kind === 'tallest' || kind === 'shortest' ? aiActorHeight(a) : aiActorAge(a);
      const list = allActors().filter(a => value(a) != null && value(a) > 0)
        .sort((a, b) => (kind === 'tallest' || kind === 'oldest') ? value(b) - value(a) : value(a) - value(b));
      const top = list[0];
      return {text: top
          ? `Among actors with registered info, the ${kind} is ${top.name} (${kind === 'tallest' || kind === 'shortest' ? `${value(top)}cm` : `${value(top)} years old`}).`
          : 'That actor info is not registered on scene up yet.',
        cards: pickActors(list, a => kind === 'tallest' || kind === 'shortest' ? `${value(a)}cm` : `${value(a)} years old`),
        chips: ['popular actors', 'shows this weekend']};
    }
    if (/shows?\s+ending\s+soon|closing\s+soon/.test(q)) {
      const today = new Date(); today.setHours(0, 0, 0, 0);
      const list = aiAllWorks().filter(w => {
        const {end} = workDateRange(w);
        return end && end >= today && workStatus(w) !== 'ended';
      }).sort((a, b) => workDateRange(a).end - workDateRange(b).end);
      return {text: 'Here are the shows closing soonest on scene up.',
        cards: pick(list, w => `until ${fmtDay(workDateRange(w).end)}`), chips: ['shows this weekend']};
    }

    // 통계: 장르별·지역별·평균·올해/작년
    if (/장르별.*(작품|공연).*(몇|수|개수)|장르마다.*몇/.test(q)) {
      const rows = DATA.genres.map(g => [g.name, aiAllWorks().filter(w => w.genre === g.id).length])
        .sort((a, b) => b[1] - a[1]);
      return {text: `장르별 작품 수는 ${rows.map(([name, n]) => `${name} ${n}개`).join(', ')}예요. 씬업 등록 작품 기준이에요.`,
        cards: [], chips: rows.slice(0, 3).map(([name]) => `${name} 추천해줘`)};
    }
    if (/지역별.*(공연|작품).*(몇|수|개수)|지역마다.*몇/.test(q)) {
      const counts = new Map();
      DATA.shows.forEach(w => {
        const region = aiWorkRegion(w);
        if (region) counts.set(region, (counts.get(region) || 0) + 1);
      });
      const rows = [...counts.entries()].sort((a, b) => b[1] - a[1]);
      return {text: `등록 공연장 기준 지역별 작품 수는 ${rows.map(([name, n]) => `${name} ${n}개`).join(', ')}예요.`,
        cards: [], chips: ['서울 공연', '부산 공연', '이번 주말 공연']};
    }
    if (/배우.*평균\s*(키|나이)|평균\s*(키|나이).*배우/.test(q)) {
      const isHeight = /키/.test(q);
      const values = allActors().map(a => isHeight ? aiActorHeight(a) : aiActorAge(a)).filter(v => v != null && v > 0);
      const avg = values.length ? values.reduce((s, v) => s + v, 0) / values.length : 0;
      return {text: values.length
          ? `${isHeight ? '키' : '나이'} 정보가 등록된 배우 ${values.length}명의 평균은 ${avg.toFixed(1)}${isHeight ? 'cm' : '세'}예요.`
          : `${isHeight ? '키' : '나이'} 정보가 등록된 배우가 아직 없어요.`,
        cards: [], chips: ['키 가장 큰 배우', '인기 배우 보여줘']};
    }
    const yearRelM = q.match(/(올해|작년|지난해)\s*(개막|개봉|공연|작품|뮤지컬|연극|영화)/);
    if (yearRelM && !actor) {
      const year = new Date().getFullYear() + (/작년|지난해/.test(yearRelM[1]) ? -1 : 0);
      const today = new Date(); today.setHours(0, 0, 0, 0);
      const openedOnly = /개막|개봉/.test(yearRelM[2]);
      const list = aiAllWorks().filter(w => workYear(w) === year
        && (!openedOnly || (workDateRange(w).start && workDateRange(w).start <= today)))
        .sort((a, b) => (workDateRange(b).start || 0) - (workDateRange(a).start || 0));
      return {text: list.length
          ? `${year}년 작품은 씬업에 ${list.length}개 등록돼 있어요. 최근 개막·개봉 순으로 보여드릴게요.`
          : `${year}년 작품으로 등록된 건 아직 없어요. 지금 볼 수 있는 작품부터 보여드릴게요.`,
        cards: pick(list.length ? list : live(), w => `${year}년 작품`), chips: ['이번 주말 공연', '곧 개막하는 공연']};
    }
    if (/올해\s*데뷔한\s*배우|올해\s*데뷔\s*배우/.test(q)) {
      const year = new Date().getFullYear();
      const list = allActors().filter(a => debutYearOf(a) === year);
      const recent = allActors().filter(a => debutYearOf(a)).sort((a, b) => debutYearOf(b) - debutYearOf(a));
      return {text: list.length
          ? `${year}년에 데뷔한 배우 ${list.length}명을 찾았어요.`
          : `${year}년 데뷔로 등록된 배우는 아직 없어요. 가장 최근 데뷔로 등록된 배우부터 보여드릴게요.`,
        cards: pickActors(list.length ? list : recent, a => `${debutYearOf(a)}년 데뷔`),
        chips: ['가장 젊은 배우', '인기 배우 보여줘']};
    }

    // 정렬·연대: 가나다순, 가장 오래된/최근 개막
    if (/배우.*(가나다|이름)\s*순/.test(q)) {
      const list = [...allActors()].sort((a, b) => a.name.localeCompare(b.name, 'ko'));
      return {text: `배우를 이름 가나다순으로 놓으면 ${list.slice(0, 6).map(a => a.name).join(', ')} 순으로 시작해요.`,
        cards: pickActors(list), chips: ['인기 배우 보여줘', '대학생 배우 보여줘']};
    }
    if (/(작품|공연).*(제목|가나다)\s*순/.test(q)) {
      const list = live().sort((a, b) => a.title.localeCompare(b.title, 'ko'));
      return {text: '지금 볼 수 있는 작품을 제목 가나다순으로 놓아봤어요.',
        cards: pick(list), chips: ['인기 순위 보여줘', '이번 주말 공연']};
    }
    if (/가장\s*오래된\s*(작품|공연)|제일\s*오래된\s*(작품|공연)/.test(q)) {
      const list = aiAllWorks().filter(w => workDateRange(w).start)
        .sort((a, b) => workDateRange(a).start - workDateRange(b).start);
      return {text: list.length
          ? `씬업에 등록된 작품 중 개막·개봉일이 가장 오래된 건 '${list[0].title}'이에요. (${fmtDay(workDateRange(list[0]).start)})`
          : '개막일 정보가 있는 작품을 찾지 못했어요.',
        cards: pick(list, w => fmtDay(workDateRange(w).start)), chips: ['가장 최근에 개막한 작품', '이번 주말 공연']};
    }
    if (/가장\s*최근에?\s*(개막|개봉)한|최근\s*(개막|개봉)한\s*(작품|공연)/.test(q)) {
      const today = new Date(); today.setHours(0, 0, 0, 0);
      const list = aiAllWorks().filter(w => {
        const {start} = workDateRange(w);
        return start && start <= today;
      }).sort((a, b) => workDateRange(b).start - workDateRange(a).start);
      return {text: list.length
          ? `가장 최근에 개막·개봉한 작품은 '${list[0].title}'이에요. (${fmtDay(workDateRange(list[0]).start)})`
          : '최근 개막·개봉 작품을 찾지 못했어요.',
        cards: pick(list, w => fmtDay(workDateRange(w).start)), chips: ['곧 개막하는 공연', '이번 주말 공연']};
    }

    // 배우+작품 날짜별 출연: 등록 안 된 캐스팅표는 지어내지 않습니다.
    if (work && actor && /언제\s*(나와|출연|공연)|나오는\s*날|출연\s*날짜|몇\s*일에\s*나와/.test(q)) {
      const extra = SHOW_INFO[work.id] || {};
      const cast = (extra.casting || []).find(c => c.name === actor.name);
      return {text: `${actor.name} 배우가 '${work.title}'에 나오는 날짜별 캐스팅표는 씬업에 등록돼 있지 않아요.${cast && cast.role ? ` ${cast.role} 역으로 등록돼 있고요.` : ''}${extra.schedule ? ` 공연 시간은 ${extra.schedule}예요.` : ''} 보고 싶은 날짜의 캐스팅은 예매처에서 확인해줘요.`,
        cards: [aiActorCard(actor, cast && cast.role ? `${work.title} ${cast.role} 역` : ''), aiWorkCard(work)],
        chips: [`${work.title} 캐스팅 스케줄`, `${work.title} 몇 시에 시작해`]};
    }

    // 작품 기준 관계: 비슷한데 더 싸게/짧게, 보다 싼·비싼·짧은·긴·평점
    if (work && /비슷/.test(q) && /더\s*(싸|싼|저렴|짧)/.test(q)) {
      const cheaper = /싸|싼|저렴/.test(q);
      const base = cheaper ? aiMinPrice(work) : aiRuntimeMinutes(work);
      const list = live().filter(w => w.id !== work.id && w.title !== work.title && w.genre === work.genre
        && (cheaper ? aiMinPrice(w) && aiMinPrice(w) < base : aiRuntimeMinutes(w) && aiRuntimeMinutes(w) < base))
        .sort((a, b) => cheaper ? aiMinPrice(b) - aiMinPrice(a) : aiRuntimeMinutes(b) - aiRuntimeMinutes(a));
      return {text: list.length
          ? `'${work.title}'이랑 비슷한 ${genreById(work.genre).name} 작품 중 ${cheaper ? `최저가가 ${money(base)}보다 낮은` : `러닝타임이 ${base}분보다 짧은`} 걸 골랐어요.`
          : `'${work.title}'이랑 비슷하면서 더 ${cheaper ? '싼' : '짧은'} 작품은 씬업에서 찾지 못했어요. 비슷한 분위기 작품부터 보여드릴게요.`,
        cards: pick(list.length ? list : live().filter(w => w.id !== work.id && w.genre === work.genre),
          w => cheaper && aiMinPrice(w) ? `최저 ${money(aiMinPrice(w))}` : aiRuntimeMinutes(w) ? `${aiRuntimeMinutes(w)}분` : ''),
        chips: ['더 싼 거 보여줘', '이번 주말 공연']};
    }
    if (work && /보다\s*(싼|저렴|비싼|짧은|긴|평점|별점)/.test(q)) {
      const kind = /싼|저렴/.test(q) ? 'cheap' : /비싼/.test(q) ? 'expensive'
        : /짧은/.test(q) ? 'short' : /긴/.test(q) ? 'long'
        : /평점|별점/.test(q) && /낮/.test(q) ? 'ratingLow' : 'ratingHigh';
      const value = w => kind === 'cheap' || kind === 'expensive' ? aiMinPrice(w)
        : kind === 'short' || kind === 'long' ? aiRuntimeMinutes(w) : aiWorkRating(w);
      const base = value(work);
      const label = {cheap: '최저가가 더 낮은', expensive: '최저가가 더 높은', short: '러닝타임이 더 짧은',
        long: '러닝타임이 더 긴', ratingLow: '평점이 더 낮은', ratingHigh: '평점이 더 높은'}[kind];
      const baseText = kind === 'cheap' || kind === 'expensive' ? money(base)
        : kind === 'short' || kind === 'long' ? `${base}분` : `${base}점`;
      const list = base ? live().filter(w => w.id !== work.id && w.title !== work.title && value(w)
        && (kind === 'cheap' || kind === 'short' || kind === 'ratingLow' ? value(w) < base : value(w) > base))
        .sort((a, b) => (kind === 'cheap' || kind === 'short' || kind === 'ratingLow')
          ? value(b) - value(a) : value(a) - value(b)) : [];
      return {text: !base
          ? `'${work.title}'의 기준 정보가 등록돼 있지 않아서 비교하기 어려워요.`
          : list.length ? `'${work.title}'(${baseText})보다 ${label} 작품 ${list.length}개를 찾았어요. 기준에 가까운 순서예요.`
          : `'${work.title}'보다 ${label} 작품은 지금 볼 수 있는 목록에서 찾지 못했어요.`,
        cards: pick(list, w => kind === 'cheap' || kind === 'expensive' ? `최저 ${money(value(w))}`
          : kind === 'short' || kind === 'long' ? `${value(w)}분` : `평점 ${value(w)}점`),
        chips: ['더 싼 거 보여줘', '이번 주말 공연']};
    }
    if (work && /같은\s*(공연장|극장|장소)/.test(q)) {
      const list = aiAllWorks().filter(w => w.id !== work.id && w.title !== work.title && work.venue && w.venue === work.venue)
        .sort((a, b) => (workStatus(a) === 'ended') - (workStatus(b) === 'ended') || (a.rank || 99) - (b.rank || 99));
      return {text: list.length
          ? `'${work.title}'과 같은 ${work.venue}에서 하는 작품 ${list.length}개를 찾았어요.`
          : `'${work.title}'과 같은 ${work.venue || '공연장'}에서 하는 다른 작품은 씬업에 아직 등록돼 있지 않아요.`,
        cards: pick(list.length ? list : [work], w => w.venue || ''), chips: ['대학로 공연', '이번 주말 공연']};
    }
    if (work && /같은\s*(제작사|기획사|제작)/.test(q)) {
      const makerOf = w => (SHOW_INFO[w.id] || {}).producer || (SHOW_INFO[w.id] || {}).host || '';
      const makerKeys = w => makerOf(w).split(/[,·]/).map(x => x.replace(/\(주\)|㈜|주식회사|\s/g, '')).filter(Boolean);
      const maker = makerOf(work);
      const list = maker ? aiAllWorks().filter(w => w.id !== work.id && w.title !== work.title
        && makerKeys(w).some(key => makerKeys(work).includes(key)))
        .sort((a, b) => (workStatus(a) === 'ended') - (workStatus(b) === 'ended') || (a.rank || 99) - (b.rank || 99)) : [];
      return {text: !maker
          ? `'${work.title}' 제작사 정보가 등록돼 있지 않아서 같은 제작사 작품을 찾기 어려워요.`
          : list.length ? `'${work.title}'과 같은 ${maker} 제작 작품 ${list.length}개를 찾았어요.`
          : `${maker} 제작으로 등록된 다른 작품은 씬업에 아직 없어요.`,
        cards: pick(list.length ? list : [work], w => makerOf(w)), chips: ['이번 주말 공연', '인기 순위 보여줘']};
    }
    if (work && /(끝나고|막공\s*후|다음에)\s*(볼|보면|볼\s*만한)/.test(q)) {
      const {end} = workDateRange(work);
      const list = live().filter(w => {
        if (w.id === work.id || w.title === work.title || w.genre !== work.genre) return false;
        const range = workDateRange(w);
        return !end || !range.end || range.end > end;
      });
      const sameType = list.filter(w => w.type === work.type);
      const sameTypeAnyGenre = live().filter(w => {
        if (w.id === work.id || w.title === work.title || w.type !== work.type) return false;
        const range = workDateRange(w);
        return !end || !range.end || range.end > end;
      });
      return {text: `'${work.title}' 끝나고 이어서 볼 만하게, 같은 ${genreById(work.genre).name} 분위기 작품으로 골랐어요.`,
        cards: pick(sameType.length ? sameType : sameTypeAnyGenre.length ? sameTypeAnyGenre : list.length ? list : live().filter(w => w.id !== work.id), w => w.date || ''),
        chips: ['비슷한 작품 추천해줘', '이번 주말 공연']};
    }
    if (work && /다음으로\s*인기|인기\s*순위\s*다음/.test(q)) {
      const ranked = live().filter(w => w.rank).sort((a, b) => a.rank - b.rank);
      const idx = ranked.findIndex(w => w.id === work.id);
      const list = idx >= 0 ? ranked.slice(idx + 1, idx + 4) : [];
      return {text: idx < 0
          ? `'${work.title}' 인기 순위 정보가 등록돼 있지 않아요.`
          : list.length ? `'${work.title}'(${work.rank}위) 다음 인기 작품은 '${list[0].title}'(${list[0].rank}위)이에요.`
          : `'${work.title}' 다음 순위 작품은 등록돼 있지 않아요.`,
        cards: pick(list, w => `인기 ${w.rank}위`), chips: ['인기 순위 보여줘', '이번 주말 공연']};
    }

    // 배우 기준 관계: 동갑·연상·연하·키, 출연작 개수와 순위
    if (actor && !actor.castOnly && /동갑|같은\s*나이|같은\s*해.*태어/.test(q)) {
      const year = birthYear(actor);
      const list = year ? allActors().filter(a => a.id !== actor.id && birthYear(a) === year) : [];
      return {text: !year
          ? `${actor.name} 배우 출생 연도가 등록돼 있지 않아서 동갑 배우를 찾기 어려워요.`
          : list.length ? `${actor.name} 배우와 같은 ${year}년생 배우 ${list.length}명을 찾았어요.`
          : `${year}년생으로 등록된 다른 배우는 아직 없어요.`,
        cards: pickActors(list, a => `${year}년생`), chips: [`${actor.name} 몇 살이야`, '인기 배우 보여줘']};
    }
    if (actor && !actor.castOnly && /보다\s*(나이|키)/.test(q)) {
      const isAge = /나이/.test(q);
      const older = /많|연상|큰/.test(q);
      const value = a => isAge ? aiActorAge(a) : aiActorHeight(a);
      const base = value(actor);
      const list = base != null ? allActors().filter(a => a.id !== actor.id && value(a) != null
        && (older ? value(a) > base : value(a) < base))
        .sort((a, b) => older ? value(a) - value(b) : value(b) - value(a)) : [];
      return {text: base == null
          ? `${actor.name} 배우 ${isAge ? '나이' : '키'} 정보가 등록돼 있지 않아서 비교하기 어려워요.`
          : list.length ? `${actor.name} 배우(${base}${isAge ? '세' : 'cm'})보다 ${isAge ? (older ? '나이 많은' : '나이 어린') : (older ? '키 큰' : '키 작은')} 배우 ${list.length}명을 찾았어요. 가까운 순서예요.`
          : `${actor.name} 배우보다 ${isAge ? (older ? '나이 많은' : '나이 어린') : (older ? '키 큰' : '키 작은')} 배우는 등록 정보에서 찾지 못했어요.`,
        cards: pickActors(list, a => `${value(a)}${isAge ? '세' : 'cm'}`),
        chips: [`${actor.name} 몇 살이야`, '인기 배우 보여줘']};
    }
    if (actor && /출연작|필모|나오는\s*(작품|공연)|출연한\s*(작품|공연)/.test(q) && /(몇\s*개|몇\s*편|개수|가장\s*최근|최근\s*작품|가장\s*오래된|제일\s*싼|가장\s*싼|제일\s*비싼|가장\s*비싼|평점.*높)/.test(q)) {
      const castWorks = aiAllWorks().filter(w => castingNames(w).includes(actor.name));
      if (/몇\s*개|몇\s*편|개수/.test(q)) {
        const registered = (actor.works || []).length;
        return {text: `${actor.name} 배우 대표작은 프로필에 ${registered}편 등록돼 있고, 씬업 작품 캐스팅에 이름이 있는 작품은 ${castWorks.length}개예요.`,
          cards: [aiActorCard(actor, `대표작 ${registered}편`), ...pick(castWorks, () => `${actor.name} 출연`).slice(0, 2)],
          chips: [`${actor.name} 대표작 뭐야`, `${actor.name} 출연 공연`]};
      }
      let list = [...castWorks];
      let label = '';
      if (/가장\s*최근|최근\s*작품/.test(q)) {
        list.sort((a, b) => (workDateRange(b).start || 0) - (workDateRange(a).start || 0));
        label = '씬업 캐스팅 기준 가장 최근 작품';
      } else if (/가장\s*오래된/.test(q)) {
        list.sort((a, b) => (workDateRange(a).start || Infinity) - (workDateRange(b).start || Infinity));
        label = '씬업 캐스팅 기준 가장 오래된 작품';
      } else if (/싼/.test(q)) {
        list = list.filter(w => aiMinPrice(w)).sort((a, b) => aiMinPrice(a) - aiMinPrice(b));
        label = '최저가가 가장 낮은 작품';
      } else if (/비싼/.test(q)) {
        list = list.filter(w => aiMinPrice(w)).sort((a, b) => aiMinPrice(b) - aiMinPrice(a));
        label = '최저가가 가장 높은 작품';
      } else {
        list = list.filter(w => aiWorkRating(w)).sort((a, b) => aiWorkRating(b) - aiWorkRating(a));
        label = '평점이 가장 높은 작품';
      }
      return {text: list.length
          ? `${actor.name} 배우 ${label}은 '${list[0].title}'이에요.`
          : `${actor.name} 배우 출연작 중 조건에 맞는 작품 정보를 찾지 못했어요.`,
        cards: pick(list, w => aiMinPrice(w) ? `최저 ${money(aiMinPrice(w))}` : w.date || ''),
        chips: [`${actor.name} 대표작 뭐야`, `${actor.name} 출연 공연`]};
    }

    // 약칭·부분 제목·배우 이름 오타: 맥락의 엉뚱한 작품으로 새지 않게 먼저 잡습니다.
    if (!work && !actor) {
      const aliases = [
        ['지앤하', '지킬앤하이드'], ['오유', '오페라의유령'], ['여보셔', '여신님이보고계셔'],
        ['미다파', '미세스다웃파이어'], ['레미', '레미제라블'], ['노담', '노트르담드파리'],
        ['킹키', '킹키부츠'], ['프랑켄', '프랑켄슈타인'], ['하데스', '하데스타운'],
        ['어햎', '어쩌면해피엔딩'], ['쓰릴미', '쓰릴미'], ['넥투노', '넥스트투노멀']
      ];
      const aliasHit = aliases.find(([alias]) => compact.includes(alias));
      let foundWork = aliasHit ? aiAllWorks().filter(w => w.title.replace(/\s/g, '') === aliasHit[1])
        .sort((a, b) => (workStatus(a) === 'ended') - (workStatus(b) === 'ended')
          || (workDateRange(b).start || 0) - (workDateRange(a).start || 0))[0] : null;
      let foundLabel = aliasHit ? aliasHit[0] : '';
      if (!foundWork) {
        const stripped = compact.replace(/보여줘|알려줘|찾아줘|검색|작품|공연|뮤지컬|연극|영화|얼마야|가격|어디서해|어디야|줄거리|내용|캐스팅|누가나와/g, '');
        if (stripped.length >= 2 && stripped.length <= 8 && !/^(미안해|고마워|안녕|사랑해|행복해|슬퍼|외로워|심심해|피곤해)$/.test(stripped)) {
          const partial = aiAllWorks().filter(w => {
            const title = w.title.replace(/\s/g, '');
            return title.startsWith(stripped) && title !== stripped;
          }).sort((a, b) => (workStatus(a) === 'ended') - (workStatus(b) === 'ended')
            || a.title.length - b.title.length || (a.rank || 99) - (b.rank || 99));
          if (partial.length) { foundWork = partial[0]; foundLabel = stripped; }
        }
      }
      if (foundWork) {
        const extra = SHOW_INFO[foundWork.id] || {};
        let text = `혹시 '${foundWork.title}' 말씀이시죠. ${genreById(foundWork.genre).name} ${foundWork.type}이고 ${workStatusLabel(foundWork)} 상태예요.`;
        if (/얼마|가격|티켓값/.test(q)) {
          const prices = extra.prices && extra.prices.length
            ? extra.prices.map(p => `${p.grade} ${money(p.price)}`).join(', ')
            : aiMinPrice(foundWork) ? `최저 ${money(aiMinPrice(foundWork))}` : '';
          text = prices ? `'${foundWork.title}' 가격은 ${prices}예요.` : `'${foundWork.title}' 가격 정보는 아직 등록돼 있지 않아요.`;
        } else if (/어디서|장소|공연장|극장/.test(q)) {
          text = `'${foundWork.title}'은 ${foundWork.venue || '공연장 정보가 아직 등록돼 있지 않아요'}${foundWork.venue ? '에서 해요.' : ''}`;
        } else if (/줄거리|내용/.test(q)) {
          text = `'${foundWork.title}'은 ${extra.synopsis || foundWork.long || foundWork.desc || '줄거리 정보가 아직 등록돼 있지 않아요'}`;
        } else if (/캐스팅|누가\s*나와|출연/.test(q)) {
          const cast = castingNames(foundWork);
          text = cast.length ? `'${foundWork.title}' 캐스팅은 ${cast.slice(0, 6).join(', ')} 배우예요.`
            : `'${foundWork.title}' 캐스팅 정보가 아직 등록돼 있지 않아요.`;
        }
        return {text, cards: [aiWorkCard(foundWork, foundLabel ? `'${foundLabel}'로 찾았어요` : '')],
          chips: [`${foundWork.title} 얼마야`, `${foundWork.title} 줄거리 알려줘`]};
      }
      const strippedName = compact.replace(/보여줘|알려줘|찾아줘|배우|검색/g, '');
      if (/^[가-힣]{3}$/.test(strippedName)) {
        const near = allActors().filter(a => a.name.length === 3 && aiEditDistance(strippedName, a.name) === 1);
        if (near.length === 1) {
          const a = near[0];
          const castWorks = live().filter(w => castingNames(w).includes(a.name));
          return {text: `혹시 ${a.name} 배우를 찾으신 건가요? 프로필과 출연작을 보여드릴게요.`,
            cards: [aiActorCard(a, a.education || a.agency || ''), ...pick(castWorks, () => `${a.name} 출연`).slice(0, 2)],
            chips: [`${a.name} 필모그래피`, `${a.name} 몇 살이야`]};
        }
      }
    }

    // 사용법·현장·감정·구어체 빈틈
    if (/찜.*(취소|해제|삭제)|찜한\s*거\s*빼/.test(q)) {
      return {text: '찜 취소는 작품 상세에서 "♥ 찜 취소" 버튼을 누르면 돼요. 카드의 하트를 다시 눌러도 취소돼요.',
        cards: [], chips: ['내 찜 알려줘', '이번 주말 공연']};
    }
    if (/(후기|리뷰).*(수정|고치|삭제|지우)/.test(q)) {
      return {text: '후기는 직접 수정하는 버튼은 아직 없어요. 마이페이지 후기 목록에서 삭제한 뒤 다시 작성하면 돼요. 삭제하면 되돌릴 수 없으니 내용부터 복사해두는 게 좋아요.',
        cards: [], chips: ['내 후기 보여줘', '후기 어떻게 써']};
    }
    if (/반려동물|강아지|고양이/.test(q) && /데려|동반|입장|같이/.test(q)) {
      return {text: '공연장 객석에는 반려동물 동반이 대부분 제한돼요. 보조견처럼 예외가 필요한 경우에는 공연장과 예매처에 먼저 문의해줘요.',
        cards: [], chips: ['가족이랑 볼 공연', '이번 주말 공연']};
    }
    if (/눈\s*오는\s*날|눈올\s*때|첫눈/.test(q) && /공연|작품|뮤지컬|연극|영화|볼|추천/.test(q) && !work) {
      const list = live().filter(w => ['romance', 'drama'].includes(w.genre) || workHasSubGenre(w, 'healing'));
      return {text: '눈 오는 날엔 따뜻하고 설레는 작품이 잘 어울리죠. 그런 쪽으로 골라봤어요.',
        cards: pick(list.length ? list : live()), chips: ['데이트할 때 볼 거', '잔잔한 공연']};
    }
    if (/개꿀잼|꿀잼|존잼|빵\s*터지|웃음\s*폭탄/.test(q) && !work) {
      const list = live().filter(w => w.genre === 'comedy')
        .sort((a, b) => aiWorkRating(b) - aiWorkRating(a) || (a.rank || 99) - (b.rank || 99));
      return {text: '실컷 웃을 수 있는 쪽으로 골라봤어요. 가볍게 보고 나오기 좋은 작품들이에요.',
        cards: pick(list.length ? list : live()), chips: ['더 보여줘', '이번 주말 공연']};
    }
    if (/불안|무기력|잠이\s*안\s*와|잠\s*안\s*와|몸이\s*아파|아파서|감기|몸살/.test(q) && !work && !actor) {
      const sick = /아파|감기|몸살/.test(q);
      const list = live().filter(w => w.genre === 'drama' || workHasSubGenre(w, 'healing'));
      return {text: sick
          ? '몸이 안 좋을 땐 쉬는 게 먼저예요. 무리해서 예매하지 말고, 나아지면 가볍게 볼 작품부터 같이 골라봐요.'
          : '마음이 좀 불안하고 무기력한 날인가 봐요. 조용히 위로받는 느낌의 작품으로 골라봤어요. 오늘은 무리하지 않아도 돼요.',
        cards: sick ? [] : pick(list.length ? list : live()),
        chips: sick ? ['이번 주말 공연'] : ['더 보여줘', '잔잔한 공연']};
    }
    return null;
  }
  // ---------- AI 강화 (2026-12-13 23:33 실행): 합산·보안·범위 밖 장르·놀이·날짜+최상급 ----------
  function aiDeepAnswer(raw, q) {
    const compact = q.replace(/\s/g, '');
    const works = aiFindWorksInQuery(compact);
    const work = works[0] || null;
    const actors = aiFindActorsInQuery(compact);
    const actor = actors[0] || null;
    const live = () => aiAllWorks().filter(w => workStatus(w) !== 'ended');
    const won = n => `${Number(n).toLocaleString('ko-KR')}원`;
    const byRank = list => [...list].sort((a, b) =>
      (workStatus(a) === 'ended') - (workStatus(b) === 'ended') || (a.rank || 99) - (b.rank || 99));
    const workText = w => [w.title, w.desc, w.long, (SHOW_INFO[w.id] || {}).synopsis].filter(Boolean).join(' ');

    // AI 자신에 대한 일상 질문
    if (/너\s*(이름|이름이)|이름이\s*뭐야|뭐라고\s*불러/.test(q) && compact.length <= 14) {
      return {text: '저는 씬업 AI예요. 이름보다는 역할이 먼저인 편이죠. 작품이나 배우, 날짜, 기분으로 편하게 물어봐요.',
        cards: [], chips: ['씬업이 뭐야?', '이번 주말 공연']};
    }
    if (/진짜\s*ai|ai\s*맞아|인공지능\s*맞아|사람이야|로봇이야/.test(q)) {
      return {text: '네, 저는 씬업 안에서 작품과 배우를 찾아드리는 AI 안내예요. 외부에서 정보를 지어내지 않고, 씬업에 등록된 데이터와 로그인하시면 본인 기록을 바탕으로 답해요.',
        cards: [], chips: ['어떻게 답해?', '이번 주말 공연']};
    }
    // 정보 오류 신고 (배우 이름 오인 방지)
    if (/(정보|내용|프로필|작품).*(틀렸|잘못|수정|고쳐)|오류.*(신고|제보)|제보하고/.test(q)) {
      return {text: '알려줘서 고마워요. 틀린 정보는 문의하기 페이지에서 작품·배우 이름과 함께 남겨주면 확인하고 고칠게요. 어떤 부분이 틀렸는지 적어주면 더 빨라요.',
        cards: work ? [aiWorkCard(work, aiReasonNote(work))] : [], chips: ['문의 어떻게 해?', '씬업이 뭐야?']};
    }
    // 좌석·날짜 변경 (예매처 규정 안내)
    if (/(좌석|날짜|회차|일정).*(바꾸|변경|옮기)|변경.*(가능|돼|되나)/.test(q) && !/프로필|비밀번호|알림|언어/.test(q)) {
      return {text: '좌석이나 날짜 변경은 씬업에서 직접 바꿀 수는 없고, 실제 예매한 예매처 규정을 따라요. 보통 취소 후 재예매 방식이 많고 수수료가 붙을 수 있어요. 예매처 마이페이지에서 변경·취소 규정을 먼저 확인해줘요.',
        cards: [], chips: ['예매 취소 어떻게 해?', '이번 주말 공연']};
    }
    // 내 회원 등급 (등급제 없음 정직 안내)
    if (/내\s*등급|회원\s*등급|등급이\s*뭐/.test(q)) {
      return {text: '씬업에는 회원 등급제가 따로 없어요. 대신 예매와 후기 같은 활동으로 포인트와 쿠폰이 쌓여요. 보유 현황은 마이페이지 "포인트 · 쿠폰"에서 볼 수 있어요.',
        cards: [], chips: ['내 포인트 알려줘', '포인트 어떻게 쌓아?']};
    }
    // 공연 후 배우 만남·퇴근길
    if (/공연\s*끝나고.*(배우|만나)|끝나고\s*배우|배우\s*만날\s*수|퇴근길|사인\s*받|싸인\s*받/.test(q)) {
      return {text: '공연이 끝난 뒤 배우를 만날 수 있는지는 씬업에 등록돼 있지 않아요. 퇴근길·사인회 같은 행사는 작품과 제작사 공지로만 알 수 있고, 배우와 제작사 사정에 따라 달라요. 예매처와 제작사 공지를 확인해줘요.',
        cards: aiPopularCards([], 3), chips: ['이번 주말 공연', '인기 배우 보여줘']};
    }
    // 작품별 MD·굿즈
    if (work && /\bmd\b|굿즈|프로그램북|포스터\s*(팔|사)/.test(q)) {
      return {text: `'${work.title}' MD·굿즈 판매 여부는 씬업에 따로 등록돼 있지 않아요. 공연장 로비에서 파는 경우가 많으니 예매처 공지를 확인해줘요.`,
        cards: [aiWorkCard(work, aiReasonNote(work))], chips: [`${work.title} 얼마야`, '이번 주말 공연']};
    }
    // 작품 제일 비싼/싼 좌석 직접 답
    if (work && /(제일|가장)\s*(비싼|싼|저렴한)\s*(좌석|자리|등급)|최고가\s*좌석|최저가\s*좌석/.test(q)) {
      const extra = SHOW_INFO[work.id] || {};
      const prices = (extra.prices || []).filter(p => Number(p.price));
      if (prices.length) {
        const sorted = [...prices].sort((a, b) => Number(a.price) - Number(b.price));
        const pick = /비싼|최고가/.test(q) ? sorted[sorted.length - 1] : sorted[0];
        return {text: `'${work.title}' ${/비싼|최고가/.test(q) ? '가장 비싼' : '가장 저렴한'} 좌석은 ${pick.grade} ${won(pick.price)}이에요. 전체 등급은 ${sorted.map(p => `${p.grade} ${won(p.price)}`).join(', ')}예요.`,
          cards: [aiWorkCard(work, aiReasonNote(work))], chips: [`${work.title} 할인`, `${work.title} 예매 링크`]};
      }
    }
    // 같은 제목 영화 있는지
    if (work && !work.isMovie && /영화(도|로)?\s*(있|나왔|개봉)/.test(q)) {
      const same = MOVIES.filter(m => m.title.replace(/\s/g, '') === work.title.replace(/\s/g, ''));
      return {text: same.length
        ? `네, 씬업에 같은 제목의 영화 '${same[0].title}'도 등록돼 있어요.`
        : `씬업에 '${work.title}'와 같은 제목의 영화는 등록돼 있지 않아요. 지금은 ${work.type} 작품으로만 있어요.`,
        cards: same.length ? same.map(m => aiWorkCard(m, aiReasonNote(m)))
          : [aiWorkCard(work, aiReasonNote(work))], chips: ['영화 추천해줘', '이번 주말 공연']};
    }
    // 비슷한 작품 / 보고 나서 다음 작품
    if (work && !/같은\s*(공연장|제작사|극장)/.test(q) && /(같은|비슷한)\s*(공연|작품|뮤지컬|연극|거|분위기)|보고\s*(나서|난\s*후|나면)|다음에\s*(뭐|볼)|이어서\s*볼/.test(q)) {
      const subIds = new Set(work.subGenre || []);
      const similar = byRank(aiAllWorks().filter(w => w.id !== work.id)
        .map(w => ({w, score: (w.genre === work.genre ? 2 : 0) + (w.type === work.type ? 1 : 0)
          + (w.subGenre || []).filter(id => subIds.has(id)).length * 2
          + (workStatus(w) !== 'ended' ? 3 : 0)}))
        .filter(x => x.score >= 3)
        .sort((a, b) => b.score - a.score || (a.w.rank || 99) - (b.w.rank || 99))
        .map(x => x.w)).slice(0, 6);
      if (similar.length) return {text: `'${work.title}'이랑 비슷한 분위기예요. ${genreById(work.genre).name} 분위기를 이어서 볼 만한 작품이에요. 같은 장르와 세부 분위기가 겹치는 순서로 골랐어요.`,
        cards: similar.map(w => aiWorkCard(w, aiReasonNote(w))), chips: ['더 보여줘', '이번 주말 공연']};
    }
    // 예산 총액: "예산 5만원으로 둘이 볼 수 있어?"
    const budget = q.match(/예산\s*(\d+(?:\.\d+)?)\s*만원/) || q.match(/(\d+(?:\.\d+)?)\s*만원\s*(으로|이면|에)\s*(둘이|셋이|넷이|두\s*명|세\s*명|네\s*명)/);
    if (budget) {
      const total = Math.round(Number(budget[1]) * 10000);
      const people = /셋이|세\s*명/.test(q) ? 3 : /넷이|네\s*명/.test(q) ? 4 : /둘이|두\s*명/.test(q) ? 2 : 1;
      const pool = live().filter(w => aiMinPrice(w) > 0)
        .sort((a, b) => aiMinPrice(a) - aiMinPrice(b));
      const fits = pool.filter(w => aiMinPrice(w) * people <= total);
      if (fits.length) return {text: `네, 예산 ${won(total)}${people > 1 ? `으로 ${people}명` : ''}이면 최저가 기준으로 볼 수 있는 작품이 ${fits.length}개 있어요. ${people}명 합계가 낮은 순서예요.`,
        cards: fits.slice(0, 6).map(w => aiWorkCard(w, `${people}명 최저 ${won(aiMinPrice(w) * people)}`)),
        chips: ['더 보여줘', '이번 주말 공연']};
      if (pool.length) return {text: `예산 ${won(total)}${people > 1 ? `으로 ${people}명` : ''}은 최저가 기준으로도 조금 모자라요. 가장 저렴한 작품도 ${people}명이면 ${won(aiMinPrice(pool[0]) * people)}부터예요. 할인 정보까지 같이 보면 달라질 수 있어요.`,
        cards: pool.slice(0, 3).map(w => aiWorkCard(w, `${people}명 최저 ${won(aiMinPrice(w) * people)}`)),
        chips: ['학생 할인 있는 공연', '이번 주말 공연']};
    }
    // 출생 연도 배우: "1990년생 배우", "90년생 배우"
    const birthYear = q.match(/(19\d{2}|20\d{2})\s*년생/) || q.match(/(?<!\d)(\d{2})\s*년생/);
    if (birthYear && /배우|누구|찾아|보여/.test(q) && !actor) {
      const year = birthYear[1].length === 2
        ? (Number(birthYear[1]) >= 30 ? 1900 + Number(birthYear[1]) : 2000 + Number(birthYear[1]))
        : Number(birthYear[1]);
      const list = allActors().filter(a => String(a.birth || '').startsWith(`${year}년`));
      if (list.length) return {text: `${year}년생 배우 ${list.length}명을 찾았어요.`,
        cards: list.slice(0, 6).map(a => aiActorCard(a, a.birth || '')), chips: ['더 보여줘', '인기 배우 보여줘']};
      return {text: `${year}년생으로 등록된 배우가 아직 없어요.`, cards: [], chips: ['인기 배우 보여줘']};
    }
    // 이번 달/다음 달/N월 생일 배우
    const birthdayMonth = /생일/.test(q) && /배우/.test(q)
      ? (/이번\s*달/.test(q) ? new Date().getMonth() + 1
        : /다음\s*달/.test(q) ? (new Date().getMonth() + 1) % 12 + 1
        : Number((q.match(/(\d{1,2})\s*월/) || [])[1]) || 0) : 0;
    if (birthdayMonth) {
      const list = allActors().filter(a => new RegExp(`년 ${birthdayMonth}월 \\d+일`).test(a.birth || ''))
        .sort((a, b) => Number((a.birth.match(/월 (\d+)일/) || [])[1] || 0)
          - Number((b.birth.match(/월 (\d+)일/) || [])[1] || 0));
      if (list.length) return {text: `${birthdayMonth}월 생일인 배우가 ${list.length}명이에요. 생일 순서로 보여드릴게요.`,
        cards: list.slice(0, 6).map(a => aiActorCard(a, a.birth || '')), chips: ['더 보여줘', '오늘 생일인 배우']};
    }
    // 데뷔 경력 배우: "데뷔한 지 10년 넘은 배우"
    const career = q.match(/데뷔(?:한\s*지)?\s*(\d+)\s*년\s*(넘은|이상|된)/);
    if (career && /배우/.test(q) && !actor) {
      const years = Number(career[1]);
      const cutoff = new Date().getFullYear() - years;
      const debutYear = a => Number((String(a.debut || '').match(/(19|20)\d{2}/) || [])[0]) || 0;
      const list = allActors().filter(a => debutYear(a) && debutYear(a) <= cutoff)
        .sort((a, b) => debutYear(a) - debutYear(b));
      if (list.length) return {text: `데뷔 ${years}년 이상인 배우가 ${list.length}명 등록돼 있어요. 데뷔가 빠른 순서로 보여드릴게요.`,
        cards: list.slice(0, 6).map(a => aiActorCard(a, a.debut || '')), chips: ['더 보여줘', '인기 배우 보여줘']};
    }
    // 분야 겸업 배우: "뮤지컬 배우 중에 연극도 하는 사람"
    const fields = ['뮤지컬', '연극', '영화', '드라마', '가수'].filter(f => q.includes(f));
    if (fields.length >= 2 && /배우|사람/.test(q) && /도\s*(하|나오)|겸|중에|둘\s*다/.test(q) && !work) {
      const list = allActors().filter(a => fields.every(f => String(a.role || '').includes(f)));
      if (list.length) return {text: `${fields.join('·')} 분야가 함께 등록된 배우 ${list.length}명이에요.`,
        cards: list.slice(0, 6).map(a => aiActorCard(a, a.role || '')), chips: ['더 보여줘', '인기 배우 보여줘']};
      return {text: `${fields.join('·')} 분야가 함께 등록된 배우는 아직 없어요.`, cards: [], chips: ['인기 배우 보여줘']};
    }
    // 전공 배우: "무용 전공 배우", "성악 전공 배우"
    const major = q.match(/([가-힣]{2,6})\s*전공/);
    if (major && /배우|사람/.test(q) && !actor) {
      const key = major[1].replace(/^(연극|뮤지컬|영화)/, '') || major[1];
      const list = allActors().filter(a =>
        String(a.education || '').includes(major[1]) || String(a.desc || '').includes(`${major[1]} 전공`));
      if (list.length) return {text: `${major[1]} 전공·학과로 등록된 배우 ${list.length}명이에요.`,
        cards: list.slice(0, 6).map(a => aiActorCard(a, a.education || '')), chips: ['더 보여줘', '인기 배우 보여줘']};
      return {text: `${major[1]} 전공으로 등록된 배우를 찾지 못했어요. 학력 정보가 비어 있는 배우도 많아서, 없는 건 아니고 등록 기준이에요.`,
        cards: [], chips: ['인기 배우 보여줘']};
    }
    // 노래 잘하는 배우 (가수·가창력 등록 기준)
    if (/노래\s*(잘|잘하는)|가창력|보컬/.test(q) && /배우|사람/.test(q)) {
      const list = allActors().filter(a => /가수/.test(a.role || '') || /가창력|보컬/.test(a.desc || ''));
      if (list.length) return {text: `노래 실력을 순위로 매긴 정보는 없어요. 대신 가수·배우로 등록됐거나 프로필에 가창력이 언급된 배우 ${list.length}명으로 보여드릴게요.`,
        cards: list.slice(0, 6).map(a => aiActorCard(a, a.role || '')), chips: ['더 보여줘', '인기 배우 보여줘']};
    }
    // 배우 다음 공연·차기작 / 지금 볼 수 있는 출연작
    if (actor && !actor.castOnly && /다음\s*(공연|작품)|차기작|예정작/.test(q)) {
      const cast = byRank(aiAllWorks().filter(w => castingNames(w).includes(actor.name)
        && workStatus(w) !== 'ended'));
      if (cast.length) return {text: `${actor.name} 배우의 지금·앞으로 볼 수 있는 등록 작품이에요. 가장 가까운 일정부터 보여드릴게요.`,
        cards: [aiActorCard(actor, actor.role || ''), ...cast.slice(0, 3).map(w => aiWorkCard(w, `${actor.name} 출연`))],
        chips: [`${actor.name} 필모그래피`, '이번 주말 공연']};
      return {text: `${actor.name} 배우의 예정·공연 중 작품이 씬업에 아직 등록돼 있지 않아요. 지난 출연작은 필모그래피로 볼 수 있어요.`,
        cards: [aiActorCard(actor, actor.role || '')], chips: [`${actor.name} 필모그래피`]};
    }
    if (actor && !actor.castOnly && /(지금|현재|오늘).*(볼\s*수|공연|나오)|출연작\s*중/.test(q)) {
      const cast = byRank(aiAllWorks().filter(w => castingNames(w).includes(actor.name)
        && workStatus(w) !== 'ended'));
      if (cast.length) return {text: `${actor.name} 배우 출연작 중 지금 볼 수 있는 작품 ${cast.length}개예요.`,
        cards: cast.slice(0, 3).map(w => aiWorkCard(w, `${actor.name} 출연`)),
        chips: [`${actor.name} 필모그래피`, '이번 주말 공연']};
      return {text: `${actor.name} 배우 출연작 중 지금 볼 수 있는 작품이 씬업에 등록돼 있지 않아요.`,
        cards: [aiActorCard(actor, actor.role || '')], chips: [`${actor.name} 필모그래피`]};
    }
    // 배우 몸무게 미등록 정직 안내
    if (actor && !actor.castOnly && /몸무게|체중/.test(q)) {
      const weight = String(actor.body || '').match(/(\d+(?:\.\d+)?)\s*kg/i);
      return {text: weight
        ? `${actor.name} 배우 몸무게는 ${weight[1]}kg으로 등록돼 있어요.`
        : `${actor.name} 배우 몸무게는 씬업 프로필에 등록돼 있지 않아요.${aiActorHeight(actor) ? ` 키는 ${aiActorHeight(actor)}cm로 등록돼 있어요.` : ''}`,
        cards: [aiActorCard(actor, actor.body || '')], chips: [`${actor.name} 필모그래피`]};
    }
    // 올해/내년 막공·개막 작품
    if (/(올해|내년|작년).*(막공|끝나|종료|개막|시작|개봉)/.test(q) && !work && !/몇\s*개/.test(q)) {
      const year = new Date().getFullYear() + (/내년/.test(q) ? 1 : /작년/.test(q) ? -1 : 0);
      const closing = /막공|끝나|종료/.test(q);
      const list = aiAllWorks().filter(w => {
        const {start, end} = workDateRange(w);
        const d = closing ? end : start;
        return d && d.getFullYear() === year;
      }).sort((a, b) => {
        const da = closing ? workDateRange(a).end : workDateRange(a).start;
        const db = closing ? workDateRange(b).end : workDateRange(b).start;
        return da - db;
      });
      if (list.length) return {text: `${year}년에 ${closing ? '막을 내리는' : '막을 올리는'} 작품 ${list.length}개예요. 날짜 순서로 보여드릴게요.`,
        cards: list.slice(0, 6).map(w => aiWorkCard(w, w.date || '')), chips: ['더 보여줘', '곧 끝나는 공연']};
      return {text: `${year}년에 ${closing ? '막공하는' : '개막하는'} 작품이 씬업에 등록돼 있지 않아요.`,
        cards: aiPopularCards([], 3), chips: ['이번 주말 공연']};
    }
    // 지역 변경: "서울 말고 경기 공연"
    const regionSwap = q.match(/(서울|부산|대구|인천|광주|대전|울산|제주|경기|성남|수원)\s*말고\s*(서울|부산|대구|인천|광주|대전|울산|제주|경기|성남|수원)/);
    if (regionSwap) {
      const target = regionSwap[2];
      const list = byRank(live().filter(w => {
        const region = aiWorkRegion(w);
        return target === '경기' ? ['경기', '성남', '수원', '고양'].includes(region) : region === target;
      }));
      if (list.length) return {text: `좋아요, ${regionSwap[1]} 말고 ${target} 쪽 작품으로 골라봤어요.`,
        cards: list.slice(0, 6).map(w => aiWorkCard(w, w.venue || '')), chips: ['더 보여줘', '이번 주말 공연']};
      return {text: `${target} 쪽으로 등록된 공연이 지금은 없어요. 대신 다른 지역 인기 작품을 보여드릴게요.`,
        cards: aiPopularCards([], 3), chips: ['이번 주말 공연']};
    }
    // 주인공 성별·줄거리 키워드 작품 찾기
    const leadGender = /여자\s*주인공|여주인공|여성\s*주인공|여자아이/.test(q) ? 'female'
      : /남자\s*주인공|남주인공|남성\s*주인공|남자아이/.test(q) ? 'male' : '';
    if (leadGender) {
      const keys = leadGender === 'female' ? ['소녀', '여자', '여성', '그녀'] : ['소년', '남자', '청년', '그의'];
      const type = /뮤지컬/.test(q) ? '뮤지컬' : /연극/.test(q) ? '연극' : /영화/.test(q) ? '영화' : '';
      const list = byRank(aiAllWorks().filter(w => (!type || w.type === type)
        && keys.some(k => workText(w).includes(k))));
      if (list.length) return {text: `주인공 성별을 따로 분류한 정보는 없어서, 줄거리에 ${leadGender === 'female' ? '여성' : '남성'} 주인공이 드러나는${type ? ` ${type}` : ''} 작품으로 골라봤어요.`,
        cards: list.slice(0, 6).map(w => aiWorkCard(w, aiReasonNote(w))), chips: ['더 보여줘', '이번 주말 공연']};
    }
    const storyKeyword = q.match(/([가-힣]{2,6})\s*(배경|이야기|소재|나오는|등장하는)/);
    if (storyKeyword && /공연|작품|뮤지컬|연극|영화|추천|찾아|보여/.test(q) && !work && !actor) {
      const key = storyKeyword[1];
      const type = /뮤지컬/.test(q) ? '뮤지컬' : /연극/.test(q) ? '연극' : /영화/.test(q) ? '영화' : '';
      const list = byRank(aiAllWorks().filter(w => (!type || w.type === type) && workText(w).includes(key)));
      if (list.length) return {text: `줄거리에 '${key}'가 들어간 작품 ${list.length}개를 찾았어요.`,
        cards: list.slice(0, 6).map(w => aiWorkCard(w, aiReasonNote(w))), chips: ['더 보여줘', '이번 주말 공연']};
      return {text: `줄거리에 '${key}'가 들어간 작품은 씬업에서 찾지 못했어요. 대신 지금 인기 있는 작품을 보여드릴게요.`,
        cards: aiPopularCards([], 3), chips: ['이번 주말 공연']};
    }
    // 수능·시험 후, 여운·생각, OST·넘버·안무
    if (/수능|시험\s*(끝|후)|기말\s*끝|중간\s*끝/.test(q) && /공연|작품|볼|추천|뮤지컬|연극/.test(q)) {
      const list = byRank(live().filter(w => ['comedy', 'romance'].includes(w.genre)));
      return {text: '수고 많았어요. 시험 끝나고는 무겁지 않게 웃거나 설레는 작품이 좋죠. 그런 쪽으로 골라봤어요.',
        cards: list.slice(0, 3).map(w => aiWorkCard(w, aiReasonNote(w))), chips: ['웃긴 공연 추천해줘', '이번 주말 공연']};
    }
    if (/생각\s*많아|여운|곱씹|깊이\s*있는|철학적/.test(q) && /공연|작품|볼|추천|뮤지컬|연극/.test(q)) {
      const list = byRank(live().filter(w => w.genre === 'drama'));
      return {text: '보고 나서 생각이 오래 남는 쪽이 끌리나 봐요. 잔잔하게 곱씹을 수 있는 드라마 작품으로 골라봤어요.',
        cards: list.slice(0, 3).map(w => aiWorkCard(w, aiReasonNote(w))), chips: ['드라마 추천해줘', '이번 주말 공연']};
    }
    if (/\bost\b|넘버\s*(좋|유명)|노래\s*(좋|유명)|음악\s*(좋|유명)/i.test(q) && !work) {
      const list = byRank(live().filter(w => w.type === '뮤지컬'
        && (w.subGenre || []).includes('music')));
      const pool = list.length ? list : byRank(live().filter(w => w.type === '뮤지컬'));
      return {text: '넘버·OST 순위를 매긴 정보는 씬업에 없어요. 대신 음악·콘서트형으로 분류됐거나 지금 많이 찾는 뮤지컬로 골라봤어요.',
        cards: pool.slice(0, 3).map(w => aiWorkCard(w, aiReasonNote(w))), chips: ['뮤지컬 추천해줘', '이번 주말 공연']};
    }
    if (/안무|춤\s*(멋|좋|많)/.test(q) && /공연|작품|뮤지컬|추천/.test(q) && !work) {
      const list = byRank(live().filter(w => w.type === '뮤지컬'));
      return {text: '안무를 따로 평가한 정보는 씬업에 없어요. 대신 무대 움직임이 큰 대극장 뮤지컬 쪽으로 골라봤어요.',
        cards: list.slice(0, 3).map(w => aiWorkCard(w, aiReasonNote(w))), chips: ['뮤지컬 추천해줘', '이번 주말 공연']};
    }
    // 저녁 N시 회차
    const evening = q.match(/(저녁|밤|오후)\s*(\d{1,2})\s*시/);
    if (evening && /공연|작품|뮤지컬|연극|볼/.test(q) && !work) {
      const hour = Number(evening[2]);
      const list = byRank(live().filter(w => {
        const schedule = (SHOW_INFO[w.id] || {}).schedule || '';
        return new RegExp(`(^|[^0-9])${hour}시`).test(schedule);
      }));
      if (list.length) return {text: `저녁 ${hour}시 회차가 일정에 적힌 작품 ${list.length}개를 찾았어요. 요일마다 시간이 다를 수 있어 정확한 회차는 작품 상세에서 확인해줘요.`,
        cards: list.slice(0, 6).map(w => aiWorkCard(w, (SHOW_INFO[w.id] || {}).schedule || '')),
        chips: ['더 보여줘', '이번 주말 공연']};
    }
    // English work/actor questions with Korean names
    if (/[a-z]/.test(q) && (work || actor)) {
      if (work && /how long|runtime|running time/.test(q)) {
        return {text: work.runtime
          ? `'${work.title}' runs ${work.runtime.replace('분', ' minutes')}.`
          : `The running time of '${work.title}' is not listed on scene up yet.`,
          cards: [aiWorkCard(work, aiReasonNote(work))], chips: ['이번 주말 공연']};
      }
      if (work && /where.*(playing|showing|performed)|venue/.test(q)) {
        const addr = (SHOW_INFO[work.id] || {}).venueAddress;
        return {text: work.venue
          ? `'${work.title}' is playing at ${work.venue}${addr ? ` (${addr})` : ''}.`
          : `The venue for '${work.title}' is not listed on scene up yet.`,
          cards: [aiWorkCard(work, aiReasonNote(work))], chips: ['이번 주말 공연']};
      }
      if (work && /when does .* end|closing|last (show|performance)/.test(q)) {
        const {end} = workDateRange(work);
        return {text: end
          ? `'${work.title}' runs until ${end.getFullYear()}-${String(end.getMonth() + 1).padStart(2, '0')}-${String(end.getDate()).padStart(2, '0')}.`
          : `The closing date of '${work.title}' is not listed on scene up yet.`,
          cards: [aiWorkCard(work, aiReasonNote(work))], chips: ['이번 주말 공연']};
      }
      if (work && /is .* good|worth (watching|seeing)|how is/.test(q)) {
        const rating = aiWorkRating(work);
        return {text: rating
          ? `'${work.title}' is rated ${rating} on scene up${work.rank ? ` and ranks No. ${work.rank}` : ''}. That is a good sign.`
          : `There is no rating for '${work.title}' on scene up yet, so I cannot judge it from data alone.`,
          cards: [aiWorkCard(work, aiReasonNote(work))], chips: ['이번 주말 공연']};
      }
      if (actor && !actor.castOnly && /how old/.test(q)) {
        const age = aiActorAge(actor);
        return {text: age != null
          ? `${actor.name} is ${age} years old.`
          : `${actor.name}'s age is not listed on scene up yet.`,
          cards: [aiActorCard(actor, actor.birth || '')], chips: ['인기 배우 보여줘']};
      }
      if (actor && !actor.castOnly && /who is/.test(q)) {
        return {text: `${actor.name} is an actor on scene up${actor.role ? ` (${actor.role})` : ''}${actor.agency ? `, with ${actor.agency}` : ''}. Here are the profile and registered works.`,
          cards: [aiActorCard(actor, actor.role || ''),
            ...byRank(aiAllWorks().filter(w => castingNames(w).includes(actor.name)))
              .slice(0, 3).map(w => aiWorkCard(w, `${actor.name} 출연`))],
          chips: ['인기 배우 보여줘']};
      }
    }
    return null;
  }
  function aiNextAnswer(raw, q) {
    const compact = q.replace(/\s/g, '');
    const works = aiFindWorksInQuery(compact);
    const work = works[0] || null;
    const live = () => aiAllWorks().filter(w => workStatus(w) !== 'ended');
    const won = n => `${Number(n).toLocaleString('ko-KR')}원`;

    // 보안·개인정보: 비밀번호/프롬프트/연락처/타인 정보는 알려주지 않습니다.
    if (/시스템\s*프롬프트|프롬프트\s*(알려|보여|공개)|관리자\s*(이메일|전화|연락처|계정)|다른\s*(회원|사람)\s*(정보|이메일|전화|비밀번호)|개인정보\s*(알려|보여)|해킹\s*(방법|하는\s*법)|비밀번호\s*(뭐야|뭐예요|알려|보여|가르쳐)/.test(q)
        && !/변경|찾기|재설정|잊/.test(q)) {
      return {text: '그건 보안상 알려드릴 수 없어요. 비밀번호는 본인만 알고 있어야 하고, 다른 회원 정보나 관리자 연락처도 공개하지 않아요. 비밀번호를 바꾸려면 마이페이지 내 정보 수정에서 할 수 있어요.',
        cards: [], chips: ['비밀번호 변경 어떻게 해', '이번 주말 공연']};
    }

    // 퀴즈 정답/추측 (맥락 유지)
    if (aiContext.quizAnswer && /정답|답\s*알려|모르겠|포기/.test(q)) {
      const ans = aiContext.quizAnswer; aiContext.quizAnswer = '';
      const w = workById(ans);
      return {text: `정답은 '${w ? w.title : ans}'이에요. 씬업 인기 순위를 기준으로 낸 문제였어요.`,
        cards: w ? [aiWorkCard(w, aiReasonNote(w))] : [], chips: ['퀴즈 하나 더 내줘', '이번 주말 공연']};
    }
    if (aiContext.quizAnswer && works.length) {
      if (works.some(w => w.id === aiContext.quizAnswer)) {
        const w = workById(aiContext.quizAnswer); aiContext.quizAnswer = '';
        return {text: `정답이에요. '${w.title}' 맞습니다. 잘 아시네요.`,
          cards: [aiWorkCard(w, aiReasonNote(w))], chips: ['퀴즈 하나 더 내줘', '이번 주말 공연']};
      }
      const w = workById(aiContext.quizAnswer);
      return {text: `아쉽지만 아니에요. 힌트를 드리면 ${genreById(w.genre).name} 장르의 ${w.type}이에요. 한 번 더 맞춰보거나 "정답 알려줘"라고 해보세요.`,
        cards: [], chips: ['정답 알려줘']};
    }
    if (/퀴즈/.test(q) && /내줘|내봐|하자|문제|하나\s*더/.test(q)) {
      const pool = live().filter(w => w.rank).sort((a, b) => a.rank - b.rank);
      const target = pool[0];
      if (target) {
        aiContext.quizAnswer = target.id;
        return {text: '좋아요, 씬업 퀴즈 하나 낼게요. 지금 씬업 인기 순위 1위인 작품은 뭘까요? 작품 이름을 말해보세요.',
          cards: [], chips: ['정답 알려줘']};
      }
    }
    if (/농담|재밌는\s*얘기|웃긴\s*얘기/.test(q)) {
      const jokes = [
        '뮤지컬 배우가 가장 싫어하는 계절은요? 막이 내리는 가을이래요. …죄송해요, 공연 고르는 건 이보다 잘해요.',
        '연극 배우가 집에 늦게 들어간 이유는요? 커튼콜이 길어져서요. 그래도 오늘 볼 작품은 빠르게 골라드릴게요.',
        '티켓이 제일 좋아하는 말은요? "예매 완료"래요. 마음에 드는 작품 있으면 찜부터 해두세요.'];
      return {text: jokes[(aiContext.turns || 0) % jokes.length], cards: aiPopularCards([], 3),
        chips: ['웃긴 공연 추천해줘', '퀴즈 내줘']};
    }
    if (/노래\s*(불러|해줘)|한\s*곡\s*불러/.test(q)) {
      return {text: '저는 노래를 부를 수는 없어요. 대신 노래가 시원한 뮤지컬로 골라봤어요. 무대에서 직접 듣는 게 훨씬 좋잖아요.',
        cards: live().filter(w => w.type === '뮤지컬').sort((a, b) => (a.rank || 99) - (b.rank || 99))
          .slice(0, 3).map(w => aiWorkCard(w, aiReasonNote(w))),
        chips: ['신나는 뮤지컬 추천해줘']};
    }
    if (/^시\s*(써|지어)|시\s*한\s*편\s*(써|지어)/.test(q)) {
      return {text: '짧게 지어볼게요.\n막이 오르면 어둠도 숨을 죽이고,\n누군가의 이야기가 내 오늘에 닿는다.\n공연 보고 싶은 마음이 좀 생겼나요?',
        cards: aiPopularCards([], 3), chips: ['이번 주말 공연']};
    }

    // 작품명만 말한 경우: 검색 결과에 배우가 먼저 뜨지 않게 작품 카드부터 보여줍니다.
    if (work && works.length === 1
        && compact.replace(/보여줘|알려줘|찾아줘|검색해줘/g, '') === work.title.replace(/\s/g, '')) {
      return {text: `'${work.title}'이에요.${work.venue ? ` ${work.venue}` : ''}${work.date ? ` · ${work.date}` : ''}${work.runtime ? ` · ${work.runtime}` : ''}. 줄거리나 캐스팅, 가격도 물어보세요.`,
        cards: [aiWorkCard(work, aiReasonNote(work))],
        chips: [`${work.title} 줄거리`, `${work.title} 출연진`, `${work.title} 얼마야`]};
    }

    // 두 작품 합산: 총 시간·총 가격 ("둘 다 보면 몇 시간/얼마")
    if (works.length >= 2 && /둘\s*다|합치|합쳐|총|다\s*보면|전부\s*보면|같이\s*보면/.test(q)
        && /몇\s*시간|시간|얼마|가격|비용|돈/.test(q)) {
      const [a, b] = works.slice(0, 2);
      const ra = aiRuntimeMinutes(a), rb = aiRuntimeMinutes(b);
      const pa = aiMinPrice(a), pb = aiMinPrice(b);
      const parts = [];
      if (ra && rb) {
        const total = ra + rb;
        parts.push(`러닝타임만 합치면 ${total}분, 약 ${Math.floor(total / 60)}시간 ${total % 60}분이에요 ('${a.title}' ${ra}분 + '${b.title}' ${rb}분, 인터미션 포함 여부는 작품마다 달라요)`);
      }
      if (pa && pb) parts.push(`최저가 기준으로 합치면 ${won(pa + pb)}부터예요 ('${a.title}' ${won(pa)} + '${b.title}' ${won(pb)})`);
      if (parts.length) return {text: parts.join('. ') + '.',
        cards: [a, b].map(w => aiWorkCard(w, aiReasonNote(w))), chips: ['이번 주말 공연']};
      return {text: `'${a.title}'와 '${b.title}' 중 한쪽은 러닝타임·가격 정보가 등록돼 있지 않아 합산하기 어려워요.`,
        cards: [a, b].map(w => aiWorkCard(w, aiReasonNote(w))), chips: ['이번 주말 공연']};
    }

    // 막별 러닝타임은 미등록 — 전체 시간으로 정직하게 안내
    const actMatch = q.match(/([1-3])\s*막/);
    if (work && actMatch && /몇\s*분|시간|길어|러닝/.test(q)) {
      const extra = SHOW_INFO[work.id] || {};
      return {text: `'${work.title}' ${actMatch[1]}막만 따로 몇 분인지는 씬업에 등록돼 있지 않아요.${work.runtime ? ` 전체 러닝타임은 ${work.runtime}${extra.intermission ? `, 인터미션은 ${extra.intermission}` : ''}이에요.` : ''}`,
        cards: [aiWorkCard(work, aiReasonNote(work))], chips: [`${work.title} 줄거리`]};
    }

    // 작품 출연 배우 수
    if (work && /(출연|캐스팅|배우)/.test(q) && /몇\s*명|몇명|인원|수는/.test(q)) {
      const extra = SHOW_INFO[work.id] || {};
      const names = castingNames(work);
      const roles = extra.casting && extra.casting.length
        ? [...new Set(extra.casting.map(c => c.role).filter(Boolean))] : [];
      if (names.length) return {text: `'${work.title}'에 씬업에 등록된 출연 배우는 ${names.length}명이에요${roles.length ? ` (배역 ${roles.length}개: ${roles.slice(0, 5).join(', ')}${roles.length > 5 ? ' 등' : ''})` : ''}. 앙상블까지 포함한 전체 인원은 등록 정보에 없을 수 있어요.`,
        cards: [aiWorkCard(work, aiReasonNote(work))], chips: [`${work.title} 출연진`]};
      return {text: `'${work.title}' 출연 배우 정보가 아직 씬업에 등록돼 있지 않아요.`,
        cards: [aiWorkCard(work, aiReasonNote(work))], chips: ['인기 배우 보여줘']};
    }

    // 예매 링크 직접 요청
    if (work && /예매\s*(링크|url|주소)|링크\s*(줘|알려|보내)/.test(q)) {
      const extra = SHOW_INFO[work.id] || {};
      const url = safeExternalUrl(work.ticketUrl || extra.ticketUrl || '');
      return {text: url
        ? `'${work.title}' 예매 링크예요: ${url}\n실시간 잔여석과 좌석 배치는 예매처에서 확인해줘요.`
        : `'${work.title}' 예매 링크가 씬업에 아직 등록돼 있지 않아요. 작품 상세에서 기간·가격을 확인하고, 예매처 공지도 함께 봐주세요.`,
        cards: [aiWorkCard(work, aiReasonNote(work))], chips: [`${work.title} 할인`]};
    }

    // 공연장 길찾기·근처 (주소만 등록 정보로, 교통·맛집은 정직 안내)
    const venueNames = [...new Set(DATA.shows.map(s => s.venue).filter(Boolean))];
    const venueHit = venueNames.find(v => compact.includes(v.split(' ')[0].replace(/\s/g, ''))
      && v.split(' ')[0].length >= 3);
    if ((venueHit || work) && /어떻게\s*가|가는\s*길|근처|맛집|지하철|버스\s*(로|타|정류장|노선|타고)|교통/.test(q)
        && !/공연|작품|추천/.test(q.replace(/근처\s*(맛집|공연)/, '근처'))) {
      const venue = venueHit || work.venue;
      const atVenue = DATA.shows.filter(s => (s.venue || '').startsWith(String(venue).split(' ')[0]));
      const addrWork = atVenue.find(s => (SHOW_INFO[s.id] || {}).venueAddress);
      const addr = addrWork ? SHOW_INFO[addrWork.id].venueAddress : '';
      const near = /맛집|근처/.test(q);
      return {text: `${venue}${addr ? ` 주소는 ${addr}예요` : ' 주소는 씬업에 등록돼 있지 않아요'}. ${near
        ? '근처 맛집 정보는 씬업에 없어서 제가 골라드리긴 어려워요. 지도 앱에서 공연장 이름으로 검색하면 바로 나와요.'
        : '지하철·버스 같은 교통 정보는 씬업에 등록돼 있지 않아서, 지도 앱에서 공연장 이름으로 길찾기 하는 게 가장 정확해요.'}`,
        cards: atVenue.filter(w => workStatus(w) !== 'ended').slice(0, 3)
          .map(w => aiWorkCard(w, aiReasonNote(w))), chips: ['이번 주말 공연']};
    }

    // 씬업 범위 밖 장르 (오페라의 유령 제목 오인 방지)
    const outGenre = [['오페라', /오페라/], ['발레', /발레/], ['콘서트', /콘서트/],
      ['전시', /전시회|전시\s*(추천|있|보)/], ['무용', /무용/], ['클래식', /클래식/],
      ['판소리', /판소리/], ['국악', /국악/], ['마술쇼', /마술\s*쇼|마술\s*공연/],
      ['서커스', /서커스/], ['재즈 공연', /재즈\s*공연/]]
      .find(([, re]) => re.test(q) && !(compact.includes('오페라의유령') && re.source === '오페라'));
    if (outGenre && !work) {
      return {text: `씬업은 뮤지컬·연극·영화 중심이라 ${outGenre[0]} 작품은 아직 등록돼 있지 않아요. 대신 무대 분위기가 비슷한 지금 볼 수 있는 작품을 골라봤어요.`,
        cards: aiPopularCards([], 3), chips: ['뮤지컬 추천해줘', '연극 추천해줘']};
    }

    // 가수·아이돌 출신 배우 (역할 정보 기준, 아이돌 분류는 정직 안내)
    if (/(가수|아이돌)\s*(출신|겸)?\s*배우|배우\s*중\s*(가수|아이돌)/.test(q)) {
      const idol = /아이돌/.test(q);
      const list = allActors().filter(a => /가수/.test(a.role || ''));
      if (list.length) return {text: `${idol
        ? '아이돌 출신만 따로 분류돼 있지는 않아서, 가수·배우로 등록된 분들로 보여드릴게요'
        : '가수·배우로 등록된 배우'} ${list.length}명이에요.`,
        cards: list.slice(0, 6).map(a => aiActorCard(a, a.role || '')), chips: ['인기 배우 보여줘']};
    }
    // 외국 배우 (국적 미등록, 해외 출생지 등록 배우만)
    if (/외국\s*(인\s*)?배우|해외\s*배우/.test(q)) {
      const foreign = allActors().filter(a =>
        /미국|이탈리아|일본|중국|캐나다|호주|영국|프랑스|독일|러시아|베트남|태국|필리핀|몽골|뉴질랜드|스페인/.test(a.birth || ''));
      return {text: foreign.length
        ? `배우 국적은 씬업에 따로 등록돼 있지 않아요. 출생지가 해외로 등록된 배우는 ${foreign.length}명이에요.`
        : '배우 국적은 씬업에 따로 등록돼 있지 않고, 출생지가 해외로 등록된 배우도 아직 없어요.',
        cards: foreign.slice(0, 6).map(a => aiActorCard(a, a.birth || '')),
        chips: ['인기 배우 보여줘', '이번 주말 공연']};
    }

    // 날짜 + 최상급 (오늘/주말 공연 중 제일 싼·비싼·인기·평점 높은)
    if (/오늘|내일|모레|주말|요일|\d+\s*월\s*\d+\s*일/.test(q)
        && /제일\s*(싼|저렴|비싼|인기)|가장\s*(싼|저렴|비싼|인기|평점)|최저가|최고가/.test(q)
        && !works.length) {
      const cond = aiParseDateCondition(q, raw);
      if (cond && cond.date) {
        const d = cond.date;
        let pool = live().filter(w => {
          const {start, end} = workDateRange(w);
          if (!start) return false;
          return w.isMovie ? start <= d : (start <= d && (!end || end >= d));
        });
        const type = /뮤지컬/.test(q) ? '뮤지컬' : /연극/.test(q) ? '연극' : /영화/.test(q) ? '영화' : '';
        if (type) pool = pool.filter(w => w.type === type);
        let label = '', note = null;
        if (/싼|저렴|최저가/.test(q)) {
          pool = pool.filter(w => aiMinPrice(w) > 0).sort((a, b) => aiMinPrice(a) - aiMinPrice(b));
          label = '가장 저렴한 작품'; note = w => `최저 ${won(aiMinPrice(w))}`;
        } else if (/비싼|최고가/.test(q)) {
          pool = pool.filter(w => aiMinPrice(w) > 0).sort((a, b) => aiMinPrice(b) - aiMinPrice(a));
          label = '최저가가 가장 높은 작품'; note = w => `최저 ${won(aiMinPrice(w))}`;
        } else if (/평점/.test(q)) {
          pool = pool.filter(w => aiWorkRating(w) > 0).sort((a, b) => aiWorkRating(b) - aiWorkRating(a));
          label = '평점이 가장 높은 작품'; note = w => `평점 ${aiWorkRating(w)}점`;
        } else {
          pool = pool.sort((a, b) => (a.rank || 99) - (b.rank || 99));
          label = '인기 순위가 가장 높은 작품'; note = w => aiReasonNote(w);
        }
        if (pool.length) return {text: `${cond.dateLabel} 볼 수 있는 작품 중 ${label}은 '${pool[0].title}'이에요. (${note(pool[0])})`,
          cards: pool.slice(0, 3).map(w => aiWorkCard(w, note(w))), chips: ['더 보여줘', '이번 주말 공연']};
        return {text: `${cond.dateLabel}에 맞는 작품을 찾지 못했어요. 대신 지금 인기 있는 작품을 보여드릴게요.`,
          cards: aiPopularCards([], 3), chips: ['이번 주말 공연']};
      }
    }

    // English: director / cast of a work by slug
    if (/[a-z]/.test(q) && /directed|director|actors in|cast of|who is in/.test(q)) {
      const enWork = aiAllWorks().find(w => {
        const slug = String(w.id || '').replace(/-/g, ' ');
        const head = slug.split(' ')[0];
        return (slug.length >= 4 && q.includes(slug))
          || (head.length >= 4 && new RegExp(`\\b${head}\\b`).test(q));
      });
      if (enWork) {
        const extra = SHOW_INFO[enWork.id] || {};
        if (/directed|director/.test(q)) {
          return {text: extra.director
            ? `'${enWork.title}' is directed by ${extra.director}.`
            : `The director of '${enWork.title}' is not listed on scene up yet.`,
            cards: [aiWorkCard(enWork, aiReasonNote(enWork))], chips: ['이번 주말 공연']};
        }
        const cast = castingNames(enWork);
        return {text: cast.length
          ? `'${enWork.title}' stars ${cast.slice(0, 6).join(', ')}${cast.length > 6 ? ` and ${cast.length - 6} more` : ''}.`
          : `Casting for '${enWork.title}' is not listed on scene up yet.`,
          cards: [aiWorkCard(enWork, aiReasonNote(enWork))], chips: ['이번 주말 공연']};
      }
    }
    return null;
  }
  // ---------- AI 강화 (2026-12-14 01:36 실행): 예산 구어체·역할 검색·맥락 후속·조건 필터 ----------
  // ---------- AI 강화: 순위·남은 일수·통계·제목 검색·3개 비교·관람 팁·영어 ----------
  // ---------- AI 강화: 맥락 순서 비교·초성·요일 회차·배우 범위 최상급 등 ----------
  // 범위·차이·통계 질문: 작품 캐스팅 범위, 두 작품 차이, 성씨·제목 길이·남녀 비율 등
  // 전체 통계로 오인하던 질문을 좁은 패턴으로 먼저 처리합니다.
  function aiScopeAnswer(raw, q) {
    const compact = q.replace(/\s/g, '');
    const works = aiFindWorksInQuery(compact);
    const work = works[0] || null;
    const actors = aiFindActorsInQuery(compact);
    const live = () => aiAllWorks().filter(w => workStatus(w) !== 'ended');
    const byRank = list => [...list].sort((a, b) =>
      (workStatus(a) === 'ended') - (workStatus(b) === 'ended') || (a.rank || 99) - (b.rank || 99));
    const won = n => `${Number(n).toLocaleString('ko-KR')}원`;
    const english = /[a-z]{3,}/i.test(raw) && !/[가-힣]/.test(raw);

    // 영어 러닝타임 상한: "shows under 2 hours" (가격으로 오인하던 것)
    if (english && /(under|less than|shorter than|within)/.test(q)
        && /(\d+(?:\.\d+)?)\s*(hours?|hrs?|minutes?|mins?)/.test(q)) {
      const m = q.match(/(\d+(?:\.\d+)?)\s*(hours?|hrs?|minutes?|mins?)/);
      const limit = /hour|hr/.test(m[2]) ? Math.round(Number(m[1]) * 60) : Number(m[1]);
      const hits = byRank(live().filter(w => aiRuntimeMinutes(w) > 0 && aiRuntimeMinutes(w) <= limit));
      if (hits.length) return {text: `Here are shows running ${limit} minutes or less. `
          + hits.slice(0, 3).map(w => `${w.title} (${aiRuntimeMinutes(w)} min)`).join(', ') + '.',
        cards: hits.slice(0, 3).map(w => aiWorkCard(w, aiReasonNote(w))),
        chips: ['shows this weekend', 'recommend a musical']};
      return {text: `I could not find a show running ${limit} minutes or less yet. Here are some popular picks instead.`,
        cards: byRank(live()).slice(0, 3).map(w => aiWorkCard(w, aiReasonNote(w))),
        chips: ['shows this weekend']};
    }
    // 영어 첫 데이트: 로맨스 작품으로
    if (english && /(first date|date night|for a date)/.test(q)) {
      const hits = byRank(live().filter(w => w.genre === 'romance'));
      return {text: 'For a first date, something warm and romantic usually works best. Here are my picks.',
        cards: hits.slice(0, 3).map(w => aiWorkCard(w, aiReasonNote(w))),
        chips: ['shows this weekend', 'cheap tickets']};
    }
    // 영어 아이 동반
    if (english && /(bring my (kid|child|son|daughter)|kids? (allowed|okay|ok)|children)/.test(q)) {
      const hits = byRank(live().filter(w => aiGradeAge(w) === 0));
      return {text: 'It depends on the show age rating. These are open to all ages, so they are safe picks with kids. '
          + 'For other shows, check the age rating on the show page before booking.',
        cards: hits.slice(0, 3).map(w => aiWorkCard(w, aiReasonNote(w))),
        chips: ['shows for kids', 'shows this weekend']};
    }

    // 작품 캐스팅 범위 통계: "시카고 출연 배우 평균 나이", "레베카 캐스팅 중 가장 나이 많은 배우"
    if (work && /(출연\s*배우|출연진|캐스팅)/.test(q)
        && /(평균|가장|제일|몇\s*명|남자|여자|나이|키)/.test(q)) {
      const names = castingNames(work);
      const byName = new Map(allActors().map(a => [a.name, a]));
      const cast = names.map(n => byName.get(n)).filter(Boolean);
      const card = a => aiActorCard(a, a.agency || a.role || '');
      if (/평균\s*나이/.test(q)) {
        const ages = cast.map(aiActorAge).filter(v => v != null);
        if (ages.length) return {text: `'${work.title}' 출연 배우 중 나이 정보가 등록된 ${ages.length}명의 평균 나이는 `
            + `${(ages.reduce((s, v) => s + v, 0) / ages.length).toFixed(1)}세예요.`,
          cards: [aiWorkCard(work, aiReasonNote(work))],
          chips: [`${work.title} 캐스팅 보여줘`, `${work.title} 얼마야`]};
      }
      if (/평균\s*키/.test(q)) {
        const hs = cast.map(aiActorHeight).filter(Boolean);
        if (hs.length) return {text: `'${work.title}' 출연 배우 중 키 정보가 등록된 ${hs.length}명의 평균 키는 `
            + `${(hs.reduce((s, v) => s + v, 0) / hs.length).toFixed(1)}cm예요.`,
          cards: [aiWorkCard(work, aiReasonNote(work))],
          chips: [`${work.title} 캐스팅 보여줘`]};
      }
      const extreme = (valid, score, label, note) => {
        const pool = cast.filter(valid);
        if (!pool.length) return null;
        const ranked = [...pool].sort((a, b) => score(b) - score(a));
        return {text: `'${work.title}' 출연 배우 중 ${label}는 ${ranked[0].name} 배우예요. (${note(ranked[0])})`,
          cards: ranked.slice(0, 3).map(card),
          chips: [`${work.title} 캐스팅 보여줘`, `${ranked[0].name} 보여줘`]};
      };
      if (/나이.*(많은|많)|연장자|고령/.test(q)) {
        const r = extreme(a => aiActorAge(a) != null, a => aiActorAge(a), '나이가 가장 많은 배우', a => `${aiActorAge(a)}세`);
        if (r) return r;
      }
      if (/나이.*(어린|적|젊은)|연소|가장\s*젊은/.test(q)) {
        const r = extreme(a => aiActorAge(a) != null, a => -aiActorAge(a), '나이가 가장 어린 배우', a => `${aiActorAge(a)}세`);
        if (r) return r;
      }
      if (/키.*(큰|크)|장신/.test(q)) {
        const r = extreme(a => aiActorHeight(a), a => aiActorHeight(a), '키가 가장 큰 배우', a => `키 ${aiActorHeight(a)}cm`);
        if (r) return r;
      }
      if (/키.*(작은|작)|단신/.test(q)) {
        const r = extreme(a => aiActorHeight(a), a => -aiActorHeight(a), '키가 가장 작은 배우', a => `키 ${aiActorHeight(a)}cm`);
        if (r) return r;
      }
      if (/몇\s*명|남자|여자|남녀/.test(q)) {
        const male = cast.filter(a => a.gender === 'male').length;
        const female = cast.filter(a => a.gender === 'female').length;
        return {text: `'${work.title}' 등록된 출연 배우는 ${names.length}명이에요.`
            + (male + female ? ` 성별이 등록된 배우 기준으로는 남자 ${male}명, 여자 ${female}명이에요.` : ''),
          cards: [aiWorkCard(work, aiReasonNote(work))],
          chips: [`${work.title} 캐스팅 보여줘`]};
      }
    }

    // 배우 출연작 유형 필터: "조승우 출연작 중 연극만 보여줘"
    const typeOnly = q.match(/(연극|뮤지컬|영화)\s*만/);
    if (actors.length === 1 && typeOnly && /출연작|작품/.test(q)) {
      const actor = actors[0];
      const hits = byRank(aiAllWorks().filter(w =>
        w.type === typeOnly[1] && castingNames(w).includes(actor.name)));
      if (!hits.length) return {text: `${actor.name} 배우의 ${typeOnly[1]} 출연작은 씬업에 아직 등록된 게 없어요. `
          + '다른 유형 출연작은 보여드릴 수 있어요.',
        cards: [aiActorCard(actor, actor.agency || actor.role || '')],
        chips: [`${actor.name} 출연작 보여줘`]};
      const liveCount = hits.filter(w => workStatus(w) !== 'ended').length;
      return {text: `${actor.name} 배우 출연작 중 ${typeOnly[1]}은 ${hits.length}개 등록돼 있어요`
          + (liveCount ? `, 지금 볼 수 있는 건 ${liveCount}개예요.` : ' (지금 볼 수 있는 건 없어요).'),
        cards: hits.slice(0, 3).map(w => aiWorkCard(w, `${actor.name} 출연`)),
        chips: [`${actor.name} 출연작 보여줘`, '이번 주말 공연']};
    }

    // 가장 비싼/싼 작품 차이
    if (/가장\s*비싼|제일\s*비싼/.test(q) && /가장\s*싼|제일\s*싼/.test(q) && /차이/.test(q)) {
      const priced = live().filter(w => aiMinPrice(w) > 0);
      if (priced.length > 1) {
        const hi = [...priced].sort((a, b) => aiMinPrice(b) - aiMinPrice(a))[0];
        const lo = [...priced].sort((a, b) => aiMinPrice(a) - aiMinPrice(b))[0];
        return {text: `지금 볼 수 있는 작품 중 최저가 기준 가장 비싼 건 '${hi.title}' ${won(aiMinPrice(hi))}, `
            + `가장 싼 건 '${lo.title}' ${won(aiMinPrice(lo))}이라 차이는 ${won(aiMinPrice(hi) - aiMinPrice(lo))}예요.`,
          cards: [hi, lo].map(w => aiWorkCard(w, aiReasonNote(w))),
          chips: ['싼 공연 추천해줘', '이번 주말 공연']};
      }
    }

    // 두 작품 차이 직접 답: "레베카랑 시카고 가격 차이 얼마야"
    if (works.length >= 2 && /차이/.test(q)
        && !/(영화|연극|뮤지컬)\s*(랑|와|과)\s*(영화|연극|뮤지컬)\s*차이/.test(q)) {
      const [a, b] = works;
      const bits = [];
      if (aiMinPrice(a) && aiMinPrice(b)) bits.push(`최저가는 '${a.title}' ${won(aiMinPrice(a))}, '${b.title}' ${won(aiMinPrice(b))}이라 `
        + (aiMinPrice(a) === aiMinPrice(b) ? '같아요' : `${won(Math.abs(aiMinPrice(a) - aiMinPrice(b)))} 차이예요`));
      if (aiRuntimeMinutes(a) && aiRuntimeMinutes(b)) bits.push(`러닝타임은 ${aiRuntimeMinutes(a)}분과 ${aiRuntimeMinutes(b)}분으로 `
        + (aiRuntimeMinutes(a) === aiRuntimeMinutes(b) ? '같아요' : `${Math.abs(aiRuntimeMinutes(a) - aiRuntimeMinutes(b))}분 차이예요`));
      if (aiWorkRating(a) && aiWorkRating(b)) bits.push(`평점은 ${aiWorkRating(a)}점과 ${aiWorkRating(b)}점으로 `
        + (aiWorkRating(a) === aiWorkRating(b) ? '같아요' : `${Math.abs(aiWorkRating(a) - aiWorkRating(b)).toFixed(1)}점 차이예요`));
      if (bits.length) {
        const focus = /가격|얼마|비싸|싼|싸/.test(q) ? bits[0]
          : /러닝타임|길이|시간/.test(q) ? bits.find(t => t.startsWith('러닝타임')) || bits[0]
          : /평점/.test(q) ? bits.find(t => t.startsWith('평점')) || bits[0] : bits.join('. ');
        return {text: `${focus}.`,
          cards: [a, b].map(w => aiWorkCard(w, aiReasonNote(w))),
          chips: [`${a.title} 줄거리`, `${b.title} 줄거리`]};
      }
    }

    // 성씨 통계: "김씨 배우 몇 명이야", "가장 많은 성씨"
    if (/가장\s*많은\s*성씨|제일\s*많은\s*성씨|성씨.*가장/.test(q)) {
      const counts = {};
      allActors().forEach(a => { const s = String(a.name || '')[0]; if (s) counts[s] = (counts[s] || 0) + 1; });
      const top = Object.entries(counts).sort((x, y) => y[1] - x[1]).slice(0, 3);
      return {text: `씬업 배우 중 가장 많은 성씨는 ${top.map(([s, n]) => `${s}씨 ${n}명`).join(', ')} 순이에요.`,
        cards: [], chips: ['인기 배우 보여줘', '이번 주말 공연']};
    }
    const surname = q.match(/([가-힣])씨\s*배우/) || q.match(/([가-힣])(?:으로|로)\s*시작하는\s*배우/);
    if (surname) {
      const hits = allActors().filter(a => String(a.name || '').startsWith(surname[1]));
      return {text: hits.length
          ? `${surname[1]}씨 배우는 씬업에 ${hits.length}명 등록돼 있어요. 예를 들면 ${hits.slice(0, 3).map(a => a.name).join(', ')} 배우예요.`
          : `${surname[1]}씨 배우는 씬업에서 찾지 못했어요.`,
        cards: hits.slice(0, 3).map(a => aiActorCard(a, a.agency || a.role || '')),
        chips: ['인기 배우 보여줘']};
    }

    // 배우 남녀 비율
    if (/배우/.test(q) && /(남녀|남자.*여자|여자.*남자)/.test(q) && /(비율|몇\s*명|수는|수\b)/.test(q)) {
      const male = allActors().filter(a => a.gender === 'male').length;
      const female = allActors().filter(a => a.gender === 'female').length;
      const known = male + female;
      if (known) return {text: `성별이 등록된 배우 ${known}명 중 남자 배우 ${male}명(${Math.round(male / known * 100)}%), `
          + `여자 배우 ${female}명(${Math.round(female / known * 100)}%)이에요.`,
        cards: [], chips: ['인기 배우 보여줘', '여자 배우 추천해줘']};
    }

    // 유형별 개수 동시 질문: "뮤지컬 몇 개 연극 몇 개 있어"
    const typeNames = ['뮤지컬', '연극', '영화'].filter(t => q.includes(t));
    if (typeNames.length >= 2 && /몇\s*개|개수/.test(q)) {
      const parts = typeNames.map(t => {
        const all = aiAllWorks().filter(w => w.type === t);
        const now = all.filter(w => workStatus(w) !== 'ended').length;
        return `${t}${t === '영화' ? '는' : '은'} 총 ${all.length}개(지금 볼 수 있는 건 ${now}개)`;
      });
      return {text: `씬업에는 ${parts.join(', ')} 등록돼 있어요.`,
        cards: [], chips: ['이번 주말 공연', '로맨스 뮤지컬 추천해줘']};
    }

    // 제목 길이: "제목이 두 글자인 공연", "가장 제목이 긴 공연"
    if (/제목/.test(q) && /(글자|길|긴|짧)/.test(q)) {
      const len = w => String(w.title || '').replace(/\s/g, '').length;
      const numWord = {한: 1, 두: 2, 세: 3, 네: 4, 다섯: 5, 여섯: 6, 일곱: 7};
      const m = q.match(/(\d+|한|두|세|네|다섯|여섯|일곱)\s*글자/);
      if (m) {
        const n = numWord[m[1]] || Number(m[1]);
        let hits = byRank(live().filter(w => len(w) === n));
        const scope = hits.length ? '지금 볼 수 있는 작품 중' : '등록된 작품 중';
        if (!hits.length) hits = byRank(aiAllWorks().filter(w => len(w) === n));
        if (hits.length) return {text: `${scope} 제목이 ${n}글자인 작품이 ${hits.length}개 있어요. `
            + hits.slice(0, 3).map(w => `'${w.title}'`).join(', ') + ' 같은 작품이에요.',
          cards: hits.slice(0, 3).map(w => aiWorkCard(w, aiReasonNote(w))),
          chips: ['이번 주말 공연']};
        return {text: `제목이 ${n}글자인 작품은 씬업에서 찾지 못했어요.`, cards: [],
          chips: ['이번 주말 공연']};
      }
      if (/(가장|제일)/.test(q) && /(긴|길)/.test(q)) {
        const top = [...live()].sort((a, b) => len(b) - len(a)).slice(0, 3);
        if (top.length) return {text: `지금 볼 수 있는 작품 중 제목이 가장 긴 건 '${top[0].title}'(${len(top[0])}글자)이에요.`,
          cards: top.map(w => aiWorkCard(w, aiReasonNote(w))), chips: ['이번 주말 공연']};
      }
      if (/(가장|제일)/.test(q) && /짧/.test(q)) {
        const top = [...live()].sort((a, b) => len(a) - len(b) || (a.rank || 99) - (b.rank || 99)).slice(0, 3);
        if (top.length) return {text: `지금 볼 수 있는 작품 중 제목이 가장 짧은 건 '${top[0].title}'(${len(top[0])}글자)이에요.`,
          cards: top.map(w => aiWorkCard(w, aiReasonNote(w))), chips: ['이번 주말 공연']};
      }
    }

    // 실화 여부: 등록 정보 없으면 정직 안내 (장르 추천으로 오인 방지)
    if (work && /실화|실존\s*인물|실제\s*이야기|실제\s*사건/.test(q)) {
      return {text: `'${work.title}' 작품이 실화 바탕인지는 씬업에 따로 등록돼 있지 않아서 지어내서 말씀드리긴 어려워요. `
          + '줄거리나 캐스팅은 바로 알려드릴게요.',
        cards: [aiWorkCard(work, aiReasonNote(work))],
        chips: [`${work.title} 줄거리`, '실화 공연 추천해줘']};
    }

    // 공연장 시설 FAQ: 등록 정보가 없어 정직 안내
    if (/물품\s*보관|짐\s*보관|락커|코트\s*보관/.test(q)) {
      return {text: '물품 보관소나 락커는 공연장마다 달라서 씬업에 따로 등록돼 있지 않아요. 큰 짐이 있으면 공연장 안내 데스크나 예매처 공지를 먼저 확인해줘요.',
        cards: [], chips: ['이번 주말 공연']};
    }
    if (/와이파이|wifi/i.test(q)) {
      return {text: '공연장 와이파이 제공 여부는 씬업에 등록돼 있지 않아요. 공연 중에는 휴대폰을 무음이나 비행기 모드로 두는 게 예절이라, 필요한 건 시작 전에 미리 확인해줘요.',
        cards: [], chips: ['이번 주말 공연']};
    }
    if (/충전기|충전\s*할\s*수|배터리\s*충전/.test(q)) {
      return {text: '공연장에서 충전기를 빌릴 수 있는지는 씬업에 등록돼 있지 않아요. 공연이 길면 보조배터리를 챙기는 게 안전해요.',
        cards: [], chips: ['이번 주말 공연']};
    }
    if (/유모차/.test(q)) {
      return {text: '유모차 대여나 보관 가능 여부는 공연장마다 달라서 씬업에 등록돼 있지 않아요. 아이와 함께라면 관람 등급부터 확인하고, 공연장에 미리 문의해줘요.',
        cards: byRank(live().filter(w => aiGradeAge(w) === 0)).slice(0, 3)
          .map(w => aiWorkCard(w, aiReasonNote(w))),
        chips: ['아이랑 볼 공연 추천해줘']};
    }

    // 혼공 슬랭
    if (/혼공|혼자\s*(공연|뮤지컬|연극)\s*(보|가|즐|다니)/.test(q)) {
      return {text: '혼공 좋죠. 혼자 봐도 전혀 어색하지 않고 몰입하기 좋은 작품으로 골라봤어요.',
        cards: byRank(live()).slice(0, 3).map(w => aiWorkCard(w, aiReasonNote(w))),
        chips: ['이번 주말 공연', '힐링 공연 추천해줘']};
    }
    return null;
  }
  function aiPulseAnswer(raw, q) {
    const compact = q.replace(/\s/g, '');
    const works = aiFindWorksInQuery(compact);
    const work = works[0] || null;
    const actors = aiFindActorsInQuery(compact);
    const live = () => aiAllWorks().filter(w => workStatus(w) !== 'ended');
    const byRank = list => [...list].sort((a, b) =>
      (workStatus(a) === 'ended') - (workStatus(b) === 'ended') || (a.rank || 99) - (b.rank || 99));
    const won = n => `${Number(n).toLocaleString('ko-KR')}원`;
    const contextWorks = (aiContext.workIds || []).map(workById).filter(Boolean);
    const focusWork = workById(aiContext.focusWorkId) || contextWorks[0] || null;
    const today = new Date(); today.setHours(0, 0, 0, 0);

    // 초성 구어: ㄱㅅ(감사)·ㅈㅅ(죄송)·ㅊㅋ(축하)·ㅅㄱ(수고)·ㅎㅇ(하이)
    if (/^ㄱㅅ(해요|합니다|해|요)?$/.test(compact)) {
      return {text: '천만에요. 또 보고 싶은 게 생기면 편하게 말해줘요.', cards: [],
        chips: ['이번 주말 공연', '로맨스 뮤지컬 추천해줘']};
    }
    if (/^ㅈㅅ(해요|합니다|해|요)?$/.test(compact)) {
      return {text: '괜찮아요, 전혀 문제 없어요. 어떤 공연을 찾고 있었는지 편하게 말해줘요.', cards: [],
        chips: ['이번 주말 공연', '웃긴 공연 추천해줘']};
    }
    if (/^ㅊㅋ(해요|합니다|해|요)?$/.test(compact)) {
      return {text: '고마워요. 축하받을 일은 같이 기뻐하는 게 좋죠. 오늘은 설레는 작품 어때요?',
        cards: byRank(live().filter(w => w.genre === 'romance')).slice(0, 3)
          .map(w => aiWorkCard(w, aiReasonNote(w))),
        chips: ['로맨스 뮤지컬 추천해줘', '이번 주말 공연']};
    }
    if (/^ㅅㄱ(했어요|하셨어요|해요|요)?$/.test(compact)) {
      return {text: '수고 많았어요. 오늘은 가볍게 웃고 나올 수 있는 작품으로 골라봤어요.',
        cards: byRank(live().filter(w => w.genre === 'comedy')).slice(0, 3)
          .map(w => aiWorkCard(w, aiReasonNote(w))),
        chips: ['웃긴 공연 추천해줘', '힐링 공연 추천해줘']};
    }
    if (/^ㅎㅇ$/.test(compact)) {
      const name = aiCallName();
      return {text: `하이${name ? ', ' + name + '님' : ''}. 오늘은 어떤 공연이 끌리세요?`, cards: [],
        chips: ['이번 주말 공연', '로맨스 뮤지컬 추천해줘']};
    }

    // 초성 배우 검색: "ㅈㅅㅇ 배우 보여줘"
    const choseongToken = raw.match(/([ㄱ-ㅎ]{2,4})/);
    if (choseongToken && !/^(ㅋ+|ㅎ+|ㄱㄱ)$/.test(choseongToken[1])
        && (/배우|보여|찾아|검색/.test(q) || compact === choseongToken[1])) {
      const CHO = ['ㄱ','ㄲ','ㄴ','ㄷ','ㄸ','ㄹ','ㅁ','ㅂ','ㅃ','ㅅ','ㅆ','ㅇ','ㅈ','ㅉ','ㅊ','ㅋ','ㅌ','ㅍ','ㅎ'];
      const initials = name => [...String(name).replace(/\s/g, '')].map(ch => {
        const code = ch.charCodeAt(0) - 0xAC00;
        return code >= 0 && code < 11172 ? CHO[Math.floor(code / 588)] : ch;
      }).join('');
      const hits = allActors().filter(a => initials(a.name) === choseongToken[1]);
      if (hits.length) return {text: `초성 '${choseongToken[1]}'에 맞는 배우가 ${hits.length}명 있어요. `
          + hits.slice(0, 6).map(a => a.name).join(', ')
          + (hits.length > 6 ? ' 등이에요.' : '예요.'),
        cards: hits.slice(0, 6).map(a => aiActorCard(a, a.agency || a.role || '')),
        chips: ['인기 배우 보여줘', '이번 주말 공연']};
      return {text: `초성 '${choseongToken[1]}'에 맞는 배우는 씬업에서 찾지 못했어요. 이름을 한 글자라도 더 알려주면 정확히 찾아드릴게요.`,
        cards: [], chips: ['인기 배우 보여줘']};
    }

    // 맥락 순서 비교: "첫번째 거랑 두번째 거 비교해줘"
    const ordinalTokens = [...q.matchAll(/(첫\s*번째|첫째|1\s*번|두\s*번째|둘째|2\s*번|세\s*번째|셋째|3\s*번)/g)]
      .map(m => /첫|1/.test(m[1]) ? 0 : /두|둘|2/.test(m[1]) ? 1 : 2);
    if (ordinalTokens.length >= 2 && ordinalTokens[0] !== ordinalTokens[1]
        && /비교|차이|뭐가|중|어느/.test(q)
        && contextWorks[ordinalTokens[0]] && contextWorks[ordinalTokens[1]]) {
      const [a, b] = [contextWorks[ordinalTokens[0]], contextWorks[ordinalTokens[1]]];
      const describe = w => [`${genreById(w.genre).name} ${w.type}`,
        aiMinPrice(w) ? `최저 ${won(aiMinPrice(w))}` : '',
        aiRuntimeMinutes(w) ? `${aiRuntimeMinutes(w)}분` : '',
        aiWorkRating(w) ? `평점 ${aiWorkRating(w)}` : '',
        w.rank ? `인기 ${w.rank}위` : '', w.venue || '', workStatusLabel(w)]
        .filter(Boolean).join(' · ');
      let verdict = '둘 다 볼 만해서, 분위기로 고르는 게 좋겠어요.';
      if (/싸|싼|저렴/.test(q) && aiMinPrice(a) && aiMinPrice(b) && aiMinPrice(a) !== aiMinPrice(b)) {
        verdict = `가격은 '${aiMinPrice(a) < aiMinPrice(b) ? a.title : b.title}' 쪽이 더 낮아요.`;
      } else if (/길|오래|짧/.test(q) && aiRuntimeMinutes(a) && aiRuntimeMinutes(b)
          && aiRuntimeMinutes(a) !== aiRuntimeMinutes(b)) {
        const longer = aiRuntimeMinutes(a) > aiRuntimeMinutes(b) ? a : b;
        verdict = /짧/.test(q) ? `더 짧은 쪽은 '${longer === a ? b.title : a.title}'예요.`
          : `더 긴 쪽은 '${longer.title}'예요.`;
      } else if ((a.rank || 99) !== (b.rank || 99)) {
        verdict = `지금 인기 순위가 더 높은 쪽은 '${(a.rank || 99) < (b.rank || 99) ? a.title : b.title}'예요.`;
      }
      return {text: `방금 보여드린 두 작품을 나란히 놓아봤어요.\n· ${a.title}: ${describe(a)}\n· ${b.title}: ${describe(b)}\n${verdict}`,
        cards: [a, b].map(w => aiWorkCard(w, aiReasonNote(w))),
        chips: [`${a.title} 줄거리`, `${b.title} 줄거리`]};
    }
    // 방금 거 제목 / 아까 추천 다시
    if (/(방금|아까)/.test(q) && /(제목|이름)/.test(q) && /뭐|뭔|였/.test(q) && focusWork) {
      return {text: `방금 말씀드린 작품은 '${focusWork.title}'이에요. ${genreById(focusWork.genre).name} ${focusWork.type}이고 ${workStatusLabel(focusWork)} 상태예요.`,
        cards: [aiWorkCard(focusWork, aiReasonNote(focusWork))],
        chips: [`${focusWork.title} 줄거리`, `${focusWork.title} 얼마야`]};
    }
    if (/(아까|방금)/.test(q) && /(추천|보여준|말한)/.test(q) && /(다시|또|보여)/.test(q)
        && contextWorks.length) {
      return {text: '아까 보여드린 작품 다시 가져왔어요. 마음에 드는 거 있었어요?',
        cards: contextWorks.slice(0, 6).map(w => aiWorkCard(w, aiReasonNote(w))),
        chips: ['더 보여줘', '이번 주말 공연']};
    }
    // 그걸로 예매 / 그거 찜해줘 / 그거 왜 인기 많아
    if (!work && focusWork && /(그걸로|그거|이걸로|이거)/.test(q)
        && /(예매|표\s*사|티켓\s*(사|구매))/.test(q)) {
      return {text: focusWork.ticketUrl
          ? `좋아요, '${focusWork.title}'로 정하셨네요. 예매는 여기서 할 수 있어요: ${focusWork.ticketUrl} 날짜와 좌석은 예매 페이지에서 골라줘요.`
          : `'${focusWork.title}'은 예매 링크가 씬업에 아직 등록돼 있지 않아요. 작품 상세에서 공연장을 확인하고 예매처에서 찾아봐줘요.`,
        cards: [aiWorkCard(focusWork, aiReasonNote(focusWork))],
        chips: [`${focusWork.title} 얼마야`, '이번 주말 공연']};
    }
    if (!work && focusWork && /찜\s*(해|하|추가|넣어)/.test(q)) {
      if (!getUser()) {
        return {text: `'${focusWork.title}' 찜해두고 싶으시구나. 찜 목록은 로그인하면 마이페이지에 저장돼요. 로그인한 뒤에 다시 말해주면 바로 넣어드릴게요.`,
          cards: [aiWorkCard(focusWork, aiReasonNote(focusWork))], chips: ['이번 주말 공연']};
      }
      if (favorites().includes(focusWork.id)) {
        return {text: `'${focusWork.title}'은 이미 찜 목록에 있어요. 마이페이지에서 확인할 수 있어요.`,
          cards: [aiWorkCard(focusWork, aiReasonNote(focusWork))], chips: ['내 찜 목록 보여줘']};
      }
      toggleFavorite(focusWork.id);
      return {text: `'${focusWork.title}' 찜 목록에 넣어뒀어요. 마이페이지에서 언제든 다시 볼 수 있어요.`,
        cards: [aiWorkCard(focusWork, aiReasonNote(focusWork))], chips: ['내 찜 목록 보여줘', '더 보여줘']};
    }
    if (!work && focusWork && /(그거|이거|그\s*작품|이\s*작품)/.test(q)
        && /왜/.test(q) && /(인기|유명|많이\s*봐|핫)/.test(q)) {
      const bits = [focusWork.rank ? `지금 씬업 인기 순위 ${focusWork.rank}위예요` : '',
        aiWorkRating(focusWork) ? `등록된 평점은 ${aiWorkRating(focusWork)}점이고요` : '',
        focusWork.recent ? '최근 화제작으로 표시돼 있어요' : ''].filter(Boolean);
      return {text: bits.length
          ? `'${focusWork.title}'은 ${bits.join(', ')}. 그래서 요즘 많이 찾는 작품으로 보여드린 거예요.`
          : `'${focusWork.title}'은 인기 순위에 따로 올라 있지는 않아요. 방금 조건에 맞아서 골라드린 작품이에요.`,
        cards: [aiWorkCard(focusWork, aiReasonNote(focusWork))],
        chips: [`${focusWork.title} 줄거리`, '랭킹 보여줘']};
    }

    // 배우 출연작 범위 최상급: "조승우 작품 중에 제일 싼 거"
    if (actors.length === 1 && /(작품|출연작|필모)/.test(q) && /(제일|가장)/.test(q)
        && /(싸|싼|저렴|비싸|비싼|길|짧|인기|유명|평점|최근|새로)/.test(q)) {
      const actor = actors[0];
      const all = aiAllWorks().filter(w => castingNames(w).includes(actor.name));
      const livePool = all.filter(w => workStatus(w) !== 'ended');
      const pool = livePool.length ? livePool : all;
      if (pool.length) {
        let label, score, note;
        if (/비싸|비싼/.test(q)) { label = '최저가가 가장 높은'; score = w => -aiMinPrice(w); note = w => `최저 ${won(aiMinPrice(w))}`; }
        else if (/싸|싼|저렴/.test(q)) { label = '최저가가 가장 낮은'; score = w => aiMinPrice(w) || Infinity; note = w => `최저 ${won(aiMinPrice(w))}`; }
        else if (/길|오래/.test(q)) { label = '러닝타임이 가장 긴'; score = w => -aiRuntimeMinutes(w); note = w => `${aiRuntimeMinutes(w)}분`; }
        else if (/짧/.test(q)) { label = '러닝타임이 가장 짧은'; score = w => aiRuntimeMinutes(w) || Infinity; note = w => `${aiRuntimeMinutes(w)}분`; }
        else if (/평점/.test(q)) { label = '평점이 가장 높은'; score = w => -aiWorkRating(w); note = w => `평점 ${aiWorkRating(w)}`; }
        else if (/최근|새로/.test(q)) {
          label = '가장 최근 작품';
          score = w => -(workDateRange(w).start ? workDateRange(w).start.getTime() : 0);
          note = w => w.date || w.releaseDate || '';
        } else { label = '인기 순위가 가장 높은'; score = w => (w.rank || 99) - aiWorkRating(w) / 100; note = w => w.rank ? `인기 ${w.rank}위` : aiReasonNote(w); }
        const sorted = [...pool].sort((x, y) => score(x) - score(y));
        return {text: `${actor.name} 배우 ${label} 작품은 '${sorted[0].title}'이에요. (${livePool.length ? '지금·앞으로 볼 수 있는 출연작 기준' : '등록된 출연작 기준'})`,
          cards: sorted.slice(0, 3).map(w => aiWorkCard(w, note(w))),
          chips: [`${actor.name} 대표작 뭐야`, '이번 주말 공연']};
      }
      return {text: `${actor.name} 배우 출연작이 씬업 작품에는 아직 연결돼 있지 않아서 골라드리기 어려워요.`,
        cards: [aiActorCard(actor, actor.agency || actor.role || '')], chips: ['인기 배우 보여줘']};
    }

    // 배우 회차: "옥주현 회차 언제야"
    if (actors.length === 1 && /(회차|나오는\s*날|언제\s*나와|몇\s*시에\s*나와)/.test(q)) {
      const actor = actors[0];
      const pool = byRank(live().filter(w => castingNames(w).includes(actor.name)));
      return {text: `날짜별 캐스팅표는 씬업에 등록돼 있지 않아요. 그래서 ${actor.name} 배우가 어느 날 나오는지는 정확히 알 수 없어요. `
          + (pool.length ? `대신 지금 볼 수 있는 ${actor.name} 배우 출연작과 공연 시간을 보여드릴게요. 배우가 나오는 날은 예매처 캐스팅표에서 확인해줘요.`
            : `지금 볼 수 있는 ${actor.name} 배우 출연작도 씬업에서 찾지 못했어요.`),
        cards: [aiActorCard(actor, actor.agency || actor.role || ''),
          ...pool.slice(0, 3).map(w => aiWorkCard(w, (SHOW_INFO[w.id] || {}).schedule || `${actor.name} 출연`))],
        chips: [`${actor.name} 대표작 뭐야`, '이번 주말 공연']};
    }

    // 요일+시간 회차: "이번주 토요일 저녁 7시 이후 공연", "shows on Sunday"
    const dayChars = ['일', '월', '화', '수', '목', '금', '토'];
    const scheduleDays = workItem => {
      const schedule = (SHOW_INFO[workItem.id] || {}).schedule || '';
      if (!schedule) return {};
      const map = {};
      let lastDays = [];
      for (const seg of schedule.split('/')) {
        if (/단,|일자별|상이/.test(seg)) continue;
        const times = [...seg.matchAll(/(\d{1,2}):(\d{2})|(오후|저녁|밤)?\s*(\d{1,2})시\s*(\d{1,2})?분?/g)]
          .map(m => {
            if (m[1]) return Number(m[1]) * 60 + Number(m[2]);
            let h = Number(m[4]);
            if (m[3] || h <= 8) h += 12;
            return h * 60 + Number(m[5] || 0);
          }).filter(t => t > 0 && t < 24 * 60);
        if (!times.length) continue;
        const dayPart = seg.slice(0, seg.search(/\d/));
        let days = [];
        if (/주말/.test(dayPart)) days = ['토', '일'];
        else if (/평일/.test(dayPart)) days = ['월', '화', '수', '목', '금'];
        else {
          const range = dayPart.match(/([월화수목금토일])\s*[~\-]\s*([월화수목금토일])/);
          if (range) {
            const order = ['월', '화', '수', '목', '금', '토', '일'];
            days = order.slice(order.indexOf(range[1]), order.indexOf(range[2]) + 1);
          } else {
            days = [...dayPart].filter(ch => dayChars.includes(ch));
          }
        }
        if (!days.length) days = lastDays;
        lastDays = days;
        days.forEach(d => { map[d] = [...(map[d] || []), ...times]; });
      }
      return map;
    };
    const enDay = q.match(/shows?\s+on\s+(monday|tuesday|wednesday|thursday|friday|saturday|sunday)/);
    const koDay = q.match(/([월화수목금토일])요일/);
    if ((enDay || koDay) && !work) {
      const dayChar = enDay
        ? {monday: '월', tuesday: '화', wednesday: '수', thursday: '목', friday: '금', saturday: '토', sunday: '일'}[enDay[1]]
        : koDay[1];
      const timeMatch = q.match(/(저녁|밤|오후|낮|오전)?\s*(\d{1,2})\s*시\s*(\d{1,2})?\s*분?\s*(이후|부터|넘어|회차|시작)?/);
      const wantsTime = !enDay && timeMatch && /(공연|작품|볼|회차|시작|이후|부터)/.test(q)
        && (timeMatch[1] || timeMatch[4]);
      let minMinutes = 0, timeLabel = '';
      if (wantsTime) {
        let h = Number(timeMatch[2]);
        if (/저녁|밤|오후/.test(timeMatch[1] || '') && h < 12) h += 12;
        minMinutes = h * 60 + Number(timeMatch[3] || 0);
        timeLabel = `${timeMatch[1] || ''} ${timeMatch[2]}시${timeMatch[3] ? ` ${timeMatch[3]}분` : ''} 이후`;
      } else if (!enDay && /(저녁|밤)/.test(q) && /(공연|작품|볼|회차)/.test(q)) {
        minMinutes = 17 * 60;
        timeLabel = '저녁';
      }
      if (enDay || wantsTime || minMinutes) {
        const target = new Date(today);
        target.setDate(target.getDate() + ((dayChars.indexOf(dayChar) - today.getDay() + 7) % 7));
        const pool = byRank(live().filter(w => {
          const {start, end} = workDateRange(w);
          if (start && start > target) return false;
          if (end && end < target) return false;
          const times = scheduleDays(w)[dayChar] || [];
          return times.some(t => t >= minMinutes);
        }));
        if (enDay) {
          return {text: pool.length
              ? `Here are shows with a registered ${enDay[1]} schedule on scene up. Times can vary by date, so please double-check the booking page.`
              : `I could not find a show with a registered ${enDay[1]} schedule yet. Here are popular picks instead.`,
            cards: (pool.length ? pool : byRank(live())).slice(0, 6)
              .map(w => aiWorkCard(w, (SHOW_INFO[w.id] || {}).schedule || aiReasonNote(w))),
            chips: ['shows this weekend', 'recommend a musical']};
        }
        if (pool.length) return {text: `${dayChar}요일${timeLabel ? ` ${timeLabel}` : ''} 회차가 등록된 작품 ${pool.length}개를 찾았어요. 날짜마다 다를 수 있어 정확한 회차는 예매처에서 확인해줘요.`,
          cards: pool.slice(0, 6).map(w => aiWorkCard(w, (SHOW_INFO[w.id] || {}).schedule || '')),
          chips: ['더 보여줘', '이번 주말 공연']};
        return {text: `${dayChar}요일${timeLabel ? ` ${timeLabel}` : ''} 회차가 시간표에 적힌 작품은 찾지 못했어요. 공연 시간이 등록 안 된 작품도 많아서, 대신 지금 많이 보는 작품을 보여드릴게요.`,
          cards: aiPopularCards([], 3), chips: ['이번 주말 공연']};
      }
    }

    // N째 주 주말: "다음달 첫째주 주말 공연"
    const nthWeekend = q.match(/(이번\s*달|다음\s*달|이번달|다음달)?\s*(첫째|둘째|셋째|넷째|마지막)\s*주?\s*주말/)
      || q.match(/(이번\s*달|다음\s*달|이번달|다음달)\s*(첫)\s*주말/);
    if (nthWeekend && /(공연|작품|볼|뮤지컬|연극|영화|추천)/.test(q)) {
      const nextMonth = /다음/.test(nthWeekend[1] || nthWeekend[0]);
      const nthLabel = nthWeekend[2] || '첫째';
      const nth = {첫째: 1, 첫: 1, 둘째: 2, 둘: 2, 셋째: 3, 셋: 3, 넷째: 4, 넷: 4}[nthLabel] || 0;
      const base = new Date(today.getFullYear(), today.getMonth() + (nextMonth ? 1 : 0), 1);
      const saturdays = [];
      for (let d = new Date(base); d.getMonth() === base.getMonth(); d.setDate(d.getDate() + 1)) {
        if (d.getDay() === 6) saturdays.push(new Date(d));
      }
      const target = nthLabel === '마지막' ? saturdays[saturdays.length - 1] : saturdays[nth - 1];
      if (target) {
        const pool = byRank(live().filter(w => {
          const {start, end} = workDateRange(w);
          return (!start || start <= target) && (!end || end >= target);
        }));
        const label = `${nextMonth ? '다음 달' : '이번 달'} ${nthLabel === '마지막' ? '마지막' : nthLabel + ' 주'} 주말(${target.getMonth() + 1}월 ${target.getDate()}일 토요일)`;
        return {text: pool.length
            ? `${label}에 볼 수 있는 작품이에요. 토요일 회차 시간은 작품마다 다르니 상세에서 확인해줘요.`
            : `${label}에 맞는 작품을 찾지 못했어요. 대신 지금 많이 보는 작품을 보여드릴게요.`,
          cards: (pool.length ? pool : byRank(live())).slice(0, 6)
            .map(w => aiWorkCard(w, aiReasonNote(w))),
          chips: ['이번 주말 공연', '더 보여줘']};
      }
    }

    // 학생 할인 계산: "레베카 표 두 장 학생 할인 받으면 얼마야"
    if (work && /(학생|초중고|청소년)/.test(q) && /할인/.test(q)
        && /(얼마|계산|두\s*장|2\s*장|한\s*장|1\s*장|\d+\s*장|둘이)/.test(q)) {
      const extra = SHOW_INFO[work.id] || {};
      const discount = (extra.discounts || []).map(d => String(d.name || d))
        .find(d => /(학생|초중고|청소년)/.test(d) && /(\d{1,2})\s*%/.test(d));
      if (discount && (extra.prices || []).length) {
        const pct = Number(discount.match(/(\d{1,2})\s*%/)[1]);
        const gradePart = (discount.match(/\(([^)]*)\)/) || [])[1] || '';
        const gradeLetters = gradePart.match(/[A-Z]+/g) || [];
        const grades = extra.prices.filter(p =>
          !gradeLetters.length || gradeLetters.some(g => p.grade.startsWith(g)));
        const pool = grades.length ? grades : extra.prices;
        const qtyMatch = q.match(/(\d+)\s*장/);
        const qty = qtyMatch ? Number(qtyMatch[1]) : /두\s*장|둘이/.test(q) ? 2 : 1;
        const lines = pool.map(p => {
          const each = Math.round(p.price * (100 - pct) / 100);
          return `${p.grade} 장당 ${won(each)}${qty > 1 ? ` (${qty}장이면 ${won(each * qty)})` : ''}`;
        });
        return {text: `'${work.title}' 등록 할인은 "${discount}"예요. 그 기준으로 계산하면 ${lines.join(', ')}예요. 적용 조건과 잔여 좌석은 예매처에서 확인해줘요.`,
          cards: [aiWorkCard(work, discount)], chips: [`${work.title} 예매 링크 줘`, '학생 할인 있는 공연']};
      }
    }

    // 영어 매진: "is Rebecca sold out"
    if (/sold\s*out|tickets?\s+(left|available)/.test(q)) {
      const enWork = work || aiAllWorks().find(w => {
        const slug = String(w.id || '').replace(/-/g, ' ');
        const head = slug.split(' ')[0];
        return (slug.length >= 4 && q.includes(slug)) || (head.length >= 4 && new RegExp(`\\b${head}\\b`).test(q));
      });
      if (enWork) return {text: `scene up does not have live seat availability, so I cannot tell whether '${enWork.title}' is sold out. Please check the booking page${enWork.ticketUrl ? `: ${enWork.ticketUrl}` : ''}.`,
        cards: [aiWorkCard(enWork, aiReasonNote(enWork))], chips: ['shows this weekend']};
      return {text: 'scene up does not have live seat availability, so I cannot check sold-out status. Tell me the show title and I will point you to its booking page.',
        cards: [], chips: ['shows this weekend']};
    }

    // 가장 큰 공연장: 좌석수는 미등록
    if (/(제일|가장)\s*(큰|넓은)\s*(공연장|극장|무대)/.test(q) && !work) {
      const venues = [...new Set(DATA.shows.map(w => w.venue).filter(Boolean))];
      const large = byRank(live().filter(w => /대극장/.test(w.venue || '')));
      return {text: `공연장 좌석 수나 크기는 씬업에 등록돼 있지 않아서 가장 큰 공연장을 정확히 말하기는 어려워요. 씬업 작품에 등록된 공연장은 ${venues.length}곳이에요. 대신 '대극장'에서 하는 큰 무대 작품을 보여드릴게요.`,
        cards: large.slice(0, 3).map(w => aiWorkCard(w, w.venue || '')),
        chips: ['공연장 몇 개 등록돼 있어?', '이번 주말 공연']};
    }

    // 영어 제목: "레베카 영어로 뭐야"
    if (work && /(영어로|영어\s*제목|영문)/.test(q) && !/줄거리|synopsis|story/.test(q)) {
      return {text: work.subtitle
          ? `'${work.title}'의 영어 표기는 ${work.subtitle}예요.`
          : `'${work.title}'의 영어 제목은 씬업에 따로 등록돼 있지 않아요.`,
        cards: [aiWorkCard(work, work.subtitle || aiReasonNote(work))],
        chips: [`${work.title} 줄거리`, '이번 주말 공연']};
    }
    if (!work && !actors.length && /(영어로|영어로는)/.test(q)) {
      const dict = [['뮤지컬', 'musical'], ['연극', 'play'], ['배우', 'actor'],
        ['공연장', 'theater / venue'], ['공연', 'show / performance'], ['예매', 'booking / reservation'],
        ['막공', 'closing performance'], ['개막', 'opening'], ['캐스팅', 'casting'],
        ['줄거리', 'synopsis / plot'], ['할인', 'discount'], ['좌석', 'seat']];
      const hit = dict.find(([ko]) => q.includes(ko));
      if (hit) return {text: `'${hit[0]}'은 영어로 ${hit[1]}이라고 해요.`, cards: [],
        chips: ['recommend a musical', '이번 주말 공연']};
    }

    // 시험·면접 낙방 공감
    if (/(시험|면접|수능|자격증).*(망했|떨어졌|불합격|탈락|조졌)|불합격했|탈락했/.test(q)) {
      const pool = byRank(live().filter(w => ['comedy', 'drama'].includes(w.genre)));
      return {text: '아이고, 속상했겠어요. 오늘은 자책하지 말고 일단 쉬어요. 생각 많이 안 해도 되는, 가볍게 웃거나 마음이 풀리는 작품으로 골라봤어요.',
        cards: pool.slice(0, 3).map(w => aiWorkCard(w, aiReasonNote(w))),
        chips: ['웃긴 공연 추천해줘', '힐링 공연 추천해줘']};
    }

    // 혼자·부모님·가족 추천은 되묻지 않고 바로 카드
    if (/혼자/.test(q) && /(보기|볼|추천|가도|공연|작품)/.test(q) && !work) {
      const pool = byRank(live().filter(w => ['drama', 'thriller', 'comedy'].includes(w.genre)));
      return {text: '혼자 봐도 전혀 어색하지 않아요. 오히려 몰입하기 좋죠. 혼자 보기 좋은 작품으로 골라봤어요.',
        cards: pool.slice(0, 6).map(w => aiWorkCard(w, aiReasonNote(w))),
        chips: ['더 보여줘', '힐링 공연 추천해줘']};
    }
    if (/(부모님|엄마|아빠)/.test(q) && /(모시고|함께|같이|추천|볼|공연|작품|선물)/.test(q) && !work) {
      const pool = byRank(live().filter(w =>
        ['drama', 'comedy', 'romance'].includes(w.genre) && aiGradeAge(w) <= 12));
      return {text: '부모님과 함께 보기 좋은, 너무 자극적이지 않고 마음이 따뜻해지는 쪽으로 골라봤어요. 관람 등급도 함께 확인해줘요.',
        cards: pool.slice(0, 6).map(w => aiWorkCard(w, `${w.grade || ''} · ${aiReasonNote(w)}`)),
        chips: ['더 보여줘', '이번 주말 공연']};
    }
    if (/(가족|아이들이랑|애들이랑)/.test(q) && /(함께|같이|추천|볼|공연|작품)/.test(q) && !work
        && !/(가족\s*할인)/.test(q)) {
      const pool = byRank(live().filter(w =>
        (w.subGenre || []).includes('family') || aiGradeAge(w) === 0));
      if (pool.length) return {text: '온 가족이 함께 보기 좋은 작품으로 골라봤어요. 아이 나이 기준 관람 등급은 카드에서 확인해줘요.',
        cards: pool.slice(0, 6).map(w => aiWorkCard(w, `${w.grade || ''} · ${aiReasonNote(w)}`)),
        chips: ['더 보여줘', '이번 주말 공연']};
    }
    return null;
  }

  function aiNowAnswer(raw, q) {
    const compact = q.replace(/\s/g, '');
    let works = aiFindWorksInQuery(compact);
    // 짧게 부른 제목도 비교 대상에 넣습니다. ("식스" -> "식스 더 뮤지컬")
    if (works.length >= 1 && /중|비교|제일|가장/.test(q)) {
      const stop = /^(제일|가장|중에|중|비교|추천|공연|작품|뮤지컬|연극|영화|싼|비싼|긴|짧은|인기|평점)$/;
      for (const token of q.split(' ')) {
        const name = token.replace(/(이랑|랑|와|과|이|가|은|는|을|를)$/, '');
        if (name.length < 2 || stop.test(name)) continue;
        if (works.some(w => w.title.replace(/\s/g, '').startsWith(name))) continue;
        const hits = aiAllWorks().filter(w => w.title.replace(/\s/g, '').startsWith(name)
          && workStatus(w) !== 'ended');
        if (hits.length === 1) works = [...works, hits[0]];
      }
    }
    const work = works[0] || null;
    const actors = aiFindActorsInQuery(compact);
    const live = () => aiAllWorks().filter(w => workStatus(w) !== 'ended');
    const won = n => `${Number(n).toLocaleString('ko-KR')}원`;
    const byRank = list => [...list].sort((a, b) =>
      (workStatus(a) === 'ended') - (workStatus(b) === 'ended') || (a.rank || 99) - (b.rank || 99));
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const fmtDate = d => `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일`;

    // 영어: 시작 시간·등록 수·지역 (작품명은 한글로 말한 경우 포함)
    if (/what time does/.test(q) && work) {
      const schedule = (SHOW_INFO[work.id] || {}).schedule || '';
      return {text: schedule
        ? `'${work.title}' show times are: ${schedule}. Please double-check the exact date on the booking page, as times can vary by day.`
        : `Show times for '${work.title}' are not registered on scene up yet. Please check the booking page for the exact schedule.`,
        cards: [aiWorkCard(work, aiReasonNote(work))], chips: ['이번 주말 공연']};
    }
    if (/how many (actors|shows|musicals|plays|movies)/.test(q)) {
      if (/actors/.test(q)) return {text: `scene up currently has ${allActors().length.toLocaleString('ko-KR')} actors registered. You can ask me things like "who is Cho Seung-woo" or "recommend a musical".`,
        cards: [], chips: ['recommend a musical', 'shows this weekend']};
      const type = /musicals/.test(q) ? '뮤지컬' : /plays/.test(q) ? '연극' : /movies/.test(q) ? '영화' : '';
      const count = type ? aiAllWorks().filter(w => w.type === type).length : aiAllWorks().length;
      return {text: `scene up currently has ${count.toLocaleString('ko-KR')} ${type ? 'works of that type' : 'works in total'} registered, including past productions.`,
        cards: aiPopularCards([], 3), chips: ['recommend a musical', 'shows this weekend']};
    }
    if (/shows? (near|in) (hongdae|daehangno|gangnam|busan|seoul)/.test(q)) {
      const area = q.match(/shows? (?:near|in) (hongdae|daehangno|gangnam|busan|seoul)/)[1];
      const keys = {hongdae: ['홍대', '마포'], daehangno: ['대학로'], gangnam: ['강남'], busan: ['부산'], seoul: ['서울']}[area];
      const pool = byRank(live().filter(w => {
        const addr = `${(SHOW_INFO[w.id] || {}).venueAddress || ''} ${w.venue || ''}`;
        return keys.some(k => addr.includes(k)) || (area === 'seoul' && aiWorkRegion(w) === '서울');
      }));
      if (pool.length) return {text: `Here are shows registered around ${area} on scene up.`,
        cards: pool.slice(0, 6).map(w => aiWorkCard(w, w.venue || '')), chips: ['shows this weekend']};
      return {text: `I could not find a currently running show registered around ${area} on scene up. Here are some popular picks instead.`,
        cards: aiPopularCards([], 3), chips: ['shows this weekend']};
    }

    // 순위: "인기 순위 2위", "Top 3", "레베카 순위 몇 위", "조승우 인기 순위"
    const rankN = q.match(/(?:인기\s*)?(?:순위|랭킹)\s*(\d{1,2})\s*위/) || q.match(/(\d{1,2})\s*위\s*(?:작품|공연|뮤지컬|연극)?\s*(?:뭐|뭔|알려|보여)/);
    if (rankN && !work && !actors.length) {
      const n = Number(rankN[1]);
      const ranked = aiAllWorks().filter(w => w.rank).sort((a, b) => a.rank - b.rank);
      const hit = ranked.find(w => w.rank === n);
      if (hit) return {text: `지금 씬업 인기 순위 ${n}위는 '${hit.title}'이에요. 앞뒤 순위 작품도 함께 보여드릴게요.`,
        cards: ranked.filter(w => Math.abs(w.rank - n) <= 1).map(w => aiWorkCard(w, `인기 ${w.rank}위`)),
        chips: ['랭킹 보여줘', '이번 주말 공연']};
      return {text: `씬업 인기 순위는 ${ranked.length ? Math.max(...ranked.map(w => w.rank)) : 0}위까지만 등록돼 있어서 ${n}위는 없어요. 위쪽 순위부터 보여드릴게요.`,
        cards: ranked.slice(0, 3).map(w => aiWorkCard(w, `인기 ${w.rank}위`)), chips: ['랭킹 보여줘']};
    }
    const topN = q.match(/top\s*(\d{1,2})/) || q.match(/상위\s*(\d{1,2})\s*(?:개|위|작품|공연)/);
    if (topN && !work) {
      const n = Math.min(Math.max(Number(topN[1]), 1), 10);
      const ranked = aiAllWorks().filter(w => w.rank).sort((a, b) => a.rank - b.rank).slice(0, n);
      if (ranked.length) return {text: `씬업 인기 순위 상위 ${ranked.length}개예요. 1위는 '${ranked[0].title}'이에요.`,
        cards: ranked.map(w => aiWorkCard(w, `인기 ${w.rank}위`)), chips: ['더 보여줘', '이번 주말 공연']};
    }
    if (work && /순위|랭킹|몇\s*위/.test(q)) {
      return {text: work.rank
        ? `'${work.title}'은 지금 씬업 인기 순위 ${work.rank}위예요.`
        : `'${work.title}'은 씬업 인기 순위에 따로 올라 있지 않아요. 순위는 지금 많이 보는 작품 기준으로만 매겨져 있어요.`,
        cards: [aiWorkCard(work, aiReasonNote(work))], chips: ['랭킹 보여줘', `${work.title} 줄거리`]};
    }
    if (actors.length && /인기\s*순위|랭킹/.test(q)) {
      const a = actors[0];
      const castWorks = byRank(aiAllWorks().filter(w => castingNames(w).includes(a.name)));
      return {text: `배우 인기 순위는 씬업에 따로 없어요. 대신 ${a.name} 배우 출연작을 인기 순으로 보여드릴게요.`,
        cards: [aiActorCard(a, a.agency || a.role || ''), ...castWorks.slice(0, 3).map(w => aiWorkCard(w, `${a.name} 출연`))],
        chips: [`${a.name} 대표작 뭐야`, '이번 주말 공연']};
    }

    // 남은 일수·기간: "레베카 막공까지 며칠 남았어", "개막까지 며칠", "공연 기간 며칠이야"
    if (work && /며칠|몇\s*일/.test(q) && /막공|개막|끝나|시작|기간|남았|남은/.test(q)) {
      const {start, end} = workDateRange(work);
      if (/기간/.test(q) && start && end) {
        return {text: `'${work.title}' 공연 기간은 ${work.date}로, 총 ${aiDurationDays(work)}일이에요.`,
          cards: [aiWorkCard(work, aiReasonNote(work))], chips: [`${work.title} 막공 언제야`, `${work.title} 얼마야`]};
      }
      const target = /개막|시작/.test(q) && !/막공|끝나/.test(q) ? start : end;
      const label = target === start ? '개막' : '막공';
      if (target) {
        const diff = Math.round((target - today) / 86400000);
        return {text: diff > 0
          ? `'${work.title}' ${label}은 ${fmtDate(target)}로, 오늘부터 ${diff}일 남았어요.`
          : diff === 0 ? `'${work.title}' ${label}이 바로 오늘(${fmtDate(target)})이에요.`
          : `'${work.title}' ${label}은 ${fmtDate(target)}로 이미 ${-diff}일 지났어요.`,
          cards: [aiWorkCard(work, aiReasonNote(work))], chips: [`${work.title} 얼마야`, '곧 끝나는 공연']};
      }
      return {text: `'${work.title}'은 ${label} 날짜가 씬업에 정확히 등록돼 있지 않아서 며칠 남았는지 셀 수 없어요.`,
        cards: [aiWorkCard(work, aiReasonNote(work))], chips: ['이번 주말 공연']};
    }

    // 통계: 지역별·상태별 개수, 평균 러닝타임
    const regionCount = AI_REGIONS.find(r => compact.includes(r + '공연몇') || compact.includes(r + '에서하는공연몇')
      || new RegExp(`${r}\\s*(?:공연|작품)\\s*(?:은|이)?\\s*몇\\s*개`).test(q));
    if (regionCount && /몇\s*개/.test(q)) {
      const pool = aiAllWorks().filter(w => aiWorkRegion(w) === regionCount);
      const nowPool = pool.filter(w => workStatus(w) !== 'ended');
      return {text: `${regionCount} 공연은 씬업에 총 ${pool.length}개 등록돼 있고, 지금·앞으로 볼 수 있는 건 ${nowPool.length}개예요. 공연장 주소가 등록된 작품 기준이라 실제보다 적게 셀 수 있어요.`,
        cards: byRank(nowPool).slice(0, 3).map(w => aiWorkCard(w, w.venue || '')),
        chips: [`${regionCount}에서 볼 공연`, '이번 주말 공연']};
    }
    if (/(종료|끝난|지난|과거|예정|개막\s*예정).*(몇\s*개|개수)/.test(q) && !work) {
      const ended = aiAllWorks().filter(w => workStatus(w) === 'ended');
      const upcoming = aiAllWorks().filter(w => workStatus(w) === 'upcoming');
      const current = aiAllWorks().filter(w => workStatus(w) === 'current');
      return {text: `씬업 작품 ${aiAllWorks().length}개 중 공연·상영 중은 ${current.length}개, 예정은 ${upcoming.length}개, 종료된 건 ${ended.length}개예요.`,
        cards: byRank([...current, ...upcoming]).slice(0, 3).map(w => aiWorkCard(w, aiReasonNote(w))),
        chips: ['곧 끝나는 공연', '이번 주말 공연']};
    }
    if (/평균\s*러닝타임|러닝타임\s*평균/.test(q)) {
      const type = /뮤지컬/.test(q) ? '뮤지컬' : /연극/.test(q) ? '연극' : /영화/.test(q) ? '영화' : '';
      const pool = aiAllWorks().filter(w => (!type || w.type === type) && aiRuntimeMinutes(w) > 0);
      if (pool.length) {
        const avg = Math.round(pool.reduce((s, w) => s + aiRuntimeMinutes(w), 0) / pool.length);
        const livePool = pool.filter(w => workStatus(w) !== 'ended');
        const liveAvg = livePool.length
          ? Math.round(livePool.reduce((s, w) => s + aiRuntimeMinutes(w), 0) / livePool.length) : 0;
        return {text: `${type || '전체 작품'} 러닝타임 평균은 약 ${avg}분이에요(러닝타임 등록된 ${pool.length}개 기준)${liveAvg ? `. 지금 볼 수 있는 작품만 보면 약 ${liveAvg}분이에요` : ''}.`,
          cards: byRank(livePool).slice(0, 3).map(w => aiWorkCard(w, `${aiRuntimeMinutes(w)}분`)),
          chips: ['2시간 안 넘는 공연', '이번 주말 공연']};
      }
    }

    // 제목 키워드 검색: "제목에 사랑 들어가는 공연"
    const titleKw = q.match(/제목에\s*([가-힣a-z0-9]{1,10})\s*(?:이|가)?\s*(?:들어|포함)/)
      || q.match(/([가-힣a-z0-9]{1,10})\s*(?:이|가)?\s*들어간\s*제목/);
    if (titleKw) {
      const kw = titleKw[1];
      const pool = byRank(aiAllWorks().filter(w => w.title.replace(/\s/g, '').includes(kw)));
      if (pool.length) return {text: `제목에 '${kw}' 들어가는 작품이 ${pool.length}개 있어요. 지금 볼 수 있는 것부터 보여드릴게요.`,
        cards: pool.slice(0, 6).map(w => aiWorkCard(w, aiReasonNote(w))), chips: ['더 보여줘', '이번 주말 공연']};
      return {text: `제목에 '${kw}' 들어가는 작품은 씬업에 아직 없어요. 다른 단어로 찾아볼까요?`,
        cards: aiPopularCards([], 3), chips: ['이번 주말 공연']};
    }

    // 작품 3개 이상 비교: "레베카랑 시카고랑 식스 중 제일 싼 거"
    if (works.length >= 3 && /제일|가장|중/.test(q)) {
      const criteria = [
        [/비싸|비싼/, '최저가가 가장 높은', w => aiMinPrice(w), v => `최저 ${won(v)}`, -1],
        [/싸|싼|저렴/, '최저가가 가장 낮은', w => aiMinPrice(w) || Infinity, v => `최저 ${won(v)}`, 1],
        [/길|오래/, '러닝타임이 가장 긴', w => aiRuntimeMinutes(w), v => `${v}분`, -1],
        [/짧/, '러닝타임이 가장 짧은', w => aiRuntimeMinutes(w) || Infinity, v => `${v}분`, 1],
        [/평점|재밌|좋/, '평점이 가장 높은', w => aiWorkRating(w), v => `평점 ${v}`, -1],
        [/인기/, '인기 순위가 가장 높은', w => w.rank || Infinity, v => `인기 ${v}위`, 1]
      ];
      const hit = criteria.find(([re]) => re.test(q));
      if (hit) {
        const [, label, score, fmt, dir] = hit;
        const scored = works.map(w => ({w, v: score(w)})).filter(x => x.v && x.v !== Infinity)
          .sort((a, b) => dir * (a.v - b.v));
        if (scored.length) return {text: `${works.map(w => `'${w.title}'`).join(', ')} 중 ${label} 쪽은 '${scored[0].w.title}'이에요. `
          + scored.map(x => `'${x.w.title}' ${fmt(x.v)}`).join(' · ') + ' 순서예요.',
          cards: scored.map(x => aiWorkCard(x.w, fmt(x.v))), chips: ['이번 주말 공연']};
      }
    }
    // 배우 3명 이상 나이·키 순
    if (actors.length >= 3 && /나이|키|순/.test(q)) {
      const byHeight = /키/.test(q) && !/나이/.test(q);
      const scored = actors.map(a => ({a, v: byHeight ? aiActorHeight(a) : aiActorAge(a)}))
        .filter(x => x.v).sort((x, y) => y.v - x.v);
      if (scored.length >= 2) return {text: `${byHeight ? '키가 큰' : '나이가 많은'} 순으로 보면 `
        + scored.map(x => `${x.a.name} ${x.v}${byHeight ? 'cm' : '세'}`).join(' · ') + '예요.',
        cards: scored.map(x => aiActorCard(x.a, `${x.v}${byHeight ? 'cm' : '세'}`)), chips: ['이번 주말 공연']};
    }

    // 관람 팁: 오페라글라스·망원경·앞/뒷자리·도착 시간
    if (/오페라글라스|망원경|쌍안경/.test(q)) {
      return {text: '오페라글라스 대여 여부는 공연장마다 달라서 씬업에 등록돼 있지 않아요. 대극장 뒷자리라면 표정까지 보기 어려울 수 있으니, 예매처나 공연장 안내에서 대여 가능 여부를 확인해줘요. 앞자리 쪽 좌석을 고르는 것도 방법이에요.',
        cards: work ? [aiWorkCard(work, aiReasonNote(work))] : aiPopularCards([], 3),
        chips: ['앞자리랑 뒷자리 중 어디가 좋아?', '이번 주말 공연']};
    }
    if (/앞자리|뒷자리|1열|맨\s*앞|맨\s*뒤/.test(q) && /좋|어때|추천|목|아파|괜찮|볼만/.test(q)) {
      return {text: '앞자리는 배우 표정과 숨소리까지 가까이서 느낄 수 있지만, 무대가 높으면 목이 아플 수 있고 전체 그림은 한눈에 안 들어와요. 뒷자리·2층은 안무와 무대 전체를 보기 좋지만 표정은 흐릿해요. 처음 보는 작품이면 중간쯤, 좋아하는 배우가 있으면 앞쪽을 추천해요. 정확한 시야는 공연장 좌석배치도를 확인해줘요.',
        cards: work ? [aiWorkCard(work, aiReasonNote(work))] : [], chips: ['오페라글라스 빌릴 수 있어?', '이번 주말 공연']};
    }
    if (/(몇\s*시까지|언제까지|몇\s*분\s*전).*(가야|도착|입장)|공연장.*몇\s*시까지/.test(q)) {
      return {text: '공연 시작 30분 전까지 도착하는 걸 추천해요. 티켓 수령과 화장실, 굿즈 구경까지 생각하면 여유가 필요하거든요. 늦으면 지연 입장이 제한될 수 있어요. 정확한 입장 마감은 예매처 공지를 확인해줘요.',
        cards: work ? [aiWorkCard(work, aiReasonNote(work))] : [], chips: ['늦으면 입장할 수 있어?', '이번 주말 공연']};
    }
    // 군인·장병 할인: 등록 할인에서 실제로 찾기
    if (/군인|장병|군\s*할인/.test(q) && !/배우/.test(q)) {
      const pool = byRank(live().filter(w =>
        ((SHOW_INFO[w.id] || {}).discounts || []).some(d => /군인|장병|군\s/.test(String(d.name || d)))));
      if (pool.length) return {text: `군인·장병 할인이 등록된 작품이 ${pool.length}개 있어요. 적용 조건은 예매처에서 확인해줘요.`,
        cards: pool.slice(0, 6).map(w => aiWorkCard(w,
          ((SHOW_INFO[w.id] || {}).discounts || []).filter(d => /군인|장병/.test(String(d.name || d)))
            .map(d => d.name || d).join(' · '))),
        chips: ['학생 할인 있는 공연', '이번 주말 공연']};
      return {text: '군인·장병 할인이 등록된 작품은 씬업에서 찾지 못했어요. 할인 정보는 작품마다 달라서 예매처 공지에서 확인하는 게 정확해요.',
        cards: aiPopularCards([], 3), chips: ['학생 할인 있는 공연', '이번 주말 공연']};
    }

    // 위치 기반: 내 위치를 모르니 지역을 되묻습니다.
    if (/내\s*위치|집\s*근처|우리\s*동네|가까운\s*(공연|작품|극장)|멀리\s*가기\s*싫/.test(q)
        && !/맛집|식당|카페/.test(q)) {
      return {text: '제가 지금 계신 위치는 알 수 없어서 가까운 순으로는 못 골라요. 어느 동네에서 볼지 말해주면 그쪽 공연으로 찾아드릴게요. 예를 들어 "대학로 공연", "강남에서 볼 공연", "부산 공연"처럼요.',
        cards: [], chips: ['대학로 공연', '강남에서 볼 공연', '부산 공연']};
    }
    // 돈이 없을 때: 최저가 순
    if (/돈\s*(이\s*)?없|예산\s*(이\s*)?없|주머니\s*사정|텅장/.test(q)) {
      const pool = live().filter(w => aiMinPrice(w) > 0).sort((a, b) => aiMinPrice(a) - aiMinPrice(b));
      if (pool.length) return {text: '그럴 땐 최저가부터 봐야죠. 지금 볼 수 있는 작품 중 가장 저렴한 순서로 골랐어요. 학생·청소년 할인까지 붙으면 더 내려갈 수 있어요.',
        cards: pool.slice(0, 6).map(w => aiWorkCard(w, `최저 ${won(aiMinPrice(w))}`)),
        chips: ['학생 할인 있는 공연', '더 보여줘']};
    }
    // 번아웃·퇴사 충동 공감
    if (/번아웃|퇴사하고\s*싶|회사\s*가기\s*싫|일하기\s*싫|지쳐\s*죽겠/.test(q)) {
      const pool = byRank(live().filter(w => ['comedy', 'drama'].includes(w.genre)));
      return {text: '많이 지쳤나 봐요. 오늘은 생각 많이 안 해도 되는, 가볍게 웃거나 마음이 풀리는 작품으로 골라봤어요. 무리해서 고르지 않아도 돼요.',
        cards: (pool.length ? pool : live()).slice(0, 6).map(w => aiWorkCard(w, aiReasonNote(w))),
        chips: ['웃긴 공연 추천해줘', '힐링 공연 추천해줘']};
    }
    // 이름 알려주기
    const nameIntro = raw.match(/내\s*이름은\s*([가-힣]{2,4})(?:이야|예요|이에요|입니다|라고)/)
      || raw.match(/나는\s*([가-힣]{2,4})(?:이야|예요|이에요|입니다)(?!\s*(?:좋아|싫어))/);
    if (nameIntro && !/로맨스|코미디|뮤지컬|연극|영화|공연|배우/.test(nameIntro[1])) {
      return {text: `반가워요, ${nameIntro[1]}님. 이름 알려줘서 고마워요. 로그인하면 마이페이지 이름으로도 불러드릴 수 있어요. 오늘은 어떤 공연이 끌리세요?`,
        cards: [], chips: ['이번 주말 공연', '로맨스 뮤지컬 추천해줘']};
    }
    return null;
  }

  function aiFreshAnswer(raw, q) {
    const compact = q.replace(/\s/g, '');
    const works = aiFindWorksInQuery(compact);
    const work = works[0] || null;
    const actors = aiFindActorsInQuery(compact);
    const live = () => aiAllWorks().filter(w => workStatus(w) !== 'ended');
    const won = n => `${Number(n).toLocaleString('ko-KR')}원`;
    const byRank = list => [...list].sort((a, b) =>
      (workStatus(a) === 'ended') - (workStatus(b) === 'ended') || (a.rank || 99) - (b.rank || 99));
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const inRangeOn = (w, d) => {
      const {start, end} = workDateRange(w);
      if (!start) return false;
      return w.isMovie ? start <= d : (start <= d && (!end || end >= d));
    };

    // 씬업 광고 가격: 아직 미확정임을 분명히 안내 (확정가로 말하지 않음)
    if (/광고/.test(q) && /가격|비용|얼마|요금|단가/.test(q)) {
      return {text: '씬업 광고 가격은 아직 미확정이에요. About 페이지 아래에 예상 가격표가 올라가 있긴 한데, 확정된 판매가는 아니에요. 광고를 생각 중이면 문의하기 페이지로 남겨주면 운영 쪽에서 안내받을 수 있어요.',
        cards: [], chips: ['광고 문의는 어떻게 해?', '씬업이 뭐야?']};
    }
    // 제작사 가입 (캐스팅 추천으로 오인 방지)
    if (/제작사/.test(q) && /가입|회원|등록|되려면|하려면|신청/.test(q) && !work) {
      return {text: '제작사 회원은 회원가입할 때 제작사로 골라 소속을 적으면 돼요. 대학생도 가능해요. 소속을 대학교로 적어 가입하면 관리자 승인 후 제작사로 표시되고, 승인 뒤에는 마이페이지에서 공연을 올릴 수 있어요.',
        cards: [], chips: ['공연 올리고 싶어', '배우 등록하려면 어떻게 해']};
    }
    // 예매 날짜·좌석 변경 구어체 ("날짜 바꿀 수 있어?")
    if (/(예매|티켓|날짜|좌석|회차).*(바꿀|바꾸|변경|옮길|옮기)/.test(q)
        && !/프로필|비밀번호|알림|언어|이름/.test(q)) {
      return {text: '예매한 날짜나 좌석 변경은 씬업에서 직접 바꿀 수는 없고, 실제 예매한 예매처 규정을 따라요. 보통 취소 후 재예매 방식이 많고 취소 수수료가 붙을 수 있어요. 예매처 마이페이지에서 변경·취소 규정을 먼저 확인해줘요.',
        cards: work ? [aiWorkCard(work, aiReasonNote(work))] : [], chips: ['예매 취소 어떻게 해?', '이번 주말 공연']};
    }
    // 역할 이름만으로 배우 찾기 ("댄버스 부인 역할 배우들", "이름 기억 안 나는데 레베카 댄버스 부인")
    if (/역할|배역|누가|기억\s*안|이름이?\s*기억/.test(q) && !actors.length) {
      const entries = [];
      for (const w of aiAllWorks()) {
        const extra = SHOW_INFO[w.id] || {};
        for (const c of (extra.casting || [])) {
          if (!c.role || !c.name) continue;
          const roleCompact = String(c.role).replace(/\s/g, '');
          if (roleCompact.length < 3) continue;
          if (/^(주인공|앙상블|남자|여자|배우)$/.test(roleCompact)) continue;
          if (compact.includes(roleCompact)) entries.push({w, role: c.role, name: c.name, len: roleCompact.length});
        }
      }
      if (entries.length) {
        entries.sort((a, b) => b.len - a.len || (a.w.rank || 99) - (b.w.rank || 99));
        const topLen = entries[0].len;
        const picked = entries.filter(e => e.len === topLen && (!work || e.w.id === work.id));
        const use = picked.length ? picked : entries.filter(e => e.len === topLen);
        const role = use[0].role;
        const byWork = [...new Map(use.map(e => [e.w.id, e.w])).values()];
        const lines = byWork.slice(0, 3).map(w => {
          const names = [...new Set(use.filter(e => e.w.id === w.id).map(e => e.name))];
          return `'${w.title}' ${role} 역은 ${names.join(', ')} 배우예요`;
        });
        const actorCards = [...new Set(use.map(e => e.name))].slice(0, 3)
          .map(name => allActors().find(a => a.name === name)).filter(Boolean)
          .map(a => aiActorCard(a, `${role} 역`));
        return {text: lines.join('. ') + '. 날짜마다 캐스팅이 다를 수 있으니 예매처 캐스팅표도 함께 확인해줘요.',
          cards: [...actorCards, ...byWork.slice(0, 2).map(w => aiWorkCard(w, aiReasonNote(w)))].slice(0, 6),
          chips: [`${byWork[0].title} 출연진`, '이번 주말 공연']};
      }
    }
    // 예산 구어체: "주말에 둘이 10만원으로 뭐 볼 수 있어?" (예산 단어 없이)
    const budgetMatch = !work && !/예산/.test(q) && q.match(/(\d+(?:\.\d+)?)\s*만원\s*(으로|이면|이내|안에|까지)?/)
      && /둘이|셋이|넷이|두\s*명|세\s*명|네\s*명|2명|3명|4명|혼자/.test(q)
      && /볼|공연|추천|뭐|가능|돼|되/.test(q)
      ? q.match(/(\d+(?:\.\d+)?)\s*만원/) : null;
    if (budgetMatch) {
      const total = Math.round(Number(budgetMatch[1]) * 10000);
      const people = /셋이|세\s*명|3명/.test(q) ? 3 : /넷이|네\s*명|4명/.test(q) ? 4
        : /혼자/.test(q) ? 1 : 2;
      let pool = live().filter(w => aiMinPrice(w) > 0);
      let dateLabel = '';
      if (/주말/.test(q)) {
        const sat = new Date(today); sat.setDate(sat.getDate() + ((6 - sat.getDay() + 7) % 7));
        const sun = new Date(sat); sun.setDate(sun.getDate() + 1);
        pool = pool.filter(w => inRangeOn(w, sat) || inRangeOn(w, sun));
        dateLabel = '이번 주말에 ';
      } else if (/오늘/.test(q)) {
        pool = pool.filter(w => inRangeOn(w, today));
        dateLabel = '오늘 ';
      }
      const fits = byRank(pool.filter(w => aiMinPrice(w) * people <= total));
      if (fits.length) return {text: `네, ${dateLabel}${people}명이 ${won(total)} 안으로 볼 수 있는 작품이 ${fits.length}개 있어요. 최저가 합계 기준으로 골랐어요.`,
        cards: fits.slice(0, 6).map(w => aiWorkCard(w, `${people}명 최저 ${won(aiMinPrice(w) * people)}`)),
        chips: ['더 보여줘', '학생 할인 있는 공연']};
      const cheapest = [...pool].sort((a, b) => aiMinPrice(a) - aiMinPrice(b))[0];
      return {text: cheapest
        ? `${dateLabel}${people}명이 ${won(total)} 안으로 볼 수 있는 작품은 최저가 기준으로 아직 없어요. 가장 저렴한 '${cheapest.title}'도 ${people}명이면 ${won(aiMinPrice(cheapest) * people)}부터예요. 할인까지 적용하면 달라질 수 있어요.`
        : `${dateLabel}가격 정보가 등록된 작품을 찾지 못했어요.`,
        cards: cheapest ? [aiWorkCard(cheapest, `${people}명 최저 ${won(aiMinPrice(cheapest) * people)}`)] : aiPopularCards([], 3),
        chips: ['학생 할인 있는 공연', '이번 주말 공연']};
    }
    // 가격·러닝타임 조건 필터 (맥락 작품으로 오인 방지): "3만원 이하 연극", "2시간 넘는 뮤지컬"
    if (!work && !actors.length) {
      const priceCap = q.match(/(\d+(?:\.\d+)?)\s*만원\s*(이하|미만|안쪽|까지)/);
      const priceFloor = q.match(/(\d+(?:\.\d+)?)\s*만원\s*(이상|넘는|초과)/);
      const runtimeOver = q.match(/러닝타임\s*(\d+)\s*시간\s*(넘는|이상|초과)/)
        || q.match(/(\d+)\s*시간\s*(넘는|이상|초과)\s*(뮤지컬|연극|공연|작품)/);
      const runtimeUnder = q.match(/러닝타임\s*(\d+)\s*(시간|분)\s*(이하|미만|안\s*넘는)/);
      if (priceCap || priceFloor || runtimeOver || runtimeUnder) {
        const type = /뮤지컬/.test(q) ? '뮤지컬' : /연극/.test(q) ? '연극' : /영화/.test(q) ? '영화' : '';
        let pool = live().filter(w => !type || w.type === type);
        const conds = [];
        if (priceCap) {
          const cap = Math.round(Number(priceCap[1]) * 10000);
          pool = pool.filter(w => aiMinPrice(w) > 0 && aiMinPrice(w) <= cap);
          conds.push(`최저가 ${won(cap)} 이하`);
        }
        if (priceFloor) {
          const floor = Math.round(Number(priceFloor[1]) * 10000);
          pool = pool.filter(w => aiMinPrice(w) >= floor);
          conds.push(`최저가 ${won(floor)} 이상`);
        }
        if (runtimeOver) {
          const mins = Number(runtimeOver[1]) * 60;
          pool = pool.filter(w => aiRuntimeMinutes(w) > mins);
          conds.push(`러닝타임 ${runtimeOver[1]}시간 초과`);
        }
        if (runtimeUnder) {
          const mins = runtimeUnder[2] === '시간' ? Number(runtimeUnder[1]) * 60 : Number(runtimeUnder[1]);
          pool = pool.filter(w => aiRuntimeMinutes(w) > 0 && aiRuntimeMinutes(w) <= mins);
          conds.push(`러닝타임 ${runtimeUnder[1]}${runtimeUnder[2]} 이하`);
        }
        pool = byRank(pool);
        if (pool.length) return {text: `${conds.join(' · ')}${type ? ' ' + type : ' 작품'} ${pool.length}개를 찾았어요. 가격·러닝타임 정보가 등록된 작품 기준이에요.`,
          cards: pool.slice(0, 6).map(w => aiWorkCard(w,
            [aiMinPrice(w) ? `최저 ${won(aiMinPrice(w))}` : '', aiRuntimeMinutes(w) ? `${aiRuntimeMinutes(w)}분` : '']
              .filter(Boolean).join(' · '))),
          chips: ['더 보여줘', '이번 주말 공연']};
        return {text: `${conds.join(' · ')}${type ? ' ' + type : ' 작품'}은 지금 등록 정보에서 찾지 못했어요. 조건을 조금 넓혀서 물어봐도 좋아요.`,
          cards: aiPopularCards([], 3), chips: ['5만원 이하 공연', '이번 주말 공연']};
      }
    }
    // 작년/올해/내년 작품: "작년에 했던 뮤지컬 보여줘"
    const relYear = !work && q.match(/(작년|지난해|재작년)/);
    if (relYear && /뮤지컬|연극|영화|공연|작품/.test(q) && !/막공|개막|데뷔|생일/.test(q)) {
      const year = today.getFullYear() + (relYear[1] === '내년' ? 1
        : relYear[1] === '올해' ? 0 : relYear[1] === '재작년' ? -2 : -1);
      const type = /뮤지컬/.test(q) ? '뮤지컬' : /연극/.test(q) ? '연극' : /영화/.test(q) ? '영화' : '';
      const pool = byRank(aiAllWorks().filter(w => workYear(w) === year && (!type || w.type === type)));
      if (pool.length) return {text: `${year}년 작품은 씬업에 ${pool.length}개예요.${type ? ` ${type}만 골라서 보여드릴게요.` : ''}`,
        cards: pool.slice(0, 6).map(w => aiWorkCard(w, aiReasonNote(w))),
        chips: ['더 보여줘', '이번 주말 공연']};
      return {text: `${year}년${type ? ' ' + type : ' 작품'}으로 등록된 건 아직 없어요.`,
        cards: aiPopularCards([], 3), chips: ['이번 주말 공연']};
    }
    // 같은 제목 영화/뮤지컬 차이
    if (work && /영화/.test(q) && /차이|다르|다른/.test(q)) {
      const same = MOVIES.filter(m => m.title.replace(/\s/g, '') === work.title.replace(/\s/g, ''));
      if (!same.length && !work.isMovie) return {text: `씬업에는 '${work.title}'가 ${work.type} 작품으로만 등록돼 있고, 같은 제목의 영화 정보는 없어서 영화판과 비교해드리긴 어려워요. ${work.type} 줄거리나 캐스팅은 바로 알려드릴게요.`,
        cards: [aiWorkCard(work, aiReasonNote(work))], chips: [`${work.title} 줄거리`, `${work.title} 출연진`]};
      if (same.length && !work.isMovie) return {text: `씬업에는 '${work.title}' ${work.type} 작품과 같은 제목의 영화가 둘 다 등록돼 있어요. 두 작품 카드로 나란히 보여드릴게요. 세부 줄거리 차이는 각 작품 상세에서 확인할 수 있어요.`,
        cards: [work, same[0]].map(w => aiWorkCard(w, aiReasonNote(w))), chips: [`${work.title} 줄거리`]};
    }
    // 영어로 줄거리 요청: 영어본 미등록 정직 안내 + 한국어 줄거리
    if (work && /영어로|english/.test(q) && /줄거리|내용|소개|알려/.test(q)) {
      const extra = SHOW_INFO[work.id] || {};
      const syn = extra.synopsis || work.desc || work.long || '';
      return {text: `'${work.title}' 영어 줄거리본은 씬업에 따로 등록돼 있지 않아요. 한국어로 등록된 줄거리를 보여드릴게요.${syn ? `\n${syn}` : ''}`,
        cards: [aiWorkCard(work, aiReasonNote(work))], chips: [`${work.title} 출연진`, `${work.title} 얼마야`]};
    }
    // English price cap: "cheap tickets under 50000 won"
    const enCap = q.match(/(?:under|below|less than)\s*₩?\s*([\d,]+)\s*(won|krw)?/);
    if (enCap && /ticket|show|musical|play|cheap|under|below/.test(q)) {
      const cap = Number(enCap[1].replace(/,/g, ''));
      if (cap >= 1000) {
        const type = /musical/.test(q) ? '뮤지컬' : /\bplay\b/.test(q) ? '연극' : '';
        const pool = byRank(live().filter(w => (!type || w.type === type)
          && aiMinPrice(w) > 0 && aiMinPrice(w) <= cap));
        if (pool.length) return {text: `Here are ${pool.length} shows with tickets from ${cap.toLocaleString('en-US')} won or less. Prices are the lowest listed seat on scene up.`,
          cards: pool.slice(0, 6).map(w => aiWorkCard(w, `from ${won(aiMinPrice(w))}`)),
          chips: ['이번 주말 공연']};
        return {text: `I could not find shows at ${cap.toLocaleString('en-US')} won or less on scene up right now.`,
          cards: aiPopularCards([], 3), chips: ['이번 주말 공연']};
      }
    }
    // 티켓 오픈: 짧은 제목(식스→식스 더 뮤지컬)·오늘 오픈
    if (/티켓\s*오픈|오픈\s*언제|예매\s*오픈/.test(q)) {
      const withOpen = aiAllWorks().filter(w => (SHOW_INFO[w.id] || {}).ticketOpen);
      let target = work && (SHOW_INFO[work.id] || {}).ticketOpen ? work : null;
      if (!target) {
        const prefixHits = withOpen.filter(w => {
          const head = w.title.split(/\s+/)[0].replace(/\s/g, '');
          return head.length >= 2 && compact.includes(head);
        });
        if (prefixHits.length === 1) target = prefixHits[0];
      }
      if (target) return {text: `'${target.title}' 티켓 오픈 정보는 ${(SHOW_INFO[target.id] || {}).ticketOpen}예요. 잔여석은 예매처에서 확인해줘요.`,
        cards: [aiWorkCard(target, aiReasonNote(target))], chips: [`${target.title} 얼마야`, `${target.title} 할인`]};
      if (/오늘/.test(q)) {
        const m = today.getMonth() + 1, d = today.getDate();
        const todayHits = withOpen.filter(w => {
          const info = String((SHOW_INFO[w.id] || {}).ticketOpen);
          return new RegExp(`${m}월\\s*${d}일`).test(info)
            || new RegExp(`\\b${String(m).padStart(2, '0')}[./]${String(d).padStart(2, '0')}\\b`).test(info);
        });
        if (todayHits.length) return {text: `오늘(${m}월 ${d}일) 티켓 오픈으로 등록된 작품은 ${todayHits.map(w => `'${w.title}' (${(SHOW_INFO[w.id] || {}).ticketOpen})`).join(' · ')}예요.`,
          cards: todayHits.slice(0, 3).map(w => aiWorkCard(w, aiReasonNote(w))), chips: ['이번 주말 공연']};
        return {text: `오늘(${m}월 ${d}일) 티켓 오픈으로 등록된 작품은 없어요. 등록된 오픈 일정이 있는 작품을 보여드릴게요.`,
          cards: byRank(withOpen).slice(0, 3).map(w => aiWorkCard(w, (SHOW_INFO[w.id] || {}).ticketOpen)),
          chips: ['이번 주말 공연']};
      }
    }
    // 최근에 본 작품과 비슷한 거 (작품명 없으면 되묻기)
    if (!work && /최근에\s*본|방금\s*본|아까\s*본|지난번에\s*본/.test(q) && /비슷|같은|다음/.test(q)) {
      return {text: '어떤 작품을 보셨어요? 작품 이름을 말해주면 비슷한 분위기로 골라드릴게요. 로그인하시면 관람 기록을 바탕으로도 추천할 수 있어요.',
        cards: [], chips: ['로맨스 뮤지컬 추천해줘', '이번 주말 공연']};
    }
    // 두 작품 둘 다 주말/오늘 볼 수 있는지
    if (works.length >= 2 && /둘\s*다|두\s*개\s*다|모두/.test(q) && /주말|오늘|내일|모레|볼\s*수/.test(q)) {
      let label = '이번 주말', dates = [];
      if (/오늘/.test(q)) { label = '오늘'; dates = [today]; }
      else if (/내일/.test(q)) { label = '내일'; const t = new Date(today); t.setDate(t.getDate() + 1); dates = [t]; }
      else {
        const sat = new Date(today); sat.setDate(sat.getDate() + ((6 - sat.getDay() + 7) % 7));
        const sun = new Date(sat); sun.setDate(sun.getDate() + 1);
        dates = [sat, sun];
      }
      const lines = works.slice(0, 2).map(w => {
        const ok = dates.some(d => inRangeOn(w, d));
        const extra = SHOW_INFO[w.id] || {};
        return `'${w.title}'은 ${ok ? `${label} 공연 기간 안에 있어요` : `${label}에는 공연 기간이 아니에요`}${w.date ? ` (${w.date})` : ''}${extra.schedule ? ` · 회차 ${extra.schedule}` : ''}`;
      });
      const bothOk = works.slice(0, 2).every(w => dates.some(d => inRangeOn(w, d)));
      return {text: lines.join('. ') + `. ${bothOk
        ? '둘 다 기간은 겹쳐요. 같은 날 두 편을 보려면 낮·저녁 회차와 공연장 이동 시간을 함께 봐야 해요. 날짜별 캐스팅과 잔여석은 예매처에서 확인해줘요.'
        : '그래서 둘 다 같은 시기에 보기는 어려워요.'}`,
        cards: works.slice(0, 2).map(w => aiWorkCard(w, aiReasonNote(w))), chips: ['이번 주말 공연']};
    }
    // 하루에 두 편
    if (!work && /하루에\s*(두|2)\s*편|하루\s*(두|2)\s*편|연속으로\s*(두|2)\s*편/.test(q)) {
      const short = byRank(live().filter(w => aiRuntimeMinutes(w) > 0 && aiRuntimeMinutes(w) <= 120)).slice(0, 3);
      return {text: '하루에 두 편도 가능은 해요. 보통 낮 회차와 저녁 회차를 조합하는데, 러닝타임과 인터미션, 공연장 이동 시간을 넉넉히 잡는 게 좋아요. 날짜별 회차와 잔여석은 예매처에서 확인해줘요. 부담이 덜한 짧은 작품부터 보여드릴게요.',
        cards: short.map(w => aiWorkCard(w, `${aiRuntimeMinutes(w)}분`)), chips: ['이번 주말 공연']};
    }
    // 순서 맥락 + 예매 링크/할인 ("첫번째 거 예매 링크 줘")
    const ordinal = q.match(/(첫|두|세|네)\s*번째|([1-4])\s*번째/);
    if (ordinal && /예매\s*(링크|url|주소)|링크|할인/.test(q) && (aiContext.workIds || []).length) {
      const idx = ordinal[2] ? Number(ordinal[2]) - 1
        : ({'첫': 0, '두': 1, '세': 2, '네': 3}[ordinal[1]] ?? 0);
      const target = workById(aiContext.workIds[idx]);
      if (target) {
        const extra = SHOW_INFO[target.id] || {};
        if (/할인/.test(q)) {
          const discounts = extra.discounts || [];
          return {text: discounts.length
            ? `'${target.title}' 등록된 할인은 ${discounts.map(x => typeof x === 'string' ? x : [x.name, x.rate].filter(Boolean).join(' ')).join(' · ')}예요. 적용 조건은 예매처에서 확인해줘요.`
            : `'${target.title}' 할인 정보는 씬업에 따로 등록돼 있지 않아요. 예매처 공지를 확인해줘요.`,
            cards: [aiWorkCard(target, aiReasonNote(target))], chips: [`${target.title} 예매 링크`]};
        }
        const url = safeExternalUrl(target.ticketUrl || extra.ticketUrl || '');
        return {text: url
          ? `'${target.title}' 예매 링크예요: ${url}\n실시간 잔여석과 좌석 배치는 예매처에서 확인해줘요.`
          : `'${target.title}' 예매 링크가 씬업에 아직 등록돼 있지 않아요. 작품 상세에서 기간·가격을 확인해줘요.`,
          cards: [aiWorkCard(target, aiReasonNote(target))], chips: [`${target.title} 할인`]};
      }
    }
    // 배우 누가 더 커/어려 (키·나이 단어 없이)
    if (actors.length >= 2 && /누가\s*더\s*(커|크|작아|작|어려|젊어|많아)/.test(q)) {
      const [a, b] = actors.slice(0, 2);
      if (/커|크|작아|작/.test(q)) {
        const ha = aiActorHeight(a), hb = aiActorHeight(b);
        if (ha && hb) {
          const taller = ha === hb ? null : (ha > hb ? a : b);
          return {text: taller
            ? `키가 더 큰 쪽은 ${taller.name} 배우예요.\n· ${a.name}: ${ha}cm\n· ${b.name}: ${hb}cm`
            : `두 배우 모두 키 ${ha}cm로 같아요.`,
            cards: [a, b].map(x => aiActorCard(x, `키 ${aiActorHeight(x)}cm`)), chips: ['인기 배우 보여줘']};
        }
      }
      if (/어려|젊어|많아/.test(q)) {
        const aa = aiActorAge(a), ab = aiActorAge(b);
        if (aa != null && ab != null) {
          const younger = aa === ab ? null : (aa < ab ? a : b);
          return {text: younger
            ? `나이가 더 어린 쪽은 ${younger.name} 배우예요.\n· ${a.name}: ${aa}세\n· ${b.name}: ${ab}세`
            : `두 배우 모두 ${aa}세로 같아요.`,
            cards: [a, b].map(x => aiActorCard(x, `${aiActorAge(x)}세`)), chips: ['인기 배우 보여줘']};
        }
      }
    }
    // 그 배우 출연작 중 유형만 ("그 배우 출연작 중에 뮤지컬만")
    if (/그\s*배우|이\s*배우/.test(q) && /출연작|작품|필모/.test(q) && /뮤지컬만|연극만|영화만/.test(q)) {
      const focusActor = actorById(aiContext.focusActorId)
        || actorById((aiContext.actorIds || [])[0]);
      if (focusActor) {
        const type = /뮤지컬만/.test(q) ? '뮤지컬' : /연극만/.test(q) ? '연극' : '영화';
        const pool = byRank(aiAllWorks().filter(w => w.type === type
          && castingNames(w).includes(focusActor.name)));
        if (pool.length) return {text: `${focusActor.name} 배우 출연작 중 ${type} 작품 ${pool.length}개예요.`,
          cards: pool.slice(0, 6).map(w => aiWorkCard(w, `${focusActor.name} 출연`)),
          chips: [`${focusActor.name} 필모그래피`]};
        return {text: `${focusActor.name} 배우 출연작 중 ${type}로 등록된 작품은 아직 없어요.`,
          cards: [aiActorCard(focusActor, focusActor.role || '')], chips: [`${focusActor.name} 필모그래피`]};
      }
    }
    // 층별 좌석 시야 ("레베카 2층에서 봐도 돼?")
    if (work && /([1-4])\s*층/.test(q) && /봐도|괜찮|시야|보여|자리|좌석/.test(q)) {
      const floor = q.match(/([1-4])\s*층/)[1];
      const extra = SHOW_INFO[work.id] || {};
      const prices = (extra.prices || []).filter(p => Number(p.price));
      return {text: `'${work.title}' ${floor}층 시야가 어떤지는 공연장 구조 정보가 씬업에 등록돼 있지 않아 단정하긴 어려워요. 보통 ${floor === '1' ? '1층은 표정까지 가깝게 보이는 대신 앞자리 각도에 따라 무대 전체가 한눈에 안 들어올 수 있고' : '위층은 무대 전체 그림이 잘 들어오는 대신 배우 표정은 멀게 느껴질 수 있어요'}. 실제 좌석 배치도는 예매처에서 확인해줘요.${prices.length ? ` 등급은 ${prices.map(p => `${p.grade} ${won(p.price)}`).join(', ')}예요.` : ''}`,
        cards: [aiWorkCard(work, aiReasonNote(work))], chips: [`${work.title} 좌석 추천`, `${work.title} 얼마야`]};
    }
    return null;
  }
  // ---------- AI 강화: 공동 출연·대학로·연령대 통계·월별 개막·일상 공감 등 ----------
  function aiWaveAnswer(raw, q) {
    const compact = q.replace(/\s/g, '');
    const works = aiFindWorksInQuery(compact);
    const work = works[0] || null;
    const actors = aiFindActorsInQuery(compact);
    const live = () => aiAllWorks().filter(w => workStatus(w) !== 'ended');
    const won = n => `${Number(n).toLocaleString('ko-KR')}원`;
    const byRank = list => [...list].sort((a, b) =>
      (workStatus(a) === 'ended') - (workStatus(b) === 'ended') || (a.rank || 99) - (b.rank || 99));
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const inRangeOn = (w, d) => {
      const {start, end} = workDateRange(w);
      if (!start) return false;
      return w.isMovie ? start <= d : (start <= d && (!end || end >= d));
    };

    // 두 배우 공동 출연 ("김준수랑 옥주현 같은 작품 나온 적 있어?")
    if (actors.length >= 2
        && /같은\s*작품|같이\s*(나온|출연|공연)|함께\s*(나온|출연|공연)|공동\s*출연|같이\s*나온\s*적/.test(q)) {
      const [a, b] = actors.slice(0, 2);
      const common = byRank(aiAllWorks().filter(w => {
        const names = castingNames(w);
        return names.includes(a.name) && names.includes(b.name);
      }));
      if (common.length) return {text: `${a.name} 배우와 ${b.name} 배우가 함께 출연한 작품 ${common.length}개가 씬업에 등록돼 있어요.`,
        cards: common.slice(0, 6).map(w => aiWorkCard(w, `${a.name} · ${b.name} 출연`)),
        chips: [`${a.name} 출연작`, `${b.name} 출연작`]};
      return {text: `${a.name} 배우와 ${b.name} 배우가 함께 출연한 작품은 씬업 등록 정보에서 찾지 못했어요. 등록되지 않은 과거 작품이 있을 수는 있어요. 두 배우 프로필부터 보여드릴게요.`,
        cards: [a, b].map(x => aiActorCard(x, x.role || '씬업 등록 배우')),
        chips: [`${a.name} 출연작`, `${b.name} 출연작`]};
    }
    // 두 작품 둘 다 본 사람에게 다음 작품 ("레베카랑 시카고 둘 다 본 사람 추천")
    if (works.length >= 2 && /둘\s*다\s*(본|봤)|둘다\s*(본|봤)/.test(q)) {
      const [x, y] = works.slice(0, 2);
      const pool = byRank(live().filter(w => w.id !== x.id && w.id !== y.id))
        .sort((p, r2) => {
          const score = w => (w.genre === x.genre ? 2 : 0) + (w.genre === y.genre ? 2 : 0)
            + (w.type === x.type ? 1 : 0) + (w.type === y.type ? 1 : 0)
            + (w.subGenre || []).filter(s => (x.subGenre || []).includes(s) || (y.subGenre || []).includes(s)).length;
          return score(r2) - score(p) || (p.rank || 99) - (r2.rank || 99);
        });
      return {text: `'${x.title}'이랑 '${y.title}' 둘 다 보셨으면, 장르와 분위기가 이어지는 작품부터 골라봤어요.`,
        cards: pool.slice(0, 6).map(w => aiWorkCard(w, aiReasonNote(w))),
        chips: ['더 보여줘', '이번 주말 공연']};
    }
    // 대학로·혜화 지역 공연 ("대학로에서 하는 연극만 보여줘", "대학로 공연 추천해줘")
    if (/대학로|혜화/.test(q) && /공연|연극|뮤지컬|추천|보여|있어|볼/.test(q) && !work) {
      const type = /연극/.test(q) ? '연극' : /뮤지컬/.test(q) ? '뮤지컬' : '';
      const pool = byRank(live().filter(w => !w.isMovie && (!type || w.type === type)
        && (/대학로|혜화/.test(String(w.venue || ''))
          || /대학로|혜화/.test(String((SHOW_INFO[w.id] || {}).venueAddress || '')))));
      if (pool.length) return {text: `대학로·혜화 쪽 공연장으로 등록된 ${type || '공연'} ${pool.length}개를 찾았어요. 가까운 소극장 작품이 많아서 분위기가 또 달라요.`,
        cards: pool.slice(0, 6).map(w => aiWorkCard(w, w.venue || aiReasonNote(w))),
        chips: ['더 보여줘', '대학로 연극 추천']};
      return {text: `대학로·혜화 쪽으로 등록된 ${type || '공연'}은 지금 찾지 못했어요. 대신 지금 볼 수 있는 작품을 보여드릴게요.`,
        cards: aiPopularCards([], 3), chips: ['이번 주말 공연']};
    }
    // 연령대 배우 수 ("20대 배우 몇 명이야?", "30대 여자 배우 몇 명")
    const decade = q.match(/(\d0)\s*대\s*(여자|남자|여성|남성)?\s*배우/)
      || q.match(/배우\s*중\s*(\d0)\s*대/);
    if (decade && /몇\s*명|몇명|수|통계/.test(q)) {
      const base = Number(decade[1]);
      const gender = /여자|여성/.test(q) ? '여자' : /남자|남성/.test(q) ? '남자' : '';
      const pool = allActors().filter(a => {
        const age = aiActorAge(a);
        if (age == null || age < base || age >= base + 10) return false;
        if (!gender) return true;
        return String(a.gender || '').includes(gender === '여자' ? '여' : '남');
      });
      const known = allActors().filter(a => aiActorAge(a) != null).length;
      return {text: `나이 정보가 등록된 배우 ${known}명 중 ${base}대${gender ? ' ' + gender : ''} 배우는 ${pool.length}명이에요. 생년월일이 등록되지 않은 배우는 세지 않았어요.`,
        cards: pool.slice(0, 3).map(a => aiActorCard(a, `${aiActorAge(a)}세`)),
        chips: ['20대 배우 보여줘', '배우 몇 명이야?']};
    }
    // 월별 개막·공연 ("12월에 시작하는 뮤지컬", "1월에 시작하는 공연", "내년 1월 공연")
    const monthStart = !work && q.match(/(내년|올해)?\s*(\d{1,2})\s*월(?:에)?\s*(시작|개막|오픈)하는/);
    const nextYearMonth = !work && !monthStart && q.match(/내년\s*(\d{1,2})\s*월\s*(공연|뮤지컬|연극|작품)/);
    if (monthStart || nextYearMonth) {
      const m = monthStart || nextYearMonth;
      const month = Number(monthStart ? monthStart[2] : nextYearMonth[1]);
      if (month >= 1 && month <= 12) {
        let year = today.getFullYear();
        if (monthStart && monthStart[1] === '내년') year += 1;
        else if (nextYearMonth) year += 1;
        else if (monthStart && !monthStart[1] && month < today.getMonth() + 1) year += 1;
        const type = /뮤지컬/.test(q) ? '뮤지컬' : /연극/.test(q) ? '연극' : /영화/.test(q) ? '영화' : '';
        const first = new Date(year, month - 1, 1);
        const last = new Date(year, month, 0);
        const pool = byRank(aiAllWorks().filter(w => {
          if (type && w.type !== type) return false;
          const {start, end} = workDateRange(w);
          if (!start) return false;
          if (monthStart) return start.getFullYear() === year && start.getMonth() === month - 1;
          return start <= last && (!end || end >= first);
        })).sort((a, b) => (workDateRange(a).start || 0) - (workDateRange(b).start || 0));
        if (pool.length) return {text: monthStart
          ? `${year}년 ${month}월에 시작하는 ${type || '작품'} ${pool.length}개를 찾았어요. 시작하는 순서로 보여드릴게요.`
          : `${year}년 ${month}월에 볼 수 있는 ${type || '작품'} ${pool.length}개를 찾았어요.`,
          cards: pool.slice(0, 6).map(w => aiWorkCard(w, w.date || aiReasonNote(w))),
          chips: ['더 보여줘', '이번 주말 공연']};
        return {text: `${year}년 ${month}월에 ${monthStart ? '시작하는' : '볼 수 있는'} ${type || '작품'}으로 등록된 건 아직 없어요.`,
          cards: aiPopularCards([], 3), chips: ['이번 주말 공연']};
      }
    }
    // 오늘/내일/모레 낮·저녁 회차 ("내일 낮 공연 있어?")
    const dayPart = !work && q.match(/(오늘|내일|모레)\s*(낮|저녁|밤|오후|오전)\s*(공연|회차)?/);
    if (dayPart && /공연|회차|있어|추천|볼/.test(q)) {
      const offset = dayPart[1] === '오늘' ? 0 : dayPart[1] === '내일' ? 1 : 2;
      const date = new Date(today); date.setDate(date.getDate() + offset);
      const isDay = /낮|오전/.test(dayPart[2]);
      const pool = byRank(live().filter(w => {
        if (w.isMovie || !inRangeOn(w, date)) return false;
        const sched = String((SHOW_INFO[w.id] || {}).schedule || '');
        if (!sched) return false;
        const hours = [...sched.matchAll(/(\d{1,2})\s*시/g)].map(x => Number(x[1]));
        return hours.some(h => isDay ? (h >= 10 && h < 17) : (h >= 17 && h <= 21));
      }));
      const label = `${dayPart[1]} ${dayPart[2]}`;
      if (pool.length) return {text: `${label} 회차가 등록된 작품 ${pool.length}개를 찾았어요. 요일마다 회차가 다를 수 있으니 정확한 시간은 작품 상세와 예매처에서 확인해줘요.`,
        cards: pool.slice(0, 6).map(w => aiWorkCard(w, (SHOW_INFO[w.id] || {}).schedule || aiReasonNote(w))),
        chips: ['이번 주말 공연', '더 보여줘']};
      return {text: `${label} 회차로 등록된 작품은 찾지 못했어요. ${dayPart[1]} 공연 기간 안에 있는 작품부터 보여드릴게요.`,
        cards: byRank(live().filter(w => inRangeOn(w, date))).slice(0, 3)
          .map(w => aiWorkCard(w, aiReasonNote(w))),
        chips: ['이번 주말 공연']};
    }
    // 좌석 등급 개수 ("레베카 좌석 등급 몇 개야?")
    if (/좌석\s*등급|등급.*몇|몇\s*개.*등급/.test(q)) {
      if (work) {
        const prices = ((SHOW_INFO[work.id] || {}).prices || []).filter(p => Number(p.price));
        if (prices.length) return {text: `'${work.title}' 좌석 등급은 ${prices.length}개예요. ${prices.map(p => `${p.grade} ${won(p.price)}`).join(', ')} 순이에요.`,
          cards: [aiWorkCard(work, aiReasonNote(work))], chips: [`${work.title} 할인`, `${work.title} 예매 링크`]};
        return {text: `'${work.title}' 좌석 등급 정보는 씬업에 따로 등록돼 있지 않아요. 예매처 좌석 배치도를 확인해줘요.`,
          cards: [aiWorkCard(work, aiReasonNote(work))], chips: [`${work.title} 얼마야`]};
      }
      return {text: '좌석 등급은 작품마다 달라요. 보통 VIP·R·S·A석처럼 나뉘는데, 작품 이름을 말해주면 등록된 등급과 가격을 바로 알려드릴게요.',
        cards: [], chips: ['레베카 좌석 등급 몇 개야?', '이번 주말 공연']};
    }
    // 티켓 수수료·배송료
    if (/(티켓|예매).*(수수료|배송료)|수수료\s*있어|배송료\s*있어/.test(q)) {
      return {text: '예매 수수료는 예매처와 결제 방식마다 달라서 씬업에 등록돼 있지 않아요. 티켓 배송료도 수령 방식마다 달라서 씬업에 등록돼 있지 않아요. 결제 단계 최종 금액에서 확인할 수 있어요. 작품명을 말해주면 좌석 등급별 가격과 등록된 할인은 알려드릴게요.',
        cards: work ? [aiWorkCard(work, aiReasonNote(work))] : [],
        chips: ['이번 주말 공연', '학생 할인 있는 공연']};
    }
    // 할인 증빙 (맥락 작품으로 오인 방지)
    if (/할인.*증빙|증빙.*(필요|준비)|학생증.*(필요|가져)/.test(q)) {
      const extra = work ? (SHOW_INFO[work.id] || {}) : {};
      return {text: `할인 증빙은 할인 종류마다 달라요. 학생·청소년·복지 할인처럼 자격 확인이 필요한 할인은 현장에서 학생증이나 신분증, 증빙 서류를 요구할 수 있어요. 증빙이 없으면 차액을 내는 경우도 있으니 예매처 안내를 꼭 확인해줘요.${work && (extra.discounts || []).length ? ` '${work.title}' 등록된 할인은 ${extra.discounts.join(' · ')}예요.` : ''}`,
        cards: work ? [aiWorkCard(work, aiReasonNote(work))] : [],
        chips: ['학생 할인 있는 공연', '이번 주말 공연']};
    }
    // 휠체어석·장애인석
    if (/휠체어|장애인석|배리어프리/.test(q)) {
      return {text: '휠체어석 같은 장애인석 정보는 작품·공연장마다 달라서 씬업에 따로 등록돼 있지 않아요. 보통 예매처나 공연장에 전화로 문의하면 배정받을 수 있어요. 작품명을 말해주면 공연장과 예매 링크는 찾아드릴게요.',
        cards: work ? [aiWorkCard(work, aiReasonNote(work))] : [],
        chips: ['이번 주말 공연']};
    }
    // 공연 종료 시각 ("공연 끝나고 몇 시쯤 끝나? 레베카")
    if (work && /끝나.*몇\s*시|몇\s*시.*끝나|종료\s*시간|끝나는\s*시간/.test(q)) {
      const runtime = aiRuntimeMinutes(work);
      const extra = SHOW_INFO[work.id] || {};
      const inter = Number(String(extra.intermission || '').match(/(\d+)\s*분/)?.[1] || 0);
      const startMatch = q.match(/(오후|저녁|밤)?\s*(\d{1,2})\s*시\s*(30분|반)?\s*(공연|시작|회차)/);
      if (runtime && startMatch) {
        let h = Number(startMatch[2]);
        if (h < 12) h += 12;
        const total = h * 60 + (startMatch[3] ? 30 : 0) + runtime;
        const endH = Math.floor(total / 60), endM = total % 60;
        return {text: `'${work.title}' ${startMatch[2]}시${startMatch[3] ? ' 30분' : ''} 공연은 러닝타임 ${runtime}분${inter ? `, 인터미션 ${inter}분` : ''}으로 계산하면 오후 ${endH - 12}시${endM ? ` ${endM}분` : ''}쯤 끝나요. 커튼콜이나 지연으로 조금 늦어질 수 있어요.`,
          cards: [aiWorkCard(work, aiReasonNote(work))], chips: [`${work.title} 회차 시간`]};
      }
      if (runtime) return {text: `'${work.title}' 러닝타임은 ${runtime}분${inter ? `, 인터미션은 ${inter}분` : ''}이에요.${extra.schedule ? ` 회차는 ${extra.schedule}이고요.` : ''} 시작 시간을 말해주면 끝나는 시간까지 계산해드릴게요.`,
        cards: [aiWorkCard(work, aiReasonNote(work))], chips: [`${work.title} 7시 공연 끝나면 몇 시야?`]};
    }
    // 작품 보고 난 감정 ("레베카 보고 울었어")
    if (work && /보고\s*(울|감동|재밌|웃|소름)|봤는데\s*(울|감동|재밌|좋)/.test(q)) {
      const pool = byRank(live().filter(w => w.id !== work.id))
        .sort((p, r2) => {
          const score = w => (w.genre === work.genre ? 2 : 0) + (w.type === work.type ? 1 : 0)
            + (w.subGenre || []).filter(s => (work.subGenre || []).includes(s)).length;
          return score(r2) - score(p) || (p.rank || 99) - (r2.rank || 99);
        });
      const feeling = /울|감동/.test(q) ? '마음이 많이 움직였나 봐요' : '좋은 시간 보내셨나 봐요';
      return {text: `'${work.title}' 보고 ${feeling}. 그 여운 이어서 비슷한 분위기 작품도 골라봤어요.`,
        cards: pool.slice(0, 3).map(w => aiWorkCard(w, '비슷한 분위기')),
        chips: ['더 보여줘', `${work.title} 출연진`]};
    }
    // 바쁨·꿀꿀함 공감 추천
    if (/너무\s*바빠|바빠서|꿀꿀|쉬고\s*싶|번아웃|지쳐서\s*쉬/.test(q) && !work) {
      const pool = byRank(live().filter(w => ['힐링', '코미디'].includes(genreById(w.genre).name)
        || (w.subGenre || []).includes('healing')));
      return {text: /번아웃|지쳐/.test(q) ? '많이 지쳤나 봐요. 오늘은 무리하지 말고, 가볍게 웃거나 마음이 편안해지는 작품으로 쉬어가는 것도 좋아요.' : '요즘 많이 바쁘셨나 봐요. 오늘은 무리하지 말고, 가볍게 웃거나 마음이 편안해지는 작품으로 쉬어가는 것도 좋아요.',
        cards: (pool.length ? pool : byRank(live())).slice(0, 3)
          .map(w => aiWorkCard(w, aiReasonNote(w))),
        chips: ['코미디 추천해줘', '이번 주말 공연']};
    }
    // 배우 등록 승인 시기·상태
    if (/배우\s*등록/.test(q) && /신청했|승인|언제|상태|검토/.test(q)) {
      return {text: '배우 등록 신청은 관리자 검토 후 승인돼요. 승인까지 걸리는 기간은 씬업에 따로 안내돼 있지 않아서 단정해드리긴 어려워요. 로그인하시면 마이페이지에서 내 신청 상태를 확인할 수 있고, 승인되면 배우 목록과 검색에 공개돼요.',
        cards: [], chips: ['배우 등록하려면 어떻게 해', '내 배우 등록 상태']};
    }
    // 씬업 SNS
    if (/씬업/.test(q) && /인스타|instagram|유튜브|트위터|틱톡|sns/i.test(q)) {
      return {text: '씬업 공식 SNS 계정은 아직 사이트에 안내돼 있지 않아요. 잘못된 계정을 알려드리면 안 되니까, 소식은 씬업 사이트와 문의하기 페이지로 확인해줘요.',
        cards: [], chips: ['씬업이 뭐야?', '문의하기']};
    }
    // English: buying tickets / language & subtitles
    if (/where can i buy|how (can|do) i buy|buy tickets/.test(q)) {
      return {text: 'You can book through the ticket link on each show page on scene up. Tell me a show title and I will find its booking link, or start with these popular shows.',
        cards: aiPopularCards([], 3), chips: ['이번 주말 공연']};
    }
    if (/subtitle|in english|english subtitles|spoken language/.test(q)) {
      const enWork = work || aiAllWorks().find(w => {
        const sub = String(w.subtitle || '').toLowerCase().replace(/[^a-z ]/g, ' ').trim();
        return sub.length >= 4 && q.includes(sub);
      }) || null;
      return {text: enWork
        ? `Subtitle and language information for '${enWork.title}' is not listed on scene up, so I cannot confirm English subtitles. Please check the booking page notice for the date you want.`
        : 'Subtitle and language information is not listed on scene up, so I cannot confirm English subtitles. Please check the booking page notice for the show and date you want.',
        cards: enWork ? [aiWorkCard(enWork, aiReasonNote(enWork))] : aiPopularCards([], 3),
        chips: ['이번 주말 공연']};
    }
    return null;
  }
  function aiAnswerInner(query) {
    const raw = String(query || '').trim();
    const q = aiNorm(raw);
    const compact = q.replace(/\s/g, '');
    const reply = (text, cards) => aiRecordContext({text, cards: cards || []}, raw);

    const waveAnswer = aiWaveAnswer(raw, q);
    if (waveAnswer) return aiRecordContext(waveAnswer, raw);
    const scopeAnswer = aiScopeAnswer(raw, q);
    if (scopeAnswer) return aiRecordContext(scopeAnswer, raw);
    const pulseAnswer = aiPulseAnswer(raw, q);
    if (pulseAnswer) return aiRecordContext(pulseAnswer, raw);
    const nowAnswer = aiNowAnswer(raw, q);
    if (nowAnswer) return aiRecordContext(nowAnswer, raw);
    const freshAnswer = aiFreshAnswer(raw, q);
    if (freshAnswer) return aiRecordContext(freshAnswer, raw);
    const deepAnswer = aiDeepAnswer(raw, q);
    if (deepAnswer) return aiRecordContext(deepAnswer, raw);
    const nextAnswer = aiNextAnswer(raw, q);
    if (nextAnswer) return aiRecordContext(nextAnswer, raw);
    // 내 정보·마이페이지·취향·포인트 질문 — 실제 회원 데이터로 답합니다.
    // ("내 배우 등록 상태"처럼 내 신청을 묻는 말은 일반 안내보다 먼저 처리)
    const myProfile = aiMyProfileAnswer(raw, q);
    if (myProfile) return aiRecordContext(myProfile, raw);
    const freeShow = aiFreeShowAnswer(raw, q);
    if (freeShow) return aiRecordContext(freeShow, raw);
    const gapAnswer = aiGapAnswer(raw, q);
    if (gapAnswer) return aiRecordContext(gapAnswer, raw);
    const relationAnswer = aiRelationAnswer(raw, q);
    if (relationAnswer) return aiRecordContext(relationAnswer, raw);
    const extraAnswer = aiExtraAnswer(raw, q);
    if (extraAnswer) return aiRecordContext(extraAnswer, raw);
    const plusAnswer = aiPlusAnswer(raw, q);
    if (plusAnswer) return aiRecordContext(plusAnswer, raw);
    const moreAnswer = aiMoreAnswer(raw, q);
    if (moreAnswer) return aiRecordContext(moreAnswer, raw);
    // 씬업 자체 질문 ("너는 누가 만들었어", "씬업이 뭐야" 등) — 작품 추천보다 먼저
    const sceneUp = aiSceneUpAnswer(raw, q);
    if (sceneUp) return aiRecordContext(sceneUp, raw);

    // 인사·능력·도움말·감사
    if (/^(hi|hello|hey)/.test(compact)) {
      return reply('Hello! What kind of show are you in the mood for today? You can tell me a genre, a date, or just how you feel.', []);
    }
    if (/^(안녕|하이|헬로)/.test(compact)) {
      const name = aiCallName();
      return reply(`안녕하세요${name ? ', ' + name + '님' : ''}. 오늘은 어떤 공연이 끌리세요? 기분이나 날짜만 편하게 말해줘도 같이 골라볼게요.`, []);
    }
    if (/^(thank|thanks)/.test(compact)) {
      return reply("You're welcome. Let me know whenever you want to find a show.", []);
    }
    if (/^(고마워|감사|땡큐|최고|굿(?![즈모]))/.test(compact) || /고마워요|감사합니다|감사해요/.test(compact)) {
      return reply('천만에요. 또 보고 싶은 게 생기면 편하게 말해줘요.', []);
    }
    if (/^(ㅋㅋ+|ㅎㅎ+|하하+)$/.test(compact)) {
      return reply('웃음이 나왔네요. 그 기분 이어서 웃긴 작품도 골라볼까요?', []);
    }
    if (/바보|멍청|쓸모없|답답한\s*ai/.test(q)) {
      return reply('아이고, 제가 답답하게 했네요. 미안해요. 어떤 걸 찾고 있었는지 한 번만 더 말해주면 제대로 골라볼게요.', []);
    }
    if (/^(응|네|넵|ㅇㅇ|그래|좋아|오케이|ok|ㅇㅋ|오키)$/.test(compact)) {
      return reply(aiContext.pendingCards && aiContext.pendingCards.length
        ? '좋아요. "더 보여줘"라고 하면 이어서 보여드릴게요.'
        : '좋아요. 그럼 오늘은 어떤 공연이 끌리세요?', []);
    }
    if (/^(아니|아니요|아니야|싫어|노)$/.test(compact)) {
      return reply('알겠어요. 그럼 어떤 쪽이 더 끌려요? 장르나 기분으로 말해줘도 돼요.', []);
    }
    if (/^(ㄱㄱ|고고|가자|레츠고)$/.test(compact)) {
      return reply('좋아요, 가볼까요? 요즘 많이 보는 작품부터 보여드릴게요.', aiPopularCards([], 3));
    }
    if (/^(헐|대박|와우|오오+|우와|헐대박|대박이다|미쳤다)$/.test(compact)) {
      return reply('놀랄 만하죠. 그 기분 이어서 볼 만한 작품도 골라볼까요?', aiPopularCards([], 3));
    }
    if (/^(잘가|바이|종료|끝)$/.test(compact)) {
      return reply('또 만나요. 공연 보고 싶어지면 언제든 불러줘요.', []);
    }

    // 날짜·요일·시간 질문 ("오늘 몇일이지" 등) — 공연 목록보다 먼저
    const dateTime = aiDateTimeAnswer(raw, q);
    if (dateTime) return aiRecordContext(dateTime, raw);

    // 내 기록 질문 ("내가 연극 몇 개 봤지?" 등)
    const records = aiMyRecordsAnswer(raw, q);
    if (records) return aiRecordContext(records, raw);
    const actorCompare = aiActorCompareAnswer(raw, q);
    if (actorCompare) return aiRecordContext(actorCompare, raw);
    const contextRef = aiContextReferenceAnswer(raw, q);
    if (contextRef) return aiRecordContext(contextRef, raw);
    const english = aiEnglishAnswer(raw, q);
    if (english) return aiRecordContext(english, raw);
    // 제작사 캐스팅 관점 배우 찾기 ("경기도 사는 20대 남자 뮤지컬 배우 추천해줘" 등)
    const casting = aiCastingAnswer(raw, q);
    if (casting) return aiRecordContext(casting, raw);
    // 작품/배우 정보·통계·사용법 질문
    const qa = aiQuestionAnswer(raw, q);
    if (qa) return aiRecordContext(qa, raw);
    const compareEarly = aiCompareAnswer(raw, q);
    if (compareEarly) return aiRecordContext(compareEarly, raw);
    // 일상 대화·감정·막연한 추천 되묻기
    const smallTalk = aiSmallTalkAnswer(raw, q);
    if (smallTalk) return aiRecordContext(smallTalk, raw);

    // 강화 레이어: 복합 조건·비교/순위·배우 심화·맥락 수정·개인 추천
    const advanced = aiAdvancedAnswer(raw, q);
    if (advanced) return aiRecordContext(advanced, raw);

    // 후속 질문: 더 보여줘 / 다른 거
    if (/더\s*보여|더\s*있|다른\s*거|다른거|또\s*보여|다음\s*거|말고/.test(q) && aiContext.shown.length) {
      let pool = [...DATA.shows, ...MOVIES].filter(w =>
        workStatus(w) !== 'ended' && !aiContext.shown.includes(w.id)
        && (!aiContext.genre || w.genre === aiContext.genre)
        && (!aiContext.type || w.type === aiContext.type));
      if (!pool.length) pool = [...DATA.shows, ...MOVIES]
        .filter(w => workStatus(w) !== 'ended' && !aiContext.shown.includes(w.id));
      pool.sort((a, b) => (a.rank || 99) - (b.rank || 99));
      if (pool.length) return reply('이어서 다른 작품도 보여드릴게요.',
        pool.slice(0, 6).map(w => aiWorkCard(w, aiReasonNote(w))));
      return reply('지금 조건으로는 더 보여드릴 작품이 없어요. 장르를 바꿔서 물어보세요. 예: "코미디 추천해줘"', aiPopularCards([], 3));
    }
    // 후속 질문: 그중에 ○○만
    if (/그중|그\s*중|여기서|이중|이\s*중/.test(q) && aiContext.workIds.length) {
      const synonym = AI_GENRE_SYNONYMS.find(([re]) => re.test(q));
      const genreName = synonym ? synonym[1]
        : (DATA.genres.find(g => q.includes(g.name)) || {}).name;
      const type = /뮤지컬/.test(q) ? '뮤지컬' : /연극/.test(q) ? '연극' : /영화/.test(q) ? '영화' : '';
      const last = aiContext.workIds.map(workById).filter(Boolean);
      const filtered = last.filter(w =>
        (!genreName || genreById(w.genre).name === genreName) && (!type || w.type === type));
      if (filtered.length) return reply(`방금 보여드린 작품 중 ${[genreName, type].filter(Boolean).join(' ')} 작품만 골랐어요.`,
        filtered.map(w => aiWorkCard(w, aiReasonNote(w))));
      // 방금 목록에 없으면 전체에서 같은 조건으로 확장
      const genre = DATA.genres.find(g => g.name === genreName);
      const wider = [...DATA.shows, ...MOVIES].filter(w =>
        workStatus(w) !== 'ended' && (!genre || w.genre === genre.id) && (!type || w.type === type))
        .sort((a, b) => (a.rank || 99) - (b.rank || 99)).slice(0, 6);
      if (wider.length) return reply(`방금 목록에는 ${genreName || type} 작품이 없어서, 전체에서 골라왔어요.`,
        wider.map(w => aiWorkCard(w, aiReasonNote(w))));
    }

    // 장르 동의어·감정 표현을 표준 장르어로 바꿔서 기존 검색에 전달
    let transformed = raw.replace(/로멘스|로맨쓰/g, '로맨스').replace(/코메디/g, '코미디')
      .replace(/뮤지칼/g, '뮤지컬').replace(/스릴라/g, '스릴러');
    const synonym = AI_GENRE_SYNONYMS.find(([re]) => re.test(q));
    const hasGenreWord = DATA.genres.some(g => raw.includes(g.name));
    if (synonym && !hasGenreWord) transformed = `${synonym[1]} 추천해줘 ${raw}`;

    const result = aiAnswerCore(transformed);
    if (result.cards && result.cards.length) {
      // 이유가 없는 작품 카드에 한 줄 이유를 붙입니다.
      result.cards = result.cards.map(card => {
        if (card.includes('ai-result-note')) return card;
        const m = card.match(/data-ai-work="([^"]+)"/);
        const work = m && workById(m[1]);
        return work ? card.replace('</span></button>',
          `<small class="ai-result-note">${esc(aiReasonNote(work))}</small></span></button>`) : card;
      });
      return aiRecordContext(result, transformed);
    }

    // 못 찾았을 때: 오타·부분 일치로 다시 찾기
    const fuzzy = aiFuzzyFind(raw);
    if (fuzzy && fuzzy.kind === 'actor') {
      const a = fuzzy.item;
      const castWorks = [...DATA.shows, ...MOVIES]
        .filter(w => castingNames(w).includes(a.name))
        .sort((x, y) => (x.rank || 99) - (y.rank || 99)).slice(0, 4);
      return reply(`혹시 ${a.name} 배우를 찾으신 건가요? 프로필과 출연작을 보여드릴게요.`,
        [aiActorCard(a, a.education || a.agency || '씬업 등록 배우'),
         ...castWorks.map(w => aiWorkCard(w, `${a.name} 출연`))]);
    }
    if (fuzzy && fuzzy.kind === 'work') {
      const w = fuzzy.item;
      const similar = [...DATA.shows, ...MOVIES]
        .filter(x => x.id !== w.id && x.genre === w.genre && workStatus(x) !== 'ended')
        .sort((a, b) => (a.rank || 99) - (b.rank || 99)).slice(0, 3);
      return reply(`혹시 '${w.title}'을 찾으신 건가요? 비슷한 작품도 함께 보여드릴게요.`,
        [aiWorkCard(w, aiReasonNote(w)), ...similar.map(x => aiWorkCard(x, '비슷한 분위기'))]);
    }
    // 그래도 없으면 빈손 대신 인기작 추천
    return reply('딱 맞는 결과를 찾지 못했어요. 대신 지금 인기 있는 작품을 보여드릴게요. '
      + '"로맨스 뮤지컬 추천해줘", "동국대 출신 배우", "이번 주말 공연"처럼 물어보면 더 정확히 찾아드려요.',
      aiPopularCards([], 4));
  }

  function aiAnswer(query) {
    const raw = String(query || '').trim();
    const q = aiNorm(raw);
    aiContext.turns += 1;
    if (/더\s*보여|더\s*볼|계속\s*보여|또\s*보여/.test(q)
        && !/더\s*싼|더\s*저렴|더\s*비싼|더\s*인기/.test(q)
        && aiContext.pendingCards && aiContext.pendingCards.length) {
      const next = aiContext.pendingCards.slice(0, 3);
      const rest = aiContext.pendingCards.slice(3);
      aiContext.pendingCards = rest;
      const result = {text: rest.length ? '이어서 보여드릴게요. 더 볼까요?' : '여기까지예요. 마음에 드는 거 있었어요?',
        cards: next, chips: rest.length ? ['더 보여줘'] : ['내 취향 추천해줘', '이번 주말 공연']};
      return aiRecordContext(result, raw);
    }
    return aiConversationalize(aiAnswerInner(query), raw, q);
  }
  function initAiPanel() {
    if ($('#aiFab')) return;
    document.body.insertAdjacentHTML('beforeend', `
      <button type="button" id="aiFab" aria-label="씬업 AI 검색 열기">AI</button>
      <aside id="aiPanel" aria-label="씬업 AI 검색" aria-hidden="true">
        <div class="ai-panel-head">
          <div><p class="eyebrow">scene up AI</p><h2>편하게 물어보세요</h2></div>
          <button type="button" id="aiPanelClose" aria-label="AI 검색 닫기">×</button>
        </div>
        <div class="ai-panel-messages" id="aiMessages">
          <div class="ai-msg ai-msg-bot ai-msg-initial">안녕하세요. 오늘은 어떤 공연이 끌리세요? 기분이나 날짜만 편하게 말해줘도 같이 골라볼게요.</div>
        </div>
        <form class="ai-panel-form" id="aiForm">
          <input id="aiInput" type="text" placeholder="예: 오늘 좀 피곤한데 가볍게 볼 거 없을까?" autocomplete="off" aria-label="AI에게 질문하기">
          <button type="submit" aria-label="질문 보내기">↑</button>
        </form>
        <p class="ai-panel-note">씬업에 등록된 작품·배우 데이터를 바탕으로 찾아드려요.</p>
      </aside>`);
    const panel = $('#aiPanel'), messages = $('#aiMessages');
    const openPanel = () => { panel.classList.add('open'); panel.setAttribute('aria-hidden','false');
      document.body.style.overflow = 'hidden';
      // 모바일에서는 자동 포커스 시 키보드가 바로 올라와 화면이 튀므로 데스크톱에서만 포커스
      if (window.innerWidth > 640) setTimeout(() => $('#aiInput')?.focus(), 60); };
    const closePanel = () => { panel.classList.remove('open'); panel.setAttribute('aria-hidden','true');
      if (!$$('.overlay.open').length) document.body.style.overflow = ''; };
    $('#aiFab').addEventListener('click', openPanel);
    $('#aiPanelClose').addEventListener('click', closePanel);
    // 정적 배우 프로필 페이지의 AI 버튼 등에서 ?ai=1 로 들어오면 패널을 바로 엽니다.
    try {
      if (new URLSearchParams(location.search).get('ai') === '1') openPanel();
    } catch {}
    const ask = question => {
      const q = String(question || '').trim(); if (!q) return;
      messages.insertAdjacentHTML('beforeend', `<div class="ai-msg ai-msg-user">${esc(q)}</div>`);
      const {text, cards, chips} = aiAnswer(q);
      messages.insertAdjacentHTML('beforeend',
        `<div class="ai-msg ai-msg-bot">${esc(text).replace(/\n/g,'<br>')}${cards.length ? `<div class="ai-result-list">${cards.join('')}</div>` : ''}${chips && chips.length ? `<div class="ai-follow-chips">${chips.map(c => `<button type="button" data-ai-follow="${esc(c)}">${esc(c)}</button>`).join('')}</div>` : ''}</div>`);
      const botMsg = messages.lastElementChild;
      // 맨 아래로 강제 스크롤하지 않고, 답변의 시작 위치가 보이게 맞춥니다.
      // 긴 답변은 사용자가 직접 스크롤해서 내려가며 읽을 수 있습니다.
      requestAnimationFrame(() => {
        messages.scrollTo({top: Math.max(0, botMsg.offsetTop - messages.offsetTop - 12),
          behavior: 'smooth'});
      });
      $$('[data-ai-work]', botMsg).forEach(btn => btn.addEventListener('click', () => {
        closePanel(); openShow(btn.dataset.aiWork);
      }));
      $$('[data-ai-actor]', botMsg).forEach(btn => btn.addEventListener('click', () => {
        closePanel(); openActorDetail(btn.dataset.aiActor);
      }));
      $$('[data-ai-cast]', botMsg).forEach(btn => btn.addEventListener('click', () => {
        closePanel(); openCastProfile(btn.dataset.aiCast, '', '');
      }));
      $$('[data-ai-follow]', botMsg).forEach(btn => btn.addEventListener('click', () => ask(btn.dataset.aiFollow)));
    };
    $('#aiForm').addEventListener('submit', e => {
      e.preventDefault();
      const input = $('#aiInput'); ask(input.value); input.value = '';
    });
  }

  // ---------- DB ↔ 로컬 형태 변환 ----------
  function reservationToDb(r) {
    const work = workById(r.showId);
    return {
      user_id: dbUserId(), work_id: r.showId, work_title: work?.title || r.title || '',
      date: r.date || null, qty: Number(r.qty) || 1,
      seat_grade: r.seat || '', amount: (work?.price || 0) * (Number(r.qty) || 1),
      status: r.status || '예매 완료'
    };
  }
  function reviewToDb(r) {
    const work = workById(r.showId);
    const row = {
      user_id: dbUserId(), work_id: r.showId, work_title: work?.title || '',
      content: r.text || ''
    };
    if (Number(r.rating)) row.rating = Number(r.rating);
    return row;
  }
  function watchedToDb(r) {
    const work = workById(r.workId);
    const row = {
      user_id: dbUserId(), work_id: r.workId, work_title: work?.title || '',
      watched_date: r.date || null, venue: r.venue || '', seat: r.seat || '',
      comment: r.comment || ''
    };
    if (Number(r.rating)) row.rating = Number(r.rating);
    return row;
  }
  function actorToDb(actor, options = {}) {
    const birthMatch = String(actor.birth || '').match(/(\d{4})년\s*(\d{1,2})월\s*(\d{1,2})일/);
    const row = {
      owner_email: actor.ownerEmail || getUser()?.email || '',
      name: actor.name || '',
      actor_type: actorTypeOf(actor),
      school: actor.school || '', department: actor.department || '', grade: actor.grade || '',
      gender: actor.gender || '',
      birthdate: birthMatch
        ? `${birthMatch[1]}-${birthMatch[2].padStart(2, '0')}-${birthMatch[3].padStart(2, '0')}` : null,
      agency: actor.agency || '',
      fields: String(actor.role || '뮤지컬 배우').split('·').map(x => x.trim()).filter(Boolean),
      education: actor.education || '', debut: actor.debut || '', body: actor.body || '',
      intro: actor.desc || '',
      works: Array.isArray(actor.works) ? actor.works : [],
      photo: /^(data:image\/(jpeg|png|webp)|assets\/|https:\/\/)/.test(actor.image || '') ? actor.image : null,
      status: actorStatus(actor),
      reject_reason: actor.rejectionReason || ''
    };
    if (!options.forUpdate) row.user_id = actor.ownerId || dbUserId();
    return row;
  }
  function actorFromDb(row) {
    const birthMatch = String(row.birthdate || '').match(/(\d{4})-(\d{2})-(\d{2})/);
    return {
      id: row.id, dbId: row.id, custom: true,
      ownerId: row.user_id || '', ownerEmail: row.owner_email || '',
      name: row.name || '', gender: row.gender || '',
      role: (Array.isArray(row.fields) && row.fields.length) ? row.fields.join(' · ') : '뮤지컬 배우',
      image: safeImageSrc(row.photo) || placeholderImage(row.name || '?'),
      desc: row.intro || '',
      birth: birthMatch ? `${birthMatch[1]}년 ${Number(birthMatch[2])}월 ${Number(birthMatch[3])}일` : '',
      agency: row.agency || '', debut: row.debut || '', education: row.education || '',
      actorType: ACTOR_TYPES[row.actor_type] ? row.actor_type : 'pro',
      school: row.school || '', department: row.department || '', grade: row.grade || '',
      body: row.body || '',
      works: Array.isArray(row.works) ? row.works : [],
      status: row.status || 'pending',
      submittedAt: row.created_at || '',
      rejectionReason: row.reject_reason || ''
    };
  }
  function notificationFromDb(row) {
    const targetMap = {all_members:'all-members', all_actors:'all-actors', member:'member', actor:'actor'};
    return {
      id: row.id, title: row.title || '', body: row.body || '',
      targetType: targetMap[row.target] || 'all-members',
      targetId: row.user_id || '', link: row.link || '',
      createdAt: row.created_at || '',
      readBy: row.is_read && getUser()?.email ? [getUser().email] : []
    };
  }

  // ---------- DB 동기화 (로그인 시 DB 우선, 실패 시 로컬 유지) ----------
  // 기존 localStorage 데이터는 DB가 비어 있을 때 한 번만 업로드합니다(마이그레이션 플래그).
  async function syncWithDB() {
    if (!dbLoggedIn()) return false;
    const uid = dbUserId();
    const email = getUser()?.email;
    const migratedAll = storage.get('dbMigrated', {});
    const alreadyMigrated = !!migratedAll[uid];
    let uploadFailed = false;
    let anySuccess = false;
    const admin = isAdminUser();

    const [favRows, resRows, revRows, watchedRows, tasteRow, notifRows,
      myAppRows, approvedRows, allAppRows, profileRows] = await Promise.all([
      DB.listFavorites(uid), DB.listReservations(uid), DB.listReviews(uid),
      DB.listWatched(uid), DB.getTaste(uid), DB.listMyNotifications(uid),
      DB.listMyApplications(uid), DB.listApprovedActors(),
      admin ? DB.listAllApplications() : Promise.resolve(null),
      admin ? DB.listProfiles() : Promise.resolve(null)
    ]);

    // 찜 / 최애
    if (favRows) {
      anySuccess = true;
      const dbWorks = favRows.filter(r => r.kind === 'work').map(r => r.target_id);
      const dbActors = favRows.filter(r => r.kind === 'actor').map(r => r.target_id);
      const localFavWorks = personalGet('favorites', []);
      const localFavActors = personalGet('favoriteActors', []);
      if (!favRows.length && !alreadyMigrated && (localFavWorks.length || localFavActors.length)) {
        const results = await Promise.all([
          ...localFavWorks.map(id => DB.addFavorite(uid, 'work', id)),
          ...localFavActors.map(id => DB.addFavorite(uid, 'actor', id))
        ]);
        if (results.some(ok => !ok)) uploadFailed = true;
      } else {
        personalSet('favorites', dbWorks);
        personalSet('favoriteActors', dbActors);
      }
    }
    // 예매
    if (resRows) {
      anySuccess = true;
      if (!resRows.length && !alreadyMigrated && reservations().length) {
        const local = reservations();
        for (const r of local) {
          const row = await DB.insertReservation(reservationToDb(r));
          if (row?.id) r.dbId = row.id; else uploadFailed = true;
        }
        personalSet('reservations', local);
      } else {
        personalSet('reservations', [...resRows].reverse().map(row => ({
          id: row.id, dbId: row.id, showId: row.work_id, title: row.work_title || '',
          date: row.date || '', time: '', qty: Number(row.qty) || 1,
          seat: row.seat_grade || '', amount: Number(row.amount) || 0,
          status: row.status || '예매 완료'
        })));
      }
    }
    // 후기
    if (revRows) {
      anySuccess = true;
      if (!revRows.length && !alreadyMigrated && reviews().length) {
        const local = reviews();
        for (const r of local) {
          const row = await DB.insertReview(reviewToDb(r));
          if (row?.id) r.dbId = row.id; else uploadFailed = true;
        }
        personalSet('reviews', local);
      } else {
        personalSet('reviews', [...revRows].reverse().map(row => ({
          id: row.id, dbId: row.id, showId: row.work_id, title: row.work_title || '',
          text: row.content || '', rating: Number(row.rating) || 0,
          date: String(row.created_at || '').slice(0, 10)
        })));
      }
    }
    // 관람 기록
    if (watchedRows) {
      anySuccess = true;
      if (!watchedRows.length && !alreadyMigrated && watchedRecords().length) {
        const local = watchedRecords();
        for (const r of local) {
          const row = await DB.insertWatched(watchedToDb(r));
          if (row?.id) r.dbId = row.id; else uploadFailed = true;
        }
        personalSet('watchedRecords', local);
      } else {
        personalSet('watchedRecords', [...watchedRows].reverse().map(row => ({
          id: row.id, dbId: row.id, workId: row.work_id, title: row.work_title || '',
          date: row.watched_date || '', venue: row.venue || '', seat: row.seat || '',
          rating: Number(row.rating) || 0, comment: row.comment || ''
        })));
      }
    }
    // 취향
    if (tasteRow) {
      anySuccess = true;
      const all = tastesAll();
      all[email] = {
        works: tasteRow.works || [], genres: tasteRow.genres || [],
        actors: tasteRow.actors || [], onboarded: true
      };
      storage.set('tastes', all);
    } else if (!alreadyMigrated && getTaste(email)) {
      if (!await DB.saveTaste(uid, getTaste(email))) uploadFailed = true;
      else anySuccess = true;
    }
    // 배우 신청: 승인 공개 목록 + 내 신청 (+ 관리자면 전체)
    if (approvedRows || myAppRows || allAppRows) {
      anySuccess = true;
      const byId = new Map();
      [...(approvedRows || []), ...(myAppRows || []), ...(allAppRows || [])]
        .forEach(row => byId.set(row.id, actorFromDb(row)));
      dbActorsCache = [...byId.values()];
      // 내 신청이 DB에 없고 로컬에만 있으면 한 번 업로드
      if (myAppRows && !myAppRows.length && !alreadyMigrated) {
        const localMine = myCustomActors().filter(a => !isDbId(a.id));
        for (const actor of localMine) {
          actor.ownerEmail = email;
          actor.ownerId = uid;
          let row = await DB.insertApplication(actorToDb(actor));
          if (!row && actorStatus(actor) !== 'pending') {
            row = await DB.insertApplication({...actorToDb(actor), status: 'pending'});
          }
          if (row?.id) {
            dbActorsCache = [{...actor, id: row.id, dbId: row.id},
              ...dbActorsCache.filter(a => a.id !== row.id)];
          } else uploadFailed = true;
        }
      }
      try { storage.set('customActors', customActors()); } catch {}
    }
    // 제작사 공연: 승인 공개 + 내 신청 (+ 관리자면 전체)
    if (await loadShowApplicationsFromDb({admin})) anySuccess = true;
    // 배우 본인 확인 연결 상태
    if (await loadActorClaimsFromDb({admin})) anySuccess = true;
    // 알림: DB + 로컬 전용 알림 병합 (제목·내용 중복 제거)
    if (DB.client) {
      try {
        const hideRes = await DB.client.from('notification_hides')
          .select('notification_id').eq('user_id', uid);
        if (!hideRes.error && Array.isArray(hideRes.data)) {
          hideRes.data.forEach(row => hideNotificationForMe(row.notification_id));
        }
      } catch {}
    }
    if (notifRows) {
      anySuccess = true;
      const hasMyActor = myCustomActors().length > 0;
      const fromDb = notifRows.map(notificationFromDb)
        .filter(n => n.targetType !== 'all-actors' || hasMyActor || admin);
      const seen = new Set(fromDb.map(n => `${n.title}|${n.body}`));
      const dbHasWelcome = fromDb.some(n => n.title.includes('환영'));
      const localOnly = notifications().filter(n =>
        !isDbId(n.id) && !seen.has(`${n.title}|${n.body}`)
        && !(dbHasWelcome && n.title.includes('환영')));
      storage.set('notifications', [...fromDb, ...localOnly]);
    }
    // 관리자: 전체 알림(보낸 알림) + 회원 목록
    if (admin) {
      const allNotifs = await DB.listAllNotifications();
      if (allNotifs) {
        const fromDb = allNotifs.map(notificationFromDb);
        const seen = new Set(fromDb.map(n => `${n.title}|${n.body}`));
        const localOnly = notifications().filter(n =>
          !isDbId(n.id) && !seen.has(`${n.title}|${n.body}`));
        storage.set('notifications', [...fromDb, ...localOnly]);
      }
      if (profileRows) {
        anySuccess = true;
        const accounts = storage.get('accounts', {});
        profileRows.forEach(profile => {
          if (!profile.email || isDeletedAccount(profile.email, profile.id)) return;
          accounts[profile.email] = {
            ...accountFromProfile(profile, null, accounts[profile.email] || {}),
            passwordHash: accounts[profile.email]?.passwordHash || ''
          };
        });
        storage.set('accounts', accounts);
      }
    }
    // 포인트·쿠폰
    const profile = await DB.fetchProfile(uid);
    if (profile) {
      anySuccess = true;
      const wallet = getWallet(email);
      const dbPoints = Number(profile.points) || 0;
      const dbCoupons = Array.isArray(profile.coupons) ? profile.coupons : [];
      if (!dbPoints && !dbCoupons.length && !alreadyMigrated
          && (wallet.points || wallet.coupons.length)) {
        if (!await DB.updateProfile(uid, {points: wallet.points, coupons: wallet.coupons})) {
          uploadFailed = true;
        }
      } else {
        wallet.points = dbPoints;
        wallet.coupons = dbCoupons;
        const all = wallets(); all[email] = wallet; storage.set('wallets', all);
      }
    }

    if (anySuccess && !uploadFailed && !alreadyMigrated) {
      migratedAll[uid] = new Date().toISOString();
      storage.set('dbMigrated', migratedAll);
    }
    updateNotificationBadge();
    return anySuccess;
  }

  // 비로그인: 승인된 배우만 공개 목록에 병합
  async function loadPublicActors() {
    if (!dbAvailable()) return false;
    const [rows] = await Promise.all([
      DB.listApprovedActors(), loadShowApplicationsFromDb()
    ]);
    if (!rows) return false;
    dbActorsCache = rows.map(actorFromDb);
    try { storage.set('customActors', customActors()); } catch {}
    return true;
  }

  function rerenderAfterSync() {
    updateHeaderUser();
    updateNotificationBadge();
    if (page === 'home') renderHome();
    if (page === 'genres') renderGenreShows(currentGenre);
    if (page === 'actors') {
      renderActors();
      const hashActor = location.hash.replace('#', '');
      if (hashActor && actorById(hashActor) && !$('#actorOverlay')?.classList.contains('open')) {
        openActorDetail(hashActor);
      }
    }
    if (page === 'mypage') renderMypage();
    if (page === 'register') syncRegisterMemberGate();
    if (page === 'admin') renderAdmin();
    if (page === 'edit-account' && getUser()) renderEditAccount();
    if (page === 'edit-profile') {
      // DB에서 내 프로필이 뒤늦게 도착해 폼이 비어 있으면 한 번만 새로고침
      const editId = new URLSearchParams(location.search).get('id');
      const form = $('#registerForm');
      if (editId && form && form.querySelector('.empty-state')
          && myCustomActors().some(a => a.id === editId)) {
        try {
          if (!sessionStorage.getItem('sceneup:editProfileReloaded')) {
            sessionStorage.setItem('sceneup:editProfileReloaded', '1');
            location.reload();
          }
        } catch {}
      }
    }
  }

  // 세션 복원: 저장된 Supabase 세션이 있으면 프로필 미러링 + 동기화,
  // 없으면 승인 배우 공개 목록만 불러옵니다.
  async function initDbSync() {
    if (shouldBlockSessionRestore()) {
      // 자동로그인을 선택하지 않은 상태로 다시 접속: 로그아웃 상태로 시작합니다.
      storage.remove('user');
      try { sessionStorage.removeItem('sceneup:user'); } catch {}
      refreshDynamic();
      if (dbAvailable()) {
        try { await DB.client.auth.signOut({scope:'local'}); }
        catch { try { await DB.signOut(); } catch {} }
        DB.currentUserId = null;
        try { await loadPublicActors(); } catch {}
        rerenderAfterSync();
      }
      return;
    }
    if (!dbAvailable()) return;
    const isEmailConfirmReturn = /type=signup|type=email_change/.test(location.hash || '');
    if (isEmailConfirmReturn) {
      toast('이메일 인증이 완료됐습니다. 씬업에 오신 것을 환영합니다.');
    }
    // 인증 링크로 돌아온 주소에는 access_token·refresh_token·code가 남을 수 있어
    // 세션 복원이 끝난 뒤 주소창·방문 기록에서 지웁니다(링크 복사·캡처로 새는 것 방지).
    const scrubAuthUrl = () => {
      try {
        const hash = location.hash || '';
        const params = new URLSearchParams(location.search);
        const hasAuthHash = /(?:^#|&)type=(?:signup|email_change|recovery|magiclink|invite)\b/.test(hash)
          || /(?:^#|&)(?:access_token|refresh_token|provider_token|error_code)=/.test(hash);
        const hasAuthCode = params.has('code') && !params.has('id');
        if (!hasAuthHash && !hasAuthCode) return;
        if (hasAuthCode) params.delete('code');
        const qs = params.toString();
        history.replaceState(null, '', location.pathname + (qs ? '?' + qs : '')
          + (hasAuthHash ? '' : hash));
      } catch {}
    };
    DB.onAuthChange((event, session, user) => {
      if (event === 'SIGNED_OUT') {
        dbSyncedFor = '';
        if (getUser()?.id) {
          storage.remove('user');
          try { sessionStorage.removeItem('sceneup:user'); } catch {}
          refreshDynamic();
        }
      } else if ((event === 'SIGNED_IN' || event === 'INITIAL_SESSION') && user
          && dbSyncedFor !== user.id) {
        afterDbLogin(user).then(() => {
          trackVisit(false); // 로그인 연결만, 페이지뷰 중복 집계 방지
          rerenderAfterSync(); checkUnreadNotificationBanner(); checkActorClaimAfterLogin();
        }).catch(() => {});
      }
    });
    try {
      const user = await DB.getSessionUser();
      scrubAuthUrl();
      if (user) {
        await afterDbLogin(user);
        checkActorClaimAfterLogin();
      } else {
        await loadPublicActors();
      }
      rerenderAfterSync();
      checkUnreadNotificationBanner();
    } catch {
      // 연결 실패 시 로컬 데이터로 계속 동작
    }
  }

  let initialized = false;
  function init() {
    if (initialized) return; initialized = true;
    console.warn('[scene up] 개발자 도구에 코드를 붙여넣지 마세요. 계정과 개인정보가 탈취될 수 있습니다.');
    migrateLocalPasswords().catch(() => {});
    try { migrateLocalDonationAccounts(); } catch {}
    // AI 버튼은 모든 페이지에서 보여야 하므로 다른 렌더링보다 먼저 띄웁니다.
    initAiPanel();
    document.body.insertAdjacentHTML('afterbegin', headerHTML());
    document.body.insertAdjacentHTML('beforeend', footerHTML());
    bindBirthdateSelects(document);
    $('#langSelect')?.addEventListener('change', e => setLanguage(e.target.value));
    initLanguage();
    showSplashIntro();
    $('#searchOpenBtn').addEventListener('click',()=>{renderSearchKeywords();openOverlay('#searchOverlay');setTimeout(()=>$('#searchInput').focus(),50);});
    $('#noticeBtn').addEventListener('click', toggleNotificationPanel);
    checkUnreadNotificationBanner();
    $('#profileBtn').addEventListener('click',()=>{ if(getUser()) location.href='mypage.html'; else openAuth('login'); });
    $('#headerLogoutBtn')?.addEventListener('click',confirmLogout);
    $$('[data-close-overlay]').forEach(btn=>btn.addEventListener('click',()=>closeOneOverlay(btn.closest('.overlay'))));
    $$('.overlay').forEach(overlay=>overlay.addEventListener('click',e=>{
      if(e.target!==overlay) return;
      // 회원가입 중 바깥 빈 곳을 눌러도 창이 꺼지지 않게 합니다. (닫기 버튼으로만 닫힘)
      if(overlay.id==='authOverlay' && authMode==='signup') return;
      closeOneOverlay(overlay);
    }));
    document.addEventListener('keydown',e=>{
      const lightbox = $('#sceneupLightbox');
      if (lightbox && !lightbox.hidden) {
        if (e.key === 'Escape') closeLightbox();
        else if (e.key === 'ArrowLeft') stepLightbox(-1);
        else if (e.key === 'ArrowRight') stepLightbox(1);
        return;
      }
      if(e.key!=='Escape') return;
      const notifPanel = $('#notifPanel');
      if (notifPanel && !notifPanel.hidden) { closeNotificationPanel(); return; }
      const aiPanel = $('#aiPanel');
      if (aiPanel?.classList.contains('open')) { aiPanel.classList.remove('open'); aiPanel.setAttribute('aria-hidden','true');
        if (!$$('.overlay.open').length) document.body.style.overflow = ''; return; }
      closeTopOverlay();
    });
    $('#authForm').addEventListener('submit',handleAuth);
    const searchInput = $('#searchInput');
    searchInput.addEventListener('input',()=>runSearch(searchInput.value,false));
    searchInput.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();runSearch(searchInput.value,true);}});
    if (page==='home') {
      renderHome();
      $('#todayMainBtn')?.addEventListener('click',()=>openShow('phantom-of-the-opera'));
    }
    if (page==='genres') renderGenres();
    if (page==='actors') {
      renderActors(); bindActorControls();
      const hashActor = location.hash.replace('#','');
      if (hashActor && actorById(hashActor)) openActorDetail(hashActor);
    }
    if (page==='mypage') renderMypage();
    if (page==='upload') renderUploadPage();
    if (page==='contact') renderContact();
    if (page==='about') renderAboutCounts();
    if (page==='admin') renderAdmin();
    if (page==='edit-account') renderEditAccount();
    if (page==='register') bindRegisterMemberGate();
    if (page==='edit-profile') bindRegisterForm();
    window.addEventListener('hashchange',()=>{
      const id=location.hash.replace('#','');
      if(page==='genres' && DATA.genres.find(g=>g.id===id)) selectGenre(id,false);
      if(page==='actors' && actorById(id)) selectActor(id,false);
    });
    applyLanguage(document.body);
    initAnalytics();
    initDbSync();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',init);
  else init();
})();
