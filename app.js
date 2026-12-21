const cfg = window.APP_CONFIG;
const $ = id => document.getElementById(id);
const app = $("app"), grid = $("grid"), auditBody = $("logTable").tBodies[0];
const MONTH = /^\d{4}-(?:0[1-9]|1[0-2])$/;
const paths = {
  cards: "/rest/v1/ui_cards?select=card_id,position,html&order=position.asc,card_id.asc",
  panels: "/rest/v1/ui_panels?select=panel_id,html",
  actions: "/rest/v1/user_actions?select=card_id,action",
  team: "/rest/v1/rpc/get_team_actions",
  action: "/rest/v1/rpc/set_action",
  audit: "/rest/v1/admin_action_log?select=*&order=created_at.desc&limit=500"
};
const actionLabels = { like: "좋아요", hide: "숨김" };
const actorLabels = { like: "좋아요 누른 사람", hide: "숨긴 사람" };
let session = null, refreshTimer, auditVersion = 0;
let cards = new Map(), panels = [], groupCounts = new Map();
let myActions = new Map(), teamActions = null, pendingActions = new Map();
let openPopover = null, popoverPinned = false;
const initialFilters = () => ({ cat: 'all', year: 'all', month: 'all', sortKeys: ['comments'], flags: new Set(), priceMin: null, priceMax: null });
let state = initialFilters();
const expandedGroups = new Set();
const defaultYearOptions = [...$("yearSelect").options]; const defaultMonthOptions = [...$("monthSelect").options];
const categoryButtons = [...$("filterbar").querySelectorAll('.segment[data-group="cat"] button[data-v]')];
const SESSION_KEY = 'gift-list-session';
function saveSession(s){ try{ localStorage.setItem(SESSION_KEY, JSON.stringify({token:s.token,refreshToken:s.refreshToken,me:s.me})); }catch{} }
function clearSavedSession(){ try{ localStorage.removeItem(SESSION_KEY); }catch{} }
function showSkeleton(){ const sk=$("skeleton"); if(!sk.children.length){ for(let i=0;i<8;i++){ const d=document.createElement('div'); d.className='skeleton-card'; d.innerHTML='<div class="skeleton-block skeleton-img"></div><div class="skeleton-block skeleton-line"></div><div class="skeleton-block skeleton-line short"></div>'; sk.appendChild(d);} } sk.hidden=false; }
function hideSkeleton(){ $("skeleton").hidden=true; }
function renderSortChips(){ document.querySelectorAll('#sortChips .sortchip').forEach(b=>{ const i=state.sortKeys.indexOf(b.dataset.sort); b.classList.toggle('on',i>=0); const badge=b.querySelector('.sortbadge'); badge.hidden=i<0; badge.textContent=i>=0?String(i+1):''; }); }

function updateUpdatedDate() {
  const latest = [...cards.values()]     .map(card => card.el.dataset.upload || '')     .filter(value => /^\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])$/.test(value))     .sort()     .at(-1);
  if (!latest) return;
  const [year, month, day] = latest.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));   if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return;
  const weekday = '일월화수목금토'[date.getUTCDay()];
  document.getElementById('updatedDate').textContent = '최종 업데이트: ' + month + '/' + day + '(' + weekday + ')';

}
function showText(element, text) {
  element.textContent = text;
  element.hidden = !text;
}
function isCurrent(s) { return !!s && s === session && !s.abort.signal.aborted; }
function supabase(path, opts = {}, accessToken) {
  return fetch(cfg.supabaseUrl.replace(/\/+$/, "") + path, {
    ...opts, cache: "no-store", credentials: "omit", redirect: "error",
    headers: { apikey: cfg.anonKey, ...(accessToken ? { authorization: "Bearer " + accessToken } : {}),
      ...(opts.body ? { "content-type": "application/json" } : {}) }
  });
}
function refreshSession(s) {
  if (!isCurrent(s) || !s.refreshToken) return false;
  if (!s.refreshWork) s.refreshWork = (async () => {
    const r = await supabase("/auth/v1/token?grant_type=refresh_token", { method: "POST", signal: s.abort.signal,
      body: JSON.stringify({ refresh_token: s.refreshToken }) });
    if (!r.ok || !isCurrent(s)) return false;
    const data = await r.json();
    if (!isCurrent(s) || !data.access_token || !data.refresh_token) return false;
    s.token = data.access_token;
    s.refreshToken = data.refresh_token;
    saveSession(s);
    return true;
  })().finally(() => { s.refreshWork = null; });
  return s.refreshWork;
}
async function authorized(s, path, opts = {}) {
  if (!isCurrent(s)) throw new Error("세션이 종료되었습니다.");
  const send = token => supabase(path, { ...opts, signal: s.abort.signal }, token);
  const previousToken = s.token;
  let r = await send(previousToken);
  if (r.status === 401 && isCurrent(s) && (s.token !== previousToken || await refreshSession(s)) && isCurrent(s)) {
    r = await send(s.token);
  }
  if (r.status === 401 && isCurrent(s)) endSession("로그인이 만료되었습니다. 다시 들어와 주세요.");
  if (!r.ok || !isCurrent(s)) throw new Error("서버 요청을 완료하지 못했습니다.");
  return r;
}
/* ui_cards can exceed the default 1,000-row cap, so page through all rows with limit/offset. */
async function readCardRows(s) {
  const pageSize = 500, rows = [];
  for (let offset = 0; ; offset += pageSize) {
    const page = await readRows(s, paths.cards + "&limit=" + pageSize + "&offset=" + offset);
    rows.push(...page);
    if (page.length < pageSize) return rows;
  }
}
async function readRows(s, path) {
  const rows = await (await authorized(s, path)).json();
  if (!Array.isArray(rows)) throw new Error("잘못된 데이터 응답");
  return rows;
}

// The template is inert. Only the original HTML vocabulary is accepted, before any DOM insertion.
const tags = new Set("a article b button dd details div dl dt figcaption figure footer h2 h3 img li p span summary table tbody td th thead tr ul".split(" "));
const tagAttributes = {
  a: "href rel target", article: "data-band data-cat data-checked data-comments data-copyline data-end data-favid data-future data-futureflag data-group data-likes data-market data-new data-now data-nowflag data-source data-start data-status data-upload",
  button: "aria-label aria-pressed data-groupbtn data-v type", details: "style", div: "data-sellergroup id",
  img: "alt loading src", span: "title", summary: "style", tr: "data-cats"
};
const inlineStyles = { details: "margin:24px 0", summary: "cursor:pointer;color:#888" };
function safeLink(value) {
  if (!/^https?:\/\//i.test(value) || /[\u0000-\u001f\u007f]/.test(value)) return false;
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password;
  } catch { return false; }
}
function validatedFragment(html) {
  if (typeof html !== "string" || !html.trim()) throw new Error("비어 있는 화면 조각");
  const tpl = document.createElement("template");
  tpl.innerHTML = html;
  for (const child of tpl.content.childNodes) {
    if (child.nodeType !== 1 && !(child.nodeType === 3 && !child.textContent.trim())) throw new Error("잘못된 최상위 HTML");
  }
  for (const el of tpl.content.querySelectorAll("*")) {
    const tag = el.localName;
    if (el.namespaceURI !== "http://www.w3.org/1999/xhtml" || !tags.has(tag)) throw new Error("허용되지 않는 HTML 태그");
    for (const { name, value } of el.attributes) {
      if (name !== "class" && !tagAttributes[tag]?.split(" ").includes(name)) throw new Error("허용되지 않는 HTML 속성");
      if ((name === "href" && !safeLink(value)) ||
          (name === "src" && !/^data:image\/(?:webp|png|jpeg|gif|avif);base64,[A-Za-z0-9+/]+={0,2}$/i.test(value)) ||
          (name === "style" && inlineStyles[tag] !== value) ||
          (name === "id" && (tag !== "div" || !["guide", "sellers"].includes(value))) ||
          (name === "target" && value !== "_blank") || (name === "type" && value !== "button") ||
          (name === "loading" && value !== "lazy") ||
          (name === "data-upload" && !/^\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])$/.test(value))) throw new Error("허용되지 않는 HTML 속성 값");
    }
    if (tag === "a" && el.target === "_blank") el.relList.add("noopener", "noreferrer");
  }
  return [...tpl.content.children];
}
function cardId(value) {
  if ((typeof value !== "string" && typeof value !== "number") || String(value).trim() === "") throw new Error("잘못된 카드 ID");
  return String(value);
}

function addCoupangPriceHelp(card) {
  const row = [...card.querySelectorAll('.pricefield')].find(field => field.querySelector('dt')?.textContent.trim() === '시중가');
  const price = row?.querySelector('dd');
  if (!price) return;
  const source = [...price.querySelectorAll('a[href]')].find(link => {
    try {
      const url = new URL(link.href);
      return url.protocol === 'https:' && ['www.coupang.com', 'm.coupang.com', 'coupang.com'].includes(url.hostname) &&
        /^\/(?:vp|vm)\/products\/\d+\/?$/.test(url.pathname);
    } catch { return false; }
  });
  if (!source || price.querySelector('.coupang-price-help')) return;
  const title = card.querySelector('h3')?.textContent.trim();
  const help = document.createElement('details');
  help.className = 'coupang-price-help';
  const summary = document.createElement('summary');
  summary.textContent = '쿠팡 링크가 안 열리나요?';
  const explanation = document.createElement('p');
  explanation.textContent = title ? '쿠팡 홈에서 카드 상품명을 검색하세요. 검색 결과는 기존 시중가 출처와 다를 수 있어요.' : '쿠팡 홈에서 카드 상품명을 검색해 보세요.';
  const actions = document.createElement('div');
  actions.className = 'coupang-price-actions';
  const home = document.createElement('a');
  home.href = 'https://www.coupang.com/';
  home.target = '_blank';
  home.rel = 'noopener noreferrer';
  home.textContent = '쿠팡 홈 열기';
  actions.append(home);
  if (title) {
    const copy = document.createElement('button');
    copy.type = 'button';
    copy.textContent = '상품명 복사';
    const status = document.createElement('span');
    status.setAttribute('role', 'status');
    const manual = document.createElement('input');
    manual.setAttribute('aria-label', '쿠팡에서 검색할 상품명');
    manual.value = title;
    manual.readOnly = true;
    manual.hidden = true;
    copy.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(title);
        manual.hidden = true;
        status.textContent = '상품명을 복사했어요.';
      } catch {
        manual.hidden = false;
        manual.focus();
        manual.select();
        status.textContent = '선택된 상품명을 직접 복사하세요.';
      }
    });
    actions.append(copy, status, manual);
  }
  help.append(summary, explanation, actions);
  price.append(help);
}

function parseCardRows(rows) {
  if (!rows.length) throw new Error("카드가 비어 있습니다.");
  const parsed = new Map(), counts = new Map();
  let index = 0;
  for (const row of rows) {
    const id = cardId(row.card_id);
    const [el, extra] = validatedFragment(row.html);
    const bar = el?.querySelector('.sellerbar');
    const like = bar?.querySelector('button.favbtn'), hide = bar?.querySelector('button.hidebtn');
    if (parsed.has(id) || extra || !el?.matches('article.card') || !like || !hide || el.querySelector('[id], article')) throw new Error("잘못된 카드 HTML");
    addCoupangPriceHelp(el);
    el.dataset.cardId = id;
    el._originalPosition = index;
    const group = el.dataset.group;
    if (group) counts.set(group, (counts.get(group) || 0) + 1);
    parsed.set(id, { el, like: addTeamControl(like, 'like', index), hide: addTeamControl(hide, 'hide', index) });
    index++;
  }
  return { parsed, counts };
}
function parsePanels(rows) {
  const parsed = new Map();
  for (const { panel_id: id, html } of rows) {
    if (!['guide', 'sellers', 'extras'].includes(id) || parsed.has(id)) throw new Error("잘못된 패널 ID");
    const els = validatedFragment(html);
    if (id === 'extras' ? (!els.length || els.some(el => !el.matches('details, footer'))) :
      (els.length !== 1 || !els[0].matches(`div.${id}#${id}`))) throw new Error("잘못된 패널 HTML");
    if (els.some(el => el.querySelector('[id], article'))) throw new Error("잘못된 패널 속성");
    parsed.set(id, els);
  }
  if (parsed.size !== 3) throw new Error("패널이 누락되었습니다.");
  return parsed;
}
function parseOwnActions(rows) {
  const parsed = new Map();
  for (const row of rows) {
    const id = cardId(row.card_id);
    if (!Object.hasOwn(actionLabels, row.action)) throw new Error("잘못된 개인 행동 응답");
    if (!parsed.has(id)) parsed.set(id, new Set());
    parsed.get(id).add(row.action);
  }
  return parsed;
}
function parseTeamActions(rows) {
  const result = new Map();
  for (const row of rows) {
    const id = cardId(row.card_id);
    if (!Object.hasOwn(actionLabels, row.action) || !Number.isInteger(row.actor_count) || row.actor_count < 0 ||
        !Array.isArray(row.actor_names) || !row.actor_names.every(name => typeof name === "string")) throw new Error("잘못된 팀 행동 응답");
    if (!result.has(id)) result.set(id, new Map());
    result.get(id).set(row.action, { count: row.actor_count, names: [...row.actor_names].sort() });
  }
  return result;
}
function sameTeamActions(a, b) {
  return a?.size === b.size && [...b].every(([id, actions]) => {
    const old = a.get(id);
    return old?.size === actions.size && [...actions].every(([action, value]) => {
      const prev = old.get(action);
      return prev?.count === value.count && prev.names.length === value.names.length &&
        value.names.every((name, i) => name === prev.names[i]);
    });
  });
}
function teamCount(id, action) { return teamActions?.get(id)?.get(action)?.count ?? 0; }
function setTeamNotice(message, retry = false) {
  $("teamStatus").textContent = message;
  $("teamNotice").hidden = !message;
  $("teamRetry").hidden = !retry;
}
async function loadTeamActions(s) {
  try {
    const next = parseTeamActions(await readRows(s, paths.team));
    if (!isCurrent(s)) return;
    const changed = !sameTeamActions(teamActions, next);
    teamActions = next;
    setTeamNotice('');
    if (changed) { renderActions(); applySort(); apply(); }
    grid.hidden = false;
  } catch {
    if (!isCurrent(s)) return;
    setTeamNotice(teamActions
      ? "팀 좋아요와 숨김을 새로 불러오지 못했습니다. 마지막으로 확인한 상태를 표시합니다."
      : "팀 좋아요와 숨김을 불러오지 못했습니다. 다시 시도해 주세요.", true);
  }
}
function refreshTeamActions(s, afterWrite = false) {
  if (!isCurrent(s)) return;
  if (s.teamWork && !afterWrite) return s.teamWork;
  const request = (s.teamWork ?? Promise.resolve()).then(() => {
    if (isCurrent(s)) return loadTeamActions(s);
  }).finally(() => { if (s.teamWork === request) s.teamWork = null; });
  s.teamWork = request;
  return request;
}

async function login(e) {
  e.preventDefault();
  if ($("loginBtn").disabled) return;
  $("loginBtn").disabled = true;
  $("loginBtn").textContent = "로그인 중";
  showText($("loginErr"), "");
  $("login").hidden = true;
  app.hidden = false;
  grid.hidden = true;
  showSkeleton();
  let s;
  try {
    if (!cfg?.supabaseUrl || !cfg?.anonKey) throw new Error("서비스 설정을 불러오지 못했습니다.");
    const request = supabase("/functions/v1/login", { method: "POST", body: JSON.stringify({ password: $("pw").value }) });
    $("pw").value = "";
    const r = await request;
    if (r.status === 401 || r.status === 400) throw new Error("비밀번호가 맞지 않습니다.");
    if (r.status === 429) throw new Error("로그인 시도가 너무 많습니다. 잠시 후 다시 시도해 주세요.");
    if (!r.ok) throw new Error("로그인 서버에 연결하지 못했습니다. 다시 시도해 주세요.");
    const data = await r.json();
    if (typeof data.token !== "string" || !data.token || (typeof data.user?.name !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(data.user?.id))) throw new Error("로그인 응답을 확인하지 못했습니다.");
    s = session = { token: data.token, refreshToken: data.refresh_token || null, me: data.user, abort: new AbortController() };
    saveSession(s);
    try { await enter(s); }
    catch {
      if (isCurrent(s)) endSession("후보 리스트를 불러오지 못했습니다. 다시 로그인해 주세요.", false);
    }
  } catch (error) {
    hideSkeleton();
    app.hidden = true;
    $("login").hidden = false;
    showText($("loginErr"), error instanceof TypeError ? "서버에 연결하지 못했습니다. 다시 시도해 주세요." : error.message);
  } finally {
    $("pw").value = "";
    $("loginBtn").disabled = false;
    $("loginBtn").textContent = "들어가기";
  }
}
async function enter(s) {
  const [cardRows, panelRows, actRows] = await Promise.all([readCardRows(s), readRows(s, paths.panels), readRows(s, paths.actions + "&user_id=eq." + encodeURIComponent(s.me.id))]);
  if (!isCurrent(s)) return;
  const catalog = parseCardRows(cardRows);
  const privatePanels = parsePanels(panelRows);
  myActions = parseOwnActions(actRows);
  cards = catalog.parsed; updateUpdatedDate();
  groupCounts = catalog.counts;
  const beforeGrid = [...privatePanels.get('guide'), ...privatePanels.get('sellers')];
  const afterGrid = privatePanels.get('extras');
  panels = [...beforeGrid, ...afterGrid];
  grid.before(...beforeGrid);
  grid.after(...afterGrid);
  grid.replaceChildren(...[...cards.values()].map(card => card.el));
  applySort();
  hideSkeleton();
  fillPeriods();
  $("who").textContent = s.me.name + (s.me.is_admin === true ? " (관리자)" : "");
  $("adminBtn").hidden = s.me.is_admin !== true;
  $("login").hidden = true;
  app.hidden = false;
  setTeamNotice("팀 좋아요와 숨김을 불러오는 중입니다.");
  clearInterval(refreshTimer);
  refreshTimer = setInterval(() => { if (document.visibilityState === "visible") refreshTeamActions(s); }, 30000);
  await refreshTeamActions(s);
}
function endSession(message = '', focus = true) {
  clearSavedSession();
  hideSkeleton();
  const previous = session;
  session = null;
  if (previous) {
    previous.token = previous.refreshToken = previous.me = null;
    previous.abort.abort();
  }
  clearInterval(refreshTimer);
  app.hidden = true;
  grid.hidden = true;
  showPopover(null);
  grid.replaceChildren();
  panels.forEach(el => el.remove());
  panels = [];
  cards.clear(); groupCounts.clear(); myActions.clear(); pendingActions.clear();
  teamActions = null;
  closeAudit();
  $("adminBtn").hidden = true;
  $("who").textContent = "";
  state = initialFilters();
  expandedGroups.clear();
  $("yearSelect").replaceChildren(...defaultYearOptions); $("yearSelect").value = 'all'; $("monthSelect").replaceChildren(...defaultMonthOptions);
  $("monthSelect").value = 'all';
  renderSortChips();
  $("priceMin").value = $("priceMax").value = '';
  $("favCount").textContent = $("hiddenCount").textContent = '0';
  renderCategoryCounts();
  $("filterbar").querySelectorAll('.segment[data-group] button').forEach(b => b.classList.toggle('on', b.dataset.v === 'all'));
  $("filterbar").querySelectorAll('button.toggle').forEach(b => { b.classList.remove('on'); b.setAttribute('aria-pressed', 'false'); });
  setView('list', false);
  setTeamNotice('');
  showText($("actionErr"), '');
  showText($("loginErr"), message);
  $("loginForm").reset();
  $("login").hidden = false;
  if (focus) $("pw").focus({ preventScroll: true });
}

// 13:47 list matching/group/sort behavior; fav and hidden now come from the shared team state.
function matchesCommonFilters(c){
  let show=true;
  if(show&&(state.year!=='all'||state.month!=='all')){
    const upload=(c.dataset.upload||'').slice(0,7); show=MONTH.test(upload)&&(state.year==='all'||upload.slice(0,4)===state.year)&&(state.month==='all'||upload.slice(5,7)===state.month);
  }
  if(show&&(state.priceMin!==null||state.priceMax!==null)){
    const mp=parseInt(c.dataset.market,10);
    show=!isNaN(mp)&&(state.priceMin===null||mp>=state.priceMin)&&(state.priceMax===null||mp<=state.priceMax);
  }
  if(show&&state.flags.has('fav'))show=teamCount(c.dataset.cardId, 'like')>0;
  if(show)show=state.flags.has('hidden')?teamCount(c.dataset.cardId, 'hide')>0:teamCount(c.dataset.cardId, 'hide')===0;
  return show;
}
function renderCategoryCounts(results){
  for(const button of categoryButtons){
    const counter=button.querySelector('.category-count');
    const result=results?.get(button.dataset.v);
    const text=result?' '+result.count.toLocaleString('ko-KR'):'';
    if(counter.textContent!==text)counter.textContent=text;
    counter.hidden=!result;
  }
}
function apply(){
  const results=new Map(categoryButtons.map(b=>[b.dataset.v,{count:0,groups:new Set()}]));
  function include(result, collapsedGroup){
    if(!result)return false;
    if(collapsedGroup){
      if(result.groups.has(collapsedGroup))return false;
      result.groups.add(collapsedGroup);
    }
    result.count++;
    return true;
  }
  for(const c of grid.children){
    let show=false;
    if(matchesCommonFilters(c)){
      const {cat,group}=c.dataset;
      const collapsedGroup=group&&!expandedGroups.has(group)?group:null;
      const inAll=include(results.get('all'),collapsedGroup);
      const inCategory=cat!=='all'&&include(results.get(cat),collapsedGroup);
      show=state.cat==='all'?inAll:state.cat===cat&&inCategory;
    }
    c.style.display=show?'flex':'none';
  }
  renderCategoryCounts(teamActions?results:undefined);
  grid.querySelectorAll('[data-groupbtn]').forEach(b=>{
    const g=b.dataset.groupbtn;
    const total=groupCounts.get(g)||0;
    b.textContent='동시 공구 '+total+'개 셀러 · '+(expandedGroups.has(g)?'접기':'펼치기');
  });
  if (openPopover?.closest('.card').style.display === 'none') showPopover(null);
}
function followerVal(c){
  const text=c.querySelector('div.sellerbar .followers b')?.textContent.trim().replace(/,/g,'')||'';
  const n=/^\d+$/.test(text)?Number(text):NaN;
  return Number.isSafeInteger(n)&&n>0?n:null;
}
function sortByKeys(keys){
  const groups=new Map(),blocks=[];
  const val=(m,k)=>k==='comments'?m.comments:k==='likes'?m.likes:k==='teamLikes'?m.teamLikes:m.count;
  const cmpKey=(a,b,k)=>{
    const va=val(a,k),vb=val(b,k);
    if(va===null&&vb!==null)return 1;
    if(vb===null&&va!==null)return -1;
    if(va===null||vb===null||va===vb)return 0;
    return k==='followers_asc'?va-vb:vb-va;
  };
  const compare=(a,b)=>{
    for(const k of keys){ const r=cmpKey(a,b,k); if(r)return r; }
    return b.comments-a.comments||b.likes-a.likes||a.index-b.index;
  };
  [...grid.children].forEach((el,index)=>{
    const g=el.dataset.group;
    const meta={el,count:followerVal(el),comments:+el.dataset.comments||0,likes:+el.dataset.likes||0,teamLikes:teamCount(el.dataset.cardId,'like'),index:el._originalPosition??index};
    if(!g){blocks.push([meta]);return;}
    if(!groups.has(g)){const block=[];groups.set(g,block);blocks.push(block);}
    groups.get(g).push(meta);
  });
  for(const block of blocks)block.sort(compare);
  const rep=block=>{ // group representative per first key direction
    const k=keys[0]; if(!k)return block[0];
    return [...block].sort((a,b)=>cmpKey(a,b,k))[0];
  };
  blocks.sort((a,b)=>compare(rep(a),rep(b)));
  showPopover(null);
  for(const block of blocks)for(const {el} of block)grid.appendChild(el);
}
function applySort(){ sortByKeys(state.flags.has('fav')?['teamLikes','comments']:state.sortKeys); }function uploadMonths(){ return [...grid.children].map(c=>(c.dataset.upload||'').slice(0,7)).filter(m=>MONTH.test(m)); } function fillMonthOptions(){
  const sel=$("monthSelect");
  const months=[...new Set(uploadMonths().filter(m=>state.year==='all'||m.slice(0,4)===state.year).map(m=>m.slice(5,7)))].sort(); sel.replaceChildren(...defaultMonthOptions);
  months.forEach(m=>{const o=document.createElement('option');o.value=m;o.textContent=parseInt(m,10)+'월';sel.appendChild(o);}); if(!months.includes(state.month))state.month='all'; sel.value=state.month; } function fillPeriods(){ const sel=$("yearSelect"); const years=[...new Set(uploadMonths().map(m=>m.slice(0,4)))].sort().reverse(); sel.replaceChildren(...defaultYearOptions); years.forEach(y=>{const o=document.createElement('option');o.value=y;o.textContent=y+'년';sel.appendChild(o);}); if(!years.includes(state.year))state.year='all'; sel.value=state.year; fillMonthOptions();
}
$("filterbar").querySelectorAll('.segment[data-group]').forEach(row=>{
  row.querySelectorAll('button').forEach(b=>b.onclick=()=>{
    row.querySelectorAll('button').forEach(x=>x.classList.remove('on'));
    b.classList.add('on');
    state[row.dataset.group]=b.dataset.v;
    apply();
  });
});
$("filterbar").querySelectorAll('button.toggle').forEach(b=>b.onclick=()=>{
  b.classList.toggle('on');
  b.setAttribute('aria-pressed',b.classList.contains('on')?'true':'false');
  if(b.classList.contains('on'))state.flags.add(b.dataset.flag);
  else state.flags.delete(b.dataset.flag); applySort();
  apply();
});
document.querySelectorAll('#sortChips .sortchip').forEach(b=>b.addEventListener('click',()=>{
  const k=b.dataset.sort;
  const i=state.sortKeys.indexOf(k);
  if(i>=0)state.sortKeys.splice(i,1); else state.sortKeys.push(k);
  renderSortChips();
  applySort();
  apply();
}));
renderSortChips();
$("yearSelect").addEventListener('change',e=>{state.year=e.target.value;fillMonthOptions();apply();}); $("monthSelect").addEventListener('change',e=>{state.month=e.target.value;apply();});
{
  const minEl=$("priceMin"),maxEl=$("priceMax");
  function fmt(el){const v=el.value.replace(/[^0-9]/g,'');el.value=v?parseInt(v,10).toLocaleString('ko-KR'):'';}
  [minEl,maxEl].forEach(el=>el.addEventListener('input',()=>fmt(el)));
  function val(el){const v=el.value.replace(/[^0-9]/g,'');return v?parseInt(v,10):null;}
  function applyPrice(){state.priceMin=val(minEl);state.priceMax=val(maxEl);apply();}
  $("priceApply").addEventListener('click',applyPrice);
  [minEl,maxEl].forEach(el=>el.addEventListener('keydown',e=>{if(e.key==='Enter')applyPrice();}));
  $("priceClear").addEventListener('click',()=>{minEl.value='';maxEl.value='';applyPrice();});
}
const viewToggleBtn=$("viewToggle"), sellerToggleBtn=$("sellerToggle");
function setView(view, scroll = true){
  showPopover(null);
  document.body.classList.toggle('guide-on',view==='guide');
  document.body.classList.toggle('sellers-on',view==='sellers');
  viewToggleBtn.textContent=view==='guide'?'후보 리스트로 돌아가기':'기준·작업 방식';
  sellerToggleBtn.textContent=view==='sellers'?'후보 리스트로 돌아가기':'셀러 리스트';
  if (scroll) window.scrollTo({top:0});
}
viewToggleBtn.addEventListener('click',()=>setView(document.body.classList.contains('guide-on')?'list':'guide'));
sellerToggleBtn.addEventListener('click',()=>setView(document.body.classList.contains('sellers-on')?'list':'sellers'));
app.addEventListener('click', e => {
  const b = e.target.closest('#sellers .sellerfilter button');
  if (!session || !b) return;
  const sellers = b.closest('#sellers');
  sellers.querySelectorAll('.sellerfilter button').forEach(x=>x.classList.remove('on'));
  b.classList.add('on');
  const v=b.dataset.v;
  sellers.querySelectorAll('.sellertable tbody tr').forEach(tr=>{
    tr.style.display=(v==='all'||(tr.dataset.cats||'').split(' ').includes(v))?'':'none';
  });
});

function addTeamControl(button, action, index) {
  const wrap = document.createElement('span');
  wrap.className = `team-action team-action-${action}`;
  button.before(wrap);
  button.dataset.ownAction = action;
  const tally = document.createElement('button');
  tally.type = 'button';
  tally.className = 'team-count';
  tally.dataset.teamCount = action;
  tally.setAttribute('aria-expanded', 'false');
  const popup = document.createElement('div');
  popup.id = `team-actors-${index}-${action}`;
  popup.className = 'team-actors';
  popup.hidden = true;
  tally.setAttribute('aria-controls', popup.id);
  wrap.append(button, tally, popup);
  return { button, tally, popup, actorsKey: null };
}
function renderOwnAction(id, action, button) {
  const mine = myActions.get(id)?.has(action) ?? false;
  const pending = pendingActions.get(id)?.has(action) ?? false;
  button.textContent = action === 'like' ? (mine ? '♥' : '♡') : (mine ? '숨김 해제' : '숨기기');
  button.classList.toggle('on', mine);
  button.setAttribute('aria-pressed', String(mine));
  if (pending) button.setAttribute('aria-disabled', 'true'); else button.removeAttribute('aria-disabled');
  const label = action === 'like' ? (mine ? '내 찜 해제' : '찜하기') : (mine ? '내 숨김 해제' : '숨기기');
  button.setAttribute('aria-label', label);
  button.title = label;
}
function renderActions() {
  const totals = { like: 0, hide: 0 };
  for (const [id, card] of cards) for (const action of Object.keys(actionLabels)) {
    const ui = card[action];
    renderOwnAction(id, action, ui.button);
    const { count, names } = teamActions?.get(id)?.get(action) ?? { count: 0, names: [] };
    if (count > 0) totals[action]++;
    ui.tally.textContent = String(count);
    ui.tally.classList.toggle('team-on', count > 0);
    ui.tally.setAttribute('aria-label', `팀 ${actionLabels[action]} ${count}명, ${actorLabels[action]} 보기`);
    ui.tally.title = `팀 ${actionLabels[action]} ${count}명`;
    const key = JSON.stringify([count, names]);
    if (ui.actorsKey === key) continue;
    ui.actorsKey = key;
    const heading = document.createElement('strong');
    heading.textContent = actorLabels[action];
    const body = document.createElement(names.length ? 'ul' : 'p');
    if (names.length) for (const name of names) {
      const li = document.createElement('li');
      li.textContent = name;
      body.append(li);
    } else body.textContent = count ? '표시할 이름이 없습니다.' : '아직 없습니다.';
    ui.popup.replaceChildren(heading, body);
  }
  $("favCount").textContent = totals.like;
  $("hiddenCount").textContent = totals.hide;
}
function showPopover(group, pinned = false) {
  if (group === openPopover) { popoverPinned = pinned; return; }
  if (openPopover) {
    openPopover.querySelector('[data-team-count]').setAttribute('aria-expanded', 'false');
    openPopover.querySelector('.team-actors').hidden = true;
  }
  openPopover = group;
  popoverPinned = pinned;
  if (group) {
    group.querySelector('[data-team-count]').setAttribute('aria-expanded', 'true');
    group.querySelector('.team-actors').hidden = false;
  }
}
grid.addEventListener('pointerover', e => {
  const group = e.target.closest('.team-action');
  if (e.pointerType === 'mouse' && group && e.target.closest('[data-team-count]') && !popoverPinned) showPopover(group);
});
grid.addEventListener('pointerout', e => {
  const group = e.target.closest('.team-action');
  if (e.pointerType === 'mouse' && group && group === openPopover && !popoverPinned &&
      !group.contains(e.relatedTarget) && !group.querySelector('[data-team-count]').matches(':focus-visible')) showPopover(null);
});
grid.addEventListener('focusin', e => {
  if (e.target.matches('[data-team-count]:focus-visible')) showPopover(e.target.closest('.team-action'));
});
grid.addEventListener('focusout', e => {
  if (openPopover?.contains(e.target) && !openPopover.contains(e.relatedTarget)) showPopover(null);
});
document.addEventListener('click', e => {
  if (openPopover && !openPopover.contains(e.target)) showPopover(null);
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && openPopover) showPopover(null); });
grid.addEventListener('click', async e => {
  const s = session;
  if (!isCurrent(s)) return;
  const groupBtn = e.target.closest('[data-groupbtn]');
  if (groupBtn) {
    const g=groupBtn.dataset.groupbtn;
    if(expandedGroups.has(g))expandedGroups.delete(g); else expandedGroups.add(g);
    apply();
    return;
  }
  const tally = e.target.closest('button[data-team-count]');
  if (tally) {
    const group = tally.closest('.team-action');
    if (group === openPopover && popoverPinned) showPopover(null);
    else showPopover(group, true);
    return;
  }
  const b = e.target.closest('button[data-own-action]');
  if (!b || !teamActions) return;
  const id = b.closest('.card')?.dataset.cardId, action = b.dataset.ownAction;
  if (cards.get(id)?.[action]?.button !== b) return;
  if (!pendingActions.has(id)) pendingActions.set(id, new Set());
  const pending = pendingActions.get(id);
  if (pending.has(action)) return;
  pending.add(action);
  b.setAttribute('aria-disabled', 'true');
  showText($("actionErr"), '');
  const on = !myActions.get(id)?.has(action);
  try {
    await authorized(s, paths.action, { method: 'POST', body: JSON.stringify({ p_card_id: id, p_action: action, p_on: on }) });
    if (!isCurrent(s)) return;
    if (!myActions.has(id)) myActions.set(id, new Set());
    if (on) myActions.get(id).add(action); else myActions.get(id).delete(action);
    renderOwnAction(id, action, b);
    await refreshTeamActions(s, true);
  } catch {
    if (isCurrent(s)) showText($("actionErr"), '내 행동을 저장하지 못했습니다. 다시 시도해 주세요.');
  } finally {
    if (isCurrent(s)) {
      pending.delete(action);
      if (!pending.size) pendingActions.delete(id);
      renderOwnAction(id, action, b);
    }
  }
});

function closeAudit() {
  auditVersion++;
  $("admin").hidden = true;
  $("adminBtn").setAttribute('aria-expanded', 'false');
  showText($("adminStatus"), '');
  auditBody.replaceChildren();
}
$("adminBtn").addEventListener('click', async () => {
  const s = session;
  if (!isCurrent(s) || s.me.is_admin !== true) return;
  if (!$("admin").hidden) { closeAudit(); return; }
  const version = ++auditVersion;
  $("admin").hidden = false;
  $("adminBtn").setAttribute('aria-expanded', 'true');
  showText($("adminStatus"), '사용자 행동 내역을 불러오는 중입니다.');
  try {
    const rows = await readRows(s, paths.audit);
    if (!isCurrent(s) || version !== auditVersion) return;
    auditBody.replaceChildren(...rows.map(row => {
      const tr = document.createElement('tr');
      const date = new Date(row.created_at);
      const action = actionLabels[row.action] ?? '알 수 없는 행동';
      const event = row.event_type === 'set' ? '설정' : '해제';
      for (const value of [Number.isNaN(date.valueOf()) ? '' : date.toLocaleString('ko-KR'), row.user_name,
        `${row.card_title ?? ''}${row.seller_id ? ` (@${row.seller_id})` : ''}`, `${action} ${event}`]) {
        const td = document.createElement('td');
        td.textContent = value ?? '';
        tr.append(td);
      }
      return tr;
    }));
    showText($("adminStatus"), rows.length ? '' : '기록된 행동이 없습니다.');
  } catch {
    if (isCurrent(s) && version === auditVersion) showText($("adminStatus"), '관리자 내역을 불러오지 못했습니다. 닫은 뒤 다시 열어 주세요.');
  }
});
$("loginForm").addEventListener('submit', login);
$("logoutBtn").addEventListener('click', () => endSession());
$("teamRetry").addEventListener('click', () => refreshTeamActions(session));
window.addEventListener('focus', () => { if (!app.hidden) refreshTeamActions(session); });

// 저장된 세션이 있으면 비밀번호 없이 바로 진입
(async () => {
  try {
    const saved = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
    if (!saved?.token || !saved?.me?.id) return;
    $("login").hidden = true;
    app.hidden = false;
    grid.hidden = true;
    showSkeleton();
    const s = session = { token: saved.token, refreshToken: saved.refreshToken || null, me: saved.me, abort: new AbortController() };
    await enter(s);
  } catch {
    endSession('', false);
  }
})();
