// 管理者後台：外框（側欄、上方列）與路由
import { useCallback, useEffect, useState } from "react";
import { Link, Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import api from "../../utils/api";
import { useAuth } from "../../context/AuthContext";
import { useUi } from "../../context/UiContext";
import { Icon } from "../../components/Icons";
import { Loading } from "../../components/ui";
import { AdminHome, AdminCamps, AdminProducts, AdminProductEdit, AdminBookings, AdminOrders, AdminMembers, AdminOwners, AdminPromos, AdminActs, AdminReviews, AdminMessages, AdminLogs } from "./AdminPages";
import "../../styles/admin.css";

export const NAV = [
  [null, [["/admin", "營運總覽", "home"]]],
  ["營地與訂位", [["/admin/camps", "營地管理", "tent", "pendingCamps"], ["/admin/bookings", "訂位紀錄", "cal"], ["/admin/acts", "加購活動", "gift"]]],
  ["商品與訂單", [["/admin/products", "商品管理", "box"], ["/admin/orders", "商品訂單", "truck", "toShip"]]],
  ["會員與營主", [["/admin/members", "會員管理", "users"], ["/admin/owners", "營主管理", "store"]]],
  ["行銷與客服", [["/admin/promos", "優惠代碼", "coupon"], ["/admin/reviews", "評價管理", "starO"], ["/admin/messages", "客服訊息", "mail", "messages"]]],
  ["系統", [["/admin/logs", "操作紀錄", "clock"]]],
];
const TITLE = Object.fromEntries(NAV.flatMap(([, items]) => items.map(([to, t]) => [to, t])));

/** 後台共用：讀資料（回傳 [資料, 重新讀取]） */
export function useAdmin(url) {
  const [d, setD] = useState(null);
  const load = useCallback(() => (url ? api.get(url).then((r) => setD(r.data)).catch(() => setD(false)) : Promise.resolve()), [url]);
  useEffect(() => { load(); }, [load]);
  return [d, load];
}

export default function AdminApp() {
  const { admin, ready, logout } = useAuth();
  const ui = useUi();
  const nav = useNavigate();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [counts, setCounts] = useState({});
  const refreshCounts = useCallback(() => api.get("/admin/dashboard").then((r) => setCounts(r.data.kpi)).catch(() => {}), []);
  useEffect(() => { setOpen(false); window.scrollTo(0, 0); }, [pathname]);
  useEffect(() => { if (admin) refreshCounts(); }, [admin, pathname, refreshCounts]);
  useEffect(() => { document.title = (TITLE[pathname] || (pathname.startsWith("/admin/products") ? "商品管理" : "管理後台")) + "｜森活營家 管理後台"; }, [pathname]);
  if (!ready) return <Loading h="100vh" />;
  if (!admin) return <Navigate to="/adminlogin" replace state={{ from: pathname }} />;
  const cur = NAV.flatMap(([, items]) => items).filter(([to]) => pathname === to || (to !== "/admin" && pathname.startsWith(to))).pop()?.[0] || "/admin";
  const out = () => ui.confirm({ title: "確定要登出管理後台嗎？", ok: "登出", onOk: async () => { await logout("admin"); ui.close(); nav("/"); ui.toast("已登出管理後台"); } });
  return (
    <div className={"adm" + (open ? " open" : "")}>
      <aside className="adm-side" aria-label="管理後台選單">
        <div className="adm-sidein">
        <div className="adm-navwrap"><div className="adm-navstick">
        <Link className="adm-brand" to="/admin"><img className="l" src="/img/logo.png" alt="" /><span><img className="w" src="/img/wordmark-d.png" alt="森活營家" /><small>管理後台</small></span></Link>
        <nav className="adm-nav">
          {NAV.map(([title, items]) => (
            <div key={title || "top"}>
              {title && <h6>{title}</h6>}
              {items.map(([to, t, ic, badge]) => (
                <Link key={to} to={to} className={cur === to ? "on" : ""} aria-current={cur === to ? "page" : undefined}>
                  <Icon n={ic} />{t}{badge && counts[badge] > 0 && <span className="cnt" aria-label={`${counts[badge]} 筆待處理`}>{counts[badge]}</span>}
                </Link>
              ))}
            </div>
          ))}
        </nav>
        </div></div>
        <div className="adm-sidefoot"><Link to="/"><Icon n="ext" w={14} />回到前台網站</Link></div>
        </div>
      </aside>
      {open && <div className="adm-mask" onClick={() => setOpen(false)} aria-hidden="true"></div>}
      <div className="adm-main">
        <header className="adm-top">
          <button type="button" className="adm-burger" onClick={() => setOpen(true)} aria-label="開啟選單"><Icon n="menu" /></button>
          <div className="adm-crumb"><span>管理後台</span>{cur !== "/admin" && <><span aria-hidden="true">／</span><b>{TITLE[cur]}</b></>}</div>
          <div className="adm-who">
            <span className="ava" aria-hidden="true">{admin.name.slice(0, 1)}</span>
            <span className="nm">{admin.name}<small>{admin.email}</small></span>
            <button type="button" className="abtn o sm" onClick={out}><Icon n="out" />登出</button>
          </div>
        </header>
        <main className="adm-body" id="main">
          <Routes>
            <Route index element={<AdminHome />} />
            <Route path="camps" element={<AdminCamps onChange={refreshCounts} />} />
            <Route path="products" element={<AdminProducts />} />
            <Route path="products/new" element={<AdminProductEdit />} />
            <Route path="products/:id" element={<AdminProductEdit />} />
            <Route path="bookings" element={<AdminBookings />} />
            <Route path="orders" element={<AdminOrders onChange={refreshCounts} />} />
            <Route path="members" element={<AdminMembers />} />
            <Route path="owners" element={<AdminOwners />} />
            <Route path="promos" element={<AdminPromos />} />
            <Route path="acts" element={<AdminActs />} />
            <Route path="reviews" element={<AdminReviews />} />
            <Route path="messages" element={<AdminMessages onChange={refreshCounts} />} />
            <Route path="logs" element={<AdminLogs />} />
            <Route path="*" element={<div className="acard2 aempty">找不到這個頁面，<Link to="/admin" style={{ color: "var(--or)" }}>回營運總覽</Link></div>} />
          </Routes>
        </main>
      </div>
      <footer className="adm-foot">
        <span>© 2027 森活營家，版權所有。</span>
        <nav aria-label="頁尾連結"><Link to="/">前台網站</Link><Link to="/terms">服務條款</Link><Link to="/contact">聯絡我們</Link></nav>
      </footer>
    </div>
  );
}
