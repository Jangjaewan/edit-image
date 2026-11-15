/* MailMap 프로토타입
   - 서버/API 없음. 샘플 이미지와 최근 작업은 모두 mock data.
   - 화면: #home → #editor → #preview (hash 라우팅) */
(function () {
  'use strict';

  const MAX_AREAS = 4;
  const TARGET_W = 750;
  const MIN_SLICE = 40;
  const MIN_AREA = 10;
  const ZOOMS = [0.25, 0.4, 0.6, 1];
  const FONT = '"Noto Sans KR", "Malgun Gothic", "Apple SD Gothic Neo", sans-serif';
  const CLIENT_LABEL = { naver: '네이버 메일', daum: '다음 메일', gmail: 'Gmail' };

  /* ---------- mock data ---------- */
  const THEMES = {
    fall: {
      bg: '#F3EEE6', band: '#E6DED1', soft: '#D6CAB6', ink: '#1F1D1A', muted: '#6B645A', accent: '#B4532A',
      title1: '가을 시즌 오프', title2: '최대 50%', date: '10.17 – 10.23',
      product: '[상품명] 울 블렌드 코트', cta: '기획전 바로가기', tiles: ['아우터', '니트'],
    },
    newin: {
      bg: '#E9EEF0', band: '#D8E1E5', soft: '#BCCBD2', ink: '#17222A', muted: '#56656E', accent: '#2D5D7B',
      title1: '이번 주 신상품', title2: 'NEW IN', date: '10.10 – 10.16',
      product: '[상품명] 코튼 오버핏 셔츠', cta: '신상품 보러 가기', tiles: ['셔츠', '팬츠'],
    },
    notice: {
      bg: '#F1ECE4', band: '#E2D9CC', soft: '#CDBDA8', ink: '#241C15', muted: '#6E6256', accent: '#7A4B2A',
      title1: '추석 연휴', title2: '배송 안내', date: '09.28 – 10.03',
      product: '[안내] 연휴 전 마지막 출고일', cta: '자세히 보기', tiles: ['고객센터', '주문 조회'],
    },
  };
  const HERO = { x1: 60, y1: 800, x2: 690, y2: 1260 };
  const CTA = { x1: 215, y1: 1960, x2: 535, y2: 2080 };
  const TILE1 = { x1: 60, y1: 2330, x2: 360, y2: 2630 };
  const TILE2 = { x1: 390, y1: 2330, x2: 690, y2: 2630 };

  const RECENT = [
    {
      id: 'r1', name: '1017_가을시즌오프', date: '2026.10.17', theme: 'fall',
      prefix: 'mail_1017', base: 'https://cdn.example.com/mail/1017/',
      areas: [
        { ...HERO, url: 'https://example.com/product/coat', alt: '울 블렌드 코트 상세 보기' },
        { ...CTA, url: '', alt: '기획전 바로가기' },
      ],
    },
    {
      id: 'r2', name: '1010_신상품입고', date: '2026.10.10', theme: 'newin',
      prefix: 'mail_1010', base: 'https://cdn.example.com/mail/1010/',
      areas: [
        { ...HERO, url: 'https://example.com/product/shirt', alt: '코튼 오버핏 셔츠 상세 보기' },
        { ...CTA, url: 'https://example.com/new', alt: '신상품 보러 가기' },
        { ...TILE1, url: 'https://example.com/category/shirts', alt: '셔츠 카테고리' },
        { ...TILE2, url: 'https://example.com/category/pants', alt: '팬츠 카테고리' },
      ],
    },
    {
      id: 'r3', name: '0926_추석배송안내', date: '2026.09.26', theme: 'notice',
      prefix: 'mail_0926', base: 'https://cdn.example.com/mail/0926/',
      areas: [{ ...CTA, url: 'https://example.com/notice/chuseok', alt: '배송 안내 자세히 보기' }],
    },
  ];

  /* ---------- 상태 ---------- */
  const state = {
    view: 'home',
    source: null, name: '', ext: 'jpg', w: 0, h: 0,
    bounds: [], areas: [], sliceAlts: ['', '', '', ''],
    baseUrl: '', prefix: 'mail',
    selected: null, tool: 'rect', zoom: 0.4, nextId: 1,
    bannerDismissed: false,
    client: 'naver', showAreas: true,
    manual: { naver: false, daum: false, gmail: false },
  };
  let drag = null;
  let draft = null;
  let msgTimer = 0;
  let toastTimer = 0;

  /* ---------- 유틸 ---------- */
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const pad2 = (n) => String(n).padStart(2, '0');
  const escHtml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const escAttr = (s) => escHtml(s).replace(/"/g, '&quot;');
  const reduceMotion = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ICON_X = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"></path></svg>';

  /* ---------- 좌표 / 조각 ---------- */
  const sliceTop = (i) => (i === 0 ? 0 : state.bounds[i - 1]);
  const sliceBottom = (i) => (i === 3 ? state.h : state.bounds[i]);
  const sliceH = (i) => sliceBottom(i) - sliceTop(i);
  function sliceOf(y) {
    for (let i = 0; i < 3; i++) if (y < state.bounds[i]) return i;
    return 3;
  }
  const areaSlice = (a) => sliceOf(a.y1);
  const findArea = (id) => state.areas.find((a) => a.id === id);
  const areaNo = (id) => state.areas.findIndex((a) => a.id === id) + 1;
  function relCoords(a) {
    const t = sliceTop(areaSlice(a));
    return [a.x1, a.y1 - t, a.x2, a.y2 - t].map(Math.round);
  }
  const areasInSlice = (i) => state.areas.filter((a) => areaSlice(a) === i);
  const codeOrderedAreas = () => [0, 1, 2, 3].flatMap(areasInSlice);

  /* ---------- 검증 ---------- */
  const URL_RE = /^https?:\/\/[^\s"<>]+\.[^\s"<>]+/i;
  function urlError(u) {
    if (!u.trim()) return 'URL을 입력해야 코드를 만들 수 있어요';
    if (!URL_RE.test(u.trim())) return 'http:// 또는 https://로 시작하는 주소를 넣어 주세요';
    return '';
  }
  const altError = (s) => (s.trim() ? '' : '이미지가 안 보일 때 표시할 문구(alt)를 넣어 주세요');
  const areaValid = (a) => !urlError(a.url) && !altError(a.alt);
  const invalidAreas = () => state.areas.filter((a) => !areaValid(a));

  /* ---------- 샘플 이미지 (mock) ---------- */
  function drawSample(t, width) {
    const k = width / TARGET_W;
    const c = document.createElement('canvas');
    c.width = width;
    c.height = Math.round(3000 * k);
    const g = c.getContext('2d');
    g.scale(k, k);
    const font = (w, px) => `${w} ${px}px ${FONT}`;

    g.fillStyle = t.bg; g.fillRect(0, 0, 750, 3000);
    // 01 헤더
    g.textAlign = 'left';
    g.fillStyle = t.ink; g.font = font(700, 26); g.fillText('[브랜드명]', 60, 96);
    g.fillRect(60, 128, 630, 2);
    g.font = font(700, 92); g.fillText(t.title1, 56, 330);
    g.fillStyle = t.accent; g.font = font(700, 118); g.fillText(t.title2, 52, 470);
    g.fillStyle = t.muted; g.font = font(500, 34); g.fillText(t.date, 60, 560);
    g.font = font(400, 22); g.fillText('프로토타입용 예시 이미지', 60, 680);
    // 02 대표 상품
    g.fillStyle = t.soft; g.fillRect(60, 800, 630, 460);
    g.textAlign = 'center';
    g.fillStyle = t.muted; g.font = font(500, 30); g.fillText('[대표 상품 이미지]', 375, 1040);
    g.textAlign = 'left';
    g.fillStyle = t.ink; g.font = font(700, 36); g.fillText(t.product, 60, 1340);
    g.fillStyle = t.accent; g.font = font(700, 32); g.fillText('[가격]', 60, 1400);
    // 03 CTA
    g.textAlign = 'center';
    g.fillStyle = t.ink; g.font = font(700, 44); g.fillText('한정 수량으로 준비했어요', 375, 1700);
    g.fillStyle = t.muted; g.font = font(400, 28); g.fillText('기간 안에만 만날 수 있는 구성이에요', 375, 1770);
    g.fillStyle = t.ink; g.fillRect(215, 1960, 320, 120);
    g.fillStyle = '#FFFFFF'; g.font = font(700, 32); g.fillText(t.cta + '  →', 375, 2031);
    // 04 카테고리 + 푸터
    g.fillStyle = t.band; g.fillRect(0, 2250, 750, 750);
    [[60, t.tiles[0]], [390, t.tiles[1]]].forEach(([x, label]) => {
      g.fillStyle = t.soft; g.fillRect(x, 2330, 300, 300);
      g.fillStyle = t.ink; g.font = font(700, 34); g.fillText(label + ' →', x + 150, 2492);
    });
    g.fillStyle = t.muted; g.font = font(400, 20);
    g.fillText('수신을 원하지 않으면 [수신거부]를 눌러 주세요', 375, 2780);
    g.fillText('[회사명] · [주소] · [고객센터 번호]', 375, 2816);
    return c;
  }

  const fontsReady = (document.fonts && document.fonts.load)
    ? Promise.race([
      Promise.all([
        document.fonts.load(`700 40px "Noto Sans KR"`),
        document.fonts.load(`500 20px "Noto Sans KR"`),
        document.fonts.load(`400 20px "Noto Sans KR"`),
      ]),
      new Promise((r) => setTimeout(r, 2500)),
    ]).catch(() => {})
    : Promise.resolve();

  /* ---------- 프로젝트 열기 ---------- */
  const mime = () => (state.ext === 'png' ? 'image/png' : 'image/jpeg');

  function openProject(opts) {
    const src = opts.source;
    state.source = src;
    state.name = opts.name;
    state.ext = opts.ext || 'jpg';
    state.w = src.naturalWidth || src.width;
    state.h = src.naturalHeight || src.height;
    state.bounds = [1, 2, 3].map((k) => Math.round((state.h * k) / 4));
    state.nextId = 1;
    state.areas = (opts.areas || []).map((a) => ({ id: state.nextId++, ...a }));
    state.sliceAlts = ['', '', '', ''];
    state.prefix = opts.prefix || 'mail';
    state.baseUrl = opts.baseUrl || 'https://cdn.example.com/mail/';
    state.selected = null;
    state.tool = state.areas.length ? 'select' : 'rect';
    state.zoom = 0.4;
    state.bannerDismissed = false;
    state.manual = { naver: false, daum: false, gmail: false };
    $$('[data-manual]').forEach((cb) => { cb.checked = false; });

    refreshSrc();
    $('#inBase').value = state.baseUrl;
    $('#inPrefix').value = state.prefix;
    renderSliceAlts();
    renderAreaList();
    setTab('props');
    go('editor');
    $('#canvasScroll').scrollTop = 0;
  }

  function refreshSrc() {
    $('#stageImg').src = state.source instanceof HTMLCanvasElement
      ? state.source.toDataURL(mime(), 0.92)
      : state.source.src;
  }

  function resizeTo750() {
    const k = TARGET_W / state.w;
    const c = document.createElement('canvas');
    c.width = TARGET_W;
    c.height = Math.round(state.h * k);
    const g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(state.source, 0, 0, c.width, c.height);
    state.areas.forEach((a) => {
      a.x1 = Math.round(a.x1 * k); a.y1 = Math.round(a.y1 * k);
      a.x2 = Math.round(a.x2 * k); a.y2 = Math.round(a.y2 * k);
    });
    state.bounds = state.bounds.map((b) => Math.round(b * k));
    state.source = c;
    state.w = c.width;
    state.h = c.height;
    state.bannerDismissed = true;
    refreshSrc();
    renderAreaList();
    renderEditor();
    renderCrumb();
    toast(`750 × ${state.h}px로 줄였어요`);
  }

  /* ---------- 라우팅 ---------- */
  // 화면을 바로 바꾸고, 뒤로가기용으로 hash도 맞춘다 (hashchange 중복 렌더는 건너뜀)
  let skipHash = false;
  function go(view) {
    if (location.hash !== '#' + view) {
      skipHash = true;
      location.hash = view;
    }
    route();
  }

  function route() {
    let v = location.hash.replace('#', '') || 'home';
    if (!['home', 'editor', 'preview'].includes(v)) v = 'home';
    if (v !== 'home' && !state.source) v = 'home';
    state.view = v;
    $$('.view').forEach((el) => { el.hidden = el.dataset.view !== v; });
    $('#actEditor').hidden = v !== 'editor';
    $('#actPreview').hidden = v !== 'preview';
    if (v === 'home') renderHome();
    if (v === 'editor') renderEditor();
    if (v === 'preview') renderPreview();
    renderCrumb();
    renderActions();
  }

  function renderCrumb() {
    const c = $('#crumb');
    if (state.view === 'editor') c.textContent = `${state.name} · ${state.w} × ${state.h}`;
    else if (state.view === 'preview') c.textContent = `메일 미리보기 · ${state.name}`;
    else c.textContent = '';
  }

  /* ---------- 홈 ---------- */
  function renderHome() {
    $('#resume').hidden = !state.source;
    if (state.source) $('#resumeName').textContent = state.name;
  }

  function renderRecent(withThumbs) {
    $('#recentList').innerHTML = RECENT.map((r) => {
      const thumb = withThumbs ? drawSample(THEMES[r.theme], 120).toDataURL('image/jpeg', 0.8) : '';
      return `<li><button type="button" class="rcard" data-recent="${r.id}">
        ${thumb ? `<img class="rthumb" src="${thumb}" alt="">` : '<span class="rthumb"></span>'}
        <span class="rmeta">
          <span class="rname">${escHtml(r.name)}</span>
          <span class="rsub">${r.date} · 링크 ${r.areas.length}/4</span>
        </span>
      </button></li>`;
    }).join('');
  }

  function handleFile(file) {
    if (!file) return;
    if (!/^image\/(png|jpeg)$/.test(file.type)) {
      toast('JPG 또는 PNG 파일만 올릴 수 있어요');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        if (img.naturalHeight < MIN_SLICE * 4) {
          toast(`이미지 높이가 너무 낮아요. ${MIN_SLICE * 4}px 이상인 이미지를 올려 주세요`);
          return;
        }
        const base = file.name.replace(/\.[^.]+$/, '');
        openProject({
          source: img,
          name: file.name,
          ext: file.type === 'image/png' ? 'png' : 'jpg',
          prefix: base.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 30) || 'mail',
        });
      };
      img.onerror = () => toast('이미지를 읽지 못했어요. 다른 파일로 시도해 주세요');
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  /* ---------- 에디터 렌더링 ---------- */
  function renderEditor() {
    renderToolbar();
    renderBanner();
    renderStage();
    renderChips();
    renderAreaMeta();
    renderFileHint();
    renderCode();
    renderStatus();
    renderActions();
  }

  function renderToolbar() {
    $$('.tool[data-tool]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tool === state.tool)));
    $('#stage').className = 'stage tool-' + state.tool;
    const z = Math.round(state.zoom * 100) + '%';
    $('#btnZoom').textContent = z;
    $('#stZoom').textContent = z;
    renderCoach();
  }

  function renderCoach() {
    const coach = $('#coach');
    if (state.areas.length > 0 || drag) { coach.hidden = true; return; }
    coach.hidden = false;
    coach.innerHTML = state.tool === 'rect'
      ? '버튼이나 배너처럼 클릭이 필요한 곳을 드래그하세요'
      : '<kbd>R</kbd> 링크 도구를 고르고 클릭이 필요한 곳을 드래그하세요';
  }

  function renderBanner() {
    const show = state.w !== TARGET_W && !state.bannerDismissed;
    $('#resizeBanner').hidden = !show;
    if (show) $('#resizeText').textContent = `가로 ${state.w}px 이미지예요. 메일 폭 750px로 줄일까요? 링크 좌표도 함께 맞춰져요.`;
  }

  function renderStage() {
    const s = state.zoom;
    const stage = $('#stage');
    stage.style.width = state.w * s + 'px';
    stage.style.height = state.h * s + 'px';

    let html = '';
    state.bounds.forEach((b, i) => {
      html += `<div class="sline" data-b="${i}" style="top:${b * s}px"><button type="button" class="shandle" data-b="${i}" aria-label="분할선 ${i + 1} 이동"></button></div>`;
    });
    state.areas.forEach((a, i) => {
      const cls = ['area'];
      if (a.id === state.selected) cls.push('is-sel');
      if (!areaValid(a)) cls.push('is-warn');
      html += `<div class="${cls.join(' ')}" data-id="${a.id}" style="left:${a.x1 * s}px;top:${a.y1 * s}px;width:${(a.x2 - a.x1) * s}px;height:${(a.y2 - a.y1) * s}px">`
        + `<span class="abadge">${i + 1}</span>`
        + (a.id === state.selected ? `<span class="ahandle" data-resize="${a.id}"></span>` : '')
        + '</div>';
    });
    if (draft) {
      html += `<div class="area is-draft${draft.bad ? ' is-bad' : ''}" style="left:${draft.x1 * s}px;top:${draft.y1 * s}px;width:${(draft.x2 - draft.x1) * s}px;height:${(draft.y2 - draft.y1) * s}px"></div>`;
    }
    $('#overlay').innerHTML = html;

    $('#ruler').innerHTML = [0, 1, 2, 3].map((i) =>
      `<div class="rmark" style="top:${sliceTop(i) * s}px;height:${sliceH(i) * s}px"><b>${pad2(i + 1)}</b>${sliceH(i)}</div>`
    ).join('');
    $('#ruler').style.height = state.h * s + 'px';
  }

  function renderChips() {
    $('#sliceChips').innerHTML = [0, 1, 2, 3].map((i) => {
      const h = sliceH(i);
      if (i < 3) {
        return `<label class="chip"><span class="chip-k">${pad2(i + 1)}</span>`
          + `<input class="chip-in" id="chip-${i}" type="number" inputmode="numeric" min="${MIN_SLICE}" value="${h}" data-chip="${i}" aria-label="조각 ${i + 1} 높이"></label>`;
      }
      return `<div class="chip is-ro" title="나머지 높이로 자동 계산돼요"><span class="chip-k">04</span><span class="chip-v">${h}</span></div>`;
    }).join('');
  }

  function renderAreaList() {
    $('#areaList').innerHTML = state.areas.map((a, i) => {
      const id = a.id;
      const ue = urlError(a.url);
      const ae = altError(a.alt);
      return `<article class="acard${id === state.selected ? ' is-sel' : ''}" data-id="${id}">
        <div class="acard-head">
          <button type="button" class="acard-title" data-select="${id}">#${i + 1} · 조각 ${pad2(areaSlice(a) + 1)}</button>
          <span class="coords" data-coords="${id}" title="조각 기준 좌표 x1,y1,x2,y2">${relCoords(a).join(',')}</span>
          <button type="button" class="icon-btn" data-del="${id}" aria-label="링크 ${i + 1} 삭제">${ICON_X}</button>
        </div>
        <div class="field">
          <label for="url-${id}">URL</label>
          <input class="input" id="url-${id}" data-id="${id}" data-field="url" type="url" placeholder="https://" value="${escAttr(a.url)}" aria-invalid="${!!ue}" aria-describedby="url-err-${id}" autocomplete="off" spellcheck="false">
          <p class="err" id="url-err-${id}"${ue ? '' : ' hidden'}>${ue}</p>
        </div>
        <div class="field">
          <label for="alt-${id}">alt</label>
          <input class="input" id="alt-${id}" data-id="${id}" data-field="alt" type="text" placeholder="예: 기획전 바로가기" value="${escAttr(a.alt)}" aria-invalid="${!!ae}" aria-describedby="alt-err-${id}" autocomplete="off">
          <p class="err" id="alt-err-${id}"${ae ? '' : ' hidden'}>${ae}</p>
        </div>
      </article>`;
    }).join('');
    $('#areaEmpty').hidden = state.areas.length > 0;
    $('#areaCount').textContent = `${state.areas.length} / ${MAX_AREAS}`;
  }

  function renderAreaMeta() {
    state.areas.forEach((a, i) => {
      const c = $(`[data-coords="${a.id}"]`);
      if (c) c.textContent = relCoords(a).join(',');
      const t = $(`[data-select="${a.id}"]`);
      if (t) t.textContent = `#${i + 1} · 조각 ${pad2(areaSlice(a) + 1)}`;
    });
    $$('.acard').forEach((c) => c.classList.toggle('is-sel', Number(c.dataset.id) === state.selected));
  }

  function renderSliceAlts() {
    $('#sliceAlts').innerHTML = [0, 1, 2, 3].map((i) =>
      `<div class="field"><label for="salt-${i}">조각 ${pad2(i + 1)} alt</label>`
      + `<input class="input" id="salt-${i}" data-salt="${i}" type="text" autocomplete="off" value="${escAttr(state.sliceAlts[i])}" placeholder="비워 두면 alt=&quot;&quot;"></div>`
    ).join('');
  }

  function renderFileHint() {
    $('#fileHint').innerHTML = `저장 파일: <span class="mono">${escHtml(fileName(0))} ~ ${escHtml(fileName(3))}</span>`;
    $('#codeName').textContent = prefixClean() + '.html';
  }

  function renderStatus() {
    const bad = invalidAreas().length;
    $('#stCounts').innerHTML = `분할 4 · 링크 ${state.areas.length}/${MAX_AREAS}`
      + (bad ? ` · <span class="st-warn">입력 필요 ${bad}</span>` : '');
  }

  function renderActions() {
    const bad = invalidAreas().length;
    $$('.js-copy, .js-dlhtml').forEach((b) => {
      b.setAttribute('aria-disabled', String(bad > 0));
      if (bad) b.title = `URL이나 alt가 비어 있는 링크가 ${bad}개 있어요`;
      else b.removeAttribute('title');
    });
  }

  function renderAfterAreaChange() {
    renderStage();
    renderAreaMeta();
    renderCode();
    renderStatus();
    renderActions();
    renderCoach();
  }

  /* ---------- 상태 메시지 / 토스트 ---------- */
  function msg(text, kind) {
    const el = $('#stMsg');
    el.textContent = text;
    el.className = 'st-msg' + (kind === 'err' ? ' is-err' : '');
    clearTimeout(msgTimer);
    msgTimer = setTimeout(() => { el.textContent = ''; }, 4000);
  }

  function toast(text) {
    const el = $('#toast');
    el.textContent = text;
    el.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('is-on'), 2600);
  }

  /* ---------- 도구 / 선택 / 줌 ---------- */
  function setTool(t) {
    state.tool = t;
    renderToolbar();
  }

  function select(id, opt) {
    opt = opt || {};
    state.selected = id;
    renderStage();
    renderAreaMeta();
    renderCode();
    if (id && opt.scrollCard) {
      const c = $(`.acard[data-id="${id}"]`);
      if (c) c.scrollIntoView({ block: 'nearest' });
    }
    if (id && opt.scrollStage) {
      const el = $(`.area[data-id="${id}"]`);
      if (el) el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: reduceMotion() ? 'auto' : 'smooth' });
    }
  }

  function setZoom(z) {
    state.zoom = z;
    renderToolbar();
    renderStage();
  }
  function zoomStep(d) {
    const i = ZOOMS.indexOf(state.zoom);
    setZoom(ZOOMS[clamp((i < 0 ? 1 : i) + d, 0, ZOOMS.length - 1)]);
  }

  /* ---------- 링크 영역 / 분할선 조작 ---------- */
  function addArea(d) {
    const a = { id: state.nextId++, x1: d.x1, y1: d.y1, x2: d.x2, y2: d.y2, url: '', alt: '' };
    state.areas.push(a);
    state.selected = a.id;
    renderAreaList();
    renderAfterAreaChange();
    const n = state.areas.length;
    if (n >= MAX_AREAS && state.tool === 'rect') {
      setTool('select');
      msg('링크 4개를 모두 만들었어요. 선택 도구로 바꿨어요');
    } else {
      msg(`링크 ${n} 영역을 만들었어요. URL을 입력하세요`);
    }
    setTab('props');
    const input = $(`#url-${a.id}`);
    if (input) {
      input.scrollIntoView({ block: 'nearest' });
      input.focus({ preventScroll: true });
    }
  }

  function deleteArea(id) {
    const n = areaNo(id);
    state.areas = state.areas.filter((a) => a.id !== id);
    if (state.selected === id) state.selected = null;
    renderAreaList();
    renderAfterAreaChange();
    msg(`링크 ${n}을 삭제했어요`);
  }

  function trySetBoundary(i, y) {
    y = Math.round(y);
    const lo = sliceTop(i) + MIN_SLICE;
    const hi = sliceBottom(i + 1) - MIN_SLICE;
    if (y < lo || y > hi) return `조각 높이는 ${MIN_SLICE}px 이상이어야 하고, 옆 분할선을 넘을 수 없어요`;
    const hit = state.areas.find((a) => a.y1 < y && y < a.y2);
    if (hit) return `분할선이 링크 ${areaNo(hit.id)} 영역을 가로지를 수 없어요`;
    state.bounds[i] = y;
    return '';
  }

  function nearestBound(y) {
    let best = 0;
    state.bounds.forEach((b, i) => { if (Math.abs(b - y) < Math.abs(state.bounds[best] - y)) best = i; });
    return best;
  }

  function stagePoint(e) {
    const r = $('#stage').getBoundingClientRect();
    return {
      x: clamp(Math.round((e.clientX - r.left) / state.zoom), 0, state.w),
      y: clamp(Math.round((e.clientY - r.top) / state.zoom), 0, state.h),
    };
  }

  function onStageDown(e) {
    if (e.button !== 0) return;
    const p = stagePoint(e);
    const t = e.target;
    const hb = t.closest('[data-b]');
    const hr = t.closest('[data-resize]');
    const ha = t.closest('.area[data-id]');

    if (hb) {
      drag = { type: 'bound', i: Number(hb.dataset.b) };
    } else if (state.tool === 'slice') {
      drag = { type: 'bound', i: nearestBound(p.y) };
    } else if (hr) {
      const a = findArea(Number(hr.dataset.resize));
      drag = { type: 'resize', id: a.id, s: areaSlice(a) };
    } else if (ha) {
      const a = findArea(Number(ha.dataset.id));
      if (state.selected !== a.id) select(a.id, { scrollCard: true });
      drag = { type: 'move', id: a.id, p0: p, o: { ...a }, s: areaSlice(a) };
    } else if (state.tool === 'rect') {
      if (state.areas.length >= MAX_AREAS) {
        msg('링크는 최대 4개까지예요. 기존 영역을 지우고 다시 그려 주세요', 'err');
        return;
      }
      drag = { type: 'draw', p0: p };
      draft = null;
    } else {
      if (state.selected) select(null);
      return;
    }
    e.preventDefault();
    $('#stage').setPointerCapture(e.pointerId);
    renderCoach();
  }

  function onStageMove(e) {
    const p = stagePoint(e);
    $('#stCoord').textContent = `x ${p.x} · y ${p.y}`;
    if (!drag) return;

    if (drag.type === 'bound') {
      const i = drag.i;
      const y = clamp(p.y, sliceTop(i) + MIN_SLICE, sliceBottom(i + 1) - MIN_SLICE);
      if (y !== state.bounds[i]) {
        const err = trySetBoundary(i, y);
        if (err) msg(err, 'err');
        else { renderStage(); renderChips(); renderAreaMeta(); renderCode(); }
      }
    } else if (drag.type === 'draw') {
      const x1 = Math.min(drag.p0.x, p.x), x2 = Math.max(drag.p0.x, p.x);
      const y1 = Math.min(drag.p0.y, p.y), y2 = Math.max(drag.p0.y, p.y);
      draft = { x1, y1, x2, y2, bad: sliceOf(y1) !== sliceOf(Math.max(y1, y2 - 1)) };
      renderStage();
    } else if (drag.type === 'move') {
      const a = findArea(drag.id);
      const w = drag.o.x2 - drag.o.x1, h = drag.o.y2 - drag.o.y1;
      const x1 = clamp(drag.o.x1 + p.x - drag.p0.x, 0, state.w - w);
      const y1 = clamp(drag.o.y1 + p.y - drag.p0.y, sliceTop(drag.s), sliceBottom(drag.s) - h);
      Object.assign(a, { x1, y1, x2: x1 + w, y2: y1 + h });
      renderStage(); renderAreaMeta(); renderCode();
    } else if (drag.type === 'resize') {
      const a = findArea(drag.id);
      a.x2 = clamp(p.x, a.x1 + MIN_AREA, state.w);
      a.y2 = clamp(p.y, a.y1 + MIN_AREA, sliceBottom(drag.s));
      renderStage(); renderAreaMeta(); renderCode();
    }
  }

  function onStageUp(e, cancelled) {
    if (!drag) return;
    const d = drag;
    drag = null;
    if (d.type === 'draw') {
      const r = draft;
      draft = null;
      if (!cancelled && r && r.x2 - r.x1 >= MIN_AREA && r.y2 - r.y1 >= MIN_AREA) {
        if (r.bad) {
          msg('분할선에 걸친 영역은 만들 수 없어요. 한 조각 안에 그려 주세요', 'err');
          renderStage();
        } else {
          addArea(r);
        }
      } else {
        renderStage();
      }
    } else if (d.type === 'move' || d.type === 'resize') {
      const a = findArea(d.id);
      if (a) msg(`링크 ${areaNo(a.id)} · ${relCoords(a).join(',')}`);
    }
    renderCoach();
  }

  /* ---------- 코드 생성 ---------- */
  const prefixClean = () => (state.prefix.trim() || 'mail').replace(/[^A-Za-z0-9_-]/g, '_');
  const fileName = (i) => `${prefixClean()}_${pad2(i + 1)}.${state.ext}`;
  function normBase() {
    let b = state.baseUrl.trim();
    if (b && !b.endsWith('/')) b += '/';
    return b;
  }

  function codeLines(srcs) {
    const L = [];
    const p = prefixClean();
    const W = state.w;
    L.push({ t: `<table width="${W}" cellpadding="0" cellspacing="0" border="0" align="center" style="border-collapse:collapse;">` });
    for (let i = 0; i < 4; i++) {
      const map = `${p}_map${pad2(i + 1)}`;
      const areas = areasInSlice(i);
      L.push({ t: '  <tr>' });
      L.push({ t: '    <td style="padding:0;margin:0;line-height:0;font-size:0;">' });
      L.push({ t: `      <img src="${escAttr(srcs[i])}" width="${W}" height="${sliceH(i)}" alt="${escAttr(state.sliceAlts[i])}" border="0" style="display:block;border:0;"${areas.length ? ` usemap="#${map}"` : ''}>` });
      if (areas.length) {
        L.push({ t: `      <map name="${map}">` });
        areas.forEach((a) => {
          L.push({
            t: `        <area shape="rect" coords="${relCoords(a).join(',')}" href="${escAttr(a.url.trim())}" target="_blank" alt="${escAttr(a.alt)}">`,
            id: a.id,
          });
        });
        L.push({ t: '      </map>' });
      }
      L.push({ t: '    </td>' });
      L.push({ t: '  </tr>' });
    }
    L.push({ t: '</table>' });
    return L;
  }

  const publishedSrcs = () => [0, 1, 2, 3].map((i) => normBase() + fileName(i));
  const codeText = () => codeLines(publishedSrcs()).map((l) => l.t).join('\n');

  function renderCode() {
    if ($('#panelCode').hidden || state.view !== 'editor') return;
    const pre = $('#codeView');
    pre.innerHTML = codeLines(publishedSrcs()).map((l) =>
      `<span class="cl${l.id != null && l.id === state.selected ? ' is-hl' : ''}">${escHtml(l.t)}</span>`
    ).join('');
    const hl = $('.cl.is-hl', pre);
    if (hl) {
      const top = hl.offsetTop - pre.clientHeight / 2;
      pre.scrollTop = Math.max(0, top);
    }
  }

  function setTab(name) {
    const code = name === 'code';
    $('#tabProps').setAttribute('aria-selected', String(!code));
    $('#tabCode').setAttribute('aria-selected', String(code));
    $('#panelProps').hidden = code;
    $('#panelCode').hidden = !code;
    if (code) renderCode();
  }

  /* ---------- 내보내기 ---------- */
  function blockExport() {
    const bad = invalidAreas();
    if (!bad.length) return false;
    const a = bad[0];
    if (state.view !== 'editor') go('editor');
    setTab('props');
    select(a.id, { scrollCard: true, scrollStage: true });
    const field = urlError(a.url) ? 'url' : 'alt';
    const input = $(`#${field}-${a.id}`);
    if (input) input.focus({ preventScroll: true });
    msg(`URL이나 alt가 비어 있는 링크가 ${bad.length}개 있어요`, 'err');
    toast(`링크 ${areaNo(a.id)}의 ${field === 'url' ? 'URL' : 'alt'}를 먼저 입력해 주세요`);
    return true;
  }

  function copyCode() {
    if (blockExport()) return;
    const text = codeText();
    const done = () => {
      $$('.js-copy .lbl').forEach((l) => {
        const orig = l.dataset.orig || l.textContent;
        l.dataset.orig = orig;
        l.textContent = '복사됨';
        setTimeout(() => { l.textContent = orig; }, 1500);
      });
      toast('코드를 복사했어요. 메일 편집기의 HTML 모드에 붙여넣으세요');
    };
    const fallback = () => {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;';
      document.body.appendChild(ta);
      ta.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
      ta.remove();
      if (ok) { done(); return; }
      if (state.view !== 'editor') go('editor');
      setTab('code');
      const sel = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents($('#codeView'));
      sel.removeAllRanges();
      sel.addRange(range);
      toast('자동 복사가 막혀 있어요. 코드를 선택해 두었으니 Ctrl+C를 눌러 주세요');
    };
    try {
      navigator.clipboard.writeText(text).then(done, fallback);
    } catch (err) {
      fallback();
    }
  }

  function saveBlob(blob, name) {
    const a = document.createElement('a');
    const url = URL.createObjectURL(blob);
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  function sliceCanvas(i) {
    const c = document.createElement('canvas');
    c.width = state.w;
    c.height = sliceH(i);
    c.getContext('2d').drawImage(state.source, 0, sliceTop(i), state.w, sliceH(i), 0, 0, state.w, sliceH(i));
    return c;
  }

  function downloadImages() {
    [0, 1, 2, 3].forEach((i) => {
      setTimeout(() => {
        try { sliceCanvas(i).toBlob((b) => b && saveBlob(b, fileName(i)), mime(), 0.92); } catch (err) { /* 프로토타입: 무시 */ }
      }, i * 300);
    });
    toast(`${fileName(0)} ~ ${fileName(3)} 4장 저장을 시작했어요. Base URL 위치에 올려 주세요`);
  }

  function downloadHtml() {
    if (blockExport()) return;
    try { saveBlob(new Blob([codeText()], { type: 'text/html;charset=utf-8' }), prefixClean() + '.html'); } catch (err) { /* 프로토타입: 무시 */ }
    toast(`${prefixClean()}.html 저장을 시작했어요`);
  }

  /* ---------- 메일 미리보기 ---------- */
  function renderPreview() {
    const srcs = [0, 1, 2, 3].map((i) => sliceCanvas(i).toDataURL(mime(), 0.92));
    const body = $('#mailBody');
    body.innerHTML = `<div class="mb-inner" id="mbInner">${codeLines(srcs).map((l) => l.t).join('\n')}<div class="pv-layer" id="pvLayer"></div></div>`;
    body.scrollTop = 0;
    const imgs = $$('img', body);
    Promise.all(imgs.map((im) => (im.decode ? im.decode().catch(() => {}) : Promise.resolve())))
      .then(drawPreviewAreas);
    $('#mcSubject').textContent = '[광고] ' + state.name.replace(/\.[^.]+$/, '');
    renderClient();
    renderChecks();
    renderManual();
  }

  function drawPreviewAreas() {
    const inner = $('#mbInner');
    const layer = $('#pvLayer');
    if (!inner || !layer) return;
    layer.hidden = !state.showAreas;
    const ir = inner.getBoundingClientRect();
    const imgs = $$('img', inner);
    layer.innerHTML = state.areas.map((a, i) => {
      const im = imgs[areaSlice(a)];
      if (!im) return '';
      const r = im.getBoundingClientRect();
      const k = r.width / state.w;
      const [x1, y1, x2, y2] = relCoords(a);
      return `<div class="pv-ov${areaValid(a) ? '' : ' is-bad'}" data-ov="${a.id}" style="left:${r.left - ir.left + x1 * k}px;top:${r.top - ir.top + y1 * k}px;width:${(x2 - x1) * k}px;height:${(y2 - y1) * k}px"><span>${i + 1}</span></div>`;
    }).join('');
  }

  function renderClient() {
    $$('[data-client]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.client === state.client)));
    $('#mailClient').dataset.client = state.client;
    $('#mcApp').textContent = `${CLIENT_LABEL[state.client]} · PC 화면 예시`;
  }

  function renderChecks() {
    const noUrl = state.areas.filter((a) => urlError(a.url)).length;
    const noAlt = state.areas.filter((a) => altError(a.alt)).length;
    const baseOk = /^https?:\/\/\S+/.test(state.baseUrl.trim());
    const items = [
      { ok: state.areas.length > 0, text: state.areas.length ? `링크 영역 ${state.areas.length}개` : '링크 영역이 없어요. 이미지만 들어간 메일이 돼요', fix: 'area' },
      { ok: noUrl === 0, text: noUrl ? `URL이 없는 링크가 ${noUrl}개 있어요` : '모든 링크에 URL이 있어요', fix: 'invalid' },
      { ok: noAlt === 0, text: noAlt ? `alt가 없는 링크가 ${noAlt}개 있어요` : '모든 링크에 alt가 있어요', fix: 'invalid' },
      { ok: true, text: '모든 링크가 새 창으로 열려요 (target="_blank")' },
      { ok: true, text: '분할선에 걸친 링크가 없어요' },
      { ok: state.w === TARGET_W, text: state.w === TARGET_W ? '이미지 폭이 750px이에요' : `이미지 폭이 ${state.w}px이에요. 750px을 권장해요`, fix: 'resize' },
      { ok: baseOk, text: baseOk ? `이미지 주소: ${normBase()}` : 'Base URL을 http(s)://로 시작하게 입력해 주세요', fix: 'base' },
      { ok: true, text: '이미지 사이 틈을 막는 스타일을 넣었어요' },
    ];
    const pass = items.filter((x) => x.ok).length;
    $('#checkScore').textContent = `${pass}/${items.length}`;
    $('#autoChecks').innerHTML = items.map((x) =>
      `<li class="check ${x.ok ? 'is-ok' : 'is-fail'}">
        <span class="ck-ico" aria-hidden="true">${x.ok ? '✓' : '!'}</span>
        <span class="ck-text"><span class="sr-only">${x.ok ? '통과: ' : '확인 필요: '}</span>${escHtml(x.text)}${!x.ok && x.fix ? ` <button type="button" class="ck-fix" data-fix="${x.fix}">고치러 가기</button>` : ''}</span>
      </li>`
    ).join('');
  }

  function renderManual() {
    const n = Object.values(state.manual).filter(Boolean).length;
    $('#manualScore').textContent = `${n}/3`;
  }

  function fixFrom(kind) {
    if (kind === 'invalid') { blockExport(); return; }
    go('editor');
    if (kind === 'resize') {
      state.bannerDismissed = false;
      renderBanner();
    } else if (kind === 'base') {
      setTab('props');
      $('#inBase').focus();
    } else if (kind === 'area') {
      setTool('rect');
    }
  }

  /* ---------- 이벤트 연결 ---------- */
  function bind() {
    window.addEventListener('hashchange', () => {
      if (skipHash) { skipHash = false; return; }
      route();
    });

    document.addEventListener('click', (e) => {
      const nav = e.target.closest('[data-nav]');
      if (nav) { go(nav.dataset.nav); return; }
      if (e.target.closest('.js-copy')) { copyCode(); return; }
      if (e.target.closest('.js-dlhtml')) { downloadHtml(); return; }
    });
    $('#btnDlImages').addEventListener('click', downloadImages);

    // 홈
    const dz = $('#dropzone');
    const fi = $('#fileInput');
    dz.addEventListener('click', () => fi.click());
    fi.addEventListener('change', () => { handleFile(fi.files[0]); fi.value = ''; });
    ['dragenter', 'dragover'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.add('is-over'); }));
    ['dragleave', 'drop'].forEach((ev) => dz.addEventListener(ev, () => dz.classList.remove('is-over')));
    dz.addEventListener('drop', (e) => {
      e.preventDefault();
      handleFile(e.dataTransfer.files[0]);
    });
    window.addEventListener('dragover', (e) => e.preventDefault());
    window.addEventListener('drop', (e) => e.preventDefault());

    $('#sample750').addEventListener('click', () => fontsReady.then(() => openProject({
      source: drawSample(THEMES.fall, 750), name: 'sample_750x3000.jpg', prefix: 'mail',
      baseUrl: 'https://cdn.example.com/mail/1017/',
    })));
    $('#sample1080').addEventListener('click', () => fontsReady.then(() => openProject({
      source: drawSample(THEMES.fall, 1080), name: 'sample_1080x4320.jpg', prefix: 'mail',
      baseUrl: 'https://cdn.example.com/mail/1017/',
    })));
    $('#recentList').addEventListener('click', (e) => {
      const b = e.target.closest('[data-recent]');
      if (!b) return;
      const r = RECENT.find((x) => x.id === b.dataset.recent);
      fontsReady.then(() => openProject({
        source: drawSample(THEMES[r.theme], 750), name: r.name + '.jpg',
        areas: r.areas.map((a) => ({ ...a })), prefix: r.prefix, baseUrl: r.base,
      }));
    });

    // 도구바 / 줌
    $$('.tool[data-tool]').forEach((b) => b.addEventListener('click', () => setTool(b.dataset.tool)));
    $('#btnZoom').addEventListener('click', () => {
      const i = ZOOMS.indexOf(state.zoom);
      setZoom(ZOOMS[(i + 1) % ZOOMS.length]);
    });
    $('#zoomIn').addEventListener('click', () => zoomStep(1));
    $('#zoomOut').addEventListener('click', () => zoomStep(-1));
    $('#btnResize').addEventListener('click', resizeTo750);
    $('#btnKeep').addEventListener('click', () => {
      state.bannerDismissed = true;
      renderBanner();
      msg(`가로 ${state.w}px 그대로 코드를 만들어요`);
    });

    // 캔버스
    const stage = $('#stage');
    stage.addEventListener('pointerdown', onStageDown);
    stage.addEventListener('pointermove', onStageMove);
    stage.addEventListener('pointerup', (e) => onStageUp(e, false));
    stage.addEventListener('pointercancel', (e) => onStageUp(e, true));
    stage.addEventListener('pointerleave', () => { if (!drag) $('#stCoord').textContent = 'x – · y –'; });

    // 탭
    $('#tabProps').addEventListener('click', () => setTab('props'));
    $('#tabCode').addEventListener('click', () => setTab('code'));

    // 분할 칩
    $('#sliceChips').addEventListener('change', (e) => {
      const i = Number(e.target.dataset.chip);
      if (Number.isNaN(i)) return;
      const v = Math.round(Number(e.target.value));
      const err = Number.isFinite(v) ? trySetBoundary(i, sliceTop(i) + v) : '숫자를 입력해 주세요';
      if (err) msg(err, 'err');
      else msg(`조각 ${pad2(i + 1)} 높이를 ${v}px로 바꿨어요`);
      renderChips(); renderStage(); renderAreaMeta(); renderCode();
    });

    // 링크 카드
    const list = $('#areaList');
    list.addEventListener('input', (e) => {
      const f = e.target.dataset.field;
      if (!f) return;
      const a = findArea(Number(e.target.dataset.id));
      if (!a) return;
      a[f] = e.target.value;
      const err = f === 'url' ? urlError(a.url) : altError(a.alt);
      e.target.setAttribute('aria-invalid', String(!!err));
      const p = $(`#${f}-err-${a.id}`);
      p.textContent = err;
      p.hidden = !err;
      renderStage(); renderCode(); renderStatus(); renderActions();
    });
    list.addEventListener('focusin', (e) => {
      const id = Number(e.target.dataset.id);
      if (id && id !== state.selected) select(id);
    });
    list.addEventListener('click', (e) => {
      const s = e.target.closest('[data-select]');
      if (s) { select(Number(s.dataset.select), { scrollStage: true }); return; }
      const d = e.target.closest('[data-del]');
      if (d) deleteArea(Number(d.dataset.del));
    });

    // 내보내기 설정
    $('#inBase').addEventListener('input', (e) => { state.baseUrl = e.target.value; renderCode(); });
    $('#inPrefix').addEventListener('input', (e) => { state.prefix = e.target.value; renderFileHint(); renderCode(); });
    $('#sliceAlts').addEventListener('input', (e) => {
      const i = Number(e.target.dataset.salt);
      if (Number.isNaN(i)) return;
      state.sliceAlts[i] = e.target.value;
      renderCode();
    });

    // 미리보기
    $$('[data-client]').forEach((b) => b.addEventListener('click', () => { state.client = b.dataset.client; renderClient(); drawPreviewAreas(); }));
    $('#showAreas').addEventListener('change', (e) => { state.showAreas = e.target.checked; drawPreviewAreas(); });
    $('#mailBody').addEventListener('click', (e) => {
      const ar = e.target.closest('area');
      if (!ar) return;
      e.preventDefault();
      const idx = $$('area', $('#mailBody')).indexOf(ar);
      const a = codeOrderedAreas()[idx];
      const href = ar.getAttribute('href');
      if (a) {
        const ov = $(`[data-ov="${a.id}"]`);
        if (ov) { ov.classList.remove('is-flash'); void ov.offsetWidth; ov.classList.add('is-flash'); }
      }
      toast(href ? `새 창에서 열려요 → ${href}` : `"${ar.getAttribute('alt') || '이 링크'}"는 URL이 비어 있어요`);
    });
    $('#autoChecks').addEventListener('click', (e) => {
      const b = e.target.closest('[data-fix]');
      if (b) fixFrom(b.dataset.fix);
    });
    $('#manualChecks').addEventListener('change', (e) => {
      const k = e.target.dataset.manual;
      if (!k) return;
      state.manual[k] = e.target.checked;
      renderManual();
      if (Object.values(state.manual).every(Boolean)) toast('3개 메일 클라이언트 확인을 마쳤어요. 발송 준비 완료');
    });
    window.addEventListener('resize', () => { if (state.view === 'preview') drawPreviewAreas(); });

    // 키보드
    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        if (state.view !== 'home') { e.preventDefault(); copyCode(); }
        return;
      }
      if (state.view !== 'editor') return;
      const t = e.target;
      if (t.closest && t.closest('input, textarea, select, [contenteditable="true"]')) {
        if (e.key === 'Escape') t.blur();
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      switch (e.code) {
        case 'KeyV': setTool('select'); break;
        case 'KeyR': setTool('rect'); break;
        case 'KeyS': setTool('slice'); break;
        case 'Delete':
        case 'Backspace':
          if (state.selected) { e.preventDefault(); deleteArea(state.selected); }
          break;
        case 'Escape': if (state.selected) select(null); break;
        case 'Equal': case 'NumpadAdd': zoomStep(1); break;
        case 'Minus': case 'NumpadSubtract': zoomStep(-1); break;
        default: break;
      }
    });
  }

  /* ---------- 시작 ---------- */
  bind();
  renderRecent(false);
  fontsReady.then(() => renderRecent(true));
  route();
})();
