// 關於、服務條款、聯絡我們／廣告洽談、搜尋結果
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import api, { errMsg } from "../utils/api";
import { useUi } from "../context/UiContext";
import { CampCard, ProdCard } from "../components/Cards";
import { Area, Field, Loading, PTitle } from "../components/ui";
import { Icon } from "../components/Icons";

export function About() {
  return (
    <div className="wrap">
      <PTitle t="關於森活營家" sub="Live green to save more green." />
      <div className="about-hero">
        <div className="lg" data-rv="z"><img className="l" src="/img/logo.png" alt="森活營家標誌" /><img className="w" src="/img/wordmark-d.png" alt="森活營家" /><img className="s" src="/img/slogan-d.png" alt="Live green to save more green." /></div>
        <div className="doc" data-rv="r" style={{ padding: 0 }}><h3 style={{ marginTop: 0 }}>我們為什麼做森活營家</h3><p>露營，是許多人親近大自然的方式；但熱門營地留下的垃圾、一次性餐具與塑膠，也正悄悄改變著山林。森活營家希望讓露營的人，在享受自然的同時，也能為它做一點事。</p>
          <p>我們嚴選有環保做法的營地，設計「回收兌換點數」的機制：退房時把回收物交給營主，就能拿到點數，再到商城兌換環保商品。讓每一次露營，都成為一次對土地的回饋。</p></div>
      </div>
      <div className="vals">
        <div data-rv="up"><img src="/img/step1.png" alt="" /><b>露營</b><p>嚴選使用在地食材、環保用品的合作營地</p></div>
        <div data-rv="up" style={{ "--d": ".15s" }}><img src="/img/step2.png" alt="" /><b>回收</b><p>不限數量、不限種類，整理好就能換點數</p></div>
        <div data-rv="up" style={{ "--d": ".3s" }}><img src="/img/step3.png" alt="" /><b>購物</b><p>點數直接兌換對環境友善的商品</p></div>
      </div>
      <div className="doc" style={{ marginTop: 40 }}><h3>標誌的故事</h3><p>圓形標誌是一片葉脈，也是一棵樹的剪影，代表森林與生活交織；標準字「森活營家」把樹木、營火與帳篷藏在字裡，提醒我們露營的每一刻都和自然在一起。</p>
        <h3>團隊</h3><p>森活營家原是資策會 MFEE22 第五組的畢業專題（2022），由五位成員共同企劃、設計與開發；此版本為作品集重製，沿用當時的定版設計與 React＋Node.js 架構，補齊完整流程並改為可上線的動態網站。</p></div>
    </div>
  );
}

export function Terms() {
  return (
    <div className="wrap"><PTitle t="服務條款" />
      <div className="doc" data-rv="up">
        <p>歡迎使用森活營家（以下簡稱本網站）。使用本網站服務前，請詳閱以下條款。本網站為作品集示範網站，所有訂單與付款皆為模擬，不會實際扣款或出貨。每位訪客會拿到一份獨立的示範資料，24 小時後自動清除。</p>
        <h3>一、會員帳號</h3><p>會員應提供正確資料並妥善保管帳號密碼。營主帳號需經本網站審核營地資料後，方可上架營地。</p>
        <h3>二、訂位與取消</h3><p>訂位成立後，取消與延期依各營地「入住須知」辦理。住宿日前 1 天取消，扣訂金總金額 80%；當日取消或未到，沒收訂金總金額 100%。</p>
        <h3>三、森活點數</h3><p>點數於回收審核通過（營主依回收物核發 5～30 點）、撰寫評價（每則 2 點）、新會員註冊（15 點）或參加標示「參加贈○點」的活動（退房時發放）時發放，可在購物車兌換標示所需點數的商品。點數有效期限為取得後 2 年，不得轉讓或兌換現金。</p>
        <h3>四、商品購買</h3><p>商品享有 7 天鑑賞期（非試用期）。使用點數兌換之商品退貨時，點數將退回原帳戶。</p>
        <h3>五、隱私權</h3><p>本網站僅於提供服務所需範圍內蒐集、使用會員資料，不會提供給第三方作行銷用途。密碼以不可逆的方式加密保存。</p>
      </div>
    </div>
  );
}

const FAQ = [["回收物要怎麼整理？", "請把寶特瓶、鋁罐沖洗後壓扁，紙類綁好，退房時交給營主即可。"], ["點數多久會入帳？", "營主審核通過後立即入帳，可在「我的點數」查看。"], ["可以用點數訂營地嗎？", "目前點數限商城使用，未來會開放折抵營地費用。"]];
const TYPES = ["訂位問題", "商品問題", "廣告洽談", "營地合作"];

export function Contact({ ad = false }) {
  const ui = useUi();
  const [f, setF] = useState({ type: ad ? "廣告洽談" : "訂位問題", name: "", email: "", subject: "", message: "" });
  const [errs, setErrs] = useState({});
  const [open, setOpen] = useState(-1);
  const [busy, setBusy] = useState(false);
  useEffect(() => { setF((x) => ({ ...x, type: ad ? "廣告洽談" : "訂位問題" })); }, [ad]);
  const set = (k) => (v) => { setF((x) => ({ ...x, [k]: v })); setErrs((e) => ({ ...e, [k]: "" })); };
  const send = async () => {
    const e = {};
    if (!f.name.trim()) e.name = "請輸入姓名";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) e.email = "Email 格式不正確";
    if (f.message.trim().length < 5) e.message = "請輸入至少 5 個字的內容";
    setErrs(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      const r = await api.post("/contact", { type: f.type, name: f.name.trim(), email: f.email.trim(), message: (f.subject.trim() ? `【${f.subject.trim()}】` : "") + f.message.trim() });
      setF((x) => ({ ...x, subject: "", message: "" }));
      ui.confirm({ icon: "ok", title: "已收到你的留言", text: r.data.message, ok: "好", cancel: null, onOk: ui.close });
    } catch (x) { ui.toast(errMsg(x)); } finally { setBusy(false); }
  };
  return (
    <div className="wrap">
      <PTitle t={ad ? "廣告洽談" : "聯絡我們"} sub={ad ? "品牌合作、營地合作與廣告刊登" : "有任何問題，歡迎留言給我們"} />
      <div className="cinfo" style={{ marginTop: 20 }}>
        <div data-rv="l">
          <div className="fld"><span style={{ display: "block", fontSize: 13, color: "var(--ink2)", letterSpacing: ".1em", marginBottom: 8 }}>詢問類型</span>
            <div className="sz">{TYPES.map((t) => <button type="button" key={t} className={f.type === t ? "on" : ""} onClick={() => set("type")(t)} aria-pressed={f.type === t}>{t}</button>)}</div></div>
          <div className="f2"><Field label="姓名" ph="請輸入姓名" value={f.name} onChange={set("name")} err={errs.name} maxLength={30} autoComplete="name" /><Field label="信箱" type="email" ph="請輸入 email" value={f.email} onChange={set("email")} err={errs.email} autoComplete="email" /></div>
          <Field label="主旨" ph="請簡述您的問題" value={f.subject} onChange={set("subject")} maxLength={60} />
          <Area label="內容" ph="請輸入內容" value={f.message} onChange={set("message")} err={errs.message} maxLength={900} />
          <button type="button" className="btn btn-p" disabled={busy} onClick={send}><span>送出</span></button>
        </div>
        <div data-rv="r">
          <div className="panel"><h3>客服資訊</h3><dl className="kv"><dt>客服時間</dt><dd>週一至週五 09:00–18:00</dd><dt>客服信箱</dt><dd>hello@example.com</dd><dt>合作信箱</dt><dd>partner@example.com</dd></dl></div>
          <div className="panel"><h3>常見問題</h3>{FAQ.map(([q, a], i) => (
            <div key={q} style={{ borderBottom: "1px solid #F0ECE4" }}>
              <button type="button" onClick={() => setOpen(open === i ? -1 : i)} aria-expanded={open === i} style={{ display: "flex", justifyContent: "space-between", width: "100%", padding: "12px 0", fontSize: 14.5, color: "var(--dg)", textAlign: "left" }}>{q}<span style={{ transition: "transform .3s", transform: `rotate(${open === i ? 45 : 0}deg)` }}>＋</span></button>
              {open === i && <p style={{ fontSize: 13.5, color: "var(--ink2)", padding: "0 0 12px" }}>{a}</p>}
            </div>))}</div>
        </div>
      </div>
    </div>
  );
}

export function Search() {
  const [sp] = useSearchParams();
  const q = (sp.get("q") || "").slice(0, 30);
  const [r, setR] = useState(null);
  useEffect(() => { setR(null); api.get("/search", { params: { q } }).then((x) => setR(x.data)).catch(() => setR({ camps: [], products: [] })); }, [q]);
  return (
    <div className="wrap">
      <PTitle t="搜尋結果" sub={r ? `「${q}」共找到 ${r.camps.length + r.products.length} 筆` : `搜尋「${q}」中…`} />
      {!r ? <Loading /> : <>
        {r.camps.length > 0 && <><h2 className="sec-t sm" style={{ margin: "20px 0 26px .6em" }}>營地</h2><div className="grid g3">{r.camps.map((c, i) => <CampCard key={c.id} c={c} i={i} />)}</div></>}
        {r.products.length > 0 && <><h2 className="sec-t sm" style={{ margin: "60px 0 26px .6em" }}>商品</h2><div className="grid g4">{r.products.map((p, i) => <ProdCard key={p.id} p={p} i={i} />)}</div></>}
        {!r.camps.length && !r.products.length && <div className="empty"><Icon n="search" w={40} /><h3>找不到相關結果</h3><p>換個關鍵字試試看，例如「溫泉」「草皮」「隨行杯」</p></div>}
      </>}
    </div>
  );
}
