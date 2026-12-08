// 管理者後台各頁：營運總覽、營地、商品、訂位、商品訂單、會員、營主、優惠代碼、活動、評價、客服訊息、操作紀錄
import { useEffect, useMemo, useState } from "react";
import PageNav from "../../components/PageNav";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import api, { errMsg } from "../../utils/api";
import { fmt, pic, today } from "../../utils/format";
import { useUi } from "../../context/UiContext";
import { Icon } from "../../components/Icons";
import { Loading } from "../../components/ui";
import { useAdmin } from "./AdminApp";

const dt = (s) => String(s || "").slice(0, 16).replace(/-/g, "/");
const day = (s) => String(s || "").slice(0, 10).replace(/-/g, "/");
const ROLE = { member: "會員", owner: "營主", admin: "管理者" };
const tone = (s) => (/上架中|已完成|已核發|已處理|已出貨|啟用|通過/.test(s) ? "ok" : /審核中|待|今日|未處理/.test(s) ? "wait" : /入住中/.test(s) ? "live" : /退回|停權|取消|停用|鎖定|隱藏/.test(s) ? "bad" : "");
const Badge = ({ s, t }) => <span className={"abadge " + (t ?? tone(s))}>{s}</span>;
const Tag = ({ tag }) => (tag ? <span className={"abadge tag" + (tag === "主打" ? 2 : 1)}>{tag}</span> : <span className="abadge">無</span>);
const Empty = ({ children = "沒有符合的資料" }) => <div className="aempty">{children}</div>;
const Head = ({ title, sub, children }) => <div className="adm-h"><div><h1>{title}</h1>{sub && <p>{sub}</p>}</div>{children && <div className="acts">{children}</div>}</div>;

function Pager({ d, onPage }) {
  if (!d || d.pages <= 1) return d ? <div className="apager"><span>共 {d.total.toLocaleString()} 筆</span></div> : null;
  return (
    <div className="apager"><span className="sum">共 {d.total.toLocaleString()} 筆・第 {d.page} / {d.pages} 頁</span>
      <PageNav page={d.page} pages={d.pages} onChange={onPage} className="pg" />
    </div>
  );
}
/** 用網址參數記住篩選（重新整理、上一頁都還在） */
function useQueryState(defaults) {
  const [sp, setSp] = useSearchParams();
  const v = { ...defaults, ...Object.fromEntries(sp) };
  const set = (patch) => { const n = new URLSearchParams(); for (const [k, x] of Object.entries({ ...v, page: "", ...patch })) if (x !== "" && x != null && x !== defaults[k]) n.set(k, x); setSp(n, { replace: true }); };
  const qs = (extra = {}) => { const n = new URLSearchParams(); for (const [k, x] of Object.entries({ ...v, ...extra })) if (x !== "" && x != null) n.set(k, x); return n.toString(); };
  return [v, set, qs];
}
function Search({ value, onChange, ph }) {
  const [t, setT] = useState(value || "");
  useEffect(() => { setT(value || ""); }, [value]);
  return <form className="grow" style={{ display: "flex", gap: 8 }} onSubmit={(e) => { e.preventDefault(); onChange(t.trim()); }}><input className="form-control ainp" placeholder={ph} value={t} maxLength={30} onChange={(e) => setT(e.target.value)} aria-label={ph} /><button className="btn abtn o" type="submit"><Icon n="search" />搜尋</button></form>;
}
/** 分頁頁籤（可帶筆數） */
function Tabs({ items, value, onChange, counts }) {
  return <div className="atabs" role="tablist">{items.map(([k, t]) => <button type="button" role="tab" key={k} aria-selected={value === k} className={value === k ? "on" : ""} onClick={() => onChange(k)}>{t}{counts && counts[k] != null && <em>{counts[k]}</em>}</button>)}</div>;
}
/** 期間篩選 */
const RANGES = [["", "全部期間"], ["3m", "近 3 個月"], ["6m", "近 6 個月"], ["year", "今年"], ["lastyear", "去年"]];
function Range({ value, onChange, label }) {
  return <select className="form-select ainp" style={{ width: 150 }} value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}>{RANGES.map(([k, t]) => <option key={k} value={k}>{k ? `${label}・${t}` : `${label}・全部`}</option>)}</select>;
}
/** 篩選結果有幾筆＋一鍵清除 */
function Found({ n, total, onClear }) {
  if (n === total) return null;
  return <p className="afound">符合 {n} 筆（共 {total} 筆）<button type="button" className="alink" onClick={onClear}>清除篩選</button></p>;
}
/** 前端分頁（整份清單已經在畫面上，只切出這一頁）：回傳這頁的資料與 Pager 要的 d */
const PER = 20;
function paged(rows, page) {
  const total = rows.length, pages = Math.max(1, Math.ceil(total / PER)), p = Math.min(pages, Math.max(1, Number(page) || 1));
  return [rows.slice((p - 1) * PER, p * PER), { total, page: p, pages }];
}
const countBy = (list, tabs, test) => Object.fromEntries(tabs.map(([k]) => [k, list.filter((x) => test(x, k)).length]));
function Fld({ label, err, children }) { return <label className={"afld" + (err ? " bad" : "")}><span>{label}</span>{children}{err && <small className="err">{err}</small>}</label>; }

// ============================================================ 營運總覽
export function AdminHome() {
  const [d] = useAdmin("/admin/dashboard");
  if (!d) return <Loading />;
  const k = d.kpi, max = Math.max(1000, ...d.trend.map((t) => t.bookings + t.orders));
  const [y, m] = d.month.split("-");
  return (
    <>
      <Head title="營運總覽" sub={`${y} 年 ${Number(m)} 月・訂位含平台歷史資料與這個示範環境的新訂單`} />
      <div className="akpis">
        <div className="akpi"><small>本月訂位營收</small><b>{fmt(k.bookingMonth)}</b><span>{k.bookingCount} 筆訂位（依入住月份）</span></div>
        <div className="akpi"><small>本月商城營收</small><b>{fmt(k.orderMonth)}</b><span>已扣除點數兌換</span></div>
        <div className={"akpi" + (k.pendingCamps ? " warn" : "")}><small>待審核營地</small><b>{k.pendingCamps}</b><span><Link to="/admin/camps?tab=review" style={{ color: "var(--or)" }}>前往審核</Link></span></div>
        <div className={"akpi" + (k.toShip ? " warn" : "")}><small>待出貨訂單</small><b>{k.toShip}</b><span><Link to="/admin/orders?st=ship" style={{ color: "var(--or)" }}>前往出貨</Link></span></div>
        <div className="akpi"><small>會員／營主</small><b>{k.members.toLocaleString()}</b><span>營主 {k.owners} 位・上架營地 {k.liveCamps} 個</span></div>
        <div className="akpi"><small>回收點數</small><b>{k.pointsIssued.toLocaleString()}</b><span>已核發・商城兌換 {k.pointsRedeemed} 點</span></div>
      </div>
      <div className="agrid2 eq">
        <div className="acard2">
          <h2>近 6 個月營收<span className="alegend"><span><i style={{ background: "var(--dg)" }}></i>訂位</span><span><i style={{ background: "var(--g2)" }}></i>商城</span></span></h2>
          <div className="abars" role="img" aria-label="近 6 個月營收長條圖">
            {d.trend.map((t) => (
              <div key={t.month}>
                <b>{t.bookings + t.orders ? ((t.bookings + t.orders) / 1000).toFixed(1) + "k" : ""}</b>
                <span className="stk"><i className="a" style={{ height: (t.bookings / max) * 140 }}></i><i className="b" style={{ height: (t.orders / max) * 140 }}></i></span>
                {Number(t.month.slice(5))}月
              </div>))}
          </div>
        </div>
        <div className="acard2">
          <h2>待辦事項</h2>
          {!d.pending.length && !d.ship.length && !k.messages ? <Empty>目前沒有待辦事項</Empty> : (
            <ul className="alog">
              {d.pending.map((c) => <li key={"c" + c.id}><Badge s="待審核" /><span><b style={{ fontWeight: 500 }}>{c.name}</b><span className="d">　{c.owner} 送出</span></span><Link className="btn abtn o xs" to="/admin/camps?tab=review">審核</Link></li>)}
              {d.ship.map((o) => <li key={o.no}><Badge s="待出貨" /><span><b style={{ fontWeight: 500 }}>{o.no}</b><span className="d">　{o.name}・{o.ship}・{fmt(o.total)}</span></span><Link className="btn abtn o xs" to="/admin/orders?st=ship">出貨</Link></li>)}
              {k.messages > 0 && <li><Badge s="未處理" /><span>{k.messages} 則客服訊息</span><Link className="btn abtn o xs" to="/admin/messages">查看</Link></li>}
            </ul>)}
        </div>
      </div>
      <div className="acard2" style={{ marginTop: 16 }}>
        <h2>最近操作<Link to="/admin/logs">查看全部紀錄</Link></h2>
        <ul className="alog">{d.logs.map((l, i) => <li key={i}><span className={"abadge role-" + l.role}>{ROLE[l.role]}</span><span><b style={{ fontWeight: 500 }}>{l.who}</b>　{l.label}・{l.target}<div className="d">{l.detail}</div></span><span className="t">{dt(l.at)}</span></li>)}</ul>
      </div>
    </>
  );
}

// ============================================================ 營地
function CampReview({ id, onDone }) {
  const ui = useUi();
  const [c, setC] = useState(null);
  const [note, setNote] = useState("");
  const [err, setErr] = useState("");
  useEffect(() => { api.get(`/admin/camps/${id}`).then((r) => setC(r.data)).catch(() => {}); }, [id]);
  if (!c) return <Loading h={200} />;
  const go = async (approve) => {
    if (!approve && note.trim().length < 2) return setErr("請填寫退回原因，營主才知道要改什麼");
    try { const r = await api.post(`/admin/camps/${id}/review`, { approve, note: note.trim() }); ui.close(); ui.toast(r.data.message); onDone(); } catch (e) { setErr(errMsg(e)); }
  };
  const review = c.valid === 2;
  return (
    <>
      <h3>{c.name}</h3><p className="lead">{c.owner}{c.company ? `・${c.company}` : ""}・送出時間 {dt(c.created)}・<Badge s={c.st} /></p>
      {c.imgs.length > 0 && <div className="aphotos" style={{ marginBottom: 14 }}>{c.imgs.slice(0, 4).map((m, i) => <img key={i} src={pic(m)} alt={`營地照片 ${i + 1}`} />)}</div>}
      <dl className="adl">
        <dt>地址</dt><dd>{c.county}・{c.addr}</dd><dt>環境／主題</dt><dd>{c.env}{c.theme ? `・${c.theme}` : ""}{c.pet ? "・寵物友善" : ""}</dd><dt>每晚最低價</dt><dd>{fmt(c.price)}</dd>
        <dt>帳型</dt><dd>{c.tents.length ? c.tents.map((t) => `${t.name}（${t.type}・平日 ${t.weekday}／假日 ${t.holiday}・${t.qty} 帳）`).join("、") : <span style={{ color: "#B4462B" }}>尚未設定帳型</span>}</dd>
        <dt>介紹</dt><dd>{c.intro}</dd>{c.note && <><dt>上次退回</dt><dd>{c.note}</dd></>}
      </dl>
      {review && <div style={{ marginTop: 16 }}><Fld label="退回原因（退回時必填，營主會看到）" err={err}><textarea className="form-control ainp" value={note} maxLength={200} onChange={(e) => { setNote(e.target.value); setErr(""); }} placeholder="例如：照片太少，請補上衛浴與營位照片" /></Fld></div>}
      <div className="abar">
        <button type="button" className="btn abtn o" onClick={ui.close}>關閉</button>
        {review && <><button type="button" className="btn abtn d" onClick={() => go(false)}>退回</button><button type="button" className="btn abtn" onClick={() => go(true)}>審核通過並上架</button></>}
      </div>
    </>
  );
}

export function AdminCamps({ onChange }) {
  const ui = useUi();
  const [q, setQ] = useQueryState({ tab: "all", q: "" });
  const [list, reload] = useAdmin("/admin/camps");
  const tabs = [["all", "全部"], ["review", "待審核"], ["on", "上架中"], ["off", "下架／停權"]];
  const rows = useMemo(() => (list || []).filter((c) => (q.tab === "review" ? c.valid === 2 : q.tab === "on" ? c.valid === 1 : q.tab === "off" ? [0, 3, 4].includes(c.valid) : true)
    && (!q.q || (c.name + c.owner + c.county).includes(q.q))), [list, q.tab, q.q]);
  const [cur, pd] = paged(rows, q.page);
  const patch = async (c, body, msg) => { try { await api.patch(`/admin/camps/${c.id}`, body); ui.toast(msg); reload(); onChange?.(); } catch (e) { ui.toast(errMsg(e)); } };
  const setTag = (c, tag) => patch(c, { tag: Number(tag) }, `「${c.name}」標籤已更新，首頁熱門營地會跟著調整`);
  const suspend = (c) => ui.confirm({ title: `停權「${c.name}」？`, text: "停權後前台不會顯示這個營地，營主也不能自己重新上架。已成立的訂位不受影響。", ok: "停權", onOk: async () => { ui.close(); await patch(c, { valid: 4 }, "已停權"); } });
  const review = (c) => ui.modal(<CampReview id={c.id} onDone={() => { reload(); onChange?.(); }} />, "adm-modal");
  const count = (k) => (list || []).filter((c) => (k === "review" ? c.valid === 2 : k === "on" ? c.valid === 1 : k === "off" ? [0, 3, 4].includes(c.valid) : true)).length;
  return (
    <>
      <Head title="營地管理" sub="審核營主送出的營地、設定首頁主打、停權違規營地" />
      <div className="acard2">
        <div className="atabs" role="tablist">{tabs.map(([k, t]) => <button type="button" role="tab" key={k} aria-selected={q.tab === k} className={q.tab === k ? "on" : ""} onClick={() => setQ({ tab: k })}>{t}<em>{count(k)}</em></button>)}</div>
        <div className="afilters"><Search value={q.q} onChange={(v) => setQ({ q: v })} ph="搜尋營地名稱、營主、縣市" /></div>
        {!list ? <Loading h={200} /> : !rows.length ? <Empty /> : (
          <div className="atw"><table className="table atable cards">
            <thead><tr><th>營地</th><th>營主</th><th className="nw">狀態</th><th className="nw">主打標籤</th><th className="num">評分</th><th className="num">訂位</th><th className="num">最低價</th><th></th></tr></thead>
            <tbody>{cur.map((c) => (
              <tr key={c.id}>
                <td className="main"><div className="cellx"><img className="thumb" src={pic(c.img)} alt="" /><div><b>{c.name}</b><small>{c.county}・{c.tents} 種帳型{c.valid === 3 && c.note ? `・退回：${c.note}` : ""}</small></div></div></td>
                <td data-label="營主" className="nw">{c.owner}</td>
                <td data-label="狀態"><Badge s={c.st} /></td>
                <td data-label="主打標籤"><select className="form-select ainp" style={{ width: 96, height: 30 }} value={c.tag} onChange={(e) => setTag(c, e.target.value)} disabled={c.valid !== 1} aria-label={`${c.name} 標籤`}><option value={0}>無</option><option value={2}>主打</option><option value={1}>促銷</option></select></td>
                <td data-label="評分" className="num">{c.stars ? c.stars.toFixed(1) : "—"}</td>
                <td data-label="訂位" className="num">{c.orders.toLocaleString()}</td>
                <td data-label="最低價" className="num">{fmt(c.price)}</td>
                <td className="ops">
                  {c.valid === 2 ? <button type="button" className="btn abtn sm" onClick={() => review(c)}>審核</button>
                    : <button type="button" className="btn abtn o sm" onClick={() => review(c)}>查看</button>}
                  {c.valid === 1 && <button type="button" className="btn abtn d sm" onClick={() => suspend(c)}>停權</button>}
                  {c.valid === 4 && <button type="button" className="btn abtn o sm" onClick={() => patch(c, { valid: 1 }, "已恢復上架")}>恢復上架</button>}
                  {c.valid === 1 && <a className="btn abtn o sm" href={`/camp/${c.id}`} target="_blank" rel="noopener">前台</a>}
                </td>
              </tr>))}</tbody>
          </table></div>)}
        {!!rows.length && <Pager d={pd} onPage={(n) => setQ({ page: String(n) })} />}
      </div>
    </>
  );
}

// ============================================================ 商品
export function AdminProducts() {
  const ui = useUi();
  const nav = useNavigate();
  const [list, reload] = useAdmin("/admin/products");
  const [q, setQ] = useQueryState({ st: "all", q: "", cat: "" });
  const PT = [["all", "全部"], ["on", "上架中"], ["off", "已下架"], ["low", "庫存不足"]];
  const stOk = (p, st) => (st === "on" ? p.valid : st === "off" ? !p.valid : st === "low" ? p.stock < 10 : true);
  const base = (list || []).filter((p) => (!q.cat || p.cat === q.cat) && (!q.q || (p.name + p.cat).toLowerCase().includes(q.q.toLowerCase())));
  const rows = base.filter((p) => stOk(p, q.st));
  const [cur, pd] = paged(rows, q.page);
  const cats = [...new Set((list || []).map((p) => p.cat))];
  const patch = async (p, body, msg) => { try { await api.patch(`/admin/products/${p.id}`, body); ui.toast(msg); reload(); } catch (e) { ui.toast(errMsg(e)); } };
  return (
    <>
      <Head title="商品管理" sub="平台販售的環保商品：價格、兌換點數、庫存、上下架與主打"><button type="button" className="btn abtn" onClick={() => nav("/admin/products/new")}><Icon n="plus" />新增商品</button></Head>
      <div className="acard2">
        <Tabs items={PT} value={q.st} onChange={(k) => setQ({ st: k })} counts={list && countBy(base, PT, stOk)} />
        <div className="afilters">
          <Search value={q.q} onChange={(v) => setQ({ q: v })} ph="搜尋商品名稱" />
          <select className="form-select ainp" style={{ width: 150 }} value={q.cat} onChange={(e) => setQ({ cat: e.target.value })} aria-label="商品分類"><option value="">所有分類</option>{cats.map((c) => <option key={c}>{c}</option>)}</select>
        </div>
        {list && <Found n={rows.length} total={list.length} onClear={() => setQ({ st: "all", q: "", cat: "" })} />}
        {!list ? <Loading h={200} /> : !rows.length ? <Empty /> : (
          <div className="atw"><table className="table atable cards">
            <thead><tr><th>商品</th><th className="num">售價</th><th className="num">兌換點數</th><th className="num">庫存</th><th className="num">已售出</th><th className="nw">主打標籤</th><th className="nw">上架</th><th></th></tr></thead>
            <tbody>{cur.map((p) => (
              <tr key={p.id}>
                <td className="main"><div className="cellx"><img className="thumb" src={pic(p.img)} alt="" /><div><b>{p.name}</b><small>{p.cat}</small></div></div></td>
                <td data-label="售價" className="num">{p.old > p.price && <s style={{ color: "#9C9886", marginRight: 6 }}>{p.old}</s>}{fmt(p.price)}</td>
                <td data-label="兌換點數" className="num">{p.pts ? `${p.pts} 點` : "不可兌換"}</td>
                <td data-label="庫存" className="num" style={p.stock < 10 ? { color: "#B4462B" } : undefined}>{p.stock}</td>
                <td data-label="已售出" className="num">{p.sold}</td>
                <td data-label="主打標籤"><select className="form-select ainp" style={{ width: 96, height: 30 }} value={p.tag} onChange={(e) => patch(p, { tag: Number(e.target.value) }, "標籤已更新，首頁熱門商品會跟著調整")} aria-label={`${p.name} 標籤`}><option value={0}>無</option><option value={2}>主打</option><option value={1}>促銷</option></select></td>
                <td data-label="上架"><button type="button" className={"aswitch" + (p.valid ? " on" : "")} role="switch" aria-checked={!!p.valid} aria-label={`${p.name} 上架`} onClick={() => patch(p, { valid: p.valid ? 0 : 1 }, p.valid ? "已下架，前台不再顯示" : "已上架")}></button></td>
                <td className="ops"><button type="button" className="btn abtn o sm" onClick={() => nav(`/admin/products/${p.id}`)}>編輯</button></td>
              </tr>))}</tbody>
          </table></div>)}
        {!!rows.length && <Pager d={pd} onPage={(n) => setQ({ page: String(n) })} />}
      </div>
    </>
  );
}

const PHOTOS = ["product4", "product5", "product6", "product2", "product1", "product10", "product13", "product16", "product-big", "product15", "product3", "product7"];
export function AdminProductEdit() {
  const { id } = useParams();
  const nav = useNavigate();
  const ui = useUi();
  const isNew = !id;
  const [cats] = useAdmin("/filters");
  const [f, setF] = useState(null);
  const [errs, setErrs] = useState({});
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (isNew) setF({ name: "", catId: 1, price: 500, old: 0, pts: 5, stock: 30, tag: 0, intro: "", feats: [""], spec: [["材質", ""]], colors: [{ n: "原色", c: "#C9B79C", img: "product13" }], sizes: ["標準"] });
    else api.get(`/admin/products/${id}`).then((r) => setF({ ...r.data, feats: r.data.feats.length ? r.data.feats : [""], spec: Object.entries(r.data.spec).length ? Object.entries(r.data.spec) : [["材質", ""]] })).catch(() => setF(false));
  }, [id, isNew]);
  if (f === false) return <div className="acard2 aempty">找不到這個商品，<Link to="/admin/products" style={{ color: "var(--or)" }}>回商品列表</Link></div>;
  if (!f || !cats) return <Loading />;
  const set = (k) => (v) => { setF((x) => ({ ...x, [k]: v })); setErrs((e) => ({ ...e, [k]: "" })); };
  const listSet = (k, i, v) => setF((x) => ({ ...x, [k]: x[k].map((o, j) => (j === i ? v : o)) }));
  const save = async () => {
    const e = {};
    if (f.name.trim().length < 2) e.name = "請輸入商品名稱（2～40 字）";
    if (!(Number(f.price) >= 1)) e.price = "請輸入售價";
    if (Number(f.old) && Number(f.old) <= Number(f.price)) e.old = "原價要高於售價（沒有原價就填 0）";
    if (f.intro.trim().length < 10) e.intro = "商品介紹至少 10 個字";
    if (!f.colors.length || f.colors.some((c) => !c.n.trim())) e.colors = "每個顏色都要有名稱";
    if (!f.sizes.filter((s) => s.trim()).length) e.sizes = "至少要有一個規格";
    setErrs(e);
    if (Object.keys(e).length) return ui.toast("還有欄位需要修改");
    setBusy(true);
    const body = { name: f.name.trim(), catId: Number(f.catId), price: Number(f.price), old: Number(f.old) || 0, pts: Number(f.pts) || 0, stock: Number(f.stock) || 0, tag: Number(f.tag) || 0, intro: f.intro.trim(),
      feats: f.feats.map((x) => x.trim()).filter(Boolean), spec: Object.fromEntries(f.spec.filter(([k, v]) => k.trim() && v.trim()).map(([k, v]) => [k.trim(), v.trim()])),
      colors: f.colors.map((c) => ({ n: c.n.trim(), c: c.c, img: c.img })), sizes: f.sizes.map((s) => s.trim()).filter(Boolean) };
    try {
      const r = isNew ? await api.post("/admin/products", body) : await api.put(`/admin/products/${id}`, body);
      ui.toast(r.data.message); nav("/admin/products");
    } catch (x) { ui.toast(errMsg(x)); } finally { setBusy(false); }
  };
  return (
    <>
      <Head title={isNew ? "新增商品" : "編輯商品"} sub={isNew ? "新增後會立即上架到商城" : `商品編號 ${id}`}><button type="button" className="btn abtn o" onClick={() => nav("/admin/products")}>取消</button><button type="button" className="btn abtn" disabled={busy} onClick={save}>{isNew ? "新增並上架" : "儲存變更"}</button></Head>
      <div className="agrid2">
        <div>
          <div className="acard2"><h2>基本資料</h2>
            <Fld label="商品名稱" err={errs.name}><input className="form-control ainp" value={f.name} maxLength={40} onChange={(e) => set("name")(e.target.value)} /></Fld>
            <div className="af2">
              <Fld label="分類"><select className="form-select ainp" value={f.catId} onChange={(e) => set("catId")(e.target.value)}>{cats.pcate.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Fld>
              <Fld label="主打標籤"><select className="form-select ainp" value={f.tag} onChange={(e) => set("tag")(e.target.value)}><option value={0}>無</option><option value={2}>主打</option><option value={1}>促銷</option></select></Fld>
              <Fld label="售價（NT$）" err={errs.price}><input className="form-control ainp" type="number" min={1} value={f.price} onChange={(e) => set("price")(e.target.value)} /></Fld>
              <Fld label="原價（促銷時填，沒有填 0）" err={errs.old}><input className="form-control ainp" type="number" min={0} value={f.old} onChange={(e) => set("old")(e.target.value)} /></Fld>
              <Fld label="兌換點數（0＝不能兌換）"><input className="form-control ainp" type="number" min={0} value={f.pts} onChange={(e) => set("pts")(e.target.value)} /></Fld>
              <Fld label="庫存"><input className="form-control ainp" type="number" min={0} value={f.stock} onChange={(e) => set("stock")(e.target.value)} /></Fld>
            </div>
            <Fld label="商品介紹" err={errs.intro}><textarea className="form-control ainp" value={f.intro} maxLength={1000} onChange={(e) => set("intro")(e.target.value)} /></Fld>
          </div>
          <div className="acard2"><h2>商品特色<button type="button" onClick={() => setF((x) => ({ ...x, feats: x.feats.concat("") }))} disabled={f.feats.length >= 8}>＋ 新增一行</button></h2>
            {f.feats.map((x, i) => <div key={i} style={{ display: "flex", gap: 8, marginBottom: 8 }}><input className="form-control ainp" value={x} maxLength={60} placeholder="例如：可壓縮到 5 公分高" onChange={(e) => listSet("feats", i, e.target.value)} aria-label={`特色 ${i + 1}`} /><button type="button" className="btn abtn d sm" onClick={() => setF((y) => ({ ...y, feats: y.feats.filter((_, j) => j !== i) }))} aria-label="刪除">刪除</button></div>)}
          </div>
          <div className="acard2"><h2>尺寸規格<button type="button" onClick={() => setF((x) => ({ ...x, spec: x.spec.concat([["", ""]]) }))} disabled={f.spec.length >= 8}>＋ 新增一行</button></h2>
            {f.spec.map(([k, v], i) => <div key={i} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,2fr) auto", gap: 8, marginBottom: 8 }}><input className="form-control ainp" value={k} maxLength={12} placeholder="項目，例如：重量" onChange={(e) => listSet("spec", i, [e.target.value, v])} aria-label="規格項目" /><input className="form-control ainp" value={v} maxLength={40} placeholder="內容，例如：160 g" onChange={(e) => listSet("spec", i, [k, e.target.value])} aria-label="規格內容" /><button type="button" className="btn abtn d sm" onClick={() => setF((y) => ({ ...y, spec: y.spec.filter((_, j) => j !== i) }))}>刪除</button></div>)}
          </div>
        </div>
        <div>
          <div className="acard2"><h2>顏色與照片<button type="button" onClick={() => setF((x) => ({ ...x, colors: x.colors.concat({ n: "", c: "#CCCCCC", img: "product13" }) }))} disabled={f.colors.length >= 8}>＋ 新增顏色</button></h2>
            {errs.colors && <p style={{ color: "#B4462B", fontSize: 12, margin: "0 0 8px" }}>{errs.colors}</p>}
            {f.colors.map((c, i) => (
              <div key={i} style={{ border: "1px solid var(--a-line)", borderRadius: 8, padding: 10, marginBottom: 10 }}>
                <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 44px auto", gap: 8, alignItems: "center" }}>
                  <input className="form-control ainp" value={c.n} maxLength={20} placeholder="顏色名稱" onChange={(e) => listSet("colors", i, { ...c, n: e.target.value })} aria-label="顏色名稱" />
                  <input type="color" value={c.c} onChange={(e) => listSet("colors", i, { ...c, c: e.target.value.toUpperCase() })} aria-label="色碼" style={{ width: 44, height: 36, border: "1px solid var(--a-line)", borderRadius: 6, padding: 2, background: "#fff" }} />
                  <button type="button" className="btn abtn d sm" disabled={f.colors.length <= 1} onClick={() => setF((y) => ({ ...y, colors: y.colors.filter((_, j) => j !== i) }))}>刪除</button>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(6,minmax(0,1fr))", gap: 6, marginTop: 8 }}>
                  {PHOTOS.map((m) => <button type="button" key={m} onClick={() => listSet("colors", i, { ...c, img: m })} aria-label={`選擇照片 ${m}`} aria-pressed={c.img === m} style={{ padding: 0, border: c.img === m ? "2px solid var(--dg)" : "2px solid transparent", borderRadius: 4, background: "none", cursor: "pointer" }}><img src={pic(m)} alt="" style={{ width: "100%", aspectRatio: "1", objectFit: "cover", display: "block", borderRadius: 2 }} /></button>)}
                </div>
              </div>))}
          </div>
          <div className="acard2"><h2>規格選項<button type="button" onClick={() => setF((x) => ({ ...x, sizes: x.sizes.concat("") }))} disabled={f.sizes.length >= 8}>＋ 新增規格</button></h2>
            {errs.sizes && <p style={{ color: "#B4462B", fontSize: 12, margin: "0 0 8px" }}>{errs.sizes}</p>}
            {f.sizes.map((s, i) => <div key={i} style={{ display: "flex", gap: 8, marginBottom: 8 }}><input className="form-control ainp" value={s} maxLength={20} placeholder="例如：350ml、M、單人" onChange={(e) => listSet("sizes", i, e.target.value)} aria-label={`規格 ${i + 1}`} /><button type="button" className="btn abtn d sm" disabled={f.sizes.length <= 1} onClick={() => setF((y) => ({ ...y, sizes: y.sizes.filter((_, j) => j !== i) }))}>刪除</button></div>)}
          </div>
        </div>
      </div>
    </>
  );
}

// ============================================================ 訂位紀錄
export function AdminBookings() {
  const [q, setQ, qs] = useQueryState({ st: "", q: "", range: "", page: "1" });
  const [d] = useAdmin("/admin/bookings?" + qs());
  const BT = [["", "全部"], ["upcoming", "即將入住"], ["recycle", "待審核回收"], ["done", "已完成"], ["cancel", "已取消"]];
  return (
    <>
      <Head title="訂位紀錄" sub="全站訂位（平台歷史訂單＋這個示範環境的新訂單）" />
      <div className="acard2">
        <Tabs items={BT} value={q.st} onChange={(k) => setQ({ st: k })} counts={d?.counts} />
        <div className="afilters">
          <Search value={q.q} onChange={(v) => setQ({ q: v })} ph="搜尋訂單編號、旅客、營地" />
          <Range value={q.range} onChange={(v) => setQ({ range: v })} label="入住日" />
        </div>
        {!d ? <Loading h={200} /> : !d.data.length ? <Empty /> : (
          <div className="atw"><table className="table atable cards">
            <thead><tr><th>訂單</th><th>營地</th><th>旅客</th><th className="nw">入住期間</th><th className="num">金額</th><th className="nw">狀態</th><th className="nw">回收</th></tr></thead>
            <tbody>{d.data.map((o) => (
              <tr key={o.no}>
                <td className="main"><b style={{ fontWeight: 500 }}>{o.no}</b><small className="sub2">{dt(o.created)} 下單{o.history ? "・平台歷史" : ""}</small></td>
                <td data-label="營地" className="nw">{o.camp}</td>
                <td data-label="旅客" className="nw">{o.guest}<small className="sub2">{o.phone}</small></td>
                <td data-label="入住期間" className="nw">{day(o.inD)} – {day(o.outD).slice(5)}</td>
                <td data-label="金額" className="num">{fmt(o.total)}{o.coupon && <small className="sub2">{o.coupon}</small>}</td>
                <td data-label="狀態"><Badge s={o.st} /></td>
                <td data-label="回收"><Badge s={o.recycle} /></td>
              </tr>))}</tbody>
          </table></div>)}
        <Pager d={d} onPage={(p) => setQ({ page: String(p) })} />
      </div>
    </>
  );
}

// ============================================================ 商品訂單
export function AdminOrders({ onChange }) {
  const ui = useUi();
  const [q, setQ, qs] = useQueryState({ st: "", q: "", range: "", page: "1" });
  const [d, reload] = useAdmin("/admin/orders?" + qs());
  const list = d?.data;
  const OT = [["", "全部"], ["unpaid", "待付款"], ["ship", "待出貨"], ["shipped", "已出貨"], ["done", "已完成"], ["cancel", "已取消"]];
  const move = (o, status) => ui.confirm({
    icon: "ok", title: status === 5 ? `${o.no} 標記為已出貨？` : `${o.no} 標記為已完成？`, text: status === 5 ? `${o.ship}・收件人 ${o.receiver}。會員的購買紀錄會顯示「已出貨」。` : "確認會員已收到商品。", ok: status === 5 ? "確認出貨" : "確認完成",
    onOk: async () => { try { const r = await api.patch(`/admin/orders/${o.no}`, { status }); ui.close(); ui.toast(r.data.message); reload(); onChange?.(); } catch (e) { ui.close(); ui.toast(errMsg(e)); } },
  });
  return (
    <>
      <Head title="商品訂單" sub="會員在商城的訂單：出貨與完成" />
      <div className="acard2">
        <Tabs items={OT} value={q.st} onChange={(k) => setQ({ st: k })} counts={d?.counts} />
        <div className="afilters">
          <Search value={q.q} onChange={(v) => setQ({ q: v })} ph="搜尋訂單編號、會員、商品" />
          <Range value={q.range} onChange={(v) => setQ({ range: v })} label="訂購日" />
        </div>
        {!list ? <Loading h={200} /> : !list.length ? <Empty /> : (
          <div className="atw"><table className="table atable cards">
            <thead><tr><th>訂單</th><th>會員</th><th>商品</th><th>取貨</th><th className="num">金額</th><th className="nw">狀態</th><th></th></tr></thead>
            <tbody>{list.map((o) => (
              <tr key={o.no}>
                <td className="main"><b style={{ fontWeight: 500 }}>{o.no}</b><small className="sub2">{dt(o.created)}・{o.pay}</small></td>
                <td data-label="會員" className="nw">{o.member}<small className="sub2">{o.email}</small></td>
                <td data-label="商品">{o.items.map((i) => `${i.name}（${i.color}${i.size ? "・" + i.size : ""}）× ${i.qty}`).join("、")}</td>
                <td data-label="取貨">{o.ship}<small className="sub2">{o.receiver}・{o.phone}</small></td>
                <td data-label="金額" className="num">{fmt(o.total)}{o.pts > 0 && <small className="sub2">＋{o.pts} 點</small>}</td>
                <td data-label="狀態"><Badge s={o.st} /></td>
                <td className="ops">{o.sid === 6 && <button type="button" className="btn abtn sm" onClick={() => move(o, 5)}>出貨</button>}{o.sid === 5 && <button type="button" className="btn abtn o sm" onClick={() => move(o, 8)}>完成</button>}</td>
              </tr>))}</tbody>
          </table></div>)}
        <Pager d={d} onPage={(p) => setQ({ page: String(p) })} />
      </div>
    </>
  );
}

// ============================================================ 會員
function MemberDetail({ id, onDone }) {
  const ui = useUi();
  const [u, setU] = useState(null);
  const [pts, setPts] = useState("");
  const [note, setNote] = useState("");
  const [err, setErr] = useState("");
  const load = () => api.get(`/admin/members/${id}`).then((r) => setU(r.data)).catch(() => {});
  useEffect(() => { load(); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!u) return <Loading h={200} />;
  const adjust = async () => {
    const v = Number(pts);
    if (!Number.isInteger(v) || !v || Math.abs(v) > 500) return setErr("請輸入 -500～500 的整數（不能是 0）");
    if (note.trim().length < 2) return setErr("請填寫調整原因");
    try { const r = await api.post(`/admin/members/${id}/points`, { points: v, note: note.trim() }); ui.toast(r.data.message); setPts(""); setNote(""); setErr(""); load(); onDone(); } catch (e) { setErr(errMsg(e)); }
  };
  const unlock = async () => { try { const r = await api.post(`/admin/members/${id}/unlock`); ui.toast(r.data.message); load(); onDone(); } catch (e) { ui.toast(errMsg(e)); } };
  return (
    <>
      <h3>{u.name}</h3><p className="lead">{u.email}・{u.phone || "未填手機"}・加入 {day(u.created)}{u.locked && <>・<Badge s="密碼錯誤鎖定中" /></>}</p>
      <div className="akpis" style={{ gridTemplateColumns: "repeat(3,minmax(0,1fr))" }}>
        <div className="akpi"><small>目前點數</small><b>{u.point}</b></div><div className="akpi"><small>累積消費</small><b style={{ fontSize: 18 }}>{fmt(u.total)}</b></div><div className="akpi"><small>會員等級</small><b style={{ fontSize: 18 }}>{u.level}</b></div>
      </div>
      {u.editable ? (
        <div className="acard2" style={{ padding: 14 }}>
          <h2 style={{ marginBottom: 10 }}>調整點數</h2>
          <div className="af2"><Fld label="點數（扣點填負數）"><input className="form-control ainp" type="number" min={-500} max={500} value={pts} onChange={(e) => { setPts(e.target.value); setErr(""); }} placeholder="例如 20 或 -10" /></Fld>
            <Fld label="原因（會寫進會員的點數紀錄）"><input className="form-control ainp" value={note} maxLength={40} onChange={(e) => { setNote(e.target.value); setErr(""); }} placeholder="例如：客服補償" /></Fld></div>
          {err && <p style={{ color: "#B4462B", fontSize: 12.5, margin: "0 0 8px" }}>{err}</p>}
          <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>{u.locked && <button type="button" className="btn abtn o sm" onClick={unlock}>解除鎖定</button>}<button type="button" className="btn abtn sm" onClick={adjust}>確認調整</button></div>
        </div>) : <p style={{ fontSize: 12.5, color: "#9C9886", margin: "0 0 12px" }}>平台既有會員在示範環境中是唯讀的；可以對這個示範環境的會員（例如林小葉、新註冊的會員）調整點數。</p>}
      <div className="agrid2" style={{ marginTop: 14, gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)" }}>
        <div><h4 style={{ margin: "0 0 6px", fontSize: 13.5, fontWeight: 500 }}>點數紀錄</h4><ul className="alog">{u.log.slice(0, 8).map((l, i) => <li key={i}><span className="t">{day(l.d)}</span><span>{l.t}</span><b style={{ fontWeight: 500, color: l.v > 0 ? "var(--g3)" : "var(--or)" }}>{l.v > 0 ? "+" : ""}{l.v}</b></li>)}</ul></div>
        <div><h4 style={{ margin: "0 0 6px", fontSize: 13.5, fontWeight: 500 }}>最近訂位</h4>{u.bookings.length ? <ul className="alog">{u.bookings.slice(0, 6).map((b) => <li key={b.no}><span className="t">{day(b.inD)}</span><span>{b.camp}</span><Badge s={b.st} /></li>)}</ul> : <p style={{ color: "#9C9886", fontSize: 12.5 }}>沒有訂位</p>}</div>
      </div>
      <div className="abar"><button type="button" className="btn abtn o" onClick={ui.close}>關閉</button></div>
    </>
  );
}

export function AdminMembers() {
  const ui = useUi();
  const [q, setQ, qs] = useQueryState({ scope: "", q: "", page: "1" });
  const [d, reload] = useAdmin("/admin/members?" + qs());
  return (
    <>
      <Head title="會員管理" sub="搜尋會員、查看點數與訂位、補發或扣除點數" />
      <div className="acard2">
        <div className="atabs" role="tablist">{[["", "全部會員"], ["sandbox", "這個示範環境的會員"]].map(([k, t]) => <button type="button" role="tab" key={k} aria-selected={q.scope === k} className={q.scope === k ? "on" : ""} onClick={() => setQ({ scope: k })}>{t}</button>)}</div>
        <div className="afilters"><Search value={q.q} onChange={(v) => setQ({ q: v })} ph="搜尋姓名、Email、手機" /></div>
        {!d ? <Loading h={200} /> : !d.data.length ? <Empty /> : (
          <div className="atw"><table className="table atable cards">
            <thead><tr><th>會員</th><th className="nw">等級</th><th className="num">點數</th><th className="num">累積消費</th><th className="num">訂位</th><th className="nw">加入日期</th><th></th></tr></thead>
            <tbody>{d.data.map((u) => (
              <tr key={u.id}>
                <td className="main"><div className="cellx"><div><b>{u.name}{u.editable && <span className="abadge ok" style={{ marginLeft: 6 }}>示範環境</span>}{u.locked && <span className="abadge bad" style={{ marginLeft: 6 }}>鎖定</span>}</b><small>{u.email}</small></div></div></td>
                <td data-label="等級" className="nw">{u.level}</td>
                <td data-label="點數" className="num">{u.point}</td>
                <td data-label="累積消費" className="num">{fmt(u.total)}</td>
                <td data-label="訂位" className="num">{u.bookings}</td>
                <td data-label="加入日期" className="nw">{day(u.created)}</td>
                <td className="ops"><button type="button" className="btn abtn o sm" onClick={() => ui.modal(<MemberDetail id={u.id} onDone={reload} />, "adm-modal")}>查看</button></td>
              </tr>))}</tbody>
          </table></div>)}
        <Pager d={d} onPage={(p) => setQ({ page: String(p) })} />
      </div>
    </>
  );
}

// ============================================================ 營主
export function AdminOwners() {
  const [list] = useAdmin("/admin/owners");
  const [q, setQ] = useQueryState({ st: "", q: "" });
  const OW = [["", "全部"], ["wait", "有待審核營地"], ["none", "尚未上架營地"]];
  const stOk = (o, st) => (st === "wait" ? o.camps.some((c) => /審核/.test(c.st)) : st === "none" ? !o.camps.length : true);
  const k = q.q.toLowerCase();
  const base = (list || []).filter((o) => !k || [o.name, o.company, o.email, ...o.camps.map((c) => c.name)].join(" ").toLowerCase().includes(k));
  const rows = base.filter((o) => stOk(o, q.st));
  const [cur, pd] = paged(rows, q.page);
  return (
    <>
      <Head title="營主管理" sub="合作營主與他們的營地（新註冊的營主會出現在這裡）" />
      <div className="acard2">
        <Tabs items={OW} value={q.st} onChange={(v) => setQ({ st: v })} counts={list && countBy(base, OW, stOk)} />
        <div className="afilters"><Search value={q.q} onChange={(v) => setQ({ q: v })} ph="搜尋營主、公司、Email、營地名稱" /></div>
        {list && <Found n={rows.length} total={list.length} onClear={() => setQ({ st: "", q: "" })} />}
        {!list ? <Loading h={200} /> : !rows.length ? <Empty /> : (
          <div className="atw"><table className="table atable cards">
            <thead><tr><th>營主</th><th>聯絡方式</th><th>營地</th><th className="nw">加入日期</th></tr></thead>
            <tbody>{cur.map((o) => (
              <tr key={o.id}>
                <td className="main"><b style={{ fontWeight: 500 }}>{o.name}</b><small className="sub2">{o.company}{o.tax ? `・統編 ${o.tax}` : ""}</small></td>
                <td data-label="聯絡方式">{o.email}<small className="sub2">{o.phone}</small></td>
                <td data-label="營地">{o.camps.length ? o.camps.map((c) => <div key={c.id} style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center", justifyContent: "inherit", marginBottom: 2, minWidth: 0 }}><span>{c.name}</span><Badge s={c.st} /></div>) : <span style={{ color: "#9C9886" }}>尚未上架營地</span>}</td>
                <td data-label="加入日期" className="nw">{day(o.created)}</td>
              </tr>))}</tbody>
          </table></div>)}
        {!!rows.length && <Pager d={pd} onPage={(n) => setQ({ page: String(n) })} />}
      </div>
    </>
  );
}

// ============================================================ 優惠代碼
function PromoForm({ onDone }) {
  const ui = useUi();
  const [f, setF] = useState({ code: "", name: "", discount: 100, min: 1000, scope: "全站", days: 60 });
  const [err, setErr] = useState("");
  const set = (k) => (e) => { setF((x) => ({ ...x, [k]: k === "code" ? e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "") : e.target.value })); setErr(""); };
  const save = async () => {
    if (!/^[A-Z0-9]{3,20}$/.test(f.code)) return setErr("代碼為 3～20 個英文或數字");
    if (f.name.trim().length < 2) return setErr("請輸入優惠名稱");
    if (Number(f.min) && Number(f.discount) >= Number(f.min)) return setErr("折抵金額要小於最低消費");
    try { const r = await api.post("/admin/promos", { ...f, name: f.name.trim(), discount: Number(f.discount), min: Number(f.min), days: Number(f.days) }); ui.close(); ui.toast(r.data.message); onDone(); } catch (e) { setErr(errMsg(e)); }
  };
  return (
    <>
      <h3>建立優惠代碼</h3><p className="lead">會員在「會員中心 → 優惠券」輸入代碼就能領取</p>
      <div className="af2">
        <Fld label="代碼（英文或數字）"><input className="form-control ainp" value={f.code} maxLength={20} onChange={set("code")} placeholder="例如 SUMMER300" /></Fld>
        <Fld label="優惠名稱"><input className="form-control ainp" value={f.name} maxLength={30} onChange={set("name")} placeholder="例如 夏季露營禮" /></Fld>
        <Fld label="折抵金額（NT$）"><input className="form-control ainp" type="number" min={10} max={5000} value={f.discount} onChange={set("discount")} /></Fld>
        <Fld label="最低消費（沒有填 0）"><input className="form-control ainp" type="number" min={0} value={f.min} onChange={set("min")} /></Fld>
        <Fld label="適用範圍"><select className="form-select ainp" value={f.scope} onChange={set("scope")}><option>全站</option><option>訂營</option><option>商城</option></select></Fld>
        <Fld label="領取後有效天數"><input className="form-control ainp" type="number" min={1} max={365} value={f.days} onChange={set("days")} /></Fld>
      </div>
      {err && <p style={{ color: "#B4462B", fontSize: 12.5, margin: 0 }}>{err}</p>}
      <div className="abar"><button type="button" className="btn abtn o" onClick={ui.close}>取消</button><button type="button" className="btn abtn" onClick={save}>建立</button></div>
    </>
  );
}

export function AdminPromos() {
  const ui = useUi();
  const [list, reload] = useAdmin("/admin/promos");
  const [q, setQ] = useQueryState({ st: "", scope: "" });
  const PR = [["", "全部"], ["on", "啟用中"], ["off", "已停用"]];
  const stOk = (p, st) => (st === "on" ? p.valid : st === "off" ? !p.valid : true);
  const base = (list || []).filter((p) => !q.scope || p.scope === q.scope);
  const rows = base.filter((p) => stOk(p, q.st));
  const [cur, pd] = paged(rows, q.page);
  const toggle = async (p) => { try { await api.patch(`/admin/promos/${p.id}`, { valid: p.valid ? 0 : 1 }); ui.toast(p.valid ? `已停用 ${p.code}（已領取的不受影響）` : `已啟用 ${p.code}`); reload(); } catch (e) { ui.toast(errMsg(e)); } };
  return (
    <>
      <Head title="優惠代碼" sub="建立會員可以自行領取的優惠代碼"><button type="button" className="btn abtn" onClick={() => ui.modal(<PromoForm onDone={reload} />, "adm-modal")}><Icon n="plus" />建立代碼</button></Head>
      <div className="acard2">
        <Tabs items={PR} value={q.st} onChange={(v) => setQ({ st: v })} counts={list && countBy(base, PR, stOk)} />
        <div className="afilters"><select className="form-select ainp" style={{ width: 150 }} value={q.scope} onChange={(e) => setQ({ scope: e.target.value })} aria-label="適用範圍"><option value="">所有適用範圍</option><option>訂營</option><option>商城</option><option>全站</option></select></div>
        {!list ? <Loading h={200} /> : !rows.length ? <Empty /> : (
          <div className="atw"><table className="table atable cards">
            <thead><tr><th>代碼</th><th className="num">折抵</th><th className="num">最低消費</th><th className="nw">適用</th><th className="nw">有效天數</th><th className="num">已領取／已使用</th><th className="nw">啟用</th></tr></thead>
            <tbody>{cur.map((p) => (
              <tr key={p.id}>
                <td className="main"><b style={{ fontWeight: 500, letterSpacing: ".06em" }}>{p.code}</b><small className="sub2">{p.name}</small></td>
                <td data-label="折抵" className="num">{fmt(p.discount)}</td>
                <td data-label="最低消費" className="num">{p.min ? fmt(p.min) : "無門檻"}</td>
                <td data-label="適用" className="nw">{p.scope}</td>
                <td data-label="有效天數" className="nw">領取後 {p.days} 天</td>
                <td data-label="已領取／已使用" className="num">{p.claimed}／{p.used}</td>
                <td data-label="啟用"><button type="button" className={"aswitch" + (p.valid ? " on" : "")} role="switch" aria-checked={!!p.valid} aria-label={`${p.code} 啟用`} onClick={() => toggle(p)}></button></td>
              </tr>))}</tbody>
          </table></div>)}
        {!!rows.length && <Pager d={pd} onPage={(n) => setQ({ page: String(n) })} />}
      </div>
    </>
  );
}

// ============================================================ 加購活動
export function AdminActs() {
  const ui = useUi();
  const [list, reload] = useAdmin("/admin/acts");
  const [q, setQ] = useQueryState({ st: "", q: "", camp: "" });
  const AT = [["", "全部"], ["on", "上架中"], ["off", "已下架"]];
  const stOk = (a, st) => (st === "on" ? a.valid : st === "off" ? !a.valid : true);
  const base = (list || []).filter((a) => (!q.camp || a.camp === q.camp) && (!q.q || a.name.toLowerCase().includes(q.q.toLowerCase())));
  const rows = base.filter((a) => stOk(a, q.st));
  const [cur, pd] = paged(rows, q.page);
  const camps = [...new Set((list || []).map((a) => a.camp))];
  const toggle = async (a) => { try { await api.patch(`/admin/acts/${a.id}`, { valid: a.valid ? 0 : 1 }); ui.toast(a.valid ? "已下架" : "已上架"); reload(); } catch (e) { ui.toast(errMsg(e)); } };
  return (
    <>
      <Head title="加購活動" sub="營主為營地建立的加購活動；平台可以下架不適合的活動" />
      <div className="acard2">
        <Tabs items={AT} value={q.st} onChange={(v) => setQ({ st: v })} counts={list && countBy(base, AT, stOk)} />
        <div className="afilters">
          <Search value={q.q} onChange={(v) => setQ({ q: v })} ph="搜尋活動名稱" />
          <select className="form-select ainp" style={{ width: 170 }} value={q.camp} onChange={(e) => setQ({ camp: e.target.value })} aria-label="舉辦營地"><option value="">所有營地</option>{camps.map((c) => <option key={c}>{c}</option>)}</select>
        </div>
        {list && <Found n={rows.length} total={list.length} onClear={() => setQ({ st: "", q: "", camp: "" })} />}
        {!list ? <Loading h={200} /> : !rows.length ? <Empty /> : (
          <div className="atw"><table className="table atable cards">
            <thead><tr><th>活動</th><th>舉辦營地</th><th className="nw">時間</th><th className="num">費用</th><th className="num">已報名</th><th className="nw">上架</th></tr></thead>
            <tbody>{cur.map((a) => (
              <tr key={a.id}>
                <td className="main"><div className="cellx"><img className="thumb" src={pic(a.img)} alt="" /><div><b>{a.name}</b>{a.eco && <small>平台常態活動</small>}</div></div></td>
                <td data-label="舉辦營地" className="nw">{a.camp}{a.campValid === 0 && <small className="sub2">營地已下架</small>}</td>
                <td data-label="時間" className="nw">{a.when}</td>
                <td data-label="費用" className="num">{a.price ? `${fmt(a.price)}／${a.unit}` : "免費"}</td>
                <td data-label="已報名" className="num">{a.eco ? "—" : a.sold}</td>
                <td data-label="上架"><button type="button" className={"aswitch" + (a.valid ? " on" : "")} role="switch" aria-checked={!!a.valid} aria-label={`${a.name} 上架`} disabled={a.eco} title={a.eco ? "平台常態活動不能下架" : undefined} onClick={() => toggle(a)}></button></td>
              </tr>))}</tbody>
          </table></div>)}
        {!!rows.length && <Pager d={pd} onPage={(n) => setQ({ page: String(n) })} />}
      </div>
    </>
  );
}

// ============================================================ 評價
export function AdminReviews() {
  const ui = useUi();
  const [q, setQ, qs] = useQueryState({ kind: "camp", q: "", stars: "", hidden: "", page: "1" });
  const [d, reload] = useAdmin("/admin/reviews?" + qs());
  const toggle = async (r) => { try { const x = await api.post(`/admin/reviews/${q.kind}/${r.id}`, { hidden: !r.hidden }); ui.toast(x.data.message); reload(); } catch (e) { ui.toast(errMsg(e)); } };
  return (
    <>
      <Head title="評價管理" sub="隱藏不當評價後，前台的則數、平均分數與星等分布會即時重算" />
      <div className="acard2">
        <div className="atabs" role="tablist">{[["camp", "營地評價"], ["product", "商品評價"]].map(([k, t]) => <button type="button" role="tab" key={k} aria-selected={q.kind === k} className={q.kind === k ? "on" : ""} onClick={() => setQ({ kind: k, q: "", stars: "", hidden: "" })}>{t}</button>)}</div>
        <div className="afilters">
          <Search value={q.q} onChange={(v) => setQ({ q: v })} ph={q.kind === "camp" ? "搜尋營地名稱、評價內容" : "搜尋商品名稱、評價內容"} />
          <select className="form-select ainp" style={{ width: 140 }} value={q.stars} onChange={(e) => setQ({ stars: e.target.value })} aria-label="星等"><option value="">所有星等</option><option value="3">3 星以下</option><option value="2">2 星以下</option><option value="1">1 星</option></select>
          <select className="form-select ainp" style={{ width: 140 }} value={q.hidden} onChange={(e) => setQ({ hidden: e.target.value })} aria-label="顯示狀態"><option value="">全部</option><option value="1">已隱藏</option></select>
        </div>
        {!d ? <Loading h={200} /> : !d.data.length ? <Empty /> : (
          <div className="atw"><table className="table atable cards">
            <thead><tr><th>評價</th><th>{q.kind === "camp" ? "營地" : "商品"}</th><th className="nw">星等</th><th className="nw">日期</th><th className="nw">狀態</th><th></th></tr></thead>
            <tbody>{d.data.map((r) => (
              <tr key={r.id}>
                <td className="main"><span style={{ display: "block", maxWidth: 420 }}>{r.t}</span><small className="sub2">{r.u}{r.mine ? "・這個示範環境的會員" : ""}</small></td>
                <td data-label={q.kind === "camp" ? "營地" : "商品"} className="nw">{r.target}</td>
                <td data-label="星等" className="nw" style={{ color: "#C99A1B" }}>{"★".repeat(r.s)}<span style={{ color: "#DDD7CB" }}>{"★".repeat(5 - r.s)}</span></td>
                <td data-label="日期" className="nw">{day(r.d)}</td>
                <td data-label="狀態"><Badge s={r.hidden ? "已隱藏" : "顯示中"} t={r.hidden ? "bad" : "ok"} /></td>
                <td className="ops"><button type="button" className={"btn abtn sm " + (r.hidden ? "o" : "d")} onClick={() => toggle(r)}>{r.hidden ? "恢復顯示" : "隱藏"}</button></td>
              </tr>))}</tbody>
          </table></div>)}
        <Pager d={d} onPage={(p) => setQ({ page: String(p) })} />
      </div>
    </>
  );
}

// ============================================================ 客服訊息
export function AdminMessages({ onChange }) {
  const ui = useUi();
  const [list, reload] = useAdmin("/admin/messages");
  const [q, setQ] = useQueryState({ st: "", q: "", type: "" });
  const MT = [["", "全部"], ["open", "未處理"], ["done", "已處理"]];
  const stOk = (m, st) => (st === "open" ? !m.handled : st === "done" ? m.handled : true);
  const k = q.q.toLowerCase();
  const base = (list || []).filter((m) => (!q.type || m.type === q.type) && (!k || [m.name, m.email, m.message].join(" ").toLowerCase().includes(k)));
  const rows = base.filter((m) => stOk(m, q.st));
  const [cur, pd] = paged(rows, q.page);
  const types = [...new Set((list || []).map((m) => m.type))];
  const toggle = async (m) => { try { await api.patch(`/admin/messages/${m.id}`, { handled: !m.handled }); ui.toast(m.handled ? "已改回未處理" : "已標記為已處理"); reload(); onChange?.(); } catch (e) { ui.toast(errMsg(e)); } };
  return (
    <>
      <Head title="客服訊息" sub="前台「聯絡我們／廣告洽談」送出的訊息" />
      <div className="acard2">
        {!!list?.length && <>
          <Tabs items={MT} value={q.st} onChange={(v) => setQ({ st: v })} counts={countBy(base, MT, stOk)} />
          <div className="afilters">
            <Search value={q.q} onChange={(v) => setQ({ q: v })} ph="搜尋姓名、Email、訊息內容" />
            {types.length > 1 && <select className="form-select ainp" style={{ width: 150 }} value={q.type} onChange={(e) => setQ({ type: e.target.value })} aria-label="訊息類型"><option value="">所有類型</option>{types.map((t) => <option key={t}>{t}</option>)}</select>}
          </div>
        </>}
        {!list ? <Loading h={200} /> : !list.length ? <Empty>目前沒有客服訊息。可以到前台「聯絡我們」送出一則試試看。</Empty> : !rows.length ? <Empty /> : (
          <ul className="alog">{cur.map((m) => (
            <li key={m.id} style={{ gridTemplateColumns: "auto minmax(0,1fr) auto" }}>
              <Badge s={m.handled ? "已處理" : "未處理"} />
              <span><b style={{ fontWeight: 500 }}>{m.type}・{m.name}</b><span className="d">　{m.email}・{dt(m.created)}</span><div style={{ marginTop: 4, whiteSpace: "pre-wrap", wordBreak: "break-word" }}>{m.message}</div></span>
              <button type="button" className={"btn abtn sm " + (m.handled ? "o" : "")} onClick={() => toggle(m)}>{m.handled ? "改回未處理" : "標記已處理"}</button>
            </li>))}</ul>)}
        {!!rows.length && <Pager d={pd} onPage={(n) => setQ({ page: String(n) })} />}
      </div>
    </>
  );
}

// ============================================================ 操作紀錄
export function AdminLogs() {
  const [q, setQ, qs] = useQueryState({ role: "", cat: "", action: "", from: "", to: "", q: "", page: "1" });
  const [d] = useAdmin("/admin/logs?" + qs());
  const actions = (d?.actions || []).filter((a) => !q.cat || a.cat === q.cat);
  const t0 = today();
  return (
    <>
      <Head title="操作紀錄" sub="會員、營主、管理者的所有操作，可以依角色、時間與動作篩選" />
      <div className="acard2">
        <div className="atabs" role="tablist">{[["", "全部"], ["上架", "上架"], ["下單", "下單"], ["回收點數", "回收點數"], ["帳號", "帳號"], ["其他", "其他"]].map(([k, t]) => <button type="button" role="tab" key={k} aria-selected={q.cat === k} className={q.cat === k ? "on" : ""} onClick={() => setQ({ cat: k, action: "" })}>{t}</button>)}</div>
        <div className="afilters">
          <select className="form-select ainp" style={{ width: 120 }} value={q.role} onChange={(e) => setQ({ role: e.target.value })} aria-label="角色"><option value="">所有角色</option><option value="member">會員</option><option value="owner">營主</option><option value="admin">管理者</option></select>
          <select className="form-select ainp" style={{ width: 170 }} value={q.action} onChange={(e) => setQ({ action: e.target.value })} aria-label="動作"><option value="">所有動作</option>{actions.map((a) => <option key={a.k} value={a.k}>{a.label}</option>)}</select>
          <span className="adate"><input className="form-control ainp" type="date" style={{ width: 148 }} value={q.from} max={q.to || t0} onChange={(e) => setQ({ from: e.target.value })} aria-label="開始日期" /><span style={{ color: "#9C9886" }}>～</span><input className="form-control ainp" type="date" style={{ width: 148 }} value={q.to} min={q.from || undefined} max={t0} onChange={(e) => setQ({ to: e.target.value })} aria-label="結束日期" /></span>
          <Search value={q.q} onChange={(v) => setQ({ q: v })} ph="搜尋人名、訂單編號、營地" />
          {(q.role || q.action || q.from || q.to || q.q || q.cat) && <button type="button" className="btn abtn o" onClick={() => setQ({ role: "", cat: "", action: "", from: "", to: "", q: "" })}>清除篩選</button>}
        </div>
        {!d ? <Loading h={200} /> : !d.data.length ? <Empty>這段期間沒有符合的操作</Empty> : (
          <div className="atw"><table className="table atable cards">
            <thead><tr><th className="nw">動作／時間</th><th className="nw">角色</th><th className="nw">操作者</th><th className="nw">分類</th><th>對象</th><th>內容</th></tr></thead>
            <tbody>{d.data.map((l) => (
              <tr key={l.id}>
                <td className="main nw"><b style={{ fontWeight: 500 }}>{l.label}</b><small className="sub2">{dt(l.at)}</small></td>
                <td data-label="角色"><span className={"abadge role-" + l.role}>{ROLE[l.role]}</span></td>
                <td data-label="操作者" className="nw">{l.who}</td>
                <td data-label="分類" className="nw"><Badge s={l.cat} t="" /></td>
                <td data-label="對象" className="nw">{l.target}</td>
                <td data-label="內容">{l.detail}</td>
              </tr>))}</tbody>
          </table></div>)}
        <Pager d={d} onPage={(p) => setQ({ page: String(p) })} />
      </div>
    </>
  );
}
