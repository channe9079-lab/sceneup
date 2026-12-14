/* 씬업 신규 회원 온보딩
 * 회원가입 직후에만 전체 화면 슬라이드로 씬업의 차별화된 기능을 보여줍니다.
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
      body: '찜해두고, 관람한 공연은 티켓 스텁 모양으로 기록하고, 후기도 남길 수 있어요. 내 공연 여정이 마이페이지에 차곡차곡 쌓여요.'
    },
    {
      image: 'assets/hero-frozen.jpg',
      eyebrow: 'Destination · 목적지 고르기',
      label: 'SEAT · 취향 좌석',
      title: '목적지를 골라볼까요?',
      body: '좋아하는 장르·작품·배우를 고르면 홈이 취향에 맞게 바뀌어요. 건너뛰어도 괜찮아요, 나중에 다시 고를 수 있어요.'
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

  function hasSeen(email) {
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
    if (!email) return;
    try {
      localStorage.setItem(seenKey(email), '1');
      localStorage.removeItem(legacySeenKey(email));
    } catch (e) {}
  }

  function currentEmail() {
    try {
      var raw = localStorage.getItem('sceneup:user') || sessionStorage.getItem('sceneup:user');
      var user = raw ? JSON.parse(raw) : null;
      return (user && user.email) || '';
    } catch (e) { return ''; }
  }

  var openState = null;

  function open(onDone, email, nickname) {
    var done = typeof onDone === 'function' ? onDone : function () {};
    var accountEmail = String(email || currentEmail() || '').trim().toLowerCase();
    // 이미 본 계정이거나, 누구인지 알 수 없으면(게스트 등) 표시하지 않습니다.
    if (!accountEmail || hasSeen(accountEmail) || openState) {
      done();
      return;
    }
    markSeen(accountEmail);
    render(done, String(nickname || '').trim());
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

  function render(done, nickname) {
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
      'padding:calc(14px + env(safe-area-inset-top)) 0 calc(18px + env(safe-area-inset-bottom))',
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
    skipBtn.setAttribute('style', 'background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.22);color:#fff;font-size:14px;font-weight:600;padding:8px 14px;border-radius:999px;cursor:pointer;font-family:inherit');
    topBar.appendChild(wordmark);
    topBar.appendChild(skipBtn);

    var viewport = document.createElement('div');
    viewport.setAttribute('style', 'flex:1;overflow:hidden;position:relative;touch-action:pan-y;cursor:grab');
    var track = document.createElement('div');
    track.setAttribute('style', 'display:flex;height:100%;will-change:transform;transition:' + (reduced ? 'none' : 'transform .45s cubic-bezier(.22,.9,.28,1)'));
    viewport.appendChild(track);

    SLIDES.forEach(function (slide, slideIndex) {
      var page = document.createElement('section');
      page.setAttribute('style', 'flex:0 0 100%;min-width:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:18px 24px;box-sizing:border-box');
      var imgWrap = document.createElement('div');
      imgWrap.setAttribute('style', 'width:min(420px,100%);margin-left:auto;margin-right:auto;aspect-ratio:4/3;max-height:42vh;border-radius:24px;overflow:hidden;box-shadow:0 24px 60px rgba(0,0,0,.5);border:1px solid rgba(167,139,250,.35);background:#1c1630;flex:none');
      if (slideIndex === 0) {
        // 첫 장은 OG 이미지를 자르지 않고, 가운데 정렬된 워드마크 카드로 보여준다.
        imgWrap.setAttribute('style', 'width:min(420px,100%);margin-left:auto;margin-right:auto;aspect-ratio:4/3;max-height:42vh;border-radius:24px;overflow:hidden;box-shadow:0 24px 60px rgba(0,0,0,.5);border:1px solid rgba(167,139,250,.35);flex:none;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;text-align:center;padding:28px 24px;box-sizing:border-box;background:radial-gradient(120% 120% at 50% 0%, #4c1d95 0%, #241547 52%, #120d24 100%)');
        var badge = document.createElement('div');
        badge.textContent = 'UP';
        badge.setAttribute('style', 'width:64px;height:64px;border-radius:18px;display:flex;align-items:center;justify-content:center;background:linear-gradient(135deg,#a855f7,#6d28d9);font-size:26px;font-weight:900;letter-spacing:-.02em;color:#fff;box-shadow:0 14px 34px rgba(109,40,217,.55)');
        var mark = document.createElement('div');
        mark.innerHTML = 'scene <span style="color:#c4b5fd">up</span>';
        mark.setAttribute('style', 'font-size:clamp(34px,9vw,46px);font-weight:900;letter-spacing:-.03em;line-height:1;color:#fff');
        var tagline = document.createElement('div');
        tagline.textContent = '공연과 배우, 그리고 당신의 취향을 연결해요';
        tagline.setAttribute('style', 'font-size:14.5px;line-height:1.55;color:rgba(255,255,255,.82);word-break:keep-all');
        var domain = document.createElement('div');
        domain.textContent = 'sceneup.kro.kr';
        domain.setAttribute('style', 'font-size:12.5px;font-weight:700;letter-spacing:.08em;color:#c4b5fd');
        imgWrap.appendChild(badge);
        imgWrap.appendChild(mark);
        imgWrap.appendChild(tagline);
        imgWrap.appendChild(domain);
      } else {
        var img = document.createElement('img');
        img.src = slide.image;
        img.alt = '';
        img.setAttribute('draggable', 'false');
        img.setAttribute('style', 'width:100%;height:100%;object-fit:cover;object-position:center;display:block;pointer-events:none;user-select:none;-webkit-user-select:none');
        imgWrap.appendChild(img);
      }
      if (slideIndex > 0 && slide.label) {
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
      if (slideIndex === 0) {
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
    dots.setAttribute('style', 'display:flex;gap:7px;align-items:center');
    var dotEls = SLIDES.map(function (_, i) {
      var dot = document.createElement('button');
      dot.type = 'button';
      dot.setAttribute('aria-label', (i + 1) + '번째 소개로 이동');
      dot.setAttribute('style', 'border:0;padding:0;cursor:pointer;height:8px;border-radius:999px;background:rgba(255,255,255,.32);transition:all .3s ease');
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

    function paint() {
      track.style.transform = 'translateX(' + (-index * 100) + '%)';
      dotEls.forEach(function (dot, i) {
        dot.style.width = i === index ? '24px' : '8px';
        dot.style.background = i === index ? '#a78bfa' : 'rgba(255,255,255,.32)';
      });
      prevBtn.style.visibility = index === 0 ? 'hidden' : 'visible';
      nextBtn.textContent = index === SLIDES.length - 1 ? '취향 고르고 출발하기' : '다음';
    }

    function goTo(i) {
      index = Math.max(0, Math.min(SLIDES.length - 1, i));
      track.style.transition = reduced ? 'none' : 'transform .45s cubic-bezier(.22,.9,.28,1)';
      paint();
    }

    function finish() {
      if (finished) return;
      finished = true;
      document.removeEventListener('keydown', onKey, true);
      document.documentElement.style.overflow = prevOverflow;
      if (document.body) document.body.style.overflow = prevBodyOverflow;
      openState = null;
      if (reduced) {
        overlay.remove();
        done();
      } else {
        overlay.style.opacity = '0';
        setTimeout(function () { overlay.remove(); done(); }, 320);
      }
    }

    function onKey(event) {
      if (event.key === 'ArrowRight') { event.preventDefault(); advance(); }
      else if (event.key === 'ArrowLeft') { event.preventDefault(); goTo(index - 1); }
      else if (event.key === 'Escape') { event.preventDefault(); finish(); }
    }

    function advance() {
      if (index >= SLIDES.length - 1) finish();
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
      var atEdge = (index === 0 && drag.dx > 0) || (index === SLIDES.length - 1 && drag.dx < 0);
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
    paint();
    if (!reduced) playChime();
    requestAnimationFrame(function () { overlay.style.opacity = '1'; });
    try { nextBtn.focus({ preventScroll: true }); } catch (e) {}
  }

  window.SceneUpOnboarding = { open: open, hasSeen: hasSeen };
})();
