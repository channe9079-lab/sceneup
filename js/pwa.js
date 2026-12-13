/* 씬업 PWA 등록 (플레이스토어 TWA / 홈 화면 설치용)
 * app.js와 분리해 둔 파일입니다. 회원·데이터는 기존 Supabase 서버를 그대로 쓰므로
 * 웹과 앱에서 계정·기록이 동일하게 유지됩니다.
 */
(function () {
  'use strict';
  // 오프라인 페이지 재시도 버튼 (인라인 onclick 대신 CSP script-src 'self' 유지)
  var retry = document.getElementById('offlineRetry');
  if (retry) retry.addEventListener('click', function () { location.reload(); });
  if (!('serviceWorker' in navigator)) return;
  // HTTPS(또는 localhost)에서만 등록됩니다. HTTP에서는 조용히 건너뜁니다.
  window.addEventListener('load', function () {
    navigator.serviceWorker.register('/service-worker.js', { scope: '/' }).catch(function () {
      /* 등록 실패해도 사이트 이용에는 영향 없음 */
    });
  });
})();
