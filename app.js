const cfg = window.APP_CONFIG;
// 프로젝트 페이지들이 같은 origin을 쓰므로 인증 정보는 이 모듈에만 보관한다.
let token = null, refreshToken = null, me = null, sessionRefresh = null;
let cards = [], myActions = new Map(); // card_id -> Set(action)
let teamActions = null, teamRefresh = null, refreshTimer;
const pendingActions = new Map();
let openPopover = null, popoverPinned = false;
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

async function api(path, opts = {}) {
  if (cfg.mode === "mock") {
    const r = await fetch(cfg.mockBase + path, { ...opts, headers: { "content-type": "application/json", ...(token ? { authorization: "Bearer " + token } : {}) } });
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || r.status);
    return r.json();
  }
  // supabase mode
  if (path === "/login") {
    const r = await fetch(cfg.supabaseUrl + "/functions/v1/login", { method: "POST",
      headers: { "content-type": "application/json", apikey: cfg.anonKey }, body: opts.body });
    if (!r.ok) throw new Error("비밀번호가 맞지 않습니다");
    return r.json();
  }
  const map = { "/cards": "/rest/v1/cards?select=*&order=upload_date.desc&limit=2000",
                "/actions": "/rest/v1/user_actions?select=card_id,action",
                "/team-actions": "/rest/v1/rpc/get_team_actions",
                "/admin/log": "/rest/v1/admin_action_log?select=*&order=created_at.desc&limit=500" };
  if (path === "/action") {
    const b = JSON.parse(opts.body);
    const r = await authorizedFetch("/rest/v1/rpc/set_action", { method: "POST",
      body: JSON.stringify({ p_card_id: b.card_id, p_action: b.action, p_on: b.on }) });
    if (!r.ok) throw new Error("저장 실패"); return {};
  }
  const r = await authorizedFetch(map[path], opts);
  if (!r.ok) throw new Error("조회 실패 " + r.status);
  return r.json();
}

async function authorizedFetch(path, opts) {
  const send = accessToken => fetch(cfg.supabaseUrl + path, { ...opts,
    headers: { apikey: cfg.anonKey, authorization: "Bearer " + accessToken, "content-type": "application/json" } });
  const previousToken = token;
  const r = await send(previousToken);
  if (r.status === 401 && (token !== previousToken || await refreshSession())) return send(token);
  return r;
}
// 액세스 토큰 만료 시 페이지가 열려 있는 동안에만 refresh_token으로 갱신한다.
function refreshSession() {
  if (!refreshToken) return false;
  if (!sessionRefresh) sessionRefresh = (async () => {
    const r = await fetch(cfg.supabaseUrl + "/auth/v1/token?grant_type=refresh_token", { method: "POST",
      headers: { "content-type": "application/json", apikey: cfg.anonKey },
      body: JSON.stringify({ refresh_token: refreshToken }) });
    if (!r.ok) return false;
    const s = await r.json();
    if (!s.access_token || !s.refresh_token) return false;
    token = s.access_token; refreshToken = s.refresh_token;
    return true;
  })().finally(() => { sessionRefresh = null; });
  return sessionRefresh;
}
async function login() {
  if ($("loginBtn").disabled) return;
  $("loginBtn").disabled = true;
  $("loginErr").textContent = "";
  try {
    const res = await api("/login", { method: "POST", body: JSON.stringify({ password: $("pw").value }) });
    token = res.token; refreshToken = res.refresh_token || null; me = res.user;
    $("pw").value = "";
    await enter();
  } catch (e) {
    token = refreshToken = me = null;
    $("loginErr").textContent = e.message;
  } finally {
    $("loginBtn").disabled = false;
  }
}
async function enter() {
  // 카드 데이터는 로그인 토큰이 있어야만 서버가 내려준다. 프론트에 내장돼 있지 않다.
  cards = await api("/cards");
  const acts = await api("/actions");
  myActions = new Map();
  for (const a of acts) {
    const id = String(a.card_id);
    if (!myActions.has(id)) myActions.set(id, new Set());
    myActions.get(id).add(a.action);
  }
  $("login").hidden = true; $("app").hidden = false;
  $("who").textContent = me.name + (me.is_admin ? " (관리자)" : "");
  $("adminBtn").hidden = !me.is_admin;
  const months = [...new Set(cards.map(c => (c.upload_date || "").slice(0, 7)).filter(Boolean))].sort().reverse();
  $("month").innerHTML = '<option value="">전체 기간</option>' + months.map(m =>
    `<option value="${esc(m)}">${esc(m.slice(0,4))}년 ${Number(m.slice(5))}월</option>`).join("");
  $("teamStatus").textContent = "팀 좋아요와 숨김을 불러오는 중입니다.";
  render();
  await refreshTeamActions();
  clearInterval(refreshTimer);
  refreshTimer = setInterval(() => {
    if (document.visibilityState === "visible") refreshTeamActions();
  }, 30000);
}
const actionLabels = { like: "좋아요", hide: "숨김" };
function teamAction(id, action) { return teamActions?.get(String(id))?.get(action); }
function parseTeamActions(rows) {
  if (!Array.isArray(rows)) throw new Error("잘못된 팀 행동 응답");
  const result = new Map();
  for (const row of rows) {
    if (!row || !["string", "number"].includes(typeof row.card_id) || !Object.hasOwn(actionLabels, row.action) ||
        !Number.isInteger(row.actor_count) || row.actor_count < 0 || !Array.isArray(row.actor_names) ||
        !row.actor_names.every(name => typeof name === "string")) throw new Error("잘못된 팀 행동 응답");
    const id = String(row.card_id);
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
async function loadTeamActions() {
  try {
    const next = parseTeamActions(await api("/team-actions", { method: "GET", cache: "no-store" }));
    const changed = !sameTeamActions(teamActions, next);
    teamActions = next;
    $("teamStatus").textContent = "";
    $("teamRetry").hidden = true;
    if (changed) render();
  } catch {
    $("teamStatus").textContent = teamActions
      ? "팀 좋아요와 숨김을 새로 불러오지 못했습니다. 마지막으로 확인한 상태를 표시합니다."
      : "팀 좋아요와 숨김을 불러오지 못했습니다. 다시 시도해 주세요.";
    $("teamRetry").hidden = false;
  }
}
function refreshTeamActions(afterWrite = false) {
  if (teamRefresh && !afterWrite) return teamRefresh;
  // 저장 후 조회를 이미 진행 중인 조회와 합치지 않는다.
  const request = (teamRefresh ?? Promise.resolve()).then(loadTeamActions).finally(() => {
    if (teamRefresh === request) teamRefresh = null;
  });
  teamRefresh = request;
  return request;
}
function safeUrl(value, image = false) {
  if (typeof value !== "string" || !value.trim()) return "";
  if (image && /^data:image\/[a-z0-9.+-]+(?:;[^,]*)?,/i.test(value)) return esc(value);
  try {
    if (["http:", "https:"].includes(new URL(value, location.href).protocol)) return esc(value);
  } catch { /* invalid URL */ }
  return "";
}
function actionMarkup(id, action, index) {
  id = String(id);
  const mine = myActions.get(id)?.has(action) ?? false;
  const pending = pendingActions.get(id)?.has(action) ?? false;
  const { count, names } = teamAction(id, action) ?? { count: 0, names: [] };
  const label = actionLabels[action];
  const toggle = action === "like" ? `${mine ? "♥" : "♡"} 좋아요` : mine ? "내 숨김 해제" : "숨기기";
  const actorHeading = action === "like" ? "좋아요 누른 사람" : "숨긴 사람";
  const panelId = `actors-${action}-${index}`;
  return `<div class="action-controls">
      <button type="button" data-act="${action}" data-id="${esc(id)}" class="action-button${mine ? " on" : ""}"
        aria-pressed="${mine}"${pending ? ' aria-disabled="true"' : ""}>${toggle}</button>
      <div class="action-count">
        <button type="button" data-count="${action}" data-id="${esc(id)}" class="count-button${count ? " team-on" : ""}"
          aria-label="팀 ${label} ${count}명, ${actorHeading} 보기" aria-expanded="false" aria-controls="${panelId}">${count}명</button>
        <div id="${panelId}" class="actor-list" hidden><strong>${actorHeading}</strong>
          ${names.length ? `<ul>${names.map(name => `<li>${esc(name)}</li>`).join("")}</ul>`
            : `<p>${count ? "표시할 이름이 없습니다." : "아직 없습니다."}</p>`}
        </div>
      </div>
    </div>`;
}
function render() {
  const focus = grid.contains(document.activeElement) ? document.activeElement : null;
  const oldCount = openPopover?.querySelector("[data-count]");
  const wasPinned = popoverPinned;
  showPopover(null);
  if (!teamActions) { grid.innerHTML = ""; return; }
  const cat = $("cat").value, month = $("month").value;
  const list = cards.filter(c =>
    (!cat || c.category === cat) &&
    (!month || (c.upload_date || "").startsWith(month)) &&
    (!$("onlyLike").checked || (teamAction(c.id, "like")?.count ?? 0) > 0) &&
    ($("showHidden").checked || !teamAction(c.id, "hide")?.count));
  grid.innerHTML = list.map((c, index) => {
    const hidden = (teamAction(c.id, "hide")?.count ?? 0) > 0;
    const d = c.upload_date ? `${Number(c.upload_date.slice(5,7))}월 ${Number(c.upload_date.slice(8,10))}일` : "";
    const image = safeUrl(c.image_data, true), post = safeUrl(c.post_url);
    const market = safeUrl(c.market_price_url), china = safeUrl(c.china_price_url);
    return `<article class="card ${hidden ? "hidden-card" : ""}">
      <div class="meta">@${esc(c.seller_id)} · 팔로워 ${esc(c.followers_text)}${hidden ? ' <span class="hidden-badge">팀 숨김</span>' : ""}</div>
      ${image ? `<img src="${image}" alt="">` : ""}
      <h3>${esc(c.title)}</h3>
      <div class="meta">${esc(c.category)} · 업로드 일자 ${d} · 댓글/좋아요 ${esc(c.comments)}/${esc(c.likes)}</div>
      <div>시중가 ${esc(c.market_price_text || "미확인")} ${market ? `<a href="${market}" target="_blank" rel="noopener">상품 링크</a>` : ""}</div>
      <div>중국 도매가 ${esc(c.china_price_text || "미확인")} ${china ? `<a href="${china}" target="_blank" rel="noopener">상품 링크</a>` : ""}</div>
      <div class="meta">${esc(c.differentiator)}</div>
      <div class="row">
        ${actionMarkup(c.id, "like", index)}
        ${actionMarkup(c.id, "hide", index)}
        ${post ? `<a href="${post}" target="_blank" rel="noopener">게시물</a>` : ""}
      </div></article>`;
  }).join("") || '<p class="empty">조건에 맞는 카드가 없습니다.</p>';
  const replacement = old => {
    const key = old.dataset.act ? "act" : old.dataset.count ? "count" : null;
    if (!key) return null;
    return [...grid.querySelectorAll(`button[data-${key}]`)].find(b =>
      b.dataset.id === old.dataset.id && b.dataset[key] === old.dataset[key]);
  };
  if (focus && focus !== grid) (replacement(focus) ?? grid).focus({ preventScroll: true });
  const nextCount = oldCount && replacement(oldCount);
  if (nextCount) showPopover(nextCount.closest(".action-count"), wasPinned);
}
function showPopover(group, pinned = false) {
  if (group === openPopover) { popoverPinned = pinned; return; }
  if (openPopover) {
    openPopover.querySelector("[data-count]").setAttribute("aria-expanded", "false");
    openPopover.querySelector(".actor-list").hidden = true;
  }
  openPopover = group;
  popoverPinned = pinned;
  if (group) {
    group.querySelector("[data-count]").setAttribute("aria-expanded", "true");
    group.querySelector(".actor-list").hidden = false;
  }
}
const grid = $("grid");
grid.addEventListener("pointerover", e => {
  const group = e.target.closest(".action-count");
  if (e.pointerType === "mouse" && group && !group.contains(e.relatedTarget) && !popoverPinned) showPopover(group);
});
grid.addEventListener("pointerout", e => {
  const group = e.target.closest(".action-count");
  if (e.pointerType === "mouse" && group && group === openPopover && !popoverPinned &&
      !group.contains(e.relatedTarget) && !group.querySelector("[data-count]").matches(":focus-visible")) showPopover(null);
});
grid.addEventListener("focusin", e => {
  if (e.target.matches("[data-count]:focus-visible")) showPopover(e.target.closest(".action-count"));
});
grid.addEventListener("focusout", e => {
  if (openPopover?.contains(e.target) && !openPopover.contains(e.relatedTarget)) showPopover(null);
});
document.addEventListener("click", e => {
  if (openPopover && !openPopover.contains(e.target)) showPopover(null);
});
document.addEventListener("keydown", e => {
  if (e.key === "Escape" && openPopover) showPopover(null);
});
grid.addEventListener("click", async (e) => {
  const count = e.target.closest("button[data-count]");
  if (count) {
    const group = count.closest(".action-count");
    if (group === openPopover && popoverPinned) showPopover(null);
    else showPopover(group, true);
    return;
  }
  const b = e.target.closest("button[data-act]"); if (!b) return;
  const id = b.dataset.id, action = b.dataset.act;
  if (!pendingActions.has(id)) pendingActions.set(id, new Set());
  const pending = pendingActions.get(id);
  if (pending.has(action)) return;
  pending.add(action);
  b.setAttribute("aria-disabled", "true");
  $("actionErr").textContent = "";
  const on = !myActions.get(id)?.has(action);
  try {
    await api("/action", { method: "POST", body: JSON.stringify({ card_id: id, action, on }) });
    if (!myActions.has(id)) myActions.set(id, new Set());
    if (on) myActions.get(id).add(action);
    else myActions.get(id).delete(action);
    await refreshTeamActions(true);
  } catch {
    $("actionErr").textContent = "내 행동을 저장하지 못했습니다. 다시 시도해 주세요.";
  } finally {
    pending.delete(action);
    if (!pending.size) pendingActions.delete(id);
    render();
  }
});
$("adminBtn").onclick = async () => {
  const rows = await api("/admin/log");
  $("admin").hidden = false;
  $("logTable").querySelector("tbody").innerHTML = rows.map(r =>
    `<tr><td>${esc(new Date(r.created_at).toLocaleString("ko-KR"))}</td><td>${esc(r.user_name)}</td>
     <td>${esc(r.card_title)} (@${esc(r.seller_id)})</td>
     <td>${r.action === "like" ? "좋아요" : "숨기기"} ${r.event_type === "set" ? "설정" : "해제"}</td></tr>`).join("");
};
$("loginBtn").onclick = login;
$("pw").addEventListener("keydown", e => { if (e.key === "Enter") login(); });
$("logoutBtn").onclick = () => location.reload();
for (const id of ["cat","month","onlyLike","showHidden"]) $(id).addEventListener("change", render);
$("teamRetry").onclick = () => refreshTeamActions();
window.addEventListener("focus", () => {
  if (!$("app").hidden) refreshTeamActions();
});
