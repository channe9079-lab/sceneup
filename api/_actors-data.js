// 배우 SEO 페이지용 데이터 로더.
// 배포된 js/data.js를 그대로 읽어 배우 목록을 꺼내므로, 배우가 추가되면
// 별도 재생성 없이 프로필 페이지와 사이트맵에 자동으로 반영됩니다.
const vm = require('vm');

let cache = { at: 0, actors: null, promise: null };
const CACHE_MS = 60 * 60 * 1000; // 1시간

async function loadActors(host) {
  const now = Date.now();
  if (cache.actors && now - cache.at < CACHE_MS) return cache.actors;
  if (cache.promise) return cache.promise;
  cache.promise = (async () => {
    const origin = host && /^[a-z0-9.-]+(?::\d+)?$/i.test(host)
      ? `${host.startsWith('127.') || host.startsWith('localhost') ? 'http' : 'https'}://${host}`
      : 'https://sceneup.kro.kr';
    const res = await fetch(`${origin}/js/data.js`, {
      headers: { 'user-agent': 'sceneup-seo/1.0' },
    });
    if (!res.ok) throw new Error(`data.js fetch failed: ${res.status}`);
    const code = await res.text();
    const sandbox = { window: {} };
    vm.runInNewContext(code, sandbox, { timeout: 5000 });
    const actors = sandbox.window.SCENEUP_DATA?.actors;
    if (!Array.isArray(actors) || !actors.length) throw new Error('actors not found in data.js');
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
