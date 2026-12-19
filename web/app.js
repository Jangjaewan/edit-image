/* MailMap
   - 정적 사이트. 이미지 처리와 코드 생성은 모두 브라우저에서 한다 (서버·DB 없음).
   - 화면: #home → #editor → #preview (hash 라우팅) */
(function () {
  'use strict';

  const MIN_SLICES = 1;
  const MAX_SLICES = 10;
  const FIRST_DIVIDER = 100;  // 처음 구분선은 이미지 위에서 100px
  const DIVIDER_GAP = 50;     // 구분선을 추가하면 마지막 구분선 50px 아래에 생긴다
  const TARGET_W = 750;
  const MIN_SLICE = 40;
  const MIN_AREA = 10;
  const ZOOMS = [0.1, 0.25, 0.4, 0.5, 0.75, 1, 1.5, 2];
  const MIN_ZOOM = 0.1;
  const MAX_ZOOM = 2;
  const PANEL_MIN = 260;
  const PANEL_MAX = 720;
  const CLIENT_LABEL = { naver: '네이버 메일', daum: '다음 메일', gmail: 'Gmail' };

  // "공통 하단 코드" 옵션을 켜면 이미지 행 뒤에 붙는 행들 (table의 <tr> 단위)
  const FOOTER_ROWS = [
    '<tr>',
    '  <td style="margin:0">',
    '    <table cellpadding="0" cellspacing="0" border="0" style="margin:0;padding:0;width:100%;background-color:#f6f6f6;">',
    '      <tr>',
    '        <td style="padding:15px 0 0 11px;font-size:11px;color:#767676;line-height:18px;font-family:Dotum, Gulim;">',
    '          귀하의 메일 주소는 샵링커 홈페이지 가입 시 취득하였으며, 메일 수신동의 여부를 확인한 결과 [$=CURRENT=$] 기준 <br>동의 하셨기에 발송되었습니다.',
    '          메일 수신을 원하지 않으시면 <a href="http://www.shoplinker.co.kr/mypage/email_rejection?email=[$_EMAIL_$]" style="color:#ff8400;text-decoration:none" target="_blank">[수신거부]</a>를 클릭해주시기 바랍니다.<br>',
    '          If you don\'t want to receive this e-mail anymore, <a href="http://www.shoplinker.co.kr/mypage/email_rejection?email=[$_EMAIL_$]" style="color:#ff8400;text-decoration:none" target="_blank">[Click here]</a>',
    '        </td>',
    '      </tr>',
    '      <tr>',
    '        <td style="padding:0 0 15px 11px;font-size:11px;color:#767676;line-height:18px;font-family:Dotum, Gulim;">',
    '          본 메일은 회신이 되지 않는 발신 전용 메일입니다. 문의 사항이 있으실 경우  <a href="http://www.shoplinker.co.kr/mypage/?pageType=qaList&pageSubType=qaForm&mode=qaForm" style="color:#ff8400;text-decoration:none" target="_blank">[고객센터]</a>로 연락주시기 바랍니다.',
    '        </td>',
    '      </tr>',
    '    </table>',
    '  </td>',
    '</tr>',
    '<tr>',
    '  <td style="margin:0;padding:20px 0 20px 0;">',
    '    <table cellpadding="0" cellspacing="0" border="0" style="margin:0;padding:0;width:100%;">',
    '      <tr>',
    '        <td style="margin:0;padding:0 0 0 11px;font-size:11px;color:#585858;line-height:18px;font-family:Dotum, Gulim;width:70%;">',
    '          (주)샵링커지앤씨｜대표이사 김영식｜경기도 성남시 분당구 황새울로 359번길 7 경림빌딩 5층<br>',
    '          사업자등록번호 120-87-41757｜통신판매업신고번호 제2020-성남분당B-0792호<br>',
    '          고객센터 1544-4211｜FAX 031-706-2180｜E-MAIL <span style="color:#0d76f8;text-decoration:underline;">security@shoplinkergnc.com</span>',
    '        </td>',
    '        <td style="margin:0;padding:0 7px 0 0;text-align:right;width:30%;">',
    '          <a href="https://www.shoplinker.co.kr/" target="_blank"><img src="http://image.shoplinker.co.kr/images/NewsLetter/logo_shoplinker_bottom.png" border="0" style="margin:0;padding:0;vertical-align:top;" alt="샵링커 바로가기" /></a>',
    '        </td>',
    '      </tr>',
    '    </table>',
    '  </td>',
    '</tr>',
  ];

  /* ---------- 상태 ---------- */
  const state = {
    view: 'home',
    source: null, name: '', ext: 'jpg', w: 0, h: 0,
    bounds: [], areas: [], sliceAlts: [],
    baseUrl: '', prefix: 'mail',
    noTable: false, footer: false,
    selected: null, tool: 'rect', zoom: 0.4, nextId: 1,
    bannerDismissed: false,
    client: 'naver', showAreas: true,
    manual: { naver: false, daum: false, gmail: false },
    // 코드 탭에서 직접 고친 코드. null이면 자동 생성 코드를 쓴다.
    codeOverride: null,
    // 코드 탭이 편집 모드인지 (false면 읽기 전용 보기)
    codeEditing: false,
    overrideFrom: '',
  };
  let drag = null;
  let draft = null;
  let msgTimer = 0;
  let toastTimer = 0;
  let editTimer = 0;
  let previewSrcs = [];

  /* ---------- 유틸 ---------- */
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const range = (n) => Array.from({ length: n }, (_, i) => i);
  const pad2 = (n) => String(n).padStart(2, '0');
  const escHtml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const escAttr = (s) => escHtml(s).replace(/"/g, '&quot;');
  const reduceMotion = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ICON_X = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"></path></svg>';

  /* ---------- 좌표 / 조각 ---------- */
  const sliceCount = () => state.bounds.length + 1;
  const slices = () => range(sliceCount());
  const sliceTop = (i) => (i === 0 ? 0 : state.bounds[i - 1]);
  const sliceBottom = (i) => (i === sliceCount() - 1 ? state.h : state.bounds[i]);
  const sliceH = (i) => sliceBottom(i) - sliceTop(i);
  function sliceOf(y) {
    for (let i = 0; i < state.bounds.length; i++) if (y < state.bounds[i]) return i;
    return state.bounds.length;
  }
  const areaSlice = (a) => sliceOf(a.y1);
  const findArea = (id) => state.areas.find((a) => a.id === id);
  const areaNo = (id) => state.areas.findIndex((a) => a.id === id) + 1;
  function relCoords(a) {
    const t = sliceTop(areaSlice(a));
    return [a.x1, a.y1 - t, a.x2, a.y2 - t].map(Math.round);
  }
  const areasInSlice = (i) => state.areas.filter((a) => areaSlice(a) === i);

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
  function baseError() {
    const b = state.baseUrl.trim();
    if (!b) return '이미지를 올릴 주소를 입력해야 코드를 만들 수 있어요';
    if (!/^https?:\/\/\S+$/i.test(b)) return 'http:// 또는 https://로 시작하는 주소를 넣어 주세요';
    return '';
  }
  // 직접 고친 코드는 사용자가 책임지므로 내보내기를 막지 않는다
  const exportReady = () => state.codeOverride !== null || (invalidAreas().length === 0 && !baseError());

  /* ---------- 브라우저 저장 (마지막 Base URL 기억용, 실패해도 무시) ---------- */
  function loadPref(key) {
    try { return localStorage.getItem('mailmap:' + key) || ''; } catch (err) { return ''; }
  }
  function savePref(key, value) {
    try { localStorage.setItem('mailmap:' + key, value); } catch (err) { /* 저장 불가 환경 */ }
  }

  /* ---------- 프로젝트 열기 ---------- */
  const mime = () => (state.ext === 'png' ? 'image/png' : 'image/jpeg');

  function openProject(opts) {
    const src = opts.source;
    state.source = src;
    state.name = opts.name;
    state.ext = opts.ext || 'jpg';
    state.w = src.naturalWidth || src.width;
    state.h = src.naturalHeight || src.height;
    state.areas = [];
    state.bounds = initialBounds();
    state.nextId = 1;
    state.sliceAlts = slices().map(() => '');
    state.prefix = opts.prefix || 'mail';
    state.baseUrl = loadPref('baseUrl');
    state.selected = null;
    state.tool = 'rect';
    state.zoom = 0.4;
    state.bannerDismissed = false;
    state.codeOverride = null;
    state.overrideFrom = '';
    state.codeEditing = false;
    state.manual = { naver: false, daum: false, gmail: false };
    $$('[data-manual]').forEach((cb) => { cb.checked = false; });

    refreshSrc();
    $('#inBase').value = state.baseUrl;
    $('#inPrefix').value = state.prefix;
    renderBaseError();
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
    toast(`750 × ${state.h}px로 ${k > 1 ? '늘렸어요' : '줄였어요'}`);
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
    flushCodeEdit();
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
    else if (state.view === 'preview') c.textContent = `미리보기 · ${state.name}`;
    else c.textContent = '';
  }

  /* ---------- 홈 ---------- */
  function renderHome() {
    $('#resume').hidden = !state.source;
    if (state.source) $('#resumeName').textContent = state.name;
  }

  // 파일의 DPI·회전 정보와 상관없이 실제 픽셀 크기 그대로 캔버스에 옮긴다.
  // (<img>의 naturalWidth는 브라우저에 따라 DPI 정보로 줄어든 값이 될 수 있다)
  async function decodeToCanvas(file) {
    let src;
    if (window.createImageBitmap) {
      src = await createImageBitmap(file);
    } else {
      src = await new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = URL.createObjectURL(file);
      });
    }
    const w = src.width;
    const h = src.height;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    c.getContext('2d').drawImage(src, 0, 0, w, h);
    if (src.close) src.close();
    return c;
  }

  async function handleFile(file) {
    if (!file) return;
    if (!/^image\/(png|jpeg)$/.test(file.type)) {
      toast('JPG 또는 PNG 파일만 올릴 수 있어요');
      return;
    }
    let canvas;
    try {
      canvas = await decodeToCanvas(file);
    } catch (err) {
      toast('이미지를 읽지 못했어요. 다른 파일로 시도해 주세요');
      return;
    }
    if (canvas.height < MIN_SLICE) {
      toast(`이미지 높이가 너무 낮아요. ${MIN_SLICE}px 이상인 이미지를 올려 주세요`);
      return;
    }
    const base = file.name.replace(/\.[^.]+$/, '');
    openProject({
      source: canvas,
      name: file.name,
      ext: file.type === 'image/png' ? 'png' : 'jpg',
      prefix: base.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 30) || 'mail',
    });
  }

  /* ---------- 에디터 렌더링 ---------- */
  function renderEditor() {
    renderToolbar();
    renderBanner();
    renderStage();
    renderSliceControls();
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
    renderZoom();
    renderCoach();
  }

  function renderZoom() {
    $('#btnZoom').textContent = Math.round(state.zoom * 100) + '%';
    const opts = ZOOMS.includes(state.zoom) ? ZOOMS : ZOOMS.concat(state.zoom).sort((a, b) => a - b);
    $('#zoomSelect').innerHTML = opts.map((z) =>
      `<option value="${z}"${z === state.zoom ? ' selected' : ''}>${Math.round(z * 100)}%</option>`
    ).join('');
    $('#zoomOut').disabled = state.zoom <= MIN_ZOOM;
    $('#zoomIn').disabled = state.zoom >= MAX_ZOOM;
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
    if (!show) return;
    const up = state.w < TARGET_W;
    $('#resizeText').textContent = up
      ? `가로 ${state.w}px 이미지예요. 메일 폭 750px로 늘릴까요? 늘리면 흐려질 수 있어요. 링크 좌표도 함께 맞춰져요.`
      : `가로 ${state.w}px 이미지예요. 메일 폭 750px로 줄일까요? 링크 좌표도 함께 맞춰져요.`;
    $('#btnResize').textContent = up ? '750px로 늘리기' : '750px로 줄이기';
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

    $('#ruler').innerHTML = slices().map((i) =>
      `<div class="rmark" style="top:${sliceTop(i) * s}px;height:${sliceH(i) * s}px"><b>${pad2(i + 1)}</b>${sliceH(i)}</div>`
    ).join('');
    $('#ruler').style.height = state.h * s + 'px';
  }

  function renderSliceControls() {
    const n = sliceCount();
    const input = $('#sliceCount');
    if (document.activeElement !== input) input.value = n;
    $('#sliceMinus').disabled = n <= MIN_SLICES;
    // 자리가 없을 때는 버튼을 막지 않고, 누르면 이유를 알려준다
    $('#slicePlus').disabled = n >= MAX_SLICES;
    $('#dlCount').textContent = n;
  }

  function renderChips() {
    const last = sliceCount() - 1;
    $('#sliceChips').innerHTML = slices().map((i) => {
      const h = sliceH(i);
      if (i < last) {
        return `<label class="chip"><span class="chip-k">${pad2(i + 1)}</span>`
          + `<input class="chip-in" id="chip-${i}" type="number" inputmode="numeric" min="${MIN_SLICE}" value="${h}" data-chip="${i}" aria-label="조각 ${i + 1} 높이"></label>`;
      }
      return `<div class="chip is-ro" title="나머지 높이로 자동 계산돼요"><span class="chip-k">${pad2(i + 1)}</span><span class="chip-v">${h}</span></div>`;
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
    $('#areaCount').textContent = `${state.areas.length}개`;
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
    $('#sliceAlts').innerHTML = slices().map((i) =>
      `<div class="field"><label for="salt-${i}">조각 ${pad2(i + 1)} alt</label>`
      + `<input class="input" id="salt-${i}" data-salt="${i}" type="text" autocomplete="off" value="${escAttr(state.sliceAlts[i] || '')}" placeholder="비워 두면 alt=&quot;&quot;"></div>`
    ).join('');
  }

  function renderFileHint() {
    const last = sliceCount() - 1;
    $('#fileHint').innerHTML = last === 0
      ? `저장 파일: <span class="mono">${escHtml(fileName(0))}</span>`
      : `저장 파일: <span class="mono">${escHtml(fileName(0))} ~ ${escHtml(fileName(last))}</span>`;
    $('#codeName').textContent = prefixClean() + '.html';
  }

  function renderStatus() {
    const bad = invalidAreas().length;
    $('#stCounts').innerHTML = `분할 ${sliceCount()} · 링크 ${state.areas.length}`
      + (bad ? ` · <span class="st-warn">입력 필요 ${bad}</span>` : '')
      + (baseError() ? ' · <span class="st-warn">Base URL 필요</span>' : '')
      + (state.codeOverride !== null ? ' · <span class="st-warn">직접 수정한 코드 사용 중</span>' : '');
  }

  function renderActions() {
    const bad = invalidAreas().length;
    let reason = '';
    if (state.codeOverride === null) {
      if (bad) reason = `URL이나 alt가 비어 있는 링크가 ${bad}개 있어요`;
      else if (baseError()) reason = 'Base URL을 입력해 주세요';
    }
    $$('.js-copy, .js-dlhtml').forEach((b) => {
      b.setAttribute('aria-disabled', String(!!reason));
      if (reason) b.title = reason;
      else b.removeAttribute('title');
    });
  }

  function renderBaseError() {
    const err = state.source ? baseError() : '';
    const p = $('#baseErr');
    p.textContent = err;
    p.hidden = !err;
    $('#inBase').setAttribute('aria-invalid', String(!!err));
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

  // 배율을 바꿔도 보고 있던 위치(화면 중앙)가 유지되게 스크롤을 맞춘다
  function setZoom(z) {
    z = clamp(z, MIN_ZOOM, MAX_ZOOM);
    const sc = $('#canvasScroll');
    const ry = (sc.scrollTop + sc.clientHeight / 2) / Math.max(1, sc.scrollHeight);
    const rx = (sc.scrollLeft + sc.clientWidth / 2) / Math.max(1, sc.scrollWidth);
    state.zoom = z;
    renderToolbar();
    renderStage();
    sc.scrollTop = ry * sc.scrollHeight - sc.clientHeight / 2;
    sc.scrollLeft = rx * sc.scrollWidth - sc.clientWidth / 2;
  }
  function zoomStep(d) {
    const next = d > 0
      ? ZOOMS.find((z) => z > state.zoom + 1e-6)
      : ZOOMS.slice().reverse().find((z) => z < state.zoom - 1e-6);
    if (next) setZoom(next);
  }
  // 이미지 전체가 한 화면에 들어오는 배율
  function zoomFit() {
    const sc = $('#canvasScroll');
    const availH = sc.clientHeight - 104;
    const availW = sc.clientWidth - 112;
    const z = Math.min(availH / state.h, availW / state.w);
    setZoom(Math.max(MIN_ZOOM, Math.floor(z * 100) / 100));
    sc.scrollTop = 0;
  }

  /* ---------- 분할 수 ---------- */
  function equalBounds(n) {
    return range(n - 1).map((k) => Math.round((state.h * (k + 1)) / n));
  }

  // 균등 분할선이 링크 영역을 가로지르면 가까운 영역 경계로 옮긴다. 불가능하면 null.
  function fitBounds(bs) {
    let moved = false;
    for (let pass = 0; pass < 5; pass++) {
      let changed = false;
      bs = bs.map((y) => {
        const hit = state.areas.find((a) => a.y1 < y && y < a.y2);
        if (!hit) return y;
        changed = true;
        return y - hit.y1 <= hit.y2 - y ? hit.y1 : hit.y2;
      });
      if (!changed) break;
      moved = true;
    }
    let prev = 0;
    for (const y of bs) {
      if (y - prev < MIN_SLICE) return null;
      if (state.areas.some((a) => a.y1 < y && y < a.y2)) return null;
      prev = y;
    }
    if (state.h - prev < MIN_SLICE) return null;
    return { bounds: bs, moved };
  }

  // 처음 구분선: 위에서 100px. 이미지가 너무 짧으면 가운데, 그것도 안 되면 구분선 없음.
  function initialBounds() {
    if (state.h - FIRST_DIVIDER >= MIN_SLICE) return [FIRST_DIVIDER];
    if (state.h >= MIN_SLICE * 2) return [Math.round(state.h / 2)];
    return [];
  }

  // 새 구분선 위치: 마지막 구분선 50px 아래 (구분선이 없으면 100px).
  // 링크 영역에 걸리면 그 영역 아래 끝으로 내린다. 놓을 자리가 없으면 null.
  function nextDividerY() {
    const last = state.bounds.length ? state.bounds[state.bounds.length - 1] : 0;
    let y = state.bounds.length ? last + DIVIDER_GAP : FIRST_DIVIDER;
    for (let pass = 0; pass < 50; pass++) {
      const hit = state.areas.find((a) => a.y1 < y && y < a.y2);
      if (!hit) break;
      y = hit.y2;
    }
    if (y - last < MIN_SLICE || state.h - y < MIN_SLICE) return null;
    return y;
  }

  function afterSliceChange(text) {
    state.sliceAlts = slices().map((i) => state.sliceAlts[i] || '');
    renderSliceAlts();
    renderSliceControls();
    renderChips();
    renderStage();
    renderAreaMeta();
    renderFileHint();
    renderCode();
    renderStatus();
    if (text) msg(text);
  }

  function addDivider() {
    if (sliceCount() >= MAX_SLICES) {
      msg(`조각은 최대 ${MAX_SLICES}개까지예요`, 'err');
      return false;
    }
    const y = nextDividerY();
    if (y === null) {
      msg('마지막 구분선 아래에 새 구분선을 놓을 자리가 없어요. 구분선을 위로 옮긴 뒤 다시 시도하세요', 'err');
      renderSliceControls();
      return false;
    }
    state.bounds.push(y);
    return true;
  }

  // 마지막 구분선을 지운다 (조각이 합쳐질 뿐 링크 영역에는 영향 없음)
  function removeDivider() {
    if (!state.bounds.length) return false;
    state.bounds.pop();
    return true;
  }

  function changeSliceCount(n) {
    n = clamp(Math.round(n), MIN_SLICES, MAX_SLICES);
    const before = sliceCount();
    while (sliceCount() < n && addDivider()) { /* 하나씩 추가 */ }
    while (sliceCount() > n && removeDivider()) { /* 마지막부터 삭제 */ }
    const after = sliceCount();
    if (after > before) afterSliceChange(`구분선을 추가했어요 · ${after}조각. 파란 선을 끌어 위치를 맞추세요`);
    else if (after < before) afterSliceChange(`마지막 구분선을 지웠어요 · ${after}조각`);
    else renderSliceControls();
  }

  // "균등하게 다시 나누기" 버튼을 눌렀을 때만 균등 분할한다
  function splitEvenly() {
    const n = sliceCount();
    const fit = fitBounds(equalBounds(n));
    if (!fit) {
      msg(`링크 영역 때문에 ${n}조각으로 균등하게 나눌 수 없어요. 영역을 옮기거나 지운 뒤 다시 시도하세요`, 'err');
      return;
    }
    state.bounds = fit.bounds;
    afterSliceChange(fit.moved ? `${n}조각으로 나눴어요. 링크 영역을 피해 구분선 위치를 조정했어요` : `${n}조각으로 균등하게 나눴어요`);
  }

  /* ---------- 링크 영역 / 분할선 조작 ---------- */
  function addArea(d) {
    const a = { id: state.nextId++, x1: d.x1, y1: d.y1, x2: d.x2, y2: d.y2, url: '', alt: '' };
    state.areas.push(a);
    state.selected = a.id;
    renderAreaList();
    renderAfterAreaChange();
    msg(`링크 ${state.areas.length} 영역을 만들었어요. 오른쪽 패널에서 URL을 입력하세요`);
    // 입력창에 자동 포커스하지 않는다 (포커스가 있으면 Delete로 영역을 지울 수 없음). 카드만 보이게 스크롤.
    setTab('props');
    const card = $(`.acard[data-id="${a.id}"]`);
    if (card) card.scrollIntoView({ block: 'nearest' });
  }

  function deleteArea(id) {
    const n = areaNo(id);
    state.areas = state.areas.filter((a) => a.id !== id);
    if (state.selected === id) state.selected = null;
    renderAreaList();
    renderAfterAreaChange();
    msg(`링크 ${n}을 삭제했어요`);
  }

  // 원래 위치 o에서 (dx, dy)만큼 옮긴다. 영역 중심이 들어간 조각 안에 머물게 해서
  // 다른 조각으로는 옮길 수 있지만 분할선에는 절대 걸치지 않게 한다.
  function placeArea(a, o, dx, dy, fallbackSlice) {
    const w = o.x2 - o.x1;
    const h = o.y2 - o.y1;
    const x1 = clamp(o.x1 + dx, 0, state.w - w);
    let y1 = clamp(o.y1 + dy, 0, state.h - h);
    let s = sliceOf(y1 + h / 2);
    if (sliceH(s) < h) s = fallbackSlice;
    y1 = clamp(y1, sliceTop(s), sliceBottom(s) - h);
    Object.assign(a, { x1, y1, x2: x1 + w, y2: y1 + h });
  }

  function duplicateArea(src, offset) {
    const a = { id: state.nextId++, x1: src.x1, y1: src.y1, x2: src.x2, y2: src.y2, url: src.url, alt: src.alt };
    placeArea(a, src, offset, offset, areaSlice(src));
    state.areas.push(a);
    state.selected = a.id;
    renderAreaList();
    renderAfterAreaChange();
    return a;
  }

  function nudgeSelected(dx, dy) {
    const a = findArea(state.selected);
    if (!a) return;
    const s = areaSlice(a);
    const w = a.x2 - a.x1;
    const h = a.y2 - a.y1;
    const x1 = clamp(a.x1 + dx, 0, state.w - w);
    const y1 = clamp(a.y1 + dy, sliceTop(s), sliceBottom(s) - h);
    Object.assign(a, { x1, y1, x2: x1 + w, y2: y1 + h });
    renderStage(); renderAreaMeta(); renderCode();
    msg(`링크 ${areaNo(a.id)} · ${relCoords(a).join(',')}`);
  }

  /* ---------- 링크 영역 컨텍스트 메뉴 ---------- */
  function openCtxMenu(x, y, id) {
    const menu = $('#ctxMenu');
    menu.dataset.id = id;
    menu.hidden = false;
    const r = menu.getBoundingClientRect();
    menu.style.left = Math.min(x, window.innerWidth - r.width - 8) + 'px';
    menu.style.top = Math.min(y, window.innerHeight - r.height - 8) + 'px';
    $('button:not(:disabled)', menu).focus();
  }

  function closeCtxMenu() {
    $('#ctxMenu').hidden = true;
  }

  function runCtxAction(act) {
    const id = Number($('#ctxMenu').dataset.id);
    closeCtxMenu();
    const a = findArea(id);
    if (!a) return;
    if (act === 'dup') {
      const copy = duplicateArea(a, 20);
      if (copy) msg(`링크 ${areaNo(copy.id)}로 복제했어요. 끌어서 위치를 옮기세요`);
    } else if (act === 'edit') {
      setTab('props');
      select(id, { scrollCard: true });
      const input = $(`#url-${id}`);
      if (input) input.focus();
    } else if (act === 'del') {
      deleteArea(id);
    }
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
      if (!state.bounds.length) {
        msg('분할선이 없어요. 속성 패널에서 조각 수를 늘려 주세요', 'err');
        return;
      }
      drag = { type: 'bound', i: nearestBound(p.y) };
    } else if (hr) {
      const a = findArea(Number(hr.dataset.resize));
      drag = { type: 'resize', id: a.id, s: areaSlice(a) };
    } else if (ha) {
      let a = findArea(Number(ha.dataset.id));
      let dup = false;
      if (e.altKey) {
        // Alt + 드래그: 복제본을 만들어 복제본을 끌고 간다 (원본은 제자리)
        const copy = duplicateArea(a, 0);
        if (!copy) return;
        a = copy;
        dup = true;
      } else if (state.selected !== a.id) {
        select(a.id, { scrollCard: true });
      }
      drag = { type: 'move', id: a.id, p0: p, o: { ...a }, s: areaSlice(a), dup };
    } else if (state.tool === 'rect') {
      drag = { type: 'draw', p0: p };
      draft = null;
    } else {
      if (state.selected) select(null);
      return;
    }
    e.preventDefault();
    try { $('#stage').setPointerCapture(e.pointerId); } catch (err) { /* 캡처 실패해도 드래그는 계속 */ }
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
      let dx = p.x - drag.p0.x;
      let dy = p.y - drag.p0.y;
      // Shift: 많이 움직인 방향 한쪽으로만 이동 (수평 또는 수직)
      if (e.shiftKey) {
        if (Math.abs(dx) >= Math.abs(dy)) dy = 0;
        else dx = 0;
      }
      placeArea(findArea(drag.id), drag.o, dx, dy, drag.s);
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
    } else if (d.type === 'move' && d.dup) {
      const a = findArea(d.id);
      renderAreaList();
      renderStatus();
      if (a) msg(`링크 ${areaNo(a.id)}로 복제했어요. URL과 alt도 함께 복사됐어요`);
    } else if (d.type === 'move' || d.type === 'resize') {
      const a = findArea(d.id);
      if (a) msg(`링크 ${areaNo(a.id)} · 조각 ${pad2(areaSlice(a) + 1)} · ${relCoords(a).join(',')}`);
    } else if (d.type === 'bound') {
      renderStatus();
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

  // 옵션
  // - noTable: 이미지와 <map>만 차례로 출력. img에는 src·alt·usemap만 넣는다 (홈페이지 게시판 CSS가 너비·display를 정함)
  // - footer : 공통 하단 행을 마지막에 붙인다. noTable이면 하단 행만 별도 table로 감싼다.
  function codeLines(srcs) {
    const L = [];
    const p = prefixClean();
    const W = state.w;
    const useTable = !state.noTable;
    const tableOpen = `<table width="${W}" cellpadding="0" cellspacing="0" border="0" align="center" style="border-collapse:collapse;">`;
    const ind = useTable ? '      ' : '';

    if (useTable) L.push({ t: tableOpen });
    slices().forEach((i) => {
      const map = `${p}_map${pad2(i + 1)}`;
      const areas = areasInSlice(i);
      if (useTable) {
        L.push({ t: '  <tr>' });
        L.push({ t: '    <td style="padding:0;margin:0;line-height:0;font-size:0;">' });
      }
      const src = escAttr(srcs[i]);
      const alt = escAttr(state.sliceAlts[i] || '');
      const usemap = areas.length ? ` usemap="#${map}"` : '';
      // table 미사용(홈페이지 게시판용)은 크기·표시 방식을 게시판 CSS가 정하므로 src·alt·usemap만 둔다
      L.push({ t: useTable
        ? `${ind}<img src="${src}" width="${W}" height="${sliceH(i)}" alt="${alt}" border="0" style="display:block;border:0;"${usemap}>`
        : `${ind}<img src="${src}" alt="${alt}"${usemap}>` });
      if (areas.length) {
        L.push({ t: `${ind}<map name="${map}">` });
        areas.forEach((a) => {
          L.push({
            t: `${ind}  <area shape="rect" coords="${relCoords(a).join(',')}" href="${escAttr(a.url.trim())}" target="_blank" alt="${escAttr(a.alt)}">`,
            id: a.id,
          });
        });
        L.push({ t: `${ind}</map>` });
      }
      if (useTable) {
        L.push({ t: '    </td>' });
        L.push({ t: '  </tr>' });
      }
    });
    if (state.footer) {
      if (!useTable) L.push({ t: tableOpen });
      FOOTER_ROWS.forEach((t) => L.push({ t: '  ' + t }));
      if (!useTable) L.push({ t: '</table>' });
    }
    if (useTable) L.push({ t: '</table>' });
    return L;
  }

  const publishedSrcs = () => slices().map((i) => normBase() + fileName(i));
  const codeText = () => codeLines(publishedSrcs()).map((l) => l.t).join('\n');
  const currentCode = () => (state.codeOverride !== null ? state.codeOverride : codeText());
  const overrideStale = () => state.codeOverride !== null && codeText() !== state.overrideFrom;

  // 코드 탭: 평소에는 읽기 전용 보기(선택한 링크 줄 강조), 편집 모드에서는 textarea로 직접 고친다
  function renderCode() {
    if ($('#panelCode').hidden || state.view !== 'editor') return;
    renderCodeNote();
    const editing = state.codeEditing;
    const pre = $('#codeView');
    const edit = $('#codeEdit');
    const btn = $('#btnCodeEdit');
    pre.hidden = editing;
    edit.hidden = !editing;
    btn.textContent = editing ? '완료' : '편집';
    btn.setAttribute('aria-pressed', String(editing));
    $('#codeFoot').textContent = editing
      ? 'Tab 들여쓰기 · Ctrl+Enter 복사 · 고친 코드는 복사·다운로드·미리보기에 쓰여요'
      : '편집을 누르면 이 자리에서 코드를 직접 고칠 수 있어요.';
    if (editing) {
      if (document.activeElement !== edit) edit.value = currentCode();
      return;
    }
    if (state.codeOverride !== null) {
      pre.innerHTML = state.codeOverride.split('\n').map((t) => `<span class="cl">${escHtml(t)}</span>`).join('');
      return;
    }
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

  function renderCodeNote() {
    const note = $('#codeNote');
    const text = $('#codeNoteText');
    const edited = state.codeOverride !== null;
    $('#btnRevert').hidden = !edited;
    if (!edited) {
      note.hidden = !state.codeEditing;
      note.className = 'code-note editor-note';
      text.textContent = '자동으로 만든 코드예요. 여기서 고치면 그 뒤로는 속성 탭에서 바꾼 내용이 코드에 반영되지 않아요.';
      return;
    }
    note.hidden = false;
    if (overrideStale()) {
      note.className = 'code-note editor-note is-warn';
      text.textContent = '속성이나 링크 영역에서 바꾼 내용이 이 코드에는 반영되지 않았어요. 반영하려면 생성 코드로 되돌리세요.';
    } else {
      note.className = 'code-note editor-note is-edited';
      text.textContent = '직접 수정한 코드를 쓰고 있어요. 복사와 .html 다운로드에 이 코드가 쓰여요.';
    }
  }

  function setCodeEditing(on) {
    if (!on) flushCodeEdit();
    state.codeEditing = on;
    renderCode();
    if (on) $('#codeEdit').focus();
  }

  function onCodeEdit() {
    editTimer = 0;
    const v = $('#codeEdit').value;
    const generated = codeText();
    if (v === generated) {
      state.codeOverride = null;
      state.overrideFrom = '';
    } else {
      if (state.codeOverride === null) state.overrideFrom = generated;
      state.codeOverride = v;
    }
    renderCodeNote();
    renderStatus();
    renderActions();
  }

  // 입력 후 반영 대기 중인 수정이 있으면 바로 반영한다 (화면 전환·복사 직전)
  function flushCodeEdit() {
    if (!editTimer) return;
    clearTimeout(editTimer);
    onCodeEdit();
  }

  function revertCode() {
    state.codeOverride = null;
    state.overrideFrom = '';
    $('#codeEdit').value = codeText();
    renderCode();
    renderStatus();
    renderActions();
    toast('자동 생성 코드로 되돌렸어요');
  }

  /* ---------- 내보내기 ---------- */
  function blockExport() {
    if (exportReady()) return false;
    if (state.view !== 'editor') go('editor');
    setTab('props');
    const bad = invalidAreas();
    if (!bad.length) {
      const input = $('#inBase');
      input.scrollIntoView({ block: 'nearest' });
      input.focus({ preventScroll: true });
      msg(baseError(), 'err');
      toast('이미지를 올릴 Base URL을 먼저 입력해 주세요');
      return true;
    }
    const a = bad[0];
    select(a.id, { scrollCard: true, scrollStage: true });
    const field = urlError(a.url) ? 'url' : 'alt';
    const input = $(`#${field}-${a.id}`);
    if (input) input.focus({ preventScroll: true });
    msg(`URL이나 alt가 비어 있는 링크가 ${bad.length}개 있어요`, 'err');
    toast(`링크 ${areaNo(a.id)}의 ${field === 'url' ? 'URL' : 'alt'}를 먼저 입력해 주세요`);
    return true;
  }

  function copyCode() {
    flushCodeEdit();
    if (blockExport()) return;
    const text = currentCode();
    const done = () => {
      $$('.js-copy .lbl').forEach((l) => {
        const orig = l.dataset.orig || l.textContent;
        l.dataset.orig = orig;
        l.textContent = '복사됨';
        setTimeout(() => { l.textContent = orig; }, 1500);
      });
      toast(state.codeOverride !== null
        ? '직접 수정한 코드를 복사했어요'
        : '코드를 복사했어요. 메일 편집기의 HTML 모드에 붙여넣으세요');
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
      if (state.codeEditing) {
        const edit = $('#codeEdit');
        edit.focus();
        edit.select();
      } else {
        const sel = window.getSelection();
        const r = document.createRange();
        r.selectNodeContents($('#codeView'));
        sel.removeAllRanges();
        sel.addRange(r);
      }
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
    const n = sliceCount();
    slices().forEach((i) => {
      setTimeout(() => {
        try {
          sliceCanvas(i).toBlob((b) => {
            if (b) saveBlob(b, fileName(i));
            else toast(`${fileName(i)}을 만들지 못했어요. 다시 시도해 주세요`);
          }, mime(), 0.92);
        } catch (err) {
          toast(`${fileName(i)}을 만들지 못했어요. 다시 시도해 주세요`);
        }
      }, i * 300);
    });
    toast(n === 1
      ? `${fileName(0)}을 저장해요`
      : `${fileName(0)} ~ ${fileName(n - 1)} ${n}장을 저장해요. 브라우저가 여러 파일 다운로드를 물으면 허용을 눌러 주세요`);
  }

  function downloadHtml() {
    if (blockExport()) return;
    try {
      saveBlob(new Blob([currentCode()], { type: 'text/html;charset=utf-8' }), prefixClean() + '.html');
      toast(`${prefixClean()}.html을 저장했어요`);
    } catch (err) {
      toast('.html 파일을 만들지 못했어요. 코드 복사를 이용해 주세요');
    }
  }

  /* ---------- 미리보기 ---------- */
  function renderPreview() {
    previewSrcs = slices().map((i) => sliceCanvas(i).toDataURL(mime(), 0.92));
    $('#mcSubject').textContent = state.name.replace(/\.[^.]+$/, '');
    $('#pvCodeNote').hidden = state.codeOverride === null;
    renderMail();
    renderClient();
    renderChecks();
    renderManual();
    requestAnimationFrame(drawPreviewAreas);
    $('#mailBody').scrollTop = 0;
  }

  // 미리보기에 넣기 전에 스크립트와 이벤트 속성을 걷어낸다
  function sanitize(html) {
    const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
    $$('script, iframe, object, embed, link, meta, style, base, form', doc.body).forEach((n) => n.remove());
    $$('*', doc.body).forEach((el) => {
      Array.from(el.attributes).forEach((at) => {
        if (/^on/i.test(at.name)) el.removeAttribute(at.name);
        else if (/^(href|src)$/i.test(at.name) && /^\s*javascript:/i.test(at.value)) el.removeAttribute(at.name);
      });
    });
    return doc.body.innerHTML;
  }

  function renderMail() {
    // 아직 업로드 전인 이미지 주소는 브라우저에서 자른 이미지로 바꿔서 보여준다
    let html = currentCode();
    publishedSrcs().forEach((src, i) => {
      if (previewSrcs[i]) html = html.split(escAttr(src)).join(previewSrcs[i]);
    });
    const body = $('#mailBody');
    // table 미사용(게시판용)은 게시판처럼 화면 폭에 맞춰 줄여서 보여준다
    $('#mailClient').classList.toggle('is-fluid', state.noTable);
    body.innerHTML = `<div class="mb-inner" id="mbInner">${sanitize(html)}<div class="pv-layer" id="pvLayer"></div></div>`;
    const imgs = $$('img', body);
    Promise.all(imgs.map((im) => (im.decode ? im.decode().catch(() => {}) : Promise.resolve())))
      .then(drawPreviewAreas);
  }

  const areaHrefOk = (ar) => URL_RE.test((ar.getAttribute('href') || '').trim());
  const areaAltOk = (ar) => !!(ar.getAttribute('alt') || '').trim();

  // 렌더된 코드의 <map>/<area>를 직접 읽어서 링크 영역을 표시한다 (직접 수정한 코드도 그대로 반영)
  function drawPreviewAreas() {
    const inner = $('#mbInner');
    const layer = $('#pvLayer');
    if (!inner || !layer) return;
    layer.hidden = !state.showAreas;
    const ir = inner.getBoundingClientRect();
    const fluid = $('#mailClient').classList.contains('is-fluid');
    let n = 0;
    let html = '';
    $$('img[usemap]', inner).forEach((im) => {
      const name = (im.getAttribute('usemap') || '').replace(/^#/, '');
      const map = $$('map', inner).find((m) => m.getAttribute('name') === name);
      if (!map) return;
      const r = im.getBoundingClientRect();
      // 게시판용(fluid)은 이미지가 줄어든 비율만큼 좌표도 줄인다 (게시판의 반응형 이미지맵 플러그인과 같은 동작).
      // 미리보기 DOM의 coords만 바꾸고, 원래 좌표는 data-coords에 보관해 다시 그릴 때 기준으로 쓴다.
      const ratio = fluid && im.naturalWidth ? r.width / im.naturalWidth : 1;
      $$('area', map).forEach((ar) => {
        if (ar.dataset.coords == null) ar.dataset.coords = ar.getAttribute('coords') || '';
        let c = ar.dataset.coords.split(',').map(Number);
        const idx = n++;
        ar.dataset.idx = idx;
        if (c.length < 4 || c.some(Number.isNaN)) return;
        if (ratio !== 1) {
          c = c.map((v) => Math.round(v * ratio));
          ar.setAttribute('coords', c.join(','));
        } else {
          ar.setAttribute('coords', ar.dataset.coords);
        }
        const bad = !areaHrefOk(ar) || !areaAltOk(ar);
        html += `<div class="pv-ov${bad ? ' is-bad' : ''}" data-ov="${idx}" style="left:${r.left - ir.left + c[0]}px;top:${r.top - ir.top + c[1]}px;width:${c[2] - c[0]}px;height:${c[3] - c[1]}px"><span>${idx + 1}</span></div>`;
      });
    });
    layer.innerHTML = html;
  }

  function renderClient() {
    $$('[data-client]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.client === state.client)));
    $('#mailClient').dataset.client = state.client;
    $('#mcApp').textContent = `${CLIENT_LABEL[state.client]} · PC 화면 예시`;
  }

  function renderChecks() {
    const doc = new DOMParser().parseFromString(`<body>${currentCode()}</body>`, 'text/html');
    const areas = $$('area', doc);
    // 메일 본문 조각 이미지만 점검한다. 공통 하단의 로고처럼 <a>로 감싼 이미지는 제외
    // (게시판용 코드는 width가 없으므로 width·usemap만으로는 조각 이미지를 가릴 수 없다)
    const imgs = $$('img', doc).filter((im) => im.hasAttribute('width') || im.hasAttribute('usemap') || !im.closest('a'));
    const mapNames = new Set($$('map', doc).map((m) => m.getAttribute('name')));
    const noHref = areas.filter((a) => !areaHrefOk(a)).length;
    const noAlt = areas.filter((a) => !areaAltOk(a)).length;
    const noTarget = areas.filter((a) => (a.getAttribute('target') || '') !== '_blank').length;
    const relSrc = imgs.filter((im) => !/^https?:\/\//i.test(im.getAttribute('src') || '')).length;
    const wrongW = imgs.filter((im) => im.getAttribute('width') !== String(TARGET_W)).length;
    const gapRisk = imgs.filter((im) => !im.hasAttribute('alt') || !/display\s*:\s*block/i.test(im.getAttribute('style') || '')).length;
    const brokenMap = imgs.filter((im) => im.hasAttribute('usemap') && !mapNames.has((im.getAttribute('usemap') || '').replace(/^#/, ''))).length;
    const edited = state.codeOverride !== null;

    const items = [
      { ok: imgs.length > 0, text: imgs.length ? `이미지 ${imgs.length}장 · 링크 영역 ${areas.length}개` : '코드에 이미지가 없어요', fix: edited ? 'code' : 'area' },
      { ok: noHref === 0, text: noHref ? `URL이 없거나 잘못된 링크가 ${noHref}개 있어요` : '모든 링크에 URL이 있어요', fix: edited ? 'code' : 'invalid' },
      { ok: noAlt === 0, text: noAlt ? `alt가 없는 링크가 ${noAlt}개 있어요` : '모든 링크에 alt가 있어요', fix: edited ? 'code' : 'invalid' },
      { ok: noTarget === 0, text: noTarget ? `새 창으로 열리지 않는 링크가 ${noTarget}개 있어요 (target="_blank")` : '모든 링크가 새 창으로 열려요', fix: 'code' },
      { ok: brokenMap === 0, text: brokenMap ? `연결된 <map>을 찾지 못한 이미지가 ${brokenMap}장 있어요 (usemap)` : '이미지와 링크 영역이 제대로 연결됐어요', fix: 'code' },
      { ok: relSrc === 0 && imgs.length > 0, text: relSrc ? `http(s)://로 시작하지 않는 이미지 주소가 ${relSrc}개 있어요` : `이미지 주소: ${normBase() || '-'}`, fix: edited ? 'code' : 'base' },
      // 게시판용(table 미사용)은 너비·display를 게시판 CSS가 정하므로 아래 두 항목은 점검하지 않는다
      ...(state.noTable ? [] : [
        { ok: wrongW === 0, text: wrongW ? `폭이 750px이 아닌 이미지가 ${wrongW}장 있어요` : '이미지 폭이 모두 750px이에요', fix: edited ? 'code' : 'resize' },
        { ok: gapRisk === 0, text: gapRisk ? `틈이 생길 수 있는 이미지가 ${gapRisk}장 있어요 (alt, display:block)` : '이미지 사이 틈을 막는 스타일이 들어 있어요', fix: 'code' },
      ]),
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
    if (kind === 'code') {
      go('editor');
      setTab('code');
      setCodeEditing(true);
      return;
    }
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

  /* ---------- 패널 너비 조절 ---------- */
  // 패널 왼쪽 가장자리의 손잡이를 끌거나(마우스) 방향키로(키보드) 너비를 바꾼다. 더블클릭하면 기본값.
  function bindResizer(handle, host, cssVar, prefKey, defaultW) {
    const maxW = () => Math.max(PANEL_MIN, Math.min(PANEL_MAX, window.innerWidth - 420));
    const apply = (w) => {
      w = Math.round(clamp(w, PANEL_MIN, maxW()));
      host.style.setProperty(cssVar, w + 'px');
      handle.setAttribute('aria-valuenow', String(w));
      return w;
    };
    const current = () => parseInt(getComputedStyle(host).getPropertyValue(cssVar), 10) || defaultW;
    const saved = Number(loadPref(prefKey));
    apply(saved || defaultW);
    handle.setAttribute('aria-valuemin', String(PANEL_MIN));
    handle.setAttribute('aria-valuemax', String(PANEL_MAX));

    let start = null;
    handle.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      start = { x: e.clientX, w: current() };
      try { handle.setPointerCapture(e.pointerId); } catch (err) { /* 캡처 실패해도 드래그는 계속 */ }
      document.body.classList.add('is-resizing');
    });
    handle.addEventListener('pointermove', (e) => {
      if (!start) return;
      apply(start.w + (start.x - e.clientX));
      if (state.view === 'preview') drawPreviewAreas();
    });
    const end = () => {
      if (!start) return;
      start = null;
      document.body.classList.remove('is-resizing');
      savePref(prefKey, String(current()));
      if (state.view === 'preview') drawPreviewAreas();
    };
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
    handle.addEventListener('dblclick', () => {
      savePref(prefKey, String(apply(defaultW)));
      if (state.view === 'preview') drawPreviewAreas();
    });
    handle.addEventListener('keydown', (e) => {
      const step = e.shiftKey ? 64 : 16;
      if (e.key === 'ArrowLeft') apply(current() + step);
      else if (e.key === 'ArrowRight') apply(current() - step);
      else return;
      e.preventDefault();
      savePref(prefKey, String(current()));
    });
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
      if (e.target.closest('.js-revert')) { revertCode(); return; }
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

    // 도구바 / 줌
    $$('.tool[data-tool]').forEach((b) => b.addEventListener('click', () => setTool(b.dataset.tool)));
    $('#btnZoom').addEventListener('click', zoomFit);
    $('#zoomFit').addEventListener('click', zoomFit);
    $('#zoomIn').addEventListener('click', () => zoomStep(1));
    $('#zoomOut').addEventListener('click', () => zoomStep(-1));
    $('#zoomSelect').addEventListener('change', (e) => setZoom(Number(e.target.value)));
    // Ctrl + 마우스 휠로 확대·축소
    $('#canvasScroll').addEventListener('wheel', (e) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      zoomStep(e.deltaY < 0 ? 1 : -1);
    }, { passive: false });

    // 코드 옵션
    $('#optNoTable').addEventListener('change', (e) => {
      state.noTable = e.target.checked;
      savePref('noTable', state.noTable ? '1' : '');
      renderCode();
      msg(state.noTable ? 'table 없이 이미지와 map만 출력해요' : 'table 구조로 출력해요');
    });
    $('#optFooter').addEventListener('change', (e) => {
      state.footer = e.target.checked;
      savePref('footer', state.footer ? '1' : '');
      renderCode();
      msg(state.footer ? '코드 마지막에 공통 하단을 붙여요' : '공통 하단을 뺐어요');
    });

    // 패널 너비 조절
    bindResizer($('#panelResizer'), $('.editor'), '--panel-w', 'panelW', 320);
    bindResizer($('#pvResizer'), $('.preview'), '--pv-side-w', 'pvSideW', 420);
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
    stage.addEventListener('contextmenu', (e) => {
      const ha = e.target.closest('.area[data-id]');
      if (!ha) return;
      e.preventDefault();
      const id = Number(ha.dataset.id);
      if (state.selected !== id) select(id, { scrollCard: true });
      openCtxMenu(e.clientX, e.clientY, id);
    });

    // 컨텍스트 메뉴
    const menu = $('#ctxMenu');
    menu.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]');
      if (b && !b.disabled) runCtxAction(b.dataset.act);
    });
    menu.addEventListener('keydown', (e) => {
      const items = $$('button:not(:disabled)', menu);
      const i = items.indexOf(document.activeElement);
      if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
      if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
      if (e.key === 'Escape') { e.preventDefault(); closeCtxMenu(); }
    });
    document.addEventListener('pointerdown', (e) => {
      if (!menu.hidden && !e.target.closest('#ctxMenu')) closeCtxMenu();
    });
    window.addEventListener('blur', closeCtxMenu);
    $('#canvasScroll').addEventListener('scroll', closeCtxMenu);

    // Alt를 누르고 있으면 영역 위 커서를 '복사'로 바꾼다
    const setAlt = (on) => stage.classList.toggle('is-alt', on);
    window.addEventListener('keydown', (e) => { if (e.key === 'Alt') setAlt(true); });
    window.addEventListener('keyup', (e) => { if (e.key === 'Alt') setAlt(false); });
    window.addEventListener('blur', () => setAlt(false));

    // 탭
    $('#tabProps').addEventListener('click', () => setTab('props'));
    $('#tabCode').addEventListener('click', () => setTab('code'));

    // 분할 수 / 분할 칩
    $('#sliceMinus').addEventListener('click', () => changeSliceCount(sliceCount() - 1));
    $('#slicePlus').addEventListener('click', () => changeSliceCount(sliceCount() + 1));
    $('#sliceEven').addEventListener('click', splitEvenly);
    $('#sliceCount').addEventListener('change', (e) => {
      const v = Number(e.target.value);
      if (Number.isFinite(v)) changeSliceCount(v);
      else renderSliceControls();
    });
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
    $('#inBase').addEventListener('input', (e) => {
      state.baseUrl = e.target.value;
      if (!baseError()) savePref('baseUrl', state.baseUrl.trim());
      renderBaseError(); renderCode(); renderStatus(); renderActions();
    });
    $('#inPrefix').addEventListener('input', (e) => { state.prefix = e.target.value; renderFileHint(); renderCode(); });
    $('#sliceAlts').addEventListener('input', (e) => {
      const i = Number(e.target.dataset.salt);
      if (Number.isNaN(i)) return;
      state.sliceAlts[i] = e.target.value;
      renderCode();
    });

    // 코드 탭 편집
    $('#btnCodeEdit').addEventListener('click', () => setCodeEditing(!state.codeEditing));
    const edit = $('#codeEdit');
    edit.addEventListener('input', () => {
      clearTimeout(editTimer);
      editTimer = setTimeout(onCodeEdit, 250);
    });
    edit.addEventListener('keydown', (e) => {
      if (e.key !== 'Tab' || e.shiftKey || e.ctrlKey || e.altKey || e.metaKey) return;
      e.preventDefault();
      const s = edit.selectionStart;
      edit.setRangeText('  ', s, edit.selectionEnd, 'end');
      edit.dispatchEvent(new Event('input'));
    });
    $$('[data-client]').forEach((b) => b.addEventListener('click', () => { state.client = b.dataset.client; renderClient(); drawPreviewAreas(); }));
    $('#showAreas').addEventListener('change', (e) => { state.showAreas = e.target.checked; drawPreviewAreas(); });
    $('#mailBody').addEventListener('click', (e) => {
      const link = e.target.closest('area, a');
      if (!link) return;
      e.preventDefault();
      const ov = link.dataset.idx != null ? $(`[data-ov="${link.dataset.idx}"]`) : null;
      if (ov) { ov.classList.remove('is-flash'); void ov.offsetWidth; ov.classList.add('is-flash'); }
      const href = (link.getAttribute('href') || '').trim();
      toast(href ? `새 창에서 열려요 → ${href}` : `"${link.getAttribute('alt') || '이 링크'}"는 URL이 비어 있어요`);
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
        if (state.view !== 'home') {
          e.preventDefault();
          if (document.activeElement === edit) { clearTimeout(editTimer); onCodeEdit(); }
          copyCode();
        }
        return;
      }
      if (state.view !== 'editor') return;
      const t = e.target;
      if (t.closest && t.closest('input, textarea, select, [contenteditable="true"], #ctxMenu')) {
        if (e.key === 'Escape' && !t.closest('#ctxMenu')) t.blur();
        return;
      }
      // Alt만 눌렀다 뗄 때 브라우저 메뉴로 포커스가 가는 것을 막는다 (Alt + 드래그 복제용)
      if (e.key === 'Alt') { e.preventDefault(); return; }
      if ((e.ctrlKey || e.metaKey) && e.code === 'KeyD') {
        e.preventDefault();
        const a = findArea(state.selected);
        if (a) {
          const copy = duplicateArea(a, 20);
          if (copy) msg(`링크 ${areaNo(copy.id)}로 복제했어요. 끌어서 위치를 옮기세요`);
        }
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const step = e.shiftKey ? 10 : 1;
      switch (e.code) {
        case 'ArrowLeft': if (state.selected) { e.preventDefault(); nudgeSelected(-step, 0); } break;
        case 'ArrowRight': if (state.selected) { e.preventDefault(); nudgeSelected(step, 0); } break;
        case 'ArrowUp': if (state.selected) { e.preventDefault(); nudgeSelected(0, -step); } break;
        case 'ArrowDown': if (state.selected) { e.preventDefault(); nudgeSelected(0, step); } break;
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
  state.noTable = loadPref('noTable') === '1';
  state.footer = loadPref('footer') === '1';
  $('#optNoTable').checked = state.noTable;
  $('#optFooter').checked = state.footer;
  bind();
  route();
})();
