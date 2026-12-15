// 배우 프로필 SEO 페이지: /actors/<배우id>.html
// 구글·네이버 검색에 배우 한 명 한 명이 각각 노출되도록 서버에서 완성된
// HTML(제목·설명·구조화 데이터·대표작)을 만들어 보냅니다.
const { loadActors, esc } = require('./_actors-data');

const ORIGIN = 'https://sceneup.kro.kr';

function worksOf(actor) {
  return (actor.works || []).map(w => Array.isArray(w)
    ? { year: w[0], title: w[1], part: w[2] }
    : { year: w.year, title: w.title, part: w.part })
    .filter(w => w.title);
}

function relatedActors(actor, actors) {
  const myTitles = new Set(worksOf(actor).map(w => w.title));
  if (!myTitles.size) return [];
  const scored = [];
  for (const other of actors) {
    if (other.id === actor.id) continue;
    let score = 0;
    for (const w of worksOf(other)) if (myTitles.has(w.title)) score++;
    if (score) scored.push({ other, score });
  }
  return scored.sort((a, b) => b.score - a.score).slice(0, 8).map(x => x.other);
}

function renderActor(actor, actors) {
  const works = worksOf(actor);
  const workTitles = works.map(w => w.title);
  const canonical = `${ORIGIN}/actors/${actor.id}.html`;
  const image = actor.image ? `${ORIGIN}/${String(actor.image).replace(/^\//, '')}` : `${ORIGIN}/assets/og-sceneup.jpg`;
  const title = `${actor.name} 프로필 · 대표작·소속사·출생 | 씬업 scene up`;
  const descBase = actor.desc || `${actor.name} 배우의 프로필과 대표작을 씬업에서 만나보세요.`;
  const description = descBase.length > 150 ? descBase.slice(0, 147) + '…' : descBase;
  const keywords = [actor.name, `${actor.name} 배우`, `${actor.name} 프로필`, actor.role,
    ...workTitles.slice(0, 6), '씬업', 'scene up'].filter(Boolean).join(',');
  const birthYear = String(actor.birth || '').match(/(19|20)\d{2}/)?.[0];
  const rows = [
    ['배우 구분', actor.actorType === 'student' ? '대학생 배우' : actor.actorType === 'rookie' ? '신인 배우' : ''],
    ['학교', actor.school], ['학과', actor.department], ['학년', actor.grade],
    ['출생', actor.birth], ['소속사', actor.agency], ['데뷔', actor.debut],
    ['학력', actor.education], ['신체', actor.body], ['직업', actor.role],
  ].filter(([, v]) => v);
  const related = relatedActors(actor, actors);
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Person',
    name: actor.name,
    url: canonical,
    image,
    description: descBase,
    jobTitle: actor.role || '배우',
    ...(birthYear ? { birthDate: birthYear } : {}),
    ...(actor.agency ? { affiliation: { '@type': 'Organization', name: actor.agency } } : {}),
    ...(workTitles.length ? {
      performerIn: workTitles.slice(0, 10).map(t => ({ '@type': 'CreativeWork', name: t })),
    } : {}),
  };
  // 검색에서 자주 묻는 질문 형태로도 노출되도록 FAQ 구조화 데이터를 함께 넣습니다.
  const faqs = [
    actor.agency && [`${actor.name} 배우 소속사는 어디인가요?`, `${actor.name} 배우의 소속사는 ${actor.agency}입니다.`],
    actor.birth && [`${actor.name} 배우는 언제 태어났나요?`, `${actor.name} 배우는 ${actor.birth}에 태어났습니다.`],
    workTitles.length && [`${actor.name} 배우 대표작은 무엇인가요?`,
      `${actor.name} 배우의 대표작으로는 ${workTitles.slice(0, 5).join(', ')} 등이 있습니다.`],
    actor.debut && [`${actor.name} 배우는 언제 데뷔했나요?`, `${actor.name} 배우는 ${actor.debut}로 데뷔했습니다.`],
    actor.school && [`${actor.name} 배우는 어느 학교에 다니나요?`,
      `${actor.name} 배우는 ${actor.school}${actor.department ? ' ' + actor.department : ''} 소속입니다.`],
  ].filter(Boolean);
  const faqLd = faqs.length ? {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map(([q, a]) => ({
      '@type': 'Question', name: q,
      acceptedAnswer: { '@type': 'Answer', text: a },
    })),
  } : null;
  const breadcrumbLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: '씬업 scene up', item: ORIGIN + '/' },
      { '@type': 'ListItem', position: 2, name: '배우', item: ORIGIN + '/actors.html' },
      { '@type': 'ListItem', position: 3, name: actor.name, item: canonical },
    ],
  };
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta name="keywords" content="${esc(keywords)}">
<meta name="robots" content="index,follow">
<meta name="author" content="scene up">
<link rel="canonical" href="${canonical}">
<meta property="og:type" content="profile">
<meta property="og:site_name" content="씬업 scene up">
<meta property="og:locale" content="ko_KR">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${canonical}">
<meta property="og:image" content="${esc(image)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${esc(image)}">
<link rel="icon" href="/favicon.ico" sizes="any">
<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026')}</script>
<script type="application/ld+json">${JSON.stringify(breadcrumbLd).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026')}</script>
${faqLd ? `<script type="application/ld+json">${JSON.stringify(faqLd).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026')}</script>` : ''}
<style>
  *{box-sizing:border-box} body{margin:0;background:#0b0b12;color:#f5f5f7;
    font-family:-apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Malgun Gothic",sans-serif}
  a{color:inherit;text-decoration:none}
  header{display:flex;align-items:center;gap:28px;padding:16px clamp(20px,4vw,44px);
    border-bottom:1px solid rgba(255,255,255,.08)}
  .logo{font-size:19px;font-weight:700;letter-spacing:-.02em}
  .logo span{color:#d8b4fe}
  nav{display:flex;gap:22px;font-size:13.5px;color:rgba(245,245,247,.82)}
  nav a:hover{color:#fff}
  main{width:min(880px,calc(100% - 40px));margin:0 auto;padding:44px 0 72px}
  .eyebrow{color:#d8b4fe;font-size:13px;font-weight:600;letter-spacing:.08em;margin:0 0 8px}
  h1{font-size:clamp(34px,6vw,52px);margin:0 0 6px;letter-spacing:-.03em}
  .role{color:rgba(245,245,247,.72);margin:0 0 28px}
  .card{display:grid;grid-template-columns:300px 1fr;gap:32px;align-items:start}
  .photo{width:100%;aspect-ratio:3/4;object-fit:cover;object-position:center 8%;
    border-radius:22px;background:#17171f}
  .desc{line-height:1.75;color:rgba(245,245,247,.9);margin:0 0 24px}
  dl{display:grid;grid-template-columns:84px 1fr;gap:10px 16px;margin:0 0 28px;font-size:14.5px}
  dt{color:rgba(245,245,247,.55)} dd{margin:0}
  .actions{display:flex;gap:10px;flex-wrap:wrap}
  .btn{display:inline-flex;align-items:center;min-height:44px;padding:0 20px;border-radius:999px;
    font-weight:700;font-size:14.5px;background:rgba(255,255,255,.08)}
  .btn-primary{background:linear-gradient(135deg,#bf5af2,#7d3ff2);color:#fff}
  h2{font-size:22px;margin:48px 0 16px;letter-spacing:-.02em}
  .works{list-style:none;margin:0;padding:0;display:grid;gap:8px}
  .works li{display:flex;gap:14px;padding:13px 16px;border-radius:14px;background:rgba(255,255,255,.045);
    font-size:14.5px;align-items:baseline}
  .works .year{color:#d8b4fe;font-weight:700;flex:none}
  .works .part{color:rgba(245,245,247,.6)}
  .related{display:flex;flex-wrap:wrap;gap:8px}
  .related a{padding:9px 15px;border-radius:999px;background:rgba(255,255,255,.07);font-size:14px}
  .related a:hover{background:rgba(191,90,242,.3)}
  .faqs{display:grid;gap:10px}
  .faq{padding:16px 18px;border-radius:16px;background:rgba(255,255,255,.045)}
  .faq h3{margin:0 0 6px;font-size:15.5px}
  .faq p{margin:0;color:rgba(245,245,247,.78);line-height:1.65;font-size:14.5px}
  footer{border-top:1px solid rgba(255,255,255,.08);padding:26px clamp(20px,4vw,44px);
    color:rgba(245,245,247,.5);font-size:13px;display:flex;gap:18px;flex-wrap:wrap}
  @media(max-width:640px){.card{grid-template-columns:1fr}.photo{max-width:320px}nav{gap:14px}}
</style>
</head>
<body>
<header>
  <a class="logo" href="/">scene <span>up</span></a>
  <nav>
    <a href="/genres.html">Genres</a>
    <a href="/actors.html">Actors</a>
    <a href="/community.html">Community</a>
    <a href="/about.html">About</a>
  </nav>
</header>
<main>
  <p class="eyebrow">Actor Profile</p>
  <h1>${esc(actor.name)}</h1>
  <p class="role">${esc(actor.role || '배우')}</p>
  <div class="card">
    <img class="photo" referrerpolicy="no-referrer" src="${esc(image)}" alt="${esc(actor.name)} 배우 프로필 사진" width="600" height="800">
    <div>
      <p class="desc">${esc(descBase)}</p>
      ${rows.length ? `<dl>${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>` : ''}
      <div class="actions">
        <a class="btn btn-primary" href="/actors.html#actor=${encodeURIComponent(actor.id)}">씬업에서 ${esc(actor.name)} 배우 보기</a>
        <a class="btn" href="/actors.html">전체 배우 보기</a>
      </div>
    </div>
  </div>
  ${works.length ? `<h2>${esc(actor.name)} 대표 작품</h2>
  <ul class="works">${works.map(w => `<li><span class="year">${esc(w.year || '')}</span><span>${esc(w.title)}${w.part ? ` <span class="part">· ${esc(w.part)} 역</span>` : ''}</span></li>`).join('')}</ul>` : ''}
  ${faqs.length ? `<h2>${esc(actor.name)} 배우 자주 묻는 질문</h2>
  <div class="faqs">${faqs.map(([q, a]) => `<div class="faq"><h3>${esc(q)}</h3><p>${esc(a)}</p></div>`).join('')}</div>` : ''}
  ${related.length ? `<h2>함께 출연한 배우</h2>
  <div class="related">${related.map(r => `<a href="/actors/${r.id}.html">${esc(r.name)}</a>`).join('')}</div>` : ''}
</main>
<footer>
  <span>씬업 scene up · 배우와 제작사와 관객을 잇다</span>
  <a href="/">홈</a><a href="/genres.html">작품</a><a href="/actors.html">배우</a>
</footer>
</body>
</html>`;
}

module.exports = async (req, res) => {
  if (req.method && req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('allow', 'GET, HEAD');
    res.setHeader('cache-control', 'no-store');
    return res.status(405).send('method not allowed');
  }
  const id = String(req.query?.id || '');
  if (!/^[a-z0-9-]+$/.test(id)) {
    res.status(404).setHeader('content-type', 'text/html; charset=utf-8');
    return res.send('<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="robots" content="noindex"><title>배우를 찾을 수 없어요 | 씬업</title></head><body><p>배우를 찾을 수 없어요. <a href="/actors.html">전체 배우 보기</a></p></body></html>');
  }
  try {
    const actors = await loadActors(req.headers.host);
    const actor = actors.find(a => a.id === id);
    if (!actor) {
      res.status(404).setHeader('content-type', 'text/html; charset=utf-8');
      res.setHeader('x-robots-tag', 'noindex');
      return res.send('<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="robots" content="noindex"><title>배우를 찾을 수 없어요 | 씬업</title></head><body><p>배우를 찾을 수 없어요. <a href="/actors.html">전체 배우 보기</a></p></body></html>');
    }
    res.setHeader('content-type', 'text/html; charset=utf-8');
    res.setHeader('cache-control', 'public, s-maxage=86400, stale-while-revalidate=604800');
    return res.status(200).send(renderActor(actor, actors));
  } catch (err) {
    res.setHeader('cache-control', 'no-store');
    return res.status(502).send('일시적인 오류가 발생했어요. 잠시 후 다시 시도해주세요.');
  }
};
