/* 씬업 인증 주소 정리 (app.js가 없는 화면 전용)
 * 404·오프라인·배우 SEO 페이지처럼 app.js를 거치지 않는 화면에서는
 * 인증 링크로 돌아온 주소의 토큰·오류 단서가 주소창과 방문 기록에
 * 그대로 남았습니다. 이 화면들은 인증을 처리하지 않으므로, 읽자마자
 * 쿼리·해시 양쪽에서 인증 키만 지우고 일반 파라미터·일반 해시는
 * 그대로 둡니다. (app.js 화면은 세션 처리가 끝난 뒤 scrubAuthUrl이
 * 같은 기준으로 지우므로 이 파일을 불러오지 않습니다.)
 */
(function () {
  'use strict';
  try {
    var AUTH_KEYS = ['code', 'token_hash', 'access_token', 'refresh_token',
      'provider_token', 'provider_refresh_token', 'error_code',
      'confirmation_token', 'recovery_token', 'email_change_token',
      'invite_token'];
    var AUTH_META_KEYS = ['type', 'expires_at', 'expires_in', 'token_type',
      'error', 'error_description'];
    // type=email은 이메일 확인 링크(token_hash와 함께 오는 형태)입니다.
    var AUTH_TYPES = /^(?:signup|email_change|recovery|magiclink|invite|email)$/;
    var params = new URLSearchParams(location.search);
    var hashBody = (location.hash || '').replace(/^#/, '');
    var hashParams = hashBody.indexOf('=') >= 0
      ? new URLSearchParams(hashBody) : null;
    var hasAuth = function (p) {
      return !!p && (AUTH_KEYS.some(function (k) { return p.has(k); })
        || p.has('error') || p.has('error_description')
        || AUTH_TYPES.test(p.get('type') || ''));
    };
    var hasAuthSearch = hasAuth(params);
    var hasAuthHash = hasAuth(hashParams);
    if (!hasAuthSearch && !hasAuthHash) return;
    if (hasAuthSearch) {
      AUTH_KEYS.concat(AUTH_META_KEYS).forEach(function (k) { params.delete(k); });
    }
    var nextHash = location.hash || '';
    if (hasAuthHash) {
      AUTH_KEYS.concat(AUTH_META_KEYS).forEach(function (k) { hashParams.delete(k); });
      var rest = hashParams.toString();
      nextHash = rest ? '#' + rest : '';
    }
    var qs = params.toString();
    history.replaceState(null, '',
      location.pathname + (qs ? '?' + qs : '') + nextHash);
  } catch (e) { /* 주소 정리에 실패해도 화면 이용에는 영향 없음 */ }
})();
