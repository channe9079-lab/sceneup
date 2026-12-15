// 배우 프로필 사이트맵: /sitemap-actors.xml
// 배포된 js/data.js 기준으로 배우 전원의 프로필 주소를 나열합니다.
// 배우가 추가되면 자동으로 늘어납니다. 구글·네이버 양쪽에서 읽습니다.
const { loadActors, esc } = require('./_actors-data');

module.exports = async (req, res) => {
  if (req.method && req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('allow', 'GET, HEAD');
    res.setHeader('cache-control', 'no-store');
    return res.status(405).send('method not allowed');
  }
  try {
    const actors = await loadActors(req.headers.host);
    const today = new Date().toISOString().slice(0, 10);
    const urls = actors
      .filter(a => /^[a-z0-9-]+$/.test(a.id))
      .map(a => {
        const img = /^assets\/[A-Za-z0-9._/-]+$/.test(String(a.image || '')) && !String(a.image).includes('..')
          ? `\n    <image:image>\n      <image:loc>https://sceneup.kro.kr/${esc(String(a.image).replace(/^\//, ''))}</image:loc>\n      <image:title>${esc(a.name)} 배우 프로필 사진</image:title>\n    </image:image>`
          : '';
        return `  <url>\n    <loc>https://sceneup.kro.kr/actors/${esc(a.id)}.html</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>0.7</priority>${img}\n  </url>`;
      })
      .join('\n');
    res.setHeader('content-type', 'application/xml; charset=utf-8');
    res.setHeader('cache-control', 'public, s-maxage=3600, stale-while-revalidate=86400');
    return res.status(200).send(
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${urls}\n</urlset>\n`);
  } catch (err) {
    res.setHeader('cache-control', 'no-store');
    return res.status(502).send('sitemap temporarily unavailable');
  }
};
