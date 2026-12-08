// 登入、註冊、忘記密碼（原本 Login.js、CampLogin.js、Signupuser.js、Signupcamp.js、Forgotpw.js、InputCode.js）
import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import api, { errMsg, errCode } from "../utils/api";
import { useAuth } from "../context/AuthContext";
import { useUi } from "../context/UiContext";
import { Ck, Field, Img, Split } from "../components/ui";
import { Icon } from "../components/Icons";

/** 一般會員／營主／管理者切換：保持在同一個位置，只換表單 */
function RoleToggle({ role, paths }) {
  const nav = useNavigate();
  const { state } = useLocation();
  const tabs = [["member", "一般會員"], ["owner", "營主"], ["admin", "管理者"]].filter(([k]) => paths[k]);
  return (
    <div className="toggle" role="tablist">
      {tabs.map(([k, t]) => <button type="button" role="tab" key={k} aria-selected={role === k} className={role === k ? "on" : ""} onClick={() => nav(paths[k], { replace: true, state, preventScrollReset: true })}>{t}</button>)}
    </div>
  );
}

/** 第三方登入：有設定 Google 用戶端 ID 就用真的 Google 登入；沒有就用示範的帳戶選擇畫面 */
function OAuthBox({ provider, onDone }) {
  const { info } = useAuth();
  const ui = useUi();
  const gbtn = useRef();
  const [err, setErr] = useState("");
  const g = provider === "google", nm = g ? "Google" : "Facebook";
  const real = g && info.google;
  useEffect(() => {
    if (!real) return;
    const init = () => {
      window.google.accounts.id.initialize({
        client_id: info.google,
        callback: async ({ credential }) => {
          try { await api.post("/oauth/google", { credential }); onDone("Google"); } catch (e) { setErr(errMsg(e)); }
        },
      });
      window.google.accounts.id.renderButton(gbtn.current, { theme: "outline", size: "large", width: 280, locale: "zh-TW" });
    };
    if (window.google?.accounts) return init();
    const s = document.createElement("script");
    s.src = "https://accounts.google.com/gsi/client"; s.async = true; s.onload = init; s.onerror = () => setErr("無法載入 Google 登入");
    document.head.appendChild(s);
  }, [real]); // eslint-disable-line react-hooks/exhaustive-deps
  const demo = async () => {
    try { await api.post("/oauth/demo", { provider }); onDone(nm); } catch (e) { setErr(errMsg(e)); }
  };
  return (
    <div className="oauth" style={{ display: "contents" }}>
      <div className="oh"><Icon n={g ? "google" : "fb"} /><span>使用 {nm} 帳戶登入</span></div>
      <h3>選擇帳戶</h3><p>以繼續使用「森活營家」</p>
      {real
        ? <div style={{ display: "flex", justifyContent: "center", margin: "18px 0" }} ref={gbtn}></div>
        : <div className="oacc">
          <button type="button" onClick={demo}><span className="ava">葉</span><span><b>林小葉（示範會員）</b><small>{g ? "示範 Google 帳戶" : "示範 Facebook 帳戶"}</small></span></button>
          <button type="button" onClick={demo}><span className="ava" style={{ background: "var(--be)", color: "var(--dg)" }}><Icon n="user" w={18} /></span><span><b>使用其他帳戶</b><small>示範網站會以示範會員登入</small></span></button>
        </div>}
      {err && <p className="formerr">{err}</p>}
      <p style={{ fontSize: 12, color: "var(--ink3)", marginTop: 16, lineHeight: 1.7 }}>{real ? `${nm} 會將你的姓名與電子郵件地址分享給森活營家。` : `尚未設定 ${nm} 金鑰，這是示範流程，不會連到真的 ${nm}。`}</p>
      <button type="button" className="tlink" onClick={ui.close} style={{ marginTop: 6 }}>取消</button>
    </div>
  );
}

export function Login({ owner: ownerProp = false, role: roleProp }) {
  const role = roleProp || (ownerProp ? "owner" : "member");
  const owner = role === "owner", isAdmin = role === "admin";
  const nav = useNavigate();
  const { state } = useLocation();
  const ui = useUi();
  const { info, login, refresh, member, campmember, admin } = useAuth();
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [remember, setRemember] = useState(true);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const from = state?.from && String(state.from).startsWith("/") && !String(state.from).startsWith("//") ? state.from : null;

  // 切換身分時自動帶入對應的示範帳號（剛註冊的帳號優先）
  useEffect(() => {
    setErr("");
    if (state?.email && !!state.owner === owner && !isAdmin) { setEmail(state.email); setPw(""); return; }
    if (info.demo) { setEmail(isAdmin ? info.demo.admin : owner ? info.demo.owner : info.demo.member); setPw(info.demo.password); }
  }, [role, info.demo]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = async (e) => {
    e.preventDefault();
    if (!email.trim() || !pw) return setErr("請輸入帳號與密碼");
    setBusy(true); setErr("");
    try {
      await login(isAdmin ? "admin" : owner ? "campmember" : "member", email.trim(), pw, remember);
      if (isAdmin) { nav(from && from.startsWith("/admin") ? from : "/admin", { replace: true }); ui.toast("歡迎回來，管理者！"); }
      else if (owner) { nav(from && from.startsWith("/campboss") ? from : "/campboss", { replace: true }); ui.toast("歡迎回來，營主！"); }
      else { nav(from && !from.startsWith("/login") ? from : "/", { replace: true }); ui.toast("登入成功，歡迎回來！"); }
    } catch (er) { setErr(errCode(er) === "LOCKED" ? errMsg(er) : errMsg(er, "登入失敗，請稍後再試")); } finally { setBusy(false); }
  };
  const oauth = (p) => ui.modal(<OAuthBox provider={p} onDone={async (nm) => { await refresh(); ui.close(); nav(from || "/", { replace: true }); ui.toast(`已使用 ${nm} 帳戶登入`); }} />, "oauth");

  return (
    <div className={"auth" + (owner || isAdmin ? " owner" : "")}>
      <div className="aimg"><Img n="login" eager /><p className="cap" data-rv="up">{isAdmin ? "平台管理：審核營地、管理商品與訂單" : owner ? "和我們一起經營對土地友善的營地" : "登入森活營家，開始你的環保露營"}</p></div>
      <div className="af">
        <div className="ah"><Split as="h1">登入</Split><RoleToggle role={role} paths={{ member: "/login", owner: "/camplogin", admin: "/adminlogin" }} /></div>
        <form data-rv="up" onSubmit={submit} noValidate>
          {from && <p className="hint">請先登入，登入後會回到剛剛的頁面</p>}
          <p className="hint">{state?.email && !!state.owner === owner && !isAdmin ? "已帶入你剛註冊的帳號，輸入密碼即可登入" : isAdmin ? "示範管理者帳號已自動帶入，按「登入」即可進入管理後台" : owner ? "示範營主帳號已自動帶入，按「登入」即可進入營主中心" : "示範會員帳號已自動帶入，按「登入」即可"}<br /><small>切換上方「一般會員／營主／管理者」會自動換成對應的示範帳號</small></p>
          {(member && role === "member") || (campmember && owner) || (admin && isAdmin) ? <p className="hint">你目前已登入為 {isAdmin ? admin.name : owner ? campmember.name : member.name}，可以直接<Link className="tlink" to={isAdmin ? "/admin" : owner ? "/campboss" : "/member"}>前往{isAdmin ? "管理後台" : owner ? "營主中心" : "會員中心"}</Link></p> : null}
          {err && <p className="formerr" role="alert">{err}</p>}
          <Field label="帳號" type="email" ph="請輸入 email" value={email} onChange={setEmail} autoComplete="username" maxLength={100} />
          <Field label="密碼" type="password" ph="請輸入密碼" value={pw} onChange={setPw} autoComplete="current-password" maxLength={100} />
          <div className="arow"><Ck on={remember} onChange={setRemember}>記住我</Ck>{!isAdmin && <Link className="tlink" to="/Forgotpw" state={{ owner }}>忘記密碼</Link>}</div>
          <button className="btn btn-p btn-w" type="submit" disabled={busy}><span>{busy ? "登入中…" : "登入"}</span></button>
          {isAdmin
            ? <><div className="or">管理者帳號</div><p className="ownote">管理者帳號由平台建立，不開放註冊。忘記密碼請聯絡系統管理員。</p></>
            : owner
            ? <><div className="or">成為合作營主</div><p className="ownote">有對土地友善的營地嗎？註冊營主帳號、送出營地資料，審核通過就能上架。</p></>
            : <><div className="or">以其他帳號登入</div><div className="soc"><button type="button" onClick={() => oauth("google")} aria-label="Google 登入"><Icon n="google" /></button><button type="button" onClick={() => oauth("facebook")} aria-label="Facebook 登入"><Icon n="fb" /></button></div></>}
          {!isAdmin && <p className="bot">還沒有帳號嗎？<Link className="tlink" to={owner ? "/signupcamp" : "/signupuser"}>註冊</Link></p>}
        </form>
      </div>
    </div>
  );
}

/** 密碼強度：長度、英文、數字、符號 */
const strength = (p) => [p.length >= 8, /[A-Za-z]/.test(p) && /\d/.test(p), p.length >= 12, /[^A-Za-z0-9]/.test(p)].filter(Boolean).length;

export function Signup({ owner = false }) {
  const nav = useNavigate();
  const ui = useUi();
  const init = owner ? { company_name: "", name: "", phone: "", email: "", password: "", repassword: "" } : { name: "", phone: "", user_name: "", bday: "", password: "", repassword: "" };
  const [f, setF] = useState(init);
  const [agree, setAgree] = useState(false);
  const [errs, setErrs] = useState({});
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { setF(init); setErrs({}); setErr(""); }, [owner]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k) => (v) => { setF((x) => ({ ...x, [k]: v })); setErrs((e) => ({ ...e, [k]: "" })); };
  const submit = async (e) => {
    e.preventDefault();
    const er = {};
    const email = owner ? f.email : f.user_name;
    if (owner && !f.company_name.trim()) er.company_name = "請輸入營地名稱";
    if (!f.name.trim()) er.name = "請輸入姓名";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) er[owner ? "email" : "user_name"] = "Email 格式不正確";
    if (f.phone && !(owner ? /^0\d{1,3}-?\d{3,4}-?\d{3,4}$/ : /^09\d{2}-?\d{3}-?\d{3}$/).test(f.phone.trim())) er.phone = owner ? "電話格式不正確" : "手機格式不正確，例如 0912-345-678";
    if (f.password.length < 8 || !/[A-Za-z]/.test(f.password) || !/\d/.test(f.password)) er.password = "至少 8 碼，需包含英文與數字";
    if (f.repassword !== f.password) er.repassword = "兩次輸入的密碼不相同";
    setErrs(er);
    if (Object.keys(er).length) return;
    if (!agree) return setErr("請先勾選同意服務條款與隱私權政策");
    setBusy(true); setErr("");
    try {
      await api.post(owner ? "/signupcamp" : "/signup", { ...f, bday: f.bday || undefined });
      nav("/signup/ok", { state: { owner, email: email.trim().toLowerCase() } });
    } catch (x) { setErr(errMsg(x)); ui.toast(errMsg(x)); } finally { setBusy(false); }
  };
  const lv = strength(f.password);
  return (
    <div className={"auth reg" + (owner ? " owner" : "")}>
      <div className="aimg"><Img n="register" eager /><p className="cap" data-rv="up">Live green to save more green.</p></div>
      <div className="af">
        <div className="ah"><Split as="h1">註冊</Split><RoleToggle role={owner ? "owner" : "member"} paths={{ member: "/signupuser", owner: "/signupcamp" }} /></div>
        <form data-rv="up" onSubmit={submit} noValidate>
          {err && <p className="formerr" role="alert">{err}</p>}
          {owner ? <>
            <div className="f2">
              <Field label="營地名稱" ph="請輸入營地或公司名稱" value={f.company_name} onChange={set("company_name")} err={errs.company_name} maxLength={60} />
              <Field label="姓名" ph="請輸入營主姓名" value={f.name} onChange={set("name")} err={errs.name} maxLength={30} autoComplete="name" />
              <Field label="營地電話" type="tel" ph="例如 03-585-1234" value={f.phone} onChange={set("phone")} err={errs.phone} autoComplete="tel" />
              <Field label="信箱" type="email" ph="請輸入 email" value={f.email} onChange={set("email")} err={errs.email} autoComplete="email" />
              <Field label="密碼" type="password" ph="至少 8 碼，含英文與數字" value={f.password} onChange={set("password")} err={errs.password} autoComplete="new-password" maxLength={64} />
              <Field label="確認密碼" type="password" ph="再輸入一次密碼" value={f.repassword} onChange={set("repassword")} err={errs.repassword} autoComplete="new-password" maxLength={64} />
            </div>
            <p className="sub" style={{ fontSize: 12.5, margin: "-6px 0 18px" }}>註冊後登入營主中心，送出營地資料，審核通過即可上架。</p>
          </> : <div className="f2">
            <Field label="姓名" ph="請輸入姓名" value={f.name} onChange={set("name")} err={errs.name} maxLength={30} autoComplete="name" />
            <Field label="手機（選填）" type="tel" ph="09xx-xxx-xxx" value={f.phone} onChange={set("phone")} err={errs.phone} autoComplete="tel" />
            <Field label="信箱" type="email" ph="請輸入 email" value={f.user_name} onChange={set("user_name")} err={errs.user_name} autoComplete="email" />
            <Field label="生日（選填）" type="date" value={f.bday} onChange={set("bday")} max={new Date().toISOString().slice(0, 10)} />
            <Field label="密碼" type="password" ph="至少 8 碼，含英文與數字" value={f.password} onChange={set("password")} err={errs.password} autoComplete="new-password" maxLength={64}>
              <span className="pwbar" aria-label={`密碼強度 ${lv} / 4`}>{[0, 1, 2, 3].map((i) => <i key={i} className={i < lv ? "on" : ""}></i>)}</span>
            </Field>
            <Field label="確認密碼" type="password" ph="再輸入一次密碼" value={f.repassword} onChange={set("repassword")} err={errs.repassword} autoComplete="new-password" maxLength={64} />
          </div>}
          <div style={{ margin: "4px 0 22px" }}><Ck on={agree} onChange={(v) => { setAgree(v); setErr(""); }}>我已閱讀並同意服務條款與隱私權政策</Ck> <Link className="tlink" style={{ fontSize: 13 }} to="/terms" target="_blank" rel="noopener">閱讀條款</Link></div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20, alignItems: "center" }}><span></span><button className="btn btn-p" type="submit" disabled={busy}><span>{busy ? "送出中…" : "註冊"}</span></button></div>
          <p className="bot" style={{ textAlign: "right" }}>已經有帳號了？<Link className="tlink" to={owner ? "/camplogin" : "/login"}>登入</Link></p>
        </form>
      </div>
    </div>
  );
}

export function SignupOk() {
  const nav = useNavigate();
  const { state } = useLocation();
  const owner = !!state?.owner;
  return (
    <div className="wrap okpage">
      <Icon n="okc" /><Split>註冊成功</Split>
      <p className="no">{owner ? "營主帳號已建立！登入營主中心後就能送出營地資料。" : "歡迎加入森活營家！已送你 15 點新會員點數與 NT$100 優惠券。"}</p>
      {!owner && <div className="ptsgain" data-rv="up"><Icon n="gift" w={22} />新會員禮：15 點＋WELCOME100 優惠券</div>}
      <div style={{ display: "flex", gap: 14, justifyContent: "center", marginTop: 34, flexWrap: "wrap" }}>
        <button type="button" className="btn btn-p" onClick={() => nav(owner ? "/camplogin" : "/login", { state: { email: state?.email, owner } })}><span>前往登入</span></button>
        <button type="button" className="btn btn-o" onClick={() => nav("/")}>回到首頁</button>
      </div>
    </div>
  );
}

/** 忘記密碼：示範網站不寄信，直接帶到重設頁（正式環境改成寄信） */
export function Forgotpw() {
  const nav = useNavigate();
  const { state } = useLocation();
  const { info } = useAuth();
  const [email, setEmail] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (info.demo && !email) setEmail(info.demo.member); }, [info.demo]); // eslint-disable-line react-hooks/exhaustive-deps
  const submit = async (e) => {
    e.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setErr("Email 格式不正確");
    setBusy(true); setErr("");
    try {
      const r = await api.post("/forgotPassword", { email: email.trim(), role: state?.owner ? "campmember" : "member" });
      nav("/code", { state: { token: r.data.demoResetToken, email: email.trim(), msg: r.data.message } });
    } catch (x) { setErr(errMsg(x)); } finally { setBusy(false); }
  };
  return (
    <div className="auth"><div className="aimg"><Img n="login" eager /></div>
      <div className="af"><div className="ah"><Split as="h1">忘記密碼</Split></div>
        <form data-rv="up" onSubmit={submit} noValidate>
          <p className="sub" style={{ marginBottom: 26 }}>輸入註冊時的信箱，我們會寄一封重設密碼的信給你。</p>
          {err && <p className="formerr" role="alert">{err}</p>}
          <Field label="信箱" type="email" ph="請輸入 email" value={email} onChange={setEmail} autoComplete="email" />
          <button className="btn btn-p btn-w" type="submit" disabled={busy}><span>寄出重設信</span></button>
          <p className="bot"><Link className="tlink" to="/login">返回登入</Link></p>
        </form>
      </div>
    </div>
  );
}

export function InputCode() {
  const nav = useNavigate();
  const ui = useUi();
  const { state } = useLocation();
  const [sp] = useSearchParams();
  const token = state?.token || sp.get("token") || "";
  const [f, setF] = useState({ password: "", repassword: "" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    if (f.password.length < 8 || !/[A-Za-z]/.test(f.password) || !/\d/.test(f.password)) return setErr("密碼至少 8 碼，需包含英文與數字");
    if (f.password !== f.repassword) return setErr("兩次輸入的密碼不相同");
    setBusy(true); setErr("");
    try { const r = await api.post("/resetPassword", { token, ...f }); ui.toast(r.data.message); nav("/login", { replace: true, state: { email: state?.email } }); }
    catch (x) { setErr(errMsg(x)); } finally { setBusy(false); }
  };
  return (
    <div className="auth"><div className="aimg"><Img n="login" eager /></div>
      <div className="af"><div className="ah"><Split as="h1">重設密碼</Split></div>
        {!token
          ? <div data-rv="up" style={{ textAlign: "center" }}><div style={{ marginTop: 30 }}><Icon n="okc" /></div>
            <p className="sub" style={{ margin: "14px 0 30px" }}>{state?.msg || "若此信箱已註冊，我們已寄出重設密碼的連結。"}</p>
            <button type="button" className="btn btn-p btn-w" onClick={() => nav("/login")}><span>返回登入</span></button></div>
          : <form data-rv="up" onSubmit={submit} noValidate>
            <p className="hint">示範網站不會真的寄信，已直接帶你到重設頁面（連結 30 分鐘內有效）。</p>
            {err && <p className="formerr" role="alert">{err}</p>}
            <Field label="新密碼" type="password" ph="至少 8 碼，含英文與數字" value={f.password} onChange={(v) => setF((x) => ({ ...x, password: v }))} autoComplete="new-password" maxLength={64} />
            <Field label="確認新密碼" type="password" ph="再輸入一次" value={f.repassword} onChange={(v) => setF((x) => ({ ...x, repassword: v }))} autoComplete="new-password" maxLength={64} />
            <button className="btn btn-p btn-w" type="submit" disabled={busy}><span>更新密碼</span></button>
            <p className="bot"><Link className="tlink" to="/login">返回登入</Link></p>
          </form>}
      </div>
    </div>
  );
}
