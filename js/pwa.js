/* 씬업 PWA 등록 (플레이스토어 TWA / 홈 화면 설치용)
 * app.js와 분리해 둔 파일입니다. 회원·데이터는 기존 Supabase 서버를 그대로 쓰므로
 * 웹과 앱에서 계정·기록이 동일하게 유지됩니다.
 */
(function () {
  'use strict';
  // 오프라인 페이지 재시도 버튼 (인라인 onclick 대신 CSP script-src 'self' 유지)
  // 단순 reload는 오프라인 페이지 자체를 다시 불러올 수 있어, 원래 주소에
  // 캐시 우회 파라미터를 붙여 새로고침한다. 오프라인 페이지 주소로 직접
  // 들어온 경우에는 홈으로 보낸다.
  var retry = document.getElementById('offlineRetry');
  if (retry) {
    var retrying = false;
    var goRetry = function () {
      if (retrying) return;
      retrying = true;
      var url;
      try {
        url = new URL(location.href);
        if (/\/offline\.html$/.test(url.pathname)) url = new URL('/', location.origin);
        // 오프라인 화면은 app.js의 인증 주소 정리를 거치지 않으므로,
        // 인증 링크로 돌아오다 오프라인이 된 주소의 토큰·오류 단서를
        // 재시도 주소와 방문 기록에 그대로 들고 가지 않게 여기서 지웁니다.
        var authKeys = ['code', 'token_hash', 'access_token', 'refresh_token',
          'provider_token', 'provider_refresh_token', 'error_code',
          'confirmation_token', 'recovery_token', 'email_change_token',
          'invite_token', 'error', 'error_description', 'expires_at',
          'expires_in', 'token_type'];
        var authType = /^(?:signup|email_change|recovery|magiclink|invite|email)$/;
        var hasAuth = authKeys.some(function (k) { return url.searchParams.has(k); })
          || authType.test(url.searchParams.get('type') || '');
        if (hasAuth) {
          authKeys.forEach(function (k) { url.searchParams.delete(k); });
          if (authType.test(url.searchParams.get('type') || '')) url.searchParams.delete('type');
        }
        var hashBody = (url.hash || '').replace(/^#/, '');
        if (hashBody.indexOf('=') >= 0) {
          var hashParams = new URLSearchParams(hashBody);
          var hashHasAuth = authKeys.some(function (k) { return hashParams.has(k); })
            || authType.test(hashParams.get('type') || '');
          if (hashHasAuth) {
            authKeys.forEach(function (k) { hashParams.delete(k); });
            if (authType.test(hashParams.get('type') || '')) hashParams.delete('type');
            var rest = hashParams.toString();
            url.hash = rest ? '#' + rest : '';
          }
        }
        url.searchParams.set('cb', String(Date.now()));
      } catch (e) {
        location.reload();
        return;
      }
      location.replace(url.href);
    };
    retry.addEventListener('click', goRetry);
    // 연결이 돌아오면 자동으로 원래 페이지로 복귀한다.
    window.addEventListener('online', goRetry);
    // 온라인인데 오프라인 화면이 뜬 경우(배포 중 일시 실패 등) 스스로 복구한다.
    // 서비스워커를 우회하는 probe로 실제 연결을 확인한 뒤에만 이동하고,
    // 1분에 한 번으로 제한해 실패가 반복돼도 새로고침 루프가 되지 않게 한다.
    try {
      // 정식 기록(과거 타임스탬프)만 인정합니다. Number()로 읽으면
      // 공백으로 감싼 초대형 문자열·지수 표기 같은 비정식 값도
      // 시각으로 읽혀 탭 세션 내내 저장소에 그대로 남았습니다.
      var rawAutoRetry = sessionStorage.getItem('sceneup:offlineAutoRetry');
      var lastAutoRetry = 0;
      if (rawAutoRetry !== null) {
        if (/^\d{10,}$/.test(rawAutoRetry) && Number(rawAutoRetry) <= Date.now()) {
          lastAutoRetry = Number(rawAutoRetry);
        } else {
          try { sessionStorage.removeItem('sceneup:offlineAutoRetry'); } catch (e) {}
        }
      }
      if (navigator.onLine && window.fetch && Date.now() - lastAutoRetry > 60000) {
        fetch('/?sceneup-probe=' + Date.now(), { cache: 'no-store', credentials: 'same-origin' })
          .then(function (response) {
            if (!response || !response.ok) return;
            try { sessionStorage.setItem('sceneup:offlineAutoRetry', String(Date.now())); } catch (e) {}
            goRetry();
          })
          .catch(function () {});
      }
    } catch (e) {}
  }
  if (!('serviceWorker' in navigator)) return;
  // HTTPS(또는 localhost)에서만 등록됩니다. HTTP에서는 조용히 건너뜁니다.
  // 새 서비스워커가 제어권을 넘겨받으면 한 번만 새로고침해 옛 캐시 화면을 버립니다.
  // 첫 설치(기존 컨트롤러 없음)에서는 새로고침하지 않고, 세션당 1회로 제한합니다.
  var hadController = !!navigator.serviceWorker.controller;
  var swReloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', function () {
    if (!hadController || swReloaded) return;
    try {
      // 정식 기록(과거 타임스탬프)만 이미 새로고침한 것으로 봅니다.
      // 조작된 임의 값·초대형 값이 남아 있으면 새 서비스워커로
      // 넘어간 뒤의 새로고침이 탭 세션 내내 막혀 옛 화면이 남습니다.
      var prevSwReload = sessionStorage.getItem('sceneup:swReloaded');
      if (prevSwReload !== null) {
        if (/^\d{10,}$/.test(prevSwReload) && Number(prevSwReload) <= Date.now()) return;
        sessionStorage.removeItem('sceneup:swReloaded');
      }
      sessionStorage.setItem('sceneup:swReloaded', String(Date.now()));
    } catch (e) {}
    swReloaded = true;
    location.reload();
  });
  window.addEventListener('load', function () {
    // updateViaCache:'none'으로 서비스워커 스크립트 자체는 HTTP 캐시를 거치지 않습니다.
    navigator.serviceWorker.register('/service-worker.js', { scope: '/', updateViaCache: 'none' })
      .then(function (reg) { if (reg && reg.update) reg.update().catch(function () {}); })
      .catch(function () {
        /* 등록 실패해도 사이트 이용에는 영향 없음 */
      });
  });
})();

/* 앱 설치 버튼: 모바일·태블릿에서만 조용히 나타납니다. 데스크톱에는 표시하지 않습니다. */
(function () {
  'use strict';
  var coarsePointer = window.matchMedia('(pointer: coarse)');
  function isMobileOrTablet() {
    var ua = navigator.userAgent || '';
    if (/android|iphone|ipad|ipod|mobile|tablet|silk|kindle|playbook/i.test(ua)) return true;
    // iPadOS Safari는 데스크톱(Macintosh) UA를 보내므로 터치 포인트로 구분합니다.
    if (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1) return true;
    // 터치가 주 입력인 기기만 모바일·태블릿으로 봅니다.
    // 터치스크린 노트북처럼 주 입력이 마우스인 데스크톱은 제외됩니다.
    return coarsePointer.matches && navigator.maxTouchPoints > 0;
  }
  if (!isMobileOrTablet()) {
    // 데스크톱에서는 브라우저 기본 설치 안내도 띄우지 않고 버튼을 만들지 않습니다.
    window.addEventListener('beforeinstallprompt', function (event) { event.preventDefault(); });
    return;
  }
  var standalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone;
  if (standalone) return;
  // 정식 기록(과거 타임스탬프)만 인정합니다. Number()로 읽으면
  // 공백으로 감싼 초대형 문자열·지수 표기 같은 비정식 값도
  // 시각으로 읽혀 localStorage에 무기한 남았고, 14일이 지난
  // 기록도 목적이 끝난 뒤 계속 남아 있었습니다.
  var dismissedAt = 0;
  try {
    var rawDismissed = localStorage.getItem('sceneup-install-dismissed');
    if (rawDismissed !== null) {
      if (/^\d{10,}$/.test(rawDismissed) && Number(rawDismissed) <= Date.now()) {
        dismissedAt = Number(rawDismissed);
      } else {
        localStorage.removeItem('sceneup-install-dismissed');
      }
    }
  } catch (e) {}
  if (dismissedAt && Date.now() - dismissedAt >= 14 * 24 * 60 * 60 * 1000) {
    dismissedAt = 0;
    try { localStorage.removeItem('sceneup-install-dismissed'); } catch (e) {}
  }
  if (dismissedAt) return;

  var deferredPrompt = null;
  var isIos = /iphone|ipad|ipod/i.test(navigator.userAgent) && !window.MSStream;
  var isSafari = /^((?!chrome|android|crios|fxios).)*safari/i.test(navigator.userAgent);

  var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  // 설치 안내는 스크롤 중인 화면 위에 떠 있어, 나타날 때와
  // 사라질 때 모두 투명도·위치만으로 부드럽게 잇습니다.
  // 배경이 거의 불투명해 뒤를 흐리는 블러는 빼고(스크롤마다
  // 다시 계산되는 비용 절감), 닫기 버튼은 보이는 원(36px)은 그대로 두고
  // 눌림 영역만 44px로 넓혀 손가락으로 짚기 쉽게 합니다. 모션 줄이기 설정에서는
  // 지금처럼 바로 나타나고 바로 사라집니다.
  function dismissButton(wrap) {
    if (!wrap || wrap.dataset.leaving) return;
    wrap.dataset.leaving = '1';
    if (reducedMotion.matches) { wrap.remove(); return; }
    wrap.style.opacity = '0';
    wrap.style.transform = 'translateY(10px)';
    wrap.style.pointerEvents = 'none';
    setTimeout(function () { wrap.remove(); }, 280);
  }
  function removeButton() {
    dismissButton(document.getElementById('sceneupInstallBtn'));
  }

  function showButton(onClick) {
    if (!isMobileOrTablet()) return;
    if (document.getElementById('sceneupInstallBtn')) return;
    var wrap = document.createElement('div');
    wrap.id = 'sceneupInstallBtn';
    wrap.setAttribute('style', 'position:fixed;left:calc(16px + env(safe-area-inset-left));bottom:calc(16px + env(safe-area-inset-bottom));z-index:9998;display:flex;align-items:center;gap:2px;max-width:calc(100vw - 32px - env(safe-area-inset-left));box-sizing:border-box;background:rgba(20,16,34,.96);border:1px solid rgba(167,139,250,.55);border-radius:999px;padding:1px 1px 1px 14px;box-shadow:0 10px 30px rgba(0,0,0,.45);font-family:inherit' +
      (reducedMotion.matches ? '' : ';opacity:0;transform:translateY(12px);transition:opacity .35s ease,transform .45s cubic-bezier(.22,1,.36,1)'));
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = '씬업 앱 설치하기';
    btn.setAttribute('style', 'background:none;border:0;color:#fff;font-size:14px;font-weight:700;cursor:pointer;min-height:44px;padding:8px 4px;font-family:inherit;-webkit-tap-highlight-color:transparent;touch-action:manipulation');
    btn.addEventListener('click', onClick);
    var close = document.createElement('button');
    close.type = 'button';
    close.setAttribute('aria-label', '앱 설치 안내 닫기');
    close.textContent = '×';
    close.setAttribute('style', 'background:radial-gradient(circle,rgba(255,255,255,.12) 18px,transparent 18px);border:0;color:#fff;width:44px;height:44px;flex:none;border-radius:999px;font-size:16px;line-height:1;cursor:pointer;font-family:inherit;-webkit-tap-highlight-color:transparent;touch-action:manipulation');
    close.addEventListener('click', function () {
      try { localStorage.setItem('sceneup-install-dismissed', String(Date.now())); } catch (e) {}
      dismissButton(wrap);
    });
    wrap.appendChild(btn);
    wrap.appendChild(close);
    document.body.appendChild(wrap);
    if (!reducedMotion.matches) {
      // 처음 모습을 한 프레임 그린 뒤에야 전환이 시작됩니다.
      requestAnimationFrame(function () {
        requestAnimationFrame(function () {
          wrap.style.opacity = '1';
          wrap.style.transform = 'translateY(0)';
        });
      });
    }
  }

  window.addEventListener('beforeinstallprompt', function (event) {
    event.preventDefault();
    deferredPrompt = event;
    showButton(function () {
      if (!deferredPrompt) return;
      deferredPrompt.prompt();
      deferredPrompt.userChoice.then(function () {
        deferredPrompt = null;
        removeButton();
      });
    });
  });

  if (isIos && isSafari) {
    window.addEventListener('load', function () {
      setTimeout(function () {
        showButton(function () {
          alert('Safari 아래 공유 버튼을 누른 뒤 "홈 화면에 추가"를 선택하면 씬업 앱이 설치돼요.');
        });
      }, 2500);
    });
  }

  window.addEventListener('appinstalled', function () {
    removeButton();
  });

  // 입력 방식이 데스크톱으로 바뀌면(기기 전환 등) 이미 뜬 버튼도 치웁니다.
  if (coarsePointer.addEventListener) {
    coarsePointer.addEventListener('change', function () {
      if (isMobileOrTablet()) return;
      removeButton();
    });
  }
})();

/* 신규 회원 온보딩 로더: 가입 직후 app.js가 SceneUpOnboarding.open()을 호출합니다.
 * 표시 여부는 onboarding.js가 계정별로 한 번만으로 제한합니다. */
(function () {
  'use strict';
  if (window.SceneUpOnboarding) return;
  var script = document.currentScript;
  var src = script && script.src
    ? script.src.replace(/pwa\.js(\?.*)?$/, 'onboarding.js?v=202612261309')
    : 'js/onboarding.js?v=202612261309';
  var el = document.createElement('script');
  el.src = src;
  el.defer = true;
  (document.head || document.documentElement).appendChild(el);
})();
