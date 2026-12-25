// 購物車流程（原本 ShoppingCart.js → PaymentForGoods.js → ShipmentConvenienceStore／ShipmentCreditCard → OrderSuccess.js）
// 原本購物車存在 localStorage，現在存在會員帳號底下（cart 資料表），訪客沒有購物車
import { useCallback, useEffect, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import api, { errMsg } from "../utils/api";
import { fmt, pic } from "../utils/format";
import { useAuth } from "../context/AuthContext";
import { useUi } from "../context/UiContext";
import PayForm from "../components/PayForm";
import { readPending, savePending, startEcpay } from "../utils/ecpay";
import { Ck, Field, Img, Loading, PTitle, Qty, Sel, Split, Steps, Heart } from "../components/ui";
import { Icon } from "../components/Icons";
import { useFav } from "../components/Cards";

const CSTEPS = ["購物車", "付款資訊", "運送資訊"];
const CartTitle = ({ on, extra }) => <><div className="wrap"><PTitle t="您的訂購資訊" /><Steps list={CSTEPS} on={on} />{extra}</div><hr className="hr" /></>;

/** 結帳暫存（這個分頁內）：優惠券、付款方式、運送資料 */
function useCheckout() {
  const read = () => { try { return JSON.parse(sessionStorage.getItem("camp5-checkout") || "{}"); } catch { return {}; } };
  const [s, setS] = useState(() => ({ coupon: "", pay: "信用卡", ship: "7-11 取貨", ...read() }));
  const update = (patch) => setS((x) => { const n = { ...x, ...patch }; try { sessionStorage.setItem("camp5-checkout", JSON.stringify(n)); } catch { /* 存不了就算了 */ } return n; });
  return [s, update];
}

function useCart(coupon) {
  const { refreshCart } = useAuth();
  const [cart, setCart] = useState(null);
  const load = useCallback(() => api.get("/cart", { params: coupon ? { coupon } : {} }).then((r) => { setCart(r.data); refreshCart(r.data); }).catch(() => setCart({ items: [], sum: 0, red: 0, pts: 0, myPoints: 0, off: 0, ship: 0, total: 0 })), [coupon, refreshCart]);
  useEffect(() => { load(); }, [load]);
  return [cart, setCart, load];
}

function CartSum({ k }) {
  return (
    <div className="lines">
      <div><span>商品總額</span><span>{fmt(k.sum)}</span></div>
      <div><span>運費</span><span>{k.ship ? fmt(k.ship) : <>NT$0　<s style={{ color: "var(--ink3)" }}>NT$80</s></>}</span></div>
      {k.off > 0 && <div className="minus"><span>優惠券 {k.coupon}</span><span>−{fmt(k.off)}</span></div>}
      {k.red > 0 && <div className="minus"><span>集點兌換（{k.pts} 點）</span><span>−{fmt(k.red)}</span></div>}
      <div className="tot"><span>訂單總額</span><b>{fmt(k.total)}</b></div>
    </div>
  );
}

function CartFav({ pid, init }) {
  const fav = useFav("product", pid, init);
  return <Heart on={fav.on} onClick={fav.toggle} />;
}

export default function ShoppingCart() {
  const nav = useNavigate();
  const ui = useUi();
  const { member, refreshCart } = useAuth();
  const [co, setCo] = useCheckout();
  const [code, setCode] = useState(co.coupon);
  const [cart, setCart] = useCart(co.coupon);
  const [coupons, setCoupons] = useState([]);
  useEffect(() => { api.get("/member/coupons").then((r) => setCoupons(r.data.filter((x) => !x.used && !x.expired && x.use !== "訂營"))).catch(() => {}); }, []);
  if (!member) return <Navigate to="/login" replace state={{ from: "/p_orders/cart" }} />;
  if (!cart) return <><CartTitle on={0} /><Loading /></>;

  const q = co.coupon ? `?coupon=${encodeURIComponent(co.coupon)}` : "";
  const patch = async (it, body) => {
    try { const r = await api.patch(`/cart/${it.id}${q}`, body); setCart(r.data); refreshCart(r.data); }
    catch (e) { ui.toast(errMsg(e)); }
  };
  const remove = (it) => ui.confirm({
    title: "移除商品？", text: `要把「${it.name}」從購物車移除嗎？也可以先加入我的最愛。`, ok: "移除",
    onOk: async () => { const r = await api.delete(`/cart/${it.id}`); ui.close(); ui.toast("已移除商品"); refreshCart(r.data); const k = await api.get("/cart" + q); setCart(k.data); },
  });
  const clear = () => ui.confirm({
    title: "清空購物車？", text: `購物車內的 ${cart.items.length} 項商品都會被移除。`, ok: "清空",
    onOk: async () => { const r = await api.delete("/cart"); setCart(r.data); refreshCart(r.data); ui.close(); },
  });
  const applyCoupon = (v) => { const s = String(v ?? code).trim().toUpperCase().slice(0, 30); setCode(s); setCo({ coupon: s }); };

  if (!cart.items.length) return (
    <><CartTitle on={0} />
      <div className="wrap empty">
        <svg viewBox="0 0 120 120" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M20 30h12l10 46h50l10-34H38" /><circle cx="50" cy="90" r="6" /><circle cx="84" cy="90" r="6" /><path d="M60 20l6 8 8-12" stroke="#C15F2E" /></svg>
        <Split as="h3">購物車是空的</Split><p>去看看有哪些環保好物，也可以用點數兌換喔！</p>
        <div style={{ display: "flex", gap: 14, justifyContent: "center", marginTop: 28 }}><button type="button" className="btn btn-p" onClick={() => nav("/products")}><span>去逛商品</span></button><button type="button" className="btn btn-o" onClick={() => nav("/camplist")}>找營地</button></div>
      </div></>);

  let left = cart.myPoints - cart.pts;
  return (
    <>
      <CartTitle on={0} extra={<div style={{ textAlign: "right", margin: "-16px 0 10px" }}><button type="button" className="btn btn-l btn-xs" onClick={clear}>清空購物車</button></div>} />
      <div className="wrap">{cart.items.map((it, i) => {
        const can = it.redeem || (it.pts > 0 && left >= it.pts);
        return (
          <div data-rv="up" style={{ "--d": `${i * 0.08}s` }} key={it.id}>
            <div className="citem">
              <div className="ci"><div className="cut">{it.old > it.price && <span className="ribbon">優惠</span>}<Img n={it.img} alt={it.name} /></div></div>
              <div><Link className="cn" to={`/products/${it.pid}`}>{it.name}</Link><p className="cs">SKU：ECO-{String(it.pid).padStart(3, "0")}</p><p className="cs">Color：{it.color}{it.size ? `・${it.size}` : ""}</p></div>
              <div className="q2"><Qty min={1} max={Math.min(9, it.stock || 9)} value={it.qty} onChange={(n) => patch(it, { qty: n })} /></div>
              <p className="cp">{it.redeem ? <>NT$ {(it.price * (it.qty - 1)).toLocaleString()}<br /><s style={{ color: "var(--ink3)", fontSize: 14 }}>NT${(it.price * it.qty).toLocaleString()}</s></> : `NT$ ${(it.price * it.qty).toLocaleString()}`}</p>
              <div className="ops"><button type="button" className="btn btn-o btn-xs" onClick={() => remove(it)}>移除</button><CartFav pid={it.pid} init={it.isFav} /></div>
            </div>
            <div className="cred">{it.redeem
              ? <>您使用 {it.pts} 點兌換其中 1 件 <button type="button" className="btn btn-o btn-xs" onClick={() => patch(it, { redeem: false })}>取消</button></>
              : !it.pts ? "此商品不適用點數兌換"
                : can ? <>使用 {it.pts} 點兌換 1 件嗎？ <button type="button" className="btn btn-p btn-xs" onClick={() => patch(it, { redeem: true })}><span>使用</span></button></>
                  : `您的剩餘點數 ${left} 點，不足兌換（需 ${it.pts} 點）`}</div>
          </div>
        );
      })}</div>
      <div className="wrap"><div className="sum2">
        <div>
          <p style={{ fontSize: 17, letterSpacing: ".14em" }}>有優惠券嗎？</p>
          <form className="promo" onSubmit={(e) => { e.preventDefault(); applyCoupon(); }}><input className="form-control inp" value={code} maxLength={30} placeholder="輸入優惠碼" onChange={(e) => setCode(e.target.value)} aria-label="優惠碼" /><button className="btn btn-o btn-sm" type="submit">套用</button></form>
          {coupons.length > 0 && <div className="chips2" style={{ marginTop: 10 }}>{coupons.map((cp) => <button type="button" key={cp.code} className={co.coupon === cp.code ? "on" : ""} onClick={() => applyCoupon(co.coupon === cp.code ? "" : cp.code)}>{cp.code}・折 {cp.off}{cp.min ? `（滿 ${cp.min}）` : ""}</button>)}</div>}
          {co.coupon && (cart.coupon ? <div className="okbox"><Icon n="check" w={14} /> 已套用優惠券 {cart.coupon}，折 {fmt(cart.off)}</div> : <p className="formerr" style={{ marginTop: 10 }}>{cart.couponMsg || "優惠券無法使用"}</p>)}
          <p style={{ marginTop: 14 }}><Link className="tlink" to="/member/coupons">查看我的優惠券</Link></p>
        </div>
        <div>
          <div id="csum"><CartSum k={cart} /></div>
          <div style={{ display: "grid", gap: 12, marginTop: 24 }}><button type="button" className="btn btn-p" onClick={() => { if (co.coupon && !cart.coupon) setCo({ coupon: "" }); nav("/p_orders/payment"); }}><span>結帳</span></button><button type="button" className="btn btn-o" onClick={() => nav("/products")}>繼續購物</button></div>
          <div id="cpts" style={{ marginTop: 30 }}><div className="lines" style={{ fontSize: 15 }}><div><span>您的本次使用集點：</span><span>{cart.pts} 點</span></div><div><span>您的剩餘集點：</span><span>{cart.myPoints - cart.pts} 點</span></div></div></div>
        </div>
      </div></div>
    </>
  );
}

export function PaymentForGoods() {
  const nav = useNavigate();
  const { member } = useAuth();
  const [co, setCo] = useCheckout();
  const [cart] = useCart(co.coupon);
  if (!member) return <Navigate to="/login" replace />;
  if (cart && !cart.items.length) return <Navigate to="/p_orders/cart" replace />;
  return (
    <>
      <CartTitle on={1} />
      <div className="wrap paybox"><h2 className="otitle">付款資訊</h2><div data-rv="up">{cart ? <PayForm value={co.pay} onChange={(pay) => setCo({ pay })} total={cart.total} /> : <Loading h={200} />}</div></div>
      <hr className="hr" style={{ marginTop: 30 }} />
      <div className="wrap" style={{ maxWidth: 420, display: "grid", gap: 12, padding: "30px 0 10px" }}>
        <button type="button" className="btn btn-p" onClick={() => nav("/p_orders/shipment")}><span>下一步：運送資訊</span></button>
        <button type="button" className="btn btn-o" onClick={() => nav("/p_orders/cart")}>返回購物車</button>
      </div>
    </>
  );
}

const STORES = { "7-ELEVEN": ["台中港門市（西屯區台灣大道三段 120 號）", "福科門市（西屯區福科路 55 號）", "逢甲門市（西屯區文華路 100 號）"], "全家便利商店": ["台中福星店（西屯區福星路 300 號）", "逢甲福壽店（西屯區福壽街 12 號）"] };

export function Shipment() {
  const nav = useNavigate();
  const ui = useUi();
  const { member, refreshCart } = useAuth();
  const [co, setCo] = useCheckout();
  const [cart] = useCart(co.coupon);
  const [me, setMe] = useState(null);
  const [same, setSame] = useState(true);
  const [f, setF] = useState({ receiver: "", phone: "", brand: "7-ELEVEN", store: STORES["7-ELEVEN"][0], address: "", inv: "會員載具", carrier: "" });
  const [errs, setErrs] = useState({});
  const [busy, setBusy] = useState(false);
  useEffect(() => { api.get("/member").then((r) => setMe(r.data)).catch(() => {}); }, []);
  useEffect(() => { if (same && me) setF((x) => ({ ...x, receiver: me.name, phone: me.phone, address: x.address || me.address })); }, [same, me]);
  // 從綠界付款頁按「上一頁」回來時，瀏覽器可能直接顯示舊畫面：改到付款結果頁，避免重複下單
  useEffect(() => {
    const h = (e) => { const pd = readPending(); if (e.persisted && pd) nav(`/pay/result?kind=${pd.kind}&no=${pd.no}`, { replace: true }); };
    window.addEventListener("pageshow", h);
    return () => window.removeEventListener("pageshow", h);
  }, [nav]);
  if (!member) return <Navigate to="/login" replace />;
  if (cart && !cart.items.length) return <Navigate to="/p_orders/cart" replace />;
  const set = (k) => (v) => { setF((x) => ({ ...x, [k]: v })); setErrs((e) => ({ ...e, [k]: "" })); };
  const store = co.ship === "7-11 取貨";

  const place = async () => {
    const e = {};
    if (!f.receiver.trim()) e.receiver = "請輸入收件人";
    if (!/^09\d{2}-?\d{3}-?\d{3}$/.test(f.phone.trim())) e.phone = "請輸入手機，例如 0912-345-678";
    if (!store && f.address.trim().length < 5) e.address = "請輸入完整地址";
    if (f.inv === "手機條碼" && !/^\/[0-9A-Z.+-]{7}$/.test(f.carrier.trim().toUpperCase())) e.carrier = "手機條碼為 / 開頭共 8 碼";
    setErrs(e);
    if (Object.keys(e).length) return;
    if (co.pay === "信用卡") {
      ui.confirm({
        title: "前往綠界測試付款頁", ok: "前往付款", cancel: "再想想",
        text: "請在綠界頁選「信用卡」，並填入付款資訊上的測試卡。這是測試環境，不會扣款；付款完成後會自動回到本站。",
        onOk: () => { ui.close(); submit(); },
      });
    } else submit();
  };
  const submit = async () => {
    setBusy(true);
    try {
      const r = await api.post("/orders", { ship: co.ship, pay: co.pay, receiver: f.receiver.trim(), phone: f.phone.trim(), address: store ? `${f.brand} ${f.store}` : f.address.trim(), coupon: co.coupon || undefined });
      const last = { ...r.data, pay: co.pay, shipText: store ? `${f.brand} ${f.store.split("（")[0]}` : "宅配到府" };
      sessionStorage.setItem("camp5-lastorder", JSON.stringify(last));
      setCo({ coupon: "" });
      refreshCart();
      if (!r.data.needPay) { nav("/p_orders/success", { replace: true }); return; }
      // 信用卡：訂單已成立（待付款），前往綠界測試付款頁
      savePending({ kind: "order", no: r.data.no, last });
      try { await startEcpay("order", r.data.no); } catch (e) { ui.toast(errMsg(e, "無法前往付款頁，可以到購買明細再付款一次")); nav(`/member/orders/${r.data.no}`, { replace: true }); }
    } catch (er) { ui.toast(errMsg(er)); setBusy(false); }
  };

  return (
    <>
      <CartTitle on={2} />
      <div className="wrap" style={{ maxWidth: 720 }}>
        <h2 className="otitle">運送資訊</h2>
        <div data-rv="up">
          <div className="pm" role="radiogroup">
            {[["7-11 取貨", "超商取貨", "7-11・全家，滿 NT$1,000 免運"], ["宅配", "宅配到府", "2–3 個工作天，滿 NT$1,000 免運"]].map(([v, t, d]) => (
              <button type="button" key={v} role="radio" aria-checked={co.ship === v} className={co.ship === v ? "on" : ""} onClick={() => setCo({ ship: v })}><span className={"ck rd" + (co.ship === v ? " on" : "")}><i></i></span><span><b>{t}</b><small>{d}</small></span></button>
            ))}
          </div>
          {store
            ? <div className="f2"><Sel label="超商" value={f.brand} onChange={(v) => setF((x) => ({ ...x, brand: v, store: STORES[v][0] }))} options={Object.keys(STORES)} /><Sel label="門市" value={f.store} onChange={set("store")} options={STORES[f.brand]} /></div>
            : <Field label="收件地址" ph="縣市、區、路名、段、巷、弄、號、樓" value={f.address} onChange={set("address")} err={errs.address} maxLength={200} autoComplete="street-address" />}
          <Ck on={same} onChange={setSame}>收件人同會員資料</Ck><div style={{ height: 18 }}></div>
          <div className="f2"><Field label="收件人姓名" ph="請輸入姓名" value={f.receiver} onChange={set("receiver")} err={errs.receiver} maxLength={30} autoComplete="name" /><Field label="收件人手機" type="tel" ph="09xx-xxx-xxx" value={f.phone} onChange={set("phone")} err={errs.phone} autoComplete="tel" /></div>
          <div className="fld"><span style={{ display: "block", fontSize: 13, color: "var(--ink2)", letterSpacing: ".1em", marginBottom: 8 }}>電子發票</span>
            <div className="sz">{["會員載具", "手機條碼", "捐贈發票"].map((t) => <button type="button" key={t} className={f.inv === t ? "on" : ""} onClick={() => set("inv")(t)}>{t}</button>)}</div>
            {f.inv === "手機條碼" && <Field label="手機條碼" ph="/ABC1234" value={f.carrier} onChange={(v) => set("carrier")(v.toUpperCase().slice(0, 8))} err={errs.carrier} />}
            {f.inv === "捐贈發票" && <Sel label="捐贈單位" value={f.carrier || "財團法人台灣環境資訊協會"} onChange={set("carrier")} options={["財團法人台灣環境資訊協會", "荒野保護協會"]} />}
          </div>
        </div>
        <div className="panel" style={{ marginTop: 20 }}>{cart ? <CartSum k={cart} /> : <Loading h={120} />}</div>
      </div>
      <hr className="hr" style={{ marginTop: 30 }} />
      <div className="wrap" style={{ maxWidth: 420, display: "grid", gap: 12, padding: "30px 0 10px" }}>
        <button type="button" className="btn btn-p" disabled={!cart || busy} onClick={place}><span>{busy ? "處理中…" : "確認下單"}</span></button>
        <button type="button" className="btn btn-o" onClick={() => nav("/p_orders/payment")}>返回上一步</button>
      </div>
    </>
  );
}

export function OrderSuccess() {
  const nav = useNavigate();
  const { points } = useAuth();
  let o = null;
  try { o = JSON.parse(sessionStorage.getItem("camp5-lastorder") || "null"); } catch { o = null; }
  if (!o) return <Navigate to="/member/orders" replace />;
  return (
    <div className="wrap okpage">
      <Icon n="okc" /><Split>訂購完成</Split>
      <p className="no">訂單編號 {o.no}・預計 2–3 個工作天送達</p>
      <div className="receipt" data-rv="up">
        {o.items.map((it, i) => <div className="mini" key={i}><img src={pic(it.img)} alt="" /><div><b>{it.name}</b><small>{it.color}{it.size ? `・${it.size}` : ""} × {it.qty}</small></div><span>{it.redeem ? `${it.pts} 點${it.qty > 1 ? "＋" + fmt(it.price * (it.qty - 1)) : ""}` : fmt(it.price * it.qty)}</span></div>)}
        <dl className="kv" style={{ marginTop: 16 }}><dt>付款方式</dt><dd>{o.pay}{o.payTxn && <div className="paynote">付款成功（綠界測試交易，未實際扣款）・交易編號 {o.payTxn.tradeNo}</div>}</dd><dt>取貨方式</dt><dd>{o.shipText}</dd><dt>使用點數</dt><dd>{o.pts} 點（剩餘 {points ?? "—"} 點）</dd><dt>付款金額</dt><dd style={{ color: "var(--or)" }}>{fmt(o.total)}</dd></dl>
      </div>
      <div style={{ display: "flex", gap: 14, justifyContent: "center", marginTop: 34, flexWrap: "wrap" }} data-rv="up"><button type="button" className="btn btn-p" onClick={() => nav(`/member/orders/${o.no}`)}><span>查看購買紀錄</span></button><button type="button" className="btn btn-o" onClick={() => nav("/products")}>繼續購物</button></div>
    </div>
  );
}
