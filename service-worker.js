/* 씬업 service worker
 * 목적: PWA 설치 요건 충족 + 오프라인 최소 대응.
 * 원칙: 사이트가 자주 갱신되므로 HTML/JS/CSS는 HTTP 캐시까지 우회해
 *       (cache:'no-store') 항상 최신을 먼저 받는다. 새로고침하면 최신
 *       HTML/JS/CSS 조합을 확실히 가져오고, 옛 캐시는 오프라인 폴백으로만 쓴다.
 *       회원·개인 데이터(Supabase 등 외부 출처, POST)는 절대 캐시하지 않는다.
 */
'use strict';

// 캐시 이름이 바뀌면 activate에서 옛 캐시를 전부 지운다.
var CACHE = 'sceneup-v3';
var OFFLINE_URL = '/offline.html';
var PRECACHE = [OFFLINE_URL, '/manifest.webmanifest', '/assets/icon-192.png', '/assets/icon-512.png'];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE)
      .then(function (cache) {
        // 일부 파일이 아직 배포 전이어도 설치 전체가 실패하지 않게 개별 캐시.
        // HTTP 캐시에 남은 옛 파일이 아니라 최신 파일을 받는다.
        return Promise.all(PRECACHE.map(function (url) {
          return fetch(url, { cache: 'no-store' })
            .then(function (response) {
              if (response && response.ok) return cache.put(url, response);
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
// cache:'no-store'를 모르는 옛 브라우저에서는 일반 fetch로 폴백한다.
function fetchFresh(request) {
  try {
    return fetch(request, { cache: 'no-store' });
  } catch (e) {
    return fetch(request);
  }
}

self.addEventListener('fetch', function (event) {
  var request = event.request;
  if (request.method !== 'GET') return;

  var url;
  try { url = new URL(request.url); } catch (e) { return; }
  // Supabase 등 외부 출처(회원 데이터 포함)는 브라우저 기본 동작 그대로
  if (url.origin !== self.location.origin) return;

  // 인증 복귀 주소(?code=, 토큰 등)는 캐시에 남기지 않는다.
  if (/[?&#](code|access_token|refresh_token|token_hash|error_code)=/.test(url.search + url.hash)) return;

  var isImage = request.destination === 'image' || /\.(?:png|jpe?g|webp|gif|svg|ico)$/i.test(url.pathname);

  if (isImage) {
    // 이미지: 캐시 먼저 보여주고 뒤에서 갱신 (포스터·배우 사진이 많아 체감 속도용)
    event.respondWith(
      caches.open(CACHE).then(function (cache) {
        return cache.match(request).then(function (cached) {
          var network = fetch(request).then(function (response) {
            if (response && response.ok) cache.put(request, response.clone());
            return response;
          }).catch(function () { return cached; });
          return cached || network;
        });
      })
    );
    return;
  }

  // HTML/JS/CSS/기타: HTTP 캐시 우회 network-first.
  // 네트워크가 실패하거나 배포 중 404/5xx면 캐시로 폴백하고,
  // 그래도 없으면 오프라인 페이지를 보여준다.
  event.respondWith(
    fetchFresh(request).then(function (response) {
      if (response && response.ok) {
        var copy = response.clone();
        caches.open(CACHE).then(function (cache) { cache.put(request, copy); });
        return response;
      }
      return caches.match(request).then(function (cached) {
        if (cached) return cached;
        if (request.mode === 'navigate') {
          return caches.match(OFFLINE_URL).then(function (offline) {
            return offline || response;
          });
        }
        return response;
      });
    }).catch(function () {
      return caches.match(request).then(function (cached) {
        if (cached) return cached;
        if (request.mode === 'navigate') return caches.match(OFFLINE_URL);
        return Response.error();
      });
    })
  );
});
