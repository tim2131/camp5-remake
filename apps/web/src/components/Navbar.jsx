// 導覽列（原本 components/Navbar.js）：品牌、營區／商品／活動、搜尋、購物車、登入或帳號選單
import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useUi } from "../context/UiContext";
import { Icon } from "./Icons";
import { SearchBox, UserMenu, OwnerMenu, MenuSheet, NeedLogin } from "./Overlays";

export default function Navbar() {
  const { member, campmember, admin, cartCount } = useAuth();
  const ui = useUi();
  const { pathname } = useLocation();
  const [sh, setSh] = useState({ shadow: false, hide: false });
  const last = useRef(0);
  const badge = useRef();
  const prev = useRef(cartCount);

  // 往下捲收起導覽列、往上捲再出現。觸控板與手機捲動常有 1～2px 的回彈，
  // 所以忽略小抖動，並且要「連續」往下 24px 才收、往上 48px 才出現，避免導覽列一直閃。
  const acc = useRef(0);
  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const y = Math.max(0, window.scrollY);
      const dy = y - last.current;
      if (Math.abs(dy) < 4 && y > 10) return;          // 小抖動：不更新基準點
      acc.current = (dy > 0) === (acc.current > 0) ? acc.current + dy : dy;
      last.current = y;
      setSh((s) => {
        let hide = s.hide;
        if (y <= 300 || document.body.style.overflow) hide = false;
        else if (acc.current > 24) hide = true;
        else if (acc.current < -48) hide = false;
        const n = { shadow: y > 10, hide };
        return n.shadow === s.shadow && n.hide === s.hide ? s : n;
      });
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(update); };
    window.addEventListener("scroll", on, { passive: true });
    return () => { window.removeEventListener("scroll", on); if (raf) cancelAnimationFrame(raf); };
  }, []);
  // 加入購物車時數字跳一下
  useEffect(() => {
    if (cartCount > prev.current && badge.current) { badge.current.classList.remove("pop"); void badge.current.offsetWidth; badge.current.classList.add("pop"); }
    prev.current = cartCount;
  }, [cartCount]);

  const on = (k) => {
    const p = pathname.toLowerCase();
    if (k === "camps") return /^\/(camplist|camp\/|booking|orders\/)/.test(p);
    if (k === "shop") return /^\/products/.test(p);
    if (k === "acts") return /^\/acts/.test(p);
    return false;
  };
  const owner = !!campmember && !member && pathname.startsWith("/campboss");

  return (
    <header className={`nav${sh.shadow ? " shadow" : ""}${sh.hide ? " hide" : ""}`} id="nav">
      <div className="nav-in">
        <Link className="nav-brand" to="/" aria-label="森活營家首頁"><span className="nav-logo"><img src="/img/logo.png" alt="" /></span><img className="nav-wm" src="/img/wordmark-d.png" alt="森活營家" /></Link>
        <nav className="nav-links" aria-label="主選單">
          <Link className={"lk" + (on("camps") ? " on" : "")} to="/camplist">營區瀏覽</Link>
          <Link className={"lk" + (on("shop") ? " on" : "")} to="/products">商品瀏覽</Link>
          <Link className={"lk" + (on("acts") ? " on" : "")} to="/acts">活動總覽</Link>
          <button type="button" className="nav-search" onClick={() => ui.raw(<SearchBox />)}><Icon n="search" /><span>搜尋營地、商品</span></button>
          <button type="button" className="nav-srch-m" onClick={() => ui.raw(<SearchBox />)} aria-label="搜尋"><Icon n="search" /></button>
          {!owner && (member
            ? <Link className="nav-cart" to="/p_orders/cart" aria-label={`購物車，${cartCount} 件`}><Icon n="cart" />{cartCount > 0 && <span className="badge-n" ref={badge}>{cartCount}</span>}</Link>
            : <button type="button" className="nav-cart" aria-label="購物車" onClick={() => ui.modal(<NeedLogin to="/p_orders/cart" />)}><Icon n="cart" /></button>)}
          {admin && <Link className="nav-owner" to="/admin">管理後台</Link>}
          {campmember && <Link className="nav-owner" to="/campboss">營主中心</Link>}
          {member
            ? <button type="button" className="nav-ava" onClick={() => ui.raw(<UserMenu />)} aria-label="帳號選單">{member.name.slice(-1)}</button>
            : campmember
              ? <button type="button" className="nav-ava" onClick={() => ui.raw(<OwnerMenu />)} aria-label="營主帳號選單">{campmember.name.slice(0, 1)}</button>
              : !admin && <Link className="nav-login" to="/login" state={{ from: pathname }}>登入</Link>}
          <button type="button" className="nav-burger" onClick={() => ui.sheet(<MenuSheet />)} aria-label="選單"><Icon n="menu" /></button>
        </nav>
      </div>
    </header>
  );
}
