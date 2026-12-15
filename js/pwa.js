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
      var lastAutoRetry = Number(sessionStorage.getItem('sceneup:offlineAutoRetry') || 0);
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
      if (sessionStorage.getItem('sceneup:swReloaded')) return;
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
  var dismissedAt = 0;
  try { dismissedAt = Number(localStorage.getItem('sceneup-install-dismissed') || 0); } catch (e) {}
  if (Date.now() - dismissedAt < 14 * 24 * 60 * 60 * 1000) return;

  var deferredPrompt = null;
  var isIos = /iphone|ipad|ipod/i.test(navigator.userAgent) && !window.MSStream;
  var isSafari = /^((?!chrome|android|crios|fxios).)*safari/i.test(navigator.userAgent);

  function showButton(onClick) {
    if (!isMobileOrTablet()) return;
    if (document.getElementById('sceneupInstallBtn')) return;
    var wrap = document.createElement('div');
    wrap.id = 'sceneupInstallBtn';
    wrap.setAttribute('style', 'position:fixed;left:16px;bottom:calc(16px + env(safe-area-inset-bottom));z-index:9998;display:flex;align-items:center;gap:2px;background:rgba(20,16,34,.92);border:1px solid rgba(167,139,250,.55);border-radius:999px;padding:6px 6px 6px 14px;box-shadow:0 10px 30px rgba(0,0,0,.45);backdrop-filter:blur(10px);font-family:inherit');
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = '씬업 앱 설치하기';
    btn.setAttribute('style', 'background:none;border:0;color:#fff;font-size:14px;font-weight:700;cursor:pointer;padding:6px 4px;font-family:inherit');
    btn.addEventListener('click', onClick);
    var close = document.createElement('button');
    close.type = 'button';
    close.setAttribute('aria-label', '앱 설치 안내 닫기');
    close.textContent = '×';
    close.setAttribute('style', 'background:rgba(255,255,255,.12);border:0;color:#fff;width:28px;height:28px;border-radius:999px;font-size:16px;line-height:1;cursor:pointer;font-family:inherit');
    close.addEventListener('click', function () {
      try { localStorage.setItem('sceneup-install-dismissed', String(Date.now())); } catch (e) {}
      wrap.remove();
    });
    wrap.appendChild(btn);
    wrap.appendChild(close);
    document.body.appendChild(wrap);
  }

  window.addEventListener('beforeinstallprompt', function (event) {
    event.preventDefault();
    deferredPrompt = event;
    showButton(function () {
      if (!deferredPrompt) return;
      deferredPrompt.prompt();
      deferredPrompt.userChoice.then(function () {
        deferredPrompt = null;
        var el = document.getElementById('sceneupInstallBtn');
        if (el) el.remove();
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
    var el = document.getElementById('sceneupInstallBtn');
    if (el) el.remove();
  });

  // 입력 방식이 데스크톱으로 바뀌면(기기 전환 등) 이미 뜬 버튼도 치웁니다.
  if (coarsePointer.addEventListener) {
    coarsePointer.addEventListener('change', function () {
      if (isMobileOrTablet()) return;
      var el = document.getElementById('sceneupInstallBtn');
      if (el) el.remove();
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
    ? script.src.replace(/pwa\.js(\?.*)?$/, 'onboarding.js?v=202612152600')
    : 'js/onboarding.js?v=202612152600';
  var el = document.createElement('script');
  el.src = src;
  el.defer = true;
  (document.head || document.documentElement).appendChild(el);
})();
