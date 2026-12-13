/* 씬업 service worker
 * 목적: PWA 설치 요건 충족 + 오프라인 최소 대응.
 * 원칙: 사이트가 자주 갱신되므로 HTML/JS/CSS는 network-first로 항상 최신을 먼저 받는다.
 *       회원·개인 데이터(Supabase 등 외부 출처, POST)는 절대 캐시하지 않는다.
 */
'use strict';

var CACHE = 'sceneup-v2';
var OFFLINE_URL = '/offline.html';
var PRECACHE = [OFFLINE_URL, '/manifest.webmanifest', '/assets/icon-192.png', '/assets/icon-512.png'];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE)
      .then(function (cache) {
        // 일부 파일이 아직 배포 전이어도 설치 전체가 실패하지 않게 개별 캐시
        return Promise.all(PRECACHE.map(function (url) {
          return cache.add(url).catch(function () {});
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

  // HTML/JS/CSS/기타: network-first, 실패 시 캐시, 그래도 없으면 오프라인 페이지
  event.respondWith(
    fetch(request).then(function (response) {
      if (response && response.ok) {
        var copy = response.clone();
        caches.open(CACHE).then(function (cache) { cache.put(request, copy); });
      }
      return response;
    }).catch(function () {
      return caches.match(request).then(function (cached) {
        if (cached) return cached;
        if (request.mode === 'navigate') return caches.match(OFFLINE_URL);
        return Response.error();
      });
    })
  );
});
