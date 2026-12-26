/* 씬업 신규 회원 온보딩
 * 회원가입과 취향 선택을 마친 뒤에만 전체 화면 슬라이드로 씬업의 차별화된 기능을 보여줍니다.
 * 계정(이메일)별로 한 번만 표시하고, 이후 로그인에서는 다시 보여주지 않습니다.
 * app.js의 회원가입 성공 경로에서 window.SceneUpOnboarding.open(onDone, email)로 호출합니다.
 */
(function () {
  'use strict';

  var SEEN_PREFIX = 'sceneup:onboardingSeen:';
  var LEGACY_SEEN_PREFIX = 'sceneup-onboarding-seen:';

  var SLIDES = [
    {
      image: 'assets/og-sceneup.jpg',
      eyebrow: 'scene up · 탑승 안내',
      label: 'GATE · 씬업',
      title: '환영해요!',
      body: '씬업에 탑승하신 것을 환영합니다. 숨은 명작과 배우를 가깝게 만나는 오늘의 공연 여행, 곧 출발해요.'
    },
    {
      image: 'assets/hero-phantom-of-the-opera.jpg',
      eyebrow: 'Actors · 함께할 배우들',
      label: 'CREW · 배우 소개',
      title: '함께 여행할 배우들을 만나보세요',
      body: '공연만이 아니라 배우가 주인공인 플랫폼이에요. 신인·대학생 배우까지 각자 자기 페이지를 가지고, 프로필과 출연작을 한곳에서 볼 수 있어요.'
    },
    {
      image: 'assets/hero-chicago.jpg',
      eyebrow: 'Transfer · 환승 안내',
      label: 'TRANSFER · 작품 ↔ 배우',
      title: '작품에서 배우로, 배우에서 작품으로',
      body: '환승하듯 가볍게 오가세요. 캐스팅에서 배우를 누르면 바로 그 배우 페이지로, 배우의 출연작을 누르면 작품 정보로 이어져요.'
    },
    {
      image: 'assets/genre-romance.jpg',
      eyebrow: 'AI Crew · 기내 안내',
      label: 'CREW · 무엇이든 물어보세요',
      title: '크루에게 편하게 물어보세요',
      body: '씬업 AI가 기내 크루처럼 도와드려요. "주말에 데이트로 볼 만한 뮤지컬"처럼 말로 물으면 씬업 데이터로 골라드리고, 쓸수록 답이 더 좋아져요.'
    },
    {
      image: 'assets/hero-rebecca.jpg',
      eyebrow: 'Journey Log · 여정 기록',
      label: 'STUB · 탑승권 기록',
      title: '본 공연은 탑승권처럼 기록돼요',
      body: '스탬프는 이렇게 찍혀요. 마이페이지에서 관람 기록을 남기거나, 예매한 공연이 관람 완료되면 씬업 여권에 도장처럼 하나씩 찍혀요. 본 작품마다 색이 다른 스탬프가 쌓여요.'
    },
    {
      image: 'assets/hero-frozen.jpg',
      eyebrow: 'Destination · 출발 준비',
      label: 'SEAT · 취향 좌석',
      title: '이제 출발해볼까요?',
      body: '취향을 골랐다면 홈이 맞춤 공연으로 바뀌어요. 건너뛰었어도 괜찮아요, 마이페이지에서 언제든 다시 고를 수 있어요.'
    }
  ];


  // 제작사 회원 전용 슬라이드: 가입 구분이 제작사일 때만 보여줍니다.
  var PRODUCER_SLIDES = [
    {
      visual: 'passport',
      image: 'assets/og-sceneup.jpg',
      eyebrow: 'scene up · 제작사 탑승 안내',
      label: 'GATE · 제작사',
      title: '환영해요!',
      body: '씬업에 탑승하신 것을 환영합니다. 제작사 회원은 공연을 올리고 배우와 만나는 여정을 직접 만들 수 있어요.'
    },
    {
      visual: 'image',
      image: 'assets/hero-chicago.jpg',
      eyebrow: 'Upload · 공연 올리기',
      label: 'UPLOAD · 직접 공연 등록',
      title: '직접 공연을 올릴 수 있어요',
      body: '제작사 전용 페이지와 Upload에서 공연 일시·장소·출연 배우까지 입력할 수 있어요. 제작사 승인이 끝나면 올린 공연이 검토 없이 바로 홈과 검색에 공개돼요.'
    },
    {
      visual: 'actors',
      image: 'assets/hero-phantom-of-the-opera.jpg',
      eyebrow: 'Actors · 배우 찾기',
      label: 'CREW · 함께할 배우들',
      title: '함께 여정을 만들 배우를 찾아 컨택하세요',
      body: '신인·대학생 배우까지 각자 자기 페이지를 가지고 있어요. 프로필과 출연작을 보고 마음에 드는 배우에게 먼저 다가가 보세요.'
    },
    {
      visual: 'mascot',
      image: 'assets/genre-romance.jpg',
      eyebrow: 'AI Crew · 캐스팅 추천',
      label: 'CREW · AI에게 물어보세요',
      title: '원하는 배우의 상을 AI에게 말해보세요',
      body: '성별·나이대·키·분위기 같은 조건을 씬업 AI에게 말하면, 씬업 데이터에서 맞는 배우를 골라 추천해드려요. 캐스팅 후보를 빠르게 좁힐 수 있어요.'
    },
    {
      visual: 'image',
      image: 'assets/hero-rebecca.jpg',
      eyebrow: 'Casting · 배우 모집 공고',
      label: 'CASTING · 모집 공고',
      title: '배우 모집 공고를 올릴 수 있어요',
      body: '모집 배역·인원·마감일을 적어 공고를 올리면 배우들이 바로 지원해요. 지원자 목록은 제작사 전용 페이지에서 확인할 수 있어요.'
    },
    {
      visual: 'ticket',
      image: 'assets/hero-frozen.jpg',
      eyebrow: 'Producer Page · 제작사 전용 페이지',
      label: 'LOUNGE · 배우와 소통',
      title: '전용 페이지에서 배우들과 소통하세요',
      body: '마이페이지에서 제작사 전용 페이지로 이동하면 내 공연과 공고, 지원한 배우를 한곳에서 보고 메시지로 소통할 수 있어요.'
    }
  ];

  // 배우 회원 전용 슬라이드: 가입 구분이 배우일 때만 보여줍니다.
  var ACTOR_SLIDES = [
    {
      visual: 'passport',
      image: 'assets/og-sceneup.jpg',
      eyebrow: 'scene up · 배우 탑승 안내',
      label: 'GATE · 배우',
      title: '환영해요!',
      body: '씬업에 탑승하신 것을 환영합니다. 배우 회원은 내 페이지를 가지고 관객과 제작사를 만나는 여정을 시작할 수 있어요.'
    },
    {
      visual: 'actors',
      image: 'assets/hero-phantom-of-the-opera.jpg',
      eyebrow: 'Register · 배우 등록',
      label: 'CREW · 내 배우 페이지',
      title: '배우로 등록하면 내 페이지가 생겨요',
      body: '프로필과 출연작을 등록하면 배우 페이지가 만들어져요. 신인·대학생 배우도 검색과 캐스팅에서 발견될 수 있어요.'
    },
    {
      visual: 'transfer',
      image: 'assets/hero-chicago.jpg',
      eyebrow: 'Casting · 제작사와 컨택',
      label: 'CASTING · 모집 공고 지원',
      title: '제작사가 나를 찾고 연락할 수 있어요',
      body: '제작사가 배우 페이지에서 나를 발견해 컨택할 수 있고, 배우 모집 공고가 올라오면 직접 지원할 수도 있어요.'
    },
    {
      visual: 'image',
      image: 'assets/hero-rebecca.jpg',
      eyebrow: 'My Page · 페이지 꾸미기',
      label: 'STAGE · 내 무대',
      title: '배우 페이지를 내 취향대로 꾸며보세요',
      body: '테마·한줄 소개·사진으로 내 배우 페이지를 꾸밀 수 있어요. 나만의 색깔이 담긴 페이지로 관객에게 기억돼요.'
    },
    {
      visual: 'ticket',
      image: 'assets/genre-romance.jpg',
      eyebrow: 'Community · 대중과 소통',
      label: 'LOUNGE · 관객과 소통',
      title: '커뮤니티에서 관객과 소통하세요',
      body: '커뮤니티 글과 작품 댓글로 관객과 이야기할 수 있어요. 응원받는 배우로 조금씩 알려지는 여정이에요.'
    },
    {
      visual: 'mascot',
      image: 'assets/hero-frozen.jpg',
      eyebrow: 'Support · 후원 안내',
      label: 'CREW · 후원 준비 중',
      title: '후원은 준비 중이에요',
      body: '관객이 배우에게 후원할 수 있는 기능을 준비하고 있어요. 아직은 이용할 수 없고, 열리면 가장 먼저 알려드릴게요.'
    }
  ];

  // 이메일 원문을 localStorage 키에 남기지 않도록 해시(FNV-1a 2중)로만 저장합니다.
  function seenKey(email) {
    var value = String(email || '').trim().toLowerCase();
    var h1 = 0x811c9dc5, h2 = 0x01000193;
    for (var i = 0; i < value.length; i++) {
      h1 = Math.imul(h1 ^ value.charCodeAt(i), 0x01000193) >>> 0;
      h2 = Math.imul(h2 ^ (value.charCodeAt(i) + i), 0x811c9dc5) >>> 0;
    }
    return SEEN_PREFIX + h1.toString(36) + '-' + h2.toString(36);
  }
  function legacySeenKey(email) {
    return LEGACY_SEEN_PREFIX + String(email || '').trim().toLowerCase();
  }

  // 예전 원문 이메일 키와 정식 해시 형태가 아닌 본 기록, 값이 '1'이
  // 아닌 기록은 읽는 시점에 전부 정리합니다. 지금 계정 것만 옮기면
  // 다른 계정의 이메일 원문이 localStorage와 관리자 내보내기 파일에
  // 무기한 남고, 가져오기·조작된 값의 임의 항목도 그대로 남았습니다.
  // 정식 기록이 너무 많으면 오래된 것부터 버려 상한을 둡니다.
  function cleanupSeenRecords() {
    try {
      var keys = [];
      for (var i = 0; i < localStorage.length; i++) {
        var key = localStorage.key(i);
        if (key) keys.push(key);
      }
      var valid = [];
      keys.forEach(function (key) {
        if (key.indexOf(LEGACY_SEEN_PREFIX) === 0) {
          var legacyEmail = key.slice(LEGACY_SEEN_PREFIX.length);
          if (localStorage.getItem(key) === '1' && legacyEmail) {
            try { localStorage.setItem(seenKey(legacyEmail), '1'); } catch (e) {}
          }
          localStorage.removeItem(key);
          return;
        }
        if (key.indexOf(SEEN_PREFIX) !== 0) return;
        var suffix = key.slice(SEEN_PREFIX.length);
        if (!/^[0-9a-z]{1,7}-[0-9a-z]{1,7}$/.test(suffix)
            || localStorage.getItem(key) !== '1') {
          localStorage.removeItem(key);
          return;
        }
        valid.push(key);
      });
      valid.slice(0, Math.max(0, valid.length - 200))
        .forEach(function (key) { localStorage.removeItem(key); });
    } catch (e) {}
  }

  function hasSeen(email) {
    email = validEmail(email);
    if (!email) return false;
    try {
      if (localStorage.getItem(seenKey(email)) === '1') return true;
      if (localStorage.getItem(legacySeenKey(email)) === '1') {
        // 예전 원문 이메일 키는 해시 키로 옮기고 지웁니다.
        localStorage.setItem(seenKey(email), '1');
        localStorage.removeItem(legacySeenKey(email));
        return true;
      }
      return false;
    } catch (e) { return false; }
  }

  function markSeen(email) {
    email = validEmail(email);
    if (!email) return;
    try {
      localStorage.setItem(seenKey(email), '1');
      localStorage.removeItem(legacySeenKey(email));
    } catch (e) {}
  }

  // 로그인 미러는 app.js가 정규화하지만, 온보딩이 먼저 읽는 경우까지
  // 대비해 이메일 형태·길이를 여기서도 확인합니다. 검증 없이 쓰면
  // 조작된 미러의 초대형 문자열이 해시 계산과 예전 원문 키 조회에
  // 그대로 들어가고, 이메일이 아닌 값으로도 온보딩이 열렸습니다.
  function validEmail(value) {
    var email = typeof value === 'string' ? value.trim().toLowerCase() : '';
    return email.length <= 254
      && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) ? email : '';
  }

  function currentEmail() {
    try {
      var raw = localStorage.getItem('sceneup:user') || sessionStorage.getItem('sceneup:user');
      var user = raw ? JSON.parse(raw) : null;
      return validEmail(user && user.email);
    } catch (e) { return ''; }
  }

  var openState = null;
  var currentFinish = null;

  function open(onDone, email, nickname, memberType) {
    var done = typeof onDone === 'function' ? onDone : function () {};
    cleanupSeenRecords();
    // 이메일이 넘어왔는데 형태가 아니면 다른 계정 기록으로 대신 열지 않습니다.
    var accountEmail = email ? validEmail(email) : currentEmail();
    // 이미 본 계정이거나, 누구인지 알 수 없으면(게스트 등) 표시하지 않습니다.
    if (!accountEmail || hasSeen(accountEmail) || openState) {
      done();
      return;
    }
    try {
      // 닉네임은 가입 화면 상한(20자)보다 조금 넉넉히만 인정합니다.
      // 상한이 없으면 초대형 문자열이 온보딩 화면 DOM에 그대로 실렸습니다.
      render(done, String(nickname || '').trim().slice(0, 30), memberType, accountEmail);
    } catch (e) {
      // 렌더링이 실패하면 본 것으로 기록하지 않고, 스크롤 잠금도 풀어 다음 가입 흐름을 막지 않습니다.
      var broken = document.getElementById('sceneupOnboarding');
      if (broken) broken.remove();
      document.documentElement.style.overflow = '';
      if (document.body) document.body.style.overflow = '';
      openState = null;
      done();
    }
  }

  function playChime() {
    try {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      var ctx = new Ctx();
      var play = function () {
        var now = ctx.currentTime;
        [[880, 0], [659.25, 0.28]].forEach(function (note) {
          var osc = ctx.createOscillator();
          var gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.value = note[0];
          gain.gain.setValueAtTime(0.0001, now + note[1]);
          gain.gain.exponentialRampToValueAtTime(0.045, now + note[1] + 0.03);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + note[1] + 0.55);
          osc.connect(gain); gain.connect(ctx.destination);
          osc.start(now + note[1]); osc.stop(now + note[1] + 0.6);
        });
        setTimeout(function () { try { ctx.close(); } catch (e) {} }, 1200);
      };
      if (ctx.state === 'suspended' && ctx.resume) ctx.resume().then(play).catch(function () {});
      else play();
    } catch (e) { /* 소리가 막혀도 온보딩은 그대로 진행합니다. */ }
  }

  function render(done, nickname, memberType, accountEmail) {
    var isProducer = memberType === 'producer';
    var isActor = memberType === 'actor';
    var slides = isProducer ? PRODUCER_SLIDES : isActor ? ACTOR_SLIDES : SLIDES;
    var reduced = false;
    try { reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}

    var prevOverflow = document.documentElement.style.overflow;
    var prevBodyOverflow = document.body ? document.body.style.overflow : '';
    document.documentElement.style.overflow = 'hidden';
    if (document.body) document.body.style.overflow = 'hidden';

    var overlay = document.createElement('div');
    overlay.id = 'sceneupOnboarding';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', '씬업 소개');
    overlay.setAttribute('style', [
      'position:fixed', 'inset:0', 'z-index:10000',
      'background:radial-gradient(120% 90% at 50% 0%, #2b1b4d 0%, #14101f 55%, #0b0b12 100%)',
      'color:#fff', 'font-family:inherit',
      'display:flex', 'flex-direction:column',
      'padding:calc(14px + env(safe-area-inset-top)) env(safe-area-inset-right) calc(18px + env(safe-area-inset-bottom)) env(safe-area-inset-left)',
      'box-sizing:border-box', 'overflow:hidden',
      'opacity:0', 'transition:' + (reduced ? 'none' : 'opacity .35s ease')
    ].join(';'));

    var topBar = document.createElement('div');
    topBar.setAttribute('style', 'display:flex;align-items:center;justify-content:space-between;padding:0 20px;box-sizing:border-box');
    var wordmark = document.createElement('span');
    wordmark.textContent = 'scene up';
    wordmark.setAttribute('style', 'font-size:17px;font-weight:800;letter-spacing:-.02em');
    var skipBtn = document.createElement('button');
    skipBtn.type = 'button';
    skipBtn.textContent = '건너뛰기';
    skipBtn.setAttribute('style', 'background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.22);color:#fff;font-size:14px;font-weight:600;padding:11px 16px;min-height:44px;display:inline-flex;align-items:center;border-radius:999px;cursor:pointer;font-family:inherit;-webkit-tap-highlight-color:transparent;touch-action:manipulation');
    topBar.appendChild(wordmark);
    topBar.appendChild(skipBtn);

    var viewport = document.createElement('div');
    viewport.setAttribute('style', 'flex:1;overflow:hidden;position:relative;touch-action:pan-y;cursor:grab');
    var track = document.createElement('div');
    track.setAttribute('style', 'display:flex;height:100%;will-change:transform;transition:' + (reduced ? 'none' : 'transform .62s cubic-bezier(.22,1,.36,1)'));
    viewport.appendChild(track);

    slides.forEach(function (slide, slideIndex) {
      var visual = slide.visual || ['passport','actors','transfer','mascot','ticket','seats'][slideIndex];
      var page = document.createElement('section');
      page.setAttribute('style', 'flex:0 0 100%;min-width:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:18px 24px;box-sizing:border-box');
      var imgWrap = document.createElement('div');
      imgWrap.setAttribute('style', 'width:min(420px,100%);margin-left:auto;margin-right:auto;aspect-ratio:4/3;max-height:42svh;border-radius:24px;overflow:hidden;box-shadow:0 24px 60px rgba(0,0,0,.5);border:1px solid rgba(167,139,250,.35);background:#1c1630;flex:none');
      if (visual === 'passport') {
        // 첫 장: 세로 여권 표지가 가운데에 떠 있는 모습.
        imgWrap.setAttribute('style', 'width:min(420px,100%);margin-left:auto;margin-right:auto;flex:none;display:flex;align-items:center;justify-content:center');
        var passport = document.createElement('div');
        passport.className = 'ob-passport';
        passport.setAttribute('style', 'width:min(232px,62vw);aspect-ratio:88/125;border-radius:14px 20px 20px 14px;position:relative;overflow:hidden;text-align:center;color:#e8cf8a;background:linear-gradient(155deg,#3b1d6e 0%,#241547 55%,#170f30 100%);border:1px solid rgba(232,207,138,.55);box-shadow:0 34px 70px rgba(0,0,0,.6),inset 6px 0 14px rgba(0,0,0,.45);display:flex;flex-direction:column;align-items:center;justify-content:space-between;padding:30px 20px 26px;box-sizing:border-box;will-change:transform');
        passport.innerHTML = ''
          + '<div style="font-size:11px;font-weight:900;letter-spacing:.34em">SCENE UP</div>'
          + '<div style="width:84px;height:84px;border-radius:50%;border:1.5px solid rgba(232,207,138,.8);display:flex;align-items:center;justify-content:center;font-size:40px">✦</div>'
          + '<div style="font-size:15px;font-weight:800;letter-spacing:.5em;text-indent:.5em">PASSPORT</div>';
        imgWrap.appendChild(passport);
      } else if (visual === 'actors') {
        // 배우 슬라이드: 실제 배우 리스트가 흐릿하게 있다가 차례로 샤악 나타난다.
        imgWrap.setAttribute('style', 'width:min(420px,100%);margin-left:auto;margin-right:auto;aspect-ratio:4/3;max-height:42svh;border-radius:24px;overflow:hidden;box-shadow:0 24px 60px rgba(0,0,0,.5);border:1px solid rgba(167,139,250,.35);flex:none;display:flex;flex-direction:column;justify-content:center;gap:8px;padding:16px;box-sizing:border-box;background:linear-gradient(165deg,#241547 0%,#151024 70%)');
        var actors = (window.SCENEUP_DATA && window.SCENEUP_DATA.actors || []).slice(0, 5);
        if (!actors.length) actors = [{ name: '조승우', role: '뮤지컬 배우' }, { name: '김소현', role: '뮤지컬 배우' }];
        actors.forEach(function (actor, rowIndex) {
          var row = document.createElement('div');
          row.className = 'ob-actor-row';
          row.setAttribute('style', 'display:flex;align-items:center;gap:12px;text-align:left;background:rgba(255,255,255,.07);border:1px solid rgba(196,181,253,.28);border-radius:14px;padding:8px 12px;opacity:.18;transform:translateY(10px);transition:opacity .55s ease ' + (rowIndex * 130) + 'ms, transform .55s ease ' + (rowIndex * 130) + 'ms');
          var photo = document.createElement('img');
          photo.alt = '';
          photo.setAttribute('draggable', 'false');
          // 온보딩 사진은 첫 화면이 아니라 뒤 슬라이드에서 보이므로,
          // 디코딩이 스와이프 움직임을 붙잡지 않게 비동기로 풀고
          // 우선순위도 낮춰 가입 직후 화면 그리기를 먼저 끝냅니다.
          photo.decoding = 'async';
          photo.fetchPriority = 'low';
          photo.referrerPolicy = 'no-referrer';
          if (actor.image) photo.src = actor.image;
          photo.setAttribute('style', 'width:42px;height:42px;border-radius:50%;object-fit:cover;object-position:center 8%;flex:none;background:#3b2a63;pointer-events:none');
          var text = document.createElement('div');
          text.setAttribute('style', 'min-width:0');
          var nameEl = document.createElement('div');
          nameEl.textContent = actor.name || '';
          nameEl.setAttribute('style', 'font-size:14.5px;font-weight:800;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis');
          var roleEl = document.createElement('div');
          roleEl.textContent = actor.role || '배우';
          roleEl.setAttribute('style', 'font-size:11.5px;color:rgba(255,255,255,.68);white-space:nowrap;overflow:hidden;text-overflow:ellipsis');
          text.appendChild(nameEl);
          text.appendChild(roleEl);
          row.appendChild(photo);
          row.appendChild(text);
          imgWrap.appendChild(row);
        });
      } else if (visual === 'transfer') {
        // 환승 슬라이드: 작품 카드와 배우 카드가 슉슉 오가는 모션.
        imgWrap.setAttribute('style', 'width:min(420px,100%);margin-left:auto;margin-right:auto;aspect-ratio:4/3;max-height:42svh;border-radius:24px;overflow:hidden;box-shadow:0 24px 60px rgba(0,0,0,.5);border:1px solid rgba(167,139,250,.35);flex:none;position:relative;background:linear-gradient(165deg,#241547 0%,#151024 70%)');
        var data = window.SCENEUP_DATA || {};
        var work = (data.shows || [])[0] || {};
        var actor2 = (data.actors || [])[0] || {};
        function miniCard(kind, image, title, sub) {
          var card = document.createElement('div');
          card.className = 'ob-transfer-card ob-transfer-' + kind;
          card.setAttribute('style', 'position:absolute;top:50%;left:50%;width:158px;border-radius:16px;overflow:hidden;background:#1e1738;border:1px solid rgba(196,181,253,.4);box-shadow:0 18px 40px rgba(0,0,0,.5);text-align:left;will-change:transform,opacity;transform:' + (kind === 'work' ? 'translate(-50%,-54%) scale(1.04)' : 'translate(18%,-50%) scale(.92)') + (kind === 'actor' ? ';opacity:.55' : ''));
          var pic = document.createElement('img');
          pic.alt = '';
          pic.setAttribute('draggable', 'false');
          pic.decoding = 'async';
          pic.fetchPriority = 'low';
          pic.referrerPolicy = 'no-referrer';
          if (image) pic.src = image;
          pic.setAttribute('style', 'width:100%;height:150px;object-fit:cover;object-position:center 12%;display:block;pointer-events:none;background:#3b2a63');
          var cap = document.createElement('div');
          cap.setAttribute('style', 'padding:9px 12px 11px');
          var capTitle = document.createElement('div');
          capTitle.textContent = title || '';
          capTitle.setAttribute('style', 'font-size:13.5px;font-weight:800;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis');
          var capSub = document.createElement('div');
          capSub.textContent = sub || '';
          capSub.setAttribute('style', 'font-size:11px;color:rgba(255,255,255,.66);white-space:nowrap;overflow:hidden;text-overflow:ellipsis');
          cap.appendChild(capTitle);
          cap.appendChild(capSub);
          card.appendChild(pic);
          card.appendChild(cap);
          return card;
        }
        var workCard = miniCard('work', work.poster || work.image, work.title || '오페라의 유령', '작품 페이지');
        var actorCard = miniCard('actor', actor2.image, actor2.name || '조승우', '배우 페이지');
        var arrow = document.createElement('div');
        arrow.className = 'ob-transfer-arrow';
        arrow.textContent = '⇄';
        arrow.setAttribute('style', 'position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);z-index:3;width:44px;height:44px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:linear-gradient(135deg,#8b5cf6,#6d28d9);color:#fff;font-size:20px;font-weight:900;box-shadow:0 12px 28px rgba(109,40,217,.55)');
        imgWrap.appendChild(workCard);
        imgWrap.appendChild(actorCard);
        imgWrap.appendChild(arrow);
      } else if (visual === 'mascot') {
        // AI 크루 슬라이드: 사진 대신 귀여운 씬업 AI 캐릭터만 모션으로.
        imgWrap.setAttribute('style', 'width:min(420px,100%);margin-left:auto;margin-right:auto;aspect-ratio:4/3;max-height:42svh;border-radius:24px;overflow:hidden;box-shadow:0 24px 60px rgba(0,0,0,.5);border:1px solid rgba(167,139,250,.35);flex:none;display:flex;align-items:center;justify-content:center;background:radial-gradient(90% 90% at 50% 30%,#33205e 0%,#1a1332 60%,#120d24 100%)');
        var mascot = document.createElement('div');
        mascot.className = 'ob-mascot';
        mascot.setAttribute('style', 'width:min(250px,68%);will-change:transform');
        mascot.innerHTML = ''
          + '<svg viewBox="0 0 260 250" width="100%" role="img" aria-label="씬업 AI 캐릭터">'
          + '<ellipse cx="130" cy="228" rx="58" ry="10" fill="rgba(0,0,0,.35)"/>'
          + '<circle cx="66" cy="62" r="30" fill="#7c3aed"/><circle cx="194" cy="62" r="30" fill="#7c3aed"/>'
          + '<circle cx="66" cy="62" r="15" fill="#f9a8d4"/><circle cx="194" cy="62" r="15" fill="#f9a8d4"/>'
          + '<defs><radialGradient id="obBody" cx="38%" cy="30%" r="85%"><stop offset="0" stop-color="#c084fc"/><stop offset="1" stop-color="#7c3aed"/></radialGradient></defs>'
          + '<circle cx="130" cy="138" r="86" fill="url(#obBody)"/>'
          + '<ellipse cx="98" cy="96" rx="30" ry="18" fill="rgba(255,255,255,.35)" transform="rotate(-24 98 96)"/>'
          + '<g class="ob-mascot-eyes"><circle cx="100" cy="136" r="10" fill="#241547"/><circle cx="160" cy="136" r="10" fill="#241547"/>'
          + '<circle cx="103" cy="132" r="3.4" fill="#fff"/><circle cx="163" cy="132" r="3.4" fill="#fff"/></g>'
          + '<ellipse cx="82" cy="160" rx="12" ry="7.5" fill="#f9a8d4" opacity=".9"/>'
          + '<ellipse cx="178" cy="160" rx="12" ry="7.5" fill="#f9a8d4" opacity=".9"/>'
          + '<path d="M116 158 Q130 172 144 158" stroke="#241547" stroke-width="6" stroke-linecap="round" fill="none"/>'
          + '<g class="ob-mascot-dots"><circle cx="202" cy="44" r="5" fill="#c4b5fd"/><circle cx="220" cy="34" r="6.5" fill="#c4b5fd"/><circle cx="241" cy="22" r="8" fill="#c4b5fd"/></g>'
          + '</svg>';
        imgWrap.appendChild(mascot);
      } else if (visual === 'ticket') {
        // 여정 기록 슬라이드: 우리가 만든 탑승권 디자인이 흐릿하게 있다가 올라온다.
        imgWrap.setAttribute('style', 'width:min(420px,100%);margin-left:auto;margin-right:auto;aspect-ratio:4/3;max-height:42svh;border-radius:24px;overflow:hidden;box-shadow:0 24px 60px rgba(0,0,0,.5);border:1px solid rgba(167,139,250,.35);flex:none;display:flex;align-items:center;justify-content:center;padding:18px;box-sizing:border-box;background:radial-gradient(90% 90% at 50% 20%,#33205e 0%,#1a1332 60%,#120d24 100%)');
        var ticket = document.createElement('div');
        ticket.className = 'ob-ticket';
        ticket.setAttribute('style', 'width:min(360px,100%);border-radius:18px;overflow:hidden;text-align:left;color:#221a3d;background:linear-gradient(160deg,#fdfbff,#ece5fb);box-shadow:0 22px 44px rgba(0,0,0,.45);opacity:.18;transform:translateY(34px) rotate(-2deg);transition:opacity .7s ease,transform .7s cubic-bezier(.22,.9,.28,1);will-change:transform,opacity');
        ticket.innerHTML = ''
          + '<div style="display:flex;justify-content:space-between;align-items:center;padding:12px 16px;background:linear-gradient(90deg,#6d28d9,#8b5cf6);color:#fff">'
          + '<span style="font-size:11px;font-weight:900;letter-spacing:.24em">SCENE UP · BOARDING PASS</span>'
          + '<span style="font-size:11px;font-weight:800">SU 2026</span></div>'
          + '<div style="padding:14px 16px 6px">'
          + '<div style="font-size:9.5px;font-weight:800;letter-spacing:.22em;color:#8a7bb8">DESTINATION · 목적지</div>'
          + '<div style="font-size:21px;font-weight:900;letter-spacing:-.02em">오페라의 유령</div>'
          + '<div style="margin-top:10px;display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px">'
          + '<div><div style="font-size:9px;font-weight:800;letter-spacing:.18em;color:#8a7bb8">PASSENGER</div><div style="font-size:13px;font-weight:800">' + (nickname ? nickname.replace(/[<>&"']/g, '') : '새 회원') + '</div></div>'
          + '<div><div style="font-size:9px;font-weight:800;letter-spacing:.18em;color:#8a7bb8">DATE</div><div style="font-size:13px;font-weight:800">오늘</div></div>'
          + '<div><div style="font-size:9px;font-weight:800;letter-spacing:.18em;color:#8a7bb8">SEAT</div><div style="font-size:13px;font-weight:800">1층 A열</div></div>'
          + '</div></div>'
          + '<div style="margin:12px 0 0;border-top:2px dashed rgba(109,40,217,.35);position:relative">'
          + '<span style="position:absolute;left:-11px;top:-11px;width:20px;height:20px;border-radius:50%;background:#1a1332"></span>'
          + '<span style="position:absolute;right:-11px;top:-11px;width:20px;height:20px;border-radius:50%;background:#1a1332"></span></div>'
          + '<div style="display:flex;justify-content:space-between;align-items:center;padding:12px 16px 14px">'
          + '<span style="font-size:10px;font-weight:900;letter-spacing:.3em;color:#6d28d9">STUB · 관람 완료</span>'
          + '<span aria-hidden="true" style="display:inline-block;height:26px;width:96px;background:repeating-linear-gradient(90deg,#221a3d 0 2px,transparent 2px 5px,#221a3d 5px 6px,transparent 6px 10px)"></span>'
          + '</div>';
        imgWrap.appendChild(ticket);
      } else if (visual === 'seats') {
        // 목적지 슬라이드: 좌석 도식표에서 취향 좌석을 고르는 모습.
        imgWrap.setAttribute('style', 'width:min(420px,100%);margin-left:auto;margin-right:auto;aspect-ratio:4/3;max-height:42svh;border-radius:24px;overflow:hidden;box-shadow:0 24px 60px rgba(0,0,0,.5);border:1px solid rgba(167,139,250,.35);flex:none;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:36px 18px 24px;box-sizing:border-box;background:linear-gradient(165deg,#241547 0%,#151024 70%)');
        var stage = document.createElement('div');
        stage.textContent = 'STAGE · 무대';
        stage.setAttribute('style', 'width:min(300px,86%);text-align:center;font-size:10px;font-weight:900;letter-spacing:.3em;color:#c4b5fd;border:1px solid rgba(196,181,253,.5);border-radius:999px;padding:7px 0;background:rgba(139,92,246,.16)');
        imgWrap.appendChild(stage);
        var seatGrid = document.createElement('div');
        seatGrid.setAttribute('style', 'display:grid;grid-template-columns:repeat(8,1fr);gap:7px;width:min(300px,86%)');
        var picked = { 9: 1, 10: 1, 19: 1, 26: 1, 27: 1 };
        for (var s = 0; s < 40; s++) {
          var seat = document.createElement('div');
          seat.className = 'ob-seat';
          var isPicked = !!picked[s];
          var row = Math.floor(s / 8);
          var seatClass = row === 0 ? 'first' : row <= 2 ? 'business' : 'economy';
          var classColor = seatClass === 'first' ? 'rgba(232,207,138,.4)'
            : seatClass === 'business' ? 'rgba(96,165,250,.38)' : 'rgba(255,255,255,.13)';
          var classBorder = seatClass === 'first' ? 'rgba(232,207,138,.85)'
            : seatClass === 'business' ? 'rgba(147,197,253,.8)' : 'rgba(255,255,255,.18)';
          seat.textContent = isPicked ? '✓' : '';
          seat.setAttribute('style', 'aspect-ratio:1;border-radius:7px 7px 3px 3px;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:900;color:#fff;opacity:.25;transform:scale(.7);transition:opacity .45s ease ' + (s * 28) + 'ms, transform .45s cubic-bezier(.34,1.56,.64,1) ' + (s * 28) + 'ms;background:' + (isPicked ? 'linear-gradient(135deg,#a855f7,#6d28d9)' : classColor) + ';border:1px solid ' + (isPicked ? 'rgba(196,181,253,.9)' : classBorder));
          seatGrid.appendChild(seat);
        }
        imgWrap.appendChild(seatGrid);
        var legend = document.createElement('div');
        legend.innerHTML = '<span style="color:#e8cf8a">■</span> 퍼스트 &nbsp; <span style="color:#93c5fd">■</span> 비즈니스 &nbsp; <span style="color:rgba(255,255,255,.45)">■</span> 이코노미 &nbsp; <span style="color:#c4b5fd">✓</span> 내 취향 좌석';
        legend.setAttribute('style', 'font-size:11.5px;font-weight:700;color:rgba(255,255,255,.78)');
        imgWrap.appendChild(legend);
      } else {
        var img = document.createElement('img');
        img.decoding = 'async';
        img.fetchPriority = 'low';
        img.referrerPolicy = 'no-referrer';
        img.src = slide.image;
        img.alt = '';
        img.setAttribute('draggable', 'false');
        img.setAttribute('style', 'width:100%;height:100%;object-fit:cover;object-position:center;display:block;pointer-events:none;user-select:none;-webkit-user-select:none');
        imgWrap.appendChild(img);
      }
      if (visual !== 'passport' && slide.label) {
        var gateLabel = document.createElement('div');
        gateLabel.textContent = slide.label;
        gateLabel.setAttribute('style', 'margin-top:20px;font-size:11px;font-weight:800;letter-spacing:.22em;color:#ddd6fe;background:rgba(139,92,246,.2);border:1px dashed rgba(167,139,250,.5);border-radius:999px;padding:6px 14px');
        page.appendChild(gateLabel);
      }
      var eyebrow = document.createElement('p');
      eyebrow.textContent = slide.eyebrow;
      eyebrow.setAttribute('style', 'margin:18px 0 8px;font-size:12px;font-weight:700;letter-spacing:.22em;text-transform:uppercase;color:#c4b5fd');
      var title = document.createElement('h2');
      title.textContent = slideIndex === 0 && nickname ? nickname + '님, 환영해요!' : slide.title;
      title.setAttribute('style', 'margin:0;font-size:clamp(24px,6.4vw,34px);line-height:1.25;font-weight:800;letter-spacing:-.03em;word-break:keep-all');
      var body = document.createElement('p');
      body.textContent = slide.body;
      body.setAttribute('style', 'margin:14px 0 0;max-width:480px;font-size:15.5px;line-height:1.65;color:rgba(255,255,255,.82);word-break:keep-all');
      page.appendChild(imgWrap);
      if (visual === 'passport') {
        var ding = document.createElement('div');
        ding.textContent = '♪ 띵동';
        ding.setAttribute('style', 'margin-top:20px;font-size:13px;font-weight:700;letter-spacing:.14em;color:#ddd6fe;background:rgba(139,92,246,.22);border:1px solid rgba(167,139,250,.45);border-radius:999px;padding:6px 14px');
        page.appendChild(ding);
        var stub = document.createElement('div');
        stub.setAttribute('style', 'margin-top:14px;width:min(420px,100%);box-sizing:border-box;display:flex;justify-content:space-between;gap:12px;text-align:left;background:rgba(255,255,255,.07);border:1px dashed rgba(196,181,253,.55);border-radius:16px;padding:12px 16px');
        var stubLeft = document.createElement('div');
        stubLeft.innerHTML = '<div style="font-size:10px;letter-spacing:.24em;color:#c4b5fd;font-weight:800">SCENE UP · BOARDING PASS</div>'
          + '<div style="margin-top:5px;font-size:14px;font-weight:700">Passenger · ' + (nickname ? nickname.replace(/[<>&"']/g, '') : '새 회원') + '</div>';
        var stubRight = document.createElement('div');
        stubRight.setAttribute('style', 'text-align:right;flex:none');
        stubRight.innerHTML = '<div style="font-size:10px;letter-spacing:.24em;color:#c4b5fd;font-weight:800">DESTINATION</div>'
          + '<div style="margin-top:5px;font-size:14px;font-weight:700">공연 여행</div>';
        stub.appendChild(stubLeft);
        stub.appendChild(stubRight);
        page.appendChild(stub);
      }
      page.appendChild(eyebrow);
      page.appendChild(title);
      page.appendChild(body);
      track.appendChild(page);
    });

    var bottom = document.createElement('div');
    bottom.setAttribute('style', 'padding:10px 20px 0;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;gap:16px');
    var dots = document.createElement('div');
    dots.setAttribute('style', 'display:flex;gap:0;align-items:center');
    var dotEls = slides.map(function (_, i) {
      var dot = document.createElement('button');
      dot.type = 'button';
      dot.setAttribute('aria-label', (i + 1) + '번째 소개로 이동');
      // 버튼 크기는 고정하고 안쪽 알약만 가로로 늘립니다. 예전에는
      // 너비(8px→24px)를 직접 애니메이션해 옆 점들이 레이아웃으로
      // 밀렸고, 눌리는 영역도 8px 높이뿐이었습니다. 히어로 점과
      // 같은 방식으로 transform만 움직이고 영역은 30×36px로 넓힙니다.
      dot.setAttribute('style', 'border:0;padding:0;cursor:pointer;width:30px;height:36px;background:transparent;display:flex;align-items:center;justify-content:center');
      var pill = document.createElement('span');
      pill.setAttribute('style', 'display:block;width:8px;height:8px;border-radius:999px;background:rgba(255,255,255,.32);transition:' + (reduced ? 'none' : 'transform .45s cubic-bezier(.22,1,.36,1),background-color .35s ease'));
      dot.appendChild(pill);
      dot.addEventListener('click', function () { goTo(i); });
      dots.appendChild(dot);
      return dot;
    });
    var navRow = document.createElement('div');
    navRow.setAttribute('style', 'display:flex;align-items:center;gap:10px;width:min(480px,100%)');
    var prevBtn = document.createElement('button');
    prevBtn.type = 'button';
    prevBtn.textContent = '이전';
    prevBtn.setAttribute('style', 'flex:none;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.2);color:#fff;font-size:15px;font-weight:600;padding:14px 18px;border-radius:999px;cursor:pointer;font-family:inherit');
    var nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.setAttribute('style', 'flex:1;background:linear-gradient(135deg,#8b5cf6,#6d28d9);border:0;color:#fff;font-size:16px;font-weight:800;padding:15px 18px;border-radius:999px;cursor:pointer;font-family:inherit;box-shadow:0 12px 30px rgba(109,40,217,.45)');
    navRow.appendChild(prevBtn);
    navRow.appendChild(nextBtn);
    bottom.appendChild(dots);
    bottom.appendChild(navRow);

    overlay.appendChild(topBar);
    overlay.appendChild(viewport);
    overlay.appendChild(bottom);
    document.body.appendChild(overlay);

    var index = 0;
    var finished = false;
    var doneCalled = false;
    var fadeTimer = null;
    var introTimers = [];

    function paint() {
      track.style.transform = 'translateX(' + (-index * 100) + '%)';
      dotEls.forEach(function (dot, i) {
        var pill = dot.firstChild;
        pill.style.transform = i === index ? 'scaleX(3)' : 'scaleX(1)';
        pill.style.background = i === index ? '#a78bfa' : 'rgba(255,255,255,.32)';
      });
      prevBtn.style.visibility = index === 0 ? 'hidden' : 'visible';
      nextBtn.textContent = index === slides.length - 1 ? '씬업 시작하기' : '다음';
    }

    function goTo(i) {
      index = Math.max(0, Math.min(slides.length - 1, i));
      track.style.transition = reduced ? 'none' : 'transform .62s cubic-bezier(.22,1,.36,1)';
      paint();
      var curVisual = slides[index] && (slides[index].visual || ['passport','actors','transfer','mascot','ticket','seats'][index]);
      if (curVisual === 'passport' && !reduced) {
        var passportEl = overlay.querySelector('.ob-passport');
        if (passportEl && !passportEl.dataset.animated) {
          passportEl.dataset.animated = '1';
          passportEl.animate([
            { transform: 'translateY(0) rotate(-1deg)' },
            { transform: 'translateY(-14px) rotate(-1deg)' },
            { transform: 'translateY(0) rotate(-1deg)' }
          ], { duration: 3000, iterations: Infinity, easing: 'ease-in-out' });
        }
      }
      if (curVisual === 'seats') {
        setTimeout(function () {
          overlay.querySelectorAll('.ob-seat').forEach(function (seat) {
            seat.style.opacity = '1';
            seat.style.transform = 'scale(1)';
          });
        }, reduced ? 0 : 140);
      }
      if (curVisual === 'ticket') {
        var ticketEl = overlay.querySelector('.ob-ticket');
        if (ticketEl) setTimeout(function () {
          ticketEl.style.opacity = '1';
          ticketEl.style.transform = 'translateY(0) rotate(0deg)';
        }, reduced ? 0 : 160);
      }
      if (curVisual === 'mascot' && !reduced) {
        var mascotEl = overlay.querySelector('.ob-mascot');
        if (mascotEl && !mascotEl.dataset.animated) {
          mascotEl.dataset.animated = '1';
          mascotEl.animate([
            { transform: 'translateY(0) rotate(-1.2deg)' },
            { transform: 'translateY(-12px) rotate(1.2deg)' },
            { transform: 'translateY(0) rotate(-1.2deg)' }
          ], { duration: 2200, iterations: Infinity, easing: 'ease-in-out' });
          var armR = mascotEl.querySelector('.ob-mascot-arm-r');
          if (armR) {
            armR.style.transformOrigin = '198px 148px';
            armR.animate([
              { transform: 'rotate(0deg)' }, { transform: 'rotate(-16deg)' },
              { transform: 'rotate(-6deg)' }, { transform: 'rotate(0deg)' }
            ], { duration: 1400, iterations: Infinity, easing: 'ease-in-out' });
          }
          var eyes = mascotEl.querySelector('.ob-mascot-eyes');
          if (eyes) {
            eyes.style.transformOrigin = '130px 136px';
            eyes.animate([
              { transform: 'scaleY(1)', offset: 0 }, { transform: 'scaleY(1)', offset: .92 },
              { transform: 'scaleY(.12)', offset: .96 }, { transform: 'scaleY(1)', offset: 1 }
            ], { duration: 3400, iterations: Infinity });
          }
          var dots = mascotEl.querySelector('.ob-mascot-dots');
          if (dots) dots.animate([
            { opacity: .25, transform: 'translateY(4px)' },
            { opacity: 1, transform: 'translateY(0)' },
            { opacity: .25, transform: 'translateY(4px)' }
          ], { duration: 1800, iterations: Infinity, easing: 'ease-in-out' });
        }
      }
      if (curVisual === 'transfer' && !reduced) {
        // 작품 ↔ 배우 카드가 좌우로 슉슉 오간다.
        var workCard = overlay.querySelector('.ob-transfer-work');
        var actorCard = overlay.querySelector('.ob-transfer-actor');
        var arrowEl = overlay.querySelector('.ob-transfer-arrow');
        if (workCard && !workCard.dataset.animated) {
          workCard.dataset.animated = '1';
          actorCard.dataset.animated = '1';
          var left = 'translate(-118%,-50%) scale(.92)';
          var right = 'translate(18%,-50%) scale(.92)';
          var front = 'translate(-50%,-54%) scale(1.04)';
          workCard.animate([
            { transform: front, opacity: 1, zIndex: 2, offset: 0 },
            { transform: front, opacity: 1, zIndex: 2, offset: .32 },
            { transform: left, opacity: .55, zIndex: 1, offset: .5 },
            { transform: left, opacity: .55, zIndex: 1, offset: .82 },
            { transform: front, opacity: 1, zIndex: 2, offset: 1 }
          ], { duration: 3200, iterations: Infinity, easing: 'cubic-bezier(.3,.7,.25,1)' });
          actorCard.animate([
            { transform: right, opacity: .55, zIndex: 1, offset: 0 },
            { transform: right, opacity: .55, zIndex: 1, offset: .32 },
            { transform: front, opacity: 1, zIndex: 2, offset: .5 },
            { transform: front, opacity: 1, zIndex: 2, offset: .82 },
            { transform: right, opacity: .55, zIndex: 1, offset: 1 }
          ], { duration: 3200, iterations: Infinity, easing: 'cubic-bezier(.3,.7,.25,1)' });
          if (arrowEl) arrowEl.animate([
            { transform: 'translate(-50%,-50%) rotate(0deg)' },
            { transform: 'translate(-50%,-50%) rotate(180deg)' },
            { transform: 'translate(-50%,-50%) rotate(360deg)' }
          ], { duration: 3200, iterations: Infinity, easing: 'ease-in-out' });
        }
      }
      if (curVisual === 'actors') {
        // 배우 리스트가 흐릿한 상태에서 차례로 또렷하게 나타난다.
        setTimeout(function () {
          overlay.querySelectorAll('.ob-actor-row').forEach(function (row) {
            row.style.opacity = '1';
            row.style.transform = 'translateY(0)';
          });
        }, reduced ? 0 : 180);
      }
    }

    function finish(immediate) {
      if (finished) {
        // 페이드아웃 중에 페이지 이탈·계정 전환으로 즉시 닫으면 남은
        // 타이머를 끊고 지금 지웁니다. 타이머가 뒤로가기 캐시에 실리면
        // 복원된 화면에서 닉네임이 든 환영 문구가 뒤늦게 뜹니다.
        if (immediate) {
          if (fadeTimer) { clearTimeout(fadeTimer); fadeTimer = null; }
          overlay.remove();
          if (!doneCalled) { doneCalled = true; done(); }
        }
        return;
      }
      finished = true;
      introTimers.forEach(function (t) { clearTimeout(t); });
      introTimers = [];
      document.removeEventListener('keydown', onKey, true);
      document.documentElement.style.overflow = prevOverflow;
      if (document.body) document.body.style.overflow = prevBodyOverflow;
      openState = null;
      if (reduced || immediate) {
        overlay.remove();
        doneCalled = true;
        done();
      } else {
        overlay.style.opacity = '0';
        fadeTimer = setTimeout(function () {
          fadeTimer = null;
          overlay.remove();
          doneCalled = true;
          done();
        }, 320);
      }
    }

    function onKey(event) {
      if (event.key === 'ArrowRight') { event.preventDefault(); advance(); }
      else if (event.key === 'ArrowLeft') { event.preventDefault(); goTo(index - 1); }
      else if (event.key === 'Escape') { event.preventDefault(); finish(); }
    }

    function advance() {
      if (index >= slides.length - 1) finish();
      else goTo(index + 1);
    }

    skipBtn.addEventListener('click', finish);
    prevBtn.addEventListener('click', function () { goTo(index - 1); });
    nextBtn.addEventListener('click', advance);
    document.addEventListener('keydown', onKey, true);

    // 스와이프/드래그: 따라오다가 놓으면 방향과 거리로 판단합니다.
    var drag = null;
    function dragStart(x) {
      drag = { startX: x, dx: 0, width: viewport.clientWidth || 1 };
      track.style.transition = 'none';
      viewport.style.cursor = 'grabbing';
    }
    function dragMove(x) {
      if (!drag) return;
      drag.dx = x - drag.startX;
      var atEdge = (index === 0 && drag.dx > 0) || (index === slides.length - 1 && drag.dx < 0);
      var dx = atEdge ? drag.dx * 0.35 : drag.dx;
      track.style.transform = 'translateX(calc(' + (-index * 100) + '% + ' + dx + 'px))';
    }
    function dragEnd() {
      if (!drag) return;
      var threshold = Math.min(90, drag.width * 0.18);
      var dx = drag.dx;
      drag = null;
      viewport.style.cursor = 'grab';
      if (dx <= -threshold) advance();
      else if (dx >= threshold) goTo(index - 1);
      else goTo(index);
    }
    viewport.addEventListener('touchstart', function (e) {
      if (e.touches.length === 1) dragStart(e.touches[0].clientX);
    }, { passive: true });
    viewport.addEventListener('touchmove', function (e) {
      if (drag && e.touches.length === 1) dragMove(e.touches[0].clientX);
    }, { passive: true });
    viewport.addEventListener('touchend', dragEnd);
    viewport.addEventListener('touchcancel', dragEnd);
    viewport.addEventListener('mousedown', function (e) { dragStart(e.clientX); });
    window.addEventListener('mousemove', function (e) { if (drag) dragMove(e.clientX); });
    window.addEventListener('mouseup', function () { if (drag) dragEnd(); });

    openState = { finish: finish };
    currentFinish = finish;
    paint();
    requestAnimationFrame(function () { overlay.style.opacity = '1'; });
    if (reduced) {
      try { nextBtn.focus({ preventScroll: true }); } catch (e) {}
    } else {
      // 착륙 인트로: 비행기가 오른쪽 위에서 슝 내려와 활주로에 닿은 뒤 첫 슬라이드로 넘어갑니다.
      var intro = document.createElement('div');
      intro.className = 'ob-landing-intro';
      intro.setAttribute('aria-hidden', 'true');
      intro.setAttribute('style', 'position:absolute;inset:0;z-index:5;overflow:hidden;cursor:pointer;'
        + 'background:radial-gradient(120% 90% at 50% 0%, #2b1b4d 0%, #14101f 55%, #0b0b12 100%);'
        + 'transition:opacity .55s cubic-bezier(.22,1,.36,1)');
      var stars = '';
      for (var si = 0; si < 26; si++) {
        stars += '<span class="ob-star" style="position:absolute;left:' + ((si * 37) % 100) + '%;top:' + ((si * 23) % 52)
          + '%;width:' + (si % 3 + 2) + 'px;height:' + (si % 3 + 2)
          + 'px;border-radius:50%;background:rgba(255,255,255,' + (0.25 + (si % 4) * 0.14) + ')"></span>';
      }
      intro.innerHTML = stars
        + '<div style="position:absolute;left:0;right:0;bottom:16%;height:64px;background:linear-gradient(180deg,rgba(139,92,246,.16),rgba(0,0,0,.35));border-top:2px solid rgba(196,181,253,.55)"></div>'
        + '<div class="ob-runway-line" style="position:absolute;left:0;right:0;bottom:calc(16% + 30px);height:5px;'
        + 'background:repeating-linear-gradient(90deg,rgba(255,255,255,.85) 0 46px,transparent 46px 86px)"></div>'
        + '<div style="position:absolute;left:0;right:0;bottom:calc(16% - 14px);display:flex;justify-content:space-around">'
        + '<span style="width:7px;height:7px;border-radius:50%;background:#e8cf8a;box-shadow:0 0 12px #e8cf8a"></span>'.repeat(9)
        + '</div>'
        + '<div class="ob-plane-shadow" style="position:absolute;left:50%;bottom:calc(16% + 22px);width:min(300px,62vw);height:22px;border-radius:50%;background:radial-gradient(50% 50% at 50% 50%,rgba(0,0,0,.55),transparent 70%);opacity:0;will-change:transform,opacity"></div>'
        + '<div class="ob-plane" style="position:absolute;left:50%;bottom:calc(16% + 34px);width:min(340px,72vw);will-change:transform,opacity;filter:drop-shadow(0 10px 16px rgba(0,0,0,.38))">'
        + '<svg viewBox="0 0 360 142" width="100%">'
        + '<defs>'
        + '<linearGradient id="obPlaneBody" x1="0" y1="0" x2="0" y2="1">'
        + '<stop offset="0" stop-color="#ffffff"/><stop offset=".55" stop-color="#f1edfd"/><stop offset="1" stop-color="#cfc4f2"/>'
        + '</linearGradient>'
        + '<linearGradient id="obPlaneTail" x1="0" y1="1" x2="1" y2="0">'
        + '<stop offset="0" stop-color="#6d28d9"/><stop offset="1" stop-color="#a78bfa"/>'
        + '</linearGradient>'
        + '<linearGradient id="obPlaneWing" x1="0" y1="0" x2="0" y2="1">'
        + '<stop offset="0" stop-color="#8b5cf6"/><stop offset="1" stop-color="#5b21b6"/>'
        + '</linearGradient>'
        + '</defs>'
        + '<path d="M286 50 L324 10 Q332 2 334 14 L330 54 Q306 50 286 50 Z" fill="url(#obPlaneTail)"/>'
        + '<path d="M300 44 L326 14 Q330 10 331 18 L329 46 Q314 43 300 44 Z" fill="#ffffff" opacity=".28"/>'
        + '<path d="M292 82 L330 104 Q338 109 328 110 L296 108 Q288 108 286 100 L284 86 Z" fill="url(#obPlaneWing)"/>'
        + '<path d="M12 80 C12 67 30 59 60 56 L246 45 C288 43 320 48 337 58 C346 63 344 71 333 75 C298 87 238 91 168 93 L72 95 C38 95 12 91 12 80 Z" fill="url(#obPlaneBody)"/>'
        + '<path d="M20 88 C70 94 210 92 300 78 C268 90 200 95 140 95 L72 95 C44 95 26 93 20 88 Z" fill="#7c3aed" opacity=".85"/>'
        + '<path d="M34 62 C90 54 210 46 292 46 C220 52 110 60 48 66 C38 67 30 65 34 62 Z" fill="#ffffff" opacity=".65"/>'
        + '<path d="M146 90 L204 130 Q212 136 200 136 L166 134 Q158 134 154 125 L136 93 Z" fill="url(#obPlaneWing)"/>'
        + '<path d="M196 124 L204 130 Q212 136 200 136 L188 135 Z" fill="#c4b5fd"/>'
        + '<g>'
        + '<path d="M158 98 Q156 88 170 87 L196 87 Q208 88 207 97 Q206 107 192 108 L172 108 Q160 107 158 98 Z" fill="#4c1d95"/>'
        + '<ellipse cx="163" cy="97.5" rx="5" ry="8" fill="#1e1038"/>'
        + '<ellipse cx="163" cy="97.5" rx="2.4" ry="4.6" fill="#3b2a63"/>'
        + '</g>'
        + '<path d="M30 68 Q38 61 54 59 L62 59 Q58 66 46 68 Q34 70 30 68 Z" fill="#241547"/>'
        + '<g fill="#5b21b6" opacity=".8"><rect x="96" y="58.5" width="7" height="5" rx="2.5"/><rect x="113" y="58.0" width="7" height="5" rx="2.5"/><rect x="130" y="57.5" width="7" height="5" rx="2.5"/><rect x="147" y="57.1" width="7" height="5" rx="2.5"/><rect x="164" y="56.6" width="7" height="5" rx="2.5"/><rect x="181" y="56.1" width="7" height="5" rx="2.5"/><rect x="198" y="55.6" width="7" height="5" rx="2.5"/><rect x="215" y="55.2" width="7" height="5" rx="2.5"/><rect x="232" y="54.7" width="7" height="5" rx="2.5"/><rect x="249" y="54.2" width="7" height="5" rx="2.5"/><rect x="266" y="53.7" width="7" height="5" rx="2.5"/></g>'
        + '<text x="104" y="84" font-size="12.5" font-weight="800" letter-spacing="3.5" fill="#6d28d9">SCENE UP</text>'
        + '<g class="ob-gear" stroke="#3b2a63" stroke-width="3" stroke-linecap="round">'
        + '<path d="M74 94 L72 108" fill="none"/><path d="M214 92 L216 108" fill="none"/>'
        + '<circle cx="71" cy="112" r="5" fill="#241547" stroke="none"/>'
        + '<circle cx="217" cy="112" r="5" fill="#241547" stroke="none"/>'
        + '</g>'
        + '</svg>'
        + '</div>'
        + '<div style="position:absolute;left:0;right:0;bottom:7%;text-align:center;font-size:13px;font-weight:700;letter-spacing:.28em;color:rgba(221,214,254,.85)">씬업에 착륙 중</div>';
      overlay.appendChild(intro);

      var plane = intro.querySelector('.ob-plane');
      var planeShadow = intro.querySelector('.ob-plane-shadow');
      var runwayLine = intro.querySelector('.ob-runway-line');
      // 별 반짝임: 각자 다른 박자로 은은하게
      intro.querySelectorAll('.ob-star').forEach(function (star, si) {
        if (!star.animate) return;
        star.animate([
          { opacity: .35 }, { opacity: 1 }, { opacity: .45 }, { opacity: .9 }, { opacity: .5 }
        ], { duration: 1800 + (si % 5) * 320, delay: (si % 7) * 140,
             easing: 'ease-in-out', fill: 'forwards' });
      });
      if (plane && plane.animate) {
        // 접근 → 플레어(기수 들기) → 터치다운 → 서스펜션 눌림 → 감속 활주 → 정지
        plane.animate([
          { transform: 'translate(66vw,-52vh) rotate(-9deg) scale(.68)', opacity: 0, offset: 0 },
          { transform: 'translate(50vw,-41vh) rotate(-8.5deg) scale(.79)', opacity: 1, offset: .16 },
          { transform: 'translate(34vw,-30vh) rotate(-7.5deg) scale(.89)', opacity: 1, offset: .34 },
          { transform: 'translate(20vw,-20vh) rotate(-6.5deg) scale(.97)', opacity: 1, offset: .5 },
          { transform: 'translate(9vw,-11.5vh) rotate(-5.5deg) scale(1.02)', opacity: 1, offset: .63 },
          { transform: 'translate(calc(-50% + 16vw),-4.5vh) rotate(-3.5deg) scale(1.05)', opacity: 1, offset: .74 },
          { transform: 'translate(calc(-50% + 9vw),-.8vh) rotate(-1.5deg) scale(1.05)', opacity: 1, offset: .82 },
          { transform: 'translate(calc(-50% + 5vw),0) rotate(-.3deg) scale(1.05)', opacity: 1, offset: .87 },
          { transform: 'translate(calc(-50% + 3.4vw),.55vh) rotate(.6deg) scale(1.05)', opacity: 1, offset: .905 },
          { transform: 'translate(calc(-50% + 1.8vw),.12vh) rotate(0deg) scale(1.05)', opacity: 1, offset: .94 },
          { transform: 'translate(calc(-50% + .6vw),0) rotate(0deg) scale(1.05)', opacity: 1, offset: .975 },
          { transform: 'translate(-50%,0) rotate(0deg) scale(1.05)', opacity: 1, offset: 1 }
        ], { duration: 2600, easing: 'cubic-bezier(.32,.6,.28,1)', fill: 'forwards' });
      }
      if (planeShadow && planeShadow.animate) {
        // 그림자는 비행기가 낮아질수록 진해지고 또렷해집니다.
        planeShadow.animate([
          { transform: 'translate(calc(-50% + 52vw),0) scale(.45)', opacity: 0, offset: 0 },
          { transform: 'translate(calc(-50% + 34vw),0) scale(.6)', opacity: .25, offset: .34 },
          { transform: 'translate(calc(-50% + 18vw),0) scale(.78)', opacity: .45, offset: .63 },
          { transform: 'translate(calc(-50% + 8vw),0) scale(.95)', opacity: .8, offset: .82 },
          { transform: 'translate(calc(-50% + 4vw),0) scale(1.02)', opacity: 1, offset: .9 },
          { transform: 'translate(-50%,0) scale(1)', opacity: .95, offset: 1 }
        ], { duration: 2600, easing: 'cubic-bezier(.32,.6,.28,1)', fill: 'forwards' });
      }
      if (runwayLine && runwayLine.animate) {
        runwayLine.animate([
          { backgroundPosition: '0 0' }, { backgroundPosition: '1032px 0' }
        ], { duration: 2600, easing: 'cubic-bezier(.32,.6,.28,1)', fill: 'forwards' });
      }

      var introDone = false;
      var endIntro = function () {
        if (introDone || finished) return;
        introDone = true;
        introTimers.forEach(function (t) { clearTimeout(t); });
        introTimers = [];
        playChime();
        intro.style.opacity = '0';
        intro.style.pointerEvents = 'none';
        setTimeout(function () { intro.remove(); }, 580);
        goTo(0);
        try { nextBtn.focus({ preventScroll: true }); } catch (e) {}
      };
      intro.addEventListener('click', endIntro);
      introTimers.push(setTimeout(endIntro, 2680));
    }
    // 화면 구성이 끝난 뒤에만 본 것으로 기록합니다.
    markSeen(accountEmail);
  }

  // 페이지 이탈·뒤로가기 복원·계정 전환 때 app.js가 부릅니다. 환영
  // 화면에는 닉네임('○○님, 환영해요!', 탑승권 PASSENGER)이 실려 있어,
  // 열린 채 캐시에 남으면 같은 기기의 다음 사람이 그대로 읽습니다.
  // 본 것으로 이미 기록된 뒤라 다시 열리지 않으므로, 닫으면서 마저
  // 끝내 환영 알림·문구가 한 번은 나가게 합니다.
  function close() {
    if (currentFinish) currentFinish(true);
    var stray = document.getElementById('sceneupOnboarding');
    if (stray) stray.remove();
  }

  window.SceneUpOnboarding = { open: open, hasSeen: hasSeen, close: close };
})();
