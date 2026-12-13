(() => {
  const DATA = window.SCENEUP_DATA;
  const page = document.body.dataset.page || 'home';
  const $ = (s, r=document) => r.querySelector(s);
  const $$ = (s, r=document) => [...r.querySelectorAll(s)];
  const money = n => `${Number(n).toLocaleString('ko-KR')}원`;
  const genreById = id => DATA.genres.find(g => g.id === id);
  const showById = id => DATA.shows.find(s => s.id === id);
  const actorById = id => DATA.actors.find(a => a.id === id);
  const storage = {
    get(key, fallback) { try { const v = localStorage.getItem(`sceneup:${key}`); return v ? JSON.parse(v) : fallback; } catch { return fallback; } },
    set(key, value) { localStorage.setItem(`sceneup:${key}`, JSON.stringify(value)); },
    remove(key) { localStorage.removeItem(`sceneup:${key}`); }
  };
  const getUser = () => storage.get('user', null) || (() => { try { return JSON.parse(sessionStorage.getItem('sceneup:user')); } catch { return null; } })();
  const favorites = () => storage.get('favorites', ['aladdin','rebecca']);
  const favoriteActors = () => storage.get('favoriteActors', ['go-minsi']);
  const reservations = () => storage.get('reservations', [{id:'seed-1',showId:'rebecca',date:'2026-12-24',time:'19:00',qty:1,seat:'2층 2열 24번',status:'예매 완료'}]);
  const reviews = () => storage.get('reviews', [{id:'seed-review',showId:'rebecca',text:'아주 재미있었습니다. 무대 연출과 배우들의 호흡이 인상적이었어요.',date:'2026-12-12'}]);

  function toast(message) {
    let el = $('.toast');
    if (!el) { el = document.createElement('div'); el.className='toast'; document.body.appendChild(el); }
    el.textContent = message; el.classList.add('show');
    clearTimeout(el._timer); el._timer = setTimeout(() => el.classList.remove('show'), 2600);
  }
  function posterStyle(show) { return `--p1:${show.palette[0]};--p2:${show.palette[1]};--p3:${show.palette[2]}`; }
  function showCard(show, rank=false) {
    const fav = favorites().includes(show.id);
    return `<article class="show-card" data-show-card="${show.id}">
      ${rank ? `<span class="rank-badge ${show.rank<=3?'top':''}">${show.rank}</span>` : ''}
      <button class="fav-btn ${fav?'active':''}" data-fav="${show.id}" aria-label="${show.title} 찜하기">${fav?'♥':'♡'}</button>
      <button class="poster" style="${posterStyle(show)}" data-open-show="${show.id}" aria-label="${show.title} 상세 보기">
        <span class="poster-type">${show.type} · ${genreById(show.genre).name}</span>
        <span class="poster-motif">${show.motif}</span>
        <span><span class="poster-title">${show.title}</span><span class="poster-sub">${show.subtitle}</span></span>
      </button>
      <div class="show-meta"><h3>${show.title}</h3><p>${show.venue}</p><p>${show.date}</p>
      <div class="show-foot"><span class="rating">★ ${show.rating.toFixed(1)}</span><span class="price">${money(show.price)}~</span></div></div>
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
    if (page === 'home') renderHome(false);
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
        <button class="icon-btn" id="noticeBtn" aria-label="알림">♡</button>
        <button class="icon-btn profile-btn" id="profileBtn" aria-label="프로필">${user?`<span class="avatar-dot">${user.name.slice(0,1)}</span><span>${user.name}</span>`:'<span class="avatar-dot">◯</span><span>로그인</span>'}</button>
      </div>
    </header>
    <div class="overlay" id="searchOverlay" role="dialog" aria-modal="true" aria-label="검색">
      <div class="search-box">
        <div class="search-input-row"><span>⌕</span><input id="searchInput" type="search" placeholder="공연, 배우, 장르를 검색해보세요" autocomplete="off"><button class="close-btn" data-close-overlay aria-label="검색 닫기">×</button></div>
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
        <div class="auth-switch" id="authSwitch">아직 계정이 없으신가요? <button type="button" id="authModeBtn">가입하기</button></div>
      </div>
    </div>
    <div class="overlay" id="showOverlay" role="dialog" aria-modal="true" aria-label="공연 상세"></div>`;
  }
  function footerHTML() {
    return `<footer class="footer"><div class="wrap"><div><strong>scene up</strong><br>공연과 배우, 그리고 당신의 취향을 연결합니다.</div><div>Home · Genres · Actors · Mypage<br>씬업 기획 디자인 기반 웹사이트</div></div></footer>`;
  }
  function updateHeaderUser() {
    const btn = $('#profileBtn'); if (!btn) return;
    const user = getUser();
    btn.innerHTML = user ? `<span class="avatar-dot">${user.name.slice(0,1)}</span><span>${user.name}</span>` : '<span class="avatar-dot">◯</span><span>로그인</span>';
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
    if (remember) { storage.set('user', user); sessionStorage.removeItem('sceneup:user'); }
    else { storage.remove('user'); sessionStorage.setItem('sceneup:user', JSON.stringify(user)); }
  }
  function logout() { storage.remove('user'); sessionStorage.removeItem('sceneup:user'); toast('로그아웃되었습니다.'); refreshDynamic(); }

  function renderSearchKeywords() {
    const recent = storage.get('recentSearches', ['알라딘','고민시']);
    const popular = ['알라딘','레베카','고민시','로맨스','뮤지컬','대학로'];
    $('#recentKeywords').innerHTML = recent.length ? recent.map(k=>`<button data-keyword="${k}">${k}</button>`).join('') : '<p class="muted">최근 검색어가 없습니다.</p>';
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
    const shows = DATA.shows.filter(s=>[s.title,s.subtitle,s.venue,s.type,genreById(s.genre).name].join(' ').toLowerCase().includes(q));
    const actors = DATA.actors.filter(a=>[a.name,a.role].join(' ').toLowerCase().includes(q));
    box.innerHTML = [
      ...shows.map(s=>`<button class="result-item" data-result-show="${s.id}"><span><strong>${s.title}</strong><span>${s.type} · ${genreById(s.genre).name} · ${s.venue}</span></span><span>★ ${s.rating.toFixed(1)}</span></button>`),
      ...actors.map(a=>`<button class="result-item" data-result-actor="${a.id}"><span><strong>${a.name}</strong><span>${a.role}</span></span><span>Actors →</span></button>`)
    ].join('') || '<div class="empty">검색 결과가 없습니다. 다른 키워드로 검색해보세요.</div>';
    $$('[data-result-show]',box).forEach(btn=>btn.addEventListener('click',()=>{closeOverlays();openShow(btn.dataset.resultShow);}));
    $$('[data-result-actor]',box).forEach(btn=>btn.addEventListener('click',()=>{location.href=`actors.html#${btn.dataset.resultActor}`;}));
  }
  function openShow(id) {
    const show = showById(id); if (!show) return;
    const fav = favorites().includes(id);
    const today = new Date(); const defaultDate = new Date(today.getTime()+86400000*7).toISOString().slice(0,10);
    $('#showOverlay').innerHTML = `<div class="detail-modal">
      <button class="modal-close" data-close-overlay aria-label="닫기" style="z-index:3;color:#fff">×</button>
      <div class="poster detail-poster" style="${posterStyle(show)}"><span class="poster-type">${show.type} · ${genreById(show.genre).name}</span><span class="poster-motif">${show.motif}</span><span><span class="poster-title">${show.title}</span><span class="poster-sub">${show.subtitle}</span></span></div>
      <div class="detail-copy"><p class="eyebrow">${show.type} · ${genreById(show.genre).name}</p><h2>${show.title}</h2><p>${show.long}</p>
        <div class="detail-info"><div><span>공연장</span>${show.venue}</div><div><span>공연 기간</span>${show.date}</div><div><span>공연 시간</span>${show.time}</div><div><span>평점 / 가격</span>★ ${show.rating.toFixed(1)} · ${money(show.price)}~</div></div>
        <div class="reserve-row"><input class="field" id="reserveDate" type="date" value="${defaultDate}"><select class="field" id="reserveQty"><option value="1">1매</option><option value="2">2매</option><option value="3">3매</option><option value="4">4매</option></select></div>
        <div class="hero-actions" style="margin-top:0"><button class="btn btn-purple" id="reserveBtn">예매하기</button><button class="btn btn-ghost" id="detailFavBtn">${fav?'♥ 찜 취소':'♡ 찜하기'}</button></div>
      </div></div>`;
    openOverlay('#showOverlay');
    $('[data-close-overlay]', $('#showOverlay')).addEventListener('click', closeOverlays);
    $('#detailFavBtn').addEventListener('click',()=>{toggleFavorite(id);openShow(id);});
    $('#reserveBtn').addEventListener('click',()=>{
      if (!getUser()) { closeOverlays(); openAuth('login'); toast('예매하려면 먼저 로그인해주세요.'); return; }
      const list = reservations();
      const qty = Number($('#reserveQty').value);
      list.unshift({id:`r-${Date.now()}`,showId:id,date:$('#reserveDate').value,time:show.time,qty,seat:`${1+Math.floor(Math.random()*2)}층 ${1+Math.floor(Math.random()*8)}열 ${1+Math.floor(Math.random()*24)}번`,status:'예매 완료'});
      storage.set('reservations',list); closeOverlays(); toast(`${show.title} ${qty}매 예매가 완료되었습니다.`);
      if (page==='mypage') renderMypage();
    });
  }

  function renderHome(scroll=true) {
    const todayShows = [...DATA.shows].sort((a,b)=>b.rating-a.rating).slice(0,5);
    $('#todayList').innerHTML = todayShows.slice(1).map(s=>`<button class="today-item" data-open-show="${s.id}"><span class="today-time">${s.time}</span><span><h3>${s.title}</h3><p>${s.venue} · ${genreById(s.genre).name}</p></span></button>`).join('');
    $('#topGrid').innerHTML = [...DATA.shows].sort((a,b)=>a.rank-b.rank).slice(0,10).map(s=>showCard(s,true)).join('');
    $('#genreChips').innerHTML = DATA.genres.map(g=>`<a class="chip" href="genres.html#${g.id}">${g.name}</a>`).join('');
    bindShowCards();
  }
  let currentGenre = location.hash.replace('#','') || 'drama';
  if (!genreById(currentGenre)) currentGenre = 'drama';
  function renderGenres() {
    $('#genreRail').innerHTML = DATA.genres.map(g=>`<button class="genre-tile ${g.id===currentGenre?'active':''}" data-genre="${g.id}" data-motif="${g.name.slice(0,1)}" style="--g1:${g.theme};--g2:#050507"><span>${g.name}</span></button>`).join('');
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
    const list = DATA.shows.filter(s=>s.genre===id);
    $('#genreCount').textContent = `${list.length}개의 공연`;
    $('#genreGrid').innerHTML = list.length ? list.map(s=>showCard(s)).join('') : '<div class="empty">이 장르의 공연을 준비 중입니다.</div>';
    bindShowCards($('#genreGrid'));
  }

  let currentActor = location.hash.replace('#','') || 'go-minsi';
  if (!actorById(currentActor)) currentActor = 'go-minsi';
  function renderActors() {
    const side = DATA.actors.filter(a=>a.id!==currentActor);
    const left = side.slice(0,4), right = side.slice(4,8);
    const circle = a => `<button class="actor-circle ${a.id===currentActor?'active':''}" data-actor="${a.id}" aria-label="${a.name} 선택"><img src="${a.image}" alt="${a.name}"></button>`;
    $('#actorOrbits').innerHTML = `${left.map(circle).join('')}<div class="actor-center"><img id="actorCenterImg" src="${actorById(currentActor).image}" alt="${actorById(currentActor).name}"></div>${right.map(circle).join('')}`;
    $$('[data-actor]').forEach(btn=>{
      btn.addEventListener('mouseenter',()=>previewActor(btn.dataset.actor));
      btn.addEventListener('focus',()=>previewActor(btn.dataset.actor));
      btn.addEventListener('click',()=>selectActor(btn.dataset.actor));
    });
    updateActorDetail(currentActor);
  }
  function previewActor(id) {
    const actor = actorById(id); if (!actor) return;
    $('#actorCenterImg').src = actor.image; $('#actorCenterImg').alt = actor.name;
    const idx = DATA.actors.findIndex(a=>a.id===id);
    $('#actorProgressBar').style.width = `${((idx+1)/DATA.actors.length)*100}%`;
    $('#actorQuestion').innerHTML = `당신의 최애는 <span>${actor.name}</span>인가요?`;
  }
  function selectActor(id) {
    currentActor = id; history.replaceState(null,'',`#${id}`); renderActors();
    $('#actorDetail').scrollIntoView({behavior:'smooth',block:'start'});
  }
  function updateActorDetail(id) {
    const actor = actorById(id); const fav = favoriteActors().includes(id);
    previewActor(id);
    $('#actorDetail').innerHTML = `
      <div class="actor-hero-card"><img src="${actor.detailImage || actor.image}" alt="${actor.name}">
        <div class="actor-hero-copy"><p class="eyebrow">${actor.role}</p><h2>${actor.name}</h2><p>${actor.desc}</p>
        <div class="actor-actions"><button class="btn btn-purple" id="actorFavBtn">${fav?'♥ 최애 배우':'♡ 최애로 등록'}</button><a class="btn btn-ghost" href="genres.html">출연작 보러 가기</a></div></div>
      </div>
      <div class="works-panel">${actor.worksImage?`<img src="${actor.worksImage}" alt="${actor.name} 주요 작품">`:`<img src="${actor.image}" alt="${actor.name}">`}
        <div class="works-copy"><h3>주요 작품</h3><div class="works-grid">${actor.works.map(([year,title])=>`<div class="work-item"><strong>${year}</strong><p>${title}</p></div>`).join('')}</div></div>
      </div>
      <div class="scenes"><h3>주요 장면</h3><div class="scene-grid">
        ${(actor.scenes.length?actor.scenes:[actor.image,actor.image,actor.image,actor.image,actor.image,actor.image]).map((src,i)=>`<article class="scene-card"><img src="${src}" alt="${actor.sceneTitle} 장면 ${i+1}"><div><strong>${actor.sceneTitle}</strong><span>${actor.sceneRole}</span></div></article>`).join('')}
      </div></div>`;
    $('#actorFavBtn').addEventListener('click',()=>{
      const list=favoriteActors(); const idx=list.indexOf(id);
      if(idx>=0){list.splice(idx,1);toast('최애 배우에서 해제했습니다.');}else{list.push(id);toast(`${actor.name} 배우를 최애로 등록했습니다.`);}
      storage.set('favoriteActors',list); updateActorDetail(id);
    });
  }
  function bindActorSearch() {
    const input = $('#actorSearchInput'); if (!input) return;
    input.addEventListener('input',()=>{
      const q=input.value.trim().toLowerCase();
      $$('[data-actor]').forEach(btn=>{
        const actor=actorById(btn.dataset.actor);
        btn.style.display = !q || actor.name.toLowerCase().includes(q) || actor.role.toLowerCase().includes(q) ? '' : 'none';
      });
    });
    $('#actorSearchBtn').addEventListener('click',()=>{
      const q=input.value.trim().toLowerCase();
      const found=DATA.actors.find(a=>a.name.toLowerCase().includes(q)||a.role.toLowerCase().includes(q));
      if(found) selectActor(found.id); else toast('찾으시는 배우가 없습니다.');
    });
  }

  function renderMypage() {
    const root = $('#mypageRoot'); if (!root) return;
    const user = getUser();
    if (!user) {
      root.innerHTML = `<div class="panel" style="text-align:center;padding:70px 26px"><p class="eyebrow">Mypage</p><h2 style="font-size:36px">로그인 후 마이페이지를 확인하세요</h2><p style="color:var(--muted);line-height:1.7">찜한 공연, 예매 내역, 쿠폰과 후기를 한곳에서 관리할 수 있습니다.</p><button class="btn btn-purple" id="mypageLoginBtn">로그인하기</button></div>`;
      $('#mypageLoginBtn').addEventListener('click',()=>openAuth('login')); return;
    }
    const favShows = favorites().map(showById).filter(Boolean);
    const favActors = favoriteActors().map(actorById).filter(Boolean);
    const res = reservations(); const revs = reviews();
    root.innerHTML = `
      <section class="profile-card"><div class="profile-main"><span class="avatar-dot">${user.name.slice(0,1)}</span><div><h1>${user.name}님 안녕하세요</h1><p>${user.email}</p></div></div>
        <div class="profile-stat"><strong>1,000</strong><span>포인트</span></div><div class="profile-stat"><strong>2개</strong><span>보유 쿠폰</span></div><div class="profile-stat"><strong>${res.length}건</strong><span>예매 내역</span></div></section>
      <div class="my-grid">
        <section class="panel"><h2>포인트 및 쿠폰</h2><div class="coupon-grid">
          <div class="coupon"><strong>5,000원</strong><p>씬업 회원가입 기념 쿠폰<br>50,000원 이상 구매 시 사용 가능</p><button class="btn btn-small btn-purple" data-coupon>사용하기</button></div>
          <div class="coupon"><strong>10%</strong><p>연말 공연 할인 쿠폰<br>일부 공연 제외</p><button class="btn btn-small btn-purple" data-coupon>사용하기</button></div>
          <div class="coupon"><strong>1,000P</strong><p>후기 작성 포인트<br>마이페이지에서 사용 가능</p><button class="btn btn-small btn-purple" data-coupon>사용하기</button></div>
        </div><p style="color:var(--muted)">누적 구매금 : 200,000원</p><button class="btn btn-ghost btn-small" id="logoutBtn">로그아웃</button></section>
        <section class="panel"><h2>찜한 공연</h2>${favShows.length?favShows.map(s=>`<div class="list-item"><div><h3>${s.title}</h3><p>${s.venue} · ${s.date}</p></div><button class="btn btn-small btn-ghost" data-open-show="${s.id}">보기</button></div>`).join(''):'<p style="color:var(--muted)">아직 찜한 공연이 없습니다.</p>'}
          <h2 style="margin-top:30px">최애 배우</h2>${favActors.length?favActors.map(a=>`<div class="list-item"><div><h3>${a.name}</h3><p>${a.role}</p></div><a class="btn btn-small btn-ghost" href="actors.html#${a.id}">보기</a></div>`).join(''):'<p style="color:var(--muted)">아직 등록한 최애 배우가 없습니다.</p>'}</section>
        <section class="panel"><h2>예약 내역</h2>${res.length?res.map(r=>{const s=showById(r.showId);return `<div class="list-item"><div><span class="badge">${r.status}</span><h3 style="margin-top:8px">${s?.title||'공연'}</h3><p>${r.date} ${r.time} · ${r.qty}매 · ${r.seat}</p></div><button class="btn btn-small btn-danger" data-cancel-res="${r.id}">예매 취소</button></div>`}).join(''):'<p style="color:var(--muted)">예매 내역이 없습니다.</p>'}</section>
        <section class="panel"><h2>내가 남긴 소중한 후기</h2>
          <form class="review-form" id="reviewForm"><select class="field" id="reviewShow">${DATA.shows.map(s=>`<option value="${s.id}">${s.title}</option>`).join('')}</select>
          <textarea class="field" id="reviewText" placeholder="관람 후기를 남겨주세요" required></textarea>
          <div class="form-row"><select class="field" id="reviewSort"><option value="new">최신 순</option><option value="old">오래된 순</option><option value="name">가나다 순</option></select><button class="btn btn-purple" type="submit">후기 등록</button></div></form>
          <div id="reviewList"></div></section>
        <section class="panel"><h2>알림 및 공지사항</h2>${DATA.notices.map(n=>`<div class="list-item"><div><h3>${n.title}</h3><p>${n.body}</p></div><span class="badge">${n.date}</span></div>`).join('')}</section>
        <section class="panel"><h2>그동안 보셨던 관람</h2>${res.slice(0,3).map(r=>{const s=showById(r.showId);return `<div class="list-item"><div><h3>${s?.title||'공연'}</h3><p>${r.date} · ${s?.venue||''}</p></div><span class="badge">관람 예정</span></div>`}).join('') || '<p style="color:var(--muted)">관람 기록이 없습니다.</p>'}</section>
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
      if(sort==='name') list.sort((a,b)=>(showById(a.showId)?.title||'').localeCompare(showById(b.showId)?.title||'','ko'));
      $('#reviewList').innerHTML = list.length ? list.map(r=>`<div class="list-item"><div><h3>${showById(r.showId)?.title||'공연'}</h3><p>${r.text}</p><p>${r.date}</p></div><button class="btn btn-small btn-danger" data-delete-review="${r.id}">삭제</button></div>`).join('') : '<p style="color:var(--muted)">작성한 후기가 없습니다.</p>';
      $$('[data-delete-review]').forEach(btn=>btn.addEventListener('click',()=>{storage.set('reviews',reviews().filter(r=>r.id!==btn.dataset.deleteReview));renderReviews();toast('후기를 삭제했습니다.');}));
    };
    renderReviews(); $('#reviewSort').addEventListener('change',renderReviews);
    $('#reviewForm').addEventListener('submit',e=>{e.preventDefault();const list=reviews();list.unshift({id:`rev-${Date.now()}`,showId:$('#reviewShow').value,text:$('#reviewText').value.trim(),date:new Date().toISOString().slice(0,10)});storage.set('reviews',list);$('#reviewText').value='';renderReviews();toast('후기가 등록되었습니다.');});
  }

  function init() {
    document.body.insertAdjacentHTML('afterbegin', headerHTML());
    document.body.insertAdjacentHTML('beforeend', footerHTML());
    $('#mobileMenuBtn').addEventListener('click',()=>$('#mainNav').classList.toggle('open'));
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
      $('#heroPlayBtn')?.addEventListener('click',()=>toast('알라딘 하이라이트 영상이 준비 중입니다.'));
      $('#heroInfoBtn')?.addEventListener('click',()=>openShow('aladdin'));
      $('#todayMainBtn')?.addEventListener('click',()=>openShow('aladdin'));
    }
    if (page==='genres') renderGenres();
    if (page==='actors') { renderActors(); bindActorSearch(); }
    if (page==='mypage') renderMypage();
    window.addEventListener('hashchange',()=>{
      const id=location.hash.replace('#','');
      if(page==='genres' && genreById(id)) selectGenre(id,false);
      if(page==='actors' && actorById(id)) selectActor(id);
    });
  }
  document.addEventListener('DOMContentLoaded',init);
})();
