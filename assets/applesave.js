/* 사과 실측 자료를 저장소에 올리는 부분. 관리자 메뉴(assets/admin.js)와 사과 실측 분석 화면(color.html)이 함께 씁니다.
   colormap.js와 lock.js를 먼저 불러야 합니다. 토큰은 부르는 쪽이 이 기기에서 읽어 넘기며, 이 파일에는 적지 않습니다. */
{
  const COLOR = "data/color/map.json", SIZE = "data/size/apple.json", TK = "fd-admin-token";
  const script = src => new Promise((ok, no) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => no(new Error("필요한 파일을 불러오지 못했습니다. 인터넷 연결을 확인해 주세요")); document.head.append(s); });
  const json = o => JSON.stringify(o, null, 1) + "\n", today = () => new Date().toLocaleDateString("sv-SE");
  // GitHub 요청 함수. 실패하면 "404 Not Found"처럼 번호로 시작하는 오류를 냅니다
  const request = token => async (path, opt = {}) => {
    const r = await fetch("https://api.github.com" + path, { cache: "no-store", ...opt, headers: { Accept: "application/vnd.github+json", Authorization: "Bearer " + token, "X-GitHub-Api-Version": "2022-11-28", ...(opt.body ? { "Content-Type": "application/json" } : {}) } });
    if (!r.ok) { let m = ""; try { m = (await r.json()).message; } catch (e) {} throw new Error(`${r.status} ${m || r.statusText}`); }
    const t = r.status === 204 ? "" : await r.text();
    return t ? JSON.parse(t) : null;
  };
  /* 여러 파일을 커밋 하나로 저장합니다. 수집 작업이 먼저 커밋했으면 최신 내용으로 다시 만듭니다.
     to: { gh, repo, branch }, build(read, readBytes) → [{path, text | bytes | remove:true}] */
  async function commitFiles({ gh, repo, branch }, message, build) {
    const K = window.FDLock;
    for (let n = 0; ; n++) {
      const head = (await gh(`/repos/${repo}/git/ref/heads/${branch}`)).object.sha;
      const base = (await gh(`/repos/${repo}/git/commits/${head}`)).tree.sha;
      // 1MB가 넘는 파일은 contents로 못 읽어, 폴더 목록에서 번호를 찾아 blob으로 읽습니다
      const readBytes = async p => { const i = p.lastIndexOf("/"), f = (await gh(`/repos/${repo}/contents/${p.slice(0, i).split("/").map(encodeURIComponent).join("/")}?ref=${head}`)).find(x => x.name === p.slice(i + 1)); if (!f) throw new Error("저장소에 파일이 없습니다: " + p); return K.unb64((await gh(`/repos/${repo}/git/blobs/${f.sha}`)).content); };
      const read = async p => JSON.parse(new TextDecoder().decode(await readBytes(p)));
      const tree = [];
      for (const f of await build(read, readBytes)) {
        if (f.remove) { tree.push({ path: f.path, mode: "100644", type: "blob", sha: null }); continue; }
        const blob = await gh(`/repos/${repo}/git/blobs`, { method: "POST", body: JSON.stringify({ encoding: "base64", content: K.b64(f.bytes || new TextEncoder().encode(f.text)) }) });
        tree.push({ path: f.path, mode: "100644", type: "blob", sha: blob.sha });
      }
      const t = await gh(`/repos/${repo}/git/trees`, { method: "POST", body: JSON.stringify({ base_tree: base, tree }) });
      const c = await gh(`/repos/${repo}/git/commits`, { method: "POST", body: JSON.stringify({ message, tree: t.sha, parents: [head] }) });
      try { await gh(`/repos/${repo}/git/refs/heads/${branch}`, { method: "PATCH", body: JSON.stringify({ sha: c.sha, force: false }) }); return; }
      catch (e) { if (n >= 3 || !/^(409|422)/.test(e.message)) throw e; }
    }
  }
  // 첫 자료이면 파일이나 폴더가 아직 없습니다. 다른 까닭으로 못 읽으면 이전 자료를 덮어쓰지 않도록 멈춥니다
  const none = e => { if (/^404|저장소에 파일이 없습니다/.test(e.message)) return null; throw e; };
  /* 시·도 값은 공개 파일에, 시·군·구 값은 비밀번호로 암호화한 파일에 나누어 커밋 하나로 저장합니다.
     edit({ size, color, city }): 셋을 고칩니다. size·color는 공개 묶음, city.size·city.color는 암호화할 묶음. 저장한 묶음을 돌려줍니다 */
  async function commitApple(to, message, edit) {
    const K = window.FDLock; let saved = null;
    if (!K?.key) throw new Error("시·군·구 값을 암호화해야 해서 관리자 비밀번호가 필요합니다. 새로고침한 뒤 비밀번호로 열어 주세요");
    await commitFiles(to, message, async (read, readBytes) => {
      if ((await read("config/lock.json")).kid !== K.kid) throw new Error("다른 곳에서 비밀번호가 바뀌었습니다. 새로고침한 뒤 새 비밀번호로 열어 주세요");
      const old = await readBytes(K.cityPath(K.kid)).catch(none), was = { size: await read(SIZE).catch(none), color: await read(COLOR).catch(none) };
      const d = { ...was, city: { size: null, color: null, ...(old ? await K.openCity(K.key, old) : {}) } };
      await edit(d);
      // 공개 파일에는 시·군·구 값이 들어갈 수 없게 여기서 한 번 더 뺍니다
      const open = x => ({ v: 2, sets: window.FDColor.sets(x).map(({ places, ...s }) => s) });
      saved = d;
      return [...[["size", SIZE], ["color", COLOR]].filter(([k]) => d[k] !== was[k]).map(([k, path]) => ({ path, text: json(open(d[k])) })),
        { path: K.cityPath(K.kid), bytes: await K.sealCity(K.key, d.city) }];
    });
    return saved;
  }
  // 엑셀 한 개에서 나온 크기·무게를 묶음에 넣습니다
  function putSize(d, { variety, year, places, all }) {
    const S = window.FDSize, C = window.FDColor, old = C.findSet(d.city.size, variety, year)?.places, now = S.merge(old, places, all), fresh = S.regions(now);
    // 암호화한 자료가 없는데 시·도 값만 있으면, 이번 엑셀에 없는 시·도 값은 그대로 둡니다
    const keep = all || old ? [] : (C.findSet(d.size, variety, year)?.regions || []).filter(r => !fresh.some(x => x.region === r.region));
    d.size = C.putSet(d.size, { variety, year, updated: today(), regions: [...fresh, ...keep] });
    d.city.size = C.putSet(d.city.size, { variety, year, places: now });
  }
  async function readSheets(file) {
    if (!window.XLSX) await script("assets/vendor/xlsx.full.min.js");
    let wb;
    try { wb = window.XLSX.read(await file.arrayBuffer(), { type: "array" }); } catch (e) { throw new Error("엑셀 파일을 읽지 못했습니다. 엑셀에서 열어 둔 파일이면 닫고 다시 골라 주세요"); }
    return wb.SheetNames.map(n => [n, window.XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: "" })]);
  }
  // '홍로_2026_크기무게.xlsx' → { variety: "홍로", year: 2026 }. 모르는 품종은 연도 앞의 글자를 씁니다
  function nameOf(file, known) {
    const name = file.normalize("NFC"), year = +(/(?:^|\D)(20\d\d)(?:\D|$)/.exec(name)?.[1] || 0);
    const head = window.FDColor.cleanVariety(/^([^\d_]+)[_ ]*20\d\d/.exec(name)?.[1]);
    return { year, variety: known.includes(head) ? head : [...known].sort((a, b) => b.length - a.length).find(v => name.includes(v)) || head };
  }
  window.FDSave = { COLOR, SIZE, TK, request, commitFiles, commitApple, putSize, readSheets, nameOf, today, none };
}
