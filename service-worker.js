/* 씬업 service worker
 * 목적: PWA 설치 요건 충족 + 오프라인 최소 대응.
 * 원칙: 사이트가 자주 갱신되므로 HTML/JS/CSS는 HTTP 캐시까지 우회해
 *       (cache:'no-store') 항상 최신을 먼저 받는다. 새로고침하면 최신
 *       HTML/JS/CSS 조합을 확실히 가져오고, 옛 캐시는 오프라인 폴백으로만 쓴다.
 *       회원·개인 데이터(Supabase 등 외부 출처, POST)는 절대 캐시하지 않는다.
 * 오프라인 화면은 네트워크 요청이 재시도까지 모두 실패했을 때만 보여준다.
 * 서버가 응답한 경우(404/5xx 포함)는 온라인이므로 오프라인이라고 하지 않는다.
 */
'use strict';

// 캐시 이름이 바뀌면 activate에서 옛 캐시를 전부 지운다.
// v5: 개인 페이지·쿼리 붙은 주소가 옛 캐시에 남아 있을 수 있어 전부 비운다.
// v6: 이미지 캐시 키에 쿼리가 붙어 남아 있을 수 있어 전부 비운다.
// v7: 페이지 이동이 아닌 요청(JS/CSS 등)도 쿼리 붙은 주소가 캐시 키로
//     남아 있을 수 있어 전부 비운다.
// v8: 커뮤니티(1:1 채팅·그룹 포함) 껍데기가 옛 캐시에 남아 있을 수 있어
//     전부 비우고, 이후로는 개인 페이지와 같이 캐시에 남기지 않는다.
// v9: 같은 출처 응답을 전부 캐시하던 것을 정적 파일 허용 목록으로 좁힌다.
//     /api/ 응답(쿼리를 떼면 다른 배우 페이지와 키가 겹침)이나 앞으로 생길
//     개인 데이터 엔드포인트, no-store/private 응답이 Cache Storage에
//     남지 않게 전부 비우고 다시 시작한다.
// v10: 이미지 분기는 no-store/private 검사를 건너뛰고 그대로 저장하고
//     있었다. 서버가 저장 금지라고 한 이미지나, 다른 주소로 넘겨받아
//     (redirect) 온 응답이 원래 경로 키로 남았을 수 있어 전부 비운다.
// v11: 정적 파일·사전 캐시 분기도 같은 구멍이 있었다. 다른 주소로
//     넘겨받아 온 HTML이 /genres.html 같은 원래 경로 키로 저장되면
//     오프라인·서버 오류 때 씬업 주소에서 그 내용이 그대로 열리고,
//     종류가 다른 응답(HTML이 app.js 키로 등)도 남을 수 있어 전부 비운다.
// v12: 서버가 no-cache(쓰기 전 재검증)·Set-Cookie(개인화 응답)·
//     Vary: *(재사용 금지)라고 한 응답과 206 부분 응답까지 그대로
//     저장하고 있었다. 이미지 캐시는 재검증 없이 캐시를 먼저 보여주므로
//     그런 응답이 공개 자산 키로 남았을 수 있어 전부 비운다.
// v13: 문의(contact) 화면이 개인 페이지 목록에서 빠져 있어 껍데기가
//     캐시에 남을 수 있었다. 내 문의 내역과 이름·연락처가 채워지는
//     화면이라 다른 개인 페이지와 같이 캐시에 남기지 않고 전부 비운다.
// v14: 캐시에 남길 수 있는 페이지를 이름 패턴(아무 .html이나)이 아니라
//     공개 페이지 허용 목록으로 좁힌다. 앞으로 개인 화면이 새로 생겨도
//     목록에 넣기 전에는 껍데기가 캐시에 남지 않게 전부 비우고 시작한다.
var CACHE = 'sceneup-v14';
var OFFLINE_URL = '/offline.html';
var PRECACHE = [OFFLINE_URL, '/index.html', '/manifest.webmanifest', '/assets/icon-192.png', '/assets/icon-512.png'];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE)
      .then(function (cache) {
        // 일부 파일이 아직 배포 전이어도 설치 전체가 실패하지 않게 개별 캐시.
        // HTTP 캐시에 남은 옛 파일이 아니라 최신 파일을 받는다.
        return Promise.all(PRECACHE.map(function (url) {
          return fetch(url, { cache: 'no-store' })
            .then(function (response) {
              var expected = null;
              try { expected = new URL(url, self.location.origin); } catch (e) {}
              if (expected && staticResponseStorable(response, expected)) {
                return cache.put(url, response);
              }
            })
            .catch(function () {});
        }));
      })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        return key === CACHE ? null : caches.delete(key);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

// HTTP 캐시를 우회해 네트워크에서 최신 응답을 받는다.
// navigate 모드 요청에 옵션을 덧붙이면 브라우저에 따라 실패할 수 있어
// 주소·헤더만 복사한 새 GET 요청으로 받는다.
function fetchFresh(request) {
  try {
    return fetch(new Request(request.url, {
      method: 'GET',
      cache: 'no-store',
      credentials: request.credentials || 'same-origin',
      headers: request.headers,
      redirect: 'follow',
      referrer: request.referrer || undefined
    }));
  } catch (e) {
    return fetch(request);
  }
}

// Cache Storage에 남겨도 되는 응답인지 한곳에서 판정한다.
// 서버가 no-store/private라고 한 응답은 종류와 상관없이 저장하지 않고,
// 이미지로 저장할 때는 넘겨받지 않은(redirect 아님) 같은 출처의
// 실제 이미지 응답만 원래 경로 키로 남긴다. 다른 주소에서 온 내용이
// 공개 자산 경로로 캐시되면 오프라인·다음 방문에서 그 내용이
// 그 자산인 것처럼 열릴 수 있다.
// no-cache(쓰기 전에 서버에 다시 확인하라)도 저장하지 않는다: 이미지
// 캐시는 재검증 없이 캐시를 먼저 보여주고, 정적 파일 캐시도 오프라인·
// 서버 오류 때 확인 없이 꺼내 쓰기 때문이다. Set-Cookie가 붙은 응답은
// 그 방문자에게 맞춰진 개인화 응답일 수 있고, Vary: *는 어떤 경우에도
// 재사용하지 말라는 뜻이라 함께 거른다. 206 부분 응답은 파일 일부만
// 든 것이라 온전한 파일인 것처럼 남기면 안 된다. (Vary: Accept-Encoding
// 같은 일반 변형 표시는 정적 파일이라 그대로 허용한다.)
function responseStorable(response) {
  if (!response || !response.ok || response.status !== 200) return false;
  var cacheControl = '';
  var setCookie = '';
  var vary = '';
  try {
    cacheControl = response.headers.get('cache-control') || '';
    // Set-Cookie는 브라우저가 일반 조회에서 숨기는 경우가 있어
    // 전용 조회(getSetCookie)가 있으면 그것도 함께 본다.
    setCookie = response.headers.get('set-cookie') || '';
    if (!setCookie && typeof response.headers.getSetCookie === 'function') {
      setCookie = (response.headers.getSetCookie() || []).join(', ');
    }
    vary = response.headers.get('vary') || '';
  } catch (e) {}
  if (/no-store|no-cache|private/i.test(cacheControl)) return false;
  if (setCookie) return false;
  if (/(^|,)\s*\*\s*(,|$)/.test(vary)) return false;
  return true;
}
function imageResponseStorable(response, url) {
  if (!responseStorable(response) || response.redirected) return false;
  try {
    var finalUrl = new URL(response.url || url.href);
    if (finalUrl.origin !== url.origin || finalUrl.pathname !== url.pathname) return false;
  } catch (e) { return false; }
  var contentType = '';
  try { contentType = response.headers.get('content-type') || ''; } catch (e) {}
  return /^image\//i.test(contentType);
}
// 정적 파일도 이미지와 같은 기준으로 저장한다. 넘겨받지 않은
// (redirect 아님) 같은 출처·같은 경로의 응답만 원래 경로 키로 남기고,
// 파일 종류와 응답 종류가 맞는지도 본다. 다른 주소에서 온 HTML이
// 공개 페이지 키로 저장되면 오프라인·서버 오류 때 씬업 주소에서
// 그 내용이 그대로 열리고, HTML이 스크립트 키로 남으면 다음 방문의
// 화면이 깨진다. 종류를 알 수 없으면 저장만 건너뛰고 응답은 쓴다.
function staticResponseStorable(response, url) {
  if (!responseStorable(response) || response.redirected) return false;
  try {
    var finalUrl = new URL(response.url || url.href);
    if (finalUrl.origin !== url.origin || finalUrl.pathname !== url.pathname) return false;
  } catch (e) { return false; }
  var contentType = '';
  try { contentType = response.headers.get('content-type') || ''; } catch (e) {}
  if (/\.(?:png|jpe?g|webp|gif|svg|ico)$/i.test(url.pathname)) return /^image\//i.test(contentType);
  if (/\.js$/i.test(url.pathname)) return /(?:java|ecma)script/i.test(contentType);
  if (/\.css$/i.test(url.pathname)) return /^text\/css\b/i.test(contentType);
  if (/\.webmanifest$/i.test(url.pathname)) {
    return /^(?:application\/(?:manifest\+)?json|text\/json)\b/i.test(contentType);
  }
  return /^text\/html\b/i.test(contentType);
}

function delay(ms) {
  return new Promise(function (resolve) { setTimeout(resolve, ms); });
}

// 한 번의 일시적 실패(배포 중 연결 끊김 등)로 오프라인 화면을 띄우지 않게
// 네트워크 실패와 게이트웨이 오류(502/503/504)만 잠깐 쉬고 재시도한다.
// 404 같은 확정 응답은 재시도하지 않는다.
function fetchWithRetry(request, attemptsLeft) {
  return fetchFresh(request).then(function (response) {
    if (attemptsLeft > 1 && response && response.status >= 502 && response.status <= 504) {
      return delay(600).then(function () { return fetchWithRetry(request, attemptsLeft - 1); });
    }
    return response;
  }).catch(function (error) {
    if (attemptsLeft > 1) {
      return delay(600).then(function () { return fetchWithRetry(request, attemptsLeft - 1); });
    }
    throw error;
  });
}

self.addEventListener('fetch', function (event) {
  var request = event.request;
  if (request.method !== 'GET') return;

  var url;
  try { url = new URL(request.url); } catch (e) { return; }
  // Supabase 등 외부 출처(회원 데이터 포함)는 브라우저 기본 동작 그대로
  if (url.origin !== self.location.origin) return;

  // 서버 API(/api/) 응답은 캐시도, 오프라인 폴백도 하지 않는다.
  // 배우 SEO API처럼 쿼리로 대상이 갈리는 응답을 경로만으로 캐시하면
  // 다른 사람의 페이지가 오프라인에서 열릴 수 있다.
  if (url.pathname.indexOf('/api/') === 0) return;

  // 오프라인 페이지의 연결 확인용 probe는 서비스워커를 거치지 않게 한다.
  // (캐시된 응답이 200으로 돌아와 온라인으로 오인하는 것을 방지)
  if (url.searchParams.has('sceneup-probe')) return;

  // 인증 복귀 주소(?code=, 토큰 등)는 캐시에 남기지 않는다.
  if (/[?&#](code|access_token|refresh_token|token_hash|error_code|provider_token|provider_refresh_token|confirmation_token|recovery_token|email_change_token|invite_token|error|error_description)=/.test(url.search + url.hash)) return;
  if (/[?&#]type=(signup|email_change|recovery|magiclink|invite|email)(&|#|$)/.test(url.search + url.hash)) return;

  var isImage = request.destination === 'image' || /\.(?:png|jpe?g|webp|gif|svg|ico)$/i.test(url.pathname);

  if (isImage) {
    // 공개 자산(/assets/·파비콘)만 캐시하고, 캐시 키는 쿼리를 뗀 경로만 쓴다.
    // 쿼리에 개인 입력·토큰성 값이 섞여도 Cache Storage에 주소 원문이 남지 않고,
    // 그 밖의 같은 출처 이미지는 캐시에 남기지 않는다.
    var cacheableImage = url.pathname.indexOf('/assets/') === 0 || url.pathname === '/favicon.ico';
    if (!cacheableImage) return;
    var imageKey = url.pathname;
    // 이미지: 캐시 먼저 보여주고 뒤에서 갱신 (포스터·배우 사진이 많아 체감 속도용)
    event.respondWith(
      caches.open(CACHE).then(function (cache) {
        return cache.match(imageKey).then(function (cached) {
          var network = fetch(request).then(function (response) {
            if (imageResponseStorable(response, url)) cache.put(imageKey, response.clone());
            return response;
          }).catch(function () { return cached || Response.error(); });
          return cached || network;
        });
      })
    );
    return;
  }

  var isNavigate = request.mode === 'navigate';
  // 캐시 우회용 파라미터가 붙은 주소는 캐시에 따로 쌓지 않는다.
  var bypassCacheStore = url.searchParams.has('cb') || url.searchParams.has('refresh');
  // 개인·계정 페이지 껍데기는 캐시에 남기지 않는다(같은 기기 다음 사용자에게
  // 오프라인 폴백으로라도 이전 화면이 열리지 않게).
  var isPrivatePage = /^\/(?:admin|mypage|edit-account|edit-profile|producer|audition|register|upload|community|contact)\.html$/.test(url.pathname);
  // 캐시에 남길 수 있는 것은 공개 정적 파일뿐이다. 그 밖의 같은 출처
  // 응답(스키마·문서·향후 엔드포인트 등)은 네트워크 응답을 그대로 쓰고
  // Cache Storage에는 남기지 않는다.
  // 공개 페이지 이름만 허용 목록으로 적습니다. 패턴으로 열어 두면
  // 나중에 생기는 개인 화면이 목록에 추가되기 전까지 캐시에 남습니다.
  var isCacheableStatic = url.pathname === '/'
    || /^\/(?:index|genres|actors|about|privacy|404|offline)\.html$/.test(url.pathname)
    || /^\/actors\/[a-z0-9-]+\.html$/.test(url.pathname)
    || /^\/(?:js|css)\/[a-z0-9._-]+$/i.test(url.pathname)
    || url.pathname === '/manifest.webmanifest';
  // 모든 요청은 쿼리(검색어 등 개인 입력이 섞일 수 있음)를 떼고 경로만
  // 캐시 키로 쓴다. 주소 원문이 Cache Storage에 남지 않게 하기 위함이다.
  // 온라인에서는 항상 네트워크 최신 응답이 먼저이므로, 쿼리 변형이
  // 오프라인 폴백에서 같은 경로 항목을 공유해도 최신성은 해치지 않는다.
  var cacheKey = url.pathname;

  function cachedFallback() {
    if (isPrivatePage || !isCacheableStatic) return Promise.resolve(null);
    // ?cb= 같은 파라미터 차이로 캐시를 놓치지 않게 한다.
    return caches.match(cacheKey, { ignoreSearch: true });
  }

  // HTML/JS/CSS/기타: HTTP 캐시 우회 network-first.
  event.respondWith(
    fetchWithRetry(request, isNavigate ? 3 : 2).then(function (response) {
      if (response && response.ok) {
        // 서버가 no-store/private라고 한 응답은 서비스워커도 저장하지 않고,
        // 다른 주소로 넘겨받아 왔거나 종류가 다른 응답도 원래 경로 키로
        // 남기지 않는다(캐시 오염 방지).
        if (!bypassCacheStore && !isPrivatePage && isCacheableStatic
            && staticResponseStorable(response, url)) {
          var copy = response.clone();
          caches.open(CACHE).then(function (cache) { cache.put(cacheKey, copy); });
        }
        return response;
      }
      // 서버가 응답했다는 것은 온라인이라는 뜻이다. 배포 중 일시 오류면
      // 캐시된 같은 페이지를 보여주되, 캐시가 없으면 실제 응답을 그대로
      // 돌려준다. 온라인인데 "인터넷 연결이 없어요"를 띄우지 않는다.
      return cachedFallback().then(function (cached) {
        return cached || response;
      });
    }).catch(function () {
      // 재시도까지 모두 네트워크 실패한 경우에만 오프라인으로 본다.
      return cachedFallback().then(function (cached) {
        if (cached) return cached;
        if (isNavigate) return caches.match(OFFLINE_URL);
        return Response.error();
      });
    })
  );
});
