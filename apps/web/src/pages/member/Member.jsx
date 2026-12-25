// 會員中心（原本 member-center 前端）：總覽、訂位紀錄、購買紀錄、我的最愛、點數、優惠券、評價、會員資料
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, Navigate, Outlet, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import api, { errMsg } from "../../utils/api";
import { fmt, pic, slash } from "../../utils/format";
import { useAuth } from "../../context/AuthContext";
import { useUi } from "../../context/UiContext";
import { CampCard, ProdCard, useAddCart } from "../../components/Cards";
import { Field, Img, Loading, Sel, Stars, StB, Switch, Tabs } from "../../components/ui";
import { Icon } from "../../components/Icons";
import PageNav from "../../components/PageNav";
import { ReviewBox, useLogout } from "../../components/Overlays";
import { TEST_CARD, savePending, startEcpay } from "../../utils/ecpay";

const MNAV = [["/member", "會員總覽", "user"], ["/member/bookings", "訂位紀錄", "tent"], ["/member/orders", "購買紀錄", "bag"], ["/member/fav", "我的最愛", "heartO"], ["/member/points", "我的點數", "leaf"], ["/member/coupons", "優惠券", "coupon"], ["/member/reviews", "我的評價", "pen"], ["/member/profile", "會員資料", "lock"]];

/** 資料載入小工具：回傳 [data, reload] */
function useData(url) {
  const [d, setD] = useState(null);
  const load = useCallback(() => api.get(url).then((r) => setD(r.data)).catch(() => setD(false)), [url]);
  useEffect(() => { load(); }, [load]);
  return [d, load];
}

export function MemberLayout() {
  const { member, ready, points } = useAuth();
  const { pathname } = useLocation();
  const nav = useNavigate();
  const out = useLogout("member");
  const [me] = useData("/member");
  if (!ready) return <div className="wrap"><Loading /></div>;
  if (!member) return <Navigate to="/login" replace state={{ from: pathname }} />;
  const cur = MNAV.filter(([to]) => pathname === to || (to !== "/member" && pathname.startsWith(to))).pop()?.[0] || "/member";
  return (
    <div className="wrap"><div className="mc">
      <aside className="mside">
        <div className="me"><span className="ava">{member.name.slice(-1)}</span><div><b>{member.name}</b><small><span>{me ? me.level : "森友"}</span><i className="dot">・</i><span>{member.user_name}</span></small></div><div className="pts">森活點數 <b>{points ?? me?.point ?? "—"}</b></div></div>
        <nav aria-label="會員中心">{MNAV.map(([to, t, ic]) => <button type="button" key={to} className={cur === to ? "on" : ""} onClick={() => nav(to)} aria-current={cur === to ? "page" : undefined}><Icon n={ic} />{t}</button>)}</nav>
        <button type="button" className="lo" onClick={out}><Icon n="out" w={16} />登出</button>
      </aside>
      <div style={{ minWidth: 0 }} key={cur}><Outlet /></div>
    </div></div>
  );
}

/** 返回：從列表點進來的就回到上一頁（保留搜尋、篩選、頁碼），直接開網址的回到列表 */
const Back = ({ to }) => {
  const nav = useNavigate();
  const go = (e) => { if ((window.history.state?.idx || 0) > 0) { e.preventDefault(); nav(-1); } };
  return <Link to={to} onClick={go} style={{ color: "var(--ink3)", marginRight: 10 }} aria-label="返回"><Icon n="left" w={20} style={{ verticalAlign: "-3px" }} /></Link>;
};

export function MemberHome() {
  const [d] = useData("/member/dashboard");
  const [ordersP] = useData("/member/orders?paged=1");
  const orders = ordersP ? ordersP.data : ordersP;
  if (!d) return <Loading />;
  const b = d.upcoming;
  const month = new Date().toISOString().slice(0, 7).replace("-", "/");
  const monthPts = d.points_log.filter((p) => p.v > 0 && p.d.startsWith(month)).reduce((s, p) => s + p.v, 0);
  return (
    <div data-rv="up">
      <div className="mh2"><h2>嗨，{d.name}</h2><span className="sub" style={{ fontSize: 13 }}>加入森活營家 {slash(d.since)}</span></div>
      <div className="kpis">
        <div className="kpi"><small>森活點數</small><b data-count={d.points}>{d.points}</b><span className="up">本月 +{monthPts}</span></div>
        <div className="kpi"><small>露營次數</small><b>{d.kpi.stays}</b><span className="up">回收審核通過 {d.kpi.recycled} 次</span></div>
        <div className="kpi"><small>可用優惠券</small><b>{d.kpi.coupons}</b><span className="up"><Link to="/member/coupons">到「優惠券」查看</Link></span></div>
        <div className="kpi"><small>會員等級</small><b style={{ fontSize: 22 }}>{d.level}</b><span className="up">{d.nextLevel ? `再消費 ${fmt(d.nextLevel.need)} 升級「${d.nextLevel.name}」` : "最高等級"}</span></div>
      </div>
      <div className="panel"><h3>即將出發<Link className="tlink" style={{ fontSize: 13 }} to="/member/bookings">全部訂位</Link></h3>
        {!b ? <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16, flexWrap: "wrap" }}><p className="sub">還沒有訂位，找一個環保營地出發吧！</p><Link className="btn btn-p btn-sm" to="/camplist"><span>找營地</span></Link></div>
          : <div className="lrow" style={{ border: 0, padding: 0 }}><div className="li cut"><Img n={b.img} alt="" /></div><div><h4>{b.campName}</h4><p>{slash(b.inD)} – {slash(b.outD).slice(5)}・{b.tents}</p><p style={{ color: "var(--or)" }}>{b.st === "入住中" ? "入住中" : "即將出發"}</p></div>
            <div style={{ display: "flex", gap: 8 }}><Link className="btn btn-l btn-sm" to={`/member/bookings/${b.no}`}>訂位明細</Link></div></div>}
      </div>
      <div className="g2" style={{ display: "grid", gap: 22, marginTop: 22 }}>
        <div className="panel" style={{ margin: 0 }}><h3>點數紀錄<Link className="tlink" style={{ fontSize: 13 }} to="/member/points">查看全部</Link></h3>
          {d.points_log.length ? d.points_log.map((p, i) => <div key={i} style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", borderBottom: "1px solid #F0ECE4", fontSize: 13.5, gap: 10 }}><span>{p.t}<br /><small style={{ color: "var(--ink3)" }}>{p.d}</small></span><b style={{ fontWeight: 500, color: p.v > 0 ? "var(--g3)" : "var(--or)" }}>{p.v > 0 ? "+" : ""}{p.v}</b></div>) : <p className="sub">還沒有點數紀錄</p>}</div>
        <div className="panel" style={{ margin: 0 }}><h3>最近購買<Link className="tlink" style={{ fontSize: 13 }} to="/member/orders">查看全部</Link></h3>
          {!orders ? <Loading h={120} /> : orders.length ? orders.slice(0, 3).map((o) => (
            <Link className="mini" key={o.no} to={`/member/orders/${o.no}`}><img src={pic(o.items[0]?.img)} alt="" /><div><b>{o.items[0]?.name}{o.items.length > 1 ? ` 等 ${o.items.length} 件` : ""}</b><small>{o.d}・{o.no}</small></div><StB s={o.st} /></Link>)) : <p className="sub">還沒有購買紀錄</p>}</div>
      </div>
    </div>
  );
}

/** 繼續付款（綠界測試環境）：先確認再前往付款頁 */
function PayBtn({ kind, no }) {
  const ui = useUi();
  const [busy, setBusy] = useState(false);
  const go = () => ui.confirm({
    title: "前往綠界測試付款頁", ok: "前往付款", cancel: "再想想",
    text: `請在綠界頁選「信用卡」，並使用測試卡 ${TEST_CARD.no}（有效期限 ${TEST_CARD.exp}、安全碼 ${TEST_CARD.cvc}）。這是測試環境，不會扣款。`,
    onOk: async () => { ui.close(); setBusy(true); savePending({ kind, no }); try { await startEcpay(kind, no); } catch (e) { setBusy(false); ui.toast(errMsg(e)); } },
  });
  return <button type="button" className="btn btn-p btn-sm" disabled={busy} onClick={go}><span>{busy ? "前往付款頁…" : "繼續付款"}</span></button>;
}

function BookRows({ list, reload }) {
  const ui = useUi();
  return list.map((b) => (
    <div className="lrow" key={b.no}><div className="li cut"><Img n={b.img} alt="" /></div>
      <div><h4>{b.campName}</h4><p>{slash(b.inD)} – {slash(b.outD).slice(5)}・{b.tents}・{b.no}</p><p><StB s={b.st} />　<span style={{ fontSize: 12.5, color: "var(--g3)" }}>回收：{b.recycle}</span></p></div>
      <div style={{ display: "flex", flexDirection: "column", gap: 8, alignItems: "flex-end" }}>
        <b style={{ fontWeight: 500, color: "var(--or)" }}>{fmt(b.total)}</b>
        <Link className="btn btn-l btn-sm" to={`/member/bookings/${b.no}`}>明細</Link>
        {b.canPay && <PayBtn kind="booking" no={b.no} />}
        {b.canReview && <button type="button" className="btn btn-o btn-sm" onClick={() => ui.modal(<ReviewBox name={b.campName} url={`/member/bookings/${b.no}/review`} onDone={reload} />, "wide")}>寫評價</button>}
      </div>
    </div>
  ));
}

/* 訂位紀錄、購買紀錄共用：搜尋、期間、狀態分頁（附筆數）、分頁；條件記在網址上，看完明細按返回還在同一頁 */
const RANGES = [["", "全部期間"], ["3m", "近 3 個月"], ["6m", "近 6 個月"], ["year", "今年"], ["lastyear", "去年"]];
function useRecordQuery(defTab = "") {
  const [sp, setSp] = useSearchParams();
  const v = { q: sp.get("q") || "", range: sp.get("range") || "", tab: sp.get("tab") ?? String(defTab), page: Number(sp.get("page")) || 1 };
  const set = (patch) => {
    const n = new URLSearchParams(sp);
    for (const [k, x] of Object.entries(patch)) (x === "" || x === null || x === undefined ? n.delete(k) : n.set(k, String(x)));
    if (!("page" in patch)) n.delete("page");
    setSp(n, { replace: !("page" in patch) });
  };
  return [v, set];
}
function RecordBar({ v, set, tabs, counts, ph, rangeLabel }) {
  const [q, setQ] = useState(v.q);
  const t = useRef(0);
  useEffect(() => { setQ(v.q); }, [v.q]);
  const type = (x) => { setQ(x); clearTimeout(t.current); t.current = setTimeout(() => set({ q: x.trim() }), 350); };
  return (
    <div className="recbar">
      <div className="rec-f">
        <label className="rec-q"><Icon n="search" w={16} /><span className="visually-hidden">搜尋</span>
          <input type="search" value={q} onChange={(e) => type(e.target.value)} placeholder={ph} maxLength={30} enterKeyHint="search" /></label>
        <label className="rec-r"><span className="visually-hidden">{rangeLabel}</span>
          <select className="form-select sel" value={v.range} onChange={(e) => set({ range: e.target.value })} aria-label={rangeLabel}>{RANGES.map(([k, l]) => <option key={k} value={k}>{k ? `${rangeLabel}：${l}` : l}</option>)}</select></label>
      </div>
      <div className="tabs2 rec-tabs" role="tablist">{tabs.map((name, i) => (
        <button type="button" role="tab" key={name} aria-selected={String(i) === v.tab} className={String(i) === v.tab ? "on" : ""} onClick={() => set({ tab: i })}>
          {name}<span className="rec-n">{counts ? counts[i] : ""}</span></button>
      ))}</div>
    </div>
  );
}
function RecordFoot({ d, v, set }) {
  if (!d || d.pages <= 1) return d && d.total ? <p className="rec-sum">共 {d.total} 筆</p> : null;
  return <div className="rec-foot"><p className="rec-sum">共 {d.total} 筆・第 {d.page} / {d.pages} 頁</p>
    <PageNav page={d.page} pages={d.pages} onChange={(p) => { set({ page: p }); window.scrollTo({ top: 0, behavior: "smooth" }); }} /></div>;
}
/** 前端分頁：整份清單已經拿到，只切出這一頁（頁碼列樣式跟訂位紀錄一樣） */
function usePage(rows, per = 10, deps = []) {
  const [page, setPage] = useState(1);
  useEffect(() => { setPage(1); }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  const pages = Math.max(1, Math.ceil(rows.length / per)), p = Math.min(page, pages);
  return [rows.slice((p - 1) * per, p * per), { total: rows.length, page: p, pages }, (o) => setPage(o.page)];
}
const NoMatch = ({ set }) => (
  <div className="empty" style={{ padding: "40px 0" }}><p>找不到符合條件的紀錄</p>
    <button type="button" className="btn btn-o btn-sm" style={{ marginTop: 14 }} onClick={() => set({ q: "", range: "" })}>清除搜尋與期間</button></div>
);

export function Bookings() {
  const { state } = useLocation();
  const [v, set] = useRecordQuery(state?.tab ?? 0);
  const url = `/member/bookings?paged=1&tab=${encodeURIComponent(v.tab)}&q=${encodeURIComponent(v.q)}&range=${v.range}&page=${v.page}`;
  const [d, reload] = useData(url);
  const names = ["即將入住", "已完成", "已取消"];
  const t = Number(v.tab) || 0;
  return (
    <div data-rv="up"><div className="mh2"><h2>訂位紀錄</h2></div>
      <RecordBar v={v} set={set} tabs={names} counts={d && d.counts} ph="搜尋營地名稱或訂單編號" rangeLabel="入住日" />
      {!d ? <Loading /> : d.data.length ? <><BookRows list={d.data} reload={reload} /><RecordFoot d={d} v={v} set={set} /></>
        : v.q || v.range ? <NoMatch set={set} />
          : <div className="empty" style={{ padding: "40px 0" }}><p>沒有{names[t]}的訂位</p>{t === 0 && <Link className="btn btn-p btn-sm" style={{ marginTop: 14 }} to="/camplist"><span>找營地</span></Link>}</div>}
    </div>
  );
}

const Flow = ({ steps, done }) => (
  <div className="flowst" style={{ display: "grid", gridTemplateColumns: `repeat(${steps.length},1fr)`, gap: 10, textAlign: "center", fontSize: 13 }}>
    {steps.map((s, i) => <div key={s}><div style={{ width: 34, height: 34, borderRadius: "50%", margin: "0 auto 6px", display: "grid", placeItems: "center", background: i < done ? "var(--dg)" : "var(--be)", color: i < done ? "#fff" : "var(--ink3)" }}>{i < done ? <Icon n="check" w={16} /> : i + 1}</div>{s}</div>)}
  </div>
);

export function BookingDetail() {
  const { no } = useParams();
  const nav = useNavigate();
  const ui = useUi();
  const [b, reload] = useData(`/member/bookings/${encodeURIComponent(no)}`);
  if (b === false) return <div className="panel empty"><h3>找不到這筆訂位</h3><Link className="tlink" to="/member/bookings">回訂位紀錄</Link></div>;
  if (!b) return <Loading />;
  const done = b.st === "已取消" || b.st === "待付款" ? 0 : b.st === "已付款" ? 1 : b.st === "入住中" ? (b.recycle === "待審核" ? 3 : 2) : /已核發/.test(b.recycle) ? 4 : 3;
  const cancel = () => ui.confirm({
    title: "確定取消訂位？", text: b.st === "待付款" ? "這筆訂位還沒有付款，取消後營位會釋出給其他人。" : "依入住須知，距入住日 15 天以上取消可全額退款，款項將於 7–14 個工作天退回原付款方式。", ok: "確定取消", cancel: "再想想",
    onOk: async () => { try { const r = await api.post(`/member/bookings/${b.no}/cancel`); ui.close(); ui.toast(r.data.message); nav("/member/bookings", { state: { tab: 2 } }); } catch (e) { ui.close(); ui.toast(errMsg(e)); } },
  });
  return (
    <div data-rv="up">
      <div className="mh2"><h2><Back to="/member/bookings" />訂位明細</h2><StB s={b.st} /></div>
      <div className="panel pgrid"><div className="cut" style={{ aspectRatio: "4/3" }}><Img n={b.img} alt="" /></div>
        <dl className="kv"><dt>訂單編號</dt><dd>{b.no}</dd><dt>營地</dt><dd><Link className="tlink" to={`/camp/${b.campId}`}>{b.campName}</Link></dd><dt>地址</dt><dd>{b.addr}</dd>
          <dt>入住</dt><dd>{slash(b.inD)} 15:00 後</dd><dt>退房</dt><dd>{slash(b.outD)} 11:00 前</dd><dt>帳型</dt><dd>{b.tents}</dd>
          <dt>加購</dt><dd>{b.actList?.length ? b.actList.map((a) => `${a.name} × ${a.qty}`).join("、") : "—"}</dd>
          <dt>付款</dt><dd>{b.pay}・<b style={{ fontWeight: 500, color: "var(--or)" }}>{fmt(b.total)}</b>{b.discount > 0 && <small style={{ color: "var(--ink3)" }}>（已折 {fmt(b.discount)}）</small>}
            {b.payTxn && <div className="paynote">綠界測試交易（未實際扣款）・交易編號 {b.payTxn.tradeNo}・{b.payTxn.paidAt}</div>}
            {b.st === "待付款" && <div className="paynote" style={{ color: "var(--or)" }}>尚未付款，請點「繼續付款」前往綠界測試付款頁</div>}</dd>
          <dt>聯絡人</dt><dd>{b.contact.name}・{b.contact.phone}</dd>{b.note && <><dt>備註</dt><dd>{b.note}</dd></>}</dl></div>
      {b.st !== "已取消" && b.st !== "待付款" && <div className="panel"><h3>入住流程</h3><Flow steps={["已付款", "入住", "退房交回收物", "點數入帳"]} done={done} />
        <p className="sub" style={{ fontSize: 13, marginTop: 16 }}>{b.st === "已付款" ? "退房時把回收物分類好交給營主，審核通過後點數會自動入帳。" : `回收審核：${b.recycle}${b.recycleItems ? `（${b.recycleItems}）` : ""}`}</p></div>}
      <div style={{ display: "flex", gap: 12, justifyContent: "flex-end", marginTop: 20, flexWrap: "wrap" }}>
        {b.canCancel && <button type="button" className="btn btn-o btn-sm" onClick={cancel}>取消訂位</button>}
        {b.canPay && <PayBtn kind="booking" no={b.no} />}
        {b.st === "已付款" && <button type="button" className="btn btn-l btn-sm" onClick={() => ui.toast("營主電話：0935-222-111（示範）")}>聯絡營主</button>}
        {b.canReview && <button type="button" className="btn btn-o btn-sm" onClick={() => ui.modal(<ReviewBox name={b.campName} url={`/member/bookings/${b.no}/review`} onDone={reload} />, "wide")}>寫評價</button>}
        {b.st !== "已付款" && b.st !== "待付款" && <button type="button" className="btn btn-p btn-sm" onClick={() => nav(`/camp/${b.campId}`)}><span>再訂一次</span></button>}
      </div>
    </div>
  );
}

export function Orders() {
  const [v, set] = useRecordQuery(0);
  const url = `/member/orders?paged=1&tab=${encodeURIComponent(v.tab)}&q=${encodeURIComponent(v.q)}&range=${v.range}&page=${v.page}`;
  const [d] = useData(url);
  const names = ["全部", "待付款", "待出貨", "已出貨", "已完成", "已取消"];
  const none = d && !d.counts[0] && !v.q && !v.range;
  return (
    <div data-rv="up"><div className="mh2"><h2>購買紀錄</h2></div>
      {none ? <div className="panel empty" style={{ padding: "50px 20px" }}><h3>還沒有購買紀錄</h3><p>去商城逛逛，也可以用點數兌換商品</p><Link className="btn btn-p btn-sm" style={{ marginTop: 16 }} to="/products"><span>去逛商品</span></Link></div> : <>
        <RecordBar v={v} set={set} tabs={names} counts={d && d.counts} ph="搜尋商品名稱或訂單編號" rangeLabel="訂購日" />
        {!d ? <Loading /> : !d.data.length ? (v.q || v.range ? <NoMatch set={set} /> : <div className="empty" style={{ padding: "40px 0" }}><p>沒有{names[Number(v.tab) || 0]}的訂單</p></div>)
          : <><div className="panel"><div style={{ overflowX: "auto" }}><table className="table tbl rsp"><thead><tr><th>訂單編號</th><th className="hm">日期</th><th>商品</th><th>金額</th><th>狀態</th><th></th></tr></thead><tbody>
            {d.data.map((o) => <tr key={o.no}><td>{o.no}</td><td className="hm">{o.d}</td><td>{o.items[0]?.name}{o.items.length > 1 ? ` 等 ${o.items.length} 件` : ""}</td><td>{o.total ? fmt(o.total) : ""}{o.pts ? `${o.total ? "＋" : ""}${o.pts} 點` : ""}</td><td><StB s={o.st} /></td><td><Link className="btn btn-l btn-xs" to={`/member/orders/${o.no}`}>明細</Link></td></tr>)}
          </tbody></table></div></div><RecordFoot d={d} v={v} set={set} /></>}
      </>}
    </div>
  );
}

export function OrderDetail() {
  const { no } = useParams();
  const ui = useUi();
  const add = useAddCart();
  const nav = useNavigate();
  const [o, reload] = useData(`/member/orders/${encodeURIComponent(no)}`);
  if (o === false) return <div className="panel empty"><h3>找不到這筆訂單</h3><Link className="tlink" to="/member/orders">回購買紀錄</Link></div>;
  if (!o) return <Loading />;
  const done = o.st === "待付款" ? 1 : o.st === "待出貨" ? 2 : o.st === "已出貨" ? 3 : 4;
  const canReview = ["已出貨", "已完成"].includes(o.st);
  const pending = o.items.filter((i) => !i.reviewed && i.price + i.pts >= 0);
  const again = async () => { const it = o.items[0]; if (await add({ id: it.pid, name: it.name }, { color: it.color, size: it.size })) nav("/p_orders/cart"); };
  return (
    <div data-rv="up">
      <div className="mh2"><h2><Back to="/member/orders" />購買明細</h2><StB s={o.st} /></div>
      <div className="panel"><div style={{ marginBottom: 24 }}><Flow steps={["訂單成立", "已付款", "已出貨", "已取貨"]} done={done} /></div>
        {o.items.map((i, k) => <div className="mini" key={k}><img src={pic(i.img)} alt="" /><div><b>{i.name}</b><small>{i.color}{i.size ? `・${i.size}` : ""} × {i.qty}</small></div><span>{i.pts ? `${i.pts} 點` : fmt(i.price * i.qty)}</span></div>)}
        <dl className="kv" style={{ marginTop: 18 }}><dt>訂單編號</dt><dd>{o.no}</dd><dt>訂購日期</dt><dd>{o.d}</dd><dt>付款方式</dt><dd>{o.pay}{o.payTxn && <div className="paynote">綠界測試交易（未實際扣款）・交易編號 {o.payTxn.tradeNo}・{o.payTxn.paidAt}</div>}{o.st === "待付款" && <div className="paynote" style={{ color: "var(--or)" }}>尚未付款，請點「繼續付款」前往綠界測試付款頁</div>}</dd><dt>取貨方式</dt><dd>{o.ship}・{o.address}</dd><dt>收件人</dt><dd>{o.receiver}・{o.phone}</dd>
          <dt>運費</dt><dd>{fmt(o.fare)}</dd>{o.discount > 0 && <><dt>優惠券</dt><dd>{o.coupon}・−{fmt(o.discount)}</dd></>}{o.pts > 0 && <><dt>使用點數</dt><dd>{o.pts} 點</dd></>}<dt>付款金額</dt><dd style={{ color: "var(--or)" }}>{fmt(o.total)}</dd></dl></div>
      <div style={{ display: "flex", gap: 12, justifyContent: "flex-end", marginTop: 20, flexWrap: "wrap" }}>
        {canReview && pending.map((i) => <button type="button" key={i.pid} className="btn btn-o btn-sm" onClick={() => ui.modal(<ReviewBox name={i.name} url={`/member/orders/${o.no}/review`} extra={{ pid: i.pid }} onDone={reload} />, "wide")}>評價「{i.name}」</button>)}
        {!canReview && o.st !== "待付款" && <span className="sub" style={{ fontSize: 13, alignSelf: "center" }}>商品寄出後就能評價</span>}
        {o.canPay && <PayBtn kind="order" no={o.no} />}
        <button type="button" className="btn btn-p btn-sm" onClick={again}><span>再買一次</span></button>
      </div>
    </div>
  );
}

export function Fav() {
  const [d] = useData("/member/favs");
  return (
    <div data-rv="up"><div className="mh2"><h2>我的最愛</h2></div>
      {!d ? <Loading /> : <Tabs tabs={[`營區（${d.camps.length}）`, `商品（${d.products.length}）`]}>{(t) => <FavList t={t} L={t === 0 ? d.camps : d.products} />}</Tabs>}
    </div>
  );
}

function FavList({ t, L }) {
  const [cur, pd, setP] = usePage(L, 9);
  if (!L.length) return <div className="empty" style={{ padding: "40px 0" }}><p>還沒有收藏的{t === 0 ? "營地" : "商品"}，點卡片上的愛心就能加入</p></div>;
  return <><div className="grid g3" style={{ gap: "30px 22px" }}>{t === 0 ? cur.map((c, i) => <CampCard key={c.id} c={c} i={i} />) : cur.map((p, i) => <ProdCard key={p.id} p={p} i={i} />)}</div><RecordFoot d={pd} set={setP} /></>;
}

export function Points() {
  const nav = useNavigate();
  const [d] = useData("/member/points");
  const [dash] = useData("/member/dashboard");
  if (!d) return <Loading />;
  // 近 6 個月得到的點數
  const months = [];
  const now = new Date(Date.now() + 8 * 3600e3);
  for (let i = 5; i >= 0; i--) { const t = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1)); months.push([`${t.getUTCFullYear()}/${String(t.getUTCMonth() + 1).padStart(2, "0")}`, `${t.getUTCMonth() + 1}月`]); }
  const vals = months.map(([k]) => d.log.filter((l) => l.v > 0 && l.d.startsWith(k)).reduce((s, l) => s + l.v, 0));
  const max = Math.max(10, ...vals);
  return (
    <div data-rv="up"><div className="mh2"><h2>我的點數</h2></div>
      <div className="ptsbig"><div><small style={{ letterSpacing: ".14em" }}>目前可用點數</small><br /><b data-count={d.points}>{d.points}</b> 點</div>
        <div className="bar"><span style={{ fontSize: 13 }}>累積獲得 {d.earned} 點・已使用 {d.used} 點</span><s><i style={{ width: `${Math.min(100, (d.points / Math.max(1, d.earned)) * 100)}%` }}></i></s><span style={{ fontSize: 12, opacity: 0.8 }}>{dash?.nextLevel ? `再消費 ${fmt(dash.nextLevel.need)} 升級「${dash.nextLevel.name}」・` : ""}點數有效期限：取得後 2 年</span></div>
        <button type="button" className="btn btn-o" style={{ color: "#fff", borderColor: "#fff" }} onClick={() => nav("/products?pts=1")}>去兌換</button></div>
      <PtsGuide />
      <div className="panel"><h3>近 6 個月獲得點數</h3><div className="chart">{months.map(([k, m], i) => <div key={k} className={i === 5 ? "hi" : ""}><b>{vals[i] ? "+" + vals[i] : ""}</b><s style={{ height: Math.max(2, (vals[i] / max) * 120) }}></s>{m}</div>)}</div></div>
      <PointLog log={d.log} />
    </div>
  );
}

/** 點數紀錄：全部／獲得／使用＋期間＋分頁 */
const PT_TABS = ["全部", "獲得", "使用"];
function PointLog({ log }) {
  const [tab, setTab] = useState(0);
  const [range, setRange] = useState("");
  const y = String(new Date().getFullYear());
  const since = (days) => { const t = new Date(Date.now() - days * 864e5); return `${t.getFullYear()}/${String(t.getMonth() + 1).padStart(2, "0")}/${String(t.getDate()).padStart(2, "0")}`; };
  const inR = (dd) => (range === "3m" ? dd >= since(91) : range === "6m" ? dd >= since(183) : range === "year" ? dd.startsWith(y) : range === "lastyear" ? dd.startsWith(String(+y - 1)) : true);
  const base = log.filter((l) => inR(l.d));
  const ok = (l, i) => (i === 1 ? l.v > 0 : i === 2 ? l.v < 0 : true);
  const L = base.filter((l) => ok(l, tab));
  const [cur, pd, setP] = usePage(L, 10, [tab, range]);
  return (
    <div className="panel"><div className="mh2" style={{ marginBottom: 12 }}><h3 style={{ margin: 0 }}>點數紀錄</h3>
      <label className="rec-r"><span className="visually-hidden">期間</span><select className="form-select sel" value={range} onChange={(e) => setRange(e.target.value)} aria-label="期間">{RANGES.map(([k, l]) => <option key={k} value={k}>{k ? `期間：${l}` : l}</option>)}</select></label></div>
      <div className="tabs2 rec-tabs" role="tablist">{PT_TABS.map((n, i) => <button type="button" role="tab" key={n} aria-selected={tab === i} className={tab === i ? "on" : ""} onClick={() => setTab(i)}>{n}<span className="rec-n">{base.filter((l) => ok(l, i)).length}</span></button>)}</div>
      {L.length ? <><div style={{ overflowX: "auto" }}><table className="table tbl"><thead><tr><th>日期</th><th>項目</th><th style={{ textAlign: "right" }}>點數</th></tr></thead><tbody>
        {cur.map((p, i) => <tr key={p.d + i}><td style={{ color: "var(--ink2)", whiteSpace: "nowrap" }}>{p.d}</td><td className="wrap">{p.t}</td><td style={{ textAlign: "right", color: p.v > 0 ? "var(--g3)" : "var(--or)" }}>{p.v > 0 ? "+" : ""}{p.v}</td></tr>)}
      </tbody></table></div><RecordFoot d={pd} set={setP} /></> : <div className="empty" style={{ padding: "30px 0" }}><p>這段期間沒有{tab === 1 ? "獲得" : tab === 2 ? "使用" : ""}點數的紀錄</p></div>}
    </div>
  );
}

/** 點數怎麼賺・怎麼用（數字跟後端一致：營主核發 5～30 點、評價 2 點、註冊 15 點、活動「參加贈 N 點」退房時發；商品標示所需點數，在購物車兌換） */
const PTS_EARN = [["recycle", "退房交回收物", "營主審核後核發", "5～30 點"], ["pen", "撰寫評價", "營地、商品評價每則", "2 點"], ["user", "新會員註冊", "加入會員時贈送", "15 點"], ["cal", "參加指定活動", "活動標示「參加贈○點」，退房時發", "依活動"]];
function PtsGuide() {
  const [prods, setProds] = useState(null);
  useEffect(() => { api.get("/productslist", { params: { pts: 1 } }).then((r) => setProds(r.data.data.slice(0, 4))).catch(() => setProds([])); }, []);
  return (
    <div className="panel ptsguide">
      <div className="pg-earn"><h3>點數怎麼賺</h3>
        <ul>{PTS_EARN.map(([ic, t, d, v]) => <li key={t}><span className="pg-ic"><Icon n={ic} w={20} /></span><span className="pg-t"><b>{t}</b><small>{d}</small></span><span className="pg-v">{/^\d/.test(v) ? "+" : ""}{v}</span></li>)}</ul></div>
      <div className="pg-use"><h3>點數怎麼用</h3>
        <p>商品頁標示「或 ○ 點兌換」的商品，加入購物車後按「使用」，就能用點數兌換其中 1 件。</p>
        {prods === null ? <div className="pg-prods sk" aria-hidden="true"><i /><i /><i /><i /></div> : prods.length > 0 && <div className="pg-prods">{prods.map((x) => (
          <Link key={x.id} to={`/products/${x.id}`} className="pg-prod"><span className="cut"><img src={pic(x.img)} alt="" loading="lazy" /></span><b>{x.name}</b><small>{x.pts} 點</small></Link>))}</div>}
        <Link className="tlink" to="/products?pts=1">看全部可兌換商品</Link></div>
    </div>
  );
}

export function Coupons() {
  const ui = useUi();
  const nav = useNavigate();
  const [list, reload] = useData("/member/coupons");
  const [code, setCode] = useState("");
  const claim = async (e) => {
    e.preventDefault();
    if (code.trim().length < 3) return ui.toast("請輸入優惠代碼（示範代碼：GREENCAMP、SHOP80）");
    try { const r = await api.post("/member/coupons", { code: code.trim() }); ui.toast(r.data.message); setCode(""); reload(); } catch (x) { ui.toast(errMsg(x)); }
  };
  return (
    <div data-rv="up">
      <div className="mh2 cpn"><h2>優惠券</h2><form className="promo" style={{ margin: 0 }} onSubmit={claim}><input className="form-control inp" placeholder="例如 GREENCAMP" style={{ width: 210 }} value={code} maxLength={30} onChange={(e) => setCode(e.target.value.toUpperCase())} aria-label="優惠代碼" /><button className="btn btn-p btn-sm" type="submit"><span>領取</span></button></form></div>
      {!list ? <Loading /> : <CouponList list={list} nav={nav} />}
    </div>
  );
}
const CP_TABS = ["可使用", "已使用", "已過期"];
const cpOk = (c, i) => (i === 0 ? !c.used && !c.expired : i === 1 ? c.used : !c.used && c.expired);
function CouponList({ list, nav }) {
  const [tab, setTab] = useState(0);
  const L = list.filter((c) => cpOk(c, tab));
  const [cur, pd, setP] = usePage(L, 10, [tab]);
  return (
    <>
      <div className="tabs2 rec-tabs" role="tablist">{CP_TABS.map((n, i) => <button type="button" role="tab" key={n} aria-selected={tab === i} className={tab === i ? "on" : ""} onClick={() => setTab(i)}>{n}<span className="rec-n">{list.filter((c) => cpOk(c, i)).length}</span></button>)}</div>
      {!L.length ? <div className="empty" style={{ padding: "40px 0" }}><p>{tab === 0 ? "目前沒有可使用的優惠券，可以在上方輸入代碼領取" : `沒有${CP_TABS[tab]}的優惠券`}</p></div> : <><div style={{ display: "grid", gap: 16 }}>{cur.map((c) => (
        <div className={"coupon" + (c.used || c.expired ? " used" : "")} key={c.code}>
          <div className="cv"><small>NT$</small><b>{c.off}</b><small>{c.min ? "滿 " + c.min : "無門檻"}</small></div>
          <div className="cb" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
            <div><h4>{c.name}</h4><p><span>代碼 {c.code}</span><i className="dot">・</i><span>適用：{c.use}</span></p><p><i className="lg">使用</i>期限至 {c.exp}</p></div>
            {c.used ? <span className="st-b done">已使用</span> : c.expired ? <span className="st-b off">已過期</span> : <button type="button" className="btn btn-o btn-sm" onClick={() => nav(c.use === "訂營" ? "/camplist" : "/products")}>去使用</button>}
          </div>
        </div>))}</div><RecordFoot d={pd} set={setP} /></>}
    </>
  );
}

export function Reviews() {
  const ui = useUi();
  const [d, reload] = useData("/member/reviews");
  if (!d) return <Loading />;
  const write = (x) => ui.modal(<ReviewBox name={x.name} url={x.kind === "camp" ? `/member/bookings/${x.no}/review` : `/member/orders/${x.no}/review`} extra={x.kind === "product" ? { pid: x.pid } : {}} onDone={reload} />, "wide");
  return (
    <div data-rv="up"><div className="mh2"><h2>我的評價</h2></div>
      <Tabs tabs={[`待評價（${d.pending.length}）`, `已評價（${d.done.length}）`]}>{(t) => <RevList t={t} d={d} write={write} />}</Tabs>
    </div>
  );
}
function RevList({ t, d, write }) {
  const [cur, pd, setP] = usePage(t === 0 ? d.pending : d.done, 10);
  return <>{t === 0
        ? (d.pending.length ? cur.map((x) => <div className="lrow" key={x.kind + x.no + (x.pid || "")}><div className="li cut"><Img n={x.img} alt="" /></div><div><h4>{x.name}</h4><p>{slash(x.d)} {x.kind === "camp" ? "退房" : "購買"}</p></div><button type="button" className="btn btn-p btn-sm" onClick={() => write(x)}><span>寫評價</span></button></div>)
          : <div className="empty" style={{ padding: "40px 0" }}><p>都評價完了，謝謝你！</p></div>)
        : (d.done.length ? cur.map((x, i) => <div className="lrow" key={i}><div className="li cut"><Img n={x.img} alt="" /></div><div><h4>{x.name}</h4><Stars n={x.s} noNum /><p style={{ marginTop: 4 }}>{x.t}</p></div><small style={{ color: "var(--ink3)" }}>{x.d}</small></div>)
          : <div className="empty" style={{ padding: "40px 0" }}><p>還沒有寫過評價</p></div>)}
    <RecordFoot d={pd} set={setP} /></>;
}

export function Profile() {
  const ui = useUi();
  const { refresh } = useAuth();
  const [me] = useData("/member");
  const [f, setF] = useState(null);
  const [pw, setPw] = useState({ oldPassword: "", password: "", repassword: "" });
  const [errs, setErrs] = useState({});
  const [notify, setNotify] = useState([true, true, false]);
  useEffect(() => { if (me) setF({ name: me.name, phone: me.phone || "", bday: me.bday || "", gender: me.gender || "", address: me.address || "" }); }, [me]);
  if (!f) return <Loading />;
  const set = (k) => (v) => { setF((x) => ({ ...x, [k]: v })); setErrs((e) => ({ ...e, [k]: "" })); };
  const save = async () => {
    const e = {};
    if (!f.name.trim()) e.name = "請輸入姓名";
    if (f.phone && !/^09\d{2}-?\d{3}-?\d{3}$/.test(f.phone.trim())) e.phone = "手機格式不正確";
    setErrs(e); if (Object.keys(e).length) return;
    try { const r = await api.put("/member/profile", { ...f, bday: f.bday || undefined }); ui.toast(r.data.message); refresh(); } catch (x) { ui.toast(errMsg(x)); }
  };
  const savePw = async () => {
    if (pw.password.length < 8 || !/[A-Za-z]/.test(pw.password) || !/\d/.test(pw.password)) return ui.toast("新密碼至少 8 碼，需包含英文與數字");
    if (pw.password !== pw.repassword) return ui.toast("兩次輸入的新密碼不相同");
    try { const r = await api.put("/member/password", pw); ui.toast(r.data.message); setPw({ oldPassword: "", password: "", repassword: "" }); } catch (x) { ui.toast(errMsg(x)); }
  };
  return (
    <div data-rv="up"><div className="mh2"><h2>會員資料</h2></div>
      <div className="panel"><h3>基本資料</h3>
        <div style={{ display: "flex", gap: 20, alignItems: "center", marginBottom: 24 }}><span className="ava" style={{ width: 72, height: 72, fontSize: 24, background: "var(--dg)" }}>{f.name.slice(-1) || "森"}</span><span className="sub" style={{ fontSize: 13 }}>帳號：{me.user_name}{me.provider ? `（${me.provider} 登入）` : ""}</span></div>
        <div className="f2"><Field label="姓名" value={f.name} onChange={set("name")} err={errs.name} maxLength={30} autoComplete="name" /><Field label="生日" type="date" value={f.bday} onChange={set("bday")} />
          <Field label="手機" type="tel" ph="09xx-xxx-xxx" value={f.phone} onChange={set("phone")} err={errs.phone} autoComplete="tel" /><Sel label="性別" value={f.gender} onChange={set("gender")} options={[{ v: "", t: "不提供" }, { v: "女", t: "女" }, { v: "男", t: "男" }, { v: "其他", t: "其他" }]} /></div>
        <Field label="地址" value={f.address} onChange={set("address")} maxLength={200} autoComplete="street-address" />
        <div style={{ textAlign: "right" }}><button type="button" className="btn btn-p btn-sm" onClick={save}><span>儲存變更</span></button></div></div>
      <div className="panel"><h3>修改密碼</h3><div className="f3">
        <Field label="目前密碼" type="password" ph="請輸入目前密碼" value={pw.oldPassword} onChange={(v) => setPw((x) => ({ ...x, oldPassword: v }))} autoComplete="current-password" />
        <Field label="新密碼" type="password" ph="至少 8 碼，含英文與數字" value={pw.password} onChange={(v) => setPw((x) => ({ ...x, password: v }))} autoComplete="new-password" />
        <Field label="確認新密碼" type="password" ph="再輸入一次" value={pw.repassword} onChange={(v) => setPw((x) => ({ ...x, repassword: v }))} autoComplete="new-password" /></div>
        <div style={{ textAlign: "right" }}><button type="button" className="btn btn-l btn-sm" onClick={savePw}>更新密碼</button></div></div>
      <div className="panel"><h3>通知設定</h3>{["訂位提醒與入住通知", "點數入帳通知", "優惠活動電子報"].map((t, i) => (
        <div key={t} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 0", borderBottom: "1px solid #F0ECE4", fontSize: 14.5 }}><span>{t}</span><Switch label={t} on={notify[i]} onChange={(v) => { setNotify((n) => n.map((x, k) => (k === i ? v : x))); ui.toast(v ? `已開啟「${t}」` : `已關閉「${t}」`); }} /></div>))}
        <p className="sub" style={{ fontSize: 12, marginTop: 10 }}>示範網站不會寄出任何通知。</p></div>
    </div>
  );
}
