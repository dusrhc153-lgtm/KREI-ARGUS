/* 관리자 화면: 자료원 상태·켜기/끄기, 인증키(GitHub Secrets), 수집 실행, 검색어 설정.
   관리자 비밀번호 잠금(assets/lock.js)과 앱 파일 암호화 배포도 여기서 합니다.
   비밀 값은 이 파일·저장소·브라우저 어디에도 저장하지 않습니다. GitHub 토큰만 원하면 이 기기에 기억합니다. */
{
  const { FRUITS, IMG, esc, toast, isSample } = window.FD;
  const $ = id => document.getElementById(id);
  const API = "https://api.github.com";
  const TK = "fd-admin-token", RP = "fd-admin-repo";
  const SOURCES = [
    { id: "price", name: "aT 정산정보 (사용 안 함)", sub: "가격은 아래 공사 자료(서울 가락시장)로만 만듭니다", secrets: ["DATA_GO_KR_KEY"] },
    { id: "news", name: "과일 뉴스", sub: "구글 뉴스 RSS(키 없음) · 네이버 키는 선택", secrets: ["NAVER_CLIENT_ID", "NAVER_CLIENT_SECRET"] },
    { id: "garak_official", name: "서울 가락시장 가격·반입량 (공사)", sub: "서울시농수산식품공사 오픈데이터 (6개 청과법인 · 등급·산지별)", secrets: ["GARAK_ID", "GARAK_PW"] },
    { id: "weather", name: "기상청 관측자료", sub: "기상청 API허브 · 종관(ASOS)·방재(AWS) 전 지점 일자료", secrets: ["KMA_API_KEY"] },
  ];
  const SECRETS = {
    DATA_GO_KR_KEY: ["공공데이터포털 인증키", "https://www.data.go.kr/data/15141809/openapi.do"],
    NAVER_CLIENT_ID: ["네이버 Client ID", "https://developers.naver.com/apps/#/register"],
    NAVER_CLIENT_SECRET: ["네이버 Client Secret", "https://developers.naver.com/apps/#/list"],
    GARAK_ID: ["가락시장 공사 오픈데이터 id (숫자)", "https://www.garak.co.kr/"],
    GARAK_PW: ["가락시장 공사 오픈데이터 passwd", "https://www.garak.co.kr/"],
    KMA_API_KEY: ["기상청 API허브 키", "https://apihub.kma.go.kr/"],
  };
  let token = "", repo = "", info = null, cfg = null, cfgSha = null, status = {}, secretsSet = null, dirty = false;

  const store = {
    get(k) { try { return sessionStorage.getItem(k) || localStorage.getItem(k) || ""; } catch (e) { return ""; } },
    set(k, v, keep) { try { sessionStorage.setItem(k, v); if (keep) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch (e) {} },
    del(k) { try { sessionStorage.removeItem(k); localStorage.removeItem(k); } catch (e) {} },
  };
  async function gh(path, opt = {}) {
    const r = await fetch(API + path, { cache: "no-store", ...opt, headers: { Accept: "application/vnd.github+json", Authorization: "Bearer " + token, "X-GitHub-Api-Version": "2022-11-28", ...(opt.body ? { "Content-Type": "application/json" } : {}) } });
    if (!r.ok) { let m = ""; try { m = (await r.json()).message; } catch (e) {} throw new Error(`${r.status} ${m || r.statusText}`); }
    const t = r.status === 204 ? "" : await r.text();
    return t ? JSON.parse(t) : null;
  }
  const b64u = s => btoa(String.fromCharCode(...new TextEncoder().encode(s)));
  const u64 = b => new TextDecoder().decode(Uint8Array.from(atob(b.replace(/\n/g, "")), c => c.charCodeAt(0)));
  const when = iso => iso ? iso.replace("T", " ").slice(0, 16) : "–";
  // github.io에서는 주소에서 저장소 이름을 읽습니다. 저장소 이름이 바뀌어도 기억해 둔 예전 이름을 쓰지 않습니다
  const guessRepo = () => location.hostname.endsWith("github.io") ? `${location.hostname.split(".")[0]}/${location.pathname.split("/").filter(Boolean)[0] || ""}` : "";
  const connected = () => !!info;

  async function loadPublic() {
    try { const r = await fetch("data/status.json", { cache: "no-cache" }); status = r.ok ? await r.json() : {}; } catch (e) { status = {}; }
    try { const r = await fetch("data/weather/status.json", { cache: "no-cache" }); if (r.ok) status.weather = await r.json(); } catch (e) {}
    if (viewYear == null) { try { const r = await fetch("config/view.json", { cache: "no-cache" }); if (r.ok) viewYear = (await r.json()).base_year || "auto"; } catch (e) {} }
    if (!cfg) { try { const r = await fetch("config/sources.json", { cache: "no-cache" }); cfg = r.ok ? await r.json() : null; } catch (e) {} }
  }
  async function connect() {
    repo = $("adRepo").value.trim().replace(/^https:\/\/github\.com\//, "").replace(/\/$/, "");
    // 붙여 넣을 때 섞이는 공백·줄바꿈·보이지 않는 글자는 뺍니다
    token = $("adToken").value.replace(/[^\x21-\x7e]/g, "");
    if (!/^[\w.-]+\/[\w.-]+$/.test(repo) || !token) return toast("저장소와 토큰을 넣어 주세요");
    if (!/^(github_pat_|gh[a-z]_)\w{20,}$/.test(token)) return connFail("GitHub 토큰이 아닌 값입니다. <b>github_pat_</b>로 시작하는 값을 처음부터 끝까지 복사해 넣어 주세요. 관리자 비밀번호나 기상청·가락시장 인증키는 이 칸에 넣지 않습니다.");
    $("adConn").textContent = "연결하는 중…";
    try {
      info = await gh(`/repos/${repo}`);
      store.set(TK, token, $("adRemember").checked); store.set(RP, repo, true);
      try { const f = await gh(`/repos/${repo}/contents/config/sources.json`); cfg = JSON.parse(u64(f.content)); cfgSha = f.sha; } catch (e) { cfgSha = null; }
      try { const f = await gh(`/repos/${repo}/contents/data/status.json`); status = JSON.parse(u64(f.content)); } catch (e) {}
      try { const f = await gh(`/repos/${repo}/contents/data/weather/status.json`); status.weather = JSON.parse(u64(f.content)); } catch (e) {}
      try { viewYear = JSON.parse(u64((await gh(`/repos/${repo}/contents/config/view.json`)).content)).base_year || "auto"; $("adYear").value = String(viewYear); } catch (e) {}
      await loadSecrets(); await loadRuns();
    } catch (e) {
      info = null;
      if (/^401/.test(e.message)) { store.del(TK); $("adToken").value = ""; }
      return connFail(/^401/.test(e.message) ? "GitHub가 이 토큰을 인정하지 않습니다. 만료됐거나 지워졌거나 일부만 복사된 토큰입니다. 아래 순서로 새로 만들어 넣어 주세요."
        : /^404/.test(e.message) ? "저장소를 찾지 못했습니다. 저장소 이름을 확인해 주세요."
        : /^403/.test(e.message) ? `GitHub가 접근을 막았습니다. 토큰을 만들 때 이 저장소를 골랐는지 확인해 주세요. (${esc(e.message)})`
        : /^\d/.test(e.message) ? esc(e.message) : `GitHub에 닿지 못했습니다. 인터넷 연결이나 기관 보안망을 확인해 주세요. (${esc(e.message)})`);
    }
    render();
  }
  function connFail(html) {
    render();
    $("adConn").innerHTML = `<span role="alert" style="color:var(--up)"><b>연결 실패</b> · ${html}</span>`;
    $("adConnCard").querySelector("details").open = true;
  }
  async function loadSecrets() {
    try { const j = await gh(`/repos/${repo}/actions/secrets?per_page=100`); secretsSet = Object.fromEntries(j.secrets.map(s => [s.name, s.updated_at])); }
    catch (e) { secretsSet = null; toast("인증키 목록을 못 읽었습니다: " + e.message); }
  }
  async function loadRuns() {
    if (!connected()) return;
    try {
      const j = await gh(`/repos/${repo}/actions/runs?per_page=6`);
      $("adRuns").innerHTML = j.workflow_runs.map(r => {
        const st = r.status !== "completed" ? ["", "진행 중"] : r.conclusion === "success" ? ["ok", "성공"] : ["err", "실패"];
        return `<a class="run" href="${esc(r.html_url)}" target="_blank" rel="noopener"><span><i class="dot ${st[0]}"></i>${st[1]}</span><span>${esc(r.name)} <span class="eyebrow">${esc(r.event === "schedule" ? "자동" : "수동")}</span></span><span class="eyebrow">${esc(when(new Date(r.created_at).toLocaleString("sv-SE")))}</span></a>`;
      }).join("") || '<p class="eyebrow">아직 실행 기록이 없습니다</p>';
    } catch (e) { $("adRuns").innerHTML = `<p class="eyebrow">실행 기록을 못 읽었습니다: ${esc(e.message)}</p>`; }
  }
  async function saveSecret(name, value) {
    if (!window.nacl) await new Promise((ok, no) => { const s = document.createElement("script"); s.src = "assets/vendor/nacl-fast.min.js"; s.onload = ok; s.onerror = no; document.head.append(s); });
    if (!window.sealForGitHub) await new Promise((ok, no) => { const s = document.createElement("script"); s.src = "assets/sealbox.js"; s.onload = ok; s.onerror = no; document.head.append(s); });
    const pk = await gh(`/repos/${repo}/actions/secrets/public-key`);
    await gh(`/repos/${repo}/actions/secrets/${name}`, { method: "PUT", body: JSON.stringify({ encrypted_value: window.sealForGitHub(value, pk.key), key_id: pk.key_id }) });
  }
  async function saveConfig() {
    readForm();
    const body = { message: "관리자 화면에서 수집 설정 변경", content: b64u(JSON.stringify(cfg, null, 2) + "\n"), ...(cfgSha ? { sha: cfgSha } : {}) };
    const r = await gh(`/repos/${repo}/contents/config/sources.json`, { method: "PUT", body: JSON.stringify(body) });
    cfgSha = r.content.sha; dirty = false; $("adCfgMsg").textContent = "저장했습니다. 다음 수집부터 적용됩니다.";
  }
  async function dispatch(inputs, wf = "price.yml") {
    await gh(`/repos/${repo}/actions/workflows/${wf}/dispatches`, { method: "POST", body: JSON.stringify({ ref: info.default_branch, inputs }) });
    toast("수집을 시작했습니다. 몇 분 뒤 기록에 보입니다"); setTimeout(loadRuns, 4000);
  }
  const b64url = u => btoa(String.fromCharCode(...u)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  function parsePush(code) {
    const m = /^KREIPUSH1\.([\w-]+)$/.exec((code || "").replace(/\s+/g, ""));
    if (!m) throw new Error("알림 코드 모양이 아닙니다");
    const t = m[1].replace(/-/g, "+").replace(/_/g, "/");
    const j = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(t + "===".slice((t.length + 3) % 4)), c => c.charCodeAt(0))));
    if (!/^https:\/\//.test(j?.s?.endpoint || "") || !j.s.keys?.p256dh || !j.s.keys?.auth) throw new Error("알림 코드가 깨졌습니다");
    const times = Array.isArray(j.times) ? j.times.map(Number).filter(h => h === 7 || h === 14) : [7];
    const f = j.fields || {}, fields = { py: f.py !== false, pn: f.pn !== false, vol: !!f.vol };
    return { s: j.s, items: Array.isArray(j.items) ? j.items.map(String).slice(0, 12) : [], name: String(j.name || "휴대폰").slice(0, 20), times, fields };
  }
  const SLOTS = 8;
  async function devId(endpoint) {
    const h = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(endpoint)));
    return [...h.slice(0, 5)].map(x => x.toString(16).padStart(2, "0")).join("");
  }
  async function removePush(code) {
    const id = await devId(parsePush(code).s.endpoint), d = (cfg?.push?.devices || []).find(x => x.id === id);
    if (!d) return true;
    try { await gh(`/repos/${repo}/actions/secrets/PUSH_SUB_${d.slot}`, { method: "DELETE" }); } catch (err) { if (!/^404/.test(err.message)) throw err; }
    cfg.push.devices = cfg.push.devices.filter(x => x !== d); await saveConfig(); await loadSecrets(); render();
    return true;
  }
  async function addPush(code) {
    const p = parsePush(code);
    const id = await devId(p.s.endpoint);
    cfg ??= {}; cfg.push ??= {}; const devs = cfg.push.devices ??= [];
    let d = devs.find(x => x.id === id);
    if (!d) {
      const used = new Set(devs.map(x => x.slot)), slot = [...Array(SLOTS)].map((_, i) => i + 1).find(i => !used.has(i));
      if (!slot) throw new Error(`휴대폰은 ${SLOTS}대까지입니다. 안 쓰는 기기를 지워 주세요`);
      d = { slot, id }; devs.push(d);
    }
    Object.assign(d, { name: p.name, items: p.items, times: p.times, fields: p.fields, added: new Date().toISOString().slice(0, 10) });
    await saveSecret(`PUSH_SUB_${d.slot}`, JSON.stringify(p));
    await saveConfig(); await loadSecrets(); render();
    return `${p.name} · ${d.slot}번 칸`;
  }
  async function pushReady() {
    if (cfg?.push?.vapid_public && secretsSet?.VAPID_PRIVATE_KEY) return toast("이미 준비돼 있습니다");
    const kp = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign"]);
    const der = new Uint8Array(await crypto.subtle.exportKey("pkcs8", kp.privateKey));
    const raw = new Uint8Array(await crypto.subtle.exportKey("raw", kp.publicKey));
    await saveSecret("VAPID_PRIVATE_KEY", b64url(der));
    cfg ??= {}; (cfg.push ??= {}).vapid_public = b64url(raw);
    await saveConfig(); await loadSecrets(); render();
    toast("알림 준비가 끝났습니다. 이제 휴대폰에서 '알림 받기'를 누르세요");
  }
  function renderPush() {
    const on = connected();
    const devs = cfg?.push?.devices || [];
    const ready = !!(cfg?.push?.vapid_public && secretsSet?.VAPID_PRIVATE_KEY);
    const st = status.push || {};
    $("adPush").innerHTML = !on ? '<p class="eyebrow">연결하면 보입니다</p>' :
      `<p class="eyebrow" style="margin:0 0 6px"><i class="dot ${ready ? "ok" : ""}"></i>${ready ? "알림 준비됨" : "알림 준비 전"}${st.last_run ? ` · 마지막 발송 ${esc(when(st.last_run))} · ${esc(st.message || "")}` : ""}</p>` +
      (devs.length ? devs.map(d => `<div class="sec"><div class="h"><span><b>${esc(d.name || "휴대폰")}</b> <span class="eyebrow">${d.slot}번 칸 · ${esc((d.times || [7]).map(t => t + "시").join("·") || "시간 꺼짐")} · ${esc((d.items || []).join(", ") || "6개 품목 전체")}</span></span><span class="eyebrow">${esc(d.added || "")} <button class="btn" type="button" data-pdel="${d.slot}">삭제</button></span></div></div>`).join("")
        : '<p class="eyebrow">알림 받는 휴대폰이 아직 없습니다</p>');
    $("adPushReady").disabled = !on || ready; $("adPushAdd").disabled = !on || !ready; $("adPushTest").disabled = !on || !ready || !devs.length;
  }
  /* 여러 파일을 커밋 하나로 저장합니다. 수집 작업이 먼저 커밋했으면 최신 내용으로 다시 만듭니다.
     build(read, readBytes) → [{path, text | bytes | remove:true}] */
  async function commitFiles(message, build) {
    for (let n = 0; ; n++) {
      const head = (await gh(`/repos/${repo}/git/ref/heads/${info.default_branch}`)).object.sha;
      const base = (await gh(`/repos/${repo}/git/commits/${head}`)).tree.sha;
      // 1MB가 넘는 파일은 contents로 못 읽어, 폴더 목록에서 번호를 찾아 blob으로 읽습니다
      const readBytes = async p => { const i = p.lastIndexOf("/"), f = (await gh(`/repos/${repo}/contents/${p.slice(0, i).split("/").map(encodeURIComponent).join("/")}?ref=${head}`)).find(x => x.name === p.slice(i + 1)); if (!f) throw new Error("저장소에 파일이 없습니다: " + p); return window.FDLock.unb64((await gh(`/repos/${repo}/git/blobs/${f.sha}`)).content); };
      const read = async p => JSON.parse(new TextDecoder().decode(await readBytes(p)));
      const tree = [];
      for (const f of await build(read, readBytes)) {
        if (f.remove) { tree.push({ path: f.path, mode: "100644", type: "blob", sha: null }); continue; }
        const blob = await gh(`/repos/${repo}/git/blobs`, { method: "POST", body: JSON.stringify({ encoding: "base64", content: f.bytes ? window.FDLock.b64(f.bytes) : b64u(f.text) }) });
        tree.push({ path: f.path, mode: "100644", type: "blob", sha: blob.sha });
      }
      const t = await gh(`/repos/${repo}/git/trees`, { method: "POST", body: JSON.stringify({ base_tree: base, tree }) });
      const c = await gh(`/repos/${repo}/git/commits`, { method: "POST", body: JSON.stringify({ message, tree: t.sha, parents: [head] }) });
      try { await gh(`/repos/${repo}/git/refs/heads/${info.default_branch}`, { method: "PATCH", body: JSON.stringify({ sha: c.sha, force: false }) }); return; }
      catch (e) { if (n >= 3 || !/^(409|422)/.test(e.message)) throw e; }
    }
  }
  const json = o => JSON.stringify(o, null, 1) + "\n";
  const canWrite = () => !!(info?.permissions?.admin || info?.permissions?.push);

  /* 관리자 비밀번호 */
  let opened = false, forgot = false, lockSet = false;
  const view = $("v-admin");
  view.insertAdjacentHTML("afterbegin", `<div class="card gate" id="adGate"><div class="eyebrow">관리자 전용</div><h2>관리자 메뉴가 LOCK 상태입니다</h2>
    <form id="adGateForm" class="field"><input type="text" name="username" value="admin" autocomplete="username" hidden><label class="inp"><span>관리자 비밀번호</span><input id="adGatePw" type="password" autocomplete="current-password" required></label>
    <div class="btns"><button class="btn primary" type="submit">열기</button><button class="btn" type="button" id="adForgot">비밀번호를 잊었어요</button></div></form>
    <div class="eyebrow" id="adGateMsg" role="alert"></div></div>`);
  $("adConn").closest(".card").id = "adConnCard";
  $("adConnCard").insertAdjacentHTML("afterend", `<div class="card" id="adPwCard"><div class="eyebrow">LOCK</div><h3 class="h3">관리자 비밀번호</h3>
    <p class="eyebrow" id="adPwState" style="margin:0 0 8px"></p>
    <form id="adPwForm"><input type="text" name="username" value="admin" autocomplete="username" hidden><div class="two"><label class="inp"><span>새 비밀번호 (6자리 이상)</span><input id="adPw1" type="password" autocomplete="new-password"></label><label class="inp"><span>한 번 더</span><input id="adPw2" type="password" autocomplete="new-password"></label></div>
    <div class="btns"><button class="btn primary" type="submit" id="adPwGo">비밀번호 저장</button><button class="btn" type="button" id="adLockNow">지금 LOCK</button></div></form>
    <div class="eyebrow" id="adPwMsg" role="status"></div>
    <details class="howto"><summary>무엇이 LOCK 되나요</summary><ul class="steps"><li><b>앱 파일</b>은 비밀번호로 암호화해 올립니다. 파일 주소를 직접 열어도 비밀번호 없이는 쓸 수 없습니다.</li><li><b>사과 실측 분석의 시·군·구 값</b>도 암호화해 둡니다. 비밀번호가 없으면 시·도 값만 보입니다.</li><li><b>관리자 메뉴</b>는 화면을 가립니다. 설정을 바꾸는 힘은 GitHub 토큰에 있으니 토큰도 남에게 주지 마세요.</li><li>암호화된 파일은 누구나 받아 비밀번호를 맞혀 볼 수 있습니다. 숫자 6자리는 금방 뚫릴 수 있으니, 꼭 지켜야 할 파일이면 글자를 섞어 길게 정해 주세요.</li><li>비밀번호를 바꾸면 앱 파일과 시·군·구 자료를 새 비밀번호로 다시 LOCK 합니다. 예전 비밀번호를 아는 사람은 저장소 기록에 남은 예전 버전은 열 수 있습니다.</li><li>비밀번호는 어디에도 저장되지 않아 찾을 수 없습니다. 잊으면 GitHub 토큰으로 새로 정하고 앱 파일과 실측 엑셀을 다시 올려야 합니다.</li></ul></details></div>`);
  /* 운영 안내서: 담당자가 이 메뉴만 보고 관리할 수 있게 적습니다. 저장소가 공개이니 비밀번호·인증키·토큰 값은 쓰지 않습니다.
     data-go는 이 화면의 해당 칸으로 가는 링크, data-gh는 지금 저장소의 GitHub 화면 링크(저장소 이름이 바뀌어도 따라감) */
  const go = (id, t) => `<a href="#admin" data-go="${id}">${t}</a>`;
  const GUIDE = [
    ["자료가 안 들어올 때", `<p>${go("adSources", "자료원")}에서 상태 문구를 보고 아래대로 합니다.</p>
      <dl class="gd"><dt>인증키 없음, 아이디·비밀번호가 없습니다</dt><dd>${go("adSecrets", "인증키")}를 넣고 저장합니다.</dd>
      <dt>인증키가 틀렸거나, HTTP 401·403</dt><dd>아래 '인증키 바꾸기'대로 합니다.</dd>
      <dt>거래 0건</dt><dd>휴장일이나 하루 조회 한도를 다 쓴 날입니다. 이틀 넘게 이어지면 가락시장 키를 확인합니다.</dd>
      <dt>꺼져 있음</dt><dd>스위치를 켜고 <b>설정 저장</b>을 누릅니다.</dd>
      <dt>그 밖의 실패</dt><dd>대부분 다음 수집 때 풀립니다. 급하면 ${go("adRuns", "수집 실행")}에서 지금 받습니다.</dd>
      <dt>마지막 실행이 이틀 넘게 그대로</dt><dd><a data-gh="/actions" target="_blank" rel="noopener">GitHub 작업 화면</a>에서 멈춘 작업을 골라 <b>Enable workflow</b>를 누릅니다.</dd></dl>`],
    ["인증키 바꾸기", `<ol class="steps"><li>${go("adSecrets", "인증키")}의 <b>발급받는 곳</b>에서 새 키를 받습니다.</li><li>같은 칸에 붙여 넣고 <b>저장</b>을 누릅니다.</li><li>${go("adRuns", "수집 실행")}에서 확인합니다. 가락시장은 <b>가격만</b>, 기상청은 <b>기상청 접속 확인</b>, 네이버는 <b>뉴스만</b>.</li><li>몇 분 뒤 새로고침해 자료원이 정상인지 봅니다.</li></ol>
      <p class="eyebrow">기상청 계정을 새로 만들었다면 API허브에서 종관(ASOS) 일자료, 방재(AWS) 일자료, 방재(AWS) 매시자료를 활용신청해야 합니다.</p>`],
    ["GitHub 토큰이 만료됐을 때", `<ol class="steps"><li>${go("adConn", "API 관리")}의 <b>토큰 만드는 법</b>대로 새로 만듭니다.</li><li>토큰 칸에 넣고 <b>연결</b>을 누릅니다.</li></ol><p class="eyebrow">토큰이 만료돼도 자동 수집은 계속됩니다.</p>`],
    ["해가 바뀔 때", `<p>${go("adYear", "기준 연도")}가 자동이면 새해 자료가 들어오는 날부터 저절로 바뀝니다. 연도를 직접 골라 두었다면 새 연도로 바꿔야 새 자료가 화면에 나옵니다.</p>`],
    ["담당자가 바뀔 때", `<ul class="steps"><li>GitHub, 기상청, 가락시장 공사, 네이버 계정을 넘겨받습니다. GitHub 계정이 없어지면 사이트도 멈춥니다.</li><li>${go("adPwCard", "관리자 비밀번호")}를 새로 정합니다.</li><li>이전 담당자의 토큰을 <a href="https://github.com/settings/personal-access-tokens" target="_blank" rel="noopener">GitHub 토큰 목록</a>에서 지우고 새로 만듭니다.</li></ul>`],
    ["자동 수집 시간", `<dl class="gd"><dt>07:00, 14:00</dt><dd>가격, 반입량, 뉴스, 휴대폰 알림</dd><dt>10:30, 16:30</dt><dd>기상 관측자료</dd><dt>00:30, 08:00, 14:30 무렵</dt><dd>지난 가격과 반입량 채우기</dd></dl><p class="eyebrow">가락시장 공사 자료는 하루 1만 회까지 조회할 수 있고 자정에 다시 시작됩니다. 직접 채우기는 오후 3시 이후에 실행해야 그날 가격 수집이 밀리지 않습니다.</p><p class="eyebrow">GitHub 사정으로 1시간쯤 늦을 수 있습니다.</p>`],
    ["하지 말아야 할 것", `<ul class="steps"><li>비밀번호, 인증키, 토큰을 저장소 파일에 적지 않습니다. 저장소는 누구나 볼 수 있습니다.</li><li>저장소를 지우거나 비공개로 바꾸지 않습니다. 사이트가 닫힐 수 있습니다.</li><li>저장소 이름을 바꾸면 사이트 주소도 바뀝니다.</li></ul>`],
  ];
  $("adGate").insertAdjacentHTML("afterend", `<div class="card" id="adGuide"><div class="eyebrow">처음 맡은 분께</div><h3 class="h3">운영 안내서</h3>${GUIDE.map(([t, h]) => `<details class="howto"><summary>${t}</summary>${h}</details>`).join("")}</div>`);
  $("adGuide").onclick = e => {
    const a = e.target.closest("[data-go]"); if (!a) return;
    e.preventDefault(); $(a.dataset.go).closest(".card").scrollIntoView({ behavior: "smooth", block: "start" });
  };
  /* 기준 연도: 화면의 '올해'. config/view.json에 저장하면 view-year.yml이 홈·반입량·비교 요약을 다시 만듭니다 */
  $("adGuide").insertAdjacentHTML("afterend", `<div class="card" id="adYearCard"><div class="eyebrow">기준 연도</div><h3 class="h3">화면에서 올해로 볼 연도</h3>
    <p class="eyebrow" style="margin:0 0 8px">전년과 평년, 그래프의 연도 이름이 모든 화면에서 함께 바뀝니다. 지난 연도를 고르면 그해 12월 31일까지의 자료로 계산합니다. 휴대폰 알림과 위젯도 따라갑니다.</p>
    <div class="two" style="align-items:end"><label class="inp"><span>기준 연도</span><select class="sel" id="adYear"></select></label><button class="btn primary" id="adYearGo" type="button" disabled>저장</button></div>
    <div class="eyebrow" id="adYearMsg" role="status" style="margin-top:8px"></div></div>`);
  let viewYear = null;       // 저장된 값: "auto" 또는 연도
  const yearNow = () => { const { last } = window.FD.years(); return viewYear > 0 ? Math.min(viewYear, last) : last; };
  function renderYear(msg) {
    const { first, last } = window.FD.years(), ok = isFinite(first) && isFinite(last), keep = $("adYear").value;
    const ys = ok ? [...Array(last + 1 - first).keys()].map(i => last + 1 - i) : [];
    if (viewYear > 0 && !ys.includes(viewYear)) ys.unshift(viewYear);
    $("adYear").innerHTML = `<option value="auto">자동${ok ? ` (자료의 최근 연도, 지금 ${last}년)` : ""}</option>` + ys.map(y => `<option value="${y}">${y}년${ok && y > last ? " (자료가 들어오면 바뀜)" : ""}</option>`).join("");
    $("adYear").value = msg == null && keep ? keep : String(viewYear || "auto");
    $("adYearGo").disabled = !connected() || !canWrite() || viewYear == null;
    $("adYearMsg").textContent = msg || (!connected() ? "바꾸려면 아래에서 GitHub에 연결해 주세요." : !canWrite() ? "이 토큰에는 쓰기 권한이 없습니다."
      : viewYear > 0 && ok && viewYear < last ? `${last}년 자료가 있지만 기준 연도가 ${viewYear}년이라 화면에 나오지 않습니다.` : "");
  }
  async function saveYear() {
    const v = $("adYear").value === "auto" ? "auto" : +$("adYear").value;
    $("adYearGo").disabled = true; $("adYearMsg").textContent = "저장하는 중…";
    try {
      await commitFiles(`기준 연도 설정: ${v === "auto" ? "자동" : v + "년"}`, async read => [{ path: "config/view.json", text: json({ ...await read("config/view.json"), base_year: v }) }]);
      viewYear = v; window.FD.setYear(v);
      renderYear(`저장했습니다. 지금 기준은 ${yearNow()}년입니다. 이 화면에는 바로, 다른 사람에게는 1~3분 뒤에 바뀝니다.`);
    } catch (e) { $("adYearGo").disabled = false; $("adYearMsg").textContent = "저장 실패: " + e.message; }
  }
  $("adYearGo").onclick = saveYear;

  function renderLock() {
    view.classList.toggle("unlocked", opened); view.classList.toggle("forgot", !opened && forgot);
    $("adGateMsg").textContent = !opened && forgot ? "아래에 GitHub 토큰을 넣고 연결하면 비밀번호를 새로 정할 수 있습니다." : "";
    $("adPwState").textContent = !lockSet ? "아직 비밀번호가 없습니다. 지금은 누구나 이 메뉴를 볼 수 있습니다." : window.FDLock.key ? "설정됨 · 앱 내려받기와 이 메뉴가 LOCK 상태입니다." : "설정됨 · 잊은 비밀번호로 LOCK 한 앱 파일은 새 비밀번호를 정한 뒤 다시 올려야 합니다.";
    $("adPwGo").disabled = !connected() || !canWrite(); $("adLockNow").disabled = !lockSet;
    if (!connected()) $("adPwMsg").textContent = "비밀번호를 정하려면 먼저 위에서 GitHub에 연결해 주세요.";
    else if (!canWrite()) $("adPwMsg").textContent = "이 토큰에는 쓰기 권한이 없습니다.";
    else if (/먼저 위에서|쓰기 권한/.test($("adPwMsg").textContent)) $("adPwMsg").textContent = "";
  }
  async function setPassword(pw) {
    const K = window.FDLock, next = await K.create(pw), stale = [];
    await commitFiles("관리자 비밀번호 설정, 앱 파일 다시 LOCK", async (read, readBytes) => {
      stale.length = 0;
      const cur = await read("config/lock.json"), apps = await read("config/apps.json"), out = [];
      if (cur.set && K.key && cur.kid !== K.kid) throw new Error("다른 곳에서 비밀번호가 바뀌었습니다. 새로고침한 뒤 새 비밀번호로 열어 주세요");
      if (cur.set && !K.key && !forgot) throw new Error("이미 비밀번호가 있습니다. 새로고침한 뒤 비밀번호로 열어 주세요");
      for (const a of apps.apps) for (const v of a.versions || []) {
        const name = v.name || v.file.split("/").pop();
        if (v.kid && (v.kid !== cur.kid || !K.key)) { stale.push(`${a.name} ${v.version}`); continue; }
        const raw = await readBytes(v.file), plain = v.kid ? await K.open(K.key, raw, name) : raw;
        const path = `downloads/${a.id}/${name}.${next.lock.kid}.enc`;
        out.push({ path, bytes: await K.seal(next.key, plain, name) }, { path: v.file, remove: true });
        Object.assign(v, { file: path, name, size: plain.length, kid: next.lock.kid });
      }
      // 사과 실측 분석의 시·군·구 자료도 새 비밀번호로 다시 잠급니다
      const old = cur.kid && await readBytes(K.cityPath(cur.kid)).catch(none);
      if (old && !K.key) stale.push("사과 실측 분석 시·군·구 자료(엑셀)");
      else if (old) out.push({ path: K.cityPath(next.lock.kid), bytes: await K.sealCity(next.key, await K.openCity(K.key, old)) }, { path: K.cityPath(cur.kid), remove: true });
      return [...out, { path: "config/apps.json", text: json(apps) }, { path: "config/lock.json", text: json(next.lock) }];
    });
    next.use(); lockSet = opened = true; forgot = false;
    return stale;
  }

  /* 앱 배포: 비밀번호로 암호화해 downloads/ 에 커밋 */
  let APPS = null;
  const MAXMB = 50;
  async function loadApps() {
    try {
      if (connected()) APPS = JSON.parse(u64((await gh(`/repos/${repo}/contents/config/apps.json`)).content)).apps;
      else if (!APPS) APPS = (await (await fetch("config/apps.json", { cache: "no-cache" })).json()).apps;
    } catch (e) { APPS ??= []; }
    const was = $("arApp").value;
    $("arApp").innerHTML = APPS.map(a => `<option value="${esc(a.id)}">${esc(a.name)} (${esc(a.platform)})</option>`).join("");
    if (was) $("arApp").value = was;
    $("arList").innerHTML = APPS.flatMap(a => (a.versions || []).map(v => `<div class="sec"><div class="h"><span><b>${esc(a.name)} ${esc(v.version)}</b>${v.pre ? ' <span class="eyebrow">시험판</span>' : ""}</span><span class="eyebrow">${esc(v.date)} · ${!v.kid ? "LOCK 안 됨" : v.kid === window.FDLock.kid ? "LOCK" : "예전 비밀번호로 LOCK, 다시 올려 주세요"}</span></div></div>`)).join("") || '<p class="eyebrow">아직 올린 버전이 없습니다</p>';
  }
  async function release() {
    const K = window.FDLock, id = $("arApp").value, ver = $("arVer").value.trim().replace(/^v/i, ""), file = $("arFile").files[0];
    if (!lockSet || !K.key) return toast("먼저 위에서 관리자 비밀번호를 설정해 주세요");
    if (!id || !/^[\w-]+(\.[\w-]+)*$/.test(ver)) return toast("버전을 1.0.0 처럼 넣어 주세요");
    if (!file) return toast("올릴 파일을 골라 주세요");
    if (file.size > MAXMB * 1e6) return toast(`파일은 ${MAXMB}MB까지 올릴 수 있습니다`);
    $("arMsg").textContent = `암호화해서 올리는 중… (${(file.size / 1e6).toFixed(1)}MB)`;
    const plain = new Uint8Array(await file.arrayBuffer()), name = `${id}-${ver}${(file.name.match(/\.[a-z0-9]+$/i) || [".zip"])[0]}`;
    const path = `downloads/${id}/${name}.${K.kid}.enc`, bytes = await K.seal(K.key, plain, name);
    const notes = $("arNotes").value.trim(), pre = $("arPre").checked;
    let label = "";
    await commitFiles(`앱 배포: ${id} ${ver}`, async read => {
      const cur = await read("config/lock.json"), apps = await read("config/apps.json"), a = apps.apps.find(x => x.id === id);
      if (cur.kid !== K.kid) throw new Error("다른 곳에서 비밀번호가 바뀌었습니다. 새로고침한 뒤 새 비밀번호로 열어 주세요");
      if (!a) throw new Error("앱 목록에 없는 앱입니다");
      const old = (a.versions ??= []).find(v => v.version === ver), out = [];
      if (old && old.kid === K.kid) throw new Error(`${ver} 버전이 이미 있습니다. 버전 번호를 올려 주세요`);
      if (old && old.file !== path) out.push({ path: old.file, remove: true });
      const v = { version: ver, date: new Date().toLocaleDateString("sv-SE"), file: path, name, size: plain.length, kid: K.kid, notes: notes || old?.notes || "", ...(pre ? { pre: true } : {}) };
      a.versions = [v, ...a.versions.filter(x => x !== old)]; label = `${a.name} ${ver}`;
      return [...out, { path, bytes }, { path: "config/apps.json", text: json(apps) }];
    });
    $("arMsg").textContent = "올렸습니다. 1~2분 뒤 내려받기 페이지에 나옵니다."; toast(`${label} 올렸습니다`);
    $("arVer").value = ""; $("arNotes").value = ""; $("arFile").value = "";
    loadApps();
  }
  /* 착색률 지도: 엑셀은 이 기기에서만 읽습니다. 시·도 집계는 공개 파일에, 시·군 집계는 잠가서 커밋합니다 */
  let colorMap = null;
  const script = src => new Promise((ok, no) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => no(new Error("필요한 파일을 불러오지 못했습니다. 인터넷 연결을 확인해 주세요")); document.head.append(s); });
  async function readSheets(file) {
    if (!window.XLSX) await script("assets/vendor/xlsx.full.min.js");
    if (!window.FDColor) await script("assets/colormap.js");
    let wb;
    try { wb = window.XLSX.read(await file.arrayBuffer(), { type: "array" }); } catch (e) { throw new Error("엑셀 파일을 읽지 못했습니다. 엑셀에서 열어 둔 파일이면 닫고 다시 골라 주세요"); }
    return wb.SheetNames.map(n => [n, window.XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: "" })]);
  }
  const readColor = async file => { const s = await readSheets(file); return window.FDColor.aggregate(s); };
  function renderColor() {
    $("cmGo").disabled = !colorMap || !connected() || !canWrite();
    if (!colorMap) { $("cmPreview").innerHTML = ""; return; }
    const m = colorMap, F = window.FDColor, places = m.places.filter(p => p.name);
    $("cmPreview").innerHTML = `<div class="sec"><div class="h"><span><b>전국 평균 ${F.national(m).toFixed(1)}%</b> <span class="eyebrow">${esc([m.variety, m.from && (m.from === m.to ? m.from : `${m.from} ~ ${m.to}`)].filter(Boolean).join(" · "))}</span></span></div>
      <div class="eyebrow">사진 ${m.photos}장 · 시·도 ${Object.keys(m.regions).length}곳 · 시·군 ${places.length}곳${m.unknown ? ` · 위치를 몰라 뺀 사진 ${m.unknown}장` : ""}</div>
      <div class="eyebrow">${esc(places.slice().sort((a, b) => b.n - a.n).slice(0, 5).map(p => `${p.name} ${p.avg.toFixed(1)}% (${p.n}장)`).join(", "))}${places.length > 5 ? " …" : ""}</div></div>`;
    if (m.variety && $("apVar").value !== NEW && m.variety !== $("apVar").value) $("cmPreview").insertAdjacentHTML("beforeend", `<p class="eyebrow" role="alert" style="color:var(--up)">엑셀에 적힌 품종(${esc(m.variety)})과 위에서 고른 품종(${esc($("apVar").value)})이 다릅니다. 확인해 주세요.</p>`);
    $("cmMsg").textContent = !connected() ? "올리려면 먼저 위에서 GitHub에 연결해 주세요." : !canWrite() ? "이 토큰에는 쓰기 권한이 없습니다." : "";
  }
  async function pickColor() {
    const file = $("cmFile").files[0]; colorMap = null; renderColor();
    if (!file) { $("cmMsg").textContent = ""; return; }
    $("cmMsg").textContent = "읽는 중…";
    try { const m = await readColor(file); if ($("cmFile").files[0] !== file) return; colorMap = m; if (m.to) $("apYear").value = m.to.slice(0, 4); renderColor(); }
    catch (e) { if ($("cmFile").files[0] === file) $("cmMsg").textContent = e.message; }
  }
  async function uploadColor() {
    const { variety, year } = whichSet(2020), { v, ...rest } = colorMap, m = { ...rest, variety, year, updated: today() };
    $("cmMsg").textContent = "올리는 중…";
    await commitApple(`착색률 자료 올리기: ${variety} ${year}년`, d => {
      const C = window.FDColor;
      d.color = C.putSet(d.color, m); d.city.color = C.putSet(d.city.color, { variety, year, places: m.places });
    });
    colorMap = null; $("cmFile").value = ""; renderColor();
    $("cmMsg").textContent = "올렸습니다. 1~2분 뒤 사과 실측 분석에 나옵니다."; toast("착색률 결과를 올렸습니다"); loadSets(variety);
  }
  /* 사과 실측 분석의 품종·연도: 착색률과 크기·무게가 같은 이름표를 씁니다 */
  const COLOR = "data/color/map.json", SIZE = "data/size/apple.json", NEW = "\u0001new";
  const today = () => new Date().toLocaleDateString("sv-SE");
  // 첫 자료이면 파일이나 폴더가 아직 없습니다. 다른 까닭으로 못 읽으면 이전 자료를 덮어쓰지 않도록 멈춥니다
  const none = e => { if (/^404|저장소에 파일이 없습니다/.test(e.message)) return null; throw e; };
  const readOr = (read, path) => read(path).catch(none);
  /* 시·도 값은 공개 파일에, 시·군·구 값은 비밀번호로 잠근 파일에 나누어 커밋 하나로 저장합니다.
     edit({ size, color, city }): 셋을 고칩니다. size·color는 공개 묶음, city.size·city.color는 잠긴 묶음 */
  async function commitApple(message, edit) {
    const K = window.FDLock;
    if (!lockSet || !K?.key) throw new Error("시·군·구 값을 LOCK 해야 해서 관리자 비밀번호가 필요합니다. 새로고침한 뒤 비밀번호로 열어 주세요");
    await commitFiles(message, async (read, readBytes) => {
      if ((await read("config/lock.json")).kid !== K.kid) throw new Error("다른 곳에서 비밀번호가 바뀌었습니다. 새로고침한 뒤 새 비밀번호로 열어 주세요");
      const old = await readBytes(K.cityPath(K.kid)).catch(none), was = { size: await readOr(read, SIZE), color: await readOr(read, COLOR) };
      const d = { ...was, city: { size: null, color: null, ...(old ? await K.openCity(K.key, old) : {}) } };
      await edit(d);
      // 공개 파일에는 시·군·구 값이 들어갈 수 없게 여기서 한 번 더 뺍니다
      const open = x => ({ v: 2, sets: window.FDColor.sets(x).map(({ places, ...s }) => s) });
      return [...[["size", SIZE], ["color", COLOR]].filter(([k]) => d[k] !== was[k]).map(([k, path]) => ({ path, text: json(open(d[k])) })),
        { path: K.cityPath(K.kid), bytes: await K.sealCity(K.key, d.city) }];
    });
  }
  let sets = [];
  function setVariety(name) {
    const list = [...new Set([...sets.map(s => s.variety), "홍로", "후지", name].filter(Boolean))].sort((a, b) => a.localeCompare(b, "ko"));
    $("apVar").innerHTML = list.map(v => `<option value="${esc(v)}">${esc(v)}</option>`).join("") + `<option value="${NEW}">+ 새 품종 추가</option>`;
    $("apVar").value = name || "홍로"; $("apNewBox").hidden = true; $("apNew").value = "";
  }
  function whichSet(first) {
    const now = new Date().getFullYear(), year = +$("apYear").value, pick = $("apVar").value;
    const variety = window.FDColor.cleanVariety(pick === NEW ? $("apNew").value : pick);
    if (!variety) throw new Error("품종 이름을 한글, 영문, 숫자로 12자까지 넣어 주세요");
    if (!Number.isInteger(year) || year < first || year > now) throw new Error(`연도를 ${first}~${now} 사이로 넣어 주세요`);
    return { variety, year };
  }
  async function loadSets(show) {
    try {
      if (!window.FDColor) await script("assets/colormap.js");
      const load = async p => { if (connected()) return readFile(p); const r = await fetch(p, { cache: "no-cache" }); if (r.ok) return r.json(); if (r.status === 404) return null; throw new Error(r.status); };
      const [c, s] = await Promise.all([load(COLOR), load(SIZE)]);
      sets = [...window.FDColor.sets(c).map(x => ({ path: COLOR, kind: "착색률", variety: x.variety, year: x.year, info: `사진 ${x.photos}장` })),
        ...window.FDColor.sets(s).map(x => ({ path: SIZE, kind: "크기·무게", variety: x.variety, year: x.year, note: x.note, info: `필지 ${x.regions.reduce((n, p) => n + p.sites, 0)}곳` }))];
      $("stMsg").textContent = "";
    } catch (e) { $("stMsg").textContent = "올린 자료를 읽지 못했습니다. 새로고침해 주세요."; }
    if (show || $("apVar").value !== NEW) setVariety(show || $("apVar").value);
    renderSets();
  }
  async function readFile(path) {
    try { return JSON.parse(u64((await gh(`/repos/${repo}/contents/${path}`)).content)); } catch (e) { if (/^404/.test(e.message)) return null; throw e; }
  }
  // 고른 품종의 자료를 연도별로 모두 보여 줍니다
  function renderSets() {
    const v = $("apVar").value, mine = sets.map((s, i) => ({ ...s, i })).filter(s => s.variety === v), years = [...new Set(mine.map(s => s.year))].sort((a, b) => b - a);
    $("apNewBox").hidden = v !== NEW; $("stEdit").hidden = !mine.length;
    $("stSave").disabled = !mine.length || !connected() || !canWrite();
    const cell = (y, path) => { const s = mine.find(s => s.year === y && s.path === path); return s ? esc([s.info, s.note].filter(Boolean).join(" · ")) : "없음"; };
    $("stList").innerHTML = v === NEW ? "" : years.length ? `<table><thead><tr><th>${esc(v)}</th><th>크기·무게</th><th>착색률</th></tr></thead><tbody>${years.map(y => `<tr><td><b>${y}년</b></td><td>${cell(y, SIZE)}</td><td>${cell(y, COLOR)}</td></tr>`).join("")}</tbody></table>` : `<p class="eyebrow">${esc(v)} · 아직 올린 자료가 없습니다</p>`;
    $("stForm").innerHTML = !mine.length ? "" : `<label class="inp"><span>품종 이름 (이 품종의 모든 연도에 적용)</span><input id="stName" maxlength="12" value="${esc(v)}"></label>` +
      mine.sort((a, b) => b.year - a.year).map(s => `<div class="two" data-set="${s.i}" style="align-items:end"><label class="inp"><span>${esc(s.kind)} · ${esc(s.info)}</span><input data-y type="number" min="2020" max="2100" value="${s.year}" aria-label="${s.year}년 ${esc(s.kind)} 연도"></label><label class="chk"><input type="checkbox" data-del> 지우기</label></div>`).join("");
  }
  async function saveSets() {
    const now = new Date().getFullYear(), C = window.FDColor, name = C.cleanVariety($("stName").value);
    const next = sets.map((s, i) => { const b = document.querySelector(`[data-set="${i}"]`); return b ? { ...s, del: b.querySelector("[data-del]").checked, nv: name, ny: +b.querySelector("[data-y]").value } : { ...s, nv: s.variety, ny: s.year }; });
    const left = next.filter(s => !s.del), changed = next.filter(s => s.del || s.nv !== s.variety || s.ny !== s.year);
    if (changed.some(s => !s.del && (!s.nv || !Number.isInteger(s.ny) || s.ny < 2020 || s.ny > now))) throw new Error(`품종 이름(12자까지)과 연도(2020~${now})를 확인해 주세요`);
    if (new Set(left.map(s => [s.path, s.nv, s.ny].join())).size < left.length) throw new Error("같은 자료에 품종과 연도가 같은 것이 둘 있습니다");
    if (!changed.length) { $("stMsg").textContent = "바뀐 내용이 없습니다."; return; }
    if (changed.some(s => s.del) && !confirm("고른 자료를 사이트에서 지울까요?")) return;
    $("stMsg").textContent = "저장하는 중…";
    await commitApple("사과 실측 분석 품종·연도 고치기", d => {
      const fix = (data, path) => {
        const mine = changed.filter(s => s.path === path);
        const moved = C.sets(data).flatMap(x => { const c = mine.find(s => s.variety === x.variety && s.year === x.year); return !c ? [x] : c.del ? [] : [{ ...x, variety: c.nv, year: c.ny }]; });
        // 화면을 연 뒤 다른 곳에서 올린 자료와 겹치면 어느 쪽도 덮어쓰지 않습니다
        if (new Set(moved.map(x => x.variety + "|" + x.year)).size < moved.length) throw new Error("다른 곳에서 올린 자료와 품종·연도가 겹칩니다. 새로고침한 뒤 다시 해 주세요");
        return moved.reduce((a, x) => C.putSet(a, x), { v: 2, sets: [] });
      };
      for (const [k, path] of [["size", SIZE], ["color", COLOR]]) if (changed.some(s => s.path === path)) { d[k] = fix(d[k], path); d.city[k] = fix(d.city[k], path); }
    });
    await loadSets(left.some(s => s.nv === name) ? name : null); $("stMsg").textContent = "저장했습니다. 1~2분 뒤 사과 실측 분석에 나옵니다."; toast("저장했습니다");
  }
  async function sizeForm() {
    if (!window.XLSX) await script("assets/vendor/xlsx.full.min.js");
    const X = window.XLSX, wb = X.utils.book_new(), a = X.utils.aoa_to_sheet([["필지주소", "종경(mm)", "횡경(mm)", "과중(g)"]]);
    a["!cols"] = [{ wch: 46 }, { wch: 12 }, { wch: 12 }, { wch: 12 }];
    const b = X.utils.aoa_to_sheet([["'입력' 시트에 필지마다 한 줄씩, 사과 한 개의 평균값을 넣어 주세요."], ["주소는 '경상남도 거창군 거창읍 …'처럼 시·도와 시·군·구부터 적습니다."], ["재지 못한 값은 비워 둡니다. 0을 넣지 않아도 됩니다."], ["품종과 연도는 파일이 아니라 올리는 화면에서 고릅니다."], ["주소는 올라가지 않고, 시·도 평균은 누구나 보고, 시·군·구 평균은 관리자 비밀번호로 잠겨 올라갑니다."]]);
    b["!cols"] = [{ wch: 80 }];
    X.utils.book_append_sheet(wb, a, "입력"); X.utils.book_append_sheet(wb, b, "작성 방법");
    X.writeFile(wb, "사과_크기무게_양식.xlsx");
  }

  /* 크기·무게: 주소가 든 엑셀은 이 기기에서만 읽습니다. 시·도 평균은 공개 파일에, 시·군·구 평균은 잠가서 커밋합니다 */
  let sizeSet = null, sizeTurn = 0;
  function renderSize() {
    $("szGo").disabled = !sizeSet || !connected() || !canWrite();
    if (!sizeSet) { $("szPreview").innerHTML = ""; return; }
    const { places, unknown, blank, part, same, divided } = sizeSet, lines = a => a.slice(0, 10).join(", ") + (a.length > 10 ? " …" : ""), F = window.FDSize.FIELDS, sites = places.reduce((s, p) => s + p.sites, 0);
    $("szPreview").innerHTML = `<div class="scroll"><table><thead><tr><th>시·군·구</th><th>필지</th>${F.map(f => `<th>${f.name}(${f.unit})</th>`).join("")}</tr></thead><tbody>${places.map(p => `<tr><td>${esc(p.name)}</td><td>${p.sites}</td>${F.map(f => `<td>${p[f.k] == null ? "–" : p[f.k].toFixed(f.digits)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
      <p class="eyebrow">필지 ${sites}곳을 ${divided ? "잰 개수로 나눈 뒤 " : ""}시·군·구 ${places.length}곳으로 묶었습니다.${unknown.length ? ` 주소를 읽지 못해 뺀 줄: ${unknown.slice(0, 10).join(", ")}${unknown.length > 10 ? " …" : ""}번째` : ""}${blank.length ? ` 세 값이 모두 비어 뺀 줄 ${blank.length}개: ${lines(blank)}번째.` : ""}${part.length ? ` 일부 값이 비거나 오류여서 그 값만 뺀 줄 ${part.length}개: ${lines(part)}번째.` : ""}${same.length ? ` 세 값이 똑같은 줄: ${lines(same)}번째. 두 번 넣은 것이 아닌지 확인해 주세요.` : ""}</p>`;
    $("szMsg").textContent = !connected() ? "올리려면 먼저 위에서 GitHub에 연결해 주세요." : !canWrite() ? "이 토큰에는 쓰기 권한이 없습니다." : "";
  }
  async function pickSize() {
    const turn = ++sizeTurn, file = $("szFile").files[0]; sizeSet = null; renderSize();
    if (!file) { $("szMsg").textContent = ""; return; }
    // 파일 이름이 '홍로_2026_….xlsx'처럼 되어 있으면 품종과 연도를 미리 골라 둡니다
    const name = file.name.normalize("NFC"), y = /(?:^|\D)(20\d\d)(?:\D|$)/.exec(name)?.[1], v = [...$("apVar").options].map(o => o.value).find(x => x !== NEW && name.includes(x));
    if (y) $("apYear").value = y;
    if (v && $("apVar").value !== v) { setVariety(v); renderSets(); }
    $("szMsg").textContent = "읽는 중…";
    try {
      const sheets = await readSheets(file);
      if (!window.FDSize) await script("assets/applesize.js");
      const s = window.FDSize.aggregate(sheets, +$("szEach").value || 0);
      if (turn === sizeTurn) { sizeSet = s; renderSize(); }
    } catch (e) { if (turn === sizeTurn) $("szMsg").textContent = e.message; }
  }
  async function uploadSize() {
    const S = window.FDSize, { variety, year } = whichSet(S.FIRST);
    const { places } = sizeSet, all = $("szAll").checked;
    $("szMsg").textContent = "올리는 중…";
    await commitApple(`사과 크기·무게 자료 올리기: ${variety} ${year}년`, d => {
      const C = window.FDColor, old = C.findSet(d.city.size, variety, year)?.places, now = S.merge(old, places, all), fresh = S.regions(now);
      // 잠긴 자료가 없는데 시·도 값만 있으면, 이번 엑셀에 없는 시·도 값은 그대로 둡니다
      const keep = all || old ? [] : (C.findSet(d.size, variety, year)?.regions || []).filter(r => !fresh.some(x => x.region === r.region));
      d.size = C.putSet(d.size, { variety, year, updated: today(), regions: [...fresh, ...keep] });
      d.city.size = C.putSet(d.city.size, { variety, year, places: now });
    });
    sizeSet = null; $("szFile").value = ""; $("szAll").checked = false; renderSize();
    $("szMsg").textContent = "올렸습니다. 1~2분 뒤 사과 실측 분석에 나옵니다."; toast("크기·무게를 올렸습니다"); loadSets(variety);
  }
  function readForm() {
    if (!cfg) return;
    document.querySelectorAll("#adSources input[data-src]").forEach(i => { (cfg[i.dataset.src] ??= {}).enabled = i.checked; });
    cfg.news ??= {}; cfg.news.keywords ??= {};
    document.querySelectorAll("#adKw input").forEach(i => { cfg.news.keywords[i.dataset.f] = i.value.split(",").map(s => s.trim()).filter(Boolean).slice(0, 5); });
    const k = +$("adKeep").value, r = +$("adRecent").value;
    if (k) cfg.news.keep_days = Math.min(90, Math.max(3, k));
    if (r) (cfg.garak_official ??= {}).recent_days = Math.min(30, Math.max(3, r));
  }

  function render() {
    const on = connected(), ro = !on;
    $("adConn").innerHTML = on ? `<span class="state ok"><i></i>${esc(repo)} 연결됨${info.permissions?.admin || info.permissions?.push ? "" : " · 쓰기 권한 없음"}</span>` :
      isSample() && !location.hostname.endsWith("github.io") ? "미리보기에서는 GitHub에 연결할 수 없습니다. 앱 주소(github.io)에서 열어 주세요." : "연결 안 됨 · 상태 보기만 가능합니다";
    $("adSources").innerHTML = SOURCES.map(s => {
      const st = status[s.id] || {}, en = s.soon ? !!cfg?.[s.id]?.enabled : cfg?.[s.id]?.enabled !== false;
      const dot = !en ? "off" : !st.last_run ? "" : st.ok ? "ok" : "err";
      const msg = !en ? "꺼져 있음" : !st.last_run ? (isSample() ? "아직 연결 전 · 예시 데이터로 보는 중" : "아직 실행 기록 없음") : `${st.ok ? "정상" : "오류"} · 마지막 실행 ${when(st.last_run)}${st.last_ok && !st.ok ? ` · 마지막 성공 ${when(st.last_ok)}` : ""} · ${st.message || ""}${st.data_end ? ` · 자료 ${st.data_end}까지` : ""}`;
      return `<div class="src"><span><b><i class="dot ${dot}"></i>${esc(s.name)}</b><div class="eyebrow">${esc(s.sub)}</div></span>
        <label class="sw" title="켜기·끄기"><input type="checkbox" data-src="${s.id}" aria-label="${esc(s.name)} 켜기"${en ? " checked" : ""}${ro || s.soon ? " disabled" : ""}><span></span></label>
        <div class="msg">${esc(msg)}</div></div>`;
    }).join("");
    $("adSaveCfg").disabled = ro;
    const rp = repo || guessRepo() || store.get(RP);
    document.querySelectorAll("#adGuide [data-gh]").forEach(a => { a.href = `https://github.com/${rp || ""}${rp ? a.dataset.gh : ""}`; });
    const ghNew = n => rp ? `https://github.com/${rp}/settings/secrets/actions/new?name=${encodeURIComponent(n)}` : "";
    $("adSecrets").innerHTML = (on ? "" : `<p class="eyebrow" style="margin:0 0 10px">키를 붙여 넣은 뒤 <b>저장</b>을 누르면, 위 'GitHub 연결'이 안 돼 있을 때는 연결부터 안내합니다. 토큰 없이 넣으려면 각 키 아래 <b>GitHub 화면에서 바로 넣기</b>를 누르세요(Name 칸에 아래 영문 이름을 그대로 넣습니다).</p>`) +
      Object.entries(SECRETS).map(([name, [label, url]]) => {
      const set = secretsSet && secretsSet[name];
      return `<div class="sec"><div class="h"><span><b>${esc(label)}</b> <code>${name}</code></span><span class="eyebrow">${!on ? "연결하면 저장 여부가 보입니다" : secretsSet == null ? "확인 불가" : set ? `저장됨 · ${esc(when(set))}` : "없음"}</span></div>
        <div class="row2"><input type="password" autocomplete="new-password" data-sec="${name}" placeholder="${set ? "새 값으로 바꾸기" : "값 붙여넣기"}" aria-label="${esc(label)}">
        <button class="btn primary" type="button" data-save="${name}">저장</button><button class="btn" type="button" data-del="${name}"${ro || !set ? " disabled" : ""}>삭제</button></div>
        <div class="eyebrow" style="margin-top:4px"><a href="${url}" target="_blank" rel="noopener">발급받는 곳 ›</a>${rp ? ` · <a href="${ghNew(name)}" target="_blank" rel="noopener">GitHub 화면에서 바로 넣기 ›</a>` : ""}</div></div>`;
    }).join("");
    document.querySelectorAll("[data-run]").forEach(b => b.disabled = ro);
    $("adBackfillGo").disabled = ro; document.querySelectorAll("[data-wx]").forEach(b => b.disabled = ro);
    if ($("adWxFrom")) $("adWxFrom").value ||= cfg?.weather?.backfill_from || "2015-01-01"; $("adBackfill").value ||= "2021-01-01";
    const kw = cfg?.news?.keywords || {};
    $("adKw").innerHTML = FRUITS.map(([id, name]) => `<label class="kw"><span><img src="${IMG(id)}" alt="" style="width:22px;height:22px;vertical-align:middle;margin-right:4px">${name}</span><input data-f="${id}" value="${esc((kw[id] || []).join(", "))}"${ro ? " disabled" : ""} aria-label="${name} 뉴스 검색어"></label>`).join("");
    $("adKeep").value = cfg?.news?.keep_days || 30; $("adRecent").value = cfg?.garak_official?.recent_days || 7;
    $("adKeep").disabled = $("adRecent").disabled = ro;
    renderPush(); renderLock(); renderColor(); renderYear();
    $("arGo").disabled = ro; loadApps(); loadSets();
  }

  /* 이벤트 */
  $("adConnect").onclick = connect;
  $("adGateForm").onsubmit = async e => {
    e.preventDefault(); const b = e.submitter || $("adGateForm").querySelector("[type=submit]"), m = $("adGateMsg"); b.disabled = true; m.textContent = "확인하는 중…";
    try {
      if (await window.FDLock.unlock($("adGatePw").value)) { $("adGatePw").value = ""; await enter(); }
      else { m.textContent = "비밀번호가 맞지 않습니다. 방금 바꿨다면 1~2분 뒤에 다시 해 주세요."; $("adGatePw").select(); }
    } catch (err) { m.textContent = err.message; }
    b.disabled = false;
  };
  $("adForgot").onclick = () => { forgot = true; token = ""; info = null; $("adToken").value = ""; render(); $("adToken").focus(); };
  $("adLockNow").onclick = () => { window.FDLock.forget(); opened = forgot = false; token = ""; info = null; secretsSet = null; $("adToken").value = ""; render(); scrollTo(0, 0); };
  $("adPwForm").onsubmit = async e => {
    e.preventDefault(); const p = $("adPw1").value, m = $("adPwMsg"), bad = window.FDLock.weak(p) || (p !== $("adPw2").value ? "두 칸의 비밀번호가 다릅니다" : "");
    if (bad) { m.textContent = bad; return; }
    $("adPwGo").disabled = true; m.textContent = "앱 파일을 새 비밀번호로 LOCK 하는 중…";
    try {
      const stale = await setPassword(p); $("adPw1").value = $("adPw2").value = ""; render();
      m.textContent = "저장했습니다. 1~2분 뒤부터 사이트에 적용됩니다." + (stale.length ? ` 다시 올려야 하는 파일: ${stale.join(", ")}` : "");
    } catch (err) { m.textContent = "저장 실패: " + err.message; $("adPwGo").disabled = false; }
  };
  $("adLogout").onclick = () => { store.del(TK); token = ""; info = null; secretsSet = null; $("adToken").value = ""; $("adRuns").innerHTML = '<p class="eyebrow">연결하면 보입니다</p>'; render(); toast("연결을 끊고 이 기기의 토큰을 지웠습니다"); };
  $("v-admin").addEventListener("change", e => { if (e.target.matches("[data-src], #adKw input, #adKeep, #adRecent")) { dirty = true; $("adCfgMsg").textContent = "저장하지 않은 변경이 있습니다"; } });
  $("adSaveCfg").onclick = async () => { try { await saveConfig(); toast("설정을 저장했습니다"); } catch (e) { toast("저장 실패: " + e.message); } };
  $("adSecrets").onclick = async e => {
    const s = e.target.closest("[data-save]"), d = e.target.closest("[data-del]");
    if (s) {
      const inp = document.querySelector(`[data-sec="${s.dataset.save}"]`), v = inp.value.trim();
      if (!v) return toast("값을 넣어 주세요");
      if (!connected()) {
        $("adToken").scrollIntoView({ behavior: "smooth", block: "center" }); $("adToken").focus();
        return toast("먼저 위에서 GitHub 토큰으로 '연결'을 눌러 주세요. 붙여 넣은 키는 그대로 남아 있습니다");
      }
      s.disabled = true;
      try { await saveSecret(s.dataset.save, v); inp.value = ""; await loadSecrets(); render(); toast(`${s.dataset.save} 저장했습니다`); }
      catch (err) { toast("저장 실패: " + err.message); s.disabled = false; }
    } else if (d) {
      if (d.dataset.confirm !== "1") { d.dataset.confirm = "1"; d.textContent = "정말 삭제"; setTimeout(() => { d.dataset.confirm = ""; d.textContent = "삭제"; }, 4000); return; }
      try { await gh(`/repos/${repo}/actions/secrets/${d.dataset.del}`, { method: "DELETE" }); await loadSecrets(); render(); toast("삭제했습니다"); }
      catch (err) { toast("삭제 실패: " + err.message); }
    }
  };
  document.querySelectorAll("[data-run]").forEach(b => b.onclick = async () => { try { await dispatch({ only: b.dataset.run, backfill: "" }); } catch (e) { toast("실행 실패: " + e.message); } });
  document.querySelectorAll("[data-wx]").forEach(b => b.onclick = async () => {
    const w = b.dataset.wx, inputs = w === "probe" ? { probe: true } : w === "backfill" ? { start: $("adWxFrom").value || "2015-01-01", max_days: "400" } : {};
    if (w === "backfill" && !$("adWxFrom").value) return toast("시작일을 골라 주세요");
    try { await dispatch(inputs, "weather.yml"); } catch (e) { toast("실행 실패: " + e.message); }
  });
  $("adBackfillGo").onclick = async () => { const d = $("adBackfill").value; if (!d) return toast("시작일을 골라 주세요"); if (d < "2021-01-01") return toast("공사 자료는 2021년 1월 1일부터 있습니다"); // 가격과 반입량을 따로 채움(받은 날은 건너뜀). 상한은 매일 수집 몫의 하루 조회 한도를 남기려고 둠
    try { for (const wf of ["garak-grade-backfill.yml", "garak-backfill.yml"]) await dispatch({ from: d, to: "", cap: "3000" }, wf); } catch (e) { toast("실행 실패: " + e.message); } };
  $("adPushReady").onclick = async e => { e.target.disabled = true; try { await pushReady(); } catch (err) { toast("준비 실패: " + err.message); e.target.disabled = false; } };
  $("adPushAdd").onclick = async () => { try { const n = await addPush($("adPushCode").value); $("adPushCode").value = ""; toast(`휴대폰을 등록했습니다 (${n})`); } catch (err) { toast("등록 실패: " + err.message); } };
  $("adPushTest").onclick = async () => { try { await dispatch({ only: "push", backfill: "" }); toast("알림을 보내는 중입니다. 1~2분 뒤 휴대폰을 보세요"); } catch (err) { toast("실패: " + err.message); } };
  $("adPush").onclick = async e => {
    const d = e.target.closest("[data-pdel]"); if (!d) return;
    if (d.dataset.confirm !== "1") { d.dataset.confirm = "1"; d.textContent = "정말 삭제"; setTimeout(() => { d.dataset.confirm = ""; d.textContent = "삭제"; }, 4000); return; }
    const slot = +d.dataset.pdel;
    try {
      try { await gh(`/repos/${repo}/actions/secrets/PUSH_SUB_${slot}`, { method: "DELETE" }); } catch (err) { if (!/^404/.test(err.message)) throw err; }
      cfg.push.devices = (cfg.push.devices || []).filter(x => x.slot !== slot); await saveConfig(); await loadSecrets(); render(); toast("삭제했습니다");
    } catch (err) { toast("삭제 실패: " + err.message); }
  };
  $("arGo").onclick = async e => { e.target.disabled = true; try { await release(); } catch (err) { $("arMsg").textContent = ""; toast("올리기 실패: " + err.message); } e.target.disabled = false; };
  $("cmFile").onchange = pickColor;
  $("cmGo").onclick = async () => { $("cmGo").disabled = true; try { await uploadColor(); } catch (err) { renderColor(); $("cmMsg").textContent = "올리기 실패: " + err.message; } };
  $("apYear").value = new Date().getFullYear(); setVariety();
  $("apVar").onchange = () => { $("stMsg").textContent = ""; renderSets(); renderColor(); };
  $("szForm").onclick = () => sizeForm().catch(e => toast(e.message));
  $("stSave").onclick = async () => { $("stSave").disabled = true; try { await saveSets(); } catch (e) { $("stMsg").textContent = "저장 실패: " + e.message; } $("stSave").disabled = !$("stName") || !connected() || !canWrite(); };
  $("szFile").onchange = $("szEach").onchange = pickSize;
  $("szGo").onclick = async () => { $("szGo").disabled = true; try { await uploadSize(); } catch (err) { renderSize(); $("szMsg").textContent = "올리기 실패: " + err.message; } };
  addEventListener("beforeunload", e => { if (dirty) { e.preventDefault(); } });

  window.FDAdmin = {
    // 잠금화면 설정의 '알림 받기'에서 부릅니다. 이 기기에 관리자 토큰이 있으면 바로 등록하고 true.
    async removePush(code) { if (!(await ensure())) return false; return removePush(code); },
    async addPush(code) { if (!(await ensure())) return false; await addPush(code); return true; },
  };
  async function needLock() {
    if (!window.FDLock) await new Promise((ok, no) => { const s = document.createElement("script"); s.src = "assets/lock.js"; s.onload = ok; s.onerror = () => no(new Error("LOCK 화면을 불러오지 못했습니다")); document.head.append(s); });
  }
  async function ensure() {
      await needLock();
      if (!connected()) {
        const t = store.get(TK), r = guessRepo() || store.get(RP);
        if (!t || !r) return false;
        token = t; repo = r;
        try { info = await gh(`/repos/${repo}`); const f = await gh(`/repos/${repo}/contents/config/sources.json`); cfg = JSON.parse(u64(f.content)); cfgSha = f.sha; await loadSecrets(); } catch (e) { info = null; return false; }
      }
      return true;
  }
  Object.assign(window.FDAdmin, {
    async show() {
      if (opened) return enter();
      try {
        await needLock();
        lockSet = !!(await window.FDLock.load()).set;
        if (!lockSet || await window.FDLock.resume()) return enter();
      } catch (e) { $("adGateMsg").textContent = e.message; return; } // 잠금 정보를 못 읽으면 열지 않습니다
      if (!forgot) $("adGatePw").focus();
    },
  });
  async function enter() {
    opened = true; forgot = false;
    if (!$("adRepo").value) $("adRepo").value = guessRepo() || store.get(RP);
    const t = store.get(TK); if (t && !$("adToken").value) { $("adToken").value = t; $("adRemember").checked = (() => { try { return !!localStorage.getItem(TK); } catch (e) { return false; } })(); }
    await loadPublic(); render();
    if (t && !connected() && $("adRepo").value) connect();
  }
}
