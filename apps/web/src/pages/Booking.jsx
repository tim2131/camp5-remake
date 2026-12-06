// 訂房流程（原本 Booking.js → BookingInfo.js → BookingPay.js → BookingSuccess.js，共用 BookingTitle、BookingSum）
import { useEffect, useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import api, { errMsg } from "../utils/api";
import { fmt, slash } from "../utils/format";
import { useAuth } from "../context/AuthContext";
import { useUi } from "../context/UiContext";
import { useBooking } from "../context/BookingContext";
import Calendar from "../components/Calendar";
import PayForm from "../components/PayForm";
import { readPending, savePending, startEcpay } from "../utils/ecpay";
import { Ck, Field, Img, Loading, PTitle, Qty, Split, Stars, Steps, Area } from "../components/ui";
import { Icon } from "../components/Icons";
import { useQuote } from "./CampDetail";

const BSTEPS = ["訂房資訊", "您的資料", "付款資訊"];
const BookingTitle = ({ on }) => <><div className="wrap"><PTitle t="您的訂房資訊" /><Steps list={BSTEPS} on={on} /></div><hr className="hr" /></>;

export function BookingSum({ q }) {
  if (!q) return <div className="lines"><div className="tot"><span>訂單總額</span><b>—</b></div></div>;
  return (
    <div className="lines">
      {q.lines.map(([t, v]) => <div key={t}><span>{t}</span><span>{fmt(v)}</span></div>)}
      {q.disc > 0 && <div className="minus"><span>營地優惠折扣</span><span>−{fmt(q.disc)}</span></div>}
      {q.off > 0 && <div className="minus"><span>優惠券 {q.coupon}</span><span>−{fmt(q.off)}</span></div>}
      <div className="tot"><span>訂單總額</span><b>{fmt(q.total)}</b></div>
    </div>
  );
}

function useCamp(campId) {
  const [c, setC] = useState(null);
  useEffect(() => { if (campId) api.get(`/camp/${campId}`).then((r) => setC(r.data)).catch(() => setC(false)); }, [campId]);
  return c;
}

/** 步驟 1：訂房資訊（日期、帳型、加購、優惠券） */
export default function Booking() {
  const { campId } = useParams();
  const nav = useNavigate();
  const { member } = useAuth();
  const { book, update } = useBooking();
  const c = useCamp(campId);
  const { q, err } = useQuote(Number(campId), book);
  const [code, setCode] = useState(book.coupon);
  const [coupons, setCoupons] = useState([]);
  useEffect(() => { api.get("/member/coupons").then((r) => setCoupons(r.data.filter((x) => !x.used && !x.expired && x.use !== "商城"))).catch(() => {}); }, []);

  if (!member) return <Navigate to="/login" replace state={{ from: `/booking/${campId}` }} />;
  if (book.campId !== Number(campId)) return <Navigate to={`/camp/${campId}`} replace />;
  if (c === false) return <Navigate to="/camplist" replace />;
  if (!c) return <><BookingTitle on={0} /><Loading /></>;

  const tents = c.tents.filter((t) => book.tents[t.id]);
  const acts = c.acts.filter((a) => !a.eco && a.price > 0);
  const applyCoupon = (v) => { const s = String(v ?? code).trim().toUpperCase().slice(0, 30); setCode(s); update({ coupon: s }); };

  return (
    <>
      <BookingTitle on={0} />
      <div className="wrap">
        <div className="banner-img cut" data-rv="wipe"><Img n="BookingBanner" eager /></div>
        <h2 className="otitle">訂房資訊</h2>
        <div className="cinfo" style={{ marginTop: 0 }}>
          <dl className="kv" data-rv="l"><dt>訂購營地：</dt><dd>{c.name}　<Stars n={c.stars} /></dd><dt>詳細地址：</dt><dd>{c.addr}</dd>
            <dt>訂房須知：</dt><dd style={{ fontSize: 14, color: "var(--ink2)", lineHeight: 1.9 }}>※ 住宿日前 3 日內不得延期（除人力不可抗拒因素外），延期訂金保留 3 個月（僅限延期一次）。<br />※ 當日不接受退房，如欲更改帳型、人數、延期請於一週前通知。旅客於住宿日前 1 天取消，訂房扣訂金總金額 80%。</dd></dl>
          <div data-rv="r"><Calendar campId={c.id} start={book.start} end={book.end} onPick={(start, end) => update({ start, end })} /></div>
        </div>
        <div style={{ marginTop: 40 }}>{tents.map((t) => (
          <div className="trow" data-rv="up" key={t.id}><div className="ti cut"><Img n={t.img} alt={t.name} /></div><div className="tn"><span className="tg">{t.type}</span>{t.name}</div>
            <div className="tp">假日定價：{fmt(t.holiday)}／帳<br />平日定價：{fmt(t.weekday)}／帳<br />最大入住人數：{t.cap}</div>
            <div className="tq"><Qty min={1} max={Math.min(t.qty, 5)} value={book.tents[t.id]} onChange={(n) => update((b) => ({ tents: { ...b.tents, [t.id]: n } }))} /></div></div>))}
        </div>
        {tents.length === 0 && <p className="formerr">還沒有選帳型，<Link className="tlink" to={`/camp/${c.id}`}>回營地頁選擇</Link></p>}
        {acts.length > 0 && <><h2 className="otitle" style={{ marginTop: 56 }}>加購活動</h2>
          {acts.map((a) => (
            <div className="trow tact" data-rv="up" key={a.id}><div className="ti"><Img n={a.img} alt={a.name} /></div>
              <div><div className="tn" style={{ fontSize: 17 }}>{a.name}<span className="sub" style={{ fontSize: 13, letterSpacing: ".04em" }}>{fmt(a.price)}／{a.unit}</span></div><p className="tp" style={{ marginTop: 6 }}>{a.desc}</p></div>
              <div className="tq"><Qty min={0} max={6} unit=" 人" value={book.acts[a.id] || 0} onChange={(n) => update((b) => ({ acts: { ...b.acts, [a.id]: n } }))} /></div></div>))}</>}
      </div>
      <hr className="hr" style={{ marginTop: 40 }} />
      <div className="wrap"><div className="sum2">
        <div>
          <p style={{ fontSize: 17, letterSpacing: ".14em" }}>有優惠券嗎？</p>
          <form className="promo" onSubmit={(e) => { e.preventDefault(); applyCoupon(); }}>
            <input className="inp" value={code} maxLength={30} placeholder="輸入優惠碼" onChange={(e) => setCode(e.target.value)} aria-label="優惠碼" />
            <button className="btn btn-o btn-sm" type="submit">套用</button>
          </form>
          {coupons.length > 0 && <div className="chips2" style={{ marginTop: 10 }}>{coupons.map((cp) => <button type="button" key={cp.code} className={book.coupon === cp.code ? "on" : ""} onClick={() => applyCoupon(book.coupon === cp.code ? "" : cp.code)}>{cp.code}・折 {cp.off}{cp.min ? `（滿 ${cp.min}）` : ""}</button>)}</div>}
          {q && book.coupon && (q.coupon
            ? <div className="okbox"><Icon n="check" w={14} /> 已套用優惠券 {q.coupon}，折 {fmt(q.off)}</div>
            : <p className="formerr" style={{ marginTop: 10 }}>{q.couponMsg || "優惠券無法使用"}</p>)}
          <p className="sub" style={{ marginTop: 22, fontSize: 13 }}>入住並完成回收審核，預計可獲得 <b style={{ color: "var(--dg)" }}>5～30 點</b> 森活點數</p>
        </div>
        <div>
          <div id="bsum"><BookingSum q={q} /></div>
          {err && <p className="formerr" style={{ marginTop: 12 }}>{err}</p>}
          <div style={{ display: "grid", gap: 12, marginTop: 26 }}>
            <button type="button" className="btn btn-p" disabled={!q} onClick={() => nav("/orders/booking_info")}><span>下一步：填寫資料</span></button>
            <button type="button" className="btn btn-o" onClick={() => nav(`/camp/${c.id}`)}>返回營地</button>
          </div>
        </div>
      </div></div>
    </>
  );
}

/** 步驟 2：您的資料 */
export function BookingInfo() {
  const nav = useNavigate();
  const { member } = useAuth();
  const { book, update } = useBooking();
  const [me, setMe] = useState(null);
  const [same, setSame] = useState(true);
  const [f, setF] = useState(book.contact || { name: "", phone: "", email: "", people: "", note: "" });
  const [errs, setErrs] = useState({});
  useEffect(() => { api.get("/member").then((r) => setMe(r.data)).catch(() => {}); }, []);
  useEffect(() => { if (same && me) setF((x) => ({ ...x, name: me.name, phone: me.phone, email: me.user_name })); }, [same, me]);
  if (!member) return <Navigate to="/login" replace />;
  if (!book.campId || !Object.values(book.tents).some(Boolean)) return <Navigate to="/camplist" replace />;
  const set = (k) => (v) => { setF((x) => ({ ...x, [k]: v })); setErrs((e) => ({ ...e, [k]: "" })); };
  const next = () => {
    const e = {};
    if (!f.name.trim()) e.name = "請輸入姓名";
    if (!/^09\d{2}-?\d{3}-?\d{3}$/.test(f.phone.trim())) e.phone = "請輸入手機，例如 0912-345-678";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) e.email = "Email 格式不正確";
    setErrs(e);
    if (Object.keys(e).length) return;
    update({ contact: f });
    nav("/orders/prepay");
  };
  return (
    <>
      <BookingTitle on={1} />
      <div className="wrap" style={{ maxWidth: 720 }}>
        <h2 className="otitle">您的資料</h2>
        <div data-rv="up">
          <Ck on={same} onChange={setSame}>同會員資料</Ck><div style={{ height: 18 }}></div>
          <Field label="您的姓名" ph="請輸入姓名" value={f.name} onChange={set("name")} err={errs.name} maxLength={30} autoComplete="name" />
          <div className="f2"><Field label="您的電子信箱" type="email" ph="請輸入 email" value={f.email} onChange={set("email")} err={errs.email} autoComplete="email" />
            <Field label="您的手機" type="tel" ph="09xx-xxx-xxx" value={f.phone} onChange={set("phone")} err={errs.phone} autoComplete="tel" /></div>
          <Field label="入住人數（選填）" ph="例如：大人 2、小孩 1" value={f.people} onChange={set("people")} maxLength={30} />
          <Area label="備註給營主（選填）" ph="例如：會帶一隻中型犬、預計 15:00 抵達" value={f.note} onChange={set("note")} maxLength={300} />
        </div>
      </div>
      <hr className="hr" />
      <div className="wrap" style={{ maxWidth: 420, display: "grid", gap: 12, padding: "30px 0 10px" }}>
        <button type="button" className="btn btn-p" onClick={next}><span>下一步：付款資訊</span></button>
        <button type="button" className="btn btn-o" onClick={() => nav(`/booking/${book.campId}`)}>返回上一步</button>
      </div>
    </>
  );
}

/** 步驟 3：付款 */
export function BookingPay() {
  const nav = useNavigate();
  const ui = useUi();
  const { member } = useAuth();
  const { book, update } = useBooking();
  const { q, err } = useQuote(book.campId, book);
  const [busy, setBusy] = useState(false);
  // 從綠界付款頁按「上一頁」回來時，瀏覽器可能直接顯示舊畫面：改到付款結果頁，避免重複下單
  useEffect(() => {
    const h = (e) => { const pd = readPending(); if (e.persisted && pd) nav(`/pay/result?kind=${pd.kind}&no=${pd.no}`, { replace: true }); };
    window.addEventListener("pageshow", h);
    return () => window.removeEventListener("pageshow", h);
  }, [nav]);
  if (!member) return <Navigate to="/login" replace />;
  if (!book.contact) return <Navigate to="/orders/booking_info" replace />;
  const card = book.pay === "信用卡";
  const submit = async () => {
    setBusy(true);
    try {
      const people = parseInt(String(book.contact.people).replace(/\D+/g, " ").trim().split(" ").reduce((a, b) => a + (Number(b) || 0), 0), 10) || undefined;
      const note = [book.contact.people && `入住人數：${book.contact.people}`, book.contact.note].filter(Boolean).join("；").slice(0, 300);
      const r = await api.post(`/camp/${book.campId}/booking`, {
        start: book.start, end: book.end, tents: book.tents, acts: book.acts, coupon: book.coupon || undefined, people,
        name: book.contact.name, phone: book.contact.phone, email: book.contact.email, note, pay: book.pay,
      });
      const last = { no: r.data.no, total: r.data.total, campId: book.campId, start: book.start, end: book.end, email: book.contact.email };
      update({ last, tents: {}, acts: {}, coupon: "" });
      if (!r.data.needPay) { nav("/orders/success", { replace: true }); return; }
      // 信用卡：訂位已成立（待付款），前往綠界測試付款頁
      savePending({ kind: "booking", no: r.data.no, last });
      try { await startEcpay("booking", r.data.no); } catch (e) { ui.toast(errMsg(e, "無法前往付款頁，可以到訂位明細再付款一次")); nav(`/member/bookings/${r.data.no}`, { replace: true }); }
    } catch (e) { ui.toast(errMsg(e)); setBusy(false); }
  };
  // 信用卡先確認：即將離開本站到綠界測試付款頁
  const pay = () => (card ? ui.confirm({
    title: "前往綠界測試付款頁", ok: "前往付款", cancel: "再想想",
    text: "將前往綠界科技 ECPay 的測試付款頁，請輸入付款資訊上的測試卡號。此為測試環境，不會實際扣款；付款完成後會自動回到本站。",
    onOk: () => { ui.close(); submit(); },
  }) : submit());
  return (
    <>
      <BookingTitle on={2} />
      <div className="wrap paybox"><h2 className="otitle">付款資訊</h2><div data-rv="up"><PayForm value={book.pay} onChange={(pay) => update({ pay })} total={q ? q.total : 0} /></div>
        {err && <p className="formerr" style={{ marginTop: 14 }}>{err}</p>}</div>
      <hr className="hr" style={{ marginTop: 30 }} />
      <div className="wrap" style={{ maxWidth: 420, display: "grid", gap: 12, padding: "30px 0 10px" }}>
        <button type="button" className="btn btn-p" disabled={!q || busy} onClick={pay}><span>{busy ? (card ? "前往付款頁…" : "處理中…") : "確認付款"}</span></button>
        <button type="button" className="btn btn-o" onClick={() => nav("/orders/booking_info")}>返回上一步</button>
      </div>
    </>
  );
}

/** 訂房完成 */
export function BookingSuccess() {
  const nav = useNavigate();
  const { book } = useBooking();
  const [d, setD] = useState(null);
  const last = book.last;
  useEffect(() => { if (last) api.get(`/member/bookings/${last.no}`).then((r) => setD(r.data)).catch(() => {}); }, [last]);
  if (!last) return <Navigate to="/member/bookings" replace />;
  return (
    <div className="wrap okpage">
      <Icon n="okc" /><Split>訂房完成</Split>
      <p className="no">訂單編號 {last.no}・確認信已寄到 {last.email}（示範網站不會真的寄信）</p>
      <div className="receipt" data-rv="up"><dl className="kv">
        <dt>營地</dt><dd>{d ? d.campName : "…"}</dd><dt>入住</dt><dd>{slash(last.start)} 15:00 後</dd><dt>退房</dt><dd>{slash(last.end)} 11:00 前</dd>
        <dt>帳型</dt><dd>{d ? d.tents : "…"}</dd>{d?.actList?.length > 0 && <><dt>加購</dt><dd>{d.actList.map((a) => `${a.name} × ${a.qty}`).join("、")}</dd></>}
        <dt>付款金額</dt><dd style={{ color: "var(--or)" }}>{fmt(last.total)}</dd>
        {(last.payTxn || d?.payTxn) && <><dt>付款狀態</dt><dd>付款成功（綠界測試交易，未實際扣款）<div className="paynote">綠界交易編號 {(last.payTxn || d.payTxn).tradeNo}</div></dd></>}</dl></div>
      <div className="ptsgain" data-rv="up"><Icon n="recycle" w={22} />退房時記得把回收物交給營主，審核後就能拿到點數！</div>
      <div style={{ display: "flex", gap: 14, justifyContent: "center", marginTop: 34, flexWrap: "wrap" }} data-rv="up">
        <button type="button" className="btn btn-p" onClick={() => nav(`/member/bookings/${last.no}`)}><span>查看訂位紀錄</span></button>
        <button type="button" className="btn btn-o" onClick={() => nav("/")}>回到首頁</button>
      </div>
    </div>
  );
}
