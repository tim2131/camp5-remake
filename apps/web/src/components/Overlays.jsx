// 浮層內容：搜尋、帳號選單、手機選單、請先登入、撰寫評價、帳型大圖、迷你購物車
import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import api, { errMsg } from "../utils/api";
import { fmt, pic } from "../utils/format";
import { useAuth } from "../context/AuthContext";
import { useUi, SheetBox } from "../context/UiContext";
import { Icon } from "./Icons";
import { Img, StarsInput } from "./ui";

/** 搜尋（全螢幕） */
export function SearchBox() {
  const ui = useUi();
  const nav = useNavigate();
  const [q, setQ] = useState("");
  const [rec, setRec] = useState([]);
  useEffect(() => { api.get("/home").then((r) => setRec(r.data.camps)).catch(() => {}); }, []);
  const go = (v) => { const s = String(v || q).trim().slice(0, 30); if (!s) return; ui.close(); nav(`/search?q=${encodeURIComponent(s)}`); };
  return (
    <div className="srch" role="dialog" aria-modal="true" aria-label="搜尋">
      <div className="si">
        <div style={{ display: "flex", justifyContent: "flex-end" }}><button type="button" onClick={ui.close} style={{ width: 40, height: 40, color: "var(--dg)" }} aria-label="關閉"><Icon n="close" /></button></div>
        <form className="bar2" onSubmit={(e) => { e.preventDefault(); go(); }}>
          <Icon n="search" />
          <input id="sq" placeholder="搜尋營地、商品、活動" value={q} maxLength={30} onChange={(e) => setQ(e.target.value)} autoFocus />
          <button className="btn btn-p btn-sm" type="submit"><span>搜尋</span></button>
        </form>
        <div className="hot2"><h4>熱門搜尋</h4><div className="chips2">{["溫泉", "寵物友善", "草皮", "海邊", "隨行杯", "露營車"].map((t) => <button type="button" key={t} onClick={() => go(t)}>{t}</button>)}</div></div>
        <div className="hot2"><h4>推薦營地</h4><div className="sres">{rec.map((c) => (
          <div className="card" key={c.id} onClick={() => { ui.close(); nav(`/camp/${c.id}`); }} style={{ cursor: "pointer" }} role="link" tabIndex={0} onKeyDown={(e) => e.key === "Enter" && (ui.close(), nav(`/camp/${c.id}`))}>
            <div className="pic cut zoom"><Img n={c.imgs[0]} alt={c.name} /></div><h3 className="nm">{c.name}</h3>
          </div>))}</div></div>
      </div>
    </div>
  );
}

export function useLogout(role) {
  const { logout } = useAuth();
  const ui = useUi();
  const nav = useNavigate();
  return () => ui.confirm({
    title: "確定要登出嗎？", text: role === "campmember" ? "登出營主帳號後會回到首頁。" : role === "admin" ? "登出管理後台後會回到首頁。" : "登出後購物車內容會保留在你的帳號裡。", ok: "登出",
    onOk: async () => { await logout(role); ui.close(); nav("/"); ui.toast("已登出"); },
  });
}

/** 帳號下拉選單（Bootstrap .dropdown-menu，樣式在 bootstrap.scss／style.css 換成網站風格）
 *  點頭像開關；點選單外面、按 Esc、換頁都會收起 */
function AccountDropdown({ label, ava, head, items, role }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  const { pathname } = useLocation();
  const out = useLogout(role);
  useEffect(() => { setOpen(false); }, [pathname]);
  useEffect(() => {
    if (!open) return undefined;
    const down = (e) => { if (!box.current?.contains(e.target)) setOpen(false); };
    const key = (e) => { if (e.key === "Escape") { setOpen(false); box.current?.querySelector(".nav-ava")?.focus(); } };
    document.addEventListener("pointerdown", down);
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("pointerdown", down); document.removeEventListener("keydown", key); };
  }, [open]);
  return (
    <div className="dropdown nav-dd" ref={box}>
      <button type="button" className="nav-ava" onClick={() => setOpen((o) => !o)} aria-label={label} aria-haspopup="menu" aria-expanded={open}>{ava}</button>
      <div className={"dropdown-menu dropdown-menu-end umenu" + (open ? " show" : "")} data-bs-popper="static" role="menu">
        <div className="dropdown-header uh">{head}</div>
        {items.map(([to, t]) => <Link role="menuitem" className="dropdown-item" key={to} to={to} onClick={() => setOpen(false)}>{t}</Link>)}
        <div className="dropdown-divider" />
        <button type="button" role="menuitem" className="dropdown-item lo2" onClick={() => { setOpen(false); out(); }}><Icon n="out" w={16} />登出</button>
      </div>
    </div>
  );
}

export function UserMenu() {
  const { member, points } = useAuth();
  if (!member) return null;
  return <AccountDropdown role="member" label="帳號選單" ava={member.name.slice(-1)}
    head={<><span className="ava">{member.name.slice(-1)}</span><div><b>{member.name}</b><small>森活點數 {points ?? "—"} 點</small></div></>}
    items={[["/member", "會員總覽"], ["/member/bookings", "訂位紀錄"], ["/member/orders", "購買紀錄"], ["/member/points", "我的點數"], ["/member/profile", "會員資料"]]} />;
}

export function OwnerMenu() {
  const { campmember } = useAuth();
  if (!campmember) return null;
  return <AccountDropdown role="campmember" label="營主帳號選單" ava={campmember.name.slice(0, 1)}
    head={<><span className="ava">{campmember.name.slice(0, 1)}</span><div><b>{campmember.name}</b><small>{campmember.company_name}</small></div></>}
    items={[["/campboss", "營運總覽"], ["/campboss/camps", "營地列表"], ["/campboss/calendar", "房況日曆"], ["/campboss/orders", "訂單管理"], ["/campboss/profile", "營主資料"]]} />;
}

/** 手機選單：頂部品牌色帶＋標誌與標準字，底部接頁尾的山形 */
export function MenuSheet() {
  const ui = useUi();
  const nav = useNavigate();
  const { member, campmember, admin } = useAuth();
  const outM = useLogout(member ? "member" : campmember ? "campmember" : "admin");
  const go = (to) => { ui.close(); nav(to); };
  const links = [["/", "首頁"], ["/camplist", "營區瀏覽"], ["/products", "商品瀏覽"], ["/acts", "活動總覽"]]
    .concat(member ? [["/p_orders/cart", "購物車"], ["/member", "會員中心"]] : [])
    .concat(campmember ? [["/campboss", "營主中心"]] : [])
    .concat(admin ? [["/admin", "管理後台"]] : []);
  return (
    <div className="sheet-in msheet">
      <div className="mh">
        <button type="button" className="mbrand" onClick={() => go("/")} aria-label="森活營家首頁"><span className="nav-logo"><img src="/img/logo.png" alt="" /></span><img className="mwm" src="/img/wordmark-d.png" alt="森活營家" /></button>
        <button type="button" onClick={ui.close} className="mx" aria-label="關閉"><Icon n="close" /></button>
      </div>
      <div className="sb"><div className="mlinks">{links.map(([to, t]) => <button type="button" key={to} className="ml" onClick={() => go(to)}>{t}</button>)}</div></div>
      <div className="sf">{member || campmember || admin
        ? <button type="button" className="btn btn-o" onClick={outM}>登出</button>
        : <><button type="button" className="btn btn-p" onClick={() => go("/login")}><span>登入</span></button><button type="button" className="btn btn-o" onClick={() => go("/signupuser")}>註冊</button></>}</div>
      <div className="mfoot"></div>
    </div>
  );
}

/** 請先登入：登入後回到 to（預設目前頁面） */
export function NeedLogin({ to, text }) {
  const ui = useUi();
  const nav = useNavigate();
  const { pathname, search } = useLocation();
  const back = to || pathname + search;
  return (
    <>
      <Icon n="lockm" />
      <h3>請先登入</h3>
      <p>{text || "登入會員後就能預訂營地、加入購物車，還能累積森活點數喔！"}</p>
      <div className="mb">
        <button type="button" className="btn btn-o" onClick={() => { ui.close(); nav("/signupuser"); }}>註冊會員</button>
        <button type="button" className="btn btn-p" onClick={() => { ui.close(); nav("/login", { state: { from: back } }); }}><span>前往登入</span></button>
      </div>
    </>
  );
}

/** 撰寫評價：url 是送出的 API；成功後 onDone */
export function ReviewBox({ name, url, extra = {}, onDone }) {
  const ui = useUi();
  const { refreshCart } = useAuth();
  const [stars, setStars] = useState(5);
  const [comment, setComment] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const send = async () => {
    if (comment.trim().length < 2) return setErr("請寫下至少 2 個字的評價");
    setBusy(true);
    try {
      const r = await api.post(url, { stars, comment: comment.trim(), ...extra });
      ui.close(); ui.toast(r.data.message); refreshCart(); onDone?.();
    } catch (e) { setErr(errMsg(e)); } finally { setBusy(false); }
  };
  return (
    <>
      <h3 style={{ textAlign: "center" }}>撰寫評價</h3>
      <p style={{ textAlign: "center" }}>{name}</p>
      <StarsInput value={stars} onChange={setStars} />
      <label className={"fld" + (err ? " bad" : "")}><span>評價內容</span>
        <textarea className="form-control inp" placeholder="分享你的露營或使用心得" value={comment} maxLength={500} onChange={(e) => { setComment(e.target.value); setErr(""); }} />
        {err && <small className="ferr">{err}</small>}
      </label>
      <p className="sub" style={{ fontSize: 12.5 }}>撰寫評價可獲得 2 點森活點數</p>
      <div className="mb"><button type="button" className="btn btn-o" onClick={ui.close}>取消</button><button type="button" className="btn btn-p" disabled={busy} onClick={send}><span>送出評價</span></button></div>
    </>
  );
}

/** 帳型大圖 */
export function Lightbox({ items, start = 0 }) {
  const ui = useUi();
  const [i, setI] = useState(start);
  const n = items.length;
  useEffect(() => {
    const k = (e) => { if (e.key === "ArrowLeft") setI((v) => (v + n - 1) % n); if (e.key === "ArrowRight") setI((v) => (v + 1) % n); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [n]);
  return (
    <div className="lightbox" role="dialog" aria-modal="true" onMouseDown={(e) => { if (e.target === e.currentTarget) ui.close(); }}>
      <button type="button" className="x" onClick={ui.close} aria-label="關閉"><Icon n="close" /></button>
      <div className="ix ix-pick" style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", pointerEvents: "none" }}>
        <button type="button" style={{ pointerEvents: "auto" }} className="arr l" onClick={() => setI((i + n - 1) % n)} aria-label="上一張"><Icon n="left" /></button>
        <img src={pic(items[i].img)} alt={items[i].name} style={{ pointerEvents: "auto" }} />
        <button type="button" style={{ pointerEvents: "auto" }} className="arr r" onClick={() => setI((i + 1) % n)} aria-label="下一張"><Icon n="right" /></button>
        <span className="cnt">{items[i].name}　{i + 1} / {n}</span>
      </div>
    </div>
  );
}

/** 商品頁加入購物車後：右側滑出 */
export function MiniCart({ cart, added }) {
  const ui = useUi();
  const nav = useNavigate();
  const sub = cart.sum - cart.red;
  return (
    <SheetBox title="購物車" foot={<><button type="button" className="btn btn-p" onClick={() => { ui.close(); nav("/p_orders/cart"); }}><span>前往結帳</span></button><button type="button" className="btn btn-o" onClick={ui.close}>繼續購物</button></>}>
      <div className="added"><Icon n="check" />已加入「{added}」</div>
      {cart.items.map((it) => (
        <div className="mini" key={it.id}><img src={pic(it.img)} alt="" /><div><b>{it.name}</b><small>{it.color}・{it.size} × {it.qty}</small></div><span>{it.redeem ? it.pts + " 點" : fmt(it.price * it.qty)}</span></div>
      ))}
      <div className="lines" style={{ fontSize: 15, marginTop: 16 }}><div className="tot"><span>小計</span><b>{fmt(sub)}</b></div></div>
      <p className="sub" style={{ fontSize: 12.5, marginTop: 8 }}>{sub >= 1000 ? "已達免運門檻！" : `再買 ${fmt(1000 - sub)} 就免運`}</p>
    </SheetBox>
  );
}
