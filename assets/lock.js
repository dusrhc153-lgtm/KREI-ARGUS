/* 관리자 비밀번호 잠금 (앱 내려받기 · 관리자 메뉴가 함께 씀)
   - 비밀번호는 어디에도 저장하지 않습니다. config/lock.json에는 임의 값(salt)과 확인용 암호문만 있습니다.
   - 앱 파일은 비밀번호로 만든 열쇠(PBKDF2-SHA256 → AES-256-GCM)로 암호화해 저장소에 둡니다.
     파일 주소를 직접 열어도 암호문만 받아집니다.
   - 열쇠는 이 탭(sessionStorage)에만 있고 탭을 닫으면 사라집니다. */
{
  const SS = "fd-lock-key", ITER = 600000, MIN = 12;
  const enc = new TextEncoder(), dec = new TextDecoder(), CHECK = "KREI-FAIOS lock v1";
  const b64 = u => { let s = ""; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
  const unb64 = s => Uint8Array.from(atob(s.replace(/\s/g, "")), c => c.charCodeAt(0));
  let lock = null, pinned = false, key = null, keyKid = "";

  async function derive(pw, salt, iter) {
    const base = await crypto.subtle.importKey("raw", enc.encode(pw.normalize("NFC")), "PBKDF2", false, ["deriveBits"]);
    return new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: iter }, base, 256));
  }
  const aes = raw => crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
  // 암호문 = IV 12바이트 + AES-GCM. label(파일 이름 등)이 다르면 풀리지 않습니다.
  async function seal(k, bytes, label) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const c = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: enc.encode(label) }, k, bytes));
    const out = new Uint8Array(12 + c.length); out.set(iv); out.set(c, 12); return out;
  }
  const open = async (k, bytes, label) => new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.subarray(0, 12), additionalData: enc.encode(label) }, k, bytes.subarray(12)));

  async function load() {
    if (pinned) return lock;
    const r = await fetch("config/lock.json", { cache: "no-cache" });
    if (!r.ok) throw new Error("잠금 정보를 불러오지 못했습니다 (" + r.status + ")");
    lock = await r.json();
    return lock;
  }
  function remember(raw, kid) { try { sessionStorage.setItem(SS, JSON.stringify({ kid, raw: b64(raw) })); } catch (e) {} }
  // 이 탭에서 이미 열었으면 true
  async function resume() {
    const l = await load();
    if (!l.set) return false;
    if (key && keyKid === l.kid) return true;
    try {
      const s = JSON.parse(sessionStorage.getItem(SS) || "null");
      if (s && s.kid === l.kid) { const k = await aes(unb64(s.raw)); await open(k, unb64(l.check), CHECK); key = k; keyKid = l.kid; return true; }
    } catch (e) {}
    return false;
  }
  async function unlock(pw) {
    const l = await load();
    if (!l.set) throw new Error("아직 비밀번호가 설정되지 않았습니다");
    const raw = await derive(pw, unb64(l.salt), l.iter), k = await aes(raw);
    try { await open(k, unb64(l.check), CHECK); } catch (e) { return false; }
    key = k; keyKid = l.kid; remember(raw, l.kid);
    return true;
  }
  // 새 비밀번호로 잠금 정보를 만듭니다. use()를 불러야 이 탭에 적용됩니다.
  async function create(pw) {
    const salt = crypto.getRandomValues(new Uint8Array(16)), raw = await derive(pw, salt, ITER), k = await aes(raw);
    const kid = [...crypto.getRandomValues(new Uint8Array(4))].map(x => x.toString(16).padStart(2, "0")).join("");
    const next = { v: 1, set: true, kid, iter: ITER, salt: b64(salt), check: b64(await seal(k, enc.encode(CHECK), CHECK)) };
    return { lock: next, key: k, use() { lock = next; pinned = true; key = k; keyKid = kid; remember(raw, kid); } };
  }
  function forget() { key = null; keyKid = ""; try { sessionStorage.removeItem(SS); } catch (e) {} }
  function weak(pw) {
    if ([...pw].length < MIN) return `비밀번호는 ${MIN}자 이상으로 정해 주세요`;
    if (new Set(pw).size < 6) return "같은 글자가 너무 많습니다. 다른 글자를 섞어 주세요";
    if (/^\d+$/.test(pw)) return "숫자만으로는 쉽게 뚫립니다. 글자를 섞어 주세요";
    return "";
  }
  window.FDLock = {
    load, resume, unlock, create, forget, weak, b64, unb64, seal, open,
    get key() { return key; }, get kid() { return keyKid; },
  };
}
