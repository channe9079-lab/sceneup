(() => {
  const DATA = window.SCENEUP_DATA;
  const page = document.body.dataset.page || 'home';
  const $ = (s, r=document) => r.querySelector(s);
  const $$ = (s, r=document) => [...r.querySelectorAll(s)];
  const money = n => n ? `${Number(n).toLocaleString('ko-KR')}원` : '';
  const genreById = id => DATA.genres.find(g => g.id === id) || DATA.genres[0];
  const showById = id => DATA.shows.find(s => s.id === id);
  const MOVIES = (DATA.movies || []).map(m => ({ ...m, type: '영화', isMovie: true,
    venue: `${m.status} · ${m.genreLabel || genreById(m.genre).name}`,
    date: `${m.releaseDate} 개봉`, ticketUrl: m.linkUrl || '' }));
  const workById = id => showById(id) || MOVIES.find(m => m.id === id);
  const actorById = id => DATA.actors.find(a => a.id === id);
  const storage = {
    get(key, fallback) { try { const v = localStorage.getItem(`sceneup:${key}`); return v ? JSON.parse(v) : fallback; } catch { return fallback; } },
    set(key, value) { try { localStorage.setItem(`sceneup:${key}`, JSON.stringify(value)); } catch {} },
    remove(key) { try { localStorage.removeItem(`sceneup:${key}`); } catch {} }
  };
  const getUser = () => storage.get('user', null) || (() => { try { return JSON.parse(sessionStorage.getItem('sceneup:user')); } catch { return null; } })();
  const favorites = () => storage.get('favorites', []).filter(id => workById(id));
  const favoriteActors = () => storage.get('favoriteActors', []).filter(id => actorById(id));
  const reservations = () => storage.get('reservations', []);
  const reviews = () => storage.get('reviews', []);

  function toast(message) {
    let el = $('.toast');
    if (!el) { el = document.createElement('div'); el.className='toast'; document.body.appendChild(el); }
    el.textContent = message; el.classList.add('show');
    clearTimeout(el._timer); el._timer = setTimeout(() => el.classList.remove('show'), 2600);
  }
  function posterInner(show) {
    if (show.poster) return `<img src="${show.poster}" alt="${show.title} 포스터" loading="lazy">`;
    return `<span class="poster-fallback"><span class="poster-type">${show.type} · ${genreById(show.genre).name}</span>
      <span class="poster-motif">${show.motif || '✦'}</span>
      <span><span class="poster-title">${show.title}</span><span class="poster-sub">${show.subtitle || ''}</span></span></span>`;
  }
  function posterStyle(show) {
    const p = show.palette || ['#1c1430','#4c1d95','#c4b5fd'];
    return `--p1:${p[0]};--p2:${p[1]};--p3:${p[2]}`;
  }
  function showCard(show, rank=false) {
    const fav = favorites().includes(show.id);
    const foot = show.price
      ? `<span class="rating">${show.rating ? '★ ' + Number(show.rating).toFixed(1) : show.type}</span><span class="price">${money(show.price)}~</span>`
      : `<span class="rating">${show.type} · ${show.genreLabel || genreById(show.genre).name}</span><span class="price">${show.rating ? (show.isMovie ? '예매율 ' + show.rating + '%' : '★ ' + Number(show.rating).toFixed(1)) : ''}</span>`;
    return `<article class="show-card" data-show-card="${show.id}">
      ${rank ? `<span class="rank-badge ${show.rank<=3?'top':''}">${show.rank}</span>` : ''}
      ${show.isMovie ? `<span class="work-badge">${show.status}</span>` : (show.recent ? '<span class="work-badge">NEW</span>' : '')}
      <button class="fav-btn ${fav?'active':''}" data-fav="${show.id}" aria-label="${show.title} 찜하기">${fav?'♥':'♡'}</button>
      <button class="poster" style="${posterStyle(show)}" data-open-show="${show.id}" aria-label="${show.title} 상세 보기">${posterInner(show)}</button>
      <div class="show-meta"><h3>${show.title}</h3><p>${show.venue || ''}</p><p>${show.date || ''}</p>
      <div class="show-foot">${foot}</div></div>
    </article>`;
  }
  function bindShowCards(root=document) {
    $$('[data-open-show]', root).forEach(btn => btn.addEventListener('click', () => openShow(btn.dataset.openShow)));
    $$('[data-fav]', root).forEach(btn => btn.addEventListener('click', e => { e.stopPropagation(); toggleFavorite(btn.dataset.fav); }));
  }
  function toggleFavorite(id) {
    const list = favorites(); const idx = list.indexOf(id);
    if (idx >= 0) { list.splice(idx,1); toast('찜 목록에서 제거했습니다.'); }
    else { list.push(id); toast('찜 목록에 추가했습니다.'); }
    storage.set('favorites', list); refreshDynamic();
  }
  function refreshDynamic() {
    if (page === 'home') renderHome();
    if (page === 'genres') renderGenreShows(currentGenre);
    if (page === 'mypage') renderMypage();
    updateHeaderUser();
  }

  function headerHTML() {
    const user = getUser();
    const nav = [['home','Home','index.html'],['genres','Genres','genres.html'],['actors','Actors','actors.html'],['mypage','Mypage','mypage.html']];
    return `<header class="site-header">
      <a class="logo" href="index.html">scene <span>up</span></a>
      <button class="icon-btn mobile-menu-btn" id="mobileMenuBtn" aria-label="메뉴 열기">☰</button>
      <nav class="main-nav" id="mainNav">${nav.map(([id,label,href])=>`<a class="${page===id?'active':''}" href="${href}">${label}</a>`).join('')}</nav>
      <div class="header-actions">
        <button class="icon-btn" id="searchOpenBtn" aria-label="검색 열기">⌕</button>
        <button class="icon-btn" id="noticeBtn" aria-label="공지사항">♡</button>
        <button class="icon-btn profile-btn" id="profileBtn" aria-label="프로필">${user?`<span class="avatar-dot">${user.name.slice(0,1)}</span><span class="p-name">${user.name}</span>`:'<span class="avatar-dot">◯</span><span class="p-name">로그인</span>'}</button>
      </div>
    </header>
    <div class="overlay" id="searchOverlay" role="dialog" aria-modal="true" aria-label="검색">
      <div class="search-box">
        <div class="search-input-row"><span class="s-icon">⌕</span><input id="searchInput" type="search" placeholder="공연, 배우, 장르를 검색해보세요" autocomplete="off"><button class="close-btn" data-close-overlay aria-label="검색 닫기">×</button></div>
        <div class="search-cols">
          <section><h3>최근 검색어</h3><div class="keyword-list" id="recentKeywords"></div></section>
          <section><h3>인기 검색어</h3><div class="keyword-list" id="popularKeywords"></div></section>
        </div>
        <div class="search-results" id="searchResults"></div>
      </div>
    </div>
    <div class="overlay" id="authOverlay" role="dialog" aria-modal="true" aria-label="로그인">
      <div class="modal-card"><button class="modal-close" data-close-overlay aria-label="닫기">×</button>
        <p class="eyebrow">scene up</p><h2 id="authTitle">로그인</h2><p class="muted" id="authDesc">씬업 계정으로 찜한 공연과 예매 내역을 확인하세요.</p>
        <form class="auth-form" id="authForm">
          <input class="field" id="authName" type="text" placeholder="이름" autocomplete="name" hidden>
          <input class="field" id="authEmail" type="email" placeholder="이메일" autocomplete="email" required>
          <input class="field" id="authPassword" type="password" placeholder="비밀번호 (4자 이상)" autocomplete="current-password" required minlength="4">
          <label class="check-row"><input id="rememberMe" type="checkbox" checked> 로그인 상태 유지</label>
          <div class="form-error" id="authError"></div>
          <button class="btn btn-purple" type="submit" id="authSubmit">로그인</button>
        </form>
        <div class="auth-switch" id="authSwitch"></div>
      </div>
    </div>
    <div class="overlay" id="showOverlay" role="dialog" aria-modal="true" aria-label="공연 상세"></div>`;
  }
  function footerHTML() {
    return `<footer class="footer"><div class="wrap">
      <div><strong>scene up</strong><br>공연과 배우, 그리고 당신의 취향을 연결합니다.</div>
      <div>Home · Genres · Actors · Mypage<br>씬업 기획 디자인 기반 웹사이트</div>
      <p class="fine">공연 정보는 NOL 티켓(인터파크 티켓), 영화 정보는 극장·KOBIS 공개 자료의 2026.12.13 수집 시점 기준이며, 실제 일정·가격·좌석은 예매처에서 확인해주세요. 배우 프로필 정보는 공개 인물정보를 바탕으로 정리했습니다.</p>
    </div></footer>`;
  }
  function updateHeaderUser() {
    const btn = $('#profileBtn'); if (!btn) return;
    const user = getUser();
    btn.innerHTML = user ? `<span class="avatar-dot">${user.name.slice(0,1)}</span><span class="p-name">${user.name}</span>` : '<span class="avatar-dot">◯</span><span class="p-name">로그인</span>';
  }
  function openOverlay(id) { $(id)?.classList.add('open'); document.body.style.overflow='hidden'; }
  function closeOverlays() { $$('.overlay').forEach(o=>o.classList.remove('open')); document.body.style.overflow=''; }
  let authMode = 'login';
  function openAuth(mode='login') {
    authMode = mode;
    $('#authTitle').textContent = mode === 'login' ? '로그인' : '회원가입';
    $('#authDesc').textContent = mode === 'login' ? '씬업 계정으로 찜한 공연과 예매 내역을 확인하세요.' : '가입하면 찜, 예매, 후기 기능을 사용할 수 있습니다.';
    $('#authSubmit').textContent = mode === 'login' ? '로그인' : '가입하기';
    $('#authName').hidden = mode === 'login';
    $('#authSwitch').innerHTML = mode === 'login' ? '아직 계정이 없으신가요? <button type="button" id="authModeBtn">가입하기</button>' : '이미 계정이 있으신가요? <button type="button" id="authModeBtn">로그인</button>';
    $('#authModeBtn').addEventListener('click', () => openAuth(mode === 'login' ? 'signup' : 'login'));
    $('#authError').textContent = '';
    openOverlay('#authOverlay'); setTimeout(()=>$('#authEmail').focus(),50);
  }
  function handleAuth(e) {
    e.preventDefault();
    const email = $('#authEmail').value.trim().toLowerCase();
    const password = $('#authPassword').value;
    const accounts = storage.get('accounts', {});
    if (authMode === 'signup') {
      const name = $('#authName').value.trim() || email.split('@')[0];
      if (accounts[email]) { $('#authError').textContent = '이미 가입된 이메일입니다. 로그인해주세요.'; return; }
      accounts[email] = {name,email,password}; storage.set('accounts',accounts);
      setUser({name,email}, $('#rememberMe').checked); toast(`${name}님, 씬업에 오신 것을 환영합니다.`);
    } else {
      const account = accounts[email];
      if (account && account.password !== password) { $('#authError').textContent = '비밀번호가 일치하지 않습니다.'; return; }
      const name = account?.name || email.split('@')[0];
      if (!account) { accounts[email] = {name,email,password}; storage.set('accounts',accounts); }
      setUser({name,email}, $('#rememberMe').checked); toast(`${name}님, 로그인되었습니다.`);
    }
    closeOverlays(); refreshDynamic();
  }
  function setUser(user, remember) {
    if (remember) { storage.set('user', user); try{sessionStorage.removeItem('sceneup:user');}catch{} }
    else { storage.remove('user'); try{sessionStorage.setItem('sceneup:user', JSON.stringify(user));}catch{} }
  }
  function logout() { storage.remove('user'); try{sessionStorage.removeItem('sceneup:user');}catch{} toast('로그아웃되었습니다.'); refreshDynamic(); }

  function renderSearchKeywords() {
    const recent = storage.get('recentSearches', []);
    const popular = ['오페라의 유령','모차르트!','어벤져스: 둠스데이','듄: 파트 3','조승우','옥주현'];
    $('#recentKeywords').innerHTML = recent.length ? recent.map(k=>`<button data-keyword="${k}">${k}</button>`).join('') : '<p class="muted" style="margin:0">최근 검색어가 없습니다.</p>';
    $('#popularKeywords').innerHTML = popular.map((k,i)=>`<button data-keyword="${k}">${i+1}. ${k}</button>`).join('');
    $$('[data-keyword]').forEach(btn=>btn.addEventListener('click',()=>{ $('#searchInput').value=btn.dataset.keyword; runSearch(btn.dataset.keyword,true); }));
  }
  function runSearch(query, save=false) {
    const q = query.trim().toLowerCase(); const box = $('#searchResults');
    if (!q) { box.innerHTML=''; return; }
    if (save) {
      const recent = [query.trim(), ...storage.get('recentSearches',[]).filter(x=>x!==query.trim())].slice(0,6);
      storage.set('recentSearches',recent); renderSearchKeywords();
    }
    const shows = [...DATA.shows, ...MOVIES].filter(s=>[s.title,s.subtitle||'',s.venue||'',s.type,genreById(s.genre).name,s.genreLabel||'',s.director||'',...(s.cast||[])].join(' ').toLowerCase().includes(q));
    const actors = DATA.actors.filter(a=>[a.name,a.role,...(a.works||[]).map(w=>w[1])].join(' ').toLowerCase().includes(q));
    box.innerHTML = [
      ...shows.map(s=>`<button class="result-item" data-result-show="${s.id}"><span class="result-left">${s.poster?`<img class="r-poster" src="${s.poster}" alt="">`:''}<span><strong>${s.title}</strong><span class="r-sub">${s.type} · ${s.genreLabel || genreById(s.genre).name} · ${s.venue||''}</span></span></span><span class="r-sub">${s.date||''}</span></button>`),
      ...actors.map(a=>`<button class="result-item" data-result-actor="${a.id}"><span class="result-left"><img class="r-thumb" src="${a.image}" alt=""><span><strong>${a.name}</strong><span class="r-sub">${a.role}</span></span></span><span class="r-sub">Actors →</span></button>`)
    ].join('') || '<div class="empty">검색 결과가 없습니다. 다른 키워드로 검색해보세요.</div>';
    $$('[data-result-show]',box).forEach(btn=>btn.addEventListener('click',()=>{closeOverlays();openShow(btn.dataset.resultShow);}));
    $$('[data-result-actor]',box).forEach(btn=>btn.addEventListener('click',()=>{closeOverlays();location.href=`actors.html#${btn.dataset.resultActor}`;}));
  }
  function openShow(id) {
    const show = workById(id); if (!show) return;
    const fav = favorites().includes(id);
    const defaultDate = new Date(Date.now()+86400000*7).toISOString().slice(0,10);
    const info = (show.isMovie ? [
      ['개봉일', show.releaseDate], ['상태', show.status],
      ['감독', show.director], ['주연', (show.cast || []).join(', ')],
      ['관람등급', show.grade], ['러닝타임', show.runtime],
      ['예매율', show.rating ? show.rating + '%' : '']
    ] : [
      ['공연장', show.venue], ['공연 기간', show.date],
      ['공연 시간', show.time], ['관람등급', show.grade],
      ['러닝타임', show.runtime], ['가격', show.price ? money(show.price)+'~' : '']
    ]).filter(([,v])=>v);
    $('#showOverlay').innerHTML = `<div class="detail-modal">
      <button class="modal-close" data-close-overlay aria-label="닫기" style="color:#fff;text-shadow:0 2px 10px rgba(0,0,0,.6)">×</button>
      <div class="poster detail-poster" style="${posterStyle(show)}">${posterInner(show)}</div>
      <div class="detail-copy"><p class="eyebrow">${show.type} · ${show.genreLabel || genreById(show.genre).name}</p><h2>${show.title}</h2><p>${show.long || show.desc || ''}</p>
        <div class="detail-info">${info.map(([k,v])=>`<div><span>${k}</span>${v}</div>`).join('')}</div>
        <div class="reserve-row"><input class="field" id="reserveDate" type="date" value="${defaultDate}"><select class="field" id="reserveQty"><option value="1">1매</option><option value="2">2매</option><option value="3">3매</option><option value="4">4매</option></select></div>
        <div class="detail-actions">
          <button class="btn btn-purple" id="reserveBtn">씬업에서 예매하기</button>
          ${show.ticketUrl ? `<a class="btn btn-primary" href="${show.ticketUrl}" target="_blank" rel="noopener">${show.isMovie ? '극장에서 예매하기' : 'NOL 티켓에서 예매'} ↗</a>` : ''}
          <button class="btn btn-ghost" id="detailFavBtn">${fav?'♥ 찜 취소':'♡ 찜하기'}</button>
        </div>
      </div></div>`;
    openOverlay('#showOverlay');
    $('[data-close-overlay]', $('#showOverlay')).addEventListener('click', closeOverlays);
    $('#detailFavBtn').addEventListener('click',()=>{toggleFavorite(id);openShow(id);});
    $('#reserveBtn').addEventListener('click',()=>{
      if (!getUser()) { closeOverlays(); openAuth('login'); toast('예매하려면 먼저 로그인해주세요.'); return; }
      const list = reservations();
      const qty = Number($('#reserveQty').value);
      list.unshift({id:`r-${Date.now()}`,showId:id,date:$('#reserveDate').value,time:show.time||'',qty,seat:`${1+Math.floor(Math.random()*2)}층 ${1+Math.floor(Math.random()*8)}열 ${1+Math.floor(Math.random()*24)}번`,status:'예매 완료'});
      storage.set('reservations',list); closeOverlays(); toast(`${show.title} ${qty}매 예매가 완료되었습니다.`);
      if (page==='mypage') renderMypage();
    });
  }

  let movieFilter = '전체';
  function renderHome() {
    const ranked = [...DATA.shows].sort((a,b)=>(a.rank||99)-(b.rank||99));
    const todayList = $('#todayList');
    if (todayList) todayList.innerHTML = ranked.slice(1,6).map(s=>`<button class="today-item" data-open-show="${s.id}"><span class="today-rank">${s.rank||''}</span><span><h3>${s.title}</h3><p>${s.venue||''} · ${genreById(s.genre).name} · ${s.date||''}</p></span></button>`).join('');
    const topGrid = $('#topGrid');
    if (topGrid) topGrid.innerHTML = ranked.slice(0,10).map(s=>showCard(s,true)).join('');
    const chips = $('#genreChips');
    if (chips) chips.innerHTML = DATA.genres.map(g=>`<a class="chip" href="genres.html#${g.id}">${g.name}</a>`).join('');
    const recentGrid = $('#recentMusicalGrid');
    if (recentGrid) recentGrid.innerHTML = DATA.shows.filter(s=>s.recent).map(s=>showCard(s)).join('');
    const movieChips = $('#movieChips');
    if (movieChips) {
      movieChips.innerHTML = ['전체','상영 중','개봉 예정'].map(f=>`<button type="button" class="chip ${movieFilter===f?'active':''}" data-movie-filter="${f}">${f}</button>`).join('');
      $$('[data-movie-filter]', movieChips).forEach(btn=>btn.addEventListener('click',()=>{ movieFilter = btn.dataset.movieFilter; renderHome(); }));
    }
    const movieGrid = $('#movieGrid');
    if (movieGrid) movieGrid.innerHTML = MOVIES.filter(m=>movieFilter==='전체' || m.status===movieFilter).map(m=>showCard(m)).join('');
    const strip = $('#homeActors');
    if (strip) strip.innerHTML = DATA.actors.slice(0,24).map(a=>`<a class="strip-actor" href="actors.html#${a.id}"><img src="${a.image}" alt="${a.name}" loading="lazy"><span>${a.name}</span><small>${(a.works&&a.works[a.works.length-1])?a.works[a.works.length-1][1]:''}</small></a>`).join('');
    bindShowCards();
  }

  let currentGenre = location.hash.replace('#','') || 'romance';
  if (!DATA.genres.find(g=>g.id===currentGenre)) currentGenre = 'romance';
  function renderGenres() {
    $('#genreRail').innerHTML = DATA.genres.map(g=>{
      const count = [...DATA.shows, ...MOVIES].filter(s=>s.genre===g.id).length;
      return `<button class="genre-tile ${g.id===currentGenre?'active':''}" data-genre="${g.id}" data-motif="${g.name.slice(0,1)}" style="--g1:${g.theme}"><span>${g.name}</span><small>${count}개의 작품</small></button>`;
    }).join('');
    $('#genreSide').innerHTML = DATA.genres.map(g=>`<button class="${g.id===currentGenre?'active':''}" data-genre="${g.id}">${g.name}</button>`).join('');
    $$('[data-genre]').forEach(btn=>btn.addEventListener('click',()=>selectGenre(btn.dataset.genre,true)));
    selectGenre(currentGenre,false);
  }
  function selectGenre(id, scroll) {
    currentGenre = id; const genre = genreById(id);
    document.documentElement.style.setProperty('--theme', genre.theme);
    document.documentElement.style.setProperty('--accent', genre.accent);
    history.replaceState(null,'',`#${id}`);
    $$('[data-genre]').forEach(btn=>btn.classList.toggle('active',btn.dataset.genre===id));
    $('#genreTitle').textContent = genre.name;
    $('#genreCopy').textContent = genre.copy;
    renderGenreShows(id);
    if (scroll) $('#genreResults').scrollIntoView({behavior:'smooth',block:'start'});
  }
  function renderGenreShows(id) {
    const list = [...DATA.shows, ...MOVIES].filter(s=>s.genre===id);
    $('#genreCount').textContent = `${list.length}개의 작품`;
    $('#genreGrid').innerHTML = list.length ? list.map(s=>showCard(s)).join('') : '<div class="empty">이 장르의 작품을 준비 중입니다.</div>';
    bindShowCards($('#genreGrid'));
  }

  let currentActor = location.hash.replace('#','') || (DATA.actors[0] && DATA.actors[0].id);
  if (!actorById(currentActor)) currentActor = DATA.actors[0].id;
  let actorFilter = 'all';
  let actorQuery = '';
  let actorInitial = '전체';
  let actorShown = 48;
  const INITIALS = ['ㄱ','ㄲ','ㄴ','ㄷ','ㄸ','ㄹ','ㅁ','ㅂ','ㅃ','ㅅ','ㅆ','ㅇ','ㅈ','ㅉ','ㅊ','ㅋ','ㅌ','ㅍ','ㅎ'];
  const initialOf = name => { const c = name.charCodeAt(0) - 0xAC00; return (c >= 0 && c < 11172) ? INITIALS[Math.floor(c / 588)] : ''; };
  function visibleActors() {
    return DATA.actors.filter(a=>{
      if (actorFilter==='male' && a.gender!=='male') return false;
      if (actorFilter==='female' && a.gender!=='female') return false;
      if (actorFilter==='fav' && !favoriteActors().includes(a.id)) return false;
      if (actorInitial !== '전체' && initialOf(a.name) !== actorInitial) return false;
      if (actorQuery && ![a.name,a.role,...(a.works||[]).map(w=>w[1])].join(' ').toLowerCase().includes(actorQuery)) return false;
      return true;
    });
  }
  function renderActors() {
    const list = visibleActors();
    const favs = favoriteActors();
    $('#actorCount').textContent = `전체 ${DATA.actors.length}명 중 ${list.length}명`;
    const pageList = list.slice(0, actorShown);
    $('#actorGrid').innerHTML = pageList.length ? pageList.map(a=>`
      <button class="actor-cell ${a.id===currentActor?'active':''}" data-actor="${a.id}" aria-label="${a.name} 선택">
        <span class="ring"><img src="${a.image}" alt="${a.name}" loading="lazy">${favs.includes(a.id)?'<span class="fav-mark">♥</span>':''}</span>
        <span class="name">${a.name}</span>
        <span class="role">${(a.works&&a.works.length)?a.works[a.works.length-1][1]+' · '+a.works[a.works.length-1][2]:a.role}</span>
      </button>`).join('')
      : '<div class="empty">조건에 맞는 배우가 없습니다. 검색어나 필터를 바꿔보세요.</div>';
    $$('[data-actor]').forEach(btn=>btn.addEventListener('click',()=>selectActor(btn.dataset.actor,true)));
    const more = $('#actorMoreBtn');
    if (more) { more.style.display = list.length > actorShown ? '' : 'none'; more.textContent = `배우 더 보기 (${Math.min(actorShown,list.length)} / ${list.length})`; }
    updateActorDetail(currentActor);
  }
  function selectActor(id, scroll) {
    currentActor = id; history.replaceState(null,'',`#${id}`);
    $$('[data-actor]').forEach(btn=>btn.classList.toggle('active',btn.dataset.actor===id));
    updateActorDetail(id);
    if (scroll) $('#actorDetail').scrollIntoView({behavior:'smooth',block:'start'});
  }
  function updateActorDetail(id) {
    const actor = actorById(id); if (!actor) return;
    const fav = favoriteActors().includes(id);
    $('#actorQuestion').innerHTML = `당신의 최애는 <span style="color:var(--purple2)">${actor.name}</span>인가요?`;
    const rows = [['출생',actor.birth],['소속사',actor.agency],['데뷔',actor.debut],['학력',actor.education],['신체',actor.body],['직업',actor.role]]
      .filter(([,v])=>v);
    $('#actorDetail').innerHTML = `
      <div class="actor-card">
        <div class="actor-photo"><img src="${actor.image}" alt="${actor.name}">
          <div class="photo-name"><p>${actor.role}</p><h2>${actor.name}</h2></div>
        </div>
        <div class="actor-info">
          <p class="eyebrow">Profile</p>
          <p class="desc">${actor.desc||''}</p>
          <dl class="info-table">${rows.map(([k,v])=>`<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
          <div class="actor-actions">
            <button class="btn btn-purple" id="actorFavBtn">${fav?'♥ 최애 배우':'♡ 최애로 등록'}</button>
            <a class="btn btn-ghost" href="genres.html">공연 보러 가기</a>
          </div>
        </div>
      </div>
      <div class="works">
        <h3>대표 뮤지컬 작품</h3>
        <p class="sub">${actor.name} 배우의 주요 무대 이력입니다.</p>
        <div class="works-list">${(actor.works||[]).map(([year,title,part])=>`
          <div class="work-item"><span class="year">${year}</span><span><span class="title">${title}</span><span class="part">${part||''}</span></span></div>`).join('')}
        </div>
      </div>`;
    $('#actorFavBtn').addEventListener('click',()=>{
      const list=favoriteActors(); const idx=list.indexOf(id);
      if(idx>=0){list.splice(idx,1);toast('최애 배우에서 해제했습니다.');}else{list.push(id);toast(`${actor.name} 배우를 최애로 등록했습니다.`);}
      storage.set('favoriteActors',list); renderActors();
    });
  }
  function bindActorControls() {
    const input = $('#actorSearchInput'); if (!input) return;
    input.addEventListener('input',()=>{ actorQuery = input.value.trim().toLowerCase(); actorShown = 48; renderActors(); });
    input.addEventListener('keydown',e=>{ if(e.key==='Enter'){ e.preventDefault(); const list=visibleActors(); if(list.length) selectActor(list[0].id,true); else toast('찾으시는 배우가 없습니다.'); }});
    $('#actorSearchBtn').addEventListener('click',()=>{
      const list=visibleActors();
      if(list.length) selectActor(list[0].id,true); else toast('찾으시는 배우가 없습니다.');
    });
    $$('#actorFilters [data-filter]').forEach(btn=>btn.addEventListener('click',()=>{
      actorFilter = btn.dataset.filter; actorShown = 48;
      $$('#actorFilters [data-filter]').forEach(b=>b.classList.toggle('active',b===btn));
      renderActors();
    }));
    const initialBox = $('#actorInitials');
    if (initialBox) {
      const present = ['전체', ...INITIALS.filter(i => DATA.actors.some(a => initialOf(a.name) === i))];
      initialBox.innerHTML = present.map(i=>`<button class="chip small ${i===actorInitial?'active':''}" data-initial="${i}" type="button">${i}</button>`).join('');
      $$('#actorInitials [data-initial]').forEach(btn=>btn.addEventListener('click',()=>{
        actorInitial = btn.dataset.initial; actorShown = 48;
        $$('#actorInitials [data-initial]').forEach(b=>b.classList.toggle('active',b===btn));
        renderActors();
      }));
    }
    const more = $('#actorMoreBtn');
    if (more) more.addEventListener('click',()=>{ actorShown += 48; renderActors(); });
  }

  function renderMypage() {
    const root = $('#mypageRoot'); if (!root) return;
    const user = getUser();
    if (!user) {
      root.innerHTML = `<div class="panel login-gate"><span class="gate-icon">🎭</span><p class="eyebrow">Mypage</p><h2>로그인 후 마이페이지를 확인하세요</h2><p>찜한 공연, 최애 배우, 예매 내역, 쿠폰과 후기를 한곳에서 관리할 수 있습니다.</p><div class="gate-perks"><span>♥ 찜한 공연</span><span>★ 최애 배우</span><span>🎟 예매 내역</span><span>쿠폰 · 포인트</span></div><button class="btn btn-purple" id="mypageLoginBtn">로그인하기</button></div>`;
      $('#mypageLoginBtn').addEventListener('click',()=>openAuth('login')); return;
    }
    const favShows = favorites().map(workById).filter(Boolean);
    const favActors = favoriteActors().map(actorById).filter(Boolean);
    const res = reservations(); const revs = reviews();
    const empty = (icon,msg,href,label)=>`<div class="empty-state"><span class="e-icon">${icon}</span><p>${msg}</p>${href?`<a class="btn btn-small btn-ghost" href="${href}">${label}</a>`:''}</div>`;
    root.innerHTML = `
      <section class="profile-card"><div class="profile-main"><span class="avatar-dot">${user.name.slice(0,1)}</span><div><h2>${user.name}님 안녕하세요</h2><p>${user.email}</p><span class="grade">씬업 멤버</span></div></div>
        <div class="profile-stat"><strong>1,000</strong><span>포인트</span></div><div class="profile-stat"><strong>2개</strong><span>보유 쿠폰</span></div><div class="profile-stat"><strong>${res.length}건</strong><span>예매 내역</span></div></section>
      <div class="my-grid">
        <section class="panel"><div class="panel-head"><h2>포인트 및 쿠폰</h2><span class="count">쿠폰 2개</span></div><div class="coupon-grid">
          <div class="coupon"><strong>5,000원</strong><p>씬업 회원가입 기념 쿠폰<br>50,000원 이상 구매 시 사용 가능</p><button class="btn btn-small btn-purple" data-coupon>사용하기</button></div>
          <div class="coupon"><strong>10%</strong><p>연말 공연 할인 쿠폰<br>일부 공연 제외</p><button class="btn btn-small btn-purple" data-coupon>사용하기</button></div>
          <div class="coupon"><strong>1,000P</strong><p>후기 작성 포인트<br>마이페이지에서 사용 가능</p><button class="btn btn-small btn-purple" data-coupon>사용하기</button></div>
        </div><div class="my-account-row"><p>누적 구매금 <strong>200,000원</strong></p><button class="btn btn-ghost btn-small" id="logoutBtn">로그아웃</button></div></section>
        <section class="panel"><div class="panel-head"><h2>찜한 공연</h2><span class="count">${favShows.length}개</span></div>${favShows.length?favShows.map(s=>`<div class="list-item"><div class="list-main">${s.poster?`<img class="thumb" src="${s.poster}" alt="">`:''}<div><h3>${s.title}</h3><p>${s.venue||''} · ${s.date||''}</p></div></div><button class="btn btn-small btn-ghost" data-open-show="${s.id}">보기</button></div>`).join(''):empty('♥','아직 찜한 공연이 없습니다.<br>마음에 드는 공연에 하트를 눌러보세요.','genres.html','공연 둘러보기')}
          <h2 class="sub-head">최애 배우</h2>${favActors.length?favActors.map(a=>`<div class="list-item"><div class="list-main"><img class="thumb actor-thumb" src="${a.image}" alt=""><div><h3>${a.name}</h3><p>${a.role}</p></div></div><a class="btn btn-small btn-ghost" href="actors.html#${a.id}">보기</a></div>`).join(''):empty('★','아직 등록한 최애 배우가 없습니다.','actors.html','배우 둘러보기')}</section>
        <section class="panel"><div class="panel-head"><h2>예매 내역</h2><span class="count">${res.length}건</span></div>${res.length?res.map(r=>{const s=workById(r.showId);return `<div class="list-item"><div class="list-main">${s?.poster?`<img class="thumb" src="${s.poster}" alt="">`:''}<div><span class="badge">${r.status}</span><h3 style="margin-top:8px">${s?.title||'공연'}</h3><p>${r.date} ${r.time||''} · ${r.qty}매 · ${r.seat}</p></div></div><button class="btn btn-small btn-danger" data-cancel-res="${r.id}">예매 취소</button></div>`}).join(''):empty('🎟','예매 내역이 없습니다.','index.html','공연 예매하기')}</section>
        <section class="panel"><div class="panel-head"><h2>내가 남긴 소중한 후기</h2><span class="count">${revs.length}개</span></div>
          <form class="review-form" id="reviewForm"><select class="field" id="reviewShow">${[...DATA.shows, ...MOVIES].map(s=>`<option value="${s.id}">${s.title}</option>`).join('')}</select>
          <textarea class="field" id="reviewText" placeholder="관람 후기를 남겨주세요" required></textarea>
          <div class="form-row"><select class="field" id="reviewSort"><option value="new">최신 순</option><option value="old">오래된 순</option><option value="name">가나다 순</option></select><button class="btn btn-purple" type="submit">후기 등록</button></div></form>
          <div id="reviewList"></div></section>
        <section class="panel"><div class="panel-head"><h2>알림 및 공지사항</h2><span class="count">${DATA.notices.length}개</span></div>${DATA.notices.map(n=>`<div class="list-item"><div><h3>${n.title}</h3><p>${n.body}</p></div><span class="badge">${n.date}</span></div>`).join('')}</section>
        <section class="panel"><div class="panel-head"><h2>그동안 보셨던 관람</h2></div>${res.length?res.slice(0,3).map(r=>{const s=workById(r.showId);return `<div class="list-item"><div class="list-main">${s?.poster?`<img class="thumb" src="${s.poster}" alt="">`:''}<div><h3>${s?.title||'공연'}</h3><p>${r.date} · ${s?.venue||''}</p></div></div><span class="badge">관람 예정</span></div>`}).join(''):empty('🎭','관람 기록이 없습니다.','','')}</section>
      </div>`;
    bindShowCards(root);
    $('#logoutBtn').addEventListener('click',logout);
    $$('[data-coupon]',root).forEach(btn=>btn.addEventListener('click',()=>toast('쿠폰이 예매 단계에 적용될 준비가 되었습니다.')));
    $$('[data-cancel-res]',root).forEach(btn=>btn.addEventListener('click',()=>{
      storage.set('reservations',reservations().filter(r=>r.id!==btn.dataset.cancelRes)); toast('예매가 취소되었습니다.'); renderMypage();
    }));
    const renderReviews = () => {
      const sort = $('#reviewSort').value; let list=[...reviews()];
      if(sort==='old') list.reverse();
      if(sort==='name') list.sort((a,b)=>(workById(a.showId)?.title||'').localeCompare(workById(b.showId)?.title||'','ko'));
      $('#reviewList').innerHTML = list.length ? list.map(r=>`<div class="list-item"><div><h3>${workById(r.showId)?.title||'공연'}</h3><p>${r.text}</p><p>${r.date}</p></div><button class="btn btn-small btn-danger" data-delete-review="${r.id}">삭제</button></div>`).join('') : '<div class="empty-state"><span class="e-icon">✎</span><p>작성한 후기가 없습니다.</p></div>';
      $$('[data-delete-review]').forEach(btn=>btn.addEventListener('click',()=>{storage.set('reviews',reviews().filter(r=>r.id!==btn.dataset.deleteReview));renderReviews();toast('후기를 삭제했습니다.');}));
    };
    renderReviews(); $('#reviewSort').addEventListener('change',renderReviews);
    $('#reviewForm').addEventListener('submit',e=>{e.preventDefault();const list=reviews();list.unshift({id:`rev-${Date.now()}`,showId:$('#reviewShow').value,text:$('#reviewText').value.trim(),date:new Date().toISOString().slice(0,10)});storage.set('reviews',list);$('#reviewText').value='';renderReviews();toast('후기가 등록되었습니다.');});
  }

  let initialized = false;
  function init() {
    if (initialized) return; initialized = true;
    document.body.insertAdjacentHTML('afterbegin', headerHTML());
    document.body.insertAdjacentHTML('beforeend', footerHTML());
    $('#mobileMenuBtn').addEventListener('click',()=>$('#mainNav').classList.toggle('open'));
    $$('#mainNav a').forEach(a=>a.addEventListener('click',()=>$('#mainNav').classList.remove('open')));
    $('#searchOpenBtn').addEventListener('click',()=>{renderSearchKeywords();openOverlay('#searchOverlay');setTimeout(()=>$('#searchInput').focus(),50);});
    $('#noticeBtn').addEventListener('click',()=>toast(DATA.notices[0].title));
    $('#profileBtn').addEventListener('click',()=>{ if(getUser()) location.href='mypage.html'; else openAuth('login'); });
    $$('[data-close-overlay]').forEach(btn=>btn.addEventListener('click',closeOverlays));
    $$('.overlay').forEach(overlay=>overlay.addEventListener('click',e=>{if(e.target===overlay)closeOverlays();}));
    document.addEventListener('keydown',e=>{if(e.key==='Escape')closeOverlays();});
    $('#authForm').addEventListener('submit',handleAuth);
    const searchInput = $('#searchInput');
    searchInput.addEventListener('input',()=>runSearch(searchInput.value,false));
    searchInput.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();runSearch(searchInput.value,true);}});
    if (page==='home') {
      renderHome();
      const heroShow = showById('phantom-of-the-opera') || DATA.shows[0];
      $('#heroPlayBtn')?.addEventListener('click',()=>openShow(heroShow.id));
      $('#heroInfoBtn')?.addEventListener('click',()=>openShow(heroShow.id));
      $('#todayMainBtn')?.addEventListener('click',()=>openShow(heroShow.id));
    }
    if (page==='genres') renderGenres();
    if (page==='actors') { renderActors(); bindActorControls(); }
    if (page==='mypage') renderMypage();
    window.addEventListener('hashchange',()=>{
      const id=location.hash.replace('#','');
      if(page==='genres' && DATA.genres.find(g=>g.id===id)) selectGenre(id,false);
      if(page==='actors' && actorById(id)) selectActor(id,false);
    });
  }
  document.addEventListener('DOMContentLoaded',init);
})();
