// 배우 SEO 페이지용 데이터 로더.
// 배포된 js/data.js를 그대로 읽어 배우 목록을 꺼내므로, 배우가 추가되면
// 별도 재생성 없이 프로필 페이지와 사이트맵에 자동으로 반영됩니다.
//
// 보안(2026-12-15): 예전에는 요청 Host 헤더를 그대로 믿고 그 주소에서
// data.js를 받아 vm으로 실행했습니다. Host를 조작하면 공격자 서버의
// 코드를 서버에서 실행시키고(원격 코드 실행) 캐시까지 오염시킬 수 있어,
// ① 허용된 호스트에서만 받고 ② 코드는 실행하지 않고 JSON으로만 파싱하며
// ③ 배우 id·이미지 경로 형식을 검증한 뒤 사용합니다.

let cache = { at: 0, actors: null, promise: null };
const CACHE_MS = 60 * 60 * 1000; // 1시간
const MAX_BYTES = 32 * 1024 * 1024; // data.js가 비정상적으로 커지면 거부

// Host 헤더는 공격자가 조작할 수 있으므로 허용 목록에 있는 경우에만 씁니다.
// 그 외(미리보기 주소 포함)는 운영 도메인 데이터를 사용합니다.
function originFor(host) {
  const h = String(host || '').toLowerCase();
  if (h === 'sceneup.kro.kr') return 'https://sceneup.kro.kr';
  if (/^(localhost|127\.0\.0\.1)(:\d{1,5})?$/.test(h)) return `http://${h}`;
  return 'https://sceneup.kro.kr';
}

// data.js는 `window.SCENEUP_DATA = { ...JSON... };` 형태입니다.
// 실행하지 않고 JSON 부분만 떼어 파싱합니다.
function parseActors(code) {
  const start = code.indexOf('{');
  const end = code.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('data.js shape unexpected');
  const data = JSON.parse(code.slice(start, end + 1));
  const actors = data?.actors;
  if (!Array.isArray(actors) || !actors.length) throw new Error('actors not found in data.js');
  return actors.filter(a => a && typeof a === 'object'
    && /^[a-z0-9-]+$/.test(String(a.id || ''))
    && typeof a.name === 'string' && a.name.length <= 100)
    .map(a => ({
      ...a,
      // 이미지 경로는 사이트 안 assets/ 파일만 허용합니다(외부 주소·경로 탈출 차단).
      image: /^assets\/[A-Za-z0-9._/-]+$/.test(String(a.image || ''))
        && !String(a.image).includes('..') ? a.image : '',
    }));
}

async function loadActors(host) {
  const now = Date.now();
  if (cache.actors && now - cache.at < CACHE_MS) return cache.actors;
  if (cache.promise) return cache.promise;
  cache.promise = (async () => {
    // 응답이 늦거나 끝없이 이어지면 함수 실행이 매달리므로 시간 제한을 둡니다.
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    let code;
    try {
      const res = await fetch(`${originFor(host)}/js/data.js`, {
        headers: { 'user-agent': 'sceneup-seo/1.0' },
        redirect: 'manual', // 다른 주소로 넘겨받지 않습니다.
        signal: controller.signal,
      });
      if (!res.ok) throw new Error(`data.js fetch failed: ${res.status}`);
      // 본문을 다 받기 전에 선언된 크기로 먼저 거르고, 받는 중에도 상한을 넘으면 끊습니다.
      const declared = Number(res.headers.get('content-length') || 0);
      if (declared > MAX_BYTES) throw new Error('data.js too large');
      if (res.body && typeof res.body.getReader === 'function') {
        const reader = res.body.getReader();
        const chunks = [];
        let total = 0;
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          total += value.byteLength;
          if (total > MAX_BYTES) { await reader.cancel().catch(() => {}); throw new Error('data.js too large'); }
          chunks.push(value);
        }
        code = Buffer.concat(chunks).toString('utf8');
      } else {
        code = await res.text();
        if (code.length > MAX_BYTES) throw new Error('data.js too large');
      }
    } finally {
      clearTimeout(timer);
    }
    const actors = parseActors(code);
    if (!actors.length) throw new Error('no valid actors in data.js');
    cache = { at: Date.now(), actors, promise: null };
    return actors;
  })();
  try {
    return await cache.promise;
  } catch (err) {
    cache.promise = null;
    if (cache.actors) return cache.actors; // 실패하면 이전 캐시라도 사용
    throw err;
  }
}

const esc = value => String(value ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

module.exports = { loadActors, esc };
